#!/usr/bin/env node
// 建置網站用資料：
//   1. LeonidaPedia「Vehicles: menu catalog, handling and mods」資料包（遊戲檔解出的零件目錄、價格、13 國語言名稱）
//   2. NotHGM/gta6-hash-database（MIT）：把零件雜湊還原成 vehiclemod_<車型>_<部位>_... 的內部名稱，藉此得到「車 ↔ 零件」
//   3. data/rules/*.json：本專案自建的規則（安裝位置、店家、覆蓋、專門店）
// 產出 public/data/{meta,vehicles,parts}.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readZip } from './lib/zip.mjs';
import { joaat } from './lib/joaat.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, '.cache');
const OUT = path.join(ROOT, 'public', 'data');
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const LP_INDEX = 'https://leonidapedia.wiki/downloads/index.json';
const NH_RAW = 'https://raw.githubusercontent.com/NotHGM/gta6-hash-database/main';
const NH_API = 'https://api.github.com/repos/NotHGM/gta6-hash-database/commits/main';

async function get(url, file, { json = false } = {}) {
  const p = path.join(CACHE, file);
  if (!fs.existsSync(p)) {
    process.stdout.write(`下載 ${url}\n`);
    const r = await fetch(url, { headers: { 'user-agent': 'gta6-mod-planner build script' } });
    if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
    fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  const buf = fs.readFileSync(p);
  return json ? JSON.parse(buf.toString('utf8')) : buf;
}
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const jsonl = (buf) => buf.toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const hkey = (h) => (h || '').toLowerCase().replace(/^0x/, '').padStart(8, '0');

// ---------- 1. LeonidaPedia ----------
const catalog = await get(LP_INDEX, 'lp-index.json', { json: true });
const vItem = catalog.items.find((i) => i.id === 'data-vehicles');
const vZipBuf = await get(vItem.url, path.basename(vItem.url));
const sha = crypto.createHash('sha256').update(vZipBuf).digest('hex');
if (sha !== vItem.sha256) throw new Error(`SHA-256 不符：${sha} ≠ ${vItem.sha256}`);
const zip = readZip(vZipBuf);
const menuVehicles = jsonl(zip['menu_vehicles.jsonl']());
const mods = jsonl(zip['vehicle_mods.jsonl']());
// 電動車：遊戲操控資料的 electric 旗標（電動車的加速裝置是 KERS，不是氮氣）
const electricIds = new Set();
for (const h of jsonl(zip['handling.jsonl']())) if (h.summary?.electric === true) (h.catalog_ids || []).forEach((id) => electricIds.add(id));
console.log(`LeonidaPedia build ${vItem.build}（${vItem.date}），車輛 ${menuVehicles.length}、零件 ${mods.length}，SHA-256 驗證通過`);

// 遊戲文字（繁中），用來取得車輛中文名稱：label 名稱的 joaat 雜湊 = strings 的 label_hash
const tItem = catalog.items.find((i) => i.id === 'data-text-zh-hant');
const tBuf = await get(tItem.url, path.basename(tItem.url));
if (crypto.createHash('sha256').update(tBuf).digest('hex') !== tItem.sha256) throw new Error('繁中文字包 SHA-256 不符');
const zhText = new Map();
for (const line of readZip(tBuf)['strings.jsonl']().toString('utf8').split('\n')) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (!zhText.has(r.label_hash)) zhText.set(r.label_hash, r.text_plain);
}
console.log(`繁中文字：${zhText.size} 筆`);
// 英文文字包：用英文字串找回同一個 label，再取繁中，得到選單分類名稱的官方中文
const eItem = catalog.items.find((i) => i.id === 'data-text-en-us');
const eBuf = await get(eItem.url, path.basename(eItem.url));
if (crypto.createHash('sha256').update(eBuf).digest('hex') !== eItem.sha256) throw new Error('英文文字包 SHA-256 不符');
const enToHashes = new Map();
for (const line of readZip(eBuf)['strings.jsonl']().toString('utf8').split('\n')) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (!r.text_plain || r.text_plain.length > 40) continue;
  if (!enToHashes.has(r.text_plain)) enToHashes.set(r.text_plain, []);
  enToHashes.get(r.text_plain).push(r.label_hash);
}
const zhOfEnglish = (en) => (enToHashes.get(en) || []).map((h) => zhText.get(h)).find(Boolean) || null;

