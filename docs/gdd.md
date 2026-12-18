# WIZBREACH — Game Design Document

**Version:** 1.0 · Vertical Slice  
**Date:** 18 December 2026  
**Genre:** Turn-based deterministic tactics puzzle  
**Platform:** Mobile web browsers (portrait-first PWA); playable on desktop browsers  
**Status:** Design-complete for a five-level vertical slice. Rules engine and verified walkthroughs live in `tools/`.

> **Repository note:** This document lives at `docs/gdd.md`. All `tools/...` paths and commands below are relative to the repository root.

> **Three pocket wizards. One tiny ward. Kick everything into everything else.**

---

## At a Glance

| Item | Summary |
|---|---|
| **Elevator pitch** | *Into the Breach*'s telegraphed, no-RNG defense meets *Tactical Breach Wizards*' knockback slapstick, shrunk to a 5×5 isometric diorama you can finish with one thumb in three minutes. |
| **Player fantasy** | Read a tiny battlefield, spot the chain reaction, and solve it with three perfectly placed spells. |
| **Core loop** | Read intents → position wizards → Bolt / Gale / Swap / Ward → End Turn → watch the exact plan resolve → collect stars. |
| **Board** | Fixed 5×5 isometric board; 3–5 enemies per level; 2–3 turn reference solutions. |
| **Campaign** | 5 handcrafted levels; 10–15 minutes for a first clear; 5–8 minutes on replay. |
| **Content** | 3 wizards, 4 spells (Bolt + 3 signatures), 3 enemy types, 5 board features, 15 stars. |
| **Input** | Tap / tap-again; optional drag or swipe for Gale direction. One-handed portrait play. |
| **Randomness** | None. Perfect information, deterministic outcomes, exact enemy-phase preview. |
| **Persistence** | `localStorage`: best stars, unlocks, settings; optional in-level resume snapshot. |
| **Business** | Free static web release; no ads, IAP, accounts, or backend in v1. |
| **Out of scope for v1** | Multiplayer, 3D, free camera, procedural campaign, meta upgrades, daily-seed mode, localization beyond English. |

---

## 1. High Concept

**WIZBREACH** is a bite-sized tactics puzzle about three municipal battle-mages defending a magical load-bearing pillar called the **Ward Core**. Each level is a single-screen 5×5 isometric diorama with enemies that publicly announce exactly what they will do. The player gets one Move and one Cast per wizard each turn. Spells do not simply deal damage: they shove, swap, and wall. Enemies die by being slammed into walls, Rifts, the Core, or each other.

Every level is authored to be understood in one glance and solved in a few deliberate taps. There is no hit chance, no damage range, no fog of war, and no hidden intent. The game shows the entire enemy phase as a ghost preview before the player commits. Free Undo handles mis-taps, and two Rewind charges per level allow a full turn to be taken back after a mistake. Three stars reward winning, winning within Par, and winning without letting the Core take a single point of damage.

### Player experience goals

- **Clarity before cleverness.** A new player should understand every number on screen within ten seconds.
- **The "I see it!" moment.** Each level should have a readable aha: a vertical line of enemies for one Gale, a Brute trapped between a Rift and an ally, a Swap that both disarms a Spitter and feeds it to a Rift.
- **Tactile slapstick.** Pushes feel physical and funny, not gory.
- **Respect for time.** A level attempt is 2–4 minutes. Trying a new idea costs nothing but taps.
- **Fair failure.** If the Core breaks, the player saw it coming; the preview said so.

### Comparables

| Reference | What WIZBREACH borrows |
|---|---|
| *Into the Breach* | Perfect information; telegraphed enemy actions; tiny grid; pushing enemies into hazards and each other; short runs; full-reset Undo. |
| *Tactical Breach Wizards* | Knockback as the core verb; environmental comedy; dry banter; rewind as a forgiving toy. |
| *Hoplite* / *Hitman GO* | Mobile-first, single-screen tactical readability; every tap is a decision. |

### Unique selling points

1. **A portable hybrid.** *Into the Breach*'s readable defense and *Tactical Breach Wizards*' shove comedy in one 5×5 screen.
2. **Exact ghost previews.** The game pre-simulates the whole sequential enemy phase, so the displayed plan is the literal truth.
3. **Physics-first combat.** Four spells, three of which reposition instead of merely dealing damage; collisions are the main damage engine.
4. **Zero RNG and free Undo.** Every failure is a planning failure, never a dice failure.
5. **Instant-play.** Static web build, under 1.5 MB compressed, portrait, offline-capable after first visit.

---

## 2. Design Pillars & Non-Goals

### Pillars

1. **Every shove is a sentence.** Cause and effect must be obvious from the board: direction, distance, obstacle, result.
2. **No dice, no surprises.** Deterministic rules, sequential enemy phase, exact preview. If something unexpected happens, it is a rules bug.
3. **One screen, one thumb.** No camera controls, no sub-menus deeper than one tap, no HUD on the playfield. The board fits the width of a phone in portrait.
4. **Tiny run, sharp replay.** Levels are 2–3 turn puzzles with multiple valid lines; stars reward efficiency and perfection.
5. **Comedy through physics.** Slapstick is diegetic: enemies bounce, flatten, and fall into Rifts with a comic "plop." No gore.

### Non-goals for v1

- No 3D, free camera, rotation, pinch-zoom, or panning.
- No procedurally generated campaign, roguelite drafting, or persistent upgrades.
- No real-time, timed, or hidden-information mechanics.
- No PvP, accounts, cloud saves, leaderboards, ads, or in-app purchases.
- No deep story mode, voice acting, or cutscenes.
- No level editor, mod support, or localization tooling beyond externalized strings.

---

## 3. Audience, Platform & Scope

### Audience

- **Primary:** Puzzle and tactics players aged 13–45 who play *Into the Breach*, *Tactical Breach Wizards*, *Hoplite*, or mobile logic games during short breaks.
- **Secondary:** Web-toy players arriving from a link or embed who want to understand and finish something satisfying in under fifteen minutes.
- **Accessibility:** Turn-based, untimed, tap-only. Colorblind-safe iconography, reduced-motion mode, and sound-independent feedback are baseline requirements.

### Platform & technical target

- **Primary:** Mobile browsers in portrait orientation; baseline viewport **360×640 CSS px**, scaling up to tablets and desktop.
- **Browsers:** iOS Safari 15+, Android Chrome 100+, current desktop Chrome, Edge, Firefox, Safari.
- **Delivery:** Static PWA hosted on **GitHub Pages** at https://mode777.github.io/wizbreach/ (project site; asset base `/wizbreach/`). Optional "Add to Home Screen." Fully offline after first load (service worker caches all assets).
- **No backend:** Progress and settings live in `localStorage`. No login, no network requests during play.

### Session model

| Session | Target duration |
|---|---|
| One level attempt | 30–90 seconds of interaction, 2–4 minutes including reading and thinking |
| One level with retry / star chase | 3–6 minutes |
| Full five-level first clear | 10–15 minutes |
| Full replay for 15 stars | 5–8 minutes |

### Content budget

| Content | Count | Notes |
|---|---|---|
| Levels | 5 | Handcrafted; L1–L3 teach one mechanic each; L4–L5 test combinations |
| Playable wizards | 3 | Gust, Slipp, Bram; fixed kits, no upgrades |
| Spells | 4 | Bolt (shared), Gale, Swap, Ward |
| Enemy types | 3 | Mite, Spitter, Brute |
| Board features | 5 | Floor, Wall, Rift, Core, Ward |
| Stars | 15 | 3 per level; best result saved |
| Tilesets | 1 | One "Sunken Ward" diorama set |
| Music tracks | 2 | Menu/ambient loop + one gameplay loop (short, loopable) |
| Quip lines | ~20 | Text speech bubbles, no voice |

---

## 4. Fiction, Tone & Characters

### World in one paragraph

The **Municipal Ward Authority** maintains the city's invisible infrastructure: aqueducts, streetlamps, and load-bearing **Ward Cores**. Cores leak mana, which attracts **Breachlings** — small, hungry creatures that chew on reality. When a Core is threatened, the Authority sends in **breach mages** as astral projections. Projections cannot be hurt, only embarrassed. The Core can be broken, though. That is the part the mages worry about.

### Tone

Dry, warm, municipal fantasy. The wizards treat apocalyptic breaches like a Tuesday work order. Enemies are pests, not monsters: they get launched, flattened, plinked, and swept into Rifts with cartoon timing. Speech bubbles are short (one line, under 70 characters) and appear only at level start or on a first-time mechanic.

### The squad

| Wizard | Role | Signature | Personality | Sample quip |
|---|---|---|---|---|
| **Gust** | Pusher | **Gale** | Enthusiastic union mover. Solves problems by making them someone else's problem. | "I've got one setting: shove." |
| **Slipp** | Repositioner | **Swap** | Unbothered lateral thinker. Treats geography as a suggestion. | "Your tile or mine?" |
| **Bram** | Warden | **Ward** | Risk-averse infrastructure dad. Brings a wall to a knife fight. | "It's load-bearing." |

### The Breachlings

| Enemy | In-world description | Gameplay identity |
|---|---|---|
| **Mite** | A round, six-legged nibbler with one enormous tooth. | Fast, fragile melee pest; dies to any damage. |
| **Spitter** | A pot-bellied tripod that spits concentrated static. | Stationary ranged threat; 2 HP; blocked by walls, Wards, and wizards. |
| **Brute** | A slab of masonry with fists and a grudge. | Slow 4-HP heavy hitter; Gale moves it only one tile. |

Sample level-open quips:

- **L1:** Gust: "Three Mites. I'll let physics handle the paperwork."
- **L2:** Slipp: "That Spitter looks settled. Let's adjust its address."
- **L3:** Bram: "Big one's got heavy feet. I'll bring a wall."
- **L4:** Gust: "Mind the Rift." Slipp: "I was going to say the same to him."
- **L5:** Bram: "Two lanes, one wall." Slipp: "We'll figure it out."

---

## 5. Core Mechanics — Exact Rules

This section is normative. Coordinates, numbers, and ordering rules are exact and are mirrored by the reference engine in `tools/sim.py`.

### 5.1 Board, Coordinates & Distance

- The board is a **5×5 grid**. Columns are **A–E** from left to right (`x = 1..5`). Rows are **1–5** from bottom to top (`y = 1..5`). A tile is named by column then row: `C4`.
- **Isometric render:** row 5 is the far/top edge of the diorama; row 1 is the near/bottom edge. The camera is fixed and never rotates, pans, or zooms. The board auto-fits the viewport width.
- **Distance** is orthogonal Manhattan distance: `d(a,b) = |a.x − b.x| + |a.y − b.y|`.
  - **Adjacent** means `d = 1` (never diagonal).
  - **Within range 3** means `d ≤ 3`.
  - Diagonal movement, diagonal attacks, and diagonal lines do not exist. A direction is one of **N** (`y+1`), **E** (`x+1`), **S** (`y−1`), **W** (`x−1`).
- No two units may share a tile. Dead enemies are removed immediately. A dead enemy frees its tile for later actions in the same turn.
- All combat is deterministic: there is no dice rolling, hit chance, critical hit, initiative roll, or random tie-break anywhere in the game.

### 5.2 Terrain & Board Features

Every tile has one static base type: **Floor**, **Wall**, **Rift**, or **Ward Core**. A Floor tile may additionally hold at most one unit or one Ward.

| Feature | Map glyph | Wizard / enemy movement | Spitter LOS | Spells & targeting | Push interaction |
|---|---|---|---|---|---|
| **Floor** | `.` | Passable if unoccupied | Clear | Can hold a unit; can receive Ward if empty | Normal traversal |
| **Wall** (permanent) | `#` | Blocked | Blocks | Spells ignore it; cannot be targeted or destroyed | Target takes **1** damage and stops; wall persists |
| **Rift** | `~` | Blocked for all units and Ward placement | **Does not block** | Spells ignore it; cannot be targeted; cannot receive Ward | Pushed enemy **falls in and is destroyed** regardless of HP; push ends |
| **Ward Core** | `C` | Blocked | Blocks | Cannot be targeted; cannot receive Ward; indestructible | Pushed enemy takes **1** damage and stops; Core takes no damage |
| **Ward** (temporary) | `W` | Blocked | Blocks | Cannot be targeted; cannot place a new Ward on its tile | Pushed enemy takes **1** damage, stops, and the Ward is removed |
| **Unit** (wizard) | — | Blocked | Blocks | Can be targeted by Bolt (enemy only), Gale (enemy only), Swap (any other unit) | Enemy colliding with a wizard takes **1** damage; wizard is unaffected |
| **Unit** (enemy) | — | Blocked | **Does not block** | Valid Bolt/Gale/Swap target as specified | If enemy is pushed into another enemy: **both** take 1 damage; push ends |
| **Board edge** | — | Cannot be entered | — | — | Pushed enemy takes **1** damage and stays on its last in-bounds tile |

