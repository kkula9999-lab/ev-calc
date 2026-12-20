# EV Calc — EV Charging Calculator

EV home charging calculator for electric vehicles (Nissan Leaf ZE1 and other EVs): calculate charging time, energy (kWh), range added and charging cost with Synergy time-of-use electricity rates (Perth, Western Australia). Features dual car charge timers, temperature-aware charging advice, reminders, live charging session, history logbook, battery calibration (efficiency / SoH), CSV export. Android APK + web app, English / 繁體中文 / 日本語. Built with Capacitor.

# EV Calc 充電計算機（Capacitor 原生版）

> **English note:** The app UI is in English. Time presets depend on mode:
> **Start at** shows Now / 21:05 / 23:05 / 09:05; **Finish by** shows
> 14:55 / 05:55 / 07:30. Each preset picks the next occurrence of that time
> (today if still ahead, otherwise tomorrow). The red **Charge now** button
> records an actual session; tap **Finish charge** to open a review panel — edit the actual end time (24h), final SoC % and cumulative charger LCD kWh, with duration/kWh/cost recalculating live — then **Save record** to the
> **History** page (**Back to charging** returns to the untouched session) (date, start–end, amps, wall/battery kWh, price, totals,
> monthly totals grouped by month, and **Export CSV** to
> `ev-charge-history.csv`). Deleting a record (or clearing all) asks for
> confirmation first. During a session a big HH:MM:SS timer runs, and
> optional **calibration check-ins**: whenever you look at the car, enter
> whatever % it shows (prefilled with the predicted %) and tap
> **Log % now** — no need for round 10% values. The phone buzzes roughly
> every 10% worth of charging time as a reminder, so you don't have to
> watch constantly. On finish it
> estimates the real charging efficiency and offers **Apply calibrated
> efficiency**. If your charger has an LCD, also enter its cumulative
> **Charger kWh (LCD)** reading when logging %: actual wall energy then
> comes from the LCD instead of the time × power estimate, and the app
> also estimates battery **SoH** with an **Apply calibrated SoH** button
> (each estimate trusts the other setting — efficiency trusts current
> SoH, SoH trusts current efficiency). Calibration is optional; once
> or twice is enough.
> Battery level sliders sit under the Initial/Target % inputs and stay
> in sync both ways (drag or type; 80%/100% chips still work). Time
> preset rows now show only for the selected mode.
> v2.2: History groups records by Year > Month > Week (collapsible,
> group totals in each header, current week/month expanded). During a
> session there is a **Cancel** button beside Finish charge (asks for
> confirmation, discards the session). **Charge now** automatically
> sets a finish alert at the predicted finish time (cancelled on
> Finish/Cancel), the big timer counts down to that predicted finish
> (elapsed time is shown below it; overtime counts up with a + sign),
> and the charging timeline has a realtime ▼ marker at the current
> time.
> v2.8: Language adds 日本語 (English / 繁體中文（廣東話） / 日本語, main UI scope as before). New fourth Calibration page: log battery % + optional range-left km any time, Eco / Non-eco selection (kept separate), daily vs after-charging, optional charger kWh for that charge and note; entries zebra-striped with Edit and Delete (delete asks confirmation), stored separately so upgrades keep them; per-mode median km-per-% with estimated range at 80%/100% and sample count (needs ≥2 samples), kWh entries show an efficiency/SoH hint that is never auto-applied; separate calibration CSV export/import with dedupe. Leaving range/kWh blank does not affect existing calibration. v2.7: History zebra-striped records; optional Range left (km) in Finish review + History edit, shown in History and CSV (range_left_km, import supported); third Settings page with Language English / 繁體中文（廣東話） (main UI, tabs, result/history labels and reminders translated; some long hints/status messages remain English) and advanced settings moved there. v2.6: timeline bar extends into overtime — past planned finish the scale stretches to now, overtime shown as red-striped rate segments, finish tick stays marked, end label shows now. v2.5: Finish charge review/edit before saving (actual end time, final %, LCD kWh; live duration/wall+battery kWh/cost; calibration uses edited values). History records are editable too: **Edit** per record opens a form (start/end date + 24h time, amps, volts, initial/final % if stored, charger LCD kWh, plan) with live kWh/cost recalculation, Save/Cancel. v2.4: ongoing charging status notification on lock screen (predicted %, elapsed, remaining, finish time, amps; updates every minute while app alive, tap opens app, removed on Finish/Cancel). v2.3: timeline ▼ triangle is centred exactly on the now-line
> (label shifts aside instead). History gains **Import CSV**:
> pick an exported `ev-charge-history.csv`, duplicates
> (same date+start+end) are skipped, and it confirms with counts
> before merging.
> Build/install instructions below are in Cantonese.

