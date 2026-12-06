# 《數學×活魚大作戰》石門夜市撈金魚 3D 數學對戰遊戲 — 實作計畫

> **For agentic workers:** 依序完成以下任務，每個核心邏輯模組（去識別化、數學題庫、計分與診斷引擎）均採用 TDD（紅→綠→重構），並在每次提交與上線前執行完整驗證。

**Goal:** 打造結合 OpenAI ImageGen（`gpt-image-2.6-sunburst`）夜市美術與角色三視圖、本機 Blender 5.3 自動產製 `.glb` 3D 模型、Three.js 60fps 魚池對戰引擎（單人 AI ＋ 同機雙人）、全齡自訂數學題庫、去識別化 Firebase/本機排行榜與完整石門國小頁尾的 3D 教育遊戲，並部署至 GitHub Pages。

**Architecture:** Vite + React 19 + TypeScript 負責大廳、選角、3D 角色旋轉展台、數學自訂面板、HUD、賽後診斷卡與完整頁尾；Three.js 獨立引擎（`src/game/FishPondEngine.ts`）載入 Blender 匯出的 `.glb` 模型並以 60fps 渲染水波、魚群、紙網與水花粒子；所有公開人名在寫入與顯示雙層皆套用冪等 `maskName()` 去識別化。

**Tech Stack:** Vite 6, React 19, TypeScript, Three.js (`GLTFLoader`), Vitest, Blender 5.3 CLI (`bpy`), OpenAI Image API (`gpt-image-2.6-sunburst`), Firebase Firestore (`firebase` v11), GitHub Actions + GitHub Pages.

---

### Task 1: 專案骨架初始化（Vite + React + TS + Three.js + Vitest）
- 建立 `package.json`、`vite.config.ts`（`base: './'`）、`tsconfig.json`、`vitest.config.ts`、`index.html`、`.env.example`。
- 安裝依賴：`react`, `react-dom`, `three`, `firebase`, `lucide-react` 與 devDeps `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `@types/three`, `vitest`。
- 複製並去白底處理石門國小校徽至 `public/assets/smes-logo.png`（若本機 D 槽存在正本則直接去白底合成，否則備援 SVG 校徽圖示）。

### Task 2: AI 美術資產管線（OpenAI `gpt-image-2.6-sunburst`）
- 撰寫 `scripts/generate_ai_assets.mjs`，使用環境變數 `OPENAI_API_KEY` 呼叫 `gpt-image-2.6-sunburst` 生成並壓縮以下美術資源至 `public/assets/`：
  1. `nightmarket-bg.jpg`（1536×1024 無文字石門夜市撈金魚攤主視覺）
  2. `char_fish_captain_sheet.jpg`（小鱻魚隊長 正/側/背三視圖設定稿）
  3. `char_grandpa_sheet.jpg`（夜市阿公 正/側/背三視圖設定稿）
  4. `char_math_fox_sheet.jpg`（神算小狐 正/側/背三視圖設定稿）
  5. `char_robo_cat_sheet.jpg`（AI 招財機甲貓 正/側/背三視圖設定稿）
  6. `items_showcase.jpg`（四大道具圖示拼盤：修補紙網、冰凍時鐘、石門黃金活魚、狂熱連擊）
- 視覺親眼檢查每張生成圖（確認風格協調、無怪字亂碼）。

### Task 3: 本機 Blender 5.3 CLI 自動 3D 建模管線（`.glb` 匯出）
- 撰寫 `scripts/build_blender_assets.py` 呼叫本機 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe --background --python scripts/build_blender_assets.py`。
- 自動建置並匯出 10 支精緻 Q 版低面數 PBR `.glb` 模型到 `public/models/`：
  - 4 位角色：`char_fish_captain.glb`、`char_grandpa.glb`、`char_math_fox.glb`、`char_robo_cat.glb`
  - 4 種魚類：`fish_ryukin.glb`、`fish_ranchu.glb`、`fish_golden_shimen.glb`、`fish_item.glb`
  - 場景與道具：`poi_net.glb`（撈魚紙網）、`lantern_stall.glb`（石門夜市紅燈籠木牌樓）
- 驗證所有 10 個 `.glb` 檔案大小正常且可被 Three.js 載入。

