import React, { useEffect, useMemo, useState } from 'react';
import { loadAll } from './data.js';
import { candidatesFor, resolveShops, planBuild } from './planner.js';
import { PRESETS, applyPreset } from './presets.js';
import { estimateStats, STAT_KEYS } from './stats.js';
import { UI, SPECIALTIES } from './i18n.js';

const TAB_ORDER = ['pro', 'performance', 'wheels', 'bodywork', 'bike', 'interior', 'cosmetics'];
const CONF_CLS = { tested: 'ok', reported: 'mid', inferred: 'low', unknown: 'low' };
const money = (n) => (n == null ? '—' : `$${n.toLocaleString('en-US')}`);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const shortShop = (name) => name.replace(/ (Auto Care|Classic|Speedshop|Auto Customs|Automotive|Customs|Motorsport|Off-Road|Auto Shop|Motorcycle Workshop)$/g, '').replace(/^One-Eyed /, '');

export default function App() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [lang, setLang] = useState(() => store.get('lang', 'zh'));
  const [vehicleId, setVehicleId] = useState(() => store.get('vehicle', 'contender'));
  const [clsFilter, setClsFilter] = useState('');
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
  useEffect(() => store.set('lang', lang), [lang]);
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; document.title = UI[lang].title; }, [lang]);
  useEffect(() => store.set('vehicle', vehicleId), [vehicleId]);
  useEffect(() => store.set('edition', edition), [edition]);
  useEffect(() => store.set('gtaPlus', gtaPlus), [gtaPlus]);
  useEffect(() => store.set('specOverride', specOverride), [specOverride]);
  useEffect(() => store.set('selection', selection), [selection]);
  useEffect(() => store.set('checked', checked), [checked]);

  const t = UI[lang];
  const colon = lang === 'zh' ? '：' : ': ';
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
  const stats = useMemo(() => (vehicle && plan ? estimateStats(vehicle, plan.ordered) : null), [vehicle, plan]);

  if (err) return <div className="page"><p className="error">{t.loadFail}{err}</p></div>;
  if (!data || !vehicle) return <div className="page"><p>{t.loading}</p></div>;

  const { ctx, classes } = data;
  const veh = { ...vehicle, specialty };
  const vName = (v) => (lang === 'zh' ? v.zh || v.name : v.name);
  const pName = (it) => (lang === 'zh' ? it.zh || it.name : it.name);
  const slotName = (slot) => ctx.parts.slots[slot]?.[lang] || slot;
  const clsName = (c) => classes[c]?.[lang] || c;
  const priceLabel = (it) => {
    if (it.priceVaries && it.priceRange) return t.priceVariesLabel(money(it.priceRange[0]), money(it.priceRange[1]));
    if (it.price === 25) return t.pricePlaceholder;
    return money(it.price);
  };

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

  // 車輛清單：依類別分組
  const q2 = search.trim().toLowerCase();
  const matchText = (v) => [v.name, v.zh, v.id, v.cat?.en, v.cat?.zh].filter(Boolean).join(' ').toLowerCase();
  const vehiclesShown = data.vehicles.filter((v) => (!clsFilter || v.cls === clsFilter) && (!q2 || matchText(v).includes(q2)));
  const nameHit = (u) => [u.name, u.zh].filter(Boolean).join(' ').toLowerCase().includes(q2);
  const unmodHits = q2 ? data.unmoddable.filter((u) => matchText(u).includes(q2) || (u.base && [u.base.name, u.base.zh].join(' ').toLowerCase().includes(q2)))
    .sort((a, b) => nameHit(b) - nameHit(a)) : [];
  const catName = (c) => (c ? (lang === 'zh' ? c.zh || c.en : c.en) : '');
  const optLabel = (v) => (v.cat ? `${vName(v)} · ${catName(v.cat)}` : vName(v));
  const groups = Object.entries(vehiclesShown.reduce((g, v) => ((g[v.cls] ||= []).push(v), g), {}))
    .sort((a, b) => (classes[a[0]]?.order ?? 99) - (classes[b[0]]?.order ?? 99));
  groups.forEach(([, list]) => list.sort((a, b) => vName(a).localeCompare(vName(b), lang === 'zh' ? 'zh-Hant' : 'en')));
  const allClasses = Object.keys(classes).filter((c) => data.vehicles.some((v) => v.cls === c)).sort((a, b) => classes[a].order - classes[b].order);
  const pickVehicle = (id) => { setVehicleId(id); setPresetInfo(null); };

  // 換車後原分頁可能不存在（例如機車部件），改用第一個可用分頁
  const tabsAvail = TAB_ORDER.filter((tb) => Object.keys(cands).some((s) => ctx.parts.slots[s]?.tab === tb));
  const curTab = tabsAvail.includes(tab) ? tab : (tabsAvail.includes('performance') ? 'performance' : tabsAvail[0]);
  const slotsInTab = Object.entries(cands)
    .filter(([slot]) => ctx.parts.slots[slot]?.tab === curTab)
    .filter(([slot]) => !perfOnly || ctx.parts.slots[slot]?.perf)
    .sort((a, b) => ctx.parts.slots[a[0]].stage - ctx.parts.slots[b[0]].stage);
  const q = query.trim().toLowerCase();
  const filterItem = (it, r) => (!q || it.name.toLowerCase().includes(q) || (it.zh || '').includes(query.trim()))
    && (!maxPrice || (it.price ?? 0) <= Number(maxPrice))
    && (!shopFilter || r.shops.includes(shopFilter));

  const warnText = (w) => {
    if (w.code === 'unlock') return data.unlocks[w.unlock]?.[lang];
    if (w.code === 'same-slot') return t.wSameSlot(slotName(w.slot), w.items.length);
    if (w.code === 'no-shop') return t.wNoShop(pName(w.items[0]));
    if (w.code === 'ultimate-only') return t.wUltimate(pName(w.items[0]));
    return null;
  };
  const warnings = [...new Map(plan.warnings.filter((w) => w.level !== 'info').map((w) => [warnText(w), w])).entries()];

  const exportCsv = () => {
    const rows = [t.csv];
    plan.visits.forEach((v) => v.steps.forEach((s) => rows.push([s.no, v.shop.name, slotName(s.item.slot), pName(s.item), lang === 'zh' ? s.item.name : (s.item.zh || ''), s.price ?? '',
      s.overwrites.length ? t.noteBefore(s.overwrites.map(pName)) : s.overwrittenBy.length ? t.noteAfter(s.overwrittenBy.map(pName)) : ''])));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = `${vehicle.id}-${t.csvFile}.csv`;
    a.click();
  };

  return (
    <div className="page">
      <header>
        <div className="titlebar">
          <h1>{t.title}</h1>
          <button className="lang" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{t.lang}</button>
        </div>
        <div className="controls">
          <label>{t.searchVehicle} <input value={search} onChange={(e) => {
            const val = e.target.value; setSearch(val);
            const qq = val.trim().toLowerCase();
            if (!qq) return;
            const first = data.vehicles.find((v) => (!clsFilter || v.cls === clsFilter) && matchText(v).includes(qq));
            if (first && !matchText(vehicle).includes(qq)) pickVehicle(first.id);
          }} placeholder={t.searchVehiclePh} /></label>
          <label>{t.cls}
            <select value={clsFilter} onChange={(e) => {
              const c = e.target.value; setClsFilter(c);
              if (c && vehicle.cls !== c) {
                const first = data.vehicles.filter((v) => v.cls === c && (!q2 || matchText(v).includes(q2)))
                  .sort((a, b) => vName(a).localeCompare(vName(b), lang === 'zh' ? 'zh-Hant' : 'en'))[0];
                if (first) pickVehicle(first.id);
              }
            }}>
              <option value="">{t.allClasses}</option>
              {allClasses.map((c) => <option key={c} value={c}>{clsName(c)}</option>)}
            </select>
          </label>
          <label>{t.vehicle}
            <select value={vehicle.id} onChange={(e) => pickVehicle(e.target.value)}>
              {!vehiclesShown.some((v) => v.id === vehicle.id) && <option value={vehicle.id}>{optLabel(vehicle)}</option>}
              {groups.map(([c, list]) => (
                <optgroup key={c} label={lang === 'zh' ? `${clsName(c)}（${list.length}）` : `${clsName(c)} (${list.length})`}>
                  {list.map((v) => <option key={v.id} value={v.id}>{optLabel(v)}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label>{t.edition}
            <select value={edition} onChange={(e) => setEdition(e.target.value)}>
              <option value="standard">{t.standard}</option>
              <option value="ultimate">{t.ultimate}</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={gtaPlus} onChange={(e) => setGtaPlus(e.target.checked)} /> {t.gtaPlus}</label>
        </div>
        {q2 && (vehiclesShown.length === 0 || unmodHits.length > 0) && (
          <div className="search-note">
            {vehiclesShown.length === 0 && <div>{t.noMatch}</div>}
            {unmodHits.slice(0, 3).map((u, i) => {
              const nm = lang === 'zh' ? u.zh || u.name : u.name;
              if (u.why === 'base-not-moddable') return <div key={i}>{u.base ? t.unmoddableBase(nm, lang === 'zh' ? u.base.zh || u.base.name : u.base.name, catName(u.base.cat)) : t.unmoddableUnknown(nm)}</div>;
              return <div key={i}>{t.unmoddable(nm, catName(u.cat))}</div>;
            })}
            {unmodHits.length > 3 && <div>{t.moreUnmoddable(unmodHits.length - 3)}</div>}
          </div>
        )}
      </header>

      <section className="vehicle">
        <div>
          <h2>{vName(vehicle)}{lang === 'zh' && vehicle.zh && <span className="muted sub"> {vehicle.name}</span>}</h2>
          <div className="muted">{vehicle.cat ? `${clsName(vehicle.cls)} · ${catName(vehicle.cat)}` : clsName(vehicle.cls)} · {vehicle.type === 'bike' ? t.bike : t.car}{vehicle.electric ? ` · ${t.electric}` : ''} · {t.vehicleParts(vehicle.partCount)}</div>
          {vehicle.base && <div className="warn warn">{t.standoutNote(vName(data.vehicles.find((x) => x.id === vehicle.base) || { name: vehicle.base }))}</div>}
          {stats && (
            <>
              <div className="ratings">
                {STAT_KEYS.map((k, i) => {
                  const d = stats.delta[i];
                  return (
                    <div key={k} className="rating">
                      <span>{t.stats[k]}</span>
                      <div className="bar">
                        <i className="after" style={{ width: `${(stats.after[i] / 10) * 100}%` }} />
                        <i className="base" style={{ width: `${(Math.min(stats.base[i], stats.after[i]) / 10) * 100}%` }} />
                        {d < 0 && <i className="loss" style={{ left: `${(stats.after[i] / 10) * 100}%`, width: `${(-d / 10) * 100}%` }} />}
                      </div>
                      <b>{stats.after[i]}</b>
                      <em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d > 0 ? `+${d}` : d < 0 ? d : ''}</em>
                    </div>
                  );
                })}
              </div>
              {selectedItems.length > 0 && <div className="muted small">{t.statsAfter} · {t.statsHint}{stats.nitrous ? ` · ${t.nitrousNote}` : ''}</div>}
            </>
          )}
        </div>
        <div className="spec">
          <label>{t.specialty}
            <select value={specialty || ''} onChange={(e) => setSpecOverride((o) => ({ ...o, [vehicle.id]: e.target.value || undefined }))}>
              <option value="">{t.none}</option>
              {Object.entries(SPECIALTIES).map(([k, n]) => <option key={k} value={k}>{lang === 'zh' ? n[0] : n[1]}</option>)}
            </select>
          </label>
          <div className="muted small">
            {specOverride[vehicle.id] ? t.specManual : vehicle.specialtySource === 'confirmed' ? t.specConfirmed : vehicle.specialtySource === 'guess' ? t.specGuess : t.specUnknown}
          </div>
        </div>
      </section>

      <section className="presets">
        <span>{t.presets}</span>
        {PRESETS.map((p) => <button key={p.id} title={lang === 'zh' ? p.desc : p.descEn} onClick={() => runPreset(p)}>{lang === 'zh' ? p.zh : p.en}</button>)}
        <button className="ghost" onClick={() => { setSelection((s) => ({ ...s, [vehicle.id]: {} })); setPresetInfo(null); }}>{t.clear}</button>
        {presetInfo && (
          <div className="preset-info">
            <b>{lang === 'zh' ? presetInfo.preset.zh : presetInfo.preset.en}</b>{colon}{lang === 'zh' ? presetInfo.preset.desc : presetInfo.preset.descEn}
            {presetInfo.skipped.length > 0 && (
              <div className="muted small">{t.skipped}{presetInfo.skipped.map((s) => (lang === 'zh' ? `${slotName(s.slot)}（${s.why === 'kit-tires' ? t.skipKitTires(pName(s.kit)) : t.skipNone}）` : `${slotName(s.slot)} (${s.why === 'kit-tires' ? t.skipKitTires(pName(s.kit)) : t.skipNone})`)).join(lang === 'zh' ? '；' : '; ')}</div>
            )}
            <div className="muted small">{t.presetHint}</div>
          </div>
        )}
      </section>

      <main className={`view-${mobileView}`}>
        <section className="browser">
          <nav className="tabs">
            {tabsAvail.map((tb) => (
              <button key={tb} className={tb === curTab ? 'on' : ''} onClick={() => setTab(tb)}>{t.tabs[tb]}</button>
            ))}
          </nav>
          <div className="filters">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchParts} />
            <input type="number" inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder={t.maxPrice} />
            <select value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
              <option value="">{t.allShops}</option>
              {ctx.shops.filter((s) => s.accepts === vehicle.type && (edition === 'ultimate' || s.edition === 'standard')).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={perfOnly} onChange={(e) => setPerfOnly(e.target.checked)} /> {t.perfOnly}</label>
          </div>
          {slotsInTab.length === 0 && <p className="muted">{t.emptyTab}</p>}
          {slotsInTab.map(([slot, list]) => (
            <SlotBlock key={`${vehicle.id}-${slot}`} slot={slot} list={list} ctx={ctx} veh={veh} opts={opts} filterItem={filterItem}
              selectedId={sel[slot]} onPick={(id) => setSlot(slot, id)} t={t} lang={lang} pName={pName} slotName={slotName} priceLabel={priceLabel} />
          ))}
        </section>

        <aside>
          <section className="summary">
            <h3>{t.selectedTitle(selectedItems.length, money(plan.total))}{plan.priceUnknown ? t.priceVaries(plan.priceUnknown) : ''}</h3>
            <ul>
              {[...selectedItems].sort((a, b) => ctx.parts.slots[a.slot].stage - ctx.parts.slots[b.slot].stage).map((it) => (
                <li key={it.id}><span className="muted">{slotName(it.slot)}</span> {pName(it)} <b>{priceLabel(it)}</b> <button className="x" aria-label="remove" onClick={() => setSlot(it.slot, null)}>×</button></li>
              ))}
            </ul>
            {warnings.map(([text, w], i) => text && <div key={i} className={`warn ${w.level}`}>{text}</div>)}
          </section>

          {plan.visits.length === 0 && <section className="plan empty muted">{t.emptyPlan}</section>}
          {plan.visits.length > 0 && (
            <section className="plan">
              <h3>{t.planTitle(plan.visits.length)}</h3>
              <div className="muted small">{t.planDesc}</div>
              {plan.visits.map((v, vi) => (
                <div key={vi} className="visit">
                  <h4>{t.stop(vi + 1, v.shop.name)} <span className="muted small">{SPECIALTIES[v.shop.specialty]?.[lang === 'zh' ? 0 : 1] || (lang === 'zh' ? v.shop.specialtyZh : '')}</span></h4>
                  <ol>
                    {v.steps.map((s) => (
                      <li key={s.no} className={doneSet.has(s.no) ? 'done' : ''}>
                        <label>
                          <input type="checkbox" checked={doneSet.has(s.no)} onChange={() => toggleDone(s.no)} />
                          <span className="no">{s.no}</span>
                          <span className="step-body">{slotName(s.item.slot)}{colon}{pName(s.item)} {lang === 'zh' && s.item.zh && <span className="muted">{s.item.name}</span>} <b>{priceLabel(s.item)}</b>
                            <span className={`badge ${CONF_CLS[s.confidence]}`}>{t.conf[s.confidence]}</span></span>
                        </label>
                        {(s.overwrites.length > 0 || s.overwrittenBy.length > 0) && (
                          <div className="note">{s.overwrites.length ? t.noteBefore(s.overwrites.map(pName)) : t.noteAfter(s.overwrittenBy.map(pName))}</div>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              <div className="row">
                <button onClick={exportCsv}>{t.exportCsv}</button>
                <button onClick={() => window.print()}>{t.print}</button>
              </div>
              <ul className="muted small">
                {data.overwriteRules.externalWarnings.map((w) => <li key={w.id}>{w[lang] || w.zh}</li>)}
              </ul>
            </section>
          )}
        </aside>
      </main>

      <nav className="mobile-bar">
        <button className={mobileView === 'parts' ? 'on' : ''} onClick={() => { setMobileView('parts'); window.scrollTo(0, 0); }}>{t.mParts}</button>
        <button className={mobileView === 'plan' ? 'on' : ''} onClick={() => { setMobileView('plan'); window.scrollTo(0, 0); }}>
          {t.mPlan(selectedItems.length, money(plan.total), plan.visits.length)}
        </button>
      </nav>

      <footer className="muted small">
        {t.footer(data.meta.sources.leonidapedia.gameBuild, data.meta.sources.leonidapedia.date)}{' '}
        <a href="https://github.com/MuChi2112/gta6-mod-planner/issues">{t.issue}</a>
      </footer>
    </div>
  );
}

function SlotBlock({ slot, list, ctx, veh, opts, filterItem, selectedId, onPick, t, lang, pName, slotName, priceLabel }) {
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
        <span>{open ? '▾' : '▸'} {slotName(slot)}{info.perf && <em className="perf">{t.perf}</em>}</span>
        <span className="muted small">{t.items(rows.length)}{selected ? ` · ${t.selectedLabel}${pName(selected.it)}` : ''}</span>
      </button>
      {open && (
        <div className="slot-body">
          {rows.slice(0, limit).map(({ it, r }) => (
            <label key={it.id} className={`opt ${it.id === selectedId ? 'sel' : ''} ${r.shops.length ? '' : 'nobuy'}`}>
              <input type="radio" name={slot} checked={it.id === selectedId} onChange={() => onPick(it.id)} onClick={() => it.id === selectedId && onPick(it.id)} />
              <span className="nm">{pName(it)}{lang === 'zh' && it.zh && <span className="muted"> {it.name}</span>}{it.compat === 'unverified' && <span className="badge low">{t.compatUnverified}</span>}</span>
              <b>{priceLabel(it)}</b>
              <span className="shops">
                {r.shops.length && r.shops.length === allCount ? <span className="chip all">{veh.type === 'bike' ? t.allBikeShops : t.allCarShops}</span>
                  : r.shops.length ? r.shops.map((id) => <span key={id} className="chip">{shortShop(ctx.shops[ctx.shopIndex[id]].name)}</span>)
                    : <span className="chip off">{r.blockedByEdition.length ? t.ultimateOnly : t.noShopData}</span>}
                <span className={`badge ${CONF_CLS[r.confidence]}`}>{t.conf[r.confidence]}</span>
              </span>
            </label>
          ))}
          {rows.length > limit && <button className="ghost" onClick={() => setLimit(limit + 60)}>{t.showMore(rows.length - limit)}</button>}
        </div>
      )}
    </div>
  );
}
