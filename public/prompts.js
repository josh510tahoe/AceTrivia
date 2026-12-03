/**
 * AceTrivia 7-Prompt Mixed ATP & WTA Daily Slate Generator & Rarity Scoring Engine.
 *
 * Uses deterministic date-seeded selection (Mulberry32) so every player gets
 * the exact same balanced 7-serve ATP + WTA slate for a given YYYY-MM-DD date,
 * plus unlimited Open Play matches.
 */

const COUNTRY_NAMES = {
  USA: "American",
  ESP: "Spanish",
  FRA: "French",
  AUS: "Australian",
  ARG: "Argentine",
  SWE: "Swedish",
  ITA: "Italian",
  GER: "German",
  CZE: "Czech",
  RUS: "Russian",
  GBR: "British",
  NED: "Dutch",
  BRA: "Brazilian",
  CRO: "Croatian",
  CHI: "Chilean",
  SUI: "Swiss",
  SRB: "Serbian",
  AUT: "Austrian",
  CAN: "Canadian",
  RSA: "South African",
  JPN: "Japanese",
  CHN: "Chinese",
  POL: "Polish",
  BLR: "Belarusian",
  UKR: "Ukrainian",
  ROU: "Romanian",
  SVK: "Slovak",
  BEL: "Belgian",
  KAZ: "Kazakhstani",
  GRE: "Greek",
  LAT: "Latvian"
};

const GRAND_SLAMS = [
  { code: "AO", label: "Australian Open" },
  { code: "RG", label: "Roland Garros" },
  { code: "WIM", label: "Wimbledon" },
  { code: "USO", label: "US Open" }
];

const ATP_MASTERS_EVENTS = [
  { code: "IW", label: "Indian Wells" },
  { code: "MIA", label: "Miami" },
  { code: "MC", label: "Monte-Carlo" },
  { code: "MAD", label: "Madrid" },
  { code: "ROM", label: "Rome" },
  { code: "CAN", label: "Canada (Montreal/Toronto)" },
  { code: "CIN", label: "Cincinnati" },
  { code: "SHA", label: "Shanghai" },
  { code: "PAR", label: "Paris" }
];

const WTA_1000_EVENTS = [
  { code: "IW", label: "Indian Wells" },
  { code: "MIA", label: "Miami" },
  { code: "MAD", label: "Madrid" },
  { code: "ROM", label: "Rome" },
  { code: "CAN", label: "Canada (Montreal/Toronto)" },
  { code: "CIN", label: "Cincinnati" },
  { code: "BEI", label: "Beijing" },
  { code: "WUH", label: "Wuhan" },
  { code: "DOH", label: "Doha" },
  { code: "DUB", label: "Dubai" }
];

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function article(word) {
  return /^[AEIOU]/i.test(word) ? "an" : "a";
}

