const express = require('express'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express();
app.use(express.json());
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DIR, { recursive: true });
let D = { people: [], items: [], loans: [], pw: null };
try { D = { ...D, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(D, null, 2));

const PW = () => D.pw || process.env.ADMIN_PASSWORD || '1234';
const uid = () => crypto.randomUUID().slice(0, 8);
const left = i => i.total - D.loans.filter(l => l.item === i.id).length;
const admin = (req, res, next) => req.get('x-admin') === PW() ? next() : res.status(401).json({ error: 'Mot de passe incorrect' });
const txt = v => String(v ?? '').trim().slice(0, 60);

// Public
app.get('/api/data', (req, res) => res.json({ people: D.people, items: D.items, loans: D.loans }));
app.post('/api/login', (req, res) => res.json({ ok: req.body.pw === PW() }));

app.post('/api/take', (req, res) => {
  const { p, item } = req.body, i = D.items.find(x => x.id === item);
  if (!i || !D.people.some(x => x.id === p)) return res.status(404).json({ error: 'Introuvable' });
  if (left(i) <= 0) return res.status(400).json({ error: 'Hors stock' });
  D.loans.push({ id: uid(), p, item, d: new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) });
  save(); res.json({ ok: true });
});

app.post('/api/return', (req, res) => {
  const n = D.loans.length;
  D.loans = D.loans.filter(l => l.id !== req.body.id);
  if (D.loans.length === n) return res.status(404).json({ error: 'Emprunt introuvable' });
  save(); res.json({ ok: true });
});

// Magasinier
app.post('/api/people', admin, (req, res) => {
  const p = { id: uid(), prenom: txt(req.body.prenom), nom: txt(req.body.nom), classe: txt(req.body.classe) };
  if (!p.prenom && !p.nom) return res.status(400).json({ error: 'Nom ou prénom requis' });
  D.people.push(p); save(); res.json(p);
});
app.delete('/api/people/:id', admin, (req, res) => {
  D.people = D.people.filter(p => p.id !== req.params.id);
  D.loans = D.loans.filter(l => l.p !== req.params.id);
  save(); res.json({ ok: true });
});
app.post('/api/items', admin, (req, res) => {
  const i = { id: uid(), nom: txt(req.body.nom), total: Math.max(1, parseInt(req.body.total) || 1) };
  if (!i.nom) return res.status(400).json({ error: 'Nom requis' });
  D.items.push(i); save(); res.json(i);
});
app.patch('/api/items/:id', admin, (req, res) => {
  const i = D.items.find(x => x.id === req.params.id);
  if (!i) return res.status(404).json({ error: 'Introuvable' });
  i.total = Math.max(1, i.total + (parseInt(req.body.delta) || 0));
  save(); res.json(i);
});
app.delete('/api/items/:id', admin, (req, res) => {
  if (D.loans.some(l => l.item === req.params.id)) return res.status(400).json({ error: 'Objet encore emprunté' });
  D.items = D.items.filter(i => i.id !== req.params.id); save(); res.json({ ok: true });
});
app.post('/api/password', admin, (req, res) => {
  const n = String(req.body.pw || '').trim();
  if (n.length < 4) return res.status(400).json({ error: '4 caractères minimum' });
  D.pw = n; save(); res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Logistique sur le port ' + PORT));
