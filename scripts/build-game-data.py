#!/usr/bin/env python3
"""
Compile the AceTrivia canonical database (data/*.json) into a compact,
browser-ready JSON bundle at public/data/atp_game_data.json for fast client-side
autocomplete, validation, and 7-prompt daily gameplay.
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

MASTERS_CODES = {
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


def norm(s: str) -> str:
    d = unicodedata.normalize("NFD", s)
    d = "".join(ch for ch in d if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", d.lower()).strip()


def main():
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    players_raw = json.loads((DATA_DIR / "atp_players_index.json").read_text(encoding="utf-8"))
    titles_raw = json.loads((DATA_DIR / "atp_big_titles.json").read_text(encoding="utf-8"))

    players_by_norm = {p["normalizedName"]: p["playerId"] for p in players_raw["players"]}

    # Track Grand Slam finalists (win or loss) and runner-ups by playerId
    gs_final_decades: dict[str, set[int]] = {}
    gs_runner_up_count: dict[str, int] = {}
    big_title_surfaces: dict[str, set[str]] = {}

    for t in titles_raw["titles"]:
        wid = t["winnerId"]
        surf = t.get("surface")
        if surf:
            big_title_surfaces.setdefault(wid, set()).add(surf)
        if t["category"] == "grand_slam":
            gs_final_decades.setdefault(wid, set()).add(t["decade"])
            ru_name = t.get("runnerUpName") or ""
            ru_id = players_by_norm.get(norm(ru_name))
            if ru_id:
                gs_final_decades.setdefault(ru_id, set()).add(t["decade"])
                gs_runner_up_count[ru_id] = gs_runner_up_count.get(ru_id, 0) + 1

    compact_players = []
    for p in players_raw["players"]:
        pid = p["playerId"]
        gs_events = sorted({GS_CODES[t["tournament"]] for t in p["grandSlamTitles"] if t["tournament"] in GS_CODES})
        ms_events = sorted({MASTERS_CODES[t["tournament"]] for t in p["mastersTitles"] if t["tournament"] in MASTERS_CODES})
        surfaces = sorted(big_title_surfaces.get(pid, set()))
        gsf_decades = sorted(gs_final_decades.get(pid, set()))
        ru_count = gs_runner_up_count.get(pid, 0)

        birth_decade = None
        if p.get("birthdate") and len(p["birthdate"]) >= 4 and p["birthdate"][:4].isdigit():
            birth_decade = (int(p["birthdate"][:4]) // 10) * 10

        # Build concise factual blurb for post-answer feedback
        parts = [p["country"]]
        if p["bestYearEndRank"] is not None:
            parts.append(f"Best YE #{p['bestYearEndRank']}")
        else:
            parts.append("No YE Top 50")
        if p["grandSlamTitlesCount"] > 0:
            s = "Slam" if p["grandSlamTitlesCount"] == 1 else "Slams"
            parts.append(f"{p['grandSlamTitlesCount']} {s}")
        if p["mastersTitlesCount"] > 0:
            parts.append(f"{p['mastersTitlesCount']} Masters")
        if p["yearEndTop50Count"] > 0:
            parts.append(f"{p['yearEndTop50Count']}× Top 50")
        blurb = " · ".join(parts)

        compact_players.append(
            {
                "id": pid,
                "n": p["name"],
                "k": p["normalizedName"],
                "c": p["country"],
                "h": p["hand"],
                "ht": p["heightCm"],
                "bd": birth_decade,
                "r": p["bestYearEndRank"],
                "t50": p["yearEndTop50Years"],
                "d50": p["top50Decades"],
                "t10": p["yearEndTop10Count"],
                "n1": p["yearEndNo1Count"],
                "gs": p["grandSlamTitlesCount"],
                "gsd": p["grandSlamTitleDecades"],
                "gse": gs_events,
                "gsf": gsf_decades,
                "gsru": ru_count,
                "ms": p["mastersTitlesCount"],
                "msd": p["mastersTitleDecades"],
                "mse": ms_events,
                "sf": surfaces,
                "rar": p["rarityScore"],
                "b": blurb,
            }
        )

    out = {
        "meta": {
            "yearStart": players_raw["metadata"]["yearStart"],
            "yearEnd": players_raw["metadata"]["yearEnd"],
            "totalPlayers": len(compact_players),
            "grandSlams": players_raw["metadata"]["grandSlamTitlesTotal"],
            "masters": players_raw["metadata"]["mastersTitlesTotal"],
            "generatedAt": players_raw["metadata"]["generatedAt"],
        },
        "players": compact_players,
    }

    target = PUBLIC_DATA_DIR / "atp_game_data.json"
    target.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    size_kb = target.stat().st_size / 1024
    print(f"Wrote {target} ({size_kb:.1f} KB, {len(compact_players)} players)")
    print("GS finalists who never won a GS:", sum(1 for x in compact_players if x["gs"] == 0 and x["gsru"] > 0))


if __name__ == "__main__":
    main()
