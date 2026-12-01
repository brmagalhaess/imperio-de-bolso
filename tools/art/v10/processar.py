"""Recorta a arte dos mapas 21–25 (v10): folhas de 5 evoluções → <slug>_lv1..5.png e folhas de
ajudantes → helper_<slug>.png em game/assets/optimized. As ilhas passam pelo tools/art/v9/processar.py.
Uso: python3 tools/art/v10/processar.py"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools/art"))
from PIL import Image
from process_assets import cutout, split_sheet, split_touching, trim_and_resize

SRC = ROOT / "game/assets/source"
OUT = ROOT / "game/assets/optimized"
LV_WIDTH = [290, 305, 320, 330, 340]


def src(job: str):
    files = sorted((SRC / job).glob("*.png"))
    return files[0] if files else None


missing = []
for job in json.load(open(ROOT / "tools/art/jobs/v10-folhas.json")):
    slug = job["id"][len("g10_"):-len("_lv")]
    p = src(job["id"])
    if p is None:
        missing.append(slug)
        continue
    im = Image.open(p)
    im.thumbnail((2048, 2048), Image.LANCZOS)
    items = split_touching(split_sheet(cutout(im)), 5)
    if len(items) != 5:
        print(f"! {slug}: {len(items)} peças (esperava 5)")
        missing.append(slug)
        continue
    for lv, (it, w) in enumerate(zip(items, LV_WIDTH), start=1):
        trim_and_resize(it, {"width": w}).save(OUT / f"{slug}_lv{lv}.png", optimize=True)
print("folhas com problema:", missing)

for job in json.load(open(ROOT / "tools/art/jobs/v10-ajudantes.json")):
    p = src(job["id"])
    if p is None:
        print("ajudantes sem arte:", job["id"])
        continue
    im = Image.open(p)
    im.thumbnail((2048, 2048), Image.LANCZOS)
    items = split_touching(split_sheet(cutout(im)), len(job["slugs"]))
    if len(items) != len(job["slugs"]):
        print(f"! {job['id']}: {len(items)} personagens (esperava {len(job['slugs'])})")
        continue
    for s, it in zip(job["slugs"], items):
        trim_and_resize(it, {"height": 140}).save(OUT / f"helper_{s}.png", optimize=True)
