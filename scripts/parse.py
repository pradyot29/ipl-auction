"""Extract the December 3 list in physical page and row order."""
from pathlib import Path
import json
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
FIELDS = """listNo setNo setCode firstName surname country stateAssoc dob age
specialism battingStyle bowlingStyle testCaps odiCaps t20Caps careerMatches
ipl2026Team ipl2026Matches capStatus reservePriceLakh repeatSurname""".split()
NUMBERS = set("listNo setNo age testCaps odiCaps t20Caps ipl2026Matches reservePriceLakh".split())
players = []
with pdfplumber.open(ROOT / "resources/TATA_IPL_2027_Auction_List_3rd_December.pdf") as pdf:
    for page in pdf.pages:
        header, *rows = page.extract_table()
        if header[15:18] != ["IPL", "2026 Team", "2026 IPL"]:
            raise ValueError("Unexpected IPL columns")
        for row in rows:
            player = dict(zip(FIELDS, (cell.strip() or None for cell in row), strict=True))
            if player.pop("repeatSurname") != player["surname"]:
                raise ValueError(row)
            del player["careerMatches"]
            for key in NUMBERS:
                if player[key] is not None:
                    player[key] = int(player[key])
            player["isOverseas"] = player["country"] != "India"
            players.append(player)

if [p["listNo"] for p in players] != list(range(1, 283)):
    raise ValueError("Expected list numbers 1 through 282 in order")
(ROOT / "shared/data/players.json").write_text(
    json.dumps(players, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
)