**Critical reading of the table:** walls do not protect enemies from spells, and other enemies do not block a Spitter's line of fire. Only a single wizard, a permanent wall, or Bram's Ward blocks a Spitter shot. Rifts never block a Spitter shot.

### 5.3 Wizards

All wizards share the same base chassis. Their only difference is their signature spell.

| Property | Value |
|---|---|
| **Move** | 2 tiles per turn (one Move action) |
| **Cast** | 1 spell per turn (one Cast action), choosing **Bolt** or the wizard's signature |
| **Health / defeat** | Wizards cannot be damaged, captured, pushed, or removed. Enemies never target them. |
| **Body** | A wizard's tile blocks movement, blocks Spitter LOS, and acts as a collision anvil for pushed enemies. |
| **Activation** | A wizard may use Move and Cast in either order, use only one, or pass. A wizard who has cast may still move, and vice versa. |

| Wizard | Signature spell | Debut | Role |
|---|---|---|---|
| **Gust** | **Gale** — push an enemy up to 2 tiles (Brutes: 1) | Level 1 | Displacement, collisions, Rift kills, line-breaking |
| **Slipp** | **Swap** — trade places with any unit within range 3 | Level 2 | Repositioning enemies and allies; creating traps; unblocking lines |
| **Bram** | **Ward** — create a one-turn wall on an empty floor tile within range 3 | Level 3 | Blocking Spitter LOS, redirecting walkers, creating collision anvils |

**Squad per level:** L1 = Gust. L2 = Gust + Slipp. L3–L5 = Gust + Slipp + Bram. Wizards not in the squad for a level are absent from the board and interface.

### 5.4 Turn Structure

The level begins at **Turn 1** in the **Player Phase**.

1. **Start of Player Turn T**
   - If a Ward is active, remove it. (It protected the preceding enemy phase.)
   - Refresh every wizard's Move and Cast budgets.
   - Store a Rewind snapshot `S_T` of the complete game state.
   - Compute the exact ghost preview of the enemy phase (§5.9).
2. **Player Phase**
   - Each wizard may use **Move once** and **Cast once**, in either order. Actions of different wizards may be interleaved in any legal order. Skipping an action is allowed.
   - A Move may not be split around a Cast: a wizard moves once (1 or 2 tiles), and may cast before or after that single move.
   - Free, unlimited **Undo** reverses individual actions from this turn in reverse order.
   - If the last enemy is removed at any point, the level ends **immediately in victory**. No further actions or End Turn are required.
3. **End Turn → Enemy Phase**
   - Enemies act one at a time in the fixed order defined in §5.8.
   - Damage to the Core applies immediately. If Core HP reaches 0 at any point, the level ends **immediately in defeat** and the remaining enemies do not act.
   - Otherwise, after all enemies have acted, the turn counter increments (`T ← T + 1`) and play returns to step 1.
4. **No other phases:** There is no upkeep, draw step, reaction fire, or end-of-turn cleanup besides enemy actions and Ward expiry.

### 5.5 Movement

- A **Move** action selects any unoccupied **Floor** tile reachable from the wizard's current tile by a path of **1 or 2 orthogonal steps**.
- The path may not pass through—or end on—a permanent Wall, Ward, Rift, Core, wizard, or enemy. It may not leave the board.
- A wizard may not "pass through" an ally to reach the far side of it.
- A Move uses the wizard's Move budget for the turn. A wizard cannot take a 0-tile Move; passing is simply skipping the action.
- Moving does not trigger enemy attacks, and enemies never take opportunity actions.
- **Swap** is a spell, not movement, and follows its own rules (§5.6); it can cross walls and ignores terrain between Slipp and the target.

### 5.6 Spells

#### General casting rules

- Casting uses the selected wizard's single Cast budget for the turn.
- **Range** is Manhattan distance `≤ 3` from the caster's tile at the moment the spell resolves.
- **Spells ignore line of sight, walls, Wards, Rifts, and other units.** Only the target restrictions below matter. A Bolt can be fired through a wall or an ally; a Gale can target an enemy behind a wall; a Swap can trade places through solid stone.
- A spell can only be cast if it has a legal target.
- All spell effects resolve instantly and completely before the next action. Enemy intents, ghost previews, and victory/defeat checks update immediately.

| Spell | Owner | Target | Range | Effect |
|---|---|---|---|---|
| **Bolt** | All wizards | Any living enemy | ≤ 3 | Deal **1 damage** to the target. No push. |
| **Gale** | Gust | Any living enemy | ≤ 3 | Choose a cardinal direction (N/E/S/W), then push the target using §5.7's push algorithm with budget **P = 2** for Mites and Spitters, **P = 1** for Brutes. |
| **Swap** | Slipp | Any other living unit (wizard in the current squad, or any enemy) | ≤ 3 | Slipp and the target exchange tiles. No damage. Slipp cannot target itself. |
| **Ward** | Bram | An empty Floor tile | ≤ 3 | Create a Ward wall on that tile. |

#### Bolt

- Deals exactly 1 damage. A target reduced to 0 HP is removed immediately.
- If the removal kills the last enemy, victory triggers immediately.

#### Gale

