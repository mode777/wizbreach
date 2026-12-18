# WIZBREACH — UX Concept (Text-Only)

**Status:** Design companion to [`gdd.md`](./gdd.md) · v1 vertical slice  
**Format:** Text-only Markdown; no image assets.

**Reference material (non-normative):** The Stitch UX mockups in
[`reference/stitch-ux/`](./reference/stitch-ux/) are illustrative reference only;
[`gdd.md`](./gdd.md) remains the normative source of truth for all rules, levels,
controls, scope, and technical contracts.

This document is a UX specification for the WIZBREACH vertical slice. The
normative source for rules, levels, controls, art direction, scope, and technical
contracts is [`docs/gdd.md`](./gdd.md). Where this document describes a visual
or layout detail that the GDD does not specify, it is explicitly marked
**Design recommendation (not normative)**. Nothing here adds mechanics, screens,
or v1 non-goals beyond those implied by the GDD.

## Scope and non-goals

- **In scope:** screen inventory derived from the GDD, 360×640 text wireframes,
  stable view/component IDs, responsive and accessibility notes, interactive
  states, and GDD traceability.
- **Out of scope:** image assets, application code, rules data, additional
  screens, new mechanics, and v1 non-goals listed in GDD §2 and §11.1
  (multiplayer, 3D, procedural campaign, upgrades, daily-seed mode, accounts,
  ads/IAP, localization beyond English, extra levels).
- **Entry view:** the GDD defines **Level Select** (with L1 available at first
  launch) as the entry view. It does **not** define a separate title screen, and
  this document does not add one.
- **Screen count:** this document specifies only views derived from GDD
  §5.10–§5.11, §6, §7.8, §8, §9, and §10.2. Visual layout of overlays where
  the GDD is silent is marked as a design recommendation.

## GDD reference map

- Rules and end states: GDD §5.9 (exact preview), §5.10 (Undo, Rewind, Retry),
  §5.11 (victory, defeat, stars), §5.12 (edge-case answers).
- Controls, UI, onboarding, accessibility: GDD §6.1–§6.5.
- Levels, hints, completion: GDD §7.2 (level summary), §7.8 (completion).
- Progression, rewards, share string: GDD §8.
- Visual identity and audio/haptics: GDD §9.1–§9.2.
- Planned UI modules and overlays: GDD §10.2; settings/save fields §10.4;
  performance/accessibility budgets §10.6.

## Notation conventions

| Notation | Meaning |
|---|---|
| `SCR-*` | Stable view/screen ID (e.g. `SCR-HUD`). |
| `CMP-*` | Stable component/region ID within a view (e.g. `CMP-HUD-TOP`). |
| Wireframe box | Approximates the **360×640 CSS px** portrait baseline; characters are illustrative, not pixel-perfect. |
| `[action]` | Tappable control; minimum target 44×44 CSS px (GDD §6.5). |
| `◇` / `◆` | Empty / filled star slot or pips; always paired with a numeric label where meaningful. |
| **GDD:** | Directly specified by the cited section. |
| **Design recommendation (not normative):** | Visual/layout choice where the GDD is silent. |

## Stable view inventory

| View ID | View | Entry | Exit |
|---|---|---|---|
| `SCR-LS` | Level Select | App launch; defeat/victory/completion "Level Select"; pause menu (recommendation) | Gameplay HUD (`SCR-HUD`); Rules Ledger (`SCR-LEDGER`); Settings (`SCR-SETTINGS`) |
| `SCR-HUD` | Gameplay HUD | Level Select node tap | Victory, Defeat, Pause, Rules Ledger; Ward Secured on L5 victory |
| `SCR-TARGET` | Selection, targeting & preview | Within `SCR-HUD` during Player Phase | Back to `SCR-HUD` default/selection state |
| `SCR-PAUSE` | Pause menu | Pause control in gameplay (Player Phase) | Resume to `SCR-HUD`; Retry; Settings; Rules Ledger; Level Select (recommendation) |
| `SCR-SETTINGS` | Settings sheet | Level Select (recommendation); Pause menu | Back to opener |
| `SCR-LEDGER` | Rules Ledger | Persistent `?` (HUD, and elsewhere by recommendation) | Back to opener, preserving board state |
| `SCR-ENEMYCARD` | First-time enemy card | First appearance of a new enemy type | Dismiss back to `SCR-HUD` |
| `SCR-COACH` | Coach marks + quips | Level start / first-time mechanic in L1–L3 | Dismiss; tap anywhere; quip auto-dismisses after 2.5 s |
| `SCR-VICTORY` | Victory card | Immediate victory in `SCR-HUD` (L1–L4) | Replay, Next, Level Select; L5 proceeds to `SCR-WARD-SECURED` |
| `SCR-DEFEAT` | Defeat card | Immediate defeat in `SCR-HUD` | Rewind (if charges remain), Retry, Level Select |
| `SCR-WARD-SECURED` | "Ward Secured" completion | Clearing L5 | Level Select for replay |

## Global layout, visual, and accessibility rules

### 360×640 baseline, safe areas, and scaling

- **Baseline:** portrait **360×640 CSS px**; board occupies the center, minimum
  92% of viewport width, with safe-area padding (GDD §6.1, §3). No camera
  controls, rotation, panning, or pinch-zoom (GDD §2, §5.1).
- **Safe areas:** inset top and bottom bars for notch/home-indicator safe areas
  (GDD §6.1). **Design recommendation (not normative):** use
  `env(safe-area-inset-*)` padding.
- **Primary actions:** one-handed portrait layout; primary action buttons sit
  within the bottom 25% of the screen (GDD §6.5).
- **Scaling target viewports:** portrait phone (360×640 baseline; golden
  breakpoints also include 390×844, 412×915 per GDD §10.5), tablet 768×1024,
  desktop 1280×800 (GDD §10.5, §11.3). Layouts must avoid overlapping HUD and
  horizontal scroll (GDD §11.3).
- **Design recommendation (not normative):** center a portrait-width game
  column on tablet/desktop (max ~480–560 px) and scale the board to fit, or use
  a two-column layout on wide screens only if no HUD overlap occurs. GDD only
  requires scaling up without overlap/horizontal scroll.

### Palette and color-independent silhouettes (GDD §9.1)

- **Void background:** deep indigo → blue-violet gradient. **Floor:** warm
  sandstone/terracotta. **Walls:** cool slate with pale cap. **Rifts:** near-black
  center, luminous violet rim, spiral glyph. **Core:** amber/gold pillar with
  white-hot core (pulses with HP; cracks at ≤50%; dims at 0). **Wizards:** teal/
  cyan cloth + warm brass; Gust broad shoulders/bellows staff, Slipp lanky/
  offset scarf + twin rings, Bram squat/square brick-shaped pack + trowel shield.
  **Enemies:** coral/magenta bodies, ivory teeth/eyes; Mite round tripod-ish
  nibbler, Spitter pot-bellied tripod with tube snout, Brute blocky forearms and
  tiny head. **Ward:** translucent mint glass bricks. **Danger/intent:**
  vermilion red-orange with black chevrons, used only for damage numbers, attack
  badges, and the lethal End Turn state. **Magic (Bolt):** warm white-gold streak.
- **Color independence (GDD §6.5, §9.1):** walls are raised stone, Rifts are
  open holes with spiral glyphs, Wards are translucent mint bricks; target
  highlights use shape + color; enemy types have distinct silhouettes and HP
  pips; intent badges use arrow chevrons (move), red bite/impact icon (attack),
  dotted beam (Spitter LOS: teal blocked, red open), shield icon for blocked
  Spitter. Never encode state by color alone; pair with icon/shape/text/number.
- **Labels (GDD §9.1):** enemy ID tag (`M1`, `S1`, `B1`) appears on tap/hover or
  via the Labels accessibility setting; not floating over the board by default.

### Typography, reflow, and text

- **Text reflow:** HUD reflows rather than clipping at **200% text**; text size
  respects browser zoom (GDD §6.5). No fixed-height text containers that truncate
  labels.
- **Copy tone:** dry, warm municipal fantasy; quips are one line, under 70
  characters, appearing only at level start or on a first-time mechanic (GDD
  §4). No voice acting (GDD §9.2).
- **Design recommendation (not normative):** use a legible system sans-serif
  UI font, tabular numerals for HP/turn counters, and sentence case for buttons;
  GDD does not prescribe typefaces or sizes beyond reflow/legibility.

### Touch targets and input

- **Minimum targets:** 44×44 CSS px for all controls; board tiles at least 60 px
  wide at the 360 px baseline with padded diamond hit regions meeting 44 px;
  Gale direction arrows 48×48 px (GDD §6.5).
- **Tap-only path:** every action has a tap-only path; drag is only an optional
  shortcut for Gale direction (GDD §6.2). No hidden gestures (GDD §6.2).
- **Selection convenience:** tapping another wizard switches selection; wizards
  need not finish both actions before another acts; a wizard with no remaining
  actions is visibly dimmed (GDD §6.2).
- **Fast play:** tapping anywhere during enemy-phase animation speeds it to
  completion; animations never gate decisions (GDD §6.2, §9.1).

### Focus and assistive labels

- **Screen-reader labels:** manual screen-reader labels on all controls (GDD
  §10.6). **Design recommendation (not normative):** expose visible focus rings,
  semantic button/switch/tab roles, descriptive state in accessible names (e.g.
  "End Turn, Core minus 0, safe"), and live-region announcements for preview and
  turn changes.
