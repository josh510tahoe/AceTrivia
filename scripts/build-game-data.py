#!/usr/bin/env python3
"""
Compile the AceTrivia canonical ATP & WTA databases (data/*.json) into compact,
browser-ready JSON bundles at:
  - public/data/atp_game_data.json
  - public/data/wta_game_data.json
for fast client-side autocomplete, validation, and mixed ATP + WTA 7-serve gameplay.
"""

import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
PUBLIC_DATA_DIR = ROOT / "public" / "data"

GS_CODES = {
    "Australian Open": "AO",
    "Roland Garros": "RG",
    "Wimbledon": "WIM",
    "US Open": "USO",
}

ATP_MASTERS_CODES = {
    "Indian Wells Masters": "IW",
    "Miami Masters": "MIA",
    "Monte Carlo Masters": "MC",
    "Madrid Masters": "MAD",
    "Rome Masters": "ROM",
    "Canada Masters": "CAN",
    "Cincinnati Masters": "CIN",
    "Shanghai Masters": "SHA",
    "Paris Masters": "PAR",
    "Hamburg Masters": "HAM",
    "Stockholm Masters": "STO",
    "Stuttgart Masters": "STU",
    "Essen Masters": "ESS",
}

WTA_1000_CODES = {
    "Indian Wells WTA 1000": "IW",
    "Miami WTA 1000": "MIA",
    "Madrid WTA 1000": "MAD",
    "Rome WTA 1000": "ROM",
    "Canada WTA 1000": "CAN",
    "Cincinnati WTA 1000": "CIN",
    "Beijing WTA 1000": "BEI",
    "Wuhan WTA 1000": "WUH",
    "Doha WTA 1000": "DOH",
    "Dubai WTA 1000": "DUB",
    "Guadalajara WTA 1000": "GUA",
    "Tokyo Pan Pacific": "TOK",
    "Charleston Tier I": "CHA",
    "Berlin Tier I": "BER",
    "Zurich Tier I": "ZUR",
    "Moscow Tier I": "MOS",
    "San Diego Tier I": "SD",
    "Chicago Tier I": "CHI",
    "Boca Raton Tier I": "BOC",
    "Philadelphia Tier I": "PHI",
}

# Friendly search aliases for common alternate/westernized/maiden spellings
PLAYER_ALIASES = {
    "na li": ["li na"],
    "qinwen zheng": ["zheng qinwen"],
    "xinyu wang": ["wang xinyu", "xin yu wang"],
    "shuai zhang": ["zhang shuai"],
    "jie zheng": ["zheng jie"],
    "shuai peng": ["peng shuai"],
    "ashleigh barty": ["ash barty"],
    "coco gauff": ["cori gauff"],
    "justine henin": ["justine henin hardenne"],
    "chris evert": ["chris evert lloyd"],
    "evonne goolagong": ["evonne goolagong cawley"],
    "arantxa sanchez vicario": ["arantxa sanchez"],
    "kimiko date krumm": ["kimiko date"],
}

EUROPE_IOC = {
    "ARM", "AUT", "BEL", "BIH", "BLR", "BUL", "CRO", "CYP", "CZE", "DEN",
    "ESP", "EST", "FIN", "FRA", "GBR", "GEO", "GER", "GRE", "HUN", "ITA",
    "LAT", "LUX", "MDA", "MON", "NED", "NOR", "POL", "POR", "ROU", "RUS",
    "SLO", "SRB", "SUI", "SVK", "SWE", "UKR",
}
AMERICAS_IOC = {
    "ARG", "BOL", "BRA", "CAN", "CHI", "COL", "ECU", "HAI", "MEX", "PAR",
    "PER", "PUR", "URU", "USA", "VEN",
}
APAC_IOC = {
    "AUS", "CHN", "INA", "IND", "ISR", "JPN", "KAZ", "KOR", "NZL", "PAK",
    "PHI", "THA", "TPE", "UZB",
}

# Legends who defeated >=20 unique opponents across Grand Slam & 1000-level finals
BIG_FINAL_LEGENDS = {
    "Novak Djokovic": "DJOKOVIC",
    "Rafael Nadal": "NADAL",
    "Roger Federer": "FEDERER",
    "Andre Agassi": "AGASSI",
    "Serena Williams": "SERENA",
}


def country_region(ioc: str) -> str | None:
    if ioc in EUROPE_IOC:
        return "EUR"
    if ioc in AMERICAS_IOC:
        return "AME"
    if ioc in APAC_IOC:
        return "APAC"
    return None



