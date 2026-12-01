// Don't Starve Together farm plant data.
// Nutrients per growth stage: [Growth Formula, Compost, Manure]
// (negative = consumed, positive = returned to the soil).
// Sources: the reference spreadsheet and the wiki "Summary" table
// (dontstarve.wiki.gg/wiki/Farming_(DST)), which agree with each other.

const SEASONS = [
  { id: "autumn", name: "Autumn", icon: "🍂" },
  { id: "winter", name: "Winter", icon: "❄️" },
  { id: "spring", name: "Spring", icon: "🌸" },
  { id: "summer", name: "Summer", icon: "☀️" },
];

const NUTRIENTS = [
  { id: "F", name: "Growth Formula" },
  { id: "C", name: "Compost" },
  { id: "M", name: "Manure" },
];

// water: soil moisture drained per second (wiki)
const CROPS = [
  { id: "carrot",      name: "Carrot",       color: "#f08a24", seasons: ["autumn", "winter", "spring"],           n: [-4,  2,  2], water: 0.0075 },
  { id: "pumpkin",     name: "Pumpkin",      color: "#e0601b", seasons: ["autumn", "winter"],                     n: [-4,  2,  2], water: 0.02 },
  { id: "corn",        name: "Corn",         color: "#f2d03b", seasons: ["autumn", "spring", "summer"],           n: [ 2, -4,  2], water: 0.0075 },
  { id: "asparagus",   name: "Asparagus",    color: "#7fb84a", seasons: ["winter", "spring"],                     n: [ 2, -4,  2], water: 0.0075 },
  { id: "potato",      name: "Potato",       color: "#b58a5a", seasons: ["autumn", "winter", "spring"],           n: [ 2,  2, -4], water: 0.0075 },
  { id: "eggplant",    name: "Eggplant",     color: "#7b4fa8", seasons: ["autumn", "spring"],                     n: [ 2,  2, -4], water: 0.02 },
  { id: "tomato",      name: "Toma Root",    color: "#e03b3b", seasons: ["autumn", "spring", "summer"],           n: [-2, -2,  4], water: 0.035 },
  { id: "watermelon",  name: "Watermelon",   color: "#3fa35b", seasons: ["spring", "summer"],                     n: [ 4, -2, -2], water: 0.035 },
  { id: "dragonfruit", name: "Dragon Fruit", color: "#e0478f", seasons: ["spring", "summer"],                     n: [ 4,  4, -8], water: 0.02 },
  { id: "pepper",      name: "Pepper",       color: "#c4221f", seasons: ["autumn", "summer"],                     n: [ 4,  4, -8], water: 0.0075 },
  { id: "durian",      name: "Durian",       color: "#8a8d2a", seasons: ["spring"],                               n: [ 4, -8,  4], water: 0.0075 },
  { id: "garlic",      name: "Garlic",       color: "#d9d2c0", seasons: ["autumn", "winter", "spring", "summer"], n: [ 4, -8,  4], water: 0.0075 },
  { id: "onion",       name: "Onion",        color: "#c98ac4", seasons: ["autumn", "spring", "summer"],           n: [-8,  4,  4], water: 0.02 },
  { id: "pomegranate", name: "Pomegranate",  color: "#9e1e3c", seasons: ["spring", "summer"],                     n: [-8,  4,  4], water: 0.02 },
];

const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

const RULES = {
  tileUnits: 4,          // 1 tile = 4 game units
  slotsPerSide: 3,       // 3x3 mounds per tile (9 plants)
  familyMin: 4,          // at least 4 of the same plant, counting itself
  familyRadius: 4,       // within 1 tile
  nutrientRadius: 4,     // "nearby" nutrient model: tiles within 1 tile of the plant
  overcrowdMax: 10,      // more than 10 plants on a tile = stress
};
