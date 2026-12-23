"""
Builds the meal library from home_meals.py + eating_out.py:
  - meal_library.json         what the app / database import will use
  - meal_library_review.xlsx  the review sheet

Run:  python data/meal-library/build.py
Fails loudly if any row looks wrong (duplicate, impossible numbers).
"""
import json
import re
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from home_meals import HOME_MEALS  # noqa: E402
from eating_out import MCD_SOURCE_DATE, MCD_URL, MCDONALDS, OTHER_CHAINS  # noqa: E402

MEAL_NAMES = {"B": "breakfast", "L": "lunch", "D": "dinner", "S": "snack"}


def kcal_of(p, c, f):
    # Half rounds up, like Excel and Postgres (Python rounds half to even).
    return int(4 * p + 4 * c + 9 * f + 0.5 + 1e-9)


def slug(*parts):
    s = "-".join(parts).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


rows = []
for name, cuisine, meals, serving, g, p, c, f, fib, ingr in HOME_MEALS:
    rows.append(dict(
        id=slug("home", name), kind="home", cuisine=cuisine, chain=None, name=name,
        meals=[MEAL_NAMES[m] for m in meals], serving=serving, grams=g,
        kcal=kcal_of(p, c, f), protein=p, carbs=c, fat=f, fiber=fib,
        ingredients=ingr.split(";"), source="Estimate: standard home recipe, not looked up",
        source_url=None, confidence="estimate", kcal_from_macros=True,
    ))
for name, meals, serving, g, kcal, p, c, f, fib, s in MCDONALDS:
    rows.append(dict(
        id=slug("mcdonalds", name), kind="outside", cuisine="Fast food", chain="McDonald's",
        name=name, meals=[MEAL_NAMES[m] for m in meals], serving=serving, grams=g,
        kcal=kcal, protein=p, carbs=c, fat=f, fiber=fib, ingredients=[],
        source=f"McDonald's UAE official ({MCD_SOURCE_DATE})",
        source_url=MCD_URL.format(slug=s), confidence="official_uae", kcal_from_macros=False,
    ))
for chain, name, meals, serving, g, p, c, f, fib in OTHER_CHAINS:
    rows.append(dict(
        id=slug(chain, name), kind="outside", cuisine="Fast food", chain=chain, name=name,
        meals=[MEAL_NAMES[m] for m in meals], serving=serving, grams=g,
        kcal=kcal_of(p, c, f), protein=p, carbs=c, fat=f, fiber=fib, ingredients=[],
        source="Estimate: not checked with the chain",
        source_url=None, confidence="estimate", kcal_from_macros=True,
    ))

# ---------------------------------------------------------------- checks
problems = []
seen = set()
for r in rows:
    if r["id"] in seen:
        problems.append(f"duplicate: {r['name']}")
    seen.add(r["id"])
    g = r["grams"]
    if not r["meals"]:
        problems.append(f"no meal type: {r['name']}")
    if r["protein"] + r["carbs"] + r["fat"] + r["fiber"] > g * 1.02:
        problems.append(f"macros weigh more than the serving: {r['name']}")
    density = r["kcal"] / g
    drink = any(w in r["name"].lower() for w in ("latte", "coffee", "frappe", "frappuccino", "macchiato", "capp", "shake", "soup", "lassi", "chai", "doodh"))
    if not (0.25 <= density <= 7.0) and not (drink and density >= 0.2):
        problems.append(f"odd kcal per gram ({density:.2f}): {r['name']}")
    if not r["kcal_from_macros"]:
        calc = kcal_of(r["protein"], r["carbs"], r["fat"])
        if abs(calc - r["kcal"]) / r["kcal"] > 0.12:
            problems.append(f"official kcal {r['kcal']} vs macros {calc}: {r['name']}")
    if r["kind"] == "home" and not r["ingredients"]:
        problems.append(f"no ingredients: {r['name']}")

if problems:
    print("PROBLEMS:\n  " + "\n  ".join(problems))
    sys.exit(1)

