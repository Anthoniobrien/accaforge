const { test } = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../assets/js/core.js');

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

const leg = (odds, prob, extra = {}) => ({
  matchMeta: { sport: extra.sport || 'football' },
  outcome: Core.makeOutcome({
    marketId: '1', marketName: '1X2', outcomeId: '1', pick: 'x',
    odds, fairProb: prob, modelProb: prob, vigPct: 5, ...extra,
  }),
});

/* ---------- makeOutcome ---------- */

test('makeOutcome: consensus is 60/40 fair/model and edge is vs implied price', () => {
  const o = Core.makeOutcome({ marketId: '1', marketName: '1X2', outcomeId: '1', pick: 'Home', odds: 2, fairProb: 50, modelProb: 60, vigPct: 5 });
  close(o.consensusProb, 54);
  close(o.impliedProb, 50);
  close(o.edgePct, 4);
  assert.equal(o.probsEstimated, false);
});

test('makeOutcome: missing probabilities fall back to implied price, never NaN', () => {
  const o = Core.makeOutcome({ marketId: '1', marketName: '1X2', outcomeId: '1', pick: 'Home', odds: 1.6 });
  assert.ok(Number.isFinite(o.fairProb) && Number.isFinite(o.modelProb) && Number.isFinite(o.consensusProb));
  close(o.fairProb, 62.5);
  assert.equal(o.probsEstimated, true);
  assert.equal(o.vigKnown, false);
  assert.match(o.modelType, /price only/);
});

test('makeOutcome: prop markets are tagged', () => {
  const o = Core.makeOutcome({ marketId: '812', marketName: 'Total Goal Kicks', propGroup: 'goal_kicks', outcomeId: '12', pick: 'Over', odds: 1.5, fairProb: 64, modelProb: 66 });
  assert.equal(o.isProp, true);
  assert.equal(o.marketGroup, 'Goal Kicks (Football)');
});

/* ---------- normalizeBackendMatches ---------- */

test('normalizeBackendMatches: merges flat rows by event and drops invalid odds', () => {
  const rows = [
    { eventId: 'e1', match: 'A vs B', marketId: '1', outcomeId: '1', pick: 'A', odds: 1.8, fairProb: 52, modelProb: 54 },
    { eventId: 'e1', match: 'A vs B', marketId: '1', outcomeId: '1', pick: 'A', odds: 1.8, fairProb: 52, modelProb: 54 }, // dupe
    { eventId: 'e1', match: 'A vs B', marketId: '1', outcomeId: '2', pick: 'B', odds: 1.0, fairProb: 40, modelProb: 40 }, // odds ≤ 1
    { eventId: 'e2', sportId: 'sr:sport:2', match: 'C vs D', outcomes: [{ marketId: '219', marketName: 'Winner (Incl. OT)', outcomeId: '4', pick: 'C', odds: 1.4, fairProb: 70, modelProb: 71 }] },
  ];
  const out = Core.normalizeBackendMatches(rows);
  assert.equal(out.length, 2);
  assert.equal(out.find(m => m.eventId === 'e1').outcomes.length, 1);
  assert.equal(out.find(m => m.eventId === 'e2').sport, 'basketball');
});

/* ---------- calcSlipStats ---------- */

test('calcSlipStats: combined odds and hit probability multiply across legs', () => {
  const s = Core.calcSlipStats([leg(2, 50), leg(1.5, 70)], { errorBuffer01: 0 });
  close(s.combinedOdds, 3);
  close(s.trueHit, 0.35);
  close(s.adjHit, 0.35);
  close(s.avgOdds, Math.sqrt(3));
});

test('calcSlipStats: error buffer is applied per leg, not to the combined probability', () => {
  // 6 legs at 60% → trueHit ≈ 4.67%. A 2pt buffer should give 0.58^6 ≈ 3.79%,
  // not 4.67% − 2% = 2.67% (the old, wrong behaviour).
  const legs = Array.from({ length: 6 }, () => leg(1.6, 60));
  const s = Core.calcSlipStats(legs, { errorBuffer01: 0.02 });
  close(s.trueHit, 0.6 ** 6);
  close(s.adjHit, 0.58 ** 6);
});

