# Logistique

Prêt de matériel pour le lycée : espace utilisateur (nom/prénom) et espace magasinier (mot de passe) avec élèves, profs, stock, retards et historique.

## Local
```
npm install
npm start
```
Puis http://localhost:3000 — codes par défaut : professeur `1234`, magasinier `5678`.

## Render
1. Pousse ce dossier sur GitHub.
2. Render → **New → Web Service** (pas Static Site) → choisis le repo.
3. Build Command : `npm install` — Start Command : `npm start`.
4. Environment : `ADMIN_PASSWORD` (code professeur) et `MAG_PASSWORD` (code magasinier).

## Garder les données à chaque mise à jour
Sur Render gratuit, les fichiers sont effacés à chaque déploiement. Pour tout conserver :
1. Crée une base Postgres gratuite (ex. neon.tech ou supabase.com) et copie son adresse de connexion (`postgresql://...`).
2. Dans Render → Environment, ajoute `DATABASE_URL` avec cette adresse.
3. Redéploie : les tables se créent toutes seules et les données restent après chaque mise à jour.

Sauvegarde manuelle : Espace professeur → Réglages → Exporter / Importer.
