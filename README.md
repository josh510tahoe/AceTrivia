# AceTrivia

Daily rarity-scored tennis trivia built for **Firebase Hosting** and **Cloud Firestore** — inspired by the crisp editorial feel and 25-second shot clock of [The Gravity Report / Long Shot](https://thegravityreport.com/longshot/).

This initial commit is a deployable **Hello World proof of concept**: a single Open Era singles Grand Slam champion prompt with a 25-second shot clock, four rarity tiers (25 / 50 / 75 / 100 pts), browser-persisted stats (`localStorage`), and Firebase Hosting + Firestore scaffolding ready to go live.

## Project Structure

```text
AceTrivia/
├── .github/workflows/       # Auto-deploy Hosting + seed Cloud Firestore via GitHub Actions
├── data/
│   ├── atp_top50_by_year.json   # Official Year-End ATP Top 50 (1973–2026, 54 yrs × 50)
│   ├── atp_top50_by_year.csv    # Flat CSV of all 2,700 Year-End Top 50 records
│   └── atp_players_index.json   # Deduplicated index of all 590 Year-End Top 50 players
├── scripts/
│   ├── build-atp-top50.py       # Reproducible dataset builder
│   └── seed-firestore.mjs       # Batched Cloud Firestore seeder (firebase-admin)
├── firebase.json            # Firebase Hosting, Firestore, and local emulator config
├── .firebaserc              # Firebase project alias (acetrivia)
├── firestore.rules          # Public read-only rules for rankings/players/puzzles
├── firestore.indexes.json   # Firestore composite index manifest
├── package.json             # Local emulator, deploy, and Firestore seed scripts
└── public/
    ├── index.html           # Editorial court-styled Hello World app
    ├── styles.css           # Responsive Vanilla CSS design system
    ├── app.js               # 25-second shot clock, Open Era champion dataset, localStorage stats
    └── firebase-config.js   # Modular Firebase SDK hook (auto-falls back to Local Mode)
```

## ATP Top 50 Database (1973–2026)

- **Coverage:** Every official computerized ATP Year-End Top 50 ranking from **1973** (year 1 of the ATP computer rankings) through **2026** (published November 23, 2026) — **54 years**, **2,700 entries**, **590 unique players**.
- **Cloud Firestore Collections (645 documents total):**
  - `atpRankingsByYear/{year}` (`"1973"`–`"2026"`): 54 documents, each storing the year's 50 ranked players, `playerIds`, `countries`, `rankingDate`, and `source`.
  - `atpPlayers/{playerId}`: 590 documents with official ATP ID, name, `normalizedName`, country (`ioc`), hand, backhand, height, birthdate, turned-pro year, `yearEndTop50Years`, `bestYearEndRank`, and Top 10 / No. 1 counts.
  - `metadata/atpTop50`: dataset summary and seed timestamp.

### Seeding Cloud Firestore

1. Enable Cloud Firestore once in the Firebase Console (**Databases & Storage → Firestore Database → Create database**).
2. Run the **Seed Cloud Firestore (ATP Top 50 Database)** workflow from GitHub's **Actions** tab (`.github/workflows/seed-firestore.yml`).

## Run Locally

Start the Firebase Hosting emulator:

```bash
npm run serve
```

Then open `http://localhost:5000` in your browser. (You can also run `npm run emulators` to start both the Hosting and Firestore emulators plus the Emulator UI on port `4000`.)

## Deploy to Firebase Hosting

### Automated Deploy via GitHub Actions (Default)

Pushing to `main` automatically deploys `public/` to **[https://acetrivia.web.app](https://acetrivia.web.app)** via [`.github/workflows/firebase-hosting-merge.yml`](.github/workflows/firebase-hosting-merge.yml) using the `FIREBASE_SERVICE_ACCOUNT` repository secret. Pull requests automatically receive a temporary Firebase preview URL via [`.github/workflows/firebase-hosting-pull-request.yml`](.github/workflows/firebase-hosting-pull-request.yml).

### Manual CLI Deploy (Optional)

```bash
npx firebase-tools login
npm run deploy
```

## Planned Next Steps

- **Daily 7-prompt slate engine** backed by Cloud Firestore (`/puzzles/{YYYY-MM-DD}`)
- **WTA Year-End Top 50 dataset** & Grand Slam / Masters title metadata
- **Past-game archive** & daily shareable score grid
- **Community prompt submissions** wired to the `/submissions` Firestore collection
