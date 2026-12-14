// 用真實資料跑幾個情境，確認覆蓋順序與最少店家
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createContext, candidatesFor, planBuild } from '../src/planner.js';
import { PRESETS, applyPreset } from '../src/presets.js';
import { estimateStats } from '../src/stats.js';
const rd = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const ctx = createContext({
  parts: rd('public/data/parts.json'), shopsDef: rd('data/rules/shops.json'), shopRules: rd('data/rules/shop-rules.json'),
  overwriteRules: rd('data/rules/overwrite-rules.json'), specialistRules: rd('data/rules/specialist-rules.json'),
});
const vehicles = rd('public/data/vehicles.json');
const show = (plan) => plan.visits.map((v, i) => `  第${i + 1}站 ${v.shop.name}: ` + v.steps.map((s) => `${s.no}.${s.item.name}${s.price != null ? ' $' + s.price : ''}`).join(' → ')).join('\n');
let failures = 0;
for (const [vid, pid, edition] of [['contender', 'offroad', 'standard'], ['contender', 'offroad', 'ultimate'], ['elegy', 'road', 'standard'], ['dominator', 'drag', 'standard'], ['sultan', 'drift', 'standard'], ['sanchez', 'offroad', 'standard']]) {
  const v = vehicles.find((x) => x.id === vid);
  if (!v) { console.log('找不到車', vid); continue; }
  const cands = candidatesFor(ctx, v);
  const { chosen, skipped } = applyPreset(ctx, v, cands, PRESETS.find((p) => p.id === pid), { edition });
  const plan = planBuild(ctx, v, chosen, { edition });
  console.log(`\n=== ${v.name}（${v.specialty}）${pid} ${edition}：${chosen.length} 件，${plan.visits.length} 站，$${plan.total}`);
  console.log(show(plan));
  const est = estimateStats(v, plan.ordered);
  if (est) console.log('  數值估算 原廠→改裝後:', est.base.map((b, i) => `${b}→${est.after[i]}`).join(' '));
  if (skipped.length) console.log('  略過:', skipped.map((s) => s.slot).join(', '));
  // 檢查：被覆蓋者一定在覆蓋者之後
  const seq = plan.visits.flatMap((x) => x.steps.map((s) => s.item));
  for (const a of seq) for (const b of seq) {
    if (ctx.overwrites[a.slot]?.slots.has(b.slot) && seq.indexOf(a) > seq.indexOf(b)) { failures++; console.log('  ✗ 順序錯誤', a.name, b.name); }
  }
}
// 人工情境：輪胎在 A 店、輪組在 B 店，輪胎必須在輪組之後
const v = vehicles.find((x) => x.id === 'contender');
const c = candidatesFor(ctx, v);
const pick = (slot, re) => c[slot]?.find((x) => re.test(x.name));
const sel = [pick('tires', /Rally Tires/), pick('wheel_kit', /^Extreme Off-Road Lift Kit/), pick('engine', /Stage 4/), pick('spoiler', /./) ].filter(Boolean);
const plan = planBuild(ctx, v, sel, { edition: 'standard' });
console.log('\n=== 手動：Rally 胎 + Extreme 升高套件\n' + show(plan));
const seq = plan.visits.flatMap((x) => x.steps.map((s) => s.item.slot));
assert.ok(seq.indexOf('wheel_kit') < seq.indexOf('tires'), '輪組要在輪胎前');
// 跨店：Track 胎只在 Whisler、升高套件只在越野店 → 必須先去越野店
const sel2 = [pick('tires', /Race Tires/), pick('wheel_kit', /^Extreme Off-Road Lift Kit/), pick('full_kit', /^Off-Road Build - Elite/), pick('curated_livery', /./)].filter(Boolean);
const plan2 = planBuild(ctx, v, sel2, { edition: 'standard' });
console.log('\n=== 跨店：Off-Road Elite 套件 + 升高套件 + Track 胎 + 塗裝\n' + show(plan2));
const seq2 = plan2.visits.flatMap((x) => x.steps.map((s) => s.item.slot));
assert.ok(seq2.indexOf('full_kit') < seq2.indexOf('wheel_kit') && seq2.indexOf('wheel_kit') < seq2.indexOf('tires'), '套件→輪組→輪胎');
plan2.warnings.forEach((w) => console.log('  [' + w.level + ']', w.code, w.items.map((x) => x.name).join(' > ')));
// 數值：越野配置後越野操控要上升，公路配置後公路操控要上升
{
  const c1 = vehicles.find((x) => x.id === 'contender'); const r1 = applyPreset(ctx, c1, candidatesFor(ctx, c1), PRESETS[0], { edition: 'standard' });
  const e1 = estimateStats(c1, planBuild(ctx, c1, r1.chosen, {}).ordered); assert.ok(e1.after[3] > e1.base[3] && e1.after[4] > e1.base[4], '越野與強度上升');
  const c2 = vehicles.find((x) => x.id === 'elegy'); const r2 = applyPreset(ctx, c2, candidatesFor(ctx, c2), PRESETS[1], { edition: 'standard' });
  const e2 = estimateStats(c2, planBuild(ctx, c2, r2.chosen, {}).ordered); assert.ok(e2.after[2] > e2.base[2] && e2.after[0] > e2.base[0], '公路與速度上升');
}
// 加速裝置：電動車只有 KERS，汽油車只有氮氣
{
  const boostNames = (id) => (candidatesFor(ctx, vehicles.find((x) => x.id === id)).boost || []).map((x) => x.name);
  assert.deepEqual(boostNames('neon'), ['KERS Boost'], 'Neon 只有 KERS');
  assert.ok(!boostNames('elegy').includes('KERS Boost') && boostNames('elegy').includes('Nitrous Boost'), '汽油車只有氮氣');
  const neon = vehicles.find((x) => x.id === 'neon');
  const pr = applyPreset(ctx, neon, candidatesFor(ctx, neon), PRESETS[1], { edition: 'standard' });
  assert.ok(pr.chosen.some((x) => x.name === 'KERS Boost'), '電動車的配置挑 KERS');
  console.log('\n電動車 KERS／汽油車氮氣：通過');
}
console.log(failures ? `\n${failures} 個錯誤` : '\n全部通過');
process.exit(failures ? 1 : 0);