畀 Nissan Leaf ZE1 40kWh 用嘅充電計算機：入而家電量、目標電量（80% / 100% 快捷掣）、
電流 Amp、電壓 Volt，揀「指定開始時間」或者「指定完成時間」，就會計出充電時間、
用電量、增加續航，同埋按 Synergy 分時段電價計嘅電費（逐個時段拆開顯示），
仲會建議最平嘅開始時間。Calc 可以設定兩個系統提醒：準備插槍、開始充電；完成鬧鐘喺 Charge 頁，跟實際 session 預計完成時間（v3.6）。

同一份 code 出兩個版本：

- **Android APK**（debug 簽名，自己裝冇問題）
- **iOS 未簽名 IPA**（unsigned，入 LiveContainer 用，唔使佔 sideload 名額）

> ⚠️ **未實機測試聲明**：呢個 project 嘅計算邏輯有 unit tests 驗證（`npm test`，22 個），
> 但 Android / iOS 原生 build 同通知功能**未喺真機或者 CI 上面行過**。
> GitHub Actions workflows 係按 Capacitor 8 官方流程寫，第一次跑如果有錯，
> 睇返 Actions 嘅 log，通常係 runner 嘅 Xcode / SDK 版本問題，改 workflow 就得。

## 點用（功能）

- v3.4 rev02：修正「開始 + 完成」mode 撳時間快捷掣（Now／21:05／23:05）跳返去 Start mode 嘅 bug — 呢個 mode 而家兩行快捷掣都顯示（開始：Now／21:05／23:05／09:05，只 set 開始時間；完成：14:55／05:55／07:30，只 set 完成時間，過夜會自動去第二朝），唔會再切換 mode。充電進行中 Calc 頁 Clone 掣灰晒撳唔到（有中英日提示），避免覆寫 Charge 頁啲數，完成／取消充電後自動恢復。開始電量欄位改做動態標籤：即刻開始或者「開始 + 完成」mode 顯示「而家電量 %」，計劃未來先開始就顯示「開始時電量 %」（Calc 同 Charge 頁一致，中英日）。Build stamp `20261219-03-04-rev02`。
- v3.4 rev01：Calc 頁加第三個時間模式「開始 + 完成」：固定開始同完成時間，唔使入目標 %，自動計充電時間（跟車 timer 會分開暫停時間）、入電池 kWh、充咗幾多 % 同完成 %、增加續航同電費（連時段分拆同 graph）。充滿 100% 會顯示幾點充滿，之後閒置唔計電費。Clone 去 Charge 頁會用計出嚟嘅完成 % 做目標。Build stamp `20261219-03-04-rev01`。
- v3.4：車 timer 計法有得揀（Calc 同 Charge 頁都有，Calc 加咗 Timer 1/2 剔格，clone 會抄埋過去）：「跟車 timer」時段以外暫停充電，重新計完成時間同電費（例如 timer 23:00–07:00、set 22:00 開始充 5 個鐘，04:00 先完成，唔係 03:00；兩個 timer 之間 gap 同 Finish by 倒推都處理）；「唔跟車 timer」照 set 嘅時間連續計，警告會提示記得去車入面 disable timer。Graph 灰色斜紋顯示暫停段，session／History／CSV `car_timer_behaviour` 記錄用咗邊種計法，預設跟車 timer。充電進行中 Charge 頁鎖死：除 Finish、Log %、Car now %、Charger kWh、Cancel 之外其他掣灰晒撳唔到（轉頁照得，finish review 開咗就用到 review 啲掣）。Settings 底部 build stamp `20261219-03-04-rev00`。
- v3.3：車充電 Timer 1 同 Timer 2 可以同時開（ZE1 本身係咁）：Charge 頁改做兩個獨立 on/off 剔格（兩個都剔得，兩個都唔剔即係唔用車 timer），各自有可改時段（預設嚟自 Settings）；timeline 畫晒兩個已剔嘅 timer 時段，警告按兩個時段嘅 union 計（計劃充電跌出所有已剔時段先警告）；session／History／CSV `car_timer` 記錄剔咗邊個（兩個）timer，v3.2 舊紀錄自動遷移。Settings 底部 build stamp `20261219-03-03-rev00`。
- 輸入：而家 %、目標 %（80 / 100 快捷掣，兩個 % 都有 slidebar 可以拖，同數字格雙向同步）、Amp、Volt（預設 240V）
- 時間模式：Start at（指定開始）快捷掣「Now」「21:05」「23:05」「09:05」；Finish by（指定完成）快捷掣「14:55」「05:55」「07:30」（跟 mode 自動切換）
- 充電記錄：紅色「Charge now」掣開始記錄實際充電（用第一頁 Amp/Volt/計劃），撳「Finish charge」先出 review 畫面，可改實際完成時間（24 小時制）、最終 % 同充電器 LCD 累計 kWh，duration/kWh/電費即時重算，撳「Save record」先儲存去第二頁 History（「Back to charging」返去未改嘅充電 session）（日期、開始–完成時間、Amp、牆身/電池 kWh、價錢，連總計同按月小計（每月次數、牆身 kWh、電費）；逐條刪同全部清除都要先確認，或者撳「Export CSV」匯出 `ev-charge-history.csv`）。充電期間有大 HH:MM:SS 計時器；可選校準記錄：幾時去睇車都得，入返車錶顯示嘅 %（會預填預測值，唔使係整數 10%）撳「Log % now」；手機會大約每充 10% 嘅時間震機提醒一次，唔使定時定候去睇。完成後會估算真實充電效率，可撳「Apply calibrated efficiency」套用。如果充電器有 LCD，記錄 % 嗰陣可以入埋「Charger kWh (LCD)」累計讀數：牆身用電改用 LCD 實際數字，仲會估算電池 SoH，可撳「Apply calibrated SoH」套用（兩個估算各自信任另一個現有設定）。校準係可選，做一兩次就夠。v3.1：Charge now 如果計劃開始時間喺 5 分鐘之後，會問即刻開始定按計劃時間開始記錄（排程 session：等候狀態、「starts in」倒數、準備/開始/完成提醒跟 session 時間）；充電期間結果同 timeline 跟 session 時間，唔再跟計算機計劃。超時電費計入總數：過咗預計完成，breakdown 加 Overtime 行，Total cost 係計劃+超時。電量 % 全部顯示 2 位小數（例如 89.02%），儲存嘅最終 % 都四捨五入到 2dp。校準效率過 100% 或者 SoH 估算同設定差超過 15 點會出警告，唔俾 Apply 唔合理數值。History 預設摺疊到星期層：年/月/星期標題連小計可見，紀錄（包括今個星期）撳星期先展開。Settings 底部顯示 build 版本 `20261218-03-01-rev00`。v3.0：新 app icon（左 EV 車、右計算機、閃電連接，一睇就知係 EV 計算機；icon 原圖喺 source 嘅 assets/icon.png，GitHub Actions build 前會自動裝返 Android/iOS icon（assets/native-icons/），唔會變預設 icon）。History 同 Calibration 紀錄梅花間竹改高對比色差（深淺色模式都加深底色同左邊框，一眼分得清）。v2.9：改名 EV Calc（唔淨係 Leaf 用，一睇就知係計算機；package id 唔變，覆蓋安裝保留資料）。Settings 耗電量單位可揀 kWh/100km 或 km/kWh（內部照存 kWh/100km，輸入同顯示自動換算）。Calibration 充完電紀錄可入充電開始 %，效率/SoH 提示用嗰個數計（唔使靠上一條紀錄），提示加咗 Apply 掣；校準 CSV 加 start_pct 欄。v2.8：語言加日本語（English / 繁體中文（廣東話）/ 日本語，主要介面範圍同之前一樣）。新增第四頁 Calibration 校準紀錄：隨時入電量 % 同可選剩餘續航 km，要揀 Eco / Non-eco（分開計），分平時檢查定充完電，可入今次充電器 kWh 同備註；紀錄梅花間竹色差，逐條有 Edit 同 Delete（刪除要確認），獨立儲存，升級唔會唔見；每個 mode 計中位數每 % 公里、80%/100% 估算續航同樣本數（要最少 2 個樣本），有 kWh 嘅紀錄會顯示效率/SoH 提示（唔會自動套用）；校準 CSV 分開匯出/匯入，自動跳過重複。唔入續航/kWh 唔影響現有校準。v2.7：History 紀錄梅花間竹色差；Finish review 同 History edit 可入剩餘續航 Range left (km)，History 顯示，CSV 加 range_left_km 欄（匯入支援）；第三頁 Settings 有語言選擇 English / 繁體中文（廣東話）（主要介面、結果/歷史標籤同提醒已翻譯，部分長提示/狀態訊息仍係英文），進階設定搬去 Settings 頁。v2.6：充電 timeline 超時會延長到而家時間，超時部分紅色斜紋顯示，完成時間有刻度標記。v2.5：Finish charge 先 review/edit（實際完成時間、最終 %、LCD kWh，即時重算 duration/牆身+電池 kWh/電費，校準用改咗嘅數值）。History 每條 record 都有「Edit」掣，可改開始/完成日期+24 小時時間、Amp、Volt、初始/最終 %（有存先有）、充電器 LCD kWh、計劃，即時重算 kWh/電費，Save/Cancel。v2.4：充電期間鎖屏常駐通知顯示預測 %、已充時間、剩餘時間、預測完成時間同 Amp（每分鐘更新，撳入開 app，Finish/Cancel 自動消失；app 被系統殺咗更新會停喺最後狀態，開返 app 繼續）。v2.3：timeline ▼ 三角形正中對準紅線（label 移開唔拉歪三角形）；History 加「Import CSV」匯入備份（相同日期+開始+完成時間自動跳過重複，匯入前彈確認顯示數量）。v2.2：History 按年＞月＞星期分組摺疊（組頭有次數/kWh/電費小計，今個星期/月預設展開）；充電期間 Finish charge 隔籬有 Cancel 掣（要確認，取消唔入記錄）；撳 Charge now 自動 set 完成 alert（預測完成時間，Finish/Cancel 時取消）；大計時器改做倒數到預測完成（下面顯示已充時間，超時加 + 號向上數）；充電 timeline 有 ▼ 即時時間標記
- Synergy 計劃：Home Plan (A1)、Midday Saver、EV Add On（2026-07-01 起收費，連 GST）
  - 電費會**跨時段拆分**計算，逐個時段列出用電同費用
  - **最平開始時間建議**：以 5 分鐘為步距掃描（Start 模式掃未來 24 小時；
    Finish 模式掃到趕得切完成為止），顯示慳到幾多，一撳就套用
