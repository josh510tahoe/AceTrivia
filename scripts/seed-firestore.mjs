#!/usr/bin/env node
/**
 * Seed Cloud Firestore with the AceTrivia ATP Year-End Top 50 database (1973–2026).
 *
 * Collections written:
 *   - atpRankingsByYear/{year}   (54 docs: "1973" .. "2026")
 *   - atpPlayers/{playerId}      (unique Year-End Top 50 ATP players)
 *   - metadata/atpTop50          (dataset summary metadata)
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

  const yearEntries = Object.entries(byYear.years);
  const players = playersIndex.players;

  if (yearEntries.length === 0 || players.length === 0) {
    throw new Error("Empty dataset—run scripts/build-atp-top50.py first.");
  }

  console.log(
    `Loaded ATP Top 50 database: ${yearEntries.length} years (${byYear.metadata.yearStart}–${byYear.metadata.yearEnd}), ` +
      `${byYear.metadata.totalEntries} ranking entries, ${players.length} unique players.`
  );

  if (DRY_RUN) {
    console.log(
      `[dry-run] Would write ${yearEntries.length} atpRankingsByYear docs, ` +
        `${players.length} atpPlayers docs, and 1 metadata/atpTop50 doc (${yearEntries.length + players.length + 1} total).`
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
