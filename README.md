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
2. Render → **New → Web Service** → choisis le repo.
3. Build Command : `npm install` — Start Command : `npm start`.
4. Environment : `ADMIN_PASSWORD` (code professeur) et `MAG_PASSWORD` (code magasinier).
5. **Données** : sur le plan gratuit, les fichiers sont effacés à chaque redéploiement/redémarrage.
   Pour garder les données : ajoute un **Disk** (Mount Path `/var/data`) et la variable `DATA_DIR=/var/data`.