- 準備提醒：開始前 5 / 10 / 15 分鐘
- 所有設定自動儲存（localStorage），下次開 app 唔使再入

### 預設值同假設（全部喺「進階設定」改得）

| 項目 | 預設 | 說明 |
|---|---|---|
| 電池容量 Nominal | 40 kWh | Leaf ZE1 40kWh 名牌容量 |
| 電池健康 SoH | 92% | 估計值；可用容量 = 40 × 92% = 36.8 kWh。知自己部車 SoH 就改返 |
| 充電效率 | 90% | 牆身入電 vs 入到電池嘅比例（AC 充電損耗） |
| 車載充電上限 | 6.6 kW | Leaf ZE1 onboard charger 上限；Volt × Amp 超過都會封頂 |
| 耗電量 | 15 kWh/100km | 用嚟估「增加續航」 |
| 電壓 | 240V | 澳洲市電 |

例子：30% → 80%、15A × 240V、EV Add On 23:00 開始
→ 充 5 小時 41 分鐘、電錶用 20.44 kWh、電費 **$4.07**（全部喺 23:00–06:00 平價時段）。
同一情況用 A1 劃一電價就係 $6.80。

> 注意：實際充電去到尾段（尤其過 80%）部車會自動減速，呢度用恆定功率估算，時間只作參考。

