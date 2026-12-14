// 改裝後性能估算
// 遊戲檔沒有逐件的數值，這裡用「零件類型 → 數值變化」的估算表：
// - 性能件：Leonida Racing / NiaMeowDB 公開的實測例子（例如 Engine Stage 1 約 +0.3 速度）
// - 輪胎、輪組：依 Leonida Racing 實測表的相對排名換算成數值
// - 強度：GTA Boss／Leonida Racing 指南（強化保桿約讓強度翻倍）
// 結果只代表方向與大概幅度，實際以遊戲內預覽為準。
// 數值順序：[速度, 加速, 公路操控, 越野操控, 強度]

export const STAT_KEYS = ['speed', 'accel', 'asphalt', 'offroad', 'strength'];
const Z = [0, 0, 0, 0, 0];
const add = (a, b) => a.map((x, i) => x + (b[i] || 0));

// 輪胎：相對「一般輪胎」
const TIRES = [
  [/Motorbike Off-Road/i, [0, 0, -0.1, 1.2, 0]],
  [/Motorbike Sport/i, [0.1, 0, 0.3, -0.5, 0]],
  [/Motorbike/i, Z],
  [/(Race|Track) Tires/i, [0.1, 0.1, 0.4, -1.5, 0]],
  [/(Sport|Performance) Tires/i, [0.1, 0, 0.3, -0.8, 0]],
  [/Drift Tires/i, [0.1, 0.1, 0.1, -1.5, 0]],
  [/Drag Tires/i, [0.1, 0, 0.1, -1.0, 0]],
  [/Muscle Tires/i, [0, 0, 0.2, -0.8, 0]],
  [/Vintage Tires/i, [0, 0, -0.1, -0.5, 0]],
  [/Sand Tires/i, [0, 0, 0.05, 0.6, 0]],
  [/Rally Tires/i, [0, 0, -0.1, 0.8, 0]],
  [/(All[- ]Terrain|Paddle) Tires/i, [0, 0, -0.1, 1.2, 0]],
  [/(Off-Road|Mud|Industrial|Staggered|Extreme) Tires/i, [0, 0, -0.2, 1.6, 0]],
  [/./, Z],
];
const tireProfile = (name) => (TIRES.find(([re]) => re.test(name || '')) || [null, Z])[1];

// 輪組：懸吊本身的變化＋附帶的輪胎
const WHEEL_KITS = [
  [/^Track Racing Setup/, [0.1, 0, 1.4, -1.0, 0], 'Race Tires'],
  [/^Street Racing Setup/, [0.1, 0.1, 1.0, -0.8, 0], 'Sport Tires'],
  [/^Dropped Stance/, [0.1, 0.1, 0.6, -1.0, 0], 'Standard'],
  [/^Lowered Suspension/, [0.1, 0, 0.3, -0.5, 0], 'Standard'],
  [/^Cambered Stance/, [0.1, 0, -0.7, -0.8, 0], 'Standard'],
  [/^Slammed Lowrider/, [0, 0.1, 1.0, -1.5, 0], 'Lowrider'],
  [/^Classic Muscle Setup/, [0.1, 0.1, 0.8, -0.5, 0], 'Muscle Tires'],
  [/^Raked Drag Stance/, [1.5, 0.1, -0.2, -1.0, 0], 'Drag Tires'],
  [/^Levelled Drag Stance/, [1.0, 0.1, 0, -0.8, 0], 'Drag Tires'],
  [/^Drift Setup/, [0, 0.1, 0.2, -1.0, 0], 'Drift Tires'],
  [/^Raised Suspension/, [-0.1, 0, -0.4, 0.3, 0], 'Standard'],
  [/^Moderate Lift/, [-0.1, 0, -0.3, 0.6, 0], 'All Terrain Tires'],
  [/^All-Terrain Lift/, [-0.1, -0.1, -0.4, 1.0, 0], 'All Terrain Tires'],
  [/^Extreme Off-Road Lift/, [-0.2, -0.1, -0.6, 1.4, 0], 'Off-Road Tires'],
  [/Donk Setup/, [-0.4, -0.1, -0.8, -0.2, 0], 'Standard'],
  [/^All-Terrain Setup/, [0, 0, -0.2, 0.6, 0], 'Motorbike Off-Road'],
  [/./, Z, null],
];
const wheelKit = (name) => WHEEL_KITS.find(([re]) => re.test(name || ''));

const ENGINE = { 1: [0.3, 0.2], 2: [0.6, 0.4], 3: [0.8, 0.6], 4: [1.1, 0.8] };
const TRANS = { 1: [0, 0.1], 2: [0, 0.2], 3: [0, 0.2] };

