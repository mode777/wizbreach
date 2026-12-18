---
name: "WIZBREACH — Arcane Municipal Tactics"
description: "Dark-mode tactical puzzle design system pairing deep indigo-violet void surfaces with warm sandstone, wizard teal, amber Core gold, and high-contrast vermilion danger cues."
---

## Overview

WIZBREACH is a portrait-first, one-handed 5×5 isometric tactical puzzle game with a **dry, warm municipal fantasy** voice. The interface pairs a deep indigo–blue-violet void backdrop with tactile slate-indigo HUD cards, warm amber Core indicators, and teal wizard accents. Every state is legible without color alone—combining distinct silhouettes, numeric labels, and icon/shape badges—while keeping primary controls within the bottom 25% of the viewport for effortless thumb reach.

## Colors

The system operates in **dark mode** to anchor the luminous isometric board in a deep indigo void (`#131028`). Mode-specific semantic roles use the `dark` group, while fixed board/entity materials (sandstone floor, slate walls, violet Rifts, mint Ward glass, vermilion danger) sit at the top level of `colors`.

- **Primary (Wizard Teal):** `#4FDBC8` — active wizard selection, legal move highlights, and primary safe actions.
- **Secondary (Core Amber / Gold):** `#FFB95F` — Core HP, earned stars, Par indicators, and the Gilded Ward reward.
- **Tertiary (Enemy Coral / Magenta):** `#FFB3B6` — enemy identity, HP pips, and threat markers.
- **Error / Lethal (Vermilion):** `#FFB4AB` / `#93000A` — reserved strictly for Core damage numbers, attack badges, and the lethal End Turn state.

```yaml
colors:
  sandstone: "#C88A5B"
  terracotta: "#A86A42"
  wall-slate: "#4E5B6E"
  wall-cap: "#8B9BB0"
  rift-rim: "#8B5CF6"
  rift-core: "#0B0914"
  ward-mint: "#34D399"
  bolt-gold: "#FDE68A"
  danger-vermilion: "#EF4444"
  dark:
    primary: "#4FDBC8"
    on-primary: "#003731"
    primary-container: "#14B8A6"
    on-primary-container: "#00201C"
    secondary: "#FFB95F"
    on-secondary: "#472A00"
    secondary-container: "#EE9800"
    on-secondary-container: "#2A1700"
    tertiary: "#FFB3B6"
    on-tertiary: "#68001A"
    tertiary-container: "#E6224B"
    on-tertiary-container: "#070707"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#131028"
    on-background: "#E5DEFF"
    surface: "#131028"
    surface-dim: "#0E0B22"
    surface-bright: "#393650"
    surface-container-lowest: "#0E0B22"
    surface-container-low: "#1B1830"
    surface-container: "#201D35"
    surface-container-high: "#2A2740"
    surface-container-highest: "#35324B"
    on-surface: "#E5DEFF"
    surface-variant: "#3C4947"
    on-surface-variant: "#BBCAC6"
    outline: "#859490"
    outline-variant: "#3C4947"
    inverse-surface: "#E5DEFF"
    inverse-on-surface: "#312D46"
    inverse-primary: "#006B5F"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Solway** brings warm, approachable slab-serif character to level titles and headers, **Lato** ensures crisp legibility for HUD controls and rules copy at 200% zoom, and **Source Code Pro** renders tabular turn counters, HP ratios, and tile coordinates (`C2`, `Core −1`). Every level above `32px` defines a `-mobile` counterpart.

```yaml
typography:
  display-lg:
    fontFamily: "Solway"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Solway"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Solway"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Solway"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

WIZBREACH uses a **360×640 CSS px portrait baseline** that scales cleanly to 390×844, 412×915, tablet (768×1024), and desktop (1280×800) by centering a capped portrait column (`max-w-[480px]`) over the indigo void without horizontal scroll or HUD overlap. All interactive controls meet a **44×44 CSS px** minimum touch target, with primary gameplay actions anchored in the bottom 25% of the screen.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** (`surface` `#131028` → `surface-container-low` `#1B1830` → `surface-container` `#201D35` → `surface-container-high` `#2A2740`) paired with crisp `1px` `outline-variant` (`#3C4947`) borders. Selected units and active cards elevate via bright `2px` `primary` or `secondary` rings rather than heavy drop shadows.

## Shapes

Tactile, beveled-stone geometry: cards and trays use `12px` (`md`) corners, buttons and spell cards use `8px` (`DEFAULT`) corners, and status pips/chips use `full` pill radii.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, deterministic, and never gates player input. Under **Reduced Motion**, all slides become instant crossfades and screen shake is disabled.

```yaml
motion:
  select-unit:
    duration: 80ms
    delay: 0ms
    timingFunction: ease-out
  turn-transition:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-in-out
  overlay-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  end-card:
    duration: 600ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is **dry, warm municipal fantasy**—treating arcane breaches like city infrastructure maintenance.
- **Capitalisation:** Sentence case for all buttons and descriptions; uppercase tracking only for compact HUD labels (`TURN 2 / 3`, `CORE 4/4`).
- **Labels:** Explicit outcome labels (`End Turn · Core −0 (Safe)`, `Clear L1 to unlock`, `Rewind (2)`).
- **Numbers:** Always use `tabular-nums` for HP, turns, stars, and damage predictions.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
