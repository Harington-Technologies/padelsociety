/* Jeu de pronostics — Championnat de padel Tunisie 2026 */
(function(){
  const CFG = window.APP_CONFIG || {mode:'demo'};
  const B = () => window.Backend;
  const $ = (s, el=document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = new Intl.DateTimeFormat('fr-FR', {timeZone:'Africa/Tunis', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  const fmtLong = new Intl.DateTimeFormat('fr-FR', {timeZone:'Africa/Tunis', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  const dt = (iso) => iso ? fmt.format(new Date(iso)) : '—';
  const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(new Date(iso).getTime() + 3600e3); return d.toISOString().slice(0,16); }; // Tunis = UTC+1
  const fromLocalInput = (v) => v ? new Date(v + ':00+01:00').toISOString() : null;
  const pairName = (p) => p ? `${p.player1} & ${p.player2}` : '—';

  let state = { me:null, cats:[], preds:{}, now:new Date(), filter:'all', sel:{}, adminTab:'categories' };
  const view = () => $('#view');

  function now(){ return B().nowSync ? B().nowSync() : state.now; }
  function status(c){
    if (c.state === 'neutralized') return 'neutralisee';
    if (c.champion) return 'validee';
    if (!c.published || c.state === 'draft') return 'a_venir';
    if (c.state === 'open' && c.closes_at && now() < new Date(c.closes_at)) return 'ouverte';
    return 'fermee';
  }
  const BADGE = { ouverte:['b-open','● Pronostics ouverts'], fermee:['b-closed','■ Pronostics fermés'], a_venir:['b-soon','◷ À venir'], validee:['b-done','★ Résultat validé'], neutralisee:['b-neutral','⊘ Neutralisée'] };
  const badge = (s) => `<span class="badge ${BADGE[s][0]}">${BADGE[s][1]}</span>`;

  function toast(msg){ const t = document.createElement('div'); t.className='toast'; t.setAttribute('role','status'); t.textContent = msg; document.body.appendChild(t); setTimeout(()=>t.remove(), 2600); }
  function countdown(iso){ const ms = new Date(iso) - now(); if (ms <= 0) return 'clôturé';
    const m = Math.floor(ms/60000), d = Math.floor(m/1440), h = Math.floor((m%1440)/60), mm = m%60;
    return d ? `${d} j ${h} h` : h ? `${h} h ${mm} min` : `${mm} min`; }


  /* Boîte de dialogue maison (les fenêtres natives peuvent être bloquées). */
  const NCAT = CFG.nCategories || 10, PEN = 2;
  const gain = m => Math.max(0, 10 - PEN*((m && m.changes) || 0));
  function ask(o){ return new Promise(res => {
    const d = document.createElement('div'); d.className = 'modal'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true');
    d.innerHTML = `<form class="card"><h3>${esc(o.title)}</h3>${o.text?`<p class="small" style="white-space:pre-line">${esc(o.text)}</p>`:''}
      ${(o.inputs||[]).map((f,i)=>`<label for="m${i}">${esc(f.label)}</label><input id="m${i}" name="${f.name}" type="text" value="${esc(f.value||'')}" ${f.required?'required':''}>`).join('')}
      <div class="grid2" style="margin-top:14px"><button type="button" class="btn sec" data-x>Annuler</button><button class="btn ${o.danger?'danger':'dark'}">${esc(o.ok||'Valider')}</button></div></form>`;
    document.body.appendChild(d); const first = d.querySelector('input,button.btn:not(.sec)'); if (first) first.focus();
    const close = (v) => { d.remove(); res(v); };
    d.querySelector('[data-x]').onclick = () => close(null);
    d.querySelector('form').onsubmit = (ev) => { ev.preventDefault(); ev.stopPropagation(); const v = {}; (o.inputs||[]).forEach(f=>v[f.name]=d.querySelector(`[name="${f.name}"]`).value.trim()); close(v); };
  }); }

  async function refresh(){
    state.now = await B().serverNow();
    state.me = await B().session();
    state.cats = await B().categories();
    state.preds = state.me ? await B().myPredictions() : {};
  }

  /* ---------------- Écrans ---------------- */
  const logoUse = (fill, cls='') => `<svg class="${cls}" viewBox="0 0 495 505" fill="${fill}" role="img" aria-label="Padel Society"><use href="#ps-logo"/></svg>`;
  const plogo = (p) => `<div class="plogo">${p.logo && /^(https:|\.\/|\/|data:image)/.test(p.logo) ? `<img src="${esc(p.logo)}" alt="${esc(p.name)}">` : esc(p.name)}</div>`;
  function home(){
    const done = Object.keys(state.preds).length;
    const kick = new Date('2026-12-14T09:00:00+01:00'), ms = kick - now();
    const d = Math.max(0, Math.floor(ms/864e5)), h = Math.max(0, Math.floor(ms%864e5/36e5)), m = Math.max(0, Math.floor(ms%36e5/6e4));
        const court = `<svg class="court" viewBox="0 0 200 400" fill="none" stroke="#F7DED7" stroke-width="3" aria-hidden="true"><rect x="10" y="10" width="180" height="380" rx="6"/><line x1="10" y1="200" x2="190" y2="200" stroke-width="5"/><line x1="10" y1="110" x2="190" y2="110"/><line x1="10" y1="290" x2="190" y2="290"/><line x1="100" y1="110" x2="100" y2="290"/></svg>`;
    return `
    <section class="landing">
      ${court}
      <svg class="mora-hero" viewBox="0 0 1044.59 217.4" fill="#F7DED7" role="img" aria-label="the mora"><use href="#mora-logo"/></svg>
      <p class="kick">présente · Championnat de padel Tunisie · 14–20 décembre 2026</p>
      <h1>Le grand jeu des <em>pronostics</em></h1>
      <p class="lead">Qui soulèvera le titre dans chacune des ${NCAT} catégories ? Choisissez vos paires championnes, marquez 10 points par bon choix et grimpez au classement. C'est gratuit.</p>
      <div class="cta">${state.me ? `<a class="btn" href="#/categories">Mes pronostics · ${done}/${NCAT}</a><a class="btn ghost" href="#/classement">Classement</a>` : `<a class="btn" href="#/connexion">Je participe</a><a class="btn ghost" href="#/categories">Voir les catégories</a>`}</div>
      ${ms > 0 ? `<div class="count" aria-label="Avant le début du championnat"><div><b>${d}</b><span>jours</span></div><div><b>${h}</b><span>heures</span></div><div><b>${m}</b><span>minutes</span></div></div>` : `<p class="kick" style="margin-top:20px">Le championnat est lancé</p>`}
    </section>
    <div class="facts"><div><b>${NCAT}</b><span>catégories</span></div><div><b>10</b><span>points par bon choix</span></div><div><b>−${PEN}</b><span>par changement d'avis</span></div></div>
    <div class="card"><h2 style="margin-top:0">Comment jouer</h2><div class="steps">
      <div><p><b>Inscrivez-vous</b> avec votre nom, votre e-mail et votre téléphone. Pas de mot de passe : un code vous est envoyé.</p></div>
      <div><p><b>Choisissez une paire</b> dans chaque catégorie, jusqu'au samedi 19 décembre à 23h59, veille des finales.</p></div>
      <div><p><b>Changez d'avis</b> autant que vous voulez jusqu'à la clôture.</p></div>
      <div><p><b>Marquez 10 points</b> quand votre paire est sacrée championne, et suivez votre rang en direct.</p></div>
    </div><p style="margin-top:12px"><a href="#/reglement">Lire le règlement</a></p></div>
    <h2>Les ${NCAT} catégories</h2>
    <div class="cats-mini">${(state.cats.length ? state.cats : []).map(c=>`<a href="#/categorie/${c.id}"><b>${String(c.id).padStart(2,'0')}</b>${esc(c.label)}</a>`).join('') || '<p class="muted">Les catégories seront publiées très bientôt.</p>'}</div>
    <div class="card"><h3>À gagner</h3><p class="muted">${esc(CFG.prizes || 'Les lots des meilleurs pronostiqueurs seront annoncés très bientôt.')}</p></div>
    <section class="sponsor photo-band" aria-label="Sponsor officiel" style="background-image:linear-gradient(rgba(27,15,15,.7),rgba(27,15,15,.92)),url('${P('piscine')}')">
      <p class="lbl">Sponsor officiel du championnat</p>
      <svg viewBox="0 0 1044.59 217.4" fill="#F7DED7" role="img" aria-label="the mora"><use href="#mora-logo"/></svg>
      <p>${esc(CFG.sponsorText || 'The Mora Sahara Tozeur, resort 5 étoiles aux portes du Sahara, accompagne le championnat de padel Tunisie 2026 et son jeu des pronostics.')}</p>
      <p style="margin-top:16px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn" href="#/the-mora">Découvrir the mora</a><a class="btn ghost" style="color:#fff;border:1.5px solid rgba(255,255,255,.35);background:transparent" href="${esc(BOOK)}" target="_blank" rel="noopener">Réserver</a></p>
    </section>

    <p class="foot">Jeu gratuit, sans obligation d'achat · <a href="#/reglement">Règlement</a></p>`;
  }

  function categories(){
    const f = state.filter;
    const list = state.cats.filter(c => {
      const s = status(c), mine = !!state.preds[c.id];
      if (f==='open') return s==='ouverte';
      if (f==='todo') return s==='ouverte' && !mine;
      if (f==='closed') return s==='fermee' || s==='a_venir';
      if (f==='done') return s==='validee' || s==='neutralisee';
      return true; });
    const done = Object.keys(state.preds).length;
    const chips = [['all','Toutes'],['open','Ouvertes'],['todo','À compléter'],['closed','Fermées'],['done','Terminées']]
      .map(([k,l])=>`<button class="chip" data-filter="${k}" aria-pressed="${f===k}">${l}</button>`).join('');
    return `<h1>Les ${NCAT} catégories</h1>
      ${state.me ? `<p class="muted">${done} catégorie${done>1?'s':''} pronostiquée${done>1?'s':''} sur ${NCAT}</p><div class="progress" aria-hidden="true"><span style="width:${Math.min(100,done/NCAT*100)}%"></span></div>` : `<div class="notice n-info">Consultez librement les catégories. <a href="#/connexion"><b>Créez un compte</b></a> pour pronostiquer.</div>`}
      <div class="chips" role="toolbar" aria-label="Filtrer">${chips}</div>
      ${list.length ? list.map(catRow).join('') : `<p class="muted">Aucune catégorie dans ce filtre.</p>`}`;
  }
  function catRow(c){
    const s = status(c), mine = state.preds[c.id], p = mine && c.pairs.find(x=>x.id===mine.pair_id);
    const when = s==='ouverte' ? `Clôture ${dt(c.closes_at)} · dans ${countdown(c.closes_at)}` : c.closes_at ? `Clôture ${dt(c.closes_at)}` : 'Horaire à venir';
    return `<a class="card cat" href="#/categorie/${c.id}">
      <span class="num">${String(c.id).padStart(2,'0')}</span>
      <span class="body"><h3>${esc(c.label)}</h3>${badge(s)}
        <p class="small muted">${when} · ${c.pairs.filter(x=>x.status==='inscrite').length} paires</p>
        ${state.me ? `<p class="mine">${p ? `Mon choix : <b>${esc(pairName(p))}</b>` : s==='ouverte' ? '<span style="color:var(--warn)">◌ À compléter</span>' : '<span class="muted">Pas de pronostic</span>'}</p>` : ''}</span>
      <span class="go" aria-hidden="true">›</span></a>`;
  }

  function category(id){
    const c = state.cats.find(x=>x.id===+id); if (!c) return `<p>Catégorie introuvable.</p>`;
    const s = status(c), mine = state.preds[c.id], open = s==='ouverte' && state.me && state.me.status==='active';
    const sel = state.sel[c.id] ?? mine?.pair_id ?? null;
    const champ = c.champion && c.pairs.find(p=>p.id===c.champion.pair_id);
    let pts = '';
    if (s==='validee' && state.me) pts = mine && mine.pair_id===c.champion.pair_id ? `<div class="notice n-ok">✓ Bon pronostic : <b>+${gain(mine)} points</b>${mine.changes?` (10 − ${PEN*mine.changes} pour ${mine.changes} changement${mine.changes>1?'s':''})`:''}</div>` : `<div class="notice n-bad">✗ ${mine?'Pronostic non gagnant : 0 point':'Pas de pronostic : 0 point'}</div>`;
    if (s==='neutralisee') pts = `<div class="notice n-warn">Catégorie neutralisée pour le jeu : 0 point pour tous.</div>`;
    const lock = (!state.me && !c.pairs.length) ? `<div class="notice n-info">Les paires sont réservées aux joueurs inscrits. <a href="#/login">Connecte-toi</a> pour les voir et pronostiquer.</div>` : '';
    const pairs = c.pairs.map(p => {
      const retired = p.status==='retiree', checked = sel===p.id;
      return `<button class="pair ${retired?'retiree':''}" role="radio" aria-checked="${checked}" data-pair="${p.id}" ${(!open||retired)?'disabled':''}>
        <span class="radio" aria-hidden="true"></span>
        <span class="names"><div>${esc(p.player1)}</div><div>${esc(p.player2)}</div>${retired?'<span class="small" style="color:var(--bad)">Paire retirée</span>':''}${champ&&champ.id===p.id?'<span class="small" style="color:#1F5FAF;font-weight:700">★ Paire championne</span>':''}</span>
      </button>`; }).join('');
    const changed = sel && sel !== mine?.pair_id;
    const retiredPick = mine && c.pairs.find(p=>p.id===mine.pair_id)?.status==='retiree';
    return `<p><a href="#/categories" class="small">‹ Toutes les catégories</a></p>
      <h1>${esc(c.label)}</h1>${badge(s)}
      <div class="card small">
        ${c.first_match_at?`<p>Premier match : <b>${dt(c.first_match_at)}</b></p>`:''}
        <p>Clôture des pronostics : <b>${dt(c.closes_at)}</b>${s==='ouverte'?` · dans ${countdown(c.closes_at)}`:''} <span class="muted">(heure de Tunis)</span></p>
        <p class="muted">Bon choix = 10 points. Chaque changement de pronostic coûte ${PEN} points. <a href="#/reglement">Règlement</a></p>${mine && mine.changes ? `<p>Changements effectués : <b>${mine.changes}</b> · gain possible : <b>${gain(mine)} points</b></p>` : ""}
      </div>
      ${pts}${lock}
      ${champ ? `<div class="notice n-info">Paire championne officielle : <b>${esc(pairName(champ))}</b></div>` : ''}
      ${retiredPick && s==='ouverte' ? `<div class="notice n-warn">La paire que vous aviez choisie s'est retirée. Choisissez une autre paire avant la clôture.</div>` : ''}
      ${!state.me && s==='ouverte' ? `<div class="notice n-info"><a href="#/connexion"><b>Connectez-vous</b></a> pour choisir une paire.</div>` : ''}
      ${state.me && state.me.status!=='active' ? `<div class="notice n-bad">Votre compte est suspendu.</div>` : ''}
      ${mine ? `<div class="notice n-ok">Mon pronostic enregistré : <b>${esc(pairName(c.pairs.find(p=>p.id===mine.pair_id)))}</b><br><span class="small">Enregistré le ${fmtLong.format(new Date(mine.updated_at))}</span></div>` : ''}
      <h2>${open ? 'Choisissez une seule paire' : 'Paires inscrites'}</h2>
      <div role="radiogroup" aria-label="Paires de la catégorie ${esc(c.label)}">${pairs || '<p class="muted">Liste des paires à venir.</p>'}</div>
      ${open ? `<div class="sticky-cta"><div class="in">
        <button class="btn block" id="save" ${changed?'':'disabled'}>${mine ? (changed?'Modifier mon pronostic':'Pronostic enregistré ✓') : 'Enregistrer mon pronostic'}</button>
        ${sel ? `<p class="small muted" style="text-align:center;margin-top:6px">${esc(c.label)} · ${esc(pairName(c.pairs.find(p=>p.id===sel)))}</p>`:''}
      </div></div><div style="height:120px" aria-hidden="true"></div>` : ''}`;
  }

  function mine(){
    if (!state.me) return needLogin();
    const done = Object.keys(state.preds).length; let pts = 0;
    const rows = state.cats.map(c => {
      const s = status(c), m = state.preds[c.id], p = m && c.pairs.find(x=>x.id===m.pair_id), ch = c.champion && c.pairs.find(x=>x.id===c.champion.pair_id);
      let r = '—'; if (s==='validee'){ const ok = m && m.pair_id===c.champion.pair_id; r = ok ? '+'+gain(m) : '0'; if (ok) pts+=gain(m); } else if (s==='neutralisee') r='0';
      return `<tr><td><a href="#/categorie/${c.id}"><b>${esc(c.label)}</b></a><br>${badge(s)}</td><td>${p?esc(pairName(p)):'<span class="muted">—</span>'}${ch?`<br><span class="small muted">Champion : ${esc(pairName(ch))}</span>`:''}</td><td class="num-r"><b>${r}</b></td></tr>`; }).join('');
    return `<h1>Mes pronostics</h1>
      <div class="grid2"><div class="kpi"><b>${done}/${NCAT}</b>catégories pronostiquées</div><div class="kpi"><b>${pts} pts</b>points validés</div></div>
      <div class="progress" aria-hidden="true"><span style="width:${Math.min(100,done/NCAT*100)}%"></span></div>
      <div class="card" style="padding:4px 10px"><table><thead><tr><th>Catégorie</th><th>Ma paire</th><th class="num-r">Points</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function results(){
    const rows = state.cats.map(c => { const s = status(c), ch = c.champion && c.pairs.find(x=>x.id===c.champion.pair_id);
      return `<div class="card"><h3>${esc(c.label)}</h3>${badge(s)}<p>${s==='validee' ? `★ <b>${esc(pairName(ch))}</b>` : s==='neutralisee' ? 'Catégorie neutralisée, aucun point attribué' : '<span class="muted">Résultat en attente</span>'}</p></div>`; }).join('');
    const v = state.cats.filter(c=>c.champion||c.state==='neutralized').length;
    return `<h1>Résultats officiels</h1><p class="muted">${v} catégorie${v>1?'s':''} validée${v>1?'s':''} sur ${NCAT}</p>${rows}`;
  }

  async function ranking(){
    const rows = await B().leaderboard(); const v = state.cats.filter(c=>c.champion||c.state==='neutralized').length;
    const me = rows.find(r=>r.me);
    return `<h1>Classement</h1>
      <p class="muted small">${v<NCAT?'Classement provisoire · ':''}${v} catégorie${v>1?'s':''} validée${v>1?'s':''} sur 12 · mis à jour ${fmt.format(now())}</p>
      ${me ? `<div class="card" style="background:#F2FAD9"><b>Mon rang : ${me.pos}${me.pos===1?'er':'e'}</b> · ${me.points} points · ${me.correct} bon${me.correct>1?'s':''} pronostic${me.correct>1?'s':''}</div>` : ''}
      <div class="card" style="padding:4px 10px"><table><thead><tr><th>#</th><th>Joueur</th><th class="num-r">Points</th><th class="num-r">Bons choix</th></tr></thead><tbody>
      ${rows.slice(0,200).map(r=>`<tr class="${r.me?'me':''}"><td>${r.pos}</td><td>${esc(r.pseudo)}${r.me?' (moi)':''}</td><td class="num-r">${r.points}</td><td class="num-r">${r.correct}</td></tr>`).join('')}
      </tbody></table></div><p class="small muted">Les participants à égalité de points sont ex æquo.</p>`;
  }

  function account(){
    if (!state.me) return needLogin();
    const done = Object.keys(state.preds).length;
    return `<h1>Mon compte</h1>
      <div class="card"><p><b>${esc(state.me.first?state.me.first+' '+state.me.last:state.me.pseudo)}</b></p><p class="muted">${esc(state.me.email)}${state.me.phone?' · '+esc(state.me.phone):''}</p><p class="small muted">Nom affiché dans le classement : ${esc(state.me.pseudo)}</p><p class="small">${done}/${NCAT} pronostics</p></div>
      ${state.me.isAdmin ? `<a class="btn dark block" href="#/admin">Espace d'administration</a>` : ''}
      <p><a class="btn sec block" href="#/resultats">Résultats officiels</a></p>
      <p><a class="btn sec block" href="#/reglement">Règlement et aide</a></p>
      <p><button class="btn sec block" id="logout">Se déconnecter</button></p>
      <p>${state.me.deletion_requested_at ? `<span class="small muted">Suppression du compte demandée le ${fmtLong.format(new Date(state.me.deletion_requested_at))}.</span>` : `<button class="btn danger block" id="delete">Demander la suppression de mon compte</button>`}</p>`;
  }

  function login(){
    if (state.me) { location.hash = '#/categories'; return ''; }
    const step = state.loginStep || 'email';
    if (step==='profile'){ const pi = state.pinfo || {}; return `<h1>Vos informations</h1>
      <form id="f-profile" class="card">
      ${pi.email?`<p class="small muted">E-mail : <b>${esc(pi.email)}</b></p>`:''}
      <div class="grid2"><div><label for="first">Prénom</label><input id="first" type="text" required maxlength="60" autocomplete="given-name" value="${esc(pi.first||'')}"></div>
      <div><label for="last">Nom</label><input id="last" type="text" required maxlength="60" autocomplete="family-name" value="${esc(pi.last||'')}"></div></div>
      <label for="phone">Téléphone</label><input id="phone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="+216 20 123 456" pattern="\\+?[0-9 ().\\-]{8,20}" value="${esc(pi.phone||'')}">
      <p class="small muted">Le classement affiche seulement votre prénom et l'initiale de votre nom. Votre e-mail et votre téléphone servent uniquement à vous contacter si vous gagnez.</p>
      <label class="check"><input type="checkbox" id="rules" required><span>J'accepte le <a href="#/reglement" target="_blank">règlement</a> et la politique de confidentialité.</span></label>
      <label class="check"><input type="checkbox" id="mkt"><span>J'accepte de recevoir des informations de l'organisation et de ses partenaires (facultatif).</span></label>
      <button class="btn block">Commencer à jouer</button><p id="msg" role="alert"></p></form>`; }
    if (step==='code') return `<h1>Entrez votre code</h1>
      <form id="f-code" class="card"><p>Un code à 6 chiffres a été envoyé à <b>${esc(state.loginEmail)}</b>.</p>
      ${B().mode==='demo'?'<div class="notice n-warn">Démo : tapez n’importe quel code à 6 chiffres.</div>':''}
      <label for="code">Code</label><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
      <button class="btn block" style="margin-top:12px">Valider</button>
      <p><button type="button" class="btn sec block" id="restart" style="margin-top:8px">Changer d'e-mail</button></p><p id="msg" role="alert"></p></form>`;
    return `<h1>Participer</h1>
      <form id="f-email" class="card"><label for="email">Votre e-mail</label>
      <input id="email" type="email" required autocomplete="email" placeholder="vous@exemple.com">
      <p class="small muted">Nous vous envoyons un code pour vous connecter, sans mot de passe. Un compte par e-mail.</p>
      <button class="btn block">Recevoir mon code</button><p id="msg" role="alert"></p></form>`;
  }

  function rules(){
    return `<h1>Règlement et aide</h1>
    <div class="card"><h3>Le principe</h3><p>Pour chacune des ${NCAT} catégories, vous pronostiquez la paire qui remportera la catégorie. Un pronostic = une paire complète, dans une seule catégorie. Vous n'êtes pas obligé de jouer toutes les catégories. Participation gratuite.</p></div>
    <div class="card"><h3>Le barème</h3><table><tbody>
      <tr><td>Paire championne correctement pronostiquée</td><td class="num-r"><b>10 points</b></td></tr>
      <tr><td>Chaque changement de pronostic dans la catégorie</td><td class="num-r">−${PEN} points sur le gain</td></tr>
      <tr><td>Autre paire choisie</td><td class="num-r">0 point</td></tr>
      <tr><td>Pas de pronostic</td><td class="num-r">0 point</td></tr>
      <tr><td>Catégorie neutralisée</td><td class="num-r">0 point pour tous</td></tr></tbody></table>
      <p class="small muted">Maximum : ${NCAT*10} points. Un bon pronostic changé une fois rapporte 8 points, deux fois 6 points, etc. (minimum 0). Pas de points négatifs. Les victoires intermédiaires ne rapportent rien : seul le titre compte.</p></div>
    <div class="card"><h3>La clôture</h3><p>Les pronostics sont ouverts pendant tout le championnat et ferment la veille des finales, le samedi 19 décembre 2026 à 23h59 (heure de Tunis, l'heure du serveur fait foi). Plus vous attendez, plus vous en savez : c'est pourquoi changer d'avis coûte des points. Vous pouvez modifier votre choix jusqu'à la clôture ; le dernier choix remplace le précédent, mais chaque changement retire ${PEN} points au gain de la catégorie. Après la clôture, plus aucune modification.</p></div>
    <div class="card"><h3>Le classement</h3><p>Il additionne les points des catégories validées. À égalité de points, les participants sont ex æquo. ${esc(CFG.tiebreak||'Le départage éventuel pour les lots est précisé par l’organisation avant l’ouverture du jeu.')}</p></div>
    <div class="card"><h3>Cas particuliers</h3>
      <p><b>Catégorie reportée</b> : vos choix sont conservés.</p>
      <p><b>Paire retirée avant la clôture</b> : vous pouvez choisir une autre paire. Après la clôture : votre choix est conservé, 0 point si elle n'est pas championne.</p>
      <p><b>Paire modifiée avant la clôture</b> : les choix sur cette paire sont annulés, vous devez choisir à nouveau.</p>
      <p><b>Catégorie annulée ou sans champion</b> : neutralisée, 0 point pour tous.</p>
      <p><b>Champion désigné par forfait</b> : la paire déclarée championne par l'organisation compte.</p>
      <p><b>Résultat corrigé</b> : les points et le classement sont recalculés.</p></div>
    <div class="card"><h3>Vos données</h3><p class="small">Seuls votre prénom, l'initiale de votre nom et vos points sont visibles dans le classement ; vos choix, votre e-mail et votre téléphone restent privés (visibles uniquement par l'organisation). Vous pouvez demander la suppression de votre compte depuis « Mon compte ».</p></div>
    <div class="card"><h3>Contact</h3><p>${esc(CFG.contact||'Contact de l’organisation : [à compléter]')}</p></div>`;
  }

  function needLogin(){ return `<div class="card"><h2 style="margin-top:0">Connectez-vous</h2><p>Créez un compte gratuit pour pronostiquer et suivre vos points.</p><a class="btn" href="#/connexion">Participer</a></div>`; }


  const BOOK = CFG.bookingUrl || 'https://reservations.themora.com/?chain=28165&brand=TMR&hotel=97227&config=TMR&theme=TMR&level=chain&locale=fr-FR&src=TMR-EN&rooms=1&adult=2&child=0&productcurrency=TND';
  const P = (n) => (CFG.photoBase || 'photos/') + n + '.jpg';
  const tile = (n, t, d) => `<figure class="ptile"><img src="${P(n)}" alt="${esc(t)}" loading="lazy"><figcaption><b>${esc(t)}</b>${d?`<span>${esc(d)}</span>`:''}</figcaption></figure>`;
  function mora(){
    return `
    <section class="landing mora-page photo-hero" style="background-image:linear-gradient(180deg,rgba(27,15,15,.35) 0%,rgba(27,15,15,.55) 45%,rgba(27,15,15,.96) 100%),url('${P('lever-soleil')}')">
      <svg class="mora-hero" viewBox="0 0 1044.59 217.4" fill="#F7DED7" role="img" aria-label="the mora"><use href="#mora-logo"/></svg>
      <p class="kick">Sponsor officiel · Championnat de padel Tunisie 2026</p>
      <h1>Le désert, <em>en toute liberté</em></h1>
      <p class="lead">The Mora Sahara Tozeur est un resort 5 étoiles posé aux portes du Sahara, entre dunes dorées et lacs salés. Un luxe décontracté, où chacun vit son séjour à son rythme.</p>
      <div class="cta"><a class="btn" href="${esc(BOOK)}" target="_blank" rel="noopener">Réserver un séjour</a><a class="btn ghost" href="#/">Retour au jeu</a></div>
    </section>
    <div class="facts"><div><b>5★</b><span>resort</span></div><div><b>93</b><span>suites et villas</span></div><div><b>6,5 km</b><span>de l'aéroport de Tozeur</span></div></div>
    <h2>Le séjour</h2>
    <div class="pgrid2">
      ${tile('villa-chott','Villas avec piscine privée','Vue sur le Chott el Djerid')}
      ${tile('chambre','Suites et villas','93 hébergements d’inspiration nord-africaine')}
      ${tile('piscine','Piscines','Au milieu des palmiers')}
      ${tile('hammam','The Pause Spa','Hammam, massages, bien-être')}
      ${tile('mekong','Restaurants','Restaurant principal, cuisine asiatique, barbecue berbère')}
      ${tile('bar-nuit','Bars','Lobby Bar et bar de la piscine')}
    </div>
    <h2>Autour de l'hôtel</h2>
    <p class="muted">Le désert devient le cœur du voyage : lac salé, villages berbères, médina et décors de cinéma.</p>
    <div class="gallery" role="list">
      ${[['diner','Dîner sous les étoiles'],['desert','Les dunes du Sahara'],['star-wars','Les décors de Star Wars'],['medina','La médina de Tozeur'],['villa-crepuscule','Villa royale au crépuscule']].map(([n,c])=>`<figure role="listitem"><img src="${P(n)}" alt="${esc(c)}" loading="lazy"><figcaption>${esc(c)}</figcaption></figure>`).join('')}
    </div>
    <h2>Une marque, deux adresses</h2>
    <div class="hotel card"><p class="lbl2">Tunisie · Sahara</p><h3>The Mora Sahara Tozeur</h3>
      <p class="muted">Resort 5 étoiles au cœur du désert : 93 suites et villas, piscines privées, spa et soirées berbères.</p>
      <p class="hbtn"><a class="btn sec" href="https://www.themora.com/sahara-tozeur" target="_blank" rel="noopener">Découvrir</a><a class="btn dark" href="${esc(BOOK)}" target="_blank" rel="noopener">Réserver</a></p></div>
    <div class="hotel card"><p class="lbl2">Tanzanie · Zanzibar</p><h3>The Mora Zanzibar</h3>
      <p class="muted">Sur la plage de Muyuni à Matemwe, face à l'île de Mnemba : 250 suites, six piscines, quatre restaurants et des activités nautiques.</p>
      <p class="hbtn"><a class="btn sec" href="https://www.themora.com/zanzibar/" target="_blank" rel="noopener">Découvrir</a><a class="btn dark" href="https://reservations.themora.com/?chain=28165&brand=TMR&hotel=45447&config=TMR&theme=TMR&level=chain&locale=fr-FR&src=TMR-EN&rooms=1&adult=2" target="_blank" rel="noopener">Réserver</a></p></div>
    <section class="sponsor photo-band" style="background-image:linear-gradient(rgba(27,15,15,.72),rgba(27,15,15,.9)),url('${P('villa-crepuscule')}')">
      <p class="lbl">Réservations</p>
      <svg viewBox="0 0 1044.59 217.4" fill="#F7DED7" role="img" aria-label="the mora"><use href="#mora-logo"/></svg>
      <p>The Mora Sahara Tozeur · Mrah Lahwar, 2200 Tozeur<br>Téléphone : +216 70 100 800</p>
      <p style="margin-top:16px"><a class="btn" href="${esc(BOOK)}" target="_blank" rel="noopener">Voir les disponibilités</a></p>
    </section>
    <p class="foot">Photos et informations : The Mora Sahara Tozeur · themora.com</p>`;
  }

  /* ---------------- Administration ---------------- */
  async function adminView(){
    if (!state.me?.isAdmin) return `<p>Accès réservé à l'organisation.</p>`;
    const t = state.adminTab;
    const tabs = [['categories','Catégories'],['paires','Paires'],['champions','Champions'],['participants','Participants'],['exports','Exports & stats'],['journal','Journal']]
      .map(([k,l])=>`<button class="chip" data-atab="${k}" aria-pressed="${t===k}">${l}</button>`).join('');
    let body = '';
    if (t==='categories') body = state.cats.map(c=>`<form class="card" data-cat="${c.id}">
        <h3>${String(c.id).padStart(2,'0')} · ${esc(c.label)} ${badge(status(c))}</h3>
        <div class="grid2"><div><label>Premier match (Tunis)</label><input type="datetime-local" name="first" value="${toLocalInput(c.first_match_at)}"></div>
        <div><label>Clôture (Tunis)</label><input type="datetime-local" name="closes" value="${toLocalInput(c.closes_at)}"></div></div>
        <p class="small muted">Laissez la clôture vide pour la caler 5 min avant le premier match.</p>
        <div class="grid2"><div><label>Publiée</label><select name="published"><option value="1" ${c.published?'selected':''}>Oui</option><option value="0" ${!c.published?'selected':''}>Non</option></select></div>
        <div><label>État du jeu</label><select name="state">${[['draft','Brouillon'],['open','Ouverte'],['closed','Fermée'],['neutralized','Neutralisée']].map(([v,l])=>`<option value="${v}" ${c.state===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
        <label>Motif (obligatoire pour neutraliser)</label><input type="text" name="reason">
        <button class="btn dark" style="margin-top:10px">Enregistrer</button></form>`).join('');
    if (t==='paires'){
      const cid = state.adminCat || 1, c = state.cats.find(x=>x.id===cid);
      body = `<label>Catégorie</label><select id="a-cat">${state.cats.map(x=>`<option value="${x.id}" ${x.id===cid?'selected':''}>${esc(x.label)} (${x.pairs.length})</option>`).join('')}</select>
      <div class="card"><h3>Importer des paires (CSV)</h3><p class="small muted">Une paire par ligne : <code>joueur1;joueur2</code> (séparateur ; ou ,). En-tête facultatif.</p>
      <textarea id="csv" placeholder="Nom Prénom;Nom Prénom"></textarea><p><button class="btn sec" id="csv-preview">Prévisualiser</button></p><div id="csv-out"></div></div>
      ${c.pairs.map(p=>`<div class="card"><b>${esc(pairName(p))}</b> <span class="small muted">· ${p.status==='retiree'?'retirée':'inscrite'}</span>
        <div class="grid2" style="margin-top:8px"><button class="btn sec" data-retire="${p.id}" data-status="${p.status==='retiree'?'inscrite':'retiree'}">${p.status==='retiree'?'Réintégrer':'Retirer'}</button>
        <button class="btn sec" data-edit="${p.id}">Modifier les joueurs</button></div></div>`).join('')}`;
    }
    if (t==='champions') body = state.cats.map(c=>{ const ch = c.champion && c.pairs.find(p=>p.id===c.champion.pair_id);
      return `<form class="card" data-champ="${c.id}"><h3>${esc(c.label)} ${badge(status(c))}</h3>
        ${ch?`<p>Champion actuel : <b>${esc(pairName(ch))}</b> <span class="small muted">(version ${c.champion.version})</span></p>`:''}
        <label>Paire championne</label><select name="pair"><option value="">— choisir —</option>${c.pairs.map(p=>`<option value="${p.id}" ${ch&&ch.id===p.id?'selected':''}>${esc(pairName(p))}</option>`).join('')}</select>
        ${ch?`<label>Motif de correction (obligatoire)</label><input type="text" name="reason">`:''}
        <button class="btn dark" style="margin-top:10px">${ch?'Corriger le champion':'Prévisualiser et valider'}</button></form>`; }).join('');
    if (t==='participants'){
      const list = await B().adminParticipants(state.adminQ||'');
      body = `<input type="search" id="a-q" placeholder="Rechercher un nom, e-mail, téléphone" value="${esc(state.adminQ||'')}">
        <p class="small muted">${list.length} participant(s)</p>
        ${list.map(u=>`<details class="card"><summary><b>${esc(u.first?u.first+' '+u.last:u.pseudo)}</b> <span class="small muted">${esc(u.email||'')}${u.phone?' · '+esc(u.phone):''}</span> ${u.status!=='active'?'<span class="badge b-neutral">suspendu</span>':''} · ${Object.keys(u.preds).length}/${NCAT} ${u.deletion_requested_at?'· <span style="color:var(--bad)">suppression demandée</span>':''}</summary>
          <p class="small muted">${esc(u.email||'')} ${u.marketing?'· accord marketing':''}</p>
          <table><tbody>${state.cats.map(c=>{ const p=u.preds[c.id]; const pr=p&&c.pairs.find(x=>x.id===p.pair_id); return `<tr><td>${esc(c.label)}</td><td>${pr?esc(pairName(pr)):'—'}</td></tr>`; }).join('')}</tbody></table>
          ${u.status==='active'?`<p><button class="btn danger" data-suspend="${u.id}">Suspendre le compte</button></p>`:`<p class="small">Motif : ${esc(u.suspended_reason||'')}</p>`}</details>`).join('')}`;
    }
    if (t==='exports'){
      const rows = await B().leaderboard(); const totals = state.cats.map(c=>c.count||0);
      body = `<div class="grid2"><div class="kpi"><b>${rows.length}</b>participants actifs</div><div class="kpi"><b>${totals.reduce((a,b)=>a+b,0)}</b>pronostics</div></div>
      <div class="card"><h3>Pronostics par catégorie</h3><table><tbody>${state.cats.map(c=>`<tr><td>${esc(c.label)}</td><td class="num-r">${c.count??'—'}</td></tr>`).join('')}</tbody></table></div>
      <p><button class="btn sec block" data-export="classement">Exporter le classement (CSV)</button></p>
      <p><button class="btn sec block" data-export="pronostics">Exporter les pronostics (CSV)</button></p>
      <p><button class="btn sec block" data-export="champions">Exporter les champions (CSV)</button></p>
      <p><button class="btn sec block" data-export="participants">Exporter les participants (CSV)</button></p>`;
    }
    if (t==='journal'){ const a = await B().adminAudit();
      body = `<div class="card" style="padding:4px 10px"><table><thead><tr><th>Date</th><th>Action</th><th>Détail</th></tr></thead><tbody>${a.map(x=>`<tr><td class="small">${dt(x.at)}</td><td>${esc(x.action)}<br><span class="small muted">${esc(x.entity||'')}</span></td><td class="small">${x.reason?'Motif : '+esc(x.reason)+'<br>':''}${x.old_value?'Avant : '+esc(JSON.stringify(x.old_value))+'<br>':''}${x.new_value?'Après : '+esc(JSON.stringify(x.new_value)):''}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">Aucune action</td></tr>'}</tbody></table></div>`; }
    return `<h1>Administration</h1><div class="adm-tabs">${tabs}</div>${body}`;
  }

  function download(name, rows){
    const csv = rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\r\n');
    const blob = new Blob(['﻿'+csv], {type:'text/csv;charset=utf-8'}); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function parseCsv(txt){
    const out = [], errors = [], seen = new Set();
    txt.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).forEach((l,i)=>{
      const parts = l.split(/[;,]/).map(s=>s.trim().replace(/^"|"$/g,''));
      if (i===0 && /joueur|player/i.test(l)) return;
      if (parts.length < 2 || parts[0].length < 2 || parts[1].length < 2){ errors.push(`Ligne ${i+1} : il faut deux noms`); return; }
      const k = (parts[0]+'|'+parts[1]).toLowerCase(); if (seen.has(k)){ errors.push(`Ligne ${i+1} : doublon`); return; } seen.add(k);
      out.push({player1:parts[0], player2:parts[1]}); });
    return {rows:out, errors};
  }

  /* ---------------- Routage et événements ---------------- */
  const ROUTES = { '':home, 'categories':categories, 'categorie':category, 'mes-pronostics':mine, 'resultats':results, 'classement':ranking, 'compte':account, 'connexion':login, 'reglement':rules, 'admin':adminView, 'the-mora':mora };
  async function render(){
    const [r, arg] = location.hash.replace(/^#\/?/,'').split('/');
    const fn = ROUTES[r] || home;
    try { view().innerHTML = await fn(arg); } catch(e){ view().innerHTML = `<div class="notice n-bad">${esc(e.message)}</div>`; }
    document.querySelectorAll('.tabbar a').forEach(a=>a.setAttribute('aria-current', a.dataset.r===(r||'home') || (a.dataset.r==='categories'&&r==='categorie') ? 'page':'false'));
    $('#who').textContent = state.me ? state.me.pseudo : '';
    renderDemoBar();
  }
  function renderDemoBar(){
    const bar = $('#demo'); if (B().mode!=='demo'){ bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `Version de démonstration, données fictives · <button id="d-admin">${B().demo.isAdmin()?'Quitter le mode admin':'Mode admin'}</button> · <button id="d-time">Simuler l'heure</button> · <button id="d-reset">Réinitialiser</button>`;
  }
  async function go(){ await refresh(); await render(); }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button,a'); if (!t) return;
    try {
      if (t.dataset.filter){ state.filter = t.dataset.filter; return render(); }
      if (t.dataset.atab){ state.adminTab = t.dataset.atab; return render(); }
      if (t.dataset.pair){ const id = +location.hash.split('/')[2]; state.sel[id] = t.dataset.pair; return render(); }
      if (t.id==='save'){ const id = +location.hash.split('/')[2]; const prev = state.preds[id];
        if (prev && prev.pair_id !== state.sel[id]){ const g = gain({changes:(prev.changes||0)+1}); if (!await ask({title:'Changer de pronostic ?', text:`Chaque changement coûte ${PEN} points. Si cette paire gagne, vous marquerez ${g} point${g>1?'s':''} au lieu de ${gain(prev)}.`, ok:'Changer quand même'})) return; }
        t.disabled = true; t.textContent = 'Enregistrement…';
        try { await B().savePrediction(id, state.sel[id]); delete state.sel[id]; toast('Pronostic enregistré ✓'); }
        catch(err){ toast(err.message); }
        return go(); }
      if (t.id==='logout'){ await B().signOut(); location.hash = '#/'; return go(); }
      if (t.id==='delete'){ if (await ask({title:'Supprimer mon compte', text:'Demander la suppression de votre compte et de vos pronostics ?', ok:'Demander la suppression', danger:true})){ await B().requestDeletion(); toast('Demande envoyée à l’organisation'); return go(); } }
      if (t.id==='restart'){ state.loginStep = 'email'; return render(); }
      if (t.id==='d-admin'){ B().demo.setAdmin(!B().demo.isAdmin()); await go(); if (B().demo.isAdmin()) location.hash = '#/admin'; return; }
      if (t.id==='d-reset'){ if (await ask({title:'Réinitialiser la démo', text:'Effacer toutes les données de la démo ?', ok:'Réinitialiser', danger:true})){ B().demo.reset(); state = {...state, me:null, sel:{}}; location.hash = '#/'; return go(); } }
      if (t.id==='d-time'){ const r = await ask({title:'Simuler l’heure', text:'Date et heure de Tunis, par ex. 2026-12-14 12:00. Laisser vide pour revenir à maintenant.', inputs:[{name:'v',label:'Date et heure',value:'2026-12-14 12:00'}]});
        if (!r) return; const v = r.v; const d = v ? new Date(v.replace(' ','T')+':00+01:00') : null; if (v && isNaN(d)) return toast('Format attendu : 2026-12-14 12:00');
        B().demo.offsetTo(d ? d.toISOString() : null); return go(); }
      if (t.id==='csv-preview'){ const {rows, errors} = parseCsv($('#csv').value); state.csvRows = rows;
        $('#csv-out').innerHTML = `${errors.length?`<div class="notice n-bad">${errors.map(esc).join('<br>')}</div>`:''}<p>${rows.length} paire(s) valide(s)</p>${rows.map(r=>`<div class="small">• ${esc(pairName(r))}</div>`).join('')}${rows.length?`<p><button class="btn dark" id="csv-import">Importer ${rows.length} paire(s)</button></p>`:''}`; return; }
      if (t.id==='csv-import'){ await B().adminImportPairs(state.adminCat||1, state.csvRows); toast('Paires importées'); return go(); }
      if (t.dataset.retire){ const r = await ask({title: t.dataset.status==='retiree'?'Retirer la paire':'Réintégrer la paire', inputs:[{name:'reason',label:'Motif',required:true}]}); if (!r) return; await B().adminSetPairStatus(t.dataset.retire, t.dataset.status, r.reason); toast('Statut mis à jour'); return go(); }
      if (t.dataset.edit){ const p = state.cats.flatMap(c=>c.pairs).find(x=>x.id===t.dataset.edit);
        const r = await ask({title:'Modifier la paire', text:'Avant la clôture, les pronostics sur cette paire seront annulés et les participants devront choisir à nouveau.', inputs:[{name:'p1',label:'Joueur 1',value:p.player1,required:true},{name:'p2',label:'Joueur 2',value:p.player2,required:true},{name:'reason',label:'Motif',required:true}]});
        if (!r) return; const n = await B().adminChangePair(p.id, r.p1, r.p2, r.reason); toast(`Paire modifiée · ${n||0} pronostic(s) annulé(s)`); return go(); }
      if (t.dataset.suspend){ const r = await ask({title:'Suspendre le compte', inputs:[{name:'reason',label:'Motif',required:true}], ok:'Suspendre', danger:true}); if (!r) return; await B().adminSuspend(t.dataset.suspend, r.reason); toast('Compte suspendu'); return go(); }
      if (t.dataset.export){ const k = t.dataset.export, pn = id => pairName(state.cats.flatMap(c=>c.pairs).find(p=>p.id===id)), cl = id => state.cats.find(c=>c.id===id)?.label;
        if (k==='classement'){ const r = await B().leaderboard(); download('classement.csv', [['Rang','Joueur','Points','Bons choix'], ...r.map(x=>[x.pos,x.pseudo,x.points,x.correct])]); }
        if (k==='pronostics'){ const r = await B().adminAllPredictions(); download('pronostics.csv', [['Prénom','Nom','E-mail','Téléphone','Catégorie','Paire','Changements','Enregistré le'], ...r.map(x=>[x.first||x.pseudo, x.last||'', x.email||'', x.phone||'', cl(x.category_id), pn(x.pair_id), x.changes||0, x.updated_at])]); }
        if (k==='champions'){ download('champions.csv', [['Catégorie','Statut','Paire championne'], ...state.cats.map(c=>[c.label, status(c), c.champion?pn(c.champion.pair_id):''])]); }
        if (k==='participants'){ const r = await B().adminParticipants(''); download('participants.csv', [['Prénom','Nom','E-mail','Téléphone','Affiché','Statut','Accord marketing','Pronostics','Suppression demandée'], ...r.map(u=>[u.first||'',u.last||'',u.email||'',u.phone||'',u.pseudo,u.status,u.marketing?'oui':'non',Object.keys(u.preds).length,u.deletion_requested_at||''])]); }
        return; }
    } catch(err){ toast(err.message); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id==='a-cat'){ state.adminCat = +e.target.value; render(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id==='a-q'){ clearTimeout(state.qT); state.qT = setTimeout(()=>{ state.adminQ = e.target.value; render().then(()=>{ const q=$('#a-q'); if(q){ q.focus(); q.setSelectionRange(q.value.length,q.value.length);} }); }, 350); } });
  document.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, msg = $('#msg', f);
    const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
    try {
      if (f.id==='f-email'){ const email = $('#email').value.trim(); await B().sendCode(email); state.loginEmail = email; state.loginStep = 'code'; return render(); }
      if (f.id==='f-code'){ const r = await B().verifyCode(state.loginEmail, $('#code').value.trim()); if (r.needsProfile){ state.pinfo = B().pendingInfo ? await B().pendingInfo() : {}; state.loginStep = 'profile'; return render(); } state.loginStep = null; location.hash = '#/categories'; return go(); }
      if (f.id==='f-profile'){ await B().createProfile({first:$('#first').value.trim(), last:$('#last').value.trim(), phone:$('#phone').value.trim(), marketing:$('#mkt').checked}); state.loginStep = null; location.hash = '#/categories'; toast('Bienvenue !'); return go(); }
      if (f.dataset.cat){ const id = +f.dataset.cat, first = fromLocalInput(f.first.value); let closes = fromLocalInput(f.closes.value);
        if (!closes && first) closes = new Date(new Date(first) - 5*60000).toISOString();
        await B().adminUpdateCategory(id, {first_match_at:first, closes_at:closes, published:f.published.value==='1', state:f.state.value}, f.reason.value); toast('Catégorie enregistrée'); return go(); }
      if (f.dataset.champ){ const id = +f.dataset.champ, pair = f.pair.value; if (!pair) throw new Error('Choisissez une paire');
        const c = state.cats.find(x=>x.id===id), p = c.pairs.find(x=>x.id===pair);
        if (!await ask({title:'Publier le résultat officiel ?', text:`${c.label} : ${pairName(p)}\n\nLes points et le classement seront recalculés.`, ok:'Publier'})) { if (btn) btn.disabled=false; return; }
        await B().adminSetChampion(id, pair, f.reason ? f.reason.value : null); toast('Résultat publié'); return go(); }
    } catch(err){ if (msg) msg.innerHTML = `<span style="color:var(--bad)">${esc(err.message)}</span>`; else toast(err.message); if (btn) btn.disabled = false; }
  });
  window.addEventListener('hashchange', () => { window.scrollTo(0,0); render(); });
  setInterval(() => { if (/^#\/(categories|categorie)/.test(location.hash) && !document.querySelector('input:focus')) go(); }, 60000);

  (async () => {
    try {
      await B().init(CFG);
      if (B().pendingProfile && await B().pendingProfile()){ state.pinfo = B().pendingInfo ? await B().pendingInfo() : {}; state.loginStep = 'profile'; location.hash = '#/connexion'; }
      await go();
    } catch(e){ view().innerHTML = `<div class="notice n-bad">Impossible de charger le jeu : ${esc(e.message)}</div>`; }
  })();
})();
