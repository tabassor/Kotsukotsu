// Kotsukotsu : tirelires des enfants. Un fichier JSON par mouvement dans le Drive, copie locale pour le hors-ligne.
import { CONFIG } from './config.js';
import { drive, signIn, hasToken, tokenStale } from './drive.js';
import { rateFor, FALLBACK } from './taux.js';
import { toCents, toEuros, balance, parseAmount } from './calcul.js';

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const KEY = 'kotsukotsu-v1';
const S = Object.assign({ enfants: [], ops: {}, taches: {}, files: {}, out: {}, kid: '', cur: 'EUR', me: null, readOnly: false, last: 0 }, load());
function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } }

const CUR = { EUR: 'Euro', JPY: 'Yen', USD: 'Dollar US', GBP: 'Livre', CHF: 'Franc suisse', KRW: 'Won', THB: 'Baht', CAD: 'Dollar canadien', AUD: 'Dollar australien', SGD: 'Dollar de Singapour', CNY: 'Yuan', DKK: 'Couronne danoise', SEK: 'Couronne suédoise', NOK: 'Couronne norvégienne', CZK: 'Couronne tchèque', PLN: 'Zloty' };
const CATS = { credit: ['Cadeau', 'Tâche ménagère', 'Argent de poche', 'Autre'], debit: ['Livres et mangas', 'Jeux', 'Vêtements', 'Goûter', 'Cadeau à offrir', 'Autre'] };
const money = (n, c = 'EUR') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).format(n);
const rateTxt = (n, c) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', maximumFractionDigits: n < 10 ? 4 : 2, minimumFractionDigits: 2 }).format(n);
const eur = cents => money(cents / 100);
const pad = n => String(n).padStart(2, '0');
const today = () => iso(new Date());
const local = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDay = s => local(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const fmtMonth = s => { const t = local(s + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const kid = () => S.enfants.find(k => k.id === S.kid) || S.enfants[0];
const tasksOf = id => Object.values(S.taches).filter(t => !t.supprime && t.enfant === id).sort((a, b) => a.cree.localeCompare(b.cree));
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = () => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fileOf = o => (o.fois ? 'tache_' : 'op_') + o.id + '.json';
const opsOf = id => Object.values(S.ops).filter(o => !o.supprime && o.enfant === id);

/* ---------- Affichage ---------- */
const COINS = [['#f6b61a', '#b97800'], ['#dfe3e8', '#8b929c'], ['#e58a4e', '#a04d1c']];
function drawJar(svg, cents, drop){
  // Une pièce par tranche de 2 € environ, 58 au plus : l'image donne l'idée, le chiffre fait foi.
  const n = cents <= 0 ? 0 : Math.min(58, Math.max(1, Math.round(cents / 200)));
  let s = '<rect class="g" x="42" y="52" width="216" height="232" rx="46"/>', i = 0;
  for (let row = 0; i < n; row++){
    const odd = row % 2, per = odd ? 5 : 6;
    for (let k = 0; k < per && i < n; k++, i++){
      const j = ((i * 37) % 11) - 5, inset = row === 0 ? 0.86 : 1;
      const x = 150 + ((k - (per - 1) / 2) * 34 + j * .5) * inset, y = 261 - row * 19 + j * .5, [a, b] = COINS[(i * 7) % 5 % 3];
      s += `<g${drop && i === n - 1 ? ' class="drop"' : ''}><ellipse cx="${x}" cy="${y + 5}" rx="19" ry="10" fill="${b}"/><ellipse cx="${x}" cy="${y}" rx="19" ry="10" fill="${a}" stroke="${b}" stroke-width="1.5"/><ellipse cx="${x}" cy="${y}" rx="11" ry="5.5" fill="none" stroke="${b}" stroke-width="1.5"/></g>`;
    }
  }
  svg.innerHTML = s + '<path class="shine" d="M64 104v92"/><path class="lid" style="stroke:none;fill:var(--ink)" d="M62 30a10 10 0 0 1 10-10h156a10 10 0 0 1 10 10v24H62z"/><path d="M122 20h56" style="stroke:var(--field);stroke-width:7"/>';
}
function render(drop){
  const ready = S.enfants.length > 0;
  $('welcome').hidden = ready; $('app').hidden = !ready;
  if (!ready){ drawJar(document.querySelector('#welcome .jar'), 3600); syncLabel(); return; }
  const k = kid(); S.kid = k.id;
  document.documentElement.dataset.c = k.couleur || 'yuzu';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  $('kids').replaceChildren(...S.enfants.map(e => { const b = h('button', { type: 'button', textContent: e.nom, onclick: () => { S.kid = e.id; save(); render(); } }); b.setAttribute('aria-pressed', e.id === k.id); return b; }));
  const ops = opsOf(k.id), total = balance(ops);
  $('who').textContent = `${k.nom} a`;
  $('bal').textContent = eur(total); $('bal').classList.toggle('long', Math.abs(total) >= 100000);
  const r = lastRates.rates[S.cur];
  $('other').textContent = S.cur !== 'EUR' && r ? `soit environ ${money(total / 100 * r, S.cur)}` : '';
  drawJar($('jar'), total, drop); $('jar').setAttribute('aria-label', `Bocal de ${k.nom} : ${eur(total)}`);
  $('acts').hidden = S.readOnly;
  renderTasks(k); renderList(ops); syncLabel();
}
// Tâches de la semaine (du lundi au dimanche) : un tap crédite ; une fois le compte atteint, un tap ouvre le formulaire prérempli.
function renderTasks(k){
  const list = tasksOf(k.id), from = monday();
  $('tasks').hidden = S.readOnly && !list.length; $('tset').hidden = $('gear').hidden = S.readOnly;
  $('tlist').replaceChildren(...(list.length ? list.map(t => {
    const done = opsOf(k.id).filter(o => o.tache === t.id && o.date >= from), n = done.length, full = n >= t.fois;
    const info = n ? `Fait ${done.map(o => o.date).sort().map(d => local(d).toLocaleDateString('fr-FR', { weekday: 'long' })).join(', ')}` : 'À faire cette semaine';
    const b = h('button', { type: 'button', className: 'task' + (full ? ' full' : ''), disabled: S.readOnly, onclick: () => full ? openForm('credit', null, t) : credit(t) },
      h('span', { className: 'dots' }, ...Array.from({ length: Math.max(t.fois, n) }, (_, i) => h('i', { className: i < n ? 'on' : '' }))),
      h('b', { textContent: t.motif }), h('em', { textContent: '+ ' + eur(t.centimes) }), h('small', { textContent: t.fois > 1 ? `${info} (${n} sur ${t.fois})` : info }));
    return b; }) : [h('p', { className: 'none', textContent: `Aucune tâche programmée pour ${k.nom}. Ajoute-les avec « Régler ».` })]));
}
function credit(t){
  const now = new Date().toISOString();
  const o = { schema: 1, id: uid(), enfant: t.enfant, type: 'credit', montant: t.centimes / 100, monnaie: 'EUR', centimes: t.centimes, taux: null, tauxDate: null, reel: false, categorie: 'Tâche ménagère', motif: t.motif, tache: t.id, date: today(), par: (S.me && S.me.prenom) || '', cree: now, maj: now };
  put(o, true); toast(`${t.motif} : ${eur(t.centimes)} ajoutés`, () => put({ ...o, supprime: true, maj: new Date().toISOString() }));
}
function renderList(ops){
  const f = $('filter').value, shown = ops.filter(o => !f || o.type === f).sort((a, b) => b.date.localeCompare(a.date) || b.cree.localeCompare(a.cree));
  if (!shown.length){ $('list').replaceChildren(h('p', { className: 'none', textContent: ops.length ? 'Rien dans ce filtre.' : 'Aucun mouvement pour l’instant. Commence par créditer ce qu’elle a déjà, avec le motif « Solde de départ ».' })); return; }
  const out = []; let m = '';
  for (const o of shown){
    const mo = o.date.slice(0, 7);
    if (mo !== m){
      m = mo; const inM = ops.filter(x => x.date.startsWith(mo));
      const sum = t => inM.filter(x => x.type === t).reduce((a, x) => a + x.centimes, 0);
      out.push(h('div', { className: 'mon' }, h('b', { textContent: fmtMonth(mo) }), h('span', { textContent: `Reçu ${eur(sum('credit'))}, dépensé ${eur(sum('debit'))}` })));
    }
    const sub = [fmtDay(o.date), o.categorie, o.par].filter(Boolean).join(', ');
    const el = h('button', { className: 'op', type: 'button', disabled: S.readOnly, onclick: () => openForm(o.type, o) },
      h('b', { textContent: o.motif }), h('i', { className: o.type === 'credit' ? 'p' : '', textContent: (o.type === 'credit' ? '+ ' : '− ') + eur(o.centimes) }),
      h('small', { textContent: sub }), h('small', { textContent: o.monnaie === 'EUR' ? '' : money(o.montant, o.monnaie) }));
    out.push(el);
  }
  $('list').replaceChildren(...out);
}

/* ---------- Formulaire ---------- */
let F = null, lastRates = FALLBACK, seq = 0;
for (const [c, n] of Object.entries(CUR)) $('cur').append(h('option', { value: c, textContent: `${n} (${c})` }));
function openForm(type, op, tache){
  F = { type, op, enfant: op ? op.enfant : S.kid, cat: op ? op.categorie : tache ? 'Tâche ménagère' : '', rate: null, tache: op ? op.tache : tache && tache.id };
  const k = S.enfants.find(e => e.id === F.enfant);
  $('shT').textContent = op ? (type === 'credit' ? 'Modifier le crédit' : 'Modifier la dépense') : `${type === 'credit' ? 'Créditer' : 'Débiter'} ${k.nom}`;
  $('amount').value = op ? String(op.montant).replace('.', ',') : '';
  $('cur').value = op ? op.monnaie : type === 'debit' ? S.cur : 'EUR';
  $('real').value = op && op.reel ? toEuros(op.centimes) : '';
  $('why').value = op ? op.motif : ''; $('why').placeholder = type === 'credit' ? 'Ex. Vider le lave-vaisselle' : 'Ex. Tome 12 de sa série';
  $('date').value = op ? op.date : today(); $('date').max = today();
  $('catL').textContent = type === 'credit' ? 'D’où vient l’argent ?' : 'Pour acheter quoi ?';
  $('del').hidden = !op; $('err').textContent = '';
  // Motifs récents : un tap reprend le motif et le montant (utile pour les tâches qui reviennent).
  const seen = new Set(), again = op ? [] : opsOf(F.enfant).filter(o => o.type === type && !o.tache).sort((a, b) => b.cree.localeCompare(a.cree)).filter(o => !seen.has(o.motif) && seen.add(o.motif)).slice(0, 4);
  $('again').replaceChildren(...(tache ? [] : again).map(o => h('button', { type: 'button', textContent: o.motif, onclick: () => { $('why').value = o.motif; F.cat = o.categorie; if (!$('amount').value){ $('amount').value = String(o.montant).replace('.', ','); $('cur').value = o.monnaie; } chips(); refresh(); } })));
  if (tache){ $('amount').value = toEuros(tache.centimes); $('why').value = tache.motif; }
  chips(); refresh(); $('sheet').showModal(); if (!op && !tache) $('amount').focus();
}
function chips(){ $('cats').replaceChildren(...CATS[F.type].map(c => { const b = h('button', { type: 'button', textContent: c, onclick: () => { F.cat = F.cat === c ? '' : c; chips(); } }); b.setAttribute('aria-pressed', F.cat === c); return b; })); }
async function refresh(){
  const me = ++seq, cur = $('cur').value, o = F.op, d = $('date').value || today();
  $('realBox').hidden = cur === 'EUR' || F.type === 'credit';
  if (cur === 'EUR') F.rate = null;
  else if (o && o.taux && o.monnaie === cur && o.date === d) F.rate = { rate: o.taux, date: o.tauxDate }; // le taux déjà enregistré ne bouge plus
  else {
    if (!F.rate || F.rate.cur !== cur || F.rate.asked !== d){ F.rate = null; show(true); }
    const r = await rateFor(d, cur); if (me !== seq || !F) return; F.rate = { ...r, cur, asked: d };
  }
  show();
}
// Centimes d'euro du mouvement : montant réel de la carte s'il est saisi, sinon conversion au taux BCE du jour de l'achat.
function cents(){
  const a = parseAmount($('amount').value), cur = $('cur').value; if (!(a > 0)) return null;
  if (cur === 'EUR') return toCents(a);
  const real = $('realBox').hidden ? NaN : parseAmount($('real').value);
  if (real > 0) return toCents(real);
  return F.rate ? toCents(a / F.rate.rate) : null;
}
function show(wait){
  const cur = $('cur').value, c = cents(), conv = $('conv'); conv.replaceChildren();
  if (cur !== 'EUR'){
    const real = !$('realBox').hidden && parseAmount($('real').value) > 0;
    if (wait && !real) conv.textContent = 'Recherche du taux…';
    else { if (c != null) conv.append(`= ${eur(c)}`);
      conv.append(h('small', { textContent: real ? 'Montant réel de la carte' : F.rate ? `1 € = ${rateTxt(F.rate.rate, cur)}, taux BCE du ${fmtDay(F.rate.date)}${F.rate.old ? ' (hors ligne, dernier taux connu)' : ''}` : '' })); }
  }
  const k = S.enfants.find(e => e.id === F.enfant), others = opsOf(F.enfant).filter(o => !F.op || o.id !== F.op.id);
  const left = balance(others) + (F.type === 'credit' ? 1 : -1) * (c || 0);
  $('after').textContent = c == null ? '' : left < 0 ? `Il manque ${eur(-left)} à ${k.nom} pour cette dépense.` : `${k.nom} aura ensuite ${eur(left)}.`;
}
for (const id of ['amount', 'real']) $(id).addEventListener('input', () => show());
for (const id of ['cur', 'date']) $(id).addEventListener('change', refresh);
$('close').onclick = () => $('sheet').close();
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const a = parseAmount($('amount').value), motif = $('why').value.trim(), date = $('date').value, c = cents(), cur = $('cur').value;
  const bad = !(a > 0) ? ['amount', 'Indique un montant.'] : !motif ? ['why', 'Écris le motif : c’est lui qui apprend à gérer.'] : !date || date > today() ? ['date', 'Choisis une date, au plus tard aujourd’hui.'] : !c ? ['amount', F.rate || cur === 'EUR' ? 'Ce montant vaut moins d’un centime.' : 'Le taux arrive, réessaie dans un instant.'] : null;
  if (bad){ $('err').textContent = bad[1]; $(bad[0]).focus(); return; }
  const now = new Date().toISOString(), real = !$('realBox').hidden && parseAmount($('real').value) > 0;
  const o = { schema: 1, id: F.op ? F.op.id : uid(), enfant: F.enfant, type: F.type, montant: a, monnaie: cur, centimes: c,
    taux: cur === 'EUR' ? null : F.rate ? F.rate.rate : null, tauxDate: cur === 'EUR' || !F.rate ? null : F.rate.date, reel: real, categorie: F.cat, motif, tache: F.tache || null, date,
    par: F.op ? F.op.par : (S.me && S.me.prenom) || '', cree: F.op ? F.op.cree : now, maj: now };
  const old = F.op; if (F.type === 'debit' && !F.op) S.cur = cur;
  $('sheet').close(); put(o, !old);
  toast(old ? 'Modification enregistrée' : F.type === 'credit' ? `${eur(c)} ajoutés` : `${eur(c)} dépensés`, () => put(old ? { ...old, maj: new Date().toISOString() } : { ...o, supprime: true, maj: new Date().toISOString() }));
});
$('del').onclick = () => { const o = F.op; $('sheet').close(); put({ ...o, supprime: true, maj: new Date().toISOString() }); toast('Mouvement supprimé', () => put({ ...o, maj: new Date().toISOString() })); };
function put(o, drop){
  (o.fois ? S.taches : S.ops)[o.id] = o; S.out[fileOf(o)] = 1;
  if (!save()) toast('La mémoire du téléphone est pleine : synchronise avant de fermer.');
  render(drop); sync(true);
}
let tt; function toast(msg, undo){ const t = $('toast'); t.firstElementChild.textContent = msg; const b = t.lastElementChild; b.hidden = !undo; b.onclick = () => { t.hidden = true; undo(); }; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 6000); }

