# EV Calc — Version History

EV home charging calculator for any EV (Synergy WA rates preset; defaults tuned for a Nissan Leaf in Perth): charge duration,
Synergy time-of-use cost, cheapest start time, reminders, history logbook
and calibration. Android APK + web version; iOS via LiveContainer IPA.

## v4.1r5 — 2026-12-23
- Layout fix (ken reported 2026-12-23): Finish review
  "Actual end time" wheel + plain timeline picker now opens
  on its own full-width row below the date (it was squeezed
  beside the date in the old side-by-side row). The Calc
  full-width timepicker layout now applies to every
  date+time picker — Calc, Charge, Finish review, History
  edit and Calibration — scoped to .timepicker so timer
  slots, amps chips and EV vs Petrol steppers are untouched.
  Plain timeline (no price guide), wheel/timeline sync,
  24-hour and Finish flow values unchanged.
- versionName 4.1r5, versionCode 43, build stamp
  `20261223-04-01-r05`. Same package/signing key;
  existing data preserved.

## v4.1r4 — 2026-12-23
- Finish review "Actual end time" picker rebuilt as wheel +
  timeline combined (ken's trial request): plain neutral 24h
  timeline with draggable handle and hour scale, hour/minute
  wheel below, both syncing. NO price guide on this picker —
  no tariff colour bands, legend, band label or temperature
  strip. Date field, defaults and Finish flow unchanged
  (overnight handled by the date as before). Other pickers
  keep their tariff guide. Pending ken's on-device trial
  before v4.2.
- versionName 4.1r4, versionCode 42, build stamp
  `20261223-04-01-r04`. Same package/signing key;
  existing data preserved.

## v4.1r3 — 2026-12-23
- Settings test push alert (ken's request): pick the alert
  type to test (Preparation / Start charge / Finish /
  Calibration milestone / Temperature >35°C warning / Charging
  status), type a delay in seconds (default 5, remembered)
  and tap Send test push. Each type fires through its real
  production channel/settings (reminders channel for the
  first five; silent ongoing status channel for status,
  auto-cancelled after 2 minutes), marked as a test, so
  locking the screen or closing the app tests real delivery
  and DND behaviour per type.
  Browser version shows an in-page alert after the delay.
  Trilingual (EN/繁體中文/日本語).
- versionName 4.1r3, versionCode 41, build stamp
  `20261223-04-01-r03`. Same package/signing key;
  existing data preserved.

## v4.1r2 — 2026-12-22
- Named 4.1r2 at ken's request; includes the four v4.2 items
  below plus these two fixes.
- Settings no longer duplicates Electricity plan / Preparation
  reminder / Voltage: there is now ONE shared set in Settings
  used by both Calc and Charge. Migration: if the old Calc and
  Charge copies differed, the Calc/Settings values win and the
  old Charge copies are ignored on load; calculations otherwise
  unchanged.
- EV vs Petrol +/- stepper buttons fixed: they were squeezed
  into ellipses by the global button padding/min-height; they
  are round 34px again. Amps chips unchanged.
- versionName 4.1r2, versionCode 40, build stamp
  `20261222-04-01-r02`. Same package/signing key;
  existing data preserved.

## v4.2 — 2026-12-22
- Start time presets are now 21:10 / 23:10 / 09:10 on Calc and
  Charge (the car timer works in 10-minute intervals);
  single-field preset semantics unchanged.
- Electricity plan, Preparation reminder and Voltage moved from
  Calc/Charge into Settings (separate Calc and Charge groups,
  values stay independent and carry over unchanged), freeing
  space on both pages. Temperature stays on Calc/Charge.
- Car charger timer times on Calc/Charge are read-only display;
  Timer 1 / Timer 2 tick boxes still work there, and tapping a
  timer time shows a message to change it in Settings (timer
  editing stays in the Settings sliders). Red warning
  paragraphs unchanged.
- Amps selector is now buttons 6/8/10/13/15/16/20/25/32A plus
  Other; Other reveals a custom amps textbox, the value is used
  and remembered, and a saved non-preset value reopens as Other.
  Calc and Charge consistent.
- Trilingual (EN/繁體中文/日本語) for all new strings.
- versionName 4.2.0, versionCode 39, build stamp
  `20261222-04-02` (no r suffix on a base release). Same
  package/signing key; existing data preserved.

## v4.1 — 2026-12-22
- Charge speed %/hr: Calc and Charge Result show the estimated
  ≈%/hr (amps × volts, capped at the car AC limit,
  × efficiency ÷ usable capacity), labelled an
  estimate — SoC/temperature taper is not included and it is
  never presented as exact. While charging, the Live panel shows
  the actual %/hr from elapsed charging time (followed-timer
  gaps and manual pauses excluded) and Log % milestones, so
  taper shows in the actual figure; each Log % segment also
  shows its actual %/hr. No new inputs; nonsense values guarded,
  display rounded to 1 decimal.
- History-top Mileage card: this week (Mon–Sun) / this month /
  this year km plus average km/day (from this year so far),
  from the initial odometer + History odometer readings. Spans
  without odometer readings are estimated from charging energy
  ÷ consumption and marked est.; sparse or missing data
  shows — and a prompt, never fake numbers.
- Charge page: temperature guidance moved above the Electricity
  plan, same as Calc.
- Calc/Charge car timers: the per-timer Follow/Ignore radio
  choices are replaced by Timer 1 / Timer 2 tick boxes (Timer 2
  tick aligned with the Timer 2 start field). Ticked = follow
  that timer window (pause outside it, finish/cost
  recalculated); unticked = ignore it (continuous calculation,
  disable it in the car). Both timers independent, both may be
  ticked. The red warning stays below, with Timer 1 and Timer 2
  wording in separate paragraphs. Existing Follow/Ignore
  settings migrate to tick state (ticked only if the timer was
  enabled and set to Follow, so calculations are unchanged);
  stored timer windows are untouched.
- Settings tab moved last: Calc / Charge / History /
  Calibration / EV vs Petrol / Settings. The remembered last
  page is stored by page id (an old numeric index migrates
  through the old tab order), so reopening lands on the same
  page after the reorder.
- Trilingual (EN/繁體中文/日本語) for all new strings.
- versionName 4.1.0, versionCode 38, build stamp
  `20261222-04-01` (no r suffix on a base release). Same
  package/signing key; existing data preserved.

## v4.0 — 2026-12-22
- EV vs Petrol comparison page (6th tab), promoted from the
  4.0pre01 web preview ken approved. EV defaults from Settings
  consumption and electricity plan; petrol km/L ⇄ L/100km ⇄ mpg
  and $/L ⇄ $/gallon; EV units kWh/100km ⇄ km/kWh ⇄ Wh/km,
  ¢/kWh ⇄ $/kWh, km ⇄ mile. Home/public charging mix with
  blended rate; distance modes: odometer (current − initial),
  custom km/year, or km/day × working days/month. Outputs
  $/100km, monthly and yearly cost, saving $/%, bar graphs,
  12-month cumulative saving line, CO2 bars; optional
  maintenance and price-premium payback. Portrait stacked,
  landscape side-by-side; full-width sliders with −/+ steppers.
  Values persist on-device. Trilingual.
- ☘️ leaf beside Eco on every label/option/badge (Calibration
  mode dropdown, Range estimate by mode, estimated-range lines,
  calibration entries, Finish review, History record and edit).
  Non-eco unchanged; prose hints unchanged.
- versionName 4.0.0, versionCode 37, build stamp
  `20261222-04-00` (no r suffix on a base release). Same
  package/signing key; existing data preserved.

## v3.11 — 2026-12-22
- History statistics: average cost per km (weighted — total cost
  ÷ km added, km from battery kWh ÷ consumption) at the top of
  History, plus a bar/line graph with Week / Month / Year / All
  timeframes and metrics Cost per km / SoH % / Mileage
  (odometer) / estimated range at 80% and at 100%. SoH points
  come from calibration kWh hints and calibrated SoH saved with
  charges (impossible-efficiency hints excluded); mileage from
  the initial odometer + odometer readings; estimated range
  from dash range-left ÷ battery %. Metric/chart/timeframe
  choice is remembered. Trilingual.
- Charging timeline: a boundary time label under every
  colour-segment boundary (tariff band changes such as 00:00 /
  06:00 / 15:00 / 21:00, plus start/finish and the overtime
  finish). Narrow segments show boundary labels only; close
  labels stagger onto a second row at phone width.
- Settings Timer 1 and Timer 2 are now each a shared
  start/finish slider like Calc Start + Finish: one 24-hour
  tariff bar per timer, vertical bar handles, bright inside /
  dim outside, tap a handle and the wheel syncs, end earlier
  than start means overnight. Saved timer values migrate
  unchanged; Calc/Charge enable toggles and per-timer
  Follow/Ignore are untouched, and changing a Settings timer
  still re-seeds that timer's Charge-page range.
- Calc page: temperature guidance moved above the Electricity
  plan (Charge page order unchanged).
- versionName 3.11.0, versionCode 36, build stamp
  `20261222-03-11` (no r suffix on a base release). Same
  package/signing key; existing settings/history/session/
  calibration data preserved.

## v3.10 — 2026-12-21
- Settings: car model and battery capacity are now two separate
  dropdowns. Battery capacity has its own dropdown of preset kWh
  values plus Custom (reveals a custom kWh input). Picking a car
  model auto-fills the battery dropdown; capacity can then be
  changed independently without changing the model. Existing
  v3.9 values migrate (preset match or Custom, nominal untouched).
- Version naming: a base release shows no r suffix anywhere
  (build stamp `20261221-03-10`); only revisions from r01 onward
  carry it (3.10r1, ...). No more r00.
- Calc and Charge layout reordered (both pages): Electricity
  plan, Preparation reminder, Car charger timer, Current +
  Voltage side by side, Battery now / Charge to, Time mode,
  Start at. Controls, collapses, presets and locks unchanged.
- Charging timeline now sits above Result on Calc and Charge
  (each still collapses independently with remembered state), so
  the timeline is visible while changing the time.
- Charge page Start/Finish time fields moved to their own
  full-width row like Calc; the picker opens full-width.
- Calc Start + Finish: one shared 24-hour timeline for both
  times. Inside the charging window is bright, outside dimmed;
  two vertical bar handles (Start/Finish) drag, tap a handle or
  time field to select it and the wheel below syncs to it.
  Finish earlier than Start means next day. Followed car-timer
  outside-window hatched segments stay on the same bar; presets
  still set only their own time; recalculation is live/debounced
  while dragging. Other time modes unchanged.
- Calibration new entries default to Eco (was Non-eco). Existing
  entries keep their stored mode; Finish review still defaults
  to the last-used mode.

## v3.9 — 2026-12-21
- Settings screen rotation: Portrait / Landscape / Auto
  (default Auto, no behaviour change until picked). The Android
  app applies it through a small in-project native
  ScreenOrientation plugin (`setRequestedOrientation`, installed
  into generated Android projects by
  `scripts/install-orientation-plugin.mjs`, which also stamps
  versionCode/versionName from package.json); the web version
  uses `screen.orientation.lock` where the browser allows it and
  otherwise does nothing. Applied on app start and on change.
- Calibration Add entry date/time now update live until edited
  manually; editing stops the live update for that form, and a
  fresh form after adding goes live again. Editing an existing
  entry never live-updates.
- Calibration efficiency over 100% now shows a live warning on
  the Add-entry form but Add is still allowed as a pure record;
  Apply efficiency/SoH stays disabled for such entries and they
  do not feed SoH (previously a plausible-looking SoH could
  still be applied from an impossible-efficiency entry).
- History top Sessions / Wall energy / Cost summary and Monthly
  totals are commented out in code and no longer render (the
  Year > Month > Week grouping already covers it). Code kept,
  not deleted.
- Settings, under the car name: Initial odometer (km) + date,
  record only — it does not affect consumption, efficiency or
  SoH calculations. Unset by default, no placeholder value.
- Finish review gains an optional odometer (km) entry, stored
  on the History record, shown in History, editable in History
  edit, and round-tripped through CSV as the new `odometer_km`
  column (pre-v3.9 CSVs still import, odometer blank).
- Settings car model and battery capacity are now separate
  rows: battery capacity moved out of the Advanced grid to its
  own full-width row under the car model.
- History top odometer summary: initial odometer/date, latest
  odometer reading, total km since initial, and days owned
  (initial date to the latest reading, or to today — labelled —
  when there is no later reading yet). Unset initial shows a
  prompt to set it in Settings; a latest reading below the
  initial one is flagged instead of showing a negative total.
  All new strings trilingual (English / 繁體中文 / 日本語).
- versionName 3.9.0, versionCode 34, build stamp
  `20261221-03-09-r00`. Same package/signing key; existing
  settings/history/session/calibration data preserved.

## v3.8 — 2026-12-20
- Calibration page time picker is now wheel-only: no timeline,
  tariff/temperature bar, scale, legend or band label, and the
  compact time button is no longer tariff-coloured (the entry
  time has no tariff meaning). Every other page keeps the
  combined Timeline+Wheel picker unchanged.
- Settings car-model selection (mainstream list): Nissan Leaf
  ZE1 40kWh / Leaf 62kWh, Tesla Model 3 / Model Y, BYD Atto 3 /
  Dolphin / Seal, Hyundai Kona Electric / Ioniq 5, Kia EV6 /
  Niro EV, MG4, Geely EX5, Zeekr X, and Custom. Picking a model
  auto-fills nominal battery capacity, AC charge limit and
  consumption (plus the car name) once; every value stays
  manually editable afterwards and tweaks do not change the
  selection. Custom fills nothing. Figures are typical
  AU-market starting points. Default is still ken's Leaf ZE1
  40kWh (40 / 6.6kW / 15kWh/100km) and loading settings never
  auto-fills: a pre-v3.8 save with tweaked values is inferred
  as Custom with its values preserved exactly.
- Settings electricity-provider selection: Synergy (default;
  Home Plan / Midday Saver / EV Add On plans and rates
  unchanged) or Custom flat rate (one user-entered ¢/kWh all
  day). Custom locks the Calc and Charge plan selects to the
  flat rate; switching back restores each page's own Synergy
  plan. The header follows the selection, e.g. "Nissan Leaf
  ZE1 · 40 kWh · Synergy EV Add On" (unchanged default) or
  "… · Custom flat rate 25.00¢/kWh". Sessions and History
  records snapshot the custom rate, so later rate changes do
  not reprice them; History edit can also pick the flat rate.
  Trilingual (English / 繁體中文 / 日本語).
- Calc time fields (Start at / Finish by, and the Start +
  Finish finish field) now put the date on the first row and
  the time picker on a second row at full width, so the
  combined Timeline+Wheel panel is never squeezed beside the
  date. Other pages keep the side-by-side row.
- versionName 3.8.0, versionCode 33, build stamp
  `20261220-03-08-r00` (stamp suffix shortened from `-revRR`
  to `-rRR`). Same package/signing key; existing
  settings/history/session/calibration data preserved.

## v3.7 rev02 — 2026-12-20
- Result and Charging timeline now have SEPARATE collapse
  controls (tap the heading; chevron + aria-expanded), on both
  Calc and Charge, each section independent per page and
  remembered in localStorage (`ev-calc-collapse-v1`, default
  expanded). Collapsing Result keeps the timeline visible and
  vice versa; errors stay visible either way. The timeline title
  moved to the static heading (overtime note stays in the body).
  Charge-page toggles stay usable while a session locks the page.
- Car charge timers section (Calc + Charge) collapses the same
  way, remembered independently; while collapsed a summary line
  stays visible — enabled timers with windows and behaviour
  (e.g. "Timer 1 · 09:05–14:47 · Follow car timer; Timer 2 ·
  23:05–05:50 · Ignore car timer"), or "No car timer". Timer
  warnings stay visible while collapsed. Trilingual.
- All four timer time fields in one compact row, side by side:
  Timer 1 start, Timer 1 end, Timer 2 start, Timer 2 end
  (Calc, Charge and Settings defaults), start → end order
  preserved. Slots shrink to fit phone width with no overflow;
  a disabled timer's fields stay in the row greyed/disabled so
  it never reflows. Tapping a field still enlarges the combined
  Timeline+Wheel picker to the full row width (one at a time in
  the row); Done shrinks it back.
- Slider lag fix: dragging a battery % slider no longer runs the
  full recalculation + Result/timeline/cheapest render (plus the
  Charge render from Calc) on every input event. The number and
  % label update immediately; the heavy render is debounced
  during the drag (leading render, trailing after a 140 ms
  pause, 600 ms max wait) and flushed immediately on release,
  so the final value renders at once. Closed time pickers also
  no longer rebuild their timeline/legend/wheels on every
  render — that happens on open.
  Charge page % labels added to match Calc.
- versionName 3.7.2, versionCode 32, build stamp
  `20261220-03-07-rev02`. Same package/signing key; data preserved.

## v3.7 rev01 — 2026-12-20
- Fix (ken found, screenshot 11:48 AWST): car-timer range pickers
  showed end before start. The combined Timeline+Wheel picker was
  inserted after the whole timer row, so for a row holding both
  start and end selects the end picker landed first — Timer 1 set
  as 09:05–14:47 / Timer 2 as 23:05–05:50 was stored and shown
  reversed (14:47–09:05 / 05:50–23:05), pushing the predicted
  start and cost wrong. Pickers now insert inside the row after
  their own minute select, keeping start → end order on Calc,
  Charge and Settings timer defaults; expanded panel takes the
  full row width. Note: timer ranges saved under the reversed UI
  keep their stored values — check and re-enter them once after
  updating if they look swapped.
- Result no longer appends a duplicate summary "Follow car timer"
  after the per-timer labels.
- Charging timeline blocks out outside-car-timer periods with a
  dark diagonal hatch, border and ⊘ label, legend "Outside car
  timer — not charging" (trilingual), in all colour modes. Dark
  hatch avoids clashing with red peak tariff / >35°C and purple
  manual pause; overtime gaps outside the timer are blocked too.
- Regression tests with ken's exact windows (same-day
  09:05–14:47, overnight 23:05–05:50, union pause 14:47–23:05).
- versionName 3.7.1, versionCode 31, build stamp
  `20261220-03-07-rev01`. Same package/signing key; data preserved.

## v3.7 — 2026-12-20
- Shipped early at ken's request ("直出3.7", 10:46 AWST), native
  first. versionName 3.7.0, versionCode 30, build stamp
  `20261220-03-07-rev00`. Same package id and signing key;
  existing settings/history/session/calibration data preserved.
- Finish stops the timer immediately: tapping Finish charge freezes
  the countdown, elapsed time, live kWh/cost, status line and
  timeline at that moment while the finish review is open (and the
  session ends on Save). The freeze moment persists with the
  session, so reopening the app mid-review stays frozen; Back to
  charging unfreezes and resumes. The final log calculation is
  unchanged — it still uses the actual end time / final % / charger
  kWh edited in the review.
- Pause/Resume button during an active session (no confirmation;
  not shown while idle or scheduled-waiting). Paused time is
  excluded from elapsed, live kWh/cost, % gain, predicted finish
  (which shifts by the pause), finish-review and History-edit
  calculations, on top of followed car-timer gaps. Live data and
  the countdown freeze while paused; the timeline shows the manual
  pause gap in purple stripes, distinct from car-timer pauses.
  Finish and calibration alarms are suspended on pause and reset
  on resume at the shifted times. History records store the paused
  duration and intervals, show them, and export a `paused_minutes`
  CSV column (old CSVs without it still import). Log % is disabled
  while paused so logged times stay accurate — resume first.
  Cancel and Finish stay available while paused, and the paused
  state survives closing/reopening the app. Trilingual labels.
- Temperature-aware charging: current outdoor temperature plus
  hourly forecast from Open-Meteo (no API key), refreshed about
  every 20 minutes and cached for offline use (stale data is
  labelled). Location comes from the device when allowed,
  otherwise the Settings postcode (Perth 6000 default, coarse
  on-device coordinates); coordinates are rounded and kept on the
  device only. Calc and Charge show the current temperature
  (green below 30°C, amber 30–35°C, red above 35°C) with advice,
  tonight's cool-down below 30°C with a suggested start time, and
  battery guidance (20–30°C ideal, 15–35°C ok, above 35°C caution,
  above 40°C avoid). While charging, a push alert (id 1007) fires
  if it is above 35°C, or is scheduled at the first forecast hour
  above 35°C inside the session. Trilingual.
- Time-bar colour mode in Settings (persisted): Temperature
  (hourly temperature colours), Synergy plan (tariff bands), or
  Hybrid (tariff bar with a temperature strip under it; default).
  Applies to the charging timeline and the time-picker timeline,
  with the legend following the mode. Without forecast data the
  bars fall back to tariff colours.

## v3.6 — 2026-12-20
- Alarm split: Calc reminders are now Preparation +
  Start charge only — the Calc finish reminder is removed from the
  buttons, scheduling and .ics export, and setting/cancelling Calc
  reminders never cancels a Charge session finish alarm.
- The finish alarm now lives visibly on the Charge page: a Finish
  alarm toggle (default on, remembered; usable during a session)
  plus a status line following the session predicted finish. Idle,
  it shows the predicted finish from the Charge values and updates
  as target/time change; during a session it follows the predicted
  finish recalculated from the last Log % (per-timer Follow/Ignore
  respected), rescheduling cleanly on Log %/Undo and on toggle.
  Single notification id (1005, existing channel); the pre-v3.6
  finish id (1003) is cancelled on every finish (re)schedule and on
  finish/cancel, and a stale Calc finish reminder is cleared on
  upgrade when no session is active, so there are no duplicate
  finish alerts. Finish-save and Cancel clear preparation, start,
  finish, calibration and status alerts.
- Calibration milestone push stays automatic during a session
  (roughly every 10% of charging time, unchanged); the Charge page
  now shows its status — next automatic check %/time, or the
  automatic explanation when idle — in English / 繁體中文 / 日本語.
- Live data on the Charge page during a session, under the
  countdown/elapsed: estimated kWh into battery, estimated kWh
  from the wall and estimated cost so far, accumulated by tariff
  band from the session start and updated every second. Followed
  car-timer gaps pause accumulation; overtime past the predicted
  finish keeps counting; a scheduled-waiting session shows zero
  with a not-started note. Labelled "Live — so far" (即時 — 到
  目前為止 / ライブ — ここまで), distinct from the predicted
  Result above.
- versionName 3.6.0, versionCode 29, build stamp
  `20261220-03-06-rev00`. Same package id and signing key;
  existing settings/history/session/calibration data preserved.

## v3.5 — 2026-12-19
- Shipped early at ken's request ("而家得閒 可出3.5", 22:55 AWST),
  ahead of the midnight batch; queue cleared so 00:00 stays silent.
  versionName 3.5.0, versionCode 28, build stamp
  `20261219-03-05-rev00`. Existing data preserved.
- Charge page when not charging (idle and scheduled-waiting): Log %
  button, Car now % and Charger kWh inputs are shown disabled/greyed
  instead of hidden; they enable only once charging is active.
- Only pressing Log % on the Charge page also creates a Calibration
  entry (time, %, LCD kWh if entered, mode none so eco/non-eco stats
  are not polluted); Undo last removes the mirrored entry; Finish
  review and Calibration-page entries do not mirror Log %.
- Finish review Eco / Non-eco selector (default last used), saved and
  shown on the History record, editable in History edit, carried into
  any finish-created calibration entry, CSV `eco_mode` column (old
  CSVs still import).
- Calibration entries collapse Year > Month > Week like History,
  default collapsed to week, counts per group, zebra inside,
  edit/delete-with-confirmation unchanged.
- Short labels: "Battery now %" / "Battery at start %" and
  "Charge to %" （而家電量／開始時電量、充到; 日本語 equivalents),
  Calc and Charge.
- Slidebar −/+ step buttons: small round buttons at the slider ends,
  same row height, slider narrower, 1% per tap clamped 0–100, synced
  with the number input, disabled follows lock/idle; Calc and Charge
  now both have battery sliders.
- Follow/Ignore car-timer behaviour is now per timer: Timer 1 and
  Timer 2 each have their own choice, shown only when that timer is
  enabled. Only followed timers pause charging; ignored timers warn
  to disable them in the car; both ignored = continuous. Graph,
  session, History and CSV (`Timer 1: follow; Timer 2: ignore`)
  record per-timer behaviour; old global setting migrates to both.
- Combined Timeline+Wheel time picker replaces the hour/minute
  dropdowns (no ±1 buttons): compact band-coloured time, tap to
  enlarge, Done shrinks; big time coloured by the selected plan's
  tariff band with band name/rate, Timeline drag over the plan's
  bands with a legend below (range, name, c/kWh), Wheel scroll-centre
  auto-selects and syncs both ways; 24-hour always, presets remain,
  lock states respected.

## v3.4 rev02 — 2026-12-19
- Fix (ken found): in Calc "Start + Finish" mode, tapping a time
  preset (Now / 21:05 / 23:05) jumped back to Start mode. Presets
  now never switch mode in Start + Finish: both preset rows are
  shown (labelled Start at / Finish at), start presets
  (Now / 21:05 / 23:05 / 09:05) set only the start time, finish
  presets (14:55 / 05:55 / 07:30) set only the finish time (next
  occurrence of that time after the start, so an overnight finish
  lands the next morning). Start at / Finish by modes keep their
  existing single-row preset behaviour; Charge page unchanged.
- The initial-% field is now labelled dynamically on Calc and
  Charge: "Current battery level %" when charging starts now or
  in Start + Finish mode, "Battery level at start %" for a planned
  future start （而家電量 %／開始時電量 %;
  現在のバッテリー残量 %／開始時のバッテリー残量 %).
