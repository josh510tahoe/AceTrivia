#!/usr/bin/env node
/**
 * Seed Cloud Firestore with the AceTrivia ATP database:
 *   - atpRankingsByYear/{year}       (54 docs: "1973" .. "2026")
 *   - atpPlayers/{playerId}          (enriched ATP players with Grand Slam & Masters titles + rarityScore)
 *   - atpBigTitlesByDecade/{decade}  (7 docs: "1960" .. "2020")
 *   - metadata/atpTop50              (dataset summary metadata)
 *
 * Authentication:
 *   Set FIREBASE_SERVICE_ACCOUNT (JSON string) or GOOGLE_APPLICATION_CREDENTIALS (file path).
 *
 * Usage:
 *   node scripts/seed-firestore.mjs            # writes to Cloud Firestore
 *   node scripts/seed-firestore.mjs --dry-run  # validates local data without writing
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const DRY_RUN = process.argv.includes("--dry-run");
const BATCH_LIMIT = 400;

function loadJson(filename) {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, "utf8"));
}

async function initFirestore() {
  const { initializeApp, cert, applicationDefault } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");

  let credential;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    credential = cert(serviceAccount);
  } else {
    credential = applicationDefault();
  }

  const app = initializeApp({
    credential,
    projectId: process.env.FIREBASE_PROJECT_ID || "acetrivia"
  });

  return getFirestore(app);
}

async function commitInBatches(db, operations) {
  let written = 0;
  for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_LIMIT);
    const batch = db.batch();
    for (const op of chunk) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
    written += chunk.length;
    console.log(`Committed ${written}/${operations.length} documents...`);
  }
}

async function main() {
  const byYear = loadJson("atp_top50_by_year.json");
  const playersIndex = loadJson("atp_players_index.json");
  const bigTitles = loadJson("atp_big_titles.json");

  const yearEntries = Object.entries(byYear.years);
  const players = playersIndex.players;
  const decadeEntries = Object.entries(bigTitles.byDecade);

  if (yearEntries.length === 0 || players.length === 0 || decadeEntries.length === 0) {
    throw new Error("Empty dataset—run scripts/build-atp-top50.py first.");
  }

  console.log(
    `Loaded AceTrivia ATP database: ${yearEntries.length} years (${byYear.metadata.yearStart}–${byYear.metadata.yearEnd}), ` +
      `${byYear.metadata.totalEntries} Top 50 entries, ${players.length} players, ` +
      `${byYear.metadata.grandSlamTitlesTotal} Grand Slams, ${byYear.metadata.mastersTitlesTotal} Masters 1000s.`
  );

  const totalDocs = yearEntries.length + players.length + decadeEntries.length + 1;
  if (DRY_RUN) {
    console.log(
      `[dry-run] Would write ${yearEntries.length} atpRankingsByYear docs, ` +
        `${players.length} atpPlayers docs, ${decadeEntries.length} atpBigTitlesByDecade docs, ` +
        `and 1 metadata/atpTop50 doc (${totalDocs} total).`
    );
    return;
  }

  const db = await initFirestore();
  const operations = [];

  for (const [yearKey, yearDoc] of yearEntries) {
    operations.push({
      ref: db.collection("atpRankingsByYear").doc(yearKey),
      data: yearDoc
    });
  }

  for (const player of players) {
    operations.push({
      ref: db.collection("atpPlayers").doc(player.playerId),
      data: player
    });
  }

  for (const [decadeKey, decadeDoc] of decadeEntries) {
    operations.push({
      ref: db.collection("atpBigTitlesByDecade").doc(decadeKey),
      data: decadeDoc
    });
  }

  operations.push({
    ref: db.collection("metadata").doc("atpTop50"),
    data: {
      ...byYear.metadata,
      seededAt: new Date().toISOString()
    }
  });

  await commitInBatches(db, operations);
  console.log(`Firestore seed complete (${operations.length} documents written).`);
}

main().catch((err) => {
  console.error("Failed to seed Firestore:", err);
  process.exit(1);
});