/* ---------- Réglages : tâches de la semaine ---------- */
let E = null; // tâche en cours de modification
for (const n of [1, 2, 3, 4, 5, 6, 7]) $('tfois').append(h('option', { value: n, textContent: n === 1 ? '1 fois' : n === 7 ? 'Tous les jours' : `${n} fois` }));
function openSet(){ E = null; drawSet(true); $('set').showModal(); }
function drawSet(clear){
  const k = kid();
  $('skids').replaceChildren(...S.enfants.map(e => { const b = h('button', { type: 'button', textContent: e.nom, onclick: () => { S.kid = e.id; E = null; save(); render(); drawSet(true); } }); b.setAttribute('aria-pressed', e.id === k.id); return b; }));
  const list = tasksOf(k.id);
  $('sl').replaceChildren(...(list.length ? list.map(t => { const b = h('button', { type: 'button', className: 'op', onclick: () => { E = t; drawSet(true); $('tmotif').focus(); } }, h('b', { textContent: t.motif }), h('i', { textContent: eur(t.centimes) }), h('small', { textContent: t.fois === 7 ? 'Tous les jours' : `${t.fois} fois par semaine` }), h('small', { textContent: 'Modifier' })); if (E && E.id === t.id) b.setAttribute('aria-current', 'true'); return b; }) : [h('p', { className: 'none', textContent: 'Aucune tâche pour l’instant.' })]));
  $('stt').textContent = E ? 'Modifier la tâche' : `Nouvelle tâche pour ${k.nom}`;
  $('tsave').textContent = E ? 'Enregistrer' : 'Ajouter la tâche'; $('tdel').hidden = !E;
  if (clear){ $('tmotif').value = E ? E.motif : ''; $('tamount').value = E ? toEuros(E.centimes) : ''; $('tfois').value = E ? E.fois : 1; $('terr').textContent = ''; }
}
$('tform').addEventListener('submit', e => {
  e.preventDefault(); const motif = $('tmotif').value.trim(), a = parseAmount($('tamount').value);
  if (!motif || !(toCents(a) > 0)){ $('terr').textContent = motif ? 'Indique ce que la tâche rapporte.' : 'Écris le nom de la tâche.'; $(motif ? 'tamount' : 'tmotif').focus(); return; }
  const now = new Date().toISOString();
  const t = { schema: 1, id: E ? E.id : uid(), enfant: kid().id, motif, centimes: toCents(a), fois: Number($('tfois').value), cree: E ? E.cree : now, maj: now };
  E = null; put(t); drawSet(true);
});
$('tdel').onclick = () => { const t = E; E = null; put({ ...t, supprime: true, maj: new Date().toISOString() }); drawSet(true); };
$('sclose').onclick = () => $('set').close();
$('set').addEventListener('click', e => { if (e.target === $('set')) $('set').close(); });
$('gear').onclick = $('tset').onclick = openSet;