// 完整套件：依等級展開成性能件，再加上該系列的輪組
const KIT_WHEEL = {
  'Street Racing': 'Street Racing Setup', 'Luxury': 'Track Racing Setup', 'Racing': 'Track Racing Setup',
  'Muscle': 'Classic Muscle Setup', 'Hot Rod': 'Raked Drag Stance', 'Off-Road': 'Extreme Off-Road Lift Kit',
  'Donk': 'Full Donk Setup', 'Lowrider': 'Slammed Lowrider Setup', 'Retro': 'Lowered Suspension Kit',
  'Classic': 'Lowered Suspension Kit', 'Custom Street Racing': 'Street Racing Setup',
};
const KIT_TIER = {
  Standard: { engine: 1, induction: null, trans: 1, strength: 0 },
  Advanced: { engine: 3, induction: 'Supercharger', trans: 2, strength: 1.0 },
  Elite: { engine: 4, induction: 'Turbo', trans: 3, strength: 1.5 },
};
export function expandKit(name) {
  const m = /^(.*?) Build(?: - (Standard|Advanced|Elite))?$/.exec(name || '');
  if (!m) return null;
  const family = m[1];
  const tier = KIT_TIER[m[2] || 'Advanced'];
  return { engine: tier.engine, induction: tier.induction, trans: tier.trans, wheelKit: KIT_WHEEL[family] || null,
    strength: family === 'Off-Road' ? tier.strength : 0 };
}

const OFFROAD_STOCK = new Set(['Pickups', 'Off-Road Vehicles']);

// 多個性能件疊加時遞減（Leonida Racing：已裝 Stage 4 再加渦輪幾乎沒有提升）
function saturate(values, k = 2.2) {
  return k * (1 - values.reduce((p, d) => p * (1 - Math.min(d, k * 0.95) / k), 1));
}

/**
 * 依最終狀態估算數值
 * @param vehicle 含 ratings 與 cls
 * @param ordered 依施工順序排好的零件（後裝的覆蓋先裝的）
 */
export function estimateStats(vehicle, ordered) {
  if (!vehicle.ratings) return null;
  // 1. 算出最終狀態
  const st = { engine: 0, induction: null, trans: 0, intakes: false, exhaust: false, wheelKit: null, tire: null, spoiler: false, strength: 0, nitrous: false };
  const strengthBySlot = {};
  for (const it of ordered) {
    const n = it.name || '';
    switch (it.slot) {
      case 'full_kit': {
        const k = expandKit(n);
        if (k) {
          st.engine = k.engine; st.induction = k.induction; st.trans = k.trans; st.exhaust = true; st.spoiler = true;
          if (k.wheelKit) { st.wheelKit = k.wheelKit; st.tire = null; }
          strengthBySlot.full_kit = k.strength;
        }
        break;
      }
      case 'wheel_kit': st.wheelKit = n; st.tire = null; break;
      case 'tires': st.tire = n; break;
      case 'engine': st.engine = Number((/Stage (\d)/.exec(n) || [])[1]) || 0; break;
      case 'induction': st.induction = /Turbo/.test(n) ? 'Turbo' : 'Supercharger'; break;
      case 'transmission': st.trans = Number((/Level (\d)/.exec(n) || [])[1]) || 0; break;
      case 'intakes': st.intakes = true; break;
      case 'exhaust': st.exhaust = true; break;
      case 'spoiler': st.spoiler = true; break;
      case 'boost': st.nitrous = true; break;
      case 'front_bumper':
      case 'rear_bumper':
        strengthBySlot[it.slot] = /Bash Bar/.test(n) ? 0.5 : /Off-Road|Bull Bar|Modern Bumper/.test(n) ? 0.9 : 0;
        break;
      case 'bed_accessories': strengthBySlot.bed = /Cage/.test(n) ? 1.2 : 0; break;
      case 'roll_cage': strengthBySlot.cage = 0.6; break;
      case 'bullbar': strengthBySlot.bullbar = 0.3; break;
      default: break;
    }
  }
  // 2. 數值
  let d = [...Z];
  const sp = [], ac = [];
  if (st.engine) { sp.push(ENGINE[st.engine][0]); ac.push(ENGINE[st.engine][1]); }
  if (st.induction === 'Turbo') { sp.push(0.8); ac.push(0.8); }
  if (st.induction === 'Supercharger') { sp.push(0.7); ac.push(0.7); }
  if (st.intakes) { sp.push(0.1); ac.push(0.1); }
  if (st.exhaust) { sp.push(0.1); ac.push(0.1); }
  if (st.trans) { ac.push(TRANS[st.trans][1]); }
  d[0] += saturate(sp); d[1] += saturate(ac);
  if (st.spoiler) d = add(d, [-0.1, 0, 0.2, 0, 0]);

  const stockTire = OFFROAD_STOCK.has(vehicle.baseCls || vehicle.cls) ? 'All Terrain Tires' : 'Standard';
  const kit = st.wheelKit ? wheelKit(st.wheelKit) : null;
  if (kit) d = add(d, kit[1]);
  const finalTire = st.tire || (kit && kit[2]) || stockTire;
  const tireDelta = tireProfile(finalTire).map((x, i) => x - tireProfile(stockTire)[i]);
  d = add(d, tireDelta);
  d[4] += Object.values(strengthBySlot).reduce((a, b) => a + b, 0);

  const base = STAT_KEYS.map((k) => vehicle.ratings[k] ?? 0);
  const after = base.map((b, i) => Math.max(0, Math.min(10, Math.round((b + d[i]) * 10) / 10)));
  return { base, after, delta: after.map((a, i) => Math.round((a - base[i]) * 10) / 10), nitrous: st.nitrous, finalTire, wheelKit: st.wheelKit };
}
