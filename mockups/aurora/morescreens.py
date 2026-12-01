#!/usr/bin/env python3
"""Screens 2-5 for the Nebyte Aurora mockups."""
import math

from screens import (  # noqa: E402
    chrome, icon_search, W, H,
)
from figbase import (  # noqa: E402
    Doc, cmap, BG, RAIL, CARD, CARD2, INSET, BORDER, BORDER2, TEXT, MUTED, FAINT,
    MINT, VIOLET, CORAL, AMBER, BLUE, GREEN, PINK, STEEL, VIOLET_2,
    BRANCHES, LARGEST, VOLUMES,
)


def sunburst(d, f, cx, cy, sizes, colors, inner_d, outer_d, gap=1.2):
    total = sum(sizes) or 1
    start = 0.0
    for size, col in zip(sizes, colors):
        sweep = 360 * size / total
        a0, a1 = start + gap / 2, start + sweep - gap / 2
        if a1 > a0:
            d.circle(f, cx, cy, inner_d, fill=col, arc_start=a0, arc_sweep=a1 - a0,
                     arc_inner=0.56, name="ring-in")
            d.circle(f, cx, cy, outer_d, fill=col, arc_start=a0, arc_sweep=a1 - a0,
                     arc_inner=0.655, opacity=0.55, name="ring-out")
        start += sweep


def screen_map(d, f):
    chrome(d, f, "map", "Interactive file map", "MacBook HD · 370.5 GB")

    crumbs = ["MacBook HD", "Users", "ivan", "Library"]
    x = 100
    for i, c in enumerate(crumbs):
        on = i == len(crumbs) - 1
        w = len(c) * 6.6 + 22
        d.rect(f, x, 104, w, 28, fill="#0F1A22" if on else CARD2,
               stroke="#1F4A45" if on else BORDER, r=14, name="crumb")
        d.text(f, c, x + 11, 111, size=11, weight=600 if on else 500,
               color=MINT if on else MUTED)
        x += w + 6
        if i < len(crumbs) - 1:
            d.text(f, "›", x - 2, 109, size=13, weight=500, color=FAINT)
            x += 14

    d.rect(f, 846, 104, 166, 30, fill=INSET, stroke=BORDER, r=10, name="seg")
    d.rect(f, 848, 106, 82, 26, fill="#16232B", stroke="#25454A", r=8, name="seg-on")
    d.text(f, "Sunburst", 860, 113, size=10.5, weight=600, color=MINT)
    d.text(f, "Treemap", 944, 113, size=10.5, weight=500, color=FAINT)
    d.rect(f, 706, 110, 13, 13, fill="none", stroke=BORDER2, r=3.5, name="chk0")
    d.text(f, "Expand packages", 726, 111, size=10.5, weight=500, color=MUTED)

    cx_card, cy_card, cw, chh = 100, 150, 912, 600
    d.rect(f, cx_card, cy_card, cw, chh, fill=CARD, stroke=BORDER, r=20, name="chart")
    d.text(f, "Library", cx_card + 28, cy_card + 24, size=18, weight=600, color=TEXT)
    d.text(f, "Colour marks the top-level branch · packages are collapsed",
           cx_card + 28, cy_card + 50, size=11, weight=500, color=FAINT)

    cx, cy = cx_card + 456, cy_card + 288
    sizes = [b[2] for b in BRANCHES]
    colors = [b[3] for b in BRANCHES]
    total = sum(sizes)
    d.circle(f, cx, cy, 452, fill="none", stroke="#0F1B24", sw=32)
    start = 0.0
    for b in BRANCHES:
        sweep = 360 * b[2] / total
        d.circle(f, cx, cy, 296, fill=b[3], arc_start=start + 0.7,
                 arc_sweep=max(sweep - 1.4, 0.6), arc_inner=0.53, name="ring-in")
        kids = b[4]
        ksum = sum(k for _, k in kids) or 1
        ks = start
        for kn, kv in kids:
            frac = kv / ksum
            a0, a1 = ks + 0.7, ks + sweep * frac - 0.7
            if a1 > a0:
                d.circle(f, cx, cy, 452, fill=b[3], arc_start=a0, arc_sweep=a1 - a0,
                         arc_inner=0.655, opacity=0.42, name="ring-out")
            ks += sweep * frac
        start += sweep

    d.circle(f, cx, cy, 158, fill="#0A1219", stroke="#182430", sw=1, name="hole")
    d.text(f, "Current folder", cx - 70, cy - 54, size=9.5, weight=600, color=FAINT,
           ls="8%", upper=True, align="center", width=140)
    d.text(f, "370.5 GB", cx - 90, cy - 32, size=30, weight=700, color=TEXT, ls="-2%",
           align="center", width=180)
    d.text(f, "12,480 files · 6 branches", cx - 80, cy + 16, size=10.5, weight=500,
           color=MUTED, align="center", width=160)

    tx, ty = cx + 168, cy - 250
    d.rect(f, tx, ty, 190, 68, fill="#0B141C", stroke="#2A4A48", r=12,
           shadow=(28, 10, "#00000066"), name="tooltip")
    d.circle(f, tx + 16, ty + 20, 8, fill=MINT, name="tip-dot")
    d.text(f, "Movies · Editing", tx + 28, ty + 12, size=11, weight=600, color=TEXT)
    d.text(f, "96.2 GB · 26% of this folder", tx + 16, ty + 34, size=10, weight=500, color=MUTED)
    d.text(f, "Click to open", tx + 16, ty + 50, size=9, weight=500, color=FAINT)

    d.line(f, cx_card + 28, cy_card + 524, cx_card + cw - 28, cy_card + 524, color="#141E28", w=1)
    leg = [("Movies", "150.8 GB", MINT), ("Library", "147.8 GB", CORAL),
           ("Downloads", "36.5 GB", BLUE), ("Parallels", "34.1 GB", AMBER),
           ("Desktop", "1.2 GB", VIOLET_2), ("Smaller", "52 MB", GREEN)]
    for i, (name, size, col) in enumerate(leg):
        lx = cx_card + 30 + i * 144
        d.circle(f, lx + 4, cy_card + 556, 8, fill=col, name="leg-dot")
        d.text(f, name, lx + 16, cy_card + 548, size=10, weight=500, color=TEXT)
        d.text(f, size, lx + 16, cy_card + 564, size=9, weight=500, color=FAINT)

    rx, ry, rw, rh = 1032, 150, 380, 600
    d.rect(f, rx, ry, rw, rh, fill=CARD, stroke=BORDER, r=20, name="children")
    d.text(f, "Largest child items", rx + 24, ry + 24, size=15, weight=600, color=TEXT)
    d.text(f, "Select a row to explore", rx + 24, ry + 48, size=11, weight=500, color=FAINT)
    rows = [(b[0], f"{len(b[4])} item" + ("s" if len(b[4]) > 1 else ""), b[1], b[2], b[3]) for b in BRANCHES]
    for i, (name, meta, size, pct, col) in enumerate(rows):
        y = ry + 78 + i * 62
        hover = i == 1
        d.rect(f, rx + 16, y, rw - 32, 54, fill="#101C22" if hover else INSET,
               stroke="#23504A" if hover else "#151F29", r=12, name="child-row")
        d.rect(f, rx + 16, y, 3, 54 if hover else 34, fill=col, r=2, name="child-mark")
        d.text(f, name, rx + 32, y + 10, size=12, weight=600, color=TEXT)
        d.text(f, f"{meta} · {pct}%", rx + 32, y + 30, size=10, weight=500, color=FAINT)
        d.text(f, size, rx + rw - 92, y + 10, size=11.5, weight=600, color=TEXT, align="right", width=68)
        d.rect(f, rx + rw - 92, y + 32, 68, 3, fill="#18232E", r=2, name="mini-track")
        d.rect(f, rx + rw - 92, y + 32, 68 * min(pct / 45, 1), 3, fill=col, r=2, name="mini-fill")

    d.rect(f, rx + 24, ry + 496, 152, 36, fill=CARD2, stroke=BORDER2, r=10, name="finder")
    d.text(f, "Show in Finder", rx + 42, ry + 507, size=11, weight=600, color=TEXT)
    d.rect(f, rx + 188, ry + 496, 36, 36, fill=CARD2, stroke=BORDER2, r=10, name="copy")
    d.text(f, "⧉", rx + 200, ry + 504, size=13, weight=500, color=MUTED)
    d.text(f, "Click a branch to drill in.", rx + 24, ry + 552, size=10, weight=500, color=FAINT)