function buildTourPools(tour, players) {
  const isWta = tour === "WTA";
  const prefix = isWta ? "wta" : "atp";
  const tourLabel = isWta ? "WTA" : "ATP";
  const tourArt = isWta ? "a" : "an";
  const singlesWord = isWta ? "women's singles" : "men's singles";
  const big1000Name = isWta ? "WTA 1000 / Tier I" : "Masters 1000";
  const big1000Short = isWta ? "WTA 1000" : "Masters 1000";
  const yearStart = isWta ? 1984 : 1973;
  const rankSpan = `${yearStart}–2026`;
  const events1000 = isWta ? WTA_1000_EVENTS : ATP_MASTERS_EVENTS;

  const MIN_ANSWERS = 20;
  const register = (pool, prompt, minAnswers = MIN_ANSWERS) => {
    const valid = players.filter(prompt.match);
    if (valid.length >= Math.max(MIN_ANSWERS, minAnswers)) {
      pool.push({
        ...prompt,
        tour: tourLabel,
        validCount: valid.length,
        validIds: new Set(valid.map((p) => p.id)),
        validPlayers: valid
      });
    }
  };

  // Category 1: Decade Big Title (Grand Slam or Masters 1000 / WTA 1000)
  const decadeTitle = [];
  for (const decade of [1970, 1980, 1990, 2000, 2010, 2020]) {
    register(decadeTitle, {
      id: `${prefix}-gs-decade-${decade}`,
      category: "decade_title",
      categoryLabel: "Decade Major",
      text: `Name ${tourArt} ${tourLabel} player in the ${decade}s who won at least one Grand Slam.`,
      hint: `Won a ${singlesWord} Grand Slam between ${decade} and ${decade + 9}.`,
      match: (p) => p.gsd.includes(decade)
    });
  }
  for (const decade of [1990, 2000, 2010, 2020]) {
    register(decadeTitle, {
      id: `${prefix}-m1000-decade-${decade}`,
      category: "decade_title",
      categoryLabel: isWta ? "Decade WTA 1000" : "Decade Masters",
      text: `Name ${tourArt} ${tourLabel} player in the ${decade}s who won at least one ${big1000Name} title.`,
      hint: `Won a ${tourLabel} ${big1000Name} singles title between ${decade} and ${decade + 9}.`,
      match: (p) => p.msd.includes(decade)
    });
  }

  // Category 2: Specific Tournament Champion
  const tournament = [];
  for (const gs of GRAND_SLAMS) {
    register(tournament, {
      id: `${prefix}-gs-event-${gs.code}`,
      category: "tournament",
      categoryLabel: "Grand Slam",
      text: `Name an Open Era ${singlesWord} champion of ${gs.label}.`,
      hint: `Won ${gs.label} (${singlesWord}) in the Open Era (1968–2026).`,
      match: (p) => p.gse.includes(gs.code)
    });
  }
  for (const ev of events1000) {
    register(tournament, {
      id: `${prefix}-m1000-event-${ev.code}`,
      category: "tournament",
      categoryLabel: big1000Short,
      text: isWta
        ? `Name a WTA singles champion of ${ev.label} (WTA 1000 / Tier I).`
        : `Name an ATP singles champion of the ${ev.label} Masters.`,
      hint: isWta
        ? `Won ${ev.label} at WTA 1000, Premier Mandatory/5, or Tier I level (1990–2026).`
        : `Won the ${ev.label} Masters 1000 title (1990–2026).`,
      match: (p) => p.mse.includes(ev.code)
    });
  }

  // Category 3: Country Spotlight
  const country = [];
  for (const [ioc, demonym] of Object.entries(COUNTRY_NAMES)) {
    const art = article(demonym);
    register(country, {
      id: `${prefix}-country-top50-${ioc}`,
      category: "country",
      categoryLabel: "Country Spotlight",
      text: `Name ${art} ${demonym} ${tourLabel} player who finished Year-End Top 50.`,
      hint: `Represented ${ioc} and finished at least one year ranked #1–#50 (${rankSpan}).`,
      match: (p) => p.c === ioc && p.t50.length > 0
    });
    register(country, {
      id: `${prefix}-country-top10-${ioc}`,
      category: "country",
      categoryLabel: "Country Spotlight",
      text: `Name ${art} ${demonym} ${tourLabel} player who finished Year-End Top 10.`,
      hint: `Represented ${ioc} and finished at least one year ranked #1–#10 (${rankSpan}).`,
      match: (p) => p.c === ioc && p.t10 > 0
    });
    register(country, {
      id: `${prefix}-country-bigtitle-${ioc}`,
      category: "country",
      categoryLabel: "Country Spotlight",
      text: `Name ${art} ${demonym} ${tourLabel} player who won a Grand Slam or ${big1000Short} title.`,
      hint: `Represented ${ioc} and won an Open Era Slam or ${big1000Name} singles title.`,
      match: (p) => p.c === ioc && (p.gs > 0 || p.ms > 0)
    });
    const decades = isWta ? [1980, 1990, 2000, 2010, 2020] : [1970, 1980, 1990, 2000, 2010, 2020];
    for (const decade of decades) {
      register(country, {
        id: `${prefix}-country-top50-${ioc}-${decade}`,
        category: "country",
        categoryLabel: "Country Spotlight",
        text: `Name ${art} ${demonym} ${tourLabel} player who finished Year-End Top 50 in the ${decade}s.`,
        hint: `Represented ${ioc} with a Year-End Top 50 finish between ${decade} and ${decade + 9}.`,
        match: (p) => p.c === ioc && p.d50.includes(decade)
      });
    }
  }

  // Category 4: "Without / Almost" Constraints
  const withoutPool = [];
  register(withoutPool, {
    id: `${prefix}-without-m1000-no-gs`,
    category: "without",
    categoryLabel: "Close Call",
    text: `Name ${tourArt} ${tourLabel} player who won a ${big1000Name} title, without ever winning a Grand Slam.`,
    hint: `At least 1 ${big1000Name} title (1990–2026) and 0 Open Era Grand Slam titles.`,
    match: (p) => p.ms > 0 && p.gs === 0
  });
  register(withoutPool, {
    id: `${prefix}-without-top10-no-gs`,
    category: "without",
    categoryLabel: "Close Call",
    text: `Name ${tourArt} ${tourLabel} player who finished Year-End Top 10, without ever winning a Grand Slam.`,
    hint: `Finished at least one year ranked #1–#10 (${rankSpan}) with 0 Grand Slam titles.`,
    match: (p) => p.t10 > 0 && p.gs === 0
  });
  register(withoutPool, {
    id: `${prefix}-without-gs-finalist-no-gs`,
    category: "without",
    categoryLabel: "Close Call",
    text: `Name ${tourArt} ${tourLabel} player who reached a Grand Slam final, without ever winning one.`,
    hint: `Open Era ${singlesWord} Grand Slam runner-up with 0 career Slam titles.`,
    match: (p) => p.gsru > 0 && p.gs === 0
  });
  for (const decade of [1990, 2000, 2010, 2020]) {
    register(withoutPool, {
      id: `${prefix}-without-top50-no-big-${decade}`,
      category: "without",
      categoryLabel: "Close Call",
      text: `Name ${tourArt} ${tourLabel} player who finished Year-End Top 50 in the ${decade}s, without ever winning a Grand Slam or ${big1000Short} title.`,
      hint: `Year-End Top 50 in the ${decade}s with 0 Slams and 0 ${big1000Name} titles.`,
      match: (p) => p.d50.includes(decade) && p.gs === 0 && p.ms === 0
    });
  }

  // Category 5: Specific Year Top 50 Snapshot
  const yearTop50 = [];
  for (let year = yearStart; year <= 2026; year++) {
    // Skip 1985 for WTA year snapshot since only 24 of 50 ranks exist in archive
    if (isWta && year === 1985) continue;
    register(yearTop50, {
      id: `${prefix}-year-top50-${year}`,
      category: "year_top50",
      categoryLabel: "Year Snapshot",
      text: `Name ${tourArt} ${tourLabel} player who finished Year-End Top 50 in ${year}.`,
      hint: `Ranked #1–#50 in the official ${year} Year-End ${tourLabel} Rankings.`,
      match: (p) => p.t50.includes(year)
    });
  }

  // Category 6: Playstyle, Height & Surface
  const traitsSurface = [];
  register(traitsSurface, {
    id: `${prefix}-trait-lefty-top50`,
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: `Name a left-handed ${tourLabel} player who finished Year-End Top 50.`,
    hint: `Left-handed ${tourLabel} player with at least one Year-End Top 50 finish (${rankSpan}).`,
    match: (p) => p.h === "L" && p.t50.length > 0
  });
  register(traitsSurface, {
    id: `${prefix}-trait-lefty-top10`,
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: `Name a left-handed ${tourLabel} player who finished Year-End Top 10.`,
    hint: `Left-handed ${tourLabel} player with at least one Year-End Top 10 finish (${rankSpan}).`,
    match: (p) => p.h === "L" && p.t10 > 0
  });

  if (isWta) {
    register(traitsSurface, {
      id: "wta-trait-tall-183",
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: 'Name a WTA Year-End Top 50 player listed at 6\'0" (183 cm) or taller.',
      hint: "Official WTA height of 183 cm or above.",
      match: (p) => p.ht !== null && p.ht >= 183 && p.t50.length > 0
    });
    register(traitsSurface, {
      id: "wta-trait-short-165",
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: 'Name a WTA Year-End Top 50 player listed at 5\'5" (165 cm) or shorter.',
      hint: "Official WTA height of 165 cm or below.",
      match: (p) => p.ht !== null && p.ht <= 165 && p.t50.length > 0
    });
  } else {
    register(traitsSurface, {
      id: "atp-trait-tall-195",
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: 'Name an ATP Year-End Top 50 player listed at 6\'5" (195 cm) or taller.',
      hint: "Official ATP height of 195 cm or above.",
      match: (p) => p.ht !== null && p.ht >= 195 && p.t50.length > 0
    });
    register(traitsSurface, {
      id: "atp-trait-short-175",
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: 'Name an ATP Year-End Top 50 player listed at 5\'9" (175 cm) or shorter.',
      hint: "Official ATP height of 175 cm or below.",
      match: (p) => p.ht !== null && p.ht <= 175 && p.t50.length > 0
    });
  }

  for (const surface of ["Clay", "Hard", "Grass"]) {
    register(traitsSurface, {
      id: `${prefix}-surface-big-${surface.toLowerCase()}`,
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: `Name ${tourArt} ${tourLabel} player who won a Grand Slam or ${big1000Short} title on ${surface}.`,
      hint: `Won an Open Era Slam or ${big1000Name} singles title on ${surface.toLowerCase()} courts.`,
      match: (p) => p.sf.includes(surface)
    });
  }

  // Category 7: Longevity, Era Bridges & Milestones
  const longevity = [];
  register(longevity, {
    id: `${prefix}-milestone-3-decades`,
    category: "longevity",
    categoryLabel: "Longevity",
    text: `Name ${tourArt} ${tourLabel} player who finished Year-End Top 50 in at least 3 different decades.`,
    hint: `Year-End Top 50 finishes spanning 3 or more calendar decades (${rankSpan}).`,
    match: (p) => p.d50.length >= 3
  });
  const bridges = isWta
    ? [
        [1980, 1990],
        [1990, 2000],
        [2000, 2010],
        [2010, 2020]
      ]
    : [
        [1970, 1980],
        [1980, 1990],
        [1990, 2000],
        [2000, 2010],
        [2010, 2020]
      ];
  for (const [d1, d2] of bridges) {
    register(longevity, {
      id: `${prefix}-bridge-${d1}-${d2}`,
      category: "longevity",
      categoryLabel: "Era Bridge",
      text: `Name ${tourArt} ${tourLabel} player who finished Year-End Top 50 in both the ${d1}s and ${d2}s.`,
      hint: `Finished Year-End Top 50 at least once in the ${d1}s and once in the ${d2}s.`,
      match: (p) => p.d50.includes(d1) && p.d50.includes(d2)
    });
  }
  register(longevity, {
    id: `${prefix}-milestone-10-top50`,
    category: "longevity",
    categoryLabel: "Longevity",
    text: `Name ${tourArt} ${tourLabel} player with 10 or more Year-End Top 50 finishes.`,
    hint: `Finished ranked #1–#50 at year-end in at least 10 different seasons (${rankSpan}).`,
    match: (p) => p.t50.length >= 10
  });
  register(longevity, {
    id: `${prefix}-milestone-ye-no1`,
    category: "longevity",
    categoryLabel: "Milestone",
    text: `Name ${tourArt} ${tourLabel} player who finished a season as Year-End World No. 1.`,
    hint: `Finished ranked #1 in the official Year-End ${tourLabel} Rankings (${rankSpan}).`,
    match: (p) => p.n1 > 0
  });
  const birthDecades = isWta ? [1970, 1980, 1990, 2000] : [1970, 1980, 1990];
  for (const bDecade of birthDecades) {
    register(longevity, {
      id: `${prefix}-born-${bDecade}-big`,
      category: "longevity",
      categoryLabel: "Generation",
      text: `Name ${tourArt} ${tourLabel} player born in the ${bDecade}s who won a Grand Slam or ${big1000Short} title.`,
      hint: `Born between ${bDecade} and ${bDecade + 9}, with at least 1 Slam or ${big1000Short} title.`,
      match: (p) => p.bd === bDecade && (p.gs > 0 || p.ms > 0)
    });
  }
  for (const decade of [1980, 1990, 2000, 2010, 2020]) {
    register(longevity, {
      id: `${prefix}-gs-finalist-${decade}`,
      category: "longevity",
      categoryLabel: "Grand Slam Final",
      text: `Name ${tourArt} ${tourLabel} player who reached a Grand Slam final (win or loss) in the ${decade}s.`,
      hint: `Appeared in a ${singlesWord} Grand Slam final between ${decade} and ${decade + 9}.`,
      match: (p) => p.gsf.includes(decade)
    });
  }

  // Category 8: Name Initials (decade-specific + all-time Top 50, scored strictly by career-best rank)
  const nameInitial = [];
  const initialDecades = isWta ? [1980, 1990, 2000, 2010, 2020] : [1970, 1980, 1990, 2000, 2010, 2020];
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const letter of alphabet) {
    register(nameInitial, {
      id: `${prefix}-initial-first-all-${letter}`,
      category: "name_initial",
      categoryLabel: "Name Initials",
      scoringMode: "rank",
      text: `Name ${tourArt} ${tourLabel} player whose first name starts with the letter ${letter}.`,
      hint: `Year-End Top 50 (${rankSpan}). Points follow career-best rank — closer to #1 scores fewer points.`,
      match: (p) => p.t50.length > 0 && p.fi === letter
    });
    register(nameInitial, {
      id: `${prefix}-initial-last-all-${letter}`,
      category: "name_initial",
      categoryLabel: "Name Initials",
      scoringMode: "rank",
      text: `Name ${tourArt} ${tourLabel} player whose last name starts with the letter ${letter}.`,
      hint: `Year-End Top 50 (${rankSpan}). Points follow career-best rank — closer to #1 scores fewer points.`,
      match: (p) => p.t50.length > 0 && p.li === letter
    });
  }
  for (const decade of initialDecades) {
    for (const letter of alphabet) {
      register(nameInitial, {
        id: `${prefix}-initial-first-${decade}-${letter}`,
        category: "name_initial",
        categoryLabel: "Name Initials",
        scoringMode: "rank",
        text: `Name ${tourArt} ${tourLabel} player in the ${decade}s whose first name starts with the letter ${letter}.`,
        hint: `Year-End Top 50 in the ${decade}s (${decade}–${decade + 9}). Points follow career-best rank — closer to #1 scores fewer points.`,
        match: (p) => p.d50.includes(decade) && p.fi === letter
      });
      register(nameInitial, {
        id: `${prefix}-initial-last-${decade}-${letter}`,
        category: "name_initial",
        categoryLabel: "Name Initials",
        scoringMode: "rank",
        text: `Name ${tourArt} ${tourLabel} player in the ${decade}s whose last name starts with the letter ${letter}.`,
        hint: `Year-End Top 50 in the ${decade}s (${decade}–${decade + 9}). Points follow career-best rank — closer to #1 scores fewer points.`,
        match: (p) => p.d50.includes(decade) && p.li === letter
      });
    }
  }

  return [
    decadeTitle,
    tournament,
    country,
    withoutPool,
    yearTop50,
    traitsSurface,
    longevity,
    nameInitial
  ];
}

