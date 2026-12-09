# Style pitches

Seven complete visual styles for *Hidden in the Average*, each a full theme over the same pages,
data and words: its own typography, colors, layout density, chart styling and motion. The
current look stays the default; nothing changes unless a link asks for a style.

**How to view one:** add `?style=<id>` to any app address, for example
`/disparities-map/?style=broadsheet` or `/disparities-map/?view=story&style=instrument`. The
style follows you through the nav, the tour and every link. All seven sit side by side, live,
at **`/disparities-map/styles/`** (the gallery: choose a screen and desktop or phone size). On a
local build, run `npm run build && npx vite preview` and open
`http://localhost:4173/disparities-map/styles/`.

| id | Style | One-line concept |
|---|---|---|
| `broadsheet` | Broadsheet | A Sunday newspaper's data page: high-contrast display serifs, column rules and ink on newsprint. |
| `swiss` | Swiss | International Typographic Style: a strict grid, flush-left grotesque type, black and white with one red. |
| `instrument` | Instrument | A dark clinical instrument panel: monospace readouts, dense bordered modules and a heat-scale map glowing on black. |
| `friendly` | Friendly | Warm and welcoming: rounded type, soft cards, pill buttons and a little bounce. |
| `brutalist` | Brutalist | Raw and loud: heavy black borders, hard offset shadows, giant uppercase grotesque and a highlighter-yellow bar. |
| `glass` | Glass | Soft glass on a dawn-sky gradient: frosted translucent panels, generous rounding and slow, gentle motion. |
| `blueprint` | Blueprint (wildcard) | A surveyor's blueprint: white linework on cyanotype blue, drafting-grid paper and condensed technical lettering. |

## How the styles are built

- **Shared tokens.** Every color, font stack, radius, shadow, easing curve and a motion
  multiplier is a CSS custom property (`--bg`, `--ink`, `--accent`, `--display`, `--num`,
  `--radius-lg`, `--motion`, …). The default values sit in `src/index.css` and, identically,
  in `src/styles/themes.ts`; a test keeps the two in step. Each style overrides the values in
  TypeScript, so the contrast and color-vision checks can test them.
- **Per-style stylesheet.** `src/styles/themes/<id>.css` holds the fonts (self-hosted
  through Fontsource, Latin subset) and the structural rules: layout grid, density, borders,
  chart treatment and motion. Every rule is scoped to `:root[data-style='<id>']`, and Vite
  splits each file into its own chunk, so the default page downloads none of them.
- **Charts follow the style.** Map classes, the difference map, the legend, the scatter dots,
  hatch patterns for missing data, the locator map and the PNG export all read the active
  style's palette (`theme.sequential`, `theme.diverging` and the tokens). Text that names a
  color ("orange for worse, purple for better", "darker = longer") changes with the style.
- **Motion.** CSS durations are `calc(<time> * var(--motion))` and d3 transitions use
  `motion(ms)`, so a style can be brisker (Swiss, Brutalist) or slower (Glass). Every style
  respects `prefers-reduced-motion`.
- **Default unchanged.** All 28 standard screenshots of the default (`npm run screenshot`) are
  pixel-identical to the ones taken before this work began (checked twice after the last change).
  The default's own critique rounds came afterwards and changed it on purpose (region colors,
  phone nav and headline, story cards and circled counties; PROGRESS.md › Part 5). Those fixes
  live in the shared base, so every style has them, and the screenshots below show them.

## Accessibility and color-blind safety (all styles)

Data colors come only from colorblind-safe families (viridis family, ColorBrewer schemes rated
colorblind-safe, or ramps through a neutral built from their ends). `tests/themes.test.ts`
checks every style on every run:

- text tokens reach **4.5 : 1** on the page, on each gradient stop and on panels over them;
  data marks and focus rings reach **3 : 1**;
- the seven map classes get strictly lighter (or darker) in order, and each step stays visible
  (CIEDE2000 ΔE ≥ 5) under normal vision and simulated protanopia, deuteranopia and
  tritanopia (Machado et al. 2009);