- Clone-to-Charge button on Calc is disabled/greyed while a
  charging session is active, with a trilingual hint
  (English / 繁體中文 / 日本語) explaining why, so cloning cannot
  overwrite Charge page values mid-session. It re-enables when
  the session finishes or is cancelled.
- Shipped early on 2026-12-19 at ken's request as a rev02 build
  ahead of the midnight batch (the other queued items stay queued
  for v3.5). versionName 3.4.2, versionCode 27, build stamp
  `20261219-03-04-rev02`. Existing data preserved.

## v3.4 rev01 — 2026-12-19
- Calc page third time mode "Start + Finish" (開始 + 完成 /
  開始 + 終了): fixed start and finish times, no target % input;
  derives charging duration (charging vs paused under Follow car
  timer), energy into battery, % gained and end %, range added and
  total cost with band breakdown, with the timeline graph. Caps at
  100%: if full before the finish time, shows the time it reached
  full and the remainder is idle at no extra cost. Clone to Charge
  uses the computed end % as target (Charge page stays Start at).
  Mode and finish time persist; reminders use the computed end %
  (finish reminder at full time when capped).
- Shipped early on 2026-12-19 at ken's request as a rev01 build
  ahead of the midnight batch (the other queued items stay queued
  for v3.5). versionName 3.4.1, versionCode 26, build stamp
  `20261219-03-04-rev01`. Existing data preserved.