# ---------------------------------------------------------------- JSON
out = [{k: v for k, v in r.items() if k != "kcal_from_macros"} for r in rows]
(HERE / "meal_library.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

# ---------------------------------------------------------------- XLSX
FONT = "Arial"
BLUE = Font(name=FONT, color="0000FF")
BLACK = Font(name=FONT)
BOLD = Font(name=FONT, bold=True)
HEAD = Font(name=FONT, bold=True, color="FFFFFF")
HEAD_FILL = PatternFill("solid", fgColor="0F4D3F")
OFFICIAL_FILL = PatternFill("solid", fgColor="E3F4EA")
REVIEW_FILL = PatternFill("solid", fgColor="FFFF00")
THIN = Border(bottom=Side(style="thin", color="DDDDDD"))

wb = Workbook()
readme = wb.active
readme.title = "Read me"
ws = wb.create_sheet("Meals")

cols = [
    ("#", 5), ("Type", 11), ("Cuisine / chain", 18), ("Name", 34), ("Meals", 22),
    ("Serving", 20), ("Grams", 8), ("Calories", 10), ("Protein g", 10), ("Carbs g", 9),
    ("Fat g", 8), ("Fiber g", 8), ("kcal / 100 g", 11), ("Main ingredients", 44),
    ("Source", 40), ("Your OK?", 10), ("Your notes", 30),
]
for i, (h, w) in enumerate(cols, start=1):
    cell = ws.cell(row=1, column=i, value=h)
    cell.font, cell.fill = HEAD, HEAD_FILL
    cell.alignment = Alignment(vertical="center", wrap_text=True)
    ws.column_dimensions[get_column_letter(i)].width = w
ws.row_dimensions[1].height = 30
ws.freeze_panes = "E2"

for n, r in enumerate(rows, start=1):
    row = n + 1
    official = r["confidence"] == "official_uae"
    vals = [
        n, "Home-made" if r["kind"] == "home" else "Eating out",
        r["cuisine"] if r["kind"] == "home" else r["chain"], r["name"],
        ", ".join(r["meals"]), r["serving"], r["grams"], None,
        r["protein"], r["carbs"], r["fat"], r["fiber"], None,
        ", ".join(r["ingredients"]), r["source"], None, None,
    ]
    for col, v in enumerate(vals, start=1):
        c = ws.cell(row=row, column=col, value=v)
        c.font = BLUE if col in (7, 9, 10, 11, 12) else BLACK
        c.border = THIN
    # Calories: official number for McDonald's, otherwise worked out from macros.
    cal = ws.cell(row=row, column=8)
    if official:
        cal.value = r["kcal"]
        cal.font = BLUE
    else:
        cal.value = f"=ROUND(4*I{row}+4*J{row}+9*K{row},0)"
        cal.font = BLACK
    ws.cell(row=row, column=13, value=f"=IF(G{row}>0,ROUND(H{row}/G{row}*100,0),0)").font = BLACK
    for col in (7, 8, 13):
        ws.cell(row=row, column=col).number_format = "#,##0"
    for col in (9, 10, 11, 12):
        ws.cell(row=row, column=col).number_format = "0.#"
    if official:
        for col in range(1, 16):
            ws.cell(row=row, column=col).fill = OFFICIAL_FILL
        ws.cell(row=row, column=15).hyperlink = r["source_url"]
        ws.cell(row=row, column=15).comment = Comment(r["source_url"], "build.py")
    ws.cell(row=row, column=16).fill = REVIEW_FILL

last = len(rows) + 1
ws.auto_filter.ref = f"A1:Q{last}"
dv = DataValidation(type="list", formula1='"Yes,Fix,Remove"', allow_blank=True)
ws.add_data_validation(dv)
dv.add(f"P2:P{last}")

# Read me
readme.column_dimensions["A"].width = 34
readme.column_dimensions["B"].width = 70
lines = [
    ("Meal library: review sheet", None),
    (None, None),
    ("What this is", "Every preset meal planned for the app: home-made dishes and items from the top UAE chains."),
    ("What to do", "Go through the Meals tab. In the yellow 'Your OK?' column pick Yes, Fix or Remove. Add anything to change in 'Your notes'."),
    ("Blue numbers", "Typed-in values (grams, protein, carbs, fat, fiber). Change them if something looks off."),
    ("Black numbers", "Worked out by formula. Calories = 4 x protein + 4 x carbs + 9 x fat (except official McDonald's calories)."),
    ("Green rows", "Official McDonald's UAE numbers, taken from mcdonalds.com/ae on " + MCD_SOURCE_DATE + ". Click the source to open the page."),
    ("Other chains", "Estimates from general knowledge, not looked up on the chains' sites. Check them in each chain's UAE app before launch."),
    ("Home-made", "Estimates for a standard home recipe from general knowledge, not looked up in a nutrition database."),
    ("Example row", "Chicken karahi: 1 plate, 300 g, 32 g protein, 8 g carbs, 22 g fat -> 358 kcal."),
    (None, None),
    ("Summary", None),
    ("Home-made dishes", '=COUNTIF(Meals!B:B,"Home-made")'),
    ("Eating-out items", '=COUNTIF(Meals!B:B,"Eating out")'),
    ("Official UAE numbers", '=COUNTIF(Meals!O:O,"McDonald*")'),
    ("Total", "=B13+B14"),
    ("Marked Yes", '=COUNTIF(Meals!P:P,"Yes")'),
    ("Marked Fix", '=COUNTIF(Meals!P:P,"Fix")'),
    ("Marked Remove", '=COUNTIF(Meals!P:P,"Remove")'),
]
for i, (a, b) in enumerate(lines, start=1):
    if a is not None:
        readme.cell(row=i, column=1, value=a).font = BOLD if b is None or i in (1, 12) else BLACK
    if b is not None:
        c = readme.cell(row=i, column=2, value=b)
        c.font = BLACK
        c.alignment = Alignment(wrap_text=True, vertical="top")
readme["A1"].font = Font(name=FONT, bold=True, size=14)
readme["A12"].font = BOLD
readme["B5"].font = BLUE

wb.save(HERE / "meal_library_review.xlsx")

home = sum(r["kind"] == "home" for r in rows)
print(f"OK: {len(rows)} meals ({home} home-made, {len(rows) - home} eating out)")

# ---------------------------------------------------------------- SQL
# One line per meal; Postgres works out the id and calories from it.
MIGRATION = HERE.parents[1] / "supabase" / "migrations" / "20261224000000_preset_meals.sql"
home_lines = "\n".join("|".join(map(str, m)) for m in HOME_MEALS)
out_lines = "\n".join(
    ["|".join(map(str, ["McDonald's", *m[:4], *m[5:9], m[4], m[9]])) for m in MCDONALDS]
    + ["|".join(map(str, m)) for m in OTHER_CHAINS]
)
sql = (HERE / "preset_meals.template.sql").read_text(encoding="utf-8")
sql = sql.replace("{{HOME}}", home_lines).replace("{{OUT}}", out_lines)
MIGRATION.write_text(sql, encoding="utf-8", newline="\n")