test('calcSlipStats: empty slip is all zeros', () => {
  const s = Core.calcSlipStats([]);
  assert.equal(s.legs, 0);
  assert.equal(s.combinedOdds, 0);
});

/* ---------- computeKelly ---------- */

test('computeKelly: textbook case — p=0.6 at evens gives full Kelly 20%', () => {
  const k = Core.computeKelly(2, 0.6, { kellyFraction: 1, maxSlipCap01: 1, bankroll: 1000 });
  assert.equal(k.positiveEv, true);
  close(k.kellyPct, 20);
  close(k.stake, 200);
  close(k.evPct, 20);
});

test('computeKelly: fraction and cap are applied', () => {
  const quarter = Core.computeKelly(2, 0.6, { kellyFraction: 0.25, maxSlipCap01: 1, bankroll: 1000 });
  close(quarter.kellyPct, 5);
  const capped = Core.computeKelly(2, 0.6, { kellyFraction: 1, maxSlipCap01: 0.03, bankroll: 1000 });
  close(capped.kellyPct, 3);
});

test('computeKelly: negative EV stakes nothing but still reports the edge', () => {
  const k = Core.computeKelly(1.8, 0.5, { bankroll: 1000 });
  assert.equal(k.positiveEv, false);
  assert.equal(k.stake, 0);
  assert.ok(k.evPct < 0 && k.adjEdgePct < 0);
});

test('computeKelly: invalid inputs return a zeroed result', () => {
  for (const [o, p] of [[0, 0.5], [1, 0.5], [2, 0], [NaN, 0.5]]) {
    assert.equal(Core.computeKelly(o, p).positiveEv, false);
  }
});

/* ---------- computeLocalAnalytics ---------- */

test('computeLocalAnalytics: CLV, Brier and calibration bins', () => {
  const list = [
    { id: 1, entryOdds: 2.0, closingOdds: 1.8, statProb: 60, result: 'win' },
    { id: 2, entryOdds: 2.0, closingOdds: 2.2, statProb: 60, result: 'loss' },
    { id: 3, entryOdds: 1.5, statProb: 40, result: 'loss' },
    { id: 4, entryOdds: 1.5, statProb: 70, result: 'pending' },
    { id: 5, entryOdds: 1.5, statProb: 70, result: 'void' },
  ];
  const a = Core.computeLocalAnalytics(list);
  assert.equal(a.summary.totalLogged, 5);
  assert.equal(a.summary.gradedCount, 3);
  assert.equal(a.summary.pendingCount, 1);
  assert.equal(a.summary.clvTrackedCount, 2);
  // CLV (pp): (1/1.8 − 0.5)·100 = +5.556, (1/2.2 − 0.5)·100 = −4.545
  close(a.summary.avgClvPct, ((1 / 1.8 - 0.5) + (1 / 2.2 - 0.5)) * 50, 1e-9);
  // Brier: (0.6−1)² + (0.6−0)² + (0.4−0)² over 3
  close(a.summary.brierScore, (0.16 + 0.36 + 0.16) / 3);
  // The sub-50% forecast must land in a bin, not be dropped.
  const low = a.calibrationBins.find(b => b.label === '<50%');
  assert.equal(low.count, 1);
  assert.equal(a.calibrationBins.reduce((n, b) => n + b.count, 0), 3);
});

/* ---------- quantile ---------- */

test('quantile: nearest-rank on unsorted input', () => {
  const xs = [5, 1, 4, 2, 3];
  assert.equal(Core.quantile(xs, 0), 1);
  assert.equal(Core.quantile(xs, 0.5), 3);
  assert.equal(Core.quantile(xs, 1), 5);
});
