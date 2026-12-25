# LumiVerse

Paroles animées et synchronisées sur le bureau. 33 styles, lueur des bords, palettes, plusieurs écrans, interface en français et en anglais.

## Lecteur

La page « Lecteur » affiche la pochette, les paroles qui se remplissent lettre par lettre et les commandes du lecteur en cours.

| Source | Lecture, pause, suivant, précédent | Position | Aléatoire, répétition |
|---|---|---|---|
| Windows | selon ce que l'application autorise | selon l'application | selon l'application |
| Extension navigateur | boutons du site, non testés sur les vrais sites | oui sauf Spotify Web | non |
| macOS (Spotify, Music) | oui, jamais testé | oui, jamais testé | non |

LumiVerse ne lit pas de fichiers lui-même : il pilote le lecteur que vous utilisez. Il n'y a pas de réglage du volume. Voir « Synchronisation mot par mot » pour le rythme des paroles.

## Interface

La fenêtre s'ouvre agrandie. Le repère de la barre latérale glisse vers l'onglet choisi, et la page part vers le haut dans un flou avant que la suivante arrive par le bas. Ces mouvements sont coupés si le système demande de réduire les animations.

## Vues du lecteur

La page « Lecteur » propose « Wordly » (les mots s'allument un par un, texte centré) et « Liner Wordly » (les lettres se remplissent, les autres lignes s'estompent). Ce sont des réalisations propres à LumiVerse, sans code de Liner.

## Fond halo, bruit et icônes

Dans « Palettes de couleurs » ou « Styles de paroles », « Fond halo » dessine des arches avec quatre couleurs au choix, pour tous les styles. Il remplit la fenêtre des paroles et masque la lueur des bords. Le curseur « Bruit » ajoute un grain sur le fond et les paroles.

Le style « Fisheye » affiche le mot chanté en grand et les mots précédents en arc, avec de petites icônes. Les icônes viennent d'une liste de mots anglais et français ; quand aucun mot ne correspond, une icône neutre évite que deux mots de suite restent sans image.

## Décalage des paroles

- Dans « Lecteur », cliquez sur une ligne au moment exact où vous l'entendez. Le réglage est gardé pour ce morceau.
- Les boutons de réglage fin ou Ctrl+Shift+Haut (plus tôt) et Ctrl+Shift+Bas (plus tard) ajustent par petits pas.
- « Réglages », section paroles : décalage global pour tous les morceaux (utile avec un casque Bluetooth) et, en option désactivée par défaut, un rythme deviné pour les morceaux sans temps par mot.

## Synchronisation mot par mot

LumiVerse cherche d'abord des paroles dont chaque mot a son propre temps : LRCLIB (format Lyricsfile), puis Better Lyrics (TTML, better-lyrics.boidu.dev). Le titre, l'artiste, l'album et la durée du morceau sont envoyés à ces services quand la recherche en ligne est activée.

Tous les morceaux n'ont pas de temps par mot. Sans eux, la ligne s'allume en entier au bon moment : aucun rythme n'est inventé. La mention sous les paroles indique le cas. Sans clé, Better Lyrics ne répond que pour les morceaux déjà dans son cache.

Vous pouvez aussi importer un fichier `.ttml`, `.yaml` (Lyricsfile), `.yrc` ou un LRC avec temps par mot.

## Fond uni

Dans « Palettes de couleurs » ou « Écrans », choisissez une couleur puis « Cacher mon fond d'écran ». La couleur remplit l'écran derrière vos fenêtres. Ctrl+Shift+L la retire.

## Installation

### Windows 10 et 11

1. Lancez `LumiVerse_1.6.0_x64-setup.exe`.
2. L'installateur n'est pas signé : si SmartScreen s'affiche, choisissez "Informations complémentaires" puis "Exécuter quand même".
3. WebView2 est téléchargé par l'installateur s'il manque.

### macOS 15+ (Apple Silicon)

Construisez l'application sur un Mac (`npm ci && npm run app:build`) ou avec le workflow GitHub `build`. Elle n'est ni signée ni notarisée : au premier lancement, autorisez la dans Réglages Système, Confidentialité et sécurité. Autorisez aussi le contrôle de Spotify et Musique.

### Extension navigateur (Chrome et Edge)

1. Décompressez `LumiVerse-extension.zip`.
2. Ouvrez `chrome://extensions` ou `edge://extensions`, activez le mode développeur, puis "Charger l'extension non empaquetée".
3. Dans LumiVerse, ouvrez Sources musicales et copiez le code d'association.
4. Cliquez sur l'icône de l'extension, collez le code, puis Associer.

## Utilisation

1. Lancez une musique. Elle apparaît dans Accueil et En cours.
2. Cliquez sur "Afficher les paroles flottantes".
3. Pour déplacer ou redimensionner la fenêtre : Écrans, désactivez "Clics traversants". Le menu de l'icône près de l'horloge permet aussi de la déverrouiller.
4. Pour vos propres paroles : Importer des paroles (`.lrc .yrc .srt .vtt .json`). Elles passent avant les paroles en ligne.

Raccourcis globaux par défaut : `Ctrl+Shift+L` (paroles), `Ctrl+Shift+Droite/Gauche` (style), `Ctrl+Shift+G` (lueur), `Ctrl+Shift+S` (réglages). Ils sont prioritaires sur les autres logiciels : modifiez les s'ils vous gênent. `F11` et `Échap` agissent quand une fenêtre LumiVerse a le focus.

## État des vérifications

| Élément | Vérifié |
|---|---|
| Formats de paroles, synchronisation, stockage | Tests unitaires |
| Base SQLite, pont navigateur | Tests Rust |
| Écrans de l'interface | Test automatique dans Chromium |
| Lecture, pause, saut, fenêtre flottante | Application réelle sous Linux avec une extension simulée |
| Installateur Windows | Compilé depuis Linux, **jamais lancé sur Windows** |
| Sessions média Windows | Compilées, **non testées** |
| Version macOS | **Ni compilée ni testée** |
| Extension sur les vrais sites | **Non testée**, les sites peuvent changer leur page |
| Recherche LRCLIB et Better Lyrics | Testée avec des réponses simulées, **pas en ligne** |
| Plusieurs écrans, 60 images par seconde, longues sessions | **Non testés** |

## Limites connues

- Pas de mise à jour automatique : installez la nouvelle version par dessus.
- Beaucoup de paroles en ligne n'ont qu'un temps par ligne. La ligne est alors affichée en entier.
- Sans paroles correspondant au titre, à l'artiste et à la durée (à 4 s près), rien n'est inventé.
- La lueur entoure la fenêtre des paroles. Activez "Plein écran" pour entourer l'écran.
- Les 33 styles sont des créations originales. Les 31 premiers portent les noms demandés, les 8 ajoutés en 1.1 s'inspirent des mises en page vues dans la galerie VoxelVerse sans les reproduire.
