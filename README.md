# Logistique

Prêt de matériel : connexion utilisateur (nom/prénom) ou magasinier (mot de passe).

## Local
```
npm install
npm start
```
Puis http://localhost:3000 — mot de passe magasinier par défaut : `1234`.

## Render
1. Pousse ce dossier sur GitHub.
2. Render → **New → Web Service** → choisis le repo.
3. Build Command : `npm install` — Start Command : `npm start`.
4. Environment : `ADMIN_PASSWORD` = ton mot de passe.
5. **Données** : sur le plan gratuit, les fichiers sont effacés à chaque redéploiement/redémarrage.
   Pour garder les données : ajoute un **Disk** (Mount Path `/var/data`) et la variable `DATA_DIR=/var/data`.
