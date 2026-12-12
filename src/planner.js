// 核心規劃邏輯（純函式，瀏覽器與 Node 都能跑）
// - 解析每個零件可以在哪些店買
// - 檢查同位置互斥、覆蓋關係
// - 最少店家集合（14 間店，用 bitmask 枚舉）
// - 依覆蓋關係排出跨店的施工順序

const BIKE_ONLY = /Motorbike|Motor Upgrade|Chopper Setup|^All-Terrain Setup$/i;
const BIKE_SLOTS_FROM_CAR = new Set(['engine', 'transmission', 'boost', 'tires', 'wheel_kit', 'full_kit', 'rims']);

export function createContext({ parts, shopsDef, shopRules, overwriteRules, specialistRules }) {
  const shops = shopsDef.shops;
  const shopIndex = Object.fromEntries(shops.map((s, i) => [s.id, i]));
  const overwrites = {};
  for (const r of overwriteRules.rules) overwrites[r.slot] = { slots: new Set(r.overwrites), rule: r };
  const rules = shopRules.rules.map((r) => ({ ...r, re: r.name ? new RegExp(r.name, 'i') : null }));
  return { parts, shops, shopIndex, overwrites, rules, specialistRules, overwriteRules };
}

export function availableShops(ctx, vehicle, edition) {
  return ctx.shops.filter((s) => s.accepts === vehicle.type && (edition === 'ultimate' || s.edition === 'standard'));
}

export function specialistShopIds(ctx, vehicle, specialtyOverride) {
  const sp = specialtyOverride || vehicle.specialty;
  return (sp && ctx.specialistRules.specialtyShops[sp]) || [];
}

/** 這個零件可以在哪些店買（已套用版本、車種、專門店） */
export function resolveShops(ctx, item, vehicle, opts = {}) {
  const { edition = 'standard', specialty } = opts;
  const slotInfo = ctx.parts.slots[item.slot] || {};
  const avail = availableShops(ctx, vehicle, edition);
  const availIds = new Set(avail.map((s) => s.id));
  for (const r of ctx.rules) {
    if (r.slot && r.slot !== item.slot) continue;
    if (r.tab && r.tab !== slotInfo.tab) continue;
    if (r.style && r.style !== item.style) continue;
    if (r.re && !r.re.test(item.name)) continue;
    if (r.vehicleSpecific && !item.veh) continue;
    const ids = new Set();
    for (const s of r.shops) {
      if (s === 'ALL_CAR' || s === 'ALL_BIKE') {
        const want = s === 'ALL_CAR' ? 'car' : 'bike';
        avail.filter((x) => x.accepts === want).forEach((x) => ids.add(x.id));
      } else if (s === 'SPECIALIST') {
        specialistShopIds(ctx, vehicle, specialty).forEach((x) => ids.add(x));
      } else ids.add(s);
    }
    const shops = [...ids].filter((x) => availIds.has(x));
    const blockedByEdition = [...ids].filter((x) => !availIds.has(x) && ctx.shops[ctx.shopIndex[x]]?.accepts === vehicle.type);
    return { shops, confidence: r.confidence, src: r.src || [], note: r.note || null, unlock: r.unlock || null, blockedByEdition };
  }
  return { shops: [], confidence: 'unknown', src: [], note: null, unlock: null, blockedByEdition: [] };
}

