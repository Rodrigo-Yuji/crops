"use strict";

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
  nutMode: "nearby", // "nearby" | "tile"
};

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
    const poolTiles = state.nutMode === "nearby" ? nearTiles[g] : [t];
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
  parts.forEach((p) => { for (let q = 0; q < p.k * m; q++) list.push(p.id); });
  // Start with one column per plant, mirroring neighbouring tiles so equal columns meet.
  state.tiles = state.tiles.map((_, t) => {
    const tile = emptyTile();
    const tc = t % state.cols;
    list.forEach((id, q) => {
      let col = Math.floor(q / 3), row = q % 3;
      if (tc % 2 === 1) col = 2 - col;
      tile[row * 3 + col] = id;
    });
    return tile;
  });
  optimize(60000);
}

// ---------- Persistence ----------
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
function encode() {
  const cells = state.tiles.map((t) => t.map((id) => (id ? LETTERS[CROPS.findIndex((c) => c.id === id)] : ".")).join("")).join("");
  return `${state.season}~${state.rows}~${state.cols}~${cells}~${state.nutMode}`;
}
function decode(str) {
  const [season, r, c, cells, mode] = str.split("~");
  const rows = +r, cols = +c;
  if (!SEASONS.some((s) => s.id === season) || !(rows >= 1 && rows <= MAX_SIDE && cols >= 1 && cols <= MAX_SIDE)) return false;
  if (!cells || cells.length !== rows * cols * SLOTS) return false;
  state.season = season; state.rows = rows; state.cols = cols;
  if (mode === "tile" || mode === "nearby") state.nutMode = mode;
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
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash && decode(hash)) return;
  try { const s = localStorage.getItem(STORE_KEY); if (s && decode(s)) return; } catch {}
  resizeTiles(state.rows, state.cols);
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
const cls = (v) => (v < 0 ? "neg" : v > 0 ? "pos" : "z");
const nutSpan = (v, label) => `<span class="${cls(v)}">${label}${sign(v)}</span>`;
const seasonNames = (c) => c.seasons.map((s) => SEASONS.find((x) => x.id === s).name).join(", ");

const ISSUE_TEXT = {
  sea: "out of season",
  nut: "not enough nutrients in range",
  fam: "family incomplete",
  crowd: "tile overcrowded",
};
const FLAG_CLASS = { sea: "sea", nut: "nut", fam: "fam", crowd: "nut" };

function renderSeasons() {
  const box = $("seasons");
  box.innerHTML = "";
  for (const s of SEASONS) {
    const b = el("button", s.id === state.season ? "on" : "", `${s.icon} ${s.name}`);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", s.id === state.season);
    b.onclick = () => { state.season = s.id; renderAll(); };
    box.append(b);
  }
}

function renderPalette() {
  const body = $("palette");
  body.innerHTML = "";
  const sorted = [...CROPS].sort((a, b) => inSeason(b.id) - inSeason(a.id));
  for (const c of sorted) {
    const off = !inSeason(c.id);
    const tr = el("tr", `seed${state.tool === c.id ? " on" : ""}${off ? " off" : ""}`);
    tr.tabIndex = 0;
    tr.title = `Seasons: ${seasonNames(c)}`;
    tr.innerHTML = `<td class="ic">${cropIcon(c.id, 28)}</td>
      <td class="nm">${c.name}<small>${off ? "out of season" : seasonNames(c)}</small></td>
      ${c.n.map((v) => `<td class="v ${cls(v)}">${sign(v)}</td>`).join("")}`;
    const pick = () => { state.tool = c.id; renderPalette(); };
    tr.onclick = pick;
    tr.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    body.append(tr);
  }
  $("tool-erase").classList.toggle("on", state.tool === "erase");
}

let painting = false;
function paint(t, i, erase) {
  const val = erase || state.tool === "erase" ? null : state.tool;
  if (state.tiles[t][i] === val) return;
  state.tiles[t][i] = val;
  renderFarm();
}

