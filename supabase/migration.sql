-- Jeu de pronostics — Championnat de padel Tunisie 2026 (14–19 décembre)
-- Une paire championne par catégorie, 10 points par bon choix, 12 catégories.

create extension if not exists citext;

-- ---------- Profils ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo citext not null unique check (char_length(pseudo) between 3 and 24 and pseudo ~ '^[A-Za-z0-9_.\- ]+$'),
  accepted_rules_at timestamptz not null default now(),
  marketing_optin boolean not null default false,
  status text not null default 'active' check (status in ('active','suspended')),
  suspended_reason text,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Catégories et paires ----------
create table public.categories (
  id smallint primary key check (id between 1 and 12),
  label text not null,
  first_match_at timestamptz,
  closes_at timestamptz,
  published boolean not null default false,
  state text not null default 'draft' check (state in ('draft','open','closed','neutralized')),
  updated_at timestamptz not null default now()
);

insert into public.categories (id, label) values
 (1,'U12 hommes'),(2,'U12 femmes'),(3,'U14 hommes'),(4,'U14 femmes'),
 (5,'U16 hommes'),(6,'U16 femmes'),(7,'U18 hommes'),(8,'U18 femmes'),
 (9,'Seniors hommes'),(10,'Seniors femmes'),(11,'Vétérans hommes'),(12,'Vétérans femmes');

create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  category_id smallint not null references public.categories(id),
  player1 text not null check (char_length(player1) between 2 and 80),
  player2 text not null check (char_length(player2) between 2 and 80),
  status text not null default 'inscrite' check (status in ('inscrite','retiree')),
  created_at timestamptz not null default now()
);
create unique index pairs_unique on public.pairs (category_id, lower(player1), lower(player2));