def screen_largest(d, f):
    chrome(d, f, "largest", "Largest items", "MacBook HD · 370.5 GB")

    d.rect(f, 100, 104, 256, 32, fill=INSET, stroke=BORDER, r=10, name="seg")
    d.rect(f, 102, 106, 122, 28, fill="#16232B", stroke="#25454A", r=8, name="seg-on")
    d.text(f, "Files", 148, 113, size=11, weight=600, color=MINT)
    d.text(f, "Folders and packages", 240, 113, size=11, weight=500, color=FAINT)
    d.rect(f, 1292, 104, 120, 32, fill=CARD2, stroke=BORDER2, r=10, name="topn")
    d.text(f, "Top 50", 1308, 113, size=11, weight=600, color=TEXT)
    d.text(f, "⌄", 1390, 112, size=12, weight=500, color=FAINT)

    chips = [("All 23", MINT, True), ("Video & Media 7", CORAL, False),
             ("Apps & Containers 1", MINT, False), ("Development 7", AMBER, False),
             ("Archives 2", STEEL, False), ("Caches 3", VIOLET_2, False)]
    x = 100
    for label, col, on in chips:
        w = len(label) * 6.2 + (34 if not on else 22)
        d.rect(f, x, 150, w, 28, fill="#0F2020" if on else CARD2,
               stroke="#265A54" if on else BORDER, r=14, name="chip")
        if not on:
            d.circle(f, x + 12, 164, 7, fill=col, name="chip-dot")
        d.text(f, label, x + (12 if on else 22), 157, size=10.5,
               weight=600 if on else 500, color=MINT if on else MUTED)
        x += w + 8
    d.rect(f, 1152, 150, 260, 30, fill=INSET, stroke=BORDER, r=10, name="search")
    icon_search(d, f, 1162, 158, FAINT)
    d.text(f, "Filter by name or path", 1184, 158, size=10.5, weight=500, color=FAINT)

    ix, iy, iw, ih = 100, 196, 1312, 184
    d.rect(f, ix, iy, iw, ih, fills=[{"type": "linearGradient", "stops": ["#0E1721", "#0A1119"]}],
           stroke="#1B2733", r=18, name="impact")
    d.text(f, "Impact of the top 6", ix + 28, iy + 22, size=14, weight=600, color=TEXT)
    d.text(f, "These items take 48.6% of used space on MacBook HD", ix + 28, iy + 44,
           size=10.5, weight=500, color=FAINT)
    d.text(f, "179.9 GB", ix + iw - 148, iy + 22, size=15, weight=700, color=CORAL,
           align="right", width=120)

    base, max_h = iy + 158, 70
    for i, (name, path, size, share, cat, col, flag) in enumerate(LARGEST):
        bx = ix + 28 + i * 214
        h = max(max_h * (share / 0.29), 14)
        d.text(f, size, bx, base - h - 18, size=10, weight=600, color=MUTED)
        d.rect(f, bx, base - h, 168, h, fill=col, r=[8, 8, 0, 0], name="imp-bar", opacity=0.9)
        d.rect(f, bx, base - h, 168, min(h, 14), fill="#FFFFFF", r=[8, 8, 0, 0], opacity=0.10, name="imp-gloss")
        d.text(f, name[:26], bx, base + 8, size=10, weight=600, color=TEXT, width=168)
    d.line(f, ix + 28, base, ix + iw - 28, base, color="#1C2733", w=1)

    tx, ty, tw = 100, 396, 1312
    d.rect(f, tx, ty, tw, 440, fill=CARD, stroke=BORDER, r=18, name="table")
    heads = [("", 132), ("Name and path", 150), ("Category", 890), ("Modified", 1090),
             ("Size", 1180), ("Actions", 1250)]
    for label, hx in heads:
        d.text(f, label, tx + hx, ty + 18, size=9.5, weight=600, color=FAINT, ls="6%", upper=True)
    d.line(f, tx + 20, ty + 42, tx + tw - 20, ty + 42, color="#151F29", w=1)

    for i, (name, path, size, share, cat, col, flag) in enumerate(LARGEST[:5]):
        y = ty + 54 + i * 76
        if i == 1:
            d.rect(f, tx + 12, y - 4, tw - 24, 70, fill="#0E1A20", stroke="#1D403C", r=12, name="row-hover")
        d.rect(f, tx + 32, y + 22, 16, 16, fill="none", stroke=BORDER2, r=4.5, name="cb")
        d.text(f, name, tx + 132, y + 12, size=12.5, weight=600, color=TEXT)
        d.text(f, path, tx + 132, y + 34, size=10, weight=400, color=FAINT, width=700, truncate=True)
        d.circle(f, tx + 896, y + 23, 7, fill=col, name="cat-dot")
        d.text(f, cat, tx + 908, y + 16, size=10.5, weight=500, color=MUTED)
        d.text(f, "Nov 20, 2026", tx + 1090, y + 16, size=10.5, weight=500, color=MUTED)
        d.text(f, size, tx + 1180, y + 12, size=12, weight=600, color=TEXT, align="right", width=58)
        d.rect(f, tx + 1180, y + 34, 58, 3, fill="#18232E", r=2, name="row-track")
        d.rect(f, tx + 1180, y + 34, 58 * (share / 0.29), 3, fill=col, r=2, name="row-fill")
        d.text(f, "⤢", tx + 1248, y + 12, size=13, weight=500, color=FAINT)
        d.text(f, "⋮", tx + 1290, y + 10, size=14, weight=500, color=FAINT)
        if i < 4:
            d.line(f, tx + 24, y + 70, tx + tw - 24, y + 70, color="#111A23", w=1)

    bx, by, bw, bh = 470, 846, 500, 50
    d.rect(f, bx, by, bw, bh, fill="#0B141C", stroke="#2A4A48", r=16,
           shadow=(30, 14, "#00000088"), name="selbar")
    d.rect(f, bx + 16, by + 14, 24, 24, fill=MINT, r=7, name="sel-count")
    d.text(f, "2", bx + 22, by + 17, size=12, weight=700, color="#04211F")
    d.text(f, "2 selected · 80.4 GB", bx + 52, by + 16, size=11.5, weight=600, color=TEXT)
    d.text(f, "Clear", bx + 208, by + 18, size=11, weight=500, color=FAINT)
    d.rect(f, bx + 268, by + 7, 216, 36, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
           r=10, name="sel-cta")
    d.text(f, "Move to Trash", bx + 300, by + 18, size=11.5, weight=600, color="#04211F")
    d.text(f, "→", bx + 444, by + 18, size=12, weight=600, color="#04211F")


