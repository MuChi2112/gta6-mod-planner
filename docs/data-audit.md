# 資料盤點（2026-12-12）

目標：確認三個關係能不能從現有資料建立。

| 關係 | 結論 | 來源 |
|---|---|---|
| 哪台車能裝哪些零件 | **部分可以**。車型專屬零件 3,821 件可直接從遊戲檔綁定到車型；性能件、輪胎、輪組、烤漆等通用零件不分車型；未綁定車型的通用車身件（側裙、風刀等）相容性不明，暫不列出 | LeonidaPedia `vehicle_mods.jsonl` ＋ NotHGM 名稱表 |
| 哪間店能裝指定零件 | **遊戲檔解不出來**。LeonidaPedia README 明說商店實例的 key 對不上店名；只能靠社群實測整理成規則（`data/rules/shop-rules.json`），每條標示信心等級 | Leonida Racing、NiaMeowDB、GTA Boss 單頁、IGGM 等 |
| 安裝後是否覆蓋其他零件 | **遊戲檔沒有**。同一 category（安裝位置）互斥可直接從資料得到；跨位置覆蓋（套件→輪組→輪胎）依社群實測整理在 `data/rules/overwrite-rules.json` | Leonida Racing、GTA Boss 指南、GTA6 Pocket |

## 1. LeonidaPedia 車輛資料包

- 檔案：`vehicles-af50256f60.zip`（12,960,185 bytes，SHA-256 `af50256f6093f991…`），遊戲版本 1.0.2.1，2026-12-04 建置
- `vehicle_mods.jsonl` 14,401 筆：item 雜湊、英文名、13 國語言名稱（含繁中）、價格、`category`（安裝位置雜湊）、`model`（零件模型雜湊）
- **沒有車型欄位**：`model` 是零件自己的模型雜湊，不是車
- `category` 只有雜湊（149 種），本專案依每類的零件內容手動命名（`data/rules/slots.json`）
- 價格有佔位值：全部 Full Kit 都是 $25，部分零件有多個版本價格
- 授權：README 只寫「粉絲專案，與 Rockstar 無關」，**沒有明確授權條款**

商店資料包（`shops-b8ec78b6ce.zip`）：改裝店選單只有 2 套共用選單（`Mod Shop Modifications`），共 3 個實例，無法對應到 14 間實體店。

LeonidaPedia 網站上的「Mods for <車>」是用零件模型檔名比對車型得到的，只涵蓋車型專屬車身件（例如 Contender 35 件），不含店家與性能。

## 2. NotHGM/gta6-hash-database（MIT）

- 2026-12-07 更新加入 6,445 個改裝名稱：`vehiclemod_<零件>` 與 `slotid_vmod_<車型>_base_<位置>`，每個都用 joaat 雜湊對遊戲 item catalog 驗證過
- 零件名稱格式 `<車型>_<部位>_<風格>_<編號>`，例如 `contender_bumf_offr_04` = Contender 前保桿、越野風格
- 用這份表把 LeonidaPedia 的 item 雜湊還原成內部名稱，前綴就是車型 → 得到「車 ↔ 零件」
- 結果：5,286 筆 item 能命名；其中 4,326 筆可綁定車型（本專案排除不可購買項後為 3,821 筆）

風格後綴（`offr`、`mu`、`histr`、`lr`、`retro`…）**不能**可靠推出店家：用 GTA Boss 的 Contender 頁面比對，同樣是 `offr` 的貨斗防滾架，有的所有店都賣，有的只在越野店。

## 3. 其他來源

| 來源 | 內容 | 可否使用 |
|---|---|---|
| GTA Boss 車輛頁 | 每台車每個位置的零件、價格、販售店家、估算性能變化，最完整 | **不可大量擷取**：使用條款禁止「copy the site's data in bulk」。本專案只人工查證單頁（Contender）用來驗證規則 |
| Wikily | 164 台車的零件選項與價格 | 未見授權條款，未使用 |
| DurtyFree/gta-vi-data-dumps | 327 個車型的遊戲參數 | 無授權檔，未使用 |
| Leonida Bay open data | 車輛參考表 CSV | CC BY 4.0，目前不需要 |

## 4. 仍待補齊

1. **店家對應**：最需要補的部分，尤其車型專屬車身件。標示「推測」的規則需要遊戲內實際確認
2. **車輛專門店類別**：遊戲資料沒有公開欄位，少數車型依攻略查證，其餘依分類與零件風格推測，介面可手動修改
3. **套件內容與價格**：Full Kit 價格因車而異，目前只給區間
4. **性能數值**：遊戲檔沒有逐件數值，預設配置用社群實測的「方向」排名，不是精確計算
5. **車型專屬的輪組限制**：例如 Drift Setup 只有部分車型能裝，目前只做提示
6. **授權**：公開前需要確認 LeonidaPedia 衍生資料能否再散布
