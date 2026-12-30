# LumiVerse

Paroles synchronisées sur le bureau pour Windows et macOS. LumiVerse suit le lecteur que vous utilisez déjà et affiche les paroles dans une fenêtre flottante ou dans sa propre page de lecture.

## Aperçu

Captures de l'interface de l'application, avec les paroles d'exemple intégrées.

![Lecteur au premier lancement](docs/images/accueil.png)

![Choix du style de paroles avec aperçu en direct](docs/images/styles.png)

![Onglet Couleurs de la page Apparence](docs/images/couleurs.png)

## Fonctions

- Synchronisation mot par mot quand les paroles contiennent les temps de chaque mot, sinon ligne par ligne
- 33 styles d'affichage, palettes de couleurs, fond en arches, bruit et lueur des bords
- Plusieurs écrans, clics traversants, raccourcis clavier
- Éclairage : animations sur les périphériques RGB et ambiance assortie au style dans la pièce
- Import de fichiers `.lrc .yrc .srt .vtt .json .ttml .yaml`
- Interface en français et en anglais

## Installation

### Windows 10 et 11

Téléchargez l'installateur depuis la [dernière version publiée](https://github.com/mouchiro/lumiVerse/releases/latest). Lancez l'installateur `LumiVerse_1.15.1_x64-setup.exe`. Il n'est pas signé : si SmartScreen s'affiche, choisissez « Informations complémentaires » puis « Exécuter quand même ».

### macOS 15 et plus (Apple Silicon)

Construisez l'application sur un Mac avec `npm ci && npm run app:build`. Autorisez la dans Réglages Système, puis autorisez le contrôle de Spotify et Musique.

### Extension Chrome et Edge

1. Ouvrez `chrome://extensions` ou `edge://extensions` et activez le mode développeur.
2. Choisissez « Charger l'extension non empaquetée » et sélectionnez le dossier `extension`.
3. Dans LumiVerse, ouvrez « Réglages », onglet « Musique », et copiez le code d'association.
4. Collez le code dans l'extension puis associez.

## Paroles

La recherche interroge [LRCLIB](https://lrclib.net) puis [Better Lyrics](https://better-lyrics.boidu.dev). Elle leur envoie le titre, l'artiste, l'album et la durée du morceau. Elle peut être désactivée dans les réglages.

Tous les morceaux n'ont pas de temps par mot. Dans ce cas la ligne s'allume en entier. En cas de décalage, cliquez sur la ligne entendue avec « Caler au clic » ou utilisez `Ctrl+Shift+Haut` et `Ctrl+Shift+Bas`.

## Lumières

L'onglet « Lumières » pilote deux groupes. La recherche et l'animation démarrent avec l'application.

- **Périphériques du PC** : via [OpenRGB](https://openrgb.org) (licence GPL-2.0). Au premier lancement sous Windows, l'application télécharge la version 1.1 officielle depuis Codeberg, vérifie son empreinte SHA-256, puis la lance en arrière-plan. Un OpenRGB déjà ouvert avec son serveur SDK est utilisé tel quel. Seuls les appareils qu'OpenRGB reconnaît sont disponibles. Le micro Razer Seiren V3 Chroma (Windows uniquement) est piloté directement, sans OpenRGB, d'après le protocole publié dans [la pull request OpenRazer 2777](https://github.com/openrazer/openrazer/pull/2777) ; il est détecté au branchement et reprend son cycle de couleurs à l'arrêt. La carte mère et la mémoire demandent des droits administrateur et le pilote PawnIO, que l'application n'installe pas.
- **Ambiance de la pièce** : lampes WLED, Govee (LAN Control activé) et LIFX du même réseau local. Les couleurs et le mouvement suivent le style de paroles.

Les marques qui n'utilisent que leur propre application, le Bluetooth et Philips Hue ne sont pas pris en charge directement. À l'arrêt, les couleurs OpenRGB sont restaurées et WLED reprend son effet. Les lampes Govee et LIFX gardent la dernière couleur.

## Raccourcis

| Raccourci | Action |
|---|---|
| `Ctrl+Shift+L` | Afficher ou masquer les paroles |
| `Ctrl+Shift+Droite` et `Gauche` | Changer de style |
| `Ctrl+Shift+G` | Lueur des bords |
| `Ctrl+Shift+S` | Réglages |
| `F11` et `Échap` | Plein écran et masquage, fenêtre active |

## Limites

- L'installateur Windows est compilé depuis Linux et n'a pas été testé sur Windows.
- La version macOS n'a été ni compilée ni testée.
- L'extension et les services de paroles n'ont pas été testés sur les vrais sites.
- L'éclairage n'a été testé qu'avec des appareils simulés.
- Mise à jour automatique sur Windows au lancement (désactivable dans Réglages). Sur macOS, l'application prévient et le téléchargement reste manuel.

## Développement

Voir [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).
