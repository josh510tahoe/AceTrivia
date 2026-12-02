#!/usr/bin/env python3
"""
Build the canonical AceTrivia WTA database:
  1. Official Year-End WTA Top 50 Rankings (1984–2026)
  2. Open Era WTA Grand Slam Singles Titles (1968 Roland Garros – 2026 US Open)
  3. WTA 1000 / Premier Mandatory / Premier 5 / Tier I Singles Titles (1990 – 2026 Wuhan)
  4. Enriched WTA Player Directory with rarity scores for trivia prompts

Sources:
- 1984–2025 rankings: Jeff Sackmann WTA archive (wta_rankings_*.csv, final ranking date of each year)
- 2026 rankings: Official 2026 Year-End PIF WTA Rankings (Nov 2026)
- 1968–2026 RG titles: Jeff Sackmann WTA archive (wta_matches_1968..2026.csv)
- 2026 second-half titles: Official 2026 WTA Wimbledon, US Open, and WTA 1000 results
- Player metadata: Jeff Sackmann WTA archive (wta_players.csv)

Outputs:
- data/wta_top50_by_year.json
- data/wta_top50_by_year.csv
- data/wta_big_titles.json
- data/wta_big_titles.csv
- data/wta_players_index.json
"""

import csv
import json
import math
import os
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WTA_DIR = Path(os.environ.get("SACKMANN_WTA_DIR", "/tmp/sackmann-wta/wta"))

# Official 2026 Year-End PIF WTA Rankings (published Nov 16/23, 2026 after WTA Finals)
TOP50_2026 = [
    (1, "Elena Rybakina", "KAZ", 8099),
    (2, "Mirra Andreeva", "RUS", 7806),
    (3, "Aryna Sabalenka", "BLR", 6685),
    (4, "Coco Gauff", "USA", 6163),
    (5, "Jessica Pegula", "USA", 6160),
    (6, "Elina Svitolina", "UKR", 5921),
    (7, "Linda Noskova", "CZE", 4743),
    (8, "Karolina Muchova", "CZE", 4665),
    (9, "Iga Swiatek", "POL", 4188),
    (10, "Marta Kostyuk", "UKR", 3910),
    (11, "Diana Shnaider", "RUS", 3238),
    (12, "Maja Chwalinska", "POL", 3016),
    (13, "Iva Jovic", "USA", 2941),
    (14, "Elise Mertens", "BEL", 2540),
    (15, "Alexandra Eala", "PHI", 2392),
    (16, "Sorana Cirstea", "ROU", 2386),
    (17, "Naomi Osaka", "JPN", 2315),
    (18, "Leylah Fernandez", "CAN", 2201),
    (19, "Madison Keys", "USA", 2175),
    (20, "Belinda Bencic", "SUI", 2168),
    (21, "Victoria Mboko", "CAN", 2143),
    (22, "Qinwen Zheng", "CHN", 2017),
    (23, "Amanda Anisimova", "USA", 1963),
    (24, "Marie Bouzkova", "CZE", 1959),
    (25, "Jelena Ostapenko", "LAT", 1916),
    (26, "Anna Kalinskaya", "RUS", 1913),
    (27, "Emma Navarro", "USA", 1819),
    (28, "Anastasia Potapova", "AUT", 1814),
    (29, "Maria Sakkari", "GRE", 1779),
    (30, "Nikola Bartunkova", "CZE", 1711),
    (31, "Ann Li", "USA", 1681),
    (32, "Ekaterina Alexandrova", "RUS", 1641),
    (33, "Sara Bejlek", "CZE", 1614),
    (34, "Diane Parry", "FRA", 1521),
    (35, "Jasmine Paolini", "ITA", 1512),
    (36, "Talia Gibson", "AUS", 1342),
    (37, "Peyton Stearns", "USA", 1316),
    (38, "Xinyu Wang", "CHN", 1288),
    (39, "Donna Vekic", "CRO", 1281),
    (40, "Liudmila Samsonova", "RUS", 1234),
    (41, "Ashlyn Krueger", "USA", 1233),
    (42, "Daria Snigur", "UKR", 1223),
    (43, "Magda Linette", "POL", 1176),
    (44, "Cristina Bucsa", "ESP", 1176),
    (45, "Kamilla Rakhimova", "RUS", 1164),
    (46, "Hailey Baptiste", "USA", 1153),
    (47, "Kimberly Birrell", "AUS", 1146),
    (48, "Katerina Siniakova", "CZE", 1143),
    (49, "Barbora Krejcikova", "CZE", 1133),
    (50, "Katie Boulter", "GBR", 1125),
]

