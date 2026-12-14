// 系統預設配置：依用途挑每個位置最適合的零件
// 排名依據：Leonida Racing 實測表（輪胎、輪組）、GTA Boss／Leonida Racing 對強度與性能件的說明。
// 數值是「方向」而不是精確值，實際效果因車而異，遊戲內購買前請看預覽。
import { resolveShops } from './planner.js';

const ENGINE4 = [/^Engine Upgrade Stage 4$/, /^Motor Upgrade Stage 4$/];
const TURBO = [/^Turbo Upgrade$/, /^Supercharger Upgrade$/];
const TRANS3 = [/^Transmission Upgrade Level 3$/];
const NITRO = [/^Nitrous Boost$/, /^KERS Boost$/]; // 電動車用 KERS

export const PRESETS = [
  {
    id: 'offroad', zh: '最佳越野', en: 'Best Off-Road', desc: '最高越野操控與強度：極限升高套件＋越野胎、強化保桿、涉水管', descEn: 'Max off-road handling and strength: Extreme lift kit + off-road tires, reinforced bumpers, snorkel',
    picks: [
      { slot: 'wheel_kit', prefer: [/^Extreme Off-Road Lift Kit$/, /^All-Terrain Lift Kit$/, /^Moderate Lift Kit$/, /^All-Terrain Setup$/, /^Raised Suspension Kit$/] },
      { slot: 'tires', prefer: [/Off-Road Tires$/, /Mud Tires$/, /Staggered Tires$/, /All Terrain Tires$/, /Paddle Tires$/, /Rally Tires$/, /Motorbike/], note: '輪組會換掉輪胎，所以輪胎排在輪組之後' },
      { slot: 'engine', prefer: ENGINE4 }, { slot: 'induction', prefer: TURBO }, { slot: 'transmission', prefer: TRANS3 },
      { slot: 'boost', prefer: NITRO, optional: true },
      { slot: 'front_bumper', prefer: [/Off-Road Bumper/, /Bull Bar/, /Bash Bar/] },
      { slot: 'rear_bumper', prefer: [/Off-Road Bumper/, /Modern Bumper/, /Bash Bar/] },
      { slot: 'bed_accessories', prefer: [/Cage/] },
      { slot: 'roll_cage', prefer: [/./] },
      { slot: 'snorkel', prefer: [/./] }, { slot: 'snorkel_body', prefer: [/./] },
      { slot: 'skidplate', prefer: [/./], optional: true },
    ],
  },
  {
    id: 'road', zh: '最佳公路／賽道', en: 'Best Road / Track', desc: '最高柏油路抓地與評分：Track Racing Setup（自帶賽車胎）、全性能件、尾翼', descEn: 'Max asphalt grip and rating: Track Racing Setup (comes with race tires), full performance, spoiler',
    picks: [
      { slot: 'wheel_kit', prefer: [/^Track Racing Setup$/, /^Street Racing Setup$/, /^Dropped Stance$/, /^Lowered Suspension Kit$/, /^Slammed Lowrider Setup$/] },
      { slot: 'tires', prefer: [/Race Tires$/, /Sport Tires$/, /Performance Tires$/, /Motorbike/], skipIfKit: [/^(Track|Street) Racing Setup$/], note: 'Track／Street Racing Setup 自帶賽車胎，不另外換胎' },
      { slot: 'engine', prefer: ENGINE4 }, { slot: 'induction', prefer: TURBO }, { slot: 'transmission', prefer: TRANS3 },
      { slot: 'boost', prefer: NITRO, optional: true },
      { slot: 'spoiler', prefer: [/Race Wing|GT Wing/, /Wing/, /Spoiler/] },
      { slot: 'roll_cage', prefer: [/./] },
    ],
  },
  {
    id: 'street', zh: '城市逃亡', en: 'City Getaway', desc: '城市街道與甩掉警察：Street Racing Setup、性能全滿、防滾籠與強化保桿', descEn: 'City streets and losing the cops: Street Racing Setup, full performance, roll cage and reinforced bumpers',
    picks: [
      { slot: 'wheel_kit', prefer: [/^Street Racing Setup$/, /^Classic Muscle Setup$/, /^Dropped Stance$/, /^Lowered Suspension Kit$/] },
      { slot: 'tires', prefer: [/Performance Tires$/, /Sport Tires$/], skipIfKit: [/^Street Racing Setup$/], note: 'Street Racing Setup 自帶輪胎' },
      { slot: 'engine', prefer: ENGINE4 }, { slot: 'induction', prefer: TURBO }, { slot: 'transmission', prefer: TRANS3 },
      { slot: 'boost', prefer: NITRO },
      { slot: 'front_bumper', prefer: [/Bash Bar/, /Off-Road Bumper/, /Bull Bar/] },
      { slot: 'rear_bumper', prefer: [/Bash Bar/, /Off-Road Bumper/] },
      { slot: 'roll_cage', prefer: [/./] },
    ],
  },
  {
    id: 'drag', zh: '直線加速', en: 'Drag', desc: '直線衝刺：Drag 懸吊＋Drag 胎，不裝尾翼（尾翼會扣速度）', descEn: 'Straight-line runs: drag stance + drag tires, no spoiler (spoilers cost speed)',
    picks: [
      { slot: 'wheel_kit', prefer: [/^Raked Drag Stance$/, /^Levelled Drag Stance$/] },
      { slot: 'tires', prefer: [/Drag Tires$/] },
      { slot: 'engine', prefer: ENGINE4 }, { slot: 'induction', prefer: TURBO }, { slot: 'transmission', prefer: TRANS3 },
      { slot: 'boost', prefer: NITRO },
      { slot: 'wheelie_bar', prefer: [/Reinforced/, /./], optional: true },
    ],
  },
  {
    id: 'drift', zh: '甩尾', en: 'Drift', desc: 'Drift Setup＋甩尾胎（只有部分車型能裝 Drift Setup）', descEn: 'Drift Setup + drift tires (only some cars can fit the Drift Setup)',
    picks: [
      { slot: 'wheel_kit', prefer: [/^Drift Setup$/] },
      { slot: 'tires', prefer: [/Drift Tires$/] },
      { slot: 'engine', prefer: ENGINE4 }, { slot: 'induction', prefer: TURBO }, { slot: 'transmission', prefer: TRANS3 },
    ],
  },
];

/** 依預設配置為這台車挑零件；只挑「有店可買」的 */
export function applyPreset(ctx, vehicle, candidates, preset, opts = {}) {
  const chosen = [];
  const skipped = [];
  const withOptional = opts.withOptional ?? true;
  for (const pick of preset.picks) {
    if (pick.optional && !withOptional) continue;
    const list = candidates[pick.slot];
    if (!list?.length) continue;
    if (pick.skipIfKit) {
      const kit = chosen.find((c) => c.slot === 'wheel_kit');
      if (kit && pick.skipIfKit.some((re) => re.test(kit.name))) { skipped.push({ slot: pick.slot, why: 'kit-tires', kit }); continue; }
    }
    let found = null;
    for (const re of pick.prefer) {
      const hits = list.filter((it) => re.test(it.name) && resolveShops(ctx, it, vehicle, opts).shops.length);
      if (hits.length) {
        // 同等級裡優先選價格較高者（通常是較強的版本），價格未知者排最後
        hits.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
        found = hits[0];
        break;
      }
    }
    if (found) chosen.push(found);
    else if (!pick.optional) skipped.push({ slot: pick.slot, why: 'none' });
  }
  return { chosen, skipped };
}
