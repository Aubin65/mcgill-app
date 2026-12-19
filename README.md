# McGill Big Three

PWA personnelle qui guide la routine McGill Big Three (Curl-up, Side plank, Bird-dog) : timer automatique, signaux sonores et vocaux, plan d'évolution en difficulté et en volume.

- Spec : issue #1. Tickets : issues #2 à #12.
- Glossaire : [CONTEXT.md](CONTEXT.md). Décisions : [docs/adr](docs/adr).

## Utiliser l'app

App en ligne : https://aubin65.github.io/mcgill-app/

Sur iPhone : ouvre l'adresse dans Safari, touche **Partager**, puis **Sur l'écran d'accueil**. Lance l'app depuis l'icône.

## Développer

Prérequis : Node.js LTS.

```powershell
npm install
```

```powershell
npm run dev
```

```powershell
npm test
```

```powershell
npm run build
```

Chaque push sur `main` lance les tests et le build, puis déploie sur GitHub Pages.