### Synergy 電價（¢/kWh，連 GST，2026-07-01 起）

| 計劃 | 時段 | 電價 |
|---|---|---|
| Home Plan (A1) | 全日 | 33.2621 |
| Midday Saver | 09:00–15:00 | 8.8520 |
| | 15:00–21:00 | 55.3253 |
| | 21:00–09:00 | 24.3431 |
| EV Add On | 09:00–15:00 | 8.8520 |
| | 15:00–21:00 | 55.3253 |
| | 21:00–23:00、06:00–09:00 | 24.3431 |
| | 23:00–06:00 | 19.9172 |

## 方法一：GitHub Actions 一次過 build 兩個版本（推薦）

唔使裝任何嘢，Windows 都得。IPA 要 macOS + Xcode 先 compile 到，
GitHub 嘅 macOS runner 免費幫你做（public repo 免費；private repo 有免費分鐘額度，
macOS runner 分鐘消耗係 Linux 嘅 10 倍，留意用量）。

1. 喺 GitHub 開一個新 repo（private 都得）
2. 將呢個 project 嘅檔案全部 upload / push 上去（包括 `.github/workflows/` 兩個檔案；
   如果用網頁 upload，記得連隱藏資料夾 `.github` 一齊上）
3. 去 repo 嘅 **Actions** 分頁，應該見到兩個 workflow：
   - `Build Android APK`
   - `Build iOS unsigned IPA (LiveContainer)`
