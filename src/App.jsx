import React, { useEffect, useMemo, useState } from 'react';
import { loadAll } from './data.js';
import { candidatesFor, resolveShops, planBuild } from './planner.js';
import { PRESETS, applyPreset } from './presets.js';

const TABS = [
  ['pro', 'Pro Builds 套件'], ['performance', '性能'], ['wheels', '輪胎輪框'], ['bodywork', '車身'],
  ['bike', '機車部件'], ['interior', '內裝'], ['cosmetics', '外觀塗裝'],
];
const CONF = { tested: ['實測', 'ok'], reported: ['回報', 'mid'], inferred: ['推測', 'low'], unknown: ['未知', 'low'] };
const SPECIALTIES = { retro: '復古', muscle: '肌肉車', hotrod: 'Hot Rod', tuner: '改裝跑車', luxury: '豪華／超跑', lowrider: '低底盤', donk: 'Donk', racing: '賽道', offroad: '越野', sportbike: '跑車型機車', dirtbike: '越野機車', chopper: '嬉皮車' };
const money = (n) => (n == null ? '—' : `$${n.toLocaleString('en-US')}`);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

function priceLabel(it) {
  if (it.priceVaries && it.priceRange) return `${money(it.priceRange[0])}–${money(it.priceRange[1])}（因車而異）`;
  if (it.price === 25) return '$25（目錄佔位價，待確認）';
  return money(it.price);
}

