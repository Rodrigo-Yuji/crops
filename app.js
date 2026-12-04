"use strict";

// Right after a deploy the browser may still hold the previous index.html. If this
// script finds an older page around it, reload once with a fresh URL to fetch the new one.
(() => {
  const needed = ["farm-stats", "cvd", "lang-switch", "btn-undo", "focus-picker", "size-tiles", "next-season", "guide", "layout-switch"];
  if (needed.every((id) => document.getElementById(id))) return;
  const KEY = "dst-planner-reloaded";
  if (sessionStorage.getItem(KEY)) return;
  sessionStorage.setItem(KEY, "1");
  const url = new URL(location.href);
  url.searchParams.set("r", Date.now());
  location.replace(url.toString());
  throw new Error("Outdated page; reloading.");
})();
sessionStorage.removeItem("dst-planner-reloaded");

// ---------- State ----------
const STORE_KEY = "dst-giant-planner-v1";
const MAX_SIDE = 8;
// ---------- Mound layouts ----------
// Positions are in game units inside one 4×4 tile (x right, y down).
// square: 3×3 grid (9 mounds). hex: the game's hexagonal tilling, rows of 2-3-2-3
// on an equilateral lattice (10 mounds, the most a tile holds before overcrowding).
// The hex pattern is not symmetric, so it comes in four turns: hex0 / hex90 /
// hex180 / hex270 (hex0 = 2 mounds on the top row).
// The 8 ways to turn/mirror a tile, about its centre; their order matches
// SYM_ICONS: as drawn, mirror ⇋, mirror ⇅, 180°, then the four with a 90° turn.
const TILE_SYMS = [
  ([x, y]) => [x, y], ([x, y]) => [4 - x, y], ([x, y]) => [x, 4 - y], ([x, y]) => [4 - x, 4 - y],
  ([x, y]) => [y, x], ([x, y]) => [4 - y, x], ([x, y]) => [y, 4 - x], ([x, y]) => [4 - y, 4 - x],
];
const ROT_CW = TILE_SYMS[5];
const HEX_STEP = 1.6; // mounds in a hex row: 5 per 8 units, so the grid repeats across tiles
const HEX_OVER = HEX_STEP / 2 - 0.4; // how far a row of 3 reaches past the tile edge (0.4)
const LAYOUTS = (() => {
  const U = RULES.tileUnits, a = U / 3;
  const square = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) square.push([(c + 0.5) * a, (r + 0.5) * a]);
  // The hex lattice runs on across tiles: rows 1 unit apart, mounds HEX_STEP (1.6)
  // apart in a row. Side by side, a tile's row of 2 meets the neighbour's row of 3
  // (tiles alternate 2-3-2-3 / 3-2-3-2), so 5 mounds share each 8 units of row and
  // the spacing stays the same across the border. Rows of 3 sit at 0.4, 2, 3.6;
  // rows of 2 at 1.2, 2.8.
  const hex0 = [];
  [2, 3, 2, 3].forEach((n, r) => {
    const y = 0.5 + r;
    for (let k = 0; k < n; k++) hex0.push([2 + (k - (n - 1) / 2) * HEX_STEP, y]);
  });
  const near = (p, q) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  // Index of each position after a transform, or null if it leaves the pattern.
  const permFor = (pos, f, target = pos) => {
    const perm = pos.map((p) => target.findIndex((q) => near(f(p), q)));
    return perm.every((j) => j >= 0) ? perm : null;
  };
  const build = (id, kind, pos, rot = 0) => {
    // Symmetries the pattern allows, as permutations: out[perm[i]] = tile[i].
    const syms = [], symIds = [];
    TILE_SYMS.forEach((f, k) => { const p = permFor(pos, f); if (p) { syms.push(p); symIds.push(k); } });
    // Planting / tidy-fill order: column by column (left to right), top to bottom.
    const order = pos.map((_, i) => i).sort((i, j) =>
      Math.round((pos[i][0] - pos[j][0]) * 100) || pos[i][1] - pos[j][1]);
    // Neighbouring mounds; vertical pairs weigh more so seeds line up in columns.
    const pairs = [];
    pos.forEach(([x1, y1], i) => pos.forEach(([x2, y2], j) => {
      if (j <= i) return;
      const dx = Math.abs(x1 - x2), dy = Math.abs(y1 - y2);
      if (Math.hypot(dx, dy) <= 1.6) pairs.push([i, j, dy > dx ? 2 : 1]);
    }));
    return { id, kind, rot, pos, syms, symIds, order, pairs, slots: pos.length };
  };
  const out = { square: build("square", "square", square) };
  let pos = hex0;
  for (const deg of [0, 90, 180, 270]) {
    const L = build(`hex${deg}`, "hex", pos, deg);
    // Neighbouring tiles interlock: across the rows, every other tile is the pattern
    // flipped (2-3-2-3 next to 3-2-3-2). Mound i of a flipped tile is the flip of mound i.
    const rowsAcross = deg % 180 === 0; // rows run left-right: alternate by tile column
    L.alt = pos.map(rowsAcross ? ([x, y]) => [x, 4 - y] : ([x, y]) => [4 - x, y]);
    L.rowsAcross = rowsAcross;
    L.altAxis = rowsAcross ? "col" : "row";
    out[`hex${deg}`] = L;
    pos = pos.map(ROT_CW);
  }
  // Turning a hex tile 90° clockwise: where each mound of one turn lands in the next.
  for (const deg of [0, 90, 180, 270]) {
    const cur = out[`hex${deg}`], next = out[`hex${(deg + 90) % 360}`];
    cur.rotNext = permFor(cur.pos, ROT_CW, next.pos);
  }
  return out;
})();
// Links made before the hex layout had turns used "hex".
const layoutId = (id) => (id === "hex" ? "hex0" : LAYOUTS[id] ? id : null);
let LAY = LAYOUTS.square;
let SLOTS = LAY.slots;
function setLayout(id) {
  state.layout = id;
  LAY = LAYOUTS[id];
  SLOTS = LAY.slots;
}

const state = {
  season: "autumn",
  layout: "square",
  rows: 2,
  cols: 2,
  tiles: [], // tiles[t][i] = crop id or null
  tool: "carrot",
  focus: null, // seed chosen in the companion finder
  lang: "en",
  cvd: "normal", // color-vision theme
};
const CVD_TYPES = ["normal", "protanopia", "protanomaly", "deuteranopia", "deuteranomaly", "tritanopia", "tritanomaly", "achromatopsia", "achromatomaly"];

function emptyTile() { return Array(SLOTS).fill(null); }
function resizeTiles(rows, cols) {
  const old = state.tiles, oldCols = state.cols;
  const tiles = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const prev = r < state.rows && c < oldCols ? old[r * oldCols + c] : null;
      tiles.push(prev ? prev.slice() : emptyTile());
    }
  state.rows = rows; state.cols = cols; state.tiles = tiles;
}

// ---------- Geometry ----------
let neighbors = [];  // per global mound index (t*SLOTS+i): mounds within the family radius

// Mound positions of tile t (hex tiles alternate with their flipped pattern).
function tilePos(t) {
  if (!LAY.alt) return LAY.pos;
  const k = LAY.altAxis === "col" ? t % state.cols : Math.floor(t / state.cols);
  return k % 2 ? LAY.alt : LAY.pos;
}

function slotXY(t, i) {
  const tr = Math.floor(t / state.cols), tc = t % state.cols;
  const [x, y] = tilePos(t)[i];
  return [tc * RULES.tileUnits + x, tr * RULES.tileUnits + y];
}

function buildNeighbors() {
  const n = state.tiles.length * SLOTS;
  const pos = [];
  for (let g = 0; g < n; g++) pos.push(slotXY(Math.floor(g / SLOTS), g % SLOTS));
  // Inclusive: mounds exactly 1 tile (4 units) apart count. Family is a distance
  // check, so it works across tile borders.
  const famR2 = (RULES.familyRadius + 0.01) ** 2;
  neighbors = pos.map(([x, y], g) => {
    const list = [];
    for (let h = 0; h < n; h++) {
      if (h === g) continue;
      const dx = pos[h][0] - x, dy = pos[h][1] - y;
      if (dx * dx + dy * dy <= famR2) list.push(h);
    }
    return list;
  });
}

const cropAt = (g) => state.tiles[Math.floor(g / SLOTS)][g % SLOTS];

// ---------- Analysis ----------
function analyze() {
  const total = [0, 0, 0];
  const tiles = state.tiles.map((tile) => {
    const sum = [0, 0, 0];
    let count = 0;
    for (const id of tile) if (id) {
      count++;
      CROP_BY_ID[id].n.forEach((v, k) => { sum[k] += v; total[k] += v; });
    }
    return { sum, count, crowded: count > RULES.overcrowdMax, plantDeficit: false };
  });

  const plants = [];
  state.tiles.forEach((tile, t) => tile.forEach((id, i) => {
    if (!id) return;
    const g = t * SLOTS + i;
    let fam = 1;
    for (const h of neighbors[g]) if (cropAt(h) === id) fam++;
    // Nutrients are not distance-based: each tile is its own pool, shared only by
    // the plants on that tile.
    const pool = tiles[t].sum;
    const crop = CROP_BY_ID[id];
    const issues = [];
    if (!crop.seasons.includes(state.season)) issues.push("sea");
    // A plant only suffers when a nutrient it consumes is short on its tile.
    if (crop.n.some((v, k) => v < 0 && pool[k] < 0)) { issues.push("nut"); tiles[t].plantDeficit = true; }
    if (fam < RULES.familyMin) issues.push("fam");
    if (tiles[t].crowded) issues.push("crowd");
    plants.push({ g, t, i, id, fam, pool, issues });
  }));
  return { tiles, plants, total };
}