## v3.4 — 2026-12-19
- Car-timer behaviour choice on Calc and Charge (Calc gains its own
  Timer 1 / Timer 2 toggles + editable ranges preset from Settings,
  persisted; clone-to-Charge copies timer state + behaviour):
  "Follow car timer" (default when any timer is enabled) counts
  charging only inside the enabled window(s) — gaps pause it and
  predicted finish/cost are recalculated (timer 23:00–07:00, start
  set 22:00, 5h charge finishes 04:00, not 03:00; gap between
  Timer 1 and Timer 2 handled; finish-by walks backwards through
  windows, actual finish can land before a deadline inside a gap).
  "Ignore car timer" (subtext "I'll disable it in the car")
  calculates continuously from the set start and the warning
  explicitly reminds you to disable the timer in the car.
  繁體中文（跟車 timer／唔跟車 timer，我會喺車入面 disable）and
  日本語 wording included. Graph shows paused gaps as grey hatched
  segments; duration shows charging + paused time; cheapest-start,
  session predicted finish/%, overtime and finish-review cost all
  respect the stored behaviour. Behaviour is persisted per
  session/record, shown in History, and carried in CSV
  `car_timer_behaviour` (old CSVs still import; old sessions keep
  continuous behaviour).
- Active-session lock on the Charge page: while charging, every
  Charge-page control is disabled/greyed except Finish charge,
  Log %, Car now % input, Charger kWh (LCD) input and Cancel.
  Tab navigation still works, Calc is not locked, finish-review
  controls unlock while the review is open, and everything unlocks
  on finish/cancel.