/**
 * Build the 8 balanced category pools containing both ATP and WTA prompts.
 * Returns an array of 8 objects: { atp: Prompt[], wta: Prompt[] }.
 */
export function buildPromptCatalog(atpPlayers, wtaPlayers = []) {
  const atpPools = buildTourPools("ATP", atpPlayers);
  const wtaPools = wtaPlayers.length > 0 ? buildTourPools("WTA", wtaPlayers) : atpPools.map(() => []);
  return atpPools.map((atp, idx) => ({ atp, wta: wtaPools[idx] }));
}

const SLATE_SIZE = 7;

/**
 * Generate a balanced 7-prompt ATP + WTA slate for a given seed string
 * (e.g., "daily:2026-12-01" or "openplay:...").
 * Picks 7 distinct categories from the catalog with a 4 ATP + 3 WTA or 3 ATP + 4 WTA split.
 */
export function generateSlate(catalog, seedKey) {
  const rng = mulberry32(hashString(`acetrivia-v3:${seedKey}`));
  const selectedCats = shuffle(catalog, rng).slice(0, Math.min(SLATE_SIZE, catalog.length));
  const hasWta = selectedCats.every((cat) => cat.wta.length > 0);

  if (!hasWta) {
    const picked = selectedCats.map((cat) => pickOne(cat.atp, rng));
    return shuffle(picked, rng);
  }

  const atpCount = rng() < 0.5 ? 4 : 3;
  const tourSlots = shuffle(
    [...Array(atpCount).fill("atp"), ...Array(selectedCats.length - atpCount).fill("wta")],
    rng
  );

  const picked = selectedCats.map((cat, idx) => {
    const tourKey = tourSlots[idx];
    const pool = cat[tourKey].length > 0 ? cat[tourKey] : cat.atp;
    return pickOne(pool, rng);
  });

  return shuffle(picked, rng);
}

