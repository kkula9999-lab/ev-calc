[English](README.md) | **繁體中文** | [日本語](README.ja.md)

# EV Calc — 電動車充電計算器

一款個人電動車家用充電計算器，適用於任何電動車，並預設
Synergy（西澳洲）電價方案。以 Capacitor 開發：Android APK、
透過 LiveContainer 安裝的 iOS IPA，以及共用同一套程式碼的
網頁版。介面提供 English / 繁體中文 / 日本語，全部採用
24 小時制時間。

預設值針對珀斯（Perth）的 Nissan Leaf ZE1 40 kWh 調校，但車型、
電池容量、耗電量、充電上限、SoH（電池健康度）及充電效率均可
在「設定」中修改。

## 為何開發此應用程式

大多數電動車均可設定最高充電電量——插上充電槍後，車輛會自行
在 80%（或所設定的電量）停止充電。但有些車並無此功能：例如
Nissan Leaf ZE1 只有充電計時器，沒有充電上限設定，因此要停在
目標電量，唯一方法是選對開始時間，讓計時器時段在該電量結束。

這意味著每次充電都要計算應在何時開始，才能在電費較低的時段內
達到目標百分比——每次人手計算，久而久之十分費時。EV Calc
可代為處理：輸入目前及目標百分比，即可得知應在何時開始
（或何時完成）、在各電價時段下的費用，並會在充電開始前及
完成時發出提醒。

## 功能

- **Calc（計算）** — 充電所需時間、完成時間，以及按 Synergy
  分時電價時段拆分的費用（Home Plan A1、Midday Saver、
  EV Add On，或自訂固定電價）；最便宜開始時間建議；估計
  充電速度（%/hr）；Start / Finish by / Start + Finish 模式，
  共用一條 24 小時時間軸；開始時間預設 21:10 / 23:10 /
  09:10；準備及開始提醒。
- **Charge（充電）** — 即時充電狀態與倒數、按 Log % 里程碑
  計算的實際 %/hr、暫停／繼續、完成提示、校準提醒，以及
  儲存前檢視流程（實際結束時間、最終 %、充電器 kWh、
  里程表讀數、Eco 模式）。
- **車輛計時器** — Leaf ZE1 Timer 1 / Timer 2 時段在「設定」
  以滑桿編輯；在 Calc／Charge 頁面，每個計時器均為勾選框
  （勾選＝跟隨該時段，時段外暫停充電並重新計算完成時間／
  費用；不勾選＝忽略該計時器），時間只供顯示，如充電會在
  計時器時段外進行，會顯示紅色警告。
- **電流按鈕** — 6/8/10/13/15/16/20/25/32A 預設，另設
  Other 以輸入自訂電流。電價方案、準備提醒及電壓均位於
  「設定」，Calc 與 Charge 共用同一組設定。
- **History（記錄）** — 充電記錄簿，附 Mileage 卡（本週／
  本月／本年公里數及平均每日公里數）、統計圖表（每公里
  成本、SoH、里程、估計續航）、CSV 匯出／匯入。
- **Calibration（校準）** — 記錄儀表板 %／剩餘續航
  （Eco / Non-eco 分開計算），以校準實際充電效率及 SoH。
- **EV vs Petrol（電動車對汽油車）** — 每 100 公里成本、
  每月／每年費用與節省金額、家用／公共充電比例、單位換算
  （km/L、L/100km、mpg、kWh/100km、Wh/km、km/mile）、
  CO2 比較，以及可選的保養費用與回本計算。
- **溫度** — Calc／Charge 頁面的戶外溫度指引
  （Open-Meteo），以及電價／溫度時間軸顏色。

所有資料均儲存在裝置本機（localStorage）；無需帳戶，
不作任何追蹤。

## 版本

目前版本：**v4.1r5**（build stamp `20261223-04-01-r05`）。
完整版本記錄見 [CHANGELOG.md](CHANGELOG.md)。GitHub Releases
只附上最新版本的 APK；舊版本僅保留更新記錄。

## 建置

```bash
npm install
npm test          # unit tests (node --test)
npx cap sync android
# then build the Android project in Android Studio / Gradle,
# or use the GitHub Actions workflows in .github/workflows/
```

Keywords: EV charging calculator, Nissan Leaf, Synergy EV Add On,
Perth, Western Australia, Capacitor, Android, time-of-use tariff,
charge timer, cost per km.