- Shipped early on 2026-12-19 at ken's request, ahead of the
  midnight batch. Build stamp `20261219-03-04-rev00`. Existing
  settings/history/session/calibration data preserved.

## v3.3 — 2026-12-19
- Car charge Timer 1 and Timer 2 can both be enabled at the same time
  (ZE1): the Charge page's Timer 1 / Timer 2 / Off three-way choice is
  replaced by two independent on/off toggles (both may be on; both off
  = no car timer). Each timer keeps its own editable range on the
  Charge page, preset from Settings.
- The Charge timeline draws both enabled timer windows (one row each;
  a window outside the bar scale shows as a dashed chip at the edge),
  and warnings use the union of the enabled windows: they fire only
  where the planned charge falls outside every enabled window
  (late start, pause between windows, or a window ending before the
  predicted finish with no later enabled window covering it).
- Session and History records store which timer(s) were enabled;
  v3.2 single-timer charge values, sessions and records migrate
  gracefully, and CSV `car_timer` reflects both timers
  (`Timer 1 23:00-06:00; Timer 2 09:05-14:55`, import supported).
- Fixed a crash in finish review / calibration result when no charger
  LCD kWh was entered (null SoH estimate).
- Build stamp `20261219-03-03-rev00`. Existing
  settings/history/session/calibration data preserved.