/**
 * Compute per-question points (15–100) for a valid player answer.
 * - For rank-scored prompts (Name Initials): strictly dictated by career-best Year-End rank (#1 => 15 pts, #50 => 100 pts).
 * - For all other prompts: worse best ranking + fewer Grand Slams/1000s/Top 50 seasons => higher points.
 */
export function scorePromptAnswer(prompt, player) {
  let points;

  if (prompt.scoringMode === "rank") {
    const rank = Math.max(1, Math.min(50, player.r ?? 50));
    points = Math.max(15, Math.min(100, Math.round(15 + ((rank - 1) / 49) * 85)));
  } else {
    const pool = prompt.validPlayers;
    const rars = pool.map((p) => p.rar).sort((a, b) => a - b);
    const minRar = rars[0];
    const maxRar = rars[rars.length - 1];

    const normalizedRar = maxRar === minRar ? 1 : (player.rar - minRar) / (maxRar - minRar);
    const strictlyLower = rars.filter((r) => r < player.rar).length;
    const percentile =
      pool.length <= 1 || player.rar === maxRar ? 1 : strictlyLower / (pool.length - 1);

    const blended = 0.7 * normalizedRar + 0.3 * percentile;
    points = Math.max(15, Math.min(100, Math.round(15 + blended * 85)));
  }

  let tier = "Household Name";
  let tierKey = "common";
  if (points >= 90) {
    tier = "Ace";
    tierKey = "ace";
  } else if (points >= 70) {
    tier = "Deep Cut";
    tierKey = "deep";
  } else if (points >= 40) {
    tier = "Solid Return";
    tierKey = "solid";
  }

  return { points, tier, tierKey };
}

