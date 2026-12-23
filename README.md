# LumiVerse

Paroles animées et synchronisées sur le bureau. 31 styles, lueur des bords, palettes, plusieurs écrans, interface en français et en anglais.

## Installation

### Windows 10 et 11

1. Lancez `LumiVerse\_1.0.0\_x64-setup.exe`.
2. L'installateur n'est pas signé : si SmartScreen s'affiche, choisissez "Informations complémentaires" puis "Exécuter quand même".
3. WebView2 est téléchargé par l'installateur s'il manque.

### macOS 15+ (Apple Silicon)

Construisez l'application sur un Mac (`npm ci \&\& npm run app:build`) ou avec le workflow GitHub `build`. Elle n'est ni signée ni notarisée : au premier lancement, autorisez la dans Réglages Système, Confidentialité et sécurité. Autorisez aussi le contrôle de Spotify et Musique.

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

|Élément|Vérifié|
|-|-|
|Formats de paroles, synchronisation, stockage|Tests unitaires|
|Base SQLite, pont navigateur|Tests Rust|
|Écrans de l'interface|Test automatique dans Chromium|
|Lecture, pause, saut, fenêtre flottante|Application réelle sous Linux avec une extension simulée|
|Installateur Windows|Compilé depuis Linux, **jamais lancé sur Windows**|
|Sessions média Windows|Compilées, **non testées**|
|Version macOS|**Ni compilée ni testée**|
|Extension sur les vrais sites|**Non testée**, les sites peuvent changer leur page|
|Recherche LRCLIB|Testée avec des réponses simulées, **pas en ligne**|
|Plusieurs écrans, 60 images par seconde, longues sessions|**Non testés**|

## Limites connues

* Pas de mise à jour automatique : installez la nouvelle version par dessus.
* Les paroles en ligne ont presque toujours un temps par ligne. Le rythme des mots est alors estimé.
* Sans paroles correspondant au titre, à l'artiste et à la durée (à 4 s près), rien n'est inventé.
* La lueur entoure la fenêtre des paroles. Activez "Plein écran" pour entourer l'écran.

