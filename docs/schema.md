# 資料結構

第一版不需要後端：預處理 JSON ＋ React ＋ LocalStorage。

```mermaid
erDiagram
  VEHICLE ||--o{ PART : "車型專屬（part.veh）"
  SLOT ||--o{ PART : "安裝位置（part.slot）"
  SHOP ||--o{ SHOP_RULE : "規則產生"
  SHOP_RULE }o--o{ PART : "依 slot／名稱／風格比對"
  SLOT ||--o{ OVERWRITE_RULE : "覆蓋者"
  OVERWRITE_RULE }o--o{ SLOT : "被覆蓋"
  VEHICLE }o--|| SPECIALTY : "專門店類別"
  SPECIALTY ||--o{ SHOP : "專門店"
```

## 產出檔（`public/data/`，由 `npm run data` 產生）

### vehicles.json
| 欄位 | 說明 |
|---|---|
| `id` | 車型（遊戲 model 名稱，例如 `contender`） |
| `name` | 英文名稱 |
| `zh` | 繁中名稱（遊戲文字包，label 的 joaat 雜湊對應） |
| `type` | `car`／`bike` |
| `cls` | 遊戲選單分類（Pickups、Muscle Cars…） |
| `ratings` | 選單 0–10 評分：speed、accel、asphalt、offroad、strength |
| `specialty` | 專門店類別（retro、muscle、tuner、luxury、offroad…） |
| `specialtySource` | `confirmed`（已查證）／`guess`（推測） |
| `partCount` | 車型專屬零件數 |

### parts.json
`slots`：安裝位置 → `{ zh, tab, stage, perf }`。同一 slot 只能裝一件；`stage` 是施工順序。

`items`：
| 欄位 | 說明 |
|---|---|
| `id` | 遊戲 item 雜湊（小寫 hex） |
| `slot` | 安裝位置 key |
| `name`／`zh` | 英文／繁中名稱（遊戲文字） |
| `price` | 遊戲目錄價格；`null` 表示因車而異 |
| `priceRange` | 價格區間（多版本或套件） |
| `style` | 風格後綴（offr、mu、histr、lr、retro…） |
| `veh` | 綁定車型；`null` 為通用零件 |
| `part` | 內部零件名稱（NotHGM 還原） |

## 規則檔（`data/rules/`，人工維護）

| 檔案 | 內容 |
|---|---|
| `shops.json` | 14 間店：專長、汽車／機車、版本限制 |
| `slots.json` | category 雜湊 → 安裝位置、中文名、分頁、施工順序 |
| `shop-rules.json` | 零件 → 店家規則（第一條符合者生效），附信心等級與來源 |
| `overwrite-rules.json` | 覆蓋關係與外部警告（Pay 'n' Spray 等） |
| `specialist-rules.json` | 專門店類別推測規則與已查證清單 |
| `price-notes.json` | 實測固定價格、套件價格區間 |
| `unlocks.json` | 解鎖條件說明（中英） |
| `classes.json` | 車輛類別的中英名稱與排序 |

## 性能估算（`src/stats.js`）

遊戲檔沒有逐件數值。依施工順序算出「最後實際裝上」的狀態（套件展開成引擎／增壓／變速箱／輪組；輪組帶的輪胎會被之後換的輪胎取代），再用零件類型的估算表加總：

- 性能件：公開實測例子（Engine Stage 1 約 +0.3 速度等），多件疊加會遞減
- 輪胎、輪組：依 Leonida Racing 實測表的相對排名換算；原廠胎依車種假設（皮卡、越野車為全地形胎）
- 強度：越野保桿 +0.9、防撞桿 +0.5、貨斗防滾架 +1.2、防滾籠 +0.6

## 規劃演算法（`src/planner.js`）

1. `resolveShops`：依規則算出每個零件可買的店（套用版本、車種、專門店）
2. 覆蓋關係建成先後順序圖，拓撲排序（同層依 `stage`）
3. 最少店家：14 間店 → 2^14 = 16,384 個子集合，依大小枚舉，找出能覆蓋所有零件的最小集合
4. 對該集合的每種造訪順序，檢查能否讓「覆蓋者」都在「被覆蓋者」之前（輪組在輪胎之前）；找到第一個可行順序即為解
5. 若最小集合都排不出可行順序，退回逐件排序（允許重複造訪同一間店）
