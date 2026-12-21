/* EV Calc UI + reminders.
   Native notifications use @capacitor/core's registerPlugin (bundled as
   www/capacitor.js, loaded before this file) to create the
   LocalNotifications proxy; without it window.Capacitor.Plugins stays
   empty inside the app. Same files run in a browser and inside the app. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var STORAGE_KEY = 'ev-charge-settings-v1';
  var SESSION_KEY = 'ev-charge-active-session-v1';
  var HISTORY_KEY = 'ev-charge-history-v1';
  /* v3.6 alarm split: Calc owns preparation + start only (1001/1002).
     The Charge-page finish alarm is the single id 1005; 1003 was the
     pre-v3.6 finish id (Calc set + session set) and is only ever
     cancelled now, so an upgraded session can never double-alert. */
  var CALC_NOTIF_IDS = [1001, 1002]; // preparation, start (Calc)
  var LEGACY_FINISH_NOTIF_ID = 1003; // pre-v3.6 finish (cancel-only)
  var MILESTONE_NOTIF_ID = 1004; // calibration next-10% reminder
  var FINISH_NOTIF_ID = 1005; // Charge-page finish alarm (single id)
  var STATUS_NOTIF_ID = 1006; // ongoing charging status (lock screen)
  var lastStatusMinute = -1;
  var CALIBRATION_KEY = 'ev-charge-pending-calibration-v1';
  var CAL_LOG_KEY = 'ev-charge-calibration-log-v1'; // v2.8 calibration page
  var CHARGE_KEY = 'ev-calc-charge-values-v1'; // v3.2 Charge page values (independent of Calc)
  var FINISH_ALARM_KEY = 'ev-calc-finish-alarm-v1'; // v3.6 finish alarm on/off pref (default on)
  var TEMP_NOTIF_ID = 1007; // v3.7 charging above 35°C alert
  var WEATHER_KEY = 'ev-calc-weather-v1'; // v3.7 cached Open-Meteo data (local only)
  var WEATHER_PREF_KEY = 'ev-calc-weather-pref-v1'; // geo vs postcode source
  var COLLAPSE_KEY = 'ev-calc-collapse-v1'; // v3.7 rev02 section collapse prefs

  var FIELDS = ['initialPct', 'targetPct', 'amps', 'volts', 'nominalKwh',
    'sohPct', 'efficiencyPct', 'capKw', 'consumption', 'consumptionUnit', 'planId', 'prepMinutes', 'language', 'carName',
    'carModel', 'providerId', 'customRateCents',
    'barColourMode', 'weatherPostcode',
    // v3.9: rotation + initial odometer (record only, unset default)
    'rotationMode', 'initialOdometerKm', 'initialOdometerDate'];
  var VOLTAGE_PRESETS = [100, 110, 120, 208, 220, 230, 240];

  /* ---------- i18n: English (default) / Traditional Chinese ---------- */
  var I18N = {
    en: {
      sub:'Nissan Leaf ZE1 40kWh · Synergy rates (from 1 Jul 2026, inc. GST)',
      tabCalculator:'Calc', tabCharge:'Charge', tabHistory:'History', tabSettings:'Settings',
      cloneToCharge:'⧉ Use these values on Charge page',
      cloneDisabledHint:'Charging in progress — clone is disabled so it cannot overwrite the Charge page values mid-session. Finish or cancel the session to clone again.', custom:'Custom…',
      carModel:'Car model',
      carModelHint:'Picking a model fills in nominal battery capacity, AC charge limit and consumption below (and the car name). You can still tweak every value manually afterwards; Custom fills nothing.',
      provider:'Electricity provider', providerSynergy:'Synergy',
      providerCustom:'Custom flat rate', planCustom:'Custom flat rate',
      customRate:'Custom flat rate (¢/kWh)',
      providerHint:'Synergy (default) keeps the Home Plan / Midday Saver / EV Add On plans and rates. Custom charges one flat rate all day on Calc and Charge.',
      carName:'Car name (shown at top)', carTimers:'Car charge timers (Leaf ZE1 defaults)',
      carTimersHint:"Default windows for the car's two charge timers. Tick Timer 1 and/or Timer 2 per session on the Charge page (both can be on).",
      carTimer:'Car charge timers (Leaf ZE1)', timerOff:'Off', timerWindow:'Timer window (24h)',
      noCarTimer:'No car timer',
      timer1Start:'Timer 1 start', timer1End:'Timer 1 end',
      timer2Start:'Timer 2 start', timer2End:'Timer 2 end',
      timerHint:'Tick either or both — both can be on at once; both off = no car timer. Defaults come from Settings; edit here for this session only. The car only charges inside the enabled windows.',
      followTimer:'Follow car timer', followTimerHint:'Charging pauses outside the timer window. Finish time and cost are recalculated.',
      ignoreTimer:'Ignore car timer', ignoreTimerHint:"I'll disable it in the car. Calculate from the set start time.",
      pausedLabel:'Paused (car timer)', pausedFor:'paused {time} (car timer)', outsideTimerLabel:'Outside car timer — not charging', outsideTimerShort:'⊘ not charging',
      timerBehaviourLabel:'Timer behaviour',
      chargePageHint:'These values are independent from the Calc page — clone from Calc, then adjust here. Charge now records using the values on this page.',
      dlgPlanned:'🕐 Planned time ({time})', dlgNow:'⚡ Start now',
      dlgText:'Planned start is {time}. Record from the planned time, start now, or cancel (no record)?',
      initialPct:'Initial charge %', initialPctCurrent:'Battery now %', initialPctAtStart:'Battery at start %', targetPct:'Charge to %',
      target80:'Charge to 80%', target100:'Charge to 100%', modeNone:'Not recorded', done:'Done',
      current:'Current (A)', voltage:'Voltage (V)', timeMode:'Time mode',
      startAt:'Start at', finishBy:'Finish by', startFinish:'Start + Finish', finishAt:'Finish at',
      endPct:'End charge %', pctGained:'Charge gained', fullAt:'Full (100%) at', idleLabel:'Idle (already full)', idleFor:'idle {time} (already full)', windowHint:'Fixed start and finish — end % is calculated for you.', date:'Date', hour:'Hour (24h)',
      minute:'Minute', now:'Now', plan:'Electricity plan',
      prepReminder:'Preparation reminder (before start)',
      min5:'5 minutes before', min10:'10 minutes before', min15:'15 minutes before',
      advanced:'Advanced settings', language:'Language',
      nominal:'Battery capacity, nominal (kWh)', soh:'Battery health SoH %',
      efficiency:'Charging efficiency %', cap:'Car charge limit (kW)',
      consumption:'Consumption (kWh/100km)', consumptionKm:'Consumption (km/kWh)', consumptionUnit:'Consumption unit',
      calStartPct:'Charge start % (optional, after charging)', calStartError:'Charge start % must be 0–100 and below battery %, or leave it blank.',
      applyEffHint:'Apply efficiency {eff}%', applySohHint:'Apply SoH {soh}%',
      appliedEff:'✅ Charging efficiency updated to {eff}% (calibration hint).', appliedSoh:'✅ Battery SoH updated to {soh}% (calibration hint).',
      advHint:'Defaults: 40kWh × 92% SoH = 36.8kWh usable; 90% efficiency; Leaf AC limit 6.6kW; consumption 15kWh/100km. All editable and saved automatically.',
      cancel:'✕ Cancel', cancelPlain:'Cancel',
      calHint:'Optional calibration: check the car whenever you like and log whatever % it shows — it does not need to be a round 10%. Your phone will buzz roughly every 10% worth of charging time as a reminder, so you do not need to keep watching. Once or twice is enough — it calibrates the real charging efficiency. If your charger has an LCD, also enter its cumulative kWh reading: that gives the actual wall energy and an estimated battery SoH.',
      carNow:'Car now %', chargerKwh:'Charger kWh (LCD, optional)',
      rangeLeft:'Range left (km, optional)', undoLast:'Undo last',
      reviewTitle:'Review before saving',
      reviewHint:'Charging may have stopped earlier or later than predicted. Edit the actual finish details below — duration, kWh and cost recalculate live. Nothing is saved until you tap Save record.',
      actualEnd:'Actual end time (24h)', finalPct:'Final charge %',
      saveRecord:'💾 Save record', backCharging:'← Back to charging',
      result:'Result', reminders:'Reminders',
      remindHint:'Two reminders from Calc: preparation (before plugging in) and charging start. The finish alarm lives on the Charge page and follows the actual session. The app uses system notifications; in a browser you can download an .ics file to add them to your calendar.',
      setReminders:'🔔 Set preparation + start reminders',
      downloadIcs:'📅 Download .ics calendar file', cancelReminders:'Cancel preparation + start',
      finishAlarm:'Finish alarm',
      finishAlarmOn:'🔔 Finish alarm on — {time} (target {pct}%). It follows the session predicted finish and updates if you log %.',
      finishAlarmOff:'🔕 Finish alarm off — predicted finish {time} (target {pct}%). Tick Finish alarm to be alerted.',
      finishAlarmIdle:'🔔 Finish alarm will be set for {time} (target {pct}%) when you start charging. It follows the values above.',
      finishAlarmIdleOff:'🔕 Finish alarm is off — predicted finish {time} (target {pct}%). Tick Finish alarm before starting to be alerted.',
      finishAlarmPast:'🔔 Finish alarm time {time} (target {pct}%) has passed.',
      finishAlarmNoTime:'Finish alarm follows the predicted finish once the values above give a valid charge.',
      calibrationAutoNext:'🔋 Calibration reminder is automatic: next check around {pct}% at {time} (roughly every 10% of charging time, no need to watch). Log % whenever you check the car.',
      calibrationAutoIdle:'🔋 Calibration reminder is automatic during a session: it buzzes roughly every 10% of charging time so you do not need to keep watching.',
      calibrationAutoDone:'🔋 Calibration reminder: no further automatic check needed for this session.',
      liveSoFar:'Live — so far', liveBatteryKwh:'Est. into battery', liveWallKwh:'Est. from wall', liveCost:'Est. cost so far',
      liveHint:'Estimated from charging time so far (timer pauses excluded) — the Result above is the full-session prediction.',
      liveWaiting:'Not started yet — live kWh and cost start counting at {time}.',
      pauseCharge:'⏸ Pause', resumeCharge:'▶ Resume',
      pausedManualLabel:'Paused (manual)', pausedManualFor:'paused {time} (manual)',
      pausedStatus:'⏸ Paused since {time} · paused {elapsed} · elapsed {charging} (paused time excluded). Tap Resume to continue.',
      pausedAlarm:'⏸ Paused — finish and calibration alarms are suspended and will be reset when you resume. Predicted finish shifts by the pause.',
      logPausedHint:'⏸ Paused — Log % is disabled while paused so the logged time stays accurate. Resume first, then log %.',
      finishedFrozen:'⏹ Finished at {time} — timer stopped. Reviewing finish details, nothing saved yet.',
      tempTitle:'🌡️ Temperature',
      barColourMode:'Time bar colours', colourTemperature:'Temperature',
      colourSynergy:'Synergy plan', colourHybrid:'Hybrid (both)',
      weatherPostcode:'Weather postcode (fallback)',
      useLocation:'📍 Use my location', refreshWeather:'↻ Refresh weather',
      weatherHint:'Outdoor temperature from Open-Meteo (no account). Location is rounded and kept on this device only; if location is denied, the postcode above is used (Perth by default).',
      tempNow:'Now {temp}°C', tempUnavailable:'Temperature unavailable (offline?) — showing tariff colours. Advice: 20–30°C ideal, 15–35°C ok, above 35°C caution, above 40°C avoid charging if you can.',
      tempIdeal:'✅ 20–30°C is ideal for charging.',
      tempOk:'🟢 OK for charging (15–35°C is fine; 20–30°C ideal).',
      tempCaution:'🟠 Above 35°C — caution: charging adds heat. Consider waiting for cooler weather or a lower current.',
      tempAvoid:'🔴 Above 40°C — avoid charging if you can; heat ages the battery fastest.',
      tempCold:'🔵 Cold (below 15°C) — charging is slower; 20–30°C is ideal.',
      tempGuidance:'Battery guidance: 20–30°C ideal · 15–35°C ok · above 35°C caution · above 40°C avoid.',
      tempCoolTonight:'🌙 Cools below 30°C around {time} ({temp}°C) — suggested start {start}.',
      tempAlreadyCool:'🌙 Already below 30°C — good time to charge.',
      tempNoCooldown:'🌙 No drop below 30°C in the next 24 hours in the forecast.',
      tempUpdated:'Updated {time} · {source}{stale}',
      tempStale:' · cached (offline/stale)',
      tempSourceGeo:'your location', tempSourcePostcode:'postcode {postcode} ({label})',
      tempDenied:'Location denied/unavailable — using postcode {postcode} instead.',
      tempAlertTitle:'🌡️ Hot — above 35°C while charging',
      tempAlertBody:'It is {temp}°C outside while charging. Consider pausing or lowering the current; above 40°C avoid charging if you can.',
      legendTempGreen:'Below 30°C', legendTempAmber:'30–35°C', legendTempRed:'Above 35°C',
      tempStripLabel:'Temperature',
      milestoneTitle:'🔋 Calibration check',
      milestoneBody:'Car should be around {pct}% now — check the display and log the % in EV Calc.',
      finishAlarmBody:'Predicted finish {time} (target {pct}%). Tap Finish charge in EV Calc to save the session.',
      historyTitle:'Charging history', editTitle:'Edit charging record',
      editHint:'Duration, kWh and cost recalculate live. Nothing changes until you tap Save changes.',
      start24:'Start (24h)', end24:'End (24h)',
      exportCsv:'⬇ Export CSV', importCsv:'⬆ Import CSV',
      clearHistory:'Clear all history', saveChanges:'💾 Save changes',
      footer:'With Synergy, cost is split across its time bands (rates from 1 Jul 2026, inc. GST); a Custom provider uses your flat rate all day. Charging slows down near full (especially above 80%), so times are estimates.',
      selected:'Selected: {time} (24-hour)',
      start:'Start', finish:'Finish', duration:'Duration',
      energyBattery:'Energy into battery', usable:'usable capacity',
      wallEnergy:'Wall energy', capped:' (limited by car charge limit)',
      rangeAdded:'Range added', approx:'approx.', totalCost:'Total cost',
      timeBand:'Time band', rate:'Rate', energy:'Energy', cost:'Cost',
      cheaper:'💡 <b>Cheaper start time:</b> start {time}, cost {cost}, saving {saving}',
      useTime:'Use this time',
      cheapestOk:'✅ Your chosen time is already the cheapest ({cost}).',
      notEnough:'⚠️ Not enough time to finish by then — start earlier or lower the target charge.',
      timeline:'Charging timeline', overtime:'Overtime (striped)',
      overtimeRow:'Overtime', totalCostOvertime:'Total cost (incl. overtime)',
      calWarning:'⚠️ This calibration looks wrong (efficiency over 100% or SoH far from your setting) — check the initial %, final % and charger LCD kWh. Apply is disabled for impossible values.',
      scheduled:'Scheduled · starts in {time}', waitingStart:'Waiting to start {time} · {amps}A × {volts}V.',
      startsIn:'starts in {time} · planned start {start}',
      chargeNow:'⚡ Charge now', finishCharge:'⏹ Finish charge',
      logNow:'Log % now',
      chargeHint:'Records the actual session using the amps, volts and plan above. Tap Finish charge to review/edit the actual end time, final % and charger kWh before saving, or Cancel to discard. The Finish alarm below follows the session predicted finish.',
      remaining:'remaining · predicted finish {time}',
      overFinish:'over predicted finish {time}', elapsedLabel:'elapsed',
      chargingSince:'Charging since {time} · elapsed {elapsed} · {amps}A × {volts}V.',
      reviewing:' Reviewing finish details — nothing saved yet.',
      tapFinish:' Tap Finish charge to review before saving.',
      predictedNow:'Predicted now ≈ {pct}% (last logged {last}% at {time}). Enter whatever % the car shows.',
      sessions:'Sessions', totalWall:'Total wall energy', monthly:'Monthly totals',
      chargeTime:'Charge time', chargeLevel:'Charge level',
      intoBattery:'Into battery (est.)', price:'Price', calibration:'Calibration',
      edit:'Edit', del:'Delete', weekOf:'Week of Mon {d} {m}',
      noHistory:'No charging sessions recorded yet. Tap Charge now on the Calculator page to start one.',
      rangeLeftLabel:'Range left',
      prepTitle:'🔌 Get ready to charge',
      prepBody:'Charging starts in {min} minutes — plug in now (target {pct}%)',
      startTitle:'⚡ Charging started',
      startBody:'Leaf is charging, expected to finish {time}',
      finishTitle:'✅ Charging finished',
      finishBody:'Reached target {pct}%, cost approx. {cost}',
      setOk:'✅ Set {n} reminders: {times}',
      cancelOk:'✅ Preparation + start reminders cancelled. The Charge-page finish alarm is unchanged.',
      savedHistory:'✅ Saved to History: {range}, {from}% → {to}%, {kwh} kWh (wall), {cost}.',
      tabCalibration:'Calibration', calTitle:'Calibration log',
      calPageHint:'Log the dash battery % and range left any time — daily, or after charging (add the charger kWh then). Always pick Eco or Non-eco: the dash range estimate differs by mode, so the two are kept separate. Range and kWh are optional; leaving them blank does not affect your existing calibration.',
      addEntry:'Add entry', editEntry:'Edit entry', calWhen:'Date & time (24h)',
      batteryPct:'Battery %', driveMode:'Range estimate mode',
      modeEco:'Eco', modeNonEco:'Non-eco', entryType:'Entry type',
      typeDaily:'Daily check', typeAfter:'After charging',
      calChargerKwh:'Charger kWh for this charge (optional)',
      noteOptional:'Note (optional)',
      exportCalCsv:'⬇ Export calibration CSV', importCalCsv:'⬆ Import calibration CSV',
      noCalEntries:'No calibration entries yet. Log battery % + range left above, Eco or Non-eco.',
      calStatsTitle:'Range estimate by mode',
      insufficient:'Not enough data yet ({n} sample(s) with % and km — need at least 2).',
      kmPerPct:'Average (median) km per %', estRange80:'Estimated range at 80%',
      estRange100:'Estimated range at 100%', samples:'Samples',
      kwhHint:'kWh hint: {from}% → {to}% with {kwh} kWh from charger',
      effHint:'efficiency ≈ {eff}%', sohHint:'SoH ≈ {soh}%',
      deleteCalConfirm:'Delete calibration entry ({label})?',
      calSaved:'✅ Calibration entry saved.', calUpdated:'✅ Calibration entry updated.',
      calDeleted:'Calibration entry deleted.',
      calPctError:'Battery % must be 0–100.',
      calKmError:'Range left must be 0 or more, or leave it blank.',
      calKwhError:'Charger kWh must be 0 or more, or leave it blank.',
      rotation:'Screen rotation', rotationAuto:'Auto (follow device)',
      rotationPortrait:'Portrait', rotationLandscape:'Landscape',
      rotationHint:'Auto keeps the current behaviour. Portrait/Landscape lock the app that way (Android app; in a browser only where the browser allows it).',
      initialOdometer:'Initial odometer (km)',
      initialOdometerDate:'Initial odometer date',
      initialOdometerHint:'Record only — shown in the History odometer summary. It does not affect consumption, efficiency or SoH calculations. Leave blank if you do not want it. Use the dash/cluster reading.',
      odometer:'Odometer', odometerOptional:'Odometer (km, optional)',
      odometerError:'Odometer must be 0 or more, or leave it blank.',
      odometerTitle:'Odometer summary', odoInitial:'Initial odometer',
      odoLatest:'Latest odometer', odoTotal:'Total since initial',
      odoDaysOwned:'Days owned', odoToToday:'to today',
      odoNoneYet:'No odometer entry yet — add one in Finish review or History edit.',
      odoUnset:'Set the initial odometer and date in Settings to see total km and days owned here.',
      odoNegative:'⚠️ Latest odometer is below the initial odometer — check the readings.',
      calLiveHint:'Date & time update live until you edit them. Editing stops the live update for this entry.',
      calEffWarning:'⚠️ Efficiency ≈ {eff}% (over 100%) — you can still add this as a record, but Apply efficiency/SoH stays disabled and it does not feed SoH. Check start %, battery % and charger kWh.',
      calTimeError:'Enter a valid date and time (24h).'
    },
    zh: {
      sub:'Nissan Leaf ZE1 40kWh · Synergy 電費（2026 年 7 月 1 日起，連 GST）',
      tabCalculator:'Calc', tabCharge:'Charge', tabHistory:'歷史紀錄', tabSettings:'設定',
      cloneToCharge:'⧉ 用呢啲數去 Charge 頁',
      cloneDisabledHint:'充電進行中 — clone 已停用，避免覆寫 Charge 頁嘅數。完成或者取消今次充電之後先可以再 clone。', custom:'自訂…',
      carModel:'車款',
      carModelHint:'揀車款會自動填下面嘅電池標稱容量、AC 充電上限同耗電量（同車名）。之後每個數值都可以再人手改；揀 Custom 就唔會填任何嘢。',
      provider:'電力供應商', providerSynergy:'Synergy',
      providerCustom:'自訂劃一電價', planCustom:'自訂劃一電價',
      customRate:'自訂劃一電價 (¢/kWh)',
      providerHint:'Synergy（預設）保留 Home Plan / Midday Saver / EV Add On 計劃同電價。自訂就係 Calc 同 Charge 全日用一個劃一電價。',
      carName:'車名（顯示喺頂）', carTimers:'車充電 timer（Leaf ZE1 預設）',
      carTimersHint:'部車兩個充電 timer 嘅預設時段。每次充電喺 Charge 頁剔 Timer 1 同／或 Timer 2（兩個可以同時開）。',
      carTimer:'車充電 timer（Leaf ZE1）', timerOff:'Off（唔用）', timerWindow:'Timer 時段 (24h)',
      noCarTimer:'冇用車 timer',
      timer1Start:'Timer 1 開始', timer1End:'Timer 1 結束',
      timer2Start:'Timer 2 開始', timer2End:'Timer 2 結束',
      timerHint:'剔其中一個或者兩個都得，兩個可以同時開；兩個都唔剔即係唔用車 timer。預設嚟自 Settings；喺度改只影響今次。部車只會喺已剔嘅時段入面充電。',
      followTimer:'跟車 timer', followTimerHint:'時段以外暫停充電，重新計完成時間同電費。',
      ignoreTimer:'唔跟車 timer', ignoreTimerHint:'我會喺車入面 disable，照 set 嘅時間計。',
      pausedLabel:'暫停（車 timer）', pausedFor:'暫停 {time}（車 timer）', outsideTimerLabel:'車 timer 時段外 — 唔充電', outsideTimerShort:'⊘ 唔充電',
      timerBehaviourLabel:'Timer 計法',
      chargePageHint:'呢頁啲數同 Calc 頁獨立 — 由 Calc clone 過嚟再喺度改。Charge now 用呢頁嘅數記錄。',
      dlgPlanned:'🕐 計劃時間 ({time})', dlgNow:'⚡ 而家開始',
      dlgText:'計劃開始時間係 {time}。用計劃時間記錄、而家開始，定係取消（唔記錄）？',
      initialPct:'開始電量 %', initialPctCurrent:'而家電量 %', initialPctAtStart:'開始時電量 %', targetPct:'充到 %', modeNone:'未記錄', done:'完成',
      target80:'充到 80%', target100:'充到 100%',
      current:'電流 (A)', voltage:'電壓 (V)', timeMode:'時間模式',
      startAt:'開始時間', finishBy:'完成時間', startFinish:'開始 + 完成', finishAt:'完成時間',
      endPct:'完成電量 %', pctGained:'充咗', fullAt:'充滿 (100%) 時間', idleLabel:'閒置（已充滿）', idleFor:'閒置 {time}（已充滿）', windowHint:'開始同完成時間固定，完成 % 會自動計出嚟。', date:'日期', hour:'小時 (24h)',
      minute:'分鐘', now:'而家', plan:'電費計劃',
      prepReminder:'準備提醒（開始前）',
      min5:'5 分鐘前', min10:'10 分鐘前', min15:'15 分鐘前',
      advanced:'進階設定', language:'語言',
      nominal:'電池容量，標稱 (kWh)', soh:'電池健康 SoH %',
      efficiency:'充電效率 %', cap:'車載充電上限 (kW)',
      consumption:'耗電量 (kWh/100km)', consumptionKm:'耗電量 (km/kWh)', consumptionUnit:'耗電量單位',
      calStartPct:'充電開始 %（可選，充完電填）', calStartError:'充電開始 % 要係 0–100 而且低過電量 %，或者留空。',
      applyEffHint:'套用效率 {eff}%', applySohHint:'套用 SoH {soh}%',
      appliedEff:'✅ 充電效率已更新做 {eff}%（校準提示）。', appliedSoh:'✅ 電池 SoH 已更新做 {soh}%（校準提示）。',
      advHint:'預設：40kWh × 92% SoH = 36.8kWh 可用；效率 90%；Leaf AC 上限 6.6kW；耗電 15kWh/100km。全部可以改，會自動儲存。',
      cancel:'✕ 取消', cancelPlain:'取消',
      calHint:'可選校準：隨時望吓部車，顯示幾多 % 就記錄幾多 %，唔使等整數 10%。手機會大約每升 10% 嘅時間震你一次，唔使定時定候去睇。做一兩次就夠，用嚟校準真實充電效率。充電器有 LCD 嘅話，入埋累計 kWh，可以計到真實入電量同估計電池 SoH。',
      carNow:'而家電量 %', chargerKwh:'充電器 kWh（LCD，可選）',
      rangeLeft:'剩餘續航 (km，可選)', undoLast:'撤銷上一個',
      reviewTitle:'儲存前確認',
      reviewHint:'實際停止時間可能早過或者遲過預測。改返下面嘅真實資料，時間、kWh 同電費會即時重新計。撳儲存紀錄之前唔會 save。',
      actualEnd:'實際完成時間 (24h)', finalPct:'最終電量 %',
      saveRecord:'💾 儲存紀錄', backCharging:'← 返回充電',
      result:'結果', reminders:'提醒',
      remindHint:'Calc 有兩個提醒：準備（插槍前）同開始充電。完成鬧鐘喺 Charge 頁，跟實際充電 session。App 用系統通知；瀏覽器版可以下載 .ics 加入日曆。',
      setReminders:'🔔 設定準備 + 開始提醒',
      downloadIcs:'📅 下載 .ics 日曆檔', cancelReminders:'取消準備 + 開始提醒',
      finishAlarm:'完成鬧鐘',
      finishAlarmOn:'🔔 完成鬧鐘已開 — {time}（目標 {pct}%）。跟 session 預計完成時間，記錄 % 之後會更新。',
      finishAlarmOff:'🔕 完成鬧鐘已關 — 預計 {time} 完成（目標 {pct}%）。剔返完成鬧鐘先會提醒你。',
      finishAlarmIdle:'🔔 開始充電嗰陣會 set 完成鬧鐘喺 {time}（目標 {pct}%），跟上面啲數。',
      finishAlarmIdleOff:'🔕 完成鬧鐘已關 — 預計 {time} 完成（目標 {pct}%）。開始之前剔返先會提醒你。',
      finishAlarmPast:'🔔 完成鬧鐘時間 {time}（目標 {pct}%）已經過咗。',
      finishAlarmNoTime:'上面啲數計到有效充電之後，完成鬧鐘會跟預計完成時間。',
      calibrationAutoNext:'🔋 校準提醒係自動嘅：下次大約 {pct}%、{time} 左右檢查（大約每充 10% 震一次，唔使定時睇）。去睇車嗰陣記錄返 % 就得。',
      calibrationAutoIdle:'🔋 校準提醒喺充電期間自動運作：大約每充 10% 嘅時間震你一次，唔使定時定候去睇。',
      calibrationAutoDone:'🔋 校準提醒：今次充電唔使再自動檢查。',
      liveSoFar:'即時 — 到目前為止', liveBatteryKwh:'估計入電池', liveWallKwh:'估計牆身用電', liveCost:'估計已用電費',
      liveHint:'按到而家嘅實際充電時間估計（唔計 timer 暫停）— 上面 Result 係成次充電嘅預測。',
      liveWaiting:'未開始 — {time} 開始先計即時 kWh 同電費。',
      pauseCharge:'⏸ 暫停', resumeCharge:'▶ 繼續',
      pausedManualLabel:'暫停（手動）', pausedManualFor:'手動暫停 {time}',
      pausedStatus:'⏸ 由 {time} 暫停咗 {elapsed} · 已充 {charging}（唔計暫停時間）。撳「繼續」先再充。',
      pausedAlarm:'⏸ 暫停中 — 完成同校準鬧鐘已暫停，繼續充電嗰陣會重新 set。預計完成時間會順延暫停嘅時間。',
      logPausedHint:'⏸ 暫停中 — 暫停期間唔可以記錄 %，等記錄時間準確啲。繼續充電之後先記錄。',
      finishedFrozen:'⏹ 已喺 {time} 完成 — 計時已停。確認緊完成資料，未儲存。',
      tempTitle:'🌡️ 溫度',
      barColourMode:'時間線顏色', colourTemperature:'溫度',
      colourSynergy:'Synergy 電費計劃', colourHybrid:'混合（兩個都顯示）',
      weatherPostcode:'天氣郵政編號（後備）',
      useLocation:'📍 用我嘅位置', refreshWeather:'↻ 更新天氣',
      weatherHint:'室外溫度嚟自 Open-Meteo（唔使帳戶）。位置會四捨五入，只留喺呢部機；如果唔俾位置權限，就用上面郵政編號（預設 Perth）。',
      tempNow:'而家 {temp}°C', tempUnavailable:'溫度暫時攞唔到（可能冇網絡）— 時間線用返電費顏色。建議：20–30°C 最理想、15–35°C 可以、過 35°C 小心、過 40°C 盡量唔好充電。',
      tempIdeal:'✅ 20–30°C 係充電最理想溫度。',
      tempOk:'🟢 適合充電（15–35°C 可以；20–30°C 最理想）。',
      tempCaution:'🟠 過 35°C — 小心：充電會再加熱。考慮等涼啲先充，或者降低電流。',
      tempAvoid:'🔴 過 40°C — 盡量唔好充電；高溫最傷電池。',
      tempCold:'🔵 凍（低過 15°C）— 充電會慢啲；20–30°C 最理想。',
      tempGuidance:'電池建議：20–30°C 最理想 · 15–35°C 可以 · 過 35°C 小心 · 過 40°C 避免。',
      tempCoolTonight:'🌙 大約 {time} 跌穿 30°C（{temp}°C）— 建議 {start} 開始充電。',
      tempAlreadyCool:'🌙 已經低過 30°C — 適合充電。',
      tempNoCooldown:'🌙 未來 24 小時預報未見跌穿 30°C。',
      tempUpdated:'更新 {time} · {source}{stale}',
      tempStale:' · 快取（離線／舊資料）',
      tempSourceGeo:'你嘅位置', tempSourcePostcode:'郵政編號 {postcode}（{label}）',
      tempDenied:'位置權限被拒／用唔到 — 改用郵政編號 {postcode}。',
      tempAlertTitle:'🌡️ 好熱 — 充電時過 35°C',
      tempAlertBody:'室外 {temp}°C，充電進行中。考慮暫停或者降低電流；過 40°C 盡量唔好充電。',
      legendTempGreen:'低過 30°C', legendTempAmber:'30–35°C', legendTempRed:'過 35°C',
      tempStripLabel:'溫度',
      milestoneTitle:'🔋 校準檢查',
      milestoneBody:'部車而家大約 {pct}% — 睇吓顯示，喺 EV Calc 記錄返 %。',
      finishAlarmBody:'預計 {time} 完成（目標 {pct}%）。去 EV Calc 撳完成充電儲存今次紀錄。',
      historyTitle:'充電歷史', editTitle:'編輯充電紀錄',
      editHint:'時間、kWh 同電費會即時重新計。撳儲存更改之前唔會改到紀錄。',
      start24:'開始 (24h)', end24:'完成 (24h)',
      exportCsv:'⬇ 匯出 CSV', importCsv:'⬆ 匯入 CSV',
      clearHistory:'清除所有歷史', saveChanges:'💾 儲存更改',
      footer:'用 Synergy 嗰陣電費按佢嘅時段分開計（2026 年 7 月 1 日起，連 GST）；自訂供應商就全日用你嘅劃一電價。接近充滿會自動減速（尤其過 80%），時間只作參考。',
      selected:'已揀：{time}（24 小時制）',
      start:'開始', finish:'完成', duration:'充電時間',
      energyBattery:'入電池電量', usable:'可用容量',
      wallEnergy:'電錶用電', capped:'（已受車載上限限制）',
      rangeAdded:'增加續航', approx:'約', totalCost:'總電費',
      timeBand:'時段', rate:'電價', energy:'用電', cost:'費用',
      cheaper:'💡 <b>平啲嘅開始時間：</b>{time} 開始，電費 {cost}，慳 {saving}',
      useTime:'用呢個時間',
      cheapestOk:'✅ 你揀嘅時間已經係最平（{cost}）。',
      notEnough:'⚠️ 趕唔切喺完成時間前充完，試下提早開始或者降低目標電量。',
      timeline:'充電時間線', overtime:'超時（斜紋）',
      overtimeRow:'超時', totalCostOvertime:'總電費（連超時）',
      calWarning:'⚠️ 呢個校準結果唔合理（效率過 100% 或者 SoH 同設定差太遠），check 返開始 %、最終 % 同充電器 LCD kWh。唔合理嘅數值唔俾 Apply。',
      scheduled:'已排程 · {time} 後開始', waitingStart:'等緊 {time} 開始 · {amps}A × {volts}V。',
      startsIn:'{time} 後開始 · 計劃 {start} 開始',
      chargeNow:'⚡ 而家充電', finishCharge:'⏹ 完成充電',
      logNow:'記錄而家 %',
      chargeHint:'用上面嘅電流、電壓同計劃記錄實際充電。撳完成充電可以改返實際完成時間、最終 % 同充電器 kWh 先儲存，或者取消放棄。下面嘅完成鬧鐘跟 session 預計完成時間。',
      remaining:'剩餘 · 預計 {time} 完成',
      overFinish:'已過預計完成時間 {time}', elapsedLabel:'已充電時間',
      chargingSince:'由 {time} 開始充電 · 已充 {elapsed} · {amps}A × {volts}V。',
      reviewing:' 確認緊完成資料，未儲存。',
      tapFinish:' 撳完成充電，確認後先儲存。',
      predictedNow:'預測而家 ≈ {pct}%（上次記錄 {last}% 喺 {time}）。入返部車顯示嘅 %。',
      sessions:'充電次數', totalWall:'總電錶用電', monthly:'每月總計',
      chargeTime:'充電時間', chargeLevel:'電量',
      intoBattery:'入電池（估計）', price:'價錢', calibration:'校準',
      edit:'編輯', del:'刪除', weekOf:'{m} {d} 日嗰個星期',
      noHistory:'未有充電紀錄。去計算機頁撳「而家充電」開始。',
      rangeLeftLabel:'剩餘續航',
      prepTitle:'🔌 準備充電',
      prepBody:'{min} 分鐘後開始充電，而家好插槍啦（目標 {pct}%）',
      startTitle:'⚡ 開始充電',
      startBody:'Leaf 開始充電，預計 {time} 完成',
      finishTitle:'✅ 充電完成',
      finishBody:'已到達目標 {pct}%，電費約 {cost}',
      setOk:'✅ 已設定 {n} 個提醒：{times}',
      cancelOk:'✅ 已取消準備 + 開始提醒。Charge 頁完成鬧鐘冇變。',
      savedHistory:'✅ 已儲存去歷史：{range}，{from}% → {to}%，{kwh} kWh（電錶），{cost}。',
      tabCalibration:'校準', calTitle:'校準紀錄',
      calPageHint:'隨時記錄車錶電量 % 同剩餘續航，平時記又得，充完電記又得（嗰陣入埋充電器 kWh）。記得揀 Eco 定 Non-eco：兩個 mode 嘅續航估算唔同，會分開計。續航同 kWh 都係可選，唔入唔會影響你現有嘅校準。',
      addEntry:'新增紀錄', editEntry:'編輯紀錄', calWhen:'日期同時間 (24h)',
      batteryPct:'電量 %', driveMode:'續航估算模式',
      modeEco:'Eco', modeNonEco:'Non-eco', entryType:'紀錄類型',
      typeDaily:'平時檢查', typeAfter:'充完電',
      calChargerKwh:'今次充電器 kWh（可選）',
      noteOptional:'備註（可選）',
      exportCalCsv:'⬇ 匯出校準 CSV', importCalCsv:'⬆ 匯入校準 CSV',
      noCalEntries:'未有校準紀錄。喺上面入電量 % 同剩餘續航，揀 Eco 或者 Non-eco。',
      calStatsTitle:'按模式估算續航',
      insufficient:'數據未夠（有 {n} 個 % 同 km 樣本，要最少 2 個）。',
      kmPerPct:'平均（中位數）每 % 公里', estRange80:'80% 估算續航',
      estRange100:'100% 估算續航', samples:'樣本',
      kwhHint:'kWh 提示：{from}% → {to}%，充電器 {kwh} kWh',
      effHint:'效率 ≈ {eff}%', sohHint:'SoH ≈ {soh}%',
      deleteCalConfirm:'刪除校準紀錄（{label}）？',
      calSaved:'✅ 校準紀錄已儲存。', calUpdated:'✅ 校準紀錄已更新。',
      calDeleted:'校準紀錄已刪除。',
      calPctError:'電量 % 要係 0–100。',
      calKmError:'剩餘續航要係 0 或者以上，或者留空。',
      calKwhError:'充電器 kWh 要係 0 或者以上，或者留空。',
      rotation:'螢幕旋轉', rotationAuto:'自動（跟裝置）',
      rotationPortrait:'直向', rotationLandscape:'橫向',
      rotationHint:'自動即係保持而家嘅行為。直向／橫向會鎖定 app 方向（Android app；瀏覽器版只喺瀏覽器容許時生效）。',
      initialOdometer:'初始里數錶 (km)',
      initialOdometerDate:'初始里數日期',
      initialOdometerHint:'純記錄 — 會顯示喺歷史頁嘅里數總覽，唔會影響耗電量、效率或者 SoH 計算。唔想用可以留空。用返車錶（cluster）讀數。',
      odometer:'里數錶', odometerOptional:'里數錶 (km，可選)',
      odometerError:'里數錶要係 0 或者以上，或者留空。',
      odometerTitle:'里數總覽', odoInitial:'初始里數',
      odoLatest:'最新里數', odoTotal:'由初始起總共',
      odoDaysOwned:'持有日數', odoToToday:'計到今日',
      odoNoneYet:'未有里數紀錄 — 喺完成確認或者編輯歷史紀錄嗰陣入。',
      odoUnset:'喺設定入返初始里數同日期，呢度就會顯示總公里同持有日數。',
      odoNegative:'⚠️ 最新里數低過初始里數 — check 返啲讀數。',
      calLiveHint:'日期同時間會即時更新，你一改就會停，唔再自動跟。',
      calEffWarning:'⚠️ 效率 ≈ {eff}%（過 100%）— 照可以新增做紀錄，但 Apply 效率／SoH 會停用，亦唔會入 SoH 計算。Check 返開始 %、電量 % 同充電器 kWh。',
      calTimeError:'入返有效日期同時間 (24h)。'
    },
    ja: {
      sub:'Nissan Leaf ZE1 40kWh · Synergy 料金（2026年7月1日から、GST込み）',
      tabCalculator:'Calc', tabCharge:'Charge', tabHistory:'履歴', tabSettings:'設定',
      cloneToCharge:'⧉ この値を Charge ページへ',
      cloneDisabledHint:'充電中です — セッション中に Charge ページの値を上書きしないよう、コピーは無効になっています。終了またはキャンセル後に使えます。', custom:'カスタム…',
      carModel:'車種',
      carModelHint:'車種を選ぶと、下のバッテリー公称容量・AC充電上限・電費（と車名）が自動入力されます。その後も各値は手動で調整できます。Custom は何も入力しません。',
      provider:'電力会社', providerSynergy:'Synergy',
      providerCustom:'カスタム定額料金', planCustom:'カスタム定額料金',
      customRate:'カスタム定額料金 (¢/kWh)',
      providerHint:'Synergy（既定）では Home Plan / Midday Saver / EV Add On のプランと料金をそのまま使います。カスタムでは Calc と Charge で一日中ひとつの定額料金を使います。',
      carName:'車名（上部に表示）', carTimers:'車の充電タイマー（Leaf ZE1 既定）',
      carTimersHint:'車の2つの充電タイマーの既定時間帯。Charge ページで Timer 1 と Timer 2 のどちらか／両方にチェックしてください（両方同時も可）。',
      carTimer:'車の充電タイマー（Leaf ZE1）', timerOff:'Off', timerWindow:'タイマー時間帯 (24h)',
      noCarTimer:'車タイマーなし',
      timer1Start:'タイマー1 開始', timer1End:'タイマー1 終了',
      timer2Start:'タイマー2 開始', timer2End:'タイマー2 終了',
      timerHint:'どちらか／両方にチェックできます（両方同時も可）。両方オフ＝車タイマーなし。既定値は Settings から。ここでの変更は今回のみ。車は有効な時間帯だけ充電します。',
      followTimer:'車タイマーに従う', followTimerHint:'タイマー時間帯の外では充電を一時停止し、終了時刻と料金を再計算します。',
      ignoreTimer:'車タイマーを無視', ignoreTimerHint:'車で無効化します。設定した開始時刻から計算します。',
      pausedLabel:'一時停止（車タイマー）', pausedFor:'一時停止 {time}（車タイマー）', outsideTimerLabel:'車タイマー時間外 — 充電しません', outsideTimerShort:'⊘ 充電なし',
      timerBehaviourLabel:'タイマーの扱い',
      chargePageHint:'このページの値は Calc ページと独立しています。Calc からコピーしてここで調整してください。',
      dlgPlanned:'🕐 予定時刻 ({time})', dlgNow:'⚡ 今すぐ開始',
      dlgText:'予定開始は {time} です。予定時刻で記録、今すぐ開始、キャンセル（記録なし）のどれにしますか？',
      initialPct:'開始時の充電 %', initialPctCurrent:'現在のバッテリー残量 %', initialPctAtStart:'開始時のバッテリー残量 %', targetPct:'充電まで %', modeNone:'記録なし', done:'完了',
      target80:'充到 80%', target100:'充到 100%',
      current:'電流 (A)', voltage:'電圧 (V)', timeMode:'時間モード',
      startAt:'開始時刻', finishBy:'終了時刻', startFinish:'開始 + 終了', finishAt:'終了時刻',
      endPct:'終了時の充電 %', pctGained:'増えた充電', fullAt:'満充電 (100%) 時刻', idleLabel:'待機（満充電済み）', idleFor:'待機 {time}（満充電済み）', windowHint:'開始と終了を固定し、終了 % を計算します。', date:'日付', hour:'時 (24h)',
      minute:'分', now:'今', plan:'電気プラン',
      prepReminder:'準備リマインダー（開始前）',
      min5:'5分前', min10:'10分前', min15:'15分前',
      advanced:'詳細設定', language:'言語',
      nominal:'バッテリー容量・公称 (kWh)', soh:'バッテリー健康度 SoH %',
      efficiency:'充電効率 %', cap:'車両充電上限 (kW)',
      consumption:'電費 (kWh/100km)', consumptionKm:'電費 (km/kWh)', consumptionUnit:'電費の単位',
      calStartPct:'充電開始 %（任意、充電後）', calStartError:'充電開始 % は 0–100 でバッテリー % より低くするか、空欄にしてください。',
      applyEffHint:'効率 {eff}% を適用', applySohHint:'SoH {soh}% を適用',
      appliedEff:'✅ 充電効率を {eff}% に更新しました（校正ヒント）。', appliedSoh:'✅ バッテリー SoH を {soh}% に更新しました（校正ヒント）。',
      advHint:'初期値：40kWh × SoH 92% = 使用可能 36.8kWh、効率 90%、Leaf AC 上限 6.6kW、電費 15kWh/100km。すべて変更でき、自動保存されます。',
      cancel:'✕ キャンセル', cancelPlain:'キャンセル',
      calHint:'任意の校正：車を確認したときに表示 % をそのまま記録してください（10% 刻みでなくて大丈夫です）。約10%分充電するごとに通知します。1〜2回で十分で、実際の充電効率を校正します。充電器に LCD があれば累計 kWh も入力すると、実際の壁側電力量と推定 SoH が分かります。',
      carNow:'現在の車両 %', chargerKwh:'充電器 kWh（LCD、任意）',
      rangeLeft:'残り航続距離 (km、任意)', undoLast:'最後を取り消す',
      reviewTitle:'保存前の確認',
      reviewHint:'実際の終了は予測より早い／遅い場合があります。実際の終了情報を修正すると、時間・kWh・料金が再計算されます。「記録を保存」を押すまで保存されません。',
      actualEnd:'実際の終了時刻 (24h)', finalPct:'最終充電 %',
      saveRecord:'💾 記録を保存', backCharging:'← 充電に戻る',
      result:'結果', reminders:'リマインダー',
      remindHint:'Calc のリマインダーは2つ：準備（接続前）と充電開始。終了アラームは Charge ページにあり、実際のセッションに従います。アプリはシステム通知を使います。ブラウザでは .ics をダウンロードしてカレンダーに追加できます。',
      setReminders:'🔔 準備 + 開始リマインダーを設定',
      downloadIcs:'📅 .ics カレンダーをダウンロード', cancelReminders:'準備 + 開始を取消',
      finishAlarm:'終了アラーム',
      finishAlarmOn:'🔔 終了アラーム オン — {time}（目標 {pct}%）。セッションの予測終了に従い、% を記録すると更新されます。',
      finishAlarmOff:'🔕 終了アラーム オフ — 予測終了 {time}（目標 {pct}%）。通知するには終了アラームにチェックしてください。',
      finishAlarmIdle:'🔔 充電を開始すると終了アラームが {time}（目標 {pct}%）に設定されます。上の値に従います。',
      finishAlarmIdleOff:'🔕 終了アラームはオフです — 予測終了 {time}（目標 {pct}%）。開始前にチェックすると通知されます。',
      finishAlarmPast:'🔔 終了アラーム時刻 {time}（目標 {pct}%）は過ぎています。',
      finishAlarmNoTime:'上の値で有効な充電が計算できると、終了アラームは予測終了に従います。',
      calibrationAutoNext:'🔋 校正リマインダーは自動です：次回は約 {pct}%、{time} 頃に確認（約10%分充電するごとに通知、見張る必要はありません）。車を確認したら % を記録してください。',
      calibrationAutoIdle:'🔋 校正リマインダーはセッション中に自動で動作します：約10%分充電するごとに通知するので、見張る必要はありません。',
      calibrationAutoDone:'🔋 校正リマインダー：このセッションでは追加の自動確認は不要です。',
      liveSoFar:'ライブ — ここまで', liveBatteryKwh:'推定バッテリーへ', liveWallKwh:'推定壁から', liveCost:'推定ここまでの料金',
      liveHint:'ここまでの実際の充電時間からの推定です（タイマー停止中は除く）。上の Result はセッション全体の予測です。',
      liveWaiting:'まだ開始していません — ライブ kWh と料金は {time} から数えます。',
      pauseCharge:'⏸ 一時停止', resumeCharge:'▶ 再開',
      pausedManualLabel:'一時停止（手動）', pausedManualFor:'手動一時停止 {time}',
      pausedStatus:'⏸ {time} から一時停止中 · 停止 {elapsed} · 充電済み {charging}（停止時間は除く）。再開を押してください。',
      pausedAlarm:'⏸ 一時停止中 — 終了と校正のアラームは停止し、再開時に再設定されます。予測終了は停止分だけずれます。',
      logPausedHint:'⏸ 一時停止中 — 記録時刻を正確にするため、停止中は % を記録できません。再開してから記録してください。',
      finishedFrozen:'⏹ {time} に終了 — タイマーは止まっています。終了情報を確認中、まだ保存されていません。',
      tempTitle:'🌡️ 気温',
      barColourMode:'タイムバーの色', colourTemperature:'気温',
      colourSynergy:'Synergy プラン', colourHybrid:'ハイブリッド（両方）',
      weatherPostcode:'天気の郵便番号（予備）',
      useLocation:'📍 現在地を使う', refreshWeather:'↻ 天気を更新',
      weatherHint:'屋外気温は Open-Meteo から取得します（アカウント不要）。位置は丸めてこの端末にのみ保存します。位置が拒否された場合は上の郵便番号（既定 Perth）を使います。',
      tempNow:'現在 {temp}°C', tempUnavailable:'気温を取得できません（オフライン？）— 料金の色を表示します。目安：20–30°C が理想、15–35°C は可、35°C 超は注意、40°C 超は充電を避けてください。',
      tempIdeal:'✅ 20–30°C は充電に理想的です。',
      tempOk:'🟢 充電に問題ありません（15–35°C は可、20–30°C が理想）。',
      tempCaution:'🟠 35°C 超 — 注意：充電でさらに熱くなります。涼しくなるまで待つか電流を下げてください。',
      tempAvoid:'🔴 40°C 超 — できれば充電を避けてください。熱はバッテリー劣化を早めます。',
      tempCold:'🔵 寒い（15°C 未満）— 充電が遅くなります。20–30°C が理想です。',
      tempGuidance:'バッテリー目安：20–30°C 理想 · 15–35°C 可 · 35°C 超 注意 · 40°C 超 避ける。',
      tempCoolTonight:'🌙 {time} 頃に 30°C 未満へ（{temp}°C）— おすすめ開始 {start}。',
      tempAlreadyCool:'🌙 すでに 30°C 未満です — 充電に良い時間です。',
      tempNoCooldown:'🌙 今後24時間の予報では 30°C 未満になりません。',
      tempUpdated:'更新 {time} · {source}{stale}',
      tempStale:' · キャッシュ（オフライン／古い）',
      tempSourceGeo:'現在地', tempSourcePostcode:'郵便番号 {postcode}（{label}）',
      tempDenied:'位置が拒否／利用不可 — 郵便番号 {postcode} を使います。',
      tempAlertTitle:'🌡️ 高温 — 充電中に 35°C 超',
      tempAlertBody:'屋外 {temp}°C で充電中です。一時停止か電流を下げることを検討してください。40°C 超はできれば充電を避けてください。',
      legendTempGreen:'30°C 未満', legendTempAmber:'30–35°C', legendTempRed:'35°C 超',
      tempStripLabel:'気温',
      milestoneTitle:'🔋 校正チェック',
      milestoneBody:'車両は今ごろ約 {pct}% のはずです — 表示を確認して EV Calc に % を記録してください。',
      finishAlarmBody:'予測終了 {time}（目標 {pct}%）。EV Calc で「充電を終了」を押してセッションを保存してください。',
      historyTitle:'充電履歴', editTitle:'充電記録を編集',
      editHint:'時間・kWh・料金は即時再計算されます。「変更を保存」を押すまで記録は変わりません。',
      start24:'開始 (24h)', end24:'終了 (24h)',
      exportCsv:'⬇ CSV を書き出す', importCsv:'⬆ CSV を読み込む',
      clearHistory:'履歴をすべて削除', saveChanges:'💾 変更を保存',
      footer:'Synergy では料金を時間帯ごとに分けて計算します（2026年7月1日から、GST込み）。カスタム電力会社では一日中定額料金を使います。満充電近くでは充電が遅くなるため（特に80%以上）、時間は目安です。',
      selected:'選択中：{time}（24時間制）',
      start:'開始', finish:'終了', duration:'充電時間',
      energyBattery:'バッテリーへの電力量', usable:'使用可能容量',
      wallEnergy:'壁側電力量', capped:'（車両上限で制限）',
      rangeAdded:'増える航続距離', approx:'約', totalCost:'合計料金',
      timeBand:'時間帯', rate:'単価', energy:'電力量', cost:'料金',
      cheaper:'💡 <b>安い開始時刻：</b>{time} 開始、料金 {cost}、{saving} 節約',
      useTime:'この時刻を使う',
      cheapestOk:'✅ 選択した時刻がすでに最安です（{cost}）。',
      notEnough:'⚠️ その時刻までに終わりません。早く始めるか目標を下げてください。',
      timeline:'充電タイムライン', overtime:'超過（斜線）',
      overtimeRow:'超過分', totalCostOvertime:'合計料金（超過分込み）',
      calWarning:'⚠️ この校正結果は不自然です（効率100%超、または SoH が設定と大きく違う）。開始 %、最終 %、充電器 LCD kWh を確認してください。不可能な値には Apply できません。',
      scheduled:'予約済み · {time} 後に開始', waitingStart:'{time} 開始待ち · {amps}A × {volts}V。',
      startsIn:'{time} 後に開始 · 予定開始 {start}',
      chargeNow:'⚡ 今すぐ充電', finishCharge:'⏹ 充電を終了',
      logNow:'現在の % を記録',
      chargeHint:'上の電流・電圧・プランで実際の充電を記録します。「充電を終了」で実際の終了時刻・最終 %・充電器 kWh を確認／修正してから保存、またはキャンセルで破棄します。下の終了アラームはセッションの予測終了に従います。',
      remaining:'残り · 予測終了 {time}',
      overFinish:'予測終了 {time} を超過', elapsedLabel:'経過',
      chargingSince:'{time} から充電中 · 経過 {elapsed} · {amps}A × {volts}V。',
      reviewing:' 終了情報を確認中 — まだ保存されていません。',
      tapFinish:' 「充電を終了」を押して確認してから保存してください。',
      predictedNow:'予測現在 ≈ {pct}%（前回記録 {last}%、{time}）。車両表示の % を入力してください。',
      sessions:'回数', totalWall:'壁側電力量合計', monthly:'月別合計',
      chargeTime:'充電時間', chargeLevel:'充電レベル',
      intoBattery:'バッテリーへ（推定）', price:'料金', calibration:'校正',
      edit:'編集', del:'削除', weekOf:'{m} {d}日の週',
      noHistory:'充電記録はまだありません。計算機ページで「今すぐ充電」を押してください。',
      rangeLeftLabel:'残り航続距離',
      prepTitle:'🔌 充電の準備',
      prepBody:'{min}分後に充電開始 — 今すぐ接続してください（目標 {pct}%）',
      startTitle:'⚡ 充電開始',
      startBody:'Leaf が充電中です。終了予定 {time}',
      finishTitle:'✅ 充電完了',
      finishBody:'目標 {pct}% に到達、料金約 {cost}',
      setOk:'✅ リマインダーを{n}件設定：{times}',
      cancelOk:'✅ 準備 + 開始リマインダーを取消しました。Charge ページの終了アラームは変わっていません。',
      savedHistory:'✅ 履歴に保存：{range}、{from}% → {to}%、{kwh} kWh（壁側）、{cost}。',
      tabCalibration:'校正', calTitle:'校正ログ',
      calPageHint:'いつでもメーターのバッテリー % と残り航続距離を記録できます。日常でも、充電後（そのとき充電器 kWh も追加）でも大丈夫です。必ず Eco か Non-eco を選んでください：航続距離の推定はモードで違うため、分けて計算します。航続距離と kWh は任意で、空欄でも既存の校正には影響しません。',
      addEntry:'記録を追加', editEntry:'記録を編集', calWhen:'日付と時刻 (24h)',
      batteryPct:'バッテリー %', driveMode:'航続距離推定モード',
      modeEco:'Eco', modeNonEco:'Non-eco', entryType:'記録の種類',
      typeDaily:'日常チェック', typeAfter:'充電後',
      calChargerKwh:'今回の充電器 kWh（任意）',
      noteOptional:'メモ（任意）',
      exportCalCsv:'⬇ 校正 CSV を書き出す', importCalCsv:'⬆ 校正 CSV を読み込む',
      noCalEntries:'校正記録はまだありません。上でバッテリー % と残り航続距離を、Eco か Non-eco で記録してください。',
      calStatsTitle:'モード別航続距離推定',
      insufficient:'データ不足です（% と km のサンプル {n} 件、最低2件必要）。',
      kmPerPct:'平均（中央値）km / %', estRange80:'80% での推定航続距離',
      estRange100:'100% での推定航続距離', samples:'サンプル',
      kwhHint:'kWh ヒント：{from}% → {to}%、充電器 {kwh} kWh',
      effHint:'効率 ≈ {eff}%', sohHint:'SoH ≈ {soh}%',
      deleteCalConfirm:'校正記録（{label}）を削除しますか？',
      calSaved:'✅ 校正記録を保存しました。', calUpdated:'✅ 校正記録を更新しました。',
      calDeleted:'校正記録を削除しました。',
      calPctError:'バッテリー % は 0–100 にしてください。',
      calKmError:'残り航続距離は 0 以上か、空欄にしてください。',
      calKwhError:'充電器 kWh は 0 以上か、空欄にしてください。',
      rotation:'画面の回転', rotationAuto:'自動（端末に従う）',
      rotationPortrait:'縦向き', rotationLandscape:'横向き',
      rotationHint:'自動は現在の動作のままです。縦向き／横向きはアプリをその向きに固定します（Androidアプリ。ブラウザでは許可される場合のみ）。',
      initialOdometer:'初期オドメーター (km)',
      initialOdometerDate:'初期オドメーターの日付',
      initialOdometerHint:'記録のみ — 履歴のオドメーター概要に表示されます。電費・効率・SoH の計算には影響しません。不要なら空欄のままにしてください。メーター（クラスター）の値を入れてください。',
      odometer:'オドメーター', odometerOptional:'オドメーター (km、任意)',
      odometerError:'オドメーターは 0 以上か、空欄にしてください。',
      odometerTitle:'オドメーター概要', odoInitial:'初期オドメーター',
      odoLatest:'最新オドメーター', odoTotal:'初期からの合計',
      odoDaysOwned:'所有日数', odoToToday:'今日まで',
      odoNoneYet:'オドメーター記録はまだありません。終了確認または履歴編集で入力してください。',
      odoUnset:'設定で初期オドメーターと日付を入れると、ここに合計kmと所有日数が表示されます。',
      odoNegative:'⚠️ 最新オドメーターが初期値より小さいです。値を確認してください。',
      calLiveHint:'日付と時刻は、編集するまでリアルタイムで更新されます。編集するとこの記録では自動更新が止まります。',
      calEffWarning:'⚠️ 効率 ≈ {eff}%（100%超）— 記録として追加できますが、効率／SoH の Apply は無効のままで、SoH 計算にも入りません。開始 %、バッテリー %、充電器 kWh を確認してください。',
      calTimeError:'有効な日付と時刻 (24h) を入力してください。'
    }
  };
  function lang() {
    var el = $('language');
    return el && (el.value === 'zh' || el.value === 'ja') ? el.value : 'en';
  }
  function t(key, vars) {
    var s = (I18N[lang()] && I18N[lang()][key]) || I18N.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) {
      s = s.split('{' + k + '}').join(String(vars[k]));
    });
    return s;
  }
  function applyLanguage() {
    document.documentElement.lang = lang() === 'zh' ? 'zh-Hant'
      : (lang() === 'ja' ? 'ja' : 'en-GB');
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    updateConsumptionLabel();
    updateHeader();
  }

  /* Consumption unit: stored internally as kWh/100km; the Settings
     input may show km/kWh (= 100 / kWh-per-100km) instead. */
  function consumptionUnit() {
    var el = $('consumptionUnit');
    return el && el.value === 'kmkwh' ? 'kmkwh' : 'kwh100';
  }
  function consumptionInternal() {
    var v = Number($('consumption').value);
    return consumptionUnit() === 'kmkwh' ? (v > 0 ? 100 / v : NaN) : v;
  }
  function updateConsumptionLabel() {
    var el = $('consumptionLabel');
    if (el) el.textContent = t(consumptionUnit() === 'kmkwh'
      ? 'consumptionKm' : 'consumption');
  }
  function pad(n) { return String(n).padStart(2, '0'); }

  function toLocalInput(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* Custom 24-hour picker: date input + hour (00-23) + minute (00-59)
     selects. The native datetime-local input follows the device locale
     and showed 12-hour time in the Android WebView despite lang=en-GB,
     so it is not used. Internal value stays a local timestamp (ms). */

  function populateSelects(hourId, minuteId) {
    var hourEl = $(hourId);
    var minuteEl = $(minuteId);
    if (!hourEl.options.length) {
      for (var h = 0; h < 24; h++) {
        var ho = document.createElement('option');
        ho.value = pad(h); ho.textContent = pad(h);
        hourEl.appendChild(ho);
      }
    }
    if (!minuteEl.options.length) {
      for (var m = 0; m < 60; m++) {
        var mo = document.createElement('option');
        mo.value = pad(m); mo.textContent = pad(m);
        minuteEl.appendChild(mo);
      }
    }
  }
  function populateTimeSelects() { populateSelects('timeHour', 'timeMinute'); }

  function setPickerMs(dateId, hourId, minuteId, ms) {
    populateSelects(hourId, minuteId);
    var d = new Date(ms);
    $(dateId).value = d.getFullYear() + '-' + pad(d.getMonth() + 1) +
      '-' + pad(d.getDate());
    $(hourId).value = pad(d.getHours());
    $(minuteId).value = pad(d.getMinutes());
  }
  function getPickerMs(dateId, hourId, minuteId) {
    var parts = String($(dateId).value || '').split('-');
    if (parts.length !== 3) return NaN;
    var y = Number(parts[0]), mo = Number(parts[1]), da = Number(parts[2]);
    var h = Number($(hourId).value), mi = Number($(minuteId).value);
    if (![y, mo, da, h, mi].every(isFinite)) return NaN;
    var d = new Date(y, mo - 1, da, h, mi, 0, 0);
    // Reject overflow dates (e.g. 31 Feb rolling into March).
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) {
      return NaN;
    }
    return d.getTime();
  }
  function setTimeMs(ms) { setPickerMs('timeDate', 'timeHour', 'timeMinute', ms); }
  function getTimeMs() { return getPickerMs('timeDate', 'timeHour', 'timeMinute'); }
  function setFinishMs(ms) { setPickerMs('finishDate', 'finishHour', 'finishMinute', ms); }
  function getFinishMs() { return getPickerMs('finishDate', 'finishHour', 'finishMinute'); }

  function fmtTime(ms) {
    var d = new Date(ms);
    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ', ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtDuration(hours) {
    var totalMin = Math.round(hours * 60);
    var h = Math.floor(totalMin / 60);
    var m = totalMin % 60;
    return h > 0 ? h + ' h ' + m + ' min' : m + ' min';
  }

  function fmtMoney(dollars) { return '$' + dollars.toFixed(2); }
  // v3.1: SoC % always 2 decimal places (89.02%).
  function fmtPct(v) { return window.EVCalc.fmtPct(v); }
  function calSanity(eff, soh) {
    return window.EVCalc.calibrationSanity({ efficiencyPct: eff,
      sohEstimatePct: soh, currentSohPct: Number($('sohPct').value) });
  }

  /* ---------- v3.8 car model + electricity provider ----------
     Settings selection only: picking a car model auto-fills
     nominal/cap/consumption/car name once, then every value stays
     manually editable (tweaks do not change the selection).
     Provider: Synergy (default, plans/rates unchanged) or Custom
     flat rate, which locks the Calc/Charge plan selects to the
     custom plan priced at the Settings rate. Loading settings
     NEVER auto-fills, so existing Leaf values/data are preserved
     exactly; a pre-v3.8 save whose values differ from the Leaf
     defaults is inferred as Custom instead of being overwritten. */
  // Remembered per page so toggling provider Custom -> Synergy
  // restores each page's own Synergy plan.
  var lastSynergyPlans = { planId: 'ev', cPlanId: 'ev' };
  function populateCarModels() {
    var sel = $('carModel');
    if (!sel || sel.options.length) return;
    window.EVCalc.CAR_MODELS.forEach(function (m) {
      var o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.id === 'custom' ? m.name
        : m.name + ' · ' + m.nominalKwh + ' kWh · AC ' + m.capKw + ' kW';
      sel.appendChild(o);
    });
  }
  function providerId() {
    var el = $('providerId');
    return el && el.value === 'custom' ? 'custom' : 'synergy';
  }
  function customRateCents() {
    var el = $('customRateCents');
    return el ? Number(el.value) : NaN;
  }
  /* Rate snapshot for a plan: session/record rate wins, else the
     current Settings rate. Undefined for Synergy plans. */
  function rateFor(planId, snapshot) {
    if (planId !== 'custom') return undefined;
    var r = Number(snapshot);
    return r > 0 && isFinite(r) ? r : customRateCents();
  }
  function syncProviderUI() {
    var custom = providerId() === 'custom';
    var field = $('customRateField');
    if (field) field.hidden = !custom;
    ['planId', 'cPlanId'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      // A running session keeps its snapshot plan; never unlock or
      // rewrite the Charge select mid-session.
      if (id === 'cPlanId' && activeSession()) return;
      if (custom) {
        if (el.value && el.value !== 'custom') {
          lastSynergyPlans[id] = el.value;
        }
        el.value = 'custom';
        el.disabled = true;
      } else {
        el.disabled = false;
        if (el.value === 'custom' || !el.value) {
          var remembered = lastSynergyPlans[id];
          el.value = window.EVCalc.PLANS[remembered] &&
            remembered !== 'custom' ? remembered : 'ev';
        } else {
          lastSynergyPlans[id] = el.value;
        }
      }
    });
    updateHeader();
  }
  function applyCarModel() {
    var m = window.EVCalc.carModelById($('carModel').value);
    if (!m || m.id === 'custom') return; // Custom fills nothing
    $('nominalKwh').value = m.nominalKwh;
    $('capKw').value = m.capKw;
    $('consumption').value = consumptionUnit() === 'kmkwh'
      ? Math.round((100 / m.consumptionKwhPer100km) * 100) / 100
      : m.consumptionKwhPer100km;
    $('carName').value = m.carName || m.name;
  }

  /* ---------- v3.9 screen rotation + initial odometer ----------
     Rotation: Portrait / Landscape / Auto (default Auto = no
     behaviour change). Android app uses the in-project native
     ScreenOrientation plugin (setRequestedOrientation); web uses
     screen.orientation.lock/unlock where the browser allows it,
     graceful no-op otherwise (incl. iOS/LiveContainer). Applied on
     app start and on change. Initial odometer is record only. */
  function rotationMode() {
    var el = $('rotationMode');
    return el && (el.value === 'portrait' || el.value === 'landscape')
      ? el.value : 'auto';
  }
  var orientationPlugin = null;
  function applyRotation() {
    var mode = rotationMode();
    var core = window.capacitorExports || {};
    var cap = core.Capacitor || window.Capacitor;
    var platform = cap && cap.getPlatform ? cap.getPlatform() : 'web';
    if (platform === 'android') {
      try {
        if (!orientationPlugin) {
          orientationPlugin = (cap.Plugins &&
            cap.Plugins.ScreenOrientation) ||
            (typeof core.registerPlugin === 'function'
              ? core.registerPlugin('ScreenOrientation') : null);
        }
        if (orientationPlugin && orientationPlugin.setOrientation) {
          var p = orientationPlugin.setOrientation({ mode: mode });
          if (p && p.catch) p.catch(function () { /* non-fatal */ });
          return;
        }
      } catch (e) { /* fall through to web API */ }
    }
    try {
      var so = window.screen && window.screen.orientation;
      if (!so) return;
      if (mode === 'auto') {
        if (so.unlock) so.unlock();
      } else if (so.lock) {
        var lp = so.lock(mode);
        if (lp && lp.catch) lp.catch(function () { /* not allowed */ });
      }
    } catch (e) { /* browser refused — non-fatal */ }
  }
  /* Settings initial odometer as {km, dateMs}; NaN when unset so
     odometerSummary reports 'unset' instead of inventing numbers. */
  function initialOdometer() {
    var kmEl = $('initialOdometerKm');
    var dateEl = $('initialOdometerDate');
    var kmRaw = kmEl ? String(kmEl.value || '').trim() : '';
    var parts = dateEl ? String(dateEl.value || '').split('-') : [];
    var dateMs = NaN;
    if (parts.length === 3) {
      var d = new Date(Number(parts[0]), Number(parts[1]) - 1,
        Number(parts[2]));
      if (d.getFullYear() === Number(parts[0]) &&
          d.getMonth() === Number(parts[1]) - 1 &&
          d.getDate() === Number(parts[2])) dateMs = d.getTime();
    }
    return { km: kmRaw === '' ? NaN : Number(kmRaw), dateMs: dateMs };
  }
  function fmtKm(km) {
    return Number(km).toLocaleString('en-AU',
      { maximumFractionDigits: 1 }) + ' km';
  }

  function loadSettings() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch (e) { saved = {}; }
    var d = window.EVCalc.DEFAULTS;
    var values = {
      initialPct: d.initialPct, targetPct: d.targetPct, amps: d.amps, volts: d.volts,
      nominalKwh: d.nominalKwh, sohPct: d.sohPct, efficiencyPct: d.efficiencyPct,
      capKw: d.capKw, consumption: d.consumptionKwhPer100km,
      planId: d.planId, prepMinutes: d.prepMinutes, language: 'en',
      consumptionUnit: 'kwh100', carName: 'Nissan Leaf ZE1',
      carModel: d.carModel, providerId: d.providerId,
      customRateCents: d.customRateCents,
      barColourMode: 'hybrid', weatherPostcode: '6000',
      // v3.9: rotation defaults to Auto (no behaviour change);
      // initial odometer unset by default (no invented value).
      rotationMode: 'auto', initialOdometerKm: '',
      initialOdometerDate: ''
    };
    Object.assign(values, saved.values || {});
    populateCarModels();
    // v3.8 upgrade inference (no auto-fill, data preserved): a
    // pre-v3.8 save has no carModel; if its values are not the
    // Leaf ZE1 defaults it is a tweaked/other car -> Custom.
    if (!(saved.values && saved.values.carModel)) {
      var leaf = window.EVCalc.carModelById('leaf-ze1-40');
      var isLeaf = Number(values.nominalKwh) === leaf.nominalKwh &&
        Number(values.capKw) === leaf.capKw &&
        Number(values.consumption) === leaf.consumptionKwhPer100km &&
        (values.carName === 'Nissan Leaf ZE1' ||
         values.carName === leaf.name);
      values.carModel = isLeaf ? 'leaf-ze1-40' : 'custom';
    }
    if (!window.EVCalc.carModelById(values.carModel)) {
      values.carModel = 'custom';
    }
    if (values.providerId !== 'custom') values.providerId = 'synergy';
    if (values.rotationMode !== 'portrait' &&
        values.rotationMode !== 'landscape') {
      values.rotationMode = 'auto';
    }
    if (values.planId === 'custom') values.providerId = 'custom';
    ['planId', 'cPlanId'].forEach(function (id) {
      var remembered = saved.lastSynergyPlans &&
        saved.lastSynergyPlans[id];
      lastSynergyPlans[id] = remembered &&
        window.EVCalc.PLANS[remembered] && remembered !== 'custom'
        ? remembered
        : (values.planId !== 'custom' &&
           window.EVCalc.PLANS[values.planId] ? values.planId : 'ev');
    });
    FIELDS.forEach(function (f) { $(f).value = values[f]; });
    if (consumptionUnit() === 'kmkwh') {
      var internal = Number(values.consumption);
      $('consumption').value = internal > 0
        ? Math.round((100 / internal) * 100) / 100 : '';
    }
    updateConsumptionLabel();
    var mode = (saved.mode === 'finish' || saved.mode === 'window') ? saved.mode : 'start';
    document.querySelector('input[name="mode"][value="' + mode + '"]').checked = true;
    // Default time: tonight 23:00 (start) — a sensible EV-plan default.
    // saved.time is the legacy 'YYYY-MM-DDTHH:MM' string, still parsed.
    // v3.2: car timer defaults (Settings), stored beside values.
    var timers = Object.assign({
      t1Start: '23:00', t1End: '06:00', t2Start: '09:05', t2End: '14:55'
    }, saved.timers || {});
    [['t1StartHour','t1StartMinute',timers.t1Start],
     ['t1EndHour','t1EndMinute',timers.t1End],
     ['t2StartHour','t2StartMinute',timers.t2Start],
     ['t2EndHour','t2EndMinute',timers.t2End],
     ['ct1StartHour','ct1StartMinute',timers.t1Start],
     ['ct1EndHour','ct1EndMinute',timers.t1End],
     ['ct2StartHour','ct2StartMinute',timers.t2Start],
     ['ct2EndHour','ct2EndMinute',timers.t2End],
     ['calcT1StartHour','calcT1StartMinute',timers.t1Start],
     ['calcT1EndHour','calcT1EndMinute',timers.t1End],
     ['calcT2StartHour','calcT2StartMinute',timers.t2Start],
     ['calcT2EndHour','calcT2EndMinute',timers.t2End]
    ].forEach(function (x) {
      populateSelects(x[0], x[1]);
      var parts = String(x[2]).split(':');
      $(x[0]).value = pad(Number(parts[0]) || 0);
      $(x[1]).value = pad(Number(parts[1]) || 0);
    });
    // v3.4: Calc page timer toggles/ranges + behaviour (default Follow).
    var calcTimers = saved.calcTimers || {};
    [['timer1', 'calcTimer1Enabled', 'calcT1StartHour', 'calcT1StartMinute',
      'calcT1EndHour', 'calcT1EndMinute', timers.t1Start, timers.t1End],
     ['timer2', 'calcTimer2Enabled', 'calcT2StartHour', 'calcT2StartMinute',
      'calcT2EndHour', 'calcT2EndMinute', timers.t2Start, timers.t2End]
    ].forEach(function (x) {
      var st = calcTimers[x[0]] || {};
      $(x[1]).checked = !!st.enabled;
      var sp = String(st.start || x[6]).split(':');
      var ep = String(st.end || x[7]).split(':');
      $(x[2]).value = pad(Number(sp[0]) || 0);
      $(x[3]).value = pad(Number(sp[1]) || 0);
      $(x[4]).value = pad(Number(ep[0]) || 0);
      $(x[5]).value = pad(Number(ep[1]) || 0);
    });
    var calcBehaviour = saved.timerBehaviour === 'ignore' ? 'ignore' : 'follow';
    ['timer1','timer2'].forEach(function (id) {
      var st = calcTimers[id] || {};
      setTimerBehaviourOfTimer('calc', id, st.behaviour || calcBehaviour);
    });
    var savedMs = saved.time ? new Date(saved.time).getTime() : NaN;
    setTimeMs(isFinite(savedMs)
      ? savedMs
      : window.EVCalc.nextOccurrence(23, 0, Date.now()));
    var savedFinishMs = saved.finishTime
      ? new Date(saved.finishTime).getTime() : NaN;
    setFinishMs(isFinite(savedFinishMs) ? savedFinishMs : getTimeMs() + 8 * 3600000);
  }

  function saveSettings() {
    var values = {};
    FIELDS.forEach(function (f) { values[f] = $(f).value; });
    var internalCons = consumptionInternal();
    if (isFinite(internalCons)) values.consumption = String(internalCons);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        values: values, mode: currentMode(),
        time: isFinite(getTimeMs()) ? toLocalInput(getTimeMs()) : '',
        finishTime: isFinite(getFinishMs()) ? toLocalInput(getFinishMs()) : '',
        timers: {
          t1Start: $('t1StartHour').value + ':' + $('t1StartMinute').value,
          t1End: $('t1EndHour').value + ':' + $('t1EndMinute').value,
          t2Start: $('t2StartHour').value + ':' + $('t2StartMinute').value,
          t2End: $('t2EndHour').value + ':' + $('t2EndMinute').value
        },
        calcTimers: calcTimerState(),
        timerBehaviour: timerBehaviourOf('calc'),
        lastSynergyPlans: lastSynergyPlans
      }));
    } catch (e) { /* private mode etc. — non-fatal */ }
  }

  function currentMode() {
    var el = document.querySelector('input[name="mode"]:checked');
    return el ? el.value : 'start';
  }

  function readOpts() {
    return {
      initialPct: Number($('initialPct').value),
      targetPct: Number($('targetPct').value),
      amps: Number($('amps').value),
      volts: Number($('volts').value),
      nominalKwh: Number($('nominalKwh').value),
      sohPct: Number($('sohPct').value),
      efficiencyPct: Number($('efficiencyPct').value),
      capKw: Number($('capKw').value),
      consumptionKwhPer100km: consumptionInternal(),
      planId: $('planId').value,
      providerId: providerId(),
      customRateCents: customRateCents(),
      mode: currentMode(),
      timeMs: getTimeMs(),
      finishMs: getFinishMs(),
      carTimers: enabledTimersOf('calc'),
      timerBehaviour: timerBehaviourOf('calc')
    };
  }

  /* Dynamic header: car name + nominal capacity + provider/plan.
     v3.8: fed by the Settings car-model and electricity-provider
     selection (car name/capacity slots, Synergy plan name, or the
     Custom flat rate). Defaults read exactly as before:
     "Nissan Leaf ZE1 · 40 kWh · Synergy EV Add On". */
  function updateHeader() {
    var el = $('sub');
    if (!el) return;
    var car = ($('carName') && $('carName').value.trim()) || 'EV';
    var cap = Number($('nominalKwh').value);
    var planId = $('planId') ? $('planId').value : '';
    var plan = window.EVCalc.planFor(planId, customRateCents());
    var tail = '';
    if (providerId() === 'custom' || planId === 'custom') {
      var rate = customRateCents();
      tail = ' · ' + t('planCustom') +
        (isFinite(rate) && rate > 0 ? ' ' + rate.toFixed(2) + '¢/kWh' : '');
    } else if (plan) {
      tail = ' · Synergy ' + plan.name;
    }
    el.textContent = car +
      (isFinite(cap) && cap > 0 ? ' · ' + cap + ' kWh' : '') + tail;
  }

  /* v3.2 voltage dropdown + Custom manual entry. The numeric input
     stays the source of truth for calculations/persistence. */
  function syncVoltageUI(selectId, inputId) {
    var sel = $(selectId), input = $(inputId);
    if (!sel || !input) return;
    var v = Number(input.value);
    if (VOLTAGE_PRESETS.indexOf(v) !== -1) {
      sel.value = String(v); input.hidden = true;
    } else {
      sel.value = 'custom'; input.hidden = false;
    }
  }
  function wireVoltage(selectId, inputId, after) {
    $(selectId).addEventListener('change', function () {
      var sel = $(selectId), input = $(inputId);
      if (sel.value === 'custom') {
        input.hidden = false; input.focus(); input.select();
      } else {
        input.value = sel.value; input.hidden = true;
      }
      after();
    });
  }

  /* ---------- v3.2 Charge page (independent values) ---------- */
  function chargeMode() {
    var el = document.querySelector('input[name="cmode"]:checked');
    return el ? el.value : 'start';
  }
  function getChargeTimeMs() {
    return getPickerMs('cTimeDate', 'cTimeHour', 'cTimeMinute');
  }
  function readChargeOpts() {
    return {
      initialPct: Number($('cInitialPct').value),
      targetPct: Number($('cTargetPct').value),
      amps: Number($('cAmps').value),
      volts: Number($('cVolts').value),
      nominalKwh: Number($('nominalKwh').value),
      sohPct: Number($('sohPct').value),
      efficiencyPct: Number($('efficiencyPct').value),
      capKw: Number($('capKw').value),
      consumptionKwhPer100km: consumptionInternal(),
      planId: $('cPlanId').value,
      providerId: providerId(),
      customRateCents: customRateCents(),
      mode: chargeMode(),
      timeMs: getChargeTimeMs(),
      carTimers: enabledTimersOf('charge'),
      timerBehaviour: timerBehaviourOf('charge')
    };
  }
  /* v3.3: Timer 1 and Timer 2 are independent toggles — both may be
     on at once; both off = no car timer. Each has its own editable
     range on the Charge page, preset from Settings. */
  function timerIds(page, id) {
    if (page === 'calc') {
      return id === 'timer1'
        ? { enabled: 'calcTimer1Enabled',
            sh: 'calcT1StartHour', sm: 'calcT1StartMinute',
            eh: 'calcT1EndHour', em: 'calcT1EndMinute' }
        : { enabled: 'calcTimer2Enabled',
            sh: 'calcT2StartHour', sm: 'calcT2StartMinute',
            eh: 'calcT2EndHour', em: 'calcT2EndMinute' };
    }
    return id === 'timer1'
      ? { enabled: 'carTimer1Enabled',
          sh: 'ct1StartHour', sm: 'ct1StartMinute',
          eh: 'ct1EndHour', em: 'ct1EndMinute' }
      : { enabled: 'carTimer2Enabled',
          sh: 'ct2StartHour', sm: 'ct2StartMinute',
          eh: 'ct2EndHour', em: 'ct2EndMinute' };
  }
  function timerChargeIds(id) { return timerIds('charge', id); }
  function timerDefaultRange(id) {
    if (id === 'timer1') return {
      start: $('t1StartHour').value + ':' + $('t1StartMinute').value,
      end: $('t1EndHour').value + ':' + $('t1EndMinute').value };
    return {
      start: $('t2StartHour').value + ':' + $('t2StartMinute').value,
      end: $('t2EndHour').value + ':' + $('t2EndMinute').value };
  }
  function setTimerRange(page, id, start, end) {
    var ids = timerIds(page, id);
    var sp = String(start).split(':'), ep = String(end).split(':');
    $(ids.sh).value = pad(Number(sp[0]) || 0);
    $(ids.sm).value = pad(Number(sp[1]) || 0);
    $(ids.eh).value = pad(Number(ep[0]) || 0);
    $(ids.em).value = pad(Number(ep[1]) || 0);
  }
  function setChargeTimerRange(id, start, end) {
    setTimerRange('charge', id, start, end);
  }
  function applyTimerDefaultToCharge(id) {
    var r = timerDefaultRange(id);
    setChargeTimerRange(id, r.start, r.end);
    setTimerRange('calc', id, r.start, r.end);
  }
  function timerRangeOf(page, id) {
    var ids = timerIds(page, id);
    return { start: $(ids.sh).value + ':' + $(ids.sm).value,
             end: $(ids.eh).value + ':' + $(ids.em).value };
  }
  function chargeTimerRange(id) { return timerRangeOf('charge', id); }
  function timerStateOf(page) {
    var state = {};
    ['timer1', 'timer2'].forEach(function (id) {
      var r = timerRangeOf(page, id);
      state[id] = { enabled: !!$(timerIds(page, id).enabled).checked,
        start: r.start, end: r.end, behaviour: timerBehaviourOfTimer(page, id) };
    });
    return state;
  }
  function chargeTimerState() { return timerStateOf('charge'); }
  function calcTimerState() { return timerStateOf('calc'); }
  function setTimerStateOf(page, state, legacyBehaviour) {
    ['timer1', 'timer2'].forEach(function (id) {
      var st = (state && state[id]) || {};
      $(timerIds(page, id).enabled).checked = !!st.enabled;
      var d = timerDefaultRange(id);
      setTimerRange(page, id, st.start || d.start, st.end || d.end);
      setTimerBehaviourOfTimer(page, id, st.behaviour || legacyBehaviour);
    });
  }
  /* v3.5 per-timer behaviour: each timer own follow/ignore, shown
     only when enabled. timerBehaviourOf = legacy summary. */
  function timerBehaviourName(page, id) {
    return page + (id === 'timer1' ? 'Timer1' : 'Timer2') + 'Behaviour';
  }
  function timerBehaviourOfTimer(page, id) {
    var el = document.querySelector(
      'input[name="' + timerBehaviourName(page, id) + '"]:checked');
    return el && el.value === 'ignore' ? 'ignore' : 'follow';
  }
  function setTimerBehaviourOfTimer(page, id, behaviour) {
    var v = behaviour === 'ignore' ? 'ignore' : 'follow';
    document.querySelectorAll(
      'input[name="' + timerBehaviourName(page, id) + '"]')
      .forEach(function (el) { el.checked = el.value === v; });
  }
  function timerBehaviourOf(page) {
    return window.EVCalc.timerBehaviourSummary(enabledTimersOf(page)) || 'follow';
  }
  function setTimerBehaviourOf(page, behaviour) {
    ['timer1','timer2'].forEach(function (id) {
      setTimerBehaviourOfTimer(page, id, behaviour);
    });
  }
  function timersBehaviourLabel(timers) {
    return window.EVCalc.normalizeCarTimers(timers).map(function (tm) {
      return tm.label + ': ' + behaviourLabel(tm.behaviour);
    }).join('; ');
  }
  function enabledTimersOf(page) {
    var state = timerStateOf(page);
    return ['timer1', 'timer2'].filter(function (id) {
      return state[id].enabled;
    }).map(function (id) {
      return { id: id, label: id === 'timer1' ? 'Timer 1' : 'Timer 2',
        start: state[id].start, end: state[id].end,
        behaviour: state[id].behaviour };
    });
  }
  /* v3.7 rev02: the four timer fields always sit in one row;
     a disabled timer's two fields stay visible but greyed/disabled
     (its behaviour choice still only shows when enabled), so the
     row never reflows. Charge-page fields also disable while a
     session locks the page. */
  function syncTimerUI(page) {
    var anyOn = false;
    var locked = page === 'charge' && !!activeSession();
    ['timer1', 'timer2'].forEach(function (id) {
      var ids = timerIds(page, id);
      var on = !!$(ids.enabled).checked;
      if (on) anyOn = true;
      var box = $(timerBehaviourName(page, id) + 'Box');
      if (box) box.hidden = !on;
      [ids.sh, ids.sm, ids.eh, ids.em].forEach(function (fid) {
        if ($(fid)) $(fid).disabled = !on || locked;
      });
      [ids.sh, ids.eh].forEach(function (hid) {
        var wrap = document.querySelector(
          '[data-picker-for="' + hid + '"]');
        if (!wrap) return;
        wrap.hidden = false;
        var slot = wrap.closest ? wrap.closest('.timer-time-slot') : null;
        if (slot) slot.classList.toggle('timer-slot-off', !on);
        var btn = wrap.querySelector('.picker-compact');
        if (btn) btn.disabled = !on || locked;
        if ((!on || locked) && wrap.classList.contains('open')) {
          // Close an open picker whose timer was switched off/locked.
          wrap.classList.remove('open');
          if (slot) slot.classList.remove('picker-open');
          var panel = wrap.querySelector('.picker-panel');
          if (panel) panel.hidden = true;
        }
      });
    });
    updateTimerSummaries();
    return anyOn;
  }
  /* Summary shown while the Car timers section is collapsed:
     enabled timers with windows + behaviour, or "No car timer". */
  function timerSummaryText(page) {
    var enabled = enabledTimersOf(page);
    return enabled.length ? timersLabel(enabled) : t('noCarTimer');
  }
  function updateTimerSummaries() {
    [['calc', 'calcTimerSummary'], ['charge', 'chargeTimerSummary']]
      .forEach(function (pair) {
        var el = $(pair[1]);
        if (el) el.textContent = timerSummaryText(pair[0]);
      });
  }
  /* Timer window (ms) covering a session starting at startMs: the
     daily window that contains or next follows the start. End <= start
     time-of-day means it runs past midnight. */
  function timerWindowMs(startClock, endClock, anchorMs) {
    function atDay(dayOffset, clock) {
      var d = new Date(anchorMs);
      var parts = clock.split(':');
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset,
        Number(parts[0]), Number(parts[1]), 0, 0).getTime();
    }
    var best = null;
    for (var off = -1; off <= 1; off++) {
      var wStart = atDay(off, startClock);
      var wEnd = atDay(off, endClock);
      if (wEnd <= wStart) wEnd += 24 * 3600000;
      if (wEnd > anchorMs && (!best || wStart < best.startMs)) {
        best = { startMs: wStart, endMs: wEnd };
      }
    }
    return best;
  }
  function currentCarTimers(anchorMs) {
    return enabledTimersOf('charge').map(function (tm) {
      var win = timerWindowMs(tm.start, tm.end, anchorMs);
      return { id: tm.id, label: tm.label, start: tm.start, end: tm.end,
        behaviour: tm.behaviour,
        startMs: win ? win.startMs : NaN, endMs: win ? win.endMs : NaN };
    });
  }
  function sessionTimerBehaviour(session) {
    var timers = storedCarTimers(session);
    if (timers && timers.length) {
      return window.EVCalc.timerBehaviourSummary(timers);
    }
    return session && session.timerBehaviour === 'follow' ? 'follow' : 'ignore';
  }
  function behaviourLabel(behaviour) {
    return behaviour === 'follow' ? t('followTimer') : t('ignoreTimer');
  }
  /* Enabled timers stored on a session/record. v3.3 stores carTimers
     (list, possibly empty); v3.2 stored a single carTimer object.
     Returns null when the object predates timer recording entirely,
     so callers can fall back to the current toggles for display. */
  function storedCarTimers(obj) {
    if (!obj || (!('carTimers' in obj) && !('carTimer' in obj))) return null;
    var raw = obj.carTimers !== undefined ? obj.carTimers : obj.carTimer;
    var list = window.EVCalc.normalizeCarTimers(raw);
    var rawList = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    if (!rawList.some(function (x) { return x && x.behaviour; }) &&
        obj.timerBehaviour === 'ignore') {
      list.forEach(function (x) { x.behaviour = 'ignore'; });
    }
    return list;
  }
  function sessionCarTimers(session, anchorMs) {
    var stored = storedCarTimers(session);
    return stored !== null ? stored : currentCarTimers(anchorMs);
  }
  function timersLabel(timers) {
    return window.EVCalc.normalizeCarTimers(timers).map(function (t) {
      return t.label + ' · ' + t.start + '–' + t.end + ' · ' +
        behaviourLabel(t.behaviour);
    }).join('; ');
  }
  function timersCsvText(timers) {
    return window.EVCalc.normalizeCarTimers(timers).map(function (t) {
      return t.label + ' ' + t.start + '-' + t.end;
    }).join('; ');
  }
  /* Warnings use the union of the enabled windows: warn only where
     the planned charge falls outside every enabled window. */
  function timerWarningText(r, timers, behaviour) {
    var list = window.EVCalc.normalizeCarTimers(timers);
    if (!list.length || !r) return '';
    var followed = window.EVCalc.followedTimers(list);
    var ignored = list.filter(function (x) { return x.behaviour === 'ignore'; });
    if (followed.length) {
      var paused = (r.pausedIntervals || []).filter(function (iv) {
        return iv.endMs - iv.startMs > 60000;
      });
      if (!paused.length) return '';
      var parts = paused.map(function (iv) {
        return fmtClock(iv.startMs) + '–' + fmtClock(iv.endMs);
      }).join(', ');
      var zh = lang() === 'zh', ja = lang() === 'ja';
      return 'ℹ️ ' + (zh
        ? '跟車 timer：' + parts + ' 暫停充電，完成時間同電費已重新計（預計 ' +
          fmtTime(r.endMs) + ' 完成）。'
        : ja
        ? '車タイマーに従います：' + parts +
          ' は充電を一時停止し、終了時刻と料金を再計算しました（終了予定 ' +
          fmtTime(r.endMs) + '）。'
        : 'Follow car timer: charging pauses ' + parts +
          '; finish time and cost recalculated (predicted finish ' +
          fmtTime(r.endMs) + ').') +
        (ignored.length ? ' ' + (lang() === 'zh'
          ? '唔跟 ' + ignored.map(function(x){return x.label;}).join('、') +
            '：記得去部車入面 disable 咗佢。'
          : lang() === 'ja'
          ? ignored.map(function(x){return x.label;}).join('、') +
            ' は無視しています：車で無効化してください。'
          : 'Ignoring ' + ignored.map(function(x){return x.label;}).join(', ') +
            ': disable it in the car.') : '');
    }
    var gaps = window.EVCalc.carTimerGaps(list, r.startMs, r.endMs)
      .filter(function (g) { return g.endMs - g.startMs > 60000; });
    var msgs = [];
    gaps.forEach(function (gap) {
      if (gap.startMs <= r.startMs + 60000) {
        if (gap.after) {
          msgs.push('⚠️ ' + gap.after.label + ' (' + gap.after.start +
            '–' + gap.after.end + '): car will not start charging until ' +
            fmtTime(gap.after.startMs) + '.');
        }
      } else if (gap.before) {
        if (gap.after && gap.after.startMs < r.endMs - 60000) {
          msgs.push('⚠️ ' + gap.before.label + ' ends ' +
            fmtTime(gap.before.endMs) + ' — charging pauses until ' +
            gap.after.label + ' starts ' + fmtTime(gap.after.startMs) +
            ', so the predicted finish ' + fmtTime(r.endMs) +
            ' may slip.');
        } else {
          msgs.push('⚠️ ' + gap.before.label + ' ends ' +
            fmtTime(gap.before.endMs) + ', before the predicted finish ' +
            fmtTime(r.endMs) + ' — car will stop at the timer end and ' +
            'may not reach target %.' +
            (gap.after ? ' Next enabled window (' + gap.after.label +
              ') starts ' + fmtTime(gap.after.startMs) +
              ', after the predicted finish.' : ''));
        }
      }
    });
    var nowMs = Date.now();
    if (nowMs >= r.startMs && nowMs < r.endMs) {
      var nowGap = gaps.filter(function (g) {
        return nowMs >= g.startMs && nowMs < g.endMs;
      })[0];
      if (nowGap && nowGap.before) {
        msgs.push('⚠️ ' + nowGap.before.label + ' window has ended (' +
          fmtClock(nowGap.before.endMs) + ') — if the car timers are ' +
          'on, charging has stopped' +
          (nowGap.after ? ' until ' + nowGap.after.label + ' starts ' +
            fmtTime(nowGap.after.startMs) : '') + '.');
      }
    }
    if (msgs.length) {
      // v3.4 Ignore: remind ken the timer must actually be disabled
      // in the car, otherwise this continuous calculation is wrong.
      msgs.push(lang() === 'zh'
        ? '唔跟車 timer：記得去部車入面 disable 咗個 timer，唔係部車唔會照上面時間充。'
        : lang() === 'ja'
        ? '車タイマーを無視しています：車でタイマーを無効化してください。しないと上記の時刻どおり充電されません。'
        : 'Ignore car timer: disable the timer in the car, otherwise ' +
          'it will not charge at the times above.');
    }
    return msgs.join(' ');
  }
  function saveChargeValues() {
    var state = chargeTimerState();
    var enabled = currentCarTimers(Date.now());
    saveJson(CHARGE_KEY, {
      initialPct: $('cInitialPct').value, targetPct: $('cTargetPct').value,
      amps: $('cAmps').value, volts: $('cVolts').value,
      planId: $('cPlanId').value, prepMinutes: $('cPrepMinutes').value,
      mode: chargeMode(),
      time: isFinite(getChargeTimeMs()) ? toLocalInput(getChargeTimeMs()) : '',
      carTimers: state,
      timerBehaviour: timerBehaviourOf('charge'),
      // Legacy v3.2 fields (first enabled timer) for downgrade safety.
      carTimer: enabled.length ? enabled[0].id : 'off',
      ctStart: enabled.length ? enabled[0].start : state.timer1.start,
      ctEnd: enabled.length ? enabled[0].end : state.timer1.end
    });
  }
  /* Charge-page timer state from saved values, migrating the v3.2
     single choice (carTimer + ctStart/ctEnd) to independent toggles. */
  function chargeTimerStateFrom(v) {
    var state = {};
    ['timer1', 'timer2'].forEach(function (id) {
      var d = timerDefaultRange(id);
      state[id] = { enabled: false, start: d.start, end: d.end };
    });
    if (v && v.carTimers && typeof v.carTimers === 'object' &&
        !Array.isArray(v.carTimers)) {
      ['timer1', 'timer2'].forEach(function (id) {
        var t = v.carTimers[id];
        if (t && typeof t === 'object') {
          state[id].enabled = !!t.enabled;
          if (t.start) state[id].start = t.start;
          if (t.end) state[id].end = t.end;
          state[id].behaviour = t.behaviour || v.timerBehaviour || 'follow';
        }
      });
    } else if (v && Array.isArray(v.carTimers)) {
      window.EVCalc.normalizeCarTimers(v.carTimers).forEach(function (t) {
        state[t.id] = { enabled: true, start: t.start, end: t.end,
          behaviour: t.behaviour || v.timerBehaviour || 'follow' };
      });
    } else if (v && (v.carTimer === 'timer1' || v.carTimer === 'timer2')) {
      state[v.carTimer].enabled = true;
      if (v.ctStart) state[v.carTimer].start = v.ctStart;
      if (v.ctEnd) state[v.carTimer].end = v.ctEnd;
    }
    return state;
  }
  function setChargeValues(v) {
    $('cInitialPct').value = v.initialPct;
    $('cTargetPct').value = v.targetPct;
    $('cAmps').value = v.amps;
    $('cVolts').value = v.volts;
    $('cPlanId').value = v.planId;
    $('cPrepMinutes').value = v.prepMinutes;
    document.querySelector('input[name="cmode"][value="' +
      (v.mode === 'finish' ? 'finish' : 'start') + '"]').checked = true;
    var ms = v.time ? new Date(v.time).getTime() : NaN;
    setPickerMs('cTimeDate', 'cTimeHour', 'cTimeMinute',
      isFinite(ms) ? ms : window.EVCalc.nextOccurrence(23, 0, Date.now()));
    var state = chargeTimerStateFrom(v);
    setTimerStateOf('charge', state, v.timerBehaviour);
    syncVoltageUI('cVoltsSelect', 'cVolts');
  }
  function loadChargeValues() {
    populateSelects('cTimeHour', 'cTimeMinute');
    var saved = loadJson(CHARGE_KEY, null);
    if (saved) { setChargeValues(saved); return; }
    // First run on v3.2: seed Charge page from Calc values.
    setChargeValues({
      initialPct: $('initialPct').value, targetPct: $('targetPct').value,
      amps: $('amps').value, volts: $('volts').value,
      planId: $('planId').value, prepMinutes: $('prepMinutes').value,
      mode: currentMode(),
      time: isFinite(getTimeMs()) ? toLocalInput(getTimeMs()) : '',
      carTimers: { timer1: { enabled: false }, timer2: { enabled: false } }
    });
  }
  /* v3.4 rev02: clone is disabled while a session is active, so it
     cannot overwrite the Charge page values mid-session. */
  function syncCloneButton() {
    var btn = $('cloneToChargeBtn');
    if (!btn) return;
    var locked = !!activeSession();
    btn.disabled = locked;
    btn.setAttribute('aria-disabled', locked ? 'true' : 'false');
    var hint = $('cloneDisabledHint');
    if (hint) hint.hidden = !locked;
  }
  function cloneToCharge() {
    if (activeSession()) { syncCloneButton(); return; }
    var keepTimers = calcTimerState();
    var windowMode = currentMode() === 'window';
    var cloneTarget = $('targetPct').value;
    if (windowMode) {
      // Start + Finish has no target input: clone the computed end %.
      try {
        var wr = window.EVCalc.calculate(readOpts());
        cloneTarget = String(Math.round(wr.endPct * 100) / 100);
      } catch (e) { /* keep typed target; Charge page shows the error */ }
    }
    setChargeValues({
      initialPct: $('initialPct').value, targetPct: cloneTarget,
      amps: $('amps').value, volts: $('volts').value,
      planId: $('planId').value, prepMinutes: $('prepMinutes').value,
      mode: windowMode ? 'start' : currentMode(),
      time: isFinite(getTimeMs()) ? toLocalInput(getTimeMs()) : '',
      carTimers: keepTimers,
      timerBehaviour: timerBehaviourOf('calc')
    });
    saveChargeValues();
    renderCharge();
    showPage('charge');
  }
  var lastChargeResult = null;
  function renderCharge() {
    if (!$('cInitialPct')) return;
    saveChargeValues();
    syncPctSliders();
    var ampsVal = Number($('cAmps').value);
    document.querySelectorAll('[data-camps]').forEach(function (btn) {
      var match = Number(btn.getAttribute('data-camps')) === ampsVal;
      btn.classList.toggle('selected', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    $('cTimeLabel').textContent = chargeMode() === 'finish' ? t('finishBy') : t('startAt');
    $('cStartPresets').hidden = chargeMode() !== 'start';
    $('cFinishPresets').hidden = chargeMode() !== 'finish';
    var selMs = getChargeTimeMs();
    $('cTimeReadout').textContent = isFinite(selMs)
      ? t('selected', { time: fmtTime(selMs) }) : '';
    syncTimerUI('charge');
    var errEl = $('cError');
    try {
      var session = activeSession();
      var r = session ? sessionResult(session)
        : window.EVCalc.calculate(readChargeOpts());
      lastChargeResult = r;
      errEl.hidden = true;
      var timers = session ? sessionCarTimers(session, r.startMs)
        : currentCarTimers(r.startMs);
      var behaviour = session ? sessionTimerBehaviour(session)
        : timerBehaviourOf('charge');
      var warn = timerWarningText(r, timers, behaviour);
      var warnEl = $('timerWarning');
      warnEl.hidden = !warn;
      warnEl.textContent = warn;
      var overtimeNow = session ? sessionNowMs(session) : Date.now();
      if (session && sessionIsPaused(session) && !finishReviewOpen) {
        overtimeNow = Math.min(overtimeNow, sessionPausedSince(session));
      }
      var overtime = window.EVCalc.overtimeCost(r.inputs.planId,
        r.endMs, overtimeNow, r.wallPowerKw, timers, behaviour,
        session ? sessionPauseIntervals(session) : [],
        session ? sessionPausedSince(session) : null,
        rateFor(r.inputs.planId, r.inputs.customRateCents));
      var totalDollars = r.cost.totalDollars +
        (overtime ? overtime.costDollars : 0);
      $('chargeResult').innerHTML =
        '<div class="kv"><span>' + t('start') + '</span><b>' + fmtTime(r.startMs) + '</b></div>' +
        '<div class="kv"><span>' + t('finish') + '</span><b>' + fmtTime(r.endMs) + '</b></div>' +
        '<div class="kv"><span>' + t('duration') + '</span><b>' + fmtDuration(r.durationHours) +
          (r.pausedMs > 60000
            ? ' + ' + t('pausedFor', { time: fmtDuration(r.pausedMs / 3600000) })
            : '') +
          (r.manualPausedMs > 60000
            ? ' + ' + t('pausedManualFor', { time: fmtDuration(r.manualPausedMs / 3600000) })
            : '') + '</b></div>' +
        '<div class="kv"><span>' + t('wallEnergy') + '</span><b>' + r.wallKwh.toFixed(2) + ' kWh @ ' +
          r.wallPowerKw.toFixed(2) + ' kW' + (r.cappedByCar ? t('capped') : '') + '</b></div>' +
        (timers.length ? '<div class="kv"><span>' + t('carTimer') + '</span><b>' +
          timersLabel(timers) +
          '</b></div>' : '') +
        '<div class="kv"><span>' + t(overtime ? 'totalCostOvertime' : 'totalCost') + '</span><b class="big">' + fmtMoney(totalDollars) + '</b></div>';
      $('chargeTimebar').innerHTML = timeBarHtml(r, timers, session ? {
        nowMs: sessionNowMs(session),
        pauseIntervals: sessionPauseIntervals(session),
        pausedSinceMs: sessionPausedSince(session)
      } : null);
    } catch (e) {
      lastChargeResult = null;
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + e.message;
      $('chargeResult').innerHTML = '';
      $('chargeTimebar').innerHTML = '';
      $('timerWarning').hidden = true;
    }
    applyChargeLock();
    syncInitialLabels();
    renderAlarmStatus();
  }

  /* ---------- Charging timeline (time bar) ---------- */

  function fmtClock(ms) {
    var d = new Date(ms);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  // Colour by rate: cheap green, mid amber, expensive red.
  function bandColour(rateCents) {
    if (rateCents <= 10) return '#1b9e57';   // midday super off-peak 8.852c
    if (rateCents <= 21) return '#57b96a';   // EV overnight super 19.9172c
    if (rateCents <= 30) return '#e0a800';   // off-peak 24.3431c
    if (rateCents <= 40) return '#e07b24';   // A1 flat 33.2621c
    return '#d93a2b';                        // peak 55.3253c
  }

  function barColourMode() {
    var el = $('barColourMode');
    var v = el ? el.value : 'hybrid';
    return (v === 'temperature' || v === 'synergy' || v === 'hybrid')
      ? v : 'hybrid';
  }
  function tempColour(tempC) {
    var band = window.EVCalc.tempBand(tempC);
    return band === 'green' ? '#1b9e57'
      : (band === 'amber' ? '#e0a800' : '#d93a2b');
  }
  function weatherHourly() {
    return weatherData && Array.isArray(weatherData.hourly)
      ? weatherData.hourly : [];
  }
  function timeBarHtml(r, timersInput, opts) {
    var segs = (r.cost && r.cost.segments) || [];
    var plannedMs = r.endMs - r.startMs;
    if (!segs.length || !(plannedMs > 0)) return '';
    var nowMs = opts && isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    var mode = barColourMode();
    var hourly = weatherHourly();
    var hasTemp = hourly.length > 0 &&
      window.EVCalc.tempAtMs(hourly, r.startMs) !== null;
    if (mode === 'temperature' && !hasTemp) mode = 'synergy';
    // v2.6: overtime extends the bar scale to now instead of clamping
    // the marker at the planned finish.
    var overtime = !r.noOvertime && nowMs > r.endMs;
    var scaleEndMs = overtime ? nowMs : r.endMs;
    var totalMs = scaleEndMs - r.startMs;
    function segHtml(seg, isOvertime) {
      var pct = ((seg.endMs - seg.startMs) / totalMs) * 100;
      if (seg.paused || seg.idle) {
        // v3.7 rev01: outside-car-timer periods are blocked out with
        // a dark diagonal hatch + ⊘ (not red: red already means peak
        // tariff / >35°C; purple is manual pause) in every colour mode.
        var outsideTimer = seg.paused && !seg.manualPaused;
        var ptip = t(seg.idle ? 'idleLabel'
          : (seg.manualPaused ? 'pausedManualLabel' : 'outsideTimerLabel')) +
          ' · ' + fmtClock(seg.startMs) + '–' + fmtClock(seg.endMs);
        var pinner = pct >= 28 && outsideTimer
          ? '<span class="tb-seg-label">' + t('outsideTimerShort') + '</span>'
          : pct >= 8
          ? '<span class="tb-seg-label">' +
            (outsideTimer ? '⊘' : '⏸') + '</span>' : '';
        return '<div class="tb-seg ' +
          (seg.manualPaused ? 'tb-seg-manual-paused'
            : outsideTimer ? 'tb-seg-outside-timer' : 'tb-seg-paused') +
          '" style="width:' +
          pct.toFixed(3) + '%" title="' + ptip + '" aria-label="' + ptip +
          '">' + pinner + '</div>';
      }
      var segTemp = hasTemp
        ? window.EVCalc.tempAtMs(hourly, (seg.startMs + seg.endMs) / 2)
        : null;
      var tip = (isOvertime ? 'Overtime · ' : '') + seg.label + ' · ' +
        seg.rateCents.toFixed(4) + '¢/kWh · ' +
        fmtClock(seg.startMs) + '–' + fmtClock(seg.endMs) +
        (segTemp !== null ? ' · ' + segTemp.toFixed(1) + '°C' : '');
      var inner = '';
      if (pct >= 16) {
        inner = '<span class="tb-seg-label">' +
          (mode === 'temperature' && segTemp !== null
            ? segTemp.toFixed(0) + '°C'
            : (isOvertime ? 'overtime ' : '') +
              seg.rateCents.toFixed(1) + '¢') + '</span>';
      }
      var baseColour = (mode === 'temperature' && segTemp !== null)
        ? tempColour(segTemp) : bandColour(seg.rateCents);
      var bg = isOvertime
        ? 'repeating-linear-gradient(45deg,' + baseColour +
          ' 0 8px,#d93a2b 8px 16px)'
        : baseColour;
      return '<div class="tb-seg' + (isOvertime ? ' tb-seg-overtime' : '') +
        '" style="width:' + pct.toFixed(3) + '%;background:' + bg +
        '" title="' + tip + '" aria-label="' + tip + '">' + inner + '</div>';
    }
    var bars = segs.map(function (seg) { return segHtml(seg, false); }).join('');
    var overtimeSegs = [];
    if (overtime && window.EVCalc && EVCalc.costForWindow) {
      try {
        var otTimers = window.EVCalc.normalizeCarTimers(timersInput);
        var otIvs = EVCalc.effectiveChargingIntervals({
          carTimers: otTimers, fromMs: r.endMs, toMs: nowMs,
          pauseIntervals: (opts && opts.pauseIntervals) || [],
          pausedSinceMs: opts ? opts.pausedSinceMs : null
        });
        var otPaused = [], otCursor = r.endMs;
        var manualIvs = ((opts && opts.pauseIntervals) || []).concat(
          opts && opts.pausedSinceMs
            ? [{ startMs: opts.pausedSinceMs, endMs: nowMs }] : []);
        otIvs.forEach(function (iv) {
          if (iv.startMs > otCursor) {
            otPaused.push({ startMs: otCursor, endMs: iv.startMs });
          }
          if (iv.endMs > otCursor) otCursor = iv.endMs;
        });
        if (otCursor < nowMs) {
          otPaused.push({ startMs: otCursor, endMs: nowMs });
        }
        otPaused.forEach(function (iv) {
          iv.manualPaused = manualIvs.some(function (m) {
            return m.startMs < iv.endMs && m.endMs > iv.startMs;
          });
        });
        overtimeSegs = EVCalc.costForIntervals(
          r.inputs.planId, otIvs, r.wallPowerKw, otPaused,
          rateFor(r.inputs.planId, r.inputs.customRateCents)).segments || [];
      } catch (e) { overtimeSegs = []; }
      bars += overtimeSegs.map(function (seg) { return segHtml(seg, true); }).join('');
    }
    // Legend follows the colour mode; paused/idle always listed.
    var seen = {};
    var legend = segs.concat(overtimeSegs).filter(function (seg) {
      if (seen[seg.bandId]) return false;
      seen[seg.bandId] = true;
      return true;
    }).map(function (seg) {
      if (seg.paused || seg.idle) {
        var outsideTimer = seg.paused && !seg.manualPaused;
        return '<span class="tb-legend-item"><span class="tb-swatch ' +
          (seg.manualPaused ? 'tb-swatch-manual-paused'
            : outsideTimer ? 'tb-swatch-outside-timer' : 'tb-swatch-paused') +
          '"></span>' +
          t(seg.idle ? 'idleLabel'
            : (seg.manualPaused ? 'pausedManualLabel' : 'outsideTimerLabel')) +
          '</span>';
      }
      if (mode === 'temperature') return '';
      return '<span class="tb-legend-item"><span class="tb-swatch" style="background:' +
        bandColour(seg.rateCents) + '"></span>' + seg.label + ' · ' +
        seg.rateCents.toFixed(4) + '¢/kWh</span>';
    }).join('');
    if (mode !== 'synergy' && hasTemp) {
      legend += '<span class="tb-legend-item"><span class="tb-swatch" style="background:#1b9e57"></span>' +
        t('legendTempGreen') + '</span>' +
        '<span class="tb-legend-item"><span class="tb-swatch" style="background:#e0a800"></span>' +
        t('legendTempAmber') + '</span>' +
        '<span class="tb-legend-item"><span class="tb-swatch" style="background:#d93a2b"></span>' +
        t('legendTempRed') + '</span>';
    }
    if (overtime) {
      legend += '<span class="tb-legend-item"><span class="tb-swatch tb-swatch-overtime"></span>Overtime (striped)</span>';
    }
    var nowPct = ((nowMs - r.startMs) / totalMs) * 100;
    var clampedPct = Math.min(100, Math.max(0, nowPct));
    var overMin = Math.round((nowMs - r.endMs) / 60000);
    var nowNote = nowMs < r.startMs ? ' (before start)'
      : (overtime ? ' (overtime +' + Math.floor(overMin / 60) + ':' +
          pad(overMin % 60) + ')' : '');
    var labelSide = clampedPct > 70 ? ' tb-label-left' : ' tb-label-right';
    var marker = '<div class="tb-marker-row" aria-hidden="true">' +
      '<div class="tb-marker" style="left:' + clampedPct.toFixed(2) + '%">' +
      '<span class="tb-triangle">▼</span>' +
      '<span class="tb-now-label' + labelSide + '">now ' + fmtClock(nowMs) +
      nowNote + '</span></div></div>';
    var nowLine = '<div class="tb-now-line" aria-hidden="true" style="left:' +
      clampedPct.toFixed(2) + '%"></div>';
    var finishPct = (plannedMs / totalMs) * 100;
    var finishTick = overtime
      ? '<div class="tb-finish-line" aria-hidden="true" style="left:' +
        finishPct.toFixed(2) + '%"></div>' : '';
    var times = overtime
      ? '<div class="tb-times tb-times-overtime"><span>' + fmtClock(r.startMs) +
        '</span><span class="tb-finish-label" style="left:' +
        finishPct.toFixed(2) + '%">finish ' + fmtClock(r.endMs) +
        '</span><span>' + fmtClock(nowMs) + '</span></div>'
      : '<div class="tb-times"><span>' + fmtClock(r.startMs) + '</span><span>' +
        fmtClock(r.endMs) + '</span></div>';
    // v3.3: one row per enabled timer, both windows drawn. A window
    // outside the bar scale shows as a dashed chip at the nearer edge
    // so both enabled timers stay visible without stretching the bar.
    var timerRows = window.EVCalc.normalizeCarTimers(timersInput)
      .map(function (timer) {
        var near = window.EVCalc.timerWindowInstances(
          timer, r.startMs - 86400000, scaleEndMs + 86400000);
        var wins = near.filter(function (w) {
          return w.endMs > r.startMs && w.startMs < scaleEndMs;
        });
        var outside = false;
        if (!wins.length && near.length) {
          wins = [near.slice().sort(function (a, b) {
            function dist(w) {
              return w.endMs <= r.startMs ? r.startMs - w.endMs
                : w.startMs - scaleEndMs;
            }
            return dist(a) - dist(b);
          })[0]];
          outside = true;
        }
        var label = timer.label + ' ' + timer.start + '–' + timer.end +
          ' · ' + behaviourLabel(timer.behaviour);
        var windowsHtml = wins.map(function (w, i) {
          var tLeft, tRight;
          if (outside) {
            tLeft = w.endMs <= r.startMs ? 0 : 96;
            tRight = tLeft + 4;
          } else {
            tLeft = Math.min(100, Math.max(0,
              ((w.startMs - r.startMs) / totalMs) * 100));
            tRight = Math.min(100, Math.max(0,
              ((w.endMs - r.startMs) / totalMs) * 100));
            if (tRight - tLeft < 1.5) tRight = Math.min(100, tLeft + 1.5);
          }
          var labelHtml = i === 0
            ? '<span class="tb-timer-label' +
              (timer.id === 'timer2' ? ' tb-timer-label-timer2' : '') +
              '" style="left:' + tLeft.toFixed(2) + '%' +
              (tLeft > 70 ? ';transform:translateX(-100%)' : '') + '">' +
              label + (outside ? (w.endMs <= r.startMs ? ' ←' : ' →') : '') +
              '</span>'
            : '';
          return '<div class="tb-timer-window' +
            (timer.id === 'timer2' ? ' tb-timer-window-timer2' : '') +
            (outside || timer.behaviour === 'ignore'
              ? ' tb-timer-window-outside' : '') +
            '" data-timer="' + timer.id + '" style="left:' +
            tLeft.toFixed(2) + '%;width:' + (tRight - tLeft).toFixed(2) +
            '%"></div>' + labelHtml;
        }).join('');
        return '<div class="tb-timer-row" aria-hidden="true">' +
          windowsHtml + '</div>';
      }).join('');
    // Hybrid: thin temperature strip under the tariff bar, split at
    // forecast hour boundaries so both read at a glance.
    var tempStrip = '';
    if (mode === 'hybrid' && hasTemp) {
      var cuts = [r.startMs, scaleEndMs];
      hourly.forEach(function (h) {
        if (h.atMs > r.startMs && h.atMs < scaleEndMs) cuts.push(h.atMs);
      });
      cuts.sort(function (a, b) { return a - b; });
      var stripSegs = '';
      for (var ci = 1; ci < cuts.length; ci++) {
        if (cuts[ci] <= cuts[ci - 1]) continue;
        var cTemp = window.EVCalc.tempAtMs(hourly,
          (cuts[ci - 1] + cuts[ci]) / 2);
        if (cTemp === null) continue;
        var cPct = ((cuts[ci] - cuts[ci - 1]) / totalMs) * 100;
        stripSegs += '<div class="tb-temp-seg" style="width:' +
          cPct.toFixed(3) + '%;background:' + tempColour(cTemp) +
          '" title="' + fmtClock(cuts[ci - 1]) + '–' + fmtClock(cuts[ci]) +
          ' · ' + cTemp.toFixed(1) + '°C">' +
          (cPct >= 14 ? '<span class="tb-seg-label">' +
            cTemp.toFixed(0) + '°C</span>' : '') + '</div>';
      }
      if (stripSegs) {
        tempStrip = '<div class="tb-strip-label">' + t('tempStripLabel') +
          '</div><div class="tb-temp-strip">' + stripSegs + '</div>';
      }
    }
    // v3.7 rev02: the "Charging timeline" title is the static
    // collapse heading above this body; only the overtime note
    // stays inside so it still shows when expanded.
    return '<div class="timebar">' +
      (overtime ? '<div class="tb-overtime-note">' + t('overtime') +
        '</div>' : '') + marker +
      '<div class="tb-bar-wrap"><div class="tb-bar" role="img" aria-label="Charging from ' + fmtTime(r.startMs) +
        ' to ' + fmtTime(r.endMs) + ', coloured by ' +
        (mode === 'temperature' ? 'temperature' : 'electricity rate band') +
        '; current time ' +
        fmtClock(nowMs) + nowNote + '">' + bars + '</div>' + finishTick + nowLine + '</div>' +
      tempStrip + timerRows + times +
      '<div class="tb-legend">' + legend + '</div></div>';
  }

  var lastResult = null;
  var lastCheapest = null;

  // Battery sliders <-> number inputs, two-way sync.
  function syncPctValueLabel(inputId) {
    var el = $(inputId + 'Value');
    if (!el) return;
    var v = Number($(inputId).value);
    el.textContent = isFinite(v) ? '(' + Math.round(v) + '%)' : '';
  }
  function syncPctSliders() {
    [['initialPct', 'initialPctRange'],
     ['targetPct', 'targetPctRange'],
     ['cInitialPct', 'cInitialPctRange'],
     ['cTargetPct', 'cTargetPctRange']].forEach(function (ids) {
      var v = Number($(ids[0]).value);
      if (isFinite(v) && $(ids[1])) {
        $(ids[1]).value = Math.min(100, Math.max(0, Math.round(v)));
      }
      syncPctValueLabel(ids[0]);
    });
  }

  /* v3.7 rev02 slider lag: dragging a % slider used to run the
     full recalc + result/timeline/cheapest render (and, from
     Calc, the Charge render too) on every input event. Now the
     number + % label update immediately on each event, while the
     heavy render is debounced (leading render, then trailing
     after a 140 ms pause in the drag, 600 ms max wait during a
     continuous drag) and flushed immediately on release
     ('change'), so the final value always renders at once.
     Closed time pickers likewise skip their panel rebuild until
     opened (see picker sync). */
  var SLIDER_DEBOUNCE_MS = 140;
  var SLIDER_MAX_WAIT_MS = 600;
  var sliderRenderState = {
    calc: { lastEnd: 0, timer: null, queuedSince: null },
    charge: { lastEnd: 0, timer: null, queuedSince: null }
  };
  function runSliderRender(kind) {
    var st = sliderRenderState[kind];
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    st.queuedSince = null;
    if (kind === 'calc') {
      // render() also renders Charge, so a pending Charge render
      // is covered by this one.
      var ch = sliderRenderState.charge;
      if (ch.timer) { clearTimeout(ch.timer); ch.timer = null; }
      ch.queuedSince = null;
      render();
      ch.lastEnd = Date.now();
    } else {
      renderCharge();
    }
    // Timed from completion: if a render itself is slow, the next
    // drag event must not immediately trigger another one.
    st.lastEnd = Date.now();
  }
  function scheduleSliderRender(kind) {
    var st = sliderRenderState[kind];
    var now = Date.now();
    if (!st.timer && now - st.lastEnd >= SLIDER_DEBOUNCE_MS) {
      runSliderRender(kind); // leading render
      return;
    }
    if (st.queuedSince === null) st.queuedSince = now;
    if (st.timer) clearTimeout(st.timer);
    // Debounce to a pause in the drag, capped so a long continuous
    // drag still refreshes the result periodically.
    var delay = Math.min(SLIDER_DEBOUNCE_MS,
      Math.max(0, st.queuedSince + SLIDER_MAX_WAIT_MS - now));
    st.timer = setTimeout(function () {
      st.timer = null;
      runSliderRender(kind);
    }, delay);
  }
  function flushSliderRender(kind) { runSliderRender(kind); }

  /* v3.4 rev02: the % you enter is your CURRENT level when charging
     starts now (or in Start + Finish mode); with a planned future
     start it is the level expected AT that start. 5-minute grace
     matches the planned-vs-now threshold used by Charge now. */
  function syncInitialLabels() {
    var calcKey;
    if (currentMode() === 'window') calcKey = 'initialPctCurrent';
    else if (lastResult) {
      calcKey = lastResult.startMs <= Date.now() + 5 * 60000
        ? 'initialPctCurrent' : 'initialPctAtStart';
    } else if (currentMode() === 'start' &&
        getTimeMs() <= Date.now() + 5 * 60000) {
      calcKey = 'initialPctCurrent';
    } else calcKey = 'initialPctAtStart';
    if ($('calcInitialPctLabel')) {
      $('calcInitialPctLabel').textContent = t(calcKey);
    }
    if ($('initialPctRange')) {
      $('initialPctRange').setAttribute('aria-label', t(calcKey));
    }
    var chargeKey;
    if (activeSession()) chargeKey = 'initialPctAtStart';
    else if (lastChargeResult) {
      chargeKey = lastChargeResult.startMs <= Date.now() + 5 * 60000
        ? 'initialPctCurrent' : 'initialPctAtStart';
    } else if (chargeMode() === 'start' &&
        getChargeTimeMs() <= Date.now() + 5 * 60000) {
      chargeKey = 'initialPctCurrent';
    } else chargeKey = 'initialPctAtStart';
    if ($('chargeInitialPctLabel')) {
      $('chargeInitialPctLabel').textContent = t(chargeKey);
    }
    syncCombinedPickers();
    syncSliderSteppers();
  }

  function render() {
    syncProviderUI();
    saveSettings();
    syncPctSliders();
    // Highlight the amp preset matching the current (possibly manual) value.
    var ampsVal = Number($('amps').value);
    document.querySelectorAll('[data-amps]').forEach(function (btn) {
      var match = Number(btn.getAttribute('data-amps')) === ampsVal;
      btn.classList.toggle('selected', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    var windowMode = currentMode() === 'window';
    $('timeLabel').textContent = currentMode() === 'finish' ? t('finishBy') : t('startAt');
    // v3.4 rev02: Start + Finish shows BOTH preset rows (start row
    // sets start only, finish row sets finish only); other modes
    // keep showing only their own row.
    $('startPresets').hidden = currentMode() === 'finish';
    $('finishPresets').hidden = currentMode() === 'start';
    syncCloneButton();
    $('targetPctField').hidden = windowMode;
    $('targetChips').hidden = windowMode;
    $('finishPicker').hidden = !windowMode;
    $('finishReadout').hidden = !windowMode;
    // Custom 24-hour picker; readout confirms the selection in 24-hour.
    var selMs = getTimeMs();
    $('timeReadout').textContent = isFinite(selMs)
      ? t('selected', { time: fmtTime(selMs) })
      : '';
    var finMs = getFinishMs();
    $('finishReadout').textContent = isFinite(finMs)
      ? t('finishAt') + ': ' + fmtTime(finMs) + ' · ' + t('windowHint')
      : '';
    syncTimerUI('calc');
    var errEl = $('error');
    var resultEl = $('result');
    var cheapestEl = $('cheapest');
    var timebarEl = $('timebar');
    updateHeader();
    try {
      var session = null; // v3.2: Calc is a pure calculator
      var r = window.EVCalc.calculate(readOpts());
      lastResult = r;
      // v3.1: overtime past planned finish counts into the total.
      var overtime = r.noOvertime ? null
        : window.EVCalc.overtimeCost(r.inputs.planId,
          r.endMs, Date.now(), r.wallPowerKw, r.carTimers, r.timerBehaviour,
          [], null, r.inputs.customRateCents);
      errEl.hidden = true;
      var calcWarn = timerWarningText(r, r.carTimers, r.timerBehaviour);
      $('calcTimerWarning').hidden = !calcWarn;
      $('calcTimerWarning').textContent = calcWarn;

      var rows = r.cost.breakdown.map(function (b) {
        return '<tr><td>' + b.label + '</td><td>' + b.rateCents.toFixed(4) + '¢</td>' +
          '<td>' + b.kwh.toFixed(2) + ' kWh</td><td>' + fmtMoney(b.costDollars) + '</td></tr>';
      }).join('');
      if (overtime) {
        var otRate = overtime.kwh > 0
          ? (overtime.costDollars * 100 / overtime.kwh) : 0;
        rows += '<tr><td>' + t('overtimeRow') + ' (' + fmtClock(r.endMs) +
          '–' + fmtClock(overtime.endMs) + ')</td><td>' +
          otRate.toFixed(4) + '¢</td><td>' + overtime.kwh.toFixed(2) +
          ' kWh</td><td>' + fmtMoney(overtime.costDollars) + '</td></tr>';
      }
      var totalDollars = r.cost.totalDollars +
        (overtime ? overtime.costDollars : 0);

      resultEl.innerHTML =
        '<div class="kv"><span>' + t('start') + '</span><b>' + fmtTime(r.startMs) + '</b></div>' +
        '<div class="kv"><span>' + t('finish') + '</span><b>' + fmtTime(r.endMs) + '</b></div>' +
        '<div class="kv"><span>' + t('duration') + '</span><b>' + fmtDuration(r.durationHours) +
          (r.pausedMs > 60000
            ? ' + ' + t('pausedFor', { time: fmtDuration(r.pausedMs / 3600000) })
            : '') + '</b></div>' +
        (r.inputs.mode === 'window'
          ? '<div class="kv"><span>' + t('endPct') + '</span><b class="big">' +
            fmtPct(r.endPct) + '% (+' + fmtPct(r.pctGained) + '%)</b></div>' +
            (r.fullAtMs
              ? '<div class="kv"><span>' + t('fullAt') + '</span><b>' +
                fmtTime(r.fullAtMs) +
                (r.idleMs > 60000
                  ? ' · ' + t('idleFor', { time: fmtDuration(r.idleMs / 3600000) })
                  : '') + '</b></div>' : '')
          : '') +
        (r.carTimers.length
          ? '<div class="kv"><span>' + t('carTimer') + '</span><b>' +
            timersLabel(r.carTimers) + '</b></div>' : '') +
        '<div class="kv"><span>' + t('energyBattery') + '</span><b>' + r.energyBatteryKwh.toFixed(2) +
          ' kWh (' + t('usable') + ' ' + r.effectiveKwh.toFixed(1) + ' kWh)</b></div>' +
        '<div class="kv"><span>' + t('wallEnergy') + '</span><b>' + r.wallKwh.toFixed(2) + ' kWh @ ' +
          r.wallPowerKw.toFixed(2) + ' kW' + (r.cappedByCar ? t('capped') : '') + '</b></div>' +
        '<div class="kv"><span>' + t('rangeAdded') + '</span><b>' + t('approx') + ' ' + Math.round(r.rangeKm) + ' km (' +
          (consumptionUnit() === 'kmkwh'
            ? (100 / r.inputs.consumptionKwhPer100km).toFixed(2) + ' km/kWh'
            : r.inputs.consumptionKwhPer100km.toFixed(1) + ' kWh/100km') +
          ')</b></div>' +
        '<div class="kv"><span>' + t(overtime ? 'totalCostOvertime' : 'totalCost') + '</span><b class="big">' + fmtMoney(totalDollars) + '</b></div>' +
        '<table><thead><tr><th>' + t('timeBand') + '</th><th>' + t('rate') + '</th><th>' + t('energy') + '</th><th>' + t('cost') + '</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>';
      timebarEl.innerHTML = timeBarHtml(r, r.carTimers);

      // Cheapest-start suggestion (not while a session is running:
      // detail above already reflects the session window).
      lastCheapest = r.inputs.mode === 'window' ? null
        : window.EVCalc.cheapestStart(readOpts(), Date.now());
      if (lastCheapest && lastCheapest.savingDollars > 0.005 &&
          Math.abs(lastCheapest.startMs - r.startMs) > 60000) {
        cheapestEl.innerHTML =
          '<div class="cheapest">' + t('cheaper', { time: fmtTime(lastCheapest.startMs),
            cost: fmtMoney(lastCheapest.totalDollars),
            saving: fmtMoney(lastCheapest.savingDollars) }) +
          ' <button type="button" id="applyCheapest" class="chip">' + t('useTime') + '</button></div>';
        $('applyCheapest').addEventListener('click', function () {
          document.querySelector('input[name="mode"][value="start"]').checked = true;
          setTimeMs(lastCheapest.startMs);
          render();
        });
      } else if (lastCheapest) {
        cheapestEl.innerHTML = '<div class="cheapest">' +
          t('cheapestOk', { cost: fmtMoney(lastCheapest.totalDollars) }) + '</div>';
      } else if (r.inputs.mode === 'window') {
        cheapestEl.innerHTML = '';
      } else {
        cheapestEl.innerHTML = '<div class="cheapest">' + t('notEnough') + '</div>';
      }
    } catch (e) {
      lastResult = null;
      lastCheapest = null;
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + e.message;
      $('calcTimerWarning').hidden = true;
      resultEl.innerHTML = '';
      timebarEl.innerHTML = '';
      cheapestEl.innerHTML = '';
    }
    syncInitialLabels();
    updateCalEffWarning();
    renderCharge();
  }

  /* ---------- Charge session recording + history ---------- */

  function loadJson(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || 'null');
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* non-fatal */ }
  }
  function activeSession() {
    var s = loadJson(SESSION_KEY, null);
    return (s && isFinite(s.startMs)) ? s : null;
  }
  function historyRecords() {
    var h = loadJson(HISTORY_KEY, []);
    return Array.isArray(h) ? h : [];
  }
  function fmtDate(ms) {
    var d = new Date(ms);
    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] +
      ' ' + d.getFullYear();
  }
  function fmtElapsed(ms) {
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var sec = totalSec % 60;
    return pad(h) + ':' + pad(m) + ':' + pad(sec);
  }

  /* v3.7 manual pause state on the session: completed
     pauseIntervals + pausedSinceMs while paused. finishFrozenMs is
     set the moment Finish is tapped (review open) so countdown,
     elapsed, live data and the timeline stop immediately; Back to
     charging clears it, Save removes the session. Both persist in
     localStorage with the session across app close/reopen. */
  function sessionPauseIntervals(session) {
    return session && Array.isArray(session.pauseIntervals)
      ? session.pauseIntervals : [];
  }
  function sessionPausedSince(session) {
    return session && typeof session.pausedSinceMs === 'number' &&
      isFinite(session.pausedSinceMs)
      ? session.pausedSinceMs : null;
  }
  function sessionIsPaused(session) {
    return sessionPausedSince(session) !== null;
  }
  function sessionManualPausedMs(session, toMs) {
    if (!session) return 0;
    return window.EVCalc.pauseIntervalsWithin(
      sessionPauseIntervals(session), session.startMs,
      isFinite(toMs) ? toMs : Date.now(), sessionPausedSince(session))
      .reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
  }
  function finishFrozenMs(session) {
    return session && typeof session.finishFrozenMs === 'number' &&
      isFinite(session.finishFrozenMs)
      ? session.finishFrozenMs : null;
  }
  /* The clock the charging UI should use: frozen at the Finish tap
     while the review is open, otherwise real now. */
  function sessionNowMs(session) {
    var frozen = finishFrozenMs(session);
    return frozen !== null ? frozen : Date.now();
  }
  function sessionChargingElapsedMs(session, toMs) {
    return window.EVCalc.chargingElapsedMs(
      storedCarTimers(session) || [], sessionTimerBehaviour(session),
      session.startMs, toMs,
      sessionPauseIntervals(session), sessionPausedSince(session));
  }

  function sessionUsableKwh(session) {
    var nominal = Number(session.nominalKwh);
    var soh = Number(session.sohPct);
    if (!(nominal > 0)) nominal = Number($('nominalKwh').value) || 40;
    if (!(soh > 0)) soh = Number($('sohPct').value) || 92;
    return nominal * (soh / 100);
  }
  function sessionWallPowerKw(session) {
    return Math.min((session.volts * session.amps) / 1000, session.capKw);
  }
  function sessionMilestones(session) {
    return Array.isArray(session.milestones) ? session.milestones : [];
  }
  function lastLoggedPoint(session) {
    var milestones = sessionMilestones(session);
    return milestones.length
      ? milestones[milestones.length - 1]
      : { pct: Number(session.initialPct), atMs: session.startMs };
  }
  /* Predicted car % right now at current settings (for prefilling the
     log input; user overwrites with whatever the car actually shows). */
  function predictedPctNow(session, nowMs) {
    var last = lastLoggedPoint(session);
    var usableKwh = sessionUsableKwh(session);
    var batteryKw = sessionWallPowerKw(session) *
      (Number(session.efficiencyPct) / 100);
    if (!(usableKwh > 0) || !(batteryKw > 0)) return last.pct;
    var hours = window.EVCalc.chargingElapsedMs(
      storedCarTimers(session) || [], sessionTimerBehaviour(session),
      last.atMs, nowMs || sessionNowMs(session),
      sessionPauseIntervals(session),
      sessionPausedSince(session)) / 3600000;
    var pct = last.pct + ((batteryKw * hours) / usableKwh) * 100;
    return Math.min(100, pct);
  }
  /* Predicted finish of the active session (v3.6): recalculated from
     the last logged point (initial% at start until the first Log %)
     to the target, respecting per-timer Follow/Ignore, so logging %
     moves the prediction — and the Charge finish alarm with it.
     Falls back to the value stored at Charge now if the recalculation
     cannot run (e.g. a pre-v3.6 session missing fields). */
  function sessionTargetPct(session) {
    return isFinite(session.targetPct)
      ? Number(session.targetPct) : Number($('targetPct').value);
  }
  function sessionPredictedFinishMs(session, nowMs) {
    var targetPct = sessionTargetPct(session);
    var last = lastLoggedPoint(session);
    if (isFinite(targetPct) && last.pct >= targetPct) return last.atMs;
    var recalculated = window.EVCalc.predictedMilestoneMs({
      fromPct: last.pct,
      toPct: targetPct,
      fromMs: last.atMs,
      usableKwh: sessionUsableKwh(session),
      wallPowerKw: sessionWallPowerKw(session),
      efficiencyPct: session.efficiencyPct,
      carTimers: storedCarTimers(session) || [],
      timerBehaviour: sessionTimerBehaviour(session),
      pauseIntervals: sessionPauseIntervals(session),
      pausedSinceMs: sessionPausedSince(session),
      nowMs: isFinite(nowMs) ? nowMs : sessionNowMs(session)
    });
    if (isFinite(recalculated)) return recalculated;
    return isFinite(session.predictedFinishMs)
      ? session.predictedFinishMs : NaN;
  }
  /* v3.6 finish alarm on/off: a saved preference (default on) copied
     into the session at Charge now; pre-v3.6 sessions have no field
     and count as on. */
  function finishAlarmPref() {
    try { return localStorage.getItem(FINISH_ALARM_KEY) !== '0'; }
    catch (e) { return true; }
  }
  function finishAlarmEnabled(session) {
    if (session) return session.finishAlarmEnabled !== false;
    return finishAlarmPref();
  }
  /* Next automatic calibration check: roughly another 10% worth of
     charging time from the last logged point (unchanged behaviour),
     shared by the scheduler and the Charge-page status line. */
  function nextMilestoneInfo(session) {
    var last = lastLoggedPoint(session);
    if (!(last.pct < 100)) return null;
    var nextPct = Math.min(100, last.pct + 10);
    var atMs = window.EVCalc.predictedMilestoneMs({
      fromPct: last.pct,
      toPct: nextPct,
      fromMs: last.atMs,
      usableKwh: sessionUsableKwh(session),
      wallPowerKw: sessionWallPowerKw(session),
      efficiencyPct: session.efficiencyPct,
      carTimers: storedCarTimers(session) || [],
      timerBehaviour: sessionTimerBehaviour(session),
      pauseIntervals: sessionPauseIntervals(session),
      pausedSinceMs: sessionPausedSince(session),
      nowMs: sessionNowMs(session)
    });
    return isFinite(atMs) ? { pct: nextPct, atMs: atMs } : null;
  }
  /* v3.6 Charge-page alarm status: visible finish alarm control state
     + automatic calibration reminder status, trilingual. Idle shows
     the predicted finish from the Charge values above (so target /
     time changes move it); a session shows its own predicted finish. */
  function renderAlarmStatus() {
    var toggle = $('finishAlarmToggle');
    var finishEl = $('finishAlarmStatus');
    var calEl = $('calibrationAlarmStatus');
    if (!toggle || !finishEl || !calEl) return;
    var session = activeSession();
    var enabled = finishAlarmEnabled(session);
    toggle.checked = enabled;
    var finishMs, targetPct;
    if (session) {
      finishMs = sessionPredictedFinishMs(session);
      targetPct = sessionTargetPct(session);
    } else if (lastChargeResult) {
      finishMs = lastChargeResult.endMs;
      targetPct = lastChargeResult.inputs.targetPct;
    }
    if (session && sessionIsPaused(session) && !finishReviewOpen) {
      finishEl.textContent = t('pausedAlarm');
    } else if (!isFinite(finishMs)) {
      finishEl.textContent = t('finishAlarmNoTime');
    } else if (session && finishMs <= sessionNowMs(session)) {
      finishEl.textContent = t('finishAlarmPast',
        { time: fmtTime(finishMs), pct: fmtPct(targetPct) });
    } else if (session) {
      finishEl.textContent = t(enabled ? 'finishAlarmOn' : 'finishAlarmOff',
        { time: fmtTime(finishMs), pct: fmtPct(targetPct) });
    } else {
      finishEl.textContent = t(enabled ? 'finishAlarmIdle' : 'finishAlarmIdleOff',
        { time: fmtTime(finishMs), pct: fmtPct(targetPct) });
    }
    if (!session) {
      calEl.textContent = t('calibrationAutoIdle');
    } else if (sessionIsPaused(session) && !finishReviewOpen) {
      calEl.textContent = t('logPausedHint');
    } else {
      var next = nextMilestoneInfo(session);
      calEl.textContent = next
        ? t('calibrationAutoNext',
            { pct: fmtPct(next.pct), time: fmtTime(next.atMs) })
        : t('calibrationAutoDone');
    }
  }


  /* v3.6 live data: est. kWh (battery + wall) and est. cost so far,
     under countdown/elapsed, distinct from the predicted Result. */
  function renderLiveData(session, nowMs) {
    var box = $('liveData');
    if (!box) return;
    if (!session) { box.hidden = true; return; }
    box.hidden = false;
    var live = window.EVCalc.liveSoFar({
      planId: session.planId,
      customRateCents: rateFor(session.planId, session.customRateCents),
      startMs: session.startMs, nowMs: nowMs,
      wallPowerKw: sessionWallPowerKw(session),
      efficiencyPct: session.efficiencyPct,
      carTimers: storedCarTimers(session) || [],
      timerBehaviour: sessionTimerBehaviour(session),
      pauseIntervals: sessionPauseIntervals(session),
      pausedSinceMs: sessionPausedSince(session)
    });
    $('liveBatteryKwh').textContent = live.batteryKwh.toFixed(2) + ' kWh';
    $('liveWallKwh').textContent = live.wallKwh.toFixed(2) + ' kWh';
    $('liveCost').textContent = '$' + live.costDollars.toFixed(2);
    $('liveDataHint').textContent = live.started
      ? t('liveHint')
      : t('liveWaiting', { time: fmtTime(session.startMs) });
  }

  var milestoneInputEdited = false;
  var finishReviewOpen = false;
  var editingRecordId = null;

  function sessionNominalKwh(session) {
    var nominal = Number(session.nominalKwh);
    if (!(nominal > 0)) nominal = Number($('nominalKwh').value) || 40;
    return nominal;
  }
  function calibrationOpts(session, milestones) {
    return {
      initialPct: Number(session.initialPct),
      startMs: session.startMs,
      milestones: milestones,
      pauseIntervals: sessionPauseIntervals(session),
      pausedSinceMs: sessionPausedSince(session),
      usableKwh: sessionUsableKwh(session),
      wallPowerKw: sessionWallPowerKw(session),
      nominalKwh: sessionNominalKwh(session),
      efficiencyPct: Number(session.efficiencyPct)
    };
  }

  /* v3.1: result object for the active session window (actual or
     scheduled start -> predicted finish), so graph/detail follow the
     session instead of the calculator's planned window. */
  function sessionResult(session) {
    var nowMs = sessionNowMs(session);
    var finishMs = sessionPredictedFinishMs(session, nowMs);
    var wallPowerKw = sessionWallPowerKw(session);
    var usableKwh = sessionUsableKwh(session);
    var targetPct = isFinite(session.targetPct)
      ? Number(session.targetPct) : Number($('targetPct').value);
    var energyBatteryKwh =
      ((targetPct - Number(session.initialPct)) / 100) * usableKwh;
    var behaviour = sessionTimerBehaviour(session);
    var timers = storedCarTimers(session) || [];
    if (!isFinite(finishMs) || finishMs < session.startMs) {
      finishMs = session.startMs;
    }
    /* v3.7: charging intervals exclude followed car-timer gaps AND
       manual pauses (open pause projected to resume at the session
       clock, so while paused the finish shifts and the pause gap on
       the timeline grows). Non-charging complement is split into
       manual-pause pieces (distinct colour) and car-timer pieces. */
    // Open pause is drawn only up to the session clock: charging
    // after that is the resume-now projection, not paused time.
    var graphPauses = sessionPauseIntervals(session).slice();
    if (sessionPausedSince(session) !== null && nowMs > sessionPausedSince(session)) {
      graphPauses.push({ startMs: sessionPausedSince(session), endMs: nowMs });
    }
    var charging = window.EVCalc.effectiveChargingIntervals({
      carTimers: timers, timerBehaviour: behaviour,
      fromMs: session.startMs, toMs: finishMs,
      pauseIntervals: graphPauses, pausedSinceMs: null
    });
    var manualPauses = window.EVCalc.pauseIntervalsWithin(
      graphPauses, session.startMs, finishMs, null);
    var complement = [];
    var cursor = session.startMs;
    charging.forEach(function (iv) {
      if (iv.startMs > cursor) {
        complement.push({ startMs: cursor, endMs: iv.startMs });
      }
      if (iv.endMs > cursor) cursor = iv.endMs;
    });
    if (cursor < finishMs) {
      complement.push({ startMs: cursor, endMs: finishMs });
    }
    var pausedSegs = [];
    complement.forEach(function (piece) {
      var points = [piece.startMs, piece.endMs];
      manualPauses.forEach(function (mp) {
        if (mp.startMs > piece.startMs && mp.startMs < piece.endMs) {
          points.push(mp.startMs);
        }
        if (mp.endMs > piece.startMs && mp.endMs < piece.endMs) {
          points.push(mp.endMs);
        }
      });
      points.sort(function (a, b) { return a - b; });
      for (var i = 1; i < points.length; i++) {
        if (points[i] <= points[i - 1]) continue;
        var mid = (points[i - 1] + points[i]) / 2;
        var isManual = manualPauses.some(function (mp) {
          return mid >= mp.startMs && mid < mp.endMs;
        });
        pausedSegs.push({ startMs: points[i - 1], endMs: points[i],
          manualPaused: isManual });
      }
    });
    var durationMs = charging.reduce(function (a, iv) {
      return a + (iv.endMs - iv.startMs); }, 0);
    var manualPausedMs = manualPauses.reduce(function (a, iv) {
      return a + (iv.endMs - iv.startMs); }, 0);
    var timerPausedMs = pausedSegs.filter(function (iv) {
      return !iv.manualPaused;
    }).reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
    var consumption = consumptionInternal();
    return {
      inputs: { planId: session.planId,
        customRateCents: rateFor(session.planId, session.customRateCents),
        initialPct: session.initialPct,
        targetPct: targetPct,
        consumptionKwhPer100km: isFinite(consumption) ? consumption : 15 },
      effectiveKwh: usableKwh,
      energyBatteryKwh: energyBatteryKwh,
      wallPowerKw: wallPowerKw,
      cappedByCar: (session.volts * session.amps) / 1000 > session.capKw,
      durationHours: durationMs / 3600000,
      durationMs: durationMs,
      wallKwh: wallPowerKw * (durationMs / 3600000),
      rangeKm: isFinite(consumption) && consumption > 0
        ? (energyBatteryKwh / consumption) * 100 : 0,
      startMs: session.startMs,
      endMs: finishMs,
      cost: window.EVCalc.costForIntervals(session.planId,
        charging, wallPowerKw, pausedSegs,
        rateFor(session.planId, session.customRateCents)),
      carTimers: timers,
      timerBehaviour: behaviour,
      chargingIntervals: charging,
      pausedIntervals: pausedSegs,
      pausedMs: timerPausedMs,
      manualPausedMs: manualPausedMs,
      manualPauseIntervals: manualPauses,
      actualStartMs: charging.length ? charging[0].startMs : session.startMs,
      wallDurationMs: finishMs - session.startMs
    };
  }

  function renderMilestones(session) {
    var listEl = $('milestoneList');
    var milestones = sessionMilestones(session);
    if (!milestones.length) { listEl.innerHTML = ''; return; }
    var est = window.EVCalc.calibrationEstimate(
      calibrationOpts(session, milestones));
    var rows = milestones.map(function (m, i) {
      var seg = est && est.segments[i];
      var detail = seg
        ? fmtDuration(seg.durationHours) + ' · ' +
          seg.batteryKw.toFixed(2) + ' kW into battery'
        : '';
      if (seg && seg.wallKwhSource === 'lcd') {
        detail += ' · ' + seg.wallKwh.toFixed(2) + ' kWh from wall (LCD)';
      }
      var lcd = isFinite(m.chargerKwh) && m.chargerKwh !== null
        ? ' · charger ' + Number(m.chargerKwh).toFixed(2) + ' kWh' : '';
      return '<div class="kv"><span>Logged ' + fmtPct(m.pct) + '% at ' +
        fmtClock(m.atMs) + lcd + '</span><b>' + detail + '</b></div>';
    }).join('');
    var summary = '';
    if (est) {
      summary = '<p class="hint">Calibrated efficiency so far: ' +
        est.efficiencyPct.toFixed(1) + '% (' + fmtPct(est.fromPct) + '% → ' +
        fmtPct(est.toPct) + '%, ' + est.wallKwh.toFixed(2) + ' kWh from wall' +
        (est.wallKwhSource === 'lcd' ? ', charger LCD' : ', estimated') + ').';
      if ((est.sohEstimatePct != null && isFinite(est.sohEstimatePct))) {
        summary += ' Estimated SoH ≈ ' + est.sohEstimatePct.toFixed(1) +
          '% (at current efficiency setting).';
      }
      if (!calSanity(est.efficiencyPct, est.sohEstimatePct).ok) {
        summary += ' ' + t('calWarning');
      }
      summary += '</p>';
    }
    listEl.innerHTML = rows + summary;
  }

  function renderPendingCalibration() {
    var pending = loadJson(CALIBRATION_KEY, null);
    var box = $('calibrationResult');
    if (!pending || !isFinite(pending.efficiencyPct)) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var sanity = calSanity(pending.efficiencyPct, pending.sohEstimatePct);
    var text = '🎯 Calibration result: efficiency ≈ ' +
      pending.efficiencyPct.toFixed(1) + '% (' + fmtPct(pending.fromPct) +
      '% → ' + fmtPct(pending.toPct) + '%, ' +
      pending.batteryGainedKwh.toFixed(2) + ' kWh into battery / ' +
      pending.wallKwh.toFixed(2) + ' kWh from wall' +
      (pending.wallKwhSource === 'lcd' ? ', charger LCD' : ', estimated') +
      '). Current efficiency setting: ' + $('efficiencyPct').value + '%.';
    if ((pending.sohEstimatePct != null && isFinite(pending.sohEstimatePct))) {
      text += ' Estimated SoH ≈ ' + pending.sohEstimatePct.toFixed(1) +
        '% (at current efficiency). Current SoH setting: ' +
        $('sohPct').value + '%.';
    }
    if (!sanity.ok) text += ' ' + t('calWarning');
    $('calibrationResultText').textContent = text;
    $('applyEfficiencyBtn').hidden =
      !!pending.appliedEfficiency || !sanity.efficiencyOk;
    $('applyEfficiencyBtn').textContent =
      'Apply calibrated efficiency (' +
      Math.min(100, Math.max(70, Math.round(pending.efficiencyPct))) + '%)';
    var sohBtn = $('applySohBtn');
    sohBtn.hidden = !(pending.sohEstimatePct != null && isFinite(pending.sohEstimatePct)) ||
      !!pending.appliedSoh || !sanity.sohOk;
    if ((pending.sohEstimatePct != null && isFinite(pending.sohEstimatePct))) {
      sohBtn.textContent = 'Apply calibrated SoH (' +
        Math.min(100, Math.max(50,
          Math.round(pending.sohEstimatePct * 2) / 2)) + '%)';
    }
  }

  var chargeTimer = null;
  /* v3.4 active-session lock: while charging, Charge page controls are
     disabled/greyed except Finish, Log %, Car now %, Charger kWh and
     Cancel (finish-review controls unlock while the review is open).
     Tabs live outside #pageCharge, so navigation still works. */
  var LOCK_ALLOWED = ['chargeBtn', 'milestoneBtn', 'milestonePct',
    'milestoneChargerKwh', 'chargeCancelBtn', 'finishAlarmToggle',
    'chargePauseBtn',
    // v3.7 rev02: viewing toggles stay usable while locked.
    'chargeResultToggle', 'chargeTimelineToggle', 'chargeTimersToggle'];
  function applyChargeLock() {
    var page = $('pageCharge');
    if (!page) return;
    var session = activeSession();
    var locked = !!session;
    var chargingActive = !!session && Date.now() >= session.startMs &&
      !finishReviewOpen && !sessionIsPaused(session);
    var calBox = $('calibration');
    if (calBox) {
      calBox.hidden = finishReviewOpen;
      calBox.classList.toggle('idle-disabled', !chargingActive);
    }
    ['milestoneBtn','milestonePct','milestoneChargerKwh'].forEach(function(id){
      if ($(id)) $(id).disabled = !chargingActive;
    });
    if ($('milestoneUndoBtn')) {
      $('milestoneUndoBtn').disabled = !chargingActive;
    }
    page.classList.toggle('charge-locked', locked);
    page.querySelectorAll('input, select, button, textarea')
      .forEach(function (el) {
        if (!locked) { el.disabled = false; return; }
        if (LOCK_ALLOWED.indexOf(el.id) !== -1) { el.disabled = false; return; }
        if (finishReviewOpen && el.closest && el.closest('#finishReview')) {
          el.disabled = false; return;
        }
        el.disabled = true;
      });
    ['milestoneBtn','milestonePct','milestoneChargerKwh','milestoneUndoBtn']
      .forEach(function (id) {
        if ($(id)) $(id).disabled = !chargingActive;
      });
    var pauseBtn = $('chargePauseBtn');
    if (pauseBtn) {
      var pauseUsable = !!session && Date.now() >= session.startMs &&
        !finishReviewOpen;
      pauseBtn.hidden = !pauseUsable;
      pauseBtn.disabled = !pauseUsable;
      var isPaused = sessionIsPaused(session);
      pauseBtn.textContent = t(isPaused ? 'resumeCharge' : 'pauseCharge');
      pauseBtn.classList.toggle('paused', isPaused);
    }
    syncSliderSteppers();
    if (!locked) {
      // Restore behaviour-radio disabled state (off when no timer on)
      // and review-save state that the blanket unlock may have cleared.
      syncTimerUI('charge');
      // v3.8: blanket unlock must not unlock the plan select while
      // the Custom provider locks it to the flat rate.
      if (providerId() === 'custom' && $('cPlanId')) {
        $('cPlanId').value = 'custom';
        $('cPlanId').disabled = true;
      }
      if (finishReviewOpen) renderFinishReview();
    }
  }
  function updateChargeButton() {
    syncCloneButton();
    var session = activeSession();
    var btn = $('chargeBtn');
    var status = $('chargeStatus');
    var timerEl = $('chargeTimer');
    if (chargeTimer) { clearInterval(chargeTimer); chargeTimer = null; }
    renderPendingCalibration();
    if (!session) {
      btn.hidden = false;
      btn.textContent = t('chargeNow');
      btn.classList.remove('finishing');
      timerEl.hidden = true;
      timerEl.classList.remove('overtime');
      $('chargeTimerLabel').hidden = true;
      renderLiveData(null, Date.now());
      $('chargeCancelBtn').hidden = true;
      if ($('chargePauseBtn')) $('chargePauseBtn').hidden = true;
      $('calibration').hidden = false;
      $('finishReview').hidden = true;
      finishReviewOpen = false;
      if (!status.dataset.keep) {
        status.textContent = t('chargeHint');
      }
      delete status.dataset.keep;
      applyChargeLock();
      renderAlarmStatus();
      return;
    }
    btn.textContent = t('finishCharge');
    btn.classList.add('finishing');
    timerEl.hidden = false;
    $('chargeTimerLabel').hidden = false;
    $('chargeCancelBtn').hidden = finishReviewOpen;
    $('calibration').hidden = finishReviewOpen;
    $('finishReview').hidden = !finishReviewOpen;
    btn.hidden = finishReviewOpen;
    $('milestoneBtn').textContent = t('logNow');
    $('milestoneUndoBtn').hidden = !sessionMilestones(session).length;
    renderMilestones(session);
    applyChargeLock();
    var tick = function () {
      // v3.7: Finish tap freezes the clock (review open); manual
      // pause freezes elapsed/live and the countdown (predicted
      // finish shifts with real time). Paused duration still ticks
      // in the status line so ken can see how long it has paused.
      var realNowMs = Date.now();
      var nowMs = sessionNowMs(session);
      var waiting = nowMs < session.startMs;
      var elapsed = fmtElapsed(sessionChargingElapsedMs(session, nowMs));
      var finishMs = sessionPredictedFinishMs(session, nowMs);
      if (waiting) {
        timerEl.textContent = fmtElapsed(session.startMs - nowMs);
        timerEl.classList.remove('overtime');
        $('chargeTimerLabel').textContent = t('startsIn', {
          time: fmtElapsed(session.startMs - nowMs),
          start: fmtTime(session.startMs) });
      } else if (isFinite(finishMs)) {
        var remainingMs = finishMs - nowMs;
        timerEl.textContent = remainingMs >= 0
          ? fmtElapsed(remainingMs) : '+' + fmtElapsed(-remainingMs);
        timerEl.classList.toggle('overtime', remainingMs < 0);
        $('chargeTimerLabel').textContent = remainingMs >= 0
          ? t('remaining', { time: fmtTime(finishMs) })
          : t('overFinish', { time: fmtTime(finishMs) });
      } else {
        timerEl.textContent = elapsed;
        timerEl.classList.remove('overtime');
        $('chargeTimerLabel').textContent = t('elapsedLabel');
      }
      if (finishReviewOpen) {
        status.textContent = t('finishedFrozen',
          { time: fmtTime(nowMs) });
      } else if (!waiting && sessionIsPaused(session)) {
        status.textContent = t('pausedStatus', {
          time: fmtTime(sessionPausedSince(session)),
          elapsed: fmtElapsed(realNowMs - sessionPausedSince(session)),
          charging: elapsed });
      } else {
        status.textContent = waiting
          ? t('waitingStart', { time: fmtTime(session.startMs),
              amps: session.amps, volts: session.volts })
          : t('chargingSince', { time: fmtTime(session.startMs),
              elapsed: elapsed, amps: session.amps, volts: session.volts }) +
            t('tapFinish');
      }
      renderLiveData(session, nowMs);
      if (!finishReviewOpen) postStatusNotification(session, false);
      // Timeline: recompute while paused so the pause gap grows and
      // the predicted finish shifts; frozen while reviewing finish.
      if (sessionIsPaused(session) && !finishReviewOpen) {
        lastChargeResult = sessionResult(session);
      }
      if (lastChargeResult) {
        var tickTimers = sessionCarTimers(session, lastChargeResult.startMs);
        $('chargeTimebar').innerHTML = timeBarHtml(
          lastChargeResult, tickTimers, {
            nowMs: nowMs,
            pauseIntervals: sessionPauseIntervals(session),
            pausedSinceMs: sessionPausedSince(session)
          });
        var tickWarn = timerWarningText(lastChargeResult, tickTimers,
          sessionTimerBehaviour(session));
        $('timerWarning').hidden = !tickWarn;
        $('timerWarning').textContent = tickWarn;
      }
      applyChargeLock();
      var predicted = predictedPctNow(session, nowMs);
      var last = lastLoggedPoint(session);
      $('milestoneHint').textContent = sessionIsPaused(session)
        ? t('logPausedHint')
        : t('predictedNow', {
            pct: fmtPct(predicted), last: fmtPct(last.pct),
            time: fmtClock(last.atMs) });
      if (!milestoneInputEdited) {
        $('milestonePct').value = window.EVCalc.roundPct(predicted);
      }
      renderAlarmStatus();
    };
    tick();
    chargeTimer = setInterval(tick, 1000);
  }

  /* Milestone reminder: buzz around the predicted next-10% time so the
     user does not have to keep watching the car. Replaces any previous
     milestone reminder (fixed id). Silently skipped without the plugin. */
  async function ensureReminderChannel(ln) {
    if (typeof ln.createChannel === 'function') {
      try {
        await ln.createChannel({
          id: 'ev-charge-reminders',
          name: 'Charging reminders',
          description: 'EV charging prep/start/finish reminders',
          importance: 5,
          visibility: 1,
          vibration: true
        });
      } catch (channelErr) { /* default channel still works */ }
    }
  }

  async function scheduleMilestoneReminder(session, onlyIfFuture) {
    var ln = nativeNotifications();
    if (!ln || !session) return;
    if (sessionIsPaused(session) || finishFrozenMs(session) !== null) {
      await cancelMilestoneReminder();
      return;
    }
    try {
      await ln.cancel({ notifications: [{ id: MILESTONE_NOTIF_ID }] });
      var next = nextMilestoneInfo(session);
      if (!next) return;
      // On app reopen (onlyIfFuture) do not buzz a minute later for a
      // milestone that is already past; Log % rescheduling keeps the
      // original buzz-in-a-minute behaviour.
      if (onlyIfFuture && next.atMs <= Date.now()) return;
      // If prediction is already past (charging faster than estimated),
      // buzz in a minute instead of never.
      var atMs = Math.max(next.atMs, Date.now() + 60000);
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') return;
      await ensureReminderChannel(ln);
      await ln.schedule({
        notifications: [{
          id: MILESTONE_NOTIF_ID,
          title: t('milestoneTitle'),
          body: t('milestoneBody', { pct: Math.round(next.pct) }),
          channelId: 'ev-charge-reminders',
          schedule: { at: new Date(atMs), allowWhileIdle: true }
        }]
      });
    } catch (err) { /* reminder is best-effort only */ }
  }

  async function cancelMilestoneReminder() {
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [{ id: MILESTONE_NOTIF_ID }] });
    } catch (err) { /* non-fatal */ }
  }

  /* v3.6 Charge-page finish alarm: ONE notification (id 1005) at the
     session predicted finish, following Log % recalculation. Every
     (re)schedule first cancels both the legacy pre-v3.6 finish id
     (1003) and 1005, so there is never a duplicate; a guard stops
     repeat calls for the same session + time scheduling twice.
     Calc reminders never touch either finish id. Best-effort. */
  var scheduledFinishKey = null;
  async function cancelFinishAlarm() {
    scheduledFinishKey = null;
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [
        { id: LEGACY_FINISH_NOTIF_ID }, { id: FINISH_NOTIF_ID }] });
    } catch (err) { /* non-fatal */ }
  }
  async function scheduleFinishAlarm(session) {
    if (session && (sessionIsPaused(session) ||
        finishFrozenMs(session) !== null)) {
      // Suspended while paused / reviewing finish; reset on
      // resume / back-to-charging with the shifted prediction.
      await cancelFinishAlarm();
      return;
    }
    if (!session || !finishAlarmEnabled(session)) {
      await cancelFinishAlarm();
      return;
    }
    var finishMs = sessionPredictedFinishMs(session);
    if (!isFinite(finishMs) || finishMs <= Date.now()) {
      await cancelFinishAlarm();
      return;
    }
    var key = session.startMs + '|' + Math.round(finishMs);
    if (key === scheduledFinishKey) return; // already set, no duplicate
    scheduledFinishKey = key;
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [
        { id: LEGACY_FINISH_NOTIF_ID }, { id: FINISH_NOTIF_ID }] });
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') {
        scheduledFinishKey = null;
        return;
      }
      await ensureReminderChannel(ln);
      await ln.schedule({
        notifications: [{
          id: FINISH_NOTIF_ID,
          title: t('finishTitle'),
          body: t('finishAlarmBody', { time: fmtTime(finishMs),
            pct: fmtPct(sessionTargetPct(session)) }),
          channelId: 'ev-charge-reminders',
          schedule: { at: new Date(finishMs), allowWhileIdle: true }
        }]
      });
    } catch (err) {
      scheduledFinishKey = null; /* alarm is best-effort only */
    }
  }

  /* Session preparation + start alerts from the session window
     (scheduled start counts), reusing the Calc ids 1001/1002 so a
     session replaces a manually set pair; the finish alarm is the
     separate Charge-page id above. Best-effort. */
  async function scheduleSessionReminders(session) {
    if (!session) return;
    scheduleFinishAlarm(session);
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      var finishMs = sessionPredictedFinishMs(session);
      var prepMin = Number(session.prepMinutes) || Number($('cPrepMinutes').value) || 10;
      var r = sessionResult(session);
      var events = [
        { id: CALC_NOTIF_IDS[0], at: session.startMs - prepMin * 60000,
          title: t('prepTitle'),
          body: t('prepBody', { min: prepMin, pct: fmtPct(r.inputs.targetPct) }) },
        { id: CALC_NOTIF_IDS[1], at: session.startMs,
          title: t('startTitle'),
          body: t('startBody', { time: fmtTime(finishMs) }) }
      ].filter(function (e) { return isFinite(e.at) && e.at > Date.now(); });
      await ln.cancel({ notifications: CALC_NOTIF_IDS.map(function (id) {
        return { id: id }; }) });
      if (!events.length) return;
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') return;
      await ensureReminderChannel(ln);
      await ln.schedule({
        notifications: events.map(function (e) {
          return { id: e.id, title: e.title, body: e.body,
            channelId: 'ev-charge-reminders',
            schedule: { at: new Date(e.at), allowWhileIdle: true } };
        })
      });
    } catch (err) { /* alerts are best-effort only */ }
  }

  /* Session cleanup on Finish-save / Cancel: preparation, start,
     finish (legacy + current id), calibration and status alerts all
     go, silently (the Calc reminder status line is not touched). */
  function cancelSessionNotifications() {
    cancelMilestoneReminder();
    cancelFinishAlarm();
    cancelStatusNotification();
    cancelTempAlert();
    var ln = nativeNotifications();
    if (!ln) return;
    ln.cancel({ notifications: CALC_NOTIF_IDS.map(function (id) {
      return { id: id }; }) }).catch(function () { /* non-fatal */ });
  }

  /* Ongoing charging status notification (lock screen): fixed id,
     ongoing:true so it cannot be swiped away, on its own low-importance
     public-visibility channel so per-minute updates never buzz or
     heads-up. Best-effort: updates run while the app process is alive;
     if Android kills the app the last posted status stays on screen
     (stale) until the app is reopened, Finish/Cancel removes it.
     There is no foreground service, so it cannot tick by itself. */
  async function ensureStatusChannel(ln) {
    if (typeof ln.createChannel === 'function') {
      try {
        await ln.createChannel({
          id: 'ev-charge-status',
          name: 'Charging status',
          description: 'Ongoing charging progress on the lock screen',
          importance: 2,
          visibility: 1,
          vibration: false
        });
      } catch (channelErr) { /* default channel still works */ }
    }
  }
  async function postStatusNotification(session, force) {
    var ln = nativeNotifications();
    if (!ln || !session) return;
    var minute = Math.floor(Date.now() / 60000);
    if (!force && minute === lastStatusMinute) return;
    lastStatusMinute = minute;
    try {
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') return;
      await ensureStatusChannel(ln);
      var nowMs = sessionNowMs(session);
      var finishMs = sessionPredictedFinishMs(session, nowMs);
      var waiting = nowMs < session.startMs;
      var paused = sessionIsPaused(session);
      var remaining = isFinite(finishMs)
        ? (finishMs >= nowMs
          ? fmtElapsed(finishMs - nowMs) + ' left'
          : '+' + fmtElapsed(nowMs - finishMs) + ' over')
        : '';
      await ln.schedule({
        notifications: [{
          id: STATUS_NOTIF_ID,
          title: waiting
            ? '🔌 Scheduled ' + fmtClock(session.startMs) + ' · ' +
              fmtPct(session.initialPct) + '% → ' +
              (isFinite(session.targetPct) ? fmtPct(session.targetPct) : '?') + '%'
            : (paused ? '⏸ Paused ≈ ' : '🔋 Charging ≈ ') +
              fmtPct(predictedPctNow(session, nowMs)) + '% → ' +
              (isFinite(session.targetPct) ? fmtPct(session.targetPct) : '?') + '%',
          body: (waiting
            ? 'Starts in ' + fmtElapsed(session.startMs - nowMs)
            : (paused ? 'Paused · elapsed ' : 'Elapsed ') +
              fmtElapsed(sessionChargingElapsedMs(session, nowMs))) +
            (remaining ? ' · ' + remaining : '') +
            (isFinite(finishMs) ? ' · finish ' + fmtClock(finishMs) : '') +
            ' · ' + session.amps + 'A. Tap to open EV Calc.',
          channelId: 'ev-charge-status',
          ongoing: true,
          autoCancel: false,
          silent: true,
          isExactNotification: false,
          schedule: { at: new Date(nowMs + 1000), allowWhileIdle: true }
        }]
      });
    } catch (err) { /* status is best-effort only */ }
  }
  async function cancelStatusNotification() {
    lastStatusMinute = -1;
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [{ id: STATUS_NOTIF_ID }] });
    } catch (err) { /* non-fatal */ }
  }

  /* Cancel the active session: confirm first, then discard it (no
     history record) and cancel its milestone + finish alerts. */
  function cancelCharge() {
    var session = activeSession();
    if (!session) return;
    if (!window.confirm('Cancel this charging session? ' +
        'It will not be saved to History.')) {
      return;
    }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* non-fatal */ }
    cancelSessionNotifications();
    milestoneInputEdited = false;
    finishReviewOpen = false;
    $('chargeStatus').dataset.keep = '1';
    updateChargeButton();
    $('chargeStatus').textContent =
      'Charging session cancelled — nothing saved to History.';
  }

  /* v3.7 Pause/Resume: no confirmation. Pausing suspends the finish
     + calibration + temperature alarms; resuming resets them at the
     shifted predicted finish. State persists with the session, so
     closing/reopening the app mid-pause keeps it paused. */
  function togglePause() {
    var session = activeSession();
    if (!session || finishReviewOpen) return;
    var nowMs = Date.now();
    if (nowMs < session.startMs) return; // scheduled-waiting: no pause
    if (sessionIsPaused(session)) {
      var intervals = sessionPauseIntervals(session).slice();
      intervals.push({ startMs: sessionPausedSince(session), endMs: nowMs });
      session.pauseIntervals = window.EVCalc.normalizePauseIntervals(intervals);
      session.pausedSinceMs = null;
      session.predictedFinishMs = sessionPredictedFinishMs(session);
      saveJson(SESSION_KEY, session);
      renderCharge();
      updateChargeButton();
      scheduleFinishAlarm(session);
      scheduleMilestoneReminder(session);
      scheduleTempAlert(session);
      postStatusNotification(session, true);
    } else {
      session.pausedSinceMs = nowMs;
      session.predictedFinishMs = sessionPredictedFinishMs(session);
      saveJson(SESSION_KEY, session);
      renderCharge();
      updateChargeButton();
      cancelFinishAlarm();
      cancelMilestoneReminder();
      cancelTempAlert();
      postStatusNotification(session, true);
    }
  }

  function tapMilestone() {
    var session = activeSession();
    if (!session) return;
    if (sessionIsPaused(session) || finishReviewOpen) {
      $('milestoneHint').textContent = t('logPausedHint');
      return;
    }
    var pct = Number($('milestonePct').value);
    var last = lastLoggedPoint(session);
    if (!isFinite(pct) || pct <= last.pct || pct > 100) {
      $('milestoneHint').textContent = '⚠️ Enter a % higher than the last ' +
        'logged ' + fmtPct(last.pct) + '% (and at most 100).';
      return;
    }
    var chargerRaw = $('milestoneChargerKwh').value.trim();
    var chargerKwh = chargerRaw === '' ? null : Number(chargerRaw);
    if (chargerKwh !== null && (!isFinite(chargerKwh) || chargerKwh < 0)) {
      $('milestoneHint').textContent =
        '⚠️ Charger kWh must be 0 or more (or leave it blank).';
      return;
    }
    var prevLcd = null;
    sessionMilestones(session).forEach(function (m) {
      if (isFinite(m.chargerKwh) && m.chargerKwh !== null) {
        prevLcd = Number(m.chargerKwh);
      }
    });
    if (chargerKwh !== null && prevLcd !== null && chargerKwh < prevLcd) {
      $('milestoneHint').textContent = '⚠️ Charger kWh (' + chargerKwh +
        ') is less than the last logged ' + prevLcd +
        ' kWh — the LCD reading should only go up.';
      return;
    }
    var milestones = sessionMilestones(session).slice();
    var entry = { pct: window.EVCalc.roundPct(pct), atMs: Date.now() };
    if (chargerKwh !== null) entry.chargerKwh = chargerKwh;
    var calId = 'charge-log-' + session.startMs + '-' + entry.atMs;
    entry.calibrationId = calId;
    milestones.push(entry);
    session.milestones = milestones;
    session.predictedFinishMs = sessionPredictedFinishMs(session);
    saveJson(SESSION_KEY, session);
    var calList = calEntries();
    if (!calList.some(function (x) { return x.id === calId; })) {
      calList.push({
        id: calId, atMs: entry.atMs, pct: entry.pct, rangeKm: null,
        mode: 'none', type: 'after',
        chargerKwh: chargerKwh, startPct: null, note: '',
        source: 'charge-log'
      });
      saveJson(CAL_LOG_KEY, calList);
    }
    $('milestoneChargerKwh').value = '';
    milestoneInputEdited = false;
    updateChargeButton();
    scheduleMilestoneReminder(session);
    scheduleFinishAlarm(session);
    postStatusNotification(session, true);
  }

  function undoMilestone() {
    var session = activeSession();
    if (!session) return;
    var milestones = sessionMilestones(session).slice();
    if (!milestones.length) return;
    var removed = milestones.pop();
    session.milestones = milestones;
    saveJson(SESSION_KEY, session);
    if (removed && removed.calibrationId) {
      saveJson(CAL_LOG_KEY, calEntries().filter(function (x) {
        return x.id !== removed.calibrationId;
      }));
    }
    session.predictedFinishMs = sessionPredictedFinishMs(session);
    saveJson(SESSION_KEY, session);
    milestoneInputEdited = false;
    updateChargeButton();
    scheduleMilestoneReminder(session);
    scheduleFinishAlarm(session);
    postStatusNotification(session, true);
  }

  /* v3.2 custom 3-button dialog: Planned time / Start now / Cancel.
     Resolves 'planned' | 'now' | 'cancel'. */
  function chargeStartDialog(plannedStartMs) {
    return new Promise(function (resolve) {
      var dlg = $('chargeDialog');
      $('chargeDialogText').textContent =
        t('dlgText', { time: fmtTime(plannedStartMs) });
      $('dlgPlanned').textContent =
        t('dlgPlanned', { time: fmtClock(plannedStartMs) });
      $('dlgNow').textContent = t('dlgNow');
      $('dlgCancel').textContent = t('cancelPlain');
      dlg.hidden = false;
      function done(choice) {
        dlg.hidden = true;
        $('dlgPlanned').onclick = null;
        $('dlgNow').onclick = null;
        $('dlgCancel').onclick = null;
        dlg.onclick = null;
        resolve(choice);
      }
      $('dlgPlanned').onclick = function () { done('planned'); };
      $('dlgNow').onclick = function () { done('now'); };
      $('dlgCancel').onclick = function () { done('cancel'); };
      dlg.onclick = function (e) { if (e.target === dlg) done('cancel'); };
    });
  }

  function startSession(startMs) {
    var timers = currentCarTimers(startMs);
    var newSession = {
      startMs: startMs,
      scheduled: startMs > Date.now(),
      amps: Number($('cAmps').value),
      volts: Number($('cVolts').value),
      planId: $('cPlanId').value,
      providerId: providerId(),
      customRateCents: $('cPlanId').value === 'custom'
        ? customRateCents() : null,
      prepMinutes: Number($('cPrepMinutes').value) || 10,
      initialPct: Number($('cInitialPct').value),
      targetPct: Number($('cTargetPct').value),
      capKw: Number($('capKw').value),
      efficiencyPct: Number($('efficiencyPct').value),
      nominalKwh: Number($('nominalKwh').value),
      sohPct: Number($('sohPct').value),
      carTimers: timers,
      carTimer: timers.length ? timers[0] : null,
      timerBehaviour: timerBehaviourOf('charge'),
      finishAlarmEnabled: finishAlarmPref(),
      milestones: [],
      pauseIntervals: [],
      pausedSinceMs: null,
      finishFrozenMs: null
    };
    newSession.predictedFinishMs = sessionResult(newSession).endMs;
    saveJson(SESSION_KEY, newSession);
    render();
    updateChargeButton();
    scheduleMilestoneReminder(newSession);
    scheduleSessionReminders(newSession);
    scheduleTempAlert(newSession);
    postStatusNotification(newSession, true);
  }

  function toggleCharge() {
    var session = activeSession();
    if (!session) {
      var amps = Number($('cAmps').value);
      var volts = Number($('cVolts').value);
      var capKw = Number($('capKw').value);
      var efficiencyPct = Number($('efficiencyPct').value);
      if (!(amps > 0) || !(volts > 0) || !(capKw > 0) ||
          !(efficiencyPct > 0 && efficiencyPct <= 100) ||
          !window.EVCalc.PLANS[$('cPlanId').value] ||
          ($('cPlanId').value === 'custom' &&
            !(customRateCents() > 0))) {
        $('chargeStatus').textContent =
          '⚠️ Check amps, volts, plan and advanced settings before starting.';
        return;
      }
      var initialPct = Number($('cInitialPct').value);
      var targetPct = Number($('cTargetPct').value);
      if (!(initialPct >= 0 && initialPct < 100) ||
          !(targetPct > initialPct && targetPct <= 100)) {
        $('chargeStatus').textContent =
          '⚠️ Check initial and target % before starting (target must be higher).';
        return;
      }
      var plannedStartMs = NaN;
      try { plannedStartMs = window.EVCalc.calculate(readChargeOpts()).startMs; }
      catch (e) { plannedStartMs = NaN; }
      if (isFinite(plannedStartMs) &&
          plannedStartMs > Date.now() + 5 * 60000) {
        chargeStartDialog(plannedStartMs).then(function (choice) {
          if (choice === 'cancel') return; // no record at all
          startSession(choice === 'planned' ? plannedStartMs : Date.now());
        });
        return;
      }
      startSession(Date.now());
      return;
    }
    if (Date.now() < session.startMs) {
      $('chargeStatus').textContent = t('scheduled', {
        time: fmtElapsed(session.startMs - Date.now()) }) +
        ' — ' + fmtTime(session.startMs);
      return;
    }
    openFinishReview(session);
  }

  /* Finish review (v2.5): tapping Finish charge does NOT save yet.
     The car may actually have stopped at 05:50 while the user only
     unplugs/taps at 06:30, so end time, final SoC and charger LCD
     kWh are editable here with live recalculation. Back returns to
     the untouched session; Save record writes History. */
  function lastLcdReading(session) {
    var lcd = null;
    sessionMilestones(session).forEach(function (m) {
      if (isFinite(m.chargerKwh) && m.chargerKwh !== null) lcd = Number(m.chargerKwh);
    });
    return lcd;
  }
  var ECO_LAST_KEY = 'ev-calc-last-eco-mode-v1';
  function lastEcoMode() {
    try { return localStorage.getItem(ECO_LAST_KEY) === 'eco' ? 'eco' : 'non'; }
    catch (e) { return 'non'; }
  }
  function rememberEcoMode(mode) {
    try { localStorage.setItem(ECO_LAST_KEY, mode === 'eco' ? 'eco' : 'non'); }
    catch (e) {}
  }
  function openFinishReview(session) {
    finishReviewOpen = true;
    var nowMs = Date.now();
    // v3.7: timer stops immediately at the Finish tap. The freeze
    // moment persists with the session; Back clears it and charging
    // (or the pause) resumes, Save ends the session.
    session.finishFrozenMs = nowMs;
    saveJson(SESSION_KEY, session);
    cancelFinishAlarm();
    cancelMilestoneReminder();
    cancelTempAlert();
    setPickerMs('reviewEndDate', 'reviewEndHour', 'reviewEndMinute', nowMs);
    var predicted = predictedPctNow(session, nowMs);
    var target = isFinite(session.targetPct) ? Number(session.targetPct) : predicted;
    // Default final %: predicted now, capped at target if past it
    // (car stops at target), but never below last logged %.
    var finalPct = Math.min(100, Math.max(lastLoggedPoint(session).pct,
      Math.round(Math.min(predicted, Math.max(target, predicted > target ? target : predicted)))));
    if (predicted >= target) finalPct = Math.max(lastLoggedPoint(session).pct, target);
    $('reviewFinalPct').value = window.EVCalc.roundPct(finalPct);
    var lcd = lastLcdReading(session);
    $('reviewChargerKwh').value = lcd === null ? '' : lcd;
    $('reviewRangeLeftKm').value = '';
    $('reviewOdometerKm').value = '';
    $('reviewEcoMode').value = lastEcoMode();
    updateChargeButton();
    renderFinishReview();
    $('finishReview').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function closeFinishReview() {
    finishReviewOpen = false;
    var session = activeSession();
    if (session && finishFrozenMs(session) !== null) {
      session.finishFrozenMs = null;
      saveJson(SESSION_KEY, session);
      if (!sessionIsPaused(session)) {
        scheduleFinishAlarm(session);
        scheduleMilestoneReminder(session);
        scheduleTempAlert(session);
      }
    }
    renderCharge();
    updateChargeButton();
  }
  function reviewValues(session) {
    var endMs = getPickerMs('reviewEndDate', 'reviewEndHour', 'reviewEndMinute');
    var finalPct = window.EVCalc.roundPct(
      Number($('reviewFinalPct').value));
    var lcdRaw = $('reviewChargerKwh').value.trim();
    var chargerKwh = lcdRaw === '' ? null : Number(lcdRaw);
    var rangeRaw = $('reviewRangeLeftKm').value.trim();
    var rangeLeftKm = rangeRaw === '' ? null : Number(rangeRaw);
    var odoRaw = $('reviewOdometerKm').value.trim();
    var odometerKm = odoRaw === '' ? null : Number(odoRaw);
    var errors = [];
    if (!isFinite(endMs)) errors.push('Enter a valid actual end date/time.');
    else if (endMs <= session.startMs) errors.push('Actual end time must be after the charge start (' + fmtTime(session.startMs) + ').');
    if (!isFinite(finalPct) || finalPct <= Number(session.initialPct) || finalPct > 100) {
      errors.push('Final charge % must be above the initial ' + session.initialPct + '% and at most 100.');
    }
    var last = lastLoggedPoint(session);
    if (isFinite(finalPct) && finalPct < last.pct) {
      errors.push('Final charge % is below the last logged ' + last.pct + '%.');
    }
    if (chargerKwh !== null && (!isFinite(chargerKwh) || chargerKwh <= 0)) {
      errors.push('Charger kWh must be more than 0, or leave it blank.');
    }
    var prevLcd = lastLcdReading(session);
    if (chargerKwh !== null && prevLcd !== null && chargerKwh < prevLcd) {
      errors.push('Charger kWh is below the last logged LCD reading (' + prevLcd + ' kWh).');
    }
    if (rangeLeftKm !== null && (!isFinite(rangeLeftKm) || rangeLeftKm < 0)) {
      errors.push('Range left must be 0 or more, or leave it blank.');
    }
    if (odometerKm !== null && (!isFinite(odometerKm) || odometerKm < 0)) {
      errors.push(t('odometerError'));
    }
    if (errors.length) return { errors: errors };
    var durationHours = (endMs - session.startMs) / 3600000;
    var ratedPowerKw = sessionWallPowerKw(session);
    var behaviour = sessionTimerBehaviour(session);
    var timers = storedCarTimers(session) || [];
    // v3.7: manual pauses (incl. finishing while paused, where the
    // open pause closes at the actual end) are excluded from
    // charging time, estimated kWh and cost. An edited end time
    // still drives the final log exactly as before.
    var pausedMs = sessionManualPausedMs(session, endMs);
    var pauseIntervals = window.EVCalc.pauseIntervalsWithin(
      sessionPauseIntervals(session), session.startMs, endMs,
      sessionPausedSince(session));
    var chargingMs = window.EVCalc.chargingElapsedMs(
      timers, behaviour, session.startMs, endMs,
      sessionPauseIntervals(session), sessionPausedSince(session));
    var chargingHours = chargingMs / 3600000;
    var wallKwh = chargerKwh !== null ? chargerKwh
      : ratedPowerKw * chargingHours;
    var batteryKwh = ((finalPct - Number(session.initialPct)) / 100) * sessionUsableKwh(session);
    // Cost over actual charging time; if LCD gives the true wall
    // energy, spread it evenly over charging time for band pricing.
    var effectivePowerKw = chargingHours > 0
      ? wallKwh / chargingHours : ratedPowerKw;
    var cost = window.EVCalc.costForIntervals(session.planId,
      window.EVCalc.effectiveChargingIntervals({
        carTimers: timers, timerBehaviour: behaviour,
        fromMs: session.startMs, toMs: endMs,
        pauseIntervals: sessionPauseIntervals(session),
        pausedSinceMs: sessionPausedSince(session)
      }), effectivePowerKw, [],
      rateFor(session.planId, session.customRateCents));
    var milestones = sessionMilestones(session).slice();
    var lastMs = milestones.length ? milestones[milestones.length - 1] : null;
    if (!lastMs || lastMs.pct !== finalPct || lastMs.atMs !== endMs ||
        (chargerKwh !== null && Number(lastMs.chargerKwh) !== chargerKwh)) {
      var point = { pct: finalPct, atMs: endMs };
      if (chargerKwh !== null) point.chargerKwh = chargerKwh;
      // Keep chronological: drop any logged points after edited end.
      milestones = milestones.filter(function (m) { return m.atMs < endMs; });
      milestones.push(point);
    }
    var calibration = window.EVCalc.calibrationEstimate(calibrationOpts(session, milestones));
    return {
      errors: [], endMs: endMs, finalPct: finalPct, chargerKwh: chargerKwh,
      pausedMs: pausedMs, pauseIntervals: pauseIntervals,
      chargingMs: chargingMs,
      rangeLeftKm: rangeLeftKm, odometerKm: odometerKm,
      ecoMode: $('reviewEcoMode').value === 'eco' ? 'eco' : 'non',
      durationHours: durationHours, wallKwh: wallKwh, batteryKwh: batteryKwh,
      cost: cost, milestones: milestones, calibration: calibration
    };
  }
  function renderFinishReview() {
    var session = activeSession();
    if (!session || !finishReviewOpen) return;
    var v = reviewValues(session);
    var errEl = $('reviewError');
    var summary = $('reviewSummary');
    if (v.errors.length) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + v.errors.join(' ');
      summary.innerHTML = '';
      $('reviewSaveBtn').disabled = true;
      return;
    }
    errEl.hidden = true;
    $('reviewSaveBtn').disabled = false;
    var plan = window.EVCalc.PLANS[session.planId];
    summary.innerHTML =
      '<div class="kv"><span>' + t('chargeTime') + '</span><b>' + fmtClock(session.startMs) + '–' + fmtClock(v.endMs) + ' (' + fmtDuration(v.durationHours) + ')</b></div>' +
      (v.pausedMs > 60000
        ? '<div class="kv"><span>' + t('pausedManualLabel') + '</span><b>' +
          fmtDuration(v.pausedMs / 3600000) + '</b></div>' : '') +
      '<div class="kv"><span>' + t('chargeLevel') + '</span><b>' + fmtPct(session.initialPct) + '% → ' + fmtPct(v.finalPct) + '%</b></div>' +
      (v.rangeLeftKm !== null ? '<div class="kv"><span>' + t('rangeLeftLabel') + '</span><b>' + v.rangeLeftKm + ' km</b></div>' : '') +
      (v.odometerKm !== null ? '<div class="kv"><span>' + t('odometer') + '</span><b>' + fmtKm(v.odometerKm) + '</b></div>' : '') +
      '<div class="kv"><span>' + t('wallEnergy') + (v.chargerKwh !== null ? ' (charger LCD)' : ' (estimated)') + '</span><b>' + v.wallKwh.toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>' + t('intoBattery') + '</span><b>' + v.batteryKwh.toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>' + t('price') + (plan ? ' (' + plan.name + ')' : '') + '</span><b>' + fmtMoney(v.cost.totalDollars) + '</b></div>' +
      (v.calibration
        ? '<p class="hint">Calibration from these values: efficiency ≈ ' + v.calibration.efficiencyPct.toFixed(1) + '%' +
          ((v.calibration.sohEstimatePct != null && isFinite(v.calibration.sohEstimatePct)) ? ', estimated SoH ≈ ' + v.calibration.sohEstimatePct.toFixed(1) + '%' : '') +
          (calSanity(v.calibration.efficiencyPct,
              v.calibration.sohEstimatePct).ok
            ? '. You can apply it after saving.'
            : '. ' + t('calWarning')) + '</p>'
        : '');
  }
  function saveFinishReview() {
    var session = activeSession();
    if (!session) return;
    var v = reviewValues(session);
    if (v.errors.length) { renderFinishReview(); return; }
    var record = {
      id: String(session.startMs) + '-' + String(v.endMs),
      startMs: session.startMs,
      endMs: v.endMs,
      amps: session.amps,
      volts: session.volts,
      planId: session.planId,
      customRateCents: session.planId === 'custom'
        ? rateFor(session.planId, session.customRateCents) : null,
      initialPct: session.initialPct,
      targetPct: isFinite(session.targetPct) ? session.targetPct : null,
      finalPct: v.finalPct,
      wallKwh: v.wallKwh,
      batteryKwh: v.batteryKwh,
      costDollars: v.cost.totalDollars,
      milestones: v.milestones,
      calibratedEfficiencyPct: v.calibration ? v.calibration.efficiencyPct : null,
      calibratedSohPct: v.calibration ? v.calibration.sohEstimatePct : null,
      rangeLeftKm: v.rangeLeftKm,
      odometerKm: v.odometerKm,
      ecoMode: v.ecoMode,
      carTimers: storedCarTimers(session) || [],
      carTimer: (storedCarTimers(session) || [])[0] || null,
      timerBehaviour: (storedCarTimers(session) || []).length
        ? sessionTimerBehaviour(session) : null,
      chargerKwh: v.chargerKwh !== null ? v.chargerKwh
        : (v.calibration ? v.calibration.chargerKwh : null),
      pausedMs: v.pausedMs,
      pauseIntervals: v.pauseIntervals
    };
    var history = historyRecords();
    history.unshift(record);
    saveJson(HISTORY_KEY, history);
    rememberEcoMode(v.ecoMode);
    if (v.rangeLeftKm !== null || v.chargerKwh !== null) {
      var calList = calEntries();
      calList.push({
        id: 'finish-' + record.id, atMs: v.endMs, pct: v.finalPct,
        rangeKm: v.rangeLeftKm, mode: v.ecoMode, type: 'after',
        chargerKwh: v.chargerKwh, startPct: Number(session.initialPct),
        note: '', source: 'finish-review'
      });
      saveJson(CAL_LOG_KEY, calList);
    }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* non-fatal */ }
    finishReviewOpen = false;
    milestoneInputEdited = false;
    cancelSessionNotifications();
    if (v.calibration) {
      saveJson(CALIBRATION_KEY, {
        efficiencyPct: v.calibration.efficiencyPct,
        fromPct: v.calibration.fromPct,
        toPct: v.calibration.toPct,
        batteryGainedKwh: v.calibration.batteryGainedKwh,
        wallKwh: v.calibration.wallKwh,
        wallKwhSource: v.calibration.wallKwhSource,
        chargerKwh: v.calibration.chargerKwh,
        sohEstimatePct: v.calibration.sohEstimatePct,
        atMs: v.endMs
      });
    }
    $('chargeStatus').dataset.keep = '1';
    render();
    updateChargeButton();
    renderHistory();
    $('chargeStatus').textContent = '✅ Saved to History: ' + fmtClock(record.startMs) +
      '–' + fmtClock(record.endMs) + ', ' + fmtPct(record.initialPct) + '% → ' + fmtPct(v.finalPct) +
      '%, ' + v.wallKwh.toFixed(2) + ' kWh (wall), ' + fmtMoney(record.costDollars) + '.' +
      (v.calibration ? ' Calibrated efficiency ≈ ' + v.calibration.efficiencyPct.toFixed(1) + '%.' : '') +
      (v.calibration && (v.calibration.sohEstimatePct != null && isFinite(v.calibration.sohEstimatePct))
        ? ' Estimated SoH ≈ ' + v.calibration.sohEstimatePct.toFixed(1) + '%.' : '');
  }

  /* Manual paused duration stored on a History record (v3.7);
     clipped to the record window, 0 for older records. */
  function recordPausedMs(r, startMs, endMs) {
    if (!r) return 0;
    var from = isFinite(startMs) ? startMs : r.startMs;
    var to = isFinite(endMs) ? endMs : r.endMs;
    if (Array.isArray(r.pauseIntervals) && r.pauseIntervals.length) {
      return window.EVCalc.pauseIntervalsWithin(
        r.pauseIntervals, from, to, null)
        .reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
    }
    var stored = Number(r.pausedMs);
    if (!isFinite(stored) || stored <= 0) return 0;
    return Math.max(0, Math.min(stored, to - from));
  }

  // v3.9: Monthly totals commented out at ken's request — the
  // Year > Month > Week grouping already covers it. Kept
  // in code, not deleted, in case he wants it back.
  //   /* Monthly totals grouped by the local month the session started in,
  //      newest month first. */
  //   function monthlyTotals(history) {
  //     var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  //       'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  //     var byKey = {};
  //     history.forEach(function (r) {
  //       var d = new Date(r.startMs);
  //       var key = d.getFullYear() + '-' + pad(d.getMonth() + 1);
  //       if (!byKey[key]) {
  //         byKey[key] = {
  //           key: key,
  //           label: months[d.getMonth()] + ' ' + d.getFullYear(),
  //           sessions: 0, wallKwh: 0, costDollars: 0
  //         };
  //       }
  //       byKey[key].sessions += 1;
  //       byKey[key].wallKwh += r.wallKwh || 0;
  //       byKey[key].costDollars += r.costDollars || 0;
  //     });
  //     return Object.keys(byKey).sort().reverse().map(function (key) {
  //       return byKey[key];
  //     });
  //   }
  //
  function csvField(value) {
    var s = String(value === undefined || value === null ? '' : value);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function historyCsv(history) {
    var lines = ['date,start,end,duration_hours,amps,volts,' +
      'wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price,car_timer,car_timer_behaviour,eco_mode,paused_minutes,odometer_km'];
    history.forEach(function (r) {
      var d = new Date(r.startMs);
      var plan = window.EVCalc.PLANS[r.planId];
      lines.push([
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
        fmtClock(r.startMs),
        fmtClock(r.endMs),
        ((r.endMs - r.startMs) / 3600000).toFixed(3),
        r.amps,
        r.volts,
        Number(r.wallKwh || 0).toFixed(3),
        Number(r.batteryKwh || 0).toFixed(3),
        isFinite(r.chargerKwh) && r.chargerKwh !== null
          ? Number(r.chargerKwh).toFixed(3) : '',
        isFinite(r.rangeLeftKm) && r.rangeLeftKm !== null
          ? Number(r.rangeLeftKm) : '',
        plan ? plan.name : (r.planId || ''),
        Number(r.costDollars || 0).toFixed(2),
        timersCsvText(storedCarTimers(r) || []),
        (storedCarTimers(r) || []).map(function (tm) {
          return tm.label + ': ' + tm.behaviour;
        }).join('; '),
        r.ecoMode === 'eco' || r.ecoMode === 'non' ? r.ecoMode : '',
        (recordPausedMs(r) / 60000).toFixed(2),
        isFinite(r.odometerKm) && r.odometerKm !== null
          ? Number(r.odometerKm) : ''
      ].map(csvField).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  }

  function exportHistoryCsv() {
    var history = historyRecords().slice().sort(function (a, b) {
      return a.startMs - b.startMs;
    });
    if (!history.length) {
      $('historyStatus').textContent = 'No history records to export yet.';
      return;
    }
    var blob = new Blob([historyCsv(history)], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ev-charge-history.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    $('historyStatus').textContent = '✅ Exported ' + history.length +
      ' record(s) to ev-charge-history.csv.';
  }

  /* Import history from an exported CSV. Parsing lives in calc.js
     (EVCalc.parseHistoryCsv) so it is unit-tested; here we dedupe on
     date+start+end, confirm with counts, then merge. */
  function importHistoryCsvText(text) {
    var parsed = window.EVCalc.parseHistoryCsv(text);
    if (!parsed.records.length) {
      $('historyStatus').textContent = '⚠️ No valid records found in that CSV' +
        (parsed.invalid ? ' (' + parsed.invalid + ' invalid row(s) skipped).' : '.');
      return;
    }
    var existing = historyRecords();
    var seen = {};
    existing.forEach(function (r) {
      var d = new Date(r.startMs);
      seen[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' +
        pad(d.getDate()) + '|' + fmtClock(r.startMs) + '|' +
        fmtClock(r.endMs)] = true;
    });
    var fresh = [];
    var duplicates = 0;
    parsed.records.forEach(function (r) {
      if (seen[r.dedupeKey]) { duplicates += 1; return; }
      seen[r.dedupeKey] = true;
      fresh.push(r);
    });
    if (!fresh.length) {
      $('historyStatus').textContent = 'ℹ️ Nothing to import: all ' +
        parsed.records.length + ' record(s) already in History' +
        (parsed.invalid ? ', ' + parsed.invalid + ' invalid skipped.' : '.');
      return;
    }
    if (!window.confirm('Import ' + fresh.length + ' charging record(s)?' +
        (duplicates ? '\n' + duplicates + ' duplicate(s) will be skipped.' : '') +
        (parsed.invalid ? '\n' + parsed.invalid + ' invalid row(s) will be skipped.' : ''))) {
      $('historyStatus').textContent = 'Import cancelled.';
      return;
    }
    fresh.forEach(function (r) { delete r.dedupeKey; });
    saveJson(HISTORY_KEY, existing.concat(fresh));
    renderHistory();
    $('historyStatus').textContent = '✅ Imported ' + fresh.length +
      ' record(s); skipped ' + duplicates + ' duplicate(s)' +
      (parsed.invalid ? ' and ' + parsed.invalid + ' invalid row(s).' : '.');
  }

  function importHistoryCsvFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try { importHistoryCsvText(String(reader.result || '')); }
      catch (err) {
        $('historyStatus').textContent =
          '⚠️ Import failed: ' + (err && err.message ? err.message : err);
      }
    };
    reader.onerror = function () {
      $('historyStatus').textContent = '⚠️ Could not read that file.';
    };
    reader.readAsText(file);
  }

  /* History grouping: Year > Month > Week (weeks start Monday),
     newest first. Group headers show session count / kWh / cost.
     Current year/month/week start expanded, older groups collapsed. */
  function weekStartMs(ms) {
    var d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    var dow = (d.getDay() + 6) % 7; // Monday = 0
    d.setDate(d.getDate() - dow);
    return d.getTime();
  }
  function groupTotals(records) {
    return {
      sessions: records.length,
      wallKwh: records.reduce(function (sum, r) { return sum + (r.wallKwh || 0); }, 0),
      costDollars: records.reduce(function (sum, r) { return sum + (r.costDollars || 0); }, 0)
    };
  }
  function groupHeader(label, records) {
    var t = groupTotals(records);
    return '<summary><span>' + label + '</span>' +
      '<span class="group-totals">' + t.sessions +
      (lang() === 'zh' ? ' 次' : (t.sessions === 1 ? ' session' : ' sessions')) + ' · ' +
      t.wallKwh.toFixed(2) + ' kWh · ' + fmtMoney(t.costDollars) +
      '</span></summary>';
  }
  function recordHtml(r, idx) {
    var plan = window.EVCalc.PLANS[r.planId];
    return '<div class="history-item' + (idx % 2 ? ' zebra' : '') + '">' +
      '<div class="history-head"><b>' + fmtDate(r.startMs) + '</b>' +
      '<span class="history-actions">' +
      '<button type="button" class="history-edit" data-edit-id="' + r.id +
      '" aria-label="Edit this record">' + t('edit') + '</button>' +
      '<button type="button" class="history-delete" data-delete-id="' + r.id +
      '" aria-label="Delete this record">' + t('del') + '</button></span></div>' +
      '<div class="kv"><span>' + t('chargeTime') + '</span><b>' + fmtClock(r.startMs) + '–' +
        fmtClock(r.endMs) + ' (' + fmtDuration((r.endMs - r.startMs) / 3600000) + ')</b></div>' +
      (recordPausedMs(r) > 60000
        ? '<div class="kv"><span>' + t('pausedManualLabel') + '</span><b>' +
          fmtDuration(recordPausedMs(r) / 3600000) +
          (Array.isArray(r.pauseIntervals) && r.pauseIntervals.length
            ? ' · ' + r.pauseIntervals.map(function (iv) {
                return fmtClock(iv.startMs) + '–' + fmtClock(iv.endMs);
              }).join(', ')
            : '') + '</b></div>' : '') +
      (isFinite(r.finalPct) && r.finalPct !== null
        ? '<div class="kv"><span>' + t('chargeLevel') + '</span><b>' + fmtPct(r.initialPct) + '% → ' + fmtPct(r.finalPct) + '%</b></div>' : '') +
      (isFinite(r.rangeLeftKm) && r.rangeLeftKm !== null
        ? '<div class="kv"><span>' + t('rangeLeftLabel') + '</span><b>' + r.rangeLeftKm + ' km</b></div>' : '') +
      (r.ecoMode === 'eco' || r.ecoMode === 'non'
        ? '<div class="kv"><span>' + t('driveMode') + '</span><b>' +
          (r.ecoMode === 'eco' ? t('modeEco') : t('modeNonEco')) + '</b></div>' : '') +
      (isFinite(r.odometerKm) && r.odometerKm !== null
        ? '<div class="kv"><span>' + t('odometer') + '</span><b>' +
          fmtKm(r.odometerKm) + '</b></div>' : '') +
      '<div class="kv"><span>' + t('current') + '</span><b>' + r.amps + 'A × ' + r.volts + 'V</b></div>' +
      ((storedCarTimers(r) || []).length
        ? '<div class="kv"><span>' + t('carTimer') + '</span><b>' +
          timersLabel(storedCarTimers(r)) +
          '</b></div>' : '') +
      '<div class="kv"><span>' + t('wallEnergy') + '</span><b>' + Number(r.wallKwh).toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>' + t('intoBattery') + '</span><b>' +
        Number(r.batteryKwh).toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>' + t('price') + (plan ? ' (' + plan.name + ')' : '') +
        '</span><b>' + fmtMoney(r.costDollars) + '</b></div>' +
      (Array.isArray(r.milestones) && r.milestones.length
        ? '<div class="kv"><span>' + t('calibration') + '</span><b>' +
          r.milestones.map(function (m) {
            return fmtPct(m.pct) + '% ' + fmtClock(m.atMs) +
              (isFinite(m.chargerKwh) && m.chargerKwh !== null
                ? ' (' + Number(m.chargerKwh).toFixed(2) + ' kWh LCD)' : '');
          }).join(' · ') +
          (isFinite(r.calibratedEfficiencyPct)
            ? ' · eff. ≈ ' + Number(r.calibratedEfficiencyPct).toFixed(1) + '%'
            : '') +
          (isFinite(r.calibratedSohPct)
            ? ' · SoH ≈ ' + Number(r.calibratedSohPct).toFixed(1) + '%'
            : '') + '</b></div>'
        : '') +
      '</div>';
  }
  function groupedHistoryHtml(history) {
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var now = new Date();
    var currentYear = now.getFullYear();
    var currentMonthKey = currentYear + '-' + pad(now.getMonth() + 1);
    // history is newest-first; insertion order preserves that per group.
    var years = {}; var yearOrder = [];
    history.forEach(function (r) {
      var d = new Date(r.startMs);
      var y = d.getFullYear();
      var mk = y + '-' + pad(d.getMonth() + 1);
      var wk = weekStartMs(r.startMs);
      if (!years[y]) { years[y] = { records: [], months: {}, order: [] }; yearOrder.push(y); }
      if (!years[y].months[mk]) {
        years[y].months[mk] = {
          label: months[d.getMonth()] + ' ' + y, records: [], weeks: {}, order: []
        };
        years[y].order.push(mk);
      }
      var month = years[y].months[mk];
      if (!month.weeks[wk]) {
        var wd = new Date(wk);
        month.weeks[wk] = {
          label: 'Week of Mon ' + wd.getDate() + ' ' + months[wd.getMonth()],
          records: []
        };
        month.order.push(wk);
      }
      years[y].records.push(r);
      month.records.push(r);
      month.weeks[wk].records.push(r);
    });
    return yearOrder.map(function (y) {
      var year = years[y];
      var monthsHtml = year.order.map(function (mk) {
        var month = year.months[mk];
        var weeksHtml = month.order.map(function (wk) {
          var week = month.weeks[wk];
          // v3.1: default collapse to week level — week headers with
          // totals visible, records hidden until tapped (incl. current).
          return '<details class="history-group week">' +
            groupHeader(week.label, week.records) +
            week.records.map(function (r, i) { return recordHtml(r, i); }).join('') + '</details>';
        }).join('');
        return '<details class="history-group month"' +
          (mk === currentMonthKey ? ' open' : '') + '>' +
          groupHeader(month.label, month.records) + weeksHtml + '</details>';
      }).join('');
      return '<details class="history-group year"' +
        (y === currentYear ? ' open' : '') + '>' +
        groupHeader(String(y), year.records) + monthsHtml + '</details>';
    }).join('');
  }


  /* History record edit (v2.5): same live recalculation as the finish
     review. Wall kWh comes from the charger LCD cumulative reading
     when entered, otherwise amps x volts (capped) x duration.
     Battery kWh from initial->final % x usable when both stored,
     otherwise wall x current efficiency setting. */
  function editingRecord() {
    if (!editingRecordId) return null;
    return historyRecords().filter(function (r) {
      return r.id === editingRecordId;
    })[0] || null;
  }
  function openHistoryEdit(id) {
    var r = historyRecords().filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    editingRecordId = id;
    setPickerMs('editStartDate', 'editStartHour', 'editStartMinute', r.startMs);
    setPickerMs('editEndDate', 'editEndHour', 'editEndMinute', r.endMs);
    $('editAmps').value = r.amps;
    $('editVolts').value = r.volts;
    $('editInitialPct').value =
      isFinite(r.initialPct) && r.initialPct !== null ? r.initialPct : '';
    $('editFinalPct').value =
      isFinite(r.finalPct) && r.finalPct !== null ? r.finalPct : '';
    $('editChargerKwh').value =
      isFinite(r.chargerKwh) && r.chargerKwh !== null ? r.chargerKwh : '';
    $('editRangeLeftKm').value =
      isFinite(r.rangeLeftKm) && r.rangeLeftKm !== null ? r.rangeLeftKm : '';
    $('editOdometerKm').value =
      isFinite(r.odometerKm) && r.odometerKm !== null ? r.odometerKm : '';
    $('editPlanId').value = window.EVCalc.PLANS[r.planId] ? r.planId : 'ev';
    $('editEcoMode').value = r.ecoMode === 'eco' || r.ecoMode === 'non' ? r.ecoMode : '';
    $('historyEdit').hidden = false;
    renderHistoryEdit();
    $('historyEdit').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function closeHistoryEdit() {
    editingRecordId = null;
    $('historyEdit').hidden = true;
  }
  function historyEditValues(r) {
    var startMs = getPickerMs('editStartDate', 'editStartHour', 'editStartMinute');
    var endMs = getPickerMs('editEndDate', 'editEndHour', 'editEndMinute');
    var amps = Number($('editAmps').value);
    var volts = Number($('editVolts').value);
    var initialRaw = $('editInitialPct').value.trim();
    var finalRaw = $('editFinalPct').value.trim();
    var lcdRaw = $('editChargerKwh').value.trim();
    var initialPct = initialRaw === '' ? null
      : window.EVCalc.roundPct(Number(initialRaw));
    var finalPct = finalRaw === '' ? null
      : window.EVCalc.roundPct(Number(finalRaw));
    var chargerKwh = lcdRaw === '' ? null : Number(lcdRaw);
    var rangeRaw = $('editRangeLeftKm').value.trim();
    var rangeLeftKm = rangeRaw === '' ? null : Number(rangeRaw);
    var odoRaw = $('editOdometerKm').value.trim();
    var odometerKm = odoRaw === '' ? null : Number(odoRaw);
    var planId = $('editPlanId').value;
    var errors = [];
    if (!isFinite(startMs) || !isFinite(endMs)) errors.push('Enter valid start and end date/times.');
    else if (endMs <= startMs) errors.push('End time must be after start time.');
    if (!(amps > 0) || !(volts > 0)) errors.push('Amps and volts must be more than 0.');
    if (!window.EVCalc.PLANS[planId]) errors.push('Choose an electricity plan.');
    if (initialPct !== null && (!isFinite(initialPct) || initialPct < 0 || initialPct > 100)) {
      errors.push('Initial charge % must be 0–100, or leave it blank.');
    }
    if (finalPct !== null && (!isFinite(finalPct) || finalPct < 0 || finalPct > 100)) {
      errors.push('Final charge % must be 0–100, or leave it blank.');
    }
    if (initialPct !== null && finalPct !== null &&
        isFinite(initialPct) && isFinite(finalPct) && finalPct <= initialPct) {
      errors.push('Final charge % must be above initial charge %.');
    }
    if (chargerKwh !== null && (!isFinite(chargerKwh) || chargerKwh <= 0)) {
      errors.push('Charger kWh must be more than 0, or leave it blank.');
    }
    if (rangeLeftKm !== null && (!isFinite(rangeLeftKm) || rangeLeftKm < 0)) {
      errors.push('Range left must be 0 or more, or leave it blank.');
    }
    if (odometerKm !== null && (!isFinite(odometerKm) || odometerKm < 0)) {
      errors.push(t('odometerError'));
    }
    if (errors.length) return { errors: errors };
    var durationHours = (endMs - startMs) / 3600000;
    var capKw = Number($('capKw').value) || 6.6;
    var ratedPowerKw = Math.min((volts * amps) / 1000, capKw);
    var editTimers = storedCarTimers(r) || [];
    var editBehaviour = r.timerBehaviour === 'follow' ? 'follow' : 'ignore';
    var editPauses = Array.isArray(r.pauseIntervals) ? r.pauseIntervals : [];
    var pausedMs = recordPausedMs(r, startMs, endMs);
    // Records imported from CSV know the paused total but not the
    // intervals; approximate it as one pause at the end so edited
    // kWh/cost still exclude it.
    if (!editPauses.length && pausedMs > 0) {
      editPauses = [{ startMs: endMs - pausedMs, endMs: endMs }];
    }
    var chargingHours = window.EVCalc.chargingElapsedMs(
      editTimers, editBehaviour, startMs, endMs, editPauses, null) / 3600000;
    var wallKwh = chargerKwh !== null ? chargerKwh
      : ratedPowerKw * chargingHours;
    var usableKwh = (Number($('nominalKwh').value) || 40) *
      ((Number($('sohPct').value) || 92) / 100);
    var batteryKwh = (initialPct !== null && finalPct !== null)
      ? ((finalPct - initialPct) / 100) * usableKwh
      : wallKwh * ((Number($('efficiencyPct').value) || 90) / 100);
    var effectivePowerKw = chargingHours > 0
      ? wallKwh / chargingHours : ratedPowerKw;
    var cost = window.EVCalc.costForIntervals(planId,
      window.EVCalc.effectiveChargingIntervals({
        carTimers: editTimers, timerBehaviour: editBehaviour,
        fromMs: startMs, toMs: endMs,
        pauseIntervals: editPauses, pausedSinceMs: null
      }), effectivePowerKw, [], rateFor(planId, r.customRateCents));
    return {
      errors: [], startMs: startMs, endMs: endMs, amps: amps, volts: volts,
      pausedMs: pausedMs, pauseIntervals: editPauses,
      initialPct: initialPct, finalPct: finalPct, chargerKwh: chargerKwh,
      rangeLeftKm: rangeLeftKm, odometerKm: odometerKm,
      ecoMode: $('editEcoMode').value === 'eco' ? 'eco' :
        ($('editEcoMode').value === 'non' ? 'non' : null),
      planId: planId,
      customRateCents: planId === 'custom'
        ? rateFor(planId, r.customRateCents) : null,
      durationHours: durationHours, wallKwh: wallKwh,
      batteryKwh: batteryKwh, cost: cost
    };
  }
  function renderHistoryEdit() {
    var r = editingRecord();
    if (!r) return;
    var v = historyEditValues(r);
    var errEl = $('historyEditError');
    if (v.errors.length) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + v.errors.join(' ');
      $('historyEditSummary').innerHTML = '';
      $('historyEditSaveBtn').disabled = true;
      return;
    }
    errEl.hidden = true;
    $('historyEditSaveBtn').disabled = false;
    var plan = window.EVCalc.PLANS[v.planId];
    $('historyEditSummary').innerHTML =
      '<div class="kv"><span>Charge time</span><b>' + fmtDate(v.startMs) + ' ' +
        fmtClock(v.startMs) + '–' + fmtClock(v.endMs) + ' (' +
        fmtDuration(v.durationHours) + ')</b></div>' +
      (v.initialPct !== null && v.finalPct !== null
        ? '<div class="kv"><span>Charge level</span><b>' + fmtPct(v.initialPct) +
          '% → ' + fmtPct(v.finalPct) + '%</b></div>' : '') +
      '<div class="kv"><span>Wall energy' +
        (v.chargerKwh !== null ? ' (charger LCD)' : ' (estimated)') +
        '</span><b>' + v.wallKwh.toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>Into battery (est.)</span><b>' +
        v.batteryKwh.toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>Price (' + plan.name + ')</span><b>' +
        fmtMoney(v.cost.totalDollars) + '</b></div>';
  }
  function saveHistoryEdit() {
    var r = editingRecord();
    if (!r) return;
    var v = historyEditValues(r);
    if (v.errors.length) { renderHistoryEdit(); return; }
    var updated = Object.assign({}, r, {
      startMs: v.startMs, endMs: v.endMs, amps: v.amps, volts: v.volts,
      planId: v.planId, customRateCents: v.customRateCents,
      initialPct: v.initialPct, finalPct: v.finalPct,
      pausedMs: v.pausedMs, pauseIntervals: v.pauseIntervals,
      chargerKwh: v.chargerKwh, rangeLeftKm: v.rangeLeftKm,
      odometerKm: v.odometerKm, ecoMode: v.ecoMode, wallKwh: v.wallKwh,
      batteryKwh: v.batteryKwh, costDollars: v.cost.totalDollars
    });
    saveJson(HISTORY_KEY, historyRecords().map(function (x) {
      return x.id === r.id ? updated : x;
    }));
    closeHistoryEdit();
    renderHistory();
    $('historyStatus').textContent = '✅ Record updated: ' +
      fmtDate(updated.startMs) + ' ' + fmtClock(updated.startMs) + '–' +
      fmtClock(updated.endMs) + ', ' + updated.wallKwh.toFixed(2) +
      ' kWh (wall), ' + fmtMoney(updated.costDollars) + '.';
  }

  /* v3.9 History-top odometer summary (record only). Unset initial
     odometer shows a prompt, never fake numbers; with no later
     reading yet, days owned counts to today and says so. */
  function renderHistoryOdometer(history) {
    var el = $('historyOdometer');
    if (!el) return;
    var sum = window.EVCalc.odometerSummary(
      initialOdometer(), history, Date.now());
    if (!sum.ok) {
      el.innerHTML = '<p class="hint">' + t('odoUnset') + '</p>';
      return;
    }
    var html = '<h3 class="monthly-heading">' + t('odometerTitle') +
      '</h3>' +
      '<div class="kv"><span>' + t('odoInitial') + '</span><b>' +
      fmtKm(sum.initialKm) + ' · ' + fmtDate(sum.initialDateMs) +
      '</b></div>';
    if (sum.latestKm !== null) {
      html += '<div class="kv"><span>' + t('odoLatest') + '</span><b>' +
        fmtKm(sum.latestKm) + ' · ' + fmtDate(sum.latestAtMs) +
        '</b></div>';
      if (sum.negative) {
        html += '<p class="error">' + t('odoNegative') + '</p>';
      } else {
        html += '<div class="kv"><span>' + t('odoTotal') +
          '</span><b>' + fmtKm(sum.totalKm) + '</b></div>';
      }
    } else {
      html += '<p class="hint">' + t('odoNoneYet') + '</p>';
    }
    html += '<div class="kv"><span>' + t('odoDaysOwned') +
      (sum.daysTo === 'today' ? ' (' + t('odoToToday') + ')' : '') +
      '</span><b>' + sum.daysOwned + '</b></div>';
    el.innerHTML = html;
  }

  function renderHistory() {
    var history = historyRecords().slice().sort(function (a, b) {
      return b.startMs - a.startMs;
    });
    var listEl = $('historyList');
    renderHistoryOdometer(history);
    if (!history.length) {
      listEl.innerHTML = '<p class="hint">' + t('noHistory') + '</p>';
      $('clearHistoryBtn').hidden = true;
      $('exportCsvBtn').hidden = true;
      return;
    }
    $('clearHistoryBtn').hidden = false;
    $('exportCsvBtn').hidden = false;
    /* v3.9: Sessions / Wall energy / Cost summary + Monthly totals
       commented out at ken's request ("直頭唔出現，純粹喺 coding
       入邊 comment 咗佢先") — Year > Month > Week grouping below
       already covers it. Kept, not deleted, in case he wants it
       back (also un-comment the divs in index.html and the
       monthlyTotals function above).
    var totalsEl = $('historyTotals');
    var monthlyEl = $('historyMonthly');
    var totalKwh = history.reduce(function (sum, r) { return sum + (r.wallKwh || 0); }, 0);
    var totalCost = history.reduce(function (sum, r) { return sum + (r.costDollars || 0); }, 0);
    totalsEl.innerHTML =
      '<div class="kv"><span>' + t('sessions') + '</span><b>' + history.length + '</b></div>' +
      '<div class="kv"><span>' + t('totalWall') + '</span><b>' + totalKwh.toFixed(2) + ' kWh</b></div>' +
      '<div class="kv"><span>' + t('totalCost') + '</span><b>' + fmtMoney(totalCost) + '</b></div>';
    monthlyEl.innerHTML = '<h3 class="monthly-heading">' + t('monthly') + '</h3>' +
      monthlyTotals(history).map(function (m, i) {
        return '<div class="monthly-item' + (i % 2 ? ' zebra' : '') + '">' +
          '<div class="history-head"><b>' + m.label + '</b></div>' +
          '<div class="kv"><span>' + t('sessions') + '</span><b>' + m.sessions + '</b></div>' +
          '<div class="kv"><span>' + t('wallEnergy') + '</span><b>' +
            m.wallKwh.toFixed(2) + ' kWh</b></div>' +
          '<div class="kv"><span>' + t('cost') + '</span><b>' +
            fmtMoney(m.costDollars) + '</b></div>' +
          '</div>';
      }).join('');
    */
    listEl.innerHTML = groupedHistoryHtml(history);
    listEl.querySelectorAll('[data-delete-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-delete-id');
        var rec = historyRecords().filter(function (r) {
          return r.id === id;
        })[0];
        var label = rec
          ? fmtDate(rec.startMs) + ' ' + fmtClock(rec.startMs) + '–' +
            fmtClock(rec.endMs)
          : 'this record';
        if (!window.confirm('Delete charging record (' + label + ')?')) return;
        saveJson(HISTORY_KEY, historyRecords().filter(function (r) {
          return r.id !== id;
        }));
        renderHistory();
        $('historyStatus').textContent = 'Record deleted.';
      });
    });
    listEl.querySelectorAll('[data-edit-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openHistoryEdit(btn.getAttribute('data-edit-id'));
      });
    });
  }


  /* ---------- Calibration log page (v2.8) ----------
     Entries any time: battery % + optional dash range-left km, Eco /
     Non-eco kept separate, daily vs after-charging, optional charger
     kWh for that charge, optional note. Stored under its own key so
     upgrades keep it; blank km/kWh never affects existing calibration.
     Edit per entry; delete asks for confirmation first. */
  var editingCalId = null;
  /* v3.9: Add-entry date/time auto-update live until ken manually
     edits either field; then live stops for that form. A fresh
     form (after Add / cancel edit) goes live again. Editing an
     existing entry never live-updates. */
  var calTimeEdited = false;
  function tickCalLiveTime() {
    if (editingCalId || calTimeEdited) return;
    var dateEl = $('calDate');
    if (!dateEl) return;
    // Don't fight ken while the wheel picker panel is open; a
    // wheel change marks the form edited via the change listener.
    var panel = document.querySelector(
      '[data-picker-for="calHour"] .picker-panel');
    if (panel && !panel.hidden) return;
    var now = Date.now();
    if (getPickerMs('calDate', 'calHour', 'calMinute') ===
        Math.floor(now / 60000) * 60000) return;
    setPickerMs('calDate', 'calHour', 'calMinute', now);
    syncCombinedPickers();
  }
  /* v3.9: efficiency >100% on the Add-entry form shows a warning
     but Add stays allowed (pure record); Apply efficiency/SoH
     stays disabled for such entries (calibrationSanity) and it
     does not feed SoH. */
  function calFormEfficiency() {
    var usable = (Number($('nominalKwh').value) || 40) *
      ((Number($('sohPct').value) || 92) / 100);
    var startRaw = $('calStartPct').value.trim();
    var kwhRaw = $('calChargerKwh').value.trim();
    var pctRaw = $('calPct').value.trim();
    if (startRaw === '' || kwhRaw === '' || pctRaw === '') return null;
    return window.EVCalc.calibrationEntryEfficiency({
      startPct: Number(startRaw), pct: Number(pctRaw),
      chargerKwh: Number(kwhRaw), usableKwh: usable
    });
  }
  function updateCalEffWarning() {
    var el = $('calEffWarning');
    if (!el || !$('calPct')) return;
    var eff = calFormEfficiency();
    if (eff !== null && eff > 100) {
      el.hidden = false;
      el.textContent = t('calEffWarning', { eff: eff.toFixed(1) });
    } else {
      el.hidden = true;
      el.textContent = '';
    }
  }
  function calEntries() {
    var list = loadJson(CAL_LOG_KEY, []);
    return Array.isArray(list) ? list : [];
  }
  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function calEntryLabel(e) {
    return fmtDate(e.atMs) + ' ' + fmtClock(e.atMs) + ' · ' + fmtPct(e.pct) + '%' +
      (isFinite(e.rangeKm) && e.rangeKm !== null ? ' · ' + e.rangeKm + ' km' : '') +
      (e.mode === 'eco' || e.mode === 'non'
        ? ' · ' + (e.mode === 'eco' ? t('modeEco') : t('modeNonEco')) : '');
  }
  function renderCalStats(entries) {
    var usableKwh = (Number($('nominalKwh').value) || 40) *
      ((Number($('sohPct').value) || 92) / 100);
    var stats = window.EVCalc.calibrationStats(entries, {
      usableKwh: usableKwh,
      nominalKwh: Number($('nominalKwh').value) || 40,
      efficiencyPct: Number($('efficiencyPct').value) || 90
    });
    function modeHtml(st, label, idx) {
      var body = st.kmPerPct === null
        ? '<p class="hint">' + t('insufficient', { n: st.samples }) + '</p>'
        : '<div class="kv"><span>' + t('kmPerPct') + '</span><b>' +
            st.kmPerPct.toFixed(2) + ' km/%</b></div>' +
          '<div class="kv"><span>' + t('estRange80') + '</span><b>' +
            t('approx') + ' ' + Math.round(st.range80Km) + ' km</b></div>' +
          '<div class="kv"><span>' + t('estRange100') + '</span><b>' +
            t('approx') + ' ' + Math.round(st.range100Km) + ' km</b></div>' +
          '<div class="kv"><span>' + t('samples') + '</span><b>' +
            st.samples + '</b></div>';
      return '<div class="monthly-item' + (idx % 2 ? ' zebra' : '') + '">' +
        '<div class="history-head"><b>' + label + '</b></div>' + body + '</div>';
    }
    var hints = stats.kwhHints.slice(-3).map(function (h) {
      var sanity = calSanity(h.efficiencyPct, h.sohEstimatePct);
      var parts = [t('kwhHint', { from: fmtPct(h.fromPct), to: fmtPct(h.toPct),
        kwh: h.chargerKwh.toFixed(2) })];
      if (isFinite(h.efficiencyPct)) {
        parts.push(t('effHint', { eff: h.efficiencyPct.toFixed(1) }));
      }
      if ((h.sohEstimatePct != null && isFinite(h.sohEstimatePct))) {
        parts.push(t('sohHint', { soh: h.sohEstimatePct.toFixed(1) }));
      }
      if (!sanity.ok) parts.push(t('calWarning'));
      var btns = '';
      if (isFinite(h.efficiencyPct) && sanity.efficiencyOk) {
        btns += ' <button type="button" class="chip" data-apply-eff="' +
          h.efficiencyPct + '">' + t('applyEffHint', {
            eff: Math.min(100, Math.max(70, Math.round(h.efficiencyPct)))
          }) + '</button>';
      }
      if ((h.sohEstimatePct != null && isFinite(h.sohEstimatePct)) && sanity.sohOk) {
        btns += ' <button type="button" class="chip" data-apply-soh="' +
          h.sohEstimatePct + '">' + t('applySohHint', {
            soh: Math.min(100, Math.max(50,
              Math.round(h.sohEstimatePct * 2) / 2))
          }) + '</button>';
      }
      return '<p class="hint">' + parts.join(' · ') + btns + '</p>';
    }).join('');
    $('calStats').innerHTML = '<h3 class="monthly-heading">' +
      t('calStatsTitle') + '</h3>' +
      modeHtml(stats.eco, t('modeEco'), 0) +
      modeHtml(stats.non, t('modeNonEco'), 1) + hints;
    $('calStats').querySelectorAll('[data-apply-eff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var applied = Math.min(100, Math.max(70,
          Math.round(Number(btn.getAttribute('data-apply-eff')))));
        $('efficiencyPct').value = applied;
        render(); renderCalibration();
        $('calStatus').textContent = t('appliedEff', { eff: applied });
      });
    });
    $('calStats').querySelectorAll('[data-apply-soh]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var applied = Math.min(100, Math.max(50,
          Math.round(Number(btn.getAttribute('data-apply-soh')) * 2) / 2));
        $('sohPct').value = applied;
        render(); renderCalibration();
        $('calStatus').textContent = t('appliedSoh', { soh: applied });
      });
    });
  }
  function renderCalibration() {
    var entries = calEntries().slice().sort(function (a, b) {
      return b.atMs - a.atMs;
    });
    renderCalStats(entries);
    var listEl = $('calList');
    if (!entries.length) {
      listEl.innerHTML = '<p class="hint">' + t('noCalEntries') + '</p>';
      return;
    }
    function calEntryHtml(e, idx) {
      return '<div class="history-item' + (idx % 2 ? ' zebra' : '') + '">' +
        '<div class="history-head"><b>' + fmtDate(e.atMs) + ' ' +
        fmtClock(e.atMs) + '</b>' +
        '<span class="history-actions">' +
        '<button type="button" class="history-edit" data-cal-edit-id="' + e.id +
        '" aria-label="Edit this calibration entry">' + t('edit') + '</button>' +
        '<button type="button" class="history-delete" data-cal-delete-id="' + e.id +
        '" aria-label="Delete this calibration entry">' + t('del') + '</button>' +
        '</span></div>' +
        '<div class="kv"><span>' + t('batteryPct') + '</span><b>' + fmtPct(e.pct) +
        '%</b></div>' +
        (isFinite(e.rangeKm) && e.rangeKm !== null
          ? '<div class="kv"><span>' + t('rangeLeftLabel') + '</span><b>' +
            e.rangeKm + ' km</b></div>' : '') +
        (e.mode === 'eco' || e.mode === 'non'
          ? '<div class="kv"><span>' + t('driveMode') + '</span><b>' +
            (e.mode === 'eco' ? t('modeEco') : t('modeNonEco')) + '</b></div>' : '') +
        '<div class="kv"><span>' + t('entryType') + '</span><b>' +
        (e.type === 'after' ? t('typeAfter') : t('typeDaily')) + '</b></div>' +
        (isFinite(e.startPct) && e.startPct !== null
          ? '<div class="kv"><span>' + t('calStartPct') + '</span><b>' +
            fmtPct(e.startPct) + '% → ' + fmtPct(e.pct) + '%</b></div>' : '') +
        (isFinite(e.chargerKwh) && e.chargerKwh !== null
          ? '<div class="kv"><span>' + t('calChargerKwh') + '</span><b>' +
            Number(e.chargerKwh).toFixed(2) + ' kWh</b></div>' : '') +
        (e.note
          ? '<div class="kv"><span>' + t('noteOptional') + '</span><b>' +
            escapeHtml(e.note) + '</b></div>' : '') +
        '</div>';
    }

    function calGroupHeader(label, list) {
      return '<summary><span>' + label + '</span>' +
        '<span class="group-totals">' + list.length +
        (list.length === 1 ? ' entry' : ' entries') + '</span></summary>';
    }
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var nowD = new Date();
    var curY = nowD.getFullYear();
    var curMk = curY + '-' + pad(nowD.getMonth() + 1);
    var years = {}, yearOrder = [];
    entries.forEach(function (e) {
      var d = new Date(e.atMs), y = d.getFullYear();
      var mk = y + '-' + pad(d.getMonth() + 1);
      var wk = weekStartMs(e.atMs);
      if (!years[y]) { years[y] = { records: [], months: {}, order: [] }; yearOrder.push(y); }
      if (!years[y].months[mk]) {
        years[y].months[mk] = { label: months[d.getMonth()] + ' ' + y,
          records: [], weeks: {}, order: [] };
        years[y].order.push(mk);
      }
      var month = years[y].months[mk];
      if (!month.weeks[wk]) {
        var wd = new Date(wk);
        month.weeks[wk] = { label: 'Week of Mon ' + wd.getDate() + ' ' +
          months[wd.getMonth()], records: [] };
        month.order.push(wk);
      }
      years[y].records.push(e); month.records.push(e);
      month.weeks[wk].records.push(e);
    });
    listEl.innerHTML = yearOrder.map(function (y) {
      var year = years[y];
      var monthsHtml = year.order.map(function (mk) {
        var month = year.months[mk];
        var weeksHtml = month.order.map(function (wk) {
          var week = month.weeks[wk];
          return '<details class="history-group week">' +
            calGroupHeader(week.label, week.records) +
            week.records.map(function (e, i) {
              return calEntryHtml(e, i);
            }).join('') + '</details>';
        }).join('');
        return '<details class="history-group month"' +
          (mk === curMk ? ' open' : '') + '>' +
          calGroupHeader(month.label, month.records) + weeksHtml + '</details>';
      }).join('');
      return '<details class="history-group year"' +
        (y === curY ? ' open' : '') + '>' +
        calGroupHeader(String(y), year.records) + monthsHtml + '</details>';
    }).join('');
    listEl.querySelectorAll('[data-cal-delete-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-cal-delete-id');
        var entry = calEntries().filter(function (x) { return x.id === id; })[0];
        if (!window.confirm(t('deleteCalConfirm', {
          label: entry ? calEntryLabel(entry) : id
        }))) return;
        saveJson(CAL_LOG_KEY, calEntries().filter(function (x) {
          return x.id !== id;
        }));
        if (editingCalId === id) resetCalForm();
        renderCalibration();
        $('calStatus').textContent = t('calDeleted');
      });
    });
    listEl.querySelectorAll('[data-cal-edit-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openCalEdit(btn.getAttribute('data-cal-edit-id'));
      });
    });
  }
  function resetCalForm() {
    editingCalId = null;
    calTimeEdited = false; // fresh form: date/time live again
    setPickerMs('calDate', 'calHour', 'calMinute', Date.now());
    syncCombinedPickers();
    $('calPct').value = '';
    $('calRangeKm').value = '';
    $('calChargerKwh').value = '';
    $('calStartPct').value = '';
    $('calNote').value = '';
    $('calMode').value = 'non';
    $('calType').value = 'daily';
    $('calError').hidden = true;
    updateCalEffWarning();
    $('calFormTitle').textContent = t('addEntry');
    $('calSaveBtn').textContent = t('addEntry');
    $('calCancelEditBtn').hidden = true;
  }
  function openCalEdit(id) {
    var e = calEntries().filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    editingCalId = id;
    calTimeEdited = true; // editing: never live-update
    setPickerMs('calDate', 'calHour', 'calMinute', e.atMs);
    syncCombinedPickers();
    $('calPct').value = e.pct;
    $('calRangeKm').value =
      isFinite(e.rangeKm) && e.rangeKm !== null ? e.rangeKm : '';
    $('calMode').value = e.mode === 'eco' ? 'eco' : 'non';
    $('calType').value = e.type === 'after' ? 'after' : 'daily';
    $('calChargerKwh').value =
      isFinite(e.chargerKwh) && e.chargerKwh !== null ? e.chargerKwh : '';
    $('calStartPct').value =
      isFinite(e.startPct) && e.startPct !== null ? e.startPct : '';
    $('calNote').value = e.note || '';
    $('calError').hidden = true;
    updateCalEffWarning();
    $('calFormTitle').textContent = t('editEntry');
    $('calSaveBtn').textContent = t('saveChanges');
    $('calCancelEditBtn').hidden = false;
    $('calFormTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function saveCalEntry() {
    var atMs = getPickerMs('calDate', 'calHour', 'calMinute');
    var pctRaw = $('calPct').value.trim();
    var kmRaw = $('calRangeKm').value.trim();
    var kwhRaw = $('calChargerKwh').value.trim();
    var startRaw = $('calStartPct').value.trim();
    var pct = pctRaw === '' ? NaN : Number(pctRaw);
    var rangeKm = kmRaw === '' ? null : Number(kmRaw);
    var chargerKwh = kwhRaw === '' ? null : Number(kwhRaw);
    var startPct = startRaw === '' ? null : Number(startRaw);
    var errors = [];
    if (!isFinite(atMs)) errors.push(t('calTimeError'));
    if (!isFinite(pct) || pct < 0 || pct > 100) errors.push(t('calPctError'));
    if (rangeKm !== null && (!isFinite(rangeKm) || rangeKm < 0)) {
      errors.push(t('calKmError'));
    }
    if (chargerKwh !== null && (!isFinite(chargerKwh) || chargerKwh < 0)) {
      errors.push(t('calKwhError'));
    }
    if (startPct !== null && (!isFinite(startPct) || startPct < 0 ||
        startPct > 100 || (isFinite(pct) && startPct >= pct))) {
      errors.push(t('calStartError'));
    }
    var errEl = $('calError');
    if (errors.length) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + errors.join(' ');
      return;
    }
    errEl.hidden = true;
    var entry = {
      id: editingCalId || (String(Date.now()) + '-' +
        Math.floor(Math.random() * 1e6)),
      atMs: atMs, pct: window.EVCalc.roundPct(pct), rangeKm: rangeKm,
      mode: $('calMode').value === 'eco' ? 'eco' : 'non',
      type: $('calType').value === 'after' ? 'after' : 'daily',
      chargerKwh: chargerKwh,
      startPct: startPct === null ? null
        : window.EVCalc.roundPct(startPct),
      note: $('calNote').value.trim()
    };
    var wasEdit = !!editingCalId;
    var entries = calEntries();
    if (wasEdit) {
      entries = entries.map(function (x) {
        return x.id === editingCalId ? entry : x;
      });
    } else {
      entries.push(entry);
    }
    var effBefore = calFormEfficiency();
    saveJson(CAL_LOG_KEY, entries);
    resetCalForm();
    renderCalibration();
    $('calStatus').textContent = t(wasEdit ? 'calUpdated' : 'calSaved') +
      (effBefore !== null && effBefore > 100
        ? ' ' + t('calEffWarning', { eff: effBefore.toFixed(1) }) : '');
  }
  function calDedupeKey(e) {
    var d = new Date(e.atMs);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' +
      pad(d.getDate()) + '|' + fmtClock(e.atMs) + '|' + e.pct + '|' +
      (e.mode || 'non') + '|' +
      (e.type === 'after' ? 'after' : 'daily') + '|' +
      (isFinite(e.rangeKm) && e.rangeKm !== null ? e.rangeKm : '') + '|' +
      (isFinite(e.chargerKwh) && e.chargerKwh !== null ? e.chargerKwh : '') +
      '|' + (e.note || '') + '|' +
      (isFinite(e.startPct) && e.startPct !== null ? e.startPct : '');
  }
  function calibrationCsv(entries) {
    var lines = ['date,time,battery_pct,range_left_km,mode,type,charger_kwh,note,start_pct'];
    entries.forEach(function (e) {
      var d = new Date(e.atMs);
      lines.push([
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
        fmtClock(e.atMs), e.pct,
        isFinite(e.rangeKm) && e.rangeKm !== null ? e.rangeKm : '',
        e.mode === 'eco' ? 'eco' : (e.mode === 'none' ? 'none' : 'non'),
        e.type === 'after' ? 'after' : 'daily',
        isFinite(e.chargerKwh) && e.chargerKwh !== null
          ? Number(e.chargerKwh).toFixed(3) : '',
        e.note || '',
        isFinite(e.startPct) && e.startPct !== null ? e.startPct : ''
      ].map(csvField).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  }
  function exportCalibrationCsv() {
    var entries = calEntries().slice().sort(function (a, b) {
      return a.atMs - b.atMs;
    });
    if (!entries.length) {
      $('calStatus').textContent = 'No calibration entries to export yet.';
      return;
    }
    var blob = new Blob([calibrationCsv(entries)], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ev-calc-calibration.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    $('calStatus').textContent = '✅ Exported ' + entries.length +
      ' calibration entr' + (entries.length === 1 ? 'y' : 'ies') +
      ' to ev-calc-calibration.csv.';
  }
  function importCalibrationCsvText(text) {
    var parsed = window.EVCalc.parseCalibrationCsv(text);
    if (!parsed.entries.length) {
      $('calStatus').textContent = '⚠️ No valid calibration entries found' +
        (parsed.invalid ? ' (' + parsed.invalid + ' invalid row(s) skipped).' : '.');
      return;
    }
    var existing = calEntries();
    var seen = {};
    existing.forEach(function (e) { seen[calDedupeKey(e)] = true; });
    var fresh = [], duplicates = 0;
    parsed.entries.forEach(function (e) {
      // Normalise numeric strings in dedupeKey (e.g. 17.900 vs 17.9).
      var key = calDedupeKey(e);
      if (seen[key]) { duplicates += 1; return; }
      seen[key] = true;
      delete e.dedupeKey;
      // Avoid id collisions with existing entries.
      if (existing.some(function (x) { return x.id === e.id; })) {
        e.id = e.id + '-' + Math.floor(Math.random() * 1e6);
      }
      fresh.push(e);
    });
    if (!fresh.length) {
      $('calStatus').textContent = 'ℹ️ Nothing to import: all ' +
        parsed.entries.length + ' entr' +
        (parsed.entries.length === 1 ? 'y' : 'ies') +
        ' already in the calibration log.';
      return;
    }
    if (!window.confirm('Import ' + fresh.length + ' calibration entr' +
        (fresh.length === 1 ? 'y' : 'ies') + '?' +
        (duplicates ? '\n' + duplicates + ' duplicate(s) will be skipped.' : '') +
        (parsed.invalid ? '\n' + parsed.invalid + ' invalid row(s) will be skipped.' : ''))) {
      $('calStatus').textContent = 'Import cancelled.';
      return;
    }
    saveJson(CAL_LOG_KEY, existing.concat(fresh));
    renderCalibration();
    $('calStatus').textContent = '✅ Imported ' + fresh.length +
      ' calibration entr' + (fresh.length === 1 ? 'y' : 'ies') +
      '; skipped ' + duplicates + ' duplicate(s).';
  }
  function importCalibrationCsvFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try { importCalibrationCsvText(String(reader.result || '')); }
      catch (err) {
        $('calStatus').textContent =
          '⚠️ Import failed: ' + (err && err.message ? err.message : err);
      }
    };
    reader.onerror = function () {
      $('calStatus').textContent = '⚠️ Could not read that file.';
    };
    reader.readAsText(file);
  }

  function showPage(page) {
    ['calculator', 'charge', 'history', 'settings', 'calibration'].forEach(function (p) {
      var cap = p.charAt(0).toUpperCase() + p.slice(1);
      $('page' + cap).hidden = page !== p;
      $('tab' + cap).classList.toggle('selected', page === p);
      $('tab' + cap).setAttribute('aria-pressed', page === p ? 'true' : 'false');
    });
    if (page === 'charge') renderCharge();
    if (page === 'history') renderHistory();
    if (page === 'calibration') renderCalibration();
  }

  /* ---------- Reminders ---------- */

  /* v3.6: Calc reminders are preparation + start only. There is no
     Calc finish reminder any more — the finish alarm is on the
     Charge page and follows the actual session, so setting or
     cancelling here must never touch a session finish alarm. */
  function reminderEvents(r) {
    var prepMin = Number($('prepMinutes').value) || 10;
    return [
      { id: CALC_NOTIF_IDS[0], at: r.startMs - prepMin * 60000,
        title: t('prepTitle'), body: t('prepBody', { min: prepMin, pct: r.inputs.targetPct }) },
      { id: CALC_NOTIF_IDS[1], at: r.startMs,
        title: t('startTitle'), body: t('startBody', { time: fmtTime(r.fullAtMs || r.endMs) }) }
    ];
  }

  var localNotificationsPlugin = null;
  var nativePlatformDetected = false;

  function nativeNotifications() {
    var core = window.capacitorExports || {};
    var cap = core.Capacitor || window.Capacitor;
    nativePlatformDetected = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
    if (!nativePlatformDetected) return null;
    if (localNotificationsPlugin) return localNotificationsPlugin;
    if (cap.Plugins && cap.Plugins.LocalNotifications) {
      localNotificationsPlugin = cap.Plugins.LocalNotifications;
    } else if (typeof core.registerPlugin === 'function') {
      localNotificationsPlugin = core.registerPlugin('LocalNotifications');
    }
    return localNotificationsPlugin;
  }

  function setStatus(msg) { $('remindStatus').textContent = msg; }

  async function scheduleReminders() {
    if (!lastResult) { setStatus('⚠️ Fix the inputs above before setting reminders.'); return; }
    var events = reminderEvents(lastResult).filter(function (e) { return e.at > Date.now(); });
    if (!events.length) { setStatus('⚠️ Both reminder times are in the past — choose a future time.'); return; }

    var ln = nativeNotifications();
    if (!ln) {
      if (nativePlatformDetected) {
        setStatus('⚠️ Running in the app, but the LocalNotifications plugin was not found. ' +
          'Please update/reinstall the app. Reminder times: ' +
          events.map(function (e) { return fmtTime(e.at); }).join(', '));
      } else {
        setStatus('ℹ️ This is the browser version, so there are no system notifications. ' +
          'Download the .ics file to add them to your calendar, or use the app version. ' +
          'Reminder times: ' + events.map(function (e) { return fmtTime(e.at); }).join(', '));
      }
      return;
    }
    try {
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') {
        setStatus('⚠️ Notification permission not granted — enable notifications in system settings first.');
        return;
      }
      // High-importance channel so reminders make sound / heads-up even
      // when the phone is on silent (user can also allow DND bypass for
      // this channel in system settings). Channel settings lock after
      // first creation, so this uses a fresh channel id.
      await ensureReminderChannel(ln);
      // Cancel any previous preparation/start pair so re-scheduling
      // never duplicates. Finish-alarm ids are deliberately untouched.
      await ln.cancel({ notifications: CALC_NOTIF_IDS.map(function (id) { return { id: id }; }) });
      await ln.schedule({
        notifications: events.map(function (e) {
          return {
            id: e.id,
            title: e.title,
            body: e.body,
            channelId: 'ev-charge-reminders',
            schedule: { at: new Date(e.at), allowWhileIdle: true }
          };
        })
      });
      setStatus(t('setOk', { n: events.length,
        times: events.map(function (e) { return fmtTime(e.at); }).join(', ') }));
    } catch (err) {
      setStatus('⚠️ Failed to set reminders: ' + (err && err.message ? err.message : err));
    }
  }

  async function cancelReminders() {
    var ln = nativeNotifications();
    if (!ln) {
      setStatus(nativePlatformDetected
        ? '⚠️ Running in the app, but the LocalNotifications plugin was not found.'
        : 'ℹ️ No system reminders to cancel in the browser version (delete calendar events yourself).');
      return;
    }
    try {
      // Preparation + start only: a Charge session finish alarm
      // (ids 1003/1005) is never cancelled from Calc.
      await ln.cancel({ notifications: CALC_NOTIF_IDS.map(function (id) { return { id: id }; }) });
      setStatus(t('cancelOk'));
    } catch (err) {
      setStatus('⚠️ Failed to cancel: ' + (err && err.message ? err.message : err));
    }
  }

  /* ---------- .ics fallback ---------- */

  function icsDate(ms) {
    return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function downloadIcs() {
    if (!lastResult) { setStatus('⚠️ Fix the inputs above before downloading the .ics file.'); return; }
    var stamp = icsDate(Date.now());
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EV Calc//EN'];
    reminderEvents(lastResult).forEach(function (e, i) {
      lines.push(
        'BEGIN:VEVENT',
        'UID:ev-charge-' + e.id + '-' + e.at + '@au.ken.evcharge',
        'DTSTAMP:' + stamp,
        'DTSTART:' + icsDate(e.at),
        'DTEND:' + icsDate(e.at + 5 * 60000),
        'SUMMARY:' + e.title,
        'DESCRIPTION:' + e.body.replace(/,/g, '\\,'),
        'BEGIN:VALARM',
        'TRIGGER:-PT0M',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + e.title,
        'END:VALARM',
        'END:VEVENT'
      );
      void i;
    });
    lines.push('END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ev-charge-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    setStatus('✅ Downloaded ev-charge-reminders.ics — open it to add the preparation + start reminders to your calendar.');
  }

  /* v3.5 combined Timeline+Wheel picker replacing hour/minute
     dropdowns. Original selects stay hidden as state so all existing
     get/set logic, presets and persistence keep working. Compact
     button (band-coloured) -> tap enlarges panel -> Done shrinks.
     No +/-1 buttons (ken). */
  /* ---------- v3.7 temperature-aware charging ----------
     Open-Meteo forecast (no API key): current outdoor temperature +
     hourly forecast, refreshed every ~20 minutes and cached in
     localStorage so offline/stale data still shows with a note.
     Location: device geolocation when allowed, otherwise the
     Settings postcode (Perth 6000 default, coarse on-device coords).
     Coordinates are rounded to ~1km and kept on this device only;
     the only network call is the Open-Meteo forecast itself. */
  var weatherData = null; // {currentC,currentAtMs,hourly,fetchedAt,sourceLabel,sourceKind,postcode}
  var weatherFetching = false;
  var weatherDeniedNote = false;
  var scheduledTempKey = null;

  function weatherPref() {
    var pref = loadJson(WEATHER_PREF_KEY, null);
    return pref && pref.source === 'postcode' ? 'postcode' : 'geo';
  }
  function setWeatherPref(source) {
    saveJson(WEATHER_PREF_KEY, { source: source });
  }
  function loadWeatherCache() {
    var cached = loadJson(WEATHER_KEY, null);
    if (cached && isFinite(cached.currentC) &&
        Array.isArray(cached.hourly)) {
      weatherData = cached;
    }
    return weatherData;
  }
  function weatherAgeMs() {
    return weatherData && isFinite(weatherData.fetchedAt)
      ? Date.now() - weatherData.fetchedAt : Infinity;
  }
  function postcodeCoords() {
    var pc = ($('weatherPostcode') && $('weatherPostcode').value || '6000')
      .trim() || '6000';
    return window.EVCalc.perthPostcodeCoords(pc) ||
      { lat: -31.9522, lon: 115.8589, label: 'Perth', postcode: pc };
  }
  function fetchWeatherAt(lat, lon, sourceKind, label, postcode) {
    var rLat = Math.round(lat * 100) / 100;
    var rLon = Math.round(lon * 100) / 100;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + rLat +
      '&longitude=' + rLon +
      '&current=temperature_2m&hourly=temperature_2m' +
      '&forecast_days=3&timezone=auto';
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('weather ' + res.status);
      return res.json();
    }).then(function (json) {
      var parsed = window.EVCalc.parseOpenMeteo(json);
      if (!parsed) throw new Error('weather parse');
      weatherData = {
        currentC: parsed.currentC, currentAtMs: parsed.currentAtMs,
        hourly: parsed.hourly, fetchedAt: Date.now(),
        sourceKind: sourceKind, sourceLabel: label,
        postcode: postcode || ''
      };
      saveJson(WEATHER_KEY, weatherData);
      renderWeather();
      render();
      var session = activeSession();
      if (session) scheduleTempAlert(session);
      return weatherData;
    });
  }
  function refreshWeather(force) {
    if (weatherFetching) return Promise.resolve(weatherData);
    if (!force && weatherAgeMs() < 20 * 60000) {
      renderWeather();
      return Promise.resolve(weatherData);
    }
    if (typeof fetch !== 'function') {
      renderWeather();
      return Promise.resolve(weatherData);
    }
    weatherFetching = true;
    var done = function () { weatherFetching = false; renderWeather(); };
    var usePostcode = function () {
      var c = postcodeCoords();
      return fetchWeatherAt(c.lat, c.lon, 'postcode', c.label, c.postcode);
    };
    var promise;
    if (weatherPref() === 'geo' && navigator.geolocation &&
        typeof navigator.geolocation.getCurrentPosition === 'function') {
      promise = new Promise(function (resolve) {
        var settled = false;
        var timer = setTimeout(function () {
          if (!settled) { settled = true; resolve(null); }
        }, 8000);
        try {
          navigator.geolocation.getCurrentPosition(function (pos) {
            if (settled) return;
            settled = true; clearTimeout(timer);
            resolve(pos && pos.coords ? pos.coords : null);
          }, function () {
            if (settled) return;
            settled = true; clearTimeout(timer);
            resolve(null); // denied/unavailable: postcode fallback
          }, { timeout: 8000, maximumAge: 30 * 60000 });
        } catch (e) {
          if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
        }
      }).then(function (coords) {
        if (coords && isFinite(coords.latitude) &&
            isFinite(coords.longitude)) {
          weatherDeniedNote = false;
          return fetchWeatherAt(coords.latitude, coords.longitude,
            'geo', '', '');
        }
        weatherDeniedNote = true;
        return usePostcode();
      });
    } else {
      promise = usePostcode();
    }
    return promise.then(done, done);
  }
  function tempAdviceKey(tempC) {
    var advice = window.EVCalc.tempAdvice(tempC);
    return advice === 'ideal' ? 'tempIdeal'
      : advice === 'ok' ? 'tempOk'
      : advice === 'caution' ? 'tempCaution'
      : advice === 'avoid' ? 'tempAvoid' : 'tempCold';
  }
  function weatherHtml() {
    if (!weatherData || !isFinite(weatherData.currentC)) {
      return '<p class="hint">' + t('tempUnavailable') + '</p>';
    }
    var tempC = weatherData.currentC;
    var band = window.EVCalc.tempBand(tempC);
    var cool = window.EVCalc.tonightCooldown(
      weatherData.hourly, Date.now(), tempC, 30);
    var coolText = !cool ? t('tempNoCooldown')
      : cool.alreadyCool ? t('tempAlreadyCool')
      : t('tempCoolTonight', { time: fmtTime(cool.atMs),
          temp: cool.tempC.toFixed(1),
          start: fmtTime(cool.suggestedStartMs) });
    var source = weatherData.sourceKind === 'geo'
      ? t('tempSourceGeo')
      : t('tempSourcePostcode', {
          postcode: weatherData.postcode || '6000',
          label: weatherData.sourceLabel || 'Perth' });
    var stale = weatherAgeMs() > 45 * 60000 ? t('tempStale') : '';
    return '<div class="temp-now"><span class="temp-chip temp-' + band +
      '">' + tempC.toFixed(1) + '°C</span>' +
      '<span class="temp-advice">' + t(tempAdviceKey(tempC)) +
      '</span></div>' +
      '<div class="temp-detail">' + coolText + '<br>' +
      t('tempGuidance') + '<br>' +
      t('tempUpdated', { time: fmtClock(weatherData.fetchedAt),
        source: source, stale: stale }) +
      (weatherDeniedNote
        ? '<br>' + t('tempDenied', {
            postcode: ($('weatherPostcode') || {}).value || '6000' })
        : '') +
      '</div>';
  }
  function renderWeather() {
    var html = weatherHtml();
    if ($('tempCalc')) $('tempCalc').innerHTML = html;
    if ($('tempCharge')) $('tempCharge').innerHTML = html;
    var status = $('weatherStatus');
    if (status) {
      status.textContent = weatherData && isFinite(weatherData.currentC)
        ? t('tempNow', { temp: weatherData.currentC.toFixed(1) }) +
          ' · ' + t('tempUpdated', {
            time: fmtClock(weatherData.fetchedAt),
            source: weatherData.sourceKind === 'geo'
              ? t('tempSourceGeo')
              : t('tempSourcePostcode', {
                  postcode: weatherData.postcode || '6000',
                  label: weatherData.sourceLabel || 'Perth' }),
            stale: weatherAgeMs() > 45 * 60000 ? t('tempStale') : '' })
        : t('tempUnavailable');
    }
  }
  /* >35°C while charging push (id 1007): immediate when it is already
     hot and charging, otherwise scheduled at the first forecast hour
     above 35°C inside the predicted session window so it can fire
     with the app closed. Suspended while paused/reviewing; reset on
     resume and on weather refresh. Best-effort. */
  async function cancelTempAlert() {
    scheduledTempKey = null;
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [{ id: TEMP_NOTIF_ID }] });
    } catch (err) { /* non-fatal */ }
  }
  async function scheduleTempAlert(session) {
    if (!session || sessionIsPaused(session) ||
        finishFrozenMs(session) !== null || !weatherData) {
      await cancelTempAlert();
      return;
    }
    var nowMs = Date.now();
    var finishMs = sessionPredictedFinishMs(session, nowMs);
    var atMs = null, tempC = null;
    if (nowMs >= session.startMs && weatherData.currentC > 35) {
      atMs = nowMs + 1000;
      tempC = weatherData.currentC;
    } else {
      var hot = (weatherData.hourly || []).filter(function (h) {
        return h.tempC > 35 && h.atMs > nowMs &&
          h.atMs >= session.startMs &&
          (!isFinite(finishMs) || h.atMs <= finishMs);
      })[0];
      if (hot) { atMs = hot.atMs; tempC = hot.tempC; }
    }
    if (!atMs) { await cancelTempAlert(); return; }
    var key = session.startMs + '|' + Math.round(atMs / 60000);
    if (key === scheduledTempKey) return;
    scheduledTempKey = key;
    var ln = nativeNotifications();
    if (!ln) return;
    try {
      await ln.cancel({ notifications: [{ id: TEMP_NOTIF_ID }] });
      var perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== 'granted') {
        scheduledTempKey = null;
        return;
      }
      await ensureReminderChannel(ln);
      await ln.schedule({
        notifications: [{
          id: TEMP_NOTIF_ID,
          title: t('tempAlertTitle'),
          body: t('tempAlertBody', { temp: tempC.toFixed(1) }),
          channelId: 'ev-charge-reminders',
          schedule: { at: new Date(atMs), allowWhileIdle: true }
        }]
      });
    } catch (err) { scheduledTempKey = null; }
  }

  var combinedPickers = [];
  function pickerPlanIdFor(hourId) {
    if (/^(cTime|ct1|ct2|review)/.test(hourId)) {
      return ($('cPlanId') && $('cPlanId').value) || 'ev';
    }
    if (/^edit/.test(hourId)) {
      return ($('editPlanId') && $('editPlanId').value) || 'ev';
    }
    return ($('planId') && $('planId').value) || 'ev';
  }
  function bandAtMinutes(plan, mins) {
    var h = mins / 60;
    for (var i = 0; i < plan.segments.length; i++) {
      var seg = plan.segments[i];
      if (h >= seg.from && h < seg.to) return seg;
    }
    return plan.segments[plan.segments.length - 1];
  }
  function syncCombinedPickers() {
    combinedPickers.forEach(function (pk) { pk.sync(false); });
  }
  function initCombinedPickers() {
    var hourSelects = Array.prototype.slice.call(
      document.querySelectorAll('select[id$="Hour"]'));
    hourSelects.forEach(function (hourEl) {
      var minuteId = hourEl.id.replace(/Hour$/, 'Minute');
      var minuteEl = $(minuteId);
      if (!minuteEl) return;
      populateSelects(hourEl.id, minuteId);
      if (!hourEl.value) hourEl.value = '23';
      if (!minuteEl.value) minuteEl.value = '05';
      // Hide hour/minute labels+colon, keep date visible.
      [hourEl, minuteEl].forEach(function (el) {
        el.classList.add('time-select-hidden');
        var lab = el.closest ? el.closest('label') : null;
        if (lab) lab.classList.add('time-select-hidden');
      });
      var row = hourEl.closest ? (hourEl.closest('.timepicker-row') ||
        hourEl.closest('.timer-times-row') ||
        hourEl.closest('.timer-range-row') ||
        hourEl.closest('.timer-default')) : null;
      if (row) {
        Array.prototype.forEach.call(
          row.querySelectorAll('.timepicker-colon'), function (c) {
            c.classList.add('time-select-hidden');
          });
      }
      /* v3.8: the Calibration page entry time has no tariff
         meaning, so its picker is wheel-only (no timeline /
         tariff / temperature bar, scale, legend or band label,
         and no tariff-coloured compact button). Every other
         picker keeps the combined Timeline+Wheel panel. */
      var wheelOnly = hourEl.id === 'calHour';
      var wrap = document.createElement('div');
      wrap.className = 'combined-picker' + (wheelOnly ? ' wheel-only' : '');
      wrap.setAttribute('data-picker-for', hourEl.id);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-compact';
      btn.setAttribute('aria-label', (hourEl.getAttribute('aria-label') || 'Choose time') + ', 24-hour');
      var panel = document.createElement('div');
      panel.className = 'picker-panel';
      panel.hidden = true;
      panel.innerHTML =
        '<div class="picker-big"></div>' +
        (wheelOnly ? '' :
          '<div class="picker-band"></div>' +
          '<div class="picker-timeline"></div>' +
          '<div class="picker-temp-strip" hidden></div>' +
          '<div class="picker-scale"><span>00</span><span>06</span>' +
          '<span>12</span><span>18</span><span>24</span></div>' +
          '<div class="picker-legend"></div>') +
        '<div class="picker-wheels">' +
        '<div class="picker-wheel picker-hours"></div>' +
        '<div class="picker-colon">:</div>' +
        '<div class="picker-wheel picker-mins"></div></div>' +
        '<button type="button" class="picker-done primary"></button>';
      wrap.appendChild(btn);
      wrap.appendChild(panel);
      // Insert immediately after this picker's minute select, inside
      // the row, so start/end pickers stay in DOM order. (Inserting
      // after the whole row reversed start/end visually: the end
      // picker landed before the start picker — ken, 2026-12-20.)
      var anchor = minuteEl.closest ? (minuteEl.closest('label') || minuteEl)
        : minuteEl;
      if (anchor.parentNode) {
        anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
      }
      var big = panel.querySelector('.picker-big');
      var bandEl = panel.querySelector('.picker-band');
      var timeline = panel.querySelector('.picker-timeline');
      var tempStripEl = panel.querySelector('.picker-temp-strip');
      var legend = panel.querySelector('.picker-legend');
      var wheelH = panel.querySelector('.picker-hours');
      var wheelM = panel.querySelector('.picker-mins');
      var doneBtn = panel.querySelector('.picker-done');
      function buildWheel(el, n) {
        var html = '<div style="height:54px"></div>';
        for (var i = 0; i < n; i++) {
          html += '<div class="picker-num">' + pad(i) + '</div>';
        }
        html += '<div style="height:54px"></div>';
        el.innerHTML = html;
      }
      buildWheel(wheelH, 24);
      buildWheel(wheelM, 60);
      var syncing = false;
      function mins() {
        return (Number(hourEl.value) || 0) * 60 +
          (Number(minuteEl.value) || 0);
      }
      function setMins(v, scrollWheel) {
        v = Math.min(1439, Math.max(0, Math.round(v)));
        hourEl.value = pad(Math.floor(v / 60));
        minuteEl.value = pad(v % 60);
        sync(scrollWheel);
        hourEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      function pickerDayStartMs() {
        // Date beside this picker when there is one; timer/settings
        // pickers use today. Temperature colours follow that day.
        var dateIds = {
          timeHour: 'timeDate', finishHour: 'finishDate',
          cTimeHour: 'cTimeDate', reviewEndHour: 'reviewEndDate',
          editStartHour: 'editStartDate', editEndHour: 'editEndDate',
          calHour: 'calDate'
        };
        var dateEl = dateIds[hourEl.id] ? $(dateIds[hourEl.id]) : null;
        if (dateEl && dateEl.value) {
          var parts = dateEl.value.split('-');
          var d = new Date(Number(parts[0]), Number(parts[1]) - 1,
            Number(parts[2]));
          if (isFinite(d.getTime())) return d.getTime();
        }
        var today = new Date();
        today.setHours(0, 0, 0, 0);
        return today.getTime();
      }
      function sync(scrollWheel) {
        var v = mins();
        var plan = window.EVCalc.planFor(pickerPlanIdFor(hourEl.id),
          customRateCents()) || window.EVCalc.PLANS.ev;
        var seg = bandAtMinutes(plan, v);
        var mode = barColourMode();
        var hourly = weatherHourly();
        var dayStart = pickerDayStartMs();
        var selTemp = hourly.length
          ? window.EVCalc.tempAtMs(hourly, dayStart + v * 60000) : null;
        var hasTemp = selTemp !== null;
        if (mode === 'temperature' && !hasTemp) mode = 'synergy';
        var colour = wheelOnly ? ''
          : mode === 'temperature'
          ? tempColour(selTemp) : bandColour(seg.rateCents);
        var text = pad(Math.floor(v / 60)) + ':' + pad(v % 60);
        btn.textContent = text;
        btn.style.color = colour;
        btn.disabled = hourEl.disabled;
        big.textContent = text;
        big.style.color = colour;
        if (wheelOnly) {
          // No band/tariff label on the Calibration picker.
        } else if (mode === 'temperature') {
          bandEl.textContent = selTemp.toFixed(1) + '°C · ' +
            t(tempAdviceKey(selTemp));
        } else if (mode === 'hybrid' && hasTemp) {
          bandEl.textContent = seg.label + ' · ' +
            seg.rateCents.toFixed(2) + '¢/kWh · ' +
            selTemp.toFixed(1) + '°C';
        } else {
          bandEl.textContent = seg.label + ' · ' +
            seg.rateCents.toFixed(2) + '¢/kWh';
        }
        if (bandEl) bandEl.style.color = colour;
        doneBtn.textContent = t('done');
        if (panel.hidden) {
          // v3.7 rev02 lag fix: a closed picker's panel (timeline,
          // legend, wheels) is rebuilt on open (sync(true) there),
          // so renders only update the compact button while closed
          // instead of rebuilding every picker on every render.
          return;
        }
        if (!wheelOnly) {
        // Main timeline: tariff bands, or hourly temperature in
        // temperature mode. Hybrid keeps tariff here + temp strip.
        if (mode === 'temperature') {
          var hourSegs = '';
          for (var hh = 0; hh < 24; hh++) {
            var hTemp = window.EVCalc.tempAtMs(hourly,
              dayStart + (hh * 60 + 30) * 60000);
            hourSegs += '<div style="flex:1;background:' +
              (hTemp === null ? '#8a8f98' : tempColour(hTemp)) +
              '" title="' + pad(hh) + ':00' +
              (hTemp === null ? '' : ' · ' + hTemp.toFixed(1) + '°C') +
              '"></div>';
          }
          timeline.innerHTML = hourSegs +
            '<div class="picker-handle" style="left:' +
            (v / 1440 * 100) + '%"></div>';
        } else {
          timeline.innerHTML = plan.segments.map(function (sg) {
            return '<div style="flex:' + (sg.to - sg.from) +
              ';background:' + bandColour(sg.rateCents) + '"></div>';
          }).join('') + '<div class="picker-handle" style="left:' +
            (v / 1440 * 100) + '%"></div>';
        }
        if (mode === 'hybrid' && hasTemp) {
          var strip = '';
          for (var sh = 0; sh < 24; sh++) {
            var sTemp = window.EVCalc.tempAtMs(hourly,
              dayStart + (sh * 60 + 30) * 60000);
            strip += '<div style="flex:1;background:' +
              (sTemp === null ? '#8a8f98' : tempColour(sTemp)) +
              '" title="' + pad(sh) + ':00' +
              (sTemp === null ? '' : ' · ' + sTemp.toFixed(1) + '°C') +
              '"></div>';
          }
          tempStripEl.innerHTML = strip;
          tempStripEl.hidden = false;
        } else {
          tempStripEl.innerHTML = '';
          tempStripEl.hidden = true;
        }
        var seen = {};
        var legendHtml = mode === 'temperature' ? ''
          : plan.segments.filter(function (sg) {
              if (seen[sg.bandId]) return false;
              seen[sg.bandId] = true; return true;
            }).map(function (sg) {
              return '<div><span class="tb-swatch" style="background:' +
                bandColour(sg.rateCents) + '"></span>' + sg.label + ' · ' +
                sg.rateCents.toFixed(2) + '¢/kWh</div>';
            }).join('');
        if (mode !== 'synergy' && hasTemp) {
          legendHtml +=
            '<div><span class="tb-swatch" style="background:#1b9e57"></span>' +
            t('legendTempGreen') + '</div>' +
            '<div><span class="tb-swatch" style="background:#e0a800"></span>' +
            t('legendTempAmber') + '</div>' +
            '<div><span class="tb-swatch" style="background:#d93a2b"></span>' +
            t('legendTempRed') + '</div>';
        }
        legend.innerHTML = legendHtml;
        } // end !wheelOnly timeline/legend
        if (scrollWheel) {
          syncing = true;
          wheelH.scrollTop = Math.floor(v / 60) * 36;
          wheelM.scrollTop = (v % 60) * 36;
          setTimeout(function () { syncing = false; }, 90);
        }
        [[wheelH, Math.floor(v / 60)], [wheelM, v % 60]]
          .forEach(function (pair) {
            Array.prototype.forEach.call(pair[0].children,
              function (c, i) {
                if (c.className === 'picker-num') {
                  c.classList.toggle('selected', i - 1 === pair[1]);
                }
              });
          });
      }
      function setPickerOpen(open) {
        panel.hidden = !open;
        wrap.classList.toggle('open', open);
        // v3.7 rev02: in the compact four-field timer row the
        // opened picker's slot expands to the full row width.
        var slot = wrap.closest ? wrap.closest('.timer-time-slot') : null;
        if (slot) slot.classList.toggle('picker-open', open);
        if (open && slot) {
          // One enlarged picker at a time in the timer row.
          var timesRow = slot.closest
            ? slot.closest('.timer-times-row') : null;
          if (timesRow) {
            timesRow.querySelectorAll('.combined-picker.open')
              .forEach(function (other) {
                if (other === wrap) return;
                other.classList.remove('open');
                var otherPanel = other.querySelector('.picker-panel');
                if (otherPanel) otherPanel.hidden = true;
                var otherSlot = other.closest
                  ? other.closest('.timer-time-slot') : null;
                if (otherSlot) otherSlot.classList.remove('picker-open');
              });
          }
        }
      }
      btn.addEventListener('click', function () {
        setPickerOpen(panel.hidden);
        if (!panel.hidden) sync(true);
      });
      doneBtn.addEventListener('click', function () {
        setPickerOpen(false);
        sync(false);
      });
      function wheelChanged() {
        if (syncing) return;
        var h = Math.min(23, Math.max(0,
          Math.round(wheelH.scrollTop / 36)));
        var m = Math.min(59, Math.max(0,
          Math.round(wheelM.scrollTop / 36)));
        if (h * 60 + m !== mins()) setMins(h * 60 + m, false);
        else sync(false);
      }
      wheelH.addEventListener('scroll', wheelChanged);
      wheelM.addEventListener('scroll', wheelChanged);
      function pickTimeline(e) {
        var r = timeline.getBoundingClientRect();
        if (!r.width) return;
        setMins((e.clientX - r.left) / r.width * 1440, true);
      }
      if (timeline) timeline.addEventListener('pointerdown', function (e) {
        pickTimeline(e);
        if (timeline.setPointerCapture) {
          try { timeline.setPointerCapture(e.pointerId); } catch (err) {}
        }
        var mv = function (ev) { pickTimeline(ev); };
        timeline.addEventListener('pointermove', mv);
        timeline.addEventListener('pointerup', function () {
          timeline.removeEventListener('pointermove', mv);
        }, { once: true });
      });
      hourEl.addEventListener('change', function () { sync(true); });
      minuteEl.addEventListener('change', function () { sync(true); });
      var pk = { sync: sync, hourId: hourEl.id, wheelOnly: wheelOnly };
      combinedPickers.push(pk);
      sync(true);
    });
  }
  function syncSliderSteppers() {
    document.querySelectorAll('[data-slider-step]').forEach(function (btn) {
      var parts = btn.getAttribute('data-slider-step').split(':');
      var input = $(parts[0]);
      var range = $(parts[0] + 'Range');
      var locked = !!(input && input.disabled);
      btn.disabled = locked;
      if (range) range.disabled = locked;
    });
    [['cInitialPct','cInitialPctRange'],['cTargetPct','cTargetPctRange']]
      .forEach(function (ids) {
        if ($(ids[0]) && $(ids[1])) {
          var v = Number($(ids[0]).value);
          if (isFinite(v)) {
            $(ids[1]).value = Math.min(100, Math.max(0, Math.round(v)));
          }
        }
      });
  }

  /* ---------- v3.7 rev02 collapsible sections ----------
     Result and Charging timeline have SEPARATE controls, and the
     Car timers section collapses too — each independent per page
     (Calc/Charge) and remembered in localStorage. Default is
     expanded (previous behaviour) when nothing is stored. The
     collapsed Car timers section keeps a one-line summary of the
     enabled timers/windows/behaviour (updateTimerSummaries). */
  var COLLAPSE_SECTIONS = {
    calcResult: { toggle: 'calcResultToggle', body: 'calcResultBody' },
    calcTimeline: { toggle: 'calcTimelineToggle', body: 'calcTimelineBody' },
    calcTimers: { toggle: 'calcTimersToggle', body: 'calcTimersBody',
      summary: 'calcTimerSummary' },
    chargeResult: { toggle: 'chargeResultToggle', body: 'chargeResultBody' },
    chargeTimeline: { toggle: 'chargeTimelineToggle',
      body: 'chargeTimelineBody' },
    chargeTimers: { toggle: 'chargeTimersToggle', body: 'chargeTimersBody',
      summary: 'chargeTimerSummary' }
  };
  function loadCollapseState() {
    var saved = loadJson(COLLAPSE_KEY, {});
    return (saved && typeof saved === 'object' && !Array.isArray(saved))
      ? saved : {};
  }
  function applyCollapseState(state) {
    Object.keys(COLLAPSE_SECTIONS).forEach(function (key) {
      var sec = COLLAPSE_SECTIONS[key];
      var collapsed = !!state[key];
      var toggle = $(sec.toggle), body = $(sec.body);
      if (body) body.hidden = collapsed;
      if (toggle) {
        toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        var chevron = toggle.querySelector('.collapse-chevron');
        if (chevron) chevron.textContent = collapsed ? '▸' : '▾';
      }
      if (sec.summary && $(sec.summary)) {
        $(sec.summary).hidden = !collapsed;
      }
    });
    updateTimerSummaries();
  }
  function initCollapseSections() {
    var state = loadCollapseState();
    applyCollapseState(state);
    Object.keys(COLLAPSE_SECTIONS).forEach(function (key) {
      var toggle = $(COLLAPSE_SECTIONS[key].toggle);
      if (!toggle) return;
      toggle.addEventListener('click', function () {
        var current = loadCollapseState();
        current[key] = !current[key];
        saveJson(COLLAPSE_KEY, current);
        applyCollapseState(current);
      });
    });
  }

  /* ---------- Wiring ---------- */

  loadSettings();
  applyRotation(); // v3.9: apply saved rotation on app start
  loadChargeValues();
  syncProviderUI();
  initCombinedPickers();
  initCollapseSections();
  syncVoltageUI('voltsSelect', 'volts');
  $('carModel').addEventListener('change', function () {
    applyCarModel(); // then the FIELDS render below saves it
    renderCharge();
  });
  $('rotationMode').addEventListener('change', function () {
    saveSettings();
    applyRotation();
  });
  ['initialOdometerKm', 'initialOdometerDate'].forEach(function (id) {
    ['input', 'change'].forEach(function (ev) {
      $(id).addEventListener(ev, function () {
        saveSettings();
        renderHistory();
      });
    });
  });
  $('providerId').addEventListener('change', function () {
    syncProviderUI(); // locks/unlocks plan selects, header follows
    renderCharge();
  });
  ['input', 'change'].forEach(function (ev) {
    $('customRateCents').addEventListener(ev, function () {
      updateHeader();
      renderCharge();
      syncCombinedPickers();
    });
  });
  FIELDS.concat(['timeDate', 'timeHour', 'timeMinute', 'finishDate', 'finishHour', 'finishMinute']).forEach(function (f) {
    $(f).addEventListener('input', render);
    $(f).addEventListener('change', render);
  });
  [['initialPctRange', 'initialPct', 'calc'],
   ['targetPctRange', 'targetPct', 'calc'],
   ['cInitialPctRange', 'cInitialPct', 'charge'],
   ['cTargetPctRange', 'cTargetPct', 'charge']]
    .forEach(function (ids) {
      $(ids[0]).addEventListener('input', function () {
        // Immediate: number input + % label. Heavy recalc/render
        // is debounced during the drag (scheduleSliderRender).
        $(ids[1]).value = $(ids[0]).value;
        syncPctValueLabel(ids[1]);
        scheduleSliderRender(ids[2]);
      });
      $(ids[0]).addEventListener('change', function () {
        // Drag released: render the final value immediately.
        $(ids[1]).value = $(ids[0]).value;
        syncPctValueLabel(ids[1]);
        flushSliderRender(ids[2]);
      });
    });
  document.querySelectorAll('[data-slider-step]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var parts = btn.getAttribute('data-slider-step').split(':');
      var input = $(parts[0]);
      if (!input || input.disabled) return;
      var v = Number(input.value);
      if (!isFinite(v)) v = 0;
      v = Math.min(100, Math.max(0, Math.round(v) + Number(parts[1])));
      input.value = v;
      flushSliderRender(parts[0].charAt(0) === 'c' ? 'charge' : 'calc');
    });
  });
  document.querySelectorAll('input[name="mode"]').forEach(function (el) {
    el.addEventListener('change', function () {
      if (currentMode() === 'window' &&
          !(getFinishMs() > getTimeMs())) {
        setFinishMs(getTimeMs() + 8 * 3600000);
      }
      render();
    });
  });
  document.querySelectorAll('[data-target]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $('targetPct').value = btn.getAttribute('data-target');
      render();
    });
  });
  document.querySelectorAll('[data-amps]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $('amps').value = btn.getAttribute('data-amps');
      render();
    });
  });
  document.querySelectorAll('[data-preset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mode = btn.getAttribute('data-preset-mode');
      var preset = btn.getAttribute('data-preset');
      if (currentMode() === 'window') {
        // v3.4 rev02: presets must NOT switch out of Start + Finish.
        // Start presets set only the start; finish presets set only
        // the finish (next occurrence of that time after the start,
        // so an overnight finish lands the next morning).
        if (mode === 'finish') {
          var fparts = preset.split(':');
          var anchor = isFinite(getTimeMs()) ? getTimeMs() : Date.now();
          setFinishMs(window.EVCalc.nextOccurrence(
            Number(fparts[0]), Number(fparts[1]), anchor));
        } else if (preset === 'now') {
          setTimeMs(Date.now());
        } else {
          var sparts = preset.split(':');
          setTimeMs(window.EVCalc.nextOccurrence(
            Number(sparts[0]), Number(sparts[1]), Date.now()));
        }
        render();
        return;
      }
      document.querySelector('input[name="mode"][value="' + mode + '"]').checked = true;
      if (preset === 'now') {
        setTimeMs(Date.now());
      } else {
        var parts = preset.split(':');
        setTimeMs(window.EVCalc.nextOccurrence(
          Number(parts[0]), Number(parts[1]), Date.now()));
      }
      render();
    });
  });
  $('chargeBtn').addEventListener('click', toggleCharge);
  $('chargePauseBtn').addEventListener('click', togglePause);
  $('useLocationBtn').addEventListener('click', function () {
    setWeatherPref('geo');
    weatherDeniedNote = false;
    refreshWeather(true);
  });
  $('refreshWeatherBtn').addEventListener('click', function () {
    refreshWeather(true);
  });
  $('weatherPostcode').addEventListener('change', function () {
    setWeatherPref('postcode');
    saveSettings();
    refreshWeather(true);
  });
  $('barColourMode').addEventListener('change', function () {
    saveSettings();
    render();
    syncCombinedPickers();
  });
  $('cloneToChargeBtn').addEventListener('click', cloneToCharge);
  wireVoltage('voltsSelect', 'volts', render);
  wireVoltage('cVoltsSelect', 'cVolts', renderCharge);
  ['cInitialPct', 'cTargetPct', 'cAmps', 'cVolts', 'cPlanId', 'cPrepMinutes',
   'cTimeDate', 'cTimeHour', 'cTimeMinute',
   'ct1StartHour', 'ct1StartMinute', 'ct1EndHour', 'ct1EndMinute',
   'ct2StartHour', 'ct2StartMinute', 'ct2EndHour', 'ct2EndMinute'].forEach(function (f) {
    $(f).addEventListener('input', renderCharge);
    $(f).addEventListener('change', renderCharge);
  });
  document.querySelectorAll('input[name="cmode"]').forEach(function (el) {
    el.addEventListener('change', renderCharge);
  });
  ['carTimer1Enabled', 'carTimer2Enabled'].forEach(function (id) {
    $(id).addEventListener('change', renderCharge);
  });
  document.querySelectorAll(
    'input[name="chargeTimer1Behaviour"], input[name="chargeTimer2Behaviour"]')
    .forEach(function (el) {
      el.addEventListener('change', renderCharge);
    });
  ['calcTimer1Enabled', 'calcTimer2Enabled',
   'calcT1StartHour', 'calcT1StartMinute', 'calcT1EndHour', 'calcT1EndMinute',
   'calcT2StartHour', 'calcT2StartMinute', 'calcT2EndHour', 'calcT2EndMinute'
  ].forEach(function (f) {
    $(f).addEventListener('input', render);
    $(f).addEventListener('change', render);
  });
  document.querySelectorAll(
    'input[name="calcTimer1Behaviour"], input[name="calcTimer2Behaviour"]')
    .forEach(function (el) {
      el.addEventListener('change', render);
    });
  document.querySelectorAll('[data-ctarget]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $('cTargetPct').value = btn.getAttribute('data-ctarget');
      renderCharge();
    });
  });
  document.querySelectorAll('[data-camps]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $('cAmps').value = btn.getAttribute('data-camps');
      renderCharge();
    });
  });
  document.querySelectorAll('[data-cpreset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mode = btn.getAttribute('data-cpreset-mode');
      var preset = btn.getAttribute('data-cpreset');
      document.querySelector('input[name="cmode"][value="' + mode + '"]').checked = true;
      if (preset === 'now') {
        setPickerMs('cTimeDate', 'cTimeHour', 'cTimeMinute', Date.now());
      } else {
        var parts = preset.split(':');
        setPickerMs('cTimeDate', 'cTimeHour', 'cTimeMinute',
          window.EVCalc.nextOccurrence(Number(parts[0]), Number(parts[1]), Date.now()));
      }
      renderCharge();
    });
  });
  ['t1StartHour','t1StartMinute','t1EndHour','t1EndMinute',
   't2StartHour','t2StartMinute','t2EndHour','t2EndMinute'].forEach(function (f) {
    $(f).addEventListener('change', function () {
      saveSettings();
      // Settings is the preset: changing it re-seeds that timer's
      // Charge-page range (the other timer's session edit is kept).
      applyTimerDefaultToCharge(f.indexOf('t1') === 0 ? 'timer1' : 'timer2');
      renderCharge();
    });
  });
  ['reviewEndDate', 'reviewEndHour', 'reviewEndMinute',
   'reviewFinalPct', 'reviewChargerKwh', 'reviewRangeLeftKm',
   'reviewOdometerKm', 'reviewEcoMode'].forEach(function (f) {
    $(f).addEventListener('input', renderFinishReview);
    $(f).addEventListener('change', renderFinishReview);
  });
  $('reviewSaveBtn').addEventListener('click', saveFinishReview);
  $('reviewBackBtn').addEventListener('click', closeFinishReview);
  ['editStartDate', 'editStartHour', 'editStartMinute', 'editEndDate',
   'editEndHour', 'editEndMinute', 'editAmps', 'editVolts',
   'editInitialPct', 'editFinalPct', 'editChargerKwh', 'editRangeLeftKm',
   'editOdometerKm', 'editPlanId', 'editEcoMode']
    .forEach(function (f) {
      $(f).addEventListener('input', renderHistoryEdit);
      $(f).addEventListener('change', renderHistoryEdit);
    });
  $('historyEditSaveBtn').addEventListener('click', saveHistoryEdit);
  $('historyEditCancelBtn').addEventListener('click', function () {
    closeHistoryEdit();
    $('historyStatus').textContent = 'Edit cancelled — record unchanged.';
  });
  $('chargeCancelBtn').addEventListener('click', cancelCharge);
  $('milestoneBtn').addEventListener('click', tapMilestone);
  $('milestonePct').addEventListener('input', function () {
    milestoneInputEdited = true;
  });
  $('milestoneUndoBtn').addEventListener('click', undoMilestone);
  function clearPendingIfDone(pending) {
    var effDone = pending.appliedEfficiency;
    var sohDone = !(pending.sohEstimatePct != null && isFinite(pending.sohEstimatePct)) || pending.appliedSoh;
    if (effDone && sohDone) {
      try { localStorage.removeItem(CALIBRATION_KEY); } catch (e) { /* non-fatal */ }
    } else {
      saveJson(CALIBRATION_KEY, pending);
    }
  }
  $('applyEfficiencyBtn').addEventListener('click', function () {
    var pending = loadJson(CALIBRATION_KEY, null);
    if (!pending || !isFinite(pending.efficiencyPct) ||
        !calSanity(pending.efficiencyPct, pending.sohEstimatePct)
          .efficiencyOk) return;
    var applied = Math.min(100, Math.max(70,
      Math.round(pending.efficiencyPct)));
    $('efficiencyPct').value = applied;
    pending.appliedEfficiency = true;
    clearPendingIfDone(pending);
    render();
    renderPendingCalibration();
    $('chargeStatus').textContent =
      '✅ Charging efficiency updated to ' + applied + '% (calibrated).';
  });
  $('applySohBtn').addEventListener('click', function () {
    var pending = loadJson(CALIBRATION_KEY, null);
    if (!pending || !(pending.sohEstimatePct != null && isFinite(pending.sohEstimatePct)) ||
        !calSanity(pending.efficiencyPct, pending.sohEstimatePct)
          .sohOk) return;
    var applied = Math.min(100, Math.max(50,
      Math.round(pending.sohEstimatePct * 2) / 2));
    $('sohPct').value = applied;
    pending.appliedSoh = true;
    clearPendingIfDone(pending);
    render();
    renderPendingCalibration();
    $('chargeStatus').textContent =
      '✅ Battery SoH updated to ' + applied + '% (calibrated).';
  });
  $('tabCalculator').addEventListener('click', function () { showPage('calculator'); });
  $('tabCharge').addEventListener('click', function () { showPage('charge'); });
  $('tabHistory').addEventListener('click', function () { showPage('history'); });
  $('tabCalibration').addEventListener('click', function () { showPage('calibration'); });
  $('tabSettings').addEventListener('click', function () { showPage('settings'); });
  $('language').addEventListener('change', function () {
    applyLanguage(); render(); renderHistory(); renderCalibration(); renderCharge();
    updateCalEffWarning();
    renderWeather();
    updateChargeButton();
    if (!editingCalId) {
      $('calFormTitle').textContent = t('addEntry');
      $('calSaveBtn').textContent = t('addEntry');
    } else {
      $('calFormTitle').textContent = t('editEntry');
      $('calSaveBtn').textContent = t('saveChanges');
    }
  });
  var lastConsumptionUnit = consumptionUnit();
  $('consumptionUnit').addEventListener('change', function () {
    var v = Number($('consumption').value);
    if (v > 0 && consumptionUnit() !== lastConsumptionUnit) {
      $('consumption').value = Math.round((100 / v) * 100) / 100;
    }
    lastConsumptionUnit = consumptionUnit();
    updateConsumptionLabel();
    render();
  });
  // v3.9: manual edit of cal date/time stops the live update.
  // (The wheel picker dispatches 'change' on calHour when scrolled.)
  ['calDate', 'calHour', 'calMinute'].forEach(function (id) {
    ['input', 'change'].forEach(function (ev) {
      $(id).addEventListener(ev, function () { calTimeEdited = true; });
    });
  });
  ['calPct', 'calStartPct', 'calChargerKwh'].forEach(function (id) {
    ['input', 'change'].forEach(function (ev) {
      $(id).addEventListener(ev, updateCalEffWarning);
    });
  });
  setInterval(tickCalLiveTime, 1000);
  $('calSaveBtn').addEventListener('click', saveCalEntry);
  $('calCancelEditBtn').addEventListener('click', function () {
    resetCalForm();
    $('calStatus').textContent = 'Edit cancelled — entry unchanged.';
  });
  $('exportCalCsvBtn').addEventListener('click', exportCalibrationCsv);
  $('importCalCsvBtn').addEventListener('click', function () {
    $('importCalCsvFile').click();
  });
  $('importCalCsvFile').addEventListener('change', function () {
    var file = this.files && this.files[0];
    this.value = '';
    importCalibrationCsvFile(file);
  });
  $('exportCsvBtn').addEventListener('click', exportHistoryCsv);
  $('importCsvBtn').addEventListener('click', function () {
    $('importCsvFile').click();
  });
  $('importCsvFile').addEventListener('change', function () {
    var file = this.files && this.files[0];
    this.value = '';
    importHistoryCsvFile(file);
  });
  $('clearHistoryBtn').addEventListener('click', function () {
    if (!historyRecords().length) return;
    if (!window.confirm('Delete all charging history records?')) return;
    saveJson(HISTORY_KEY, []);
    renderHistory();
    $('historyStatus').textContent = 'All history cleared.';
  });
  $('finishAlarmToggle').addEventListener('change', function () {
    var enabled = !!this.checked;
    try {
      localStorage.setItem(FINISH_ALARM_KEY, enabled ? '1' : '0');
    } catch (e) { /* non-fatal */ }
    var session = activeSession();
    if (session) {
      session.finishAlarmEnabled = enabled;
      saveJson(SESSION_KEY, session);
      if (enabled) scheduleFinishAlarm(session);
      else cancelFinishAlarm();
    }
    renderAlarmStatus();
  });
  $('remindBtn').addEventListener('click', scheduleReminders);
  $('cancelBtn').addEventListener('click', cancelReminders);
  $('icsBtn').addEventListener('click', downloadIcs);

  $('buildStamp').textContent = 'EV Calc · Build ' +
    window.EVCalc.buildStamp(new Date(2026, 11, 21).getTime(), 3, 9, 0);
  resetCalForm();
  applyLanguage();
  loadWeatherCache();
  renderWeather();
  render();
  renderCalibration();
  updateChargeButton();
  renderHistory();
  /* v3.6 upgrade / reopen: an active session gets its finish alarm
     (re)set under the single Charge id — this also cancels any legacy
     pre-v3.6 finish id so it cannot double-alert — and its automatic
     calibration reminder refreshed if still ahead. With no session,
     a stale pre-v3.6 Calc finish reminder is cancelled (Calc no
     longer has a finish reminder); preparation/start are untouched. */
  var bootSession = activeSession();
  if (bootSession && finishFrozenMs(bootSession) !== null) {
    // Reopened mid finish-review: timer stays frozen at the Finish
    // tap and the review reopens where ken left it.
    finishReviewOpen = true;
    setPickerMs('reviewEndDate', 'reviewEndHour', 'reviewEndMinute',
      finishFrozenMs(bootSession));
    var bootPredicted = predictedPctNow(bootSession,
      finishFrozenMs(bootSession));
    var bootTarget = isFinite(bootSession.targetPct)
      ? Number(bootSession.targetPct) : bootPredicted;
    $('reviewFinalPct').value = window.EVCalc.roundPct(
      Math.min(100, Math.max(lastLoggedPoint(bootSession).pct,
        bootPredicted >= bootTarget ? bootTarget : bootPredicted)));
    var bootLcd = lastLcdReading(bootSession);
    $('reviewChargerKwh').value = bootLcd === null ? '' : bootLcd;
    $('reviewRangeLeftKm').value = '';
    $('reviewOdometerKm').value = '';
    $('reviewEcoMode').value = lastEcoMode();
    updateChargeButton();
    renderFinishReview();
  }
  if (bootSession) {
    scheduleFinishAlarm(bootSession);
    scheduleMilestoneReminder(bootSession, true);
    scheduleTempAlert(bootSession);
  } else {
    var bootLn = nativeNotifications();
    if (bootLn) {
      bootLn.cancel({ notifications: [{ id: LEGACY_FINISH_NOTIF_ID }] })
        .catch(function () { /* non-fatal */ });
    }
  }
  // Realtime timeline marker: refresh at least every minute (the
  // charging-session tick already refreshes it every second).
  setInterval(function () {
    if (lastResult) $('timebar').innerHTML = timeBarHtml(lastResult, lastResult.carTimers);
    if (lastChargeResult && !activeSession()) renderCharge();
    syncInitialLabels();
  }, 30000);
  // Temperature refresh every ~20 minutes (cache-checked inside).
  refreshWeather(false);
  setInterval(function () { refreshWeather(false); }, 20 * 60000);
})();