-- ---------- Pronostics ----------
create table public.predictions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id smallint not null references public.categories(id),
  pair_id uuid not null references public.pairs(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

-- Contrôle serveur : catégorie ouverte, avant la clôture (heure du serveur), paire de la catégorie, compte actif.
create or replace function public.check_prediction() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record; p record; prof record;
begin
  if new.user_id <> auth.uid() then raise exception 'Pronostic refusé : compte invalide'; end if;
  select * into prof from profiles where id = new.user_id;
  if not found or prof.status <> 'active' then raise exception 'Pronostic refusé : compte suspendu'; end if;
  select * into c from categories where id = new.category_id;
  if not found or not c.published or c.state <> 'open' or c.closes_at is null or now() >= c.closes_at then
    raise exception 'Les pronostics de cette catégorie sont fermés';
  end if;
  select * into p from pairs where id = new.pair_id;
  if not found or p.category_id <> new.category_id or p.status <> 'inscrite' then
    raise exception 'Cette paire ne peut pas être choisie dans cette catégorie';
  end if;
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger predictions_check before insert or update on public.predictions
  for each row execute function public.check_prediction();

-- ---------- Résultats (versionnés) ----------
create table public.champions (
  id bigserial primary key,
  category_id smallint not null references public.categories(id),
  pair_id uuid references public.pairs(id),
  version int not null,
  is_current boolean not null default true,
  validated_by uuid references auth.users(id),
  validated_at timestamptz not null default now(),
  reason text
);
create unique index champions_current on public.champions (category_id) where is_current;

create table public.audit_log (
  id bigserial primary key,
  actor uuid,
  action text not null,
  entity text,
  old_value jsonb,
  new_value jsonb,
  reason text,
  at timestamptz not null default now()
);

-- ---------- Fonctions d'administration ----------
create or replace function public.admin_set_champion(p_category smallint, p_pair uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cur record; has_cur boolean; v int;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  perform 1 from pairs where id = p_pair and category_id = p_category;
  if not found then raise exception 'Paire inconnue dans cette catégorie'; end if;
  select * into cur from champions where category_id = p_category and is_current;
  has_cur := found;
  if has_cur then
    if cur.pair_id = p_pair then return; end if;  -- même résultat : rien à refaire
    if coalesce(trim(p_reason),'') = '' then raise exception 'Motif obligatoire pour corriger un champion'; end if;
    update champions set is_current = false where id = cur.id;
  end if;
  select coalesce(max(version),0)+1 into v from champions where category_id = p_category;
  insert into champions(category_id, pair_id, version, validated_by, reason) values (p_category, p_pair, v, auth.uid(), p_reason);
  update categories set state = 'closed', updated_at = now() where id = p_category and state <> 'neutralized';
  insert into audit_log(actor, action, entity, old_value, new_value, reason)
  values (auth.uid(), case when not has_cur then 'champion_valide' else 'champion_corrige' end, 'categorie '||p_category,
          case when not has_cur then null else jsonb_build_object('pair_id', cur.pair_id) end,
          jsonb_build_object('pair_id', p_pair), p_reason);
end $$;

create or replace function public.admin_update_category(p_category smallint, p_first_match timestamptz, p_closes timestamptz,
  p_published boolean, p_state text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare old record;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select * into old from categories where id = p_category;
  if p_state = 'neutralized' and coalesce(trim(p_reason),'') = '' then raise exception 'Motif obligatoire pour neutraliser'; end if;
  update categories set first_match_at = p_first_match, closes_at = p_closes, published = p_published,
    state = p_state, updated_at = now() where id = p_category;
  insert into audit_log(actor, action, entity, old_value, new_value, reason)
  values (auth.uid(), 'categorie_modifiee', 'categorie '||p_category, to_jsonb(old),
          jsonb_build_object('first_match_at',p_first_match,'closes_at',p_closes,'published',p_published,'state',p_state), p_reason);
end $$;

create or replace function public.admin_set_pair_status(p_pair uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare old record;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select * into old from pairs where id = p_pair;
  update pairs set status = p_status where id = p_pair;
  insert into audit_log(actor, action, entity, old_value, new_value, reason)
  values (auth.uid(), 'paire_statut', 'paire '||p_pair, jsonb_build_object('status',old.status), jsonb_build_object('status',p_status), p_reason);
end $$;

create or replace function public.admin_suspend(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Motif obligatoire'; end if;
  update profiles set status = 'suspended', suspended_reason = p_reason where id = p_user;
  insert into audit_log(actor, action, entity, reason) values (auth.uid(), 'compte_suspendu', 'profil '||p_user, p_reason);
end $$;

-- Composition d'une paire modifiée : avant clôture, les choix sur cette paire sont annulés (nouvelle sélection demandée).
create or replace function public.admin_change_pair(p_pair uuid, p_player1 text, p_player2 text, p_reason text)
returns int language plpgsql security definer set search_path = public as $$
declare old record; c record; n int := 0;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Motif obligatoire'; end if;
  select * into old from pairs where id = p_pair;
  select * into c from categories where id = old.category_id;
  update pairs set player1 = p_player1, player2 = p_player2 where id = p_pair;
  if c.closes_at is null or now() < c.closes_at then
    delete from predictions where pair_id = p_pair; get diagnostics n = row_count;
  end if;
  insert into audit_log(actor, action, entity, old_value, new_value, reason)
  values (auth.uid(), 'paire_modifiee', 'paire '||p_pair, jsonb_build_object('player1',old.player1,'player2',old.player2),
          jsonb_build_object('player1',p_player1,'player2',p_player2,'choix_annules',n), p_reason);
  return n;
end $$;

-- ---------- Classement et points (calculés à la volée : jamais de double attribution) ----------
create or replace function public.leaderboard()
returns table(pos bigint, pseudo text, points int, correct int, user_id uuid)
language sql stable security definer set search_path = public as $$
  with pts as (
    select pr.id as user_id, pr.pseudo::text as pseudo,
      coalesce(sum(case when ch.pair_id is not null and p.pair_id = ch.pair_id and c.state <> 'neutralized' then 10 else 0 end),0)::int as points,
      coalesce(sum(case when ch.pair_id is not null and p.pair_id = ch.pair_id and c.state <> 'neutralized' then 1 else 0 end),0)::int as correct
    from profiles pr
    left join predictions p on p.user_id = pr.id
    left join categories c on c.id = p.category_id
    left join champions ch on ch.category_id = p.category_id and ch.is_current
    where pr.status = 'active'
    group by pr.id, pr.pseudo
  )
  select rank() over (order by points desc) as pos, pseudo, points, correct,
         case when user_id = auth.uid() then user_id else null end as user_id
  from pts order by points desc, pseudo;
$$;

create or replace function public.server_now() returns timestamptz language sql stable as $$ select now(); $$;

-- Statistiques admin
create or replace function public.admin_stats()
returns table(category_id smallint, predictions bigint) language sql stable security definer set search_path = public as $$
  select c.id, count(p.user_id) from categories c left join predictions p on p.category_id = c.id
  where public.is_admin() group by c.id order by c.id;
$$;

-- ---------- Règles d'accès (RLS) ----------
alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.categories enable row level security;
alter table public.pairs enable row level security;
alter table public.predictions enable row level security;
alter table public.champions enable row level security;
alter table public.audit_log enable row level security;

create policy "profil: lire le sien" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profil: créer le sien" on public.profiles for insert with check (id = auth.uid() and status = 'active');
create policy "profil: modifier le sien" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Un participant ne peut pas changer son propre statut (suspension).
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (new.status is distinct from old.status or new.suspended_reason is distinct from old.suspended_reason) then
    raise exception 'Modification non autorisée';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

create policy "admins: lecture admin" on public.admins for select using (user_id = auth.uid());

create policy "catégories: lecture publique" on public.categories for select using (published or public.is_admin());
create policy "paires: lecture inscrits" on public.pairs for select to authenticated
  using (public.is_admin() or exists (select 1 from public.categories c where c.id = category_id and c.published));
revoke select on public.pairs from anon;
create policy "paires: admin" on public.pairs for all using (public.is_admin()) with check (public.is_admin());

create policy "pronostics: lire les siens" on public.predictions for select using (user_id = auth.uid() or public.is_admin());
create policy "pronostics: créer" on public.predictions for insert with check (user_id = auth.uid());
create policy "pronostics: modifier" on public.predictions for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "champions: lecture publique" on public.champions for select using (true);
create policy "journal: admin" on public.audit_log for select using (public.is_admin());

grant execute on function public.leaderboard() to anon, authenticated;
grant execute on function public.server_now() to anon, authenticated;

revoke execute on function public.admin_set_champion(smallint,uuid,text), public.admin_update_category(smallint,timestamptz,timestamptz,boolean,text,text),
  public.admin_set_pair_status(uuid,text,text), public.admin_suspend(uuid,text), public.admin_change_pair(uuid,text,text,text), public.admin_stats() from anon;

-- Pénalité : chaque changement de paire coûte 2 points sur le gain (minimum 0)
-- (appliquée en base par la migration prediction_change_penalty : colonne predictions.changes,
--  compteur tenu par check_prediction, barème greatest(0, 10 - 2*changes) dans leaderboard)

-- Inscription : prénom, nom, téléphone, e-mail (migration profiles_identity_fields)
-- pseudo affiché = « Prénom N. », calculé par le trigger profile_identity ; e-mail recopié depuis auth.users