## v3.2 — 2026-12-18
- Five pages in ken's order: Calc / Charge / History / Settings /
  Calibration. Calc is a pure calculator; session controls (Charge
  now / Finish / Cancel, timer, log %, finish review) moved to the
  Charge page, which has its own independent values.
- Clone button on Calc copies its values (% / A / V / plan / planned
  time) to the Charge page and jumps there; editing Charge afterwards
  does not change Calc (clone, not auto-sync).
- Leaf ZE1 dual car timers: Settings stores Timer 1 / Timer 2 default
  windows (defaults 23:00–06:00 and 09:05–14:55, editable); Charge
  page picks Timer 1 / Timer 2 / Off per session with the range shown
  and editable on the spot. Timer window is drawn on the Charge
  timeline, warnings show if the car would start late / stop before
  the predicted finish / the window has ended, and the session and
  History record (plus CSV `car_timer` column) store which timer was
  used.
- Charge now with a planned start >5 min ahead now shows a custom
  3-button dialog: Planned time / Start now / Cancel (Cancel = no
  record), replacing the OK/Cancel confirms.
- Dynamic header: car name (Settings) + nominal capacity + actually
  selected electricity plan, updating immediately; no longer hardcoded.
- Voltage is a dropdown of common world voltages (100/110/120/208/
  220/230/240 V) plus Custom manual entry, on Calc and Charge.