export default function App() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [vehicleId, setVehicleId] = useState(() => store.get('vehicle', 'contender'));
  const [edition, setEdition] = useState(() => store.get('edition', 'standard'));
  const [gtaPlus, setGtaPlus] = useState(() => store.get('gtaPlus', false));
  const [specOverride, setSpecOverride] = useState(() => store.get('specOverride', {}));
  const [selection, setSelection] = useState(() => store.get('selection', {}));
  const [tab, setTab] = useState('performance');
  const [perfOnly, setPerfOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [query, setQuery] = useState('');
  const [shopFilter, setShopFilter] = useState('');
  const [checked, setChecked] = useState(() => store.get('checked', {}));
  const [presetInfo, setPresetInfo] = useState(null);
  const [search, setSearch] = useState('');
  const [mobileView, setMobileView] = useState('parts');

  useEffect(() => { loadAll().then(setData).catch((e) => setErr(String(e))); }, []);
  useEffect(() => store.set('vehicle', vehicleId), [vehicleId]);
  useEffect(() => store.set('edition', edition), [edition]);
  useEffect(() => store.set('gtaPlus', gtaPlus), [gtaPlus]);
  useEffect(() => store.set('specOverride', specOverride), [specOverride]);
  useEffect(() => store.set('selection', selection), [selection]);
  useEffect(() => store.set('checked', checked), [checked]);

  const vehicle = data?.vehicles.find((v) => v.id === vehicleId) || data?.vehicles[0];
  const specialty = vehicle ? (specOverride[vehicle.id] || vehicle.specialty) : null;
  const opts = { edition, specialty, gtaPlus };
  const cands = useMemo(() => (data && vehicle ? candidatesFor(data.ctx, vehicle) : {}), [data, vehicle]);
  const itemById = useMemo(() => {
    const m = new Map();
    Object.values(cands).flat().forEach((it) => m.set(it.id, it));
    return m;
  }, [cands]);
  const sel = (vehicle && selection[vehicle.id]) || {};
  const selectedItems = Object.values(sel).map((id) => itemById.get(id)).filter(Boolean);
  const plan = useMemo(() => (data && vehicle ? planBuild(data.ctx, { ...vehicle, specialty }, selectedItems, opts) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, vehicle, specialty, edition, gtaPlus, JSON.stringify(sel)]);

  if (err) return <div className="page"><p className="error">資料載入失敗：{err}</p></div>;
  if (!data || !vehicle) return <div className="page"><p>載入資料中…</p></div>;

  const { ctx } = data;
  const veh = { ...vehicle, specialty };
  const setSlot = (slot, id) => setSelection((s) => {
    const cur = { ...(s[vehicle.id] || {}) };
    if (id == null || cur[slot] === id) delete cur[slot]; else cur[slot] = id;
    return { ...s, [vehicle.id]: cur };
  });
  const runPreset = (p) => {
    const { chosen, skipped } = applyPreset(ctx, veh, cands, p, opts);
    setSelection((s) => ({ ...s, [vehicle.id]: Object.fromEntries(chosen.map((it) => [it.slot, it.id])) }));
    setPresetInfo({ preset: p, skipped });
    setMobileView('plan');
  };
  const planKey = `${vehicle.id}|${edition}|${Object.values(sel).sort().join(',')}`;
  const doneSet = new Set(checked[planKey] || []);
  const toggleDone = (no) => setChecked((c) => {
    const s = new Set(c[planKey] || []);
    s.has(no) ? s.delete(no) : s.add(no);
    return { ...c, [planKey]: [...s] };
  });

  const slotsInTab = Object.entries(cands)
    .filter(([slot]) => ctx.parts.slots[slot]?.tab === tab)
    .filter(([slot]) => !perfOnly || ctx.parts.slots[slot]?.perf)
    .sort((a, b) => ctx.parts.slots[a[0]].stage - ctx.parts.slots[b[0]].stage);
  const q = query.trim().toLowerCase();
  const filterItem = (it, r) => (!q || it.name.toLowerCase().includes(q) || (it.zh || '').includes(query.trim()))
    && (!maxPrice || (it.price ?? 0) <= Number(maxPrice))
    && (!shopFilter || r.shops.includes(shopFilter));
  const vehiclesFiltered = data.vehicles.filter((v) => !search || v.name.toLowerCase().includes(search.toLowerCase()) || v.id.includes(search.toLowerCase()));

  const exportCsv = () => {
    const rows = [['順序', '店家', '位置', '零件', '中文名', '價格', '注意']];
    plan.visits.forEach((v) => v.steps.forEach((s) => rows.push([s.no, v.shop.name, s.slotZh, s.item.name, s.item.zh || '', s.price ?? '', s.afterNote || s.beforeNote || ''])));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = `${vehicle.id}-改裝清單.csv`;
    a.click();
  };

  return (
    <div className="page">
      <header>
        <h1>GTA VI 跨店改裝規劃器</h1>
        <div className="controls">
          <label>搜尋車輛 <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Elegy、Contender…" /></label>
          <label>車輛
            <select value={vehicle.id} onChange={(e) => { setVehicleId(e.target.value); setPresetInfo(null); }}>
              {vehiclesFiltered.map((v) => <option key={v.id} value={v.id}>{v.name}（{v.cls}）</option>)}
            </select>
          </label>
          <label>版本
            <select value={edition} onChange={(e) => setEdition(e.target.value)}>
              <option value="standard">標準版（12 間店）</option>
              <option value="ultimate">終極版（14 間店）</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={gtaPlus} onChange={(e) => setGtaPlus(e.target.checked)} /> GTA+ 9 折</label>
        </div>
      </header>

      <section className="vehicle">
        <div>
          <h2>{vehicle.name}</h2>
          <div className="muted">{vehicle.cls} · {vehicle.type === 'bike' ? '機車' : '汽車'} · 車型專屬零件 {vehicle.partCount} 件</div>
          {vehicle.ratings && (
            <div className="ratings">
              {[['speed', '速度'], ['accel', '加速'], ['asphalt', '公路操控'], ['offroad', '越野操控'], ['strength', '強度']].map(([k, zh]) => (
                <div key={k} className="rating"><span>{zh}</span><div className="bar"><i style={{ width: `${(vehicle.ratings[k] / 10) * 100}%` }} /></div><b>{vehicle.ratings[k]}</b></div>
              ))}
            </div>
          )}
        </div>
        <div className="spec">
          <label>專門店類別
            <select value={specialty || ''} onChange={(e) => setSpecOverride((o) => ({ ...o, [vehicle.id]: e.target.value || undefined }))}>
              <option value="">（無）</option>
              {Object.entries(SPECIALTIES).map(([k, zh]) => <option key={k} value={k}>{zh}</option>)}
            </select>
          </label>
          <div className="muted small">
            {specOverride[vehicle.id] ? '你手動設定' : vehicle.specialtySource === 'confirmed' ? '已查證' : vehicle.specialtySource === 'guess' ? '依分類與零件風格推測，遊戲內用 WAiNK 掃描可確認' : '查無資料'}
          </div>
        </div>
      </section>

      <section className="presets">
        <span>系統配置：</span>
        {PRESETS.map((p) => <button key={p.id} title={p.desc} onClick={() => runPreset(p)}>{p.zh}</button>)}
        <button className="ghost" onClick={() => { setSelection((s) => ({ ...s, [vehicle.id]: {} })); setPresetInfo(null); }}>清空</button>
        {presetInfo && (
          <div className="preset-info">
            <b>{presetInfo.preset.zh}</b>：{presetInfo.preset.desc}
            {presetInfo.skipped.length > 0 && <div className="muted small">略過：{presetInfo.skipped.map((s) => `${ctx.parts.slots[s.slot]?.zh}（${s.why}）`).join('；')}</div>}
            <div className="muted small">數值方向依社群實測，實際效果因車而異，購買前請看遊戲內預覽。</div>
          </div>
        )}
      </section>

      <main className={`view-${mobileView}`}>
        <section className="browser">
          <nav className="tabs">
            {TABS.filter(([t]) => Object.keys(cands).some((s) => ctx.parts.slots[s]?.tab === t)).map(([t, zh]) => (
              <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{zh}</button>
            ))}
          </nav>
          <div className="filters">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋零件（英文或中文）" />
            <input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="價格上限" />
            <select value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
              <option value="">所有店家</option>
              {ctx.shops.filter((s) => s.accepts === vehicle.type && (edition === 'ultimate' || s.edition === 'standard')).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={perfOnly} onChange={(e) => setPerfOnly(e.target.checked)} /> 只看影響性能</label>
          </div>
          {slotsInTab.length === 0 && <p className="muted">這個分類沒有符合條件的零件。</p>}
          {slotsInTab.map(([slot, list]) => (
            <SlotBlock key={slot} slot={slot} list={list} ctx={ctx} veh={veh} opts={opts} filterItem={filterItem}
              selectedId={sel[slot]} onPick={(id) => setSlot(slot, id)} />
          ))}
        </section>

        <aside>
          <section className="summary">
            <h3>已選 {selectedItems.length} 件 · 合計 {money(plan.total)}{plan.priceUnknown ? `＋${plan.priceUnknown} 件價格因車而異` : ''}</h3>
            <ul>
              {selectedItems.sort((a, b) => ctx.parts.slots[a.slot].stage - ctx.parts.slots[b.slot].stage).map((it) => (
                <li key={it.id}><span className="muted">{ctx.parts.slots[it.slot].zh}</span> {it.zh || it.name} <b>{priceLabel(it)}</b> <button className="x" onClick={() => setSlot(it.slot, null)}>×</button></li>
              ))}
            </ul>
            {plan.warnings.filter((w) => w.level !== 'info').map((w, i) => (
              <div key={i} className={`warn ${w.level}`}>{w.code === 'unlock' ? data.unlocks[w.unlock]?.zh : w.zh}</div>
            ))}
          </section>

          {plan.visits.length === 0 && <section className="plan empty muted">還沒選零件。到「選零件」挑，或按上方的系統配置。</section>}
          {plan.visits.length > 0 && (
            <section className="plan">
              <h3>施工清單：{plan.visits.length} 間店</h3>
              <div className="muted small">已依覆蓋關係排序：套件 → 輪組 → 輪胎輪框 → 性能 → 車身 → 內裝 → 外觀。勾選會存在這台裝置。</div>
              {plan.visits.map((v, vi) => (
                <div key={vi} className="visit">
                  <h4>第 {vi + 1} 站：{v.shop.name} <span className="muted small">{v.shop.specialtyZh}</span></h4>
                  <ol>
                    {v.steps.map((s) => (
                      <li key={s.no} className={doneSet.has(s.no) ? 'done' : ''}>
                        <label>
                          <input type="checkbox" checked={doneSet.has(s.no)} onChange={() => toggleDone(s.no)} />
                          <span className="no">{s.no}</span>
                          <span className="step-body">{s.slotZh}：{s.item.zh || s.item.name} <span className="muted">{s.item.zh ? s.item.name : ''}</span> <b>{priceLabel(s.item)}</b>
                            <span className={`badge ${CONF[s.confidence]?.[1]}`}>{CONF[s.confidence]?.[0]}</span></span>
                        </label>
                        {(s.beforeNote || s.afterNote) && <div className="note">{s.beforeNote || s.afterNote}</div>}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              <div className="row">
                <button onClick={exportCsv}>匯出 CSV</button>
                <button onClick={() => window.print()}>列印</button>
              </div>
              <ul className="muted small">
                {data.overwriteRules.externalWarnings.map((w) => <li key={w.id}>{w.zh}</li>)}
              </ul>
            </section>
          )}
        </aside>
      </main>

      <nav className="mobile-bar">
        <button className={mobileView === 'parts' ? 'on' : ''} onClick={() => { setMobileView('parts'); window.scrollTo(0, 0); }}>選零件</button>
        <button className={mobileView === 'plan' ? 'on' : ''} onClick={() => { setMobileView('plan'); window.scrollTo(0, 0); }}>
          清單 {selectedItems.length} 件 · {money(plan.total)}{plan.visits.length ? ` · ${plan.visits.length} 店` : ''}
        </button>
      </nav>

      <footer className="muted small">
        資料：遊戲版本 {data.meta.sources.leonidapedia.gameBuild}，LeonidaPedia 資料包（{data.meta.sources.leonidapedia.date}）＋ NotHGM 名稱表（MIT）。
        店家對應與性能方向來自社群實測（{[...new Set(Object.values(data.sources).map((s) => s.title.split('：')[0]))].slice(0, 4).join('、')} 等），標示「推測」者未經驗證。
        發現錯誤請到 <a href="https://github.com/MuChi2112/gta6-mod-planner/issues">GitHub 開 issue</a>。
      </footer>
    </div>
  );
}

function SlotBlock({ slot, list, ctx, veh, opts, filterItem, selectedId, onPick }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(30);
  const info = ctx.parts.slots[slot];
  const rows = list.map((it) => ({ it, r: resolveShops(ctx, it, veh, opts) })).filter(({ it, r }) => filterItem(it, r));
  if (!rows.length) return null;
  const selected = rows.find((x) => x.it.id === selectedId);
  const allCount = ctx.shops.filter((s) => s.accepts === veh.type && (opts.edition === 'ultimate' || s.edition === 'standard')).length;
  return (
    <div className="slot">
      <button className="slot-head" onClick={() => setOpen(!open)}>
        <span>{open ? '▾' : '▸'} {info.zh}{info.perf && <em className="perf">性能</em>}</span>
        <span className="muted small">{rows.length} 項{selected ? ` · 已選：${selected.it.zh || selected.it.name}` : ''}</span>
      </button>
      {open && (
        <div className="slot-body">
          {rows.slice(0, limit).map(({ it, r }) => (
            <label key={it.id} className={`opt ${it.id === selectedId ? 'sel' : ''} ${r.shops.length ? '' : 'nobuy'}`}>
              <input type="radio" name={slot} checked={it.id === selectedId} onChange={() => onPick(it.id)} onClick={() => it.id === selectedId && onPick(it.id)} />
              <span className="nm">{it.zh || it.name}{it.zh && <span className="muted"> {it.name}</span>}{it.compat === 'unverified' && <span className="badge low">相容性未驗證</span>}</span>
              <b>{priceLabel(it)}</b>
              <span className="shops">
                {r.shops.length && r.shops.length === allCount ? <span className="chip all">所有{veh.type === 'bike' ? '機車' : '汽車'}改裝店</span>
                  : r.shops.length ? r.shops.map((id) => <span key={id} className="chip">{ctx.shops[ctx.shopIndex[id]].name.replace(/ (Auto|Customs|Automotive|Motorsport|Off-Road|Speedshop|Classic|Care|Auto Shop)$/g, '')}</span>)
                  : <span className="chip off">{r.blockedByEdition.length ? '僅終極版' : '無店家資料'}</span>}
                <span className={`badge ${CONF[r.confidence]?.[1]}`}>{CONF[r.confidence]?.[0]}</span>
              </span>
            </label>
          ))}
          {rows.length > limit && <button className="ghost" onClick={() => setLimit(limit + 60)}>顯示更多（還有 {rows.length - limit} 項）</button>}
        </div>
      )}
    </div>
  );
}