def norm(s: str) -> str:
    d = unicodedata.normalize("NFD", s)
    d = "".join(ch for ch in d if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", d.lower()).strip()


# Players whose given (first) name spans two words, so their surname begins at token index 2.
# All other 3+ token names (after stripping Sr./Jr.) have a 1-word first name and multi-word surname.
TWO_WORD_FIRST_NAMES = {
    # ATP
    "juan carlos ferrero",
    "juan martin del potro",
    "buster c mottram",
    "juan ignacio chela",
    "tomas martin etcheverry",
    "ove nils bengtson",
    "thiago agustin tirante",
    "juan ignacio londero",
    # WTA
    "billie jean king",
    "mary joe fernandez",
    "maria jose martinez sanchez",
    "irina camelia begu",
    "shi ting wang",
    "anne gaelle sidot",
    "su wei hsieh",
    "anna lena groenefeld",
    "maria elena camerin",
    "anna karolina schmiedlova",
    "marie gaiane mikaelian",
    "catherine cartan bellis",
}


def extract_name_initials(name: str, normalized_name: str) -> tuple[str, str]:
    """Return uppercase ASCII (first_initial, last_initial) for a player."""
    # Decompose accents while keeping hyphenated tokens intact for splitting
    ascii_name = "".join(
        ch for ch in unicodedata.normalize("NFD", name) if unicodedata.category(ch) != "Mn"
    )
    tokens = [t for t in ascii_name.strip().split() if t]
    # Drop generational suffixes like Sr. / Jr.
    while len(tokens) > 2 and tokens[-1].rstrip(".").lower() in {"sr", "jr"}:
        tokens.pop()

    first_token = tokens[0]
    if len(tokens) <= 1:
        last_token = first_token
    elif normalized_name in TWO_WORD_FIRST_NAMES and len(tokens) >= 3:
        last_token = tokens[2]
    else:
        last_token = tokens[1]

    fi = re.sub(r"[^A-Za-z]", "", first_token)[:1].upper()
    li = re.sub(r"[^A-Za-z]", "", last_token)[:1].upper()
    return fi, li



def compile_tour(
    *,
    tour: str,
    players_file: str,
    titles_file: str,
    output_file: str,
    big1000_field: str,
    big1000_count_field: str,
    big1000_decades_field: str,
    big1000_meta_field: str,
    big1000_codes: dict[str, str],
    big1000_blurb_label: str,
):
    players_raw = json.loads((DATA_DIR / players_file).read_text(encoding="utf-8"))
    titles_raw = json.loads((DATA_DIR / titles_file).read_text(encoding="utf-8"))

    players_by_norm = {p["normalizedName"]: p["playerId"] for p in players_raw["players"]}

    gs_final_decades: dict[str, set[int]] = {}
    gs_final_events: dict[str, set[str]] = {}
    gs_runner_up_count: dict[str, int] = {}
    gs_win_years_by_event: dict[str, dict[str, set[int]]] = {}
    gs_five_set_winners: set[str] = set()
    lost_to_legends: dict[str, set[str]] = {}
    big_title_surfaces: dict[str, set[str]] = {}

    for t in titles_raw["titles"]:
        wid = t["winnerId"]
        surf = t.get("surface")
        if surf:
            big_title_surfaces.setdefault(wid, set()).add(surf)
        ru_name = t.get("runnerUpName") or ""
        ru_id = players_by_norm.get(norm(ru_name))
        legend_code = BIG_FINAL_LEGENDS.get(t.get("winnerName") or "")
        if ru_id and legend_code:
            lost_to_legends.setdefault(ru_id, set()).add(legend_code)

        if t["category"] == "grand_slam":
            gs_code = GS_CODES.get(t["tournament"])
            gs_final_decades.setdefault(wid, set()).add(t["decade"])
            if gs_code:
                gs_final_events.setdefault(wid, set()).add(gs_code)
                gs_win_years_by_event.setdefault(wid, {}).setdefault(gs_code, set()).add(t["year"])
            score = t.get("score") or ""
            sets = [tok for tok in score.split() if "-" in tok]
            if len(sets) >= 5:
                gs_five_set_winners.add(wid)
            if ru_id:
                gs_final_decades.setdefault(ru_id, set()).add(t["decade"])
                if gs_code:
                    gs_final_events.setdefault(ru_id, set()).add(gs_code)
                gs_runner_up_count[ru_id] = gs_runner_up_count.get(ru_id, 0) + 1

    gs_b2b_winners: set[str] = set()
    for pid, ev_map in gs_win_years_by_event.items():
        if any((yr + 1) in yrs for yrs in ev_map.values() for yr in yrs):
            gs_b2b_winners.add(pid)

    compact_players = []
    for p in players_raw["players"]:
        pid = p["playerId"]
        gs_events = sorted({GS_CODES[t["tournament"]] for t in p["grandSlamTitles"] if t["tournament"] in GS_CODES})
        ms_events = sorted(
            {big1000_codes[t["tournament"]] for t in p[big1000_field] if t["tournament"] in big1000_codes}
        )
        surfaces = sorted(big_title_surfaces.get(pid, set()))
        gsf_decades = sorted(gs_final_decades.get(pid, set()))
        gsf_events = sorted(gs_final_events.get(pid, set()))
        ru_count = gs_runner_up_count.get(pid, 0)

        birth_year = None
        birth_decade = None
        if p.get("birthdate") and len(p["birthdate"]) >= 4 and p["birthdate"][:4].isdigit():
            birth_year = int(p["birthdate"][:4])
            birth_decade = (birth_year // 10) * 10

        ranks = p.get("yearEndRanks") or {}
        d10_set: set[int] = set()
        d20_set: set[int] = set()
        flags: set[str] = set()
        prev_y = None
        prev_r = None
        for y_str in sorted(ranks.keys()):
            y = int(y_str)
            r = ranks[y_str]
            dec = (y // 10) * 10
            if r <= 10:
                d10_set.add(dec)
            if r <= 20:
                d20_set.add(dec)
            if birth_year is not None:
                age = y - birth_year
                if age <= 19:
                    flags.add("t50_19")
                    if r <= 10:
                        flags.add("t10_19")
                if age >= 30:
                    flags.add("t50_30")
                    if r <= 10:
                        flags.add("t10_30")
                if age >= 33:
                    flags.add("t50_33")
            if prev_y == y - 1 and prev_r is not None and (prev_r - r) >= 20:
                flags.add("j20")
            prev_y = y
            prev_r = r

        if pid in gs_five_set_winners:
            flags.add("gs5")
        if pid in gs_b2b_winners:
            flags.add("gsb2b")

        parts = [p["country"]]
        if p["bestYearEndRank"] is not None:
            parts.append(f"Best YE #{p['bestYearEndRank']}")
        else:
            parts.append("No YE Top 50")
        if p["grandSlamTitlesCount"] > 0:
            s = "Slam" if p["grandSlamTitlesCount"] == 1 else "Slams"
            parts.append(f"{p['grandSlamTitlesCount']} {s}")
        if p[big1000_count_field] > 0:
            parts.append(f"{p[big1000_count_field]} {big1000_blurb_label}")
        if p["yearEndTop50Count"] > 0:
            parts.append(f"{p['yearEndTop50Count']}× Top 50")
        blurb = " · ".join(parts)

        fi, li = extract_name_initials(p["name"], p["normalizedName"])

        entry = {
            "id": pid,
            "tour": tour,
            "n": p["name"],
            "k": p["normalizedName"],
            "fi": fi,
            "li": li,
            "c": p["country"],
            "reg": country_region(p["country"]),
            "h": p["hand"],
            "bh": p.get("backhand"),
            "ht": p["heightCm"],
            "bd": birth_decade,
            "r": p["bestYearEndRank"],
            "t50": p["yearEndTop50Years"],
            "d50": p["top50Decades"],
            "d20": sorted(d20_set),
            "d10": sorted(d10_set),
            "t10": p["yearEndTop10Count"],
            "n1": p["yearEndNo1Count"],
            "gs": p["grandSlamTitlesCount"],
            "gsd": p["grandSlamTitleDecades"],
            "gse": gs_events,
            "gsf": gsf_decades,
            "gsfe": gsf_events,
            "gsru": ru_count,
            "ms": p[big1000_count_field],
            "msd": p[big1000_decades_field],
            "mse": ms_events,
            "sf": surfaces,
            "lt": sorted(lost_to_legends.get(pid, set())),
            "fl": sorted(flags),
            "rar": p["rarityScore"],
            "b": blurb,
        }
        aliases = PLAYER_ALIASES.get(p["normalizedName"])
        if aliases:
            entry["al"] = aliases
        compact_players.append(entry)

    out = {
        "meta": {
            "tour": tour,
            "yearStart": players_raw["metadata"]["yearStart"],
            "yearEnd": players_raw["metadata"]["yearEnd"],
            "totalPlayers": len(compact_players),
            "grandSlams": players_raw["metadata"]["grandSlamTitlesTotal"],
            "masters": players_raw["metadata"][big1000_meta_field],
            "generatedAt": players_raw["metadata"]["generatedAt"],
        },
        "players": compact_players,
    }

    target = PUBLIC_DATA_DIR / output_file
    target.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    size_kb = target.stat().st_size / 1024
    print(f"Wrote {target} ({size_kb:.1f} KB, {len(compact_players)} {tour} players)")
    print(f"  {tour} GS finalists who never won a GS:", sum(1 for x in compact_players if x["gs"] == 0 and x["gsru"] > 0))


def main():
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    compile_tour(
        tour="ATP",
        players_file="atp_players_index.json",
        titles_file="atp_big_titles.json",
        output_file="atp_game_data.json",
        big1000_field="mastersTitles",
        big1000_count_field="mastersTitlesCount",
        big1000_decades_field="mastersTitleDecades",
        big1000_meta_field="mastersTitlesTotal",
        big1000_codes=ATP_MASTERS_CODES,
        big1000_blurb_label="Masters",
    )
    if (DATA_DIR / "wta_players_index.json").exists():
        compile_tour(
            tour="WTA",
            players_file="wta_players_index.json",
            titles_file="wta_big_titles.json",
            output_file="wta_game_data.json",
            big1000_field="wta1000Titles",
            big1000_count_field="wta1000TitlesCount",
            big1000_decades_field="wta1000TitleDecades",
            big1000_meta_field="wta1000TitlesTotal",
            big1000_codes=WTA_1000_CODES,
            big1000_blurb_label="WTA 1000",
        )


if __name__ == "__main__":
    main()