// ---------- Family optimizer ----------
// Swaps mounds inside each tile (so each tile's nutrient balance is unchanged)
// to maximize the number of plants with a complete family.
function plantScore(g) {
  const id = cropAt(g);
  if (!id) return 0;
  let fam = 1;
  for (const h of neighbors[g]) if (cropAt(h) === id) fam++;
  return (fam >= RULES.familyMin ? 1000 : 0) + Math.min(fam, 8);
}
function totalScore() {
  let s = 0;
  for (let g = 0; g < state.tiles.length * SLOTS; g++) s += plantScore(g);
  return s;
}
function localScore(set) { let s = 0; for (const g of set) s += plantScore(g); return s; }

function optimize(iterations = 40000) {
  const T = state.tiles.length;
  if (!T) return;
  let best = state.tiles.map((t) => t.slice());
  let bestScore = totalScore();
  let cur = bestScore;
  for (let it = 0; it < iterations; it++) {
    const temp = 60 * (1 - it / iterations) + 0.05;
    const t = Math.floor(Math.random() * T);
    const a = Math.floor(Math.random() * SLOTS), b = Math.floor(Math.random() * SLOTS);
    const tile = state.tiles[t];
    if (a === b || tile[a] === tile[b]) continue;
    const ga = t * SLOTS + a, gb = t * SLOTS + b;
    const set = new Set([ga, gb, ...neighbors[ga], ...neighbors[gb]]);
    const before = localScore(set);
    [tile[a], tile[b]] = [tile[b], tile[a]];
    const delta = localScore(set) - before;
    if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
      cur += delta;
      if (cur > bestScore) { bestScore = cur; best = state.tiles.map((x) => x.slice()); }
    } else {
      [tile[a], tile[b]] = [tile[b], tile[a]];
    }
  }
  state.tiles = best;
}

// ---------- Self-feeding combinations ----------
const CLASSES = (() => {
  const map = new Map();
  for (const c of CROPS) {
    const key = c.n.join(",");
    if (!map.has(key)) map.set(key, { n: c.n, members: [] });
    map.get(key).members.push(c.id);
  }
  return [...map.values()];
})();

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// All balanced mixes that fit in one tile of `cap` mounds (9 square, 10 hexagonal).
const comboCache = {};
function combosFor(cap) {
  return (comboCache[cap] ??= buildCombos(cap));
}
function buildCombos(SLOTS) {
  const out = [];
  const K = CLASSES.length;
  const tryCounts = (idx) => {
    const rec = (j, counts) => {
      if (j === idx.length) {
        const total = counts.reduce((a, b) => a + b, 0);
        if (total > SLOTS) return;
        if (counts.reduce(gcd) !== 1) return;
        for (let k = 0; k < 3; k++) {
          let s = 0;
          idx.forEach((ci, q) => (s += CLASSES[ci].n[k] * counts[q]));
          if (s !== 0) return;
        }
        out.push(idx.map((ci, q) => ({ cls: ci, k: counts[q] })));
        return;
      }
      for (let c = 1; c <= SLOTS; c++) rec(j + 1, [...counts, c]);
    };
    rec(0, []);
  };
  for (let a = 0; a < K; a++)
    for (let b = a + 1; b < K; b++) {
      tryCounts([a, b]);
      for (let c = b + 1; c < K; c++) tryCounts([a, b, c]);
    }
  return out;
}

function inSeason(id) { return CROP_BY_ID[id].seasons.includes(state.season); }

// Combinations that include the chosen seed, using only in-season companions.
function companionsFor(focusId) {
  const focusCls = CLASSES.findIndex((c) => c.members.includes(focusId));
  return combosFor(SLOTS)
    .filter((parts) => parts.some((p) => p.cls === focusCls))
    .map((parts) => parts.map((p) => ({
      ...p,
      focus: p.cls === focusCls,
      members: p.cls === focusCls ? [focusId] : CLASSES[p.cls].members.filter(inSeason),
    })))
    .filter((parts) => parts.every((p) => p.members.length))
    .map((parts) => {
      const P = parts.reduce((a, p) => a + p.k, 0);
      return { parts, P, m: Math.floor(SLOTS / P) };
    })
    .sort((x, y) => x.parts.length - y.parts.length || y.P * y.m - x.P * x.m || x.P - y.P);
}

// quick: used when testing farm sizes; skips the untidy last-resort shuffle.
function generate(parts, m, quick = false) {
  // Try tidy patterns first (one crop per row or column, the same in every tile, or
  // mirrored), so the layout is easy to copy in game. Only fall back to the shuffling
  // optimizer when no tidy pattern completes as many families.
  const orders = permutations(parts).slice(0, 24);
  // Mirrors the layout allows (the hex pattern only mirrors one way).
  const LR = LAY.syms[LAY.symIds.indexOf(1)], TB = LAY.syms[LAY.symIds.indexOf(2)];
  const mirrors = ["none", LR && "cols", TB && "rows", LR && TB && "both"].filter(Boolean);
  let best = null;
  for (const order of orders) {
    const list = [];
    order.forEach((p) => { for (let q = 0; q < p.k * m; q++) list.push(p.id); });
    // Partial tiles may start at the far corner, so with mirroring the last (rarest)
    // plants of four tiles meet where those tiles touch.
    for (const start of [...new Set([0, SLOTS - list.length])]) {
      const base = tidyFill(list, start);
      // As drawn first (seeds in columns: easier to plant in game), then turned/mirrored.
      for (const perm of LAY.syms) {
        const tile = permuteTile(base, perm);
        for (const mirror of mirrors) {
          state.tiles = state.tiles.map((_, t) => {
            const tr = Math.floor(t / state.cols), tc = t % state.cols;
            let tl = tile;
            if (tc % 2 === 1 && (mirror === "cols" || mirror === "both")) tl = permuteTile(tl, LR);
            if (tr % 2 === 1 && (mirror === "rows" || mirror === "both")) tl = permuteTile(tl, TB);
            return tl.slice();
          });
          const done = familiesComplete();
          if (!best || done > best.done) best = { done, tiles: state.tiles.map((x) => x.slice()) };
        }
      }
    }
  }
  state.tiles = best.tiles.map((x) => x.slice());
  const total = countPlants();
  // Every tile keeps the same seeds (so nutrients stay balanced), but each may use
  // a rotated or mirrored version of a tidy pattern, so lone plants can gather where
  // tiles meet (for example toward the middle of the farm).
  for (let attempt = 0; attempt < (quick ? 2 : 3) && best.done < total; attempt++) {
    const tidy = tidyVariants(parts, m, best.tiles, quick);
    if (tidy.done > best.done) best = tidy;
    state.tiles = best.tiles.map((x) => x.slice());
  }
  if (best.done < total && !quick) {
    optimize(60000);
    if (familiesComplete() <= best.done) state.tiles = best.tiles.map((x) => x.slice());
  }
}

// Seeds placed in column order (left to right, top to bottom), from a starting mound.
function tidyFill(list, start) {
  const tile = emptyTile();
  list.forEach((id, idx) => { tile[LAY.order[idx + start]] = id; });
  return tile;
}
function permuteTile(tile, perm) {
  const out = emptyTile();
  tile.forEach((id, i) => { if (id) out[perm[i]] = id; });
  return out;
}

function tidyVariants(parts, m, startTiles, quick = false) {
  // All tidy layouts of one tile: seeds grouped in columns, any starting slot,
  // under every turn/mirror the layout allows.
  const index = new Map();
  const temps = [];
  const add = (tile) => {
    const key = tile.map((x) => x || ".").join(",");
    if (index.has(key)) return index.get(key);
    let tidyScore = 0;
    for (const [i, j, w] of LAY.pairs) if (tile[i] && tile[i] === tile[j]) tidyScore += w;
    index.set(key, temps.length);
    temps.push({ tile, tidyScore });
    return temps.length - 1;
  };
  for (const order of permutations(parts).slice(0, 24)) {
    const list = [];
    order.forEach((p) => { for (let q = 0; q < p.k * m; q++) list.push(p.id); });
    for (let start = 0; start <= SLOTS - list.length; start++) {
      const base = tidyFill(list, start);
      for (const perm of LAY.syms) add(permuteTile(base, perm));
    }
  }

  const T = state.tiles.length, R = state.rows, C = state.cols;
  const choice = startTiles.map((tile) => add(tile.slice()));
  const around = [], ortho = [];
  for (let t = 0; t < T; t++) {
    const tr = Math.floor(t / C), tc = t % C;
    around[t] = []; ortho[t] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const r = tr + dr, c = tc + dc;
      if (r < 0 || c < 0 || r >= R || c >= C) continue;
      around[t].push(r * C + c);
      if (Math.abs(dr) + Math.abs(dc) === 1) ortho[t].push(r * C + c);
    }
  }
  const apply = (t) => { state.tiles[t] = temps[choice[t]].tile.slice(); };
  for (let t = 0; t < T; t++) apply(t);

  const localScore = (t) => {
    let s = 0;
    for (const u of around[t]) {
      for (let i = 0; i < SLOTS; i++) {
        const g = u * SLOTS + i, id = cropAt(g);
        if (!id) continue;
        let fam = 1;
        for (const h of neighbors[g]) if (cropAt(h) === id) fam++;
        if (fam >= RULES.familyMin) s += 1000;
      }
    }
    for (const u of ortho[t]) if (choice[u] === choice[t]) s += 6;
    return s + temps[choice[t]].tidyScore;
  };

  let bestDone = familiesComplete(), bestChoice = choice.slice();
  const iters = quick ? Math.min(15000, 900 * T) : Math.min(40000, 1500 * T);
  for (let it = 0; it < iters && bestDone < countPlants(); it++) {
    const temp = 400 * (1 - it / iters) + 1;
    const t = Math.floor(Math.random() * T);
    const old = choice[t];
    const before = localScore(t);
    choice[t] = Math.floor(Math.random() * temps.length);
    apply(t);
    const delta = localScore(t) - before;
    if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
      if (delta > 0) {
        const done = familiesComplete();
        if (done > bestDone) { bestDone = done; bestChoice = choice.slice(); }
      }
    } else { choice[t] = old; apply(t); }
  }
  // Tidy up: with families fixed, make neighbouring tiles match where it costs nothing.
  choice.splice(0, T, ...bestChoice);
  for (let t = 0; t < T; t++) apply(t);
  for (let pass = 0; pass < 3; pass++)
    for (let t = 0; t < T; t++) {
      const old = choice[t], before = localScore(t);
      let bestK = old, bestS = before;
      for (const k of new Set(ortho[t].map((u) => choice[u]))) {
        choice[t] = k; apply(t);
        const s = localScore(t);
        if (s > bestS) { bestS = s; bestK = k; }
      }
      choice[t] = bestK; apply(t);
    }
  const done = familiesComplete();
  return { done, tiles: state.tiles.map((x) => x.slice()) };
}

