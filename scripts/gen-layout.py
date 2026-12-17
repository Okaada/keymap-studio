"""Gera src/layout/<nome>.layout.json com o keymap-drawer (mesma fonte do Lily58).

    uvx --from keymap-drawer python scripts/gen-layout.py corne --zmk corne
    uvx --from keymap-drawer python scripts/gen-layout.py avalanche --dts caminho/avalanche.dtsi --source "<de onde veio>"

`--zmk` usa um teclado que o keymap-drawer já conhece; `--dts` lê o physical layout de um
arquivo devicetree do shield; `--qmk-json` lê um info.json no formato do QMK. As teclas saem na ordem dos `bindings` do keymap.
"""
import argparse, json, math, pathlib
from keymap_drawer.config import Config
from keymap_drawer.physical_layout import PhysicalLayoutGenerator

ap = argparse.ArgumentParser()
ap.add_argument("name")
ap.add_argument("--zmk")
ap.add_argument("--dts")
ap.add_argument("--qmk-json")
ap.add_argument("--source")
a = ap.parse_args()

kw = {"zmk_keyboard": a.zmk} if a.zmk else {"dts_layout": pathlib.Path(a.dts)} if a.dts else {"qmk_info_json": pathlib.Path(a.qmk_json)}
layout = PhysicalLayoutGenerator(config=Config(), **kw).generate()
keys = [{"x": round(k.pos.x, 3), "y": round(k.pos.y, 3), "w": round(k.width, 3), "h": round(k.height, 3), "r": round(k.rotation, 3)} for k in layout.keys]

# Linhas do keymap: começa outra quando a tecla volta para a esquerda da anterior.
rows, start = [], 0
for i in range(1, len(keys)):
    if keys[i]["x"] < keys[i - 1]["x"]:
        rows.append([start, i]); start = i
rows.append([start, len(keys)])

out = {
    "keyboard": a.name,
    "source": a.source or f"keymap-drawer PhysicalLayoutGenerator(zmk_keyboard='{a.zmk}')",
    "keyCount": len(keys),
    "unit": 56,
    "viewBox": {"w": round(layout.width) + 56, "h": round(layout.height) + 44},
    "rows": rows,
    "keys": keys,
}
path = pathlib.Path("src/layout") / f"{a.name}.layout.json"
path.write_text(json.dumps(out, indent=2).replace('{\n      "x"', '{ "x"').replace(',\n      "', ', "').replace('\n    }', ' }') + "\n")
print(path, "teclas", len(keys), "linhas", rows, "viewBox", out["viewBox"])