- the "worse", "same" and "better" ends of the difference map stay ≥ 15 apart in every vision;
- compare A and B stay ≥ 20 apart in every vision.

Measured values (`npx tsx scripts/style-metrics.ts`):

| Style | Lowest text contrast | Lowest data-mark contrast | Value classes: smallest step (ΔE2000, any vision) | Worse vs same vs better (smallest ΔE) | Compare A vs B (ΔE) |
|---|---:|---:|---:|---:|---:|
| Editorial (current) | 5.76 : 1 | 4.55 : 1 | 7.8 | 26.1 | 38.0 |
| Broadsheet | 6.78 : 1 | 5.54 : 1 | 5.3 | 17.3 | 39.7 |
| Swiss | 5.67 : 1 | 5.67 : 1 | 7.7 | 30.3 | 28.6 |
| Instrument | 6.87 : 1 | 7.31 : 1 | 6.0 | 22.0 | 39.0 |
| Friendly | 5.47 : 1 | 3.61 : 1 | 5.7 | 21.9 | 49.2 |
| Brutalist | 9.40 : 1 | 3.55 : 1 | 7.0 | 35.4 | 54.6 |
| Glass | 6.14 : 1 | 3.70 : 1 | 6.4 | 39.9 | 49.8 |
| Blueprint | 5.93 : 1 | 3.44 : 1 | 5.8 | 23.6 | 42.6 |

The axe-core audit (`npm run a11y -- --styles=all`, results in [A11Y.md](A11Y.md)) runs every
page state in every style at desktop and phone sizes, plus the gallery.

## The pitches

Screenshots are the two most important screens: the **map** (the landing view, with a county
pinned so the side panel shows) and the **story** (scrolled to part 1), at desktop 1440×900
and phone 390×844. They were regenerated after the last fix with
`node scripts/style-shots.mjs --docs --out=docs/styles` and reduced to 256-color PNGs
(`scripts/shrink-png.py`).

For reference, the current default:

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/default-map-desktop.png" width="360" alt="Current default style, map, desktop"> | <img src="styles/default-story-desktop.png" width="360" alt="Current default style, story, desktop"> | <img src="styles/default-map-phone.png" width="150" alt="Current default style, map, phone"> | <img src="styles/default-story-phone.png" width="150" alt="Current default style, story, phone"> |

### 1. Broadsheet (`?style=broadsheet`)

**Concept:** a Sunday newspaper's data page: high-contrast display serifs, column rules and ink on newsprint.

**Suits:** readers who come for the story: newsrooms, op-eds and long-form explainers, print-minded audiences.

**Design:** Playfair Display headlines and figures over Libre Franklin; centered masthead and
letter-spaced capital nav between double rules; a column rule between map and panel; a drop cap and
justified, hyphenated text in the story; square corners, no shadows. Map in ColorBrewer
**Blues**, differences in **BrBG**. Quiet fades, no movement.

- **Strengths:** instantly reads as journalism, which lends authority; column rules organize dense pages; the story page feels like a feature.
- **Weaknesses:** formal, so less inviting for casual exploring; the display serif headlines run long on small phones; the single-hue blue map separates the middle classes least of all the styles (smallest step ΔE 5.3, still above the 5 floor).

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/broadsheet-map-desktop.png" width="360" alt="Broadsheet style, map, desktop"> | <img src="styles/broadsheet-story-desktop.png" width="360" alt="Broadsheet style, story, desktop"> | <img src="styles/broadsheet-map-phone.png" width="150" alt="Broadsheet style, map, phone"> | <img src="styles/broadsheet-story-phone.png" width="150" alt="Broadsheet style, story, phone"> |

### 2. Swiss (`?style=swiss`)

**Concept:** International Typographic Style: a strict grid, flush-left grotesque type, black and white with one red.

**Suits:** design-literate audiences, presentations and reports where clarity and restraint matter most.