function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  arr.forEach((x, i) => {
    for (const rest of permutations(arr.filter((_, j) => j !== i))) out.push([x, ...rest]);
  });
  return out;
}
function countPlants() { return state.tiles.reduce((a, t) => a + t.filter(Boolean).length, 0); }
function familiesComplete() {
  let n = 0;
  for (let g = 0; g < state.tiles.length * SLOTS; g++) {
    const id = cropAt(g);
    if (!id) continue;
    let fam = 1;
    for (const h of neighbors[g]) if (cropAt(h) === id) fam++;
    if (fam >= RULES.familyMin) n++;
  }
  return n;
}

// ---------- Which farm sizes get every plant giant ----------
// Run fn on a scratch farm of the given size, then put the real farm back.
function withFarm(rows, cols, fn) {
  const saved = { rows: state.rows, cols: state.cols, tiles: state.tiles, nb: neighbors };
  state.rows = rows; state.cols = cols;
  state.tiles = Array.from({ length: rows * cols }, emptyTile);
  buildNeighbors();
  try { return fn(); } finally {
    state.rows = saved.rows; state.cols = saved.cols; state.tiles = saved.tiles;
    neighbors = saved.nb;
  }
}

// Families only depend on how many of each seed a tile holds (and on the mound
// layout), not on which seeds.
const mixSig = (parts, m) => parts.map((p) => p.k * m).sort((a, b) => b - a).join("-");
// Every rows×cols up to 4×4, both ways round (the hex pattern isn't the same turned).
const FIT_SIZES = [];
for (let r = 1; r <= 4; r++) for (let c = 1; c <= 4; c++) FIT_SIZES.push([r, c]);
const FIT_KEY = "dst-giant-planner-fits-v3";
const fitStore = (() => {
  const base = Object.fromEntries(Object.keys(LAYOUTS).map((k) => [k, {}]));
  const turn = (list) => list.map((s) => s.split("x").reverse().join("x"));
  const both = (list) => [...new Set([...list, ...turn(list)])];
  const F = typeof FITS === "object" ? FITS : {};
  // The square grid looks the same turned, so its table lists each size once.
  for (const [sig, l] of Object.entries(F.square || {})) base.square[sig] = both(l);
  // hex180 is hex0 upside down and hex90/hex270 are hex0 turned, so families work the
  // same with rows and columns swapped.
  for (const [sig, l] of Object.entries(F.hex0 || {})) {
    base.hex0[sig] = l.slice(); base.hex180[sig] = l.slice();
    base.hex90[sig] = turn(l); base.hex270[sig] = turn(l);
  }
  try {
    const own = JSON.parse(localStorage.getItem(FIT_KEY) || "{}");
    for (const k in base) Object.assign(base[k], own[k] || {});
  } catch {}
  return base;
})();
const fitCache = new Proxy({}, {
  get: (_, sig) => fitStore[state.layout][sig],
  set: (_, sig, v) => { fitStore[state.layout][sig] = v; return true; },
});

function computeFits(sig) {
  const counts = sig.split("-").map(Number);
  const parts = counts.map((k, i) => ({ id: CROPS[i].id, k }));
  const ok = [];
  for (const [r, c] of FIT_SIZES)
    withFarm(r, c, () => { generate(parts, 1, true); if (familiesComplete() === countPlants()) ok.push(`${r}x${c}`); });
  return ok;
}
function fitsFor(sig) {
  if (!fitCache[sig]) {
    fitCache[sig] = computeFits(sig);
    try {
      const own = JSON.parse(localStorage.getItem(FIT_KEY) || "{}");
      (own[state.layout] ??= {})[sig] = fitCache[sig];
      localStorage.setItem(FIT_KEY, JSON.stringify(own));
    } catch {}
  }
  return fitCache[sig].map((s) => s.split("x").map(Number));
}
// The five sizes nearest the current farm, smallest first; same shape (wide/tall) preferred.
function fitsNear(sig) {
  const area = state.rows * state.cols, shape = Math.sign(state.cols - state.rows);
  const off = ([r, c]) => (Math.sign(c - r) === shape || r === c ? 0 : 1);
  return fitsFor(sig)
    .sort((a, b) => Math.abs(a[0] * a[1] - area) - Math.abs(b[0] * b[1] - area) || off(a) - off(b) || a[0] * a[1] - b[0] * b[1])
    .slice(0, 5)
    .sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
}

// ---------- Tile patterns (for copying in game) ----------
// Tiles that are the same layout turned or mirrored share a letter.
const SYM_ICONS = ["", "⇋", "⇅", "↻180°", "↻90° ⇋", "↻90°", "↺90°", "↻90° ⇅"];
const transformTile = (tile, s) => permuteTile(tile, LAY.syms[s]);
const tileKey = (tile) => tile.map((x) => x || ".").join(",");
const patLetter = (p) => (p < 26 ? LETTERS[p].toUpperCase() : String(p + 1));

// Compared by where the seeds really sit in the tile (hex tiles alternate with their
// flipped pattern, so the same mound numbers can mean a mirrored picture).
function tilePatterns() {
  const geoKey = (plants) => plants.map(([x, y, id]) => `${x.toFixed(2)},${y.toFixed(2)}:${id}`).sort().join("|");
  const refs = []; // seeds of each reference tile as [x, y, id]
  return state.tiles.map((tile, t) => {
    if (!tile.some(Boolean)) return null;
    const pos = tilePos(t);
    const plants = tile.map((id, i) => [pos[i][0], pos[i][1], id]).filter((p) => p[2]);
    const key = geoKey(plants);
    for (let p = 0; p < refs.length; p++)
      for (let s = 0; s < TILE_SYMS.length; s++)
        if (geoKey(refs[p].map(([x, y, id]) => [...TILE_SYMS[s]([x, y]), id])) === key) return { letter: patLetter(p), sym: s };
    refs.push(plants);
    return { letter: patLetter(refs.length - 1), sym: 0 };
  });
}
// Planting order for tile t: column by column (left to right), top to bottom.
function tileOrder(t) {
  const pos = tilePos(t);
  return pos.map((_, i) => i).sort((i, j) => Math.round((pos[i][0] - pos[j][0]) * 100) || pos[i][1] - pos[j][1]);
}
// Tags only help when tiles differ; if every tile is the same as drawn, they are noise.
const showPatternTags = (patterns) => patterns.some((p) => p && (p.letter !== "A" || p.sym));


// ---------- Persistence ----------
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const LANG_KEY = "dst-giant-planner-lang";
const CVD_KEY = "dst-giant-planner-cvd";
function encode() {
  const cells = state.tiles.map((t) => t.map((id) => (id ? LETTERS[CROPS.findIndex((c) => c.id === id)] : ".")).join("")).join("");
  // Settings travel in the link too, so a bookmark reopens exactly this view.
  return `${state.season}~${state.rows}~${state.cols}~${cells}~${state.lang}~${state.cvd}~${state.layout}`;
}
function updateUrl() {
  history.replaceState(null, "", "#" + encodeURIComponent(encode()));
}
function decode(str) {
  // Older links have no layout field: they are square.
  const [season, r, c, cells, lang, cvd, layout] = str.split("~");
  if (lang === "en" || lang === "pt") state.lang = lang;
  if (CVD_TYPES.includes(cvd)) state.cvd = cvd;
  const rows = +r, cols = +c;
  const lay = layoutId(layout) || "square";
  if (!SEASONS.some((s) => s.id === season) || !(rows >= 1 && rows <= MAX_SIDE && cols >= 1 && cols <= MAX_SIDE)) return false;
  if (!cells || cells.length !== rows * cols * LAYOUTS[lay].slots) return false;
  setLayout(lay);
  state.season = season; state.rows = rows; state.cols = cols;
  state.tiles = [];
  for (let t = 0; t < rows * cols; t++) {
    state.tiles.push([...cells.slice(t * SLOTS, (t + 1) * SLOTS)].map((ch) => (ch === "." ? null : CROPS[LETTERS.indexOf(ch)]?.id ?? null)));
  }
  return true;
}
function save() {
  try { localStorage.setItem(STORE_KEY, encode()); } catch {}
}
function load() {
  try {
    const l = localStorage.getItem(LANG_KEY);
    state.lang = l === "pt" || l === "en" ? l : (navigator.language || "").toLowerCase().startsWith("pt") ? "pt" : "en";
    const v = localStorage.getItem(CVD_KEY);
    if (CVD_TYPES.includes(v)) state.cvd = v;
  } catch {}
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash && decode(hash)) return;
  try { const s = localStorage.getItem(STORE_KEY); if (s && decode(s)) return; } catch {}
  resizeTiles(state.rows, state.cols);
}

// ---------- Undo / redo ----------
const undoStack = [], redoStack = [];
const HISTORY_MAX = 200;
const snapshot = () => ({ layout: state.layout, rows: state.rows, cols: state.cols, tiles: state.tiles.map((t) => t.slice()) });
const sameSnap = (a, b) => a.layout === b.layout && a.rows === b.rows && a.cols === b.cols && JSON.stringify(a.tiles) === JSON.stringify(b.tiles);

