# Développement

## Prérequis

Node 22+, Rust stable, et les [prérequis Tauri 2](https://v2.tauri.app/start/prerequisites/) du système.

## Commandes

| Commande | Rôle |
|---|---|
| `npm ci` | dépendances |
| `npm run app:dev` | mode développement |
| `npm run app:build` | version de production et installateur |
| `npm test` | tests unitaires |
| `npm run build && CHROME_PATH=... npm run test:ui` | test de l'interface |
| `cargo test --manifest-path src-tauri/Cargo.toml` | tests Rust |

La version se change dans `package.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml`.

## Architecture

```
src/core       parsers, horloge de lecture, fournisseurs de paroles, couleurs (sans interface)
src/engine     rendu : typographie en canvas 2D, puis shaders WebGL2
src/state      réglages (Zustand), contrôleur de la fenêtre principale
src/platform   accès à Tauri, avec un repli navigateur pour le développement
src/ui         écrans React et fenêtre flottante
src-tauri/src  media (Windows, macOS, pont navigateur), SQLite, écrans, zone de notification
extension      LumiVerse Music Bridge (Manifest V3)
```

Flux : un fournisseur média publie une lecture dans `MediaHub`, qui n'émet que les changements. Le contrôleur cherche les paroles (bibliothèque locale, puis fournisseurs) et diffuse l'état aux fenêtres flottantes, une par écran. Chaque fenêtre interpole la position avec `PlaybackClock`.

## Ajouter un style

Ajoutez un `StyleDef` dans `src/engine/styles/`, puis son identifiant dans `ORDER` (`styles/index.ts`). `draw` reçoit la ligne courante, l'état de chaque mot et les réglages.

## Ajouter un fournisseur de paroles

Implémentez `LyricsProvider` (`src/core/providers.ts`), ajoutez le à `providers` dans `state/controller.ts` et son domaine au `connect-src` de `tauri.conf.json`. N'utilisez que des API autorisées.

## Données

Schéma : `src-tauri/schema.sql`. Une nouvelle migration s'ajoute à `MIGRATIONS` dans `db.rs`. Aucun identifiant de compte n'est stocké.

## Pont navigateur

WebSocket sur `127.0.0.1:47831`. Seules les origines `chrome-extension://` sont acceptées, et le premier message doit contenir le code d'association.

## Compilation Windows depuis Linux

Utilisée pour la première version : cible `x86_64-pc-windows-gnu`, mingw-w64, NSIS, puis `tauri bundle --target x86_64-pc-windows-gnu --bundles nsis`. La construction native sur Windows (workflow GitHub) reste préférable.
