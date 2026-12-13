const express = require('express'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express();
app.use(express.json({ limit: '5mb' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'db.json');
let D = { people: [], items: [], loans: [], log: [], sanctions: [], pw: null, pwm: null };

// Stockage : base Postgres si DATABASE_URL existe (données conservées à chaque mise à jour), sinon fichier local.
let pool = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
} else fs.mkdirSync(DIR, { recursive: true });

async function loadDB() {
  if (pool) {
    await pool.query('CREATE TABLE IF NOT EXISTS store (id INT PRIMARY KEY, data JSONB NOT NULL)');
    const r = await pool.query('SELECT data FROM store WHERE id = 1');
    if (r.rows[0]) D = { ...D, ...r.rows[0].data };
  } else {
    try { D = { ...D, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  }
}
let busy = false, again = false;
async function persist() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    if (pool) await pool.query('INSERT INTO store (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = $1', [JSON.stringify(D)]);
    else fs.writeFileSync(FILE, JSON.stringify(D, null, 2));
  } catch (err) { console.error('Sauvegarde échouée :', err.message); }
  busy = false;
  if (again) { again = false; persist(); }
}
const save = () => { persist(); };

const PW = () => D.pw || process.env.ADMIN_PASSWORD || '1234';
const PWM = () => D.pwm || process.env.MAG_PASSWORD || '5678';
const lvl = req => { const h = req.get('x-admin'); return h === PW() ? 2 : h === PWM() ? 1 : 0; };
const uid = () => crypto.randomUUID().slice(0, 8);
const txt = v => String(v ?? '').trim().slice(0, 60);
const left = i => i.total - D.loans.filter(l => l.item === i.id).length;
const nm = p => p ? `${p.prenom} ${p.nom}`.trim() : '?';
const active = pid => D.sanctions.find(s => s.p === pid && !s.lifted && (s.until === 0 || s.until > Date.now()));
const log = m => { D.log.unshift({ t: Date.now(), m }); D.log = D.log.slice(0, 150); };
const admin = (req, res, next) => lvl(req) === 2 ? next() : res.status(401).json({ error: 'Mot de passe incorrect' });

// Public
app.get('/api/data', (req, res) => res.json({
  people: D.people, items: D.items, loans: D.loans, log: lvl(req) >= 1 ? D.log : [],
  sanctions: lvl(req) === 2 ? D.sanctions : D.sanctions.filter(s => active(s.p) === s)
}));
app.post('/api/login', (req, res) => {
  const prof = req.body.role === 'prof', ok = req.body.pw === (prof ? PW() : PWM());
  if (ok) { log(`Connexion ${prof ? 'professeur' : 'magasinier'}`); save(); }
  res.json({ ok });
});
app.post('/api/seen', (req, res) => {
  const p = D.people.find(x => x.id === req.body.p);
  if (p) { p.last = Date.now(); log(`${nm(p)} s'est connecté`); save(); }
  res.json({ ok: true });
});

app.post('/api/take', (req, res) => {
  const { p, item } = req.body, i = D.items.find(x => x.id === item), who = D.people.find(x => x.id === p);
  if (!i || !who) return res.status(404).json({ error: 'Introuvable' });
  const sc = active(p);
  if (sc) return res.status(403).json({ error: 'Emprunts bloqués : ' + sc.titre });
  if (left(i) <= 0) return res.status(400).json({ error: 'Hors stock' });
  D.loans.push({ id: uid(), p, item, t: Date.now(), d: new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) });
  log(`${nm(who)} a pris ${i.nom}`); save(); res.json({ ok: true });
});

app.post('/api/return', (req, res) => {
  const l = D.loans.find(x => x.id === req.body.id);
  if (!l) return res.status(404).json({ error: 'Emprunt introuvable' });
  D.loans = D.loans.filter(x => x.id !== l.id);
  log(`${nm(D.people.find(x => x.id === l.p))} a rendu ${D.items.find(x => x.id === l.item)?.nom || 'objet'}`);
  save(); res.json({ ok: true });
});

// Magasinier
app.post('/api/people', admin, (req, res) => {
  const p = { id: uid(), role: req.body.role === 'prof' ? 'prof' : 'eleve', prenom: txt(req.body.prenom), nom: txt(req.body.nom).toUpperCase(), classe: txt(req.body.classe).toUpperCase() };
  if (!p.prenom && !p.nom) return res.status(400).json({ error: 'Nom ou prénom requis' });
  D.people.push(p); log(`Ajout de ${nm(p)}`); save(); res.json(p);
});
app.delete('/api/people/:id', admin, (req, res) => {
  const p = D.people.find(x => x.id === req.params.id);
  D.people = D.people.filter(x => x.id !== req.params.id);
  D.loans = D.loans.filter(l => l.p !== req.params.id);
  if (p) log(`Suppression de ${nm(p)}`);
  save(); res.json({ ok: true });
});
app.post('/api/items', admin, (req, res) => {
  const i = { id: uid(), nom: txt(req.body.nom), total: Math.max(1, parseInt(req.body.total) || 1) };
  if (!i.nom) return res.status(400).json({ error: 'Nom requis' });
  D.items.push(i); log(`Ajout de ${i.total} × ${i.nom}`); save(); res.json(i);
});
app.patch('/api/items/:id', admin, (req, res) => {
  const i = D.items.find(x => x.id === req.params.id);
  if (!i) return res.status(404).json({ error: 'Introuvable' });
  const t = i.total + (parseInt(req.body.delta) || 0);
  if (t < 1 || t < i.total - left(i)) return res.status(400).json({ error: 'Impossible : objets empruntés' });
  i.total = t; save(); res.json(i);
});
app.delete('/api/items/:id', admin, (req, res) => {
  const i = D.items.find(x => x.id === req.params.id);
  if (D.loans.some(l => l.item === req.params.id)) return res.status(400).json({ error: 'Objet encore emprunté' });
  D.items = D.items.filter(x => x.id !== req.params.id);
  if (i) log(`Suppression de ${i.nom}`);
  save(); res.json({ ok: true });
});
app.post('/api/sanctions', admin, (req, res) => {
  const p = D.people.find(x => x.id === req.body.p), days = Math.max(0, parseInt(req.body.days) || 0);
  if (!p || !txt(req.body.titre)) return res.status(400).json({ error: 'Personne et titre requis' });
  D.sanctions.unshift({ id: uid(), p: p.id, type: txt(req.body.type), titre: txt(req.body.titre), raison: String(req.body.raison || '').trim().slice(0, 300), t: Date.now(), until: days ? Date.now() + days * 864e5 : 0 });
  log(`Sanction : ${nm(p)} — ${txt(req.body.titre)}`); save(); res.json({ ok: true });
});
app.post('/api/sanctions/:id/lift', admin, (req, res) => {
  const s = D.sanctions.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Introuvable' });
  s.lifted = true; log(`Sanction levée : ${nm(D.people.find(x => x.id === s.p))}`); save(); res.json({ ok: true });
});
app.get('/api/backup', admin, (req, res) => res.json({ people: D.people, items: D.items, loans: D.loans, log: D.log, sanctions: D.sanctions }));
app.post('/api/restore', admin, (req, res) => {
  const b = req.body;
  if (!Array.isArray(b.people) || !Array.isArray(b.items) || !Array.isArray(b.loans)) return res.status(400).json({ error: 'Fichier invalide' });
  D.people = b.people; D.items = b.items; D.loans = b.loans; D.log = b.log || []; D.sanctions = b.sanctions || [];
  save(); res.json({ ok: true });
});
app.post('/api/password', admin, (req, res) => {
  const n = String(req.body.pw || '').trim();
  if (n.length < 4) return res.status(400).json({ error: '4 caractères minimum' });
  if (req.body.which === 'mag') D.pwm = n; else D.pw = n; save(); res.json({ ok: true });
});
app.post('/api/reset', admin, (req, res) => {
  if (req.body.what === 'all') { D.people = []; D.items = []; D.loans = []; D.sanctions = []; }
  D.log = []; save(); res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
loadDB().then(() => app.listen(PORT, () => console.log('Logistique sur le port ' + PORT + (pool ? ' (base de données)' : ' (fichier local)'))))
  .catch(err => { console.error('Démarrage impossible :', err.message); process.exit(1); });
