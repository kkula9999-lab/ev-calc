**English** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

# EV Calc — EV Charging Calculator

A personal EV home-charging calculator for any electric vehicle, with
Synergy (Western Australia) electricity plans preset. Built with
Capacitor: Android APK, iOS via LiveContainer IPA, and a web version
sharing the same code. Interface in English / 繁體中文 / 日本語,
24-hour times throughout.

Defaults are tuned for a Nissan Leaf ZE1 40 kWh in Perth, but car
model, battery capacity, consumption, charge limit, SoH and charging
efficiency are all editable in Settings.

## Why this exists

Most EVs let you set a maximum charge level — plug in, and the car
stops at 80% (or wherever you set it) on its own. Some cars don't:
the Nissan Leaf ZE1, for example, has charge timers but no charge
limit setting, so the only way to stop at your target is to start at
the right time and let the timer window end there.

That means working out, every single charge, when to start so you
hit your target % inside the cheap electricity window — and doing
that maths by hand each time gets old fast. EV Calc does it for you:
enter the current and target %, and it tells you when to start (or
when you'll finish), what it will cost across your tariff bands, and
reminds you before charging starts and when it's done.

## Features

- **Calc** — charge duration, finish time and cost split across
  Synergy time-of-use bands (Home Plan A1, Midday Saver, EV Add On,
  or a custom flat rate); cheapest-start suggestion; estimated
  charge speed in %/hr; Start / Finish by / Start + Finish modes
  with a shared 24-hour timeline; start presets 21:10 / 23:10 /
  09:10; preparation + start reminders.
- **Charge** — live charging session with countdown, actual %/hr
  from Log % milestones, pause/resume, finish alarm, calibration
  reminders, and a review-before-saving flow (actual end time,
  final %, charger kWh, odometer, Eco mode).
- **Car timers** — Leaf ZE1 Timer 1 / Timer 2 windows edited in
  Settings sliders; on Calc/Charge each timer is a tick box
  (ticked = follow the window, charging pauses outside it and
  finish/cost recalculate; unticked = ignore it) with read-only
  times and red warnings when charging would run outside a timer.
- **Amps buttons** — 6/8/10/13/15/16/20/25/32A presets plus Other
  for a custom current. Electricity plan, preparation reminder and
  voltage live in Settings as one shared set for Calc and Charge.
- **History** — session logbook with Mileage card (this week /
  month / year km + average km/day), statistics graphs (cost/km,
  SoH, mileage, estimated range), CSV export/import.
- **Calibration** — log dash % / range left (Eco / Non-eco kept
  separate) to calibrate real charging efficiency and SoH.
- **EV vs Petrol** — $/100km, monthly/yearly cost and savings,
  home/public charging mix, unit conversions (km/L, L/100km, mpg,
  kWh/100km, Wh/km, km/mile), CO2 comparison, optional maintenance
  and payback.
- **Temperature** — outdoor temperature guidance (Open-Meteo) on
  Calc/Charge, tariff/temperature timeline colours.

All data is stored on-device (localStorage); no account, no tracking.

## Version

Current: **v4.1r5** (build stamp `20261223-04-01-r05`). See
[CHANGELOG.md](CHANGELOG.md) for the full version history. Only the
latest version's APK is attached to GitHub Releases; older versions
are changelog-only.

## Build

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
