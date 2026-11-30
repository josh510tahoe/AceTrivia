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
│   ├── atp_big_titles.json      # Open Era Grand Slams (1968–2026) & Masters 1000s (1990–2026)
│   ├── atp_big_titles.csv       # Flat CSV of all 559 Grand Slam & Masters 1000 finals
│   └── atp_players_index.json   # Deduplicated ATP player directory with titles & rarityScore
├── scripts/
│   ├── build-atp-top50.py       # Reproducible dataset builder
│   └── seed-firestore.mjs       # Batched Cloud Firestore seeder (firebase-admin)
├── firebase.json            # Firebase Hosting, Firestore, and local emulator config
├── .firebaserc              # Firebase project alias (acetrivia)
├── firestore.rules          # Public read-only rules for rankings/players/titles/puzzles
├── firestore.indexes.json   # Firestore composite index manifest
├── package.json             # Local emulator, deploy, and Firestore seed scripts
└── public/
    ├── index.html           # Editorial court-styled Hello World app
    ├── styles.css           # Responsive Vanilla CSS design system
    ├── app.js               # 25-second shot clock, Open Era champion dataset, localStorage stats
    └── firebase-config.js   # Modular Firebase SDK hook (auto-falls back to Local Mode)
```

## ATP Database (Rankings, Grand Slams & Masters 1000)

- **Year-End Top 50 Rankings:** Every official computerized ATP Year-End Top 50 from **1973** through **2026** (published Nov 23, 2026) — **54 years**, **2,700 entries**.
- **Big Titles:** Every Open Era ATP men's singles **Grand Slam** (1968 Roland Garros – 2026 US Open, **234 titles**) and every **ATP Masters 1000** singles title (1990 – 2026 Paris Masters, **325 titles**).
- **Rarity Scoring:** Every player includes `rarityScore` (5–100, higher = rarer) derived from best Year-End rank, Grand Slam count, Masters 1000 count, and Top 50 longevity, plus decade indices (`top50Decades`, `grandSlamTitleDecades`, `mastersTitleDecades`, `activeDecades`) for decade-based trivia prompts.
- **Cloud Firestore Collections (654 documents total):**
  - `atpRankingsByYear/{year}` (`"1973"`–`"2026"`): 54 documents.
  - `atpPlayers/{playerId}`: 592 documents (all 590 Year-End Top 50 players + non-Top-50 Open Era Slam/Masters champions Andres Gimeno and Roberto Carretero).
  - `atpBigTitlesByDecade/{decade}` (`"1960"`–`"2020"`): 7 documents grouping Grand Slams, Masters 1000s, and champion IDs by decade.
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
