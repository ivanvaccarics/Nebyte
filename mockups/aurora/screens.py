#!/usr/bin/env python3
"""Screen builders for the Nebyte Aurora mockups."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figbase import (  # noqa: E402
    Doc, Client, BG, RAIL, CARD, CARD2, INSET, BORDER, BORDER2, TEXT, MUTED, FAINT,
    MINT, VIOLET, CORAL, AMBER, BLUE, GREEN, PINK, STEEL, VIOLET_2, CAT_COLORS,
    VOLUMES, CATEGORIES, BRANCHES, LARGEST, CLEANUP,
)

W, H = 1440, 900
RAIL_W = 72


def icon_disk(d, p, x, y, color):
    d.rect(p, x, y, 20, 13, stroke=color, sw=1.6, r=3.5, name="i-disk")
    d.circle(p, x + 10, y + 9, 2.2, fill=color, name="i-disk-dot")


def icon_donut(d, p, x, y, color):
    d.circle(p, x + 10, y + 10, 17, fill="none", stroke=color, sw=1.7, name="i-donut")
    d.circle(p, x + 10, y + 10, 3.4, fill=color, name="i-donut-dot")


def icon_bars(d, p, x, y, color):
    for i, h in enumerate((7, 12, 17)):
        d.rect(p, x + 2 + i * 6, y + 20 - h, 3.6, h, fill=color, r=1.6, name="i-bar")


def icon_settings(d, p, x, y, color):
    for i, kx in enumerate((6, 11, 8)):
        yy = y + 4 + i * 6
        d.rect(p, x + 1, yy, 18, 1.6, fill=color, r=0.8, name="i-slider")
        d.circle(p, x + kx, yy + 0.8, 5.4, fill=BG, stroke=color, sw=1.6, name="i-knob")


def icon_search(d, p, x, y, color):
    d.circle(p, x + 8, y + 8, 11, fill="none", stroke=color, sw=1.6, name="i-search")
    d.line(p, x + 14, y + 14, x + 19, y + 19, color=color, w=1.6)


def chrome(d, f, active="disks", title="Disk overview", context="MacBook Air · 3 volumes",
           cta="Scan disk", right_note="Last scan 11 min ago"):
    # window
    d.rect(f, 0, 0, W, H, fill=BG, name="bg")
    d.aurora(f, W, H)
    # rail
    d.rect(f, 0, 0, RAIL_W, H, fill=RAIL, name="rail")
    d.line(f, RAIL_W, 0, RAIL_W, H, color="#101822", w=1)
    for i, col in enumerate(("#FF5F57", "#FEBC2E", "#28C840")):
        d.circle(f, 20 + i * 15, 26, 9, fill=col, opacity=0.85, name="traffic")
    # logo
    d.rect(f, 16, 52, 40, 40, fills=[{"type": "linearGradient", "stops": [MINT, VIOLET]}],
           r=12, shadow=(18, 6, "#0E4B4744"), name="logo")
    d.text(f, "N", 28, 61, size=20, weight=800, color="#04211F")

    nav = [("disks", "Disks", icon_disk), ("map", "Map", icon_donut), ("largest", "Largest", icon_bars)]
    for i, (key, label, fn) in enumerate(nav):
        y = 150 + i * 74
        on = key == active
        if on:
            d.rect(f, 14, y, 44, 44, fill="#101B22", stroke="#1D3A3A", r=12, name="nav-active")
            d.rect(f, 0, y + 11, 3, 22, fill=MINT, r=2, name="nav-marker")
        col = MINT if on else FAINT
        fn(d, f, 26, y + 8, col)
        d.text(f, label, 4, y + 30, size=8.5, weight=600, color=col if on else FAINT,
               ls="2%", align="center", width=64)
    # settings at the bottom
    settings_on = active == "settings"
    d.rect(f, 14, 808, 44, 44,
           fill="#101B22" if settings_on else "none",
           stroke="#1D3A3A" if settings_on else "none",
           r=12, name="nav-settings")
    icon_settings(d, f, 26, 816, MINT if settings_on else MUTED)

    # header
    d.text(f, title, 100, 28, size=24, weight=700, color=TEXT, ls="-1%")
    pill_w = 12 + 14 + 7 * 6.2 + 14
    d.rect(f, 100 + 268, 31, 236, 26, fill=CARD2, stroke=BORDER, r=13, name="ctx")
    d.circle(f, 100 + 282, 44, 7, fill="none", stroke=MINT, sw=1.2, name="ctx-icon")
    d.text(f, context, 100 + 294, 36, size=11, weight=500, color=MUTED)

    # right side of the header
    d.text(f, right_note, 1140, 36, size=11, weight=500, color=FAINT, align="right", width=136)
    d.button(f, 1288, 24, 124, 40, cta, icon="◎")

    d.line(f, RAIL_W, 88, W, 88, color="#121A24", w=1)


def screen_overview(d, f):
    chrome(d, f, "disks", "Disk overview", "MacBook Air · 3 volumes")

    # ---- volume selector
    vx, vw, vgap = 100, 288, 24
    for i, (name, kind, used, total, ratio, col, on) in enumerate(VOLUMES):
        x = vx + i * (vw + vgap)
        d.rect(f, x, 112, vw, 76, fill="#0C1620" if on else CARD,
               stroke="#1F4A45" if on else BORDER, r=14, name="vol")
        if on:
            d.rect(f, x, 112, 3, 76, fill=MINT, r=2, name="vol-marker")
        icon_disk(d, f, x + 18, 128, MINT if on else FAINT)
        d.text(f, name, x + 48, 124, size=12.5, weight=600, color=TEXT if on else MUTED)
        d.text(f, f"{used} {total}", x + 48, 144, size=10.5, weight=500, color=FAINT)
        d.rect(f, x + 18, 168, vw - 36, 4, fill="#16202B", r=2, name="vol-track")
        d.rect(f, x + 18, 168, (vw - 36) * ratio, 4, fill=MINT if on else "#3C4A5A", r=2, name="vol-fill")

    # ---- hero
    hx, hy, hw, hh = 100, 204, 912, 320
    d.rect(f, hx, hy, hw, hh, fills=[{"type": "linearGradient", "stops": ["#0F1A24", "#0A1119"]}],
           stroke="#1B2733", r=20, name="hero")
    d.rect(f, hx + 1, hy + 1, hw - 2, 1, fill="#223242", r=0, opacity=0.7, name="hero-edge")
    d.label(f, "MacBook HD · Internal drive", hx + 32, hy + 30, color=MINT)
    d.text(f, "742.8", hx + 32, hy + 52, size=62, weight=700, color=TEXT, ls="-3%")
    d.text(f, "GB", hx + 232, hy + 88, size=18, weight=600, color=MUTED)
    d.text(f, "used of 1 TB", hx + 32, hy + 128, size=13, weight=500, color=MUTED)
    d.text(f, "257.2 GB available", hx + 132, hy + 128, size=13, weight=600, color=MINT)

    stats = [("Files", "512,480"), ("Folders", "88,212"), ("Scanned in", "42 s")]
    for i, (k, v) in enumerate(stats):
        x = hx + 32 + i * 150
        d.label(f, k, x, hy + 190, color=FAINT)
        d.text(f, v, x, hy + 208, size=17, weight=600, color=TEXT)

    d.line(f, hx + 32, hy + 250, hx + 600, hy + 250, color="#17222D", w=1)
    foot = [("Movies", "150.8 GB", CORAL), ("Library", "147.8 GB", MINT),
            ("Downloads", "36.5 GB", BLUE)]
    for i, (k, v, col) in enumerate(foot):
        fx = hx + 32 + i * 160
        d.circle(f, fx + 3, hy + 274, 7, fill=col, name="foot-dot")
        d.text(f, k, fx + 14, hy + 262, size=10.5, weight=500, color=MUTED)
        d.text(f, v, fx + 14, hy + 276, size=10, weight=600, color=TEXT)

    # ring gauge
    cx, cy, dr = 824, hy + 160, 210
    d.circle(f, cx, cy, dr, fill="none", stroke="#16212C", sw=16, name="gauge-track")
    d.circle(f, cx, cy, dr, fill="none", stroke=MINT, sw=16, arc_start=0,
             arc_sweep=360 * 0.743, arc_inner=0.84, name="gauge-fill")
    d.circle(f, cx, cy, dr, fill="none", stroke="#3B4A5A", sw=16, arc_start=360 * 0.743,
             arc_sweep=360 * 0.028, arc_inner=0.84, name="gauge-unscanned")
    d.text(f, "74.3%", cx - 70, cy - 30, size=34, weight=700, color=TEXT, ls="-2%",
           align="center", width=140)
    d.text(f, "of 1 TB used", cx - 70, cy + 12, size=11, weight=500, color=FAINT,
           align="center", width=140)

    # ---- categories
    cy2 = 544
    d.rect(f, 100, cy2, 912, 216, fill=CARD, stroke=BORDER, r=18, name="cats")
    d.text(f, "Share of used space", 128, cy2 + 24, size=15, weight=600, color=TEXT)
    d.text(f, "MacBook HD · 370.5 GB scanned in 42 s", 128, cy2 + 48, size=11.5, weight=500, color=FAINT)
    d.rect(f, 760, cy2 + 26, 140, 26, fill="#10201F", stroke="#1B4B45", r=13, name="safe-pill")
    d.text(f, "76 GB safe to clean", 774, cy2 + 32, size=10.5, weight=600, color=MINT)

    bar_x, bar_y, bar_w, bar_h = 128, cy2 + 84, 856, 16
    d.rect(f, bar_x, bar_y, bar_w, bar_h, fill="#121B26", r=8, name="bar-track")
    acc = 0.0
    for i, (name, size, pct, col) in enumerate(CATEGORIES):
        wseg = bar_w * pct / 100
        r = [8, 0, 0, 8] if i == 0 else ([0, 8, 8, 0] if i == len(CATEGORIES) - 1 else 0)
        d.rect(f, bar_x + acc, bar_y, max(wseg - 1.5, 1.5), bar_h, fill=col, r=r, name="bar-seg")
        acc += wseg

    for i, (name, size, pct, col) in enumerate(CATEGORIES):
        gx = 128 + (i % 3) * 286
        gy = cy2 + 122 + (i // 3) * 40
        d.circle(f, gx + 4, gy + 8, 8, fill=col, name="legend-dot")
        d.text(f, name, gx + 16, gy, size=12, weight=500, color=TEXT)
        d.text(f, size, gx + 158, gy, size=11.5, weight=500, color=MUTED, align="right", width=60)
        d.text(f, f"{pct}%", gx + 222, gy, size=11, weight=500, color=FAINT, align="right", width=40)

    # ---- scan details strip
    d.rect(f, 100, 780, 912, 64, fill=INSET, stroke="#141D27", r=14, name="details")
    items = ["370.5 GB scanned", "512,480 files", "0 unreadable", "2 mounted volumes not counted"]
    x = 128
    for i, s in enumerate(items):
        if i:
            d.circle(f, x - 14, 812, 3, fill="#26333F", name="sep")
        d.text(f, s, x, 803, size=11.5, weight=500, color=FAINT)
        x += len(s) * 6.3 + 28

    # ---- right column
    # safe cleanup
    sx, sy, sw, sh = 1032, 112, 380, 330
    d.rect(f, sx, sy, sw, sh, fills=[{"type": "linearGradient", "stops": ["#0E2A28", "#0A1219"]}],
           stroke="#1C4F49", r=20, name="safe-card")
    d.label(f, "Safe to clean", sx + 28, sy + 26, color=MINT)
    d.text(f, "76 GB", sx + 28, sy + 46, size=42, weight=700, color=MINT, ls="-2%")
    d.text(f, "Recreatable caches and build output only.", sx + 28, sy + 104, size=11.5,
           weight=500, color=MUTED, width=320)
    recs = [("Xcode DerivedData", "38.6 GB", 0.51), ("Homebrew downloads", "19.4 GB", 0.26),
            ("Xcode device support", "18 GB", 0.23)]
    for i, (name, size, pct) in enumerate(recs):
        y = sy + 138 + i * 40
        d.text(f, name, sx + 28, y, size=11.5, weight=500, color=TEXT)
        d.text(f, size, sx + 228, y, size=11, weight=500, color=MUTED, align="right", width=60)
        d.rect(f, sx + 292, y + 2, 60, 4, fill="#15332F", r=2, name="rec-track")
        d.rect(f, sx + 292, y + 2, 60 * pct * 1.9, 4, fill=MINT, r=2, name="rec-fill")
    d.rect(f, sx + 28, sy + 262, sw - 56, 44, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
           r=12, shadow=(22, 8, "#0E4B4744"), name="safe-cta")
    d.text(f, "Review and free up", sx + 62, sy + 274, size=12.5, weight=600, color="#04211F")
    d.text(f, "→", sx + 300, sy + 274, size=13, weight=600, color="#04211F")

    # scan quality
    qx, qy, qw, qh = 1032, 462, 380, 180
    d.rect(f, qx, qy, qw, qh, fill=CARD, stroke=BORDER, r=18, name="quality")
    d.text(f, "Scan quality", qx + 24, qy + 20, size=13, weight=600, color=TEXT)
    rows = [("Full Disk Access", "On", MINT), ("Unreadable entries", "0", TEXT),
            ("Excluded folders", "3", TEXT), ("Last scan", "11 min ago", TEXT)]
    for i, (k, v, col) in enumerate(rows):
        y = qy + 52 + i * 30
        d.text(f, k, qx + 24, y, size=11.5, weight=500, color=MUTED)
        d.text(f, v, qx + qw - 134, y, size=11.5, weight=600, color=col, align="right", width=110)

    # quick actions
    ax, ay, aw = 1032, 662, 380
    d.rect(f, ax, ay, aw, 180, fill=CARD, stroke=BORDER, r=18, name="quick")
    d.text(f, "Jump to", ax + 24, ay + 20, size=13, weight=600, color=TEXT)
    acts = ["Interactive file map", "Largest items", "Cleanup review"]
    for i, s in enumerate(acts):
        y = ay + 56 + i * 40
        d.line(f, ax + 24, y - 8, ax + aw - 24, y - 8, color="#131C26", w=1)
        d.text(f, s, ax + 24, y, size=12, weight=500, color=TEXT)
        d.text(f, "›", ax + aw - 34, y - 2, size=15, weight=500, color=FAINT)


def main():
    c = Client()
    d = Doc(c)
    c.execute("file.new", {"name": "Nebyte Aurora — redesign"})
    builders = [
        ("01 Overview", screen_overview, 0),
        ("02 Map", screen_map, 1500),
        ("03 Largest", screen_largest, 3000),
        ("04 Cleanup", screen_cleanup, 4500),
        ("05 System", screen_system, 6000),
    ]
    for name, fn, x in builders:
        f = d.frame(name, x, 0, W, H)
        fn(d, f)
        out = d.render(f, name.split("_")[0].lower().replace(".", "-") + ".png", 2)
        print(name, "->", out["path"])
    c.close()


if __name__ == "__main__":
    main()
