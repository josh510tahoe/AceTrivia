/**
 * AceTrivia 7-Prompt Daily Slate Generator & Rarity Scoring Engine.
 *
 * Uses deterministic date-seeded selection (Mulberry32) so every player gets
 * the exact same balanced 7-serve slate for a given YYYY-MM-DD date, plus a
 * random practice mode.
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
  RSA: "South African"
};

const GRAND_SLAMS = [
  { code: "AO", label: "Australian Open" },
  { code: "RG", label: "Roland Garros" },
  { code: "WIM", label: "Wimbledon" },
  { code: "USO", label: "US Open" }
];

const MASTERS_EVENTS = [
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

/**
 * Build the 7 category pools of verified trivia prompts against the loaded ATP players.
 * Every prompt carries: id, category, categoryLabel, text, hint, match(player) => boolean.
 */
export function buildPromptCatalog(players) {
  const register = (pool, prompt, minAnswers = 6) => {
    const valid = players.filter(prompt.match);
    if (valid.length >= minAnswers) {
      pool.push({
        ...prompt,
        validCount: valid.length,
        validIds: new Set(valid.map((p) => p.id)),
        validPlayers: valid
      });
    }
  };

  // Category 1: Decade Big Title (Grand Slam or Masters 1000)
  const decadeTitle = [];
  for (const decade of [1970, 1980, 1990, 2000, 2010, 2020]) {
    register(decadeTitle, {
      id: `gs-decade-${decade}`,
      category: "decade_title",
      categoryLabel: "Decade Major",
      text: `Name an ATP player in the ${decade}s who won at least one Grand Slam.`,
      hint: `Won a men's singles Grand Slam between ${decade} and ${decade + 9}.`,
      match: (p) => p.gsd.includes(decade)
    });
  }
  for (const decade of [1990, 2000, 2010, 2020]) {
    register(decadeTitle, {
      id: `masters-decade-${decade}`,
      category: "decade_title",
      categoryLabel: "Decade Masters",
      text: `Name an ATP player in the ${decade}s who won at least one Masters 1000 title.`,
      hint: `Won an ATP Masters 1000 singles title between ${decade} and ${decade + 9}.`,
      match: (p) => p.msd.includes(decade)
    });
  }

  // Category 2: Specific Tournament Champion
  const tournament = [];
  for (const gs of GRAND_SLAMS) {
    register(tournament, {
      id: `gs-event-${gs.code}`,
      category: "tournament",
      categoryLabel: "Grand Slam",
      text: `Name an Open Era men's singles champion of ${gs.label}.`,
      hint: `Won ${gs.label} in the Open Era (1968–2026).`,
      match: (p) => p.gse.includes(gs.code)
    });
  }
  for (const m of MASTERS_EVENTS) {
    register(tournament, {
      id: `masters-event-${m.code}`,
      category: "tournament",
      categoryLabel: "Masters 1000",
      text: `Name an ATP singles champion of the ${m.label} Masters.`,
      hint: `Won the ${m.label} Masters 1000 title (1990–2026).`,
      match: (p) => p.mse.includes(m.code)
    });
  }

  // Category 3: Country Spotlight
  const country = [];
  const article = (word) => (/^[AEIOU]/i.test(word) ? "an" : "a");
  for (const [ioc, demonym] of Object.entries(COUNTRY_NAMES)) {
    const art = article(demonym);
    register(
      country,
      {
        id: `country-top10-${ioc}`,
        category: "country",
        categoryLabel: "Country Spotlight",
        text: `Name ${art} ${demonym} ATP player who finished Year-End Top 10.`,
        hint: `Represented ${ioc} and finished at least one year ranked #1–#10 (1973–2026).`,
        match: (p) => p.c === ioc && p.t10 > 0
      },
      7
    );
    register(
      country,
      {
        id: `country-bigtitle-${ioc}`,
        category: "country",
        categoryLabel: "Country Spotlight",
        text: `Name ${art} ${demonym} ATP player who won a Grand Slam or Masters 1000 title.`,
        hint: `Represented ${ioc} and won an Open Era Slam or Masters 1000 singles title.`,
        match: (p) => p.c === ioc && (p.gs > 0 || p.ms > 0)
      },
      6
    );
    for (const decade of [1970, 1980, 1990, 2000, 2010, 2020]) {
      register(
        country,
        {
          id: `country-top50-${ioc}-${decade}`,
          category: "country",
          categoryLabel: "Country Spotlight",
          text: `Name ${art} ${demonym} ATP player who finished Year-End Top 50 in the ${decade}s.`,
          hint: `Represented ${ioc} with a Year-End Top 50 finish between ${decade} and ${decade + 9}.`,
          match: (p) => p.c === ioc && p.d50.includes(decade)
        },
        9
      );
    }
  }

  // Category 4: "Without / Almost" Constraints
  const withoutPool = [];
  register(withoutPool, {
    id: "without-masters-no-gs",
    category: "without",
    categoryLabel: "Close Call",
    text: "Name an ATP player who won a Masters 1000 title, without ever winning a Grand Slam.",
    hint: "At least 1 Masters 1000 title (1990–2026) and 0 Open Era Grand Slam titles.",
    match: (p) => p.ms > 0 && p.gs === 0
  });
  register(withoutPool, {
    id: "without-top10-no-gs",
    category: "without",
    categoryLabel: "Close Call",
    text: "Name an ATP player who finished Year-End Top 10, without ever winning a Grand Slam.",
    hint: "Finished at least one year ranked #1–#10 with 0 Grand Slam titles.",
    match: (p) => p.t10 > 0 && p.gs === 0
  });
  register(withoutPool, {
    id: "without-gs-finalist-no-gs",
    category: "without",
    categoryLabel: "Close Call",
    text: "Name an ATP player who reached a Grand Slam final, without ever winning one.",
    hint: "Open Era men's singles Grand Slam runner-up with 0 career Slam titles.",
    match: (p) => p.gsru > 0 && p.gs === 0
  });
  for (const decade of [1990, 2000, 2010, 2020]) {
    register(withoutPool, {
      id: `without-top50-no-big-${decade}`,
      category: "without",
      categoryLabel: "Close Call",
      text: `Name an ATP player who finished Year-End Top 50 in the ${decade}s, without ever winning a Grand Slam or Masters title.`,
      hint: `Year-End Top 50 in the ${decade}s with 0 Slams and 0 Masters 1000 titles.`,
      match: (p) => p.d50.includes(decade) && p.gs === 0 && p.ms === 0
    });
  }

  // Category 5: Specific Year Top 50 Snapshot (1973–2026)
  const yearTop50 = [];
  for (let year = 1973; year <= 2026; year++) {
    register(yearTop50, {
      id: `year-top50-${year}`,
      category: "year_top50",
      categoryLabel: "Year Snapshot",
      text: `Name an ATP player who finished Year-End Top 50 in ${year}.`,
      hint: `Ranked #1–#50 in the official ${year} Year-End ATP Rankings.`,
      match: (p) => p.t50.includes(year)
    });
  }

  // Category 6: Playstyle, Height & Surface
  const traitsSurface = [];
  register(traitsSurface, {
    id: "trait-lefty-top50",
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: "Name a left-handed ATP player who finished Year-End Top 50.",
    hint: "Left-handed player with at least one Year-End Top 50 finish (1973–2026).",
    match: (p) => p.h === "L" && p.t50.length > 0
  });
  register(traitsSurface, {
    id: "trait-lefty-top10",
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: "Name a left-handed ATP player who finished Year-End Top 10.",
    hint: "Left-handed player with at least one Year-End Top 10 finish (1973–2026).",
    match: (p) => p.h === "L" && p.t10 > 0
  });
  register(traitsSurface, {
    id: "trait-tall-195",
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: "Name an ATP Year-End Top 50 player listed at 6'5\" (195 cm) or taller.",
    hint: "Official ATP height of 195 cm or above.",
    match: (p) => p.ht !== null && p.ht >= 195 && p.t50.length > 0
  });
  register(traitsSurface, {
    id: "trait-short-175",
    category: "traits_surface",
    categoryLabel: "Playstyle & Surface",
    text: "Name an ATP Year-End Top 50 player listed at 5'9\" (175 cm) or shorter.",
    hint: "Official ATP height of 175 cm or below.",
    match: (p) => p.ht !== null && p.ht <= 175 && p.t50.length > 0
  });
  for (const surface of ["Clay", "Hard", "Grass"]) {
    register(traitsSurface, {
      id: `surface-big-${surface.toLowerCase()}`,
      category: "traits_surface",
      categoryLabel: "Playstyle & Surface",
      text: `Name an ATP player who won a Grand Slam or Masters 1000 title on ${surface}.`,
      hint: `Won an Open Era Slam or Masters 1000 singles title on ${surface.toLowerCase()} courts.`,
      match: (p) => p.sf.includes(surface)
    });
  }

  // Category 7: Longevity, Era Bridges & Milestones
  const longevity = [];
  register(longevity, {
    id: "milestone-3-decades",
    category: "longevity",
    categoryLabel: "Longevity",
    text: "Name an ATP player who finished Year-End Top 50 in at least 3 different decades.",
    hint: "Year-End Top 50 finishes spanning 3 or more calendar decades (1973–2026).",
    match: (p) => p.d50.length >= 3
  });
  for (const [d1, d2] of [
    [1970, 1980],
    [1980, 1990],
    [1990, 2000],
    [2000, 2010],
    [2010, 2020]
  ]) {
    register(longevity, {
      id: `bridge-${d1}-${d2}`,
      category: "longevity",
      categoryLabel: "Era Bridge",
      text: `Name an ATP player who finished Year-End Top 50 in both the ${d1}s and ${d2}s.`,
      hint: `Finished Year-End Top 50 at least once in the ${d1}s and once in the ${d2}s.`,
      match: (p) => p.d50.includes(d1) && p.d50.includes(d2)
    });
  }
  register(longevity, {
    id: "milestone-10-top50",
    category: "longevity",
    categoryLabel: "Longevity",
    text: "Name an ATP player with 10 or more Year-End Top 50 finishes.",
    hint: "Finished ranked #1–#50 at year-end in at least 10 different seasons.",
    match: (p) => p.t50.length >= 10
  });
  register(longevity, {
    id: "milestone-ye-no1",
    category: "longevity",
    categoryLabel: "Milestone",
    text: "Name an ATP player who finished a season as Year-End World No. 1.",
    hint: "Finished ranked #1 in the official Year-End ATP Rankings (1973–2026).",
    match: (p) => p.n1 > 0
  });
  for (const bDecade of [1970, 1980, 1990]) {
    register(longevity, {
      id: `born-${bDecade}-big`,
      category: "longevity",
      categoryLabel: "Generation",
      text: `Name an ATP player born in the ${bDecade}s who won a Grand Slam or Masters 1000 title.`,
      hint: `Born between ${bDecade} and ${bDecade + 9}, with at least 1 Slam or Masters title.`,
      match: (p) => p.bd === bDecade && (p.gs > 0 || p.ms > 0)
    });
  }
  for (const decade of [1980, 1990, 2000, 2010, 2020]) {
    register(longevity, {
      id: `gs-finalist-${decade}`,
      category: "longevity",
      categoryLabel: "Grand Slam Final",
      text: `Name an ATP player who reached a Grand Slam final (win or loss) in the ${decade}s.`,
      hint: `Appeared in a men's singles Grand Slam final between ${decade} and ${decade + 9}.`,
      match: (p) => p.gsf.includes(decade)
    });
  }

  return [decadeTitle, tournament, country, withoutPool, yearTop50, traitsSurface, longevity];
}