// ---------- 2. NotHGM hash 名稱 ----------
const names = new Map();
for (const d of '0123456789abcdef') {
  const buf = await get(`${NH_RAW}/data/community/hashes_${d}.tsv`, `nh-hashes_${d}.tsv`);
  for (const line of buf.toString('utf8').split('\n')) {
    if (!line.includes('vehiclemod_') && !line.includes('slotid_vmod_')) continue;
    const [h, n] = line.split('\t');
    const nm = n.split('|').map((s) => s.trim()).find((s) => s.startsWith('vehiclemod_') || s.startsWith('slotid_vmod_'));
    if (nm) names.set(h.toLowerCase(), nm);
  }
}
let nhCommit = null;
try { nhCommit = (await (await fetch(NH_API)).json()).sha; } catch { /* 離線時略過 */ }
const nhVehicles = (await get(`${NH_RAW}/data/game/vehicles.tsv`, 'nh-vehicles.tsv')).toString('utf8')
  .split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')[1]);
console.log(`NotHGM：${names.size} 個改裝相關名稱，${nhVehicles.length} 個車型`);

// ---------- 3. 規則 ----------
const slotsDef = readJson('data/rules/slots.json');
const spec = readJson('data/rules/specialist-rules.json');
const priceNotes = readJson('data/rules/price-notes.json');

const vehicleRows = menuVehicles.filter((v) => !v.standout && v.model && (v.group === 'Cars' || v.group === 'Bikes'));
const models = new Set([...nhVehicles, ...menuVehicles.map((v) => v.model).filter(Boolean)]);
const STYLE_TOKENS = ['histr', 'hrmu', 'mu', 'offr', 'lr', 'retro', 'derby', 'sprtbk', 'offrbk', 'chopbk', 'scootbk', 'allbk', 'tourbk', 'quadbk', 'stndbk'];
const RIM_STYLES = { muscle: 'muscle', donk: 'donk', lowrider: 'lowrider', lr: 'lowrider', race: 'race', retro: 'retro', offroad: 'offroad', offr: 'offroad', street: 'street', highend: 'highend', uni: 'uni', industrial: 'industrial' };

function parsePart(internal) {
  if (!internal) return { part: null, veh: null, style: null, common: false };
  const part = internal.replace(/^vehiclemod_/, '');
  const toks = part.split('_');
  let veh = null;
  // 最長前綴比對車型（例如 sandkingxt 與 sandking）
  for (let i = Math.min(3, toks.length - 1); i >= 1; i--) {
    const cand = toks.slice(0, i).join('_');
    if (models.has(cand)) { veh = cand; break; }
  }
  let style = toks.slice(1).find((t) => STYLE_TOKENS.includes(t)) || null;
  if (toks[0] === 'rim') style = RIM_STYLES[toks[1]] || toks[1];
  if (toks[0] === 'cmn' && toks[1] === 'stwheel') style = toks[2] === 'lr' ? 'lr' : toks[2];
  return { part, veh, style, common: toks[0] === 'cmn' || toks[0] === 'rim' };
}

