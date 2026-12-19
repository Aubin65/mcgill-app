# 0001 — PWA en TypeScript avec Preact, Vite et Vitest, hébergée sur GitHub Pages

- Statut : acceptée
- Date : 2026-12-19
- Contexte : spec #1, ticket #2

## Contexte

L'app sert un seul utilisateur, sur iPhone d'abord puis sur un Pixel 10a. Il n'y a pas de Mac ni de compte Apple Developer : une app native iOS (Swift, Flutter, React Native) devrait être réinstallée tous les 7 jours, ou coûterait 99 $/an. La spec demande un code testable, centré sur un cœur d'app indépendant de l'UI, et une UI fine.

## Décision

- **PWA** plutôt qu'app native : un seul code pour iPhone et Android, installable depuis le navigateur, sans store ni Mac.
- **TypeScript** en mode strict.
- **Preact** pour l'UI : API à composants et hooks, très léger (quelques ko), suffisant pour une UI fine sans logique métier.
- **Vite** pour le développement et le build, avec **vite-plugin-pwa** (Workbox) pour le manifeste, le service worker, le fonctionnement hors ligne et la mise à jour automatique.
- **Vitest** pour les tests du cœur, qui partage la configuration de Vite.
- **GitHub Pages**, déployé par GitHub Actions à chaque push sur `main`, sous le chemin `/mcgill-app/`.

## Conséquences

- **Pas de vibrations sur iPhone** : la Vibration API n'existe pas dans Safari. Elles marcheront sur le Pixel.
- **Son et voix** passent par Web Audio et la synthèse vocale du navigateur. Sur iPhone, ils doivent être déverrouillés par un geste (le tap de démarrage). Le bouton silencieux peut couper le son ; le ticket #2 sert à le vérifier.
- **L'écran reste allumé** grâce à la Screen Wake Lock API, pris au démarrage et relâché à la fin.
- **Données** sur l'appareil, sauvegarde prévue dans un dépôt GitHub privé (ticket #12), car une PWA n'a pas de backend.
- **Logique et UI séparées** : le cœur ne dépend ni de Preact ni du navigateur, seulement de ses prises (horloge, signaux, stockage, dépôt distant). Changer de framework UI plus tard ne toucherait pas au cœur.

## Alternatives écartées

- **Flutter / React Native / Swift** : demandent un Mac (ou un service de build payant) et un compte Apple pour une installation durable sur iPhone.
- **Svelte, Solid** : comparables à Preact. Preact a été retenu pour sa légèreté et son modèle de composants très répandu.
- **JavaScript sans framework** : possible pour une UI si simple, mais Preact clarifie l'état de l'écran pour un coût négligeable.
