# GTA VI 跨店改裝規劃器

**網頁版：https://muchi2112.github.io/gta6-mod-planner/** （手機也能用）

GTA VI 的 14 間改裝店各有不同的零件，遊戲地圖標示的「專門店」不一定有你要的東西。這個工具不受店家限制，把一台車所有能裝的零件列出來，幫你算出最少要跑幾間店、每間店依什麼順序改，才不會讓後裝的零件把先裝的蓋掉。

## 功能

- 中文／English 介面切換；車名、零件名稱用遊戲內建的繁中翻譯
- 選車輛（181 台汽車與機車，依超級跑車、跑車、轎跑車、肌肉車、轎車、休旅車、皮卡、越野車、廂型車、機車分組），顯示所有相容零件，不受店家限制
- 依分類、性能、價格、店家、關鍵字篩選
- 自選零件，或一鍵套用系統配置：**最佳越野**、**最佳公路／賽道**、**城市逃亡**、**直線加速**、**甩尾**
- 即時計算總價（可選 GTA+ 9 折）
- 選零件後即時估算改裝後的速度、加速、公路操控、越野操控、強度（依最終實際裝上的零件計算，會考慮覆蓋；估算方法見 `src/stats.js`）
- 檢查同位置互斥、覆蓋關係、需解鎖項目、終極版限定店家
- 計算最少需要前往的店家
- 依店家產生**有順序的施工清單**，可勾選完成（存在瀏覽器），可匯出 CSV 或列印

### 覆蓋順序的例子

越野配置：先在 Wasteland Off-Road 裝 **Extreme Off-Road Lift Kit**，再換 **越野胎**。輪組套件會把輪胎一起換掉，順序反過來的話，輪胎會被洗回套件附的胎。

清單排序規則：完整套件 → 輪組套件 → 輪胎輪框 → 性能件（變速箱最後）→ 車身 → 內裝 → 外觀塗裝。跨店時也會照這個先後決定去店的順序。

## 使用

```bash
npm install
npm run build     # 產出 dist/，可直接放到任何靜態主機
npm run dev       # 建置並在 http://localhost:5173 開啟
npm test          # 用真實資料跑規劃器測試
npm run data      # 重新下載並產生 public/data/*.json
```

推送到 `main` 後，GitHub Actions（`.github/workflows/pages.yml`）會自動測試、打包並部署到 GitHub Pages。

打包用 `esbuild-wasm`，不依賴原生執行檔。

## 資料來源與可信度

| 資料 | 來源 | 可信度 |
|---|---|---|
| 零件名稱（含繁中）、價格、安裝位置 | [LeonidaPedia](https://leonidapedia.wiki/downloads/game-data) 從遊戲檔（1.0.2.1）解出的資料包 | 遊戲原始資料 |
| 車 ↔ 零件 | [NotHGM/gta6-hash-database](https://github.com/NotHGM/gta6-hash-database)（MIT）還原零件內部名稱，前綴即車型 | 遊戲原始資料 |
| 零件 ↔ 店家 | 社群實測整理成規則，每條標示 **實測／回報／推測** | 見 `data/sources.json` |
| 覆蓋關係、預設配置的性能方向 | 社群實測（Leonida Racing 等） | 方向正確，數值因車而異 |

遊戲檔裡沒有「哪間店賣哪個零件」的對應，詳細盤點見 [docs/data-audit.md](docs/data-audit.md)。資料結構與演算法見 [docs/schema.md](docs/schema.md)。

標示「推測」的店家規則還沒經過遊戲內確認。發現錯誤請開 issue，註明車輛、店家、零件名稱，最好附截圖。

## 目錄

```
data/rules/        人工維護的規則（店家、安裝位置、覆蓋、專門店、價格備註）
data/sources.json  規則引用的來源
public/data/       npm run data 產生的資料（vehicles / parts / meta）
scripts/           資料建置、打包、測試
src/               React 介面與規劃邏輯（planner.js、presets.js）
docs/              資料盤點、資料結構
```

## 授權與注意事項

- 本專案與 Rockstar Games、Take-Two 無關
- `public/data/` 衍生自 LeonidaPedia 資料包（遊戲檔解出），該資料包沒有明確授權條款；資料權利屬原作者與 Rockstar Games，若權利人要求會移除
- GTA Boss 的使用條款禁止大量複製資料，本專案沒有擷取其資料，只人工查證單頁用來驗證規則
- 程式碼授權待定