4. 撳入去 → **Run workflow**（或者 push 去 `main` 分支會自動行）
5. 跑完之後，喺該次 run 嘅頁面底 **Artifacts** 下載：
   - `ev-charge-debug-apk` → 入面係 `app-debug.apk`
   - `ev-charge-unsigned-ipa` → 入面係 `ev-charge-unsigned.ipa`

## 方法二：Android 裝 APK

1. 將 `app-debug.apk` 傳去 Android 手機，撳開安裝
   （第一次要允許「安裝不明來源應用程式」）
2. 開 app，入好資料，撳「🔔 設定準備 + 開始提醒」，允許通知權限；完成鬧鐘喺 Charge 頁剔「完成鬧鐘」。
3. **Exact alarm（準時提醒）**：Android 12+ 預設唔畀 app 用準時鬧鐘。
   去 **設定 → 應用程式 → EV Calc → 鬧鐘和提醒（Alarms & reminders）→ 允許**，
   提醒先會準時響；唔開嘅話通知可能會遲幾分鐘。
   （APK 已經 declare 咗 `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` /
   `POST_NOTIFICATIONS` 權限，build 時由 `scripts/patch-android-manifest.mjs` 自動加入。）

## 方法三：iPhone 用 LiveContainer 入 unsigned IPA

唔使 Apple developer account、唔佔 sideload 名額：

1. 將 `ev-charge-unsigned.ipa` 傳去 iPhone（AirDrop / 檔案 app / iCloud 都得）
2. 開 LiveContainer → 撳 **+** 加入 app → 揀個 `.ipa` 檔匯入
3. **重要**：長撳 EV Calc → 設定 → 開啟 **「Fix Local Notifications」**
   （唔開嘅話，LiveContainer 入面嘅本地通知唔會響）
4. 開 app，入好資料，撳「🔔 設定準備 + 開始提醒」，允許通知權限；完成鬧鐘喺 Charge 頁剔「完成鬧鐘」。

> 你本身有 Apple developer account，日後想正規簽名安裝都得：
> 用 Mac + Xcode 開 `ios/App` project，揀返自己個 Team 簽名就得，
> 咁就唔使經 LiveContainer。Unsigned IPA 本身係冇簽名嘅，
> 唔可以直接撳嚟裝，一定要經 LiveContainer（或者自己重新簽名）。

## 方法四：Windows 本地 build APK（唔經 GitHub）

