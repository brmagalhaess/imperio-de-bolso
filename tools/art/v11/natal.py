"""Cidades enfeitadas para o Natal (ADR 0036, 2026-12-01): escolhe, para cada mapa, a variação
gerada (game/assets/source/g11_natal_<mapa>/) que manteve os lotes no mesmo lugar e vazios, e grava
landing/public/eventos/natal/<mapa>.jpg no tamanho da ilha original (o jogo baixa do site).

    python3 tools/art/v11/natal.py            # escolhe e grava
    python3 tools/art/v11/natal.py --notas    # só mostra a nota de cada variação

Nota "lotes" = maior diferença média de cor (0–255) entre a original e a enfeitada dentro de um
lote (miolo da praça): lote deslocado ou com enfeite em cima → nota alta. Entre as variações com
lotes intactos fica a mais enfeitada (maior diferença média na imagem inteira). Escolha manual em
tools/art/v11/escolhas.json  {"cidade": 1, ...}."""
import json, re, sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "game/assets/source"
OPT = ROOT / "game/assets/optimized"
OUT = ROOT / "landing/public/eventos/natal"
HERE = Path(__file__).parent
CHOICES = json.loads((HERE / "escolhas.json").read_text()) if (HERE / "escolhas.json").exists() else {}
LIMIT = 28.0  # acima disso algum lote mudou demais


def layout() -> dict:
    text = (ROOT / "game/scripts/layout_v9.gd").read_text()
    out = {}
    for m in re.finditer(r'"(\w+)": \{"base": "[^"]+", "size": Vector2\((\d+), (\d+)\), "pad": Vector2\((\d+), (\d+)\).*?"pads": \[([^\]]*)\]', text):
        d, w, h, pw, ph, pads = m.groups()
        pts = [tuple(map(float, p)) for p in re.findall(r"Vector2\((\d+), (\d+)\)", pads)]
        out[d] = {"size": (float(w), float(h)), "pad": (float(pw), float(ph)), "pads": pts}
    return out


def lot_scores(orig: np.ndarray, new: np.ndarray, info: dict, want: int) -> list[float]:
    h, w = orig.shape[:2]
    sx, sy = w / info["size"][0], h / info["size"][1]
    out = []
    for (x, y) in info["pads"][:want]:
        cx, cy = x * sx, y * sy
        rx, ry = info["pad"][0] * sx * 0.45, info["pad"][1] * sy * 0.35
        box = (slice(int(cy - ry), int(cy + ry)), slice(int(cx - rx), int(cx + rx)))
        out.append(float(np.abs(orig[box] - new[box]).mean()))
    return out


def main() -> None:
    info = layout()
    OUT.mkdir(parents=True, exist_ok=True)
    notes_only = "--notas" in sys.argv
    report = {}
    for d, inf in info.items():
        want = 6 if d == "praia" else 12
        orig_im = Image.open(OPT / f"{d}_ilha.jpg").convert("RGB")
        orig = np.asarray(orig_im).astype(float)
        vs = sorted((SRC / f"g11_natal_{d}").glob("*.png"))
        if d == "cidade":
            vs += sorted((SRC / "g11_natal_teste_cidade").glob("*.png"))
        if not vs:
            print(f"{d}: SEM ARTE")
            continue
        scored = []
        for v in vs:
            new = np.asarray(Image.open(v).convert("RGB").resize(orig_im.size, Image.LANCZOS)).astype(float)
            s = lot_scores(orig, new, inf, want)
            scored.append((max(s), float(np.abs(orig - new).mean()), v))
        pick = CHOICES.get(d)
        best = next((x for x in scored if x[2].stem.endswith(f"_v0{pick}") and ("teste" in x[2].stem) == (str(pick).startswith("t"))), None) if pick else None
        # Entre as que mantêm os lotes, a mais enfeitada (maior mudança no resto da ilha).
        best = best or min(scored, key=lambda x: (x[0] > LIMIT, -x[1]))
        flag = "" if best[0] <= LIMIT else "  <-- CONFERIR"
        print(f"{d}: " + " · ".join(f"{x[2].stem[-3:]} lotes {x[0]:.0f} enfeite {x[1]:.0f}" for x in scored) + f" → {best[2].stem}{flag}")
        report[d] = {"file": best[2].name, "max": round(best[0], 1), "ok": best[0] <= LIMIT}
        if not notes_only and best[0] <= LIMIT:
            Image.open(best[2]).convert("RGB").resize(orig_im.size, Image.LANCZOS).save(OUT / f"{d}.jpg", quality=84, optimize=True, progressive=True)
    (HERE / "natal_escolhas.json").write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
