// Dados das plantas de fazenda do Don't Starve Together.
// Nutrientes por estágio: [Fórmula de crescimento, Composto, Esterco]
// (negativo = consome, positivo = devolve ao solo do mesmo tile).
// Fontes: planilha de referência do usuário e a tabela "Summary" da wiki
// (dontstarve.wiki.gg/wiki/Farming_(DST)), que conferem entre si.

const SEASONS = [
  { id: "autumn", name: "Outono", icon: "🍂" },
  { id: "winter", name: "Inverno", icon: "❄️" },
  { id: "spring", name: "Primavera", icon: "🌸" },
  { id: "summer", name: "Verão", icon: "☀️" },
];

const NUTRIENTS = [
  { id: "F", name: "Fórmula de crescimento", short: "F" },
  { id: "C", name: "Composto", short: "C" },
  { id: "E", name: "Esterco", short: "E" },
];

// water: consumo de umidade por segundo (wiki)
const CROPS = [
  { id: "carrot",      name: "Cenoura",     en: "Carrot",       abbr: "Ce", color: "#f08a24", seasons: ["autumn", "winter", "spring"],           n: [-4,  2,  2], water: 0.0075 },
  { id: "pumpkin",     name: "Abóbora",     en: "Pumpkin",      abbr: "Ab", color: "#e0601b", seasons: ["autumn", "winter"],                     n: [-4,  2,  2], water: 0.02 },
  { id: "corn",        name: "Milho",       en: "Corn",         abbr: "Mi", color: "#f2d03b", seasons: ["autumn", "spring", "summer"],           n: [ 2, -4,  2], water: 0.0075 },
  { id: "asparagus",   name: "Aspargo",     en: "Asparagus",    abbr: "As", color: "#7fb84a", seasons: ["winter", "spring"],                     n: [ 2, -4,  2], water: 0.0075 },
  { id: "potato",      name: "Batata",      en: "Potato",       abbr: "Ba", color: "#b58a5a", seasons: ["autumn", "winter", "spring"],           n: [ 2,  2, -4], water: 0.0075 },
  { id: "eggplant",    name: "Berinjela",   en: "Eggplant",     abbr: "Be", color: "#7b4fa8", seasons: ["autumn", "spring"],                     n: [ 2,  2, -4], water: 0.02 },
  { id: "tomato",      name: "Tomate",      en: "Toma Root",    abbr: "To", color: "#e03b3b", seasons: ["autumn", "spring", "summer"],           n: [-2, -2,  4], water: 0.035 },
  { id: "watermelon",  name: "Melancia",    en: "Watermelon",   abbr: "Me", color: "#3fa35b", seasons: ["spring", "summer"],                     n: [ 4, -2, -2], water: 0.035 },
  { id: "dragonfruit", name: "Pitaia",      en: "Dragon Fruit", abbr: "Pi", color: "#e0478f", seasons: ["spring", "summer"],                     n: [ 4,  4, -8], water: 0.02 },
  { id: "pepper",      name: "Pimenta",     en: "Pepper",       abbr: "Pm", color: "#c4221f", seasons: ["autumn", "summer"],                     n: [ 4,  4, -8], water: 0.0075 },
  { id: "durian",      name: "Durian",      en: "Durian",       abbr: "Du", color: "#8a8d2a", seasons: ["spring"],                               n: [ 4, -8,  4], water: 0.0075 },
  { id: "garlic",      name: "Alho",        en: "Garlic",       abbr: "Al", color: "#d9d2c0", seasons: ["autumn", "winter", "spring", "summer"], n: [ 4, -8,  4], water: 0.0075 },
  { id: "onion",       name: "Cebola",      en: "Onion",        abbr: "Cb", color: "#c98ac4", seasons: ["autumn", "spring", "summer"],           n: [-8,  4,  4], water: 0.02 },
  { id: "pomegranate", name: "Romã",        en: "Pomegranate",  abbr: "Ro", color: "#9e1e3c", seasons: ["spring", "summer"],                     n: [-8,  4,  4], water: 0.02 },
];

const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

// Regras de estresse (wiki, Farming (DST)):
const RULES = {
  tileUnits: 4,          // 1 tile = 4 unidades do jogo
  slotsPerSide: 3,       // 3x3 covas por tile (9 plantas)
  familyMin: 4,          // pelo menos 4 da mesma planta, contando ela mesma
  familyRadius: 4,       // dentro de 1 tile de raio
  overcrowdMax: 10,      // mais de 10 plantas no tile = estresse
  giantMaxStress: 1,     // 0 a 1 ponto de estresse = colheita gigante
};
