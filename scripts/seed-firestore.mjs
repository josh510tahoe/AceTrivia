#!/usr/bin/env node
/**
 * Seed Cloud Firestore with the AceTrivia ATP & WTA databases:
 *   ATP:
 *     - atpRankingsByYear/{year}       (54 docs: "1973" .. "2026")
 *     - atpPlayers/{playerId}          (enriched ATP players with Grand Slam & Masters titles + rarityScore)
 *     - atpBigTitlesByDecade/{decade}  (7 docs: "1960" .. "2020")
 *     - metadata/atpTop50              (ATP dataset summary metadata)
 *   WTA:
 *     - wtaRankingsByYear/{year}       (43 docs: "1984" .. "2026")
 *     - wtaPlayers/{playerId}          (enriched WTA players with Grand Slam & WTA 1000 titles + rarityScore)
 *     - wtaBigTitlesByDecade/{decade}  (7 docs: "1960" .. "2020")
 *     - metadata/wtaTop50              (WTA dataset summary metadata)
 *
 * Authentication:
 *   Set FIREBASE_SERVICE_ACCOUNT (JSON string) or GOOGLE_APPLICATION_CREDENTIALS (file path).
 *
 * Usage:
 *   node scripts/seed-firestore.mjs            # writes ATP + WTA to Cloud Firestore
 *   node scripts/seed-firestore.mjs --wta-only # writes only WTA collections
 *   node scripts/seed-firestore.mjs --dry-run  # validates local data without writing
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const DRY_RUN = process.argv.includes("--dry-run");
const WTA_ONLY = process.argv.includes("--wta-only");
const ATP_ONLY = process.argv.includes("--atp-only");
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

function collectTourOperations(db, cfg) {
  const byYear = loadJson(cfg.byYearFile);
  const playersIndex = loadJson(cfg.playersFile);
  const bigTitles = loadJson(cfg.bigTitlesFile);

  const yearEntries = Object.entries(byYear.years);
  const players = playersIndex.players;
  const decadeEntries = Object.entries(bigTitles.byDecade);

  if (yearEntries.length === 0 || players.length === 0 || decadeEntries.length === 0) {
    throw new Error(`Empty ${cfg.tour} dataset—run ${cfg.buildScript} first.`);
  }

  const big1000Count = byYear.metadata[cfg.big1000MetaField] ?? 0;
  console.log(
    `Loaded AceTrivia ${cfg.tour} database: ${yearEntries.length} years (${byYear.metadata.yearStart}–${byYear.metadata.yearEnd}), ` +
      `${byYear.metadata.totalEntries} Top 50 entries, ${players.length} players, ` +
      `${byYear.metadata.grandSlamTitlesTotal} Grand Slams, ${big1000Count} ${cfg.big1000Label}.`
  );

  const totalDocs = yearEntries.length + players.length + decadeEntries.length + 1;
  if (!db) {
    console.log(
      `[dry-run] Would write ${yearEntries.length} ${cfg.rankingsCol} docs, ` +
        `${players.length} ${cfg.playersCol} docs, ${decadeEntries.length} ${cfg.titlesCol} docs, ` +
        `and 1 metadata/${cfg.metaDocId} doc (${totalDocs} total).`
    );
    return [];
  }

  const ops = [];
  for (const [yearKey, yearDoc] of yearEntries) {
    ops.push({ ref: db.collection(cfg.rankingsCol).doc(yearKey), data: yearDoc });
  }
  for (const player of players) {
    ops.push({ ref: db.collection(cfg.playersCol).doc(player.playerId), data: player });
  }
  for (const [decadeKey, decadeDoc] of decadeEntries) {
    ops.push({ ref: db.collection(cfg.titlesCol).doc(decadeKey), data: decadeDoc });
  }
  ops.push({
    ref: db.collection("metadata").doc(cfg.metaDocId),
    data: { ...byYear.metadata, seededAt: new Date().toISOString() }
  });
  return ops;
}

const TOURS = [
  {
    tour: "ATP",
    enabled: !WTA_ONLY,
    byYearFile: "atp_top50_by_year.json",
    playersFile: "atp_players_index.json",
    bigTitlesFile: "atp_big_titles.json",
    buildScript: "scripts/build-atp-top50.py",
    rankingsCol: "atpRankingsByYear",
    playersCol: "atpPlayers",
    titlesCol: "atpBigTitlesByDecade",
    metaDocId: "atpTop50",
    big1000MetaField: "mastersTitlesTotal",
    big1000Label: "Masters 1000s"
  },
  {
    tour: "WTA",
    enabled: !ATP_ONLY,
    byYearFile: "wta_top50_by_year.json",
    playersFile: "wta_players_index.json",
    bigTitlesFile: "wta_big_titles.json",
    buildScript: "scripts/build-wta-top50.py",
    rankingsCol: "wtaRankingsByYear",
    playersCol: "wtaPlayers",
    titlesCol: "wtaBigTitlesByDecade",
    metaDocId: "wtaTop50",
    big1000MetaField: "wta1000TitlesTotal",
    big1000Label: "WTA 1000 / Tier I titles"
  }
];

async function main() {
  const db = DRY_RUN ? null : await initFirestore();
  const operations = [];

  for (const cfg of TOURS) {
    if (!cfg.enabled) continue;
    operations.push(...collectTourOperations(db, cfg));
  }

  if (DRY_RUN) return;

  await commitInBatches(db, operations);
  console.log(`Firestore seed complete (${operations.length} documents written).`);
}

main().catch((err) => {
  console.error("Failed to seed Firestore:", err);
  process.exit(1);
});