// Call before changing the farm; pass a snapshot taken earlier to record that instead.
function remember(snap = snapshot()) {
  const last = undoStack[undoStack.length - 1];
  if (last && sameSnap(last, snap)) return;
  undoStack.push(snap);
  if (undoStack.length > HISTORY_MAX) undoStack.shift();
  redoStack.length = 0;
}
// Snapshots from "go to next season" also carry the season, so undo brings both back.
function restore(snap) {
  const layoutChanged = snap.layout !== state.layout;
  const sizeChanged = layoutChanged || snap.rows !== state.rows || snap.cols !== state.cols;
  if (layoutChanged) setLayout(snap.layout);
  state.rows = snap.rows; state.cols = snap.cols; state.tiles = snap.tiles.map((t) => t.slice());
  if (sizeChanged) buildNeighbors();
  const seasonChanged = snap.season && snap.season !== state.season;
  if (seasonChanged) state.season = snap.season;
  if (seasonChanged || layoutChanged) renderAll();
  else renderFarm();
}
const counterpart = (snap) => (snap.season ? { ...snapshot(), season: state.season } : snapshot());
function undo() {
  if (!undoStack.length) return;
  const snap = undoStack.pop();
  redoStack.push(counterpart(snap));
  restore(snap);
}
function redo() {
  if (!redoStack.length) return;
  const snap = redoStack.pop();
  undoStack.push(counterpart(snap));
  restore(snap);
}
function renderHistoryButtons() {
  $("btn-undo").disabled = !undoStack.length;
  $("btn-redo").disabled = !redoStack.length;
}

// ---------- Text ----------
const T = () => I18N[state.lang];
const cropName = (id) => T().crops[id];
const seasonName = (id) => T().seasons[id];

function applyStaticText() {
  const tr = T();
  document.documentElement.lang = state.lang === "pt" ? "pt-BR" : "en";
  document.title = tr.pageTitle;
  document.querySelectorAll("[data-i18n]").forEach((e) => (e.innerHTML = tr[e.dataset.i18n]));
  document.querySelectorAll("[data-i18n-title]").forEach((e) => (e.title = tr[e.dataset.i18nTitle]));
  $("seasons").setAttribute("aria-label", tr.seasonAria);
  $("lang-switch").setAttribute("aria-label", tr.langAria);
  $("seed-head").innerHTML = `<th colspan="2"></th><th class="w" title="${tr.waterHead}">💧</th>` +
    tr.nutLetters.map((l, k) => `<th title="${tr.nutNames[k]}">${l}</th>`).join("");
  $("rules").innerHTML = tr.rules.map((r) => `<li>${r}</li>`).join("");
}

const LANGS = [["en", "EN", "English"], ["pt", "PT", "Português"]];

function setLangOpen(open) {
  $("lang-list").hidden = !open;
  $("lang-btn").setAttribute("aria-expanded", open);
}

function renderLang() {
  const cur = LANGS.find(([id]) => id === state.lang);
  const btn = $("lang-btn");
  btn.innerHTML = `${FLAGS[cur[0]]}<span>${cur[1]}</span>`;
  btn.title = btn.ariaLabel = `${T().langAria}: ${cur[2]}`;
  const list = $("lang-list");
  list.innerHTML = "";
  for (const [id, code, name] of LANGS) {
    const li = el("li", null, `${FLAGS[id]}<span>${code} · ${name}</span>`);
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", id === state.lang);
    li.onclick = () => {
      setLangOpen(false);
      if (state.lang === id) return;
      state.lang = id;
      try { localStorage.setItem(LANG_KEY, id); } catch {}
      renderAll();
    };
    list.append(li);
  }
}

function renderCvd() {
  const sel = $("cvd");
  // Short names in the box; the full description shows on hover.
  sel.innerHTML = CVD_TYPES.map((id) => {
    const full = T().cvd[id];
    return `<option value="${id}" title="${full}">${full.split(" (")[0]}</option>`;
  }).join("");
  sel.value = state.cvd;
  sel.title = `${T().cvdLabel}: ${T().cvd[state.cvd]}`;
  document.body.dataset.cvd = state.cvd;
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
const cls = (v) => (v < 0 ? "neg" : v > 0 ? "pos" : "z");
const nutSpan = (v, label) => `<span class="${cls(v)}">${label}${sign(v)}</span>`;
const seasonList = (c) => c.seasons.map(seasonName).join(", ");
const FLAG_CLASS = { sea: "sea", nut: "nut", fam: "fam", crowd: "nut" };

// ---------- Seasonal backdrop ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const LEAF_COLORS = ["#c0561a", "#d98a1f", "#a8321c", "#8a5a1e", "#c9a227"];
const leafSvg = (s, c) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}"><path d="M12 2C6 6 4 12 6 18c2 3 4 4 6 4s4-1 6-4c2-6 0-12-6-16Z" fill="${c}"/><path d="M12 4v18M12 10l-4-3M12 14l4-3M12 18l-4-3" stroke="rgba(0,0,0,.35)" stroke-width="1.2" fill="none"/></svg>`;
const snowSvg = (s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}"><g stroke="#5f7f9c" stroke-width="1.8" stroke-linecap="round" fill="none">${[0, 60, 120].map((a) => `<g transform="rotate(${a} 12 12)"><path d="M12 2v20M12 5l-2.5-2.5M12 5l2.5-2.5M12 19l-2.5 2.5M12 19l2.5 2.5"/></g>`).join("")}</g></svg>`;

function renderSeasonFx() {
  const box = $("season-fx");
  if (box.dataset.season === state.season) return;
  box.dataset.season = state.season;
  box.innerHTML = "";
  if (state.season === "summer") return renderLensFlare(box);
  const conf = {
    autumn: { n: 15, make: () => leafSvg(Math.round(rnd(26, 44)), pickOne(LEAF_COLORS)), dur: [10, 18], sway: [30, 80] },
    winter: { n: 24, make: () => snowSvg(Math.round(rnd(18, 34))), dur: [11, 22], sway: [15, 45] },
    spring: { n: 40, make: () => "", dur: [0.8, 1.4], sway: [0, 0] },
  }[state.season];
  for (let i = 0; i < conf.n; i++) {
    const p = el("span", "p", conf.make());
    const dur = rnd(...conf.dur);
    p.style.left = `${rnd(-2, 100)}%`;
    p.style.animationDuration = `${dur}s`;
    p.style.animationDelay = `${-rnd(0, dur)}s`; // start mid-flight so the panel is never empty
    p.style.setProperty("--sway", `${rnd(...conf.sway) * (Math.random() < 0.5 ? -1 : 1)}px`);
    p.style.setProperty("--len", `${Math.round(rnd(24, 44))}px`);
    p.style.setProperty("--rest", `${rnd(0, 95)}%`);
    box.append(p);
  }
}

// Summer: sun rays fanning out from the top corner, with specks of sunlight
// floating in them as soft, out-of-focus lens highlights that twinkle.
function renderLensFlare(box) {
  box.append(el("span", "sun"));
  const rays = 8;
  for (let i = 0; i < rays; i++) {
    const r = el("span", "ray");
    r.style.setProperty("--a", `${18 + (i / (rays - 1)) * 60 + rnd(-3, 3)}deg`);
    r.style.setProperty("--w", `${Math.round(rnd(40, 110))}px`);
    const dur = rnd(7, 13);
    r.style.animationDuration = `${dur}s`;
    r.style.animationDelay = `${-rnd(0, dur)}s`;
    box.append(r);
  }
  const motes = 28;
  for (let i = 0; i < motes; i++) {
    // Mostly within the lit fan below/left of the sun.
    const t = Math.sqrt(Math.random());
    const ang = rnd(15, 80) * Math.PI / 180;
    const x = 94 - Math.sin(ang) * t * 100;
    const y = -4 + Math.cos(ang) * t * 110;
    const p = el("span", "p mote");
    p.style.left = `${x}%`;
    p.style.top = `${y}%`;
    p.style.setProperty("--size", `${Math.round(rnd(6, 18))}px`);
    p.style.setProperty("--dx", `${Math.round(rnd(-30, 30))}px`);
    p.style.setProperty("--dy", `${Math.round(rnd(-25, 25))}px`);
    const dur = rnd(5, 10);
    p.style.animationDuration = `${dur}s`;
    p.style.animationDelay = `${-rnd(0, dur)}s`;
    box.append(p);
  }
}

function renderSeasons() {
  renderSeasonFx();
  const box = $("seasons");
  box.innerHTML = "";
  for (const s of SEASONS) {
    const b = el("button", s.id === state.season ? "on" : "", `${s.icon} ${seasonName(s.id)}`);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", s.id === state.season);
    b.onclick = () => { state.season = s.id; renderAll(); };
    box.append(b);
  }
}

function renderPalette() {
  const tr = T();
  const body = $("palette");
  body.innerHTML = "";
  const sorted = [...CROPS].sort((a, b) => inSeason(b.id) - inSeason(a.id));
  for (const c of sorted) {
    const off = !inSeason(c.id);
    const row = el("tr", `seed${state.tool === c.id ? " on" : ""}${off ? " off" : ""}`);
    row.tabIndex = 0;
    row.title = tr.seasonsTip(seasonList(c));
    row.innerHTML = `<td class="ic">${cropIcon(c.id, 28)}</td>
      <td class="nm">${cropName(c.id)}<small class="sz">${SEASONS.map((s) =>
        `<span class="${c.seasons.includes(s.id) ? "" : "no"}">${s.icon}</span>`).join("")}</small></td>
      <td class="w" title="${tr.waterTip(tr.waterLevels[waterLevel(c.water)])}"><span class="wdrop lv${waterLevel(c.water)}">${drops(waterLevel(c.water))}</span></td>
      ${c.n.map((v) => `<td class="v ${cls(v)}">${sign(v)}</td>`).join("")}`;
    const pick = () => { state.tool = c.id; renderPalette(); };
    row.onclick = pick;
    row.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    body.append(row);
  }
  $("tool-erase").classList.toggle("on", state.tool === "erase");
}