# Remaining 2026 Grand Slam finals after 2026 Roland Garros (already in wta_matches_2026.csv)
EXTRA_GRAND_SLAMS_2026 = [
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-07-11",
        "tournament": "Wimbledon",
        "surface": "Grass",
        "winnerName": "Linda Noskova",
        "runnerUpName": "Karolina Muchova",
        "score": "6-2 5-7 6-3",
    },
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-09-12",
        "tournament": "US Open",
        "surface": "Hard",
        "winnerName": "Elena Rybakina",
        "runnerUpName": "Aryna Sabalenka",
        "score": "6-4 5-7 6-2",
    },
]

# Remaining 2026 WTA 1000 finals after 2026 Rome (Doha, Dubai, IW, Miami, Madrid, Rome are in wta_matches_2026.csv)
EXTRA_WTA1000_2026 = [
    {
        "category": "wta1000",
        "year": 2026,
        "date": "2026-08-13",
        "tournament": "Canada WTA 1000",
        "surface": "Hard",
        "winnerName": "Iga Swiatek",
        "runnerUpName": "Elena Rybakina",
        "score": "6-2 6-3",
    },
    {
        "category": "wta1000",
        "year": 2026,
        "date": "2026-08-24",
        "tournament": "Cincinnati WTA 1000",
        "surface": "Hard",
        "winnerName": "Coco Gauff",
        "runnerUpName": "Jessica Pegula",
        "score": "6-2 6-4",
    },
    {
        "category": "wta1000",
        "year": 2026,
        "date": "2026-10-11",
        "tournament": "Beijing WTA 1000",
        "surface": "Hard",
        "winnerName": "Qinwen Zheng",
        "runnerUpName": "Mirra Andreeva",
        "score": "7-5 6-4",
    },
    {
        "category": "wta1000",
        "year": 2026,
        "date": "2026-10-18",
        "tournament": "Wuhan WTA 1000",
        "surface": "Hard",
        "winnerName": "Maja Chwalinska",
        "runnerUpName": "Sonay Kartal",
        "score": "2-6 6-4 6-2",
    },
]

# Friendly canonical display names for specific Sackmann WTA IDs
DISPLAY_NAME_OVERRIDES = {
    "216133": "Xinyu Wang",
    "201419": "Na Li",
}

# Known IOC overrides for historical/recent switches
IOC_NORMALIZE = {
    "URS": "RUS",
    "TCH": "CZE",
    "FRG": "GER",
    "GDR": "GER",
    "YUG": "SRB",
    "SCG": "SRB",
}


def normalize_name(name: str) -> str:
    decomposed = unicodedata.normalize("NFD", name)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", stripped.lower()).strip()


def format_iso_date(yyyymmdd: str) -> str | None:
    s = (yyyymmdd or "").strip()
    if len(s) == 8 and s.isdigit():
        return f"{s[:4]}-{s[4:6]}-{s[6:8]}"
    return None


def parse_int(value: str) -> int | None:
    s = (value or "").strip()
    if not s:
        return None
    try:
        return int(float(s))
    except ValueError:
        return None


def make_wta_id(raw_id: str) -> str:
    raw = (raw_id or "").strip()
    return raw if raw.startswith("W") else f"W{raw}"


def normalize_gs_name(name: str) -> str:
    nl = name.strip().lower()
    if "australian" in nl:
        return "Australian Open"
    if "roland garros" in nl or "french" in nl:
        return "Roland Garros"
    if "wimbledon" in nl:
        return "Wimbledon"
    if "us open" in nl:
        return "US Open"
    return name.strip()


