# 夢 ㆍ 𝑌𝑢𝑚𝑒 // STARFRONT

A live sci-fi territory war holomap built for **夢 ㆍ 𝑌𝑢𝑚𝑒** (`club-d823d67a`) powered by the Chess.com Public Data API.

## Quick Start

```bash
npm install
npm run sync   # Fetch latest members, ratings, and intra-club games from Chess.com
npm run dev    # Start local dev server (also enables the "Sync Live" button in the UI)
```

## How It Works
- **3 Factions:** *Aether Protocol*, *Crimson Eclipse*, and *Obsidian Singularity* — auto-balanced across all club members via snake-draft.
- **19 Orbital Sectors:** Connected by warp lanes around the neutral **Yume Nexus Core**.
- **Real Chess.com Games Drive the Map:**
  - **Rival Clash (Faction A vs Faction B):** Rapid/Daily win deals `2` dmg, Blitz/Bullet deals `1` dmg, and +100 Elo upsets deal `+1` crit dmg to an adjacent enemy sector. Dropping a sector to `0` shields flips ownership!
  - **Allied Sparring (Same Faction):** Repairs `+1` shield on your weakest border sector.
  - **Official Club Match Wins:** Drops a `2`-dmg Orbital Strike.
- **Customize Factions:** Swap members live in the **Fleet Roster** tab and copy overrides into `src/data/factionOverrides.json`.
