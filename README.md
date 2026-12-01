# Giant Crop Planner — Don't Starve Together

A no-login web tool to plan Don't Starve Together farms that grow **giant crops from seed combinations alone**, without fertilizer.

**Open it:** https://rodrigo-yuji.github.io/crops/

## Features

- **Editable farm:** a grid of soil tiles (up to 8×8). Pick a seed and click or drag; right-click erases.
- **Two mound layouts:** square (3×3 = 9 mounds per tile) or hexagonal (the game's 2-3-2-3 zigzag rows = 10 mounds, the most before overcrowding). The hex pattern is not symmetric, so a ↻ button turns it 90° at a time to match how the soil was tilled. The switch sits under Save image; combos, generator, size table, guide, image and link all follow it.
- **Seed table** with each crop's Growth Formula / Compost / Manure use per stage, side by side.
- **Nutrients:** not distance-based. Each tile has its own pool, shared only by the plants on it; a plant is flagged when a nutrient it consumes is short on its tile. The whole farm also gets a running total.
- **Undo / redo** buttons beside the farm (also Ctrl+Z / Ctrl+Y).
- **English / Portuguese** switch in the header.
- **Color-vision modes** (protan, deutan, tritan and achromat types): status colors switch to palettes that stay distinct, and every status dot also carries a symbol.
- **Farm totals:** seeds planted, ready to go giant, family incomplete, nutrient deficit and out of season.
- **Everything lives in the link:** the farm, season, size, language and color-vision mode are in the URL, so a bookmark always reopens the same view.
- **Family rule:** flags plants that don't have 4 of the same crop (counting themselves) within 1 tile.
- **Season:** flags out-of-season plants.
- **Companion finder:** pick an in-season seed and see which other in-season seeds balance its nutrients. One click generates the farm with tidy, repeating tile patterns (seeds in columns) that complete families. Each mix also lists the farm sizes (up to 4×4) where every plant goes giant; click one to resize and generate.
- **Size advice:** when a generated farm can't complete every family at its size, the planner says how many plants miss out and offers sizes that work.
- **Planting guide:** tiles that share a layout get the same letter, marked when turned or mirrored. The guide walks tile by tile with the mounds numbered in planting order.
- **Next season:** shows which seeds stay in season, which swap for a seed with the same nutrients, and switches the farm over in one click.
- **Water:** each seed's water need, plus the farm's average and thirstiest tile.
- **Save image:** downloads a PNG of the farm.
- **Phone layout:** compact header, farm first, and the seeds in a bar at the bottom of the screen.
- **Saves automatically** in the browser and makes a **shareable link** for the layout.

## Sources

- [Farming (DST) — Don't Starve Wiki](https://dontstarve.wiki.gg/wiki/Farming_(DST))
- [The Starver's Guide to Self-Feeding Farms — Klei Forums](https://kleiforums.com/forums/topic/123986-the-starvers-guide-to-self-feeding-farms/)

Fan project, not affiliated with Klei Entertainment. Icons are original drawings, not game art.

## Run locally

Static files only. Serve the folder with any static server, for example:

```
python -m http.server 8000
```