def screen_cleanup(d, f):
    chrome(d, f, "disks", "Safe cleanup review", "76 GB safe · 9 items")

    d.text(f, "Nothing is moved until you confirm.", 100, 112, size=12, weight=500, color=MUTED)
    d.rect(f, 100, 140, 878, 30, fill="#0D1A1A", stroke="#1B3B37", r=10, name="banner")
    d.text(f, "All items start unselected. Every path is listed before anything moves to the Trash.",
           118, 147, size=10.5, weight=500, color=MINT)

    groups = [
        ("Xcode DerivedData", "38.6 GB", 3, "low", [
            ("~/Library/Developer/Xcode/DerivedData/Nebyte-abc123", "24.1 GB", True),
            ("~/Library/Developer/Xcode/DerivedData/CoreEngine-def456", "14.5 GB", True),
            ("~/Library/Developer/Xcode/DerivedData/Old-99aa11", "0.0 GB", False),
        ]),
        ("Homebrew downloads", "19.4 GB", 2, "low", [
            ("~/Library/Caches/Homebrew/downloads", "19.4 GB", True),
        ]),
        ("Xcode device support", "18 GB", 2, "medium", [
            ("~/Library/Developer/Xcode/iOS DeviceSupport/18.2", "9.2 GB", False),
            ("~/Library/Developer/Xcode/iOS DeviceSupport/17.5", "8.8 GB", False),
        ]),
    ]

    y = 186
    for name, size, count, risk, items in groups:
        gh = 74 + len(items) * 40 + 12
        d.rect(f, 100, y, 878, gh, fill=CARD, stroke=BORDER, r=18, name="group")
        d.circle(f, 128, y + 34, 30, fill="#101B22", stroke="#1D3A3A", sw=1, name="g-icon")
        d.text(f, "◇" if risk == "low" else "◈", 121, y + 25, size=14, weight=500,
               color=MINT if risk == "low" else AMBER)
        d.text(f, name, 158, y + 20, size=14, weight=600, color=TEXT)
        badge_col = MINT if risk == "low" else AMBER
        badge_bg = "#0F2320" if risk == "low" else "#241B0E"
        d.rect(f, 158 + len(name) * 8.7, y + 22, 54, 20, fill=badge_bg, stroke=badge_col, r=10, name="risk")
        d.text(f, risk, 158 + len(name) * 8.7 + 12, y + 26, size=9, weight=700, color=badge_col,
               ls="4%", upper=True)
        d.text(f, f"{count} items · {size}", 158, y + 44, size=10.5, weight=500, color=FAINT)
        d.text(f, "⌄", 940, y + 24, size=13, weight=500, color=FAINT)

        for j, (path, psize, checked) in enumerate(items):
            iy = y + 68 + j * 40
            d.line(f, 128, iy - 8, 966, iy - 8, color="#121B24", w=1)
            if checked:
                d.rect(f, 128, iy + 2, 17, 17, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
                       r=5, name="cb")
                d.text(f, "✓", 132, iy + 3, size=10, weight=700, color="#04211F")
            else:
                d.rect(f, 128, iy + 2, 17, 17, fill="none", stroke=BORDER2, r=5, name="cb")
            d.text(f, path, 158, iy + 3, size=10, weight=400, color=MUTED, family="Menlo")
            d.text(f, psize, 892, iy + 3, size=10.5, weight=600, color=TEXT, align="right", width=70)
        y += gh + 14

    sx, sy, sw, sh = 1004, 186, 408, 320
    d.rect(f, sx, sy, sw, sh, fills=[{"type": "linearGradient", "stops": ["#0E2A28", "#0A1219"]}],
           stroke="#1C4F49", r=20, name="summary")
    d.label(f, "Selected for review", sx + 26, sy + 24, color=MINT)
    d.text(f, "58.0 GB", sx + 26, sy + 44, size=38, weight=700, color=TEXT, ls="-2%")
    d.text(f, "3 of 9 items · 2 groups", sx + 26, sy + 92, size=11, weight=500, color=MUTED)

    parts = [("Low risk", "38.6 GB", MINT), ("Medium risk", "18 GB", AMBER)]
    for i, (k, v, col) in enumerate(parts):
        yy = sy + 122 + i * 26
        d.circle(f, sx + 30, yy + 7, 7, fill=col, name="risk-dot")
        d.text(f, k, sx + 42, yy, size=10.5, weight=500, color=MUTED)
        d.text(f, v, sx + 200, yy, size=10.5, weight=600, color=TEXT, align="right", width=60)

    d.rect(f, sx + 26, sy + 178, sw - 52, 10, fill="#14312E", r=5, name="sum-track")
    d.rect(f, sx + 26, sy + 178, (sw - 52) * 0.67, 10, fill=MINT, r=5, name="sum-fill")
    d.rect(f, sx + 26 + (sw - 52) * 0.67, sy + 178, (sw - 52) * 0.31, 10, fill=AMBER, r=5, name="sum-fill2")

    d.rect(f, sx + 26, sy + 208, sw - 52, 46, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
           r=12, shadow=(24, 8, "#0E4B4744"), name="cta")
    d.text(f, "Review and move to Trash", sx + 58, sy + 221, size=12, weight=600, color="#04211F")
    d.text(f, "→", sx + 330, sy + 221, size=13, weight=600, color="#04211F")
    d.text(f, "Nothing is permanently deleted. Nebyte never empties the Trash.",
           sx + 26, sy + 272, size=9.5, weight=500, color=FAINT)

    d.rect(f, 100, 748, 878, 68, fill=INSET, stroke="#141D27", r=14, name="note")
    d.text(f, "What happens when you confirm", 124, 764, size=10.5, weight=600, color=TEXT)
    d.text(f, "Items move to the Trash, so macOS keeps them recoverable with Put Back. "
             "Nebyte re-checks each file before moving it and skips anything that changed.",
           124, 784, size=10, weight=500, color=FAINT, width=820)

    nx, ny, nw = 1004, 522, 408
    d.rect(f, nx, ny, nw, 200, fill=CARD, stroke=BORDER, r=18, name="never")
    d.text(f, "Never proposed", nx + 24, ny + 20, size=13, weight=600, color=TEXT)
    rows = ["Personal documents", "Docker.raw and VM disks", "Disk images", "Time Machine backups"]
    for i, s in enumerate(rows):
        yy = ny + 56 + i * 32
        d.circle(f, nx + 30, yy + 7, 14, fill="#101B22", stroke="#22303D", sw=1, name="n-icon")
        d.text(f, "✕", nx + 25, yy + 1, size=9, weight=700, color=FAINT)
        d.text(f, s, nx + 52, yy, size=11, weight=500, color=MUTED)
    d.text(f, "Nebyte only proposes recreatable caches and build output.",
           nx + 24, ny + 176, size=9.5, weight=500, color=FAINT)