### Task 4: 核心模組 TDD（姓名去識別化、數學題庫、角色資料、計分與診斷引擎）
- `src/utils/maskName.ts` + `src/utils/maskName.test.ts`（涵蓋學號班級姓名、2/3/4+字中文、英文名、冪等性測試）
- `src/engine/mathGenerator.ts` + `src/engine/mathGenerator.test.ts`（涵蓋低中高年級預設、加減乘除、指定乘法表、方框/x 簡易方程、零負數、100% 整除、不重複誘答數字測試）
- `src/engine/scoring.ts` + `src/engine/scoring.test.ts`（涵蓋連擊倍率、角色被動加成、石門黃金活魚雙倍、耐力破損冷卻、弱點題型統計與推薦）
- `src/data/characters.ts`（4 位角色唯一真實來源，單人/AI/雙人 P1 & P2 共用）
- 執行 `npx vitest run` 確認 100% 通過。

### Task 5: Three.js 3D 引擎與 Web Audio 音效系統
- `src/audio/soundEngine.ts`：免外連 Web Audio 夜市音效合成器（水花、叮咚、連擊升調、破網、換網、道具、最後 10 秒鼓聲、結算號角）。
- `src/game/CharacterPreview3D.ts`：大廳 3D 角色展示台（載入對應 Blender `.glb`，自動旋轉＋滑鼠拖曳旋轉）。
- `src/game/FishPondEngine.ts`：主遊戲 3D 魚池引擎：
  - 載入 Blender `.glb` 魚類、紙網、角色偶與夜市紅燈籠木架，建立動態波紋水池與燈光。
  - 每條魚掛載高對比浮空數字牌（Sprite）與擺尾游動動畫；黃金活魚附發光旋轉光環；道具魚附磁吸吸附與特效。
  - 支援單人滑鼠／觸控點魚／鍵盤，以及雙人同機即時搶魚（P1 WASD+Space、P2 方向鍵+Enter、平板雙側觸控搖桿＋撈網鍵）。
  - AI 對手具備新手／進階／大師三檔思考與移動邏輯。
  - 實作 100% 硬暫停凍結與全空值防護。

### Task 6: UI 介面、排行榜服務（Firebase + 本機降級）與完整石門國小頁尾
- `src/services/leaderboard.ts`：具名 Firebase App `'math-fish'`，讀寫前雙重 `maskName()` 去識別化；無設定或離線自動降級 `localStorage`。
- `src/components/Lobby.tsx`：石門夜市 AI 背景大廳、模式切換、P1/P2 雙獨立選角（含 3D 預覽＋「檢視 AI 角色三視圖」圖鑑彈窗）、數學自訂設定、道具圖鑑、排行榜預覽。
- `src/components/BattleHUD.tsx`：滿版 3D 遊戲介面、頂部算式燈籠招牌、雙人狀態欄（耐力格、分數、連擊、角色被動提示）、觸控雙人按鈕、硬暫停選單。
- `src/components/ResultModal.tsx`：勝負頒獎台、賽後學習弱點診斷卡、一鍵「專攻弱點再來一局」、成績登入石門夜市英雄榜（自動顯示遮罩預覽）。
- `src/components/SiteFooter.tsx`：依 `akai-author-footer` 設計完整石門國小頁尾（品牌區＋三特色＋快速連結＋`Made with ❤️ by 阿凱老師` 連到 `https://cagoooo.github.io/Akai/` ＋「桃園市龍潭區石門國民小學」＋`v1.0.0`）。

### Task 7: 雲端 Firebase 專案建立、GitHub Pages 部署與端對端實機驗收
- 執行 `npx vitest run`、`npm run build`、grep 掃描確認無敏感金鑰外洩、無「新明」誤植、頁尾 URL 正確。
- 建立 GitHub repo `cagoooo/math-fish` 與 `.github/workflows/deploy.yml`（自動部署 GitHub Pages）。
- 於學校帳號 `ipad@mail2.smes.tyc.edu.tw` 建立獨立 Firebase 專案 `math-fish-smes`（含 Firestore 與安全規則、API Key 網域限制），並將 `VITE_FIREBASE_*` 寫入本機 `.env` 與 GitHub Secrets。
- 推送上線並以瀏覽器／實際請求驗證正式站 `https://cagoooo.github.io/math-fish/` 可正常載入、3D 魚池渲染、雙人選角、排行榜與頁尾「阿凱老師」連結！