**Design:** Inter only, sized and weighted for hierarchy; an asymmetric two-column grid with the
kicker hanging in the left column; huge numerals; underline-only inputs; thick black rules; pure
white page. Map in ColorBrewer **Reds**, differences in **RdBu**. Brisk motion.

- **Strengths:** very clear hierarchy from size and weight alone; huge numerals make the key figures unmissable; nothing decorative competes with the data.
- **Weaknesses:** austere, so it can feel cold for a health topic; red is both the accent and the map's high end, so the accent loses force on map pages, and on measures where high is good (life expectancy) the deepest red marks the *best* places.

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/swiss-map-desktop.png" width="360" alt="Swiss style, map, desktop"> | <img src="styles/swiss-story-desktop.png" width="360" alt="Swiss style, story, desktop"> | <img src="styles/swiss-map-phone.png" width="150" alt="Swiss style, map, phone"> | <img src="styles/swiss-story-phone.png" width="150" alt="Swiss style, story, phone"> |

### 3. Instrument (`?style=instrument`)

**Concept:** a dark clinical instrument panel: monospace readouts, dense bordered modules and a heat-scale map glowing on black.

**Suits:** analysts and public-health staff who scan many counties quickly; dashboards on large monitors; low-light rooms.

**Design:** IBM Plex Mono for figures and labels, Plex Sans Condensed for headlines; a wider
1440px page; tight bordered modules; a faint measurement grid behind charts; "SECTION 01"
labels in the story; cyan accent. Map in **inferno** (dark to bright), differences in PuOr's
ends through a dark neutral. Short, quick motion; panels reveal top-down.

- **Strengths:** the densest layout, with the most data above the fold; monospace figures line up for scanning; high values glow, so hot spots jump out.
- **Weaknesses:** the dark, technical tone can feel alarming to a general audience; monospace body text is slower to read in the story; prints poorly.

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/instrument-map-desktop.png" width="360" alt="Instrument style, map, desktop"> | <img src="styles/instrument-story-desktop.png" width="360" alt="Instrument style, story, desktop"> | <img src="styles/instrument-map-phone.png" width="150" alt="Instrument style, map, phone"> | <img src="styles/instrument-story-phone.png" width="150" alt="Instrument style, story, phone"> |

### 4. Friendly (`?style=friendly`)

**Concept:** warm and welcoming: rounded type, soft cards, pill buttons and a little bounce.

**Suits:** community groups, classrooms, health-promotion campaigns and first-time visitors.

**Design:** Nunito throughout at a larger size; white cards with soft warm shadows on a peach
page; pill nav, buttons and toggles; a highlighter under story headings; rounded bars. Map in
ColorBrewer **YlGnBu**, differences in **PiYG**. A gentle overshoot on entrances.

- **Strengths:** approachable for a sensitive subject; big touch targets and generous spacing on phones; clear, cheerful hierarchy.
- **Weaknesses:** the least dense, so more scrolling to reach the data; playfulness can undercut the gravity of the gaps; the bounce is not for everyone (reduced motion turns it off).

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/friendly-map-desktop.png" width="360" alt="Friendly style, map, desktop"> | <img src="styles/friendly-story-desktop.png" width="360" alt="Friendly style, story, desktop"> | <img src="styles/friendly-map-phone.png" width="150" alt="Friendly style, map, phone"> | <img src="styles/friendly-story-phone.png" width="150" alt="Friendly style, story, phone"> |

### 5. Brutalist (`?style=brutalist`)

**Concept:** raw and loud: heavy black borders, hard offset shadows, giant uppercase grotesque and a highlighter-yellow bar.

**Suits:** advocacy campaigns, student and activist audiences, anywhere the point is to provoke attention.

**Design:** Archivo Black uppercase headlines over Space Grotesk; 3px black borders on every
module and control; hard offset shadows that "press" on click; a yellow header bar and
highlighted figures; thick state borders. Map in **cividis** (reversed), differences in
**PRGn**. Snappy, steps-style motion.