const slotByHash = slotsDef.slots;
const items = [];
const genericSeen = new Map();
let linked = 0, generic = 0, skipped = 0;
for (const m of mods) {
  const s = slotByHash[m.category];
  if (s?.exclude) { skipped++; continue; }
  if (!m.name) { skipped++; continue; }
  const internal = names.get(hkey(m.item)) || (names.get(hkey(m.model)) ? `vehiclemod_${names.get(hkey(m.model))}` : null);
  const p = parsePart(internal);
  const slot = s ? s.key : `other_${m.category.slice(2).toLowerCase()}`;
  const rec = {
    id: m.item.slice(2).toLowerCase(),
    slot,
    name: m.name,
    zh: m.names?.['zh-Hant'] || null,
    price: m.price ?? null,
    style: p.style,
    veh: p.veh,
    part: p.part,
  };
  if (p.veh) { linked++; items.push(rec); continue; }
  // 未綁定車型的通用零件：同 slot + 同名的多個版本合併，價格取最常見的非佔位值
  const k = `${slot}|${m.name}`;
  if (!genericSeen.has(k)) { genericSeen.set(k, { ...rec, prices: [] }); generic++; }
  genericSeen.get(k).prices.push(m.price);
}
for (const g of genericSeen.values()) {
  const real = g.prices.filter((x) => x != null && x !== 25);
  const pool = real.length ? real : g.prices.filter((x) => x != null);
  const freq = new Map();
  pool.forEach((x) => freq.set(x, (freq.get(x) || 0) + 1));
  g.price = pool.length ? [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : null;
  g.priceRange = pool.length ? [Math.min(...pool), Math.max(...pool)] : null;
  if (g.priceRange && g.priceRange[0] === g.priceRange[1]) delete g.priceRange;
  delete g.prices;
  const fixed = priceNotes.fixed[g.name];
  if (fixed) { g.price = fixed.price; delete g.priceRange; g.priceVerified = true; }
  const rng = priceNotes.ranges.find((r) => new RegExp(r.name).test(g.name));
  if (rng) { g.price = null; g.priceRange = rng.range; g.priceVaries = true; }
  items.push(g);
}

// ---------- 專門店推測 ----------
const styleCount = new Map();
for (const it of items) {
  if (!it.veh || !it.style) continue;
  const m = styleCount.get(it.veh) || {};
  m[it.style] = (m[it.style] || 0) + 1;
  styleCount.set(it.veh, m);
}
let vehicles = vehicleRows.map((v) => {
  let specialty = spec.overrides[v.model] || null;
  let source = specialty ? 'confirmed' : null;
  if (!specialty) {
    const votes = {};
    for (const [st, n] of Object.entries(styleCount.get(v.model) || {})) {
      const s = spec.styleVote[st];
      if (s) votes[s] = (votes[s] || 0) + n;
    }
    const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    const byFilter = spec.byFilter[v.filter] ?? null;
    specialty = byFilter && votes[byFilter] ? byFilter : (top ? top[0] : byFilter);
    source = specialty ? 'guess' : null;
  }
  return {
    id: v.model,
    name: v.name,
    zh: zhText.get(joaat(v.labels?.name || '')) || null,
    type: v.group === 'Bikes' ? 'bike' : 'car',
    cls: v.filter || v.class,
    ratings: v.ratings ? {
      speed: v.ratings.Speed, accel: v.ratings.Acceleration, asphalt: v.ratings['Asphalt Handling'],
      offroad: v.ratings['Off-Road Handling'], strength: Math.round((v.ratings.Strength ?? 0) * 10) / 10,
    } : null,
    electric: electricIds.has(v.id) || electricIds.has(v.model) || undefined,
    specialty,
    specialtySource: source,
    partCount: items.filter((i) => i.veh === v.model).length,
  };
}).sort((a, b) => a.name.localeCompare(b.name));

// ---------- Standout（與眾不同）：對應到原型車，沿用原型車零件 ----------
const vehById = new Map(vehicles.map((v) => [v.id, v]));
const standouts = [];
const unmoddable = [];
for (const v of menuVehicles.filter((x) => x.standout)) {
  const toks = v.id.replace(/^vehiclepreset_/, '').split('_');
  let base = null;
  for (let i = toks.length; i > 0; i--) { const c = toks.slice(0, i).join('_'); if (vehById.has(c)) { base = c; break; } }
  const zhName = zhText.get(joaat(v.labels?.name || '')) || null;
  const cat = { en: v.filter, zh: zhOfEnglish(v.filter) };
  if (!base) {
    // 原型車不是汽車／機車（例如卡車、船、飛機、高爾夫球車）或不在選單裡
    let other = null;
    for (let i = toks.length; i > 0 && !other; i--) { const c = toks.slice(0, i).join('_'); other = menuVehicles.find((x) => x.model === c && !x.standout) || null; }
    unmoddable.push({ name: v.name, zh: zhName, group: 'Standout', cat, why: 'base-not-moddable',
      base: other ? { name: other.name, zh: zhText.get(joaat(other.labels?.name || '')) || null,
        cat: { en: other.filter || other.group, zh: zhOfEnglish(other.filter || other.group) } } : null });
    continue;
  }
  const b = vehById.get(base);
  standouts.push({
    id: v.id, name: v.name, zh: zhName, type: b.type, cls: 'Standout', baseCls: b.cls, base, cat,
    ratings: v.ratings ? { speed: v.ratings.Speed, accel: v.ratings.Acceleration, asphalt: v.ratings['Asphalt Handling'],
      offroad: v.ratings['Off-Road Handling'], strength: Math.round((v.ratings.Strength ?? 0) * 10) / 10 } : b.ratings,
    electric: b.electric, specialty: b.specialty, specialtySource: b.specialtySource, partCount: b.partCount,
  });
}
// 不能改裝的載具（服務、軍用、船、飛機）：沒有任何改裝零件，搜尋時顯示原因
const partModels = new Set(items.filter((i) => i.veh).map((i) => i.veh));
for (const v of menuVehicles.filter((x) => !x.standout && x.model && x.group !== 'Cars' && x.group !== 'Bikes')) {
  unmoddable.push({ name: v.name, zh: zhText.get(joaat(v.labels?.name || '')) || null, group: v.group,
    cat: { en: v.filter || v.group, zh: zhOfEnglish(v.filter || v.group) }, why: partModels.has(v.model) ? 'service' : 'no-parts' });
}
console.log(`電動車：${vehicles.filter((v) => v.electric).map((v) => v.name).join('、')}`);
console.log(`Standout：${standouts.length} 台可改裝（沿用原型車零件），不可改裝載具 ${unmoddable.length} 台`);

// ---------- 輸出 ----------
const slotsOut = {};
const titleCase = (k) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
for (const s of Object.values(slotByHash)) if (!s.exclude) slotsOut[s.key] = { zh: s.zh, en: s.en || titleCase(s.key), tab: s.tab, stage: s.stage, perf: !!s.perf };
for (const it of items) if (!slotsOut[it.slot]) slotsOut[it.slot] = { zh: `其他（${it.slot.slice(6)}）`, en: `Other (${it.slot.slice(6)})`, tab: slotsDef.fallback.tab, stage: slotsDef.fallback.stage, perf: false };

const meta = {
  builtAt: new Date().toISOString(),
  sources: {
    leonidapedia: { file: vItem.url, sha256: vItem.sha256, gameBuild: vItem.build, date: vItem.date, textZhHant: tItem.url },
    nothgm: { repo: 'https://github.com/NotHGM/gta6-hash-database', commit: nhCommit, license: 'MIT' },
  },
  counts: { vehicles: vehicles.length, standouts: standouts.length, unmoddable: unmoddable.length, items: items.length, vehicleLinked: linked, generic, skipped, namedHashes: names.size },
};
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
fs.writeFileSync(path.join(OUT, 'vehicles.json'), JSON.stringify([...vehicles, ...standouts]));
fs.writeFileSync(path.join(OUT, 'unmoddable.json'), JSON.stringify(unmoddable));
fs.writeFileSync(path.join(OUT, 'parts.json'), JSON.stringify({ slots: slotsOut, items }));
console.log(`完成：車輛 ${vehicles.length}、零件 ${items.length}（車型專屬 ${linked}、通用 ${generic}、略過 ${skipped}）`);