/* ---------- Synchronisation ---------- */
let busy = false, more = false, problem = '';
function syncLabel(){ const n = Object.keys(S.out).length;
  $('sync').textContent = busy ? 'Synchro…' : problem || (n ? `${n} à envoyer` : hasToken() ? 'À jour' : S.last ? 'Synchroniser' : 'Se connecter');
  $('sync').hidden = !S.enfants.length; }
// `gesture` : appelé depuis un tap, on peut donc ouvrir la fenêtre Google.
async function sync(gesture, choose){
  if (busy){ more = true; return; }
  if (!gesture && !hasToken()) return;
  busy = true; problem = ''; syncLabel(); $('welErr').textContent = '';
  try {
    if (!hasToken() || (gesture && tokenStale())) await signIn({ hint: S.me && S.me.mail, silent: !choose && !!S.me });
    if (!S.me){ const u = await drive.me(); S.me = { mail: u.emailAddress, prenom: (u.displayName || '').split(' ')[0] }; }
    const dir = CONFIG.dataFolderId;
    const right = await drive.get(dir, 'id,capabilities(canAddChildren)'); S.readOnly = !(right.capabilities && right.capabilities.canAddChildren);
    const files = await drive.list(dir), byName = {};
    for (const f of files) if (!byName[f.name] || f.modifiedTime > byName[f.name].modifiedTime) byName[f.name] = f;
    // Lecture de ce qui a changé, six fichiers à la fois.
    const todo = Object.values(byName).filter(f => /^((op|tache)_.+|famille_main)\.json$/.test(f.name) && (S.files[f.name] || {}).md5 !== f.md5Checksum);
    const read = async () => { for (let f; (f = todo.shift());){
      let j; try { j = await drive.readJson(f.id); } catch (e){ if (e instanceof SyntaxError) continue; throw e; }
      if (f.name === 'famille_main.json'){ if (Array.isArray(j.enfants)) S.enfants = j.enfants; }
      else if (f.name.startsWith('tache_') ? validTask(j) : valid(j)){ const box = f.name.startsWith('tache_') ? S.taches : S.ops, mine = box[j.id]; if (!S.out[f.name] || !mine || j.maj > mine.maj){ box[j.id] = j; delete S.out[f.name]; } }
      else continue;
      S.files[f.name] = { id: f.id, md5: f.md5Checksum };
    } };
    await Promise.all(Array.from({ length: 6 }, read));
    for (const name of Object.keys(S.files)) if (!byName[name] && name !== 'famille_main.json'){ delete S.files[name]; if (!S.out[name]){ const id = name.slice(name.indexOf('_') + 1, -5); delete (name.startsWith('op_') ? S.ops : S.taches)[id]; } }
    if (!S.enfants.length) throw Object.assign(new Error('Le fichier de la famille est introuvable dans le Drive.'), { code: 'famille' });
    save(); render();
    if (!S.readOnly) for (const name of Object.keys(S.out)){
      const box = name.startsWith('op_') ? S.ops : S.taches, id = name.slice(name.indexOf('_') + 1, -5), o = box[id], known = byName[name];
      const r = known ? await drive.updateJson(known.id, o) : await drive.createJson(dir, name, o);
      S.files[name] = { id: r.id, md5: r.md5Checksum }; if (box[id] === o) delete S.out[name]; save();
    }
    S.last = Date.now(); save();
  } catch (e){
    const T = { closed: 'Connexion annulée', popup: 'Fenêtre Google bloquée', denied: 'Accès refusé', auth: 'Se reconnecter', network: 'Hors ligne', access: 'Pas d’accès au dossier', server: 'Google occupé, réessaie', gis: 'Google ne répond pas' };
    problem = T[e.code] || 'Erreur de synchro'; $('welErr').textContent = S.enfants.length ? '' : e.code === 'access' ? 'Ce compte n’a pas accès au dossier Drive. Il faut d’abord le lui partager.' : T[e.code] || e.message;
    if (!T[e.code]) console.error(e);
  } finally { busy = false; render(); if (more){ more = false; sync(); } }
}
function validTask(j){ return j && typeof j.id === 'string' && typeof j.motif === 'string' && j.centimes > 0 && Number.isInteger(j.centimes) && Number.isInteger(j.fois) && j.fois > 0 && j.fois < 8 && typeof j.cree === 'string' && typeof j.maj === 'string'; }
function valid(j){ return j && typeof j.id === 'string' && (j.type === 'credit' || j.type === 'debit') && Number.isInteger(j.centimes) && /^\d{4}-\d\d-\d\d$/.test(j.date) && typeof j.motif === 'string' && typeof j.cree === 'string' && typeof j.maj === 'string' && Number.isFinite(j.montant) && /^[A-Z]{3}$/.test(j.monnaie); }

$('sync').onclick = () => sync(true);
$('connect').onclick = () => sync(true, true);
$('filter').onchange = () => render();
$('acts').onclick = e => { const b = e.target.closest('[data-new]'); if (b) openForm(b.dataset.new); };
setInterval(() => { if (!document.hidden) sync(); }, CONFIG.syncEveryMs);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
addEventListener('online', () => sync());
render();
rateFor(today(), 'JPY').then(r => { lastRates = r.table; render(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
