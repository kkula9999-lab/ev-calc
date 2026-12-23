/* EV Calc - pure calculation logic.
   Usable in the browser (window.EVCalc) and in Node (module.exports).
   No DOM, no Capacitor dependencies here so it can be unit-tested. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EVCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Synergy (WA) residential rates, cents/kWh inc. GST, from 1 Jul 2026.
     Segments cover 00:00-24:00 local time; segments sharing a bandId are
     merged in the cost breakdown (e.g. the 23:00-06:00 EV band). */
  var PLANS = {
    a1: {
      id: 'a1', provider: 'synergy',
      name: 'Home Plan (A1) — flat rate',
      segments: [
        { from: 0, to: 24, rateCents: 33.2621, bandId: 'flat', label: 'All day flat rate' }
      ]
    },
    midday: {
      id: 'midday', provider: 'synergy',
      name: 'Midday Saver',
      segments: [
        { from: 0, to: 9, rateCents: 24.3431, bandId: 'offpeak', label: '21:00–09:00 Off-peak' },
        { from: 9, to: 15, rateCents: 8.8520, bandId: 'super', label: '09:00–15:00 Super off-peak' },
        { from: 15, to: 21, rateCents: 55.3253, bandId: 'peak', label: '15:00–21:00 Peak' },
        { from: 21, to: 24, rateCents: 24.3431, bandId: 'offpeak', label: '21:00–09:00 Off-peak' }
      ]
    },
    ev: {
      id: 'ev', provider: 'synergy',
      name: 'EV Add On',
      segments: [
        { from: 0, to: 6, rateCents: 19.9172, bandId: 'super', label: '23:00–06:00 Super off-peak' },
        { from: 6, to: 9, rateCents: 24.3431, bandId: 'offpeak', label: '06:00–09:00 / 21:00–23:00 Off-peak' },
        { from: 9, to: 15, rateCents: 8.8520, bandId: 'midday', label: '09:00–15:00 Midday super off-peak' },
        { from: 15, to: 21, rateCents: 55.3253, bandId: 'peak', label: '15:00–21:00 Peak' },
        { from: 21, to: 23, rateCents: 24.3431, bandId: 'offpeak', label: '06:00–09:00 / 21:00–23:00 Off-peak' },
        { from: 23, to: 24, rateCents: 19.9172, bandId: 'super', label: '23:00–06:00 Super off-peak' }
      ]
    },
    /* v3.8 Custom provider: one flat rate all day. The rate here is
       only the fallback default; the user's rate travels as
       customRateCents through calculate/cost calls (planFor clones
       this plan with that rate) so sessions/history can snapshot it
       and Synergy plans above stay byte-for-byte the default. */
    custom: {
      id: 'custom', provider: 'custom',
      name: 'Custom flat rate',
      segments: [
        { from: 0, to: 24, rateCents: 30, bandId: 'flat', label: 'Custom flat rate' }
      ]
    }
  };

  /* v3.8 electricity providers (Settings). Synergy is the default
     and keeps its three plans/rates above unchanged; Custom is a
     single user-entered flat rate (cents/kWh). */
  var PROVIDERS = [
    { id: 'synergy', name: 'Synergy' },
    { id: 'custom', name: 'Custom flat rate' }
  ];

  /* v3.8 mainstream car models (Settings selection). Picking one
     auto-fills nominal capacity / AC charge cap / consumption and
     the car name; every value stays manually editable afterwards
     (tweaking does not change the selection, and Custom fills
     nothing). Figures are typical AU-market nameplate/WLTP-ish
     starting points, not a substitute for the car's manual.
     Default stays ken's Leaf ZE1 40kWh exactly as before. */
  var CAR_MODELS = [
    { id: 'leaf-ze1-40', name: 'Nissan Leaf ZE1 40kWh', carName: 'Nissan Leaf ZE1',
      nominalKwh: 40, capKw: 6.6, consumptionKwhPer100km: 15 },
    { id: 'leaf-62', name: 'Nissan Leaf 62kWh', carName: 'Nissan Leaf',
      nominalKwh: 62, capKw: 6.6, consumptionKwhPer100km: 16.5 },
    { id: 'tesla-model-3', name: 'Tesla Model 3', carName: 'Tesla Model 3',
      nominalKwh: 60, capKw: 11, consumptionKwhPer100km: 14 },
    { id: 'tesla-model-y', name: 'Tesla Model Y', carName: 'Tesla Model Y',
      nominalKwh: 60, capKw: 11, consumptionKwhPer100km: 15.5 },
    { id: 'byd-atto-3', name: 'BYD Atto 3', carName: 'BYD Atto 3',
      nominalKwh: 60.5, capKw: 7, consumptionKwhPer100km: 16 },
    { id: 'byd-dolphin', name: 'BYD Dolphin', carName: 'BYD Dolphin',
      nominalKwh: 60.5, capKw: 7, consumptionKwhPer100km: 15 },
    { id: 'byd-seal', name: 'BYD Seal', carName: 'BYD Seal',
      nominalKwh: 82.5, capKw: 7, consumptionKwhPer100km: 16.6 },
    { id: 'hyundai-kona', name: 'Hyundai Kona Electric', carName: 'Hyundai Kona Electric',
      nominalKwh: 64.8, capKw: 11, consumptionKwhPer100km: 14.5 },
    { id: 'hyundai-ioniq-5', name: 'Hyundai Ioniq 5', carName: 'Hyundai Ioniq 5',
      nominalKwh: 77.4, capKw: 11, consumptionKwhPer100km: 17 },
    { id: 'kia-ev6', name: 'Kia EV6', carName: 'Kia EV6',
      nominalKwh: 77.4, capKw: 11, consumptionKwhPer100km: 16.5 },
    { id: 'kia-niro', name: 'Kia Niro EV', carName: 'Kia Niro EV',
      nominalKwh: 64.8, capKw: 11, consumptionKwhPer100km: 16.2 },
    { id: 'mg4', name: 'MG4', carName: 'MG4',
      nominalKwh: 64, capKw: 6.6, consumptionKwhPer100km: 16.5 },
    { id: 'geely-ex5', name: 'Geely EX5', carName: 'Geely EX5',
      nominalKwh: 60.2, capKw: 11, consumptionKwhPer100km: 16.6 },
    { id: 'zeekr-x', name: 'Zeekr X', carName: 'Zeekr X',
      nominalKwh: 66, capKw: 7, consumptionKwhPer100km: 16.4 },
    { id: 'custom', name: 'Custom', carName: 'Custom',
      nominalKwh: null, capKw: null, consumptionKwhPer100km: null }
  ];

  function carModelById(id) {
    for (var i = 0; i < CAR_MODELS.length; i++) {
      if (CAR_MODELS[i].id === id) return CAR_MODELS[i];
    }
    return null;
  }

  /* Resolve a plan for pricing. Synergy plans return as-is; the
     Custom flat plan is cloned with the user's rate when a valid
     one is supplied (otherwise its fallback default stands). */
  function planFor(planId, customRateCents) {
    var plan = PLANS[planId];
    if (!plan) return null;
    var rate = Number(customRateCents);
    if (planId !== 'custom' || !(rate > 0) || !Number.isFinite(rate)) {
      return plan;
    }
    return {
      id: 'custom', provider: 'custom', name: plan.name,
      segments: [{ from: 0, to: 24, rateCents: rate,
        bandId: 'flat', label: 'Custom flat rate' }]
    };
  }

  var DEFAULTS = {
    initialPct: 30,
    targetPct: 80,
    amps: 15,
    volts: 240,
    nominalKwh: 40,       // Leaf ZE1 40kWh nameplate
    sohPct: 92,           // assumed battery State of Health
    efficiencyPct: 90,    // wall-to-battery charging efficiency
    capKw: 6.6,           // Leaf ZE1 onboard AC charger cap
    consumptionKwhPer100km: 15,
    planId: 'ev',
    providerId: 'synergy', // v3.8 default provider (Synergy plans)
    customRateCents: 30,   // v3.8 Custom flat rate fallback
    carModel: 'leaf-ze1-40', // v3.8 default car (ken's Leaf ZE1)
    prepMinutes: 10
  };

  function num(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function validate(o) {
    var errors = [];
    if (!(o.initialPct >= 0 && o.initialPct < 100)) errors.push('Initial charge must be between 0 and 99%');
    if (o.mode === 'window') {
      // v3.4 rev01 Start + Finish: no target %; finish must be after start.
      if (!Number.isFinite(o.finishMs)) errors.push('Please choose a finish time');
      else if (Number.isFinite(o.timeMs) && o.finishMs <= o.timeMs) {
        errors.push('Finish time must be after the start time');
      }
    } else {
      if (!(o.targetPct > 0 && o.targetPct <= 100)) errors.push('Target charge must be between 1 and 100%');
      if (o.targetPct <= o.initialPct) errors.push('Target charge must be higher than initial charge');
    }
    if (!(o.amps > 0 && o.amps <= 100)) errors.push('Current (Amp) must be greater than 0');
    if (!(o.volts > 0 && o.volts <= 500)) errors.push('Voltage (Volt) must be greater than 0');
    if (!(o.nominalKwh > 0)) errors.push('Battery capacity must be greater than 0');
    if (!(o.sohPct > 0 && o.sohPct <= 100)) errors.push('SoH must be between 1 and 100%');
    if (!(o.efficiencyPct > 0 && o.efficiencyPct <= 100)) errors.push('Charging efficiency must be between 1 and 100%');
    if (!(o.capKw > 0)) errors.push('Car charge limit must be greater than 0');
    if (!(o.consumptionKwhPer100km > 0)) errors.push('Consumption must be greater than 0');
    if (!PLANS[o.planId]) errors.push('Please choose a valid electricity plan');
    if (o.planId === 'custom' && !(Number(o.customRateCents) > 0)) {
      errors.push('Custom flat rate must be greater than 0 cents/kWh');
    }
    if (!Number.isFinite(o.timeMs)) errors.push('Please choose a time');
    return errors;
  }

  function segmentAt(plan, date) {
    var h = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    for (var i = 0; i < plan.segments.length; i++) {
      var s = plan.segments[i];
      if (h >= s.from && h < s.to) return s;
    }
    return plan.segments[plan.segments.length - 1];
  }

  /* Split wall energy across tariff bands analytically: walk from start to
     end, cutting at each band boundary (local time). Exact to the second,
     no minute-stepping approximation. */
  function costForWindow(planId, startMs, endMs, wallPowerKw,
      customRateCents) {
    var plan = planFor(planId, customRateCents);
    var byBand = {};
    var order = [];
    var segments = []; // chronological, for the timeline bar
    var cursor = startMs;
    var guard = 0;
    while (cursor < endMs && guard++ < 10000) {
      var d = new Date(cursor);
      var seg = segmentAt(plan, d);
      var boundary = new Date(d.getFullYear(), d.getMonth(), d.getDate(), seg.to, 0, 0, 0).getTime();
      if (boundary <= cursor) boundary = cursor + 60000; // DST safety net
      var segEnd = Math.min(endMs, boundary);
      var hours = (segEnd - cursor) / 3600000;
      var kwh = wallPowerKw * hours;
      if (!byBand[seg.bandId]) {
        byBand[seg.bandId] = {
          bandId: seg.bandId, label: seg.label, rateCents: seg.rateCents,
          kwh: 0, minutes: 0, costDollars: 0
        };
        order.push(seg.bandId);
      }
      segments.push({
        bandId: seg.bandId, label: seg.label, rateCents: seg.rateCents,
        startMs: cursor, endMs: segEnd, minutes: hours * 60,
        kwh: kwh, costDollars: (kwh * seg.rateCents) / 100
      });
      var row = byBand[seg.bandId];
      row.kwh += kwh;
      row.minutes += hours * 60;
      row.costDollars += (kwh * seg.rateCents) / 100;
      cursor = segEnd;
    }
    var breakdown = order.map(function (id) { return byBand[id]; });
    var total = breakdown.reduce(function (sum, r) { return sum + r.costDollars; }, 0);
    return { totalDollars: total, breakdown: breakdown, segments: segments };
  }

  /* opts: see DEFAULTS plus { mode: 'start'|'finish', timeMs }.
     Throws an Error with an English message on invalid input. */
  function calculate(rawOpts) {
    var o = Object.assign({}, DEFAULTS, rawOpts || {});
    o.initialPct = num(o.initialPct, NaN);
    o.targetPct = num(o.targetPct, NaN);
    o.amps = num(o.amps, NaN);
    o.volts = num(o.volts, NaN);
    o.nominalKwh = num(o.nominalKwh, NaN);
    o.sohPct = num(o.sohPct, NaN);
    o.efficiencyPct = num(o.efficiencyPct, NaN);
    o.capKw = num(o.capKw, NaN);
    o.consumptionKwhPer100km = num(o.consumptionKwhPer100km, NaN);
    o.timeMs = num(o.timeMs, NaN);
    o.finishMs = num(o.finishMs, NaN);
    o.customRateCents = num(o.customRateCents, NaN);
    o.mode = (o.mode === 'finish' || o.mode === 'window') ? o.mode : 'start';

    var errors = validate(o);
    if (errors.length) throw new Error(errors.join('; '));

    var effectiveKwh = o.nominalKwh * (o.sohPct / 100);
    var wallPowerKw = Math.min((o.volts * o.amps) / 1000, o.capKw);
    var batteryPowerKw = wallPowerKw * (o.efficiencyPct / 100);
    // v3.5: per-timer behaviour; legacy global applies only if a timer
    // has no behaviour stored (normalize defaults follow, so apply
    // global ignore to all when raw timers lacked behaviour).
    var rawTimers = Array.isArray(o.carTimers) ? o.carTimers : [];
    var anyOwnBehaviour = rawTimers.some(function (t) { return t && t.behaviour; });
    o.carTimers = normalizeCarTimers(o.carTimers);
    if (!anyOwnBehaviour && o.timerBehaviour === 'ignore') {
      o.carTimers.forEach(function (t) { t.behaviour = 'ignore'; });
    }
    o.timerBehaviour = timerBehaviourSummary(o.carTimers) ||
      (o.timerBehaviour === 'ignore' ? 'ignore' : 'follow');
    var followed = followedTimers(o.carTimers);
    var followTimer = followed.length > 0;

    if (o.mode === 'window') {
      /* v3.4 rev01 Start + Finish: fixed window, derive how much
         charge lands. Follow: only timer-window time counts, gaps
         pause. Cap at 100%: once full, the rest is idle (no cost). */
      var wStart = o.timeMs, wEnd = o.finishMs;
      var avail = followTimer
        ? chargingIntervalsBetween(followed, wStart, wEnd)
        : [{ startMs: wStart, endMs: wEnd }];
      var maxBatteryKwh = ((100 - o.initialPct) / 100) * effectiveKwh;
      var needMs = (maxBatteryKwh / batteryPowerKw) * 3600000;
      var charging = [], remainingMs = needMs, fullAtMs = null;
      for (var wi = 0; wi < avail.length && remainingMs > 0; wi++) {
        var ivMs = avail[wi].endMs - avail[wi].startMs;
        if (ivMs >= remainingMs) {
          charging.push({ startMs: avail[wi].startMs,
            endMs: avail[wi].startMs + remainingMs });
          fullAtMs = avail[wi].startMs + remainingMs;
          remainingMs = 0;
        } else {
          charging.push({ startMs: avail[wi].startMs, endMs: avail[wi].endMs });
          remainingMs -= ivMs;
        }
      }
      var chargeMs = charging.reduce(function (a, iv) {
        return a + (iv.endMs - iv.startMs); }, 0);
      var energyKwh = Math.min(maxBatteryKwh,
        batteryPowerKw * (chargeMs / 3600000));
      var endPct = Math.min(100,
        o.initialPct + (energyKwh / effectiveKwh) * 100);
      if (fullAtMs !== null && fullAtMs >= wEnd) fullAtMs = null;
      var nonCharging = pausedBetween(wStart, wEnd, charging);
      var paused = [], idle = [];
      nonCharging.forEach(function (iv) {
        if (fullAtMs !== null && iv.startMs >= fullAtMs) idle.push(iv);
        else if (fullAtMs !== null && iv.endMs > fullAtMs) {
          paused.push({ startMs: iv.startMs, endMs: fullAtMs });
          idle.push({ startMs: fullAtMs, endMs: iv.endMs });
        } else paused.push(iv);
      });
      var idleSegs = idle.map(function (iv) {
        return { startMs: iv.startMs, endMs: iv.endMs, idle: true }; });
      o.targetPct = Math.round(endPct * 100) / 100;
      return {
        inputs: o,
        effectiveKwh: effectiveKwh,
        energyBatteryKwh: energyKwh,
        wallPowerKw: wallPowerKw,
        batteryPowerKw: batteryPowerKw,
        chargeRatePctPerHour: chargeRatePctPerHour({
          amps: o.amps, volts: o.volts, capKw: o.capKw,
          efficiencyPct: o.efficiencyPct, usableKwh: effectiveKwh }),
        cappedByCar: (o.volts * o.amps) / 1000 > o.capKw,
        durationHours: chargeMs / 3600000,
        durationMs: chargeMs,
        wallKwh: wallPowerKw * (chargeMs / 3600000),
        rangeKm: (energyKwh / o.consumptionKwhPer100km) * 100,
        startMs: wStart,
        endMs: wEnd,
        cost: costForIntervals(o.planId, charging, wallPowerKw,
          paused.concat(idleSegs), o.customRateCents),
        carTimers: o.carTimers,
        timerBehaviour: followTimer ? 'follow' : o.timerBehaviour,
        chargingIntervals: charging,
        pausedIntervals: paused,
        pausedMs: paused.reduce(function (a, iv) {
          return a + (iv.endMs - iv.startMs); }, 0),
        idleIntervals: idle,
        idleMs: idle.reduce(function (a, iv) {
          return a + (iv.endMs - iv.startMs); }, 0),
        endPct: endPct,
        pctGained: endPct - o.initialPct,
        fullAtMs: fullAtMs,
        noOvertime: true,
        actualStartMs: charging.length ? charging[0].startMs : wStart,
        wallDurationMs: wEnd - wStart
      };
    }

    var energyBatteryKwh = ((o.targetPct - o.initialPct) / 100) * effectiveKwh;
    var durationHours = energyBatteryKwh / batteryPowerKw;
    var durationMs = durationHours * 3600000;
    var wallKwh = wallPowerKw * durationHours;
    var rangeKm = (energyBatteryKwh / o.consumptionKwhPer100km) * 100;

    var startMs, endMs, cost, schedule = null;
    if (followTimer) {
      // v3.4 Follow car timer: charging only counts inside the enabled
      // window(s); gaps pause it. Start mode walks forward from the set
      // start (plug-in time); finish mode walks backwards from the
      // deadline, so the actual finish can land before it when the
      // deadline itself is inside a gap.
      schedule = o.mode === 'start'
        ? timerScheduleForward(followed, o.timeMs, durationMs)
        : timerScheduleBackward(followed, o.timeMs, durationMs);
      startMs = schedule.startMs;
      endMs = schedule.endMs;
      cost = costForIntervals(o.planId, schedule.charging, wallPowerKw,
        schedule.paused, o.customRateCents);
    } else {
      startMs = o.mode === 'start' ? o.timeMs : o.timeMs - durationMs;
      endMs = o.mode === 'start' ? o.timeMs + durationMs : o.timeMs;
      cost = costForWindow(o.planId, startMs, endMs, wallPowerKw,
        o.customRateCents);
    }

    return {
      inputs: o,
      effectiveKwh: effectiveKwh,
      energyBatteryKwh: energyBatteryKwh,
      wallPowerKw: wallPowerKw,
      batteryPowerKw: batteryPowerKw,
      chargeRatePctPerHour: chargeRatePctPerHour({
        amps: o.amps, volts: o.volts, capKw: o.capKw,
        efficiencyPct: o.efficiencyPct, usableKwh: effectiveKwh }),
      cappedByCar: (o.volts * o.amps) / 1000 > o.capKw,
      durationHours: durationHours,
      durationMs: durationMs,
      wallKwh: wallKwh,
      rangeKm: rangeKm,
      startMs: startMs,
      endMs: endMs,
      cost: cost,
      carTimers: o.carTimers,
      timerBehaviour: followTimer ? 'follow' : o.timerBehaviour,
      chargingIntervals: schedule ? schedule.charging
        : [{ startMs: startMs, endMs: endMs }],
      pausedIntervals: schedule ? schedule.paused : [],
      pausedMs: schedule ? schedule.pausedMs : 0,
      actualStartMs: schedule ? schedule.actualStartMs : startMs,
      wallDurationMs: endMs - startMs
    };
  }

  function ceilToStep(ms, stepMs) {
    return Math.ceil(ms / stepMs) * stepMs;
  }

  /* Cheapest start time at 5-minute steps.
     - finish mode: scan from now until the latest start that still meets
       the chosen finish deadline.
     - start mode: scan the next 24 hours from now.
     Returns null when there is no feasible window (e.g. deadline too soon). */
  function cheapestStart(rawOpts, nowMs) {
    if (rawOpts && rawOpts.mode === 'window') return null; // fixed window
    var base = calculate(rawOpts); // validates + fixes duration/power
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var stepMs = 5 * 60000;
    var earliest = ceilToStep(now, stepMs);
    var latest;
    if (base.inputs.mode === 'finish') {
      latest = followedTimers(base.carTimers).length
        ? base.inputs.timeMs
        : base.inputs.timeMs - base.durationMs;
    } else {
      latest = earliest + 24 * 3600000;
    }
    if (latest < earliest) return null;

    var best = null;
    for (var t = earliest; t <= latest; t += stepMs) {
      var c, candEnd = t + base.durationMs;
      if (followedTimers(base.carTimers).length) {
        var sched = timerScheduleForward(followedTimers(base.carTimers), t, base.durationMs);
        candEnd = sched.endMs;
        if (base.inputs.mode === 'finish' && candEnd > base.inputs.timeMs) continue;
        c = costForIntervals(base.inputs.planId, sched.charging,
          base.wallPowerKw, [], base.inputs.customRateCents);
      } else {
        c = costForWindow(base.inputs.planId, t, candEnd, base.wallPowerKw,
          base.inputs.customRateCents);
      }
      if (!best || c.totalDollars < best.totalDollars - 1e-9) {
        best = { startMs: t, endMs: candEnd, totalDollars: c.totalDollars };
      }
    }
    if (!best) return null;
    best.savingDollars = base.cost.totalDollars - best.totalDollars;
    best.chosenTotalDollars = base.cost.totalDollars;
    return best;
  }

  /* Next occurrence of a local time-of-day (hours:minutes) strictly after
     nowMs: today if still in the future, otherwise tomorrow. Used by the
     preset buttons (Start 21:05 / 23:05 / 09:05, Finish 14:55 / 05:55 / 07:30). */
  function nextOccurrence(hours, minutes, nowMs) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var d = new Date(now);
    d.setHours(hours, minutes, 0, 0);
    if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  /* Next calibration milestone: the next multiple of 10% strictly above
     the current charge (initial % or last milestone). 32% -> 40%,
     exactly 30% -> 40%. Returns null at/above 100%. */
  function nextMilestonePct(currentPct) {
    var pct = Number(currentPct);
    if (!Number.isFinite(pct) || pct >= 100) return null;
    var next = (Math.floor(pct / 10) + 1) * 10;
    return next > 100 ? null : next;
  }

  /* Calibration from logged check-ins.
     opts: { initialPct, startMs, milestones: [{pct, atMs, chargerKwh?}],
             usableKwh, wallPowerKw, nominalKwh?, efficiencyPct? }
     Segments run initial -> milestone1 -> milestone2 ...; implied battery
     power per segment = (Δ% × usable kWh) / segment hours.
     If a milestone carries chargerKwh (cumulative kWh read off the
     charger LCD, assumed 0 at session start), actual wall kWh comes
     from the LCD delta instead of the time × power estimate:
       efficiency = battery kWh gained (Δ% × usable) / LCD wall kWh
       SoH estimate = (LCD wall kWh × assumed efficiency)
                      / (Δ% × nominal kWh) × 100
     The two estimates each trust the other setting (current SoH for
     efficiency, current efficiency for SoH) — one LCD reading cannot
     solve both unknowns at once. Without LCD readings, wall kWh falls
     back to time × power and no SoH estimate is produced.
     Returns null without >=1 milestone spanning a positive Δ% and
     duration. */
  function calibrationEstimate(opts) {
    var o = opts || {};
    var milestones = (Array.isArray(o.milestones) ? o.milestones : [])
      .filter(function (m) {
        return m && Number.isFinite(m.pct) && Number.isFinite(m.atMs);
      })
      .slice()
      .sort(function (a, b) { return a.atMs - b.atMs; });
    var usableKwh = Number(o.usableKwh);
    var wallPowerKw = Number(o.wallPowerKw);
    var nominalKwh = Number(o.nominalKwh);
    var assumedEfficiencyPct = Number(o.efficiencyPct);
    var initialPct = Number(o.initialPct);
    var startMs = Number(o.startMs);
    if (!milestones.length || !(usableKwh > 0) || !(wallPowerKw > 0) ||
        !Number.isFinite(initialPct) || !Number.isFinite(startMs)) {
      return null;
    }
    function lcdKwh(m) {
      var v = m ? Number(m.chargerKwh) : NaN;
      return Number.isFinite(v) && v >= 0 ? v : null;
    }
    var points = [{ pct: initialPct, atMs: startMs, chargerKwh: 0 }]
      .concat(milestones);
    var segments = [];
    for (var i = 1; i < points.length; i++) {
      var deltaPct = points[i].pct - points[i - 1].pct;
      var segPauseMs = pauseIntervalsWithin(o.pauseIntervals,
        points[i - 1].atMs, points[i].atMs, o.pausedSinceMs)
        .reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
      var hours = ((points[i].atMs - points[i - 1].atMs) - segPauseMs) / 3600000;
      if (!(deltaPct > 0) || !(hours > 0)) continue;
      var batteryKwh = (deltaPct / 100) * usableKwh;
      var lcdNow = lcdKwh(points[i]);
      var lcdPrev = lcdKwh(points[i - 1]);
      var segWallKwh = null;
      if (lcdNow !== null && lcdPrev !== null && lcdNow > lcdPrev) {
        segWallKwh = lcdNow - lcdPrev;
      }
      segments.push({
        fromPct: points[i - 1].pct,
        toPct: points[i].pct,
        startMs: points[i - 1].atMs,
        endMs: points[i].atMs,
        durationHours: hours,
        batteryKwh: batteryKwh,
        batteryKw: batteryKwh / hours,
        chargerKwh: lcdNow,
        wallKwh: segWallKwh !== null ? segWallKwh : wallPowerKw * hours,
        wallKwhSource: segWallKwh !== null ? 'lcd' : 'estimate',
        efficiencyPct: segWallKwh !== null
          ? (batteryKwh / segWallKwh) * 100 : null
      });
    }
    if (!segments.length) return null;
    var last = milestones[milestones.length - 1];
    var totalDeltaPct = last.pct - initialPct;
    var totalPauseMs = pauseIntervalsWithin(o.pauseIntervals,
      startMs, last.atMs, o.pausedSinceMs)
      .reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
    var totalHours = ((last.atMs - startMs) - totalPauseMs) / 3600000;
    if (!(totalDeltaPct > 0) || !(totalHours > 0)) return null;
    // LCD span: initial -> last milestone that has an LCD reading
    // (later % -only logs don't invalidate the LCD total).
    var lcdPoint = null;
    milestones.forEach(function (m) {
      if (lcdKwh(m) !== null && lcdKwh(m) > 0 && m.pct > initialPct) {
        lcdPoint = m;
      }
    });
    var wallFromLcd = !!lcdPoint;
    var spanDeltaPct = wallFromLcd ? lcdPoint.pct - initialPct : totalDeltaPct;
    var batteryGainedKwh = (spanDeltaPct / 100) * usableKwh;
    var wallKwh = wallFromLcd ? lcdKwh(lcdPoint) : wallPowerKw * totalHours;
    var sohEstimatePct = null;
    if (wallFromLcd && nominalKwh > 0 &&
        assumedEfficiencyPct > 0 && assumedEfficiencyPct <= 100) {
      sohEstimatePct = ((wallKwh * (assumedEfficiencyPct / 100)) /
        ((spanDeltaPct / 100) * nominalKwh)) * 100;
    }
    return {
      segments: segments,
      fromPct: initialPct,
      toPct: wallFromLcd ? lcdPoint.pct : last.pct,
      durationHours: totalHours,
      batteryGainedKwh: batteryGainedKwh,
      wallKwh: wallKwh,
      wallKwhSource: wallFromLcd ? 'lcd' : 'estimate',
      chargerKwh: wallFromLcd ? lcdKwh(lcdPoint) : null,
      efficiencyPct: (batteryGainedKwh / wallKwh) * 100,
      sohEstimatePct: sohEstimatePct
    };
  }

  /* Predicted time the next milestone % is reached, from the last known
     point (session start or last milestone), at current settings. */
  function predictedMilestoneMs(opts) {
    var o = opts || {};
    var deltaPct = Number(o.toPct) - Number(o.fromPct);
    var usableKwh = Number(o.usableKwh);
    var batteryKw = Number(o.wallPowerKw) * (Number(o.efficiencyPct) / 100);
    if (!(deltaPct > 0) || !(usableKwh > 0) || !(batteryKw > 0) ||
        !Number.isFinite(o.fromMs)) {
      return NaN;
    }
    var hours = ((deltaPct / 100) * usableKwh) / batteryKw;
    var timers = normalizeCarTimers(o.carTimers);
    var rawT = Array.isArray(o.carTimers) ? o.carTimers : [];
    if (!rawT.some(function (t) { return t && t.behaviour; }) &&
        o.timerBehaviour === 'ignore') {
      timers.forEach(function (t) { t.behaviour = 'ignore'; });
    }
    var hasPause = (Array.isArray(o.pauseIntervals) &&
        o.pauseIntervals.length) || Number.isFinite(o.pausedSinceMs);
    if (followedTimers(timers).length || hasPause) {
      return scheduleForwardWithPauses({
        carTimers: timers, timerBehaviour: o.timerBehaviour,
        startMs: o.fromMs, durationMs: hours * 3600000,
        pauseIntervals: o.pauseIntervals,
        pausedSinceMs: o.pausedSinceMs, nowMs: o.nowMs
      }).endMs;
    }
    return o.fromMs + hours * 3600000;
  }

  /* Parse an exported history CSV back into records (v2.3 Import).
     Columns: date,start,end,duration_hours,amps,volts,wall_kwh,
     battery_kwh[,charger_kwh],plan,price. Quoted fields supported.
     Overnight sessions: end clock <= start clock means next day,
     unless duration_hours gives a more precise end. */
  function parseCsvRows(text) {
    var rows = [], row = [], field = '', quoted = false, i, c;
    var src = String(text || '').replace(/^\uFEFF/, '');
    for (i = 0; i < src.length; i++) {
      c = src[i];
      if (quoted) {
        if (c === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; }
          else quoted = false;
        } else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.length > 1 || row[0].trim() !== '') rows.push(row);
    return rows;
  }


  /* v3.3: car charge timers. Timer 1 and Timer 2 can both be enabled
     at once (ZE1), so enabled timers are a list. Old v3.2 records hold
     a single carTimer object (or null); normalizeCarTimers migrates
     that shape, an array, or nothing into a clean list. */
  function normalizeCarTimers(value) {
    var list = Array.isArray(value) ? value
      : (value && typeof value === 'object' ? [value] : []);
    var out = [];
    list.forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      var id = t.id === 'timer2' ? 'timer2' : 'timer1';
      var start = String(t.start || ''), end = String(t.end || '');
      if (!/^\d{1,2}:\d{2}$/.test(start) || !/^\d{1,2}:\d{2}$/.test(end)) return;
      function padClock(c) {
        var parts = c.split(':');
        return String(Number(parts[0])).padStart(2, '0') + ':' + parts[1];
      }
      if (out.some(function (x) { return x.id === id; })) return;
      var item = { id: id, label: t.label || (id === 'timer1' ? 'Timer 1' : 'Timer 2'),
        start: padClock(start), end: padClock(end),
        behaviour: t.behaviour === 'ignore' ? 'ignore' : 'follow' };
      if (Number.isFinite(t.startMs)) item.startMs = t.startMs;
      if (Number.isFinite(t.endMs)) item.endMs = t.endMs;
      out.push(item);
    });
    return out.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  }

  /* v3.5 per-timer behaviour: only followed timers restrict charging.
     Ignored timers (user disables them in the car) impose no pause;
     both ignored / none followed = continuous. Legacy global
     timerBehaviour applies to timers without their own behaviour only
     when caller passes it via withTimerBehaviour. */
  function followedTimers(timers) {
    return normalizeCarTimers(timers).filter(function (t) {
      return t.behaviour !== 'ignore';
    });
  }
  function withTimerBehaviour(timers, behaviour) {
    return normalizeCarTimers(timers).map(function (t) {
      var copy = Object.assign({}, t);
      if (!copy.behaviour) copy.behaviour = behaviour === 'ignore' ? 'ignore' : 'follow';
      return copy;
    });
  }
  function timerBehaviourSummary(timers) {
    var list = normalizeCarTimers(timers);
    if (!list.length) return null;
    if (list.every(function (t) { return t.behaviour === 'ignore'; })) return 'ignore';
    return 'follow';
  }

  /* Daily instances of one timer window overlapping [fromMs, toMs].
     End <= start time-of-day means the window runs past midnight. */
  function timerWindowInstances(timer, fromMs, toMs) {
    var out = [];
    if (!timer || !Number.isFinite(fromMs) || !Number.isFinite(toMs)) return out;
    function atDay(base, offset, clock) {
      var d = new Date(base);
      var parts = clock.split(':');
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset,
        Number(parts[0]), Number(parts[1]), 0, 0).getTime();
    }
    var spanDays = Math.ceil((toMs - fromMs) / 86400000) + 3;
    for (var off = -2; off <= spanDays; off++) {
      var wStart = atDay(fromMs, off, timer.start);
      var wEnd = atDay(fromMs, off, timer.end);
      if (wEnd <= wStart) wEnd += 24 * 3600000;
      if (wEnd > fromMs && wStart < toMs) {
        out.push({ id: timer.id, label: timer.label,
          start: timer.start, end: timer.end, startMs: wStart, endMs: wEnd });
      }
    }
    return out;
  }

  /* Union coverage of all enabled timer windows over a planned
     [startMs, endMs] charge. Returns gaps (parts of the plan outside
     every enabled window), each with the window before/after it, so
     warnings can say when charging would pause/stop and resume. */
  function carTimerGaps(timers, startMs, endMs) {
    var list = normalizeCarTimers(timers);
    if (!list.length || !(endMs > startMs)) return [];
    var wins = [];
    list.forEach(function (t) {
      timerWindowInstances(t, startMs - 86400000, endMs + 86400000)
        .forEach(function (w) { wins.push(w); });
    });
    wins.sort(function (a, b) { return a.startMs - b.startMs; });
    var gaps = [];
    var cursor = startMs;
    var before = null;
    wins.forEach(function (w) {
      if (w.endMs <= cursor) { if (!before || w.endMs > before.endMs) before = w; return; }
      if (w.startMs > cursor && cursor < endMs) {
        gaps.push({ startMs: cursor, endMs: Math.min(w.startMs, endMs),
          before: before, after: w });
      }
      if (w.endMs > cursor) { cursor = Math.min(w.endMs, endMs); before = w; }
    });
    if (cursor < endMs) {
      gaps.push({ startMs: cursor, endMs: endMs, before: before, after: null });
    }
    return gaps;
  }


  /* v3.4: Follow car timer scheduling. Enabled windows repeat daily;
     charging accumulates only inside their union, gaps pause it. */
  function mergedTimerWindows(timers, fromMs, toMs) {
    var wins = [];
    normalizeCarTimers(timers).forEach(function (t) {
      timerWindowInstances(t, fromMs, toMs).forEach(function (w) {
        wins.push({ startMs: w.startMs, endMs: w.endMs });
      });
    });
    wins.sort(function (a, b) { return a.startMs - b.startMs; });
    var merged = [];
    wins.forEach(function (w) {
      var last = merged[merged.length - 1];
      if (last && w.startMs <= last.endMs) {
        if (w.endMs > last.endMs) last.endMs = w.endMs;
      } else merged.push({ startMs: w.startMs, endMs: w.endMs });
    });
    return merged;
  }

  /* Charging sub-intervals of [fromMs, toMs] inside enabled windows. */
  function chargingIntervalsBetween(timers, fromMs, toMs) {
    if (!(toMs > fromMs)) return [];
    return mergedTimerWindows(timers, fromMs - 86400000, toMs + 86400000)
      .map(function (w) {
        return { startMs: Math.max(w.startMs, fromMs),
                 endMs: Math.min(w.endMs, toMs) };
      })
      .filter(function (iv) { return iv.endMs > iv.startMs; });
  }

  /* Milliseconds of actual charging between two instants (follow mode);
     plain elapsed time when ignoring / no timers. */
  function chargingElapsedMs(timers, behaviour, fromMs, toMs,
      pauseIntervals, pausedSinceMs) {
    if (!(toMs > fromMs)) return 0;
    return effectiveChargingIntervals({
      carTimers: timers, timerBehaviour: behaviour,
      fromMs: fromMs, toMs: toMs,
      pauseIntervals: pauseIntervals, pausedSinceMs: pausedSinceMs
    }).reduce(function (sum, iv) { return sum + (iv.endMs - iv.startMs); }, 0);
  }

  function pausedBetween(startMs, endMs, charging) {
    var paused = [], cursor = startMs;
    charging.forEach(function (iv) {
      if (iv.startMs > cursor) {
        paused.push({ startMs: cursor, endMs: Math.min(iv.startMs, endMs) });
      }
      if (iv.endMs > cursor) cursor = iv.endMs;
    });
    if (cursor < endMs) paused.push({ startMs: cursor, endMs: endMs });
    return paused.filter(function (iv) { return iv.endMs > iv.startMs; });
  }

  /* Walk forward from plug-in time accumulating durationMs of charging
     inside enabled windows. Search horizon 366 days. */
  function timerScheduleForward(timers, startMs, durationMs) {
    var horizon = startMs + durationMs + 366 * 86400000;
    var wins = mergedTimerWindows(timers, startMs - 86400000, horizon);
    var charging = [], remaining = durationMs, endMs = startMs;
    for (var i = 0; i < wins.length && remaining > 0; i++) {
      var w = wins[i];
      if (w.endMs <= startMs) continue;
      var segStart = Math.max(w.startMs, startMs);
      var segMs = Math.min(w.endMs - segStart, remaining);
      if (segMs <= 0) continue;
      charging.push({ startMs: segStart, endMs: segStart + segMs });
      remaining -= segMs;
      endMs = segStart + segMs;
    }
    if (remaining > 0) throw new Error('Car timer windows never cover this charge');
    var paused = pausedBetween(startMs, endMs, charging);
    return { startMs: startMs, endMs: endMs,
      actualStartMs: charging.length ? charging[0].startMs : startMs,
      charging: charging, paused: paused,
      pausedMs: paused.reduce(function (a, iv) {
        return a + (iv.endMs - iv.startMs); }, 0) };
  }

  /* Walk backwards from a finish-by deadline: the last charging segment
     ends at or before the deadline (earlier when the deadline is in a
     gap). startMs is when charging first begins. */
  function timerScheduleBackward(timers, finishMs, durationMs) {
    var horizon = finishMs - durationMs - 366 * 86400000;
    var wins = mergedTimerWindows(timers, horizon, finishMs + 86400000);
    var charging = [], remaining = durationMs, startMs = finishMs;
    for (var i = wins.length - 1; i >= 0 && remaining > 0; i--) {
      var w = wins[i];
      if (w.startMs >= finishMs) continue;
      var segEnd = Math.min(w.endMs, finishMs);
      var segMs = Math.min(segEnd - w.startMs, remaining);
      if (segMs <= 0) continue;
      charging.unshift({ startMs: segEnd - segMs, endMs: segEnd });
      remaining -= segMs;
      startMs = segEnd - segMs;
    }
    if (remaining > 0) throw new Error('Car timer windows never cover this charge');
    var endMs = charging.length ? charging[charging.length - 1].endMs : finishMs;
    var paused = pausedBetween(startMs, endMs, charging);
    return { startMs: startMs, endMs: endMs, actualStartMs: startMs,
      charging: charging, paused: paused,
      pausedMs: paused.reduce(function (a, iv) {
        return a + (iv.endMs - iv.startMs); }, 0) };
  }

  /* Cost over disjoint charging intervals; paused intervals become
     zero-cost grey segments so the timeline shows the gaps. */
  function costForIntervals(planId, charging, wallPowerKw, paused,
      customRateCents) {
    var byBand = {}, order = [], segments = [];
    (charging || []).forEach(function (iv) {
      var c = costForWindow(planId, iv.startMs, iv.endMs, wallPowerKw,
        customRateCents);
      c.segments.forEach(function (seg) { segments.push(seg); });
      c.breakdown.forEach(function (row) {
        if (!byBand[row.bandId]) {
          byBand[row.bandId] = { bandId: row.bandId, label: row.label,
            rateCents: row.rateCents, kwh: 0, minutes: 0, costDollars: 0 };
          order.push(row.bandId);
        }
        var agg = byBand[row.bandId];
        agg.kwh += row.kwh; agg.minutes += row.minutes;
        agg.costDollars += row.costDollars;
      });
    });
    (paused || []).forEach(function (iv) {
      segments.push({ bandId: iv.idle ? 'idle'
          : (iv.manualPaused ? 'manual-paused' : 'paused'),
        label: iv.idle ? 'Idle (already full)'
          : (iv.manualPaused ? 'Paused (manual)' : 'Paused (car timer)'),
        rateCents: 0, startMs: iv.startMs, endMs: iv.endMs,
        minutes: (iv.endMs - iv.startMs) / 60000, kwh: 0, costDollars: 0,
        paused: !iv.idle, idle: !!iv.idle,
        manualPaused: !!iv.manualPaused });
    });
    segments.sort(function (a, b) { return a.startMs - b.startMs; });
    var breakdown = order.map(function (id) { return byBand[id]; });
    var total = breakdown.reduce(function (sum, r) {
      return sum + r.costDollars; }, 0);
    return { totalDollars: total, breakdown: breakdown, segments: segments };
  }


  /* v3.6 live so-far estimate for an active session: energy + cost
     accumulated from session start to now, by tariff band. Followed
     car-timer gaps pause accumulation; ignored/no timers count all
     elapsed time. Before the (scheduled) start everything is zero.
     Overtime past the predicted finish keeps accumulating. */
  function liveSoFar(opts) {
    var o = opts || {};
    var startMs = Number(o.startMs), nowMs = Number(o.nowMs);
    var wallPowerKw = Number(o.wallPowerKw) || 0;
    var eff = Number(o.efficiencyPct);
    if (!(eff > 0)) eff = 90;
    var zero = { started: false, chargingMs: 0, pausedMs: 0,
      manualPausedMs: 0,
      wallKwh: 0, batteryKwh: 0, costDollars: 0, breakdown: [] };
    if (!isFinite(startMs) || !isFinite(nowMs) || nowMs <= startMs) return zero;
    var list = normalizeCarTimers(o.carTimers);
    var rawL = Array.isArray(o.carTimers) ? o.carTimers : [];
    if (!rawL.some(function (t) { return t && t.behaviour; }) &&
        o.timerBehaviour === 'ignore') {
      list.forEach(function (t) { t.behaviour = 'ignore'; });
    }
    var charging = effectiveChargingIntervals({
      carTimers: list, timerBehaviour: o.timerBehaviour,
      fromMs: startMs, toMs: nowMs,
      pauseIntervals: o.pauseIntervals, pausedSinceMs: o.pausedSinceMs
    });
    var chargingMs = charging.reduce(function (a, iv) {
      return a + (iv.endMs - iv.startMs); }, 0);
    var manualPausedMs = pauseIntervalsWithin(
      o.pauseIntervals, startMs, nowMs, o.pausedSinceMs)
      .reduce(function (a, iv) { return a + (iv.endMs - iv.startMs); }, 0);
    var c = costForIntervals(o.planId || 'ev', charging, wallPowerKw, [],
      o.customRateCents);
    var wallKwh = wallPowerKw * (chargingMs / 3600000);
    return { started: true, chargingMs: chargingMs,
      manualPausedMs: manualPausedMs,
      pausedMs: (nowMs - startMs) - chargingMs,
      wallKwh: wallKwh, batteryKwh: wallKwh * (eff / 100),
      costDollars: c.totalDollars, breakdown: c.breakdown };
  }

  function parseHistoryCsv(text) {
    var rows = parseCsvRows(text);
    var records = [], invalid = 0;
    if (!rows.length) return { records: records, invalid: 0 };
    var header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var col = {};
    header.forEach(function (h, i) { col[h] = i; });
    if (col.date === undefined || col.start === undefined ||
        col.end === undefined) {
      return { records: [], invalid: Math.max(0, rows.length - 1) };
    }
    function get(row, name) {
      return col[name] === undefined ? '' : String(row[col[name]] || '').trim();
    }
    function planIdFor(name) {
      var key;
      for (key in PLANS) {
        if (PLANS[key].name === name || key === name) return key;
      }
      return 'ev';
    }
    rows.slice(1).forEach(function (row) {
      var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(get(row, 'date'));
      var sm = /^(\d{1,2}):(\d{2})$/.exec(get(row, 'start'));
      var em = /^(\d{1,2}):(\d{2})$/.exec(get(row, 'end'));
      if (!dm || !sm || !em) { invalid++; return; }
      var start = new Date(+dm[1], +dm[2] - 1, +dm[3], +sm[1], +sm[2]);
      if (start.getFullYear() !== +dm[1] || start.getMonth() !== +dm[2] - 1 ||
          start.getDate() !== +dm[3] || +sm[1] > 23 || +em[1] > 23 ||
          +sm[2] > 59 || +em[2] > 59) { invalid++; return; }
      var startMs = start.getTime();
      var end = new Date(+dm[1], +dm[2] - 1, +dm[3], +em[1], +em[2]);
      var endMs = end.getTime();
      var durH = Number(get(row, 'duration_hours'));
      if (isFinite(durH) && durH > 0) {
        endMs = startMs + Math.round(durH * 3600000);
      } else if (endMs <= startMs) {
        endMs += 24 * 3600000; // overnight session
      }
      function n(name) {
        var v = Number(get(row, name));
        return isFinite(v) ? v : 0;
      }
      var chargerRaw = get(row, 'charger_kwh');
      var rangeRaw = get(row, 'range_left_km');
      // v3.9: optional odometer_km column. Old CSVs have no such
      // column -> null. A non-blank negative/non-numeric value
      // invalidates the row rather than storing a fake reading.
      var odoRaw = get(row, 'odometer_km');
      var odometerKm = odoRaw === '' ? null : Number(odoRaw);
      if (odometerKm !== null &&
          (!isFinite(odometerKm) || odometerKm < 0)) {
        invalid++; return;
      }
      // v3.3: car_timer may hold both timers ('Timer 1 23:00-06:00;
      // Timer 2 09:05-14:55'); v3.2 files hold a single timer.
      var carTimers = [];
      get(row, 'car_timer').split(';').forEach(function (part) {
        var m = /(Timer\s*[12])\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/.exec(part);
        if (m) carTimers.push({
          id: /2/.test(m[1]) ? 'timer2' : 'timer1',
          label: /2/.test(m[1]) ? 'Timer 2' : 'Timer 1',
          start: m[2], end: m[3] });
      });
      var behRaw = get(row, 'car_timer_behaviour');
      var behById = {};
      behRaw.split(';').forEach(function (part) {
        var bm = /(Timer\s*[12])\s*:\s*(follow|ignore)/i.exec(part);
        if (bm) behById[/2/.test(bm[1]) ? 'timer2' : 'timer1'] = bm[2].toLowerCase();
      });
      carTimers.forEach(function (t) {
        t.behaviour = behById[t.id] ||
          (/^(follow|ignore)$/.test(behRaw) ? behRaw : 'follow');
      });
      carTimers = normalizeCarTimers(carTimers);
      var ecoRaw = get(row, 'eco_mode').toLowerCase();
      // v3.7 manual pause duration. Old CSVs have no paused column.
      var pausedMinRaw = get(row, 'paused_minutes');
      var pausedHoursRaw = get(row, 'paused_hours');
      var pausedMsRaw = get(row, 'paused_ms');
      var pausedMs = pausedMsRaw !== '' && isFinite(Number(pausedMsRaw))
        ? Number(pausedMsRaw)
        : (pausedMinRaw !== '' && isFinite(Number(pausedMinRaw))
          ? Number(pausedMinRaw) * 60000
          : (pausedHoursRaw !== '' && isFinite(Number(pausedHoursRaw))
            ? Number(pausedHoursRaw) * 3600000 : 0));
      pausedMs = Math.max(0, Math.min(pausedMs, endMs - startMs));
      records.push({
        id: String(startMs) + '-' + String(endMs),
        startMs: startMs,
        endMs: endMs,
        amps: n('amps'),
        volts: n('volts'),
        planId: planIdFor(get(row, 'plan')),
        initialPct: null,
        targetPct: null,
        wallKwh: n('wall_kwh'),
        batteryKwh: n('battery_kwh'),
        costDollars: n('price'),
        milestones: [],
        calibratedEfficiencyPct: null,
        calibratedSohPct: null,
        chargerKwh: chargerRaw === '' ? null : Number(chargerRaw),
        rangeLeftKm: rangeRaw === '' ? null : Number(rangeRaw),
        odometerKm: odometerKm,
        carTimers: carTimers,
        carTimer: carTimers.length ? carTimers[0] : null,
        timerBehaviour: timerBehaviourSummary(carTimers),
        ecoMode: ecoRaw === 'eco' ? 'eco' : (ecoRaw === 'non' || ecoRaw === 'non-eco' ? 'non' : null),
        pausedMs: pausedMs,
        pauseIntervals: [],
        dedupeKey: get(row, 'date') + '|' +
          (sm[1].length < 2 ? '0' : '') + sm[1] + ':' + sm[2] + '|' +
          (em[1].length < 2 ? '0' : '') + em[1] + ':' + em[2]
      });
    });
    return { records: records, invalid: invalid };
  }



  /* Calibration log stats (v2.8): entries logged any time with battery %
     and dash range-left km, split Eco / Non-eco (the dash estimate
     differs by mode, so the two are never mixed). Robust average =
     median of km-per-% over entries with pct > 0 and km > 0; needs
     >= 2 such entries per mode, otherwise kmPerPct/ranges are null.
     Entries carrying chargerKwh (kWh for that charge, after-charge
     type) yield an efficiency/SoH *hint* only. Charge start % is the
     entry's own startPct when entered (web-aligned), otherwise the
     previous chronological entry's %; never auto-applied.
     opts: { usableKwh, nominalKwh, efficiencyPct } for the hints. */
  function calibrationStats(entries, opts) {
    var o = opts || {};
    var list = (Array.isArray(entries) ? entries : []).filter(function (e) {
      return e && Number.isFinite(e.atMs) && Number.isFinite(e.pct);
    }).slice().sort(function (a, b) { return a.atMs - b.atMs; });
    function modeStats(mode) {
      var ratios = list.filter(function (e) {
        return e.mode === mode &&
          e.pct > 0 && Number.isFinite(e.rangeKm) && e.rangeKm > 0;
      }).map(function (e) { return e.rangeKm / e.pct; })
        .sort(function (a, b) { return a - b; });
      var n = ratios.length;
      if (n < 2) {
        return { mode: mode, samples: n, kmPerPct: null,
          range80Km: null, range100Km: null };
      }
      var mid = Math.floor(n / 2);
      var median = n % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
      return { mode: mode, samples: n, kmPerPct: median,
        range80Km: median * 80, range100Km: median * 100 };
    }
    var usableKwh = Number(o.usableKwh);
    var nominalKwh = Number(o.nominalKwh);
    var assumedEff = Number(o.efficiencyPct);
    var hints = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.mode === 'none' || e.source === 'charge-log') continue;
      var kwh = Number(e.chargerKwh);
      var fromPct = Number.isFinite(e.startPct) && e.startPct !== null
        ? e.startPct
        : (i > 0 ? list[i - 1].pct : NaN);
      var deltaPct = e.pct - fromPct;
      if (!(kwh > 0) || !(deltaPct > 0)) continue;
      hints.push({
        atMs: e.atMs, fromPct: fromPct, toPct: e.pct,
        chargerKwh: kwh,
        efficiencyPct: usableKwh > 0
          ? ((deltaPct / 100) * usableKwh / kwh) * 100 : null,
        sohEstimatePct: (nominalKwh > 0 && assumedEff > 0 && assumedEff <= 100)
          ? ((kwh * (assumedEff / 100)) / ((deltaPct / 100) * nominalKwh)) * 100
          : null
      });
    }
    return { eco: modeStats('eco'), non: modeStats('non'), kwhHints: hints };
  }

  /* Parse calibration-log CSV (v2.8 separate export/import).
     Columns: date,time,battery_pct,range_left_km,mode,type,charger_kwh,note,start_pct
     mode eco|non, type daily|after. Blank km/kWh stay null. */
  function parseCalibrationCsv(text) {
    var rows = parseCsvRows(text);
    var entries = [], invalid = 0;
    if (!rows.length) return { entries: entries, invalid: 0 };
    var header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var col = {};
    header.forEach(function (h, i) { col[h] = i; });
    if (col.date === undefined || col.time === undefined ||
        col.battery_pct === undefined) {
      return { entries: [], invalid: Math.max(0, rows.length - 1) };
    }
    function get(row, name) {
      return col[name] === undefined ? '' : String(row[col[name]] || '').trim();
    }
    rows.slice(1).forEach(function (row) {
      var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(get(row, 'date'));
      var tm = /^(\d{1,2}):(\d{2})$/.exec(get(row, 'time'));
      var pct = Number(get(row, 'battery_pct'));
      if (!dm || !tm || !isFinite(pct) || pct < 0 || pct > 100 ||
          +tm[1] > 23 || +tm[2] > 59) { invalid++; return; }
      var d = new Date(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]);
      if (d.getFullYear() !== +dm[1] || d.getMonth() !== +dm[2] - 1 ||
          d.getDate() !== +dm[3]) { invalid++; return; }
      var kmRaw = get(row, 'range_left_km');
      var kwhRaw = get(row, 'charger_kwh');
      var startRaw = get(row, 'start_pct');
      var startPct = startRaw === '' ? null : Number(startRaw);
      if (startPct !== null && (!isFinite(startPct) || startPct < 0 ||
          startPct > 100)) { invalid++; return; }
      var rangeKm = kmRaw === '' ? null : Number(kmRaw);
      var chargerKwh = kwhRaw === '' ? null : Number(kwhRaw);
      if ((rangeKm !== null && (!isFinite(rangeKm) || rangeKm < 0)) ||
          (chargerKwh !== null && (!isFinite(chargerKwh) || chargerKwh < 0))) {
        invalid++; return;
      }
      var modeRaw = get(row, 'mode').toLowerCase();
      var mode = modeRaw === 'eco' ? 'eco' : (modeRaw === 'none' ? 'none' : 'non');
      var type = get(row, 'type').toLowerCase() === 'after' ? 'after' : 'daily';
      var note = get(row, 'note');
      entries.push({
        id: String(d.getTime()) + '-' + pct + '-' + mode,
        atMs: d.getTime(), pct: pct, rangeKm: rangeKm, mode: mode,
        type: type, chargerKwh: chargerKwh, note: note, startPct: startPct,
        dedupeKey: get(row, 'date') + '|' +
          (tm[1].length < 2 ? '0' : '') + tm[1] + ':' + tm[2] + '|' + pct +
          '|' + mode + '|' + type + '|' + kmRaw + '|' + kwhRaw + '|' + note +
          '|' + startRaw
      });
    });
    return { entries: entries, invalid: invalid };
  }

  /* v3.1: overtime cost past the planned finish, aggregated as one
     breakdown row. Returns null when now is not past the finish. */
  function overtimeCost(planId, plannedEndMs, nowMs, wallPowerKw, timers,
      behaviour, pauseIntervals, pausedSinceMs, customRateCents) {
    if (!(nowMs > plannedEndMs) || !(wallPowerKw > 0)) return null;
    var list = normalizeCarTimers(timers);
    var rawO = Array.isArray(timers) ? timers : [];
    if (!rawO.some(function (t) { return t && t.behaviour; }) &&
        behaviour === 'ignore') {
      list.forEach(function (t) { t.behaviour = 'ignore'; });
    }
    var ivs = effectiveChargingIntervals({
      carTimers: list, timerBehaviour: behaviour,
      fromMs: plannedEndMs, toMs: nowMs,
      pauseIntervals: pauseIntervals, pausedSinceMs: pausedSinceMs
    });
    if (!ivs.length) return null;
    var c = costForIntervals(planId, ivs, wallPowerKw, [], customRateCents);
    var kwh = c.breakdown.reduce(function (sum, r) { return sum + r.kwh; }, 0);
    return { kwh: kwh, costDollars: c.totalDollars, breakdown: c.breakdown,
      segments: c.segments, startMs: plannedEndMs, endMs: nowMs };
  }

  /* v3.1: sanity check for calibration estimates. Efficiency over 100%
     is physically impossible (usually wrong initial/final % or LCD);
     a SoH estimate far from the current setting is likewise suspect.
     Apply buttons must be hidden for values that fail.
     v3.9: an entry with efficiency over 100% may still be ADDED as a
     pure record (with a warning), but it must not feed SoH either —
     so sohOk also requires efficiencyOk. */
  function calibrationSanity(opts) {
    var o = opts || {};
    var eff = Number(o.efficiencyPct);
    var soh = Number(o.sohEstimatePct);
    var currentSoh = Number(o.currentSohPct);
    var efficiencyOk = Number.isFinite(eff) && eff > 0 && eff <= 100;
    var sohOk = efficiencyOk && Number.isFinite(soh) && soh > 0 &&
      soh <= 100 &&
      (!Number.isFinite(currentSoh) || Math.abs(soh - currentSoh) <= 15);
    return { efficiencyOk: efficiencyOk, sohOk: sohOk,
      ok: efficiencyOk && (!Number.isFinite(soh) || sohOk) };
  }

  /* v3.1: SoC % display, always 2 decimal places (89.02%). */
  function fmtPct(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n.toFixed(2) : String(value);
  }
  function roundPct(value) {
    var n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : value;
  }

  /* v3.9: implied efficiency of one calibration entry, for the
     live >100% warning on the Add-entry form. Returns null when it
     cannot be worked out (no start %, no charger kWh, no gain). */
  function calibrationEntryEfficiency(opts) {
    var o = opts || {};
    // Number(null) is 0, so null/blank must become NaN explicitly.
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var startPct = num(o.startPct);
    var pct = num(o.pct);
    var kwh = num(o.chargerKwh);
    var usable = num(o.usableKwh);
    if (!Number.isFinite(startPct) || !Number.isFinite(pct) ||
        !(kwh > 0) || !(usable > 0) || !(pct > startPct)) return null;
    return (((pct - startPct) / 100) * usable / kwh) * 100;
  }

  /* v3.9 odometer summary (History top). Record only: this never
     feeds consumption/efficiency/SoH. initial = {km, dateMs} from
     Settings (either may be unset -> {ok:false}); records carry an
     optional odometerKm (Finish review / History edit / CSV).
     Latest = newest reading on/after the initial date. Days owned
     counts calendar days from the initial date to the latest
     reading's date, or to today when there is no later reading yet
     (labelled via daysTo). A latest reading below the initial one
     is flagged (negative) instead of showing a negative total. */
  function odometerSummary(initial, records, nowMs) {
    // Number(null) is 0 — a blank odometer must stay unset/null,
    // never become a fake 0 km reading.
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var initKm = initial ? num(initial.km) : NaN;
    var initMs = initial ? num(initial.dateMs) : NaN;
    if (!Number.isFinite(initKm) || initKm < 0 ||
        !Number.isFinite(initMs)) {
      return { ok: false, reason: 'unset' };
    }
    function dayStart(ms) {
      var d = new Date(ms);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }
    var initDay = dayStart(initMs);
    var latest = null;
    (Array.isArray(records) ? records : []).forEach(function (r) {
      if (!r) return;
      var km = num(r.odometerKm);
      var at = num(r.endMs !== null && r.endMs !== undefined
        ? r.endMs : r.startMs);
      if (!Number.isFinite(km) || km < 0 || !Number.isFinite(at)) return;
      if (dayStart(at) < initDay) return; // before the initial date
      if (!latest || at > latest.atMs ||
          (at === latest.atMs && km > latest.km)) {
        latest = { km: km, atMs: at };
      }
    });
    var now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    if (!latest) {
      return { ok: true, initialKm: initKm, initialDateMs: initMs,
        latestKm: null, latestAtMs: null, totalKm: null,
        negative: false,
        daysOwned: Math.max(0,
          Math.round((dayStart(now) - initDay) / 86400000)),
        daysTo: 'today' };
    }
    var total = latest.km - initKm;
    return { ok: true, initialKm: initKm, initialDateMs: initMs,
      latestKm: latest.km, latestAtMs: latest.atMs,
      totalKm: total >= 0 ? total : null, negative: total < 0,
      daysOwned: Math.max(0,
        Math.round((dayStart(latest.atMs) - initDay) / 86400000)),
      daysTo: 'latest' };
  }

  /* Build stamp YYYYMMDD-MM-mm, plus -rRR only for revisions
     r01 onward (ken 2026-12-21: a base release shows no r suffix
     at all — never r00). Major/minor/rev are 2-digit. */
  function buildStamp(dateMs, major, minor, rev) {
    var d = new Date(dateMs);
    function p2(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) +
      '-' + p2(major) + '-' + p2(minor) +
      (rev > 0 ? '-r' + p2(rev) : '');
  }


  /* ---------- v3.7 manual Pause/Resume ----------
     A session stores completed pauseIntervals [{startMs,endMs}] plus
     pausedSinceMs while currently paused (null otherwise). Manual
     pauses are excluded from elapsed/charging time, energy, cost and
     % gain, on top of any followed car-timer gaps. An open pause is
     clipped to the window end for elapsed/live maths (so they freeze),
     and projected as resuming "now" for predicted-finish maths (so
     the countdown freezes while the predicted finish shifts). */
  function normalizePauseIntervals(value, openEndMs) {
    var list = Array.isArray(value) ? value : [];
    var out = [];
    list.forEach(function (iv) {
      if (!iv) return;
      var a = Number(iv.startMs);
      var b = iv.endMs === null || iv.endMs === undefined
        ? Number(openEndMs) : Number(iv.endMs);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
      out.push({ startMs: a, endMs: b });
    });
    out.sort(function (x, y) { return x.startMs - y.startMs; });
    var merged = [];
    out.forEach(function (iv) {
      var last = merged[merged.length - 1];
      if (last && iv.startMs <= last.endMs) {
        if (iv.endMs > last.endMs) last.endMs = iv.endMs;
      } else merged.push({ startMs: iv.startMs, endMs: iv.endMs });
    });
    return merged;
  }
  function pauseIntervalsWithin(pauseIntervals, fromMs, toMs, pausedSinceMs) {
    var raw = (Array.isArray(pauseIntervals) ? pauseIntervals.slice() : []);
    if (Number.isFinite(pausedSinceMs)) {
      raw.push({ startMs: Number(pausedSinceMs), endMs: toMs });
    }
    return normalizePauseIntervals(raw, toMs)
      .map(function (iv) {
        return { startMs: Math.max(iv.startMs, fromMs),
                 endMs: Math.min(iv.endMs, toMs) };
      })
      .filter(function (iv) { return iv.endMs > iv.startMs; });
  }
  function subtractIntervals(intervals, subtract) {
    var subs = normalizePauseIntervals(subtract);
    var out = [];
    (intervals || []).forEach(function (iv) {
      var pieces = [{ startMs: iv.startMs, endMs: iv.endMs }];
      subs.forEach(function (sub) {
        var next = [];
        pieces.forEach(function (pc) {
          if (sub.endMs <= pc.startMs || sub.startMs >= pc.endMs) {
            next.push(pc); return;
          }
          if (sub.startMs > pc.startMs) {
            next.push({ startMs: pc.startMs, endMs: sub.startMs });
          }
          if (sub.endMs < pc.endMs) {
            next.push({ startMs: sub.endMs, endMs: pc.endMs });
          }
        });
        pieces = next;
      });
      pieces.forEach(function (pc) {
        if (pc.endMs > pc.startMs) out.push(pc);
      });
    });
    return out.sort(function (a, b) { return a.startMs - b.startMs; });
  }
  /* Charging sub-intervals of [fromMs,toMs]: inside followed car-timer
     windows (all of it when none followed), minus manual pauses. */
  function effectiveChargingIntervals(opts) {
    var o = opts || {};
    var fromMs = Number(o.fromMs), toMs = Number(o.toMs);
    if (!(toMs > fromMs)) return [];
    var list = normalizeCarTimers(o.carTimers);
    var rawL = Array.isArray(o.carTimers) ? o.carTimers : [];
    if (!rawL.some(function (t) { return t && t.behaviour; }) &&
        o.timerBehaviour === 'ignore') {
      list.forEach(function (t) { t.behaviour = 'ignore'; });
    }
    var followed = followedTimers(list);
    var base = followed.length
      ? chargingIntervalsBetween(followed, fromMs, toMs)
      : [{ startMs: fromMs, endMs: toMs }];
    var pauses = pauseIntervalsWithin(
      o.pauseIntervals, fromMs, toMs, o.pausedSinceMs);
    return pauses.length ? subtractIntervals(base, pauses) : base;
  }
  /* Walk forward accumulating durationMs of charging from startMs,
     skipping followed-timer gaps and manual pauses. An open pause is
     projected to end at nowMs (resume-now assumption), so while paused
     the predicted finish moves with the clock and the countdown stays
     frozen; on resume it settles shifted by the full pause. */
  function scheduleForwardWithPauses(opts) {
    var o = opts || {};
    var startMs = Number(o.startMs);
    var durationMs = Math.max(0, Number(o.durationMs) || 0);
    var nowMs = Number.isFinite(o.nowMs) ? Number(o.nowMs) : Date.now();
    var pauses = normalizePauseIntervals(o.pauseIntervals);
    if (Number.isFinite(o.pausedSinceMs) && nowMs > o.pausedSinceMs) {
      pauses = normalizePauseIntervals(pauses.concat([
        { startMs: Number(o.pausedSinceMs), endMs: nowMs }]));
    }
    var pauseTotal = pauses.reduce(function (a, iv) {
      return a + Math.max(0, iv.endMs - Math.max(iv.startMs, startMs));
    }, 0);
    var span = durationMs + pauseTotal + 2 * 86400000;
    for (var attempt = 0; attempt < 12; attempt++) {
      var horizon = startMs + span;
      var ivs = effectiveChargingIntervals({
        carTimers: o.carTimers, timerBehaviour: o.timerBehaviour,
        fromMs: startMs, toMs: horizon,
        pauseIntervals: pauses, pausedSinceMs: null
      });
      var charging = [], remaining = durationMs, endMs = startMs;
      for (var i = 0; i < ivs.length && remaining > 0; i++) {
        var segMs = Math.min(ivs[i].endMs - ivs[i].startMs, remaining);
        if (segMs <= 0) continue;
        charging.push({ startMs: ivs[i].startMs,
          endMs: ivs[i].startMs + segMs });
        remaining -= segMs;
        endMs = ivs[i].startMs + segMs;
      }
      if (remaining <= 0) {
        var manual = pauseIntervalsWithin(pauses, startMs, endMs, null);
        return { startMs: startMs, endMs: endMs,
          actualStartMs: charging.length ? charging[0].startMs : startMs,
          charging: charging, manualPaused: manual,
          manualPausedMs: manual.reduce(function (a, iv) {
            return a + (iv.endMs - iv.startMs); }, 0) };
      }
      span = span * 2 + 86400000;
      if (span > 400 * 86400000) break;
    }
    throw new Error('Charging windows never cover this charge');
  }

  /* ---------- v3.7 temperature-aware charging ----------
     Open-Meteo (no API key): current temperature + hourly forecast.
     Colour bands (ken): green <30, amber 30-35, red >35. Battery
     guidance: 20-30 ideal, 15-35 ok, >35 caution, >40 avoid. */
  function tempBand(tempC) {
    var v = Number(tempC);
    if (!Number.isFinite(v)) return null;
    if (v < 30) return 'green';
    if (v <= 35) return 'amber';
    return 'red';
  }
  function tempAdvice(tempC) {
    var v = Number(tempC);
    if (!Number.isFinite(v)) return null;
    if (v > 40) return 'avoid';
    if (v > 35) return 'caution';
    if (v >= 20 && v <= 30) return 'ideal';
    if (v >= 15 && v <= 35) return 'ok';
    return 'cold';
  }
  function parseOpenMeteoTime(str, utcOffsetSeconds) {
    // Open-Meteo returns local wall time "2026-12-20T14:00" with
    // utc_offset_seconds for the requested location.
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(str || ''));
    if (!m) return NaN;
    var off = Number.isFinite(utcOffsetSeconds) ? utcOffsetSeconds : 0;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - off * 1000;
  }
  function parseOpenMeteo(json) {
    if (!json || typeof json !== 'object') return null;
    var off = Number(json.utc_offset_seconds);
    var currentC = json.current ? Number(json.current.temperature_2m) : NaN;
    var currentAtMs = json.current
      ? parseOpenMeteoTime(json.current.time, off) : NaN;
    var hourly = [];
    var times = json.hourly && Array.isArray(json.hourly.time)
      ? json.hourly.time : [];
    var temps = json.hourly && Array.isArray(json.hourly.temperature_2m)
      ? json.hourly.temperature_2m : [];
    for (var i = 0; i < times.length; i++) {
      var atMs = parseOpenMeteoTime(times[i], off);
      var tempC = Number(temps[i]);
      if (Number.isFinite(atMs) && Number.isFinite(tempC)) {
        hourly.push({ atMs: atMs, tempC: tempC });
      }
    }
    hourly.sort(function (a, b) { return a.atMs - b.atMs; });
    if (!Number.isFinite(currentC) && !hourly.length) return null;
    if (!Number.isFinite(currentC) && hourly.length) {
      currentC = hourly[0].tempC;
      currentAtMs = hourly[0].atMs;
    }
    return { currentC: currentC, currentAtMs: currentAtMs,
      hourly: hourly, timezone: json.timezone || '' };
  }
  /* Interpolated forecast temperature at an instant; null when the
     forecast does not cover it (more than an hour past either end). */
  function tempAtMs(hourly, ms) {
    var list = Array.isArray(hourly) ? hourly : [];
    if (!list.length || !Number.isFinite(ms)) return null;
    if (ms < list[0].atMs - 3600000 ||
        ms > list[list.length - 1].atMs + 3600000) return null;
    if (ms <= list[0].atMs) return list[0].tempC;
    if (ms >= list[list.length - 1].atMs) return list[list.length - 1].tempC;
    for (var i = 1; i < list.length; i++) {
      if (ms <= list[i].atMs) {
        var a = list[i - 1], b = list[i];
        var f = (ms - a.atMs) / Math.max(1, b.atMs - a.atMs);
        return a.tempC + (b.tempC - a.tempC) * f;
      }
    }
    return list[list.length - 1].tempC;
  }
  /* Tonight's cool-down: first forecast hour below threshold within
     the next 24h. Already below threshold counts as cool now. */
  function tonightCooldown(hourly, nowMs, currentC, thresholdC) {
    var threshold = Number.isFinite(thresholdC) ? thresholdC : 30;
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (Number.isFinite(currentC) && currentC < threshold) {
      return { alreadyCool: true, atMs: now, tempC: currentC,
        suggestedStartMs: now };
    }
    var list = (Array.isArray(hourly) ? hourly : [])
      .filter(function (h) { return h.atMs > now && h.atMs <= now + 24 * 3600000; })
      .sort(function (a, b) { return a.atMs - b.atMs; });
    for (var i = 0; i < list.length; i++) {
      if (list[i].tempC < threshold) {
        return { alreadyCool: false, atMs: list[i].atMs,
          tempC: list[i].tempC, suggestedStartMs: list[i].atMs };
      }
    }
    return null;
  }
  /* Coarse Perth-metro coordinates by postcode prefix, so the postcode
     fallback stays on-device (no geocoding lookup). Non-Perth WA and
     other postcodes fall back to Perth CBD; geolocation is preferred
     when the user allows it. */
  function perthPostcodeCoords(postcode) {
    var pc = String(postcode || '').trim();
    if (!/^\d{4}$/.test(pc)) return null;
    var n = Number(pc);
    var table = [
      [6000, 6009, -31.9522, 115.8589, 'Perth'],
      [6010, 6019, -31.9200, 115.7700, 'Perth west'],
      [6020, 6039, -31.7800, 115.7600, 'Perth north'],
      [6040, 6049, -31.8500, 115.8500, 'Perth north'],
      [6050, 6059, -31.9100, 115.9200, 'Perth east'],
      [6060, 6069, -31.8600, 115.9000, 'Perth north-east'],
      [6070, 6085, -31.8900, 116.0200, 'Perth hills'],
      [6090, 6099, -31.8300, 115.9500, 'Perth north-east'],
      [6100, 6119, -32.0200, 115.9500, 'Perth south-east'],
      [6120, 6149, -32.0700, 115.9200, 'Perth south-east'],
      [6150, 6159, -32.0200, 115.8400, 'Perth south'],
      [6160, 6169, -32.0500, 115.7700, 'Fremantle'],
      [6170, 6179, -32.2800, 115.7300, 'Rockingham'],
      [6180, 6189, -32.5300, 115.7200, 'Mandurah']
    ];
    for (var i = 0; i < table.length; i++) {
      if (n >= table[i][0] && n <= table[i][1]) {
        return { lat: table[i][2], lon: table[i][3], label: table[i][4],
          postcode: pc };
      }
    }
    if (n >= 6000 && n <= 6999) {
      return { lat: -31.9522, lon: 115.8589, label: 'Perth', postcode: pc };
    }
    return null;
  }


  /* ---------- v3.11 History statistics ----------
     Pure aggregation for the History page graph. Metrics:
       costPerKm  cents/km, weighted (total $ / total km added;
                  km added = battery kWh / consumption x 100)
       soh        SoH % points (History calibrated SoH + calibration
                  kWh hints; impossible-efficiency hints excluded)
       mileage    odometer km (initial odometer + History readings)
       range80 / range100  estimated range km at 80% / 100% from
                  dash range-left / % (calibration + History)
     Timeframes are rolling windows ending now: week = 7 daily
     buckets, month = 30 days in 3-day buckets, year = 12 monthly
     buckets, all = monthly (yearly when the span exceeds 2 years).
     Bucket value: costPerKm weighted, mileage last reading, other
     metrics the mean of points in the bucket; empty buckets null. */
  function historyStats(opts) {
    var o = opts || {};
    var history = (Array.isArray(o.history) ? o.history : [])
      .filter(function (r) { return r && Number.isFinite(r.startMs); })
      .slice().sort(function (a, b) { return a.startMs - b.startMs; });
    var consumption = Number(o.consumptionKwhPer100km);
    if (!(consumption > 0)) consumption = 15;
    var eff = Number(o.efficiencyPct);
    if (!(eff > 0 && eff <= 100)) eff = 90;
    var nowMs = Number.isFinite(o.nowMs) ? o.nowMs : Date.now();
    var metric = ['costPerKm', 'soh', 'mileage', 'range80', 'range100']
      .indexOf(o.metric) >= 0 ? o.metric : 'costPerKm';
    var timeframe = ['week', 'month', 'year', 'all']
      .indexOf(o.timeframe) >= 0 ? o.timeframe : 'month';
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var points = [];
    var totalCost = 0, totalKm = 0, sessions = 0;
    history.forEach(function (r) {
      var batt = num(r.batteryKwh);
      if (!(batt > 0)) {
        var wall = num(r.wallKwh);
        batt = wall > 0 ? wall * eff / 100 : NaN;
      }
      var cost = num(r.costDollars);
      if (batt > 0 && Number.isFinite(cost) && cost >= 0) {
        var km = batt / consumption * 100;
        if (km > 0) {
          totalCost += cost; totalKm += km; sessions++;
          if (metric === 'costPerKm') {
            points.push({ atMs: r.startMs, value: cost * 100 / km,
              costDollars: cost, km: km });
          }
        }
      }
    });
    if (metric === 'soh') {
      history.forEach(function (r) {
        var v = num(r.calibratedSohPct);
        if (v >= 40 && v <= 110) {
          points.push({ atMs: num(r.endMs) || r.startMs, value: v });
        }
      });
      var hints = calibrationStats(o.calibration, {
        usableKwh: Number(o.usableKwh), nominalKwh: Number(o.nominalKwh),
        efficiencyPct: eff
      }).kwhHints;
      hints.forEach(function (h) {
        if (h.sohEstimatePct >= 40 && h.sohEstimatePct <= 110 &&
            !(h.efficiencyPct > 100)) {
          points.push({ atMs: h.atMs, value: h.sohEstimatePct });
        }
      });
    } else if (metric === 'mileage') {
      var init = o.initialOdometer || {};
      if (Number.isFinite(num(init.km)) && num(init.km) >= 0 &&
          Number.isFinite(num(init.dateMs))) {
        points.push({ atMs: num(init.dateMs), value: num(init.km) });
      }
      history.forEach(function (r) {
        var km = num(r.odometerKm);
        if (Number.isFinite(km) && km >= 0) {
          points.push({ atMs: num(r.endMs) || r.startMs, value: km });
        }
      });
    } else if (metric === 'range80' || metric === 'range100') {
      var target = metric === 'range80' ? 80 : 100;
      (Array.isArray(o.calibration) ? o.calibration : []).forEach(
        function (e) {
          if (!e || e.mode === 'none' || e.source === 'charge-log') return;
          var pct = num(e.pct), range = num(e.rangeKm);
          if (pct >= 10 && range > 0 && Number.isFinite(e.atMs)) {
            var v = range / pct * target;
            if (v >= 30 && v <= 800) {
              points.push({ atMs: e.atMs, value: v });
            }
          }
        });
      history.forEach(function (r) {
        var pct = num(r.finalPct), range = num(r.rangeLeftKm);
        if (pct >= 10 && range > 0) {
          var v = range / pct * target;
          if (v >= 30 && v <= 800) {
            points.push({ atMs: num(r.endMs) || r.startMs, value: v });
          }
        }
      });
    }
    points.sort(function (a, b) { return a.atMs - b.atMs; });
    function dayStart(ms) {
      var d = new Date(ms);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }
    function monthStart(ms, offset) {
      var d = new Date(ms);
      return new Date(d.getFullYear(), d.getMonth() + (offset || 0), 1)
        .getTime();
    }
    var bounds = [];
    if (timeframe === 'week') {
      var w0 = dayStart(nowMs) - 6 * 86400000;
      for (var i = 0; i < 7; i++) bounds.push(w0 + i * 86400000);
      bounds.push(w0 + 7 * 86400000);
    } else if (timeframe === 'month') {
      var m0 = dayStart(nowMs) - 29 * 86400000;
      for (var j = 0; j < 10; j++) bounds.push(m0 + j * 3 * 86400000);
      bounds.push(m0 + 30 * 86400000);
    } else if (timeframe === 'year') {
      for (var k = -11; k <= 1; k++) bounds.push(monthStart(nowMs, k));
    } else if (points.length) {
      var first = points[0].atMs;
      var spanMonths = (monthStart(nowMs) - monthStart(first)) /
        (30.44 * 86400000);
      if (spanMonths > 24) {
        var y0 = new Date(first).getFullYear();
        var y1 = new Date(nowMs).getFullYear();
        for (var y = y0; y <= y1 + 1; y++) {
          bounds.push(new Date(y, 0, 1).getTime());
        }
      } else {
        var cur = monthStart(first);
        var end = monthStart(nowMs, 1);
        while (cur <= end) { bounds.push(cur); cur = monthStart(cur, 1); }
      }
    }
    var buckets = [];
    for (var b = 0; b + 1 < bounds.length; b++) {
      var inBucket = points.filter(function (p) {
        return p.atMs >= bounds[b] && p.atMs < bounds[b + 1];
      });
      var value = null;
      if (inBucket.length) {
        if (metric === 'costPerKm') {
          var c = inBucket.reduce(function (s, p) {
            return s + p.costDollars; }, 0);
          var kmSum = inBucket.reduce(function (s, p) {
            return s + p.km; }, 0);
          value = kmSum > 0 ? c * 100 / kmSum : null;
        } else if (metric === 'mileage') {
          value = inBucket[inBucket.length - 1].value;
        } else {
          value = inBucket.reduce(function (s, p) {
            return s + p.value; }, 0) / inBucket.length;
        }
      }
      buckets.push({ startMs: bounds[b], endMs: bounds[b + 1],
        value: value, count: inBucket.length });
    }
    return {
      metric: metric, timeframe: timeframe,
      avgCostPerKmCents: totalKm > 0 ? totalCost * 100 / totalKm : null,
      totalCostDollars: totalCost, totalKmAdded: totalKm,
      sessions: sessions, points: points, buckets: buckets,
      latestValue: points.length ? points[points.length - 1].value : null
    };
  }


  /* ---------- v4.1 charge speed (%/hr) + mileage card ---------- */

  /* Estimated (nominal) charge speed in %/hr:
       amps x volts (capped at the car AC limit when given)
       x efficiency / usable capacity x 100.
     This is the same battery power the duration maths uses, so it
     is consistent with the predicted finish. It is an estimate
     only: SoC taper (especially above ~80%) and hot/cold battery
     slow-down are NOT included. Returns null for nonsense inputs
     (non-positive, efficiency over 100%, or a rate over
     100%/hr, which no AC charge in this app can do). */
  function chargeRatePctPerHour(opts) {
    var o = opts || {};
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var amps = num(o.amps), volts = num(o.volts);
    var eff = num(o.efficiencyPct);
    var usable = num(o.usableKwh);
    if (!(usable > 0)) {
      var nominal = num(o.nominalKwh), soh = num(o.sohPct);
      usable = nominal > 0 && soh > 0 && soh <= 100
        ? nominal * soh / 100 : NaN;
    }
    if (!(amps > 0) || amps > 500 || !(volts > 0) || volts > 2000 ||
        !(eff > 0) || eff > 100 || !(usable > 0)) return null;
    var wallKw = amps * volts / 1000;
    var cap = num(o.capKw);
    if (cap > 0) wallKw = Math.min(wallKw, cap);
    var rate = wallKw * (eff / 100) / usable * 100;
    return rate > 0 && rate <= 100 ? rate : null;
  }

  /* Actual charge speed in %/hr from Log % milestones: % gained
     over actual charging time (the caller passes charging elapsed
     with followed-timer gaps and manual pauses already excluded,
     so SoC/temperature taper shows up in the figure). Guards:
     needs a positive gain over at least 10 minutes of charging
     (a 1% log after a minute would read as a nonsense 60%/hr)
     and a rate of at most 100%/hr. */
  function actualChargeRatePctPerHour(opts) {
    var o = opts || {};
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var from = num(o.fromPct), to = num(o.toPct);
    var chargingMs = num(o.chargingMs);
    if (!Number.isFinite(from) || !Number.isFinite(to) ||
        !(to > from) || to > 100 || from < 0 ||
        !(chargingMs >= 10 * 60000)) return null;
    var rate = (to - from) / (chargingMs / 3600000);
    return rate > 0 && rate <= 100 ? rate : null;
  }

  /* Mileage card (History top): this week (Mon-Sun calendar week,
     matching History grouping) / this month / this year km, plus
     average km/day from this year so far.
     Sources, in order of trust:
       - Odometer points: the Settings initial odometer + odometer
         readings saved with History records. A segment between
         two readings fully inside the period counts in full; a
         segment straddling a period boundary is allocated by
         time overlap and the period is flagged estimated.
       - Spans with no odometer coverage (before the first reading
         or after the latest one) are estimated from charging
         energy / consumption and flagged estimated. The span
         before the initial-odometer date is not counted at all
         (the car was not owned / not recorded yet).
       - No odometer points at all: the whole period is the
         charging-energy estimate, flagged estimated; with no
         charging records either, km is null (never a fake 0).
     A latest reading more than a day old with no charging since
     still flags estimated (the car may have been driven without
     charging). Decreasing / absurd readings are dropped so one
     typo cannot poison the totals. Record-only: this never feeds
     consumption, efficiency or SoH. */
  function mileageSummary(opts) {
    var o = opts || {};
    function num(v) {
      return v === null || v === undefined || v === '' ? NaN : Number(v);
    }
    var nowMs = Number.isFinite(num(o.nowMs)) ? num(o.nowMs) : Date.now();
    var consumption = num(o.consumptionKwhPer100km);
    if (!(consumption > 0)) consumption = 15;
    var eff = num(o.efficiencyPct);
    if (!(eff > 0 && eff <= 100)) eff = 90;
    var history = (Array.isArray(o.history) ? o.history : [])
      .filter(function (r) { return r && Number.isFinite(num(r.startMs)); })
      .slice().sort(function (a, b) { return a.startMs - b.startMs; });
    var init = o.initialOdometer || {};
    var initKm = num(init.km), initMs = num(init.dateMs);
    var hasInitial = Number.isFinite(initKm) && initKm >= 0 &&
      Number.isFinite(initMs);
    // Odometer points, monotonic and sane (<= 2000 km/day).
    var rawPoints = [];
    if (hasInitial) {
      rawPoints.push({ atMs: initMs, km: initKm, initial: true });
    }
    history.forEach(function (r) {
      var km = num(r.odometerKm);
      var at = num(r.endMs !== null && r.endMs !== undefined
        ? r.endMs : r.startMs);
      if (Number.isFinite(km) && km >= 0 && Number.isFinite(at)) {
        rawPoints.push({ atMs: at, km: km, initial: false });
      }
    });
    rawPoints.sort(function (a, b) {
      return a.atMs - b.atMs || a.km - b.km;
    });
    var points = [];
    rawPoints.forEach(function (p) {
      if (p.atMs > nowMs + 86400000) return; // future reading: typo
      var prev = points[points.length - 1];
      if (!prev) { points.push(p); return; }
      if (p.atMs === prev.atMs) {
        if (p.km > prev.km) points[points.length - 1] = p;
        return;
      }
      if (p.km < prev.km) return; // decreasing: drop the later one
      var days = (p.atMs - prev.atMs) / 86400000;
      if (days > 0 && (p.km - prev.km) / days > 2000) return;
      points.push(p);
    });
    // Charging-energy km for records starting in [fromMs, toMs).
    function energyKm(fromMs, toMs) {
      var km = 0, any = false;
      history.forEach(function (r) {
        if (r.startMs < fromMs || r.startMs >= toMs) return;
        var batt = num(r.batteryKwh);
        if (!(batt > 0)) {
          var wall = num(r.wallKwh);
          batt = wall > 0 ? wall * eff / 100 : NaN;
        }
        if (batt > 0) { km += batt / consumption * 100; any = true; }
      });
      return { km: km, any: any };
    }
    function periodKm(startMs) {
      var endMs = nowMs;
      if (!(endMs > startMs)) {
        return { km: null, estimated: false, hasData: false };
      }
      // Before the initial-odometer date does not count.
      var from = hasInitial ? Math.max(startMs, initMs) : startMs;
      if (from >= endMs) {
        return { km: null, estimated: false, hasData: false };
      }
      var km = 0, estimated = false, hasData = false;
      var coveredFrom = null, coveredTo = null;
      for (var i = 1; i < points.length; i++) {
        var a = points[i - 1], b = points[i];
        var segKm = b.km - a.km;
        var overlapFrom = Math.max(a.atMs, from);
        var overlapTo = Math.min(b.atMs, endMs);
        if (overlapTo <= overlapFrom) continue;
        hasData = true;
        if (a.atMs >= from && b.atMs <= endMs) {
          km += segKm;
        } else {
          // Boundary inside the segment: allocate by time.
          km += segKm * (overlapTo - overlapFrom) / (b.atMs - a.atMs);
          estimated = true;
        }
        if (coveredFrom === null || overlapFrom < coveredFrom) {
          coveredFrom = overlapFrom;
        }
        if (coveredTo === null || overlapTo > coveredTo) {
          coveredTo = overlapTo;
        }
      }
      var firstAt = points.length ? points[0].atMs : null;
      var lastAt = points.length ? points[points.length - 1].atMs : null;
      if (!points.length) {
        var all = energyKm(from, endMs);
        return all.any
          ? { km: all.km, estimated: true, hasData: true }
          : { km: null, estimated: false, hasData: false };
      }
      // Head span before the first reading (and not before the
      // initial date, which `from` already clips).
      if (firstAt > from) {
        var head = energyKm(from, Math.min(firstAt, endMs));
        if (head.any) { km += head.km; hasData = true; }
        estimated = true;
      }
      // Tail span after the latest reading.
      if (lastAt < endMs) {
        var tail = energyKm(Math.max(lastAt, from), endMs);
        if (tail.any) { km += tail.km; hasData = true; }
        if (tail.any || endMs - lastAt > 86400000) estimated = true;
        if (lastAt >= from) hasData = true;
      }
      if (coveredFrom !== null) hasData = true;
      // A single reading inside the period with nothing else is
      // data (0 km known + estimated tail above), not "no data".
      if (!hasData && lastAt >= from && lastAt <= endMs) hasData = true;
      return hasData
        ? { km: km, estimated: estimated, hasData: true }
        : { km: null, estimated: false, hasData: false };
    }
    var now = new Date(nowMs);
    var dayStart = new Date(now.getFullYear(), now.getMonth(),
      now.getDate()).getTime();
    var dow = (now.getDay() + 6) % 7; // Monday = 0
    var weekStart = dayStart - dow * 86400000;
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      .getTime();
    var yearStart = new Date(now.getFullYear(), 0, 1).getTime();
    var week = periodKm(weekStart);
    var month = periodKm(monthStart);
    var year = periodKm(yearStart);
    // Average per day from this year so far (clipped to the
    // initial-odometer date when that is later), falling back to
    // month, then week, when the year has no data.
    var avgPerDay = null, avgEstimated = false, avgBasis = null;
    var firstDataMs = null;
    if (points.length) firstDataMs = points[0].atMs;
    if (history.length) {
      firstDataMs = firstDataMs === null ? history[0].startMs
        : Math.min(firstDataMs, history[0].startMs);
    }
    [['year', year, yearStart], ['month', month, monthStart],
     ['week', week, weekStart]].forEach(function (cand) {
      if (avgPerDay !== null) return;
      var p = cand[1];
      if (!p.hasData || p.km === null) return;
      // Denominator runs from the later of the period start and
      // the first data (initial odometer / first record), so a
      // December start does not dilute the average over a year.
      // Under 2 days of span the average is noise: show none.
      var from = cand[2];
      if (hasInitial) from = Math.max(from, initMs);
      else if (firstDataMs !== null) from = Math.max(from, firstDataMs);
      var days = (nowMs - from) / 86400000;
      if (days < 2) return;
      avgPerDay = p.km / days;
      avgEstimated = p.estimated;
      avgBasis = cand[0];
    });
    return {
      week: week, month: month, year: year,
      avgPerDay: avgPerDay, avgEstimated: avgEstimated,
      avgBasis: avgBasis,
      hasOdometer: points.length > 0,
      hasInitial: hasInitial
    };
  }

  /* ---------- v4.0 EV vs Petrol comparison ---------- */
  // Pure maths for the compare page. Inputs are already normalised:
  // evKwhPer100km, blended electricity price derived from home/public
  // mix, petrol litres per 100km, $/L, yearly km, optional yearly
  // maintenance and purchase-price difference for payback.
  function compareEvPetrol(o) {
    o = o || {};
    function num(v, d) { v = Number(v); return isFinite(v) && v >= 0 ? v : d; }
    var evKwh = num(o.evKwhPer100km, 15);
    var homePct = Math.min(100, num(o.homePct, 90));
    var homeCents = num(o.homeCentsPerKwh, 20);
    var publicCents = num(o.publicCentsPerKwh, 60);
    var blendedCents = homeCents * homePct / 100 +
      publicCents * (100 - homePct) / 100;
    var petrolL = num(o.petrolLPer100km, 8);
    var petrolPrice = num(o.petrolDollarsPerL, 1.7);
    var yearlyKm = num(o.yearlyKm, 0);
    var evMaint = num(o.evMaintYearly, 0);
    var petrolMaint = num(o.petrolMaintYearly, 0);
    var priceDiff = num(o.priceDiffDollars, 0);
    var evPer100 = evKwh * blendedCents / 100;
    var petrolPer100 = petrolL * petrolPrice;
    var evYearEnergy = evPer100 * yearlyKm / 100;
    var petrolYearEnergy = petrolPer100 * yearlyKm / 100;
    var evYear = evYearEnergy + evMaint;
    var petrolYear = petrolYearEnergy + petrolMaint;
    var savingYear = petrolYear - evYear;
    return {
      blendedCentsPerKwh: blendedCents,
      evPer100: evPer100, petrolPer100: petrolPer100,
      evMonthly: evYear / 12, petrolMonthly: petrolYear / 12,
      evYearly: evYear, petrolYearly: petrolYear,
      evYearEnergy: evYearEnergy, petrolYearEnergy: petrolYearEnergy,
      savingYearly: savingYear,
      savingPct: petrolYear > 0 ? savingYear / petrolYear * 100 : 0,
      // CO2: WA grid ~0.51 kg/kWh, petrol 2.31 kg/L (tailpipe).
      evCo2Per100: evKwh * 0.51, petrolCo2Per100: petrolL * 2.31,
      evCo2Yearly: evKwh * yearlyKm / 100 * 0.51,
      petrolCo2Yearly: petrolL * yearlyKm / 100 * 2.31,
      paybackYears: priceDiff > 0 && savingYear > 0
        ? priceDiff / savingYear : null
    };
  }


  return {
    PLANS: PLANS,
    PROVIDERS: PROVIDERS,
    CAR_MODELS: CAR_MODELS,
    carModelById: carModelById,
    planFor: planFor,
    DEFAULTS: DEFAULTS,
    calculate: calculate,
    costForWindow: costForWindow,
    cheapestStart: cheapestStart,
    nextOccurrence: nextOccurrence,
    nextMilestonePct: nextMilestonePct,
    calibrationEstimate: calibrationEstimate,
    predictedMilestoneMs: predictedMilestoneMs,
    parseHistoryCsv: parseHistoryCsv,
    calibrationStats: calibrationStats,
    parseCalibrationCsv: parseCalibrationCsv,
    validate: validate,
    overtimeCost: overtimeCost,
    calibrationSanity: calibrationSanity,
    calibrationEntryEfficiency: calibrationEntryEfficiency,
    odometerSummary: odometerSummary,
    historyStats: historyStats,
    chargeRatePctPerHour: chargeRatePctPerHour,
    actualChargeRatePctPerHour: actualChargeRatePctPerHour,
    mileageSummary: mileageSummary,
    compareEvPetrol: compareEvPetrol,
    fmtPct: fmtPct,
    roundPct: roundPct,
    buildStamp: buildStamp,
    normalizeCarTimers: normalizeCarTimers,
    timerWindowInstances: timerWindowInstances,
    carTimerGaps: carTimerGaps,
    timerScheduleForward: timerScheduleForward,
    timerScheduleBackward: timerScheduleBackward,
    chargingIntervalsBetween: chargingIntervalsBetween,
    chargingElapsedMs: chargingElapsedMs,
    followedTimers: followedTimers,
    timerBehaviourSummary: timerBehaviourSummary,
    costForIntervals: costForIntervals,
    liveSoFar: liveSoFar,
    normalizePauseIntervals: normalizePauseIntervals,
    pauseIntervalsWithin: pauseIntervalsWithin,
    subtractIntervals: subtractIntervals,
    effectiveChargingIntervals: effectiveChargingIntervals,
    scheduleForwardWithPauses: scheduleForwardWithPauses,
    tempBand: tempBand,
    tempAdvice: tempAdvice,
    parseOpenMeteo: parseOpenMeteo,
    tempAtMs: tempAtMs,
    tonightCooldown: tonightCooldown,
    perthPostcodeCoords: perthPostcodeCoords
  };
});
