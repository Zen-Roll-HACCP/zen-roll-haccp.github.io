# Zen & Roll HACCP

Deux rubriques permettent de photographier les étiquettes des produits et de relever les températures. L’interface fonctionne sur téléphone et ordinateur, sans compilation. Le site peut s’ajouter à l’écran d’accueil depuis le menu de partage ou d’installation du navigateur.

**La connexion Google est obligatoire.** Un registre neuf démarre sans produits ni équipements. Les anciens essais réalisés hors du registre Google restent séparés sur l’appareil et ne sont jamais transférés dans Drive.

## Mettre à jour un site existant

Cette mise à jour est cumulative. Vous pouvez l’installer directement sur le site qui proposait encore des exemples, même si vous n’avez pas installé les corrections et la corbeille.

1. Depuis le site actuel, terminez les synchronisations en attente sur chaque appareil. Conservez une copie de sauvegarde du classeur et des photos, puis fermez les anciens onglets du site.
2. Sur GitHub, gardez le même dépôt et le même chemin. Décompressez l’archive de mise à jour et déposez ses fichiers au niveau de `index.html` en remplaçant les anciennes versions. Copiez aussi le nouveau fichier `session.js`. L’archive de mise à jour laisse `config.js` et `media/` intacts. Les neuf anciennes images d’exemple ne sont plus chargées ni mises en cache et peuvent rester dans ce répertoire. Si vous utilisez l’archive complète, conservez votre `config.js` déjà configuré.
3. Quand GitHub Pages a publié les changements, rouvrez le site à la même adresse et reconnectez **le même compte Google** avec **le même identifiant client**. Les corrections utilisent l’autorisation Drive existante. Si l’identifiant était enregistré uniquement dans le navigateur, utilisez le même navigateur et conservez ses données.
4. Le site vérifie le classeur puis ajoute l’onglet **Modifications** et les colonnes I et J des onglets **Produits** et **Températures**. Une ancienne ligne sans statut reste active. Les lignes précédentes et les images d’origine sont conservées. Si le site propose de recréer un registre déjà existant, arrêtez-vous et vérifiez le compte et l’identifiant client.
5. Pour vérifier la reprise de session, ouvrez **Températures** puis actualisez la page dans le même onglet. Le registre doit se rouvrir sans autre fenêtre Google si l’autorisation est encore valide. Sur le compte de test, corrigez un lot et un relevé fictifs. Supprimez-les, rechargez le site et restaurez-les. Après synchronisation, contrôlez les valeurs dans le classeur et sur un autre appareil.

## Première installation sur GitHub Pages

