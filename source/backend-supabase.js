/* Mode réel : Supabase (base, comptes par e-mail, règles côté serveur). */
(function(){
  let sb = null, prof = null, admin = false, offset = 0;
  const err = (e) => { if (!e) return; const m = e.message || String(e); throw new Error(m.replace(/^.*?ERROR:\s*/,'')); };
  async function loadProfile(){
    const { data:{ session } } = await sb.auth.getSession();
    if (!session){ prof = null; admin = false; return null; }
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    prof = data ? {...data, email: session.user.email, _missing: !data.first_name || !data.last_name || !data.phone} : {id:session.user.id, email:session.user.email, _missing:true, _new:true};
    const a = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
    admin = !!a.data; return prof;
  }
  window.Backend = {
    mode:'supabase',
    async init(cfg){ sb = window.supabase.createClient(cfg.url, cfg.anonKey, {auth:{persistSession:true, detectSessionInUrl:true}});
      await this.serverNow(); return true; },
    async serverNow(){ const t0 = Date.now(); const { data, error } = await sb.rpc('server_now'); if (!error && data){ offset = new Date(data) - (t0 + (Date.now()-t0)/2); } return new Date(Date.now()+offset); },
    nowSync(){ return new Date(Date.now()+offset); },
    async session(){ const p = await loadProfile(); if (!p || p._missing) return null;
      return {id:p.id, email:p.email, pseudo:p.pseudo, first:p.first_name, last:p.last_name, phone:p.phone, status:p.status, marketing:p.marketing_optin, isAdmin:admin, deletion_requested_at:p.deletion_requested_at}; },
    async pendingProfile(){ const p = await loadProfile(); return !!(p && p._missing); },
    async sendCode(email){ const { error } = await sb.auth.signInWithOtp({ email, options:{ shouldCreateUser:true, emailRedirectTo: location.origin + location.pathname } }); err(error); return true; },
    async verifyCode(email, code){ const { error } = await sb.auth.verifyOtp({ email, token:code, type:'email' }); err(error);
      const p = await loadProfile(); return {needsProfile: !!(p && p._missing)}; },
    async pendingInfo(){ const p = prof || await loadProfile(); return p ? {first:p.first_name||'', last:p.last_name||'', phone:p.phone||'', email:p.email} : {}; },
    async createProfile(info){ const { data:{ session } } = await sb.auth.getSession();
      const row = { id:session.user.id, first_name:info.first, last_name:info.last, phone:info.phone, marketing_optin:!!info.marketing };
      const p = prof || await loadProfile();
      const { error } = (p && !p._new) ? await sb.from('profiles').update(row).eq('id', row.id) : await sb.from('profiles').insert(row);
      if (error && /phone/i.test(error.message)) throw new Error('Numéro de téléphone invalide.'); err(error); await loadProfile(); return true; },
    async signOut(){ await sb.auth.signOut(); prof = null; admin = false; },
    async requestDeletion(){ const { error } = await sb.from('profiles').update({ deletion_requested_at: new Date().toISOString() }).eq('id', prof.id); err(error); },
    async categories(){
      const [c, p, ch] = await Promise.all([
        sb.from('categories').select('*').order('id'),
        sb.from('pairs').select('*').order('created_at'),
        sb.from('champions').select('*').eq('is_current', true)]);
      err(c.error); err(ch.error); const pd = p.error ? [] : (p.data||[]);
      let counts = {};
      if (admin){ const s = await sb.rpc('admin_stats'); (s.data||[]).forEach(r=>counts[r.category_id]=r.predictions); }
      return c.data.map(cat => ({...cat, pairs:pd.filter(x=>x.category_id===cat.id), champion: ch.data.find(x=>x.category_id===cat.id)||null, count:counts[cat.id]}));
    },
    async myPredictions(){ if (!prof || prof._missing) return {}; const { data, error } = await sb.from('predictions').select('*').eq('user_id', prof.id); err(error);
      const o = {}; data.forEach(r=>o[r.category_id] = r); return o; },
    async savePrediction(catId, pairId){ const { data, error } = await sb.from('predictions').upsert({ user_id:prof.id, category_id:catId, pair_id:pairId }, { onConflict:'user_id,category_id' }).select().single(); err(error); return data; },
    async leaderboard(){ const { data, error } = await sb.rpc('leaderboard'); err(error); return data.map(r=>({pos:r.pos, pseudo:r.pseudo, points:r.points, correct:r.correct, me:!!r.user_id})); },
    async adminUpdateCategory(id, f, reason){ const { error } = await sb.rpc('admin_update_category', { p_category:id, p_first_match:f.first_match_at, p_closes:f.closes_at, p_published:f.published, p_state:f.state, p_reason:reason||null }); err(error); },
    async adminImportPairs(id, rows){ const { error } = await sb.from('pairs').insert(rows.map(r=>({category_id:id, player1:r.player1, player2:r.player2}))); err(error); },
    async adminSetPairStatus(pairId, status, reason){ const { error } = await sb.rpc('admin_set_pair_status', { p_pair:pairId, p_status:status, p_reason:reason||null }); err(error); },
    async adminChangePair(pairId, p1, p2, reason){ const { data, error } = await sb.rpc('admin_change_pair', { p_pair:pairId, p_player1:p1, p_player2:p2, p_reason:reason }); err(error); return data; },
    async adminSetChampion(catId, pairId, reason){ const { error } = await sb.rpc('admin_set_champion', { p_category:catId, p_pair:pairId, p_reason:reason||null }); err(error); },
    async adminParticipants(q){ let r = sb.from('profiles').select('id,pseudo,first_name,last_name,email,phone,status,marketing_optin,created_at,suspended_reason,deletion_requested_at').order('created_at',{ascending:false}).limit(200);
      if (q){ const s = '%'+q.replace(/[,()]/g,' ')+'%'; r = r.or(`pseudo.ilike.${s},first_name.ilike.${s},last_name.ilike.${s},email.ilike.${s},phone.ilike.${s}`); } const { data, error } = await r; err(error);
      const ids = data.map(x=>x.id); const pr = ids.length ? await sb.from('predictions').select('*').in('user_id', ids) : {data:[]};
      return data.map(u=>{ const preds = {}; (pr.data||[]).filter(p=>p.user_id===u.id).forEach(p=>preds[p.category_id]=p); return {...u, marketing:u.marketing_optin, preds}; }); },
    async adminSuspend(userId, reason){ const { error } = await sb.rpc('admin_suspend', { p_user:userId, p_reason:reason }); err(error); },
    async adminAudit(){ const { data, error } = await sb.from('audit_log').select('*').order('at',{ascending:false}).limit(100); err(error); return data; },
    async adminAllPredictions(){ const { data, error } = await sb.from('predictions').select('category_id,pair_id,updated_at,changes,profiles(pseudo,first_name,last_name,email,phone)'); err(error);
      return data.map(r=>({pseudo:r.profiles?.pseudo, first:r.profiles?.first_name, last:r.profiles?.last_name, email:r.profiles?.email, phone:r.profiles?.phone, category_id:r.category_id, pair_id:r.pair_id, changes:r.changes, updated_at:r.updated_at})); }
  };
})();
