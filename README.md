# Zen & Roll HACCP

Deux rubriques permettent de photographier les étiquettes des produits et de relever les températures. L’interface fonctionne sur téléphone et ordinateur, sans compilation. Le site peut s’ajouter à l’écran d’accueil depuis le menu de partage ou d’installation du navigateur.

**La démo démarre sans équipement.** Les neuf photos d’exemple et les essais restent dans le navigateur. Passer au compte Google ouvre un registre distinct. Pour utiliser le registre du restaurant, attendez que le menu du compte affiche le compte Google choisi.

## Publier l’interface sur GitHub Pages

L’adresse prévue est [https://zenandrollhaccp.github.io/](https://zenandrollhaccp.github.io/). Elle suppose que le compte ou l’organisation GitHub du restaurant porte le nom `zenandrollHACCP`, avec un dépôt nommé `zenandrollhaccp.github.io` en minuscules. Avec un autre compte, l’adresse du site change. Utilisez alors le véritable domaine dans Google Cloud et adaptez le lien canonique de `index.html`.

1. Préparez le client Google ci-dessous. Laisser son identifiant vide permet d’essayer la démo avant de le configurer.
2. Décompressez l’archive. Placez tout son contenu à la racine du dépôt, y compris `index.html`, `config.js`, les autres scripts, `media/`, le manifeste, la feuille de style et `.nojekyll`. Si vous travaillez depuis le projet source, ces fichiers se trouvent dans `dist/`.
3. Dans **Settings → Pages**, choisissez **Deploy from a branch**, la branche `main` et le dossier `/ (root)`. Enregistrez et activez **Enforce HTTPS**. Vérifiez l’adresse indiquée par GitHub.
4. Sur téléphone, ouvrez le site dans Safari ou Chrome. Les modules JavaScript ont besoin d’un serveur. Pour un essai local, exécutez `python3 -m http.server 8080` dans le dossier contenant `index.html` et ouvrez [localhost](http://localhost:8080/).

Les fichiers publiés sont accessibles au public. Gardez les photos réelles, les relevés, les exports, les comptes et les secrets hors du dépôt. Réservez ce domaine au registre et limitez les personnes qui peuvent modifier le site. Vérifiez que l’usage prévu respecte les [conditions de GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/github-pages-limits), notamment les restrictions d’usage commercial.

## Configurer Google une seule fois

1. Dans la [console Google Cloud](https://console.cloud.google.com/), créez ou sélectionnez un projet contrôlé par le restaurant. Activez les deux API [Google Drive](https://console.cloud.google.com/apis/library/drive.googleapis.com) et [Google Sheets](https://console.cloud.google.com/apis/library/sheets.googleapis.com).
2. Dans **Google Auth Platform**, renseignez le nom **Zen & Roll HACCP**, le contact et l’audience. En mode test externe, ajoutez le compte du gérant aux utilisateurs de test. Vérifiez l’accès aux données avec la seule autorisation `https://www.googleapis.com/auth/drive.file`. Elle couvre les fichiers utilisés avec l’application, y compris le classeur.
3. Dans [Clients](https://console.cloud.google.com/auth/clients), créez un client OAuth de type **Application Web**. Ajoutez `https://zenandrollhaccp.github.io` aux **origines JavaScript autorisées**, sans barre oblique finale ni chemin. Pour les essais locaux, ajoutez séparément `http://localhost:8080`. L’autorisation s’ouvre dans une fenêtre Google.
4. Copiez l’**identifiant client public** se terminant par `.apps.googleusercontent.com` entre les apostrophes de `googleClientId` dans `config.js`. Ne publiez jamais de secret client, mot de passe, clé privée ou jeton. L’identifiant public suffit. Publiez le fichier mis à jour.
5. Pour essayer la connexion dans un seul navigateur sans modifier le fichier, ouvrez **Mode démo → Connecter Google Drive** et entrez le même identifiant public. Ajoutez alors aussi l’origine exacte indiquée à l’écran dans Google Cloud.

## Première connexion du gérant

Choisissez **Connexion Google**, puis **Continuer avec Google**. Sélectionnez le compte du restaurant et autorisez l’accès. S’il n’y a aucun registre associé à ce compte et à ce projet Google, vérifiez l’identité affichée et touchez **Créer mon registre**. Faites cette première création depuis un seul appareil. Aucun lien Drive à recopier.

Le site crée le dossier privé **Zen & Roll HACCP** dans Mon Drive. Il contient le sous-dossier **Étiquettes produits** et un seul classeur **Zen & Roll HACCP – Registre**.

| Onglet du classeur | Données enregistrées |
| --- | --- |
| Produits | Heure, nom du produit, lot, identifiant et lien privé de la photo |
| Températures | Heure, nom lors du relevé, valeur numérique en °C, observation et identifiant de l’équipement |
| Équipements | Heure, nom, identifiant stable de l’appareil et état actif ou archivé. Le dernier changement détermine l’état actuel. |

Chaque ligne a un identifiant unique, un horodatage UTC et la date et l’heure de Paris. Les photos sont réencodées en JPEG, à 2 048 pixels au maximum sur le côté long. Vérifiez la lisibilité des petites mentions après enregistrement.

## Retrouver les données et gérer les accès

- **Autre appareil.** Rouvrez le même site et choisissez le même compte Google. L’application recherche des marqueurs privés dans Drive, vérifie les identifiants puis lit le classeur. Les fiches de produits pointent vers les photos par leur identifiant Drive. Les liens **Ouvrir le classeur Google Sheets** et **Ouvrir les photos dans Drive** se trouvent dans le menu du compte.
- **Un compte propriétaire.** Le lien public du site ne donne aucun droit sur le registre. Un autre compte autorisé par Google a son propre espace. Cette version ne gère pas des accès salariés distincts au même registre. Conservez l’accès Drive en mode restreint et ne partagez pas le mot de passe.
- **Un seul projet Google.** Conservez le même projet et le même client OAuth sur tous les appareils. Si vous changez d’hébergement, ajoutez la nouvelle origine à ce client. Un autre projet ou un compte différent peut ne pas retrouver les fichiers. Si une nouvelle création est proposée alors que vous avez un registre, fermez la fenêtre et vérifiez le compte et le projet avant de poursuivre.
- **Fichier renommé ou déplacé.** Les noms dans Drive peuvent changer. Gardez le classeur et le répertoire des photos ensemble dans le dossier créé, et chaque photo dans le répertoire prévu. Si un élément manque, est partagé, déplacé ou dans la corbeille, restaurez son emplacement et son accès privé. Une copie manuelle n’a pas les mêmes identifiants. Préservez les noms des onglets et les colonnes du classeur.
- **Registre de la version précédente.** Les marqueurs d’origine sont conservés. Si le classeur a encore ses deux onglets initiaux, le site ajoute l’onglet Équipements et la colonne H des températures après vérification. Il garde les relevés et reprend les noms déjà saisis. Une structure ambiguë interrompt la mise à jour.

## Au quotidien

1. Dans **Températures → Ajouter un équipement**, nommez un premier appareil. Ajoutez autant de lignes que nécessaire, puis choisissez **Enregistrer la liste**. Aucun relevé initial n’est requis. **Gérer** permet ensuite de renommer, archiver et réactiver les équipements. Les anciens noms restent visibles dans les relevés d’origine.
2. Choisissez **Relever**. Saisissez les températures mesurées avec une virgule ou un point et une décimale au maximum. Les cases vides sont ignorées. L’observation facultative concerne tous les relevés de cette saisie. L’historique se filtre par date et par équipement, y compris après archivage.
3. Dans **Produits → Ajouter une photo**, photographiez une étiquette ou choisissez une image existante. Le produit et le lot sont facultatifs. Les renseigner permet ensuite une recherche par texte. Touchez une fiche puis sa photo pour agrandir les petits caractères.

## Synchronisation et sauvegarde

Chaque saisie est d’abord écrite dans IndexedDB sur l’appareil. Les envois sont séparés par compte. Une photo est envoyée avant sa ligne dans Sheets. Chaque nouvelle tentative reprend le même identifiant et vérifie les lignes déjà reçues. L’envoi local est retiré après confirmation. Le cache de l’interface exclut les échanges avec Google.

**À synchroniser** signifie que les données ne sont pas encore confirmées dans Google. En cas de coupure pendant une session ouverte, gardez les données du navigateur. La synchronisation reprend au retour du réseau avec l’application ouverte ou avec **Synchroniser maintenant**. Après fermeture, rechargement ou expiration du jeton, reconnectez le même compte en ligne sur ce même appareil. Le jeton reste en mémoire pendant la session. N’effacez pas le stockage du navigateur tant que des envois sont en attente.

**Avant le premier service**, faites un essai avec un appareil, une température et une étiquette fictive. Vérifiez le classeur et l’image depuis un deuxième appareil connecté au même compte. Faites aussi un essai de reprise après coupure. Téléchargez régulièrement une copie indépendante du dossier photo et du classeur et vérifiez qu’elle est lisible.

Le parcours de saisie local a été testé dans un navigateur. Les tests de synchronisation ont utilisé des réponses Google simulées. La connexion réelle au compte du restaurant reste à valider avant utilisation en cuisine.

## Documentation officielle

- [Publication d’un site GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Origines JavaScript du client Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid?hl=fr)
- [Autorisation et renouvellement de l’accès](https://developers.google.com/identity/oauth2/web/guides/use-token-model?hl=fr)
- [Accès limité aux fichiers de l’application](https://developers.google.com/workspace/drive/api/guides/api-specific-auth?hl=fr)
- [Propriétés privées des fichiers Drive](https://developers.google.com/workspace/drive/api/guides/properties?hl=fr)
- [Autorisations de Google Sheets](https://developers.google.com/workspace/sheets/api/scopes?hl=fr)

La police DM Sans est distribuée sous licence SIL Open Font License, incluse dans `media/OFL.txt`.