- Gust chooses the target enemy and one of the four cardinal directions. The push always resolves in that direction, even if the first step is blocked.
- Push budget: **P = 2** for a Mite or Spitter; **P = 1** for a Brute (the Brute's **Heavy** trait). Heavy applies only to Gale; Swap moves a Brute normally.
- Full collision and hazard resolution is in §5.7.
- Gale can be used purely as repositioning (e.g., pushing an enemy away from the Core with no collision). A blocked first step is still a legal Gale: it slams the target into the adjacent obstacle for 1 damage.

#### Swap

- Slipp and the target exchange tiles directly. Both Slipp's origin tile and the target's origin tile are Floor tiles under living units, so Swap never drops anyone into a Rift or onto another hazard.
- Valid targets: any living enemy, or any living wizard in the current squad other than Slipp. Dead units, the Core, Wards, and empty tiles are not targets.
- Swapping with an allied wizard moves both wizards but **does not transfer action budgets**: if Gust has already cast, Gust still has no Cast after being swapped; if Bram has not moved, Bram can still move after being swapped.
- Swap deals no damage and triggers no collisions.
- After a swap, recompute enemy intents immediately.

#### Ward

- Bram places one temporary wall on an empty Floor tile within range 3. "Empty Floor" means: not a permanent Wall, not a Rift, not the Core, not a Ward, and not occupied by any living wizard or enemy.
- The Ward blocks wizard and enemy movement, blocks Spitter LOS, and acts as an obstacle for Gale collisions (the enemy takes 1 damage, stops, and the Ward is removed).
- The Ward lasts through the **upcoming enemy phase** and is removed at the **start of the next player turn**, before any player actions. At most one Ward can exist at a time; the previous Ward has always expired before Bram's next Cast opportunity.
- Bram may cast Ward on any legal tile, including one adjacent to himself, on the far side of an enemy, or in a Spitter's firing lane.
- Bram may place a Ward on a tile that currently appears as an enemy's telegraphed destination. Enemy intents are a live preview, not a commitment: the enemy re-evaluates against the new board and may take its alternate step, stay put, or (for a Spitter whose lane is now blocked) do nothing.

### 5.7 Push & Collision Resolution (Exact Algorithm)

Gale calls the following algorithm for its target enemy `e`, direction `d`, and push budget `P` (`P = 2` for Mite/Spitter, `P = 1` for Brute):

```
push(e, d, P):
    while e is alive and P > 0:
        n  = e.tile + d
        P -= 1
        if n is outside the board OR n is a permanent Wall:
            deal 1 damage to e
            stop
        else if n is the Core:
            deal 1 damage to e
            stop                                 # Core takes no damage
        else if n is a Ward:
            remove the Ward
            deal 1 damage to e
            stop
        else if n is a Rift:
            remove e from play (destroyed, regardless of HP)
            stop
        else if n contains a unit u:
            deal 1 damage to e
            if u is an enemy:
                deal 1 damage to u              # simultaneous
            stop                                 # e remains on its previous tile
        else:                                    # n is empty Floor
            move e to n
            # continue to next step, if any budget remains
    stop
```

Clarifications:

- **Order of priority** is: off-board/Wall → Core → Ward → Rift → unit → empty floor. No tile can legally be two of these at once.
- If an obstacle is hit on the second step, the target first moved onto the first tile and remains there after the collision. Example: a Mite at C2 is pushed north with C3 empty and C4 a Wall: it slides to C3, hits the Wall, takes 1 damage, and stays at C3. If C3 were occupied by another Mite instead, it would collide immediately at C2, both Mites would take 1 damage, and neither would enter C3.
- An enemy pushed onto a Rift dies immediately even if it has full HP (including a 4-HP Brute) and even if push budget remains. Rifts do not trigger on anything except being the destination of a push.
- Pushing an enemy into the Core damages the **enemy**, never the Core. The Core is solid and indestructible as an obstacle.
- Pushing an enemy into a wizard deals 1 damage to the enemy; the wizard is unaffected and remains on its tile.
- Pushing an enemy into another enemy deals 1 damage to **both** simultaneously. If both are reduced to 0 HP, both are removed. If all enemies are removed, victory is checked immediately.
- A target destroyed or killed during a push ends the push at once. No further steps occur.
- If budget remains after the last step and the target is still alive, the push simply ends and the target stays where it landed.
- Only the target enemy moves. Collision partners are never displaced. There is no chain pushing and no secondary splash damage.

**Worked collision examples**

| Situation | Result |
|---|---|
| Mite at C2, Mite at C3, Gust Gales C2 north | Mite at C2 collides with Mite at C3: both take 1 and die. Stops at C2. |
| Mite at C2, empty C3, Rift at C4, Gust Gales C2 north | Mite slides C2→C3, then C4 is a Rift: destroyed. |
| Brute at B3, Ward at C3, Gust Gales B3 east | Brute's budget is 1; it hits the Ward on its only step: Brute takes 1, Ward is removed, Brute stays B3. |
| Spitter at A4, Rift at B4, Rift at C4, Gust Gales A4 east | First step B4 is a Rift: destroyed immediately, one step only. |
| Mite at D4, edge at E4 beyond, Gust Gales D4 east | Edge acts as a solid obstacle: Mite takes 1 and stays D4. |

### 5.8 Enemies

Enemies never attack wizards, never block spell targeting, and never move diagonally. All enemies occupy Floor tiles, block wizard movement, and block other enemies' movement. An enemy's HP, position, and type are public.

| Enemy | ID prefix | HP | Movement | Attack | Special rules |
|---|---|---|---|---|---|
| **Mite** | `M` | 1 | 1 greedy step toward Core | **Bite:** Core −1 if adjacent at the start of its action | Dies to any single damage or Rift |
| **Spitter** | `S` | 2 | None (stationary) | **Spit:** Core −1 at range along a clear orthogonal line | LOS blocked only by permanent Walls, Wards, and wizards |
| **Brute** | `B` | 4 | 1 greedy step toward Core | **Smash:** Core −2 if adjacent at the start of its action | **Heavy:** Gale push budget is 1 instead of 2 |

#### Mite and Brute action — exact greedy step

At the start of its action on the enemy phase, for enemy `e` and Core at `(cx, cy)`:

1. If `|e.x − cx| + |e.y − cy| = 1`, it attacks the Core immediately: Mite deals **1**, Brute deals **2**. It does not move this action.
2. Otherwise compute `dx = sign(cx − e.x)` and `dy = sign(cy − e.y)`.
3. Build an ordered candidate list:
   - **H** = `(e.x + dx, e.y)` if `dx ≠ 0`.
   - **V** = `(e.x, e.y + dy)` if `dy ≠ 0`.
   - Try **H first, then V**.
4. Move to the first candidate that is an **empty Floor tile**: inside the board, not a permanent Wall, not a Ward, not a Rift, not the Core, and not occupied by any living wizard or enemy.
5. If neither candidate is legal, the enemy stays where it is and does nothing.
6. An enemy that moves never attacks in the same action, even if it ends adjacent to the Core.

This is a greedy local step, not pathfinding. Enemies do not route around walls or Rifts; they get stuck. An enemy standing directly in line with the Core in the same column (dx = 0) only tries the vertical step; an enemy in the same row (dy = 0) only tries the horizontal step.

**Example:** Core on E1; enemy on C4. `dx = +1`, `dy = −1`. It tries D4 first (horizontal). If D4 is empty Floor, it moves there and never considers C3 this action. If D4 is blocked, it tries C3. If both are blocked, it stays.

#### Spitter line of sight — exact check

A Spitter acts as follows on the enemy phase:

1. If the Core is not in the same row or the same column as the Spitter, it does nothing (`BLOCKED`).
2. Walk the tiles strictly between the Spitter and the Core along that row/column.
3. If any intervening tile is a **permanent Wall**, a **Ward**, or contains a **wizard**, the shot is blocked (`BLOCKED`).
4. Otherwise (including when intervening tiles contain Rifts, Mites, Brutes, or other Spitters), the Spitter deals **1 damage** to the Core (`SPIT Core −1`). Spitters never move when blocked.
5. A Spitter's check uses the board at the moment it acts. Rifts never block it. Other enemies never block it. Wizards and Walls and Wards always block it.

#### Enemy phase order

All living enemies act once, sequentially, in this exact order:

1. **Brutes** first.
2. **Spitters** second.
3. **Mites** third.

Within the same enemy type: **higher row first** (top to bottom, `y` descending), then **lower column first** (left to right, `x` ascending). An enemy's ID is never needed to break a tie because two enemies cannot share a tile.

Each enemy evaluates and executes its action against the **current board**, including any movement or death caused by earlier enemies in the same phase. Consequences:

- A Brute can vacate a tile that a Mite later moves into, or occupy a tile a Mite wanted.
- A Brute moving earlier can occupy a tile that blocks a later Mite, or change what path a Mite prefers.
- Spitters act after Brutes but before Mites. Because enemies do not block Spitter LOS, enemy movement never changes whether a Spitter can see the Core; only player-created Walls, Wards, and wizard positions do.
- Mites act last, top-to-bottom and left-to-right among themselves.

### 5.9 Exact Intent Preview ("Ghost Resolution")

The game never asks the player to mentally simulate the enemy phase.

- At the start of each player turn, after every player action, after every Undo, and after every Rewind, the game clones the current position and runs the **entire enemy phase algorithm from §5.8** on the clone.
- For each enemy, the overlay shows its exact planned action in resolution order:
  - `MOVE → <tile>` with an arrow;
  - `SMASH Core −1` (Mite) or `SMASH Core −2` (Brute) when it will attack;
  - `SPIT Core −1` (Spitter) when it has line of sight;
  - `BLOCKED` for a Spitter without line of sight;
  - `STUCK` for a Mite or Brute with no legal greedy step.
- The End Turn button displays the total Core damage (`Core −N`) that will occur if End Turn is pressed now, computed by the same full simulation. If `N = 0`, it shows a safe state (e.g., "End Turn · Safe").
- This preview is exact. Pressing End Turn with no further actions produces precisely the shown result. Individual enemy icons are never computed independently of each other; the displayed sequence is the simulated sequence.
- If the preview would destroy the Core (`Core HP − N ≤ 0`), the End Turn button uses a lethal warning style, but pressing it still commits and results in defeat.

### 5.10 Undo, Rewind & Retry

#### Undo (free, unlimited, current turn only)

- During the Player Phase, `Undo` reverses the most recent unresolved action (a Move or a Cast) and restores the exact previous board, budgets, HP, Ward, and preview. Undo may be pressed repeatedly back to the start-of-turn snapshot `S_T`.
- Undo is free, unlimited, and never affects stars.
- Undo is unavailable during enemy-phase resolution and after End Turn has committed.

#### Rewind (2 charges per level attempt)

- Each level attempt begins with **2 Rewind charges**.
- The game snapshots the complete state at the start of each player turn (`S_1`, `S_2`, …) and preserves earlier snapshots through the attempt.
- **Definition:** A Rewind restores the snapshot from the start of the most recently **completed** player turn — that is, the turn whose End Turn was just resolved. It costs **1 charge**.
  - During the Player Phase of Turn `T ≥ 2`, the latest completed player turn is `T − 1`, so Rewind restores `S_{T−1}`: it undoes the previous player phase and the enemy phase that followed it, as well as any actions already taken this turn.
  - On the Defeat screen after ending Turn `T`, the latest completed player turn is `T`, so Rewind restores `S_T`: the start of the turn whose End Turn caused the defeat.
  - Rewind is disabled on Turn 1 during the Player Phase (no completed turn exists yet). It is disabled during enemy-phase animation; the Defeat screen appears immediately after a defeat resolves.
- Restored state includes turn counter, Core HP, enemy positions and HP, Ward, wizard positions, action budgets, snapshot history, and ghost preview. Undo history for the restored turn is empty.
- Because earlier snapshots are preserved, after rewinding to `S_{T−1}` a second Rewind (while charges remain and `T−1 ≥ 2`) can step back to `S_{T−2}`, consuming another charge.
- Rewinds never affect stars. Star evaluation uses the timeline that produces the victory; a rewound turn counter counts from its restored value.
- The Defeat screen offers **Rewind** when charges remain, plus **Retry** and **Level Select** at all times. When no charges remain, only Retry and Level Select are offered.

#### Retry

- Retry resets the current level to its initial state with 2 Rewind charges and an empty Undo history. Already-earned best stars are not affected. Retry is available from the pause menu during Player Phase and from the Defeat screen.

### 5.11 Victory, Defeat & Stars

#### Victory

- Triggers **immediately** when the last enemy is removed, whether by Bolt, collision, Rift, or any other damage. The level ends at once; the player does not need to spend remaining actions or press End Turn.
- The turn count used for scoring is the current player turn number `T` in which victory occurs. Winning mid-turn on Turn `T` counts as `T` turns.

#### Defeat

- Triggers **immediately** when Core HP reaches 0 during enemy phase. Remaining enemies do not act.
- There is no turn limit, no draw, no sudden-death mechanic, and no way for wizards to be defeated. The only losing condition is Core HP reaching 0.

#### Stars

Stars are evaluated independently on every victory. Best results are saved per level.

| Star | Name | Exact condition |
|---|---|---|
| ★ | **Breach Sealed** | Defeat all enemies (Core HP > 0). |
| ★★ | **Under Par** | Win with turn count `T ≤ Par` for that level. |
| ★★★ | **Flawless Ward** | Win with Core HP equal to its starting HP (zero Core damage on the victory timeline). |

Examples:

- Win on Turn 4 with Par 3 and full Core → ★ + ★★★ = **2 stars**.
- Win on Turn 2 with Par 3 after taking 1 Core damage → ★ + ★★ = **2 stars**.
- Win on Turn 2 with Par 2 and full Core → **3 stars**.
- Rewinds and Undos never reduce stars. Core damage that was rewound out of the timeline does not count.

### 5.12 Rules Ledger — Edge-Case Answers

| Question | Exact answer |
|---|---|
| Do spells need line of sight? | No. Range only, Manhattan ≤ 3. Walls and units do not block spells. |
| Can Gale push a target through a wall or unit? | No. The first wall, Ward, Core, edge, or unit stops the push as defined in §5.7. |
| Can Gale push an enemy off the board? | No. The edge is a solid collision: 1 damage, target stays on its last in-bounds tile. |
| Does pushing an enemy into the Core hurt the Core? | No. The enemy takes 1 damage and stops. The Core is unaffected. |
| Does pushing an enemy into a wizard hurt the wizard? | No. The enemy takes 1 damage; wizards cannot be damaged. |
| What happens when two enemies collide? | Both take 1 damage simultaneously. Push target stops on its previous tile. |
| Does a pushed Brute go 2 tiles? | No. Heavy limits Gale push budget to 1 tile. Other effects (Bolt, Swap) treat a Brute normally. |
| Does Swap trigger Rift/entry effects? | No. Both exchanged tiles are plain Floor under living units. No hazard triggers, no damage. |
| Does swapping an ally change their used actions? | No. Budgets belong to the wizard, not the tile. |
| Does a Spitter's LOS get blocked by another enemy or a Rift? | No. Only permanent Walls, Wards, and wizards block it. |
| Do Mites/Brutes attack after moving? | No. Attack if adjacent at the start of their action; otherwise move (or stay) and do not attack. |
| Can an enemy move into a Rift or onto a Ward/unit/Core? | No. Only empty Floor tiles are legal greedy destinations. |
| Do enemies act simultaneously? | No. Sequential order: Brutes, Spitters, Mites; top-to-bottom, left-to-right within type. |
| When does Ward expire? | At the start of the next player turn, after one enemy phase. Collision removes it earlier. |
| Can I place Ward on the Core, a Rift, a Wall, a unit, or an existing Ward? | No. Only an empty Floor tile within range 3. |
| Does a Ward block a Spitter? | Yes, while it exists. If a Gale collision removes it during the player phase, the lane is open again for that enemy phase. |
| Can I Undo after End Turn? | No. Undo covers the current Player Phase only. Rewind goes back a completed turn. |
| Can I win if the Core is at 0 at the same moment? | No. Gale collisions never damage the Core, and Core damage only happens in enemy phase; the two events cannot occur simultaneously. If Core HP reaches 0, defeat resolves immediately. |
| Is there a turn limit? | No. Par only affects the ★★ star; you may take as many turns as needed for ★ and ★★★. |

---

## 6. Controls, UI & Onboarding

### 6.1 Screen Layout (portrait, 360×640 baseline)

```
┌──────────────────────────────────────────────┐
│  L3 · HOLD THE GATE             TURN 2 / 3   │
│  CORE  ● ● ● ●  4/4          ★  ★  ★         │
│                                              │
│          [ 5 × 5 isometric diorama ]         │
│          units, intent arrows,               │
│          range highlights, ghost path        │
│                                              │
│  [ Gust  ●● ] [ Slipp  ●● ] [ Bram  ●● ]     │
│  ┌──────────────┐ ┌──────────────┐           │
│  │  Bolt        │ │  Gale        │           │
│  └──────────────┘ └──────────────┘           │
│  [ Undo ]  [ Rewind 2 ]  [ End Turn ▶ ]      │
│                 End Turn: Core −0 (Safe)     │
└──────────────────────────────────────────────┘
```

- **Top bar:** level number/title, turn counter and Par, Core HP as both number and health pips, and three live star slots: ★ is lit while the Core is alive; ★★ is lit while `T ≤ Par`; ★★★ is lit until the Core takes its first damage. A dark slot shows what is still recoverable on this timeline.
- **Playfield:** the board occupies the center, minimum 92% of viewport width, with safe-area padding. There is no camera control. The selected wizard, legal move tiles, legal spell targets, direction arrows, and ghost-push trajectory are drawn directly on the board. Enemy intent badges sit on/next to each enemy; the full sequence is also reproducible as an ordered list in the preview drawer.
- **Squad strip:** three wizard chips (only those in the current squad). Each chip shows portrait, name, Move pip and Cast pip. Selecting a chip selects that wizard.
- **Spell tray:** appears for the selected wizard: `Bolt` plus their signature (`Gale`, `Swap`, or `Ward`). Disabled/dim when the wizard has already cast, when out of range, or when no legal target exists. A one-line rules tooltip is available from each spell card.
- **Bottom bar:** `Undo`, `Rewind (charges)`, `End Turn`. The End Turn button always shows the exact predicted Core damage: `End Turn · Core −0 (Safe)`, `End Turn · Core −1`, or a red lethal state when predicted damage would reduce the Core to 0. During enemy phase the bar is visually locked.

### 6.2 Touch Interaction Flow

| Step | Action | Feedback |
|---|---|---|
| 1 | Tap a wizard on the board or their squad chip | Wizard lifts/outlines; blue tiles show legal destinations (Move ≤ 2); spell tray shows Bolt + signature. If already moved/cast, that option is dimmed. |
| 2 | Tap a blue tile | Wizard moves there; Move pip fills; ghost preview and End Turn damage update instantly. |
| 3 | Tap a spell card (Bolt / Gale / Swap / Ward) | Enters targeting mode; legal targets/tiles highlight. Tap the spell again or tap empty space to cancel. |
| 4a | **Bolt:** tap a highlighted enemy | Projectile resolves; damage number; enemy HP pips update; Cast pip fills; intents update. |
| 4b | **Gale:** tap a highlighted enemy, then tap one of four direction arrows around it; or press and drag from the enemy toward a direction | A ghost trajectory illustrates each tile, the stopping point, collision/damage badges, and any Rift fall before release. Release/tap arrow commits; cancel by dragging back to center. |
| 4c | **Swap:** tap a highlighted wizard (not Slipp) or enemy | Both units swirl to exchanged tiles; Cast pip fills; intents and preview recompute. |
| 4d | **Ward:** tap a highlighted empty floor tile | Wall rises with a chime; Cast pip fills; every affected move arrow/LOS badge updates. |
| 5 | Tap `Undo` | Reverses the last action exactly; restores budgets and preview. Unlimited in the current turn. |
| 6 | Tap `End Turn` | Commits the current plan. The enemy phase plays in order, matching the ghost preview exactly. If the last enemy died during the player phase, victory triggered before this button was needed. |

- **Selection convenience:** tapping another wizard switches selection; a wizard does not need to finish both actions before another acts. A wizard who has no remaining actions is visibly dimmed.
- **Fast play:** tap anywhere during an enemy-phase animation to speed it to completion. Animations never gate decisions.
- **No hidden gestures:** every action has a tap-only path. Drag is only an optional shortcut for Gale direction.

### 6.3 Feedback & Animation Timing

| Event | Visual / motion | Duration |
|---|---|---|
| Select wizard / target reticle | Outline glow, 6 px lift, tile ring | 80 ms |
| Move | Arc slide, 1 tile at a time, dust puff | 140 ms per tile |
| Bolt | Snap projectile, impact star, damage number | 200 ms |
| Gale cast + push | Wind crescent, target slide, collision starburst, screen nudge | 160 ms cast + 110 ms per tile + 220 ms impact |
| Rift fall | Target tips in, violet spiral, comedic "plop" ring | 320 ms |
| Swap | Two ribbons trade tiles, small pop | 240 ms |
| Ward raise | Mint glass bricks snap up, soft chime | 180 ms |
| Ward break | Glass shatter, reward tick | 160 ms |
| Enemy move / attack | Hop/slide; Core pulse and crack line on hit | 140 ms / 260 ms |
| Victory / defeat | Board-wide wave + star stamps / Core dims + dust | 600 ms overlay |
| Turn transition | Ward fades, budgets refill | 150 ms |

All timings respect the **Reduced Motion** setting (crossfades only). Sound and haptics are optional and independent.

### 6.4 Onboarding & Tutorialization

The five levels are the tutorial. No modal tutorial dump is used.

| Level | First-time coach marks (dismissible, one line each) |
|---|---|
| L1 | "Tap Gust, then tap a blue tile to move or a spell to cast." · "Enemies will do exactly what the preview shows." · "Bolt deals 1 damage. Gale pushes." · "End Turn shows the exact Core damage." |
| L2 | "Slipp's Swap trades places with any unit within 3 tiles. Walls don't matter." · "Spitters shoot along a row or column unless a wall, Ward, or wizard blocks the line." · "Rifts destroy any enemy pushed into them, no matter how much HP it has." |
| L3 | "Bram's Ward is a wall for one enemy phase. It blocks Spitters and stops pushes." · "Brutes are Heavy: Gale moves them only 1 tile." · "Brutes smash the Core for 2. Do not let one stand next to it." |
| L4–L5 | No forced coach marks. A contextual "?" button opens the full Rules Ledger and spell/enemy cards. |

- A persistent `?` button in the top corner opens the rules reference (searchable tabs: Basics, Spells, Enemies, Stars, Controls).
- First-time enemy types show a one-time card the first time they appear on the board: name, HP, attack, and one special rule.
- Quips appear as small speech bubbles at level start and auto-dismiss after 2.5 seconds or on first tap.

### 6.5 Accessibility Checklist

- Color is never the only channel: walls are raised stone, Rifts are open holes with spiral glyphs, Wards are translucent mint bricks, target highlights use shape + color, enemy types have distinct silhouettes and HP pips.
- Touch targets are at least 44×44 CSS px. Board tiles are at least 60 px wide at the 360 px baseline, with padded diamond hit regions to meet the 44 px minimum; direction arrows are 48×48 px.
- Text size respects browser zoom; HUD reflows rather than clipping at 200% text.
- No timed input, flashing above 3 Hz, or motion essential to understanding.
- Reduced Motion: slides become instant crossfades; screen shake disabled.
- Sound-independent: every cue has a visual equivalent and numeric label.
- One-handed portrait layout; primary action buttons within the bottom 25% of the screen.
- Full state restoration on Undo/Rewind so assistive-tech exploration via tap is non-destructive.

---

## 7. Levels & Walkthroughs

### 7.1 Map Legend & Action Notation

```
      A   B   C   D   E
  5   ##  ..  ..  ..  ##
  4   ..  ..  ..  ..  ..
```

- Coordinates: columns **A–E** left→right, rows **1–5** bottom→top.
- Glyphs: `..` Floor · `##` permanent Wall · `~~` Rift · `Co` Ward Core · `Gu` Gust · `Sl` Slipp · `Br` Bram · `M1`, `M2`, `M3` Mites · `S1`, `S2` Spitters · `B1` Brute. Core HP is listed in the level header. Unmarked cells are unoccupied Floor.

Walkthrough notation (same syntax as the reference engine):

| Code | Meaning |
|---|---|
| `M <wizard> <tile>` | Move wizard to tile (legal if reachable within 2 steps) |
| `B <wizard> <enemy>` | Cast Bolt at enemy ID |
| `G <wizard> <enemy> <N\|E\|S\|W>` | Cast Gale on enemy ID in direction |
| `X <wizard> <unit>` | Cast Swap with wizard name or enemy ID |
| `W <wizard> <tile>` | Cast Ward on tile |
| `E` | End Turn (resolve enemy phase) |

Actions within a turn are listed in one legal order. Actions of different wizards generally commute unless positions or targets interact; any order that produces the same intermediate state is equally valid. Every walkthrough below has been machine-verified. All five clear in **Par turns** with **zero Core damage**, earning **3 stars**.

### 7.2 Level Summary

| # | Name | Par | Core (tile · HP) | Squad | Enemies | New mechanics / test | Ref. turns | Ref. Core |
|---|---|---|---|---|---|---|---|---|
| 1 | **First Spark** | 2 | E1 · 3 | Gust | 3 Mites | Bolt, Gale, collisions, enemy-phase preview | 2 | 3/3 |
| 2 | **Trading Places** | 2 | A1 · 3 | Gust, Slipp | 1 Spitter, 2 Mites | Swap, Spitter LOS, Rift kill | 2 | 3/3 |
| 3 | **Hold the Gate** | 3 | E1 · 4 | All three | 1 Spitter, 1 Brute, 1 Mite | Ward as LOS shield, Brute Heavy, threat priorities | 3 | 4/4 |
| 4 | **Fault Line** | 3 | C1 · 5 | All three | 1 Spitter, 1 Brute, 2 Mites | Swap trap, Rift zone, Mite deflection, action economy | 3 | 5/5 |
| 5 | **Twin Lanes** | 3 | E1 · 5 | All three | 2 Spitters, 1 Brute, 2 Mites | Two Spitter lanes, Brute+Mite collision, ally collision | 3 | 5/5 |

---

### 7.3 Level 1 — First Spark

| | |
|---|---|
| **Par** | 2 turns |
| **Core** | E1 · 3 HP |
| **Squad** | Gust (C1) |
| **Enemies** | M1 Mite (D1, 1 HP) · M2 Mite (B2, 1 HP) · M3 Mite (B3, 1 HP) |
| **Terrain** | Walls A5, E5 |
| **Teaches** | Bolt, Gale, collision damage, enemy-phase preview, immediate victory |

> *Gust: "Three Mites. I'll let physics handle the paperwork."*

```
      A   B   C   D   E
  5   ##  ..  ..  ..  ##
  4   ..  ..  ..  ..  ..
  3   ..  M3  ..  ..  ..
  2   ..  M2  ..  ..  ..
  1   ..  ..  Gu  M1  Co
```

**Ghost preview at start of Turn 1 (if End Turn pressed immediately):**

| Order | Enemy | Predicted action |
|---|---|---|
| 1 | M3 (B3) | `MOVE → C3` (H step toward Core E1; C3 empty) |
| 2 | M2 (B2) | `MOVE → C2` (H step; C2 empty) |
| 3 | M1 (D1) | `SMASH Core −1` (adjacent, bottom of column D) |
| | **Total** | **Core −1** |

#### Walkthrough — 3★ in 2 turns

**Turn 1**

1. **`B Gust M1` — Gust Bolts M1 at D1.** Gust is at C1; D1 is 1 tile away, so it is in range. M1 takes 1 damage and dies. The predicted Core damage immediately drops to 0; if the player ends the turn now, only the two far Mites will move.
2. **`E` — End Turn.** Enemy phase:
   - M3 (B3) → C3.
   - M2 (B2) → C2.
   - M1 is gone. Core: **3/3**.
   - Start of Turn 2 ghost preview: M3 C3 would move to D3, M2 C2 would move to D2; total Core −0.

**Turn 2 (board: Gust C1, M2 C2, M3 C3)**

3. **`G Gust M2 N` — Gust Gales M2 at C2 north.** C2 is 1 tile from Gust, in range. M2's push budget is 2. Its first step is C3, which is occupied by M3: M2 collides with M3, both take 1 damage and die, and the push stops. No enemies remain → **immediate victory**; no End Turn is needed.

**Result:** Victory on Turn 2 (≤ Par 2) · Core 3/3 (zero damage) · ★ + ★★ + ★★★ = **3 stars**.

**Design notes & alternatives**

- A second 3★ line exists: on Turn 1, `G Gust M1 E` slams M1 into the Core at E1 (M1 takes 1, dies, Core unaffected); Turn 2 is the same `G Gust M2 N`. The reference line uses Bolt so the player practises both of Gust's spells on day one.
- In the listed line, Gust must **not** move to C2 after casting on Turn 1: that would occupy C2, blocking M2's H step and changing its path. Leaving Gust at C1 is deliberate.
- The level's only real threat is M1's telegraphed Bite. The lesson is: read the intent, delete the immediate hit, then use enemy geometry for a multi-kill.

---

### 7.4 Level 2 — Trading Places

| | |
|---|---|
| **Par** | 2 turns |
| **Core** | A1 · 3 HP |
| **Squad** | Gust (D2), Slipp (C5) |
| **Enemies** | S1 Spitter (A5, 2 HP) · M1 Mite (B3, 1 HP) · M2 Mite (B4, 1 HP) |
| **Terrain** | Rift D5 · Walls E4, E5 |
| **Teaches** | Swap, Spitter line of sight, Rift destruction, range-3 repositioning |

> *Slipp: "That Spitter looks settled. Let's adjust its address."*

```
      A   B   C   D   E
  5   S1  ..  Sl  ~~  ##
  4   ..  M2  ..  ..  ##
  3   ..  M1  ..  ..  ..
  2   ..  ..  ..  Gu  ..
  1   Co  ..  ..  ..  ..
```

**Ghost preview at start of Turn 1:**

| Order | Enemy | Predicted action |
|---|---|---|
| 1 | S1 (A5) | `SPIT Core −1` — column A tiles A4, A3, A2 are clear floor; S1 shares column A with Core A1 |
| 2 | M2 (B4) | `MOVE → A4` — horizontal step toward Core's column A |
| 3 | M1 (B3) | `MOVE → A3` — horizontal step toward column A |
| | **Total** | **Core −1** |

#### Walkthrough — 3★ in 2 turns

**Turn 1**

1. **`X Slipp S1` — Slipp Swaps with Spitter S1.** Slipp is at C5; S1 at A5 is 2 tiles away (within range 3). Slipp moves to A5; S1 is placed at C5. S1 no longer shares a row or column with Core A1, so it has no line of sight and the preview's Core damage drops to 0.
2. **`M Gust D3` — Gust moves D2 → D3.** One orthogonal step. (Gust needs to be on D3 to reach C5 with Gale; the move may be done before or after Slipp's Swap.)
3. **`G Gust S1 E` — Gust Gales S1 at C5 east.** From D3 to C5 is 1 step across and 2 steps up = 3 tiles, in range. S1's first push step goes to D5, which is a Rift → S1 falls in and is destroyed (regardless of its 2 HP).
4. **`E` — End Turn.** Enemy phase:
   - Spitter S1 is gone.
   - M2 (B4) → A4 (H step toward column A).
   - M1 (B3) → A3 (H step toward column A; A3 is empty).
   - Core: **3/3**.
   - Start of Turn 2 ghost preview: M2 at A4 shows `STUCK` (A3 is occupied by M1 when M2 acts, and Core A1 is in the same column); M1 at A3 shows `MOVE → A2`; total Core −0.

**Turn 2 (board: Gust D3, Slipp A5, M1 A3, M2 A4)**

5. **`G Gust M1 N` — Gust Gales M1 at A3 north.** D3 to A3 is 3 tiles horizontally, in range. M1's first step is A4, occupied by M2 → both Mites take 1 damage and die. No enemies remain → **immediate victory**.

**Result:** Victory on Turn 2 (≤ Par 2) · Core 3/3 · **3 stars**.

**Design notes & alternatives**

- **Without Swap, the Core takes damage on Turn 1.** The only non-Swap ways to stop S1's opening shot would be to block the A-column lane (A2–A4) or kill S1. Neither wizard can reach A2–A4 in two Move steps: Slipp's leftward path is sealed by M2 at B4 and S1 at A5, and Gust starts too far east. The squad also cannot kill S1 before it fires: Gust cannot reach Bolt or Gale range after moving, and Slipp's single Bolt removes only 1 of S1's 2 HP. The reference line uses Slipp's Swap for both effects: it disarms the Spitter *and* places it in exact position for a two-tile Gale into the Rift.
- The Spitter's 2 HP never matters here; the Rift destroys it at full health. This is intentional: it teaches that hazards ignore HP, a rule reused against the 4-HP Brute in later levels.
- Turn 2's Gale kills two Mites with one cast. The Mites line up vertically because their greedy rules prefer horizontal steps toward the Core.

---

### 7.5 Level 3 — Hold the Gate

| | |
|---|---|
| **Par** | 3 turns |
| **Core** | E1 · 4 HP |
| **Squad** | Gust (A2), Slipp (A1), Bram (B4) |
| **Enemies** | S1 Spitter (E5, 2 HP) · B1 Brute (C4, 4 HP) · M1 Mite (D2, 1 HP) |
| **Terrain** | Rift D5 · Walls A4, A5 |
| **Teaches** | Ward as a LOS shield, Brute's Heavy trait and 2-damage Smash, threat prioritization |

> *Bram: "Big one's got heavy feet. I'll bring a wall."*

```
      A   B   C   D   E
  5   ##  ..  ..  ~~  S1
  4   ##  Br  B1  ..  ..
  3   ..  ..  ..  ..  ..
  2   Gu  ..  ..  M1  ..
  1   Sl  ..  ..  ..  Co
```

**Ghost preview at start of Turn 1 (Level 3):**

| Order | Enemy | Predicted action |
|---|---|---|
| 1 | B1 Brute (C4) | `MOVE → D4` — dx +1 toward column E, H step D4 is empty |
| 2 | S1 Spitter (E5) | `SPIT Core −1` — column E tiles E4, E3, E2 are clear |
| 3 | M1 Mite (D2) | `MOVE → E2` — H step E2 is empty |
| | **Total** | **Core −1** |

#### Walkthrough — 3★ in 3 turns

**Turn 1 — block the lane, chip the Brute**

1. **`W Bram E4` — Bram Wards E4.** From B4 to E4 is 3 tiles horizontally, in range. E4 lies between Spitter S1 at E5 and Core E1, so S1's LOS is blocked. (E4 is the only E-column tile within Bram's range from B4; see notes for the lesson and an advanced alternative.)
2. **`M Gust B3` — Gust moves A2 → B3.** One step up-right.
3. **`B Gust B1` — Gust Bolts Brute B1 at C4.** B3 to C4 is 2 tiles (1 across, 1 up), in range. Brute: 4 → 3 HP.
4. **`M Slipp B2` — Slipp moves A1 → B1 → B2.** Two steps, bringing Slipp in range of the Brute at C4 and, on Turn 2, the Mite at E2.
5. **`B Slipp B1` — Slipp Bolts Brute B1 at C4.** B2 to C4 is 3 tiles (1 across, 2 up), in range. Brute: 3 → 2 HP.
6. **`E` — End Turn.** Enemy phase:
   - Brute B1 (C4) → D4 (H step toward column E; D4 empty).
   - Spitter S1 (E5): LOS blocked by Ward E4 → does nothing.
   - Mite M1 (D2) → E2 (H step toward column E).
   - Core: **4/4**.
   - Start of Turn 2: Ward E4 fades; budgets refresh. Ghost preview now: Brute D4 → E4; S1 would `SPIT Core −1`; M1 at E2 would `SMASH Core −1`; total Core −2.

**Turn 2 — kill the Spitter, remove the Mite, finish the chip**

7. **`M Gust D3` — Gust moves B3 → C3 → D3.** Two steps.
8. **`G Gust S1 W` — Gust Gales Spitter S1 at E5 west.** D3 to E5 is 3 tiles (1 across, 2 up), in range. The first push tile is D5, a Rift → S1 falls in and is destroyed.
9. **`B Slipp M1` — Slipp Bolts Mite M1 at E2.** B2 to E2 is 3 tiles horizontally, in range. M1 takes 1 and dies before it can Bite the Core.
10. **`B Bram B1` — Bram Bolts Brute B1 at D4.** B4 to D4 is 2 tiles horizontally, in range. Brute: 2 → 1 HP.
11. **`E` — End Turn.** Enemy phase:
    - Brute B1 (D4) → E4 (H step toward column E; E4 is now empty because the Ward expired).
    - S1 and M1 are dead. Core: **4/4**.
    - Start of Turn 3 ghost preview: Brute E4 → E3; total Core −0.

**Turn 3 — finish the Brute before it reaches the Core**

12. **`B Bram B1` — Bram Bolts Brute B1 at E4.** B4 to E4 is 3 tiles horizontally, in range. Brute: 1 → 0 HP and dies → **immediate victory**. (A turn-3 win occurs during the player phase, so no further enemy phase runs.)

**Result:** Victory on Turn 3 (≤ Par 3) · Core 4/4 · **3 stars**.

**Design notes**

- **The intended Turn-1 lesson is Ward E4.** No wizard can remove S1 or move it off its lane on Turn 1: Gust and Slipp cannot reach Bolt, Gale, or Swap range on E5, and Bram's only contribution is a single Bolt from C5 (after moving B4→B5→C5), which removes just 1 of S1's 2 HP; two Move steps alone cannot put anyone on E2–E4. From B4, E4 is the only E-column tile in Bram's Ward range, so `W Bram E4` is the direct Flawless answer. It cuts S1's LOS immediately and leaves Gust and Slipp free to start working on the Brute.
- **Advanced no-Ward alternative (replay discovery):** There is a clever 3-turn Flawless line that never casts Ward: Gust moves A2→B2→C2 and Bolts the Mite at D2; Slipp Swaps with Gust at C2 (exactly range 3 from A1), then moves C2→D2→E2 to body-block the Spitter's lane; Bram Bolts the Brute. On Turn 2, Slipp and Bram double-Bolt S1 while Gust repositions; on Turn 3, all three Bolt the Brute. Full sequence: `M Gust C2, B Gust M1, X Slipp Gust, M Slipp E2, B Bram B1, E; B Slipp S1, M Bram C5, B Bram S1, M Gust A3, E; M Gust C3, B Gust B1, B Slipp B1, B Bram B1`. This is intentionally left in as an advanced discovery; the reference line still teaches the Ward verb directly.
- **Why the reference line takes 3 turns:** Turn 1 uses Bram's Cast on Ward, leaving only Gust's and Slipp's Bolts for 2 damage on the 4-HP Brute. The Mite reaches E2 after Turn 1 and would Bite for 1 on Turn 2, so Slipp's Turn-2 Bolt must remove it. In the reference line, Bram's Turn-2 Bolt finishes the Brute chip while Gust removes the Spitter. That is three full turns of non-overlapping obligations.
- The Rift at D5 is the clean Turn-2 answer to S1: one Gale removes a 2-HP Spitter that would otherwise require two Bolts. A player can also Gale the Brute from D4 into D5 on Turn 2; that route leaves S1 alive and still lands on Turn 3. The reference line spends Gale on the Spitter and fights the Brute with Bolts to keep Bram and Slipp's casts on schedule.
- **What happens if the Brute is ignored:** if left completely untouched and unblocked, it walks C4 → D4 → E4 → E3 → E2 and then Smashes for 2 on the following enemy phase. The Core has 4 HP, so one Smash is survivable once but forfeits ★★★; a second Smash loses the level.

---

### 7.6 Level 4 — Fault Line

| | |
|---|---|
| **Par** | 3 turns |
| **Core** | C1 · 5 HP |
| **Squad** | Gust (A2), Slipp (A4), Bram (D4) |
| **Enemies** | S1 Spitter (C5, 2 HP) · B1 Brute (B3, 4 HP) · M1 Mite (D2, 1 HP) · M2 Mite (E2, 1 HP) |
| **Terrain** | Rift C4 · Walls A5, E5 |
| **Tests** | Full squad; Swap as a positioning trap; Rift kills; greedy-path deflection; Bolt action economy |

> *Gust: "Mind the Rift." Slipp: "I was going to say the same to him."*

```
      A   B   C   D   E
  5   ##  ..  S1  ..  ##
  4   Sl  ..  ~~  Br  ..
  3   ..  B1  ..  ..  ..
  2   Gu  ..  ..  M1  M2
  1   ..  ..  Co  ..  ..
```

**Ghost preview at start of Turn 1:**

| Order | Enemy | Predicted action |
|---|---|---|
| 1 | B1 Brute (B3) | `MOVE → C3` — dx +1 (toward column C), dy −1; H step C3 is empty |
| 2 | S1 Spitter (C5) | `SPIT Core −1` — shares column C with Core C1; C4 is a Rift (does not block), C3 and C2 are clear |
| 3 | M1 Mite (D2) | `MOVE → C2` — H step toward column C is empty |
| 4 | M2 Mite (E2) | `MOVE → D2` — M1 vacated D2 earlier in this phase, so its H step is now legal |
| | **Total** | **Core −1** |

#### Walkthrough — 3★ in 3 turns

**Turn 1 — remove the Spitter, move the Brute, deflect a Mite**

1. **`M Gust C2` — Gust moves A2 → B2 → C2.** Two steps. This puts Gust 3 tiles from S1 and occupies C2, directly above the Core.
2. **`G Gust S1 S` — Gust Gales Spitter S1 at C5 south.** From C2 to C5 is 3 tiles vertically, in range. The first push tile is C4, a Rift → S1 falls in and is destroyed. (Rifts block movement but not Spitter LOS; Gale pushes into the Rift normally.)
3. **`X Slipp B1` — Slipp Swaps with Brute B1.** Slipp is at A4; B1 at B3 is 2 tiles away (within range 3). Slipp moves to B3; the Brute moves to A4. Heavy does not affect Swap.
4. **`B Bram B1` — Bram Bolts Brute B1.** After the Swap the Brute is at A4; Bram at D4 is 3 tiles away horizontally, in range. Brute: 4 → 3 HP. (If Bolt is cast before Swap, B1 is at B3, also 3 tiles from D4, and the same 1 damage applies.)
5. **`E` — End Turn.** Enemy phase:
   - Brute B1 (A4) → B4 (H step toward column C; B4 empty).
   - Spitter S1 is dead.
   - M1 (D2): H step toward column C is C2, now occupied by Gust → H is illegal; V step toward row 1 is D1, empty → M1 moves to **D1**.
   - M2 (E2): H step toward column C is D2, now vacated by M1 → M2 moves to **D2**.
   - Core: **5/5**.
   - Start of Turn 2 ghost preview: Brute at B4 is `STUCK` (H: C4 Rift; V: B3 occupied by Slipp); M2 at D2 is `STUCK` (H: C2 Gust; V: D1 occupied by M1); M1 at D1 will `SMASH Core −1`; total Core −1.

**Turn 2 — remove the Mites, keep the Brute in the box**

6. **`B Gust M1` — Gust Bolts M1 at D1.** C2 to D1 is 2 tiles, in range. M1 dies before it can Bite.
7. **`B Slipp M2` — Slipp Bolts M2 at D2.** B3 to D2 is 3 tiles (2 across, 1 down), in range. M2 dies.
8. **`B Bram B1` — Bram Bolts Brute B1 at B4.** D4 to B4 is 2 tiles horizontally, in range. Brute: 3 → 2 HP.
9. **`E` — End Turn.** Enemy phase:
   - Brute B1 (B4): H step to C4 is a Rift (not empty Floor); V step to B3 is occupied by Slipp. Neither is legal → **stays at B4 (STUCK)**.
   - Core: **5/5**.
   - Start of Turn 3 ghost preview: Brute B4 remains `STUCK`; total Core −0.

**Turn 3 — finish the trapped Brute**

10. **`B Gust B1` — Gust Bolts Brute B1 at B4.** C2 to B4 is 3 tiles (1 across, 2 up), in range. Brute: 2 → 1 HP.
11. **`B Slipp B1` — Slipp Bolts Brute B1 at B4.** B3 to B4 is 1 tile, in range. Brute: 1 → 0 HP and dies → **immediate victory**. (Bram at D4 is also in range if a third bolt is ever needed; here two are enough.)

**Result:** Victory on Turn 3 (≤ Par 3) · Core 5/5 · **3 stars**.

**Design notes & alternatives**

- **The Brute trap is the level's centerpiece.** Slipp's Swap does three jobs at once: it carries the Brute from B3 to A4, puts Slipp on B3 as a living plug, and sets up the Brute's greedy enemy-phase walk from A4 to B4. At B4 the Brute faces a Rift at C4 to the east and Slipp at B3 to the south. Its greedy rule tries H (C4, illegal Rift) then V (B3, occupied), so it stays put forever while the squad Bolts it down.
- **Gust's move to C2 is triple-purpose:** it reaches S1's column for the Rift kill, it blocks M1's H step so M1 is deflected to D1, and it continues to block M2's H step on Turn 2. Moving Gust off C2 before those enemy phases changes the Mite paths and the line.
- **Bram never needs Ward in the reference line, but Ward is an equal-speed alternative.** Replacing Bram's Turn-1 Bolt with `W Bram C3` changes nothing in the enemy phase (the Brute has already been Swapped to A4), and the Brute simply needs one extra Bolt on Turn 3, which Bram provides: Turn 3 becomes `B Gust B1`, `B Slipp B1`, `B Bram B1`. Either route clears in 3 turns at 5/5 Core. The clean Bolt line is listed because every action then has a clear job: Slipp's Swap plus existing terrain does a Warden's job, and the Brute dies to four Bolts across Turns 1–3 plus the Swap-delay (one Bolt Turn 1, one Turn 2, two Turn 3).
- **Spitter LOS reminder:** the Rift at C4 does **not** block S1's opening shot. S1's opening threat in the ghost preview is Core −1 even though C4 is a Rift; Rifts block movement and can destroy pushed enemies, but never LOS. Players who assume Rifts block LOS will misread the preview; the ghost overlay shows the truth.
- **Alternative slower lines:** skipping damage or spending casts on repositioning without need stretches the level past Turn 3; slower wins still earn ★ and ★★★, but not ★★ if they exceed Par 3.

---

### 7.7 Level 5 — Twin Lanes

| | |
|---|---|
| **Par** | 3 turns |
| **Core** | E1 · 5 HP |
| **Squad** | Gust (C4), Slipp (B2), Bram (D3) |
| **Enemies** | S1 Spitter (E5, 2 HP) · S2 Spitter (A1, 2 HP) · B1 Brute (D2, 4 HP) · M1 Mite (C2, 1 HP) · M2 Mite (B4, 1 HP) |
| **Terrain** | Rift D5 · Walls A5, B5 |
| **Tests** | Final exam: two Spitter firing lanes, Brute+Mite collision, ally collision, every wizard acts every turn |

> *Bram: "Two lanes, one wall." Slipp: "We'll figure it out."*

```
      A   B   C   D   E
  5   ##  ##  ..  ~~  S1
  4   ..  M2  Gu  ..  ..
  3   ..  ..  ..  Br  ..
  2   ..  Sl  M1  B1  ..
  1   S2  ..  ..  ..  Co
```

**Ghost preview at start of Turn 1:**

| Order | Enemy | Predicted action |
|---|---|---|
| 1 | B1 Brute (D2) | `MOVE → E2` — dx +1 toward column E, H step E2 is empty |
| 2 | S1 Spitter (E5) | `SPIT Core −1` — column E: E4, E3, E2 are clear for LOS (enemies including the Brute at E2 do not block LOS) |
| 3 | S2 Spitter (A1) | `SPIT Core −1` — row 1: B1, C1, D1 are clear |
| 4 | M2 Mite (B4) | `MOVE → B3` — H step C4 is occupied by Gust; V step B3 is free |
| 5 | M1 Mite (C2) | `MOVE → D2` — the Brute vacated D2 earlier in this phase, so H step D2 is now legal |
| | **Total** | **Core −2** |

#### Walkthrough — 3★ in 3 turns

**Turn 1 — neutralize both Spitters and set the board**

1. **`G Gust S1 W` — Gust Gales Spitter S1 at E5 west.** Gust is at C4; E5 is 3 tiles away (2 across, 1 up). The first push tile is D5, a Rift → S1 falls in and is destroyed. The column-E threat is gone.
2. **`X Slipp S2` — Slipp Swaps with Spitter S2 at A1.** Slipp at B2 is 2 tiles from A1. Slipp moves to A1; S2 moves to B2. S2 is no longer in row 1 or column E, so it has no line of sight to Core E1. Both Spitter shots are neutralized. (S2 remains alive at 2 HP at B2 and must be finished later.)
3. **`B Bram B1` — Bram Bolts Brute B1 at D2.** Bram is at D3; D2 is 1 tile down, in range. Brute: 4 → 3 HP.
4. **`M Gust D4` — Gust moves C4 → D4.** One step to the right. This vacates C4 so M2's horizontal step opens on the enemy phase, and it places Gust at range 3 of E2 for Turn 2's Gale.
5. **`E` — End Turn.** Enemy phase:
   - Brute B1 (D2) → E2 (H step toward column E, empty).
   - S1 is dead.
   - S2 (B2): not in Core E1's row or column → `BLOCKED`, no shot.
   - M2 (B4): H step to C4 is now free (Gust moved to D4) → moves to **C4**.
   - M1 (C2): H step to D2 is now free (Brute vacated it) → moves to **D2**.
   - Core: **5/5**.
   - Start of Turn 2 ghost preview: Brute E2 is adjacent to Core E1 → `SMASH Core −2`; S2 B2 `BLOCKED`; M2 C4 would move to C3 (H: D4 occupied by Gust, V: C3 free); M1 D2 would move to D1 (H: E2 occupied by Brute, V: D1 free); total Core −2.

**Turn 2 — kill the Brute using a Mite as the anvil**

6. **`G Gust B1 W` — Gust Gales Brute B1 at E2 west.** Gust at D4 to E2 is 3 tiles (1 across, 2 down), in range. The Brute is Heavy, so its push budget is 1. Its only step would be D2, which is occupied by M1 → collision: Brute takes 1 (3 → 2 HP), M1 takes 1 and dies, and the Brute stays at E2.
7. **`B Bram B1` — Bram Bolts Brute B1 at E2.** Bram at D3 to E2 is 2 tiles, in range. Brute: 2 → 1 HP.
8. **`M Slipp C1` — Slipp moves A1 → B1 → C1.** Two steps, bringing him within range 3 of E2 (and later B2).
9. **`B Slipp B1` — Slipp Bolts Brute B1 at E2.** C1 to E2 is 3 tiles (2 across, 1 up), in range. Brute: 1 → 0 HP and dies. The immediate Smash threat is gone.
10. **`E` — End Turn.** Enemy phase:
    - S2 (B2): still no row/column with Core E1 → `BLOCKED`.
    - M2 (C4): H step to D4 is occupied by Gust; V step to C3 is free → moves to **C3**.
    - M1 and B1 are dead. Core: **5/5**.
    - Start of Turn 3 ghost preview: S2 B2 `BLOCKED`; M2 C3 would move to C2 (H: D3 occupied by Bram; V: C2 free); total Core −0.

**Turn 3 — clear S2 and M2 with the last three casts**

11. **`B Slipp S2` — Slipp Bolts Spitter S2 at B2.** Slipp at C1 is 2 tiles from B2 (1 across, 1 up), in range. S2: 2 → 1 HP.
12. **`B Bram S2` — Bram Bolts S2 at B2.** Bram at D3 is 3 tiles from B2 (2 across, 1 down), in range. S2: 1 → 0 HP and dies.
13. **`G Gust M2 S` — Gust Gales Mite M2 at C3 south.** Gust at D4 is 2 tiles from C3, in range. M2 has budget 2: it slides C3 → C2 (empty floor), then its second step would be C1, occupied by Slipp (an allied wizard) → collision: M2 takes 1 damage and dies, Slipp is unaffected. No enemies remain → **immediate victory**.

**Result:** Victory on Turn 3 (≤ Par 3) · Core 5/5 · **3 stars**.

**Design notes**

- **Final-exam structure:** Turn 1 requires neutralizing two independent Spitter lanes with two different tools (Gust's Gale + Rift for S1, Slipp's Swap for S2) while also starting the Brute clock. There is no single spell that solves both lanes.
- **Brute + Mite collision:** On Turn 2, the Brute is standing on E2 adjacent to the Core and threatening a 2-damage Smash. The efficient answer is not three Bolts (which would leave no action for S2/M2 tempo) but a single Gale that uses the Brute's Heavy trait against it: push budget 1, next tile D2 occupied by M1, so the collision deals 1 to the Brute and kills M1 for free. Two Bolts then finish the Brute.
- **Slipp's relocation:** After swapping S2 on Turn 1, Slipp walks A1→B1→C1 on Turn 2. That position is in Bolt range of the Brute at E2 and, on Turn 3, in Bolt range of S2 at B2 while also acting as the C1 collision anvil for Gust's final Gale. Every step matters.
- **Ally as anvil:** The final Gale does not hit an obstacle or enemy; M2 collides with Slipp on C1 and dies. Wizards are indestructible and are valid collision anvils. This is the purest expression of the "kick everything into everything else" pillar.
- **Why not leave S2 alive?** S2 is stationary and harmless at B2 once swapped, but victory requires removing **all** enemies. S2's 2 HP must be paid eventually; Turn 3's two Bolts are the first efficient window after dealing with the Brute and the immediate Mite/Brute threats.
- **All three wizards act on every turn** in the reference line: Turn 1 Gust (Gale + move), Slipp (Swap), Bram (Bolt); Turn 2 Gust (Gale), Slipp (move + Bolt), Bram (Bolt); Turn 3 Gust (Gale), Slipp (Bolt), Bram (Bolt). No action is wasted and no Ward is needed.

---

### 7.8 Difficulty Curve & Completion

| Level | Cognitive load | Main skill tested | Failure recovery |
|---|---|---|---|
| First Spark | Very low | Read intents, use Bolt, cause one collision | Undo; 2 Rewinds; 3 Core HP means one Mite bite does not lose the level |
| Trading Places | Low–medium | Understand Spitter LOS and Swap geometry; use a Rift | Spitter does 1 per turn; Core 3 HP gives three turns of slack, but Flawless demands an immediate answer |
| Hold the Gate | Medium | Plan a Turn-1 Ward, manage a 4-HP Brute and a Mite deadline | Core 4 HP survives one Brute Smash and one Spitter shot, allowing a one-star learning clear while chasing 3★ |
| Fault Line | Medium–high | Chain Swap + greedy movement into a permanent trap; action economy | Core 5 HP absorbs mistakes; trapped Brute cannot hurt the Core while Slipp stays at B3 |
| Twin Lanes | High | Multi-lane threat prioritization; collision chains using enemies and allies; exact range budgeting | Core 5 HP; Brute Smash for 2 is recoverable once; rewind available for Turn 1 misreads |

**Star targets:** Par equals the reference line's turn count for each level. A first-time player can finish every level with 1 star by playing slowly and absorbing some Core damage; 2 stars rewards clean tempo; 3 stars demands both tempo and a no-hit plan. Total available: **15 stars**.

**Completion state:** Clearing Level 5 shows the "Ward Secured" card with total stars (out of 15) and time, then unlocks Level Select for replay and the cosmetic "Gilded Ward" palette if all 15 stars are earned. No further levels or modes are in v1.

---

## 8. Progression, Retention & Meta

- **Linear unlock:** L1 is available at first launch. Winning any level (1–3 stars) unlocks the next. L5 completion shows the ending card. There is no fail-state lockout and no energy system.
- **Level Select:** Five diorama nodes on a simple map, each showing 0–3 filled star slots, Par, and a one-line hint of the mechanic. Tap to replay. A locked node shows the previous level needed.
- **Best result saved:** For each level, store best star count, fewest turns with full Core, and whether cleared. Replaying can only improve records.
- **No upgrade drafting in v1.** Fixed wizard kits keep every level an authored puzzle and keep walkthroughs deterministic. (An upgrade draft was considered and cut to protect readability and scope.)
- **Reward:** Earning all 15 stars unlocks the cosmetic **Gilded Ward** palette (gold-tinted Core and UI trim). No gameplay power is locked behind stars.
- **Retention levers in v1:** three-star replay, alternate solutions, self-imposed challenges (e.g., clear Fault Line without Swap), fast restart, shareable text result.
- **Share string (example):** `WIZBREACH L5 ★★★ 3 turns · Core 5/5 · 0 rewinds` — copy from the victory card via Web Share API when available, clipboard otherwise. No personal data.
- **Post-launch candidates (not in v1):** *Daily Ward* (one deterministic seeded 5×5 puzzle per day, needs an offline-verified generator + solver), additional ward packs, a fourth wizard, palette cosmetics, localization. These are explicitly out of the current scope and budget.
- **No dark patterns:** no energy timers, no login streaks, no loot boxes, no ads, no fake scarcity.

---

## 9. Art & Audio Direction

### 9.1 Visual Identity — "Pocket Diorama"

- **Composition:** a floating square slab of warm sandstone brick suspended in a deep indigo void, lit from above like a tabletop miniature. The 5×5 grid is always fully visible, with a subtle bevelled rim and cliffs on the near sides. There is no skybox detail that competes with unit silhouettes.
- **Projection:** 2:1 isometric diamonds (logical tile footprint 64×32 px, rendered at devicePixelRatio up to 2×). Units are 2D pre-rendered sprites or vector-style layered shapes with drop shadows anchored to their tile. Sorting is strictly by tile row plus elevation; small props (rift lip, wall corner) never occlude unit heads or intent badges.
- **Palette:**

| Element | Color family | Notes |
|---|---|---|
| Void background | Deep indigo → blue-violet gradient | Soft drifting motes; low contrast |
| Floor | Warm sandstone / terracotta | Checker subtlety at 4% value shift |
| Walls | Cool slate with pale cap | Chunky, readable block silhouette |
| Rifts | Near-black center, luminous violet rim, spiral glyph | Never confused with floor or Ward |
| Core | Amber/gold pillar with white-hot core | Pulses slowly with remaining HP; cracks at ≤50%; dims at 0 |
| Wizards | Teal/cyan cloth + warm brass | Gust = broad shoulders/bellows staff; Slipp = lanky/offset scarf, twin rings; Bram = squat/square, brick-shaped pack, trowel shield |
| Enemies | Coral/magenta bodies, ivory teeth/eyes | Mite = round tripod-ish nibbler; Spitter = pot-bellied tripod with tube snout; Brute = massive blocky forearms, tiny head |
| Ward | Translucent mint glass bricks | Glows while active; shatters into geometric shards |
| Danger / intent | Vermilion red-orange with black chevrons | Used only for damage numbers, attack badges, lethal End Turn state |
| Magic (Bolt) | Warm white-gold streak | Contrasts with teal wizards and magenta enemies |

- **Readability rules:**
  - Each enemy shows HP as small pips above its sprite (1 pale pip for Mite, 2 for Spitter, 4 segmented pips for Brute). Damage removes pips with a small pop.
  - Enemy ID tag (`M1`, `S1`, `B1`) is drawn on tap/hover or in an optional "labels" accessibility toggle; it never floats over the board by default.
  - Intent badges sit above or beside the enemy: arrow chevrons for movement, a red bite/impact icon for attacks, a dotted beam for Spitter LOS (teal when blocked, red when open). A blocked Spitter displays a small shield icon.
  - Rifts, Wards, and walls have distinct silhouettes even in grayscale.

- **Motion language:** springy, readable, exaggerated but short. Pushed enemies stretch slightly along the push direction, squash on collision, and blink out with a puff; Rift falls spiral downward with a shrinking ring; swaps leave short afterimage ribbons; Core hits shake the camera by 2–3 px and spawn crack decals. No animation exceeds 0.6 s; the player can tap to skip or speed up.
- **Flavor props:** tiny lanterns, a municipal "Ward Authority" plaque, drifting dust motes, small tufts of moss on walls. Props never occupy gameplay-relevant silhouettes.

### 9.2 Audio

| Cue | Description |
|---|---|
| **Music — Menu** | 50–70 s loop: warm plucked kalimba/marimba, soft pad, brushed shaker, 84 BPM. Cozy municipal-fantasy heist vibe. |
| **Music — Gameplay** | 60–90 s loop: light bass pulse, pizzicato ostinato, hand percussion, occasional bassoon-like woodwind for comic gravity. Mixed low under SFX. |
| **Ambient layer** | Very quiet void wind and occasional glass chime; no dialogue ducking needed. |
| **UI tap / select** | Soft wooden click / rising glass note. |
| **Move** | Cloth swish + two soft foot taps (pitch rises on the second step). |
| **Bolt** | Tight "pew-tock" with an ivory impact tick. |
| **Gale** | Breath whoosh, slide scrape, rubbery "bonk" on collision; a descending "plop" and reverse chime for Rifts. |
| **Swap** | Two-way zip and pop, like swapping two cups. |
| **Ward** | Glassy "brick snap" with a minty hum; shatter when broken. |
| **Core hit** | Low stone thump + porcelain crack; louder and more cracked on 2-damage Brute hits. |
| **Enemy move / stuck** | Tiny scuttle / confused squeak; Spitter's blocked shot plays a dry "pfft." |
| **Victory** | Three rising chimes matching stars earned + warm resolving chord. |
| **Defeat** | Descending two-note bassoon sigh; Core power-down; no harsh buzzer. |

- **Budget:** ≤ 800 KB total compressed audio (short loops + short SFX). All SFX are short (≤ 1.2 s) and pre-decoded on first user gesture. Music can be disabled independently of SFX; settings persist.
- **Haptics:** optional 10 ms light tap on unit select / valid cast; 25 ms double pulse on Core damage. Disabled when Reduced Motion or battery-saver is on. Never required for feedback.
- **No voice acting.** Quips are speech bubbles with a soft paper-pop sound.

---

## 10. Technical Design & Data

### 10.1 Recommended Stack

| Layer | Choice | Rationale |
|---|---|---|
| Language | TypeScript (strict) | Type-safe rules, level data, and UI in one language; the Python reference engine remains an independent CI oracle |
| Build | Vite | Small bundle, fast dev server, static output |
| Renderer | PixiJS (WebGL with Canvas fallback) or plain Canvas2D | 5×5 board + ~10 sprites + particles is tiny; one atlas; no 3D engine |
| State | Immutable snapshot store (plain objects + structural clone) | Trivial Undo/Rewind and ghost preview; state size is a few hundred bytes |
| PWA | Workbox or hand-written service worker | Precached shell + assets; offline after first visit |
| Hosting | GitHub Pages project site (`https://mode777.github.io/wizbreach/`) via Actions | No server runtime or database; Vite `base` must be `/wizbreach/` (from `VITE_BASE_PATH`) or relative `./` |
| Audio | Web Audio API (single context unlocked on first tap) | Precise short SFX, low latency; graceful mute |
| Persistence | `localStorage` (`wizbreach.v1`) | Best stars, unlocks, settings, optional active attempt |
| QA tooling | Python reference engine + verify script (this repo's `tools/`) | Machine-verifies every walkthrough and rule edge case |

### 10.2 Application Architecture

```
src/
  rules/            pure TypeScript rules engine (no DOM)
    types.ts        State, Unit, Enemy, Tile, Action
    geometry.ts     coordinates, Manhattan distance, BFS move reachability
    spells.ts       Bolt, Gale, Swap, Ward
    push.ts         §5.7 step algorithm
    enemyPhase.ts   ordering, greedy step, Spitter LOS
    preview.ts      clone + simulate enemy phase -> intent list + total damage
    stars.ts        win/par/flawless evaluation
    engine.test.ts  unit tests (Vitest or node:test)
  content/
    levels/L1..L5.json   authored level data
    validate.ts     schema + tile/ID validation at build time
  state/
    store.ts        currentState, undoStack, snapshots, rewind charges
    persist.ts      localStorage wrapper with schema versioning
  render/
    iso.ts          tile <-> screen projection, picking
    board.ts        terrain, highlights, ghost trajectory
    units.ts        sprite atlas, HP pips, intent badges, selection
    fx.ts           particles, shake, damage numbers, reduced-motion variants
  ui/
    Hud.tsx / hud.ts   top bar, squad chips, spell tray, End/Undo/Rewind
    overlays.ts       victory/defeat cards, pause, help, rules ledger
    tutorial.ts       first-time coach marks
  audio/
    audio.ts        SFX/music manager, mute, unlock-on-gesture
  main.ts           bootstrap, input loop, render loop
  sw.ts             service worker precache
```

- **Rules engine purity:** all game logic (state transitions, legality, previews, star evaluation) lives in `rules/` and is deterministic and DOM-free. The UI dispatches actions; the engine returns a new state plus an event list for animation. This allows Node-based unit tests and fuzz/replay tests.
- **Ghost preview:** `preview(state)` clones the state, runs `enemyPhase(clone)` and returns per-enemy action descriptors plus `totalCoreDamage`. The UI calls it after every committed state change. Cost is microseconds for a 5×5 board.
- **Undo:** each player action pushes a snapshot onto `undoStack`; Undo pops and restores. End Turn clears `undoStack` and pushes the start-of-turn snapshot onto `rewindStack` if needed.
- **Rewind:** `rewindStack` holds snapshots `S_1..S_T`; restoring pops to the target snapshot; snapshot history before that target is preserved so repeated Rewinds can walk further back. Restoring clears `undoStack` for the current turn (player can still Undo new actions they take after the Rewind).
- **No random source:** the production rules engine never imports `Math.random()`. A seeded RNG exists only in future/offline tools if a Daily Ward is added post-launch.
- **Rendering loop:** render only on state change or active animation (no idle spin except small ambient particles, throttled to 30 fps when idle and paused when tab hidden). Hit-testing maps pointer coordinates back to the isometric grid diamond.
- **Progressive enhancement:** if WebGL context fails, renderer falls back to Canvas2D; if audio is unavailable, game remains fully playable with visual/numeric feedback.
- **Deployment (GitHub Pages):** `.github/workflows/pages.yml` builds the app with Node 24 and deploys the Pages artifact. `actions/configure-pages` supplies the project base path (exported as `VITE_BASE_PATH`, expected `/wizbreach/`). While no `package.json` exists, the workflow publishes the static placeholder in `site/`; once the Vite app exists, `npm run build` → `dist/` replaces it automatically. Pushes to `main` trigger the workflow, and `scripts/factory/post_merge.sh` dispatches it after factory auto-merges (whose `GITHUB_TOKEN` merges do not emit `push` workflow events).

### 10.3 Level Data Schema

```json
{
  "id": "L1",
  "name": "First Spark",
  "par": 2,
  "core": { "tile": "E1", "hp": 3 },
  "squad": ["Gust"],
  "wizards": { "Gust": "C1" },
  "walls": ["A5", "E5"],
  "rifts": [],
  "enemies": [
    { "id": "M1", "kind": "Mite", "tile": "D1", "hp": 1 },
    { "id": "M2", "kind": "Mite", "tile": "B2", "hp": 1 },
    { "id": "M3", "kind": "Mite", "tile": "B3", "hp": 1 }
  ],
  "walkthrough": ["B Gust M1", "E", "G Gust M2 N"],
  "quips": { "start": ["Three Mites. I'll let physics handle the paperwork."] }
}
```

- **Validation rules:** walls, rifts, the Core tile, wizard start tiles, and enemy start tiles are mutually disjoint; every unit stands on Floor, never on a wall, Rift, or Core; wizards exactly match the declared squad; enemy `kind` is one of `Mite`, `Spitter`, `Brute` with base HP 1/2/4 matching its kind; all enemy IDs are unique; walkthrough syntax parses against the action grammar. Build fails on any invalid level.
- **Content files:** the five canonical level definitions are in `tools/levels_data.py` (reference) and should be mirrored to `src/content/levels/*.json` during production. The GDD's §7 maps and walkthroughs are the source of truth for both.

### 10.4 Save Data

```json
{
  "version": 1,
  "unlocked": 5,
  "best": {
    "L1": { "stars": 3, "bestTurns": 2, "bestCore": 3 },
    "L2": { "stars": 3, "bestTurns": 2, "bestCore": 3 }
  },
  "settings": { "music": true, "sfx": true, "haptics": true, "reducedMotion": false, "labels": false },
  "activeAttempt": null
}
```

- `activeAttempt` (optional): serialized current state + undo/rewind stacks for resuming an in-progress level after closing the tab. Cleared on victory, defeat-retry, or level change. If corrupted or version-mismatched, discard silently and start the level fresh.
- Version migrations: unknown/missing fields fall back to defaults; no server sync.

### 10.5 Test Plan & CI Gates

**Unit tests (rules):**

- Coordinate/Manhattan helpers; BFS reachability with every blocker type; no passing through allies/enemies/Wards/Rifts/Core/walls.
- Bolt range boundary (≤3 valid, 4 invalid), through-wall legality, lethal removal and immediate victory.
- Gale: every branch of the push priority (edge, wall, Core, Ward, Rift, wizard, enemy, empty floor); budget 2 vs Brute 1; second-step collisions; simultaneous enemy deaths; Rift at step 1 and step 2; target dies mid-push.
- Swap: enemy/ally targets, out-of-range, self-target rejected, budgets remain with wizards, through-wall range, no hazard trigger.
- Ward: legal/illegal tiles (wall, Rift, Core, unit, existing Ward, range 4), expiry at next player turn, collision damage and removal, LOS blocking, path blocking.
- Enemy order: mixed Brute/Spitter/Mite setup asserting exact action sequence and tie-breaks (y desc, x asc within type).
- Greedy step: H-first, fallback V, stay if both blocked, no attack after moving, attack when adjacent at start.
- Spitter LOS: blocked by wall/Ward/wizard; **not** blocked by Rift, Mite, Brute, or other Spitter; not aligned → no shot.
- Turn flow: budgets refresh, Ward fades, turn counter increments, defeat mid-enemy-phase stops remaining actions, victory mid-player-phase stops further actions.
- Preview equals actual enemy phase result across a generated fuzz corpus of random legal states (determinism/exactness property).
- Undo/Rewind: snapshots restore bit-identical state; Rewind charges decrement; Turn 1 during player phase disabled; defeat-screen Rewind restores `S_T`; repeated Rewinds walk back snapshots.
- Stars: all combinations of turns/par and Core HP; Rewinds/Undo do not affect stars.
- Save/load: round-trip, corrupted JSON recovery, version field defaults.

**Content CI (per level):**

1. Schema and tile validation passes.
2. The reference walkthrough replays to `won = true`, `core_hp == core_max`, `turn ≤ par`.
3. The start-of-turn ghost preview displayed in the GDD/tutorial matches the engine's preview.
4. No reference action is illegal after the preceding action.
5. Screenshot/golden tests for portrait 360×640, 390×844, 412×915, tablet 768×1024, and desktop 1280×800.
6. Performance smoke: cold load on throttled 4G/mid-tier profile; initial JS+CSS < 200 KB gzipped, total first load < 1.5 MB, logic tick < 1 ms, 60 fps during animations (30 fps minimum under Reduced Motion/idle).

### 10.6 Performance & Browser Budgets

| Metric | Target |
|---|---|
| Total first-load payload (HTML + JS + CSS + art + audio, compressed) | ≤ 1.5 MB |
| JS + CSS gzipped | ≤ 200 KB |
| Time to interactive on mid-tier Android over 4G | ≤ 2.5 s (cached repeat ≤ 1 s) |
| Logic resolution of one action or full enemy phase | < 5 ms (typical < 1 ms) |
| Rendering | 60 fps target during animations; ≤ 100 MB memory; pause when tab hidden |
| Offline | 100% playable after first full load |
| Network requests during play | Zero |
| Storage | < 50 KB localStorage total |
| Accessibility | Lighthouse ≥ 95 for Performance/Best Practices/Accessibility where applicable; manual screen-reader labels on all controls |

- **Asset pipeline:** one sprite atlas (terrain tiles, 3 wizards × ~6 animation frames, 3 enemies × ~6 frames, VFX sheet, UI icons), 2 short audio loops, ~20 short SFX. Use texture compression where supported; total art+audio ≤ 1.25 MB.
- **Battery/thermal:** cap DPR at 2 (or 1.5 on low-end devices via `navigator.hardwareConcurrency`/memory hints); ambient particles low count; audio stops on blur; `prefers-reduced-motion` auto-enables reduced motion.

### 10.7 Observability (Optional, Privacy-Friendly)

- Default build: **no analytics network calls**. Optional hosted build may enable aggregate, cookie-free events with consent where required: `level_start`, `level_end` (win/loss, turns, Core HP, stars, rewinds used), `undo_used`, `rewind_used`, `retry`, `help_opened`, `load_time`.
- No PII, no fingerprinting, no ad IDs. Dashboards track: tutorial drop-off (L1→L2), attempts per win, 3★ rate per level, Rewind usage (frustration signal), median turns vs Par, and crash/JS-error rate.
- Target heuristics for launch tuning: L1 completion ≥ 90%, L5 completion ≥ 45% of starters, overall 3★ rate 35–65% (if lower, check clarity; if higher, consider harder par/level variants post-launch).

---

## 11. Production Plan, Scope & Risks

### 11.1 Scope (Vertical Slice = This Document)

**In scope**

- Five authored levels (§7) with all maps, enemy rosters, and verified 3★ walkthroughs.
- Three wizards, four spells, three enemy types, five board features.
- Exact rules engine, ghost preview, Undo, Rewind, Retry, star scoring, level select.
- Portrait mobile-browser UI, PWA offline support, reduced-motion and basic accessibility.
- Art/audio polish sufficient for launch quality on one tileset.

**Explicitly out of scope**

- Daily seeded mode, extra levels, fourth wizard, enemy variants, upgrade drafting, story cutscenes, voice, localization beyond English, leaderboards, accounts, ads/IAP, level editor, multiplayer.

### 11.2 Suggested 10-Week Plan (small team)

| Week | Milestone | Deliverables |
|---|---|---|
| 1 | Rules core | `rules/` types, movement, spells, push, enemy phase, preview; unit tests for §5 |
| 2 | Verification tooling | Level schema, validator, Python reference engine + `verify.py`; CI gate skeleton |
| 3 | Levels 1–3 blockout | Grey-box UI; L1–L3 playable and verified 3★; Undo/Rewind working |
| 4 | Levels 4–5 + tuning | L4–L5 playable and verified; Par tuning; alternate-solution playtests |
| 5 | Art pass 1 | Isometric tiles, wizard sprites, enemy sprites, intent icon set, VFX blockouts |
| 6 | UI & motion | Final HUD, spell tray, trajectory preview, victory/defeat cards, animation timings, reduced motion |
| 7 | Audio & PWA | Music/SFX integration, mute/haptics, manifest, service worker, offline test |
| 8 | Onboarding & accessibility | Coach marks, rules ledger, labels toggle, touch target audit, text scaling, screen-reader labels |
| 9 | QA & performance | Browser/device matrix, golden screenshots, load budget, fuzz preview-vs-actual, bug bash |
| 10 | Launch | Final content lock, static deploy, soft launch, metrics review, hotfix buffer |

**Assumed team:** 1 gameplay engineer/designer, 1 2D artist/animator (0.5–1 FTE), 1 UI/front-end generalist (or shared with engineer), contract audio (2–3 days), shared QA. If solo, art/audio scope must be cut to simpler vector/icon style and a single music loop.

### 11.3 Definition of Done (v1)

- [ ] All rules in §5 implemented exactly; every §10.5 unit test passes.
- [ ] All five levels load, validate, and are completable; reference walkthroughs pass content CI with 3★.
- [ ] Ghost preview is exact for every player action; End Turn badge always matches the resolved outcome (fuzz property test).
- [ ] Undo, Rewind, Retry, star persistence, and level unlocks work across reloads.
- [ ] Portrait 360×640 through tablet and desktop layouts are usable without horizontal scroll or overlapping HUD.
- [ ] Cold load ≤ 1.5 MB compressed and TTI ≤ 2.5 s on mid-tier 4G profile; 60 fps animations on reference devices.
- [ ] PWA installable; game fully playable offline after first load.
- [ ] Accessibility checklist (§6.5) verified; reduced-motion mode works.
- [ ] No P0/P1 bugs open; zero console errors; zero external requests during gameplay.

### 11.4 Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Rules confusion (Spitter LOS, Rifts, Ward timing, enemy order) | Medium | High | Exact ghost preview, contextual one-liners, full Rules Ledger, distinct visual language, verified tutorial levels |
| A level has an unintended trivial shortcut or is unsolvable as tuned | Medium | Medium | Reference engine + solver/fuzz tests; playtest alternate lines; keep Rifts purposeful; Par = verified reference turns |
| Mobile performance/audio issues on iOS Safari | Medium | Medium | Canvas2D fallback, small atlas, single audio context unlocked on first tap, DPR cap, test on real mid-tier devices |
| Puzzle frustration leads to L3–L5 drop-off | Medium | Medium | Free Undo, 2 Rewinds, generous Core HP absorbs one mistake, concise rules, skip animations |
| Scope creep (extra levels/modes/meta) | High | Medium | Hard content budget in §3; Daily Ward and upgrades explicitly post-launch |
| Input ambiguity on isometric grid | Low–Medium | Medium | Tap-to-select/tap-to-target only; direction arrows around target; large tiles; optional tile labels; hit-testing tests on all aspect ratios |
| Preview/resolution mismatch bugs | Low | High | Both use the same pure resolver; property test compares preview clone against actual enemy phase for every legal state sampled |

### 11.5 Post-Launch Backlog (Not v1)

1. **Daily Ward:** seeded daily 5×5 puzzle, deterministic solver-generated and offline-verifiable; shareable emoji grid; requires generator + difficulty calibration.
2. **Ward Packs:** 5–10 additional levels introducing a fourth hazard (e.g., conveyor glyph) and a fifth enemy variant.
3. **Cosmetic palettes:** Gilded Ward (15★), additional themes tied to achievements, no gameplay effect.
4. **Localization:** externalize all strings; priority languages after English engagement data.
5. **Challenge medals:** per-level constraints (e.g., "No Swap," "2 wizards only") as opt-in replay modifiers once core metrics are healthy.

---

## 12. Appendices

### Appendix A — Reference Engine & Verification

The rules in §5 are implemented as a dependency-free Python 3 reference engine under `tools/`:

| File | Purpose |
|---|---|
| `tools/sim.py` | State model, movement, spells, push algorithm, enemy phase, Spitter LOS |
| `tools/levels_data.py` | Canonical definitions of L1–L5 and reference walkthrough actions |
| `tools/levels.py` | Level construction, action parser (`M/B/G/X/W/E`), exact ghost preview, walkthrough runner |
| `tools/verify.py` | Replays all five walkthroughs and asserts victory, full Core, and turn count ≤ Par |
| `tools/solver.py` | Breadth-first solver over player turns for small-squad verification/search (L1–L2) |

Run:

```bash
cd tools
python3 verify.py
```

Expected summary (also the content-CI contract):

| Level | Result | Turns / Par | Core | Stars |
|---|---|---|---|---|
| L1 First Spark | WIN | 2 / 2 | 3/3 | ★★★ |
| L2 Trading Places | WIN | 2 / 2 | 3/3 | ★★★ |
| L3 Hold the Gate | WIN | 3 / 3 | 4/4 | ★★★ |
| L4 Fault Line | WIN | 3 / 3 | 5/5 | ★★★ |
| L5 Twin Lanes | WIN | 3 / 3 | 5/5 | ★★★ |

Additional verified properties from the reference tools:

- L1's shortest full-Core win is 2 turns; L2's shortest full-Core win is 2 turns.
- L2 has **no** full-Core win in ≤ 4 turns if Slipp's Swap is disabled; Swap is strictly required for a Flawless clear.
- All five start-of-turn ghost previews and all enemy-phase outcomes described in §7 are taken from the reference engine output, including sequential order effects (for example, M2 stepping into D2 after M1 vacates it, or M1 being blocked at D2 when Gust occupies C2).

### Appendix B — Walkthrough Action Lists (QA / CI form)

```
L1: B Gust M1 | E | G Gust M2 N
L2: X Slipp S1 | M Gust D3 | G Gust S1 E | E | G Gust M1 N
L3: W Bram E4 | M Gust B3 | B Gust B1 | M Slipp B2 | B Slipp B1 | E | M Gust D3 | G Gust S1 W | B Slipp M1 | B Bram B1 | E | B Bram B1
L4: M Gust C2 | G Gust S1 S | X Slipp B1 | B Bram B1 | E | B Gust M1 | B Slipp M2 | B Bram B1 | E | B Gust B1 | B Slipp B1
L5: G Gust S1 W | X Slipp S2 | B Bram B1 | M Gust D4 | E | G Gust B1 W | B Bram B1 | M Slipp C1 | B Slipp B1 | E | B Slipp S2 | B Bram S2 | G Gust M2 S
```

Notes for QA:

- `E` ends the current player turn and resolves the enemy phase; actions after `E` belong to the next player turn.
- Victory in L3, L4, and L5 occurs during the player phase with no End Turn after the final action; that is correct by §5.11.
- When a target enemy has moved (e.g., Brute B1 after Swap/advance), IDs are stable; `B Bram B1` always targets the Brute wherever it stands, provided it is within range 3.

### Appendix C — Rules Quick Card (One-Page Summary)

| Rule | Value |
|---|---|
| Board | 5×5, columns A–E, rows 1–5, Manhattan distance, no diagonals |
| Wizard turn | 1 Move (≤ 2 tiles) + 1 Cast (Bolt or signature), either order |
| Spell range | Manhattan ≤ 3; ignores walls, Wards, units, LOS |
| Bolt | 1 damage to one enemy |
| Gale | Push enemy: budget 2 (Mite/Spitter) or 1 (Brute) |
| Swap | Trade tiles with any other living unit in range 3; no damage, no hazard triggers |
| Ward | Empty floor in range 3; blocks movement and LOS; stops a pushed enemy for 1 damage and breaks; expires start of next player turn |
| Push stops on | Wall/Ward/Core/edge (1 damage), Rift (destroy), unit (1 to target, 1 to enemy partner), or empty budget |
| Mite | 1 HP; adjacent → Bite Core 1; else greedy 1 step (H then V) |
| Spitter | 2 HP; stationary; aligned row/col, LOS clear of walls/Wards/wizards → Core 1; blockers are only walls/Wards/wizards |
| Brute | 4 HP; adjacent → Smash Core 2; else greedy 1 step; Heavy = Gale push 1 |
| Enemy order | Brute → Spitter → Mite; within type high y first, then low x |
| Ghost preview | Full clone simulation, exact, refreshed after every action |
| Victory | Immediately when last enemy dies; turn count = current turn T |
| Defeat | Immediately when Core HP reaches 0 |
| Stars | ★ win · ★★ win by Par · ★★★ zero Core damage; Rewinds/Undo never affect stars |
| Undo | Free, unlimited, current Player Phase only |
| Rewind | 2 charges; restores start of latest completed player turn (or defeat turn from defeat screen) |

---

*End of Game Design Document.*