def classify_wta1000(year: int, level: str, name: str, tourney_date: str) -> str | None:
    """
    Classify official WTA Tier I (1990–2008), Premier Mandatory & Premier 5 (2009–2020),
    and WTA 1000 (2021–2026) tournaments.
    """
    if year < 1990:
        return None

    nl = (name or "").strip().lower()
    month = int(tourney_date[4:6]) if len(tourney_date) >= 6 and tourney_date[4:6].isdigit() else 0

    # From 2000–2008, Sackmann tags Tier I explicitly as 'T1'.
    if 2000 <= year <= 2008 and level != "T1":
        return None

    if "indian wells" in nl:
        return "Indian Wells WTA 1000" if year >= 1996 else None
    if "miami" in nl or "key biscayne" in nl:
        return "Miami WTA 1000"
    if "madrid" in nl:
        return "Madrid WTA 1000" if year >= 2009 else None
    if "rome" in nl or "roma" in nl or "italian open" in nl:
        return "Rome WTA 1000"
    if "canadian" in nl or "canada" in nl or "toronto" in nl or "montreal" in nl:
        return "Canada WTA 1000"
    if "cincinnati" in nl:
        return "Cincinnati WTA 1000" if year >= 2009 else None
    if "beijing" in nl or "china open" in nl:
        return "Beijing WTA 1000" if year >= 2009 else None
    if "wuhan" in nl:
        return "Wuhan WTA 1000" if year >= 2014 else None
    if "doha" in nl or "qatar" in nl:
        if year in (2008, 2012, 2013, 2014, 2016, 2018, 2020, 2022, 2024, 2025, 2026):
            return "Doha WTA 1000"
        return None
    if "dubai" in nl:
        if year in (2009, 2010, 2011, 2015, 2017, 2019, 2021, 2023, 2024, 2025, 2026):
            return "Dubai WTA 1000"
        return None
    if "guadalajara" in nl and year in (2022, 2023):
        return "Guadalajara WTA 1000"

    # Historical Tier I / Premier 5 (1990–2013)
    if "tokyo" in nl:
        if 1993 <= year <= 1999 and month in (1, 2):
            return "Tokyo Pan Pacific"
        if 2000 <= year <= 2008 and level == "T1":
            return "Tokyo Pan Pacific"
        if 2009 <= year <= 2013 and level == "P" and month in (9, 10):
            return "Tokyo Pan Pacific"
        return None
    if ("hilton head" in nl or "charleston" in nl) and 1990 <= year <= 2008:
        return "Charleston Tier I"
    if "berlin" in nl and 1990 <= year <= 2008:
        return "Berlin Tier I"
    if "zurich" in nl and 1993 <= year <= 2007:
        return "Zurich Tier I"
    if "moscow" in nl and 1997 <= year <= 2008:
        return "Moscow Tier I"
    if "san diego" in nl and 2004 <= year <= 2007:
        return "San Diego Tier I"
    if "chicago" in nl and year == 1990:
        return "Chicago Tier I"
    if "boca raton" in nl and year in (1991, 1992):
        return "Boca Raton Tier I"
    if "philadelphia" in nl and 1993 <= year <= 1995:
        return "Philadelphia Tier I"

    return None


def compute_rarity_score(
    best_year_end_rank: int | None,
    grand_slam_count: int,
    wta1000_count: int,
    top50_count: int,
) -> int:
    """
    Compute a 5–100 baseline trivia rarity score (higher = rarer = more points),
    calibrated identically to the AceTrivia ATP rarity formula.
    For pre-1984 Open Era legends (before archived computerized Top 50 data),
    infer effective rank/longevity from Grand Slam count so icons like Court,
    King, and Goolagong are appropriately rated as famous picks.
    """
    gs_prominence = 45.0 * (math.log1p(grand_slam_count) / math.log1p(24))
    m_prominence = 20.0 * (math.log1p(wta1000_count) / math.log1p(40))

    if best_year_end_rank is not None:
        effective_rank = best_year_end_rank
    elif grand_slam_count >= 3:
        effective_rank = 1
    elif grand_slam_count == 2:
        effective_rank = 4
    elif grand_slam_count == 1:
        effective_rank = 10
    else:
        effective_rank = 56

    effective_top50 = max(top50_count, min(16, grand_slam_count * 2 + 2)) if grand_slam_count > 0 else top50_count
    rank_prominence = 25.0 * max(0.0, 1.0 - (effective_rank - 1) / 55.0)
    longevity_prominence = 10.0 * (min(effective_top50, 20) / 20.0)
    prominence = gs_prominence + m_prominence + rank_prominence + longevity_prominence
    return max(5, min(100, round(100.0 - prominence)))


