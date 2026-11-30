import { initFirebase } from "/firebase-config.js";

const SHOT_CLOCK_SECONDS = 25;
const STORAGE_KEY = "acetrivia_poc_stats_v1";

/**
 * Curated Open Era (1968–present) singles Grand Slam champions grouped by
 * trivia rarity tier for the Hello World proof of concept.
 */
const CHAMPIONS = [
  // Tier 1: Household Name (25 pts)
  { name: "Roger Federer", tour: "ATP", tier: "Household Name", points: 25, fact: "20 Grand Slam singles titles (8 Wimbledon, 6 Australian Open, 5 US Open, 1 Roland-Garros).", aliases: ["federer", "fed"] },
  { name: "Rafael Nadal", tour: "ATP", tier: "Household Name", points: 25, fact: "22 Grand Slam singles titles, including a record 14 Roland-Garros crowns.", aliases: ["nadal", "rafa", "rafa nadal"] },
  { name: "Novak Djokovic", tour: "ATP", tier: "Household Name", points: 25, fact: "24 Grand Slam singles titles, including 10 Australian Open crowns.", aliases: ["djokovic", "nole"] },
  { name: "Serena Williams", tour: "WTA", tier: "Household Name", points: 25, fact: "23 Open Era Grand Slam singles titles across all four majors.", aliases: ["serena"] },
  { name: "Steffi Graf", tour: "WTA", tier: "Household Name", points: 25, fact: "22 Grand Slam singles titles and the 1988 Calendar Golden Slam.", aliases: ["graf"] },
  { name: "Martina Navratilova", tour: "WTA", tier: "Household Name", points: 25, fact: "18 Grand Slam singles titles, including 9 at Wimbledon.", aliases: ["navratilova"] },
  { name: "Chris Evert", tour: "WTA", tier: "Household Name", points: 25, fact: "18 Grand Slam singles titles, including 7 at Roland-Garros.", aliases: ["evert"] },
  { name: "Pete Sampras", tour: "ATP", tier: "Household Name", points: 25, fact: "14 Grand Slam singles titles, including 7 Wimbledon championships.", aliases: ["sampras"] },
  { name: "Andre Agassi", tour: "ATP", tier: "Household Name", points: 25, fact: "8 Grand Slam singles titles and a Career Golden Slam.", aliases: ["agassi"] },
  { name: "Bjorn Borg", tour: "ATP", tier: "Household Name", points: 25, fact: "11 Grand Slam singles titles (6 Roland-Garros, 5 consecutive Wimbledons).", aliases: ["borg", "bjorn borg"] },
  { name: "John McEnroe", tour: "ATP", tier: "Household Name", points: 25, fact: "7 Grand Slam singles titles (4 US Open, 3 Wimbledon).", aliases: ["mcenroe"] },
  { name: "Jimmy Connors", tour: "ATP", tier: "Household Name", points: 25, fact: "8 Grand Slam singles titles, including 5 US Open titles on three surfaces.", aliases: ["connors"] },
  { name: "Venus Williams", tour: "WTA", tier: "Household Name", points: 25, fact: "7 Grand Slam singles titles (5 Wimbledon, 2 US Open).", aliases: ["venus"] },
  { name: "Billie Jean King", tour: "WTA", tier: "Household Name", points: 25, fact: "8 Open Era singles Slams (12 overall) and trailblazer of the WTA.", aliases: ["bjk", "billie jean"] },
  { name: "Carlos Alcaraz", tour: "ATP", tier: "Household Name", points: 25, fact: "Multi-Slam champion with titles at the US Open, Wimbledon, and Roland-Garros.", aliases: ["alcaraz", "carlitos"] },
  { name: "Jannik Sinner", tour: "ATP", tier: "Household Name", points: 25, fact: "Multi-Slam champion who broke through at the 2024 Australian Open.", aliases: ["sinner"] },
  { name: "Iga Swiatek", tour: "WTA", tier: "Household Name", points: 25, fact: "Multi-Slam champion and dominant clay-court force at Roland-Garros.", aliases: ["swiatek", "iga"] },
  { name: "Coco Gauff", tour: "WTA", tier: "Household Name", points: 25, fact: "Multi-Slam champion who won her first major at the 2023 US Open.", aliases: ["gauff", "coco"] },
  { name: "Aryna Sabalenka", tour: "WTA", tier: "Household Name", points: 25, fact: "Multi-Slam champion with titles at the Australian Open and US Open.", aliases: ["sabalenka"] },

  // Tier 2: Fan Favorite (50 pts)
  { name: "Andy Murray", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (2012 US Open, 2013 & 2016 Wimbledon).", aliases: ["murray"] },
  { name: "Maria Sharapova", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "5 Grand Slam singles titles and a Career Grand Slam.", aliases: ["sharapova"] },
  { name: "Naomi Osaka", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "4 Grand Slam singles titles (2 US Open, 2 Australian Open).", aliases: ["osaka"] },
  { name: "Stan Wawrinka", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (Australian Open, Roland-Garros, US Open).", aliases: ["wawrinka", "stan the man"] },
  { name: "Monica Seles", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "9 Grand Slam singles titles, winning 8 before turning 20.", aliases: ["seles"] },
  { name: "Ivan Lendl", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "8 Grand Slam singles titles across 19 major finals.", aliases: ["lendl"] },
  { name: "Boris Becker", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "6 Grand Slam singles titles; won Wimbledon in 1985 at age 17.", aliases: ["becker"] },
  { name: "Stefan Edberg", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "6 Grand Slam singles titles (2 Australian Open, 2 Wimbledon, 2 US Open).", aliases: ["edberg"] },
  { name: "Rod Laver", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "5 Open Era singles Slams, including the 1969 Calendar Grand Slam.", aliases: ["laver"] },
  { name: "Arthur Ashe", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (1968 US Open, 1970 Australian Open, 1975 Wimbledon).", aliases: ["ashe"] },
  { name: "Martina Hingis", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "5 Grand Slam singles titles (3 Australian Open, 1 Wimbledon, 1 US Open).", aliases: ["hingis"] },
  { name: "Justine Henin", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "7 Grand Slam singles titles, including 4 at Roland-Garros.", aliases: ["henin", "justine henin-hardenne"] },
  { name: "Kim Clijsters", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "4 Grand Slam singles titles (3 US Open, 1 Australian Open).", aliases: ["clijsters"] },
  { name: "Juan Martin del Potro", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2009 US Open champion, defeating Nadal and Federer back-to-back.", aliases: ["del potro", "delpo"] },
  { name: "Andy Roddick", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2003 US Open champion and 4-time major finalist.", aliases: ["roddick"] },
  { name: "Daniil Medvedev", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2021 US Open champion, stopping Novak Djokovic's Calendar Slam bid.", aliases: ["medvedev"] },
  { name: "Dominic Thiem", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2020 US Open champion after coming back from two sets down.", aliases: ["thiem"] },
  { name: "Ashleigh Barty", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles on all three surfaces (Roland-Garros, Wimbledon, AO).", aliases: ["barty", "ash barty"] },
  { name: "Simona Halep", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2018 Roland-Garros, 2019 Wimbledon).", aliases: ["halep"] },
  { name: "Garbine Muguruza", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2016 Roland-Garros, 2017 Wimbledon).", aliases: ["muguruza"] },
  { name: "Angelique Kerber", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (2016 AO & US Open, 2018 Wimbledon).", aliases: ["kerber"] },
  { name: "Victoria Azarenka", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "Back-to-back Australian Open champion in 2012 and 2013.", aliases: ["azarenka", "vika"] },
  { name: "Caroline Wozniacki", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2018 Australian Open champion and former World No. 1.", aliases: ["wozniacki"] },
  { name: "Lleyton Hewitt", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2001 US Open, 2002 Wimbledon).", aliases: ["hewitt"] },
  { name: "Marat Safin", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2000 US Open, 2005 Australian Open).", aliases: ["safin"] },
  { name: "Gustavo Kuerten", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "3-time Roland-Garros champion (1997, 2000, 2001).", aliases: ["kuerten", "guga"] },
  { name: "Mats Wilander", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "7 Grand Slam singles titles, winning 3 of 4 majors in 1988.", aliases: ["wilander"] },
  { name: "Jim Courier", tour: "ATP", tier: "Fan Favorite", points: 50, fact: "4 Grand Slam singles titles (2 Roland-Garros, 2 Australian Open).", aliases: ["courier"] },
  { name: "Li Na", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2011 Roland-Garros, 2014 Australian Open).", aliases: ["na li"] },
  { name: "Petra Kvitova", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2-time Wimbledon champion (2011 and 2014).", aliases: ["kvitova"] },
  { name: "Elena Rybakina", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2022 Wimbledon singles champion.", aliases: ["rybakina"] },
  { name: "Bianca Andreescu", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2019 US Open champion at age 19.", aliases: ["andreescu"] },
  { name: "Sloane Stephens", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2017 US Open singles champion.", aliases: ["stephens"] },
  { name: "Lindsay Davenport", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (1998 US Open, 1999 Wimbledon, 2000 AO).", aliases: ["davenport"] },
  { name: "Jennifer Capriati", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "3 Grand Slam singles titles (2001 & 2002 Australian Open, 2001 Roland-Garros).", aliases: ["capriati"] },
  { name: "Amelie Mauresmo", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles in 2006 (Australian Open and Wimbledon).", aliases: ["mauresmo"] },
  { name: "Svetlana Kuznetsova", tour: "WTA", tier: "Fan Favorite", points: 50, fact: "2 Grand Slam singles titles (2004 US Open, 2009 Roland-Garros).", aliases: ["kuznetsova"] },

  // Tier 3: Deep Cut (75 pts)
  { name: "Emma Raducanu", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2021 US Open champion—the first qualifier in Open Era history to win a Slam.", aliases: ["raducanu"] },
  { name: "Goran Ivanisevic", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2001 Wimbledon champion as a wildcard ranked No. 125.", aliases: ["ivanisevic"] },
  { name: "Marin Cilic", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2014 US Open champion.", aliases: ["cilic"] },
  { name: "Michael Chang", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1989 Roland-Garros champion—youngest men's singles Slam winner at 17.", aliases: ["chang"] },
  { name: "Pat Rafter", tour: "ATP", tier: "Deep Cut", points: 75, fact: "Back-to-back US Open champion in 1997 and 1998.", aliases: ["rafter", "patrick rafter"] },
  { name: "Yevgeny Kafelnikov", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2 Grand Slam singles titles (1996 Roland-Garros, 1999 Australian Open).", aliases: ["kafelnikov"] },
  { name: "Juan Carlos Ferrero", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2003 Roland-Garros champion and former World No. 1.", aliases: ["ferrero"] },
  { name: "Carlos Moya", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1998 Roland-Garros champion.", aliases: ["moya"] },
  { name: "Pat Cash", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1987 Wimbledon champion, famous for climbing into the player's box.", aliases: ["cash"] },
  { name: "Michael Stich", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1991 Wimbledon champion, beating Edberg and Becker in straight sets.", aliases: ["stich"] },
  { name: "Richard Krajicek", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1996 Wimbledon champion—the only man to beat Pete Sampras there in 8 years.", aliases: ["krajicek"] },
  { name: "Thomas Muster", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1995 Roland-Garros champion and former World No. 1.", aliases: ["muster"] },
  { name: "Sergi Bruguera", tour: "ATP", tier: "Deep Cut", points: 75, fact: "Back-to-back Roland-Garros champion in 1993 and 1994.", aliases: ["bruguera"] },
  { name: "Guillermo Vilas", tour: "ATP", tier: "Deep Cut", points: 75, fact: "4 Grand Slam singles titles (1977 Roland-Garros & US Open, 1978–79 AO).", aliases: ["vilas"] },
  { name: "Ilie Nastase", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2 Grand Slam singles titles (1972 US Open, 1973 Roland-Garros).", aliases: ["nastase"] },
  { name: "Stan Smith", tour: "ATP", tier: "Deep Cut", points: 75, fact: "2 Grand Slam singles titles (1971 US Open, 1972 Wimbledon).", aliases: ["stan smith"] },
  { name: "Ken Rosewall", tour: "ATP", tier: "Deep Cut", points: 75, fact: "4 Open Era singles Slams (8 overall), winning the 1972 AO at age 37.", aliases: ["rosewall"] },
  { name: "John Newcombe", tour: "ATP", tier: "Deep Cut", points: 75, fact: "5 Open Era singles Slams (7 overall).", aliases: ["newcombe"] },
  { name: "Yannick Noah", tour: "ATP", tier: "Deep Cut", points: 75, fact: "1983 Roland-Garros champion—the most recent French men's singles winner.", aliases: ["noah"] },
  { name: "Jelena Ostapenko", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2017 Roland-Garros champion as an unseeded 20-year-old.", aliases: ["ostapenko"] },
  { name: "Barbora Krejcikova", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2 Grand Slam singles titles (2021 Roland-Garros, 2024 Wimbledon).", aliases: ["krejcikova"] },
  { name: "Marketa Vondrousova", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2023 Wimbledon champion—first unseeded women's champion there in the Open Era.", aliases: ["vondrousova"] },
  { name: "Sofia Kenin", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2020 Australian Open champion.", aliases: ["kenin"] },
  { name: "Flavia Pennetta", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2015 US Open champion, retiring from tennis on the trophy stage.", aliases: ["pennetta"] },
  { name: "Marion Bartoli", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2013 Wimbledon champion without dropping a set.", aliases: ["bartoli"] },
  { name: "Samantha Stosur", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2011 US Open champion.", aliases: ["stosur", "sam stosur"] },
  { name: "Francesca Schiavone", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2010 Roland-Garros champion—the first Italian woman to win a Slam singles title.", aliases: ["schiavone"] },
  { name: "Ana Ivanovic", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2008 Roland-Garros champion and former World No. 1.", aliases: ["ivanovic"] },
  { name: "Mary Pierce", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2 Grand Slam singles titles (1995 Australian Open, 2000 Roland-Garros).", aliases: ["pierce"] },
  { name: "Arantxa Sanchez Vicario", tour: "WTA", tier: "Deep Cut", points: 75, fact: "4 Grand Slam singles titles (3 Roland-Garros, 1 US Open).", aliases: ["sanchez vicario", "arantxa sanchez"] },
  { name: "Gabriela Sabatini", tour: "WTA", tier: "Deep Cut", points: 75, fact: "1990 US Open champion.", aliases: ["sabatini"] },
  { name: "Conchita Martinez", tour: "WTA", tier: "Deep Cut", points: 75, fact: "1994 Wimbledon champion.", aliases: ["conchita martinez"] },
  { name: "Jana Novotna", tour: "WTA", tier: "Deep Cut", points: 75, fact: "1998 Wimbledon champion.", aliases: ["novotna"] },
  { name: "Evonne Goolagong", tour: "WTA", tier: "Deep Cut", points: 75, fact: "7 Grand Slam singles titles (4 Australian Open, 2 Wimbledon, 1 Roland-Garros).", aliases: ["goolagong", "evonne goolagong cawley"] },
  { name: "Hana Mandlikova", tour: "WTA", tier: "Deep Cut", points: 75, fact: "4 Grand Slam singles titles across three majors.", aliases: ["mandlikova"] },
  { name: "Tracy Austin", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2-time US Open champion (1979 at age 16, and 1981).", aliases: ["tracy austin"] },
  { name: "Virginia Wade", tour: "WTA", tier: "Deep Cut", points: 75, fact: "3 Grand Slam singles titles, highlighted by the 1977 Wimbledon centenary.", aliases: ["wade"] },
  { name: "Margaret Court", tour: "WTA", tier: "Deep Cut", points: 75, fact: "11 Open Era singles Slams (24 overall), including the 1970 Calendar Slam.", aliases: ["margaret court"] },
  { name: "Madison Keys", tour: "WTA", tier: "Deep Cut", points: 75, fact: "2025 Australian Open singles champion.", aliases: ["keys"] },

  // Tier 4: Ace (100 pts)
  { name: "Gaston Gaudio", tour: "ATP", tier: "Ace", points: 100, fact: "2004 Roland-Garros champion—saved two match points in an all-Argentine five-set final.", aliases: ["gaudio"] },
  { name: "Thomas Johansson", tour: "ATP", tier: "Ace", points: 100, fact: "2002 Australian Open champion, defeating Marat Safin in four sets.", aliases: ["johansson"] },
  { name: "Albert Costa", tour: "ATP", tier: "Ace", points: 100, fact: "2002 Roland-Garros champion.", aliases: ["albert costa"] },
  { name: "Petr Korda", tour: "ATP", tier: "Ace", points: 100, fact: "1998 Australian Open champion.", aliases: ["korda", "petr korda"] },
  { name: "Andres Gomez", tour: "ATP", tier: "Ace", points: 100, fact: "1990 Roland-Garros champion from Ecuador.", aliases: ["andres gomez", "gomez"] },
  { name: "Johan Kriek", tour: "ATP", tier: "Ace", points: 100, fact: "Back-to-back Australian Open champion in 1981 and 1982.", aliases: ["kriek"] },
  { name: "Brian Teacher", tour: "ATP", tier: "Ace", points: 100, fact: "1980 Australian Open champion.", aliases: ["teacher"] },
  { name: "Roscoe Tanner", tour: "ATP", tier: "Ace", points: 100, fact: "January 1977 Australian Open champion.", aliases: ["tanner"] },
  { name: "Vitas Gerulaitis", tour: "ATP", tier: "Ace", points: 100, fact: "December 1977 Australian Open champion.", aliases: ["gerulaitis"] },
  { name: "Mark Edmondson", tour: "ATP", tier: "Ace", points: 100, fact: "1976 Australian Open champion—lowest-ranked men's Slam winner at No. 212.", aliases: ["edmondson"] },
  { name: "Manuel Orantes", tour: "ATP", tier: "Ace", points: 100, fact: "1975 US Open champion on green clay at Forest Hills.", aliases: ["orantes"] },
  { name: "Adriano Panatta", tour: "ATP", tier: "Ace", points: 100, fact: "1976 Roland-Garros champion.", aliases: ["panatta"] },
  { name: "Jan Kodes", tour: "ATP", tier: "Ace", points: 100, fact: "3 Grand Slam singles titles (1970 & 1971 Roland-Garros, 1973 Wimbledon).", aliases: ["kodes"] },
  { name: "Andres Gimeno", tour: "ATP", tier: "Ace", points: 100, fact: "1972 Roland-Garros champion at age 34.", aliases: ["gimeno"] },
  { name: "Iva Majoli", tour: "WTA", tier: "Ace", points: 100, fact: "1997 Roland-Garros champion, ending Martina Hingis's Calendar Slam bid.", aliases: ["majoli"] },
  { name: "Anastasia Myskina", tour: "WTA", tier: "Ace", points: 100, fact: "2004 Roland-Garros champion—the first Russian woman to win a singles Slam.", aliases: ["myskina"] },
  { name: "Barbara Jordan", tour: "WTA", tier: "Ace", points: 100, fact: "1979 Australian Open champion.", aliases: ["barbara jordan"] },
  { name: "Chris O'Neil", tour: "WTA", tier: "Ace", points: 100, fact: "1978 Australian Open champion as an unseeded player.", aliases: ["oneil", "chris oneil", "o'neil"] },
  { name: "Kerry Melville Reid", tour: "WTA", tier: "Ace", points: 100, fact: "January 1977 Australian Open champion.", aliases: ["kerry reid", "kerry melville", "melville"] },
  { name: "Sue Barker", tour: "WTA", tier: "Ace", points: 100, fact: "1976 Roland-Garros champion.", aliases: ["barker"] },
  { name: "Virginia Ruzici", tour: "WTA", tier: "Ace", points: 100, fact: "1978 Roland-Garros champion.", aliases: ["ruzici"] },
  { name: "Mima Jausovec", tour: "WTA", tier: "Ace", points: 100, fact: "1977 Roland-Garros champion.", aliases: ["jausovec"] },
  { name: "Ann Haydon-Jones", tour: "WTA", tier: "Ace", points: 100, fact: "1969 Wimbledon champion (3 career singles Slams).", aliases: ["ann jones", "haydon-jones", "haydon jones"] },
  { name: "Nancy Richey", tour: "WTA", tier: "Ace", points: 100, fact: "1968 Roland-Garros—the very first women's singles Slam of the Open Era.", aliases: ["richey"] }
];

// Normalize strings for diacritic- and punctuation-tolerant matching.
function normalize(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const LOOKUP = new Map();
for (const champ of CHAMPIONS) {
  LOOKUP.set(normalize(champ.name), champ);
  for (const alias of champ.aliases || []) {
    LOOKUP.set(normalize(alias), champ);
  }
}

// DOM elements
const statusEl = document.getElementById("firebase-status");
const clockEl = document.getElementById("shot-clock");
const clockStateEl = document.getElementById("clock-state");
const clockBarEl = document.getElementById("clock-bar");
const clockTrackEl = document.querySelector(".clock-track");
const statBestEl = document.getElementById("stat-best");
const statStreakEl = document.getElementById("stat-streak");
const statAcesEl = document.getElementById("stat-aces");
const formEl = document.getElementById("guess-form");
const inputEl = document.getElementById("player-input");
const submitBtn = document.getElementById("submit-btn");
const resetBtn = document.getElementById("reset-btn");
const resultPanel = document.getElementById("result-panel");
const resultTierEl = document.getElementById("result-tier");
const resultNameEl = document.getElementById("result-name");
const resultPointsEl = document.getElementById("result-points");
const resultDetailEl = document.getElementById("result-detail");
const rarerPicksEl = document.getElementById("rarer-picks");
const rarerPicksListEl = document.getElementById("rarer-picks-list");
const historySection = document.getElementById("history-section");
const historyList = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history-btn");

// Game state
let remainingMs = SHOT_CLOCK_SECONDS * 1000;
let timerId = null;
let lastTick = 0;
let roundEnded = false;

function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { best: 0, streak: 0, aces: 0, history: [] };
    const parsed = JSON.parse(raw);
    return {
      best: Number(parsed.best) || 0,
      streak: Number(parsed.streak) || 0,
      aces: Number(parsed.aces) || 0,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 6) : []
    };
  } catch {
    return { best: 0, streak: 0, aces: 0, history: [] };
  }
}

let stats = loadStats();

function saveStats() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

function renderStats() {
  statBestEl.textContent = String(stats.best);
  statStreakEl.textContent = String(stats.streak);
  statAcesEl.textContent = String(stats.aces);

  if (stats.history.length === 0) {
    historySection.hidden = true;
    return;
  }

  historySection.hidden = false;
  historyList.innerHTML = "";
  for (const item of stats.history) {
    const li = document.createElement("li");
    li.className = "history-row";

    const label = document.createElement("span");
    label.textContent = item.label;

    const meta = document.createElement("span");
    meta.className = "history-meta";

    const tierSpan = document.createElement("span");
    tierSpan.textContent = item.tier;

    const scoreSpan = document.createElement("span");
    scoreSpan.className = `history-score${item.points === 0 ? " is-zero" : ""}`;
    scoreSpan.textContent = `${item.points} pts`;

    meta.append(tierSpan, scoreSpan);
    li.append(label, meta);
    historyList.appendChild(li);
  }
}

function updateClockUI() {
  const seconds = Math.max(0, remainingMs / 1000);
  const pct = (seconds / SHOT_CLOCK_SECONDS) * 100;

  clockEl.textContent = `${seconds.toFixed(1)}s`;
  clockBarEl.style.width = `${pct}%`;
  clockTrackEl.setAttribute("aria-valuenow", seconds.toFixed(1));

  const isDanger = seconds <= 6;
  const isWarning = !isDanger && seconds <= 12;

  clockEl.classList.toggle("is-danger", isDanger);
  clockEl.classList.toggle("is-warning", isWarning);
  clockBarEl.classList.toggle("is-danger", isDanger);
  clockBarEl.classList.toggle("is-warning", isWarning);
}

function stopClock() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startClock() {
  if (timerId !== null || roundEnded) return;
  lastTick = performance.now();
  clockStateEl.textContent = "Clock running";
  timerId = setInterval(() => {
    const now = performance.now();
    remainingMs = Math.max(0, remainingMs - (now - lastTick));
    lastTick = now;
    updateClockUI();

    if (remainingMs <= 0) {
      stopClock();
      finishRound(null, "Time Violation");
    }
  }, 60);
}

function sampleRarerPicks(minPoints) {
  const pool = CHAMPIONS.filter((c) => c.points > minPoints);
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

function tierBadgeClass(tier) {
  if (tier === "Ace") return "tier-badge tier-ace";
  if (tier === "Deep Cut") return "tier-badge tier-deep";
  if (tier === "Fan Favorite") return "tier-badge tier-fan";
  if (tier === "Fault" || tier === "Time Violation") return "tier-badge tier-miss";
  return "tier-badge";
}

function finishRound(match, missReason = null, rawGuess = "") {
  roundEnded = true;
  stopClock();
  inputEl.disabled = true;
  submitBtn.disabled = true;

  resultPanel.hidden = false;
  resultPanel.classList.remove("is-ace", "is-miss");

  if (match) {
    const elapsed = (SHOT_CLOCK_SECONDS - remainingMs / 1000).toFixed(1);
    clockStateEl.textContent = `Returned in ${elapsed}s`;

    resultTierEl.className = tierBadgeClass(match.tier);
    resultTierEl.textContent = `${match.tier} · ${match.tour}`;
    resultNameEl.textContent = match.name;
    resultPointsEl.textContent = String(match.points);
    resultDetailEl.textContent = match.fact;

    if (match.points === 100) {
      resultPanel.classList.add("is-ace");
      stats.aces += 1;
    }

    stats.streak += 1;
    if (match.points > stats.best) stats.best = match.points;
    stats.history.unshift({ label: match.name, tier: match.tier, points: match.points });
    stats.history = stats.history.slice(0, 6);

    const rarer = sampleRarerPicks(match.points);
    if (rarer.length > 0) {
      rarerPicksEl.hidden = false;
      rarerPicksListEl.innerHTML = "";
      for (const pick of rarer) {
        const chip = document.createElement("span");
        chip.className = "rarer-chip";
        chip.textContent = `${pick.name} (${pick.points})`;
        rarerPicksListEl.appendChild(chip);
      }
    } else {
      rarerPicksEl.hidden = true;
    }
  } else {
    const reason = missReason || "Fault";
    clockStateEl.textContent = reason;
    resultPanel.classList.add("is-miss");
    resultTierEl.className = tierBadgeClass(reason);
    resultTierEl.textContent = reason;
    resultNameEl.textContent = reason === "Time Violation" ? "Shot clock expired" : `"${rawGuess}" not matched`;
    resultPointsEl.textContent = "0";
    resultDetailEl.textContent =
      reason === "Time Violation"
        ? "You ran out of time on the 25-second serve clock. Hit New Serve to try again."
        : "Not recognized as an Open Era (1968–present) singles Grand Slam champion in this proof-of-concept pool. Try full name spelling or hit New Serve.";

    stats.streak = 0;
    stats.history.unshift({
      label: reason === "Time Violation" ? "Time Violation" : rawGuess,
      tier: reason,
      points: 0
    });
    stats.history = stats.history.slice(0, 6);

    const sampleAces = sampleRarerPicks(75);
    rarerPicksEl.hidden = false;
    rarerPicksListEl.innerHTML = "";
    for (const pick of sampleAces) {
      const chip = document.createElement("span");
      chip.className = "rarer-chip";
      chip.textContent = `${pick.name} (${pick.points})`;
      rarerPicksListEl.appendChild(chip);
    }
  }

  saveStats();
  renderStats();
}

function resetRound() {
  stopClock();
  roundEnded = false;
  remainingMs = SHOT_CLOCK_SECONDS * 1000;
  updateClockUI();
  clockStateEl.textContent = "Ready on first key";
  inputEl.disabled = false;
  submitBtn.disabled = false;
  inputEl.value = "";
  resultPanel.hidden = true;
  inputEl.focus();
}

// Event listeners
inputEl.addEventListener("input", () => {
  if (!roundEnded && inputEl.value.trim().length > 0) {
    startClock();
  }
});

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  if (roundEnded) return;

  const rawGuess = inputEl.value.trim();
  if (!rawGuess) {
    inputEl.focus();
    return;
  }

  const key = normalize(rawGuess);
  const match = LOOKUP.get(key) || null;
  finishRound(match, match ? null : "Fault", rawGuess);
});

resetBtn.addEventListener("click", resetRound);

clearHistoryBtn.addEventListener("click", () => {
  stats = { best: 0, streak: 0, aces: 0, history: [] };
  saveStats();
  renderStats();
});

// Boot
async function boot() {
  renderStats();
  updateClockUI();

  const fb = await initFirebase();
  if (fb.mode === "firebase") {
    statusEl.textContent = "Firebase Connected";
    statusEl.classList.add("is-connected");
  } else {
    statusEl.textContent = "Local Mode · Firebase Ready";
  }
}

boot();
