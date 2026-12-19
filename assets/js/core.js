/**
 * AccaForge core — pure, DOM-free maths.
 *
 * Everything here is deterministic (no Math.random, no state, no DOM) so it
 * can be unit-tested with `node --test` and reused by the UI in assets/js/app.js.
 *
 * Probabilities on outcomes are PERCENT (0–100). Arguments ending in `01`
 * are fractions (0–1).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccaForgeCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PROP_GROUPS = ['Goal Kicks (Football)', 'Total 3-Pointers (Basketball)', 'Total Rebounds (Basketball)'];

  /** Pick the probability (percent) used for filtering and sizing. */
  function probFor(o, basis) {
    if (basis === 'fair') return o.fairProb;
    if (basis === 'model') return o.modelProb;
    return o.consensusProb;
  }

  function normalizeMarketGroup(marketId, marketName, propGroup, sport) {
    const pg = String(propGroup || '').toLowerCase();
    const name = String(marketName || '').toLowerCase();
    const id = String(marketId || '');

    if (pg === 'goal_kicks' || name.includes('goal kick')) return 'Goal Kicks (Football)';
    if (pg === 'three_pointers' || name.includes('3-pointer') || name.includes('three pointer') || name.includes('3pt')) return 'Total 3-Pointers (Basketball)';
    if (pg === 'rebounds' || name.includes('rebound')) return 'Total Rebounds (Basketball)';
    if (id === '219' || name.includes('incl. ot') || (sport === 'basketball' && name.includes('winner'))) return 'Winner (OT)';
    if (id === '225' || (sport === 'basketball' && (name.includes('total points') || name.includes('over/under')))) return 'Total Points';
    if (id === '223' || name.includes('handicap') || name.includes('spread')) return 'Handicap';
    if (id === '1' || name === '1x2') return '1X2';
    if (id === '10' || name.includes('double chance')) return 'Double Chance';
    if (id === '18' || name.includes('over/under')) return 'Over/Under';
    if (id === '11' || name.includes('draw no bet')) return 'Draw No Bet';
    if (id === '29' || name.includes('gg/ng') || name.includes('both teams')) return 'GG/NG';
    return marketName || 'Other';
  }

  function makeOutcome(o) {
    const odds = Number(o.odds);
    const impliedProb = Number(((1 / odds) * 100).toFixed(2));
    // Missing probabilities used to become NaN, and NaN passes every
    // range comparison. Fall back to implied price and flag it instead.
    const fairRaw = Number(o.fairProb);
    const modelRaw = Number(o.modelProb);
    const hasFair = isFinite(fairRaw);
    const hasModel = isFinite(modelRaw);
    const fairProb = hasFair ? fairRaw : impliedProb;
    const modelProb = hasModel ? modelRaw : fairProb;
    const consensusProb = isFinite(Number(o.consensusProb))
      ? Number(o.consensusProb)
      : Number((0.6 * fairProb + 0.4 * modelProb).toFixed(2));
    const vigRaw = Number(o.vigPct ?? o.margin);
    const vigKnown = isFinite(vigRaw);
    const vigPct = vigKnown ? vigRaw : 5.5;
    const edgePct = isFinite(Number(o.edgePct))
      ? Number(o.edgePct)
      : Number((consensusProb - impliedProb).toFixed(2));
    const marketGroup = normalizeMarketGroup(o.marketId, o.marketName, o.propGroup, o.sport);
    const isProp = ['Goal Kicks (Football)', 'Total 3-Pointers (Basketball)', 'Total Rebounds (Basketball)'].includes(marketGroup) || Boolean(o.propGroup);

    return {
      key: `${o.marketId}:${o.specifier || ''}:${o.outcomeId}`,
      marketId: String(o.marketId),
      marketName: String(o.marketName),
      marketGroup,
      propGroup: o.propGroup || (isProp ? marketGroup : null),
      isProp,
      specifier: o.specifier ? String(o.specifier) : null,
      outcomeId: String(o.outcomeId),
      outcomeDesc: String(o.outcomeDesc || ''),
      pick: String(o.pick),
      odds,
      impliedProb,
      fairProb,
      modelProb,
      consensusProb,
      vigPct,
      vigKnown,
      probsEstimated: !hasFair || !hasModel,
      edgePct,
      modelType: (!hasFair || !hasModel) ? 'No model · price only'
        : String(o.modelType || (o.sport === 'basketball' ? 'Gaussian' : 'Poisson')),
    };
  }

  function normalizeBackendMatches(rawList) {
    const map = new Map();
    for (const item of rawList || []) {
      if (!item || !item.eventId) continue;
      const sport = String(item.sport || '').toLowerCase() === 'basketball' || item.sportId === 'sr:sport:2' ? 'basketball' : 'football';
      const eventId = String(item.eventId);
      if (!map.has(eventId)) {
        const ms = Number(item.kickoffMs) || Date.parse(item.kickoffISO || '') || 0;
        map.set(eventId, {
          eventId, sport,
          category: String(item.category || ''),
          league: String(item.league || 'Unknown League'),
          match: String(item.match || 'Home vs Away'),
          kickoffMs: ms,
          kickoffISO: item.kickoffISO || (ms ? new Date(ms).toISOString() : ''),
          outcomes: [],
          _keys: new Set(),
        });
      }
      const entry = map.get(eventId);
      const list = Array.isArray(item.outcomes) && item.outcomes.length > 0 ? item.outcomes : [item];
      for (const rawO of list) {
        if (!rawO || !isFinite(Number(rawO.odds)) || Number(rawO.odds) <= 1) continue;
        const o = makeOutcome({ ...rawO, sport });
        if (!entry._keys.has(o.key)) {
          entry._keys.add(o.key);
          entry.outcomes.push(o);
        }
      }
    }
    return Array.from(map.values()).map(({ _keys, ...clean }) => clean).filter(m => m.outcomes.length > 0);
  }

  function computeLocalAnalytics(list) {
    const graded = list.filter(f => f.result === 'win' || f.result === 'loss');
    const pending = list.filter(f => !f.result || f.result === 'pending');
    const clvItems = list.filter(f => isFinite(Number(f.closingOdds)) && Number(f.closingOdds) > 1);
    const clvVals = clvItems.map(f => ((1 / f.closingOdds) - (1 / f.entryOdds)) * 100);
    const avgClvPct = clvVals.length ? clvVals.reduce((a, b) => a + b, 0) / clvVals.length : 0;
    const clvStd = clvVals.length > 1
      ? Math.sqrt(clvVals.reduce((a, v) => a + Math.pow(v - avgClvPct, 2), 0) / (clvVals.length - 1))
      : 0;
    const clvTStat = clvStd > 0 ? avgClvPct / (clvStd / Math.sqrt(clvVals.length)) : 0;

    let brierSum = 0, mktBrierSum = 0, logLossSum = 0, ompSum = 0;
    graded.forEach(f => {
      const o = f.result === 'win' ? 1 : 0;
      const p = Math.min(0.995, Math.max(0.005, (Number(f.statProb) || 50) / 100));
      const pm = Math.min(0.995, Math.max(0.005, 1 / (Number(f.entryOdds) || 2)));
      brierSum += Math.pow(p - o, 2);
      mktBrierSum += Math.pow(pm - o, 2);
      logLossSum += -(o * Math.log(p) + (1 - o) * Math.log(1 - p));
      ompSum += (o - pm) * 100;
    });

    const nG = graded.length;
    const brierScore = nG ? brierSum / nG : 0;
    const marketBrierScore = nG ? mktBrierSum / nG : 0;
    const brierSkillScore = marketBrierScore > 0 ? 1 - (brierScore / marketBrierScore) : 0;
    const logLoss = nG ? logLossSum / nG : 0;
    const avgOutcomeMinusPrice = nG ? ompSum / nG : 0;

    const binsDef = [
      { label: '<50%', min: 0, max: 50 },
      { label: '50–60%', min: 50, max: 60 },
      { label: '60–70%', min: 60, max: 70 },
      { label: '70–80%', min: 70, max: 80 },
      { label: '80–90%', min: 80, max: 90 },
      { label: '90%+', min: 90, max: 101 },
    ];
    const calibrationBins = binsDef.map(b => {
      const inBin = graded.filter(f => f.statProb >= b.min && f.statProb < b.max);
      return {
        label: b.label,
        count: inBin.length,
        avgPredicted: inBin.length ? inBin.reduce((a, f) => a + f.statProb, 0) / inBin.length : 0,
        actualRate: inBin.length ? (inBin.filter(f => f.result === 'win').length / inBin.length) * 100 : 0,
      };
    });

    return {
      summary: {
        totalLogged: list.length,
        gradedCount: nG,
        pendingCount: pending.length,
        clvTrackedCount: clvItems.length,
        avgClvPct, clvTStat, brierScore, marketBrierScore, brierSkillScore, logLoss, avgOutcomeMinusPrice,
      },
      calibrationBins,
      recentForecasts: list,
    };
  }

  /**
   * Aggregate stats for a slip.
   * @param {Array<{matchMeta, outcome}>} entries
   * @param {{basis?: string, errorBuffer01?: number}} opts
   * trueHit = Π p_i ; adjHit = Π max(ε, p_i − err)  (error buffer applied per leg)
   */
  function calcSlipStats(entries, opts = {}) {
    const basis = opts.basis || 'consensus';
    const err = Math.max(0, Number(opts.errorBuffer01) || 0);
    const legs = entries.length;
    if (legs === 0) {
      return { legs: 0, fb: 0, bb: 0, props: 0, combinedOdds: 0, avgProb: 0, trueHit: 0, adjHit: 0, rawImplied: 0, avgVig: 0, avgOdds: 0 };
    }
    let combinedOdds = 1, trueHit = 1, adjHit = 1, sumProb = 0, sumVig = 0, fb = 0, bb = 0, props = 0;
    for (const { matchMeta: m, outcome: o } of entries) {
      const p = probFor(o, basis);
      combinedOdds *= o.odds || 1;
      trueHit *= Math.max(0.0001, p / 100);
      adjHit *= Math.max(0.0001, p / 100 - err);
      sumProb += p;
      sumVig += o.vigPct || 0;
      if (m.sport === 'basketball') bb++; else fb++;
      if (o.isProp) props++;
    }
    return {
      legs, fb, bb, props, combinedOdds,
      avgProb: sumProb / legs,
      trueHit,
      adjHit,
      rawImplied: combinedOdds > 0 ? 1 / combinedOdds : 0,
      avgVig: sumVig / legs,
      avgOdds: Math.pow(combinedOdds, 1 / legs),
    };
  }

  /**
   * Error-adjusted fractional Kelly.
   * @param {number} odds   decimal odds of the bet (single or combined acca)
   * @param {number} pAdj01 win probability AFTER the error buffer, 0–1
   * @param {{kellyFraction?: number, maxSlipCap01?: number, bankroll?: number}} opts
   */
  function computeKelly(odds, pAdj01, opts = {}) {
    const none = { adjEdgePct: 0, evPct: 0, kellyPct: 0, stake: 0, positiveEv: false };
    if (!odds || odds <= 1 || !pAdj01 || pAdj01 <= 0) return none;
    const kellyFraction = opts.kellyFraction ?? 0.25;
    const cap = Math.max(0.001, opts.maxSlipCap01 ?? 0.05);
    const bankroll = Number(opts.bankroll) || 0;

    const pAdj = Math.max(0.0001, Math.min(0.999, pAdj01));
    const adjEdge = pAdj - 1 / odds;
    const b = odds - 1;
    const rawKelly = (b * pAdj - (1 - pAdj)) / b;
    const ev = pAdj * odds - 1;

    if (rawKelly <= 0 || adjEdge <= 0) {
      return { ...none, adjEdgePct: adjEdge * 100, evPct: ev * 100 };
    }
    const fStar = Math.min(cap, rawKelly * kellyFraction);
    return { adjEdgePct: adjEdge * 100, evPct: ev * 100, kellyPct: fStar * 100, stake: bankroll * fStar, positiveEv: true };
  }

  /** q-th quantile (0–1) of a numeric array, nearest-rank. */
  function quantile(arr, q) {
    const sorted = Float64Array.from(arr).sort();
    return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  }

  return {
    PROP_GROUPS,
    probFor,
    normalizeMarketGroup,
    makeOutcome,
    normalizeBackendMatches,
    calcSlipStats,
    computeKelly,
    computeLocalAnalytics,
    quantile,
  };
});