// ---------- Layout switch (square 3×3 / hexagonal 3-4-3) ----------
function renderLayoutSwitch() {
  const tr = T();
  const box = $("layout-switch");
  box.innerHTML = "";
  box.setAttribute("aria-label", tr.layoutLabel);
  box.title = tr.layoutLabel;
  for (const kind of ["square", "hex"]) {
    const on = LAY.kind === kind;
    const b = el("button", `seg${on ? " on" : ""}`, `${kind === "hex" ? "⬡" : "▦"} ${tr.layoutNames[kind]}`);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", on);
    b.title = tr.layoutTips[kind];
    b.onclick = () => changeLayout(kind === "hex" ? "hex0" : "square");
    box.append(b);
  }
  // The hex pattern isn't symmetric: turn it to match how the soil was tilled.
  if (LAY.kind !== "hex") return;
  const rot = el("button", "seg rot", `<i class="hexmini">${hexMiniSvg()}</i>↻`);
  rot.title = tr.rotateTitle(LAY.rot);
  rot.setAttribute("aria-label", rot.title);
  rot.onclick = rotateHex;
  box.append(rot);
}
// Small picture of the current hex turn, for the rotate button.
function hexMiniSvg() {
  if (LAY.kind !== "hex") return "";
  const dots = LAY.pos.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".38"/>`).join("");
  return `<svg viewBox="0 0 4 4" width="24" height="24" aria-hidden="true"><rect x=".1" y=".1" width="3.8" height="3.8" rx=".4" fill="none" stroke="currentColor" stroke-width=".25"/><g fill="currentColor">${dots}</g></svg>`;
}
// Turn every hex tile 90° clockwise; plants turn with their tile.
function rotateHex() {
  if (LAY.kind !== "hex") return;
  remember();
  const perm = LAY.rotNext;
  const next = `hex${(LAY.rot + 90) % 360}`;
  const tiles = state.tiles.map((t) => { const out = Array(LAYOUTS[next].slots).fill(null); t.forEach((id, i) => { if (id) out[perm[i]] = id; }); return out; });
  setLayout(next);
  state.tiles = tiles;
  buildNeighbors();
  lastGen = null;
  renderAll();
}
// Each tile keeps its seeds, re-placed in the new mounds in planting order.
function changeLayout(id) {
  if (id === state.layout || LAYOUTS[id].kind === LAY.kind) return;
  remember();
  const lists = state.tiles.map((t) => LAY.order.map((i) => t[i]).filter(Boolean));
  setLayout(id);
  let lost = 0;
  state.tiles = lists.map((l) => { lost += Math.max(0, l.length - SLOTS); return tidyFill(l.slice(0, SLOTS), 0); });
  buildNeighbors();
  lastGen = null;
  renderAll();
  if (lost) toast(T().layoutLost(lost));
}

// Outline of a hex tile, in tile units: each row of mounds reaches half a step past
// its end mounds, so rows of 3 stick out of the 4×4 square and rows of 2 sit inside.
// The flipped neighbour's rows do the opposite, so the two outlines fit together.
function hexOutline(t) {
  const h = HEX_STEP / 2, across = LAY.rowsAcross, g = 0.25;
  const key = across ? (p) => p[1] : (p) => p[0];
  const along = across ? (p) => p[0] : (p) => p[1];
  // Rows of tile u (sorted along the row axis) and how far each reaches on both sides.
  const rowsOf = (u) => {
    const pos = tilePos(u);
    const rows = [...new Set(pos.map((p) => key(p).toFixed(3)))].map(Number).sort((a, b) => a - b);
    return {
      rows,
      ext: rows.map((r) => {
        const v = pos.filter((p) => Math.abs(key(p) - r) < 0.01).map(along);
        return [Math.min(...v) - h, Math.max(...v) + h];
      }),
    };
  };
  const tr = Math.floor(t / state.cols), tc = t % state.cols;
  // Neighbours before/after along the row axis (they continue the zigzag), and
  // whether each zigzag side faces another tile or the edge of the farm.
  const prev = across ? (tr > 0 ? t - state.cols : -1) : (tc > 0 ? t - 1 : -1);
  const next = across ? (tr < state.rows - 1 ? t + state.cols : -1) : (tc < state.cols - 1 ? t + 1 : -1);
  const openMin = across ? tc > 0 : tr > 0;
  const openMax = across ? tc < state.cols - 1 : tr < state.rows - 1;
  const me = rowsOf(t), n = me.rows.length - 1;
  const pv = prev >= 0 ? rowsOf(prev) : null, nx = next >= 0 ? rowsOf(next) : null;

  // One zigzag side, start to end: a straight piece along each row and a short slant
  // (2·g long) where rows hand over, including across the tile border (the slant is
  // split there, meeting the neighbour half way), so the line runs on unbroken.
  // A side on the edge of the farm stays straight.
  // On the edge of the farm the frame sits a little outside the tile, so the end
  // mounds (which reach past the 4×4 square) stay inside it.
  const OUT = 0.3, OUT_END = 0.12;
  const start = pv ? 0 : -OUT_END, end = nx ? 4 : 4 + OUT_END;
  const side = (s, open) => {
    const edge = s ? 4 + OUT : -OUT;
    if (!open) return [[edge, start], [edge, end]];
    const pts = [];
    if (pv) pts.push([(pv.ext[pv.rows.length - 1][s] + me.ext[0][s]) / 2, 0]);
    me.rows.forEach((r, i) => {
      const top = i === 0 ? (pv ? g : start) : r - 0.5 + g;
      const bot = i === n ? (nx ? 4 - g : end) : r + 0.5 - g;
      pts.push([me.ext[i][s], top], [me.ext[i][s], bot]);
    });
    if (nx) pts.push([(me.ext[n][s] + nx.ext[0][s]) / 2, 4]);
    return pts;
  };
  const pts = [...side(0, openMin), ...side(1, openMax).reverse()];
  return across ? pts : pts.map(([u, v]) => [v, u]);
}
function hexShapeSvg(t) {
  const o = HEX_OVER, across = LAY.rowsAcross;
  const vb = `${-o} ${-o} ${4 + 2 * o} ${4 + 2 * o}`;
  const pts = hexOutline(t).map(([x, y]) => `${+x.toFixed(3)},${+y.toFixed(3)}`).join(" ");
  return `<svg class="tshape ${across ? "rows" : "cols"}" viewBox="${vb}" preserveAspectRatio="none" aria-hidden="true">` +
    `<polygon points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

// Hexagonal mounds sit at their real spots inside the 4×4 tile.
function placeMound(node, i, t) {
  const [x, y] = tilePos(t)[i];
  node.style.left = `${(x / RULES.tileUnits) * 100}%`;
  node.style.top = `${(y / RULES.tileUnits) * 100}%`;
}

let painting = false;
let erasing = false; // the current stroke removes plants (right button / long press)
let touchHandled = false; // a long press already acted; ignore the mouse events the touch makes
let strokeStart = null; // snapshot taken when a paint stroke begins
function paint(t, i, erase) {
  const val = erase || state.tool === "erase" ? null : state.tool;
  if (state.tiles[t][i] === val) return;
  if (strokeStart) { remember(strokeStart); strokeStart = null; }
  else if (!painting) remember();
  state.tiles[t][i] = val;
  renderFarm();
}

function renderFarm() {
  const tr = T();
  const L = tr.nutLetters;
  const { tiles, plants, total } = analyze();
  const byG = new Map(plants.map((p) => [p.g, p]));
  const farm = $("farm");
  farm.style.gridTemplateColumns = `repeat(${state.cols}, auto)`;
  farm.innerHTML = "";
  const patterns = tilePatterns();
  const multi = showPatternTags(patterns);
  state.tiles.forEach((tile, t) => {
    const info = tiles[t];
    const box = el("div", `tile ${LAY.kind}${info.count ? (info.plantDeficit ? " deficit" : " balanced") : ""}`);
    const pat = patterns[t];
    let tag = null;
    if (pat && multi) {
      tag = el("span", "ptag", `${pat.letter}${pat.sym ? ` <i>${SYM_ICONS[pat.sym]}</i>` : ""}`);
      tag.title = tr.patternTitle(pat.letter, tr.symNames[pat.sym]);
    }
    if (LAY.kind === "hex") box.insertAdjacentHTML("afterbegin", hexShapeSvg(t));
    const slots = el("div", `slots ${LAY.kind}`);
    tile.forEach((id, i) => {
      const s = el("button", "slot");
      if (LAY.kind === "hex") placeMound(s, i, t);
      s.setAttribute("aria-label", id ? cropName(id) : tr.emptyMound);
      if (id) {
        const p = byG.get(t * SLOTS + i);
        const flag = p.issues.length ? FLAG_CLASS[p.issues[0]] : "ok";
        s.innerHTML = `${cropIcon(id, 36)}<i class="flag ${flag}"></i>`;
        s.title = tr.familyTip(cropName(id), p.fam, RULES.familyMin) + "\n" +
          tr.nutrientsOnTile(L.map((l, k) => l + sign(p.pool[k])).join(" ")) + "\n" +
          (p.issues.length ? p.issues.map((x) => "• " + tr.issues[x]).join("\n") : tr.readyTip);
      }
      s.dataset.t = t; s.dataset.i = i;
      // Left button plants (or erases with the Eraser); right button only removes.
      // Either one held down and dragged keeps going over the mounds it crosses.
      s.onmousedown = (e) => {
        if (e.button !== 0 && e.button !== 2) return;
        if (touchHandled) return; // a touch already did this (long press)
        e.preventDefault();
        strokeStart = snapshot();
        painting = true;
        erasing = e.button === 2;
        paint(t, i, erasing);
      };
      s.onmouseenter = () => { if (painting) paint(t, i, erasing); };
      slots.append(s);
    });
    box.append(slots);
    const ti = el("div", "tinfo", L.map((l, k) => nutSpan(info.sum[k], l)).join("") + `<span>${info.count}/${SLOTS}</span>`);
    ti.title = tr.tileInfoTitle;
    if (tag) ti.insertBefore(tag, ti.lastChild);
    box.append(ti);
    farm.append(box);
  });

  const count = (k) => plants.filter((p) => p.issues.includes(k)).length;
  const stat = (n, icon, label) => `<span class="fs${n ? "" : " zero"}">${icon}<b>${n}</b> ${label}</span>`;
  $("farm-stats").innerHTML =
    stat(plants.length, `<span class="seedico">🌱</span>`, tr.planted) +
    stat(plants.filter((p) => !p.issues.length).length, `<i class="dot ok"></i>`, tr.keyOk) +
    stat(count("fam"), `<i class="dot fam"></i>`, tr.keyFam) +
    stat(count("nut") , `<i class="dot nut"></i>`, tr.keyNut) +
    stat(count("sea"), `<i class="dot sea"></i>`, tr.keySea);

  $("farm-total").innerHTML = plants.length
    ? `<span class="lbl">${tr.wholeFarm}</span>` +
      L.map((l, k) => `<span class="nv" title="${tr.nutNames[k]}">${l} <b class="${cls(total[k])}">${sign(total[k])}</b></span>`).join("") +
      `<span class="lbl">${total.every((v) => v >= 0) ? tr.selfSufficient : tr.needsNutrients}</span>`
    : "";

  renderSummary(tiles, plants);
  renderGenAdvice(plants);
  renderNextSeason();
  renderHistoryButtons();
  renderSize();
  save();
  updateUrl();
}

function renderSummary(tiles, plants) {
  const tr = T();
  const ready = plants.filter((p) => !p.issues.length).length;
  const cnt = (k) => plants.filter((p) => p.issues.includes(k)).length;
  $("summary-inline").innerHTML = plants.length ? tr.readyInline(ready, plants.length) : tr.emptyFarm;

  const counts = {};
  plants.forEach((p) => (counts[p.id] = (counts[p.id] || 0) + 1));
  const used = tiles.filter((t) => t.count);
  const issues = [];
  if (cnt("sea")) issues.push(tr.issSea(cnt("sea")));
  if (cnt("nut")) issues.push(tr.issNut(cnt("nut")));
  if (cnt("fam")) issues.push(tr.issFam(cnt("fam"), RULES.familyMin));

  $("summary").innerHTML = `
    <div class="stats">
      <div class="stat good"><div class="v">${ready}</div><div class="l">${tr.statReady}</div></div>
      <div class="stat"><div class="v">${plants.length}</div><div class="l">${tr.statPlants}</div></div>
      <div class="stat"><div class="v">${used.filter((t) => !t.plantDeficit).length}/${used.length}</div><div class="l">${tr.statTiles}</div></div>
      <div class="stat"><div class="v">${state.rows}×${state.cols}</div><div class="l">${tr.statSoil}</div></div>
    </div>
    <div class="counts">${Object.entries(counts).map(([id, n]) => `<span>${cropIcon(id, 22)}${cropName(id)} ×${n}</span>`).join("")}</div>
    ${waterHtml()}
    ${issues.length ? `<ul class="issues">${issues.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`;
}

// ---------- Water ----------
// Each plant drains its tile's moisture; more thirst per tile means watering more often.
const waterLevel = (drain) => (drain <= 0.0075 ? 0 : drain <= 0.02 ? 1 : 2); // per plant
const tileWaterLevel = (drain) => (drain <= 0.1 ? 0 : drain <= 0.2 ? 1 : 2); // per tile
const drops = (lvl) => "💧".repeat(lvl + 1);
function waterHtml() {
  const tr = T();
  const drains = state.tiles
    .filter((t) => t.some(Boolean))
    .map((t) => t.reduce((a, id) => a + (id ? CROP_BY_ID[id].water : 0), 0));
  if (!drains.length) return "";
  const avg = tileWaterLevel(drains.reduce((a, b) => a + b, 0) / drains.length);
  const max = tileWaterLevel(Math.max(...drains));
  return `<div class="water"><span>${tr.waterLine(
    `${drops(avg)} ${tr.waterLevels[avg]}`, `${drops(max)} ${tr.waterLevels[max]}`)}</span>` +
    `<small>${tr.waterNotes[max]}</small></div>`;
}

// ---------- Advice after generating ----------
let lastGen = null; // { parts, m, sig, cells } of the last Generate
const farmCells = () => encode().split("~")[3];

function generateAt(parts, m, rows, cols) {
  remember();
  if (rows !== state.rows || cols !== state.cols) { resizeTiles(rows, cols); buildNeighbors(); }
  generate(parts, m);
  lastGen = { parts, m, sig: mixSig(parts, m), cells: farmCells() };
  renderFarm();
  const { plants } = analyze();
  const ready = plants.filter((p) => !p.issues.length).length;
  toast(T().toastGenerate(ready, plants.length, state.rows, state.cols));
}

function sizeChips(sig, parts, m) {
  return fitsNear(sig).slice(0, 5).map(([r, c]) => {
    const b = el("button", `chip${r === state.rows && c === state.cols ? " on" : ""}`, `${r}×${c}`);
    b.title = T().fitSizeTitle(r, c);
    b.onclick = () => generateAt(parts, m, r, c);
    return b;
  });
}

function renderGenAdvice(plants) {
  const box = $("gen-advice");
  const tr = T();
  const miss = plants.filter((p) => p.issues.includes("fam")).length;
  if (!lastGen || lastGen.cells !== farmCells() || !miss) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = `<p>${tr.adviceMiss(miss, state.rows, state.cols)}</p>`;
  const chips = sizeChips(lastGen.sig, lastGen.parts, lastGen.m);
  if (chips.length) {
    const row = el("div", "chips", `<span>${tr.adviceTry}</span>`);
    chips.forEach((c) => row.append(c));
    box.append(row);
  } else box.append(el("p", "muted", tr.adviceNone));
}

// ---------- Next season ----------
const nextSeasonId = () => SEASONS[(SEASONS.findIndex((s) => s.id === state.season) + 1) % SEASONS.length].id;

function seasonPlan(next) {
  const present = [...new Set(state.tiles.flat().filter(Boolean))];
  return present.map((id) => {
    const crop = CROP_BY_ID[id];
    if (crop.seasons.includes(next)) return { id, kind: "stay" };
    const twin = CROPS.find((c) => c.id !== id && c.seasons.includes(next) && c.n.join() === crop.n.join());
    return twin ? { id, kind: "swap", to: twin.id } : { id, kind: "none" };
  });
}

function renderNextSeason() {
  const tr = T();
  const box = $("next-season");
  const next = nextSeasonId();
  const nName = `${SEASONS.find((s) => s.id === next).icon} ${seasonName(next)}`;
  const plan = seasonPlan(next);
  box.innerHTML = "";
  if (!plan.length) { box.append(el("p", "hint", tr.nextEmpty)); return; }
  box.append(el("p", "hint", tr.nextHint(nName)));
  const list = el("ul", "next-list");
  for (const p of plan) {
    const what = p.kind === "stay" ? `<span class="ok-txt">✓ ${tr.nextStays}</span>`
      : p.kind === "swap" ? `<span>→ ${cropIcon(p.to, 22)} ${cropName(p.to)}</span>`
      : `<span class="bad-txt">✕ ${tr.nextNone}</span>`;
    list.append(el("li", null, `${cropIcon(p.id, 22)}<span class="nm">${cropName(p.id)}</span>${what}`));
  }
  box.append(list);
  const blocked = plan.some((p) => p.kind === "none");
  if (blocked) box.append(el("p", "muted", tr.nextBlocked(seasonName(next))));
  else if (plan.every((p) => p.kind === "stay")) box.append(el("p", "muted", tr.nextAllStay(seasonName(next))));
  const btn = el("button", "small", tr.nextApply(seasonName(next)));
  btn.disabled = blocked;
  btn.onclick = () => {
    remember({ ...snapshot(), season: state.season });
    const swap = Object.fromEntries(plan.filter((p) => p.kind === "swap").map((p) => [p.id, p.to]));
    state.tiles = state.tiles.map((t) => t.map((id) => (id && swap[id]) || id));
    state.season = next;
    renderAll();
    toast(tr.toastNext(seasonName(next)));
  };
  box.append(btn);
}

// ---------- Planting guide ----------
let guideAt = 0;
function openGuide() {
  const filled = state.tiles.map((t, i) => (t.some(Boolean) ? i : -1)).filter((i) => i >= 0);
  if (!filled.length) { toast(T().guideEmpty); return; }
  if (!filled.includes(guideAt)) guideAt = filled[0];
  renderGuide();
  $("guide").showModal();
}
function renderGuide() {
  const tr = T();
  const dlg = $("guide");
  const filled = state.tiles.map((t, i) => (t.some(Boolean) ? i : -1)).filter((i) => i >= 0);
  const patterns = tilePatterns();
  const pos = filled.indexOf(guideAt);
  const tile = state.tiles[guideAt], pat = patterns[guideAt];
  const tr0 = Math.floor(guideAt / state.cols) + 1, tc0 = (guideAt % state.cols) + 1;

  dlg.innerHTML = "";
  const head = el("div", "guide-head", `<h2>${tr.guideTitle}</h2>`);
  const close = el("button", "ghost close", "✕");
  close.title = tr.close; close.setAttribute("aria-label", tr.close);
  close.onclick = () => dlg.close();
  head.append(close);
  dlg.append(head);

  const body = el("div", "guide-body");
  // Farm map
  const mapBox = el("div", "guide-map-box", `<div class="muted">${tr.guideMap}</div>`);
  const map = el("div", "guide-map");
  map.style.gridTemplateColumns = `repeat(${state.cols}, 1fr)`;
  patterns.forEach((p, i) => {
    const b = el("button", `gm${i === guideAt ? " on" : ""}${p ? "" : " empty"}`, p ? `${p.letter}<small>${SYM_ICONS[p.sym]}</small>` : "");
    b.disabled = !p;
    b.onclick = () => { guideAt = i; renderGuide(); };
    map.append(b);
  });
  mapBox.append(map);
  body.append(mapBox);

  // Current tile with numbered mounds
  const cur = el("div", "guide-cur");
  cur.append(el("div", "guide-where", `<b>${tr.guideTile(pos + 1, filled.length, tr0, tc0)}</b><br>` +
    tr.guidePattern(pat.letter, pat.sym ? tr.symNames[pat.sym] : "")));
  const grid = el("div", `guide-tile ${LAY.kind}`);
  let n = 0;
  const order = new Map();
  tileOrder(guideAt).forEach((i) => { if (tile[i]) order.set(i, ++n); });
  tile.forEach((id, i) => {
    const g = el("div", "gslot", id ? `${cropIcon(id, 40)}<b>${order.get(i)}</b>` : "");
    if (LAY.kind === "hex") placeMound(g, i, guideAt);
    grid.append(g);
  });
  cur.append(grid);
  const counts = {};
  tile.forEach((id) => id && (counts[id] = (counts[id] || 0) + 1));
  cur.append(el("div", "counts", Object.entries(counts).map(([id, k]) => `<span>${cropIcon(id, 20)}${cropName(id)} ×${k}</span>`).join("")));
  cur.append(el("p", "muted", LAY.kind === "hex" ? tr.guideOrderHex : tr.guideOrder));
  body.append(cur);
  dlg.append(body);

  const nav = el("div", "guide-nav");
  const prev = el("button", "small", tr.guidePrev), nextB = el("button", "small", tr.guideNext);
  prev.disabled = pos <= 0; nextB.disabled = pos >= filled.length - 1;
  prev.onclick = () => { guideAt = filled[pos - 1]; renderGuide(); };
  nextB.onclick = () => { guideAt = filled[pos + 1]; renderGuide(); };
  nav.append(prev, nextB);
  dlg.append(nav);
}

// ---------- Save as image ----------
const iconImgCache = {};
function iconImage(id) {
  if (!iconImgCache[id]) {
    iconImgCache[id] = new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="96" height="96">${ICONS[id]}</svg>`);
    });
  }
  return iconImgCache[id];
}

