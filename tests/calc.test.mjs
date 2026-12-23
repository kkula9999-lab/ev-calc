import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const EVCalc = require('../www/calc.js');

const approx = (actual, expected, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} !~= ${expected}`);

// Local-time helper so tests pass in any timezone (bands are local-time).
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m, 0, 0).getTime();

test('duration example: 30% -> 80%, 40kWh @92% SoH, 15A x 240V, 90% eff', () => {
  const r = EVCalc.calculate({
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    nominalKwh: 40, sohPct: 92, efficiencyPct: 90, capKw: 6.6,
    planId: 'ev', mode: 'start', timeMs: at(17, 23)
  });
  approx(r.effectiveKwh, 36.8);
  approx(r.energyBatteryKwh, 18.4);            // 50% of 36.8
  approx(r.wallPowerKw, 3.6);                  // 240*15/1000
  approx(r.batteryPowerKw, 3.24);              // 3.6 * 0.9
  approx(r.durationHours, 18.4 / 3.24);        // ~5.679 h
  approx(r.wallKwh, 3.6 * (18.4 / 3.24));      // ~20.444 kWh
  approx(r.rangeKm, (18.4 / 15) * 100);        // ~122.7 km
  approx(r.endMs - r.startMs, r.durationMs, 1);
});

test('finish mode backs out the start time', () => {
  const finish = at(18, 7);
  const r = EVCalc.calculate({
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    planId: 'ev', mode: 'finish', timeMs: finish
  });
  assert.equal(r.endMs, finish);
  approx(r.startMs, finish - r.durationMs);
});

test('band split crossing 21:00 and 23:00 (EV Add On)', () => {
  // 2 kW wall power, 20:00 -> 00:00: 1h peak, 2h off-peak, 1h super.
  const c = EVCalc.costForWindow('ev', at(17, 20), at(18, 0), 2);
  const byId = Object.fromEntries(c.breakdown.map((b) => [b.bandId, b]));
  approx(byId.peak.kwh, 2);        // 20:00-21:00 @55.3253c
  approx(byId.offpeak.kwh, 4);     // 21:00-23:00 @24.3431c
  approx(byId.super.kwh, 2);       // 23:00-00:00 @19.9172c
  approx(c.totalDollars, (2 * 55.3253 + 4 * 24.3431 + 2 * 19.9172) / 100);
});

test('super off-peak band merges across midnight (EV 23:00-06:00)', () => {
  const c = EVCalc.costForWindow('ev', at(17, 23), at(18, 6), 1);
  assert.equal(c.breakdown.length, 1);
  approx(c.breakdown[0].kwh, 7);
  approx(c.totalDollars, (7 * 19.9172) / 100);
});

test('Midday Saver bands', () => {
  // 1 kW, 08:00 -> 16:00: 1h off-peak, 6h super, 1h peak.
  const c = EVCalc.costForWindow('midday', at(17, 8), at(17, 16), 1);
  const byId = Object.fromEntries(c.breakdown.map((b) => [b.bandId, b]));
  approx(byId.offpeak.kwh, 1);
  approx(byId.super.kwh, 6);
  approx(byId.peak.kwh, 1);
  approx(c.totalDollars, (24.3431 + 6 * 8.8520 + 55.3253) / 100);
});

test('A1 flat rate regardless of time', () => {
  const c = EVCalc.costForWindow('a1', at(17, 15), at(17, 21), 3.6);
  assert.equal(c.breakdown.length, 1);
  approx(c.breakdown[0].kwh, 21.6);
  approx(c.totalDollars, (21.6 * 33.2621) / 100);
});

test('wall power capped at car AC limit 6.6kW', () => {
  const r = EVCalc.calculate({
    initialPct: 20, targetPct: 80, amps: 32, volts: 240, // 7.68kW raw
    planId: 'a1', mode: 'start', timeMs: at(17, 23)
  });
  approx(r.wallPowerKw, 6.6);
  assert.equal(r.cappedByCar, true);
});

test('validation: target must exceed initial', () => {
  assert.throws(
    () => EVCalc.calculate({ initialPct: 80, targetPct: 80, timeMs: at(17, 23) }),
    /Target charge must be higher than initial charge/
  );
});

test('cheapest start avoids peak and is no dearer than chosen', () => {
  const now = at(17, 14); // 14:00, peak starts 15:00
  const opts = {
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    planId: 'ev', mode: 'start', timeMs: at(17, 16) // chosen: peak start
  };
  const best = EVCalc.cheapestStart(opts, now);
  assert.ok(best, 'expected a suggestion');
  assert.ok(best.totalDollars <= best.chosenTotalDollars);
  assert.ok(best.savingDollars > 0, 'starting in peak should leave savings');
  const startHour = new Date(best.startMs).getHours();
  assert.ok(startHour !== 15 && startHour !== 16, 'should not start in peak');
  // 5-minute alignment
  assert.equal(new Date(best.startMs).getMinutes() % 5, 0);
});

test('cheapest start in finish mode respects the deadline', () => {
  const now = at(17, 18);
  const deadline = at(18, 7);
  const opts = {
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    planId: 'ev', mode: 'finish', timeMs: deadline
  };
  const best = EVCalc.cheapestStart(opts, now);
  assert.ok(best);
  assert.ok(best.endMs <= deadline + 1, 'must finish by deadline');
  assert.ok(best.startMs >= now);
});

test('cheapest start returns null when deadline is impossible', () => {
  const now = at(17, 18);
  const opts = {
    initialPct: 10, targetPct: 100, amps: 8, volts: 240,
    planId: 'ev', mode: 'finish', timeMs: at(17, 19) // 1h, needs far longer
  };
  assert.equal(EVCalc.cheapestStart(opts, now), null);
});

test('nextOccurrence: Finish by 05:50 preset picks next 05:50', () => {
  // Evening before: 05:50 is tomorrow morning.
  assert.equal(EVCalc.nextOccurrence(5, 50, at(17, 23)), at(18, 5, 50));
  // Early morning before 05:50: same day.
  assert.equal(EVCalc.nextOccurrence(5, 50, at(18, 4, 30)), at(18, 5, 50));
  // Just after 05:50: rolls to tomorrow.
  assert.equal(EVCalc.nextOccurrence(5, 50, at(18, 5, 51)), at(19, 5, 50));
  // Exactly 05:50 counts as past (strictly future), same as other presets.
  assert.equal(EVCalc.nextOccurrence(5, 50, at(18, 5, 50)), at(19, 5, 50));
  // Other presets share the helper.
  assert.equal(EVCalc.nextOccurrence(23, 0, at(17, 12)), at(17, 23));
  assert.equal(EVCalc.nextOccurrence(7, 0, at(17, 23)), at(18, 7));
});

test('nextOccurrence: Finish by 14:50 preset picks next 14:50', () => {
  // Morning: 14:50 is later today, before super off-peak ends 15:00.
  assert.equal(EVCalc.nextOccurrence(14, 50, at(17, 9)), at(17, 14, 50));
  // Just after 14:50 (peak starting): rolls to tomorrow.
  assert.equal(EVCalc.nextOccurrence(14, 50, at(17, 14, 51)), at(18, 14, 50));
  // Exactly 14:50 counts as past (strictly future), same as other presets.
  assert.equal(EVCalc.nextOccurrence(14, 50, at(17, 14, 50)), at(18, 14, 50));
  // Evening: next 14:50 is tomorrow afternoon.
  assert.equal(EVCalc.nextOccurrence(14, 50, at(17, 23)), at(18, 14, 50));
});

test('cost segments are chronological for the timeline bar (overnight)', () => {
  // EV Add On 22:00 -> 07:00: off-peak, super (across midnight), off-peak.
  const c = EVCalc.costForWindow('ev', at(17, 22), at(18, 7), 3.6);
  assert.deepEqual(c.segments.map((s) => s.bandId),
    ['offpeak', 'super', 'super', 'offpeak']);
  // Segments tile the whole window with no gaps, in order.
  assert.equal(c.segments[0].startMs, at(17, 22));
  assert.equal(c.segments[c.segments.length - 1].endMs, at(18, 7));
  for (let i = 1; i < c.segments.length; i++) {
    assert.equal(c.segments[i].startMs, c.segments[i - 1].endMs);
  }
  const mins = c.segments.reduce((sum, s) => sum + s.minutes, 0);
  approx(mins, 9 * 60);
  // Merged breakdown still collapses the two off-peak parts.
  const byId = Object.fromEntries(c.breakdown.map((b) => [b.bandId, b]));
  approx(byId.offpeak.minutes, 120); // 22:00-23:00 + 06:00-07:00
  approx(byId.super.minutes, 420);   // 23:00-06:00
});

test('nextOccurrence: v1.7 mode presets (21:05 / 23:05 / 09:05, 14:55 / 05:55 / 07:30)', () => {
  assert.equal(EVCalc.nextOccurrence(21, 5, at(17, 20)), at(17, 21, 5));
  assert.equal(EVCalc.nextOccurrence(23, 5, at(17, 23, 6)), at(18, 23, 5));
  assert.equal(EVCalc.nextOccurrence(9, 5, at(17, 23)), at(18, 9, 5));
  assert.equal(EVCalc.nextOccurrence(14, 55, at(17, 9)), at(17, 14, 55));
  assert.equal(EVCalc.nextOccurrence(5, 55, at(17, 23)), at(18, 5, 55));
  assert.equal(EVCalc.nextOccurrence(7, 30, at(17, 7, 31)), at(18, 7, 30));
});

test('nextMilestonePct rounds up to next 10%', () => {
  assert.equal(EVCalc.nextMilestonePct(32), 40);
  assert.equal(EVCalc.nextMilestonePct(30), 40);
  assert.equal(EVCalc.nextMilestonePct(0), 10);
  assert.equal(EVCalc.nextMilestonePct(89.5), 90);
  assert.equal(EVCalc.nextMilestonePct(90), 100);
  assert.equal(EVCalc.nextMilestonePct(100), null);
});

test('calibrationEstimate: segments and efficiency from milestones', () => {
  // Usable 36.8 kWh, wall 3.6 kW. 30% at 23:00, 40% after 1h, 50% after 2h.
  // Each 10% = 3.68 kWh battery in 1h -> 3.68 kW implied.
  // Overall: 7.36 kWh gained / 7.2 kWh wall = 102.22% (synthetic numbers).
  const est = EVCalc.calibrationEstimate({
    initialPct: 30, startMs: at(17, 23), usableKwh: 36.8, wallPowerKw: 3.6,
    milestones: [
      { pct: 40, atMs: at(18, 0) },
      { pct: 50, atMs: at(18, 1) }
    ]
  });
  assert.equal(est.segments.length, 2);
  approx(est.segments[0].batteryKw, 3.68);
  approx(est.segments[1].durationHours, 1);
  approx(est.batteryGainedKwh, 7.36);
  approx(est.wallKwh, 7.2);
  approx(est.efficiencyPct, (7.36 / 7.2) * 100);
  // No milestones -> null.
  assert.equal(EVCalc.calibrationEstimate({
    initialPct: 30, startMs: at(17, 23), usableKwh: 36.8,
    wallPowerKw: 3.6, milestones: []
  }), null);
});

test('predictedMilestoneMs uses current power and efficiency', () => {
  // 30% -> 40% of 36.8 kWh = 3.68 kWh at 3.6kW x 90% = 3.24 kW battery.
  const ms = EVCalc.predictedMilestoneMs({
    fromPct: 30, toPct: 40, fromMs: at(17, 23),
    usableKwh: 36.8, wallPowerKw: 3.6, efficiencyPct: 90
  });
  approx(ms - at(17, 23), (3.68 / 3.24) * 3600000, 1);
});

test('calibrationEstimate: charger LCD kWh gives efficiency and SoH estimate', () => {
  // Usable 36.8 (40 nominal x 92% SoH), wall power estimate 3.6 kW.
  // 30% -> 50% (Δ20% = 7.36 kWh into battery at current SoH setting),
  // charger LCD reads 8.00 kWh cumulative at the 50% log.
  // Efficiency = 7.36 / 8.00 = 92%.
  // SoH estimate (trusting 90% efficiency) = 8.00 x 0.90 / (0.20 x 40)
  //   = 7.20 / 8.00 = 90%.
  const est = EVCalc.calibrationEstimate({
    initialPct: 30, startMs: at(17, 23), usableKwh: 36.8, wallPowerKw: 3.6,
    nominalKwh: 40, efficiencyPct: 90,
    milestones: [
      { pct: 40, atMs: at(18, 0), chargerKwh: 4.0 },
      { pct: 50, atMs: at(18, 1), chargerKwh: 8.0 }
    ]
  });
  assert.equal(est.wallKwhSource, 'lcd');
  approx(est.wallKwh, 8.0);
  approx(est.chargerKwh, 8.0);
  approx(est.efficiencyPct, 92);
  approx(est.sohEstimatePct, 90);
  // Segment wall energy from LCD deltas: 4.0 then 4.0.
  approx(est.segments[0].wallKwh, 4.0);
  approx(est.segments[1].wallKwh, 4.0);
  assert.equal(est.segments[0].wallKwhSource, 'lcd');
  // Without LCD readings: falls back to time x power, no SoH estimate.
  const noLcd = EVCalc.calibrationEstimate({
    initialPct: 30, startMs: at(17, 23), usableKwh: 36.8, wallPowerKw: 3.6,
    nominalKwh: 40, efficiencyPct: 90,
    milestones: [{ pct: 50, atMs: at(18, 1) }]
  });
  assert.equal(noLcd.wallKwhSource, 'estimate');
  assert.equal(noLcd.sohEstimatePct, null);
  assert.equal(noLcd.chargerKwh, null);
});

test('parseHistoryCsv: exported format, quoted plan, overnight, invalid rows', () => {
  const csv = 'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price\r\n' +
    '2026-12-17,22:20,05:55,7.583,10,240,18.200,16.380,18.200,126,"EV Add On",3.69\r\n' +
    '2026-12-18,09:05,14:55,,15,240,20.000,18.000,,,"Home Plan (A1) — flat rate",6.65\r\n' +
    'bad,row,here,,,,,,,,\r\n';
  const out = EVCalc.parseHistoryCsv(csv);
  assert.equal(out.records.length, 2);
  assert.equal(out.invalid, 1);
  const r = out.records[0];
  assert.equal(new Date(r.startMs).getHours(), 22);
  assert.ok(r.endMs > r.startMs);
  approx((r.endMs - r.startMs) / 3600000, 7.583, 0.001);
  assert.equal(r.planId, 'ev');
  approx(r.wallKwh, 18.2); approx(r.costDollars, 3.69);
  approx(r.chargerKwh, 18.2);
  assert.equal(r.rangeLeftKm, 126);
  assert.equal(r.dedupeKey, '2026-12-17|22:20|05:55');
  assert.equal(out.records[1].planId, 'a1');
  assert.equal(out.records[1].chargerKwh, null);
  assert.equal(out.records[1].rangeLeftKm, null);
  // No header match -> nothing imported.
  assert.equal(EVCalc.parseHistoryCsv('a,b,c\n1,2,3').records.length, 0);
});

test('calibrationStats: eco/non-eco median km-per-%, insufficient data, kWh hint', () => {
  const entries = [
    { atMs: at(17, 8), pct: 40, rangeKm: 100, mode: 'non', type: 'daily' },
    { atMs: at(17, 20), pct: 80, rangeKm: 216, mode: 'non', type: 'daily' },
    { atMs: at(18, 8), pct: 50, rangeKm: 150, mode: 'eco', type: 'daily' },
    // Outlier ratio (10 km/%) — median must shrug it off.
    { atMs: at(18, 20), pct: 10, rangeKm: 100, mode: 'non', type: 'daily' },
    { atMs: at(19, 8), pct: 87, rangeKm: 238, mode: 'non', type: 'after', chargerKwh: 17.9 },
    { atMs: at(19, 20), pct: 60, rangeKm: null, mode: 'eco', type: 'daily' }
  ];
  const st = EVCalc.calibrationStats(entries, {
    usableKwh: 34.8, nominalKwh: 40, efficiencyPct: 90
  });
  // non ratios: 2.5, 2.7, 10, 2.736 -> median (2.7+2.736)/2
  assert.equal(st.non.samples, 4);
  approx(st.non.kmPerPct, (2.7 + 238 / 87) / 2, 0.001);
  approx(st.non.range80Km, st.non.kmPerPct * 80, 0.001);
  approx(st.non.range100Km, st.non.kmPerPct * 100, 0.001);
  // eco has only 1 usable sample -> insufficient.
  assert.equal(st.eco.samples, 1);
  assert.equal(st.eco.kmPerPct, null);
  assert.equal(st.eco.range80Km, null);
  // kWh hint: previous entry 10% -> 87% (Δ77%), 17.9 kWh.
  assert.equal(st.kwhHints.length, 1);
  approx(st.kwhHints[0].efficiencyPct, (0.77 * 34.8 / 17.9) * 100, 0.01);
  approx(st.kwhHints[0].sohEstimatePct, (17.9 * 0.9 / (0.77 * 40)) * 100, 0.01);
  // Empty / junk input is safe.
  const empty = EVCalc.calibrationStats([], {});
  assert.equal(empty.eco.samples, 0);
  assert.equal(empty.non.kmPerPct, null);
});

test('parseCalibrationCsv: modes, blanks stay null, quoted note, invalid rows', () => {
  const csv = 'date,time,battery_pct,range_left_km,mode,type,charger_kwh,note\r\n' +
    '2026-12-18,06:43,87,238,non,after,17.900,"morning, full-ish"\r\n' +
    '2026-12-18,18:00,62,,eco,daily,,\r\n' +
    '2026-12-18,25:00,50,120,eco,daily,,\r\n';
  const out = EVCalc.parseCalibrationCsv(csv);
  assert.equal(out.entries.length, 2);
  assert.equal(out.invalid, 1);
  assert.equal(out.entries[0].mode, 'non');
  assert.equal(out.entries[0].type, 'after');
  approx(out.entries[0].chargerKwh, 17.9);
  assert.equal(out.entries[0].note, 'morning, full-ish');
  assert.equal(out.entries[1].rangeKm, null);
  assert.equal(out.entries[1].chargerKwh, null);
  assert.equal(EVCalc.parseCalibrationCsv('a,b,c\n1,2,3').entries.length, 0);
});

test('calibrationStats: startPct hint without previous entry; CSV start_pct', () => {
  const st = EVCalc.calibrationStats([
    { atMs: at(18, 7), pct: 87, rangeKm: 238, mode: 'non', type: 'after',
      startPct: 10, chargerKwh: 17.9 }
  ], { usableKwh: 34.8, nominalKwh: 40, efficiencyPct: 90 });
  assert.equal(st.kwhHints.length, 1);
  assert.equal(st.kwhHints[0].fromPct, 10);
  approx(st.kwhHints[0].efficiencyPct, (0.77 * 34.8 / 17.9) * 100, 0.01);
  const csv = 'date,time,battery_pct,range_left_km,mode,type,charger_kwh,note,start_pct\r\n' +
    '2026-12-18,06:43,87,238,non,after,17.9,,10\r\n' +
    '2026-12-18,18:00,62,,eco,daily,,,\r\n';
  const out = EVCalc.parseCalibrationCsv(csv);
  assert.equal(out.entries.length, 2);
  assert.equal(out.entries[0].startPct, 10);
  assert.equal(out.entries[1].startPct, null);
});

test('v3.1 overtimeCost aggregates past planned finish; null before', () => {
  // Planned finish 06:00, now 07:00, 2.4 kW, EV plan: 06:00-07:00 is
  // off-peak 24.3431c, so 2.4 kWh overtime.
  const ot = EVCalc.overtimeCost('ev', at(18, 6), at(18, 7), 2.4);
  approx(ot.kwh, 2.4);
  approx(ot.costDollars, (2.4 * 24.3431) / 100);
  assert.equal(EVCalc.overtimeCost('ev', at(18, 7), at(18, 6), 2.4), null);
  assert.equal(EVCalc.overtimeCost('ev', at(18, 6), at(18, 6), 2.4), null);
});

test('v3.1 calibrationSanity flags >100% efficiency and wild SoH', () => {
  const bad = EVCalc.calibrationSanity(
    { efficiencyPct: 108.9, sohEstimatePct: 71.9, currentSohPct: 87 });
  assert.equal(bad.efficiencyOk, false);
  assert.equal(bad.sohOk, false); // 15.1 points from current 87
  assert.equal(bad.ok, false);
  const good = EVCalc.calibrationSanity(
    { efficiencyPct: 91.4, sohEstimatePct: 86.2, currentSohPct: 87 });
  assert.equal(good.ok, true);
  // Exactly at the limits still passes.
  assert.equal(EVCalc.calibrationSanity(
    { efficiencyPct: 100, sohEstimatePct: 72, currentSohPct: 87 }).ok, true);
});

test('v3.1 fmtPct / roundPct / buildStamp formats', () => {
  assert.equal(EVCalc.fmtPct(89.01907758620689), '89.02');
  assert.equal(EVCalc.fmtPct(87), '87.00');
  assert.equal(EVCalc.roundPct(89.01907758620689), 89.02);
  assert.equal(
    EVCalc.buildStamp(new Date(2026, 11, 18).getTime(), 3, 1, 0),
    '20261218-03-01'); // v3.10: base release, no r suffix (never r00)
  assert.equal(
    EVCalc.buildStamp(new Date(2027, 0, 5).getTime(), 3, 10, 2),
    '20270105-03-10-r02');
});

test('v3.3 car timers: normalize migrates v3.2 single timer', () => {
  assert.deepEqual(EVCalc.normalizeCarTimers(null), []);
  assert.deepEqual(EVCalc.normalizeCarTimers(undefined), []);
  const single = EVCalc.normalizeCarTimers(
    { id: 'timer2', label: 'Timer 2', start: '9:05', end: '14:55' });
  assert.equal(single.length, 1);
  assert.equal(single[0].id, 'timer2');
  assert.equal(single[0].start, '09:05');
  const both = EVCalc.normalizeCarTimers([
    { id: 'timer2', start: '09:05', end: '14:55' },
    { id: 'timer1', start: '23:00', end: '06:00' },
    { id: 'timer1', start: '23:00', end: '06:00' },
    { id: 'timer9', start: 'bad', end: '06:00' }
  ]);
  assert.deepEqual(both.map(t => t.id), ['timer1', 'timer2']);
});

test('v3.3 carTimerGaps: union of both enabled windows', () => {
  const both = [
    { id: 'timer1', label: 'Timer 1', start: '23:00', end: '06:00' },
    { id: 'timer2', label: 'Timer 2', start: '09:05', end: '14:55' }
  ];
  // Overnight charge fully inside Timer 1: no gap, Timer 2 irrelevant.
  assert.deepEqual(EVCalc.carTimerGaps(both, at(18, 23, 5), at(19, 5, 55)), []);
  // Finish 07:00 is outside both (T1 ended 06:00, T2 starts 09:05).
  const late = EVCalc.carTimerGaps(both, at(18, 23, 5), at(19, 7, 0));
  assert.equal(late.length, 1);
  assert.equal(late[0].before.label, 'Timer 1');
  assert.equal(new Date(late[0].startMs).getHours(), 6);
  assert.equal(late[0].after.label, 'Timer 2');
  assert.ok(late[0].after.startMs > at(19, 7, 0));
  // Start before any window: gap at the start, next window is Timer 1.
  const early = EVCalc.carTimerGaps(both, at(18, 22, 0), at(19, 5, 0));
  assert.equal(early.length, 1);
  assert.equal(early[0].before.label, 'Timer 2');
  assert.equal(early[0].after.label, 'Timer 1');
  assert.equal(new Date(early[0].after.startMs).getHours(), 23);
  // Midday into evening: pause between Timer 2 end and Timer 1 start,
  // but the finish itself is covered by Timer 1.
  const pause = EVCalc.carTimerGaps(both, at(18, 14, 0), at(18, 23, 30));
  assert.equal(pause.length, 1);
  assert.equal(pause[0].before.label, 'Timer 2');
  assert.equal(pause[0].after.label, 'Timer 1');
  assert.ok(pause[0].after.startMs < at(18, 23, 30));
  // Both off / single timer still behave.
  assert.deepEqual(EVCalc.carTimerGaps([], at(18, 23, 5), at(19, 7, 0)), []);
  const single = EVCalc.carTimerGaps([both[0]], at(18, 23, 5), at(19, 7, 0));
  assert.equal(single.length, 1);
  assert.equal(single[0].after.label, 'Timer 1'); // next day's window
});

test('v3.3 parseHistoryCsv: car_timer both timers and v3.2 single', () => {
  const csv = 'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price,car_timer\r\n' +
    '2026-12-18,23:05,05:55,6.833,15,240,20.000,18.000,,,EV Add On,3.98,"Timer 1 23:00-06:00; Timer 2 09:05-14:55"\r\n' +
    '2026-12-17,09:05,14:55,5.833,15,240,20.000,18.000,,,EV Add On,3.54,Timer 2 09:05-14:55\r\n' +
    '2026-12-16,23:05,05:55,6.833,15,240,20.000,18.000,,,EV Add On,3.98,\r\n';
  const out = EVCalc.parseHistoryCsv(csv);
  assert.equal(out.records.length, 3);
  assert.deepEqual(out.records[0].carTimers.map(t => t.id), ['timer1', 'timer2']);
  assert.equal(out.records[0].carTimers[1].start, '09:05');
  assert.equal(out.records[0].carTimer.id, 'timer1');
  assert.deepEqual(out.records[1].carTimers.map(t => t.id), ['timer2']);
  assert.deepEqual(out.records[2].carTimers, []);
  assert.equal(out.records[2].carTimer, null);
});

test('v3.4 follow timer: start before window pauses until window opens', () => {
  const timers = [{ id: 'timer1', start: '23:00', end: '07:00' }];
  const sched = EVCalc.timerScheduleForward(timers, at(18, 22), 5 * 3600000);
  assert.equal(sched.endMs, at(19, 4)); // 23:00 + 5h, not 03:00
  assert.equal(sched.actualStartMs, at(18, 23));
  assert.equal(sched.pausedMs, 3600000);
  assert.equal(sched.charging.length, 1);
});

test('v3.4 follow timer: gap between Timer 1 and Timer 2 pauses', () => {
  const timers = [
    { id: 'timer1', start: '23:00', end: '06:00' },
    { id: 'timer2', start: '09:05', end: '14:55' }
  ];
  // Start 05:00, 3h charging: 05-06 (T1), pause 06-09:05, 09:05-11:05 (T2).
  const sched = EVCalc.timerScheduleForward(timers, at(19, 5), 3 * 3600000);
  assert.equal(sched.charging.length, 2);
  assert.equal(sched.endMs, at(19, 11, 5));
  approx(sched.pausedMs, (3 * 60 + 5) * 60000, 1);
});

test('v3.4 follow timer: finish-by walks backwards through windows', () => {
  const timers = [{ id: 'timer1', start: '23:00', end: '07:00' }];
  // Deadline 08:00 is in a gap: actual finish 07:00, 5h back = 02:00.
  const back = EVCalc.timerScheduleBackward(timers, at(19, 8), 5 * 3600000);
  assert.equal(back.endMs, at(19, 7));
  assert.equal(back.startMs, at(19, 2));
  // Deadline inside window with a pause before it.
  const both = [
    { id: 'timer1', start: '23:00', end: '06:00' },
    { id: 'timer2', start: '09:05', end: '14:55' }
  ];
  const back2 = EVCalc.timerScheduleBackward(both, at(19, 11, 5), 3 * 3600000);
  assert.equal(back2.startMs, at(19, 5));
  assert.equal(back2.charging.length, 2);
});

test('v3.4 calculate follow vs ignore: finish and cost differ', () => {
  const base = {
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    nominalKwh: 40, sohPct: 92, efficiencyPct: 90, capKw: 6.6,
    planId: 'ev', mode: 'start', timeMs: at(18, 22),
    carTimers: [{ id: 'timer1', start: '23:00', end: '07:00' }]
  };
  const follow = EVCalc.calculate({ ...base, timerBehaviour: 'follow' });
  const ignore = EVCalc.calculate({ ...base, timerBehaviour: 'ignore' });
  // Duration ~5.679h. Ignore: 22:00+5.679h. Follow: 23:00+5.679h.
  approx(follow.endMs - ignore.endMs, 3600000, 1);
  assert.equal(follow.pausedMs, 3600000);
  assert.equal(ignore.pausedMs, 0);
  assert.ok(follow.cost.segments.some(seg => seg.paused));
  assert.ok(!ignore.cost.segments.some(seg => seg.paused));
  // Follow avoids the 22:00-23:00 off-peak hour, so it is cheaper.
  assert.ok(follow.cost.totalDollars < ignore.cost.totalDollars);
  approx(follow.wallKwh, ignore.wallKwh);
  // Default behaviour is follow when timers are enabled.
  const dflt = EVCalc.calculate(base);
  assert.equal(dflt.timerBehaviour, 'follow');
  assert.equal(dflt.endMs, follow.endMs);
  // Finish-by follow: deadline 08:00 in gap -> finish 07:00.
  const fin = EVCalc.calculate({
    ...base, mode: 'finish', timeMs: at(19, 8), timerBehaviour: 'follow'
  });
  assert.equal(fin.endMs, at(19, 7));
});

test('v3.4 chargingElapsedMs and overtime only inside windows', () => {
  const timers = [{ id: 'timer1', start: '23:00', end: '07:00' }];
  assert.equal(
    EVCalc.chargingElapsedMs(timers, 'follow', at(18, 22), at(19, 1)),
    2 * 3600000);
  assert.equal(
    EVCalc.chargingElapsedMs(timers, 'ignore', at(18, 22), at(19, 1)),
    3 * 3600000);
  // Overtime 07:00-09:00 is outside the window: none accrues.
  assert.equal(
    EVCalc.overtimeCost('ev', at(19, 7), at(19, 9), 2.4, timers, 'follow'),
    null);
  const ot = EVCalc.overtimeCost('ev', at(19, 6), at(19, 9), 2.4,
    timers, 'follow');
  approx(ot.kwh, 2.4); // only 06:00-07:00 counts
});

test('v3.4 parseHistoryCsv: car_timer_behaviour column, old files ok', () => {
  const csv = 'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price,car_timer,car_timer_behaviour\r\n' +
    '2026-12-18,22:00,04:00,6.000,15,240,20.000,18.000,,,EV Add On,3.98,Timer 1 23:00-07:00,follow\r\n' +
    '2026-12-17,22:00,03:00,5.000,15,240,20.000,18.000,,,EV Add On,4.10,Timer 1 23:00-07:00,ignore\r\n';
  const out = EVCalc.parseHistoryCsv(csv);
  assert.equal(out.records[0].timerBehaviour, 'follow');
  assert.equal(out.records[1].timerBehaviour, 'ignore');
});

test('v3.4 rev01 window mode: fixed start+finish derives end %', () => {
  const r = EVCalc.calculate({
    initialPct: 30, amps: 10, volts: 240, nominalKwh: 40, sohPct: 92,
    efficiencyPct: 90, capKw: 6.6, planId: 'ev', mode: 'window',
    timeMs: at(19, 23), finishMs: at(20, 6)
  });
  approx(r.durationHours, 7);
  approx(r.energyBatteryKwh, 2.4 * 0.9 * 7);       // 15.12 kWh
  approx(r.endPct, 30 + (15.12 / 36.8) * 100);     // ~71.09%
  approx(r.pctGained, r.endPct - 30);
  approx(r.wallKwh, 16.8);
  approx(r.cost.totalDollars, (16.8 * 19.9172) / 100);
  approx(r.rangeKm, (15.12 / 15) * 100);
  assert.equal(r.fullAtMs, null);
  assert.equal(r.inputs.targetPct, Math.round(r.endPct * 100) / 100);
});

test('v3.4 rev01 window mode: caps at 100%, remainder idle no cost', () => {
  const r = EVCalc.calculate({
    initialPct: 90, amps: 15, volts: 240, planId: 'ev', mode: 'window',
    timeMs: at(19, 23), finishMs: at(20, 6)
  });
  assert.equal(r.endPct, 100);
  approx(r.energyBatteryKwh, 3.68);                // 10% of 36.8
  assert.ok(r.fullAtMs > at(19, 23) && r.fullAtMs < at(20, 1));
  approx(r.idleMs, at(20, 6) - r.fullAtMs, 1);
  approx(r.wallKwh, 3.6 * r.durationHours);
  assert.ok(r.cost.segments.some(seg => seg.idle && seg.costDollars === 0));
  approx(r.cost.totalDollars, (r.wallKwh * 19.9172) / 100);
});

test('v3.4 rev01 window mode: follow timer pauses, ignore counts all', () => {
  const base = {
    initialPct: 30, amps: 10, volts: 240, planId: 'ev', mode: 'window',
    timeMs: at(19, 22), finishMs: at(20, 7),
    carTimers: [{ id: 'timer1', start: '23:00', end: '07:00' }]
  };
  const follow = EVCalc.calculate({ ...base, timerBehaviour: 'follow' });
  const ignore = EVCalc.calculate({ ...base, timerBehaviour: 'ignore' });
  approx(follow.durationHours, 8);                 // 23:00-07:00 only
  assert.equal(follow.pausedMs, 3600000);
  approx(ignore.durationHours, 9);
  assert.equal(ignore.pausedMs, 0);
  assert.ok(follow.endPct < ignore.endPct);
  assert.ok(follow.cost.segments.some(seg => seg.paused));
});

test('v3.4 rev01 window mode: validation and cheapestStart null', () => {
  assert.throws(() => EVCalc.calculate({
    initialPct: 30, amps: 10, volts: 240, planId: 'ev', mode: 'window',
    timeMs: at(19, 23), finishMs: at(19, 22)
  }), /Finish time must be after/);
  assert.equal(EVCalc.cheapestStart({
    initialPct: 30, amps: 10, volts: 240, planId: 'ev', mode: 'window',
    timeMs: at(19, 23), finishMs: at(20, 6)
  }, at(19, 12)), null);
});

test('v3.5 per-timer follow/ignore: only followed restricts', () => {
  const base = { initialPct: 30, targetPct: 80, amps: 10, volts: 240,
    planId: 'ev', mode: 'start', timeMs: at(19, 22) };
  const mixed = EVCalc.calculate({ ...base, carTimers: [
    { id: 'timer1', start: '23:00', end: '06:00', behaviour: 'follow' },
    { id: 'timer2', start: '09:05', end: '14:55', behaviour: 'ignore' }] });
  assert.ok(mixed.pausedMs > 0);
  assert.equal(mixed.carTimers[1].behaviour, 'ignore');
  const bothIgnore = EVCalc.calculate({ ...base, carTimers: [
    { id: 'timer1', start: '23:00', end: '06:00', behaviour: 'ignore' },
    { id: 'timer2', start: '09:05', end: '14:55', behaviour: 'ignore' }] });
  assert.equal(bothIgnore.pausedMs, 0);
  assert.equal(bothIgnore.timerBehaviour, 'ignore');
  assert.equal(EVCalc.followedTimers(mixed.carTimers).length, 1);
});

test('v3.5 history CSV eco_mode + per-timer behaviour; old ok', () => {
  const csv = 'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price,car_timer,car_timer_behaviour,eco_mode\r\n' +
    '2026-12-19,23:05,05:55,6.833,10,240,16,14,16,180,EV Add On,3.50,"Timer 1 23:00-06:00; Timer 2 09:05-14:55","Timer 1: follow; Timer 2: ignore",eco\r\n' +
    '2026-12-18,23:05,05:55,6.833,10,240,16,14,,,EV Add On,3.50,,\r\n';
  const out = EVCalc.parseHistoryCsv(csv);
  assert.equal(out.records[0].ecoMode, 'eco');
  assert.equal(out.records[0].carTimers[0].behaviour, 'follow');
  assert.equal(out.records[0].carTimers[1].behaviour, 'ignore');
  assert.equal(out.records[1].ecoMode, null);
});

test('v3.5 calibration mode none excluded from eco stats and hints', () => {
  const st = EVCalc.calibrationStats([
    { atMs: at(18, 8), pct: 50, rangeKm: 150, mode: 'none',
      type: 'after', chargerKwh: 10, source: 'charge-log' },
    { atMs: at(18, 9), pct: 60, rangeKm: 180, mode: 'eco', type: 'daily' },
    { atMs: at(19, 9), pct: 70, rangeKm: 210, mode: 'eco', type: 'daily' }
  ], { usableKwh: 34.8, nominalKwh: 40, efficiencyPct: 90 });
  assert.equal(st.eco.samples, 2);
  assert.equal(st.non.samples, 0);
  assert.equal(st.kwhHints.length, 0);
  const parsed = EVCalc.parseCalibrationCsv(
    'date,time,battery_pct,range_left_km,mode,type,charger_kwh,note,start_pct\r\n' +
    '2026-12-19,23:30,55,,none,after,3.4,,\r\n');
  assert.equal(parsed.entries[0].mode, 'none');
});

test('v3.6 liveSoFar: band cost, follow pause, waiting zero, overtime', () => {
  // 2.4kW 20:00->23:30 EV: 1h peak + 2h offpeak + 0.5h super
  const live = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 20),
    nowMs: at(19, 23, 30), wallPowerKw: 2.4, efficiencyPct: 90 });
  approx(live.wallKwh, 8.4); approx(live.batteryKwh, 7.56);
  approx(live.costDollars,
    2.4 * (55.3253 + 2 * 24.3431 + 0.5 * 19.9172) / 100);
  // Follow timer 23:00-06:00: 22:00->01:00 counts only 23:00-01:00
  const paused = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 22),
    nowMs: at(20, 1), wallPowerKw: 2.4, efficiencyPct: 90,
    carTimers: [{ id: 'timer1', start: '23:00', end: '06:00', behaviour: 'follow' }] });
  approx(paused.wallKwh, 4.8); assert.equal(paused.pausedMs, 3600000);
  approx(paused.costDollars, 4.8 * 19.9172 / 100);
  // Ignore counts all
  const ign = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 22),
    nowMs: at(20, 1), wallPowerKw: 2.4, efficiencyPct: 90,
    carTimers: [{ id: 'timer1', start: '23:00', end: '06:00', behaviour: 'ignore' }] });
  approx(ign.wallKwh, 7.2);
  // Scheduled waiting
  const wait = EVCalc.liveSoFar({ planId: 'ev', startMs: at(20, 1),
    nowMs: at(19, 23), wallPowerKw: 2.4, efficiencyPct: 90 });
  assert.equal(wait.started, false); approx(wait.costDollars, 0);
});

test('v3.7 manual pause: elapsed/live/predicted exclude paused time', () => {
  const H = 3600000;
  const pauses = [{ startMs: at(19, 23), endMs: at(20, 0) }]; // 1h pause
  // Elapsed 22:00->02:00 minus 1h pause = 3h charging
  assert.equal(EVCalc.chargingElapsedMs([], 'follow', at(19, 22), at(20, 2),
    pauses, null), 3 * H);
  // Open pause freezes: 22:00->02:00 paused since 23:00 = 1h charging,
  // and stays 1h however far "now" moves.
  assert.equal(EVCalc.chargingElapsedMs([], 'follow', at(19, 22), at(20, 2),
    [], at(19, 23)), 1 * H);
  assert.equal(EVCalc.chargingElapsedMs([], 'follow', at(19, 22), at(20, 5),
    [], at(19, 23)), 1 * H);
  // Live so far: 2.4kW, 22:00->02:00 with 23:00-00:00 paused.
  // Charging 22-23 off-peak, 00-02 super: wall 7.2kWh.
  const live = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 22),
    nowMs: at(20, 2), wallPowerKw: 2.4, efficiencyPct: 90,
    pauseIntervals: pauses });
  approx(live.wallKwh, 7.2); approx(live.batteryKwh, 6.48);
  assert.equal(live.manualPausedMs, H);
  approx(live.costDollars, 2.4 * (24.3431 + 2 * 19.9172) / 100);
  // While paused live freezes at the pause moment.
  const frozen1 = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 22),
    nowMs: at(20, 1), wallPowerKw: 2.4, efficiencyPct: 90,
    pausedSinceMs: at(19, 23) });
  const frozen2 = EVCalc.liveSoFar({ planId: 'ev', startMs: at(19, 22),
    nowMs: at(20, 4), wallPowerKw: 2.4, efficiencyPct: 90,
    pausedSinceMs: at(19, 23) });
  approx(frozen1.wallKwh, 2.4); approx(frozen2.wallKwh, frozen1.wallKwh);
  approx(frozen2.costDollars, frozen1.costDollars);
  // Predicted finish shifts by the pause: 30%->80% of 36.8kWh usable at
  // 3.24kW battery = 5.679h charging from 22:00; +1h pause => +1h finish.
  const base = { fromPct: 30, toPct: 80, fromMs: at(19, 22),
    usableKwh: 36.8, wallPowerKw: 3.6, efficiencyPct: 90 };
  const noPause = EVCalc.predictedMilestoneMs(base);
  const withPause = EVCalc.predictedMilestoneMs(
    { ...base, pauseIntervals: pauses });
  approx(withPause - noPause, H, 1);
  // While paused (since 23:00), projected finish moves with now so the
  // countdown (finish - now) is frozen.
  const p1 = EVCalc.predictedMilestoneMs(
    { ...base, pausedSinceMs: at(19, 23), nowMs: at(20, 0) });
  const p2 = EVCalc.predictedMilestoneMs(
    { ...base, pausedSinceMs: at(19, 23), nowMs: at(20, 2) });
  approx(p2 - at(20, 2), p1 - at(20, 0), 1);
  // Manual pause + followed car timer combine (no double-count overlap):
  // timer 23:00-06:00, manual pause 23:30-00:30, window 22:00->02:00
  // charging = 23:00-23:30 + 00:30-02:00 = 2h.
  assert.equal(EVCalc.chargingElapsedMs(
    [{ id: 'timer1', start: '23:00', end: '06:00', behaviour: 'follow' }],
    'follow', at(19, 22), at(20, 2),
    [{ startMs: at(19, 23, 30), endMs: at(20, 0, 30) }], null), 2 * H);
  // Overtime excludes manual pause.
  const ot = EVCalc.overtimeCost('ev', at(20, 0), at(20, 2), 2.4, [],
    'follow', [{ startMs: at(20, 0, 30), endMs: at(20, 1, 30) }], null);
  approx(ot.kwh, 2.4); // only 1h of the 2h overtime was charging
  // Calibration segment hours exclude manual pause.
  const cal = EVCalc.calibrationEstimate({ initialPct: 30,
    startMs: at(19, 22), usableKwh: 36.8, wallPowerKw: 3.6,
    nominalKwh: 40, efficiencyPct: 90,
    milestones: [{ pct: 50, atMs: at(20, 1) }],
    pauseIntervals: pauses });
  approx(cal.durationHours, 2); // 22:00->01:00 minus 1h pause
  approx(cal.segments[0].durationHours, 2);
});

test('v3.7 history CSV paused_minutes round-trip; old CSV ok', () => {
  const parsed = EVCalc.parseHistoryCsv(
    'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,charger_kwh,range_left_km,plan,price,car_timer,car_timer_behaviour,eco_mode,paused_minutes\r\n' +
    '2026-12-19,22:00,02:00,4.000,10,240,7.200,6.480,,,EV Add On,1.54,,,non,60.00\r\n');
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].pausedMs, 3600000);
  const old = EVCalc.parseHistoryCsv(
    'date,start,end,duration_hours,amps,volts,wall_kwh,battery_kwh,plan,price\r\n' +
    '2026-12-19,22:00,02:00,4.000,10,240,7.200,6.480,EV Add On,1.54\r\n');
  assert.equal(old.records[0].pausedMs, 0);
});

test('v3.7 temperature bands, advice, Open-Meteo parse, cool-down', () => {
  assert.equal(EVCalc.tempBand(29.9), 'green');
  assert.equal(EVCalc.tempBand(30), 'amber');
  assert.equal(EVCalc.tempBand(35), 'amber');
  assert.equal(EVCalc.tempBand(35.1), 'red');
  assert.equal(EVCalc.tempAdvice(25), 'ideal');
  assert.equal(EVCalc.tempAdvice(17), 'ok');
  assert.equal(EVCalc.tempAdvice(33), 'ok');
  assert.equal(EVCalc.tempAdvice(38), 'caution');
  assert.equal(EVCalc.tempAdvice(41), 'avoid');
  assert.equal(EVCalc.tempAdvice(10), 'cold');
  const wx = EVCalc.parseOpenMeteo({
    utc_offset_seconds: 28800, timezone: 'Australia/Perth',
    current: { time: '2026-12-20T14:15', temperature_2m: 36.2 },
    hourly: {
      time: ['2026-12-20T14:00', '2026-12-20T15:00', '2026-12-20T16:00',
        '2026-12-20T21:00', '2026-12-20T22:00'],
      temperature_2m: [36, 37, 35, 31, 29]
    }
  });
  approx(wx.currentC, 36.2);
  assert.equal(wx.hourly.length, 5);
  // 14:00 Perth = 06:00 UTC
  assert.equal(wx.hourly[0].atMs, Date.UTC(2026, 11, 20, 6, 0));
  approx(EVCalc.tempAtMs(wx.hourly, wx.hourly[0].atMs + 1800000), 36.5);
  assert.equal(EVCalc.tempAtMs(wx.hourly, wx.hourly[0].atMs - 7200000), null);
  const cool = EVCalc.tonightCooldown(wx.hourly,
    Date.UTC(2026, 11, 20, 6, 15), 36.2, 30);
  assert.equal(cool.alreadyCool, false);
  assert.equal(cool.atMs, wx.hourly[4].atMs);
  const already = EVCalc.tonightCooldown(wx.hourly,
    Date.UTC(2026, 11, 20, 6, 15), 28, 30);
  assert.equal(already.alreadyCool, true);
  assert.equal(EVCalc.parseOpenMeteo(null), null);
  assert.equal(EVCalc.parseOpenMeteo({}), null);
  const pc = EVCalc.perthPostcodeCoords('6000');
  approx(pc.lat, -31.9522); assert.equal(pc.label, 'Perth');
  assert.equal(EVCalc.perthPostcodeCoords('2000'), null);
  assert.equal(EVCalc.perthPostcodeCoords('abc'), null);
});

test('v3.7 rev01 regression: ken Timer1 09:05-14:47 + Timer2 23:05-05:50 direction/union', () => {
  const timers = [
    { id: 'timer1', label: 'Timer 1', start: '09:05', end: '14:47', behaviour: 'follow' },
    { id: 'timer2', label: 'Timer 2', start: '23:05', end: '05:50', behaviour: 'follow' }
  ];
  // Same-day window stays same-day (not reversed to overnight).
  const t1 = EVCalc.timerWindowInstances(timers[0], at(20, 0), at(21, 0))
    .filter(w => w.startMs === at(20, 9, 5));
  assert.equal(t1.length, 1);
  assert.equal(t1[0].endMs, at(20, 14, 47));
  // Overnight window crosses midnight in the right direction.
  const t2 = EVCalc.timerWindowInstances(timers[1], at(20, 12), at(21, 12))
    .filter(w => w.startMs === at(20, 23, 5));
  assert.equal(t2.length, 1);
  assert.equal(t2[0].endMs, at(21, 5, 50));
  // Union: 14:00 + 2h charging = 47m to 14:47, pause to 23:05,
  // remaining 73m ends 00:18 next day.
  const sched = EVCalc.timerScheduleForward(timers, at(20, 14), 2 * 3600000);
  assert.equal(sched.charging[0].startMs, at(20, 14));
  assert.equal(sched.charging[0].endMs, at(20, 14, 47));
  assert.equal(sched.charging[1].startMs, at(20, 23, 5));
  assert.equal(sched.endMs, at(21, 0, 18));
  assert.equal(sched.pausedMs, (8 * 60 + 18) * 60000);
  // Calculate preserves direction and charges inside Timer 2 at
  // super off-peak with no pause (23:05 start, ~3.22h).
  const r = EVCalc.calculate({ initialPct: 30, targetPct: 50, amps: 10,
    volts: 240, nominalKwh: 40, sohPct: 87, efficiencyPct: 90,
    planId: 'ev', mode: 'start', timeMs: at(20, 23, 5),
    carTimers: timers });
  assert.deepEqual(r.carTimers.map(t => t.start + '-' + t.end),
    ['09:05-14:47', '23:05-05:50']);
  assert.equal(r.pausedMs, 0);
  assert.equal(r.actualStartMs, at(20, 23, 5));
  approx(r.cost.totalDollars, r.wallKwh * 19.9172 / 100, 1e-9);
  // Plug in during the afternoon gap: actual start waits for Timer 2.
  const gap = EVCalc.calculate({ initialPct: 30, targetPct: 50, amps: 10,
    volts: 240, nominalKwh: 40, sohPct: 87, efficiencyPct: 90,
    planId: 'ev', mode: 'start', timeMs: at(20, 15), carTimers: timers });
  assert.equal(gap.actualStartMs, at(20, 23, 5));
  assert.ok(gap.pausedMs > 0);
});

/* v3.7 rev02 UI contract (static checks; behaviour is covered by
   the jsdom smoke run at build time): independent collapse
   controls, one-row four-field timers in start->end order,
   throttled slider renders, version/stamp. */
import { readFileSync } from 'node:fs';
const readWww = (f) => readFileSync(new URL('../www/' + f, import.meta.url), 'utf8');

test('v3.7 rev02: Result/timeline/timers collapse independently, remembered', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  for (const id of ['calcResultToggle', 'calcTimelineToggle', 'calcTimersToggle',
    'chargeResultToggle', 'chargeTimelineToggle', 'chargeTimersToggle',
    'calcResultBody', 'calcTimelineBody', 'calcTimersBody',
    'chargeResultBody', 'chargeTimelineBody', 'chargeTimersBody',
    'calcTimerSummary', 'chargeTimerSummary']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  // Separate keys per section per page, persisted in localStorage.
  for (const key of ['calcResult', 'calcTimeline', 'calcTimers',
    'chargeResult', 'chargeTimeline', 'chargeTimers']) {
    assert.ok(app.includes(key + ':'), key);
  }
  assert.ok(app.includes("COLLAPSE_KEY = 'ev-calc-collapse-v1'"));
  assert.ok(app.includes('saveJson(COLLAPSE_KEY, current)'));
  // Collapsed timers summary = both timers, windows + tick
  // behaviour (v4.1 ticks replace Follow/Ignore radios).
  assert.ok(app.includes('timersLabel(timersOf(page))'));
  // Result body and timeline body are siblings, not nested, so
  // collapsing one cannot hide the other (Calc card). v3.10 puts
  // the Charging timeline ABOVE Result on both pages.
  const calcCard = html.slice(html.indexOf('id="resultCard"'),
    html.indexOf('id="remindBtn"'));
  assert.ok(calcCard.indexOf('id="calcTimelineToggle"') <
    calcCard.indexOf('id="calcResultToggle"'));
  assert.ok(calcCard.indexOf('id="calcTimelineBody"') >
    calcCard.indexOf('id="calcTimelineToggle"'));
  assert.ok(calcCard.indexOf('id="calcResultBody"') >
    calcCard.indexOf('id="calcResultToggle"'));
  const chargeCard = html.slice(html.indexOf('id="chargeResultCard"'),
    html.indexOf('id="chargeBtn"'));
  assert.ok(chargeCard.indexOf('id="chargeTimelineToggle"') <
    chargeCard.indexOf('id="chargeResultToggle"'));
});

test('v3.7 rev02: four timer fields one row, T1 start-end T2 start-end order', () => {
  const html = readWww('index.html');
  const css = readWww('style.css');
  const rows = html.split('class="timer-times-row"').slice(1);
  assert.equal(rows.length, 2); // Calc, Charge (v3.11 Settings = shared sliders)
  const orders = [
    ['calcT1StartHour', 'calcT1EndHour', 'calcT2StartHour', 'calcT2EndHour'],
    ['ct1StartHour', 'ct1EndHour', 'ct2StartHour', 'ct2EndHour']
  ];
  rows.forEach((row, i) => {
    const idx = orders[i].map((id) => row.indexOf('id="' + id + '"'));
    assert.ok(idx.every((v) => v >= 0), orders[i].join(','));
    assert.deepEqual([...idx].sort((a, b) => a - b), idx,
      'start->end order row ' + i);
  });
  // Compact shrinkable slots (no phone overflow) + full-width
  // enlarged picker slot.
  assert.ok(css.includes('.timer-time-slot { flex: 1 1 0; min-width: 0; }'));
  assert.ok(css.includes('.timer-time-slot.picker-open { flex: 1 1 100%; }'));
  const app = readWww('app.js');
  assert.ok(app.includes("slot.classList.toggle('picker-open', open)"));
});

test('v3.7 rev02: slider drag throttles heavy render, label immediate', () => {
  const app = readWww('app.js');
  assert.ok(app.includes('SLIDER_DEBOUNCE_MS = 140'));
  assert.ok(app.includes('scheduleSliderRender(ids[2])'));
  assert.ok(app.includes('flushSliderRender(ids[2])')); // release flush
  assert.ok(app.includes('syncPctValueLabel(ids[1])')); // immediate %
  // Slider input must not call the heavy renders directly any more.
  assert.ok(!app.includes("['initialPctRange', 'initialPct', render]"));
});

test('v4.1r5: version 4.1r5 / stamp 20261223-04-01-r05', () => {
  assert.equal(
    EVCalc.buildStamp(new Date(2026, 11, 22).getTime(), 4, 2, 0),
    '20261222-04-02');
  assert.equal(
    EVCalc.buildStamp(new Date(2026, 11, 22).getTime(), 4, 1, 2),
    '20261222-04-01-r02');
  assert.ok(readWww('index.html').includes('20261223-04-01-r05'));
  assert.ok(!readWww('index.html').includes('r00'));
  assert.ok(readWww('index.html').includes('04-01-r05'));
  assert.ok(readWww('app.js').includes('4, 1, 5'));
  const pkg = JSON.parse(readFileSync(
    new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '4.1r5');
  assert.equal(pkg.versionCode, 43);
});

test('v3.8 car models: mainstream list, Leaf ZE1 40 default unchanged', () => {
  const ids = EVCalc.CAR_MODELS.map((m) => m.id);
  for (const id of ['leaf-ze1-40', 'leaf-62', 'tesla-model-3',
    'tesla-model-y', 'byd-atto-3', 'byd-dolphin', 'byd-seal',
    'hyundai-kona', 'hyundai-ioniq-5', 'kia-ev6', 'kia-niro',
    'mg4', 'geely-ex5', 'zeekr-x', 'custom']) {
    assert.ok(ids.includes(id), id);
  }
  const leaf = EVCalc.carModelById('leaf-ze1-40');
  assert.equal(leaf.nominalKwh, 40);
  assert.equal(leaf.capKw, 6.6);
  assert.equal(leaf.consumptionKwhPer100km, 15);
  assert.equal(leaf.carName, 'Nissan Leaf ZE1');
  // Defaults still ken's Leaf + Synergy EV Add On, untouched.
  assert.equal(EVCalc.DEFAULTS.carModel, 'leaf-ze1-40');
  assert.equal(EVCalc.DEFAULTS.providerId, 'synergy');
  assert.equal(EVCalc.DEFAULTS.planId, 'ev');
  assert.equal(EVCalc.DEFAULTS.nominalKwh, 40);
  assert.equal(EVCalc.DEFAULTS.capKw, 6.6);
  assert.equal(EVCalc.DEFAULTS.consumptionKwhPer100km, 15);
  // Every real model auto-fills all three values; Custom none.
  for (const m of EVCalc.CAR_MODELS) {
    if (m.id === 'custom') {
      assert.equal(m.nominalKwh, null);
    } else {
      assert.ok(m.nominalKwh > 0 && m.capKw > 0 &&
        m.consumptionKwhPer100km > 0, m.id);
    }
  }
  assert.equal(EVCalc.carModelById('nope'), null);
});

test('v3.8 provider: Synergy rates unchanged, Custom flat rate prices', () => {
  // Synergy segments/rates byte-for-byte the pre-v3.8 values.
  assert.equal(EVCalc.PLANS.a1.segments[0].rateCents, 33.2621);
  assert.equal(EVCalc.PLANS.midday.segments[1].rateCents, 8.8520);
  assert.equal(EVCalc.PLANS.ev.segments[0].rateCents, 19.9172);
  assert.equal(EVCalc.PLANS.ev.provider, 'synergy');
  assert.deepEqual(EVCalc.PROVIDERS.map((x) => x.id),
    ['synergy', 'custom']);
  // planFor clones Custom with the user rate, leaves Synergy alone.
  assert.equal(EVCalc.planFor('custom', 25).segments[0].rateCents, 25);
  assert.equal(EVCalc.planFor('ev', 25), EVCalc.PLANS.ev);
  assert.equal(EVCalc.planFor('nope', 25), null);
  // Flat cost: 2 kW x 3 h = 6 kWh at 20c = $1.20, any time of day.
  const c = EVCalc.costForWindow('custom', at(20, 15), at(20, 18), 2, 20);
  approx(c.totalDollars, 1.2);
  assert.equal(c.breakdown.length, 1);
  assert.equal(c.breakdown[0].label, 'Custom flat rate');
  // calculate() threads the rate (incl. window + cheapest paths).
  const r = EVCalc.calculate({ planId: 'custom', customRateCents: 20,
    mode: 'start', timeMs: at(20, 23) });
  approx(r.cost.totalDollars, r.wallKwh * 0.2, 1e-9);
  const w = EVCalc.calculate({ planId: 'custom', customRateCents: 10,
    mode: 'window', timeMs: at(20, 23), finishMs: at(21, 7) });
  approx(w.cost.totalDollars, w.wallKwh * 0.1, 1e-9);
  // Invalid custom rate is a validation error, not a silent price.
  assert.throws(() => EVCalc.calculate({ planId: 'custom',
    customRateCents: 0, mode: 'start', timeMs: at(20, 23) }),
    /Custom flat rate/);
  // liveSoFar + overtime honour the snapshot rate.
  const live = EVCalc.liveSoFar({ planId: 'custom', customRateCents: 50,
    startMs: at(20, 23), nowMs: at(21, 0), wallPowerKw: 2,
    efficiencyPct: 90, carTimers: [] });
  approx(live.costDollars, 1.0); // 2 kWh x 50c
  const ot = EVCalc.overtimeCost('custom', at(21, 6), at(21, 7), 2,
    [], 'follow', [], null, 50);
  approx(ot.costDollars, 1.0);
});

test('v3.8 UI: calibration wheel-only, Calc time second row, settings', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  const css = readWww('style.css');
  // Item 1: only calHour is wheel-only; panel parts conditional.
  assert.ok(app.includes("var wheelOnly = hourEl.id === 'calHour';"));
  assert.ok(app.includes("' wheel-only'"));
  assert.ok(app.includes('(wheelOnly ?'));
  assert.ok(css.includes('.combined-picker.wheel-only .picker-timeline'));
  assert.ok(css.includes('.combined-picker.wheel-only .picker-legend'));
  // Item 3: both Calc pickers (Start/Finish + Start+Finish finish)
  // carry calc-timepicker; CSS puts picker full width on row 2.
  // v3.10 adds the Charge picker too (3 total).
  assert.equal(html.split('timepicker calc-timepicker').length - 1, 3);
  assert.ok(css.includes(
    '.timepicker .timepicker-row { grid-template-columns: 1fr; }'));
  assert.ok(css.includes('.timepicker .picker-compact { width: 100%; }'));
  // Item 2: Settings selects + persistence + header feeding.
  for (const id of ['carModel', 'providerId', 'customRateCents']) {
    assert.ok(html.includes('id="' + id + '"'), id);
    assert.ok(app.includes("'" + id + "'"), id + ' in FIELDS');
  }
  assert.ok(app.includes('function applyCarModel()'));
  assert.ok(app.includes('function syncProviderUI()'));
  assert.ok(app.includes("t('planCustom')")); // header tail
  // Upgrade inference preserves pre-v3.8 tweaked values as Custom.
  assert.ok(app.includes("values.carModel = isLeaf ? 'leaf-ze1-40' : 'custom';"));
  // Custom plan option on the shared Settings select and the
  // History-edit select (v4.1r2: Calc/Charge share one plan).
  assert.equal(html.split('value="custom" data-i18n="planCustom"').length - 1, 2);
});

test('v3.9 odometerSummary: unset / latest / none yet / negative', () => {
  const d = (day) => new Date(2026, 11, day, 12, 0).getTime();
  // Unset initial (blank km or no date) -> not ok, no fake numbers.
  assert.equal(EVCalc.odometerSummary(null, [], d(21)).ok, false);
  assert.equal(EVCalc.odometerSummary(
    { km: NaN, dateMs: d(1) }, [], d(21)).ok, false);
  assert.equal(EVCalc.odometerSummary(
    { km: 70000, dateMs: NaN }, [], d(21)).ok, false);
  // Latest reading wins by date; total + calendar days owned.
  const sum = EVCalc.odometerSummary(
    { km: 70000, dateMs: d(1) },
    [{ odometerKm: 70200, endMs: d(10) },
     { odometerKm: 70500, endMs: d(21) },
     { odometerKm: null, endMs: d(21) },
     { odometerKm: 69900, endMs: new Date(2026, 10, 30).getTime() }],
    d(21));
  assert.equal(sum.ok, true);
  assert.equal(sum.latestKm, 70500);
  assert.equal(sum.totalKm, 500);
  assert.equal(sum.daysOwned, 20);
  assert.equal(sum.daysTo, 'latest');
  assert.equal(sum.negative, false);
  // No later reading yet: initial only, days counted to today.
  const none = EVCalc.odometerSummary(
    { km: 70000, dateMs: d(1) }, [{ odometerKm: null, endMs: d(5) }],
    d(21));
  assert.equal(none.latestKm, null);
  assert.equal(none.totalKm, null);
  assert.equal(none.daysOwned, 20);
  assert.equal(none.daysTo, 'today');
  // Latest below initial: flagged, no negative total shown.
  const neg = EVCalc.odometerSummary(
    { km: 70000, dateMs: d(1) },
    [{ odometerKm: 69500, endMs: d(21) }], d(21));
  assert.equal(neg.negative, true);
  assert.equal(neg.totalKm, null);
  assert.equal(neg.daysOwned, 20);
});

test('v3.9 eff>100%: record kept, Apply eff+SoH blocked', () => {
  // Implied efficiency of the form entry (usable 34.8 kWh):
  // 33% -> 89.02% with 17.9 kWh from the wall is over 100%.
  const eff = EVCalc.calibrationEntryEfficiency({
    startPct: 33, pct: 89.02, chargerKwh: 17.9, usableKwh: 34.8 });
  assert.ok(eff > 100, String(eff));
  assert.equal(EVCalc.calibrationEntryEfficiency({
    startPct: null, pct: 89, chargerKwh: 17.9, usableKwh: 34.8 }), null);
  // Even a plausible-looking SoH must not Apply when eff > 100%.
  const sanity = EVCalc.calibrationSanity({
    efficiencyPct: eff, sohEstimatePct: 87, currentSohPct: 87 });
  assert.equal(sanity.efficiencyOk, false);
  assert.equal(sanity.sohOk, false);
  assert.equal(sanity.ok, false);
  // The entry itself still exists as a record: stats still surface
  // its hint (with the warning), nothing is dropped.
  const stats = EVCalc.calibrationStats([{
    atMs: at(18, 6, 43), pct: 89.02, rangeKm: 238, mode: 'non',
    type: 'after', chargerKwh: 17.9, startPct: 33
  }], { usableKwh: 34.8, nominalKwh: 40, efficiencyPct: 90 });
  assert.equal(stats.kwhHints.length, 1);
  assert.ok(stats.kwhHints[0].efficiencyPct > 100);
});

test('v3.9 history CSV odometer_km round-trip; old CSV still imports', () => {
  const header = 'date,start,end,duration_hours,amps,volts,wall_kwh,' +
    'battery_kwh,charger_kwh,range_left_km,plan,price,car_timer,' +
    'car_timer_behaviour,eco_mode,paused_minutes,odometer_km';
  const row = '2026-12-20,23:05,05:50,6.75,10,240,16.2,14.58,16.2,' +
    '210,EV Add On,3.23,,,non,0,70500';
  const out = EVCalc.parseHistoryCsv(header + '\r\n' + row + '\r\n');
  assert.equal(out.records.length, 1);
  assert.equal(out.records[0].odometerKm, 70500);
  // Blank odometer stays null.
  const blank = EVCalc.parseHistoryCsv(
    header + '\r\n' + row.replace(',70500', ',') + '\r\n');
  assert.equal(blank.records[0].odometerKm, null);
  // Negative odometer invalidates the row.
  const neg = EVCalc.parseHistoryCsv(
    header + '\r\n' + row.replace(',70500', ',-5') + '\r\n');
  assert.equal(neg.records.length, 0);
  assert.equal(neg.invalid, 1);
  // Pre-v3.9 CSV (no odometer column) imports with null.
  const oldHeader = header.replace(',odometer_km', '');
  const oldRow = row.replace(',70500', '');
  const old = EVCalc.parseHistoryCsv(oldHeader + '\r\n' + oldRow + '\r\n');
  assert.equal(old.records.length, 1);
  assert.equal(old.records[0].odometerKm, null);
});

test('v3.9 UI: rotation, odometer fields, commented totals, cal live', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  for (const id of ['rotationMode', 'initialOdometerKm',
    'initialOdometerDate', 'reviewOdometerKm', 'editOdometerKm',
    'historyOdometer', 'calEffWarning', 'calLiveHint']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  // Settings order: car model row, battery capacity own row, car
  // name, then initial odometer under the car name.
  const order = ['id="carModel"', 'id="nominalKwh"', 'id="carName"',
    'id="initialOdometerKm"', 'id="initialOdometerDate"'];
  const idx = order.map((x) => html.indexOf(x));
  assert.ok(idx.every((v) => v >= 0));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx);
  assert.equal(html.split('id="nominalKwh"').length - 1, 1);
  // Rotation persisted + applied; default Auto.
  assert.ok(app.includes("'rotationMode'"));
  assert.ok(app.includes("rotationMode: 'auto'"));
  assert.ok(app.includes('applyRotation(); // v3.9'));
  assert.ok(app.includes("registerPlugin('ScreenOrientation')"));
  assert.ok(app.includes('screen.orientation'));
  // History totals/monthly commented out, not rendered; odometer
  // summary renders instead.
  const histTop = html.slice(html.indexOf('id="historyOdometer"'),
    html.indexOf('id="historyEdit"'));
  assert.ok(histTop.includes('<!--'));
  assert.ok(histTop.indexOf('<!--') <
    histTop.indexOf('id="historyTotals"'));
  assert.ok(app.includes('renderHistoryOdometer(history);'));
  assert.ok(app.includes('//   function monthlyTotals(history)'));
  // Calibration live time stops on manual edit, fresh form live.
  assert.ok(app.includes('var calTimeEdited = false;'));
  assert.ok(app.includes('calTimeEdited = true;'));
  assert.ok(app.includes('setInterval(tickCalLiveTime, 1000);'));
  // CSV export carries the new column.
  assert.ok(app.includes('paused_minutes,odometer_km'));
});

test('v3.10 UI: layout order, battery dropdown, shared timeline, Eco', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  const css = readWww('style.css');
  const orderOf = (page, ids) => {
    const seg = html.slice(html.indexOf(page));
    const idx = ids.map((id) => seg.indexOf('id="' + id + '"'));
    assert.ok(idx.every((v) => v >= 0), ids.join(','));
    assert.deepEqual([...idx].sort((a, b) => a - b), idx, ids.join('>'));
  };
  // v4.2: plan/prep/voltage moved to Settings; Calc + Charge keep
  // car timer, current, battery, time order.
  orderOf('id="pageCalculator"', ['calcTimersToggle', 'amps',
    'initialPct', 'timeLabel']);
  orderOf('id="pageCharge"', ['chargeTimersToggle', 'cAmps',
    'cInitialPct', 'cTimeLabel']);
  orderOf('id="pageSettings"', ['planId', 'prepMinutes',
    'voltsSelect']);
  assert.ok(html.includes('id="amps"'));
  // v4.1r2: ONE shared plan/prep/voltage set, no Charge copies.
  for (const id of ['cPlanId', 'cPrepMinutes', 'cVoltsSelect',
    'cVolts']) {
    assert.ok(!html.includes('id="' + id + '"'), id);
    assert.ok(!app.includes(id), id);
  }
  for (const id of ['planId', 'prepMinutes', 'voltsSelect']) {
    assert.equal(html.split('id="' + id + '"').length - 1, 1, id);
  }
  // Battery capacity: own dropdown + Custom input, persisted,
  // model auto-fill syncs it, changing it never touches model.
  for (const id of ['batteryCapacity', 'nominalCustomField',
    'nominalKwh']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(app.includes("'batteryCapacity'"));
  assert.ok(app.includes('function populateBatteryCapacities()'));
  assert.ok(app.includes('function syncBatteryCapacityUI(keepCustom)'));
  assert.ok(app.includes('BATTERY_PRESETS'));
  const battChange = app.slice(
    app.indexOf("$('batteryCapacity').addEventListener"));
  assert.ok(!battChange.slice(0, 400).includes('carModel'));
  // Shared Start+Finish timeline: bar handles, dim outside,
  // hatch, wheel sync, overnight normalize, presets unchanged.
  for (const id of ['sharedWindowPicker', 'sharedWindowBar',
    'sharedStartBtn', 'sharedFinishBtn', 'sharedWheelHours',
    'sharedWheelMins', 'sharedWindowInfo']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(app.includes('function initSharedWindowPicker()'));
  assert.ok(app.includes('function normalizeWindowFinish()'));
  assert.ok(app.includes('shared-handle-start'));
  assert.ok(app.includes('shared-dim'));
  assert.ok(app.includes('shared-hatch'));
  assert.ok(css.includes('.shared-window-bar'));
  assert.ok(css.includes('touch-action: none'));
  // Calibration defaults Eco; existing-entry edit keeps its mode.
  assert.ok(app.includes("$('calMode').value = 'eco';"));
  assert.ok(app.includes(
    "$('calMode').value = e.mode === 'eco' ? 'eco' : 'non';"));
  const calModeHtml = html.slice(html.indexOf('id="calMode"'),
    html.indexOf('id="calType"'));
  assert.ok(calModeHtml.indexOf('value="eco"') <
    calModeHtml.indexOf('value="non"'));
  // Finish review still defaults to last-used mode.
  assert.ok(app.includes("$('reviewEcoMode').value = lastEcoMode();"));
});

/* ---- v3.11 History statistics ---- */
test('historyStats avg cost/km is weighted total cost / total km', () => {
  const now = at(22, 12);
  const hist = [
    // 15 kWh into battery @15kWh/100km = 100 km, $3.00 => 3c/km
    { startMs: at(20, 23), endMs: at(21, 5), batteryKwh: 15,
      wallKwh: 16.7, costDollars: 3 },
    // 7.5 kWh = 50 km, $3.00 => 6c/km; weighted avg = 600c/150km=4
    { startMs: at(21, 23), endMs: at(22, 2), batteryKwh: 7.5,
      wallKwh: 8.3, costDollars: 3 }
  ];
  const s = EVCalc.historyStats({ history: hist,
    consumptionKwhPer100km: 15, metric: 'costPerKm',
    timeframe: 'week', nowMs: now });
  approx(s.avgCostPerKmCents, 4);
  approx(s.totalKmAdded, 150);
  assert.equal(s.sessions, 2);
  assert.equal(s.buckets.length, 7);
  const vals = s.buckets.filter(b => b.value !== null)
    .map(b => Math.round(b.value * 100) / 100);
  assert.deepEqual(vals, [3, 6]);
});

test('historyStats timeframes bucket counts + all monthly', () => {
  const now = at(22, 12);
  const hist = [{ startMs: new Date(2026, 8, 10).getTime(),
    batteryKwh: 15, costDollars: 3 }];
  for (const [tf, n] of [['week', 7], ['month', 10], ['year', 12]]) {
    const s = EVCalc.historyStats({ history: hist, metric: 'costPerKm',
      timeframe: tf, nowMs: now });
    assert.equal(s.buckets.length, n, tf);
  }
  const all = EVCalc.historyStats({ history: hist,
    metric: 'costPerKm', timeframe: 'all', nowMs: now });
  assert.equal(all.buckets.length, 4); // Sep, Oct, Nov, Dec 2026
  approx(all.buckets[0].value, 3);
});

test('historyStats SoH / mileage / range points + sanity filters', () => {
  const now = at(22, 12);
  const hist = [
    { startMs: at(18, 23), endMs: at(19, 5), batteryKwh: 15,
      costDollars: 3, calibratedSohPct: 87.5, odometerKm: 70100,
      finalPct: 80, rangeLeftKm: 176 },
    { startMs: at(20, 23), endMs: at(21, 5), batteryKwh: 15,
      costDollars: 3, calibratedSohPct: 200, odometerKm: null }
  ];
  const cal = [
    { atMs: at(19, 6), pct: 80, rangeKm: 180, mode: 'eco' },
    { atMs: at(20, 6), pct: 50, rangeKm: 999, mode: 'none' }
  ];
  const soh = EVCalc.historyStats({ history: hist, calibration: cal,
    metric: 'soh', timeframe: 'all', nowMs: now,
    nominalKwh: 40, usableKwh: 36.8, efficiencyPct: 90 });
  assert.deepEqual(soh.points.map(p => p.value), [87.5]);
  const miles = EVCalc.historyStats({ history: hist,
    metric: 'mileage', timeframe: 'all', nowMs: now,
    initialOdometer: { km: 69500, dateMs: at(17, 9) } });
  assert.deepEqual(miles.points.map(p => p.value), [69500, 70100]);
  const r80 = EVCalc.historyStats({ history: hist, calibration: cal,
    metric: 'range80', timeframe: 'all', nowMs: now });
  // 176/80*80=176 and 180/80*80=180; mode none excluded
  assert.deepEqual(r80.points.map(p => p.value), [176, 180]);
  const r100 = EVCalc.historyStats({ history: hist, calibration: cal,
    metric: 'range100', timeframe: 'all', nowMs: now });
  assert.deepEqual(r100.points.map(p => Math.round(p.value)), [220, 225]);
});

test('v3.11 UI wiring: stats, boundary labels, settings sliders, temp order', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../www/index.html',
    import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../www/app.js',
    import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../www/style.css',
    import.meta.url), 'utf8');
  assert.ok(html.includes('id="historyStats"'));
  assert.ok(app.includes('function renderHistoryStats(history)'));
  assert.ok(app.includes('tb-boundaries'));
  assert.ok(css.includes('.tb-boundary'));
  for (const id of ['setT1Bar', 'setT2Bar', 'setT1WheelHours',
    'setT2WheelMins', 't1StartHour', 't2EndMinute']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(app.includes('function initSettingsTimers()'));
  assert.ok(app.includes('/^t[12](Start|End)Hour$/'));
  // Temperature guidance above Electricity plan on Calc page,
  // and (v4.1) above the plan on the Charge page too.
  assert.ok(html.indexOf('id="tempCardCalc"') <
    html.indexOf('id="calcTimersToggle"'));
  assert.ok(html.indexOf('id="tempCardCharge"') <
    html.indexOf('id="chargeTimersToggle"'));
  assert.ok(html.includes('20261223-04-01-r05')); assert.ok(!html.toLowerCase().includes('pre01'));
});

test('v4.0 compareEvPetrol: blended price, saving, CO2, payback', () => {
  const r = EVCalc.compareEvPetrol({
    evKwhPer100km: 16, homePct: 90, homeCentsPerKwh: 20,
    publicCentsPerKwh: 60, petrolLPer100km: 8,
    petrolDollarsPerL: 1.7, yearlyKm: 20000,
    evMaintYearly: 200, petrolMaintYearly: 600,
    priceDiffDollars: 5000
  });
  approx(r.blendedCentsPerKwh, 24);
  approx(r.evPer100, 3.84);
  approx(r.petrolPer100, 13.6);
  approx(r.evYearly, 968);
  approx(r.petrolYearly, 3320);
  approx(r.savingYearly, 2352);
  approx(r.evCo2Per100, 8.16);
  approx(r.petrolCo2Per100, 18.48);
  approx(r.paybackYears, 5000 / 2352);
  const noPay = EVCalc.compareEvPetrol({ priceDiffDollars: 0 });
  assert.equal(noPay.paybackYears, null);
});

/* ---- v4.1 charge %/hr + mileage + timer ticks + tab order ---- */
test('v4.1 chargeRatePctPerHour: formula, cap, nonsense guards', () => {
  // 15A x 240V = 3.6kW wall, 90% eff, 36.8kWh usable => 8.80%/hr
  approx(EVCalc.chargeRatePctPerHour({
    amps: 15, volts: 240, efficiencyPct: 90, usableKwh: 36.8,
    capKw: 6.6 }), 3.24 / 36.8 * 100);
  // Car AC cap wins over amps x volts (32A would be 7.68kW).
  approx(EVCalc.chargeRatePctPerHour({
    amps: 32, volts: 240, efficiencyPct: 90, usableKwh: 34.8,
    capKw: 6.6 }), 6.6 * 0.9 / 34.8 * 100);
  // nominal x SoH route to usable capacity.
  approx(EVCalc.chargeRatePctPerHour({
    amps: 10, volts: 240, efficiencyPct: 90, nominalKwh: 40,
    sohPct: 87 }), 2.4 * 0.9 / 34.8 * 100);
  for (const bad of [
    { amps: 0, volts: 240, efficiencyPct: 90, usableKwh: 36.8 },
    { amps: 15, volts: 0, efficiencyPct: 90, usableKwh: 36.8 },
    { amps: 15, volts: 240, efficiencyPct: 101, usableKwh: 36.8 },
    { amps: 15, volts: 240, efficiencyPct: 90, usableKwh: 0 },
    { amps: 15, volts: 240, efficiencyPct: 90, usableKwh: null },
    { amps: 500, volts: 1000, efficiencyPct: 100, usableKwh: 10 },
    {}, null, undefined
  ]) assert.equal(EVCalc.chargeRatePctPerHour(bad), null);
  // calculate() carries the same estimated rate.
  const r = EVCalc.calculate({
    initialPct: 30, targetPct: 80, amps: 15, volts: 240,
    nominalKwh: 40, sohPct: 92, efficiencyPct: 90, capKw: 6.6,
    planId: 'ev', mode: 'start', timeMs: at(17, 23)
  });
  approx(r.chargeRatePctPerHour, 3.24 / 36.8 * 100);
});

test('v4.1 actualChargeRatePctPerHour: Log % gain, guards', () => {
  approx(EVCalc.actualChargeRatePctPerHour({
    fromPct: 30, toPct: 40, chargingMs: 3600000 }), 10);
  // Taper shows: later segment slower than the first.
  const early = EVCalc.actualChargeRatePctPerHour({
    fromPct: 30, toPct: 50, chargingMs: 2 * 3600000 });
  const late = EVCalc.actualChargeRatePctPerHour({
    fromPct: 80, toPct: 90, chargingMs: 2 * 3600000 });
  assert.ok(late < early);
  for (const bad of [
    { fromPct: 30, toPct: 31, chargingMs: 60000 },     // too short
    { fromPct: 40, toPct: 40, chargingMs: 3600000 },   // no gain
    { fromPct: 50, toPct: 40, chargingMs: 3600000 },   // backwards
    { fromPct: 30, toPct: 101, chargingMs: 3600000 },  // over full
    { fromPct: null, toPct: 40, chargingMs: 3600000 },
    {}, null
  ]) assert.equal(EVCalc.actualChargeRatePctPerHour(bad), null);
});

test('v4.1 mileageSummary: odometer week/month/year + avg/day', () => {
  const d = (day, h = 12) => new Date(2026, 11, day, h).getTime();
  // Tue 22 Dec 2026; initial 1 Dec, latest reading 22 Dec 05:00.
  const hist = [{ startMs: d(21, 23), endMs: d(22, 5),
    batteryKwh: 15, odometerKm: 70405 }];
  const sum = EVCalc.mileageSummary({
    initialOdometer: { km: 70000, dateMs: d(1) }, history: hist,
    consumptionKwhPer100km: 15, nowMs: d(22) });
  approx(sum.month.km, 405);
  assert.equal(sum.month.estimated, false);
  approx(sum.year.km, 405);
  // Week (Mon 21 Dec) straddles the segment: time-allocated, est.
  assert.ok(sum.week.km > 0 && sum.week.km < 405);
  assert.equal(sum.week.estimated, true);
  // Avg/day from year clipped to initial date (21 days to 22 Dec).
  approx(sum.avgPerDay, 405 / 21, 0.01);
  assert.equal(sum.avgBasis, 'year');
  assert.equal(sum.avgEstimated, false);
});

test('v4.1 mileageSummary: est. spans, sparse and missing data', () => {
  const d = (day, h = 12) => new Date(2026, 11, day, h).getTime();
  // No odometer at all: charging-energy estimate, marked est.
  const est = EVCalc.mileageSummary({
    history: [{ startMs: d(21, 23), batteryKwh: 15 }],
    consumptionKwhPer100km: 15, nowMs: d(22) });
  approx(est.week.km, 100); // 15kWh / 15kWh-per-100km
  assert.equal(est.week.estimated, true);
  // Nothing at all: null, never a fake 0.
  const none = EVCalc.mileageSummary({ history: [], nowMs: d(22) });
  assert.equal(none.week.km, null);
  assert.equal(none.avgPerDay, null);
  // Initial only, charges after it: tail estimated from energy.
  const tail = EVCalc.mileageSummary({
    initialOdometer: { km: 70000, dateMs: d(1) },
    history: [{ startMs: d(10, 23), batteryKwh: 15 },
      { startMs: d(20, 23), batteryKwh: 15 }],
    consumptionKwhPer100km: 15, nowMs: d(22) });
  approx(tail.month.km, 200);
  assert.equal(tail.month.estimated, true);
  // Decreasing reading dropped, does not poison totals.
  const typo = EVCalc.mileageSummary({
    initialOdometer: { km: 70000, dateMs: d(1) },
    history: [{ startMs: d(10), endMs: d(10), odometerKm: 70200 },
      { startMs: d(20), endMs: d(20), odometerKm: 69000 }],
    consumptionKwhPer100km: 15, nowMs: d(22) });
  approx(typo.month.km, 200);
  assert.equal(typo.month.estimated, true); // stale tail
});

test('v4.1 UI: timer ticks, Settings last, temp order, mileage', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  const css = readWww('style.css');
  // Follow/Ignore radios gone; Timer 1/2 tick boxes on both pages.
  assert.ok(!html.includes('BehaviourBox'));
  assert.ok(!html.includes('value="follow"'));
  assert.ok(!html.includes('value="ignore"'));
  for (const id of ['calcTimer1Enabled', 'calcTimer2Enabled',
    'carTimer1Enabled', 'carTimer2Enabled']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.equal(html.split('class="timer-tick-row"').length - 1, 2);
  // Timer 2 tick in column 3 = Timer 2 start slot column.
  assert.ok(css.includes('.timer-tick-2 { grid-column: 3; }'));
  assert.ok(css.includes('grid-template-columns: repeat(4, 1fr)'));
  // Migration: ticked only if enabled AND Follow.
  assert.ok(app.includes('timerTickFromState'));
  assert.ok(app.includes("return !!st.enabled && beh !== 'ignore';"));
  // Red warning: separate paragraphs per timer.
  assert.ok(app.includes('function timerWarningParagraphs'));
  assert.ok(app.includes("'<p>' + escapeHtml(para) + '</p>'"));
  assert.ok(html.includes('id="calcTimerWarning" class="error timer-warning"'));
  assert.ok(html.includes('id="timerWarning" class="error timer-warning"'));
  // Settings tab last; remembered page stored by id.
  const tabs = ['tabCalculator', 'tabCharge', 'tabHistory',
    'tabCalibration', 'tabCompare', 'tabSettings']
    .map((id) => html.indexOf('id="' + id + '"'));
  assert.deepEqual([...tabs].sort((a, b) => a - b), tabs);
  assert.ok(app.includes("PAGE_KEY = 'ev-calc-last-page-v1'"));
  assert.ok(app.includes('OLD_PAGE_IDS'));
  // Charge temperature above Electricity plan, like Calc.
  assert.ok(html.indexOf('id="tempCardCharge"') <
    html.indexOf('id="pageSettings"'));
  // Mileage card + charge speed wiring, trilingual keys.
  assert.ok(html.includes('id="historyMileage"'));
  assert.ok(html.includes('id="liveActualRate"'));
  assert.ok(app.includes('function renderHistoryMileage(history)'));
  assert.ok(app.includes('function chargeSpeedRowHtml(r)'));
  for (const key of ['chargeSpeedEst', 'liveActualRate',
    'mileageTitle', 'mileageWeek', 'mileageNoData']) {
    assert.equal(app.split(key + ':').length - 1, 3, key);
  }
});


test('v4.2 UI: presets, Settings move, readonly timers, amps buttons', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  for (const t of ['21:10', '23:10', '09:10']) {
    assert.ok(html.includes('data-preset="' + t + '"'), t);
    assert.ok(html.includes('data-cpreset="' + t + '"'), t);
  }
  assert.ok(!html.includes('data-preset="21:05"'));
  // Plan/prep/voltage only inside Settings page segment.
  const calc = html.slice(html.indexOf('id="pageCalculator"'),
    html.indexOf('id="pageCharge"'));
  const charge = html.slice(html.indexOf('id="pageCharge"'),
    html.indexOf('id="pageHistory"'));
  for (const id of ['planId', 'prepMinutes', 'voltsSelect', 'volts']) {
    assert.ok(!calc.includes('id="' + id + '"'), id);
  }
  for (const id of ['planId', 'prepMinutes', 'voltsSelect',
    'volts', 'cPlanId', 'cPrepMinutes', 'cVoltsSelect', 'cVolts']) {
    assert.ok(!charge.includes('id="' + id + '"'), id);
  }
  const settings = html.slice(html.indexOf('id="pageSettings"'),
    html.indexOf('id="pageCalibration"'));
  for (const id of ['planId', 'prepMinutes', 'voltsSelect']) {
    assert.ok(settings.includes('id="' + id + '"'), id);
    assert.equal(settings.split('id="' + id + '"').length - 1, 1, id);
  }
  assert.ok(settings.includes('data-i18n="chargingSetup"'));
  assert.equal((app.match(/chargingSetup:/g) || []).length, 3);
  assert.ok(!app.includes('calcSetup'));
  assert.ok(!app.includes('chargeSetup'));
  // EV vs Petrol steppers: round, unsqueezed (padding/min-height
  // reset so the global button style cannot deform them), and
  // amps chips keep their own class.
  const css = readWww('style.css');
  const step = css.match(/\.cmp-step\{[^}]*\}/)[0];
  for (const decl of ['width:34px', 'height:34px',
    'min-height:34px', 'padding:0', 'border-radius:50%',
    'flex:0 0 34px']) {
    assert.ok(step.includes(decl), decl);
  }
  assert.ok(css.includes('.chip.selected'));
  // Amps chips 6-32 + Other textbox both pages.
  for (const a of [6, 8, 10, 13, 15, 16, 20, 25, 32]) {
    assert.ok(html.includes('data-amps="' + a + '"'), 'amps ' + a);
    assert.ok(html.includes('data-camps="' + a + '"'), 'camps ' + a);
  }
  assert.ok(html.includes('data-amps-other'));
  assert.ok(html.includes('data-camps-other'));
  assert.ok(html.includes('id="ampsOtherField"'));
  assert.ok(html.includes('id="cAmpsOtherField"'));
  assert.ok(app.includes('function syncAmpsUI(page)'));
  assert.ok(app.includes('AMP_PRESETS = [6, 8, 10, 13, 15, 16, 20, 25, 32]'));
  // Timer times read-only with tap message, trilingual.
  assert.ok(app.includes('readOnlyTimer'));
  assert.ok(html.includes('id="calcTimerReadonlyMsg"'));
  assert.ok(html.includes('id="chargeTimerReadonlyMsg"'));
  assert.equal((app.match(/timerReadonlyMsg:/g) || []).length, 3);
  assert.equal((app.match(/ampsOther:/g) || []).length, 3);
});

test('v4.1r3 Settings test push wiring', () => {
  const html = readWww('index.html');
  const app = readWww('app.js');
  assert.ok(html.includes('id="testPushDelaySec"'));
  assert.ok(html.includes('value="5"'));
  assert.ok(html.includes('id="testPushBtn"'));
  assert.ok(html.includes('id="testPushStatus"'));
  assert.ok(html.includes('id="testPushType"'));
  for (const v of ['prep','start','finish','milestone','temp','status']) {
    assert.ok(html.includes('value="' + v + '"'), v);
  }
  assert.ok(app.includes('TEST_NOTIF_ID = 1008'));
  assert.ok(app.includes('async function sendTestPush()'));
  assert.ok(app.includes("$('testPushBtn').addEventListener('click', sendTestPush)"));
  // Same channel/mechanism as finish/reminder alerts.
  const fn = app.slice(app.indexOf('async function sendTestPush()'),
    app.indexOf('async function scheduleReminders()'));
  assert.ok(fn.includes("notif.channelId = 'ev-charge-reminders'"));
  assert.ok(fn.includes("notif.channelId = 'ev-charge-status'"));
  assert.ok(fn.includes('notif.ongoing = true'));
  assert.ok(fn.includes('notif.silent = true'));
  assert.ok(fn.includes('allowWhileIdle: true'));
  assert.ok(fn.includes('ensureReminderChannel(ln)'));
  assert.ok(fn.includes('window.alert')); // web in-page fallback
  for (const k of ['testPush:', 'testPushDelay:', 'testPushBtn:',
    'testPushTitle:', 'testPushScheduled:', 'testPushType:\'',
    'testTypePrep:', 'testTypeStatus:']) {
    assert.equal((app.match(new RegExp(k, 'g')) || []).length, 3, k);
  }
  assert.equal(EVCalc.buildStamp(new Date(2026, 11, 23).getTime(), 4, 1, 3),
    '20261223-04-01-r03');
});

test('v4.1r4 Finish review Actual end: wheel + plain timeline, no price guide', () => {
  const app = readWww('app.js');
  const css = readWww('style.css');
  // Only reviewEndHour gets the plain-timeline variant.
  assert.ok(app.includes("var plainTimeline = hourEl.id === 'reviewEndHour';"));
  assert.ok(app.includes("' plain-timeline'"));
  assert.ok(app.includes('picker-plain-track'));
  // Panel for plain variant: timeline + scale, no band/legend/temp.
  const panelFn = app.slice(app.indexOf('panel.innerHTML ='),
    app.indexOf('wrap.appendChild(btn);'));
  assert.ok(panelFn.includes('plainTimeline ?'));
  assert.ok(panelFn.indexOf('plainTimeline ?') <
    panelFn.indexOf('picker-band'));
  // Sync: plain track + handle, no tariff colour on button/big,
  // legend/temp guarded off for plain.
  assert.ok(app.includes('(wheelOnly || plainTimeline)'));
  assert.ok(app.includes('if (legend) legend.innerHTML = legendHtml;'));
  assert.ok(app.includes("plainTimeline: plainTimeline"));
  // Wheel + timeline both still wired (shared combined picker):
  // wheel scroll -> setMins, timeline pointer -> setMins.
  assert.ok(app.includes('wheelH.addEventListener'));
  assert.ok(app.includes("timeline.addEventListener('pointerdown'"));
  // CSS scoped to the variant; no global button/stepper changes.
  assert.ok(css.includes('.combined-picker.plain-timeline .picker-timeline'));
  assert.ok(css.includes('.combined-picker.plain-timeline .picker-legend'));
  assert.equal(EVCalc.buildStamp(new Date(2026, 11, 23).getTime(), 4, 1, 4),
    '20261223-04-01-r04');
});

test('v4.1r5 picker opens full-width on its own row (all pages)', () => {
  const css = readWww('style.css');
  const html = readWww('index.html');
  // Every date+time picker (Calc, Charge, Finish review, History
  // edit, Calibration) is a .timepicker; CSS puts date on row 1
  // and the combined picker full width on its own row below, so
  // the opened panel is a full-width block, never squeezed
  // beside the date (ken 2026-12-23, Finish review Actual end).
  assert.ok(css.includes(
    '.timepicker .timepicker-row { grid-template-columns: 1fr; }'));
  assert.ok(css.includes('.timepicker .timepicker-row .combined-picker {'));
  assert.ok(css.includes('grid-column: 1 / -1;'));
  assert.ok(css.includes('.timepicker .combined-picker.open { width: 100%; }'));
  assert.ok(css.includes('.timepicker .picker-panel { width: 100%; }'));
  assert.ok(css.includes('.timepicker .picker-compact { width: 100%; }'));
  // Finish review picker lives inside a .timepicker (gets the rule).
  const review = html.slice(html.indexOf('id="finishReview"'),
    html.indexOf('id="reviewFinalPct"'));
  assert.ok(review.includes('class="timepicker"'));
  assert.ok(review.includes('id="reviewEndHour"'));
  // Scoped: timer slots / steppers keep their own sizing.
  assert.ok(css.includes('.timer-time-slot.picker-open { flex: 1 1 100%; }'));
  assert.ok(css.includes('.cmp-step{flex:0 0 34px;width:34px;height:34px;'));
  assert.equal(EVCalc.buildStamp(new Date(2026, 11, 23).getTime(), 4, 1, 5),
    '20261223-04-01-r05');
});