- **Non-destructive exploration:** full state restoration on Undo/Rewind so
  assistive-tech exploration via tap is non-destructive (GDD §6.5).
- **Enemy ID labels:** optional Labels toggle in settings (GDD §9.1, §10.4).
- **Accessibility constraints (GDD §6.5):** no timed input, no flashing above 3 Hz, and no motion essential to understanding.

### Motion, timing, and Reduced Motion (GDD §6.3, §9.1, §9.2)

All timings below are from GDD §6.3 unless marked as recommendations. With
**Reduced Motion** enabled, slides become instant crossfades and screen shake is
disabled (GDD §6.5); no animation exceeds 0.6 s (GDD §9.1).

| Event / state | Default visual/motion | GDD timing |
|---|---|---|
| Select wizard / target reticle | Outline glow, 6 px lift, tile ring | 80 ms |
| Move | Arc slide, 1 tile at a time, dust puff | 140 ms per tile |
| Bolt | Snap projectile, impact star, damage number | 200 ms |
| Gale cast + push | Wind crescent, target slide, collision starburst, screen nudge | 160 ms cast + 110 ms per tile + 220 ms impact |
| Rift fall | Target tips in, violet spiral, "plop" ring | 320 ms |
| Swap | Two ribbons trade tiles, small pop | 240 ms |
| Ward raise | Mint glass bricks snap up, soft chime | 180 ms |
| Ward break | Glass shatter, reward tick | 160 ms |
| Enemy move / attack | Hop/slide; Core pulse and crack line on hit | 140 ms / 260 ms |
| Victory / defeat | Board-wide wave + star stamps / Core dims + dust | 600 ms overlay |
| Turn transition | Ward fades, budgets refill | 150 ms |

- **Haptics (GDD §9.2):** optional 10 ms light tap on unit select / valid cast;
  25 ms double pulse on Core damage. Disabled when Reduced Motion or
  battery-saver is on; never required for feedback.
- **Sound-independent (GDD §6.5, §9.2):** every cue has a visual equivalent and
  numeric label; audio cues in §9.2 accompany, not replace, visual feedback.
- **Labeled UI tap/select audio:** soft wooden click / rising glass note (GDD
  §9.2). Timing for overlay transitions on Level Select/Pause/Settings/Ledger
  is not specified by the GDD; any listed duration below is a design
  recommendation.

### Shared interactive-state vocabulary

| State | Meaning across views | Feedback mapping |
|---|---|---|
| **Default** | Ready/interactive with no special emphasis. | Standard UI tap/select feedback; wizard/target selection 80 ms (GDD §6.3). |
| **Selected** | Chosen wizard, active spell, open tab, focused node/control. | Outline glow + lift/ring 80 ms for board selection (GDD §6.3); design recommendation: 80 ms crossfade/highlight for non-board selections. |
| **Disabled** | Action currently illegal or unavailable (used cast/move, out of range, no legal target, no Undo actions, Rewind on Turn 1). | Visibly dimmed, non-actionable; accessible label explains why (GDD §6.1, §6.2, §5.10). No motion required; design recommendation: 150 ms crossfade on state change. |
| **Lethal** | Predicted Core damage would reduce Core HP to 0. | Red lethal warning style on End Turn only; pressing still commits defeat (GDD §5.9, §6.1). Enemy attack resolution 260 ms; defeat overlay 600 ms (GDD §6.3). |
| **Locked** | View/phase prevents interaction (enemy-phase lock; locked Level Select node; one-time onboarding already shown; reward not yet earned). | Locked Level Select node shows previous level needed (GDD §8); during enemy phase bottom bar is visually locked (GDD §6.1); tap anywhere speeds animation (GDD §6.2). Enemy move/attack 140 ms / 260 ms (GDD §6.3). |

---

## 1. Level Select — `SCR-LS`

**GDD source:** §8 (Level Select, linear unlock, best result, reward), §7.2
(level names/Par/mechanics), §7.8 (completion), §6.4 (persistent help), §6.5
(accessibility), §9.1 (visual identity), §10.2 (UI/overlays context).

**Purpose:** entry view and replay hub. Five diorama nodes on a simple map, each
showing 0–3 filled star slots, Par, and a one-line hint of its mechanic; tap to
play. L1 is available at first launch; winning any level unlocks the next.
Locked nodes show the previous level needed (GDD §8). No separate title screen
exists.

**Entry:** app launch; "Level Select" from victory/defeat/Ward Secured; pause
menu return (design recommendation). **Exit:** tap an unlocked node → `SCR-HUD`;
Help (`?`) → `SCR-LEDGER`; Settings → `SCR-SETTINGS` (placement of Settings here
is a design recommendation; persistent `?` is GDD §6.4).

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ [? Help]                    [⚙ Settings] │  ← safe area top
│ LEVEL SELECT                ★ 10 / 15 │
│                                      │
│ [CMP-LS-NODE-L1] First Spark  ★★★ Par 2│
│  Bolt · Gale · collisions            │
│ [CMP-LS-NODE-L2] Trading Places ★★◇ Par 2│
│  Swap · Spitter LOS · Rifts          │
│ [CMP-LS-NODE-L3] Hold the Gate ★★◇ Par 3│
│  Ward shield · Heavy Brute           │
│ [CMP-LS-NODE-L4] Fault Line   ★★◇ Par 3│
│  Swap traps · Rift zone              │
│ [CMP-LS-NODE-L5] Twin Lanes   ★◇◇ Par 3│
│  Two Spitter lanes · collisions      │
│                                      │
│ CMP-LS-REWARD: Gilded Ward  ◇ locked │
│  Earn all 15★ for the Gilded Ward    │
│ (unlocked: gold-tinted Core + trim)  │
│                                      │
└──────────────────────────────────────┘  ← safe area bottom
```

*(The node star counts above are illustrative and sum to the header total of
10 / 15. **Design recommendation (not normative):** showing the total-stars
counter in the header and showing Gilded Ward locked/unlocked status on Level
Select; GDD §8 specifies per-node 0–3 star slots, Par, hint, and lock reason,
and §7.8/§8 specify the completion card and reward unlock.)*

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-LS-HEADER` | Header | "Level Select"; design recommendation (not normative): total-stars counter `N / 15` in the header. | §8 (title); total-stars display is a design recommendation (not normative) |
| `CMP-LS-HELP` | Help button | Persistent `?` opens Rules Ledger. | §6.4 |
| `CMP-LS-SETTINGS` | Settings button | Opens Settings sheet. | Placement recommendation; controls §10.4 |
| `CMP-LS-NODE-L1..L5` | Five diorama nodes | Level number/name, 0–3 filled star slots, Par, one-line mechanic hint; tap replays. | §8, §7.2 |
| `CMP-LS-LOCK` | Locked state | Node is not playable; shows "Clear L{n−1} to unlock" (copy recommendation). | §8 |
| `CMP-LS-REWARD` | Gilded Ward status | Design recommendation (not normative): display Gilded Ward locked/unlocked status on Level Select. Locked until 15/15 stars; when earned applies the gold-tinted Core/UI-trim palette. Cosmetic only, no gameplay power. | Reward §7.8, §8; Level Select status display is a design recommendation (not normative) |

**Level node reference (names/Par from GDD §7.2; hints summarize listed mechanics, wording is a design recommendation):**

| Node | Name | Par | Star slots | Hint (derived from §7.2/§7.3–§7.7) |
|---|---|---|---|---|
| L1 | First Spark | 2 | 0–3 | Bolt, Gale, collisions |
| L2 | Trading Places | 2 | 0–3 | Swap, Spitter LOS, Rifts |
| L3 | Hold the Gate | 3 | 0–3 | Ward shield, Brute Heavy |
| L4 | Fault Line | 3 | 0–3 | Swap trap, Rift zone |
| L5 | Twin Lanes | 3 | 0–3 | Two Spitter lanes, collision chains |

### Responsive / desktop scaling

- Single column on 360×640; nodes stack vertically with 44 px+ tap targets.
- On tablet/desktop, center a portrait-width column (design recommendation) or
  expand to a grid without horizontal scroll; no overlapping HUD (GDD §11.3).
- At 200% text, hints wrap and nodes grow vertically; the list scrolls
  vertically rather than clipping (GDD §6.5).

### Accessibility notes

- Each node's accessible name includes level name, Par, star count (`2 of 3`),
  and locked reason when locked; star slots are not the only channel (filled +
  numeric text).
- Locked nodes are non-actionable and announce "Clear L{n−1} to unlock".
- All buttons ≥44×44 CSS px; focus rings and readable focus order (GDD §6.5,
  §10.6). Gilded Ward status pairs color with text/icon.

### Interactive states and touch feedback

| State | Presentation / feedback | Timing |
|---|---|---|
| Default | Unlocked node shows name, stars, Par, hint; tappable. | Design recommendation: tap highlight 80 ms; screen change 150 ms crossfade (GDD §6.3 turn transition). |
| Selected | Pressed/focused node highlight ring around node; accessible focus. | Design recommendation: 80 ms highlight, aligning with GDD §6.3 select timing. |
| Disabled | Not applicable for unlocked nodes; if a node action is momentarily unavailable, dim with explanation (recommendation). | Static/dimmed; no motion required. |
| Lethal | N/A — no combat state on Level Select. | N/A |
| Locked | Node shows lock icon + "Clear L{n−1} to unlock"; not tappable; Gilded Ward locked state shows reward requirement. | Static; no transition. |