const SEASON_TINT = { autumn: "#b4501a", winter: "#4f7396", spring: "#c0507f", summer: "#d08a10" };
function seasonArtSvg(season) {
  const ns = 'xmlns="http://www.w3.org/2000/svg"';
  if (season === "autumn") return leafSvg(64, "#c0561a").replace("<svg ", `<svg ${ns} `);
  if (season === "winter") return snowSvg(64).replace("<svg ", `<svg ${ns} `);
  if (season === "spring")
    return `<svg ${ns} viewBox="0 0 24 24" width="64" height="64">${[0, 72, 144, 216, 288].map((a) =>
      `<ellipse cx="12" cy="6.5" rx="3.6" ry="5" fill="#f2a7c3" stroke="#b04a78" stroke-width=".8" transform="rotate(${a} 12 12)"/>`).join("")}` +
      `<circle cx="12" cy="12" r="3" fill="#f5c842" stroke="#b08a12" stroke-width=".8"/></svg>`;
  return `<svg ${ns} viewBox="0 0 24 24" width="64" height="64"><g stroke="#e08a10" stroke-width="1.8" stroke-linecap="round">` +
    [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M12 1.5v3.5" transform="rotate(${a} 12 12)"/>`).join("") +
    `</g><circle cx="12" cy="12" r="5.6" fill="#f5c842" stroke="#e08a10" stroke-width="1.2"/></svg>`;
}
function svgImage(svg) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

async function exportPng() {
  const tr = T();
  const { tiles: info, plants } = analyze();
  const byG = new Map(plants.map((p) => [p.g, p]));
  const patterns = tilePatterns();
  const multi = showPatternTags(patterns);
  const css = getComputedStyle(document.body);
  const v = (name) => css.getPropertyValue(name).trim();
  const FLAG = { ok: [v("--st-ok"), "✓"], fam: [v("--st-fam"), "!"], nut: [v("--st-nut"), "−"], sea: [v("--st-sea"), "✱"] };

  // S: mound size; IW: inner tile width (the 4×4 units). Hex mounds are closer, so the tile is wider.
  const hex = LAY.kind === "hex";
  // Tiles nearly touch, as in game (the mound grid runs on across tiles).
  // Hex tiles sit exactly 4 units apart with zigzag outlines that fit together (the
  // F/C/M strip goes inside the tile); square tiles keep a thin frame and strip.
  const S = hex ? 42 : 46, IW = hex ? 184 : 146, P = hex ? 0 : 5, TW = IW + 2 * P, TH = hex ? IW : TW + 20, GAP = hex ? 0 : 1, M = 34, HEAD = 92, FOOT = 34;
  const W = Math.max(M * 2 + state.cols * TW + (state.cols - 1) * GAP, 620);
  const H = HEAD + state.rows * TH + (state.rows - 1) * GAP + FOOT + M;
  const scale = 2;
  const cv = document.createElement("canvas");
  cv.width = W * scale; cv.height = H * scale;
  const ctx = cv.getContext("2d");
  ctx.scale(scale, scale);
  await document.fonts?.ready;
  const icons = {};
  for (const id of new Set(state.tiles.flat().filter(Boolean))) icons[id] = await iconImage(id);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#e6d3a8"); bg.addColorStop(1, "#d8c08e");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#2b1d12"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);

  const ready = plants.filter((p) => !p.issues.length).length;
  ctx.fillStyle = "#2b1d12"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.font = '30px "Caveat Brush", cursive';
  ctx.fillText(tr.title, M, 40);
  ctx.font = '17px "Patrick Hand", cursive';
  ctx.fillStyle = "#5c4530";
  ctx.fillText(tr.pngSub(seasonName(state.season), state.rows, state.cols, ready, plants.length) +
    ` · ${tr.layoutNames[LAY.kind]}${hex ? ` ${LAY.rot}°` : ""}`, M, 64);

  // Season badge in the top-right corner, so readers see at once which season the plan is for.
  const art = await svgImage(seasonArtSvg(state.season));
  const tint = SEASON_TINT[state.season];
  const bx = W - M - 34, by = 40;
  ctx.fillStyle = tint + "33"; ctx.strokeStyle = tint; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(bx, by, 28, 0, 7); ctx.fill(); ctx.stroke();
  if (art) ctx.drawImage(art, bx - 20, by - 20, 40, 40);
  ctx.textAlign = "right"; ctx.fillStyle = tint; ctx.font = '22px "Caveat Brush", cursive';
  ctx.fillText(seasonName(state.season), bx - 36, by + 8);
  ctx.textAlign = "left";

  const x0 = (W - (state.cols * TW + (state.cols - 1) * GAP)) / 2;
  const statusColor = (t) => (info[t].count ? (info[t].plantDeficit ? v("--bad") : v("--ok")) : "#000");
  if (hex) {
    // All outlines first, so no tile's soil covers a neighbour's edge mounds.
    const u = IW / RULES.tileUnits;
    state.tiles.forEach((_, t) => {
      const x = x0 + (t % state.cols) * TW, y = HEAD + Math.floor(t / state.cols) * TH;
      ctx.beginPath();
      hexOutline(t).forEach(([px, py], k) => (k ? ctx.lineTo : ctx.moveTo).call(ctx, x + px * u, y + py * u));
      ctx.closePath();
      ctx.fillStyle = "#3b2817"; ctx.fill();
      ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.strokeStyle = statusColor(t); ctx.stroke();
    });
  }
  state.tiles.forEach((tile, t) => {
    const r = Math.floor(t / state.cols), c = t % state.cols;
    const x = x0 + c * (TW + GAP), y = HEAD + r * (TH + GAP);
    if (!hex) {
      ctx.fillStyle = "#3b2817";
      ctx.beginPath(); ctx.roundRect(x, y, TW, TH, 10); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = statusColor(t); ctx.stroke();
    }
    tile.forEach((id, i) => {
      const [px, py] = tilePos(t)[i];
      const cx = x + P + (px / RULES.tileUnits) * IW, cy = y + P + (py / RULES.tileUnits) * IW;
      ctx.fillStyle = "#5a3e24"; ctx.beginPath(); ctx.arc(cx, cy + 1, S / 2 - 1, 0, 7); ctx.fill();
      ctx.fillStyle = "#1c120a"; ctx.beginPath(); ctx.arc(cx, cy + 2, S / 2 - 7, 0, 7); ctx.fill();
      if (!id) return;
      const ic = S - 10;
      if (icons[id]) ctx.drawImage(icons[id], cx - ic / 2, cy - ic / 2, ic, ic);
      const p = byG.get(t * SLOTS + i);
      const [col, sym] = FLAG[p.issues.length ? FLAG_CLASS[p.issues[0]] : "ok"];
      ctx.fillStyle = col; ctx.strokeStyle = "#000"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx + S / 2 - 6, cy - S / 2 + 6, 8, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#1d1208"; ctx.font = "bold 11px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(sym, cx + S / 2 - 6, cy - S / 2 + 10);
    });
    // Hex: the strip sits inside the tile, inset from the zigzag edge, on a dark band.
    const inset = hex ? 0.4 * IW / RULES.tileUnits + 3 : 7;
    if (hex) { ctx.fillStyle = "rgba(20,12,6,.7)"; ctx.fillRect(x + inset - 3, y + TH - 19, TW - 2 * inset + 6, 17); }
    ctx.textAlign = "left"; ctx.font = '15px "Patrick Hand", cursive'; ctx.fillStyle = "#c9ad76";
    const L = tr.nutLetters;
    ctx.fillText(L.map((l, k) => l + sign(info[t].sum[k])).join(" "), x + inset, y + TH - 7);
    ctx.textAlign = "right";
    ctx.fillText(`${info[t].count}/${SLOTS}`, x + TW - inset, y + TH - 7);
    const pat = patterns[t];
    if (pat && multi) {
      const label = pat.letter + (pat.sym ? " " + SYM_ICONS[pat.sym] : "");
      ctx.font = 'bold 13px "Patrick Hand", cursive';
      const w = ctx.measureText(label).width + 10, cx = x + TW * 0.66;
      ctx.fillStyle = "#f0c35a"; ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(cx - w / 2, y + TH - 20, w, 15, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2b1d12"; ctx.textAlign = "center";
      ctx.fillText(label, cx, y + TH - 8);
    }
  });

  ctx.textAlign = "left"; ctx.fillStyle = "#5c4530"; ctx.font = '14px "Patrick Hand", cursive';
  const link = location.host + location.pathname;
  ctx.fillText(link, M, H - M + 4);
  // Small timestamp right after the link: when this image was made.
  const stamp = new Date().toLocaleString(state.lang === "pt" ? "pt-BR" : "en-US",
    { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const linkW = ctx.measureText(link).width;
  ctx.font = '12px "Patrick Hand", cursive'; ctx.fillStyle = "#8a7050";
  ctx.fillText(`· ${stamp}`, M + linkW + 8, H - M + 4);

  cv.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dst-farm-${state.season}-${state.rows}x${state.cols}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(tr.pngDone);
  }, "image/png");
}

function renderCompanions() {
  const tr = T();
  const seeds = CROPS.filter((c) => inSeason(c.id));
  if (!state.focus || !inSeason(state.focus)) state.focus = (inSeason(state.tool) ? state.tool : seeds[0].id);

  const picker = $("focus-picker");
  picker.innerHTML = "";
  for (const c of seeds) {
    const b = el("button", c.id === state.focus ? "on" : "", cropIcon(c.id, 30));
    b.title = cropName(c.id);
    b.setAttribute("aria-label", cropName(c.id));
    b.onclick = () => { state.focus = c.id; renderCompanions(); };
    picker.append(b);
  }

  const box = $("companions");
  box.innerHTML = "";
  const focus = CROP_BY_ID[state.focus];
  const fName = cropName(focus.id);
  const uses = focus.n.map((v, k) => (v < 0 ? `${-v} ${tr.nutNames[k]}` : null)).filter(Boolean).join(tr.and);
  const twins = CROPS.filter((c) => c.id !== focus.id && inSeason(c.id) && c.n.join() === focus.n.join());
  box.append(el("div", "focus-head",
    `${cropIcon(focus.id, 32)}<span>${tr.focusUses(fName, uses)}` +
    (twins.length ? tr.sameProfile(twins.map((t) => cropName(t.id)).join(", ")) : "") + `</span>`));

  const combos = companionsFor(focus.id);
  if (!combos.length) {
    box.append(el("div", "combos-empty", tr.noCompanions(fName, seasonName(state.season))));
    return;
  }
  for (const combo of combos) {
    const card = el("div", "combo");
    const ratio = el("div", "ratio");
    const selects = [];
    const focusPart = combo.parts.find((p) => p.focus);
    ratio.append(el("span", "with", tr.withLabel(focusPart.k, fName)));
    combo.parts.filter((p) => !p.focus).forEach((p, q) => {
      if (q) ratio.append(el("span", "muted", "+"));
      const part = el("span", "part");
      part.append(el("span", "n", `${p.k}×`));
      const ic = el("span", null, cropIcon(p.members[0], 24));
      part.append(ic);
      if (p.members.length > 1) {
        const sel = el("select");
        p.members.forEach((id) => { const o = el("option", null, cropName(id)); o.value = id; sel.append(o); });
        sel.onchange = () => (ic.innerHTML = cropIcon(sel.value, 24));
        part.append(sel);
        selects.push(() => sel.value);
      } else {
        part.append(el("span", null, cropName(p.members[0])));
        selects.push(() => p.members[0]);
      }
      ratio.append(part);
    });
    card.append(ratio);
    const why = focus.n.map((v, k) => (v < 0 ? `${tr.nutNames[k]} ${sign(-v * focusPart.k)}` : null)).filter(Boolean).join(", ");
    card.append(el("div", "why", tr.why(fName, why)));
    const pickIds = () => {
      let q = 0;
      return combo.parts.map((p) => ({ id: p.focus ? focus.id : selects[q++](), k: p.k }));
    };
    const meta = el("div", "meta");
    const perTile = combo.parts.map((p) => p.k * combo.m).join(" + ");
    meta.append(el("span", null, tr.perTile(perTile, combo.P * combo.m)));
    const btn = el("button", "small", tr.generate);
    btn.onclick = () => generateAt(pickIds(), combo.m, state.rows, state.cols);
    meta.append(btn);
    card.append(meta);
    // Farm sizes (up to 4×4) where this mix gets every plant giant; click to use one.
    const sig = mixSig(combo.parts, combo.m);
    const fit = el("div", "fit");
    const chips = sizeChips(sig, null, combo.m);
    if (chips.length) {
      fit.append(el("span", "fit-lbl", tr.fitLine));
      chips.forEach((ch) => {
        const [r, c] = ch.textContent.split("×").map(Number);
        ch.onclick = () => generateAt(pickIds(), combo.m, r, c);
        fit.append(ch);
      });
    } else fit.append(el("span", "muted", tr.fitNone));
    card.append(fit);
    box.append(card);
  }
}

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4500);
}

