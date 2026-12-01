# Nebyte Aurora — UI redesign proposal

Six mockups for a modernised Nebyte UI, drawn with FigCraft through its control
channel. Each frame is 1440×900 at 2x (2880×1800 PNG).

| File | Screen | What it shows |
| --- | --- | --- |
| `01-overview.png` | Disk overview | Volume switcher, hero with ring gauge, category bar with legend, safe-to-clean card |
| `02-map.png` | Interactive file map | Two-ring sunburst with hierarchy, hover tooltip, breadcrumb chips, child list as cards |
| `03-largest.png` | Largest items | Impact chart, filter chips, restyled table, floating selection bar |
| `04-cleanup.png` | Safe cleanup review | Grouped rules with risk badges, sticky summary, "never proposed" card |
| `05-system.png` | Design system | Tokens, type ramp, components, radius/spacing, motion |
| `06-firstrun.png` | First run | Value proposition, single-folder card, three steps, privacy card, volume list |
| `07-settings.png` | Settings | Section cards, segmented theme, toggle, exclusions, log, about, local data |
| `00-compare.png` | Dark vs light | The same overview side by side |
| `icon-source.png` | App icon | 1024×1024 source built by `icon.py` (also in `src-tauri/icons`) |
| `light/*.png` | All six screens | The light variant, pixel-aligned with the dark build |

## Direction

**Dark first, light parity.** An instrument panel, not an admin dashboard: deep
near-black surfaces, one mint accent with a violet secondary, hairline borders
instead of heavy shadows, and numbers as the loudest element on every screen.

- Contrast comes from elevation layers (`#070A0F` → `#0D141C` → `#101822`) and
  1px borders, not from shadows.
- One primary action per screen, always mint, always with an arrow.
- Colour always means a storage category, never a risk level; risk uses badges.
- Tabular numerals for every size, aligned on the decimal.
- Motion: 120 ms for micro states, 260 ms for panels, 320 ms for chart drill-in,
  all disabled under `prefers-reduced-motion`.

## Tokens

| Token | Value | Notes |
| --- | --- | --- |
| `bg` | `#070A0F` | window background |
| `rail` | `#090D13` | 72 px icon rail |
| `card` | `#0D141C` | panels |
| `inset` | `#0A1017` | wells, search fields |
| `border` | `#19222E` | hairline |
| `text` | `#E9EEF5` | primary text |
| `muted` | `#93A1B5` | secondary text |
| `faint` | `#5F6D80` | labels, metadata |
| `mint` | `#2DD4BF` | primary accent, safe actions |
| `violet` | `#8B7CF6` | secondary accent, brand gradient |
| `amber` | `#F5B451` | development / medium risk |
| `coral` | `#FB7185` | video & media, destructive hints |

Data palette (six categories, checked for adjacent-hue separation on dark):
`#FB7185` `#2DD4BF` `#F5B451` `#7C8CA1` `#A78BFA` `#8B9CF7`.

Type: **Inter** (display 40/44 −3%, headline 24/30 −1%, title 15/22, body 12/18,
label 10/14 +8% uppercase, mono 10 for paths). The app currently ships Plus
Jakarta Sans and Instrument Sans; Inter is used here because the mockups need a
tight, neutral grotesk. Either bundle Inter, or keep Jakarta for display and use
Instrument Sans for UI text with slightly tighter tracking than today.

## Light theme

The light build reuses the exact same layout: `build_light.py` sets a
dark→light colour map (`lightmap.py`) and the drawing DSL translates every
fill, stroke, gradient stop and text colour on the way out. That keeps the two
variants pixel-aligned, so a design review can flip between them.

It is not an inversion. The choices that make it work:

- **Warm paper instead of white.** `bg #F4F6F2`, cards pure white, borders
  `#E3E8E1`: white cards on white would lose their edges.
- **Deeper teal.** The mint `#2DD4BF` fails AA as text on white, so the light
  theme uses `#0F766E` for accents and fills, with **white** ink on buttons
  (`#0F766E` + `#FFFFFF` ≈ 4.8:1). The dark theme keeps dark ink on mint.
- **Borders replace shadows.** Elevation is `#F4F6F2 → #FFFFFF → #EFF3EE`, and
  the only shadows left are on floating layers (tooltip, selection bar) at
  ~10% opacity.
- **Aurora at 42%.** The radial washes are scaled down (`AURORA_SCALE = 0.42`)
  so the background stays paper-like instead of tinted.
- **Category colours darkened for contrast.** Coral `#E11D48`, violet
  `#7C3AED`, amber `#D97706`, slate `#64748B`, and Documents moves to sky
  `#0EA5E9` because periwinkle and violet were too close at light values.

Regenerate the light set:

```sh
PORT=7983 python3 mockups/aurora/build_light.py
```

## Mapping to the code

| Mockup area | Current code |
| --- | --- |
| Rail, window chrome | `src/components/NavRail.tsx`, `AppShell.tsx` |
| Header, scan CTA | `src/components/TopBar.tsx` |
| Overview hero, gauge, category bar | `src/views/OverviewView.tsx`, `CategoryStrip.tsx`, `CategoryTreemap.tsx`, `UsageBar.tsx` |
| Sunburst, legend, child list | `src/views/MapView.tsx`, `Sunburst.tsx` |
| Impact chart, table | `src/views/LargestView.tsx`, `ImpactBars.tsx`, `ItemTable.tsx` |
| Cleanup groups, summary | `src/views/CleanupView.tsx`, `ConfirmDialog.tsx`, `TrashDialog.tsx` |
| Tokens | `src/index.css` (`:root` / `.dark`), `tailwind.config.js`, `src/lib/colors.ts` |

Because every screen already reads semantic CSS variables, the visual change is
mostly `index.css` + `tailwind.config.js` plus a handful of components; the
layout changes below are the real work.

## Suggested order

1. **Tokens & type** (1 day): palette (dark and light), radius 18/10, Inter or
   Jakarta retune, hairline borders, remove card shadows.
2. **Chrome** (1 day): 72 px rail, header with context pill and single CTA, scan
   progress as a ring inside the button.
3. **Overview** (2 days): volume switcher, hero + gauge, category bar, drop the
   duplicate treemap, scan details as chips.
4. **Map** (2 days): two-ring sunburst with per-child gaps, hover tooltip,
   breadcrumb chips, child list as cards.
5. **Largest** (2 days): toolbar chips, impact chart, table restyle, floating
   selection bar.
6. **Cleanup** (2 days): grouped cards, risk badges, sticky summary, footer note.
7. **First run** (1 day): value proposition, drop zone, steps, privacy card.

## Regenerating the mockups

```sh
# FigCraft exposes a loopback control channel (docs/control-protocol.md)
FIGCRAFT_CONTROL_DIR="$PWD/.figcraft-control" \
FIGCRAFT_CONTROL_TOKEN="0123456789abcdef0123456789abcdef" \
"/Applications/FigCraft.app/Contents/MacOS/FigCraft" \
  --control 7982 --automation-read-root "$PWD" --automation-write-root "$PWD"

PORT=7982 python3 mockups/aurora/build.py
```

`figbase.py` is the drawing DSL (frames, rects, arcs, gradients, text, shadows),
`screens.py` and `morescreens.py` hold the seven screens, `build.py` renders
them, and `icon.py` builds the app icon with the same DSL. Every screen is
rendered twice: the default build for dark, `build_light.py` for light.