- Build info pinned to the very bottom of Settings, separated from
  the setting items: `EV Calc · Build 20261218-03-02-rev00`.
- Shipped early on 2026-12-18 at ken's request, ahead of the midnight
  batch. Existing settings/history/session/calibration data preserved.

## v3.1 — 2026-12-18
- Charge now vs planned time: if the planned start (start-at, or the
  computed start in finish-by mode) is more than 5 minutes ahead,
  Charge now asks — start recording now, or at the planned time
  (scheduled session: waiting status, "starts in HH:MM:SS" countdown,
  prep/start/finish alerts from the session window). While a session
  is active, the result detail and timeline follow the session window
  instead of the calculator's planned window.
- Overtime counts into the total: past the planned finish, the cost
  breakdown gains an Overtime row (kWh + cost) and Total cost becomes
  planned + overtime, labelled "incl. overtime".
- SoC % shown to 2 decimal places everywhere predicted/final/
  calibration (e.g. 89.02%); stored final % rounded to 2dp.
- Calibration sanity: efficiency over 100%, or a SoH estimate more
  than 15 points from the current setting, shows a warning to check
  initial/final % and LCD kWh, and Apply is hidden for those values.
- History defaults to collapse at week level: year/month/week headers
  with totals visible, records (including the current week) hidden
  until the week is tapped.