function renderAll() {
  applyStaticText();
  renderLang();
  renderCvd();
  renderLayoutSwitch();
  renderSeasons();
  renderPalette();
  renderCompanions();
  renderFarm();
}

// ---------- Events ----------
function changeSize(dim, delta) {
  const clamp = (v) => Math.max(1, Math.min(MAX_SIDE, v));
  const r = dim === "rows" ? clamp(state.rows + delta) : state.rows;
  const c = dim === "cols" ? clamp(state.cols + delta) : state.cols;
  if (r === state.rows && c === state.cols) return;
  remember();
  resizeTiles(r, c);
  buildNeighbors();
  renderFarm();
}

function renderSize() {
  $("rows").textContent = state.rows;
  $("cols").textContent = state.cols;
  $("size-tiles").textContent = T().sizeTiles(state.rows * state.cols);
  document.querySelectorAll(".step").forEach((b) => {
    const v = state[b.dataset.dim], d = +b.dataset.delta;
    b.disabled = d < 0 ? v <= 1 : v >= MAX_SIDE;
    b.title = T().stepTitle[b.dataset.dim][d < 0 ? 0 : 1];
    b.setAttribute("aria-label", b.title);
  });
}

window.addEventListener("mouseup", () => { painting = false; erasing = false; strokeStart = null; });

