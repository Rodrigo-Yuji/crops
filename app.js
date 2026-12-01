"use strict";

// ---------- Estado ----------
const STORE_KEY = "dst-giant-planner-v1";
const MAX_SIDE = 8;
const SLOTS = RULES.slotsPerSide * RULES.slotsPerSide; // 9

const state = {
  season: "autumn",
  rows: 2,
  cols: 2,
  tiles: [], // tiles[t][i] = id da planta ou null
  tool: "carrot",
  onlySeason: true,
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

// ---------- Geometria e vizinhança (regra de família) ----------
let neighbors = []; // por índice global de cova (t*9+i): lista de índices dentro do raio

function slotXY(t, i) {
  const s = RULES.tileUnits / RULES.slotsPerSide;
  const tr = Math.floor(t / state.cols), tc = t % state.cols;
  return [tc * RULES.tileUnits + (i % 3 + 0.5) * s, tr * RULES.tileUnits + (Math.floor(i / 3) + 0.5) * s];
}

function buildNeighbors() {
  const n = state.tiles.length * SLOTS;
  const pos = [];
  for (let g = 0; g < n; g++) pos.push(slotXY(Math.floor(g / SLOTS), g % SLOTS));
  // Conservador: covas exatamente a 1 tile (4 unidades) de distância não contam.
  const r2 = (RULES.familyRadius - 0.01) ** 2;
  neighbors = pos.map(([x, y], g) => {
    const list = [];
    for (let h = 0; h < n; h++) {
      if (h === g) continue;
      const dx = pos[h][0] - x, dy = pos[h][1] - y;
      if (dx * dx + dy * dy <= r2) list.push(h);
    }
    return list;
  });
}

const cropAt = (g) => state.tiles[Math.floor(g / SLOTS)][g % SLOTS];

// ---------- Análise ----------
function analyze() {
  const tiles = state.tiles.map((tile) => {
    const sum = [0, 0, 0];
    let count = 0;
    for (const id of tile) if (id) { count++; CROP_BY_ID[id].n.forEach((v, k) => (sum[k] += v)); }
    return { sum, count, deficit: sum.some((v) => v < 0), crowded: count > RULES.overcrowdMax };
  });

  const plants = [];
  state.tiles.forEach((tile, t) => tile.forEach((id, i) => {
    if (!id) return;
    const g = t * SLOTS + i;
    let fam = 1;
    for (const h of neighbors[g]) if (cropAt(h) === id) fam++;
    const crop = CROP_BY_ID[id];
    const issues = [];
    if (!crop.seasons.includes(state.season)) issues.push("sea");
    if (tiles[t].deficit) issues.push("nut");
    if (fam < RULES.familyMin) issues.push("fam");
    if (tiles[t].crowded) issues.push("crowd");
    plants.push({ g, t, i, id, fam, issues });
  }));
  return { tiles, plants };
}

// ---------- Otimizador de família ----------
// Troca covas dentro de cada tile (mantém o saldo de nutrientes de cada tile)
// para maximizar o número de plantas com família completa.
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

// ---------- Combinações autossustentáveis ----------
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

function combosForSeason() {
  return ALL_COMBOS
    .map((parts) => parts.map((p) => {
      const members = CLASSES[p.cls].members.filter((id) => !state.onlySeason || inSeason(id));
      return { ...p, members };
    }))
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
  // Começa com colunas por planta, espelhando tiles vizinhos para as colunas iguais se encontrarem.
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

// ---------- Persistência ----------
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
function encode() {
  const cells = state.tiles.map((t) => t.map((id) => (id ? LETTERS[CROPS.findIndex((c) => c.id === id)] : ".")).join("")).join("");
  return `${state.season}~${state.rows}~${state.cols}~${cells}`;
}
function decode(str) {
  const [season, r, c, cells] = str.split("~");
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
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash && decode(hash)) return;
  try { const s = localStorage.getItem(STORE_KEY); if (s && decode(s)) return; } catch {}
  resizeTiles(state.rows, state.cols);
}

// ---------- Renderização ----------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
const nutSpan = (v, label) => `<span class="${v < 0 ? "neg" : v > 0 ? "pos" : "z"}">${label}${sign(v)}</span>`;
function chip(id) {
  const c = CROP_BY_ID[id];
  return `<span class="chip" style="background:${c.color}">${c.abbr}</span>`;
}
const ISSUE_TEXT = {
  sea: "fora da estação",
  nut: "o tile consome mais nutriente do que devolve",
  fam: "família incompleta",
  crowd: "tile superlotado",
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
  const box = $("palette");
  box.innerHTML = "";
  const sorted = [...CROPS].sort((a, b) => inSeason(b.id) - inSeason(a.id));
  for (const c of sorted) {
    const off = !inSeason(c.id);
    const b = el("button", `seed${state.tool === c.id ? " on" : ""}${off ? " off" : ""}`);
    b.innerHTML = `${chip(c.id)}<span class="nm">${c.name} <small>${c.en}</small></span>
      <span class="nv">${nutSpan(c.n[0], "F")} ${nutSpan(c.n[1], "C")} ${nutSpan(c.n[2], "E")}${off ? " · fora da estação" : ""}</span>`;
    b.title = `Estações: ${c.seasons.map((s) => SEASONS.find((x) => x.id === s).name).join(", ")}`;
    b.onclick = () => { state.tool = c.id; renderPalette(); };
    box.append(b);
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
  const { tiles, plants } = analyze();
  const byG = new Map(plants.map((p) => [p.g, p]));
  const farm = $("farm");
  farm.style.gridTemplateColumns = `repeat(${state.cols}, auto)`;
  farm.innerHTML = "";
  state.tiles.forEach((tile, t) => {
    const info = tiles[t];
    const box = el("div", `tile${info.count ? (info.deficit ? " deficit" : " balanced") : ""}`);
    const slots = el("div", "slots");
    tile.forEach((id, i) => {
      const s = el("button", "slot");
      s.setAttribute("aria-label", id ? CROP_BY_ID[id].name : "cova vazia");
      if (id) {
        const p = byG.get(t * SLOTS + i);
        const flag = p.issues.length ? FLAG_CLASS[p.issues[0]] : "ok";
        s.innerHTML = `${chip(id)}<i class="flag ${flag}"></i>`;
        s.title = `${CROP_BY_ID[id].name} — família ${p.fam}/${RULES.familyMin}\n` +
          (p.issues.length ? p.issues.map((x) => "• " + ISSUE_TEXT[x]).join("\n") : "✓ pronta para gigante (se regada e cuidada)");
      }
      s.onmousedown = (e) => { if (e.button === 0) { painting = true; paint(t, i, false); } };
      s.onmouseenter = () => { if (painting) paint(t, i, false); };
      s.oncontextmenu = (e) => { e.preventDefault(); paint(t, i, true); };
      slots.append(s);
    });
    box.append(slots);
    const ti = el("div", "tinfo", `${nutSpan(info.sum[0], "F")}${nutSpan(info.sum[1], "C")}${nutSpan(info.sum[2], "E")}<span>${info.count}/9</span>`);
    ti.title = "Saldo de nutrientes do tile por estágio (soma de todas as plantas)";
    box.append(ti);
    farm.append(box);
  });
  renderSummary(tiles, plants);
  save();
  history.replaceState(null, "", "#" + encodeURIComponent(encode()));
}

function renderSummary(tiles, plants) {
  const ready = plants.filter((p) => !p.issues.length).length;
  const cnt = (k) => plants.filter((p) => p.issues.includes(k)).length;
  $("summary-inline").innerHTML = plants.length
    ? `<b>${ready}</b> de <b>${plants.length}</b> plantas prontas para gigante`
    : "Canteiro vazio";

  const counts = {};
  plants.forEach((p) => (counts[p.id] = (counts[p.id] || 0) + 1));
  const deficitTiles = tiles.filter((t) => t.count && t.deficit).length;
  const issues = [];
  if (cnt("sea")) issues.push(`${cnt("sea")} planta(s) fora da estação`);
  if (deficitTiles) issues.push(`${deficitTiles} tile(s) com déficit de nutriente: ajuste a proporção dentro do tile`);
  if (cnt("fam")) issues.push(`${cnt("fam")} planta(s) sem família (menos de ${RULES.familyMin} iguais a até 1 tile). Tente “Otimizar família”.`);

  $("summary").innerHTML = `
    <div class="stats">
      <div class="stat good"><div class="v">${ready}</div><div class="l">prontas para gigante</div></div>
      <div class="stat"><div class="v">${plants.length}</div><div class="l">plantas no canteiro</div></div>
      <div class="stat"><div class="v">${tiles.filter((t) => t.count && !t.deficit).length}/${tiles.filter((t) => t.count).length}</div><div class="l">tiles autossustentáveis</div></div>
      <div class="stat"><div class="v">${state.rows}×${state.cols}</div><div class="l">tiles de solo</div></div>
    </div>
    <div class="counts">${Object.entries(counts).map(([id, n]) => `<span>${chip(id)}${CROP_BY_ID[id].name} ×${n}</span>`).join("")}</div>
    ${issues.length ? `<ul class="issues">${issues.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}`;
}

function renderCombos() {
  const box = $("combos");
  box.innerHTML = "";
  const combos = combosForSeason();
  if (!combos.length) { box.append(el("div", "combos-empty", "Nenhuma combinação para esta estação.")); return; }
  for (const combo of combos) {
    const card = el("div", "combo");
    const ratio = el("div", "ratio");
    const selects = [];
    combo.parts.forEach((p, q) => {
      if (q) ratio.append(el("span", "muted", "+"));
      const part = el("span", "part");
      part.append(el("span", "n", `${p.k}×`));
      const sel = el("select");
      p.members.forEach((id) => {
        const o = el("option", null, CROP_BY_ID[id].name + (inSeason(id) ? "" : " (fora)"));
        o.value = id;
        sel.append(o);
      });
      selects.push(sel);
      part.append(sel);
      ratio.append(part);
    });
    card.append(ratio);
    const meta = el("div", "meta");
    const perTile = combo.parts.map((p) => p.k * combo.m).join(" + ");
    meta.append(el("span", null, `Por tile: ${perTile} = ${combo.P * combo.m} plantas`));
    const btn = el("button", "small", "Gerar");
    btn.onclick = () => {
      generate(combo.parts.map((p, q) => ({ id: selects[q].value, k: p.k })), combo.m);
      renderFarm();
      const { plants } = analyze();
      const ready = plants.filter((p) => !p.issues.length).length;
      toast(`${ready} de ${plants.length} plantas prontas para gigante neste canteiro ${state.rows}×${state.cols}.` +
        (ready < plants.length ? " Mude linhas/colunas e gere de novo para tentar mais." : ""));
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
  renderCombos();
  renderFarm();
}

// ---------- Eventos ----------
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
  toast(`Família completa: ${before} → ${after} plantas.`);
};
$("btn-share").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast("Link copiado."); }
  catch { toast("Copie o endereço da barra do navegador."); }
};
$("only-season").onchange = (e) => { state.onlySeason = e.target.checked; renderCombos(); };

// ---------- Início ----------
load();
$("rows").value = state.rows;
$("cols").value = state.cols;
buildNeighbors();
renderAll();