- Settings footer build stamp: `EV Calc · Build 20261218-03-01-rev00`
  (YYYYMMDD-major-minor-revXX).

## v3.0 — 2026-12-18
- New app icon: split design, EV car on the left, calculator on the
  right, lightning bolt joining them. Source icon at `assets/icon.png`;
  Android launcher icons (legacy, round and adaptive foreground) updated
  at all densities.
- History and Calibration records: high-contrast zebra striping
  (stronger tint plus left border) in both light and dark themes.

## v2.9 — 2026-12-18
- Renamed to **EV Calc** (not Leaf-only; clearly a calculator). Package id
  unchanged, so installing over v2.8 keeps all data.
- Consumption unit setting: kWh/100km or km/kWh for input and display,
  stored internally as kWh/100km.
- Calibration after-charging entries can record charge start %; the
  efficiency/SoH hint uses it (instead of the previous entry) and now has
  Apply buttons. Calibration CSV gains a `start_pct` column.

## v2.8 — 2026-12-18
- 日本語 added: language selector English / 繁體中文 / 日本語.
- New Calibration page: log battery % + range left (km) + Eco / Non-eco,
  optional charger kWh after charging; edit per entry, delete with
  confirmation; per-mode km-per-% stats and 80%/100% range estimate;
  calibration CSV export/import.