function renderFarm() {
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
      s.setAttribute("aria-label", id ? CROP_BY_ID[id].name : "empty mound");
      if (id) {
        const p = byG.get(t * SLOTS + i);
        const flag = p.issues.length ? FLAG_CLASS[p.issues[0]] : "ok";
        s.innerHTML = `${cropIcon(id, 36)}<i class="flag ${flag}"></i>`;
        s.title = `${CROP_BY_ID[id].name} — family ${p.fam}/${RULES.familyMin}\n` +
          `Nutrients in range (${p.poolTiles} tile${p.poolTiles > 1 ? "s" : ""}): F${sign(p.pool[0])} C${sign(p.pool[1])} M${sign(p.pool[2])}\n` +
          (p.issues.length ? p.issues.map((x) => "• " + ISSUE_TEXT[x]).join("\n") : "✓ ready to go giant (if watered and tended)");
      }
      s.onmousedown = (e) => { if (e.button === 0) { painting = true; paint(t, i, false); } };
      s.onmouseenter = () => { if (painting) paint(t, i, false); };
      s.oncontextmenu = (e) => { e.preventDefault(); paint(t, i, true); };
      slots.append(s);
    });
    box.append(slots);
    const ti = el("div", "tinfo", `${nutSpan(info.sum[0], "F")}${nutSpan(info.sum[1], "C")}${nutSpan(info.sum[2], "M")}<span>${info.count}/9</span>`);
    ti.title = "This tile's own nutrient balance per stage (sum of its plants)";
    box.append(ti);
    farm.append(box);
  });

  $("farm-total").innerHTML = plants.length
    ? `<span class="lbl">Whole farm, per stage:</span>` +
      ["F", "C", "M"].map((l, k) => `<span class="nv" title="${NUTRIENTS[k].name}">${l} <b class="${cls(total[k])}">${sign(total[k])}</b></span>`).join("") +
      `<span class="lbl">${total.every((v) => v >= 0) ? "self-sufficient" : "needs nutrients"}</span>`
    : "";

  renderSummary(tiles, plants);
  save();
  history.replaceState(null, "", "#" + encodeURIComponent(encode()));
}

