#!/usr/bin/env python3
"""Dark-to-light colour map for the Nebyte Aurora mockups.

The layout code is shared; only colours change, so the light build stays
pixel-for-pixel aligned with the dark one and the two can be compared directly.
"""

LIGHT_MAP = {
    # surfaces
    "#070A0F": "#F4F6F2",   # bg
    "#090D13": "#FFFFFF",   # rail
    "#0D141C": "#FFFFFF",   # card
    "#101822": "#EFF3EE",   # card2
    "#0A1017": "#F7F9F5",   # inset
    "#19222E": "#E3E8E1",   # border
    "#26333F": "#CBD3CA",   # border2

    # text
    "#E9EEF5": "#0F1A22",
    "#93A1B5": "#57636F",
    "#5F6D80": "#6B7885",

    # accents
    "#2DD4BF": "#0F766E",
    "#20B2A6": "#0E6B64",
    "#04211F": "#FFFFFF",
    "#8B7CF6": "#7C3AED",
    "#8B9CF7": "#0EA5E9",
    "#A78BFA": "#7C3AED",
    "#FB7185": "#E11D48",
    "#F5B451": "#D97706",
    "#6EE7B7": "#059669",
    "#F9A8D4": "#DB2777",
    "#7C8CA1": "#64748B",
    "#1E6F68": "#0B7A70",
    "#1B4B8F": "#BFDBFE",

    # dark tints, now light washes
    "#0A1119": "#F3F6F1",
    "#0E1721": "#FFFFFF",
    "#0A1219": "#FFFFFF",
    "#0B141C": "#FFFFFF",
    "#0C1620": "#EAF6F3",
    "#0D1A1A": "#E8F6F1",
    "#0E1A20": "#F0FAF7",
    "#0E1B1C": "#EAF7F3",
    "#0E2A28": "#E9F7F2",
    "#0F1A22": "#E9F6F3",
    "#0F1A24": "#FFFFFF",
    "#0F1B24": "#E6EAE5",
    "#0F2020": "#E7F6F2",
    "#0F2320": "#E7F6F2",
    "#101B22": "#EAF1EC",
    "#101C22": "#F0FAF7",
    "#10201F": "#E7F6F2",
    "#111A23": "#EFF2EC",
    "#121A24": "#E9EDE6",
    "#121B24": "#EFF2EC",
    "#121B26": "#EDF1EA",
    "#131C26": "#E9EDE6",
    "#141D27": "#E4E8E1",
    "#141E28": "#E9EDE6",
    "#14312E": "#DDEFE9",
    "#151F29": "#E9EDE6",
    "#15332F": "#DDF0EA",
    "#16202B": "#E8ECE5",
    "#16212C": "#E6EAE5",
    "#16232B": "#E8F5F1",
    "#17222D": "#E9EDE6",
    "#18232E": "#ECF0E9",
    "#182430": "#DDE3DB",

    # borders and outlines
    "#1B2733": "#E3E8E1",
    "#1B3B37": "#9AD9CF",
    "#1B4B45": "#9AD9CF",
    "#1C2733": "#E3E8E1",
    "#1C4F49": "#9AD9CF",
    "#1D3A3A": "#C9E3DC",
    "#1D403C": "#9AD9CF",
    "#1F4A45": "#9AD9CF",
    "#22303D": "#D5DBD3",
    "#223242": "#FFFFFF",
    "#232F3C": "#DDE3DB",
    "#23504A": "#9AD9CF",
    "#241016": "#FDECEF",
    "#241B0E": "#FEF3E1",
    "#25403C": "#9AD9CF",
    "#25454A": "#9AD9CF",
    "#265A54": "#9AD9CF",
    "#2A4A48": "#9AD9CF",

    # misc fills
    "#3B4A5A": "#C9D2CB",
    "#3C4A5A": "#C3CCC4",

    # button glows
    "#0E4B4733": "#0F766E1A",
    "#0E4B4744": "#0F766E22",

    # window chrome stays
    "#FF5F57": "#FF5F57",
    "#FEBC2E": "#FEBC2E",
    "#28C840": "#28C840",
    "#FFFFFF": "#FFFFFF",
}

AURORA_SCALE = 0.42
