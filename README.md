# AceTrivia

Daily rarity-scored tennis trivia built for **Firebase Hosting** and **Cloud Firestore** — inspired by the crisp editorial feel and 25-second shot clock of [The Gravity Report / Long Shot](https://thegravityreport.com/longshot/).

This initial commit is a deployable **Hello World proof of concept**: a single Open Era singles Grand Slam champion prompt with a 25-second shot clock, four rarity tiers (25 / 50 / 75 / 100 pts), browser-persisted stats (`localStorage`), and Firebase Hosting + Firestore scaffolding ready to go live.

## Project Structure

```text
AceTrivia/
├── firebase.json            # Firebase Hosting, Firestore, and local emulator config
├── .firebaserc              # Firebase project alias (set via `firebase use --add`)
├── firestore.rules          # Starter read-only rules for daily puzzles & community prompts
├── firestore.indexes.json   # Firestore composite index manifest
├── package.json             # Local emulator & deployment scripts
└── public/
    ├── index.html           # Editorial court-styled Hello World app
    ├── styles.css           # Responsive Vanilla CSS design system
    ├── app.js               # 25-second shot clock, Open Era champion dataset, localStorage stats
    └── firebase-config.js   # Modular Firebase SDK hook (auto-falls back to Local Mode)
```

## Run Locally

Start the Firebase Hosting emulator:

```bash
npm run serve
```

Then open `http://localhost:5000` in your browser. (You can also run `npm run emulators` to start both the Hosting and Firestore emulators plus the Emulator UI on port `4000`.)

## Deploy to Firebase Hosting

1. Create a free Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
2. Log in, link your project, and deploy:

```bash
npx firebase-tools login
npx firebase-tools use --add   # select your Firebase project and give it the alias "default"
npm run deploy
```

Your live proof of concept will be served at `https://<your-project-id>.web.app`.

### Connecting Cloud Firestore (Optional for Next Phase)

1. In the Firebase Console, register a Web App under **Project Settings -> Your apps**.
2. Paste your Firebase web config object into `public/firebase-config.js`.
3. Deploy Firestore rules when ready:

```bash
npm run deploy:all
```

## Planned Next Steps

- **Daily 7-prompt slate engine** backed by Cloud Firestore (`/puzzles/{YYYY-MM-DD}`)
- **Expanded ATP & WTA player dataset** with fuzzy matching and disambiguation
- **Past-game archive** & daily shareable score grid
- **Community prompt submissions** wired to the `/submissions` Firestore collection
