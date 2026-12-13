const express = require('express'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express();
app.use(express.json());
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DIR, { recursive: true });
let D = { people: [], items: [], loans: [], log: [], pw: null };
try { D = { ...D, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(D, null, 2));

const PW = () => D.pw || process.env.ADMIN_PASSWORD || '1234';
const PWM = () => D.pwm || process.env.MAG_PASSWORD || '5678';
const lvl = req => { const h = req.get('x-admin'); return h === PW() ? 2 : h === PWM() ? 1 : 0; };
const uid = () => crypto.randomUUID().slice(0, 8);
const txt = v => String(v ?? '').trim().slice(0, 60);
const left = i => i.total - D.loans.filter(l => l.item === i.id).length;
const nm = p => p ? `${p.prenom} ${p.nom}`.trim() : '?';
const log = m => { D.log.unshift({ t: Date.now(), m }); D.log = D.log.slice(0, 150); };
const admin = (req, res, next) => lvl(req) === 2 ? next() : res.status(401).json({ error: 'Mot de passe incorrect' });

// Public
app.get('/api/data', (req, res) => res.json({
  people: D.people, items: D.items, loans: D.loans, log: lvl(req) >= 1 ? D.log : []
}));
app.post('/api/login', (req, res) => res.json({ ok: req.body.pw === (req.body.role === 'prof' ? PW() : PWM()) }));

app.post('/api/take', (req, res) => {
  const { p, item } = req.body, i = D.items.find(x => x.id === item), who = D.people.find(x => x.id === p);
  if (!i || !who) return res.status(404).json({ error: 'Introuvable' });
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
app.post('/api/password', admin, (req, res) => {
  const n = String(req.body.pw || '').trim();
  if (n.length < 4) return res.status(400).json({ error: '4 caractères minimum' });
  if (req.body.which === 'mag') D.pwm = n; else D.pw = n; save(); res.json({ ok: true });
});
app.post('/api/reset', admin, (req, res) => {
  if (req.body.what === 'all') { D.people = []; D.items = []; D.loans = []; }
  D.log = []; save(); res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Logistique sur le port ' + PORT));