IPA 喺 Windows / Linux **冇可能** compile（Apple 限制，要 macOS + Xcode），
但 APK 可以：

1. 裝 [Node.js 22+](https://nodejs.org) 同 [Android Studio](https://developer.android.com/studio)
   （Android Studio 會幫你裝埋 JDK 21 同 Android SDK）
2. 喺 project 資料夾開 terminal（PowerShell）：
   ```powershell
   npm install
   npx cap add android
   npx cap sync android
   node scripts/patch-android-manifest.mjs
   cd android
   .\gradlew.bat assembleDebug
   ```
3. APK 喺 `android\app\build\outputs\apk\debug\app-debug.apk`

## 瀏覽器版（唔裝 app 都用得）

`www/` 入面係純 HTML/CSS/JS，冇 build step，直接用瀏覽器開 `www/index.html`
就用到計算功能（深色模式自動跟系統）。瀏覽器版冇系統通知，
但可以撳「📅 下載 .ics 日曆檔」將準備 + 開始兩個提醒加入手機日曆。

## Project 結構

```
www/
  index.html   介面（English UI，24 小時制）
  style.css    樣式（深色模式自動）
  calc.js      純計算邏輯（電費分段、最平時間掃描）— 瀏覽器同 Node 共用
  app.js       UI 邏輯 + 本地通知（經 Capacitor bridge，唔使 bundler）+ .ics 匯出
tests/
  calc.test.mjs  unit tests（node:test）
scripts/
  patch-android-manifest.mjs  加入通知/準時鬧鐘權限（可重複執行）
.github/workflows/
  android.yml  GitHub Actions：build debug APK
  ios.yml      GitHub Actions：build unsigned IPA（macOS runner）
capacitor.config.json   appId: au.ken.evcharge，appName: EV Calc
package.json            Capacitor 8.7.1（local-notifications 8.3.1）
```

## 開發 / 測試

```bash
npm test          # 跑計算邏輯 unit tests
npm install       # 裝 Capacitor 依賴
npx cap add android   # 首次：生成 android/ 原生 project（已 gitignore）
npx cap add ios       # 首次：生成 ios/ 原生 project（要 Mac 先 build 到）
npx cap sync          # 改完 www/ 之後同步去原生 project
```

提醒機制（v3.6）：Calc 準備 1001、開始 1002；Charge 頁完成鬧鐘單一 ID 1005
（舊版完成 ID 1003 只會被取消，唔會再排，避免重複）；校準自動提醒 1004。
每次重新設定會先取消同一組舊通知，唔會重複；Calc 設定／取消唔會掂完成鬧鐘。通知用 `allowWhileIdle: true`，
手機瞓咗（Doze）都會響。


## iOS unsigned IPA（LiveContainer 用）— v2.8

我哋冇 Mac，所以 IPA 經 GitHub Actions 嘅 macOS runner build，唔使錢：

1. 喺 GitHub 開一個新 repo（private 都得），將呢個 project 嘅檔案 push 上去
   （`www/`、`tests/`、`scripts/`、`.github/`、`capacitor.config.json`、
   `package.json`、`package-lock.json`、`README.md`、`.gitignore`；
   唔使 push `node_modules/`、`android/`、APK）。
2. 去 repo 嘅 **Actions** tab，揀 **Build iOS unsigned IPA (LiveContainer)**，
   撳 **Run workflow**（push 去 main 都會自動行）。
3. 等佢行完，喺該次 run 底部 **Artifacts** 下載 **ev-calc-v3.7-rev01-ipa**。
4. 解壓下載返嚟嘅 zip，入面就係 `ev-calc-v3.7-rev01.ipa`。
5. 將 IPA 傳去 iPhone，喺 **LiveContainer** 入面 import。
6. 開 app 設定入面 **Fix Local Notifications**（唔開嘅話充電提醒唔會響）。
7. 將個 app 轉做 **Shared App**，長按揀 **Multitask** 開，
   咁跳去其他 app 嗰陣冇咁易被 iOS 閂，仲可以縮做 PiP 小窗。
   （前提：安裝 LiveContainer 嗰陣保留咗 app extensions。）