---

## 2. Gameplay HUD — `SCR-HUD`

**GDD source:** §6.1 (screen layout), §6.2 (touch flow), §6.3 (timings), §6.4
(quips/help), §6.5 (accessibility), §5.9 (preview labels), §5.11 (stars), §9.1
(visuals), §10.2 (Hud/overlays modules).

**Purpose:** single-screen 5×5 isometric gameplay view: read intents, move/cast
with the selected wizard, read exact predicted Core damage, undo/rewind, and end
the turn. Board is fixed, fully visible, and occupies the center at ≥92% of
viewport width with safe-area padding (GDD §6.1).

**Entry:** tapping an unlocked node on Level Select (or Retry/Next/Rewind
transitions). **Exit:** immediate victory → `SCR-VICTORY` (or Ward Secured on
L5); immediate defeat → `SCR-DEFEAT`; pause → `SCR-PAUSE`; `?` → `SCR-LEDGER`;
Level Select exit (via Pause/end cards).

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ L3 · HOLD THE GATE        TURN 2 / 3 │  CMP-HUD-TOP
│ CORE ● ● ● ● 4/4        ★ ★ ★       │
│ [?]                           [Ⅱ Pause]│  CMP-HUD-HELP / PAUSE (placement rec.)
│                                      │
│        [ 5 × 5 isometric diorama ]   │  CMP-HUD-BOARD
│        units, intent arrows,         │
│        range highlights, ghost path  │
│        quip bubble (≤70 chars, 2.5s) │  CMP-HUD-QUIP
│                                      │
│ [Gust ●●] [Slipp ●●] [Bram ●●]      │  CMP-HUD-SQUAD (current squad only)
│ ┌───────────┐ ┌───────────┐          │  CMP-HUD-SPELLS
│ │ Bolt      │ │ Gale      │          │
│ └───────────┘ └───────────┘          │
│ [Undo]  [Rewind 2]  [End Turn ·      │  CMP-HUD-BOTTOM (bottom 25%)
│                        Core −0 (Safe)]│
│                  [Preview drawer ▾]  │  CMP-HUD-PREVIEW-HANDLE (rec.)
└──────────────────────────────────────┘  ← safe area bottom
```

### Component inventory

| ID | Region | Content / behavior | Source |
|---|---|---|---|
| `CMP-HUD-TOP` | Top bar | Level number/title; turn counter and Par; Core HP number + pips; three live star slots: ★ lit while Core alive, ★★ lit while `T ≤ Par`, ★★★ lit until first Core damage. | §6.1 |
| `CMP-HUD-HELP` | Help control | Persistent `?` in top corner opens Rules Ledger. | §6.4 |
| `CMP-HUD-PAUSE` | Pause control | Opens pause menu. Exact icon/placement is a design recommendation; pause menu and Retry availability are GDD §5.10/§10.2. | §5.10, §10.2 |
| `CMP-HUD-BOARD` | Playfield | Fixed 5×5 board; selected wizard, legal move tiles, legal spell targets, direction arrows, ghost trajectory, intent badges; no camera controls. | §6.1, §5.1 |
| `CMP-HUD-QUIP` | Quip bubble | Short speech bubble (<70 chars) at level start/first-time mechanic; auto-dismisses after 2.5 s or first tap. | §4, §6.4 |
| `CMP-HUD-SQUAD` | Squad strip | One chip per wizard **in the current squad** (L1 Gust; L2 Gust+Slipp; L3–L5 Gust+Slipp+Bram): portrait, name, Move pip, Cast pip; tap selects; dimmed when no actions remain. | §6.1, §6.2, §5.3 |
| `CMP-HUD-SPELLS` | Spell tray | Selected wizard's `Bolt` + signature (`Gale`/`Swap`/`Ward`); dimmed/disabled when already cast, out of range, or no legal target; one-line rules tooltip per card. | §6.1, §5.6 |
| `CMP-HUD-BOTTOM` | Bottom bar | `Undo`, `Rewind (charges)`, `End Turn` with exact predicted damage `End Turn · Core −0 (Safe)` / `End Turn · Core −1` / lethal style; locked during enemy phase. | §6.1, §5.9, §5.10 |
| `CMP-HUD-PREVIEW-HANDLE` | Preview drawer handle | Reveals ordered enemy-phase preview list; position/handle visual is a design recommendation (drawer is GDD §6.1). | §6.1, §5.9 |

**Counts and labels shown (GDD §3, §5):** 5×5 board; 3 wizards (Gust, Slipp,
Bram); 4 spells (Bolt, Gale, Swap, Ward); 3 enemy types (Mite, Spitter, Brute);
3 stars per level (15 total); 2 Rewind charges per attempt.

### Responsive / desktop scaling

- Board is minimum 92% of viewport width with safe-area padding (GDD §6.1);
  top bar, squad strip, spell tray, and bottom bar reflow vertically below it.
- At 200% text, labels wrap and bars grow; HUD reflows rather than clipping (GDD
  §6.5). Do not shrink below 44 px targets.
- Tablet/desktop: board scales up while keeping fixed isometric orientation;
  bottom actions remain reachable; no horizontal scroll or HUD overlap (GDD
  §11.3). **Design recommendation (not normative):** cap the gameplay column
  width and center it on wide screens.

### Accessibility notes

- Solid-silhouette palette and shape+color cues per GDD §6.5/§9.1; numeric
  labels accompany HP pips, core HP, stars, turn/Par, and End Turn prediction.
- Board tiles ≥60 px wide at 360 px baseline with padded diamond hit regions
  ≥44 px; direction arrows 48×48 px; all HUD controls ≥44×44 px (GDD §6.5).
- Primary actions (`Undo`, `Rewind`, `End Turn`) within bottom 25% for
  one-handed portrait use (GDD §6.5).
- Sound-independent feedback: every event has visual + numeric cues; Reduced
  Motion converts slides to crossfades and disables screen shake (GDD §6.5).
- Enemy ID tags available on tap/hover or via Labels toggle (GDD §9.1).

### Interactive states and touch feedback

| State | Presentation / feedback | Timing |
|---|---|---|
| Default | Ready board; safe End Turn label `End Turn · Core −0 (Safe)`; neutral controls. | Enemy move/attack when resolved 140 ms / 260 ms; turn transition 150 ms (GDD §6.3). |
| Selected | Wizard outline glow + 6 px lift + tile ring; legal blue tiles; spell tray shows Bolt + signature; selected spell/tab highlighted. | 80 ms (GDD §6.3); taps use UI select cue (§9.2). |
| Disabled | Spell card dim when already cast, out of range, or no legal target; squad chip dim when no actions remain; Undo disabled when no unresolved action; Rewind disabled on Turn 1/without charges/enemy phase. | Static/dim; design recommendation: 150 ms crossfade on change (GDD §6.3 turn transition). |
| Lethal | End Turn uses red lethal warning style when predicted damage would reduce Core to 0; press still commits and leads to defeat. Danger palette reserved for this/attack/damage. | Enemy attack 260 ms; defeat overlay 600 ms (GDD §6.3). |
| Locked | During enemy phase, bottom bar is visually locked; Undo unavailable; tap anywhere speeds animation to completion. | Enemy move/attack 140 ms / 260 ms; victory/defeat overlay 600 ms (GDD §6.3); Reduced Motion = crossfades (GDD §6.5). |

---

## 3. Selection, Targeting & Preview — `SCR-TARGET`

**GDD source:** §6.2 (touch interaction flow steps 1–6), §6.3 (feedback
timings), §5.9 (exact preview labels and End Turn damage), §5.10 (Undo/Rewind),
§5.11 (immediate victory/defeat), §5.6 (spell target rules), §6.5 (touch and
accessibility), §10.2 (Hud/overlays).

**Purpose:** specify board-adjacent interaction states while a wizard is
selected, when a spell enters targeting, when Gale direction is chosen by tap
or drag, and when the preview drawer is open. All feedback maps to GDD §6.2
steps and §6.3 timings.

**Entry:** tap wizard on board/squad chip; tap spell card; drag/tap Gale; open
preview drawer. **Exit:** legal action commits and returns to HUD/selection;
cancel returns to `SCR-HUD`; immediate victory/defeat transitions to end cards.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ L3 · HOLD THE GATE        TURN 2 / 3 │
│ CORE ● ● ● ● 4/4        ★ ★ ★       │
│                                      │
│   board: Gust selected (6 px lift)   │  CMP-TGT-BOARD
│   blue tiles = legal Move (≤2)       │
│   enemy target highlighted           │
│        ↑ N [48×48]                   │  CMP-TGT-ARROWS (4 dirs)
│     ← W  ◆  E →                      │  ghost: C2→C3→C4
│        ↓ S                           │  badges: Wall −1 / Rift
│                                      │
│ [Gust ●●] [Slipp ●●] [Bram ●●]      │
│ [Bolt] [Gale*]  tooltip line         │  CMP-TGT-SPELLS
│ ┌─ PREVIEW DRAWER (ordered) ───────┐ │  CMP-TGT-PREVIEW
│ │ 1. B1  MOVE → C2                 │ │
│ │ 2. S1  SPIT Core −1              │ │
│ │ 3. M1  SMASH Core −1             │ │
│ │ Total: Core −2                   │ │
│ └──────────────────────────────────┘ │
│ [Undo] [Rewind 2] [End Turn · Core −2]│
└──────────────────────────────────────┘
```

