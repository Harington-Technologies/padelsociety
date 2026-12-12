/* Mode démo : toutes les données restent dans ce navigateur (données fictives). */
(function(){
  const KEY = 'pronos_padel_demo_v1';
  const TZ = '+01:00';
  const LABELS = ['U12 hommes','U12 femmes','U14 hommes','U14 femmes','U16 hommes','U16 femmes','U18 hommes','U18 femmes','Seniors hommes','Seniors femmes','Vétérans hommes','Vétérans femmes'];
  const H = ['Amine','Yassine','Skander','Omar','Mehdi','Karim','Rayen','Ilyes','Hamza','Nour','Aziz','Fares','Selim','Ayoub','Malek','Youssef'];
  const F = ['Lina','Yasmine','Sarra','Ines','Meriem','Nour','Amira','Rim','Salma','Eya','Hiba','Mariem','Asma','Lilia','Ons','Farah'];
  const L = 'ABCDEFGHIJKLMNOPRSTZ';
  let mem = null;
  const uid = () => Math.random().toString(36).slice(2,10);
  function rnd(seed){ let s = seed; return () => (s = (s*9301+49297)%233280)/233280; }
  function seed(){
    const r = rnd(42), cats = [];
    for (let i=1;i<=12;i++){
      const women = i%2===0, names = women?F:H, pairs=[];
      const n = 6 + Math.floor(r()*3);
      for (let k=0;k<n;k++){
        const a = names[Math.floor(r()*names.length)], b = names[Math.floor(r()*names.length)];
        pairs.push({id:'p'+i+'_'+k, player1:a+' '+L[Math.floor(r()*L.length)]+'.', player2:b+' '+L[Math.floor(r()*L.length)]+'.', status:'inscrite'});
      }
      const day = 14 + Math.floor((i-1)/2.4);
      const hour = 9 + ((i*3)%9);
      const first = new Date(`2026-12-${String(Math.min(day,19)).padStart(2,'0')}T${String(hour).padStart(2,'0')}:00:00${TZ}`);
      cats.push({id:i,label:LABELS[i-1],first_match_at:first.toISOString(),closes_at:new Date(first-5*60000).toISOString(),published:true,state:'open',pairs});
    }
    const users = {}, preds = {};
    const pseudos = ['SmashTunis','LobMaster','PadelNour','Vibora_23','BandejaQueen','Chiquita','ElMuro','ReboteKing','Sfax_Padel','Bizerte_Lob','LaMarsaSmash','Djerba_Volley','Carthage_Padel','Gammarth_Ace','Sousse_Drop','Nabeul_Net','Hammamet_Top','Menzah_Duo','Ennasr_Smash','Lac2_Padel'];
    pseudos.forEach((p,j)=>{ const id='bot'+j; users[id]={pseudo:p,email:p.toLowerCase()+'@exemple.tn',status:'active',marketing:false,created_at:new Date().toISOString()};
      preds[id]={}; cats.forEach(c=>{ if (r()<0.75){ preds[id][c.id]={pair_id:c.pairs[Math.floor(r()*Math.min(4,c.pairs.length))].id, created_at:new Date().toISOString(), updated_at:new Date().toISOString()}; } }); });
    return {v:1, users, me:null, admin:false, cats, preds, champions:[], audit:[], offset:0};
  }
  function load(){ if (mem) return mem; try{ const s = localStorage.getItem(KEY); mem = s?JSON.parse(s):seed(); }catch(e){ mem = seed(); } return mem; }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(mem)); }catch(e){} }
  const now = () => new Date(Date.now() + load().offset);
  const delay = (v) => new Promise(res => setTimeout(()=>res(v), 120));
  function curChampion(catId){ return load().champions.find(c=>c.category_id===catId && c.is_current) || null; }
  function log(action, entity, oldV, newV, reason){ load().audit.unshift({at:now().toISOString(), actor:load().me, action, entity, old_value:oldV, new_value:newV, reason:reason||null}); }
  function needAdmin(){ if (!load().admin) throw new Error('Accès refusé'); }

  window.Backend = {
    mode:'demo',
    async init(){ load(); return true; },
    serverNow(){ return delay(now()); },
    async session(){ const d=load(); if (!d.me) return null; const u=d.users[d.me]; return {id:d.me, email:u.email, pseudo:u.pseudo, first:u.first, last:u.last, phone:u.phone, status:u.status, marketing:u.marketing, isAdmin:d.admin, deletion_requested_at:u.deletion_requested_at||null}; },
    async sendCode(email){ load()._pending = email.toLowerCase(); return delay(true); },
    async verifyCode(email, code){
      if (!/^\d{6}$/.test(code)) throw new Error('Code invalide : 6 chiffres attendus (en démo, n’importe quel code à 6 chiffres).');
      const d = load(); const found = Object.entries(d.users).find(([id,u])=>u.email===email.toLowerCase());
      if (found){ d.me = found[0]; save(); return {needsProfile:false}; }
      d._newEmail = email.toLowerCase(); return {needsProfile:true};
    },
    async pendingInfo(){ return {email: load()._newEmail||''}; },
    async createProfile(info){
      const d = load(); if (!/^\+?[0-9 ().-]{8,20}$/.test(info.phone||'')) throw new Error('Numéro de téléphone invalide.');
      const first = info.first.trim().replace(/\b\w/g,c=>c.toUpperCase()), last = info.last.trim().toUpperCase();
      const id = 'u'+uid(); d.users[id] = {pseudo:first+' '+last[0]+'.', first, last, phone:info.phone.trim(), email:d._newEmail||'demo@exemple.tn', status:'active', marketing:!!info.marketing, created_at:now().toISOString()}; d.preds[id]={}; d.me=id; save(); return true;
    },
    async signOut(){ load().me = null; save(); },
    async requestDeletion(){ const d=load(); d.users[d.me].deletion_requested_at = now().toISOString(); save(); },
    async categories(){
      const d = load();
      return delay(d.cats.filter(c=>c.published||d.admin).map(c=>({...c, pairs:c.pairs.map(p=>({...p})), champion:curChampion(c.id), count:Object.values(d.preds).filter(p=>p[c.id]).length})));
    },
    async myPredictions(){ const d=load(); return delay(d.me? {...(d.preds[d.me]||{})} : {}); },
    async savePrediction(catId, pairId){
      const d = load(), c = d.cats.find(x=>x.id===catId), n = now();
      if (!d.me) throw new Error('Connectez-vous pour pronostiquer.');
      if (d.users[d.me].status!=='active') throw new Error('Pronostic refusé : compte suspendu');
      if (!c || !c.published || c.state!=='open' || !c.closes_at || n >= new Date(c.closes_at)) throw new Error('Les pronostics de cette catégorie sont fermés');
      const p = c.pairs.find(x=>x.id===pairId); if (!p || p.status!=='inscrite') throw new Error('Cette paire ne peut pas être choisie dans cette catégorie');
      const prev = d.preds[d.me][catId]; d.preds[d.me][catId] = {pair_id:pairId, changes:prev?(prev.changes||0)+(prev.pair_id!==pairId?1:0):0, created_at:prev?prev.created_at:n.toISOString(), updated_at:n.toISOString()}; save();
      return delay(d.preds[d.me][catId]);
    },
    async leaderboard(){
      const d = load(), rows = [];
      for (const [id,u] of Object.entries(d.users)){ if (u.status!=='active') continue; let pts=0, ok=0;
        for (const c of d.cats){ const ch = curChampion(c.id), pr = (d.preds[id]||{})[c.id]; if (ch && c.state!=='neutralized' && pr && pr.pair_id===ch.pair_id){ pts+=Math.max(0,10-2*(pr.changes||0)); ok++; } }
        rows.push({pseudo:u.pseudo, points:pts, correct:ok, me:id===d.me}); }
      rows.sort((a,b)=>b.points-a.points||a.pseudo.localeCompare(b.pseudo));
      rows.forEach((r,i)=>{ r.pos = i>0 && rows[i-1].points===r.points ? rows[i-1].pos : i+1; });
      return delay(rows);
    },
    /* ---- administration ---- */
    async adminUpdateCategory(id, f, reason){ needAdmin(); const d=load(), c=d.cats.find(x=>x.id===id);
      if (f.state==='neutralized' && !(reason||'').trim()) throw new Error('Motif obligatoire pour neutraliser');
      const old = {first_match_at:c.first_match_at, closes_at:c.closes_at, published:c.published, state:c.state}; Object.assign(c,f); log('categorie_modifiee','categorie '+id,old,f,reason); save(); },
    async adminImportPairs(id, rows){ needAdmin(); const d=load(), c=d.cats.find(x=>x.id===id); rows.forEach(r=>c.pairs.push({id:'p'+id+'_'+uid(), player1:r.player1, player2:r.player2, status:'inscrite'})); log('import_paires','categorie '+id,null,{n:rows.length}); save(); },
    async adminSetPairStatus(pairId, status, reason){ needAdmin(); const d=load(); for (const c of d.cats){ const p=c.pairs.find(x=>x.id===pairId); if (p){ log('paire_statut','paire '+pairId,{status:p.status},{status},reason); p.status=status; } } save(); },
    async adminChangePair(pairId, p1, p2, reason){ needAdmin(); if (!(reason||'').trim()) throw new Error('Motif obligatoire'); const d=load(); let n=0;
      for (const c of d.cats){ const p=c.pairs.find(x=>x.id===pairId); if (!p) continue; const old={player1:p.player1,player2:p.player2}; p.player1=p1; p.player2=p2;
        if (!c.closes_at || now() < new Date(c.closes_at)) for (const u in d.preds){ if (d.preds[u][c.id] && d.preds[u][c.id].pair_id===pairId){ delete d.preds[u][c.id]; n++; } }
        log('paire_modifiee','paire '+pairId,old,{player1:p1,player2:p2,choix_annules:n},reason); } save(); return n; },
    async adminSetChampion(catId, pairId, reason){ needAdmin(); const d=load(), cur=curChampion(catId);
      if (cur){ if (cur.pair_id===pairId) return; if (!(reason||'').trim()) throw new Error('Motif obligatoire pour corriger un champion'); cur.is_current=false; }
      const v = d.champions.filter(x=>x.category_id===catId).length+1;
      d.champions.push({category_id:catId, pair_id:pairId, version:v, is_current:true, validated_at:now().toISOString(), reason:reason||null});
      const c=d.cats.find(x=>x.id===catId); if (c.state!=='neutralized') c.state='closed';
      log(cur?'champion_corrige':'champion_valide','categorie '+catId,cur?{pair_id:cur.pair_id}:null,{pair_id:pairId},reason); save(); },
    async adminParticipants(q){ needAdmin(); const d=load(); q=(q||'').toLowerCase();
      return Object.entries(d.users).filter(([id,u])=>!q||u.pseudo.toLowerCase().includes(q)||u.email.includes(q)).map(([id,u])=>({id,...u,preds:d.preds[id]||{}})); },
    async adminSuspend(userId, reason){ needAdmin(); if (!(reason||'').trim()) throw new Error('Motif obligatoire'); const d=load(); d.users[userId].status='suspended'; d.users[userId].suspended_reason=reason; log('compte_suspendu','profil '+userId,null,null,reason); save(); },
    async adminAudit(){ needAdmin(); return load().audit.slice(0,100); },
    async adminAllPredictions(){ needAdmin(); const d=load(), out=[]; for (const [id,ps] of Object.entries(d.preds)) for (const [cat,p] of Object.entries(ps)) out.push({pseudo:d.users[id]?.pseudo, email:d.users[id]?.email, category_id:+cat, pair_id:p.pair_id, updated_at:p.updated_at}); return out; },
    /* ---- outils propres à la démo ---- */
    demo:{
      isAdmin(){ return load().admin; },
      setAdmin(v){ load().admin = !!v; save(); },
      offsetTo(iso){ const d=load(); d.offset = iso? (new Date(iso) - Date.now()) : 0; save(); },
      reset(){ try{ localStorage.removeItem(KEY); }catch(e){} mem = null; load(); }
    }
  };
})();
