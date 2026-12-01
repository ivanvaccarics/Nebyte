#!/usr/bin/env python3
"""Build the 'Nebyte Aurora' redesign mockups with the FigCraft control channel."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from figclient import Client  # noqa: E402

OUT = os.path.join(ROOT, "mockups", "aurora")

# ---------------------------------------------------------------- palette
BG = "#070A0F"
RAIL = "#090D13"
CARD = "#0D141C"
CARD2 = "#101822"
INSET = "#0A1017"
BORDER = "#19222E"
BORDER2 = "#26333F"
TEXT = "#E9EEF5"
MUTED = "#93A1B5"
FAINT = "#5F6D80"
MINT = "#2DD4BF"
MINT_DIM = "#1E6F68"
VIOLET = "#8B7CF6"
CORAL = "#FB7185"
AMBER = "#F5B451"
BLUE = "#8B9CF7"
GREEN = "#6EE7B7"
PINK = "#F9A8D4"
STEEL = "#7C8CA1"
VIOLET_2 = "#A78BFA"

CAT_COLORS = [CORAL, MINT, AMBER, STEEL, VIOLET_2, BLUE, GREEN]

# Theme hooks: build_light.py fills these before drawing, so the same screens
# can be rendered on a light canvas without touching the layout code.
COLOR_MAP = {}
AURORA_SCALE = 1.0


def cmap(color):
    if not isinstance(color, str):
        return color
    key = color.upper()
    if key in COLOR_MAP:
        return COLOR_MAP[key]
    if key.startswith("#000000"):
        return "#1B2B3A1F"
    return color


def map_fills(fills):
    out = []
    for paint in fills:
        paint = dict(paint)
        if "stops" in paint:
            paint["stops"] = [cmap(stop) for stop in paint["stops"]]
        out.append(paint)
    return out


class Doc:
    def __init__(self, client):
        self.c = client
        self.page_ids = []

    # -- primitives ----------------------------------------------------
    def frame(self, name, x, y, w, h, fill=BG, r=0, clip=True):
        res = self.c.execute("frame.create", {
            "x": x, "y": y, "width": w, "height": h, "name": name, "select": False,
            "props": {"fill": cmap(fill), "cornerRadius": r, "clip": clip},
        })
        return res["id"]

    def rect(self, parent, x, y, w, h, fill=None, stroke=None, sw=1, r=0,
             opacity=None, fills=None, shadow=None, name=None, clip=False, rotate=None,
             dashes=None):
        props = {}
        if fills is not None:
            props["fills"] = map_fills(fills)
        elif fill == "none":
            props["fill"] = "none"
        elif fill:
            props["fill"] = cmap(fill)
        if stroke:
            props["stroke"] = cmap(stroke)
            props["strokeWeight"] = sw
            props["strokeAlign"] = "inside"
        if r:
            props["cornerRadius"] = r
        if opacity is not None:
            props["opacity"] = opacity
        if shadow:
            props["effects"] = [{
                "type": "dropShadow", "offset": [0, shadow[1]], "radius": shadow[0],
                "color": cmap(shadow[2]), "spread": 0, "blend": "normal",
                "showBehind": True, "visible": True,
            }]
        if rotate:
            props["rotation"] = rotate
        if dashes:
            props["dashes"] = dashes
        if clip:
            props["clip"] = True
        res = self.c.execute("shape.rectangle", {
            "x": x, "y": y, "width": w, "height": h, "parent": parent,
            "name": name or "rect", "select": False, "props": props,
        })
        return res["id"]

    def circle(self, parent, cx, cy, d, fill=None, stroke=None, sw=1, opacity=None,
               arc_start=None, arc_sweep=None, arc_inner=None, fills=None, name=None,
               shadow=None):
        props = {}
        if fills is not None:
            props["fills"] = map_fills(fills)
        elif fill:
            props["fill"] = cmap(fill)
        if stroke:
            props["stroke"] = cmap(stroke)
            props["strokeWeight"] = sw
            props["strokeAlign"] = "inside"
        if opacity is not None:
            props["opacity"] = opacity
        if arc_start is not None:
            props["arcStart"] = arc_start
        if arc_sweep is not None:
            props["arcSweep"] = arc_sweep
        if arc_inner is not None:
            props["arcInner"] = arc_inner
        if shadow:
            props["effects"] = [{
                "type": "dropShadow", "offset": [0, shadow[1]], "radius": shadow[0],
                "color": cmap(shadow[2]), "spread": 0, "blend": "normal",
                "showBehind": True, "visible": True,
            }]
        res = self.c.execute("shape.ellipse", {
            "x": cx - d / 2, "y": cy - d / 2, "width": d, "height": d, "parent": parent,
            "name": name or "circle", "select": False, "props": props,
        })
        return res["id"]

    def text(self, parent, s, x, y, size=13, weight=500, color=TEXT, ls=None, lh=None,
             align=None, width=None, upper=False, opacity=None, family="Inter", name=None,
             truncate=False):
        props = {
            "fontFamily": family, "fontSize": size, "fontWeight": weight,
            "fill": cmap(color), "lineHeight": lh or "auto",
        }
        if ls is not None:
            props["letterSpacing"] = ls
        if upper:
            props["textCase"] = "upper"
        if align:
            props["textAlign"] = align
        if opacity is not None:
            props["opacity"] = opacity
        params = {
            "text": s, "x": x, "y": y, "parent": parent, "name": name or s[:24],
            "select": False, "props": props,
        }
        if truncate:
            params["width"] = width
            props["textAutoResize"] = "truncate"
            props["maxLines"] = 1
        elif width:
            params["width"] = width
            props["textAutoResize"] = "height"
        return self.c.execute("text.create", params)["id"]

    def label(self, parent, s, x, y, color=MUTED, size=10, weight=600, ls="8%", opacity=None):
        """Small uppercase eyebrow label."""
        return self.text(parent, s, x, y, size=size, weight=weight, color=color,
                         ls=ls, upper=True, opacity=opacity)

    def line(self, parent, x1, y1, x2, y2, color=BORDER, w=1):
        import math
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        ang = math.degrees(math.atan2(dy, dx))
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        return self.rect(parent, cx - length / 2, cy - w / 2, length, w,
                         fill=color, name="line", rotate=ang)

    def render(self, frame_id, filename, scale=2):
        path = os.path.join(OUT, filename)
        return self.c.call("ui.render", {"path": path, "ids": [frame_id], "scale": scale})

    # -- composites ----------------------------------------------------
    def aurora(self, parent, w, h):
        """Soft colour wash behind everything."""
        self.circle(parent, 120, -60, 780, fills=[{
            "type": "radialGradient", "stops": [MINT, BG]}], opacity=0.16 * AURORA_SCALE, name="glow-a")
        self.circle(parent, w - 60, h + 120, 900, fills=[{
            "type": "radialGradient", "stops": [VIOLET, BG]}], opacity=0.14 * AURORA_SCALE, name="glow-b")
        self.circle(parent, w * 0.55, -200, 900, fills=[{
            "type": "radialGradient", "stops": ["#1B4B8F", BG]}], opacity=0.12 * AURORA_SCALE, name="glow-c")

    def card(self, parent, x, y, w, h, r=18, fill=CARD, stroke=BORDER, shadow=None):
        return self.rect(parent, x, y, w, h, fill=fill, stroke=stroke, sw=1, r=r,
                         shadow=shadow, name="card")

    def pill(self, parent, x, y, w, h, text_s, fg=MUTED, bg=CARD2, border=BORDER,
             size=11, dot=None, weight=500, pad_left=12):
        self.rect(parent, x, y, w, h, fill=bg, stroke=border, r=h / 2, name="pill")
        tx = x + pad_left
        if dot:
            self.circle(parent, tx + 3, y + h / 2, 6, fill=dot, name="dot")
            tx += 14
        self.text(parent, text_s, tx, y + h / 2 - size * 0.72, size=size, weight=weight, color=fg)

    def button(self, parent, x, y, w, h, s, primary=True, icon=None, r=12):
        if primary:
            self.rect(parent, x, y, w, h, fills=[{
                "type": "linearGradient",
                "stops": [MINT, "#20B2A6"],
            }], r=r, shadow=(26, 8, "#0E4B4733"), name="btn")
            self.text(parent, s, x + (w - self._tw(s, 13, 600)) / 2 + (8 if icon else 0),
                      y + h / 2 - 10, size=13, weight=600, color="#04211F")
            if icon:
                self.text(parent, icon, x + 16, y + h / 2 - 10, size=13, weight=600, color="#04211F")
        else:
            self.rect(parent, x, y, w, h, fill=CARD2, stroke=BORDER2, r=r, name="btn")
            self.text(parent, s, x + (w - self._tw(s, 13, 500)) / 2, y + h / 2 - 10,
                      size=13, weight=500, color=TEXT)

    @staticmethod
    def _tw(s, size, weight):
        # rough text width estimate for centring
        factor = 0.56 if weight >= 600 else 0.54
        return len(s) * size * factor


# ---------------------------------------------------------------- data
VOLUMES = [
    ("MacBook HD", "APFS · Internal", "742.8 GB", "of 1 TB", 0.743, MINT, True),
    ("SSD Archivio Pro", "EXFAT · External", "1.42 TB", "of 2 TB", 0.71, FAINT, False),
    ("Backup NAS", "SMBFS · Network", "2.5 TB", "of 4 TB", 0.625, FAINT, False),
]

CATEGORIES = [
    ("Video & Media", "150.8 GB", 40.7, CORAL),
    ("Apps & Containers", "86.1 GB", 23.2, MINT),
    ("Development & Build", "68.6 GB", 18.5, AMBER),
    ("Archives & Installers", "36.5 GB", 9.9, STEEL),
    ("Caches", "27.2 GB", 7.3, VIOLET_2),
    ("Documents", "1.25 GB", 0.3, BLUE),
]

BRANCHES = [
    ("Movies", "150.8 GB", 40.7, MINT, [("Editing", 96.2), ("Exports", 38.4), ("Other", 16.2)]),
    ("Library", "147.8 GB", 39.9, CORAL, [("Containers", 61.4), ("Developer", 48.9), ("App Support", 37.5)]),
    ("Downloads", "36.5 GB", 9.9, BLUE, [("Archives", 18.2), ("Installers", 11.1), ("Other", 7.2)]),
    ("Parallels", "34.1 GB", 9.2, AMBER, [("Windows 11", 34.1)]),
    ("Desktop", "1.2 GB", 0.3, VIOLET_2, [("Screenshots", 1.2)]),
    ("Smaller items", "52 MB", 0.1, GREEN, [("52 MB", 0.05)]),
]

LARGEST = [
    ("Docker.raw", "~/Library/Containers/com.docker.docker/Data/vms", "52 GB", 0.29, "Apps & Containers", MINT, "sparse"),
    ("LUTs.mov", "~/Movies/Editing/Motion_Templates/LUTs.mov", "34.4 GB", 0.19, "Video & Media", CORAL, ""),
    ("Progetto_Documentario4K.mov", "~/Movies/Editing/2026_Documentario/Master_Cut", "28.4 GB", 0.16, "Video & Media", CORAL, ""),
    ("Dataset_v3.tar.gz", "~/Downloads/Dataset_v3.tar.gz", "22.5 GB", 0.13, "Archives & Installers", STEEL, ""),
    ("Clip_001.braw", "~/Movies/Editing/2026_Documentario/BRAW_A_Cam", "22.4 GB", 0.12, "Video & Media", CORAL, ""),
    ("Core_Engine.bin", "~/Library/Developer/Xcode/DerivedData/Core", "20.2 GB", 0.11, "Development & Build", AMBER, ""),
]

CLEANUP = [
    ("Xcode DerivedData", "38.6 GB", 3, "low", [
        ("~/Library/Developer/Xcode/DerivedData/Nebyte-abc123", "24.1 GB"),
        ("~/Library/Developer/Xcode/DerivedData/CoreEngine-def456", "14.5 GB"),
    ]),
    ("Homebrew downloads", "19.4 GB", 2, "low", [
        ("~/Library/Caches/Homebrew/downloads", "19.4 GB"),
    ]),
    ("Xcode device support", "18 GB", 2, "medium", [
        ("~/Library/Developer/Xcode/iOS DeviceSupport/18.2", "9.2 GB"),
        ("~/Library/Developer/Xcode/iOS DeviceSupport/17.5", "8.8 GB"),
    ]),
]