Pour le dépôt actuel, l’adresse est [Zen & Roll HACCP sur GitHub Pages](https://zen-roll-haccp.github.io/zenandrollhaccp.github.io/). L’origine à déclarer dans Google Cloud est `https://zen-roll-haccp.github.io`. Elle reste identique si le site est publié à la racine du même domaine. Les données locales du navigateur sont liées au chemin complet du site.

1. Préparez le client Google ci-dessous. Si son identifiant est vide, le premier écran propose **Configurer Google**.
2. Décompressez l’archive. Placez tout son contenu à la racine du dépôt, y compris `index.html`, `config.js`, les autres scripts, `media/`, le manifeste, la feuille de style et `.nojekyll`. Si vous travaillez depuis le projet source, ces fichiers se trouvent dans `dist/`.
3. Dans **Settings → Pages**, choisissez **Deploy from a branch**, la branche `main` et le dossier `/ (root)`. Enregistrez et activez **Enforce HTTPS**. Vérifiez l’adresse indiquée par GitHub.
4. Sur téléphone, ouvrez le site dans Safari ou Chrome. Les modules JavaScript ont besoin d’un serveur. Pour un essai local, exécutez `python3 -m http.server 8080` dans le dossier contenant `index.html` et ouvrez [localhost](http://localhost:8080/).

Les fichiers publiés sont accessibles au public. Gardez les photos réelles, les relevés, les exports, les comptes et les secrets hors du dépôt. Réservez ce domaine au registre et limitez les personnes qui peuvent modifier le site. Vérifiez que l’usage prévu respecte les [conditions de GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/github-pages-limits), notamment les restrictions d’usage commercial.

## Configurer Google une seule fois

1. Dans la [console Google Cloud](https://console.cloud.google.com/), créez ou sélectionnez un projet contrôlé par le restaurant. Activez les deux API [Google Drive](https://console.cloud.google.com/apis/library/drive.googleapis.com) et [Google Sheets](https://console.cloud.google.com/apis/library/sheets.googleapis.com).
2. Dans **Google Auth Platform**, choisissez l’audience. En mode **Externe** avec le statut **Test**, ajoutez le compte du gérant aux testeurs. L’autorisation Drive expire au bout de sept jours et peut être renouvelée. Pour un nouveau projet utilisé par un seul compte, le mode **Personnel** réserve l’accès au compte qui crée l’application, sans expiration de test à sept jours. Google ne permet pas de convertir une application externe existante en application personnelle. Vérifiez l’accès aux données avec la seule autorisation `https://www.googleapis.com/auth/drive.file`. Elle couvre les fichiers utilisés avec l’application, y compris le classeur.
3. Dans [Clients](https://console.cloud.google.com/auth/clients), créez un client OAuth de type **Application Web**. Ajoutez `https://zen-roll-haccp.github.io` aux **origines JavaScript autorisées**, sans barre oblique finale ni chemin. Pour les essais locaux, ajoutez séparément `http://localhost:8080`. L’autorisation s’ouvre dans une fenêtre Google.
4. Copiez l’**identifiant client public** se terminant par `.apps.googleusercontent.com` entre les apostrophes de `googleClientId` dans `config.js`. Ne publiez jamais de secret client, mot de passe, clé privée ou jeton. L’identifiant public suffit. Publiez le fichier mis à jour.
5. Pour configurer un navigateur sans changer le fichier, laissez `googleClientId` vide. Touchez **Configurer Google**, saisissez le même identifiant public et validez. L’origine affichée doit être déclarée dans Google Cloud. **Configuration Google** permet ensuite de corriger cet identifiant depuis l’écran de connexion.

## Première connexion du gérant

Sur le téléphone du restaurant, vous pouvez cocher **Mémoriser ce compte sur cet appareil**. Choisissez **Continuer avec Google**. Sélectionnez le compte du restaurant et autorisez l’accès. S’il n’y a aucun registre associé à ce compte et à ce projet Google, vérifiez l’identité affichée et touchez **Créer mon registre**. Faites cette première création depuis un seul appareil. Aucun lien Drive à recopier.

Le site crée le dossier privé **Zen & Roll HACCP** dans Mon Drive. Il contient le sous-dossier **Étiquettes produits** et un seul classeur **Zen & Roll HACCP – Registre**.

| Onglet du classeur | Données enregistrées |
| --- | --- |
| Produits | Heure, nom du produit, lot, identifiant et lien privé de la photo |
| Températures | Heure, nom lors du relevé, valeur numérique en °C, observation et identifiant de l’équipement |
| Équipements | Heure, nom, identifiant stable de l’appareil et état actif ou archivé. Le dernier changement détermine l’état actuel. |
| Modifications | Date de l’opération, type de changement, fiche concernée, motif éventuel, valeurs avant et après, identifiants des photos ou des équipements |

Chaque ligne a un identifiant unique, un horodatage UTC et la date et l’heure de Paris. Les photos sont réencodées en JPEG, à 2 048 pixels au maximum sur le côté long. Vérifiez la lisibilité des petites mentions après enregistrement.

## Retrouver sa session

| Situation | Comportement |
| --- | --- |
| Actualisation du même onglet | Le site vérifie le compte et les identifiants du registre auprès de Google puis rouvre Produits ou Températures, tant que l’autorisation est valide. Cette reprise fonctionne aussi avec la case décochée. |
| Autorisation arrivée à échéance ou refusée par Google | Utilisez **Continuer avec Google** ou **Se reconnecter**. Le compte déjà utilisé est proposé si son adresse est disponible. Google peut demander une confirmation. |
| Nouvel onglet ou réouverture après fermeture | Si vous avez coché la case, le navigateur peut proposer le dernier compte pendant 30 jours à compter de la dernière connexion manuelle. L’accès à Drive nécessite une autorisation valide. |
| Changement de compte | Sur l’écran de connexion, choisissez **Utiliser un autre compte**. Une fois connecté, passez par **Compte et données → Se déconnecter**. Les envois en attente restent associés au compte initial. |

Le site utilise la durée fournie par Google et garde une marge de 30 secondes. Un rafraîchissement ne repousse pas l’échéance. L’autorisation temporaire est chiffrée dans le stockage de session de l’onglet. La clé non exportable reste dans IndexedDB. Le site conserve séparément une préférence de compte chiffrée, uniquement dans l’onglet par défaut et pendant 30 jours sur l’appareil si la case est cochée. Aucun jeton de renouvellement ni mot de passe n’est enregistré.

Le stockage dépend du navigateur et peut être effacé ou bloqué, notamment en navigation privée. Le chiffrement local ne protège pas contre un script malveillant hébergé sur le même domaine. Réservez ce domaine au registre, contrôlez les accès au dépôt et déconnectez-vous sur un appareil partagé. **Se déconnecter** oublie le compte pour le site dans ce navigateur. La session Google du téléphone reste indépendante.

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

## Corriger ou supprimer une saisie

- Dans **Produits**, touchez la fiche puis **Modifier**. Corrigez le nom ou le lot. Pour changer l’image, choisissez **Remplacer**. L’image précédente reste dans Drive après synchronisation.
- Dans **Températures**, touchez une ligne dans **Historique des relevés**, puis **Modifier**. Vous pouvez changer la valeur, l’observation et l’appareil concerné. Le suivi de chaque appareil utilise son dernier relevé actif.
- Renseignez si utile le motif de la correction et choisissez **Enregistrer les modifications**. La date et l’heure de saisie d’origine restent inchangées. Sur la fiche, **Historique des modifications** indique ce qui a changé et quand.
- Pour écarter une erreur ou un doublon, ouvrez la fiche, touchez **Supprimer** et confirmez. **Corbeille** apparaît dans la rubrique concernée dès qu’elle contient au moins une fiche supprimée. Ouvrez la fiche puis touchez **Restaurer** pour la réintégrer.

La corbeille appartient au site. Dans le classeur, la colonne I indique **Corbeille** pour les lignes exclues du suivi. La colonne J identifie leur dernière modification. Le site ne vide jamais cette corbeille et conserve les photos supprimées ou remplacées dans le dossier Drive. Elles continuent donc à occuper de l’espace.

Faites les corrections depuis le site pour garder leur historique. Le propriétaire du classeur peut modifier le fichier directement, y compris le journal. Préservez les colonnes et les noms d’onglets. Évitez les tris manuels pendant une synchronisation et la modification simultanée d’une même fiche sur deux appareils. En cas de corrections concurrentes du même champ, la dernière écriture reçue peut l’emporter.

## Synchronisation et sauvegarde

Chaque saisie est d’abord écrite dans IndexedDB sur l’appareil. Les envois sont séparés par compte. Une photo est envoyée avant sa ligne dans Sheets. Chaque nouvelle tentative reprend le même identifiant et vérifie les lignes déjà reçues. L’envoi local est retiré après confirmation. Le cache de l’interface exclut les échanges avec Google.

**À synchroniser** signifie que les données ne sont pas encore confirmées dans Google. En cas de coupure pendant une session ouverte, gardez les données du navigateur. La synchronisation reprend au retour du réseau avec l’application ouverte ou avec **Synchroniser maintenant**. Si le site demande une nouvelle connexion, sélectionnez le même compte en ligne sur ce même appareil. Lors d’une reprise interrompue, choisissez **Reprendre la session** une fois le réseau revenu. N’effacez pas le stockage du navigateur tant que des envois sont en attente.

**Avant le premier service**, faites un essai avec un appareil, une température et une étiquette fictive. Vérifiez le classeur et l’image depuis un deuxième appareil connecté au même compte. Faites aussi un essai de reprise après coupure. Téléchargez régulièrement une copie indépendante du dossier photo et du classeur et vérifiez qu’elle est lisible.

La reprise après actualisation, la déconnexion et les actions sur les fiches ont été testées dans un navigateur. Les tests d’autorisation et de synchronisation ont utilisé des réponses Google simulées. La connexion réelle au compte du restaurant reste à valider avant utilisation en cuisine.

## Documentation officielle

- [Publication d’un site GitHub Pages](https://docs.github.com/fr/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Audience et mode de publication Google](https://support.google.com/cloud/answer/15549945)
- [Origines JavaScript du client Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid?hl=fr)
- [Autorisation et renouvellement de l’accès](https://developers.google.com/identity/oauth2/web/guides/use-token-model?hl=fr)
- [Accès limité aux fichiers de l’application](https://developers.google.com/workspace/drive/api/guides/api-specific-auth?hl=fr)
- [Propriétés privées des fichiers Drive](https://developers.google.com/workspace/drive/api/guides/properties?hl=fr)
- [Autorisations de Google Sheets](https://developers.google.com/workspace/sheets/api/scopes?hl=fr)

La police DM Sans est distribuée sous licence SIL Open Font License, incluse dans `media/OFL.txt`.