function renderSummary(tiles, plants) {
  const ready = plants.filter((p) => !p.issues.length).length;
  const cnt = (k) => plants.filter((p) => p.issues.includes(k)).length;
  $("summary-inline").innerHTML = plants.length
    ? `<b>${ready}</b> of <b>${plants.length}</b> plants ready to go giant`
    : "Empty farm";

  const counts = {};
  plants.forEach((p) => (counts[p.id] = (counts[p.id] || 0) + 1));
  const used = tiles.filter((t) => t.count);
  const issues = [];
  if (cnt("sea")) issues.push(`${cnt("sea")} plant(s) out of season`);
  if (cnt("nut")) issues.push(`${cnt("nut")} plant(s) without enough nutrients in range: adjust the ratio${state.nutMode === "tile" ? " inside the tile" : " in the nearby tiles"}`);
  if (cnt("fam")) issues.push(`${cnt("fam")} plant(s) without family (fewer than ${RULES.familyMin} alike within 1 tile). Try “Optimize family”.`);

  $("summary").innerHTML = `
    <div class="stats">
      <div class="stat good"><div class="v">${ready}</div><div class="l">ready to go giant</div></div>
      <div class="stat"><div class="v">${plants.length}</div><div class="l">plants on the farm</div></div>
      <div class="stat"><div class="v">${used.filter((t) => !t.plantDeficit).length}/${used.length}</div><div class="l">tiles without deficit</div></div>
      <div class="stat"><div class="v">${state.rows}×${state.cols}</div><div class="l">soil tiles</div></div>
    </div>
    <div class="counts">${Object.entries(counts).map(([id, n]) => `<span>${cropIcon(id, 22)}${CROP_BY_ID[id].name} ×${n}</span>`).join("")}</div>
    ${issues.length ? `<ul class="issues">${issues.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`;
}

const NUT_NAMES = ["Growth Formula", "Compost", "Manure"];

function renderCompanions() {
  const seeds = CROPS.filter((c) => inSeason(c.id));
  if (!state.focus || !inSeason(state.focus)) state.focus = (inSeason(state.tool) ? state.tool : seeds[0].id);

  const picker = $("focus-picker");
  picker.innerHTML = "";
  for (const c of seeds) {
    const b = el("button", c.id === state.focus ? "on" : "", cropIcon(c.id, 30));
    b.title = c.name;
    b.setAttribute("aria-label", c.name);
    b.onclick = () => { state.focus = c.id; renderCompanions(); };
    picker.append(b);
  }

  const box = $("companions");
  box.innerHTML = "";
  const focus = CROP_BY_ID[state.focus];
  const uses = focus.n.map((v, k) => (v < 0 ? `${-v} ${NUT_NAMES[k]}` : null)).filter(Boolean).join(" and ");
  const twins = CROPS.filter((c) => c.id !== focus.id && inSeason(c.id) && c.n.join() === focus.n.join());
  box.append(el("div", "focus-head",
    `${cropIcon(focus.id, 32)}<span><b>${focus.name}</b> uses ${uses} per stage.` +
    (twins.length ? ` Same profile: ${twins.map((t) => t.name).join(", ")} (interchangeable).` : "") + `</span>`));

  const combos = companionsFor(focus.id);
  if (!combos.length) {
    box.append(el("div", "combos-empty", `No in-season companions balance ${focus.name} in ${SEASONS.find((s) => s.id === state.season).name}.`));
    return;
  }
  for (const combo of combos) {
    const card = el("div", "combo");
    const ratio = el("div", "ratio");
    const selects = [];
    const focusPart = combo.parts.find((p) => p.focus);
    ratio.append(el("span", "with", `${focusPart.k}× ${focus.name} with`));
    combo.parts.filter((p) => !p.focus).forEach((p, q) => {
      if (q) ratio.append(el("span", "muted", "+"));
      const part = el("span", "part");
      part.append(el("span", "n", `${p.k}×`));
      const ic = el("span", null, cropIcon(p.members[0], 24));
      part.append(ic);
      if (p.members.length > 1) {
        const sel = el("select");
        p.members.forEach((id) => { const o = el("option", null, CROP_BY_ID[id].name); o.value = id; sel.append(o); });
        sel.onchange = () => (ic.innerHTML = cropIcon(sel.value, 24));
        part.append(sel);
        selects.push(() => sel.value);
      } else {
        part.append(el("span", null, CROP_BY_ID[p.members[0]].name));
        selects.push(() => p.members[0]);
      }
      ratio.append(part);
    });
    card.append(ratio);
    const why = focus.n.map((v, k) => (v < 0 ? `${NUT_NAMES[k]} ${sign(-v * focusPart.k)}` : null)).filter(Boolean).join(", ");
    card.append(el("div", "why", `Companions give back what ${focus.name} uses (${why}) and ${focus.name} returns what they use.`));
    const pickIds = () => {
      let q = 0;
      return combo.parts.map((p) => ({ id: p.focus ? focus.id : selects[q++](), k: p.k }));
    };
    const meta = el("div", "meta");
    const perTile = combo.parts.map((p) => p.k * combo.m).join(" + ");
    meta.append(el("span", null, `Per tile: ${perTile} = ${combo.P * combo.m} plants`));
    const btn = el("button", "small", "Generate");
    btn.onclick = () => {
      generate(pickIds(), combo.m);
      renderFarm();
      const { plants } = analyze();
      const ready = plants.filter((p) => !p.issues.length).length;
      toast(`${ready} of ${plants.length} plants ready to go giant on this ${state.rows}×${state.cols} farm.` +
        (ready < plants.length ? " Change rows/columns and generate again to try for more." : ""));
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
  renderSeasons();
  renderPalette();
  renderCompanions();
  renderFarm();
}

// ---------- Events ----------
function setSize() {
  const clamp = (v) => Math.max(1, Math.min(MAX_SIDE, Math.round(+v) || 1));
  const r = clamp($("rows").value), c = clamp($("cols").value);
  $("rows").value = r; $("cols").value = c;
  if (r === state.rows && c === state.cols) return;
  resizeTiles(r, c);
  buildNeighbors();
  renderFarm();
}

window.addEventListener("mouseup", () => (painting = false));
$("rows").onchange = setSize;
$("cols").onchange = setSize;
$("tool-erase").onclick = () => { state.tool = "erase"; renderPalette(); };
$("btn-clear").onclick = () => { state.tiles = state.tiles.map(emptyTile); renderFarm(); };
$("btn-optimize").onclick = () => {
  const before = analyze().plants.filter((p) => !p.issues.includes("fam")).length;
  optimize(60000);
  renderFarm();
  const after = analyze().plants.filter((p) => !p.issues.includes("fam")).length;
  toast(`Complete family: ${before} → ${after} plants.`);
};
$("btn-share").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast("Link copied."); }
  catch { toast("Copy the address from the browser bar."); }
};
document.querySelectorAll('input[name="nutmode"]').forEach((r) => {
  r.onchange = () => { state.nutMode = r.value; renderFarm(); };
});

// ---------- Start ----------
load();
$("rows").value = state.rows;
$("cols").value = state.cols;
document.querySelector(`input[name="nutmode"][value="${state.nutMode}"]`).checked = true;
buildNeighbors();
renderAll();
