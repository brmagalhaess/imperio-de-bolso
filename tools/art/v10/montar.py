"""Lotes de arte dos mapas 21–25 (v10): folhas de 5 evoluções por negócio, folhas de ajudantes e a
ilha única de cada mapa (já afastada, como a 3ª passada da v9).
Uso: python3 tools/art/v10/montar.py <url ref folha> <url ref ajudantes> <url cenário-mestre>"""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mapas import MAPS, ORDER

ROOT = Path(__file__).resolve().parents[3]
M = "xai/grok-imagine-image-2.0"
NO = "No people, no cars, no text, no letters, no numbers, no logos, no flags, no UI."
strip, helpers_ref, master = sys.argv[1:4]


def sheet(slug, desc):
    return {"id": f"g10_{slug}_lv", "model": M, "variations": 1, "input": {"prompt":
        "Use the exact art style of the reference image (a row of five upgrade levels of one building: glossy cartoon mobile city-builder, saturated colors, chunky rounded shapes, soft outlines), the same isometric camera angle and the same square light-gray sidewalk base. "
        f"Draw ONE horizontal row of FIVE separate versions of the SAME business: {desc}. From left to right they are its upgrade levels 1 to 5: level 1 is a small humble starter version and each next level is clearly bigger, taller, richer and more detailed, level 5 is a spectacular luxurious landmark. Keep the same identity and main colors in all five so it is clearly the same business. All five stand on the same baseline, evenly spaced, with wide empty white space between them, none touching, each fully visible. Plain solid pure white background. No people, no cars, no text, no letters, no numbers, no logos, no sign boards with writing, no UI.",
        "image_urls": [strip], "aspect_ratio": "16:9", "resolution": "2k"}}


def worker(desc):
    d = desc.split(",")[0].split(" with ")[0]
    for art in ("a funny ", "a cozy ", "an ", "a ", "the "):
        if d.startswith(art):
            d = d[len(art):]
            break
    return f"a cute worker of the {d} in a matching themed uniform holding an item related to it"


def island(d):
    m = MAPS[d]
    a, b = m["decor"]
    prompt = (f"Edit this image into a {m['theme']} district and zoom the camera out. Show ONE single island tile that takes about 60 percent of the image width, centered, "
              "COMPLETELY visible with all four corners of the island inside the picture and nothing cut by the image edges. "
              "Keep the exact same glossy cartoon mobile city-builder art style, the same isometric camera angle and the exact same layout of roads with crosswalks. "
              "There are fourteen lots in the reference: keep EXACTLY the TWELVE lots of the middle as large EMPTY flat building lots (plain light concrete plazas, nothing on them) in the same arrangement; "
              f"ONLY the single lot at the very top corner and the single lot at the very bottom corner become decorations: at the top {a}, and at the bottom {b}. {m['edges']} "
              f"All around the island, on every side and up to all four image edges, there is only {m['around']}, uniform and continuous, with no horizon, no sky line, no far objects and no other islands. "
              f"Bright and cheerful. No buildings on the twelve lots. No bridges. {NO}")
    return {"id": f"g10_{d}_ilha", "model": M, "variations": 2,
            "input": {"prompt": prompt, "image_urls": [master], "aspect_ratio": "3:4", "resolution": "2k"}}


slugs = [(b[0], b[4]) for d in ORDER for b in MAPS[d]["biz"]]
J = ROOT / "tools/art/jobs"
json.dump([sheet(s, desc) for s, desc in slugs], open(J / "v10-folhas.json", "w"), ensure_ascii=False, indent=1)
hel = []
for i in range(0, len(slugs), 7):
    group = slugs[i:i + 7]
    items = "; ".join(f"({k + 1}) {worker(desc)}" for k, (s, desc) in enumerate(group))
    hel.append({"id": f"g10_helpers_{i // 7 + 1:02d}", "model": M, "variations": 1, "slugs": [s for s, _ in group], "input": {"prompt":
        f"Using the exact character art style of this reference sheet (cute chibi cartoon people, big heads, glossy, saturated colors, same proportions and rendering), draw a NEW character sheet of {len(group)} different cute chibi workers standing in a single row, evenly spaced with wide white space between them, full body, fully clothed, family-friendly, facing the viewer at a slight angle, each one clearly showing their job: {items}. Plain solid pure white background, no ground, no shadow, no text, no letters, no numbers, no logos.",
        "image_urls": [helpers_ref], "quality": "medium", "resolution": "2k", "aspect_ratio": "16:9"}})
json.dump(hel, open(J / "v10-ajudantes.json", "w"), ensure_ascii=False, indent=1)
json.dump([island(d) for d in ORDER], open(J / "v10-ilhas.json", "w"), ensure_ascii=False, indent=1)
print(len(slugs), "folhas,", len(hel), "folhas de ajudantes,", len(ORDER), "ilhas")
