# Playground

Playground est un prototype de lobby de jeux avec une liste d’amis, un avatar personnalisable et un système local de création de compte et de connexion.

## Prérequis

- Node.js 20 ou plus récent (Node.js 24 a également été testé).
- npm, fourni avec Node.js.
- Un navigateur récent avec WebGL pour afficher l’avatar 3D.

## Installation sur une nouvelle machine

1. Récupère le dépôt puis ouvre son dossier :

   ```sh
   git clone https://github.com/arthur0s-learning/jeux_.git
   cd jeux_
   ```

2. Installe les dépendances :

   ```sh
   npm install
   ```

3. Crée le fichier local de configuration à partir du modèle :

   ```sh
   cp .env.example .env
   ```

   Sous Windows PowerShell, utilise plutôt :

   ```powershell
   Copy-Item .env.example .env
   ```

4. Ouvre `.env` et remplace les valeurs d’exemple par tes propres identifiants de développement :

   | Variable | Usage |
   | --- | --- |
   | `DEV_USERNAME` | Pseudo du compte de développement précréé. |
   | `DEV_EMAIL` | Adresse utilisée pour se connecter à ce compte. |
   | `DEV_PASSWORD` | Mot de passe du compte, au moins 10 caractères. |
   | `PORT` | Port HTTP local, 3000 par défaut. |
   | `NODE_ENV` | Laisse `development` pour une utilisation locale. |

   Ne partage pas le fichier `.env` et ne le committe pas : il contient des identifiants et est ignoré par Git. N’utilise pas le mot de passe d’exemple en dehors d’un test local.

5. Lance le serveur :

   ```sh
   npm run dev
   ```

   Cette commande redémarre automatiquement le serveur à chaque modification. Tu peux aussi utiliser `npm start` pour un lancement sans surveillance automatique.

6. Ouvre [http://localhost:3000](http://localhost:3000) dans ton navigateur.

Le serveur charge `.env` au démarrage. Il crée le compte défini par `DEV_*` s’il n’existe pas encore. À chaque démarrage, le pseudo et le mot de passe de ce compte sont resynchronisés depuis `.env` ; modifier ces valeurs change donc les identifiants de connexion du compte de développement.

## Utiliser les comptes

- Sélectionne **Connexion** pour te connecter avec le pseudo ou l’adresse e-mail et le mot de passe.
- Sélectionne **Créer un compte** pour enregistrer un nouveau pseudo, une adresse e-mail et un mot de passe d’au moins 10 caractères.
- Le formulaire crée la session après l’inscription. Le bouton de compte dans l’en-tête permet ensuite de se déconnecter.
- Les mots de passe des comptes créés sont hachés avec `scrypt` avant leur stockage.
- Le serveur utilise un cookie de session `HttpOnly` et `SameSite=Lax`. Les sessions sont conservées en mémoire et expirent après 7 jours ; elles prennent fin lors d’un redémarrage du serveur. Les comptes restent enregistrés.

Les données des comptes sont conservées localement dans `data/users.json`, créé automatiquement et ignoré par Git. Pour transférer les comptes créés vers une autre machine, arrête le serveur puis copie ce fichier de manière sécurisée. Transfère aussi `.env` de manière sécurisée si tu veux retrouver le compte de développement. Ne place ni l’un ni l’autre dans un dépôt public.

## Rôles et administration

- Les nouveaux comptes reçoivent le rôle **Joueur**. Les rôles possibles sont Joueur, Modérateur et Administrateur.
- Le compte associé à `DEV_EMAIL` est le compte administrateur principal. Son identifiant stable est conservé dans `data/users.json` ; le serveur retrouve le compte existant par son adresse configurée au lieu d’en créer un autre.
- Seul l’administrateur principal peut nommer un autre administrateur. Les administrateurs peuvent attribuer les rôles Joueur et Modérateur. Le compte principal ne peut pas être rétrogradé et le serveur protège le dernier administrateur.
- Le panneau **Administration** permet de consulter les comptes, rechercher par pseudo, gérer les rôles et consulter l’historique des changements et sanctions. Les contrôles sont vérifiés côté serveur.
- Un administrateur peut bannir un compte Joueur ou Modérateur pendant 1 heure, 24 heures, 7 jours, 30 jours ou définitivement, avec un motif facultatif. Le bannissement s’applique à toute la plateforme, est enregistré dans `data/users.json`, invalide les sessions et ferme les connexions de jeu. Il est possible de le lever depuis la fiche du compte. Les comptes administrateurs, y compris le principal, ne peuvent pas être bannis.
- Dans **Island Life** et **Color Block**, un administrateur présent dans la même partie peut se sélectionner lui-même ou sélectionner un autre joueur pour activer/désactiver le vol, l’invisibilité, l’immobilisation ou la vitesse accrue. Il peut aussi se téléporter vers un autre joueur. En vol, Espace monte et Ctrl descend. Le serveur vérifie le rôle, la cible et les déplacements.
- Les modérateurs n’ont pas accès aux sanctions ni aux commandes en jeu.

## Island Life

- Le bouton **Métiers** permet de choisir parmi trois carrières : coursier, gardien du parc et secouriste. Chaque carrière a un lieu de départ et des missions qui conduisent vers les objectifs de l’île.
- Approche-toi de la destination puis utilise **E** ou le bouton **Interagir** pour valider l’étape. La position et la progression sont vérifiées par le serveur ; les récompenses sont ajoutées au solde du compte, avec une limite de cinq missions par carrière et par jour.
- La progression de carrière et les récompenses sont enregistrées avec le compte. Une session Island Life active est nécessaire pour commencer et valider les missions.

## Autres pages utiles

- La lobby est servie à la racine : [http://localhost:3000/](http://localhost:3000/).
- Chaque compte a un profil public à partager, avec sa biographie, ses amis confirmés et un QR code accessible depuis la lobby ou l’accueil.
- L’aperçu 3D du personnage est accessible sur [http://localhost:3000/character.html](http://localhost:3000/character.html).
- La personnalisation de l’avatar est accessible depuis le bouton de profil de la lobby.

## Configuration facultative

- `PORT` change le port d’écoute. Modifie cette variable dans `.env`, puis redémarre le serveur.
- `AUTH_USERS_FILE` permet de choisir un autre chemin pour le fichier JSON des comptes. Par défaut, le stockage est `data/users.json` dans le projet.
- Les valeurs déjà présentes dans l’environnement du processus prennent priorité sur celles de `.env`.

## Dépannage

### Le port est déjà utilisé

Si le serveur affiche `EADDRINUSE`, un autre processus écoute déjà sur le port configuré. Arrête cette ancienne instance ou choisis un autre `PORT` dans `.env`, puis relance `npm start`.

### La page ne s’ouvre pas

Vérifie que la fenêtre du terminal affiche `Serveur disponible`, que le navigateur utilise le même port que `PORT` et que `npm install` s’est terminé sans erreur.

### Le compte de développement ne fonctionne pas

Vérifie `DEV_EMAIL`, `DEV_USERNAME` et `DEV_PASSWORD` dans `.env`, puis redémarre le serveur. Le pseudo ou l’e-mail peuvent être utilisés pour se connecter.

## Limites du prototype

Cette version est prévue pour le développement local : le serveur HTTP n’active pas HTTPS lui-même, les sessions sont en mémoire et les comptes sont conservés dans un fichier JSON local. Pour une mise en ligne, utilise HTTPS et remplace le stockage local par une base de données et une gestion de sessions adaptée. Ne rends pas ce prototype publiquement accessible sans ces protections.