def load_wta_players():
    by_raw_id = {}
    by_norm = {}
    with (WTA_DIR / "wta_players.csv").open(encoding="utf-8", errors="replace") as fh:
        for row in csv.DictReader(fh):
            raw_id = (row.get("player_id") or "").strip()
            if not raw_id:
                continue
            first = (row.get("name_first") or "").strip()
            last = (row.get("name_last") or "").strip()
            full = DISPLAY_NAME_OVERRIDES.get(raw_id, f"{first} {last}".strip())
            if not full:
                continue
            hand = (row.get("hand") or "").strip().upper()
            if hand not in ("R", "L"):
                hand = None
            ioc = (row.get("ioc") or "").strip().upper() or "UNK"
            ioc = IOC_NORMALIZE.get(ioc, ioc)
            info = {
                "rawId": raw_id,
                "playerId": make_wta_id(raw_id),
                "name": full,
                "normalizedName": normalize_name(full),
                "country": ioc,
                "hand": hand,
                "heightCm": parse_int(row.get("height", "")),
                "birthdate": format_iso_date(row.get("dob", "")),
            }
            by_raw_id[raw_id] = info
            by_norm.setdefault(info["normalizedName"], []).append(info)
            # Also index original Sackmann spelling if overridden
            orig_norm = normalize_name(f"{first} {last}".strip())
            if orig_norm != info["normalizedName"]:
                by_norm.setdefault(orig_norm, []).append(info)
    return by_raw_id, by_norm


def pick_player_by_name(by_norm, name: str, prefer_ioc: str | None = None):
    candidates = by_norm.get(normalize_name(name), [])
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]
    if prefer_ioc:
        for c in candidates:
            if c["country"] == prefer_ioc:
                return c
    # Prefer the candidate with birthdate/height filled in (active tour player)
    candidates_sorted = sorted(
        candidates,
        key=lambda c: (c["birthdate"] is not None, c["heightCm"] is not None, c["rawId"]),
        reverse=True,
    )
    return candidates_sorted[0]