/**
 * Return up to `count` highest-scoring (rarest / deepest-ranked) valid answers for a prompt.
 */
export function getRarestAnswers(prompt, excludeId = null, count = 3) {
  const isRank = prompt.scoringMode === "rank";
  const sorted = [...prompt.validPlayers]
    .filter((p) => p.id !== excludeId)
    .sort((a, b) =>
      isRank
        ? (b.r ?? 0) - (a.r ?? 0) || b.rar - a.rar || a.n.localeCompare(b.n)
        : b.rar - a.rar || (b.r ?? 99) - (a.r ?? 99) || a.n.localeCompare(b.n)
    );

  return sorted.slice(0, count).map((p) => ({
    player: p,
    ...scorePromptAnswer(prompt, p)
  }));
}

/**
 * Return up to `count` lowest-scoring (most common / highest-ranked) valid answers for a prompt.
 */
export function getMostCommonAnswers(prompt, count = 1) {
  const isRank = prompt.scoringMode === "rank";
  const sorted = [...prompt.validPlayers].sort((a, b) =>
    isRank
      ? (a.r ?? 99) - (b.r ?? 99) ||
        a.rar - b.rar ||
        b.gs - a.gs ||
        b.ms - a.ms ||
        a.n.localeCompare(b.n)
      : a.rar - b.rar ||
        b.gs - a.gs ||
        b.ms - a.ms ||
        (a.r ?? 99) - (b.r ?? 99) ||
        a.n.localeCompare(b.n)
  );

  return sorted.slice(0, count).map((p) => ({
    player: p,
    ...scorePromptAnswer(prompt, p)
  }));
}

/**
 * Return the full answer key for a prompt sorted from highest points to lowest points.
 */
export function getAnswerKey(prompt) {
  const isRank = prompt.scoringMode === "rank";
  return [...prompt.validPlayers]
    .map((p) => ({ player: p, ...scorePromptAnswer(prompt, p) }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        (isRank ? (b.player.r ?? 0) - (a.player.r ?? 0) : b.player.rar - a.player.rar) ||
        a.player.n.localeCompare(b.player.n)
    );
}

