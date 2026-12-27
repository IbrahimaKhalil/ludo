// Salons en ligne sur Firebase Realtime Database. Le jeu n'utilise que join, presence, onPeers, connected, leave et busy.
// Chaque joueur écrit une seule fiche : salons/<salon>/<clé> = {uid, t, p}, où p est sa présence en JSON.
export function creerReseau(sdk, {auth, db}, doc = document) {
  const {ref, onValue, set, get, remove, onDisconnect, serverTimestamp, goOnline, goOffline, signInAnonymously} = sdk;
  const cle = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => (x % 36).toString(36)).join('');
  const attendre = (p, ms) => Promise.race([p, new Promise((_, non) => setTimeout(() => non(Error('délai dépassé')), ms))]);
  const salons = new Set();
  let relie = false, abonne = false;
  goOffline(db); // aucune connexion tant que personne ne joue en ligne

  function suivre() {
    if (abonne) return;
    abonne = true;
    onValue(ref(db, '.info/connected'), s => {
      relie = s.val() === true;
      if (relie) salons.forEach(x => x.inscrire());
    });
  }
  async function connecter() {
    suivre();
    goOnline(db);
    await attendre(signInAnonymously(auth), 12000);
    for (let i = 0; !relie; i++) {
      if (i > 120) throw Error('pas de réseau');
      await new Promise(r => setTimeout(r, 100));
    }
  }
  const couper = () => { if (!salons.size) goOffline(db); };
  // En veille ou dans une autre appli : on se déconnecte tout de suite, les autres voient « absent »
  doc.addEventListener('visibilitychange', () => { if (salons.size) (doc.hidden ? goOffline : goOnline)(db); });

  async function join(nom) {
    try { await connecter(); } catch (e) { couper(); throw e; }
    const uid = auth.currentUser.uid, chemin = 'salons/' + nom, ecouteurs = [];
    let ma = null, moi = {}, fiches = {}, fini = false;
    const fiche = () => ref(db, `${chemin}/${ma}`);
    const liste = () => {
      const recents = {};
      for (const [k, f] of Object.entries(fiches)) {
        if (typeof f?.p !== 'string' || f.uid === uid) continue;
        if (!recents[f.uid] || f.t > recents[f.uid].t) recents[f.uid] = {k, ...f}; // une fiche par joueur, la plus récente
      }
      const out = [{peer: ma, sameTab: true, isMe: true, presence: moi}];
      for (const f of Object.values(recents)) {
        try { const p = JSON.parse(f.p); if (p && typeof p === 'object') out.push({peer: f.k, sameTab: false, isMe: false, presence: p}); } catch {}
      }
      return out;
    };
    // Jamais tout de suite : Firebase renvoie nos propres écritures avant même que le jeu ait fini de les traiter
    let prevu = false;
    const dire = () => {
      if (prevu) return;
      prevu = true;
      setTimeout(() => { prevu = false; if (!fini) ecouteurs.forEach(e => e.f({peers: liste()})); });
    };
    const salon = {
      // Nouvelle clé à chaque connexion : le nettoyage tardif d'une ancienne coupure n'efface pas la fiche actuelle
      inscrire() {
        if (fini) return Promise.resolve();
        const vieille = ma && fiche();
        ma = cle();
        const r = fiche();
        // La fiche d'abord : Firebase refuse de préparer l'effacement d'une fiche qui n'existe pas. Les deux demandes partent ensemble.
        const p = Promise.all([set(r, {uid, t: serverTimestamp(), p: JSON.stringify(moi)}), onDisconnect(r).remove()]);
        if (vieille) remove(vieille).catch(() => {});
        p.catch(() => {});
        return p;
      },
    };
    await attendre(salon.inscrire(), 12000).catch(e => { fini = true; couper(); throw e; });
    salons.add(salon);
    const stop = onValue(ref(db, chemin), s => { fiches = s.val() ?? {}; dire(); }, () => ecouteurs.forEach(e => e.erreur?.({code: 'revoked'})));
    return {
      connected: () => relie,
      onPeers(f, erreur) {
        const e = {f, erreur};
        ecouteurs.push(e);
        dire();
        return () => { const i = ecouteurs.indexOf(e); if (i >= 0) ecouteurs.splice(i, 1); };
      },
      async presence(patch) {
        moi = {...moi, ...patch};
        for (const k in moi) if (moi[k] == null) delete moi[k];
        if (fini || !relie) return; // la fiche complète repart à la reconnexion
        await set(ref(db, `${chemin}/${ma}/p`), JSON.stringify(moi));
      },
      async leave() {
        if (fini) return;
        fini = true;
        stop();
        salons.delete(salon);
        const r = fiche();
        try { if (relie) { await attendre(remove(r), 3000); await onDisconnect(r).cancel(); } } finally { couper(); }
      },
    };
  }
  return {
    codes: true, // pas de liste publique des salons : on entre avec un code
    join,
    async busy(nom) {
      try { await connecter(); return (await attendre(get(ref(db, 'salons/' + nom)), 8000)).exists(); } finally { couper(); }
    },
    presence: async () => {},
    onPeers: () => () => {},
  };
}
