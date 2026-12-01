# Giant Crop Planner — Don't Starve Together

A no-login web tool to plan Don't Starve Together farms that grow **giant crops from seed combinations alone**, without fertilizer.

**Open it:** https://rodrigo-yuji.github.io/crops/

## Features

- **Editable farm:** a grid of soil tiles (up to 8×8), each with 3×3 mounds. Pick a seed and click or drag; right-click erases.
- **Seed table** with each crop's Growth Formula / Compost / Manure use per stage, side by side.
- **Nutrients:** each tile shows its own balance, and the whole farm gets a running total. A plant is flagged when a nutrient it consumes is short in its range. You can choose between two models:
  - *Nearby tiles* (default): a plant uses the balance of every tile within 1 tile of it.
  - *Same tile only*: the per-tile model the wiki describes.
- **Family rule:** flags plants that don't have 4 of the same crop (counting themselves) within 1 tile.
- **Season:** flags out-of-season plants.
- **Companion finder:** pick an in-season seed and see which other in-season seeds balance its nutrients. One click generates the farm, and an optimizer arranges mounds inside each tile to complete families.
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