*(Drawer open-state layout/position is a **design recommendation**; the ordered
preview list itself is GDD §6.1/§5.9.)*

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-TGT-BOARD` | Board highlights | Selected wizard lift/outline; blue legal move tiles (≤2 orthogonal steps); highlighted spell targets/tiles; ghost trajectory tiles, stopping point, collision/damage badges, Rift fall. | §6.1, §6.2, §5.5–§5.7 |
| `CMP-TGT-ARROWS` | Gale direction selector | Four cardinal arrows N/E/S/W around target; 48×48 px; tap commits; optional drag from enemy toward direction; drag back to center cancels. | §6.2, §6.5 |
| `CMP-TGT-SPELLS` | Spell tray + tooltip | `Bolt` + selected wizard signature; one-line rules tooltip per card; re-tap spell or empty space cancels targeting. | §6.1, §6.2 |
| `CMP-TGT-PREVIEW` | Preview drawer | Ordered list in resolution order: `MOVE → <tile>`, `SMASH Core −1` / `SMASH Core −2`, `SPIT Core −1`, `BLOCKED`, `STUCK`; total Core −N; refreshed after every action/Undo/Rewind. | §5.9, §6.1 |
| `CMP-TGT-ENDTURN` | End Turn label | Exact predicted `End Turn · Core −0 (Safe)`, `End Turn · Core −1`, or lethal style. | §5.9, §6.1 |

### Interaction flow and timing map (GDD §6.2, §6.3)

| Interaction | GDD step | Feedback / state | GDD timing and Reduced Motion |
|---|---|---|---|
| Wizard selected | §6.2 step 1 | Wizard lifts/outlines; blue legal move tiles; spell tray shows Bolt + signature; already moved/cast option dimmed. | 80 ms outline glow/6 px lift (GDD §6.3); Reduced Motion: crossfade only. |
| Move | §6.2 step 2 | Tap blue tile; wizard slides there; Move pip fills; ghost preview + End Turn damage update instantly. | 140 ms per tile arc slide (GDD §6.3). |
| Enter targeting | §6.2 step 3 | Tap spell card; legal targets/tiles highlight; re-tap spell or empty space cancels. | Design recommendation: 80 ms reticle highlight (aligned with §6.3 selection). |
| Bolt | §6.2 step 4a | Tap highlighted enemy; projectile, damage number, HP pips update, Cast pip fills, intents update; immediate victory check. | 200 ms (GDD §6.3). |
| Gale — tap direction | §6.2 step 4b | Tap highlighted enemy, then tap one of four 48×48 direction arrows around it. | 160 ms cast + 110 ms per tile + 220 ms impact (GDD §6.3). |
| Gale — optional drag | §6.2 step 4b | Press/drag from enemy toward direction; ghost trajectory shows each tile, stopping point, collision/damage badges, Rift fall; release commits; drag back to center cancels. | Same as Gale; Rift fall 320 ms (GDD §6.3); Reduced Motion: crossfade only, shake disabled. |
| Swap | §6.2 step 4c | Tap highlighted other living unit (ally/enemy within range 3, not Slipp); ribbons trade tiles; Cast pip fills; intents/preview recompute. | 240 ms (GDD §6.3). |
| Ward | §6.2 step 4d | Tap highlighted empty Floor tile within range 3; wall rises; Cast pip fills; affected arrows/LOS badges update. | 180 ms raise; 160 ms break if removed by collision (GDD §6.3). |
| Undo | §6.2 step 5 | Reverses last unresolved action exactly; restores budgets, HP, Ward, preview; unlimited in current turn. Disabled if nothing to undo or enemy phase. | GDD §6.3 does not specify Undo animation; **design recommendation:** 150 ms crossfade/state restore (aligned with turn transition). |
| Rewind | §5.10 | Restores `S_{T−1}` during Player Phase `T ≥ 2` or `S_T` on defeat; costs 1 of 2 charges; disabled on Turn 1 and enemy phase; clears restored turn's Undo history. | GDD §6.3 gives no specific Rewind animation; **design recommendation:** 150 ms crossfade restore. |
| End Turn — safe/damage | §6.2 step 6 | Commits plan; label shows `End Turn · Core −0 (Safe)` or `Core −1` etc.; enemy phase plays in order matching preview. | Enemy move 140 ms / attack 260 ms; tap anywhere speeds completion (GDD §6.2, §6.3). |
| End Turn — lethal | §5.9, §5.11 | Red lethal warning style when predicted damage ≥ Core HP; pressing still commits and leads to immediate defeat at Core 0. | Attack 260 ms; defeat overlay 600 ms (GDD §6.3). |
| Enemy-phase lock | §6.1, §5.4 | Bottom bar visually locked; Undo unavailable; enemies resolve in fixed order Brute → Spitter → Mite (top-to-bottom, left-to-right within type). | 140 ms move / 260 ms attack; 150 ms turn transition (GDD §6.3); Reduced Motion: crossfades only. |
| Immediate victory / defeat | §5.4, §5.11 | Victory triggers as soon as last enemy is removed (no End Turn needed); defeat triggers as soon as Core reaches 0 mid-enemy-phase (remaining enemies stop). | 600 ms overlay (GDD §6.3); Reduced Motion: crossfade only. |

### Responsive / desktop scaling

- Targeting highlights and 48×48 direction arrows keep minimum sizes at all
  scales; arrow hit targets never overlap enemy HP/intent badges illegibly
  (design recommendation: place arrows outside the enemy silhouette).
- Preview drawer expands upward within the 360×640 column; at 200% text it
  scrolls vertically with wrapped labels; no horizontal scroll (GDD §6.5).
- On desktop, board scales with viewport while direction arrows remain 48×48
  CSS px minimum; tap/drag paths remain available with pointer input.

### Accessibility notes

- Every targeting action has a tap-only path; drag is optional (GDD §6.2).
- Target highlights use shape + color, not color alone; ghost trajectory shows
  collision/damage badges and numeric labels (`Core −N`) (GDD §6.5, §5.9).
- Direction arrows are 48×48 px; board diamond hit regions padded to ≥44 px
  (GDD §6.5).
- Preview drawer entries are readable as an ordered list; accessible names use
  the exact action strings (`MOVE → <tile>`, `SMASH Core −N`, `SPIT Core −1`,
  `BLOCKED`, `STUCK`).
- Reduced Motion: slides become instant crossfades; screen nudge/shake disabled
  (GDD §6.5, §9.1). Sound-independent visual/numeric cues for every action
  (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Wizard idle; no targeting; ghost preview visible; End Turn safe label when `N = 0`. | Turn transition 150 ms; selection 80 ms (GDD §6.3). |
| Selected | Wizard/target reticle, legal tiles, spell card active, selected arrow/target. | 80 ms reticle/glow (GDD §6.3); Gale ghost updates immediately during drag. |
| Disabled | Spell card dimmed (cast used/out of range/no legal target); Move option dimmed (already moved); Undo/Rewind disabled as applicable; cancellation available by re-tap/empty tap. | Static dim; design recommendation: 150 ms crossfade. |
| Lethal | End Turn lethal red state when predicted damage would reduce Core to 0; preview shows lethal total. | 600 ms defeat overlay on commit (GDD §6.3); attack 260 ms. |
| Locked | Enemy-phase input lock; bottom bar locked; tap anywhere speeds animation; Undo disabled after End Turn commit. | Enemy move/attack 140 ms / 260 ms; turn transition 150 ms; overlay 600 ms (GDD §6.3). |

---

## 4. Pause Menu — `SCR-PAUSE`

**GDD source:** §5.10 (Retry available from pause menu during Player Phase),
§6.3 (timings), §6.5 (accessibility), §9.1 (visual style), §10.2 (overlays),
§10.4 (settings persistence).

**Purpose:** pause the Player Phase and offer Retry, Rules Ledger, and Settings
(and optionally Resume/Level Select). GDD explicitly requires Retry from the
pause menu during Player Phase; other layout/controls are marked as design
recommendations.

**Entry:** Pause control in `SCR-HUD` during Player Phase (location/icon
recommendation; pause menu existence per GDD §5.10/§10.2). **Exit:** Resume back
to `SCR-HUD`; Retry resets level with 2 Rewinds and empty Undo history (GDD
§5.10); Settings; Rules Ledger; Level Select (recommendation).

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│  HUD dimmed behind overlay (non-     │
│  destructive; state preserved)       │
│     ┌──────────────────────────┐     │ CMP-PAUSE-CARD
│     │ PAUSED                   │     │
│     │ [Resume]                 │     │
│     │ [Retry]                  │     │ CMP-PAUSE-RETRY (GDD §5.10)
│     │ [Rules Ledger]           │     │
│     │ [Settings]               │     │
│     │ [Level Select] (rec.)    │     │ CMP-PAUSE-LEVELS (rec.)
│     └──────────────────────────┘     │
│                                      │
└──────────────────────────────────────┘
```

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-PAUSE-CARD` | Overlay card | Dimmed backdrop, focus-trapped menu; closing returns to exact prior state. | §10.2; layout recommendation |
| `CMP-PAUSE-RESUME` | Resume | Returns to gameplay Player Phase. | GDD §5.10 context; label recommendation |
| `CMP-PAUSE-RETRY` | Retry | Resets current level to initial state with 2 Rewind charges and empty Undo history; earned best stars unaffected. | §5.10 |
| `CMP-PAUSE-LEDGER` | Rules Ledger | Opens `SCR-LEDGER`; returns to pause/HUD preserving state. | §6.4 |
| `CMP-PAUSE-SETTINGS` | Settings | Opens `SCR-SETTINGS`. | §10.2 |
| `CMP-PAUSE-LEVELS` | Level Select (recommendation) | Returns to `SCR-LS`; exact pause-menu presence is a design recommendation. | §8; recommendation |

### Responsive / desktop scaling

- Card centered within safe-area column; buttons full-width ≥44 px and stack
  vertically; at 200% text card scrolls vertically rather than clipping (GDD
  §6.5).
- Desktop: keep modal card readable width, dim only game column or full
  viewport (design recommendation); no horizontal scroll.

### Accessibility notes

- Focus moves into the card and returns to the invoking control on close
  (design recommendation); all controls ≥44 px and have screen-reader labels
  (GDD §6.5, §10.6).
- No color-only state; Retry explains it resets attempt with 2 Rewinds (label
  recommendation). Reduced Motion: backdrop crossfade only (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Card open, Resume primary; game state preserved underneath. | Design recommendation: 150 ms crossfade (aligned with GDD §6.3 turn transition); Reduced Motion crossfade. |
| Selected | Focused/active row highlighted with outline/ring. | Design recommendation: 80 ms highlight (aligned with GDD §6.3 selection); UI select cue (§9.2). |
| Disabled | N/A by default; if Retry/pause not actionable during enemy phase, control is dimmed/unavailable (design recommendation; GDD only specifies Retry from pause in Player Phase). | Static. |
| Lethal | N/A — no combat state. | N/A |
| Locked | Pause interaction treated as unavailable during enemy-phase resolution if opened; exact behavior design recommendation. | Enemy phase 140/260 ms; tap speeds animation (§6.2, §6.3). |

---

## 5. Settings Sheet — `SCR-SETTINGS`

**GDD source:** §10.4 (settings fields: `music`, `sfx`, `haptics`,
`reducedMotion`, `labels`), §9.2 (audio/haptics rules), §6.5 (Reduced Motion,
text reflow, targets), §6.3 (timings), §9.1 (visuals), §10.2 (overlays).

**Purpose:** adjust existing persisted settings only: Music, SFX, Haptics,
Reduced Motion, Labels. No new settings are added. Settings persist in
`localStorage` (`wizbreach.v1`, GDD §10.4). Music can be disabled independently
of SFX; haptics disabled when Reduced Motion or battery-saver is on; Reduced
Motion converts slides to crossfades and disables screen shake; `prefers-
reduced-motion` auto-enables reduced motion (GDD §9.2, §6.5, §10.6). **Design
recommendation (not normative):** the sheet's switch-row presentation and
layout; the five fields, persistence, and behaviors above are GDD-defined.

**Entry:** Settings from Pause; Level Select Settings (recommendation). **Exit:**
Back/close to opener.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ SETTINGS                     [Close] │  CMP-SET-HEADER
│                                      │
│ Music              [● on ]           │  CMP-SET-MUSIC
│ SFX                [● on ]           │  CMP-SET-SFX
│ Haptics            [● on ]           │  CMP-SET-HAPTICS
│ Reduced Motion     [○ off]           │  CMP-SET-RMOTION
│ Labels             [○ off]           │  CMP-SET-LABELS
│                                      │
│ (Haptics dims/disables when         │  CMP-SET-HINT (recommendation)
│  Reduced Motion is on)               │
│                                      │
└──────────────────────────────────────┘
```

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-SET-HEADER` | Header + Close | Sheet title; Back/Close returns to opener. | §10.2; layout recommendation |
| `CMP-SET-MUSIC` | Music toggle | Enable/disable music independently of SFX; persisted. | §9.2, §10.4 |
| `CMP-SET-SFX` | SFX toggle | Enable/disable sound effects; persisted. | §9.2, §10.4 |
| `CMP-SET-HAPTICS` | Haptics toggle | Optional 10 ms/25 ms haptics; disabled when Reduced Motion or battery-saver is on; persisted. | §9.2, §10.4 |
| `CMP-SET-RMOTION` | Reduced Motion toggle | Crossfades only; screen shake disabled; auto-enabled by `prefers-reduced-motion`; persisted. | §6.5, §9.2, §10.4, §10.6 |
| `CMP-SET-LABELS` | Labels toggle | Shows optional enemy ID labels/tile labels; persisted. | §9.1, §10.4 |
| `CMP-SET-HINT` | Explanatory text | One-line state explanation for disabled Haptics/Reduced Motion effect (copy recommendation). | §9.2, §6.5 |

### Responsive / desktop scaling

- Full-width rows stack vertically; toggles remain ≥44×44 px; at 200% text
  labels and hints wrap and the sheet scrolls vertically (GDD §6.5). Center a
  readable column on desktop (design recommendation); no horizontal scroll.

### Accessibility notes

- Toggles expose switch role and on/off state in accessible names; state is
  shown by position/fill **and** text (`on`/`off`), not color alone (GDD §6.5).
- Haptics disabled state is announced with reason ("unavailable while Reduced
  Motion is on"); keyboard/touch focus order follows visual order; 44 px targets
  (GDD §6.5, §10.6).
- Turning on Reduced Motion immediately applies crossfade-only transitions
  (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Toggles reflect saved values; labels text `on`/`off`. | Design recommendation: 80 ms toggle crossfade (aligned with §6.3 selection); UI tap/select cue (§9.2). |
| Selected | Focused row/toggle ring; screen-reader focus. | Design recommendation: 80 ms highlight (GDD §6.3 selection). |
| Disabled | Haptics dimmed/disabled when Reduced Motion or battery-saver is on, with explanatory text; persisted value retained or forced off per implementation (recommendation: GDD §9.2 says disabled, UI reflects disabled). | Static/dim; announcement. |
| Lethal | N/A — settings have no combat state. | N/A |
| Locked | N/A — all five settings available whenever sheet is open. | N/A |

---

## 6. Rules Ledger — `SCR-LEDGER`

**GDD source:** §6.4 (persistent `?`, searchable tabs Basics/Spells/Enemies/
Stars/Controls, full rules reference, spell/enemy cards), §6.1 (spell tooltip),
§5.6 (spells), §5.8 (enemies), §5.11 (stars), §6.2 (controls), §6.5
(accessibility), §9.1 (visuals), §10.2 (overlays/help).

**Purpose:** in-game rules reference opened from persistent `?`. Five searchable
tabs: **Basics**, **Spells**, **Enemies**, **Stars**, **Controls**. Includes
spell cards, enemy cards, and the one-line tooltips used on spell cards. Opening
the ledger is non-destructive and returns to the exact game state.

**Entry:** persistent `?` in HUD top corner, Level Select help, Pause menu (GDD
§6.4; placement in other views by recommendation). **Exit:** Close/Back to
opener.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ [?] RULES LEDGER          [Close X]  │  CMP-LEDGER-HEADER
│ [ Search rules...            ]       │  CMP-LEDGER-SEARCH (rec. style)
│ [Basics][Spells][Enemies][Stars]     │  CMP-LEDGER-TABS (5 tabs;
│ [Controls]                            │   wrap at 200% text)
│ ─────────────────────────────────── │
│ SPELLS                         │     │  CMP-LEDGER-CONTENT
│ ┌─ Bolt ────────────────────┐ │     │  CMP-LEDGER-CARD-SPELL
│ │ All wizards · enemy ≤3    │ │     │
│ │ 1 damage, no push         │ │     │
│ └───────────────────────────┘ │     │
│ ┌─ Gale ────────────────────┐ │     │
│ │ Gust · enemy ≤3 · dir N/E/S/W│   │
│ │ push P=2 (Mite/Spitter), P=1 (Brute)│
│ └───────────────────────────┘ │     │
│ ┌─ Swap ────────────────────┐ │     │
│ │ Slipp · any other unit ≤3  │ │     │
│ │ exchange tiles, no damage  │ │     │
│ └───────────────────────────┘ │     │
│ ┌─ Ward ────────────────────┐ │     │
│ │ Bram · empty Floor ≤3      │ │     │
│ │ 1-turn wall; blocks LOS;   │ │     │
│ │ breaks on push; expires    │ │     │
│ └───────────────────────────┘ │     │
└──────────────────────────────────────┘
```

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-LEDGER-HEADER` | Header + Close | "Rules Ledger"; Close returns to opener preserving state. | §6.4, §10.2 |
| `CMP-LEDGER-SEARCH` | Search | Filters/selects rules across searchable tabs (GDD §6.4 requires searchable tabs; exact search UI is a design recommendation). | §6.4 |
| `CMP-LEDGER-TABS` | Five tabs | `Basics`, `Spells`, `Enemies`, `Stars`, `Controls`. All five present; wrap/stack at 200% text rather than clip. | §6.4 |
| `CMP-LEDGER-CARD-SPELL` | Spell cards | Bolt, Gale, Swap, Ward with target, range ≤3, effect, owner. One-line tooltip text is shared with HUD spell tray. | §6.4, §6.1, §5.6 |
| `CMP-LEDGER-CARD-ENEMY` | Enemy cards | Mite, Spitter, Brute with HP, movement/attack, special rules, silhouettes/HP pips. | §6.4, §5.8, §9.1 |
| `CMP-LEDGER-TAB-BASICS` | Basics tab | Core rules summary: 5×5 board and coordinates, spell range/terrain rules, push/collision priority, Ward expiry, enemy order (Brute → Spitter → Mite; top-to-bottom, left-to-right), Spitter LOS, Undo/Rewind. | GDD §5, §6.4 |
| `CMP-LEDGER-TAB-STARS` | Stars tab | ★ Breach Sealed (win), ★★ Under Par (`T ≤ Par`), ★★★ Flawless Ward (zero Core damage); Rewinds/Undo never affect stars. | §5.11, §6.4 |
| `CMP-LEDGER-TAB-CONTROLS` | Controls tab | Tap/tap-again flow, optional Gale drag, Undo/Rewind (2 charges), End Turn preview, 44 px targets, one-handed layout. | §6.2, §5.10, §6.5 |

**Spell card reference (GDD §5.6):**

| Spell | Owner | Target | Range | Effect |
|---|---|---|---|---|
| Bolt | All wizards | Any living enemy | ≤3 | Deal 1 damage, no push. |
| Gale | Gust | Any living enemy + cardinal N/E/S/W | ≤3 | Push with §5.7 algorithm, budget P=2 for Mite/Spitter, P=1 for Brute. |
| Swap | Slipp | Any other living unit (current squad wizard or enemy); not self | ≤3 | Exchange tiles; no damage; no hazard triggers; budgets stay with wizards. |
| Ward | Bram | Empty Floor tile | ≤3 | Create one-turn Ward wall; blocks movement and Spitter LOS; push removes it + deals 1 damage; expires start of next player turn. |

**Enemy card reference (GDD §5.8):**

| Enemy | HP | Movement / attack | One special rule |
|---|---|---|---|
| Mite | 1 | Greedy 1 step toward Core; Bite Core −1 if adjacent at start of action. | Dies to any damage or Rift. |
| Spitter | 2 | Stationary; Spit Core −1 along clear orthogonal line (no move if blocked). | LOS blocked only by permanent Walls, Wards, and wizards; Rifts/other enemies do not block. |
| Brute | 4 | Greedy 1 step toward Core; Smash Core −2 if adjacent at start of action. | Heavy: Gale push budget 1 instead of 2. |

### Responsive / desktop scaling

- Full-screen overlay scrollable vertically; tab bar wraps onto two lines at
  200% text rather than clipping (GDD §6.5). Cards single-column on 360 px; on
  desktop constrain text column width for readability (design recommendation).
- Tabs and Close are ≥44×44 px; no horizontal scroll.

### Accessibility notes

- Semantic tab/tabpanel roles with selected state exposed; search field labeled;
  cards use headings so screen-reader navigation works (design recommendation
  for roles, labels required by §10.6).
- Enemy and spell identity uses silhouette/icon + name + stats, never color
  alone (GDD §6.5, §9.1).
- Ledger content is text, reflows at 200% text, and opening/closing does not
  mutate game state (GDD §6.5).
- Reduced Motion: tab switches use crossfades only; no slide motion required
  (GDD §6.5). **Design recommendation:** 80–150 ms crossfade for tab change.

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Basics tab open by default (design recommendation); content readable. | Design recommendation: 150 ms crossfade on open. |
| Selected | Active tab underlined/filled with shape indicator; expanded card/focus ring. | Design recommendation: 80 ms highlight (aligned with GDD §6.3 selection). |
| Disabled | No rules content is disabled; search clear control disabled when search is empty if present (design recommendation). | Static. |
| Lethal | N/A — reference content only. | N/A |
| Locked | N/A — all five tabs and all spell/enemy cards are always available. | N/A |

---

## 7. First-Time Enemy Card — `SCR-ENEMYCARD`

**GDD source:** §6.4 (first-time enemy types show a one-time card: name, HP,
attack, one special rule), §5.8 (enemy stats), §6.3 (timings), §6.5
(accessibility), §9.1 (visual identity), §10.2 (tutorial/overlays).

**Purpose:** one-time card the first time each enemy type appears on the board
(Mite in L1, Spitter in L2, Brute in L3), showing name, HP, attack, and one
special rule. Card presentation/dismiss timing where GDD is silent is a design
recommendation.

**Entry:** first time the enemy type appears on the board (e.g., level start/
first reveal). **Exit:** Dismiss/tap to close; returns to `SCR-HUD` with game
state intact. Card is never shown again for that enemy type (one-time).

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│  HUD dimmed/behind (state unchanged) │
│  ┌────────────────────────────────┐  │ CMP-EC-CARD
│  │ NEW BREACHING: BRUTE       [X] │  │
│  │ [silhouette: blocky forearms]  │  │ CMP-EC-ART (silhouette/HP pips)
│  │ HP: ● ● ● ●  (4)               │  │ CMP-EC-HP
│  │ Attack: Smash Core −2          │  │ CMP-EC-ATTACK
│  │  (adjacent at start of action) │  │
│  │ Special: Heavy — Gale pushes   │  │ CMP-EC-SPECIAL
│  │  it only 1 tile.               │  │
│  │              [Dismiss]         │  │ CMP-EC-DISMISS
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

**Card content by enemy (GDD §5.8):**

| Enemy | HP | Attack | One special rule |
|---|---|---|---|
| Mite | 1 | Bite: Core −1 if adjacent at start of action | Dies to any single damage or Rift. |
| Spitter | 2 | Spit: Core −1 along clear orthogonal line | LOS blocked only by permanent Walls, Wards, and wizards. |
| Brute | 4 | Smash: Core −2 if adjacent at start of action | Heavy: Gale push budget is 1 instead of 2. |

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-EC-CARD` | Card container | One-time informational card; dismissible; does not alter board state. | §6.4; modal styling recommendation |
| `CMP-EC-ART` | Silhouette/HP visual | Enemy silhouette distinct per type; HP pips/segmented pips (1/2/4). | §9.1, §5.8 |
| `CMP-EC-HP` | HP value | Numeric HP + pips. | §5.8, §6.4 |
| `CMP-EC-ATTACK` | Attack | Name/effect and Core damage value. | §5.8, §6.4 |
| `CMP-EC-SPECIAL` | Special rule | One special rule line per enemy. | §6.4, §5.8 |
| `CMP-EC-DISMISS` | Dismiss | Closes card; ≥44×44 px; tap anywhere dismiss is a recommendation. | §6.4, §6.5 |