- **Strengths:** impossible to ignore, so headlines land hard; every control is an obvious, chunky target; thick state borders make geography easy to read.
- **Weaknesses:** aggressive, so it can read as unserious or angry; uppercase headlines are slower to read; heavy borders cost space on phones.

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/brutalist-map-desktop.png" width="360" alt="Brutalist style, map, desktop"> | <img src="styles/brutalist-story-desktop.png" width="360" alt="Brutalist style, story, desktop"> | <img src="styles/brutalist-map-phone.png" width="150" alt="Brutalist style, map, phone"> | <img src="styles/brutalist-story-phone.png" width="150" alt="Brutalist style, story, phone"> |

### 6. Glass (`?style=glass`)

**Concept:** soft glass on a dawn-sky gradient: frosted translucent panels, generous rounding and slow, gentle motion.

**Suits:** product-style landing pages, funders and stakeholders, modern consumer audiences.

**Design:** Manrope throughout; a fixed lavender-mint-peach gradient page; frosted, blurred
panels with soft depth; a floating pill header; a gradient on the big figures and the story
title. Map in ColorBrewer **PuBuGn**, differences in **RdYlBu**. Slow, eased motion. With
`prefers-reduced-transparency`, panels turn solid white.

- **Strengths:** contemporary and polished; depth separates panels without hard lines; calm, slow motion suits browsing.
- **Weaknesses:** translucency and blur cost GPU time on older phones; the busier background competes slightly with the map; it looks of its moment, so it may date fastest.

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/glass-map-desktop.png" width="360" alt="Glass style, map, desktop"> | <img src="styles/glass-story-desktop.png" width="360" alt="Glass style, story, desktop"> | <img src="styles/glass-map-phone.png" width="150" alt="Glass style, map, phone"> | <img src="styles/glass-story-phone.png" width="150" alt="Glass style, story, phone"> |

### 7. Blueprint, the wildcard (`?style=blueprint`)

**Concept:** a surveyor's blueprint: white linework on cyanotype blue, drafting-grid paper and condensed technical lettering.

**Suits:** planners, engineers and policy teams; workshop screens; anyone who likes the map as an object.

**Design:** Barlow Condensed uppercase lettering with IBM Plex Mono figures; a drafting grid
over deep blue; dashed rules and corner ticks on modules; "SHEET 1" section labels; amber
accent. Map in ColorBrewer **YlOrRd**, differences in PuOr's ends through blueprint white.
Charts "draw in" with a clip-path wipe.

- **Strengths:** the most distinctive and memorable; warm data colors stand out strongly on the blue; technical lettering suits the "measured, not guessed" message.
- **Weaknesses:** a blue page tires the eyes in long reading; condensed caps are less legible at small sizes; unusual enough that some readers may not trust it as official; like Swiss, a warm "more is hotter" ramp makes high life expectancy look alarming.

| Map, desktop | Story, desktop | Map, phone | Story, phone |
|---|---|---|---|
| <img src="styles/blueprint-map-desktop.png" width="360" alt="Blueprint style, map, desktop"> | <img src="styles/blueprint-story-desktop.png" width="360" alt="Blueprint style, story, desktop"> | <img src="styles/blueprint-map-phone.png" width="150" alt="Blueprint style, map, phone"> | <img src="styles/blueprint-story-phone.png" width="150" alt="Blueprint style, story, phone"> |

## Critique-and-fix rounds

Every style went through three screenshot rounds (`scripts/style-shots.mjs`, 8 screens:
map, story, compare, NYC, scatter, about, tour, difference map; desktop and phone), after an
initial round driven by the color tests.

**Round 0 (contrast and color-vision tests, before any screenshots)**

- Glass: compare-A orange was 2.96 : 1 on the gradient; darkened to `#c24e05`.
- Blueprint: compare A vs B only ΔE 13.4 under simulated deuteranopia (B moved to sky blue
  `#8fd3ff`); adjacent map classes only ΔE 4.5 apart (ramp trimmed to YlOrRd 0–0.8); difference
  ends too dark on blue (rebuilt through blueprint white).
