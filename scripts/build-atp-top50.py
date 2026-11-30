#!/usr/bin/env python3
"""
Build the canonical AceTrivia ATP Year-End Top 50 database (1973–2026).

Sources:
- 1973–1984: Official ATP year-end rankings (Tennismylife/TML-Rankings-Database,
  "Official ATP Rankings", scraped directly from atptour.com).
- 1985–2025: Official ATP year-end rankings with filled 1985 & 1990–1995 points
  (Tennismylife/TML-Rankings-Database, "TML Rankings", identical Top 50 to
  atptour.com across 1985–2024 and complete through 2025-12-29).
- 2026: Official 2026 Year-End PIF ATP Rankings (published 2026-11-23).
- Player metadata: Tennismylife/TML-Database (ATP_Database.csv) with fallback
  enrichment from Jeff Sackmann's atp_players.csv.

Outputs:
- data/atp_top50_by_year.json
- data/atp_top50_by_year.csv
- data/atp_players_index.json
"""

import csv
import json
import os
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
TML_ROOT = Path(os.environ.get("TML_RANKINGS_DIR", "/tmp/tml-rankings"))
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

    # Also build name -> ATP ID index from 2025–2026 TML rankings for newer players.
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


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    by_id, by_name, sackmann_by_name, recent_ids = load_player_metadata()

    years_map = {}
    flat_rows = []
    players_agg = {}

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

            # Keep clean ASCII/standard ATP display name from ranking file.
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

            # Aggregate player profile.
            if pid not in players_agg:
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

                players_agg[pid] = {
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
                }
            else:
                # Keep the most recent official display name & country.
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
            "rankingDate": ranking_date,
            "source": source,
            "count": len(year_players),
            "playerIds": [p["playerId"] for p in year_players],
            "countries": sorted({p["country"] for p in year_players}),
            "players": year_players,
        }

    # Finalize aggregated player index.
    players_list = []
    for agg in players_agg.values():
        ranks = agg["yearEndRanks"]
        best_rank = min(ranks.values())
        best_years = [int(y) for y, r in sorted(ranks.items()) if r == best_rank]
        years = agg["yearEndTop50Years"]
        players_list.append(
            {
                "playerId": agg["playerId"],
                "name": agg["name"],
                "normalizedName": agg["normalizedName"],
                "country": agg["country"],
                "hand": agg["hand"],
                "backhand": agg["backhand"],
                "heightCm": agg["heightCm"],
                "birthdate": agg["birthdate"],
                "turnedPro": agg["turnedPro"],
                "firstTop50Year": years[0],
                "lastTop50Year": years[-1],
                "yearEndTop50Count": len(years),
                "yearEndTop50Years": years,
                "bestYearEndRank": best_rank,
                "bestYearEndRankYears": best_years,
                "yearEndTop10Count": len(agg["yearEndTop10Years"]),
                "yearEndTop10Years": agg["yearEndTop10Years"],
                "yearEndNo1Count": len(agg["yearEndNo1Years"]),
                "yearEndNo1Years": agg["yearEndNo1Years"],
                "yearEndRanks": ranks,
            }
        )

    players_list.sort(key=lambda p: (-p["yearEndTop50Count"], p["bestYearEndRank"], p["name"]))

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    metadata = {
        "name": "ATP Year-End Top 50 Rankings",
        "tour": "ATP",
        "yearStart": 1973,
        "yearEnd": 2026,
        "totalYears": len(years_map),
        "totalEntries": len(flat_rows),
        "uniquePlayers": len(players_list),
        "generatedAt": generated_at,
    }

    by_year_out = {"metadata": metadata, "years": years_map}
    players_out = {"metadata": metadata, "players": players_list}

    (DATA_DIR / "atp_top50_by_year.json").write_text(
        json.dumps(by_year_out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (DATA_DIR / "atp_players_index.json").write_text(
        json.dumps(players_out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    with (DATA_DIR / "atp_top50_by_year.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f, fieldnames=["year", "ranking_date", "rank", "player_id", "name", "country", "points"]
        )
        writer.writeheader()
        writer.writerows(flat_rows)

    print("Build complete:", json.dumps(metadata, indent=2))
    print("Top 10 players by Year-End Top 50 seasons:")
    for p in players_list[:10]:
        print(
            f"  {p['name']:24s} ({p['country']}) | {p['yearEndTop50Count']:2d} yrs "
            f"({p['firstTop50Year']}-{p['lastTop50Year']}) | best #{p['bestYearEndRank']}"
        )


if __name__ == "__main__":
    main()