def load_year_end_rankings_1984_2025(by_raw_id):
    year_last_date = {}
    ranking_files = sorted(WTA_DIR.glob("wta_rankings_*.csv"))

    for path in ranking_files:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                d = (row.get("ranking_date") or "").strip()
                if len(d) != 8 or not d.isdigit():
                    continue
                yr = int(d[:4])
                if 1984 <= yr <= 2025:
                    if yr not in year_last_date or d > year_last_date[yr]:
                        year_last_date[yr] = d

    by_year = {yr: [] for yr in year_last_date}
    seen_year_pid = {yr: set() for yr in year_last_date}
    for path in ranking_files:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                d = (row.get("ranking_date") or "").strip()
                if len(d) != 8 or not d.isdigit():
                    continue
                yr = int(d[:4])
                if yr not in year_last_date or d != year_last_date[yr]:
                    continue
                rk = parse_int(row.get("rank", ""))
                if rk is None or rk < 1 or rk > 50:
                    continue
                raw_pid = (row.get("player") or "").strip()
                pts = parse_int(row.get("points", ""))
                if raw_pid and raw_pid not in seen_year_pid[yr]:
                    seen_year_pid[yr].add(raw_pid)
                    by_year[yr].append((rk, raw_pid, pts))

    results = {}
    for yr in sorted(by_year):
        entries = []
        for rk, raw_pid, pts in sorted(by_year[yr], key=lambda x: (x[0], -(x[2] or 0), x[1])):
            meta = by_raw_id.get(raw_pid)
            if not meta:
                continue
            entries.append(
                {
                    "rank": rk,
                    "playerId": meta["playerId"],
                    "rawId": raw_pid,
                    "name": meta["name"],
                    "country": meta["country"],
                    "points": pts,
                }
            )
        results[yr] = (format_iso_date(year_last_date[yr]), entries)
    return results


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    by_raw_id, by_norm = load_wta_players()

    years_map = {}
    flat_rows = []
    players_agg = {}

    def ensure_player(meta, fallback_country="UNK"):
        pid = meta["playerId"]
        if pid not in players_agg:
            players_agg[pid] = {
                "playerId": pid,
                "name": meta["name"],
                "normalizedName": meta["normalizedName"],
                "country": meta["country"] if meta["country"] != "UNK" else fallback_country,
                "hand": meta["hand"],
                "heightCm": meta["heightCm"],
                "birthdate": meta["birthdate"],
                "yearEndTop50Years": [],
                "yearEndTop10Years": [],
                "yearEndNo1Years": [],
                "yearEndRanks": {},
                "grandSlamTitles": [],
                "wta1000Titles": [],
            }
        return players_agg[pid]

    # 1. Year-End WTA Top 50 (1984–2025)
    rankings_hist = load_year_end_rankings_1984_2025(by_raw_id)
    for yr, (rank_date, entries) in rankings_hist.items():
        if len(entries) < 20:
            raise RuntimeError(f"Expected >= 20 entries for WTA {yr}, got {len(entries)}")
        year_players = []
        for e in entries:
            meta = by_raw_id[e["rawId"]]
            agg = ensure_player(meta, e["country"])
            agg["yearEndTop50Years"].append(yr)
            agg["yearEndRanks"][str(yr)] = e["rank"]
            if e["rank"] <= 10:
                agg["yearEndTop10Years"].append(yr)
            if e["rank"] == 1:
                agg["yearEndNo1Years"].append(yr)

            year_players.append(
                {
                    "rank": e["rank"],
                    "playerId": e["playerId"],
                    "name": e["name"],
                    "country": agg["country"],
                    "points": e["points"],
                }
            )
            flat_rows.append(
                {
                    "year": yr,
                    "ranking_date": rank_date,
                    "rank": e["rank"],
                    "player_id": e["playerId"],
                    "name": e["name"],
                    "country": agg["country"],
                    "points": e["points"] if e["points"] is not None else "",
                }
            )

        years_map[str(yr)] = {
            "year": yr,
            "decade": (yr // 10) * 10,
            "rankingDate": rank_date,
            "source": "Sackmann WTA Rankings Archive",
            "count": len(year_players),
            "players": year_players,
        }

    # 1b. Official 2026 Year-End WTA Top 50
    year_players_2026 = []
    for rk, nm, ioc, pts in TOP50_2026:
        meta = pick_player_by_name(by_norm, nm, prefer_ioc=ioc)
        if not meta:
            raise RuntimeError(f"Could not find 2026 WTA Top 50 player in wta_players.csv: {nm}")
        # Preserve official 2026 country code if player changed representation (e.g., Potapova AUT)
        agg = ensure_player(meta, ioc)
        if ioc and ioc != "UNK":
            agg["country"] = ioc
        agg["yearEndTop50Years"].append(2026)
        agg["yearEndRanks"]["2026"] = rk
        if rk <= 10:
            agg["yearEndTop10Years"].append(2026)
        if rk == 1:
            agg["yearEndNo1Years"].append(2026)

        year_players_2026.append(
            {
                "rank": rk,
                "playerId": agg["playerId"],
                "name": agg["name"],
                "country": agg["country"],
                "points": pts,
            }
        )
        flat_rows.append(
            {
                "year": 2026,
                "ranking_date": "2026-11-16",
                "rank": rk,
                "player_id": agg["playerId"],
                "name": agg["name"],
                "country": agg["country"],
                "points": pts,
            }
        )

    years_map["2026"] = {
        "year": 2026,
        "decade": 2020,
        "rankingDate": "2026-11-16",
        "source": "Official 2026 Year-End PIF WTA Rankings",
        "count": len(year_players_2026),
        "players": year_players_2026,
    }

    # 2. Open Era WTA Grand Slams (1968 RG – 2026 USO) & WTA 1000 / Tier I (1990 – 2026)
    big_titles = []
    seen_keys = set()

    def register_title(category, year, date_iso, tournament, surface, winner_meta, runner_up_name, score):
        dedup_key = (category, year, tournament, date_iso or "")
        if dedup_key in seen_keys:
            return
        seen_keys.add(dedup_key)

        agg = ensure_player(winner_meta)
        decade = (year // 10) * 10
        entry = {
            "category": category,
            "year": year,
            "decade": decade,
            "date": date_iso,
            "tournament": tournament,
            "surface": surface or None,
            "winnerId": agg["playerId"],
            "winnerName": agg["name"],
            "winnerCountry": agg["country"],
            "runnerUpName": runner_up_name or None,
            "score": score or None,
        }
        big_titles.append(entry)
        compact_t = {
            "year": year,
            "decade": decade,
            "tournament": tournament,
            "surface": surface or None,
        }
        if category == "grand_slam":
            agg["grandSlamTitles"].append(compact_t)
        else:
            agg["wta1000Titles"].append(compact_t)

    for yr in range(1968, 2027):
        match_path = WTA_DIR / f"wta_matches_{yr}.csv"
        if not match_path.exists():
            continue
        with match_path.open(encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                if (row.get("round") or "").strip() != "F":
                    continue
                lvl = (row.get("tourney_level") or "").strip()
                tname = (row.get("tourney_name") or "").strip()
                tdate = (row.get("tourney_date") or "").strip()
                surface = (row.get("surface") or "").strip()
                wid_raw = (row.get("winner_id") or "").strip()
                wname = (row.get("winner_name") or "").strip()
                lname = (row.get("loser_name") or "").strip()
                score = (row.get("score") or "").strip()

                winner_meta = by_raw_id.get(wid_raw) or pick_player_by_name(by_norm, wname)
                if not winner_meta:
                    continue

                if lvl == "G":
                    # Skip Jan 1968 Australian Championships (pre-Open Era)
                    if yr == 1968 and "australian" in tname.lower():
                        continue
                    norm_t = normalize_gs_name(tname)
                    register_title("grand_slam", yr, format_iso_date(tdate), norm_t, surface, winner_meta, lname, score)
                elif yr >= 1990:
                    w1000_name = classify_wta1000(yr, lvl, tname, tdate)
                    if w1000_name:
                        register_title("wta1000", yr, format_iso_date(tdate), w1000_name, surface, winner_meta, lname, score)

    # Append second-half 2026 Grand Slams & WTA 1000 titles
    for item in EXTRA_GRAND_SLAMS_2026 + EXTRA_WTA1000_2026:
        winner_meta = pick_player_by_name(by_norm, item["winnerName"])
        if not winner_meta:
            raise RuntimeError(f"Could not find 2026 champion: {item['winnerName']}")
        register_title(
            item["category"],
            item["year"],
            item["date"],
            item["tournament"],
            item["surface"],
            winner_meta,
            item["runnerUpName"],
            item["score"],
        )

    big_titles.sort(key=lambda t: (t["year"], t["date"] or "", t["category"], t["tournament"]))

    # Group big titles by decade
    titles_by_decade = {}
    for t in big_titles:
        dec_key = str(t["decade"])
        if dec_key not in titles_by_decade:
            titles_by_decade[dec_key] = {
                "decade": t["decade"],
                "label": f"{t['decade']}s",
                "grandSlamTitles": [],
                "wta1000Titles": [],
                "grandSlamWinnerIds": [],
                "wta1000WinnerIds": [],
            }
        bucket = titles_by_decade[dec_key]
        if t["category"] == "grand_slam":
            bucket["grandSlamTitles"].append(t)
        else:
            bucket["wta1000Titles"].append(t)

    for bucket in titles_by_decade.values():
        bucket["grandSlamWinnerIds"] = sorted({t["winnerId"] for t in bucket["grandSlamTitles"]})
        bucket["wta1000WinnerIds"] = sorted({t["winnerId"] for t in bucket["wta1000Titles"]})
        bucket["grandSlamCount"] = len(bucket["grandSlamTitles"])
        bucket["wta1000Count"] = len(bucket["wta1000Titles"])

    # 3. Finalize player index with decade tags & rarity scores
    players_list = []
    players_lookup = {}

    for agg in players_agg.values():
        ranks = agg["yearEndRanks"]
        years = sorted(agg["yearEndTop50Years"])
        best_rank = min(ranks.values()) if ranks else None
        best_years = [int(y) for y, r in sorted(ranks.items()) if r == best_rank] if best_rank is not None else []

        gs_titles = agg["grandSlamTitles"]
        m_titles = agg["wta1000Titles"]
        gs_years = sorted({t["year"] for t in gs_titles})
        m_years = sorted({t["year"] for t in m_titles})
        gs_decades = sorted({t["decade"] for t in gs_titles})
        m_decades = sorted({t["decade"] for t in m_titles})
        top50_decades = sorted({(y // 10) * 10 for y in years})
        active_decades = sorted(set(top50_decades) | set(gs_decades) | set(m_decades))

        rarity_score = compute_rarity_score(
            best_year_end_rank=best_rank,
            grand_slam_count=len(gs_titles),
            wta1000_count=len(m_titles),
            top50_count=len(years),
        )

        record = {
            "playerId": agg["playerId"],
            "name": agg["name"],
            "normalizedName": agg["normalizedName"],
            "country": agg["country"],
            "hand": agg["hand"],
            "heightCm": agg["heightCm"],
            "birthdate": agg["birthdate"],
            "firstTop50Year": years[0] if years else None,
            "lastTop50Year": years[-1] if years else None,
            "yearEndTop50Count": len(years),
            "yearEndTop50Years": years,
            "top50Decades": top50_decades,
            "activeDecades": active_decades,
            "bestYearEndRank": best_rank,
            "bestYearEndRankYears": best_years,
            "yearEndTop10Count": len(agg["yearEndTop10Years"]),
            "yearEndTop10Years": sorted(agg["yearEndTop10Years"]),
            "yearEndNo1Count": len(agg["yearEndNo1Years"]),
            "yearEndNo1Years": sorted(agg["yearEndNo1Years"]),
            "yearEndRanks": ranks,
            "grandSlamTitlesCount": len(gs_titles),
            "grandSlamTitleYears": gs_years,
            "grandSlamTitleDecades": gs_decades,
            "grandSlamTitles": gs_titles,
            "wta1000TitlesCount": len(m_titles),
            "wta1000TitleYears": m_years,
            "wta1000TitleDecades": m_decades,
            "wta1000Titles": m_titles,
            "bigTitlesCount": len(gs_titles) + len(m_titles),
            "rarityScore": rarity_score,
        }
        players_list.append(record)
        players_lookup[record["playerId"]] = record

    for year_doc in years_map.values():
        for p in year_doc["players"]:
            full = players_lookup[p["playerId"]]
            p["grandSlamTitlesCount"] = full["grandSlamTitlesCount"]
            p["wta1000TitlesCount"] = full["wta1000TitlesCount"]
            p["rarityScore"] = full["rarityScore"]

    players_list.sort(
        key=lambda p: (
            -p["grandSlamTitlesCount"],
            -p["wta1000TitlesCount"],
            -p["yearEndTop50Count"],
            p["bestYearEndRank"] if p["bestYearEndRank"] is not None else 999,
            p["name"],
        )
    )

    gs_total = sum(1 for t in big_titles if t["category"] == "grand_slam")
    w1000_total = sum(1 for t in big_titles if t["category"] == "wta1000")
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    metadata = {
        "name": "AceTrivia WTA Database",
        "tour": "WTA",
        "yearStart": 1984,
        "yearEnd": 2026,
        "totalYears": len(years_map),
        "totalEntries": len(flat_rows),
        "uniquePlayers": len(players_list),
        "grandSlamTitlesTotal": gs_total,
        "grandSlamChampionsTotal": sum(1 for p in players_list if p["grandSlamTitlesCount"] > 0),
        "wta1000TitlesTotal": w1000_total,
        "wta1000ChampionsTotal": sum(1 for p in players_list if p["wta1000TitlesCount"] > 0),
        "generatedAt": generated_at,
    }

    (DATA_DIR / "wta_top50_by_year.json").write_text(
        json.dumps({"metadata": metadata, "years": years_map}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "wta_players_index.json").write_text(
        json.dumps({"metadata": metadata, "players": players_list}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "wta_big_titles.json").write_text(
        json.dumps(
            {
                "metadata": metadata,
                "byDecade": dict(sorted(titles_by_decade.items())),
                "titles": big_titles,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )

    with (DATA_DIR / "wta_top50_by_year.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f, fieldnames=["year", "ranking_date", "rank", "player_id", "name", "country", "points"]
        )
        writer.writeheader()
        writer.writerows(flat_rows)

    with (DATA_DIR / "wta_big_titles.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "category",
                "year",
                "decade",
                "date",
                "tournament",
                "surface",
                "winner_id",
                "winner_name",
                "winner_country",
                "runner_up_name",
                "score",
            ],
        )
        writer.writeheader()
        for t in big_titles:
            writer.writerow(
                {
                    "category": t["category"],
                    "year": t["year"],
                    "decade": t["decade"],
                    "date": t["date"] or "",
                    "tournament": t["tournament"],
                    "surface": t["surface"] or "",
                    "winner_id": t["winnerId"],
                    "winner_name": t["winnerName"],
                    "winner_country": t["winnerCountry"],
                    "runner_up_name": t["runnerUpName"] or "",
                    "score": t["score"] or "",
                }
            )

    print("WTA build complete:", json.dumps(metadata, indent=2))
    print("\nTop 10 WTA players by Grand Slams & WTA 1000s:")
    for p in players_list[:10]:
        print(
            f"  {p['name']:24s} ({p['country']}) | GS={p['grandSlamTitlesCount']:2d} | "
            f"WTA1000={p['wta1000TitlesCount']:2d} | Top50={p['yearEndTop50Count']:2d} | Rarity={p['rarityScore']}"
        )


if __name__ == "__main__":
    main()
