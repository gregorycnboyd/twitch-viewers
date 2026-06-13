# SCRAPFALL — Solo ARC Raider

A single-player, third-person **extraction looter** in the browser, inspired by
ARC Raiders. Go topside, scavenge the ruins, fight the ARC machines, reach an
extraction beacon, then craft better gear at your base and go again.

Built with [Three.js](https://threejs.org/) (vendored, works fully offline).
No build step, no dependencies. All sound effects are procedurally generated
with WebAudio — no asset files at all.

## Run it

```bash
node game/serve.js          # from the repo root
# or: npm run game
```

Then open **http://localhost:8080** in a desktop browser (Chrome/Edge/Firefox).

Any static file server works too, e.g. `python3 -m http.server -d game 8080`.

## The loop

1. **The Den (base)** — manage your *stash* (safe storage), pick a weapon and
   pack supplies into your *backpack*, and craft at the *workbench*.
2. **Deploy topside** — a procedurally laid-out ruin crawling with ARC
   machines. Open supply crates, lockers and military chests, grab ground
   salvage, and strip destroyed machines for rare parts.
3. **Extract** — reach one of the two green beacons and hold position for 6
   seconds. Everything in your backpack comes home.
4. **Die, and you lose your weapon and backpack.** Your stash is always safe.
5. A timer ticks while you're topside — overstay and the **ARC swarm** hunts
   you relentlessly.

## The machines

| Machine | Behaviour | Notable salvage |
|---|---|---|
| **ARC Tick** | Small swarmer, lunges in melee | Scrap, ARC Alloy |
| **ARC Wasp** | Flying drone, fires energy bolts | ARC Alloy, Power Cells |
| **ARC Sentinel** | Heavy walker, burst cannon | Optics, Weapon Parts, Alloy |

## Crafting highlights

- **Weapons:** M9 Scrapper (pistol) → KZ Stitcher (SMG) → Bulwark-8 (shotgun)
  → Ferro DMR (rifle)
- **Explosives:** Frag grenades
- **Medical:** Bandages (quick-use) and Medkits (full heal)
- **Ammo:** Light / Medium / Shells from scrap
- **Gear:** Field Pack — a permanent +6 backpack slots upgrade

## Controls

| Key | Action |
|---|---|
| `W A S D` | Move |
| `Shift` | Sprint |
| `Space` | Jump |
| Mouse | Look / aim |
| `LMB` / `RMB` | Fire / aim down sights |
| `R` | Reload |
| `E` | Interact (loot, containers) |
| `Q` | Use bandage |
| `G` | Throw grenade |
| `Tab` | Backpack |
| `Esc` | Pause |

Progress (stash, loadout, unlocks, stats) is saved automatically to
`localStorage`.
