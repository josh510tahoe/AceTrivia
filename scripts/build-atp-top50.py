#!/usr/bin/env python3
"""
Build the canonical AceTrivia ATP database:
  1. Official Year-End ATP Top 50 Rankings (1973–2026)
  2. Open Era ATP Grand Slam Singles Titles (1968 Roland Garros – 2026 US Open)
  3. ATP Masters 1000 Singles Titles (1990 – 2026 Paris Masters)
  4. Enriched ATP Player Directory with rarity scores for trivia prompts

Sources:
- 1973–1984 rankings: Tennismylife/TML-Rankings-Database ("Official ATP Rankings")
- 1985–2025 rankings: Tennismylife/TML-Rankings-Database ("TML Rankings")
- 2026 rankings: Official 2026 Year-End PIF ATP Rankings (published 2026-11-23)
- 1968–2025 titles: Tennismylife/TML-Database (tourney_level G and M finals)
- 2026 titles: Official 2026 ATP Grand Slam & Masters 1000 results
- Player metadata: Tennismylife/TML-Database (ATP_Database.csv) + Sackmann atp_players.csv

Outputs:
- data/atp_top50_by_year.json
- data/atp_top50_by_year.csv
- data/atp_big_titles.json
- data/atp_big_titles.csv
- data/atp_players_index.json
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
TML_ROOT = Path(os.environ.get("TML_RANKINGS_DIR", "/tmp/tml-rankings"))
TML_MATCHES_DIR = Path(os.environ.get("TML_MATCHES_DIR", "/tmp/tml-database"))
ATP_DB_PATH = Path(os.environ.get("ATP_DB_PATH", "/tmp/ATP_Database.csv"))
SACKMANN_PLAYERS_PATH = Path(os.environ.get("SACKMANN_PLAYERS_PATH", "/tmp/sackmann_atp_players.csv"))

# Official 2026 Year-End PIF ATP Rankings (published Monday, 2026-11-23)
TOP50_2026 = [
    (1, "Alexander Zverev", "GER", 10350),
    (2, "Jannik Sinner", "ITA", 7950),
    (3, "Carlos Alcaraz", "ESP", 7600),
    (4, "Ben Shelton", "USA", 5570),
    (5, "Daniil Medvedev", "RUS", 4220),
    (6, "Arthur Fils", "FRA", 3825),
    (7, "Flavio Cobolli", "ITA", 3680),
    (8, "Frances Tiafoe", "USA", 3590),
    (9, "Taylor Fritz", "USA", 3300),
    (10, "Rafael Jodar", "ESP", 3234),
    (11, "Alex de Minaur", "AUS", 3170),
    (12, "Novak Djokovic", "SRB", 2940),
    (13, "Tommy Paul", "USA", 2925),
    (14, "Jiri Lehecka", "CZE", 2540),
    (15, "Jakub Mensik", "CZE", 2500),
    (16, "Alejandro Davidovich Fokina", "ESP", 2500),
    (17, "Felix Auger-Aliassime", "CAN", 2465),
    (18, "Casper Ruud", "NOR", 2435),
    (19, "Brandon Nakashima", "USA", 2360),
    (20, "Francisco Cerundolo", "ARG", 2220),
    (21, "Luciano Darderi", "ITA", 2160),
    (22, "Learner Tien", "USA", 2145),
    (23, "Andrey Rublev", "RUS", 2085),
    (24, "Karen Khachanov", "RUS", 1980),
    (25, "Alexander Bublik", "KAZ", 1885),
    (26, "Valentin Vacherot", "MON", 1790),
    (27, "Lorenzo Musetti", "ITA", 1785),
    (28, "Alexander Blockx", "BEL", 1640),
    (29, "Tomas Martin Etcheverry", "ARG", 1640),
    (30, "Hubert Hurkacz", "POL", 1625),
    (31, "Alejandro Tabilo", "CHI", 1595),
    (32, "Arthur Fery", "GBR", 1507),
    (33, "Ignacio Buse", "PER", 1495),
    (34, "Luca Van Assche", "FRA", 1492),
    (35, "Alex Michelsen", "USA", 1480),
    (36, "Stefanos Tsitsipas", "GRE", 1430),
    (37, "Matteo Arnaldi", "ITA", 1321),
    (38, "Ugo Humbert", "FRA", 1320),
    (39, "Jan-Lennard Struff", "GER", 1296),
    (40, "Botic van de Zandschulp", "NED", 1280),
    (41, "Nuno Borges", "POR", 1241),
    (42, "Daniel Merida", "ESP", 1237),
    (43, "Matteo Berrettini", "ITA", 1223),
    (44, "Zizou Bergs", "BEL", 1220),
    (45, "Quentin Halys", "FRA", 1214),
    (46, "Joao Fonseca", "BRA", 1200),
    (47, "Thiago Agustin Tirante", "ARG", 1197),
    (48, "Arthur Gea", "FRA", 1146),
    (49, "Mariano Navone", "ARG", 1095),
    (50, "Tallon Griekspoor", "NED", 1075),
]

# Official 2026 Grand Slam men's singles champions (4/4)
GRAND_SLAMS_2026 = [
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-02-01",
        "tournament": "Australian Open",
        "surface": "Hard",
        "winnerId": "A0E2",
        "winnerName": "Carlos Alcaraz",
        "runnerUpName": "Novak Djokovic",
        "score": "2-6 6-2 6-3 7-5",
    },
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-06-07",
        "tournament": "Roland Garros",
        "surface": "Clay",
        "winnerId": "Z355",
        "winnerName": "Alexander Zverev",
        "runnerUpName": "Flavio Cobolli",
        "score": "6-1 4-6 6-4 6-7(5) 6-1",
    },
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-07-12",
        "tournament": "Wimbledon",
        "surface": "Grass",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Alexander Zverev",
        "score": "6-7 7-6 6-3 6-4",
    },
    {
        "category": "grand_slam",
        "year": 2026,
        "date": "2026-09-13",
        "tournament": "US Open",
        "surface": "Hard",
        "winnerId": "Z355",
        "winnerName": "Alexander Zverev",
        "runnerUpName": "Ben Shelton",
        "score": "6-3 7-6(2) 5-7 6-2",
    },
]

# Official 2026 ATP Masters 1000 singles champions (9/9)
MASTERS_2026 = [
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-03-15",
        "tournament": "Indian Wells Masters",
        "surface": "Hard",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Daniil Medvedev",
        "score": "7-6(6) 7-6(4)",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-03-29",
        "tournament": "Miami Masters",
        "surface": "Hard",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Jiri Lehecka",
        "score": "6-4 6-4",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-04-12",
        "tournament": "Monte Carlo Masters",
        "surface": "Clay",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Carlos Alcaraz",
        "score": "7-6(5) 6-3",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-05-03",
        "tournament": "Madrid Masters",
        "surface": "Clay",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Alexander Zverev",
        "score": "6-1 6-2",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-05-17",
        "tournament": "Rome Masters",
        "surface": "Clay",
        "winnerId": "S0AG",
        "winnerName": "Jannik Sinner",
        "runnerUpName": "Casper Ruud",
        "score": "6-4 6-4",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-08-13",
        "tournament": "Canada Masters",
        "surface": "Hard",
        "winnerId": "S0S1",
        "winnerName": "Ben Shelton",
        "runnerUpName": "Brandon Nakashima",
        "score": "6-3 7-6(4)",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-08-23",
        "tournament": "Cincinnati Masters",
        "surface": "Hard",
        "winnerId": "F0F1",
        "winnerName": "Arthur Fils",
        "runnerUpName": "Frances Tiafoe",
        "score": "6-3 1-6 6-0",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-10-18",
        "tournament": "Shanghai Masters",
        "surface": "Hard",
        "winnerId": "DH50",
        "winnerName": "Alejandro Davidovich Fokina",
        "runnerUpName": "Rafael Jodar",
        "score": "1-6 7-6(5) 6-4",
    },
    {
        "category": "masters",
        "year": 2026,
        "date": "2026-11-08",
        "tournament": "Paris Masters",
        "surface": "Hard",
        "winnerId": "A0E2",
        "winnerName": "Carlos Alcaraz",
        "runnerUpName": "Ben Shelton",
        "score": "7-6(5) 7-5",
    },
]


def read_text(path: Path) -> str:
    raw = path.read_bytes()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("latin-1")


def normalize_name(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value)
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


def normalize_tournament_name(category: str, name: str) -> str:
    n = name.strip()
    if category == "grand_slam":
        if n.startswith("Australian Open"):
            return "Australian Open"
        return n
    if n == "Shanghai":
        return "Shanghai Masters"
    return n


def compute_rarity_score(
    best_year_end_rank: int | None,
    grand_slam_count: int,
    masters_count: int,
    top50_count: int,
) -> int:
    """
    Compute a 5–100 baseline trivia rarity score (higher = rarer = more points).

    Worse best ranking, fewer Grand Slams, fewer Masters 1000 titles, and fewer
    Year-End Top 50 seasons increase the rarity score.
    """
    gs_prominence = 45.0 * (math.log1p(grand_slam_count) / math.log1p(24))
    masters_prominence = 20.0 * (math.log1p(masters_count) / math.log1p(40))
    effective_rank = best_year_end_rank if best_year_end_rank is not None else 56
    rank_prominence = 25.0 * max(0.0, 1.0 - (effective_rank - 1) / 55.0)
    longevity_prominence = 10.0 * (min(top50_count, 20) / 20.0)
    prominence = gs_prominence + masters_prominence + rank_prominence + longevity_prominence
    return max(5, min(100, round(100.0 - prominence)))


def load_player_metadata():
    by_id = {}
    by_name = {}
    if ATP_DB_PATH.exists():
        for row in csv.DictReader(read_text(ATP_DB_PATH).splitlines()):
            pid = (row.get("id") or "").strip()
            if pid:
                by_id[pid] = row
            for col in ("atpname", "player"):
                v = (row.get(col) or "").strip()
                if v:
                    by_name.setdefault(normalize_name(v), row)

    sackmann_by_name = {}
    if SACKMANN_PLAYERS_PATH.exists():
        for row in csv.DictReader(read_text(SACKMANN_PLAYERS_PATH).splitlines()):
            full = f"{(row.get('name_first') or '').strip()} {(row.get('name_last') or '').strip()}".strip()
            if full:
                sackmann_by_name.setdefault(normalize_name(full), row)

    recent_ids = {}
    for yr in (2026, 2025):
        p = TML_ROOT / "TML Rankings" / f"{yr}.csv"
        if p.exists():
            for row in csv.DictReader(read_text(p).splitlines()):
                pid = (row.get("id") or "").strip()
                nm = (row.get("name") or "").strip()
                if pid and nm:
                    recent_ids.setdefault(normalize_name(nm), (pid, nm))

    return by_id, by_name, sackmann_by_name, recent_ids


def load_year_end_from_csv(folder: str, year: int):
    path = TML_ROOT / folder / f"{year}.csv"
    by_date = {}
    for row in csv.DictReader(read_text(path).splitlines()):
        d = row["date"].strip()
        r_raw = row["rank"].strip().replace("T", "")
        if not r_raw.isdigit():
            continue
        r = int(r_raw)
        if r <= 55:
            pts = parse_int(row.get("points", ""))
            by_date.setdefault(d, []).append(
                {
                    "rank": r,
                    "playerId": (row.get("id") or "").strip(),
                    "name": (row.get("name") or "").strip(),
                    "points": pts if (pts is not None and pts > 0) else None,
                }
            )
    last_date = max(by_date.keys())
    rows = sorted(by_date[last_date], key=lambda item: (item["rank"], item["name"]))
    top50 = [item for item in rows if item["rank"] <= 50]
    assert len(top50) == 50, f"Expected 50 rows for {year}, got {len(top50)}"
    return format_iso_date(last_date), top50


def load_big_titles(by_id, by_name, sackmann_by_name):
    """
    Load all Open Era Grand Slam men's singles titles (1968 Roland Garros–2026 US Open)
    and all ATP Masters 1000 singles titles (1990–2026 Paris Masters).
    """
    titles = []

    for year in range(1968, 2026):
        path = TML_MATCHES_DIR / f"{year}.csv"
        for row in csv.DictReader(read_text(path).splitlines()):
            if (row.get("round") or "").strip() != "F":
                continue
            lvl = (row.get("tourney_level") or "").strip()
            if lvl not in ("G", "M"):
                continue

            raw_date = (row.get("tourney_date") or "").strip()
            # Exclude Jan 1968 Australian Championships (last Amateur Era Slam; Open Era began May 1968).
            if year == 1968 and lvl == "G" and raw_date < "19680422":
                continue

            category = "grand_slam" if lvl == "G" else "masters"
            tournament = normalize_tournament_name(category, row.get("tourney_name") or "")
            winner_id = (row.get("winner_id") or "").strip()
            winner_name = (row.get("winner_name") or "").strip()
            meta = by_id.get(winner_id) or by_name.get(normalize_name(winner_name)) or {}
            sack = sackmann_by_name.get(normalize_name(winner_name)) or {}
            winner_country = (
                (row.get("winner_ioc") or "").strip()
                or (meta.get("ioc") or "").strip()
                or (sack.get("ioc") or "").strip()
            )
            assert winner_id and winner_name and winner_country, f"Incomplete title row: {year} {tournament}"

            titles.append(
                {
                    "category": category,
                    "year": year,
                    "decade": (year // 10) * 10,
                    "date": format_iso_date(raw_date),
                    "tournament": tournament,
                    "surface": (row.get("surface") or "").strip() or None,
                    "winnerId": winner_id,
                    "winnerName": winner_name,
                    "winnerCountry": winner_country,
                    "runnerUpName": (row.get("loser_name") or "").strip() or None,
                    "score": (row.get("score") or "").strip() or None,
                }
            )

    # Append official 2026 Grand Slams & Masters 1000 titles
    for item in GRAND_SLAMS_2026 + MASTERS_2026:
        meta = by_id.get(item["winnerId"]) or by_name.get(normalize_name(item["winnerName"])) or {}
        sack = sackmann_by_name.get(normalize_name(item["winnerName"])) or {}
        country = (meta.get("ioc") or "").strip() or (sack.get("ioc") or "").strip()
        assert country, f"Missing country for 2026 champion {item['winnerName']}"
        titles.append(
            {
                **item,
                "decade": 2020,
                "winnerCountry": country,
            }
        )

    titles.sort(key=lambda t: (t["year"], t["date"] or "", t["category"], t["tournament"]))
    return titles


def create_player_record(pid, name, country, by_id, by_name, sackmann_by_name):
    meta = by_id.get(pid) or by_name.get(normalize_name(name)) or {}
    sack = sackmann_by_name.get(normalize_name(name)) or {}

    hand = (meta.get("hand") or "").strip() or (sack.get("hand") or "").strip() or None
    if hand == "U":
        hand = None
    backhand = (meta.get("backhand") or "").strip() or None
    height = parse_int(meta.get("height", "")) or parse_int(sack.get("height", ""))
    if height is not None and (height < 140 or height > 230):
        height = None
    birthdate = format_iso_date(meta.get("birthdate", "")) or format_iso_date(sack.get("dob", ""))
    turned_pro = parse_int(meta.get("turnedpro", ""))
    if turned_pro is not None and (turned_pro < 1950 or turned_pro > 2026):
        turned_pro = None

    return {
        "playerId": pid,
        "name": name,
        "normalizedName": normalize_name(name),
        "country": country,
        "hand": hand,
        "backhand": backhand,
        "heightCm": height,
        "birthdate": birthdate,
        "turnedPro": turned_pro,
        "yearEndTop50Years": [],
        "yearEndTop10Years": [],
        "yearEndNo1Years": [],
        "yearEndRanks": {},
        "grandSlamTitles": [],
        "mastersTitles": [],
    }


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    by_id, by_name, sackmann_by_name, recent_ids = load_player_metadata()

    years_map = {}
    flat_rows = []
    players_agg = {}

    # 1. Process 1973–2026 Year-End Top 50 rankings
    for year in range(1973, 2027):
        if year <= 1984:
            ranking_date, entries = load_year_end_from_csv("Official ATP Rankings", year)
            source = "Official ATP Rankings (atptour.com via TML)"
        elif year <= 2025:
            ranking_date, entries = load_year_end_from_csv("TML Rankings", year)
            source = "Official ATP Rankings (TML Rankings)"
        else:
            ranking_date = "2026-11-23"
            source = "Official 2026 Year-End PIF ATP Rankings"
            entries = []
            for rank, name, ioc, pts in TOP50_2026:
                hit = recent_ids.get(normalize_name(name))
                if hit:
                    pid, canonical_name = hit
                else:
                    meta_row = by_name.get(normalize_name(name))
                    assert meta_row is not None, f"Missing ATP ID for 2026 player: {name}"
                    pid = meta_row["id"].strip()
                    canonical_name = (meta_row.get("atpname") or name).strip()
                entries.append(
                    {
                        "rank": rank,
                        "playerId": pid,
                        "name": canonical_name,
                        "country": ioc,
                        "points": pts,
                    }
                )

        year_players = []
        seen_ids = set()

        for entry in entries:
            pid = entry["playerId"]
            name = entry["name"]
            assert pid, f"Missing playerId for {year} #{entry['rank']} {name}"
            assert pid not in seen_ids, f"Duplicate playerId {pid} in {year}"
            seen_ids.add(pid)

            meta = by_id.get(pid) or by_name.get(normalize_name(name)) or {}
            sack = sackmann_by_name.get(normalize_name(name)) or {}
            country = entry.get("country") or (meta.get("ioc") or "").strip() or (sack.get("ioc") or "").strip()
            assert country, f"Missing country for {year} {pid} {name}"

            clean_entry = {
                "rank": entry["rank"],
                "playerId": pid,
                "name": name,
                "country": country,
                "points": entry["points"],
            }
            year_players.append(clean_entry)

            flat_rows.append(
                {
                    "year": year,
                    "ranking_date": ranking_date,
                    "rank": entry["rank"],
                    "player_id": pid,
                    "name": name,
                    "country": country,
                    "points": "" if entry["points"] is None else entry["points"],
                }
            )

            if pid not in players_agg:
                players_agg[pid] = create_player_record(pid, name, country, by_id, by_name, sackmann_by_name)
            else:
                players_agg[pid]["name"] = name
                players_agg[pid]["normalizedName"] = normalize_name(name)
                players_agg[pid]["country"] = country

            agg = players_agg[pid]
            agg["yearEndTop50Years"].append(year)
            agg["yearEndRanks"][str(year)] = entry["rank"]
            if entry["rank"] <= 10:
                agg["yearEndTop10Years"].append(year)
            if entry["rank"] == 1:
                agg["yearEndNo1Years"].append(year)

        years_map[str(year)] = {
            "year": year,
            "decade": (year // 10) * 10,
            "rankingDate": ranking_date,
            "source": source,
            "count": len(year_players),
            "playerIds": [p["playerId"] for p in year_players],
            "countries": sorted({p["country"] for p in year_players}),
            "players": year_players,
        }

    # 2. Load & attach Grand Slam (1968–2026) and Masters 1000 (1990–2026) titles
    big_titles = load_big_titles(by_id, by_name, sackmann_by_name)
    titles_by_decade = {}

    for t in big_titles:
        pid = t["winnerId"]
        if pid not in players_agg:
            players_agg[pid] = create_player_record(
                pid, t["winnerName"], t["winnerCountry"], by_id, by_name, sackmann_by_name
            )

        compact_title = {
            "year": t["year"],
            "decade": t["decade"],
            "date": t["date"],
            "tournament": t["tournament"],
            "surface": t["surface"],
            "runnerUp": t["runnerUpName"],
            "score": t["score"],
        }
        if t["category"] == "grand_slam":
            players_agg[pid]["grandSlamTitles"].append(compact_title)
        else:
            players_agg[pid]["mastersTitles"].append(compact_title)

        dec_key = str(t["decade"])
        if dec_key not in titles_by_decade:
            titles_by_decade[dec_key] = {
                "decade": t["decade"],
                "label": f"{t['decade']}s",
                "grandSlamTitles": [],
                "mastersTitles": [],
                "grandSlamWinnerIds": [],
                "mastersWinnerIds": [],
            }
        bucket = titles_by_decade[dec_key]
        if t["category"] == "grand_slam":
            bucket["grandSlamTitles"].append(t)
        else:
            bucket["mastersTitles"].append(t)

    for bucket in titles_by_decade.values():
        bucket["grandSlamWinnerIds"] = sorted({t["winnerId"] for t in bucket["grandSlamTitles"]})
        bucket["mastersWinnerIds"] = sorted({t["winnerId"] for t in bucket["mastersTitles"]})
        bucket["grandSlamCount"] = len(bucket["grandSlamTitles"])
        bucket["mastersCount"] = len(bucket["mastersTitles"])

    # 3. Finalize player index with decade tags & rarity scores
    players_list = []
    players_lookup = {}

    for agg in players_agg.values():
        ranks = agg["yearEndRanks"]
        years = agg["yearEndTop50Years"]
        best_rank = min(ranks.values()) if ranks else None
        best_years = [int(y) for y, r in sorted(ranks.items()) if r == best_rank] if best_rank is not None else []

        gs_titles = agg["grandSlamTitles"]
        m_titles = agg["mastersTitles"]
        gs_years = sorted({t["year"] for t in gs_titles})
        m_years = sorted({t["year"] for t in m_titles})
        gs_decades = sorted({t["decade"] for t in gs_titles})
        m_decades = sorted({t["decade"] for t in m_titles})
        top50_decades = sorted({(y // 10) * 10 for y in years})
        active_decades = sorted(set(top50_decades) | set(gs_decades) | set(m_decades))

        rarity_score = compute_rarity_score(
            best_year_end_rank=best_rank,
            grand_slam_count=len(gs_titles),
            masters_count=len(m_titles),
            top50_count=len(years),
        )

        record = {
            "playerId": agg["playerId"],
            "name": agg["name"],
            "normalizedName": agg["normalizedName"],
            "country": agg["country"],
            "hand": agg["hand"],
            "backhand": agg["backhand"],
            "heightCm": agg["heightCm"],
            "birthdate": agg["birthdate"],
            "turnedPro": agg["turnedPro"],
            "firstTop50Year": years[0] if years else None,
            "lastTop50Year": years[-1] if years else None,
            "yearEndTop50Count": len(years),
            "yearEndTop50Years": years,
            "top50Decades": top50_decades,
            "activeDecades": active_decades,
            "bestYearEndRank": best_rank,
            "bestYearEndRankYears": best_years,
            "yearEndTop10Count": len(agg["yearEndTop10Years"]),
            "yearEndTop10Years": agg["yearEndTop10Years"],
            "yearEndNo1Count": len(agg["yearEndNo1Years"]),
            "yearEndNo1Years": agg["yearEndNo1Years"],
            "yearEndRanks": ranks,
            "grandSlamTitlesCount": len(gs_titles),
            "grandSlamTitleYears": gs_years,
            "grandSlamTitleDecades": gs_decades,
            "grandSlamTitles": gs_titles,
            "mastersTitlesCount": len(m_titles),
            "mastersTitleYears": m_years,
            "mastersTitleDecades": m_decades,
            "mastersTitles": m_titles,
            "bigTitlesCount": len(gs_titles) + len(m_titles),
            "rarityScore": rarity_score,
        }
        players_list.append(record)
        players_lookup[record["playerId"]] = record

    # Enrich yearly Top 50 rows with career title counts & rarityScore
    for year_doc in years_map.values():
        for p in year_doc["players"]:
            full = players_lookup[p["playerId"]]
            p["grandSlamTitlesCount"] = full["grandSlamTitlesCount"]
            p["mastersTitlesCount"] = full["mastersTitlesCount"]
            p["rarityScore"] = full["rarityScore"]

    players_list.sort(
        key=lambda p: (
            -p["grandSlamTitlesCount"],
            -p["mastersTitlesCount"],
            -p["yearEndTop50Count"],
            p["bestYearEndRank"] if p["bestYearEndRank"] is not None else 999,
            p["name"],
        )
    )

    gs_total = sum(1 for t in big_titles if t["category"] == "grand_slam")
    masters_total = sum(1 for t in big_titles if t["category"] == "masters")
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    metadata = {
        "name": "AceTrivia ATP Database",
        "tour": "ATP",
        "yearStart": 1973,
        "yearEnd": 2026,
        "totalYears": len(years_map),
        "totalEntries": len(flat_rows),
        "uniquePlayers": len(players_list),
        "grandSlamTitlesTotal": gs_total,
        "grandSlamChampionsTotal": sum(1 for p in players_list if p["grandSlamTitlesCount"] > 0),
        "mastersTitlesTotal": masters_total,
        "mastersChampionsTotal": sum(1 for p in players_list if p["mastersTitlesCount"] > 0),
        "generatedAt": generated_at,
    }

    (DATA_DIR / "atp_top50_by_year.json").write_text(
        json.dumps({"metadata": metadata, "years": years_map}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "atp_players_index.json").write_text(
        json.dumps({"metadata": metadata, "players": players_list}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "atp_big_titles.json").write_text(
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

    with (DATA_DIR / "atp_top50_by_year.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f, fieldnames=["year", "ranking_date", "rank", "player_id", "name", "country", "points"]
        )
        writer.writeheader()
        writer.writerows(flat_rows)

    with (DATA_DIR / "atp_big_titles.csv").open("w", newline="", encoding="utf-8") as f:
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

    print("Build complete:", json.dumps(metadata, indent=2))
    print("\nSample template prompt check — 'Name an ATP player in the {decade}s that has won at least one grand slam / masters title':")
    for decade in (1970, 1980, 1990, 2000, 2010, 2020):
        gs_pool = [p for p in players_list if decade in p["grandSlamTitleDecades"]]
        m_pool = [p for p in players_list if decade in p["mastersTitleDecades"]]
        if gs_pool:
            gs_sorted = sorted(gs_pool, key=lambda p: p["rarityScore"])
            print(
                f"  {decade}s Grand Slam ({len(gs_pool):2d} winners): "
                f"most common={gs_sorted[0]['name']} ({gs_sorted[0]['rarityScore']}) | "
                f"rarest={gs_sorted[-1]['name']} ({gs_sorted[-1]['rarityScore']})"
            )
        if m_pool:
            m_sorted = sorted(m_pool, key=lambda p: p["rarityScore"])
            print(
                f"  {decade}s Masters    ({len(m_pool):2d} winners): "
                f"most common={m_sorted[0]['name']} ({m_sorted[0]['rarityScore']}) | "
                f"rarest={m_sorted[-1]['name']} ({m_sorted[-1]['rarityScore']})"
            )


if __name__ == "__main__":
    main()
