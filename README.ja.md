[English](README.md) | [繁體中文](README.zh-TW.md) | **日本語**

# EV Calc — EV充電計算機

あらゆる電気自動車に対応する個人向け家庭充電計算機で、
Synergy（西オーストラリア州）の電気料金プランをプリセット
しています。Capacitor で開発され、Android APK、LiveContainer
経由の iOS IPA、そして同じコードを共有する Web 版があります。
インターフェースは English / 繁體中文 / 日本語 に対応し、
時刻はすべて24時間表記です。

デフォルト値はパース（Perth）の Nissan Leaf ZE1 40 kWh 向けに
調整されていますが、車種、バッテリー容量、電費、充電上限、
SoH（バッテリー劣化度）、充電効率はすべて設定で変更できます。

## このアプリを作った理由

ほとんどの EV には充電上限の設定があり、プラグを挿せば車が
80%（または設定した値）で自動的に充電を止めます。しかし、
そうでない車もあります。例えば Nissan Leaf ZE1 には充電
タイマーはあっても充電上限の設定がないため、目標の充電量で
止めるには、タイマーの時間帯がちょうどその充電量で終わるよう、
開始時刻を合わせるしかありません。

つまり、電気料金の安い時間帯の中で目標 % に到達するよう、
充電のたびに開始時刻を計算しなければならず、毎回手計算する
のは次第に面倒になります。EV Calc がその計算を行います。
現在の % と目標 % を入力すれば、いつ開始すべきか（または
いつ終わるか）、料金帯ごとの費用が分かり、充電開始前と
完了時にリマインダーも届きます。

## 機能

- **Calc（計算）** — 充電時間、終了時刻、Synergy の時間帯別
  料金（Home Plan A1、Midday Saver、EV Add On、または
  カスタム固定料金）に分けた費用。最も安い開始時刻の提案、
  推定充電速度（%/hr）、共通の24時間タイムラインを使う
  Start / Finish by / Start + Finish モード、開始時刻
  プリセット 21:10 / 23:10 / 09:10、準備・開始リマインダー。
- **Charge（充電）** — カウントダウン付きのリアルタイム充電
  セッション、Log % の記録から算出する実際の %/hr、
  一時停止／再開、完了アラーム、校正リマインダー、
  保存前レビュー（実際の終了時刻、最終 %、充電器 kWh、
  走行距離、Eco モード）。
- **車両タイマー** — Leaf ZE1 の Timer 1 / Timer 2 の時間帯は
  設定のスライダーで編集。Calc／Charge 画面では各タイマーが
  チェックボックスになり（チェック＝時間帯に従い、時間帯外は
  充電を一時停止して終了時刻／費用を再計算。チェックなし＝
  無視）、時刻は表示のみで、タイマー時間帯の外で充電が
  進む場合は赤い警告が表示されます。
- **電流ボタン** — 6/8/10/13/15/16/20/25/32A のプリセットと、
  カスタム電流用の Other。電気料金プラン、準備リマインダー、
  電圧は設定にあり、Calc と Charge で共通の設定を共有します。
- **History（履歴）** — Mileage カード（今週／今月／今年の
  km と1日平均 km）付きの充電履歴、統計グラフ（km あたり
  コスト、SoH、走行距離、推定航続距離）、CSV
  エクスポート／インポート。
- **Calibration（校正）** — メーター表示 %／残り航続距離を
  記録し（Eco / Non-eco は別々に集計）、実際の充電効率と
  SoH を校正します。
- **EV vs Petrol（EV対ガソリン車）** — 100km あたりコスト、
  月間／年間コストと節約額、自宅／公共充電の割合、
  単位変換（km/L、L/100km、mpg、kWh/100km、Wh/km、
  km/mile）、CO2 比較、任意のメンテナンス費用と
  投資回収計算。
- **気温** — Calc／Charge 画面での外気温ガイダンス
  （Open-Meteo）と、料金／気温タイムラインの色分け。

すべてのデータは端末内（localStorage）に保存されます。
アカウント不要、トラッキングなし。

## バージョン

現在：**v4.1r5**（build stamp `20261223-04-01-r05`）。
全バージョン履歴は [CHANGELOG.md](CHANGELOG.md) を参照して
ください。GitHub Releases には最新バージョンの APK のみが
添付され、旧バージョンは変更履歴のみです。

## ビルド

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