### Responsive / desktop scaling

- Card fits within 360×640 with safe-area padding and wraps text at 200% text;
  card scrolls vertically if content exceeds viewport (GDD §6.5).
- On desktop/tablet, card remains readable width, centered over board (design
  recommendation); no horizontal scroll.

### Accessibility notes

- Card exposes enemy name, HP, attack, and special rule as text; not reliant on
  silhouette/color alone (GDD §6.5).
- Dismiss ≥44×44 px and screen-reader labeled; focus enters card (recommendation).
  Reduced Motion: crossfade only (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Card content visible; Dismiss ready. | Design recommendation: 150 ms crossfade open (aligned with §6.3 turn transition); Reduced Motion crossfade. |
| Selected | Focused Dismiss/card outline ring. | Design recommendation: 80 ms highlight (GDD §6.3 selection). |
| Disabled | Dismiss is never disabled; card cannot block progress if no action needed. | N/A |
| Lethal | N/A — informational card. | N/A |
| Locked | Already-seen enemy type suppresses the card (one-time state); no re-show control. | Static; no motion. |

---

## 8. Coach Marks and Quips — `SCR-COACH`

**GDD source:** §6.4 (coach marks table per level, dismissible one line each,
L4–L5 no forced coach marks, quips auto-dismiss), §4 (quip rules), §6.3
(timings), §6.5 (accessibility), §9.1 (visuals), §10.2 (tutorial module).

**Purpose:** teach mechanics through the five levels themselves (no modal
tutorial dump, GDD §6.4). Dismissible one-line coach marks appear per the GDD
L1–L3 lists; L4–L5 have no forced coach marks and rely on contextual `?` to
open the Rules Ledger. Quips appear as small speech bubbles at level start and
auto-dismiss after 2.5 s or on first tap (GDD §6.4).

**Entry:** level start / first-time mechanic trigger. **Exit:** dismissal
(tap/X); quip auto-dismiss 2.5 s or first tap. Returns to `SCR-HUD`.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│ L1 · FIRST SPARK          TURN 1 / 2 │
│ CORE ● ● ● 3/3           ★ ★ ★      │
│                                      │
│     [board with Gust highlighted]    │ CMP-COACH-ANCHOR
│  ┌────────────────────────────────┐  │ CMP-COACH-BUBBLE
│  │ "Tap Gust, then tap a blue tile│  │ (one line, dismissible)
│  │  to move or a spell to cast."  │  │
│  │                    [Dismiss X] │  │ CMP-COACH-DISMISS
│  └────────────────────────────────┘  │
│                                      │
│  [CMP-HUD-QUIP] speech bubble ≤70ch  │ auto-dismiss 2.5s / first tap
│                                      │
└──────────────────────────────────────┘
```

**Coach-mark copy (exact one-line lists from GDD §6.4):**

- **L1:** "Tap Gust, then tap a blue tile to move or a spell to cast." ·
  "Enemies will do exactly what the preview shows." · "Bolt deals 1 damage.
  Gale pushes." · "End Turn shows the exact Core damage."
- **L2:** "Slipp's Swap trades places with any unit within 3 tiles. Walls don't
  matter." · "Spitters shoot along a row or column unless a wall, Ward, or
  wizard blocks the line." · "Rifts destroy any enemy pushed into them, no
  matter how much HP it has."
- **L3:** "Bram's Ward is a wall for one enemy phase. It blocks Spitters and
  stops pushes." · "Brutes are Heavy: Gale moves them only 1 tile." · "Brutes
  smash the Core for 2. Do not let one stand next to it."
- **L4–L5:** No forced coach marks; contextual `?` opens the full Rules Ledger.

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-COACH-ANCHOR` | Highlight anchor | Outlines/highlights the referenced control/board element (e.g., Gust chip, blue tiles, End Turn). | §6.4; visual style recommendation |
| `CMP-COACH-BUBBLE` | Coach bubble | One-line dismissible text tied to the step; tapping anchor/next step advances. | §6.4 |
| `CMP-COACH-DISMISS` | Dismiss control | Explicit dismiss ≥44×44 px; first tap may also dismiss quip. | §6.4, §6.5 |
| `CMP-HUD-QUIP` | Quip bubble | Level-open/first-time speech bubble (<70 chars); auto-dismiss 2.5 s or first tap; paper-pop sound optional. | §4, §6.4, §9.2 |

### Responsive / desktop scaling

- Bubble anchors near highlighted control without covering board-critical
  intent badges; text wraps at 200% text and pushes layout rather than clipping
  (GDD §6.5; placement near anchor is a design recommendation).
- Desktop: same bubble anchored to scaled control within centered column;
  no horizontal scroll.

### Accessibility notes

- Coach text is real readable text with accessible association to the
  highlighted control (design recommendation for live-region/description
  linkage); dismiss button ≥44 px and labeled (GDD §6.5, §10.6).
- One-line copy is short; no motion-only instruction; Reduced Motion: highlight
  uses outline/crossfade, no pulsing slide (GDD §6.5).
- Sound-independent: quip text visible even when audio/haptics off (GDD §6.5,
  §9.2).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Coach mark/quip visible; board remains interactive per flow. | Quip auto-dismiss 2.5 s (GDD §6.4); design recommendation: 150 ms crossfade in/out. |
| Selected | Focused/highlighted anchor control with outline ring. | Design recommendation: 80 ms highlight (aligned with GDD §6.3 select). |
| Disabled | N/A — coach marks dismissible, not disabled. | N/A |
| Lethal | N/A — onboarding overlay. | N/A |
| Locked | Already-dismissed/first-time-completed marks do not reappear; L4–L5 forced marks locked off (no forced coach marks). | Static; no motion. |

---

## 9. Victory Card — `SCR-VICTORY`

**GDD source:** §5.11 (victory triggers immediately; stars), §8 (best result
saved, share string, Web Share API/clipboard, level unlock), §7.8 (L5 completion
to Ward Secured), §6.3 (600 ms victory overlay), §6.5 (accessibility), §9.1
(visuals), §10.2 (overlays), §10.4 (saved best result).

**Purpose:** shown when the last enemy is removed during the Player Phase (no
End Turn required). Shows earned stars, turns, Core HP, and a copyable share
string; offers Replay, Next, and Level Select. Winning unlocks the next level
(GDD §8). For L5, clearing shows the "Ward Secured" completion card (GDD §7.8).

**Entry:** immediate victory from `SCR-HUD`/`SCR-TARGET` (GDD §5.11).
**Exit:** Replay resets/replays current level; Next loads the next unlocked
level (for L1–L4); Level Select returns to `SCR-LS`. On L5, proceed to
`SCR-WARD-SECURED`.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│                                      │
│  ┌────────────────────────────────┐  │ CMP-VIC-CARD
│  │ VICTORY — LEVEL 3              │  │
│  │        ★  ★  ★                 │  │ CMP-VIC-STARS
│  │  3 of 3 stars                  │  │
│  │  Turns: 3 / Par 3              │  │ CMP-VIC-STATS
│  │  Core: 4 / 4                   │  │
│  ├────────────────────────────────┤  │
│  │ WIZBREACH L3 ★★★ 3 turns ·      │  │ CMP-VIC-SHARE-STRING
│  │ Core 4/4 · 0 rewinds   [Share] │  │ CMP-VIC-SHARE
│  ├────────────────────────────────┤  │
│  │ [Replay] [Next] [Level Select] │  │ CMP-VIC-ACTIONS
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

*(The share-string wireframe illustrates a 3★ result; the star glyphs reflect the
1–3 stars actually earned.)*

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-VIC-CARD` | Card container | Victory overlay over board; 600 ms wave + star stamps / Reduced Motion crossfade. | §6.3, §10.2 |
| `CMP-VIC-STARS` | Star display | 3 star slots filled per §5.11 conditions; numeric count (`N of 3`). Always at least 1 star on victory. | §5.11 |
| `CMP-VIC-STATS` | Stats | Turns `T` / Par; Core `HP / start HP`. Best results saved. | §5.11, §8 |
| `CMP-VIC-SHARE-STRING` | Share string | Format per GDD §8 example: `WIZBREACH L{n} {stars} {T} turns · Core {HP}/{max} · {R} rewinds`, where `{stars}` renders the earned star glyphs (1–3: `★`, `★★`, `★★★`; the GDD §8 example shows `L5 ★★★`); no personal data. Copy via Web Share API when available, clipboard otherwise. | §8 |
| `CMP-VIC-SHARE` | Share button | Copies/shares the string; ≥44×44 px; labeled. | §8, §6.5 |
| `CMP-VIC-REPLAY` | Replay | Replay the current level; best stars unaffected. | §8; button layout recommendation |
| `CMP-VIC-NEXT` | Next | Loads next level (unlocked by win); for L5 the flow goes to Ward Secured. | §8, §7.8 |
| `CMP-VIC-LEVELS` | Level Select | Returns to `SCR-LS`. | §8; layout recommendation |

### Responsive / desktop scaling

- Card centered, buttons stack/wrap and remain ≥44 px; at 200% text share
  string wraps and buttons stack without clipping (GDD §6.5).
- Desktop: center modal over scaled board; no horizontal scroll (design
  recommendation).

### Accessibility notes

- Stars shown by filled shape + numeric count + labels; turns/Core shown as
  text, not icons alone (GDD §6.5). Share string is selectable/readable text.
- Focus moves to card on open; buttons ≥44 px with labels (GDD §6.5, §10.6).
- Reduced Motion: overlay is crossfade only, star stamps static (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Card visible with earned stars/stats; Replay/Next/Level Select actionable. | 600 ms overlay (GDD §6.3); Reduced Motion crossfade. |
| Selected | Focused button/star row highlight ring. | Design recommendation: 80 ms highlight (aligned with §6.3 selection). |
| Disabled | Share button disabled if neither Web Share API nor clipboard is available (design recommendation; GDD specifies fallback, not failure UI). | Static. |
| Lethal | N/A — victory state. | N/A |
| Locked | On L5, Next is replaced by the Ward Secured completion transition (no next level in v1); Replay/L5 replay remains available via Level Select. | 600 ms overlay transition (GDD §6.3). |

---

## 10. Defeat Card — `SCR-DEFEAT`

**GDD source:** §5.10 (Defeat screen offers Rewind when charges remain plus
Retry and Level Select; no charges → only Retry and Level Select; Rewind
restores `S_T`), §5.11 (immediate defeat at Core 0; remaining enemies stop),
§6.3 (600 ms defeat overlay), §6.5 (accessibility), §9.1 (Core dims + dust),
§10.2 (overlays), §10.4 (activeAttempt cleared on defeat-retry).

**Purpose:** shown immediately when Core HP reaches 0 during enemy phase. Offers
**Rewind** only when charges remain, and **Retry** + **Level Select** at all
times. Rewind restores the start of the turn whose End Turn caused the defeat
(`S_T`) and costs one of the 2 charges (GDD §5.10).

**Entry:** immediate defeat in enemy phase from `SCR-HUD`. **Exit:** Rewind
(if charges remain) returns to `SCR-HUD` at `S_T`; Retry resets level to initial
state with 2 Rewinds and empty Undo history; Level Select returns to `SCR-LS`.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│  board dimmed; Core dims + dust      │
│  ┌────────────────────────────────┐  │ CMP-DEF-CARD
│  │ DEFEAT — CORE BREACHED         │  │
│  │ Core: 0 / 4                    │  │ CMP-DEF-STATS
│  │ Turn 3 · Par 3                 │  │
│  ├────────────────────────────────┤  │
│  │ [Rewind (1)]  ← only if >0     │  │ CMP-DEF-REWIND
│  │ [Retry]       [Level Select]   │  │ CMP-DEF-RETRY / LEVELS
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-DEF-CARD` | Card container | Defeat overlay; Core dims + dust 600 ms / crossfade under Reduced Motion. | §6.3, §9.1 |
| `CMP-DEF-STATS` | Stats | Core HP `0 / max` (numeric) and turn/Par. | §5.11; stats display recommendation |
| `CMP-DEF-REWIND` | Rewind | Offered only when Rewind charges remain; costs 1 charge; restores `S_T` (start of turn whose End Turn caused defeat); Undo history empty for restored turn. | §5.10 |
| `CMP-DEF-RETRY` | Retry | Resets current level to initial state with 2 Rewinds and empty Undo history; best stars unaffected. Always offered. | §5.10 |
| `CMP-DEF-LEVELS` | Level Select | Returns to `SCR-LS`; always offered. | §5.10 |

### Responsive / desktop scaling

- Card centered with buttons wrapping/stacking; at 200% text all text wraps and
  card scrolls vertically (GDD §6.5); controls remain ≥44 px.
- Desktop: centered modal over scaled board (design recommendation); no
  horizontal scroll.

### Accessibility notes

- Defeat communicated by text ("Core breached"/Core 0/max) + Core visual, not
  color alone (GDD §6.5). Rewind absence at 0 charges is announced by omission
  and label; when present, accessible name states charges remaining and what it
  restores (design recommendation).
- Focus enters card on open; buttons ≥44 px, labeled (GDD §6.5, §10.6).
- Reduced Motion: crossfade only; no shake (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Card with Retry/Level Select; Rewind shown only when charges >0. | 600 ms defeat overlay (GDD §6.3); Reduced Motion crossfade. |
| Selected | Focused button highlight ring. | Design recommendation: 80 ms highlight (aligned with GDD §6.3 selection). |
| Disabled | Rewind is not offered (omitted) when 0 charges remain (GDD §5.10); no disabled Rewind control. | Static/omitted. |
| Lethal | Defeat itself arose from lethal Core damage (Core reached 0); card uses defeat visuals (Core dims + dust). | 600 ms overlay (GDD §6.3). |
| Locked | During enemy phase before defeat resolves, Rewind disabled; defeat screen appears immediately after resolution. | Enemy attack 260 ms; overlay 600 ms (GDD §6.3). |

---

## 11. "Ward Secured" Completion — `SCR-WARD-SECURED`

**GDD source:** §7.8 (clearing Level 5 shows "Ward Secured" card with total
stars out of 15 and time, then unlocks Level Select for replay and Gilded Ward
palette if all 15 stars earned; no further levels/modes in v1), §8 (reward
Gilded Ward palette, no gameplay power), §5.11 (stars), §6.3 (overlay timings),
§6.5 (accessibility), §9.1 (Gilded Ward gold-tinted Core/UI trim), §10.2
(overlays).

**Purpose:** campaign completion card shown after clearing Level 5. Displays
total stars out of 15 and time; unlocks Level Select for replay; unlocks the
cosmetic **Gilded Ward** palette only when all 15 stars are earned. No further
levels or modes exist in v1.

**Entry:** clearing Level 5. **Exit:** Level Select (replay); Gilded Ward
status reflects locked/unlocked requirement.

### 360×640 wireframe

```text
┌──────────────────────────────────────┐ 360×640 baseline
│  ┌────────────────────────────────┐  │ CMP-WARD-CARD
│  │ WARD SECURED                   │  │
│  │ Total stars: ★ 15 / 15         │  │ CMP-WARD-TOTAL
│  │ Time: 00:00:00  (format rec.)  │  │ CMP-WARD-TIME
│  ├────────────────────────────────┤  │
│  │ Gilded Ward: ◆ UNLOCKED        │  │ CMP-WARD-REWARD
│  │ Gold-tinted Core + UI trim     │  │ CMP-WARD-REWARD-DETAIL
│  │ (cosmetic only, no gameplay)   │  │
│  │ [swatch: locked/unlocked state]│  │
│  ├────────────────────────────────┤  │
│  │ [Level Select]                 │  │ CMP-WARD-LEVELS
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

When fewer than 15 stars are earned, `CMP-WARD-REWARD` shows the locked state:
"Gilded Ward — locked (requires 15 / 15 stars)", with current total stars; the
card still shows total stars/time and Level Select. No further levels/modes are
teased or added (GDD §7.8).

### Component inventory

| ID | Component | Content / behavior | Source |
|---|---|---|---|
| `CMP-WARD-CARD` | Completion card | "Ward Secured" card; layout is a design recommendation, content is GDD §7.8. | §7.8, §10.2 |
| `CMP-WARD-TOTAL` | Total stars | Numeric `N / 15` plus star slots. | §7.8 |
| `CMP-WARD-TIME` | Time | Total time display; exact format is a design recommendation since GDD §7.8 specifies "time" without format. | §7.8 |
| `CMP-WARD-REWARD` | Gilded Ward status | Locked with requirement when total <15; unlocked state when 15/15; cosmetic gold-tinted Core and UI trim, no gameplay power. | §7.8, §8, §9.1 |
| `CMP-WARD-LEVELS` | Level Select | Primary action returns to `SCR-LS` for replay. | §7.8 |

### Responsive / desktop scaling

- Card centered with safe-area padding; at 200% text stars/time/reward wrap and
  card scrolls vertically (GDD §6.5); Level Select button ≥44 px.
- Desktop: centered card over dimmed background; no horizontal scroll (design
  recommendation).

### Accessibility notes

- Total stars and time are numeric text alongside visuals; Gilded Ward state
  uses text + icon/shape, not color alone (GDD §6.5). The card announces total
  stars and whether the reward unlocked or the requirement remaining
  (recommendation for labeling; content per §7.8).
- Level Select ≥44 px, labeled; focus enters card (GDD §6.5, §10.6).
- Reduced Motion: crossfade only; static star/score presentation (GDD §6.5).

### Interactive states and touch feedback

| State | Presentation | Timing |
|---|---|---|
| Default | Card visible with total stars and time; Level Select available. | Design recommendation: 600 ms overlay aligned with victory overlay (GDD §6.3); Reduced Motion crossfade. |
| Selected | Focused Level Select button highlight ring. | Design recommendation: 80 ms highlight (aligned with §6.3 selection). |
| Disabled | N/A — Level Select always available. | N/A |
| Lethal | N/A — completion state. | N/A |
| Locked | Gilded Ward reward shown locked until all 15 stars earned, with requirement text; card still shows total stars/time and Level Select. | Static reward state; overlay 600 ms (GDD §6.3). |

---

## Traceability and verification checklist

### View → GDD source traceability

| View ID | View | GDD sources cited in this document |
|---|---|---|
| `SCR-LS` | Level Select | §8, §7.2, §7.8, §6.4, §6.5, §9.1, §10.2 |
| `SCR-HUD` | Gameplay HUD | §6.1, §6.2, §6.3, §6.4, §6.5, §5.9, §5.11, §9.1, §10.2 |
| `SCR-TARGET` | Selection, targeting & preview | §6.2, §6.3, §5.9, §5.10, §5.11, §5.6, §6.5, §10.2 |
| `SCR-PAUSE` | Pause menu | §5.10, §6.3, §6.5, §9.1, §10.2, §10.4 |
| `SCR-SETTINGS` | Settings sheet | §10.4, §9.2, §6.5, §6.3, §9.1, §10.2 |
| `SCR-LEDGER` | Rules Ledger | §6.4, §6.1, §5.6, §5.8, §5.11, §6.2, §6.5, §9.1, §10.2 |
| `SCR-ENEMYCARD` | First-time enemy card | §6.4, §5.8, §6.3, §6.5, §9.1, §10.2 |
| `SCR-COACH` | Coach marks and quips | §6.4, §4, §6.3, §6.5, §9.1, §10.2 |
| `SCR-VICTORY` | Victory card | §5.11, §8, §7.8, §6.3, §6.5, §9.1, §10.2, §10.4 |
| `SCR-DEFEAT` | Defeat card | §5.10, §5.11, §6.3, §6.5, §9.1, §10.2, §10.4 |
| `SCR-WARD-SECURED` | "Ward Secured" completion | §7.8, §8, §5.11, §6.3, §6.5, §9.1, §10.2 |

### GDD consistency checklist

- [x] **Entry view:** explicitly Level Select, no separate title screen (§8).
- [x] **Inventory covers required views:** Level Select; gameplay HUD; wizard
  selection, targeting, and preview drawer; pause/settings; Rules Ledger with
  spell and enemy cards; first-time enemy card and coach marks; victory; defeat;
  "Ward Secured" completion with Gilded Ward reward.
- [x] **Every view** has purpose, entry/exit, 360×640 wireframe, named component
  inventory, responsive/desktop scaling, accessibility notes, and interactive
  states (default, selected, disabled, lethal, locked) with GDD timing mapping.
- [x] **Counts/labels match GDD:** 5×5 board; 3 wizards (Gust, Slipp, Bram);
  4 spells (Bolt, Gale, Swap, Ward); 3 enemy types (Mite, Spitter, Brute);
  3 stars per level / 15 total; 2 Rewinds; `End Turn · Core −0 (Safe)` /
  `End Turn · Core −1` / lethal warning; five ledger tabs (Basics, Spells,
  Enemies, Stars, Controls); 44 px touch targets; one-handed bottom actions;
  Reduced Motion; color-independent cues; 200% text reflow; no timed input,
  flashing above 3 Hz, or motion essential to understanding (§6.5).
- [x] **No new mechanics, views, or v1 non-goals:** only GDD-implied screens and
  states; no extra levels/modes, upgrades, accounts, backend, or extra content.
- [x] **GDD-silent visual/layout details** are marked **Design recommendation
  (not normative)** (e.g., exact overlay positioning, typeface, transition
  durations not listed in §6.3, time format, pause/settings placement,
  Level Select total-stars header and Gilded Ward status display, share-string
  star glyphs reflecting earned stars).
- [x] **Document-only change:** `docs/ux-concept.md` and this link in
  `docs/README.md`; no image assets, application code, rules data, tools, or
  factory files.
