#!/usr/bin/env python3
"""Build the Nebyte app icon (1024×1024, macOS icon grid) in FigCraft.

Run the FigCraft control server first (see README.md in this folder), then:

    FIGCRAFT_CONTROL_DIR="$PWD/.figcraft-control" PORT=7984 \
      python3 mockups/aurora/icon.py

The PNG lands in apps/desktop/src-tauri/icons/icon-source.png; regenerate the
Tauri icon set from it with `npx tauri icon src-tauri/icons/icon-source.png`.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

from figclient import Client  # noqa: E402
from figbase import Doc  # noqa: E402

CANVAS = 1024
TILE = 824
MARGIN = (CANVAS - TILE) // 2
TILE_TOP = "#122030"
TILE_BOTTOM = "#070B12"
MINT = "#2DD4BF"
OUT = os.path.join(ROOT, "apps", "desktop", "src-tauri", "icons", "icon-source.png")


def main():
    client = Client()
    doc = Doc(client)
    client.execute("file.new", {"name": "Nebyte icon"})

    frame = doc.frame("icon", 0, 0, CANVAS, CANVAS, fill="none", clip=False)

    # 824×824 squircle centred in the 1024 canvas, as macOS expects.
    tile = doc.frame("tile", MARGIN, MARGIN, TILE, TILE, fill=TILE_BOTTOM, r=186, clip=True)
    client.execute("node.reparent", {"ids": [tile], "parent": frame})
    client.execute("node.set", {
        "ids": [tile],
        "props": {
            "fills": [{
                "type": "linearGradient",
                "stops": [TILE_TOP, TILE_BOTTOM],
                "from": [0, 0],
                "to": [0.6, 1],
            }],
        },
    })

    # A mint glow in the top-left keeps the dark tile from reading as flat.
    doc.circle(
        tile, TILE * 0.25, TILE * 0.12, TILE * 1.1,
        fills=[{"type": "radialGradient", "stops": [MINT, TILE_BOTTOM]}],
        opacity=0.35,
        name="glow",
    )

    # Hairline of light on the top edge.
    doc.rect(tile, 0, 0, TILE, 3, fill="#FFFFFF", opacity=0.18, name="edge-light")

    # Monogram, the same shape as the in-app rail mark.
    doc.text(
        tile, "N", 0, 150, size=440, weight=800, color=MINT,
        family="Inter", align="center", width=TILE, name="monogram",
    )

    print(client.call("ui.render", {"path": OUT, "ids": [frame], "scale": 1}))
    client.close()


if __name__ == "__main__":
    main()