## v2.7 — 2026-12-18
- History zebra striping.
- Range left (km) entry in Finish review and History edit; CSV column.
- Third page: Settings, with language selector English / 繁體中文;
  advanced settings moved there.

## v2.6 — 2026-12-18
- Charging time bar extends into overtime past planned finish, with
  hatched overtime segments and planned-finish tick.

## v2.5 — 2026-12-17
- Finish review/edit before saving a record.
- History records editable.

## v2.4 — 2026-12-17
- Ongoing lock-screen charging status notification.

## v2.3 — 2026-12-17
- Time-bar now-marker alignment fix.
- History CSV import.

## v2.2 — 2026-12-17
- History Year > Month > Week collapse with totals.
- Cancel session confirmation; Charge now auto-sets finish alert;
  countdown timer; time-bar now marker.

## v2.1 — 2026-12-17
- Battery % slidebars synced with number inputs.
- Preset-row display bug fix.

## v2.0 — 2026-12-17
- Charger LCD kWh entry; efficiency / SoH calibration with Apply buttons.

## v1.9 — 2026-12-17
- Delete confirmation; seconds timer; free-form calibration logging
  during a session with milestone reminders.

## v1.8 — 2026-12-17
- History monthly totals; CSV export.

## v1.7 — 2026-12-17
- Mode-dependent time presets; red Charge now button; History logbook.

## v1.6 — 2026-12-17
- Custom 24-hour date/time picker.

## v1.5 — 2026-12-17
- Charging timeline bar segmented by tariff band.
- APK filenames include version from this release.

## v1.4 — 2026-12-17
- High-importance reminder channel (Do Not Disturb override option).

## v1.3 — 2026-12-17
- Fixed reminder scheduling (missing native bridge in manual assembly).

## v1.2 — 2026-12-17
- Amp presets 6A / 8A / 10A / 15A / 16A / 32A.

## v1.1 — 2026-12-17
- Fixed Capacitor plugin loading so reminders work on device.

## v1.0 — 2026-12-17
- First APK: current/target %, amps/volts, start-at / finish-by,
  Synergy plan cost breakdown, cheapest start, preparation/start/finish
  reminders.