/** 某台車可用的所有零件，依 slot 分組 */
export function candidatesFor(ctx, vehicle) {
  const bySlot = {};
  for (const it of ctx.parts.items) {
    const slot = ctx.parts.slots[it.slot];
    if (!slot) continue;
    if (it.veh) {
      if (it.veh !== vehicle.id) continue;
    } else {
      if (slot.tab === 'bodywork') {
        // 未綁定車型的車身件相容性不明；只有涉水管對越野車列出，並標示「未驗證」
        if (!(it.slot === 'snorkel' && vehicle.specialty === 'offroad')) continue;
        (bySlot[it.slot] ||= []).push({ ...it, compat: 'unverified' });
        continue;
      }
      if (vehicle.type === 'car' && (slot.tab === 'bike' || BIKE_ONLY.test(it.name))) continue;
      if (vehicle.type === 'bike') {
        if (slot.tab !== 'bike' && slot.tab !== 'cosmetics' && !BIKE_SLOTS_FROM_CAR.has(it.slot)) continue;
        if (it.slot === 'tires' && !/Motorbike/i.test(it.name)) continue;
        if (it.slot === 'engine' && !/Motor Upgrade/i.test(it.name)) continue;
        if (it.slot === 'wheel_kit' && !BIKE_ONLY.test(it.name)) continue;
        if (it.slot === 'full_kit' && !/^Off-Road Build/.test(it.name)) continue;
      }
      if (vehicle.type === 'car' && it.slot === 'engine' && /Motor Upgrade/.test(it.name)) continue;
    }
    (bySlot[it.slot] ||= []).push(it);
  }
  for (const k of Object.keys(bySlot)) bySlot[k].sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9) || a.name.localeCompare(b.name));
  return bySlot;
}

/** 選擇清單的問題：互斥、覆蓋、重複、無店可買、需解鎖 */
export function checkSelection(ctx, vehicle, selected, opts = {}) {
  const warnings = [];
  const bySlot = {};
  for (const it of selected) (bySlot[it.slot] ||= []).push(it);
  for (const [slot, arr] of Object.entries(bySlot)) {
    if (arr.length > 1) warnings.push({ level: 'error', code: 'same-slot', zh: `「${ctx.parts.slots[slot]?.zh || slot}」同一位置選了 ${arr.length} 件，只會保留最後裝的那件`, items: arr.map((x) => x.id) });
  }
  for (const a of selected) {
    const ow = ctx.overwrites[a.slot];
    if (!ow) continue;
    for (const b of selected) {
      if (a === b || !ow.slots.has(b.slot)) continue;
      warnings.push({ level: 'info', code: 'overwrite', zh: `「${a.name}」會覆蓋${ctx.parts.slots[b.slot]?.zh || b.slot}，清單已安排先裝「${a.name}」再裝「${b.name}」`, items: [a.id, b.id] });
    }
  }
  for (const it of selected) {
    const r = resolveShops(ctx, it, vehicle, opts);
    if (!r.shops.length) {
      warnings.push({ level: 'error', code: 'no-shop', zh: r.blockedByEdition.length ? `「${it.name}」只在終極版店家販售` : `「${it.name}」找不到可購買的店家資料`, items: [it.id] });
    }
    if (r.unlock) warnings.push({ level: 'warn', code: 'unlock', unlock: r.unlock, items: [it.id] });
    if (r.note && /部分車型/.test(r.note)) warnings.push({ level: 'warn', code: 'partial', zh: `「${it.name}」：${r.note}`, items: [it.id] });
  }
  return warnings;
}

function popcount(n) { let c = 0; while (n) { n &= n - 1; c++; } return c; }

function* permutations(arr) {
  if (arr.length <= 1) { yield arr.slice(); return; }
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) yield [arr[i], ...p];
  }
}

/**
 * 產生施工計畫
 * 回傳 { visits: [{shop, steps:[{item, ...}]}], total, priceUnknown, unresolved, warnings }
 */