// The browser's own menu never opens on the page (right click and long press are for
// removing plants); text boxes keep it, for copy and paste.
document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest?.("input, textarea")) e.preventDefault();
});
// A right-button drag may start anywhere in the farm panel, off the mounds too:
// it removes whatever mounds it then passes over.
document.querySelector(".farm-wrap").addEventListener("mousedown", (e) => {
  if (e.button !== 2 || e.target.closest(".slot")) return;
  strokeStart = snapshot();
  painting = true;
  erasing = true;
});

// Touch: a tap plants (the browser turns it into a click); holding a finger on a
// mound removes its plant, and sliding the finger afterwards keeps removing.
(() => {
  const farm = $("farm");
  const HOLD_MS = 450;
  let timer = null, start = null;
  const slotAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(".slot[data-t]");
  const eraseAt = (x, y) => {
    const s = slotAt(x, y);
    if (s) paint(+s.dataset.t, +s.dataset.i, true);
  };
  farm.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const p = e.touches[0];
    if (!slotAt(p.clientX, p.clientY)) return;
    start = { x: p.clientX, y: p.clientY };
    touchHandled = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      touchHandled = true; // from now on this touch removes plants
      strokeStart = snapshot();
      painting = true; erasing = true;
      navigator.vibrate?.(15);
      eraseAt(start.x, start.y);
    }, HOLD_MS);
  }, { passive: true });
  farm.addEventListener("touchmove", (e) => {
    const p = e.touches[0];
    if (!touchHandled) {
      // Moving before the hold completes means scrolling: cancel the hold.
      if (start && Math.hypot(p.clientX - start.x, p.clientY - start.y) > 10) clearTimeout(timer);
      return;
    }
    e.preventDefault(); // keep the page still while erasing with the finger
    eraseAt(p.clientX, p.clientY);
  }, { passive: false });
  const end = (e) => {
    clearTimeout(timer);
    if (touchHandled) {
      e.preventDefault(); // no click (which would plant) after a long press
      painting = false; erasing = false; strokeStart = null;
      setTimeout(() => (touchHandled = false), 400);
    }
    start = null;
  };
  farm.addEventListener("touchend", end, { passive: false });
  farm.addEventListener("touchcancel", end, { passive: false });
})();
window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.target.matches("input, select, textarea")) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
});
$("cvd").onchange = (e) => {
  state.cvd = e.target.value;
  document.body.dataset.cvd = state.cvd;
  e.target.title = `${T().cvdLabel}: ${T().cvd[state.cvd]}`;
  try { localStorage.setItem(CVD_KEY, state.cvd); } catch {}
  save();
  updateUrl();
};
// A link opened over this page (or edited by hand) takes effect right away.
window.addEventListener("hashchange", () => {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash === encode() || !decode(hash)) return;
  buildNeighbors();
  renderAll();
});
$("btn-guide").onclick = openGuide;
$("btn-png").onclick = () => exportPng().catch(() => toast(T().pngFail));
$("guide").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const b = $("guide").querySelectorAll(".guide-nav button")[e.key === "ArrowLeft" ? 0 : 1];
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});
$("guide").addEventListener("click", (e) => { if (e.target === $("guide")) $("guide").close(); });
$("btn-undo").onclick = undo;
$("btn-redo").onclick = redo;
document.querySelectorAll(".step").forEach((b) => {
  b.onclick = () => changeSize(b.dataset.dim, +b.dataset.delta);
});
$("tool-erase").onclick = () => { state.tool = "erase"; renderPalette(); };
$("btn-clear").onclick = () => { remember(); state.tiles = state.tiles.map(emptyTile); renderFarm(); };
$("lang-btn").onclick = (e) => { e.stopPropagation(); setLangOpen($("lang-list").hidden); };
document.addEventListener("click", (e) => { if (!$("lang-switch").contains(e.target)) setLangOpen(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setLangOpen(false); });
$("btn-share").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast(T().linkCopied); }
  catch { toast(T().copyFallback); }
};

// ---------- Start ----------
load();
buildNeighbors();
renderAll();