- Instrument: the story caption said "darker = longer", false on a dark page where high values
  are bright. Caption and About text now name each style's own direction and colors.

**Round 1 (map, story and compare; desktop and phone)**

- Broadsheet, Swiss, Instrument: on phones the two-column map grid stayed two columns and the
  side panel covered the map. Each now drops to one column below 900px.
- Instrument: compare bars squeezed to slivers on phones; the compare rows stack below 700px.
- Swiss: the tour button stretched across the whole grid column; now sized to its label.
- Brutalist: the map headline ran 5 lines on desktop and 8 on phones; the size clamp was reduced.
- Friendly, Glass, Blueprint: no layout defects on these three screens.

**Round 2 (all 8 screens; desktop and phone)**

- Blueprint: the tour's "Next" button was invisible (style button rules beat the tour card's).
- Glass: the tour's Back and Pause buttons were white on white.
  Fix for all seven styles: the tour card's buttons now always take the tour's own colors.
- Friendly: on About, the kicker and the headline sat on one line (the highlighter rule made the
  hero headline inline); the highlighter is now only on section headings.
- Brutalist: the story takeaway was too large on phones (now 1.32rem).
- Broadsheet: the phone nav clipped "Story" and "About"; it was tightened.

**Round 3 (verification, plus a measured overflow check of six screens per style on a phone)**

- The round-2 fixes held: all tour buttons readable in every style, Friendly About correct.
- New: on a 390px phone the page scrolled sideways in Instrument (+48px), Friendly (+57px),
  Brutalist (+8px) and Glass (+79px), because the nav's links didn't fit and nothing capped
  the nav's width; Swiss and Broadsheet hid part of their last link. The base phone rule now
  caps the nav at the page width (no visible change to the default, verified by pixel diff), and
  each style's phone nav was tightened until all six links fit. Re-measured: no sideways scroll
  and no hidden links in any style on any of the six screens.

## Ranked recommendation

Judged for this project: a public, story-led explainer about health gaps whose readers are
mostly general audiences and journalists, often on phones, and whose maps must read the same
whether a high value is good or bad.

1. **Broadsheet.** The best fit for what the site is: a piece of data journalism. It makes
   the story page feel like a feature, gives the numbers an editorial authority, and its blue
   map and brown-teal difference palette carry no built-in "good" or "bad", which matters
   because high life expectancy and high diabetes share one scale. It is a sharpening of the
   current direction rather than a departure, so it is the low-risk upgrade. Watch: its
   middle map classes are the closest together of any style.
2. **Swiss.** The clearest. Hierarchy comes from size alone and the giant figures are the most
   legible numbers in any style. It ranks below Broadsheet only because its red ramp reads as
   alarm (the best life expectancy shows as the deepest red) and its coolness suits a report
   more than a story. With a neutral ramp (for example Blues or cividis) it would rival #1.
3. **Instrument.** The best tool for experts: densest, fastest to scan, and the glowing map
   makes hot spots obvious. Worth offering as an opt-in "analyst view" rather than the default,
   because the dark clinical tone is wrong for first-time readers.
4. **Friendly.** The right choice for outreach (community groups, classrooms), and the most
   comfortable on phones. It costs density and some gravity.
5. **Glass.** Polished and pleasant, but the translucency costs performance on older phones,
   the gradient competes with the map, and it will date quickly.
6. **Blueprint.** The most memorable, and a strong poster or workshop look, but a blue page
   is tiring to read at length, condensed caps hurt small text, and its hot ramp has the same
   valence problem as Swiss.
7. **Brutalist.** Effective for a campaign page, but the shouting tone works against careful
   reading of uncertain estimates, and uppercase headlines are the slowest to read.

**In short:** keep the current default or move to Broadsheet for the public site, and consider
Instrument as an opt-in analyst view. Every style can be tried today with `?style=<id>`.