export function planBuild(ctx, vehicle, selected, opts = {}) {
  const { gtaPlus = false } = opts;
  const stageOf = (it) => ctx.parts.slots[it.slot]?.stage ?? 99;
  const resolved = selected.map((it) => ({ item: it, r: resolveShops(ctx, it, vehicle, opts) }));
  const unresolved = resolved.filter((x) => !x.r.shops.length).map((x) => x.item);
  const tasks = resolved.filter((x) => x.r.shops.length);

  // 先後關係：覆蓋者 → 被覆蓋者
  const before = tasks.map(() => new Set());
  tasks.forEach((a, i) => {
    const ow = ctx.overwrites[a.item.slot];
    if (!ow) return;
    tasks.forEach((b, j) => { if (i !== j && ow.slots.has(b.item.slot)) before[j].add(i); });
  });
  // 拓撲排序（同層依 stage）
  const order = [];
  const done = new Set();
  while (order.length < tasks.length) {
    const ready = tasks.map((t, i) => i).filter((i) => !done.has(i) && [...before[i]].every((p) => done.has(p)));
    if (!ready.length) break; // 理論上不會有循環
    ready.sort((a, b) => stageOf(tasks[a].item) - stageOf(tasks[b].item));
    order.push(ready[0]); done.add(ready[0]);
  }

  const n = ctx.shops.length;
  const masks = tasks.map((t) => t.r.shops.reduce((m, id) => m | (1 << ctx.shopIndex[id]), 0));
  const subsets = [];
  for (let s = 1; s < (1 << n); s++) if (masks.every((m) => m & s)) subsets.push(s);
  subsets.sort((a, b) => popcount(a) - popcount(b));

  let best = null;
  const tryAssign = (perm) => {
    const pos = Object.fromEntries(perm.map((id, i) => [id, i]));
    const at = new Array(tasks.length);
    for (const i of order) {
      const minPos = Math.max(0, ...[...before[i]].map((p) => at[p]));
      const choices = tasks[i].r.shops.filter((id) => id in pos && pos[id] >= minPos).map((id) => pos[id]);
      if (!choices.length) return null;
      at[i] = Math.min(...choices);
    }
    return at;
  };
  for (const s of subsets) {
    if (best && popcount(s) > best.size) break;
    const ids = ctx.shops.filter((_, i) => s & (1 << i)).map((x) => x.id);
    if (ids.length > 7) break; // 7! 以上不再枚舉，交給後備方案
    for (const perm of permutations(ids)) {
      const at = tryAssign(perm);
      if (!at) continue;
      // 實際用到的店（某些店可能沒被分配到，代表有更小的解，但上面已依大小排序）
      const used = new Set(at);
      if (!best || used.size < best.size) best = { size: used.size, perm, at };
      break;
    }
    if (best) break;
  }

  let visits = [];
  if (best) {
    best.perm.forEach((id, p) => {
      const steps = order.filter((i) => best.at[i] === p).map((i) => tasks[i]);
      if (steps.length) visits.push({ shop: ctx.shops[ctx.shopIndex[id]], steps });
    });
  } else if (tasks.length) {
    // 後備：依施工順序逐件走，換店才算新的一站（可能重複造訪同一間店）
    for (const i of order) {
      const t = tasks[i];
      const last = visits[visits.length - 1];
      if (last && t.r.shops.includes(last.shop.id)) last.steps.push(t);
      else visits.push({ shop: ctx.shops[ctx.shopIndex[t.r.shops[0]]], steps: [t] });
    }
  }

  const disc = gtaPlus ? 0.9 : 1;
  let total = 0; let priceUnknown = 0;
  let stepNo = 0;
  visits = visits.map((v) => ({
    ...v,
    steps: v.steps.map((t) => {
      const it = t.item;
      const overwrittenBy = tasks.filter((a) => ctx.overwrites[a.item.slot]?.slots.has(it.slot)).map((a) => a.item.name);
      const overwritesNames = tasks.filter((b) => ctx.overwrites[it.slot]?.slots.has(b.item.slot)).map((b) => b.item.name);
      if (it.price != null) total += Math.round(it.price * disc); else priceUnknown++;
      stepNo++;
      return { no: stepNo, item: it, slotZh: ctx.parts.slots[it.slot]?.zh || it.slot, confidence: t.r.confidence, src: t.r.src, note: t.r.note,
        price: it.price != null ? Math.round(it.price * disc) : null, priceRange: it.priceRange || null,
        afterNote: overwrittenBy.length ? `要在「${overwrittenBy.join('、')}」之後裝，否則會被覆蓋` : null,
        beforeNote: overwritesNames.length ? `先裝這個，它會覆蓋${overwritesNames.map((x) => `「${x}」`).join('、')}的位置` : null };
    }),
  }));
  return { visits, total, priceUnknown, unresolved, warnings: checkSelection(ctx, vehicle, selected, opts) };
}