def screen_system(d, f, theme="dark"):
    d.rect(f, 0, 0, W, H, fill=BG, name="bg")
    d.aurora(f, W, H)
    d.text(f, "Nebyte Aurora", 100, 40, size=32, weight=700, color=TEXT, ls="-2%")
    subtitle = ("A calmer, darker instrument panel for storage." if theme == "dark"
                else "The same system on paper: warm neutrals, deep teal, no glare.")
    parity = ("Dark first · light parity" if theme == "dark" else "Light theme · dark parity")
    d.text(f, subtitle, 100, 82, size=13, weight=500, color=MUTED)
    d.rect(f, 100, 112, 168, 30, fill="#0F2020", stroke="#265A54", r=15, name="tag")
    d.text(f, "Proposal · v1", 118, 119, size=10, weight=700, color=MINT, ls="6%", upper=True)
    d.rect(f, 280, 112, 210, 30, fill=CARD2, stroke=BORDER, r=15, name="tag2")
    d.text(f, parity, 296, 119, size=10, weight=600, color=MUTED)

    x0 = 100
    d.text(f, "Surfaces", x0, 172, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    swatches = [("bg", BG), ("rail", RAIL), ("card", CARD), ("inset", INSET), ("border", BORDER)]
    for i, (n, c) in enumerate(swatches):
        d.rect(f, x0 + i * 74, 194, 62, 62, fill=c, stroke="#232F3C", r=12, name="sw")
        d.text(f, n, x0 + i * 74, 262, size=9, weight=600, color=MUTED)
        d.text(f, cmap(c), x0 + i * 74, 274, size=7, weight=500, color=FAINT, family="Menlo")

    d.text(f, "Accents", x0 + 400, 172, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    acc = [("mint", MINT), ("violet", VIOLET), ("amber", AMBER), ("coral", CORAL)]
    for i, (n, c) in enumerate(acc):
        d.rect(f, x0 + 400 + i * 74, 194, 62, 62, fill=c, r=12, name="sw")
        d.text(f, n, x0 + 400 + i * 74, 262, size=9, weight=600, color=MUTED)
        d.text(f, cmap(c), x0 + 400 + i * 74, 274, size=7, weight=500, color=FAINT, family="Menlo")

    d.text(f, "Data palette", x0 + 720, 172, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    for i, c in enumerate([CORAL, MINT, AMBER, STEEL, VIOLET_2, BLUE]):
        d.rect(f, x0 + 720 + i * 46, 194, 38, 38, fill=c, r=10, name="sw")
        d.text(f, cmap(c), x0 + 720 + i * 46, 236, size=7.5, weight=500, color=FAINT, family="Menlo")

    ty = 312
    d.rect(f, 100, ty, 604, 252, fill=CARD, stroke=BORDER, r=18, name="type-card")
    d.text(f, "Type · Inter", 128, ty + 20, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    samples = [
        ("Display · 40/44 · -3%", "742.8 GB", 30, 700, TEXT, None),
        ("Headline · 24/30 · -1%", "Disk overview", 22, 700, TEXT, None),
        ("Title · 15/22", "Share of used space", 15, 600, TEXT, None),
        ("Body · 12/18", "Recreatable caches and build output only.", 12, 400, MUTED, None),
        ("Label · 10/14 · +8%", "Safe to clean", 9, 700, MINT, "8%"),
    ]
    yy = ty + 48
    for meta, sample, size, weight, col, ls in samples:
        d.text(f, meta, 128, yy + 2, size=8.5, weight=500, color=FAINT)
        d.text(f, sample, 330, yy - 2, size=size, weight=weight, color=col,
               upper=bool(ls), ls=ls)
        yy += 38

    cx0 = 724
    d.rect(f, cx0, ty, 588, 252, fill=CARD, stroke=BORDER, r=18, name="comp-card")
    d.text(f, "Components", cx0 + 28, ty + 20, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    d.button(f, cx0 + 28, ty + 44, 132, 36, "Scan disk", icon="◎")
    d.button(f, cx0 + 176, ty + 44, 116, 36, "Cancel", primary=False)
    d.rect(f, cx0 + 308, ty + 44, 108, 36, fill="none", stroke=BORDER2, r=10, name="ghost")
    d.text(f, "Ghost", cx0 + 340, ty + 53, size=11.5, weight=500, color=MUTED)
    d.rect(f, cx0 + 432, ty + 44, 116, 36, fill="#241016", stroke="#5A2530", r=10, name="danger")
    d.text(f, "Move to Trash", cx0 + 444, ty + 53, size=10.5, weight=600, color=CORAL)

    d.rect(f, cx0 + 28, ty + 100, 260, 34, fill=INSET, stroke=BORDER, r=10, name="field")
    d.text(f, "Filter by name or path", cx0 + 44, ty + 109, size=10.5, weight=500, color=FAINT)

    d.rect(f, cx0 + 306, ty + 100, 92, 30, fill="#0F2020", stroke="#265A54", r=15, name="chip-on")
    d.text(f, "All 23", cx0 + 328, ty + 107, size=10, weight=600, color=MINT)
    d.rect(f, cx0 + 408, ty + 100, 150, 30, fill=CARD2, stroke=BORDER, r=15, name="chip")
    d.circle(f, cx0 + 424, ty + 115, 7, fill=CORAL)
    d.text(f, "Video & Media 7", cx0 + 434, ty + 107, size=10, weight=500, color=MUTED)

    d.rect(f, cx0 + 28, ty + 156, 40, 22, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
           r=11, name="toggle")
    d.circle(f, cx0 + 57, ty + 167, 16, fill="#04211F", name="knob")
    d.text(f, "Dark first, light parity" if theme == "dark" else "Light theme, dark parity",
           cx0 + 80, ty + 160, size=10.5, weight=500, color=MUTED)
    d.rect(f, cx0 + 306, ty + 156, 24, 24, fill=MINT, r=7, name="cb")
    d.text(f, "✓", cx0 + 312, ty + 159, size=12, weight=700, color="#04211F")
    d.text(f, "Selected state", cx0 + 340, ty + 160, size=10.5, weight=500, color=MUTED)

    ry2 = 588
    d.rect(f, 100, ry2, 396, 180, fill=CARD, stroke=BORDER, r=18, name="radius")
    d.text(f, "Radius scale", 128, ry2 + 20, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    for i, (n, r) in enumerate([("sm · 6", 6), ("md · 10", 10), ("lg · 18", 18), ("full", 999)]):
        d.rect(f, 128 + i * 88, ry2 + 52, 64, 64, fill="#101B22", stroke="#2A4A48", r=r, name="r")
        d.text(f, n, 128 + i * 88, ry2 + 126, size=9, weight=500, color=FAINT)
    d.text(f, "Hairline borders · 1px · no heavy shadows", 128, ry2 + 148, size=9.5, weight=500, color=FAINT)

    d.rect(f, 516, ry2, 396, 180, fill=CARD, stroke=BORDER, r=18, name="spacing")
    d.text(f, "Spacing · 4pt grid", 544, ry2 + 20, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    xx = 544
    for n, v in [("4", 4), ("8", 8), ("12", 12), ("16", 16), ("24", 24), ("32", 32)]:
        d.rect(f, xx, ry2 + 56, v * 1.8, 34, fills=[{"type": "linearGradient", "stops": [MINT, "#20B2A6"]}],
               r=3, opacity=0.85, name="sp")
        d.text(f, n, xx, ry2 + 96, size=9, weight=600, color=MUTED)
        xx += v * 1.8 + 18
    d.text(f, "Cards 18 · controls 10-12 · pills full", 544, ry2 + 130, size=9.5, weight=500, color=FAINT)

    d.rect(f, 932, ry2, 380, 180, fill=CARD, stroke=BORDER, r=18, name="motion")
    d.text(f, "Motion", 960, ry2 + 20, size=11, weight=600, color=FAINT, ls="8%", upper=True)
    for i, (k, v) in enumerate([("Micro states", "120 ms · ease-out"), ("Panels & sheets", "260 ms · emphasis"),
                                ("Chart drill-in", "320 ms · spring"), ("Reduced motion", "respect the system")]):
        yy = ry2 + 52 + i * 30
        d.text(f, k, 960, yy, size=10.5, weight=500, color=MUTED)
        d.text(f, v, 1160, yy, size=10.5, weight=600, color=TEXT, align="right", width=124)

    d.rect(f, 100, 788, 1212, 84, fill=INSET, stroke="#141D27", r=16, name="principles")
    d.text(f, "Principles", 128, 804, size=10, weight=700, color=MINT, ls="8%", upper=True)
    ps = ["Numbers before decoration", "One primary action per screen",
          "Colour means category, never risk", "Every chart has a list"]
    for i, s in enumerate(ps):
        d.text(f, "→", 128 + i * 300, 828, size=11, weight=600, color=MINT)
        d.text(f, s, 146 + i * 300, 828, size=10.5, weight=500, color=MUTED)


def screen_firstrun(d, f):
    chrome(d, f, "disks", "Welcome to Nebyte", "First run · no scan yet", cta="Scan disk",
           right_note="")

    d.text(f, "See what is filling your Mac.", 100, 128, size=40, weight=700, color=TEXT, ls="-2%")
    d.text(f, "Nebyte reads file metadata only. Nothing leaves this Mac, and results are discarded when you quit.",
           100, 184, size=13, weight=500, color=MUTED, width=620)

    d.button(f, 100, 224, 176, 46, "Scan MacBook HD", icon="◎")

    d.line(f, 100, 300, 1012, 300, color="#131C26", w=1)
    d.text(f, "WHAT HAPPENS NEXT", 100, 322, size=10, weight=700, color=FAINT, ls="8%", upper=True)

    steps = [("1", "Scan", "Nebyte walks the volume in parallel and groups files by category."),
             ("2", "Explore", "A sunburst and a paginated list answer where the space went."),
             ("3", "Reclaim", "Review every path, then move only recreatable debris to the Trash.")]
    for i, (n, title, body) in enumerate(steps):
        x = 100 + i * 308
        d.rect(f, x, 352, 288, 148, fill=CARD, stroke=BORDER, r=18, name="step")
        d.circle(f, x + 28, 384, 26, fill="#0F2020", stroke="#265A54", sw=1, name="step-n")
        d.text(f, n, x + 23, 374, size=11, weight=700, color=MINT)
        d.text(f, title, x + 28, 410, size=14, weight=600, color=TEXT)
        d.text(f, body, x + 28, 436, size=10.5, weight=500, color=MUTED, width=236)

    # single-folder card
    d.rect(f, 1028, 128, 384, 190, fill=CARD, stroke=BORDER, r=18, name="folder-card")
    d.rect(f, 1052, 148, 40, 40, fill="#0F2020", stroke="#265A54", r=12, name="fc-icon")
    d.text(f, "▤", 1063, 156, size=14, weight=500, color=MINT)
    d.text(f, "Scan a single folder", 1104, 150, size=12.5, weight=600, color=TEXT)
    d.text(f, "Point Nebyte at one folder — a project, Downloads, an external "
             "archive — instead of a whole disk.",
           1104, 170, size=10, weight=500, color=FAINT, width=284)
    d.rect(f, 1052, 238, 336, 40, fill=CARD2, stroke=BORDER2, r=10, name="fc-button")
    d.text(f, "Choose a folder", 1188, 250, size=11.5, weight=600, color=TEXT)

    # privacy card
    d.rect(f, 1028, 336, 384, 220, fill=CARD, stroke=BORDER, r=18, name="privacy")
    d.text(f, "Private by design", 1052, 356, size=13, weight=600, color=TEXT)
    rows = ["No network calls, no telemetry", "No database: results live in memory",
            "Full Disk Access is optional", "Trash only, never a permanent delete"]
    for i, row in enumerate(rows):
        yy = 392 + i * 34
        d.circle(f, 1058, yy + 7, 14, fill="#0F2020", stroke="#265A54", sw=1, name="p-icon")
        d.text(f, "✓", 1053, yy + 1, size=9, weight=700, color=MINT)
        d.text(f, row, 1080, yy, size=10.5, weight=500, color=MUTED)

    d.rect(f, 100, 748, 878, 70, fill=INSET, stroke="#141D27", r=14, name="never-strip")
    d.text(f, "What Nebyte never proposes", 124, 764, size=10.5, weight=600, color=TEXT)
    d.text(f, "Personal documents, Docker.raw, virtual-machine disks, disk images and backups. "
             "Cleanup only offers recreatable caches and build output.",
           124, 784, size=10, weight=500, color=FAINT, width=820)

    # volumes quick list
    d.text(f, "DETECTED VOLUMES", 100, 528, size=10, weight=700, color=FAINT, ls="8%", upper=True)
    for i, (name, kind, used, total, ratio, col, on) in enumerate(VOLUMES):
        y = 556 + i * 54
        d.rect(f, 100, y, 600, 46, fill=CARD, stroke=BORDER, r=14, name="vol-row")
        d.circle(f, 126, y + 23, 26, fill="#101B22", stroke="#22303D", sw=1, name="v-icon")
        d.text(f, "▤", 116, y + 14, size=11, weight=500, color=MINT if on else FAINT)
        d.text(f, name, 152, y + 8, size=11.5, weight=600, color=TEXT)
        d.text(f, kind, 152, y + 25, size=9, weight=500, color=FAINT)
        d.text(f, f"{used} {total}", 420, y + 8, size=10.5, weight=500, color=MUTED)
        d.rect(f, 420, y + 26, 150, 4, fill="#16202B", r=2, name="v-track")
        d.rect(f, 420, y + 26, 150 * ratio, 4, fill=MINT if on else "#3C4A5A", r=2, name="v-fill")
        d.rect(f, 590, y + 12, 90, 22, fill="#0F2020" if on else CARD2,
               stroke="#265A54" if on else BORDER2, r=11, name="v-scan")
        d.text(f, "Scan", 620, y + 16, size=9, weight=600, color=MINT if on else MUTED)


def screen_settings(d, f):
    chrome(d, f, "settings", "Settings", "Nebyte", right_note="")

    d.text(f, "Language, appearance and local data", 100, 108, size=12, weight=500, color=MUTED)
    d.rect(f, 1120, 104, 292, 28, fill=CARD, stroke=BORDER, r=14, name="settings-badge")
    d.circle(f, 1136, 118, 12, fill="none", stroke=MINT, sw=1, name="badge-dot")
    d.text(f, "Works offline · No telemetry", 1148, 112, size=10, weight=500, color=MUTED)

    def section(x, y, w, h, title, tint=MINT):
        d.rect(f, x, y, w, h, fill=CARD, stroke=BORDER, r=18, name="settings-card")
        d.rect(f, x + 24, y + 22, 36, 36, fill="#0F2020" if tint == MINT else "#241016",
               stroke="#265A54" if tint == MINT else "#5A2530", r=12, name="settings-icon")
        d.text(f, "◇", x + 34, y + 31, size=13, weight=500, color=tint)
        d.text(f, title, x + 72, y + 24, size=14, weight=600, color=TEXT)

    def control(x, y, w, label):
        d.rect(f, x, y, w, 32, fill=INSET, stroke=BORDER, r=10, name="settings-select")
        d.text(f, label, x + 14, y + 8, size=10.5, weight=500, color=TEXT)
        d.text(f, "⌄", x + w - 24, y + 7, size=11, weight=500, color=FAINT)

    # ---------------- appearance
    section(100, 148, 760, 252, "Appearance")
    rows = [
        ("Language", "Applies immediately, including numbers and dates.", "System"),
        ("Theme", "Follow the system or pick one.", "segmented"),
        ("Units", "Labels follow the maths: 1 GB is 1,000,000,000 bytes.", "Automatic"),
    ]
    for i, (label, hint, value) in enumerate(rows):
        y = 206 + i * 62
        d.text(f, label, 124, y, size=11.5, weight=600, color=TEXT)
        d.text(f, hint, 124, y + 17, size=9.5, weight=500, color=FAINT, width=460)
        if value == "segmented":
            d.rect(f, 640, y - 4, 196, 30, fill=INSET, stroke=BORDER, r=10, name="seg")
            d.rect(f, 642, y - 2, 64, 26, fill=CARD2, stroke=BORDER2, r=8, name="seg-on")
            d.text(f, "System", 654, y + 4, size=9.5, weight=600, color=MINT)
            d.text(f, "Light", 722, y + 4, size=9.5, weight=500, color=FAINT)
            d.text(f, "Dark", 774, y + 4, size=9.5, weight=500, color=FAINT)
        else:
            control(660, y - 4, 176, value)
        if i < 2:
            d.line(f, 124, y + 44, 836, y + 44, color="#131C26", w=1)

    # ---------------- privacy
    section(100, 416, 760, 330, "Privacy")
    d.text(f, "Nebyte scans without administrator rights. Full Disk Access only widens the folders macOS lets it read.",
           172, 464, size=9, weight=500, color=FAINT, width=560)

    d.text(f, "Exclusions", 124, 494, size=11.5, weight=600, color=TEXT)
    d.text(f, "These folders are skipped by every scan.", 124, 511, size=9.5, weight=500, color=FAINT)
    d.rect(f, 668, 488, 168, 32, fill=CARD2, stroke=BORDER2, r=10, name="add-folder")
    d.text(f, "Add folder", 700, 497, size=10.5, weight=600, color=TEXT)
    d.rect(f, 124, 532, 712, 38, fill="none", stroke=BORDER2, sw=1, r=10,
           dashes=[6, 6], name="empty-exclusions")
    d.text(f, "No exclusions yet", 140, 544, size=10, weight=500, color=FAINT)

    d.rect(f, 124, 584, 712, 54, fill="#0F1A22", stroke=BORDER, r=12, name="toggle-row")
    d.text(f, "Redact paths in the log", 140, 596, size=11, weight=600, color=TEXT)
    d.text(f, "Replaces file paths with an irreversible hash.", 140, 612, size=9, weight=500, color=FAINT)
    d.rect(f, 780, 598, 44, 22, fill=MINT, r=11, name="toggle")
    d.circle(f, 812, 609, 16, fill="#04211F", name="toggle-knob")

    d.rect(f, 124, 652, 712, 54, fill="#0F1A22", stroke=BORDER, r=12, name="fda-row")
    d.circle(f, 142, 679, 8, fill=MINT, name="fda-dot")
    d.text(f, "Full Disk Access", 158, 666, size=11, weight=600, color=TEXT)
    d.text(f, "Granted", 158, 682, size=9, weight=500, color=FAINT)
    d.rect(f, 640, 664, 180, 32, fill=CARD2, stroke=BORDER2, r=10, name="fda-button")
    d.text(f, "Open System Settings", 660, 673, size=10, weight=600, color=TEXT)

    # ---------------- operation log
    section(100, 762, 760, 122, "Operation log")
    d.rect(f, 724, 776, 112, 30, fill=CARD2, stroke=BORDER2, r=10, name="clear-log")
    d.text(f, "Clear log", 752, 785, size=10, weight=600, color=MUTED)
    cols = [("TIME", 124), ("ACTION", 230), ("PATH", 344), ("SIZE", 612), ("RESULT", 700)]
    d.rect(f, 124, 816, 712, 24, fill="#0F1A22", r=8, name="log-head")
    for label, x in cols:
        d.text(f, label, x, 822, size=8, weight=700, color=FAINT, ls="8%", upper=True)
    d.text(f, "22:41", 124, 852, size=9.5, weight=500, color=MUTED, family="Menlo")
    d.text(f, "Trash", 230, 852, size=9.5, weight=500, color=TEXT)
    d.text(f, "~/Library/Caches/Homebrew", 344, 852, size=9.5, weight=500, color=FAINT, family="Menlo")
    d.text(f, "19.4 GB", 612, 852, size=9.5, weight=500, color=TEXT, family="Menlo")
    d.text(f, "moved", 700, 852, size=9.5, weight=500, color=MINT)

    # ---------------- about
    section(884, 148, 528, 252, "About")
    about = [("Nebyte", "Version 0.1.0"), ("Scan permissions", "MacBook Pro · macOS")]
    for i, (k, v) in enumerate(about):
        y = 216 + i * 34
        d.text(f, k, 908, y, size=10, weight=500, color=MUTED)
        d.text(f, v, 1180, y, size=10, weight=500, color=TEXT, align="right", width=208, family="Menlo")
        d.line(f, 908, y + 22, 1388, y + 22, color="#131C26", w=1)
    d.text(f, "Fonts and icons", 908, 300, size=10.5, weight=600, color=TEXT)
    d.text(f, "Plus Jakarta Sans, Instrument Sans and Source Code Pro are licensed under the SIL Open Font License. "
             "Material Symbols is Apache 2.0.",
           908, 318, size=9, weight=500, color=FAINT, width=470)
    for i, label in enumerate(["Works offline", "No telemetry", "Trash only"]):
        x = 908 + i * 128
        d.rect(f, x, 360, 118, 24, fill=CARD2, stroke=BORDER, r=12, name="about-chip")
        d.text(f, "✓", x + 10, 366, size=9, weight=700, color=MINT)
        d.text(f, label, x + 24, 366, size=8.5, weight=500, color=MUTED)

    # ---------------- local data
    section(884, 416, 528, 190, "Local data", tint=CORAL)
    d.text(f, "Clear local data", 908, 486, size=11.5, weight=600, color=TEXT)
    d.text(f, "Deletes settings and the operation log. Scan results only live in memory.",
           908, 504, size=9.5, weight=500, color=FAINT, width=460)
    d.rect(f, 908, 540, 168, 36, fill="none", stroke="#5A2530", r=10, name="danger-button")
    d.text(f, "Clear local data", 928, 551, size=10.5, weight=600, color=CORAL)
