// 載入資料：public/data 由 scripts/build-data.mjs 產生；規則檔直接打包
import shopsDef from '../data/rules/shops.json';
import shopRules from '../data/rules/shop-rules.json';
import overwriteRules from '../data/rules/overwrite-rules.json';
import specialistRules from '../data/rules/specialist-rules.json';
import unlocks from '../data/rules/unlocks.json';
import classesDef from '../data/rules/classes.json';
import sources from '../data/sources.json';
import { createContext } from './planner.js';

export async function loadAll() {
  const base = './';
  const [parts, vehicles, meta, unmoddable] = await Promise.all(
    ['parts', 'vehicles', 'meta', 'unmoddable'].map((n) => fetch(`${base}data/${n}.json`, { cache: 'no-cache' }).then((r) => r.json())),
  );
  const ctx = createContext({ parts, shopsDef, shopRules, overwriteRules, specialistRules });
  return { ctx, vehicles, meta, unmoddable, unlocks, sources, overwriteRules, classes: classesDef.classes };
}