/**
 * Generate a 7-prompt slate for a given seed string (e.g., "daily:2026-11-29" or "practice:...").
 */
export function generateSlate(catalog, seedKey) {
  const rng = mulberry32(hashString(`acetrivia-v1:${seedKey}`));
  const picked = catalog.map((pool) => pickOne(pool, rng));
  return shuffle(picked, rng);
}

/**
 * Compute per-question rarity points (15–100) for a valid player answer.
 * Worse best ranking + fewer Grand Slams/Masters/Top 50 seasons => higher points.
 */
export function scorePromptAnswer(prompt, player) {
  const pool = prompt.validPlayers;
  const rars = pool.map((p) => p.rar).sort((a, b) => a - b);
  const minRar = rars[0];
  const maxRar = rars[rars.length - 1];

  const normalizedRar = maxRar === minRar ? 1 : (player.rar - minRar) / (maxRar - minRar);
  const strictlyLower = rars.filter((r) => r < player.rar).length;
  const percentile =
    pool.length <= 1 || player.rar === maxRar ? 1 : strictlyLower / (pool.length - 1);

  const blended = 0.7 * normalizedRar + 0.3 * percentile;
  const points = Math.max(15, Math.min(100, Math.round(15 + blended * 85)));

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
 * Return up to `count` rarest valid answers for a prompt (excluding optional playerId).
 */
export function getRarestAnswers(prompt, excludeId = null, count = 3) {
  const sorted = [...prompt.validPlayers]
    .filter((p) => p.id !== excludeId)
    .sort((a, b) => b.rar - a.rar || (b.r ?? 99) - (a.r ?? 99) || a.n.localeCompare(b.n));

  return sorted.slice(0, count).map((p) => ({
    player: p,
    ...scorePromptAnswer(prompt, p)
  }));
}
