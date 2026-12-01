"use strict";

// Right after a deploy the browser may still hold the previous index.html. If this
// script finds an older page around it, reload once with a fresh URL to fetch the new one.
(() => {
  const needed = ["farm-stats", "cvd", "lang-switch", "btn-undo", "focus-picker", "size-tiles"];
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
const SLOTS = RULES.slotsPerSide * RULES.slotsPerSide; // 9

const state = {
  season: "autumn",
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
let neighbors = [];  // per global mound index (t*9+i): mounds within the family radius
let nearTiles = [];  // per global mound index: tiles within the nutrient radius

function slotXY(t, i) {
  const s = RULES.tileUnits / RULES.slotsPerSide;
  const tr = Math.floor(t / state.cols), tc = t % state.cols;
  return [tc * RULES.tileUnits + (i % 3 + 0.5) * s, tr * RULES.tileUnits + (Math.floor(i / 3) + 0.5) * s];
}

function buildNeighbors() {
  const n = state.tiles.length * SLOTS;
  const pos = [];
  for (let g = 0; g < n; g++) pos.push(slotXY(Math.floor(g / SLOTS), g % SLOTS));
  // Inclusive: mounds exactly 1 tile (4 units) apart count.
  const famR2 = (RULES.familyRadius + 0.01) ** 2;
  const nutR2 = (RULES.nutrientRadius + 0.01) ** 2;
  const U = RULES.tileUnits;
  neighbors = pos.map(([x, y], g) => {
    const list = [];
    for (let h = 0; h < n; h++) {
      if (h === g) continue;
      const dx = pos[h][0] - x, dy = pos[h][1] - y;
      if (dx * dx + dy * dy <= famR2) list.push(h);
    }
    return list;
  });
  nearTiles = pos.map(([x, y]) => {
    const list = [];
    for (let t = 0; t < state.tiles.length; t++) {
      const x0 = (t % state.cols) * U, y0 = Math.floor(t / state.cols) * U;
      const dx = Math.max(x0 - x, 0, x - (x0 + U));
      const dy = Math.max(y0 - y, 0, y - (y0 + U));
      if (dx * dx + dy * dy <= nutR2) list.push(t);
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
    const pool = [0, 0, 0];
    const poolTiles = nearTiles[g];
    for (const pt of poolTiles) tiles[pt].sum.forEach((v, k) => (pool[k] += v));
    const crop = CROP_BY_ID[id];
    const issues = [];
    if (!crop.seasons.includes(state.season)) issues.push("sea");
    // A plant only suffers when a nutrient it consumes is short in its range.
    if (crop.n.some((v, k) => v < 0 && pool[k] < 0)) { issues.push("nut"); tiles[t].plantDeficit = true; }
    if (fam < RULES.familyMin) issues.push("fam");
    if (tiles[t].crowded) issues.push("crowd");
    plants.push({ g, t, i, id, fam, pool, poolTiles: poolTiles.length, issues });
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

const ALL_COMBOS = (() => {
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
})();

function inSeason(id) { return CROP_BY_ID[id].seasons.includes(state.season); }

// Combinations that include the chosen seed, using only in-season companions.
function companionsFor(focusId) {
  const focusCls = CLASSES.findIndex((c) => c.members.includes(focusId));
  return ALL_COMBOS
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

function generate(parts, m) {
  const list = [];
  // Try tidy patterns first (one crop per row or column, the same in every tile, or
  // mirrored), so the layout is easy to copy in game. Only fall back to the shuffling
  // optimizer when no tidy pattern completes as many families.
  const orders = permutations(parts).slice(0, 24);
  let best = null;
  for (const order of orders) {
    const list = [];
    order.forEach((p) => { for (let q = 0; q < p.k * m; q++) list.push(p.id); });
    // Partial tiles may start at the far corner, so with mirroring the last (rarest)
    // plants of four tiles meet where those tiles touch.
    for (const start of [...new Set([0, SLOTS - list.length])])
    for (const byRow of [false, true]) // columns first: easier to plant in game
      for (const mirror of ["none", "axis", "both"]) {
        state.tiles = state.tiles.map((_, t) => {
          const tile = emptyTile();
          const tr = Math.floor(t / state.cols), tc = t % state.cols;
          list.forEach((id, idx) => {
            const q = idx + start;
            let row = Math.floor(q / 3), col = q % 3;
            if (!byRow) [row, col] = [col, row];
            const flipRow = tr % 2 === 1 && (mirror === "both" || (mirror === "axis" && byRow));
            const flipCol = tc % 2 === 1 && (mirror === "both" || (mirror === "axis" && !byRow));
            if (flipRow) row = 2 - row;
            if (flipCol) col = 2 - col;
            tile[row * 3 + col] = id;
          });
          return tile;
        });
        const done = familiesComplete();
        if (!best || done > best.done) best = { done, tiles: state.tiles.map((x) => x.slice()) };
      }
  }
  state.tiles = best.tiles.map((x) => x.slice());
  const total = countPlants();
  if (best.done < total) {
    // Every tile keeps the same seeds (so nutrients stay balanced), but each may use
    // a rotated or mirrored version of a tidy pattern, so lone plants can gather where
    // tiles meet (for example toward the middle of the farm).
    const tidy = tidyVariants(parts, m, best.tiles);
    if (tidy.done > best.done) best = tidy;
    state.tiles = best.tiles.map((x) => x.slice());
  }
  if (best.done < total) {
    optimize(60000);
    if (familiesComplete() <= best.done) state.tiles = best.tiles.map((x) => x.slice());
  }
}

const SYMS = [
  (r, c) => [r, c], (r, c) => [r, 2 - c], (r, c) => [2 - r, c], (r, c) => [2 - r, 2 - c],
  (r, c) => [c, r], (r, c) => [c, 2 - r], (r, c) => [2 - c, r], (r, c) => [2 - c, 2 - r],
];

function tidyVariants(parts, m, startTiles) {
  // All tidy layouts of one tile: seeds grouped in columns, any starting slot,
  // under every rotation/mirror.
  const index = new Map();
  const temps = [];
  const add = (tile) => {
    const key = tile.map((x) => x || ".").join(",");
    if (index.has(key)) return index.get(key);
    let tidyScore = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const id = tile[r * 3 + c];
      if (!id) continue;
      if (r < 2 && tile[(r + 1) * 3 + c] === id) tidyScore += 2;
      if (c < 2 && tile[r * 3 + c + 1] === id) tidyScore += 1;
    }
    index.set(key, temps.length);
    temps.push({ tile, tidyScore });
    return temps.length - 1;
  };
  for (const order of permutations(parts).slice(0, 24)) {
    const list = [];
    order.forEach((p) => { for (let q = 0; q < p.k * m; q++) list.push(p.id); });
    for (let start = 0; start <= SLOTS - list.length; start++)
      for (const sym of SYMS) {
        const tile = emptyTile();
        list.forEach((id, idx) => {
          const q = idx + start;
          const [r, c] = sym(q % 3, Math.floor(q / 3));
          tile[r * 3 + c] = id;
        });
        add(tile);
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
  const iters = Math.min(40000, 1500 * T);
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


// ---------- Persistence ----------
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const LANG_KEY = "dst-giant-planner-lang";
const CVD_KEY = "dst-giant-planner-cvd";
function encode() {
  const cells = state.tiles.map((t) => t.map((id) => (id ? LETTERS[CROPS.findIndex((c) => c.id === id)] : ".")).join("")).join("");
  // Settings travel in the link too, so a bookmark reopens exactly this view.
  return `${state.season}~${state.rows}~${state.cols}~${cells}~${state.lang}~${state.cvd}`;
}
function updateUrl() {
  history.replaceState(null, "", "#" + encodeURIComponent(encode()));
}
function decode(str) {
  const [season, r, c, cells, lang, cvd] = str.split("~");
  if (lang === "en" || lang === "pt") state.lang = lang;
  if (CVD_TYPES.includes(cvd)) state.cvd = cvd;
  const rows = +r, cols = +c;
  if (!SEASONS.some((s) => s.id === season) || !(rows >= 1 && rows <= MAX_SIDE && cols >= 1 && cols <= MAX_SIDE)) return false;
  if (!cells || cells.length !== rows * cols * SLOTS) return false;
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
const snapshot = () => ({ rows: state.rows, cols: state.cols, tiles: state.tiles.map((t) => t.slice()) });
const sameSnap = (a, b) => a.rows === b.rows && a.cols === b.cols && JSON.stringify(a.tiles) === JSON.stringify(b.tiles);

// Call before changing the farm; pass a snapshot taken earlier to record that instead.
function remember(snap = snapshot()) {
  const last = undoStack[undoStack.length - 1];
  if (last && sameSnap(last, snap)) return;
  undoStack.push(snap);
  if (undoStack.length > HISTORY_MAX) undoStack.shift();
  redoStack.length = 0;
}
function restore(snap) {
  const sizeChanged = snap.rows !== state.rows || snap.cols !== state.cols;
  state.rows = snap.rows; state.cols = snap.cols; state.tiles = snap.tiles.map((t) => t.slice());
  if (sizeChanged) buildNeighbors();
  renderFarm();
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  restore(undoStack.pop());
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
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
  $("seed-head").innerHTML = `<th colspan="2"></th>` +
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
      <td class="nm">${cropName(c.id)}<small>${off ? tr.outOfSeason : seasonList(c)}</small></td>
      ${c.n.map((v) => `<td class="v ${cls(v)}">${sign(v)}</td>`).join("")}`;
    const pick = () => { state.tool = c.id; renderPalette(); };
    row.onclick = pick;
    row.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    body.append(row);
  }
  $("tool-erase").classList.toggle("on", state.tool === "erase");
}

let painting = false;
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
  state.tiles.forEach((tile, t) => {
    const info = tiles[t];
    const box = el("div", `tile${info.count ? (info.plantDeficit ? " deficit" : " balanced") : ""}`);
    const slots = el("div", "slots");
    tile.forEach((id, i) => {
      const s = el("button", "slot");
      s.setAttribute("aria-label", id ? cropName(id) : tr.emptyMound);
      if (id) {
        const p = byG.get(t * SLOTS + i);
        const flag = p.issues.length ? FLAG_CLASS[p.issues[0]] : "ok";
        s.innerHTML = `${cropIcon(id, 36)}<i class="flag ${flag}"></i>`;
        s.title = tr.familyTip(cropName(id), p.fam, RULES.familyMin) + "\n" +
          tr.nutrientsInRange(p.poolTiles, L.map((l, k) => l + sign(p.pool[k])).join(" ")) + "\n" +
          (p.issues.length ? p.issues.map((x) => "• " + tr.issues[x]).join("\n") : tr.readyTip);
      }
      s.onmousedown = (e) => {
        if (e.button !== 0) return;
        strokeStart = snapshot();
        painting = true;
        paint(t, i, false);
      };
      s.onmouseenter = () => { if (painting) paint(t, i, false); };
      s.oncontextmenu = (e) => { e.preventDefault(); paint(t, i, true); };
      slots.append(s);
    });
    box.append(slots);
    const ti = el("div", "tinfo", L.map((l, k) => nutSpan(info.sum[k], l)).join("") + `<span>${info.count}/9</span>`);
    ti.title = tr.tileInfoTitle;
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
    ${issues.length ? `<ul class="issues">${issues.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`;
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
    btn.onclick = () => {
      remember();
      generate(pickIds(), combo.m);
      renderFarm();
      const { plants } = analyze();
      const ready = plants.filter((p) => !p.issues.length).length;
      toast(tr.toastGenerate(ready, plants.length, state.rows, state.cols) + (ready < plants.length ? tr.toastMore : ""));
    };
    meta.append(btn);
    card.append(meta);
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

window.addEventListener("mouseup", () => { painting = false; strokeStart = null; });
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
