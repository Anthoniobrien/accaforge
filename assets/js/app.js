/**
 * AccaForge UI — state, rendering, event wiring and backend calls.
 * Depends on assets/js/core.js (window.AccaForgeCore).
 */
'use strict';

  /* Pure maths lives in core.js (unit-tested). These wrappers feed it UI state. */
  const Core = window.AccaForgeCore;
  const { normalizeMarketGroup, makeOutcome, normalizeBackendMatches, computeLocalAnalytics } = Core;

  function calcSlipStats(entries) {
    return Core.calcSlipStats(entries, { basis: state.statBasis, errorBuffer01: getErrorBuffer01() });
  }

  function computeKelly(odds, pAdj01) {
    return Core.computeKelly(odds, pAdj01, {
      kellyFraction: Number(state.kellyFraction) || 0.25,
      maxSlipCap01: (Number(state.maxSlipCap) || 5) / 100,
      bankroll: Number(state.bankroll) || 0,
    });
  }


  /* =====================================================================
     1. CONSTANTS, SAMPLE SLATE (WITH PROPS) & DEMO CLV FORECASTS
     ===================================================================== */
  const MARKET_CHIPS = [
    'All',
    'Goal Kicks (Football)',
    'Total 3-Pointers (Basketball)',
    'Total Rebounds (Basketball)',
    'Winner (OT)',
    '1X2',
    'Double Chance',
    'Over/Under',
    'Total Points',
    'Handicap',
    'Draw No Bet',
    'GG/NG',
  ];

  const DEFAULT_BOOKIES = [
    { name: 'sportybet', country: 'Nigeria', countryShortCode: 'ng', inputDisabled: false, outputDisabled: false },
    { name: 'sportybet', country: 'Ghana', countryShortCode: 'gh', inputDisabled: false, outputDisabled: false },
    { name: 'football', country: 'Nigeria', countryShortCode: 'ng', inputDisabled: false, outputDisabled: false },
    { name: 'football', country: 'Ghana', countryShortCode: 'gh', inputDisabled: false, outputDisabled: false },
    { name: 'msport', country: 'Nigeria', countryShortCode: 'ng', inputDisabled: false, outputDisabled: false },
    { name: 'msport', country: 'Ghana', countryShortCode: 'gh', inputDisabled: false, outputDisabled: false },
    { name: 'bangbet', country: 'Global', countryShortCode: 'global', inputDisabled: false, outputDisabled: true },
  ];



  function buildSampleSlate() {
    const now = Date.now();
    const hr = (h) => now + Math.round(h * 3600000);
    const raw = [
      {
        eventId: 'sr:match:sample_fb_1', sport: 'football', category: 'England', league: 'Premier League',
        match: 'Arsenal vs Man Utd', kickoffMs: hr(2.5),
        outcomes: [
          { sport: 'football', marketId: '812', marketName: 'Total Goal Kicks', propGroup: 'goal_kicks', specifier: 'total=14.5', outcomeId: '12', pick: 'Total Goal Kicks (14.5) - Over 14.5', odds: 1.48, fairProb: 65.4, modelProb: 68.8, vigPct: 5.8, modelType: 'Poisson Count' },
          { sport: 'football', marketId: '18', marketName: 'Over/Under', specifier: 'total=1.5', outcomeId: '12', pick: 'Over/Under (1.5) - Over 1.5', odds: 1.25, fairProb: 77.6, modelProb: 75.9, vigPct: 4.9, modelType: 'Poisson' },
          { sport: 'football', marketId: '10', marketName: 'Double Chance', specifier: null, outcomeId: '9', pick: 'Double Chance - Home or Draw', odds: 1.22, fairProb: 79.5, modelProb: 81.0, vigPct: 5.1, modelType: 'Poisson' },
        ]
      },
      {
        eventId: 'sr:match:sample_bb_1', sport: 'basketball', category: 'USA', league: 'NBA',
        match: 'Lakers vs Celtics', kickoffMs: hr(3.0),
        outcomes: [
          { sport: 'basketball', marketId: '921', marketName: 'Total 3-Pointers Made', propGroup: 'three_pointers', specifier: 'total=25.5', outcomeId: '12', pick: 'Total 3-Pointers Made (25.5) - Over 25.5', odds: 1.44, fairProb: 67.2, modelProb: 70.5, vigPct: 6.2, modelType: 'Gaussian Prop' },
          { sport: 'basketball', marketId: '225', marketName: 'Total Points', specifier: 'total=218.5', outcomeId: '12', pick: 'Total Points (218.5) - Over 218.5', odds: 1.31, fairProb: 73.8, modelProb: 75.6, vigPct: 4.8, modelType: 'Gaussian' },
          { sport: 'basketball', marketId: '219', marketName: 'Winner (Incl. OT)', specifier: null, outcomeId: '5', pick: 'Winner (Incl. OT) - Celtics', odds: 1.52, fairProb: 63.8, modelProb: 61.7, vigPct: 4.4, modelType: 'Gaussian' },
        ]
      },
      {
        eventId: 'sr:match:sample_bb_2', sport: 'basketball', category: 'USA', league: 'NBA',
        match: 'Nuggets vs Bucks', kickoffMs: hr(4.0),
        outcomes: [
          { sport: 'basketball', marketId: '925', marketName: 'Total Rebounds', propGroup: 'rebounds', specifier: 'total=85.5', outcomeId: '12', pick: 'Total Rebounds (85.5) - Over 85.5', odds: 1.41, fairProb: 68.5, modelProb: 71.8, vigPct: 6.4, modelType: 'Gaussian Prop' },
          { sport: 'basketball', marketId: '219', marketName: 'Winner (Incl. OT)', specifier: null, outcomeId: '4', pick: 'Winner (Incl. OT) - Nuggets', odds: 1.38, fairProb: 70.1, modelProb: 72.4, vigPct: 4.6, modelType: 'Gaussian' },
          { sport: 'basketball', marketId: '223', marketName: 'Handicap', specifier: 'hcp=-3.5', outcomeId: '1714', pick: 'Handicap (-3.5) - Nuggets', odds: 1.56, fairProb: 61.9, modelProb: 60.4, vigPct: 5.0, modelType: 'Gaussian' },
        ]
      },
      {
        eventId: 'sr:match:sample_fb_2', sport: 'football', category: 'Spain', league: 'LaLiga',
        match: 'Real Madrid vs Real Sociedad', kickoffMs: hr(5.0),
        outcomes: [
          { sport: 'football', marketId: '812', marketName: 'Total Goal Kicks', propGroup: 'goal_kicks', specifier: 'total=13.5', outcomeId: '12', pick: 'Total Goal Kicks (13.5) - Over 13.5', odds: 1.36, fairProb: 70.8, modelProb: 73.1, vigPct: 6.0, modelType: 'Poisson Count' },
          { sport: 'football', marketId: '1', marketName: '1X2', specifier: null, outcomeId: '1', pick: '1X2 - Real Madrid', odds: 1.34, fairProb: 72.1, modelProb: 70.9, vigPct: 4.9, modelType: 'Poisson' },
          { sport: 'football', marketId: '11', marketName: 'Draw No Bet', specifier: null, outcomeId: '4', pick: 'Draw No Bet - Real Madrid', odds: 1.15, fairProb: 84.1, modelProb: 85.4, vigPct: 4.7, modelType: 'Poisson' },
        ]
      },
      {
        eventId: 'sr:match:sample_bb_3', sport: 'basketball', category: 'USA', league: 'NBA',
        match: 'Warriors vs Suns', kickoffMs: hr(6.0),
        outcomes: [
          { sport: 'basketball', marketId: '921', marketName: 'Total 3-Pointers Made', propGroup: 'three_pointers', specifier: 'total=27.5', outcomeId: '12', pick: 'Total 3-Pointers Made (27.5) - Over 27.5', odds: 1.39, fairProb: 69.4, modelProb: 72.2, vigPct: 6.1, modelType: 'Gaussian Prop' },
          { sport: 'basketball', marketId: '925', marketName: 'Total Rebounds', propGroup: 'rebounds', specifier: 'total=82.5', outcomeId: '12', pick: 'Total Rebounds (82.5) - Over 82.5', odds: 1.34, fairProb: 71.9, modelProb: 73.8, vigPct: 6.5, modelType: 'Gaussian Prop' },
          { sport: 'basketball', marketId: '225', marketName: 'Total Points', specifier: 'total=224.5', outcomeId: '12', pick: 'Total Points (224.5) - Over 224.5', odds: 1.28, fairProb: 75.4, modelProb: 73.6, vigPct: 4.9, modelType: 'Gaussian' },
        ]
      },
      {
        eventId: 'sr:match:sample_fb_3', sport: 'football', category: 'Italy', league: 'Serie A',
        match: 'Inter Milan vs Bologna', kickoffMs: hr(7.0),
        outcomes: [
          { sport: 'football', marketId: '18', marketName: 'Over/Under', specifier: 'total=3.5', outcomeId: '13', pick: 'Over/Under (3.5) - Under 3.5', odds: 1.32, fairProb: 73.2, modelProb: 75.0, vigPct: 5.2, modelType: 'Poisson' },
          { sport: 'football', marketId: '812', marketName: 'Total Goal Kicks', propGroup: 'goal_kicks', specifier: 'total=15.5', outcomeId: '13', pick: 'Total Goal Kicks (15.5) - Under 15.5', odds: 1.45, fairProb: 66.5, modelProb: 68.1, vigPct: 6.3, modelType: 'Poisson Count' },
          { sport: 'football', marketId: '29', marketName: 'GG/NG', specifier: null, outcomeId: '76', pick: 'GG/NG - No (BTTS No)', odds: 1.62, fairProb: 59.3, modelProb: 57.8, vigPct: 5.9, modelType: 'Poisson' },
        ]
      },
    ];
    return raw.map(m => ({
      ...m,
      kickoffISO: new Date(m.kickoffMs).toISOString(),
      outcomes: m.outcomes.map(makeOutcome),
    }));
  }

  function buildDemoForecasts() {
    const now = Date.now();
    const day = 86400000;
    return [
      { id: 'demo-1', kickoffMs: now - 3 * day, sport: 'football', match: 'Liverpool vs Fulham', pick: 'Total Goal Kicks (14.5) - Over 14.5', entryOdds: 1.50, closingOdds: 1.42, statProb: 69.5, result: 'win' },
      { id: 'demo-2', kickoffMs: now - 2.5 * day, sport: 'basketball', match: 'Celtics vs Heat', pick: 'Total 3-Pointers Made (26.5) - Over 26.5', entryOdds: 1.45, closingOdds: 1.38, statProb: 71.2, result: 'win' },
      { id: 'demo-3', kickoffMs: now - 2 * day, sport: 'basketball', match: 'Nuggets vs Knicks', pick: 'Total Rebounds (84.5) - Over 84.5', entryOdds: 1.42, closingOdds: 1.40, statProb: 72.0, result: 'win' },
      { id: 'demo-4', kickoffMs: now - 1.5 * day, sport: 'football', match: 'AC Milan vs Lazio', pick: 'Double Chance - Home or Draw', entryOdds: 1.28, closingOdds: 1.25, statProb: 78.4, result: 'win' },
      { id: 'demo-5', kickoffMs: now - 1 * day, sport: 'basketball', match: 'Suns vs Mavs', pick: 'Winner (Incl. OT) - Suns', entryOdds: 1.58, closingOdds: 1.64, statProb: 63.0, result: 'loss' },
      { id: 'demo-6', kickoffMs: now + 3600000 * 3, sport: 'football', match: 'Arsenal vs Man Utd', pick: 'Total Goal Kicks (14.5) - Over 14.5', entryOdds: 1.48, closingOdds: 1.44, statProb: 66.8, result: 'pending' },
    ];
  }

  /* =====================================================================
     2. STATE
     ===================================================================== */
  const state = {
    apiBase: 'http://localhost:3011',
    country: 'ng',
    connected: false,
    bookies: DEFAULT_BOOKIES.slice(),

    sport: 'all',
    includeProps: true,
    propCategories: new Set(['goal_kicks', 'three_pointers', 'rebounds']),
    maxPropEvents: 25,

    minProb: 60,
    maxProb: 85,
    statBasis: 'consensus',
    maxVig: 12,

    constrainOdds: false,
    minOdds: 1.15,
    maxOdds: 1.80,
    timeline: 24,
    targetOdds: 50,
    maxLegs: 25,
    strategy: 'prob_desc',

    excludeSrl: true,
    excludeAmateur: true,
    leadTimeMin: 30,

    activeTab: 'pool',
    activeMarket: 'All',
    searchQuery: '',

    isSampleData: true,
    lastScanTime: null,
    pool: buildSampleSlate(),
    chosenOutcomeByEvent: new Map(),
    slipMap: new Map(),
    loadingPropsFor: new Set(),

    minted: { shareCode: '', shareURL: '' },
    autoLogClv: true,

    // Kelly & Monte Carlo
    bankroll: 100000,
    kellyFraction: 0.25,
    maxSlipCap: 5,
    errorBuffer: 2.0,
    mcMode: 'singles', // 'singles' | 'acca'
    lastMcResult: null,

    // CLV & Calibration Lab
    clvLiveMode: false,
    analyticsData: null,
    demoForecasts: buildDemoForecasts(),

    // Slip Splitter
    splitMode: 'count',
    splitCount: 3,
    splitTargetOdds: 6,
    subSlips: [],

    isScanning: false,
    isMinting: false,
  };

  /* =====================================================================
     3. UTILITIES & STATISTICAL HELPERS
     ===================================================================== */
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getApiBase() {
    return String(state.apiBase || 'http://localhost:3011').trim().replace(/\/+$/, '');
  }

  function getActiveProb(o) {
    return Core.probFor(o, state.statBasis);
  }

  function fmtNum(v, d = 2) {
    return isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '0.00';
  }

  function fmtPercent(p01) {
    if (!isFinite(p01) || p01 <= 0) return '0%';
    const pct = p01 * 100;
    if (pct >= 10) return pct.toFixed(1) + '%';
    if (pct >= 1) return pct.toFixed(2) + '%';
    if (pct >= 0.01) return pct.toFixed(3) + '%';
    return pct.toExponential(2) + '%';
  }

  function formatLocalKickoff(ms, iso) {
    const ts = Number(ms) || Date.parse(iso || '');
    if (!ts || !isFinite(ts)) return { day: 'TBD', time: '--:--' };
    const dt = new Date(ts);
    const now = new Date();
    const isToday = dt.toDateString() === now.toDateString();
    const tmrw = new Date(now); tmrw.setDate(now.getDate() + 1);
    const day = isToday ? 'Today' : (dt.toDateString() === tmrw.toDateString() ? 'Tmrw' : dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    const time = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
    return { day, time };
  }

  function copyToClipboard(text, msg = 'Copied!') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(ok ? msg : 'Copy blocked.', ok ? 'emerald' : 'amber');
    } catch (_) {
      showToast('Copy failed.', 'amber');
    }
  }

  function showToast(msg, tone = 'emerald') {
    const c = document.getElementById('toastContainer');
    const el = document.createElement('div');
    const borders = { emerald: 'border-emerald-500/50 text-emerald-200', sky: 'border-sky-500/50 text-sky-200', amber: 'border-amber-500/50 text-amber-200', rose: 'border-rose-500/50 text-rose-200' };
    const dots = { emerald: 'bg-emerald-400', sky: 'bg-sky-400', amber: 'bg-amber-400', rose: 'bg-rose-400' };
    el.className = `pointer-events-auto rounded-xl bg-[#0F141B]/95 border px-3.5 py-2.5 shadow-2xl text-xs font-semibold flex items-center gap-2.5 transition-all duration-300 translate-x-4 opacity-0 ${borders[tone] || borders.emerald}`;
    el.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${dots[tone] || dots.emerald}"></span><span>${esc(msg)}</span>`;
    c.appendChild(el);
    requestAnimationFrame(() => el.classList.remove('translate-x-4', 'opacity-0'));
    setTimeout(() => { el.classList.add('translate-x-4', 'opacity-0'); setTimeout(() => el.remove(), 300); }, 3200);
  }

  function setActionFeedback(html, tone = 'emerald') {
    const dots = { emerald: 'bg-emerald-400', sky: 'bg-sky-400', amber: 'bg-amber-400', rose: 'bg-rose-400' };
    document.getElementById('actionFeedback').innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${dots[tone] || dots.emerald}"></span><span>${html}</span>`;
  }

  function isSrlOrVirtual(m) {
    return /\b(srl|simulated|virtual|esports|ebasketball|efootball|cyber)\b/i.test(`${m.category} ${m.league} ${m.match}`);
  }

  function isAmateurOrYouth(m) {
    return /\b(amateur|u17|u18|u19|u20|u21|u23|primavera|youth|reserves|academy)\b/i.test(`${m.category} ${m.league} ${m.match}`);
  }

  function isTooSoon(m, leadMin) {
    return m.kickoffMs && leadMin > 0 && Number(m.kickoffMs) < Date.now() + leadMin * 60000;
  }


  /* =====================================================================
     4. FILTERING, SLIP STATS, KELLY & MONTE CARLO ENGINE
     ===================================================================== */
  function outcomePassesFilters(o, ignoreMarket = false) {
    const prob = getActiveProb(o);
    if (prob < state.minProb - 1e-6 || prob > state.maxProb + 1e-6) return false;
    if (o.vigPct > state.maxVig + 1e-6) return false;
    if (state.constrainOdds && (o.odds < state.minOdds - 1e-6 || o.odds > state.maxOdds + 1e-6)) return false;
    if (!ignoreMarket && state.activeMarket !== 'All' && o.marketGroup !== state.activeMarket) return false;
    return true;
  }

  function sortOutcomes(list) {
    return list.slice().sort((a, b) => {
      if (state.strategy === 'edge_desc') return b.edgePct - a.edgePct || getActiveProb(b) - getActiveProb(a);
      if (state.strategy === 'odds_desc') return b.odds - a.odds || getActiveProb(b) - getActiveProb(a);
      return getActiveProb(b) - getActiveProb(a) || b.edgePct - a.edgePct;
    });
  }

  function getFilteredEntries(ignoreMarket = false) {
    const q = state.searchQuery.trim().toLowerCase();
    const out = [];
    for (const m of state.pool) {
      if (state.sport !== 'all' && m.sport !== state.sport) continue;
      if (state.excludeSrl && isSrlOrVirtual(m)) continue;
      if (state.excludeAmateur && isAmateurOrYouth(m)) continue;
      if (state.leadTimeMin > 0 && isTooSoon(m, state.leadTimeMin)) continue;
      if (state.timeline > 0 && m.kickoffMs && Number(m.kickoffMs) > Date.now() + state.timeline * 3600000) continue;

      const qual = sortOutcomes(m.outcomes.filter(o => outcomePassesFilters(o, ignoreMarket)));
      if (qual.length === 0) continue;

      if (q) {
        const hay = `${m.match} ${m.league} ${m.category} ${m.sport}`.toLowerCase();
        const oMatch = qual.some(o => `${o.pick} ${o.marketName} ${o.marketGroup}`.toLowerCase().includes(q));
        if (!hay.includes(q) && !oMatch) continue;
      }

      const saved = state.chosenOutcomeByEvent.get(m.eventId);
      const activeOutcome = qual.find(o => o.key === saved) || qual[0];
      out.push({ matchMeta: m, qualifyingOutcomes: qual, activeOutcome });
    }

    out.sort((a, b) => {
      if (state.strategy === 'edge_desc') return b.activeOutcome.edgePct - a.activeOutcome.edgePct;
      if (state.strategy === 'odds_desc') return b.activeOutcome.odds - a.activeOutcome.odds;
      if (state.strategy === 'earliest') return (a.matchMeta.kickoffMs || 0) - (b.matchMeta.kickoffMs || 0);
      return getActiveProb(b.activeOutcome) - getActiveProb(a.activeOutcome);
    });
    return out;
  }

  function getActiveSlipEntries() {
    return Array.from(state.slipMap.values());
  }


  function getErrorBuffer01() {
    return Math.max(0, Number(state.errorBuffer) || 0) / 100;
  }


  /** 2,000-Path Monte Carlo Simulator (200 independent bets) */
  function runMonteCarloSimulation() {
    const entries = getActiveSlipEntries();
    const s = calcSlipStats(entries);
    const startBankroll = Math.max(100, Number(state.bankroll) || 100000);
    const paths = 2000;
    const steps = 200;

    // Each "bet profile" carries its own win prob, odds and stake.
    // Win prob in the simulation is the RAW model prob (what we believe);
    // the stake is sized from the error-adjusted prob (what we bet on).
    const err = getErrorBuffer01();
    let profiles;
    if (s.legs === 0) {
      profiles = [{ p: 0.70, odds: 1.45, frac: 0.015 }];
    } else if (state.mcMode === 'singles') {
      // Each simulated bet is a random leg from the slip, so the
      // simulated edge matches the slip's real per-leg edges.
      profiles = entries.map(({ outcome: o }) => {
        const p = Math.min(0.98, Math.max(0.02, getActiveProb(o) / 100));
        const k = computeKelly(o.odds, Math.max(0.0001, p - err));
        return { p, odds: Math.max(1.01, o.odds), frac: k.positiveEv ? k.kellyPct / 100 : 0.01 };
      });
    } else {
      const k = computeKelly(s.combinedOdds, s.adjHit);
      profiles = [{
        p: Math.min(0.98, Math.max(0.0001, s.trueHit)),
        odds: Math.max(1.05, s.combinedOdds),
        frac: k.positiveEv ? k.kellyPct / 100 : 0.005,
      }];
    }
    const nProf = profiles.length;

    const endBankrolls = new Float64Array(paths);
    const maxDrawdowns = new Float64Array(paths);
    const stepSnapshots = Array.from({ length: steps + 1 }, () => new Float64Array(paths));

    for (let p = 0; p < paths; p++) {
      let bal = startBankroll;
      let peak = startBankroll;
      let maxDD = 0;
      stepSnapshots[0][p] = bal;

      for (let t = 1; t <= steps; t++) {
        const pr = nProf === 1 ? profiles[0] : profiles[(Math.random() * nProf) | 0];
        const bet = bal * pr.frac;
        if (Math.random() < pr.p) {
          bal += bet * (pr.odds - 1);
        } else {
          bal -= bet;
        }
        if (bal > peak) peak = bal;
        const dd = peak > 0 ? (peak - bal) / peak : 1;
        if (dd > maxDD) maxDD = dd;
        stepSnapshots[t][p] = bal;
      }
      endBankrolls[p] = bal;
      maxDrawdowns[p] = maxDD;
    }

    const pct = Core.quantile;

    const curveP5 = [], curveP50 = [], curveP95 = [];
    for (let t = 0; t <= steps; t += 4) {
      curveP5.push(pct(stepSnapshots[t], 0.05));
      curveP50.push(pct(stepSnapshots[t], 0.50));
      curveP95.push(pct(stepSnapshots[t], 0.95));
    }

    state.lastMcResult = {
      startBankroll,
      medianEnd: pct(endBankrolls, 0.50),
      p5End: pct(endBankrolls, 0.05),
      medDD: pct(maxDrawdowns, 0.50) * 100,
      worstDD: pct(maxDrawdowns, 0.95) * 100,
      curveP5, curveP50, curveP95,
    };

    renderMonteCarloOutput();
  }

  function renderMonteCarloOutput() {
    const r = state.lastMcResult;
    if (!r) return;
    document.getElementById('mcMedianEnd').textContent = fmtNum(r.medianEnd, 0);
    document.getElementById('mcP5End').textContent = fmtNum(r.p5End, 0);
    document.getElementById('mcMedDD').textContent = r.medDD.toFixed(1) + '%';
    document.getElementById('mcWorstDD').textContent = r.worstDD.toFixed(1) + '%';

    const canvas = document.getElementById('mcCanvas');
    const wrap = document.getElementById('mcCanvasWrap');
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(220, wrap.clientWidth - 16);
    const h = 144;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const allVals = [...r.curveP5, ...r.curveP95, r.startBankroll];
    const minV = Math.min(...allVals) * 0.95;
    const maxV = Math.max(...allVals) * 1.05 || r.startBankroll * 1.5;
    const span = Math.max(1, maxV - minV);
    const pad = { l: 6, r: 6, t: 10, b: 14 };
    const plotW = w - pad.l - pad.r;
    const plotH = h - pad.t - pad.b;

    const xAt = (i, len) => pad.l + (i / Math.max(1, len - 1)) * plotW;
    const yAt = (v) => pad.t + plotH - ((v - minV) / span) * plotH;

    // Baseline (start bankroll)
    const yBase = yAt(r.startBankroll);
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, yBase);
    ctx.lineTo(w - pad.r, yBase);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded 5th–95th Fan
    const n = r.curveP50.length;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = xAt(i, n), y = yAt(r.curveP95[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = n - 1; i >= 0; i--) {
      ctx.lineTo(xAt(i, n), yAt(r.curveP5[i]));
    }
    ctx.closePath();
    ctx.fill();

    // 5th Percentile Line
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    r.curveP5.forEach((v, i) => { const x = xAt(i, n), y = yAt(v); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
    ctx.stroke();

    // Median Line
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2;
    ctx.beginPath();
    r.curveP50.forEach((v, i) => { const x = xAt(i, n), y = yAt(v); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('200 Bets · 5th / 50th / 95th Fan', pad.l + 2, h - 3);
  }

  function runAutoBuild(silent = false) {
    const entries = getFilteredEntries(false);
    if (entries.length === 0) {
      if (!silent) showToast('No matching outcomes in pool.', 'rose');
      return { built: [], stats: calcSlipStats([]) };
    }
    const maxL = Math.max(1, parseInt(state.maxLegs, 10) || 25);
    const target = Math.max(1.1, Number(state.targetOdds) || 50);
    const built = [];
    let prod = 1;
    for (let i = 0; i < entries.length && built.length < maxL; i++) {
      built.push({ matchMeta: entries[i].matchMeta, outcome: entries[i].activeOutcome });
      prod *= entries[i].activeOutcome.odds || 1;
      if (prod >= target) break;
    }
    state.slipMap = new Map(built.map(x => [x.matchMeta.eventId, x]));
    const stats = calcSlipStats(built);
    renderAll();
    if (!silent) {
      setActionFeedback(`Auto-built <strong class="text-white font-mono">${stats.legs} legs</strong> (${stats.fb} ⚽ · ${stats.bb} 🏀 · ${stats.props} Props) @ <strong class="text-emerald-400 font-mono">${fmtNum(stats.combinedOdds)}x</strong>.`, 'emerald');
      showToast(`Built ${stats.legs}-leg slip (${fmtNum(stats.combinedOdds)}x)!`, 'emerald');
    }
    return { built, stats };
  }

  /* =====================================================================
     5. BACKEND API CALLS (SCAN, ON-DEMAND PROPS, BOOK, CLV & GRADING)
     ===================================================================== */
  async function checkBackendConnection(userTriggered = false) {
    const base = getApiBase();
    setConnUI('checking', 'Checking');
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(`${base}/bookies`, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json?.message === 'success' && Array.isArray(json.data)) {
        state.bookies = json.data;
        state.connected = true;
        setConnUI('online', 'Connected');
        document.getElementById('httpsNoticeBanner').classList.add('hidden');
        populateConverterDropdowns();
        document.getElementById('convBookiesMeta').textContent = `Synced ${json.data.length} bookies from ${base}/bookies.`;
        if (userTriggered) showToast(`Connected to ${base}`, 'emerald');
        fetchAnalytics(true);
        return true;
      }
      throw new Error('Bad /bookies response');
    } catch (_) {
      state.connected = false;
      setConnUI('offline', 'Offline');
      document.getElementById('httpsNoticeBanner').classList.remove('hidden');
      if (userTriggered) showToast(`Offline — using local demo mode.`, 'amber');
      return false;
    }
  }

  async function scanLiveOdds() {
    if (state.isScanning) return false;
    const base = getApiBase();
    state.isScanning = true;
    setScanBusy(true);
    setActionFeedback(`Scanning live Football &amp; Basketball markets${state.includeProps ? ' + Deep Stat Props' : ''}...`, 'sky');

    try {
      const qs = new URLSearchParams({
        country: state.country,
        sports: state.sport,
        minProb: String(state.minProb),
        maxProb: String(state.maxProb),
        maxVig: String(state.maxVig),
        probBasis: state.statBasis,
        timeline: String(state.timeline),
        maxPages: '5',
        excludeSrl: String(state.excludeSrl),
        excludeAmateur: String(state.excludeAmateur),
        minLeadMins: String(state.leadTimeMin),
        includeProps: String(state.includeProps),
        propCategories: Array.from(state.propCategories).join(','),
        maxPropEvents: String(state.maxPropEvents),
      });
      if (state.constrainOdds) {
        qs.set('minOdds', String(state.minOdds));
        qs.set('maxOdds', String(state.maxOdds));
      }

      const res = await fetch(`${base}/acca/scan?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const normalized = normalizeBackendMatches(json?.matches || []);

      state.pool = normalized;
      state.isSampleData = false;
      state.lastScanTime = new Date();
      state.connected = true;
      setConnUI('online', 'Connected');
      renderAll();

      const matchCount = getFilteredEntries(false).length;
      setActionFeedback(`Live scan loaded <strong class="font-mono text-white">${normalized.length}</strong> fixtures — <strong class="font-mono text-emerald-400">${matchCount}</strong> matching.`, 'emerald');
      showToast(`Scanned ${normalized.length} live fixtures!`, 'emerald');
      return true;
    } catch (err) {
      state.connected = false;
      setConnUI('offline', 'Offline');
      setActionFeedback(`Live scan failed: ${esc(err.message)}`, 'rose');
      showToast('Live scan failed — check backend.', 'rose');
      return false;
    } finally {
      state.isScanning = false;
      setScanBusy(false);
    }
  }

  /** On-demand deep prop fetch for a single fixture */
  async function fetchEventProps(eventId) {
    const matchObj = state.pool.find(m => m.eventId === eventId);
    if (!matchObj || state.loadingPropsFor.has(eventId)) return;

    state.loadingPropsFor.add(eventId);
    renderMatchPool();

    try {
      const qs = new URLSearchParams({
        country: state.country,
        eventId,
        sport: matchObj.sport,
        minProb: '0',
        maxProb: '100',
        maxVig: '15',
      });
      const res = await fetch(`${getApiBase()}/acca/event-props?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const propList = Array.isArray(json?.propOutcomes) ? json.propOutcomes : [];

      if (propList.length === 0) {
        showToast(`No Goal Kick / 3PT / Rebound props listed yet for ${matchObj.match}.`, 'amber');
      } else {
        const existingKeys = new Set(matchObj.outcomes.map(o => o.key));
        let added = 0;
        for (const rawO of propList) {
          const o = makeOutcome({ ...rawO, sport: matchObj.sport });
          if (!existingKeys.has(o.key)) {
            matchObj.outcomes.push(o);
            existingKeys.add(o.key);
            added++;
          }
        }
        showToast(`Loaded ${added} prop outcome(s) for ${matchObj.match}!`, 'emerald');
      }
    } catch (err) {
      showToast(`Could not load props: ${err.message}`, 'rose');
    } finally {
      state.loadingPropsFor.delete(eventId);
      renderAll();
    }
  }

  async function mintSelectionsOnBackend(entries, source = 'main') {
    const s = calcSlipStats(entries);
    const k = computeKelly(s.combinedOdds, s.adjHit);
    const payload = {
      country: state.country,
      selections: entries.map(({ matchMeta, outcome }) => ({
        eventId: String(matchMeta.eventId),
        marketId: String(outcome.marketId),
        specifier: outcome.specifier ? String(outcome.specifier) : null,
        outcomeId: String(outcome.outcomeId),
      })),
      meta: {
        logForecast: state.autoLogClv,
        source, // 'main' | 'split' — backend should de-duplicate legs logged twice
        stake: Number(k.stake.toFixed(2)),
        bankroll: state.bankroll,
        kellyFraction: state.kellyFraction,
        combinedOdds: Number(s.combinedOdds.toFixed(2)),
        trueHitProbPct: Number((s.trueHit * 100).toFixed(4)),
        adjHitProbPct: Number((s.adjHit * 100).toFixed(4)),
        errorBufferPct: Number(state.errorBuffer) || 0,
        probBasis: state.statBasis,
        legs: entries.map(({ matchMeta: m, outcome: o }) => ({
          eventId: m.eventId, sport: m.sport, match: m.match, league: m.league,
          kickoffMs: m.kickoffMs, marketId: o.marketId, specifier: o.specifier,
          outcomeId: o.outcomeId, pick: o.pick, entryOdds: o.odds,
          statProb: getActiveProb(o), fairProb: o.fairProb, modelProb: o.modelProb,
        })),
      },
    };

    const res = await fetch(`${getApiBase()}/acca/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json?.message === 'success' && json.data?.shareCode) return json;
    throw new Error(json?.error || 'Booking rejected by Football.com');
  }

  async function handleMintMainSlip() {
    const entries = getActiveSlipEntries();
    const box = document.getElementById('mintStatusBox');
    if (entries.length === 0) { showToast('Add at least 1 leg first.', 'amber'); return false; }

    state.isMinting = true;
    setMintBusy(true);
    box.classList.add('hidden');

    try {
      const json = await mintSelectionsOnBackend(entries);
      const sc = json.data.shareCode;
      state.minted = { shareCode: sc, shareURL: `https://www.football.com/${state.country}/?shareCode=${encodeURIComponent(sc)}` };
      renderMintedCodeCard();
      box.className = 'rounded-xl px-3 py-2 text-xs font-medium bg-emerald-500/15 border border-emerald-500/35 text-emerald-200';
      box.innerHTML = `Minted <strong class="font-mono text-emerald-300">${esc(sc)}</strong>${json.loggedSlipId ? ' · Logged to SQLite CLV Tracker' : ''}`;
      box.classList.remove('hidden');
      showToast(`Minted code: ${sc}`, 'emerald');
      if (state.autoLogClv) fetchAnalytics(true);
      return true;
    } catch (err) {
      box.className = 'rounded-xl px-3 py-2 text-xs font-medium bg-rose-500/15 border border-rose-500/35 text-rose-200';
      box.innerHTML = `<strong>Mint failed:</strong> ${esc(err.message)}`;
      box.classList.remove('hidden');
      showToast('Mint failed.', 'rose');
      return false;
    } finally {
      state.isMinting = false;
      setMintBusy(false);
    }
  }

  async function handleFullPipeline() {
    const ok = await scanLiveOdds();
    if (!ok) return;
    const { built } = runAutoBuild(true);
    if (built.length === 0) { showToast('0 matching outcomes after scan.', 'amber'); return; }
    await handleMintMainSlip();
  }

  /* =====================================================================
     6. CLV & CALIBRATION LAB (LIVE SQLITE + LOCAL DEMO FALLBACK)
     ===================================================================== */

  async function fetchAnalytics(silent = false) {
    try {
      const res = await fetch(`${getApiBase()}/acca/analytics?limit=100`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || !json.summary) throw new Error('Analytics response missing summary');
      state.analyticsData = json;
      state.clvLiveMode = true;
      renderClvLab();
      if (!silent) showToast('Synced live SQLite CLV analytics.', 'emerald');
    } catch (_) {
      state.clvLiveMode = false;
      state.analyticsData = computeLocalAnalytics(state.demoForecasts);
      renderClvLab();
      if (!silent) showToast('Offline — showing local demo CLV lab.', 'amber');
    }
  }

  async function handleRefreshClv() {
    try {
      const res = await fetch(`${getApiBase()}/acca/clv/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country: state.country }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast('Closing lines refreshed!', 'emerald');
      await fetchAnalytics(true);
    } catch (_) {
      showToast('Backend offline — connect to refresh live closing lines.', 'amber');
    }
  }

  async function gradeForecast(id, result) {
    if (state.clvLiveMode) {
      try {
        const res = await fetch(`${getApiBase()}/acca/forecasts/${encodeURIComponent(id)}/grade`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ result }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        showToast(`Graded forecast as ${result.toUpperCase()}.`, 'emerald');
        await fetchAnalytics(true);
        return;
      } catch (err) {
        showToast(`Grade failed: ${err.message}`, 'rose');
        return;
      }
    }
    // Local demo mode fallback
    const item = state.demoForecasts.find(f => String(f.id) === String(id));
    if (item) {
      item.result = result;
      try { localStorage.setItem('accaforge_v3_demo_forecasts', JSON.stringify(state.demoForecasts)); } catch (_) {}
      state.analyticsData = computeLocalAnalytics(state.demoForecasts);
      renderClvLab();
      showToast(`Demo forecast graded: ${result.toUpperCase()}`, 'sky');
    }
  }

  function exportForecastsCsv() {
    const data = state.analyticsData || computeLocalAnalytics(state.demoForecasts);
    const rows = [['ID', 'Sport', 'Match', 'Pick', 'EntryOdds', 'ClosingOdds', 'StatProbPct', 'Result']];
    (data.recentForecasts || []).forEach(f => {
      rows.push([f.id, f.sport || '', `"${(f.match || '').replace(/"/g, '""')}"`, `"${(f.pick || '').replace(/"/g, '""')}"`, f.entryOdds, f.closingOdds || '', f.statProb, f.result || 'pending']);
    });
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'accaforge_clv_forecasts.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Exported CLV forecasts CSV.', 'emerald');
  }

  /* =====================================================================
     7. SLIP SPLITTER & CONVERTER
     ===================================================================== */
  function computeSubSlips() {
    const entries = getActiveSlipEntries();
    document.getElementById('splitterLegCount').textContent = entries.length;
    if (entries.length < 2) { state.subSlips = []; renderSplitGrid(); return; }

    const groups = [];
    if (state.splitMode === 'count') {
      const n = Math.min(entries.length, Math.max(2, parseInt(state.splitCount, 10) || 3));
      for (let i = 0; i < n; i++) groups.push({ title: `Balanced Ticket #${i + 1}`, entries: [], logOdds: 0, minted: null, minting: false, error: null });
      const sorted = entries.slice().sort((a, b) => b.outcome.odds - a.outcome.odds);
      for (const item of sorted) {
        groups.sort((a, b) => a.logOdds - b.logOdds);
        groups[0].entries.push(item);
        groups[0].logOdds += Math.log(item.outcome.odds || 1);
      }
    } else {
      const maxT = Math.max(1.5, Number(state.splitTargetOdds) || 6);
      let cur = [], prod = 1, num = 1;
      for (const item of entries) {
        if (cur.length > 0 && prod * item.outcome.odds > maxT) {
          groups.push({ title: `Ticket #${num++} (≤ ${maxT}x)`, entries: cur, minted: null, minting: false, error: null });
          cur = [item]; prod = item.outcome.odds;
        } else {
          cur.push(item); prod *= item.outcome.odds;
        }
      }
      if (cur.length) groups.push({ title: `Ticket #${num} (≤ ${maxT}x)`, entries: cur, minted: null, minting: false, error: null });
    }
    state.subSlips = groups;
    renderSplitGrid();
  }

  async function mintSubSlip(idx) {
    const sub = state.subSlips[idx];
    if (!sub || sub.minting) return;
    sub.minting = true; sub.error = null; renderSplitGrid();
    try {
      const json = await mintSelectionsOnBackend(sub.entries, 'split');
      sub.minted = { shareCode: json.data.shareCode, shareURL: `https://www.football.com/${state.country}/?shareCode=${encodeURIComponent(json.data.shareCode)}` };
      showToast(`${sub.title} minted: ${json.data.shareCode}`, 'emerald');
    } catch (err) {
      sub.error = err.message;
      showToast(`Mint failed for ${sub.title}`, 'rose');
    } finally {
      sub.minting = false; renderSplitGrid();
    }
  }

  async function handleConvertCode(e) {
    e.preventDefault();
    const code = document.getElementById('convCodeInput').value.trim();
    const inputs = state.bookies.filter(b => !b.inputDisabled);
    const outputs = state.bookies.filter(b => !b.outputDisabled);
    const fromObj = inputs[parseInt(document.getElementById('convFromSelect').value, 10)];
    const toObj = outputs[parseInt(document.getElementById('convToSelect').value, 10)];
    const box = document.getElementById('convResultBox');
    if (!code || !fromObj || !toObj) return;

    box.classList.add('hidden');
    try {
      const res = await fetch(`${getApiBase()}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, input: fromObj, output: toObj, remove: false }),
      });
      let json = null;
      try { json = await res.json(); } catch (_) { /* non-JSON error page */ }
      if (!res.ok && !json?.error) throw new Error(`HTTP ${res.status}`);
      if (json?.message === 'success' && json.data?.shareCode) {
        box.className = 'rounded-2xl bg-emerald-500/10 border border-emerald-500/35 p-4 flex items-center justify-between gap-3';
        box.innerHTML = `<div><p class="text-[11px] font-bold uppercase text-emerald-300">Converted Code</p><p class="text-2xl font-mono font-extrabold text-white select-all">${esc(json.data.shareCode)}</p></div><button type="button" data-copy-conv="${esc(json.data.shareCode)}" class="px-3 py-2 rounded-xl bg-[#151C26] text-xs font-bold text-white cursor-pointer">Copy</button>`;
        box.classList.remove('hidden');
      } else throw new Error(json?.error || 'Conversion failed');
    } catch (err) {
      box.className = 'rounded-2xl bg-rose-500/10 border border-rose-500/35 p-4 text-xs text-rose-200';
      box.innerHTML = `<strong>Error:</strong> ${esc(err.message)}`;
      box.classList.remove('hidden');
    }
  }

  /* =====================================================================
     8. RENDERERS
     ===================================================================== */
  function setConnUI(status, text) {
    const pill = document.getElementById('connStatusPill');
    const dot = document.getElementById('connStatusDot');
    document.getElementById('connStatusText').textContent = text;
    if (status === 'online') {
      pill.className = 'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold border bg-emerald-500/15 border-emerald-500/35 text-emerald-300';
      dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
    } else if (status === 'offline') {
      pill.className = 'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold border bg-rose-500/15 border-rose-500/35 text-rose-300';
      dot.className = 'w-2 h-2 rounded-full bg-rose-400';
    } else {
      pill.className = 'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border bg-[#0F141B] border-[#1F2937] text-slate-300';
      dot.className = 'w-2 h-2 rounded-full bg-slate-400 animate-pulse';
    }
  }

  function setScanBusy(busy) {
    ['btnScanLive', 'btnPipeline'].forEach(id => {
      const b = document.getElementById(id);
      b.disabled = busy; b.classList.toggle('opacity-60', busy);
    });
  }

  function setMintBusy(busy) {
    document.getElementById('btnMintCode').disabled = busy;
    document.getElementById('mintSpinner').classList.toggle('hidden', !busy);
    document.getElementById('mintBtnLabel').textContent = busy ? 'Minting...' : 'Mint Football.com Code';
  }

  function renderAll() {
    renderSportAndPropPills();
    renderSlateBadge();
    renderProbHelpers();
    renderMarketPills();
    renderMatchPool();
    renderBetslip();
    if (state.activeTab === 'splitter') computeSubSlips();
    if (state.activeTab === 'clv') renderClvLab();
  }

  function renderSportAndPropPills() {
    document.querySelectorAll('.sport-tab-btn').forEach(btn => {
      const val = btn.getAttribute('data-sport');
      const active = state.sport === val;
      btn.className = !active
        ? 'sport-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-400 hover:text-slate-100 border border-transparent'
        : val === 'basketball'
          ? 'sport-tab-btn px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer bg-amber-500/15 text-amber-300 border border-amber-500/35'
          : 'sport-tab-btn px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    });

    document.querySelectorAll('.prop-cat-btn').forEach(btn => {
      const cat = btn.getAttribute('data-prop-cat');
      const active = state.includeProps && state.propCategories.has(cat);
      const isFb = cat === 'goal_kicks';
      btn.className = active
        ? `prop-cat-btn px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${isFb ? 'bg-sky-500/15 border-sky-500/40 text-sky-300' : 'bg-amber-500/15 border-amber-500/40 text-amber-300'}`
        : 'prop-cat-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-[#090D12] border-[#1F2937] text-slate-500 transition cursor-pointer';
    });
  }

  function renderSlateBadge() {
    const b = document.getElementById('slateSourceBadge');
    if (state.isSampleData) {
      b.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30';
      b.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span><span>Sample Slate — Click Scan Live Odds for Fresh Data</span>';
    } else {
      const ts = state.lastScanTime ? state.lastScanTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      b.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
      b.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Live Football.com Slate (${state.country.toUpperCase()}) · ${esc(ts)}</span>`;
    }
  }

  function renderProbHelpers() {
    const minP = Math.max(1, Math.min(99, Number(state.minProb) || 60));
    const maxP = Math.max(minP, Math.min(99.5, Number(state.maxProb) || 85));
    document.getElementById('impliedOddsHelper').textContent = `≈ ${(100 / maxP).toFixed(2)}–${(100 / minP).toFixed(2)} fair odds`;
  }

  function renderMarketPills() {
    const entries = getFilteredEntries(true);
    const counts = {};
    MARKET_CHIPS.forEach(c => counts[c] = 0);
    counts.All = entries.length;
    entries.forEach(({ qualifyingOutcomes }) => {
      const seen = new Set();
      qualifyingOutcomes.forEach(o => {
        if (!seen.has(o.marketGroup) && counts[o.marketGroup] !== undefined) {
          seen.add(o.marketGroup); counts[o.marketGroup]++;
        }
      });
    });

    document.getElementById('marketPills').innerHTML = MARKET_CHIPS.map(lbl => {
      const active = state.activeMarket === lbl;
      const isPropChip = ['Goal Kicks (Football)', 'Total 3-Pointers (Basketball)', 'Total Rebounds (Basketball)'].includes(lbl);
      const cls = active
        ? 'bg-emerald-500 text-[#090D12] border-emerald-400 font-bold'
        : isPropChip
          ? 'bg-[#151C26] text-sky-300 border-sky-500/30 hover:border-sky-400 font-semibold'
          : 'bg-[#090D12] text-slate-300 border-[#1F2937] hover:border-slate-600 font-medium';
      return `<button type="button" data-market-pill="${esc(lbl)}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] transition cursor-pointer ${cls}"><span>${esc(lbl)}</span><span class="font-mono text-[10px] opacity-80">${counts[lbl] || 0}</span></button>`;
    }).join('');
  }

  function renderMatchPool() {
    const entries = getFilteredEntries(false);
    const fb = entries.filter(e => e.matchMeta.sport === 'football').length;
    const bb = entries.filter(e => e.matchMeta.sport === 'basketball').length;
    const props = entries.filter(e => e.qualifyingOutcomes.some(o => o.isProp)).length;

    document.getElementById('poolMatchingCount').textContent = entries.length;
    document.getElementById('poolTotalCount').textContent = state.pool.length;
    document.getElementById('poolSportSplit').textContent = `(${fb} ⚽ · ${bb} 🏀 · ${props} Props)`;

    const listEl = document.getElementById('matchPoolList');
    const emptyEl = document.getElementById('matchPoolEmpty');
    if (entries.length === 0) { listEl.innerHTML = ''; emptyEl.classList.remove('hidden'); return; }
    emptyEl.classList.add('hidden');

    listEl.innerHTML = entries.map(({ matchMeta: m, qualifyingOutcomes: qual, activeOutcome: o }) => {
      const inSlip = state.slipMap.has(m.eventId);
      const ko = formatLocalKickoff(m.kickoffMs, m.kickoffISO);
      const prob = getActiveProb(o);
      const isBB = m.sport === 'basketball';
      const loadingProps = state.loadingPropsFor.has(m.eventId);
      const probBadgeCls = prob >= 75 ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
        : prob >= 62 ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
        : 'bg-amber-500/15 border-amber-500/40 text-amber-300';

      const outcomePicker = qual.length > 1
        ? `<select data-outcome-select="${esc(m.eventId)}" class="w-full px-2 py-1 rounded-lg bg-[#090D12] border border-sky-500/35 text-[11px] font-semibold text-emerald-300 focus:outline-none cursor-pointer truncate">
            ${qual.map(alt => `<option value="${esc(alt.key)}" ${alt.key === o.key ? 'selected' : ''} class="bg-[#0F141B]">${alt.isProp ? '★ ' : ''}${esc(alt.pick)} (${getActiveProb(alt).toFixed(1)}% · @${alt.odds.toFixed(2)})</option>`).join('')}
           </select>`
        : `<span class="inline-block max-w-full truncate px-2.5 py-1 rounded-lg bg-[#090D12] border border-[#1F2937] text-[11px] font-semibold text-emerald-300">${o.isProp ? '★ ' : ''}${esc(o.pick)}</span>`;

      return `
        <div class="px-3.5 sm:px-4 py-3 transition ${inSlip ? 'bg-emerald-500/[0.06]' : 'hover:bg-[#151C26]/40'}">
          <div class="grid grid-cols-12 gap-3 items-center">
            <div class="col-span-12 xl:col-span-5 min-w-0 space-y-1.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${isBB ? 'bg-amber-500/15 text-amber-300 border-amber-500/35' : 'bg-sky-500/15 text-sky-300 border-sky-500/35'}">${isBB ? '🏀 BB' : '⚽ FB'}</span>
                <span class="font-mono tabular-nums text-[11px] font-bold text-slate-300">${esc(ko.day)} ${esc(ko.time)}</span>
                <span class="text-[11px] text-slate-400 truncate">· ${esc(m.league)}</span>
                <button type="button" data-fetch-props="${esc(m.eventId)}" ${loadingProps ? 'disabled' : ''}
                  class="ml-auto px-2 py-0.5 rounded-md bg-[#151C26] hover:bg-sky-500/20 border border-[#334155] text-[10px] font-bold text-sky-300 transition cursor-pointer">
                  ${loadingProps ? 'Loading...' : '+ Props'}
                </button>
              </div>
              <p class="text-sm font-bold text-white truncate">${esc(m.match)}</p>
              <div>${outcomePicker}</div>
            </div>

            <div class="col-span-12 sm:col-span-7 xl:col-span-4 space-y-1 min-w-0">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-lg border font-mono tabular-nums text-xs font-extrabold ${probBadgeCls}">${prob.toFixed(1)}%</span>
                <span class="text-[10px] font-mono text-slate-400">${esc(o.modelType)}</span>
              </div>
              <p class="text-[11px] font-mono tabular-nums text-slate-400">
                Fair <strong class="text-slate-200">${o.fairProb.toFixed(1)}%</strong> · Mod <strong class="text-slate-200">${o.modelProb.toFixed(1)}%</strong> · Vig <strong class="text-slate-200">${o.vigPct.toFixed(1)}%</strong> · Edge <strong class="${o.edgePct >= 0 ? 'text-emerald-400' : 'text-slate-400'}">${o.edgePct >= 0 ? '+' : ''}${o.edgePct.toFixed(1)}%</strong>
              </p>
            </div>

            <div class="col-span-5 sm:col-span-2 xl:col-span-1 flex sm:justify-end">
              <span class="px-2.5 py-1.5 rounded-xl bg-[#090D12] border border-[#1F2937] font-mono tabular-nums text-xs sm:text-sm font-extrabold text-white">${o.odds.toFixed(2)}</span>
            </div>

            <div class="col-span-7 sm:col-span-3 xl:col-span-2 flex justify-end">
              <button type="button" data-toggle-event="${esc(m.eventId)}"
                class="w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${inSlip ? 'bg-emerald-500 text-[#090D12] border-emerald-400 hover:bg-rose-500 hover:text-white' : 'bg-[#090D12] text-slate-200 border-[#1F2937] hover:border-emerald-500/60 hover:text-emerald-300'}">
                ${inSlip ? 'Added ✓' : '+ Add'}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderMintedCodeCard() {
    const el = document.getElementById('mintedCodeValue');
    const copyBtn = document.getElementById('btnCopyMintedCode');
    const link = document.getElementById('linkOpenMintedUrl');
    const tag = document.getElementById('mintedCodeTag');
    if (state.minted.shareCode) {
      el.textContent = state.minted.shareCode;
      copyBtn.disabled = false;
      link.href = state.minted.shareURL;
      tag.textContent = `Live Minted (${state.country.toUpperCase()})`;
      tag.className = 'px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
    } else {
      el.textContent = '------';
      copyBtn.disabled = true;
      link.href = `https://www.football.com/${state.country}/`;
      tag.textContent = 'Ready to Mint';
      tag.className = 'px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#151C26] text-slate-300 border border-[#1F2937]';
    }
  }

  function renderBetslip() {
    renderMintedCodeCard();
    const entries = getActiveSlipEntries();
    const s = calcSlipStats(entries);

    document.getElementById('statCombinedOdds').textContent = s.legs ? `${fmtNum(s.combinedOdds)}x` : '0.00x';
    document.getElementById('statLegs').textContent = s.legs ? `${s.legs} (${s.fb}⚽ ${s.bb}🏀 ${s.props}★)` : '0';
    document.getElementById('statAvgProb').textContent = s.legs ? `${s.avgProb.toFixed(1)}%` : '0.0%';
    document.getElementById('statAvgVig').textContent = s.legs ? `${s.avgVig.toFixed(1)}%` : '0.0%';
    document.getElementById('statTrueHitProb').textContent = s.legs ? fmtPercent(s.trueHit) : '0%';
    document.getElementById('statRawImpliedProb').textContent = s.legs ? fmtPercent(s.rawImplied) : '0%';

    document.getElementById('mobileSlipLegs').textContent = `${s.legs} Legs`;
    document.getElementById('mobileSlipHit').textContent = `Hit: ${s.legs ? fmtPercent(s.trueHit) : '0%'}`;
    document.getElementById('mobileSlipOdds').textContent = s.legs ? `${fmtNum(s.combinedOdds)}x` : '0.00x';

    // Update Quarter-Kelly panel
    const k = computeKelly(s.combinedOdds, s.adjHit);
    document.getElementById('kellyStakeOut').textContent = k.positiveEv ? fmtNum(k.stake, 2) : '0.00 (Rec)';
    document.getElementById('kellyAdjEdge').textContent = `${k.adjEdgePct >= 0 ? '+' : ''}${k.adjEdgePct.toFixed(2)}%`;
    document.getElementById('kellyEvOut').textContent = `${k.evPct >= 0 ? '+' : ''}${k.evPct.toFixed(2)}%`;
    document.getElementById('kellyPctOut').textContent = `${k.kellyPct.toFixed(2)}%`;
    document.getElementById('kellyHonestyBanner').classList.toggle('hidden', s.legs === 0 || k.positiveEv);

    const listEl = document.getElementById('slipLegsList');
    if (entries.length === 0) {
      listEl.innerHTML = '<div class="py-8 text-center text-xs text-slate-500">Your betslip is empty.</div>';
      return;
    }
    listEl.innerHTML = entries.map(({ matchMeta: m, outcome: o }, i) => `
      <div class="rounded-xl bg-[#090D12] border border-[#1F2937] px-3 py-2 flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold text-white truncate">${m.sport === 'basketball' ? '🏀' : '⚽'} ${esc(m.match)}</p>
          <p class="text-[11px] font-medium text-emerald-300 truncate">${o.isProp ? '★ ' : ''}${esc(o.pick)}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="font-mono text-[11px] font-bold text-sky-300">${getActiveProb(o).toFixed(0)}%</span>
          <span class="px-1.5 py-0.5 rounded-md bg-[#151C26] font-mono text-xs font-bold text-white">${o.odds.toFixed(2)}</span>
          <button type="button" data-remove-event="${esc(m.eventId)}" class="p-1 rounded-md text-slate-400 hover:text-rose-300 cursor-pointer" aria-label="Remove">✕</button>
        </div>
      </div>
    `).join('');
  }

  function renderClvLab() {
    const data = state.analyticsData || computeLocalAnalytics(state.demoForecasts);
    const s = data.summary || {};

    const badge = document.getElementById('clvSourceBadge');
    badge.textContent = state.clvLiveMode ? 'Live SQLite Connected' : 'Local Demo Mode';
    badge.className = state.clvLiveMode
      ? 'px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
      : 'px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35';

    document.getElementById('kpiTotalLogged').textContent = s.totalLogged ?? 0;
    document.getElementById('kpiPendingGraded').textContent = `${s.gradedCount ?? 0} graded · ${s.pendingCount ?? 0} pending`;
    document.getElementById('kpiAvgClv').textContent = `${(s.avgClvPct ?? 0) >= 0 ? '+' : ''}${(s.avgClvPct ?? 0).toFixed(2)}%`;
    document.getElementById('kpiClvTStat').textContent = `t=${(s.clvTStat ?? 0).toFixed(2)}`;
    document.getElementById('kpiClvTracked').textContent = `${s.clvTrackedCount ?? 0} closing lines`;
    document.getElementById('kpiBss').textContent = (s.brierSkillScore ?? 0).toFixed(3);
    document.getElementById('kpiBrierVsMarket').textContent = `${(s.brierScore ?? 0).toFixed(3)} vs ${(s.marketBrierScore ?? 0).toFixed(3)} mkt`;
    document.getElementById('kpiOutcomeMinusPrice').textContent = `${(s.avgOutcomeMinusPrice ?? 0) >= 0 ? '+' : ''}${(s.avgOutcomeMinusPrice ?? 0).toFixed(1)}%`;
    document.getElementById('kpiLogLoss').textContent = (s.logLoss ?? 0).toFixed(3);

    // Calibration Bars
    const bins = data.calibrationBins || [];
    document.getElementById('calibrationBinsContainer').innerHTML = bins.map(b => `
      <div class="grid grid-cols-12 gap-2 items-center text-xs font-mono tabular-nums">
        <div class="col-span-3 sm:col-span-2 font-bold text-slate-300">${esc(b.label)} <span class="text-slate-500">(${b.count})</span></div>
        <div class="col-span-9 sm:col-span-10 space-y-1">
          <div class="flex items-center gap-2">
            <div class="flex-1 h-2 rounded-full bg-[#090D12] overflow-hidden"><div class="h-full bg-sky-400 rounded-full" style="width:${Math.min(100, b.avgPredicted || 0).toFixed(1)}%"></div></div>
            <span class="w-12 text-right text-[11px] text-sky-300">${(b.avgPredicted || 0).toFixed(1)}%</span>
          </div>
          <div class="flex items-center gap-2">
            <div class="flex-1 h-2 rounded-full bg-[#090D12] overflow-hidden"><div class="h-full bg-emerald-400 rounded-full" style="width:${Math.min(100, b.actualRate || 0).toFixed(1)}%"></div></div>
            <span class="w-12 text-right text-[11px] text-emerald-300">${(b.actualRate || 0).toFixed(1)}%</span>
          </div>
        </div>
      </div>
    `).join('');

    // Forecasts Table
    const rows = data.recentForecasts || [];
    document.getElementById('forecastsTableBody').innerHTML = rows.map(f => {
      const ko = formatLocalKickoff(f.kickoffMs, f.kickoffISO);
      const clv = f.closingOdds ? ((1 / f.closingOdds - 1 / f.entryOdds) * 100) : null;
      const brier = (f.result === 'win' || f.result === 'loss')
        ? Math.pow((f.statProb / 100) - (f.result === 'win' ? 1 : 0), 2).toFixed(3)
        : '—';
      const res = f.result || 'pending';
      return `
        <tr class="hover:bg-[#151C26]/40">
          <td class="px-3.5 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">${esc(ko.day)} ${esc(ko.time)}</td>
          <td class="px-3.5 py-2.5">
            <p class="font-bold text-white">${esc(f.match)}</p>
            <p class="text-[11px] text-emerald-300">${esc(f.pick)}</p>
          </td>
          <td class="px-3.5 py-2.5 text-right font-mono font-bold text-white">${Number(f.entryOdds).toFixed(2)}</td>
          <td class="px-3.5 py-2.5 text-right font-mono text-slate-300">${f.closingOdds ? Number(f.closingOdds).toFixed(2) : '—'}</td>
          <td class="px-3.5 py-2.5 text-right font-mono font-bold ${clv === null ? 'text-slate-500' : clv >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${clv === null ? '—' : `${clv >= 0 ? '+' : ''}${clv.toFixed(1)}%`}</td>
          <td class="px-3.5 py-2.5 text-right font-mono text-sky-300">${Number(f.statProb).toFixed(1)}%</td>
          <td class="px-3.5 py-2.5 text-right font-mono text-slate-300">${brier}</td>
          <td class="px-3.5 py-2.5 text-right whitespace-nowrap">
            <div class="inline-flex gap-1">
              <button type="button" data-grade-id="${esc(f.id)}" data-grade-val="win" class="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${res === 'win' ? 'bg-emerald-500 text-[#090D12]' : 'bg-[#151C26] text-slate-300 hover:text-emerald-300'}">Win</button>
              <button type="button" data-grade-id="${esc(f.id)}" data-grade-val="loss" class="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${res === 'loss' ? 'bg-rose-500 text-white' : 'bg-[#151C26] text-slate-300 hover:text-rose-300'}">Loss</button>
              <button type="button" data-grade-id="${esc(f.id)}" data-grade-val="void" class="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${res === 'void' ? 'bg-slate-600 text-white' : 'bg-[#151C26] text-slate-400 hover:text-white'}">Void</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderSplitGrid() {
    const grid = document.getElementById('splitGrid');
    if (state.subSlips.length === 0) {
      grid.innerHTML = '<div class="col-span-full rounded-2xl bg-[#0F141B] border border-[#1F2937] py-10 text-center text-xs text-slate-400">Add at least 2 legs to split.</div>';
      return;
    }
    grid.innerHTML = state.subSlips.map((sub, idx) => {
      const s = calcSlipStats(sub.entries);
      const k = computeKelly(s.combinedOdds, s.adjHit);
      return `
        <div class="rounded-2xl bg-[#0F141B] border border-[#1F2937] p-4 flex flex-col justify-between gap-3">
          <div class="space-y-2.5">
            <div class="flex items-start justify-between gap-2 pb-2 border-b border-[#1F2937]">
              <div>
                <h3 class="text-sm font-bold text-white">${esc(sub.title)}</h3>
                <p class="text-[11px] font-mono text-slate-400">${s.legs} legs · Hit <strong class="text-sky-300">${fmtPercent(s.trueHit)}</strong> · Q-Kelly: <strong class="${k.positiveEv ? 'text-emerald-400' : 'text-orange-300'}">${k.positiveEv ? fmtNum(k.stake, 0) : 'Rec/Small'}</strong></p>
              </div>
              <span class="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 font-mono text-sm font-extrabold text-emerald-300">${fmtNum(s.combinedOdds)}x</span>
            </div>
            ${sub.minted ? `<div class="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 flex items-center justify-between"><span class="font-mono text-base font-extrabold text-white">${esc(sub.minted.shareCode)}</span><a href="${esc(sub.minted.shareURL)}" target="_blank" class="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#090D12] text-[11px] font-bold">Open</a></div>` : ''}
            <div class="space-y-1 max-h-44 overflow-y-auto">
              ${sub.entries.map(({ matchMeta: m, outcome: o }) => `<div class="flex justify-between text-xs py-0.5"><span class="truncate text-slate-200">${m.sport === 'basketball' ? '🏀' : '⚽'} ${esc(m.match)} — <span class="text-emerald-400">${esc(o.pick)}</span></span><span class="font-mono font-bold text-white ml-2">${o.odds.toFixed(2)}</span></div>`).join('')}
            </div>
          </div>
          <button type="button" data-mint-sub="${idx}" ${sub.minting ? 'disabled' : ''} class="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#090D12] font-extrabold text-xs cursor-pointer">
            ${sub.minting ? 'Minting...' : 'Mint Football.com Code'}
          </button>
        </div>
      `;
    }).join('');
  }

  function populateConverterDropdowns() {
    const fromSel = document.getElementById('convFromSelect');
    const toSel = document.getElementById('convToSelect');
    const ins = state.bookies.filter(b => !b.inputDisabled);
    const outs = state.bookies.filter(b => !b.outputDisabled);
    const lbl = b => `${b.name.toUpperCase()} — ${b.country} (${b.countryShortCode})`;
    fromSel.innerHTML = ins.map((b, i) => `<option value="${i}">${esc(lbl(b))}</option>`).join('');
    toSel.innerHTML = outs.map((b, i) => `<option value="${i}">${esc(lbl(b))}</option>`).join('');
  }

  function switchMainTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.main-tab-btn').forEach(btn => {
      const active = btn.getAttribute('data-main-tab') === tab;
      btn.className = active
        ? 'main-tab-btn py-2.5 px-2.5 rounded-xl text-xs font-bold transition cursor-pointer bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
        : 'main-tab-btn py-2.5 px-2.5 rounded-xl text-xs font-semibold transition cursor-pointer text-slate-400 hover:text-slate-200 border border-transparent';
    });
    ['pool', 'clv', 'splitter', 'converter', 'methodology'].forEach(k => {
      const id = 'panel' + k.charAt(0).toUpperCase() + k.slice(1);
      document.getElementById(id).classList.toggle('hidden', tab !== k);
    });
    if (tab === 'splitter') computeSubSlips();
    if (tab === 'clv') renderClvLab();
  }

  /* =====================================================================
     9. EVENT BINDINGS & INIT
     ===================================================================== */
  function bindEvents() {
    document.getElementById('inputApiBase').addEventListener('change', e => {
      state.apiBase = e.target.value.trim() || 'http://localhost:3011';
      try { localStorage.setItem('accaforge_v3_api_base', state.apiBase); } catch (_) {}
      checkBackendConnection(true);
    });
    document.getElementById('selectCountry').addEventListener('change', e => { state.country = e.target.value; renderMintedCodeCard(); });
    document.getElementById('btnCheckConn').addEventListener('click', () => checkBackendConnection(true));
    document.getElementById('btnRetryFromBanner').addEventListener('click', () => checkBackendConnection(true));
    document.getElementById('btnDismissBanner').addEventListener('click', () => document.getElementById('httpsNoticeBanner').classList.add('hidden'));

    document.getElementById('btnToggleFilters').addEventListener('click', () => {
      const b = document.getElementById('filterPanelBody');
      document.getElementById('btnToggleFilters').textContent = b.classList.toggle('hidden') ? 'Show' : 'Hide';
    });
    document.getElementById('btnToggleSecondary').addEventListener('click', () => {
      const hidden = document.getElementById('secondaryControlsWrap').classList.toggle('hidden');
      document.getElementById('secondaryChevron').classList.toggle('rotate-180', !hidden);
    });

    document.querySelectorAll('.sport-tab-btn').forEach(btn => btn.addEventListener('click', () => { state.sport = btn.getAttribute('data-sport'); renderAll(); }));
    document.getElementById('chkIncludeProps').addEventListener('change', e => { state.includeProps = e.target.checked; renderSportAndPropPills(); });
    document.querySelectorAll('.prop-cat-btn').forEach(btn => btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-prop-cat');
      if (state.propCategories.has(cat)) state.propCategories.delete(cat); else state.propCategories.add(cat);
      renderSportAndPropPills();
    }));
    document.getElementById('selectMaxPropEvents').addEventListener('change', e => { state.maxPropEvents = parseInt(e.target.value, 10) || 25; });

    document.getElementById('inputMinProb').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) { state.minProb = v; renderAll(); } });
    document.getElementById('inputMaxProb').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) { state.maxProb = v; renderAll(); } });
    document.querySelectorAll('.prob-preset-btn').forEach(btn => btn.addEventListener('click', () => {
      state.minProb = Number(btn.getAttribute('data-prob-min'));
      state.maxProb = Number(btn.getAttribute('data-prob-max'));
      document.getElementById('inputMinProb').value = state.minProb;
      document.getElementById('inputMaxProb').value = state.maxProb;
      renderAll();
    }));
    document.getElementById('selectStatBasis').addEventListener('change', e => { state.statBasis = e.target.value; renderAll(); });
    document.getElementById('selectMaxVig').addEventListener('change', e => { state.maxVig = parseFloat(e.target.value) || 12; renderAll(); });

    const chkOdds = document.getElementById('chkConstrainOdds');
    chkOdds.addEventListener('change', e => {
      state.constrainOdds = e.target.checked;
      document.getElementById('inputMinOdds').disabled = !state.constrainOdds;
      document.getElementById('inputMaxOdds').disabled = !state.constrainOdds;
      document.getElementById('oddsInputsWrap').classList.toggle('opacity-45', !state.constrainOdds);
      document.getElementById('oddsInputsWrap').classList.toggle('pointer-events-none', !state.constrainOdds);
      renderAll();
    });
    document.getElementById('inputMinOdds').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) { state.minOdds = v; renderAll(); } });
    document.getElementById('inputMaxOdds').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) { state.maxOdds = v; renderAll(); } });
    document.getElementById('selectTimeline').addEventListener('change', e => { state.timeline = parseInt(e.target.value, 10) || 0; renderAll(); });
    document.getElementById('inputTargetOdds').addEventListener('input', e => { const v = parseFloat(e.target.value); if (isFinite(v)) state.targetOdds = v; });
    document.querySelectorAll('.target-preset-btn').forEach(btn => btn.addEventListener('click', () => {
      state.targetOdds = Number(btn.getAttribute('data-target-preset'));
      document.getElementById('inputTargetOdds').value = state.targetOdds;
      runAutoBuild(false);
    }));
    document.getElementById('inputMaxLegs').addEventListener('input', e => { const v = parseInt(e.target.value, 10); if (isFinite(v)) state.maxLegs = v; });
    document.getElementById('selectStrategy').addEventListener('change', e => { state.strategy = e.target.value; renderAll(); });
    document.getElementById('chkExcludeSrl').addEventListener('change', e => { state.excludeSrl = e.target.checked; renderAll(); });
    document.getElementById('chkExcludeAmateur').addEventListener('change', e => { state.excludeAmateur = e.target.checked; renderAll(); });
    document.getElementById('selectLeadTime').addEventListener('change', e => { state.leadTimeMin = parseInt(e.target.value, 10) || 0; renderAll(); });

    document.getElementById('btnScanLive').addEventListener('click', scanLiveOdds);
    document.getElementById('btnAutoBuild').addEventListener('click', () => runAutoBuild(false));
    document.getElementById('btnPipeline').addEventListener('click', handleFullPipeline);

    document.querySelectorAll('.main-tab-btn').forEach(btn => btn.addEventListener('click', () => switchMainTab(btn.getAttribute('data-main-tab'))));

    const searchEl = document.getElementById('inputSearch');
    searchEl.addEventListener('input', e => { state.searchQuery = e.target.value; document.getElementById('btnClearSearch').classList.toggle('hidden', !state.searchQuery); renderMarketPills(); renderMatchPool(); });
    document.getElementById('btnClearSearch').addEventListener('click', () => { state.searchQuery = ''; searchEl.value = ''; document.getElementById('btnClearSearch').classList.add('hidden'); renderMarketPills(); renderMatchPool(); });
    document.getElementById('marketPills').addEventListener('click', e => { const b = e.target.closest('[data-market-pill]'); if (b) { state.activeMarket = b.getAttribute('data-market-pill'); renderMarketPills(); renderMatchPool(); } });
    document.getElementById('btnResetPoolFilters').addEventListener('click', () => {
      state.sport = 'all'; state.minProb = 40; state.maxProb = 95; state.maxVig = 15; state.activeMarket = 'All'; state.searchQuery = '';
      document.getElementById('inputMinProb').value = '40'; document.getElementById('inputMaxProb').value = '95'; document.getElementById('selectMaxVig').value = '15'; searchEl.value = '';
      renderAll();
    });
    document.getElementById('btnAddVisible').addEventListener('click', () => {
      const entries = getFilteredEntries(false);
      entries.forEach(({ matchMeta, activeOutcome }) => state.slipMap.set(matchMeta.eventId, { matchMeta, outcome: activeOutcome }));
      renderAll(); showToast(`Added ${entries.length} legs.`, 'emerald');
    });
    document.getElementById('btnCleanSlip').addEventListener('click', () => {
      for (const [id, item] of state.slipMap.entries()) {
        if (!outcomePassesFilters(item.outcome, true)) state.slipMap.delete(id);
      }
      renderAll(); showToast('Synced slip to active filters.', 'sky');
    });

    const poolList = document.getElementById('matchPoolList');
    poolList.addEventListener('change', e => {
      const sel = e.target.closest('[data-outcome-select]');
      if (!sel) return;
      const id = sel.getAttribute('data-outcome-select');
      state.chosenOutcomeByEvent.set(id, sel.value);
      if (state.slipMap.has(id)) {
        const m = state.pool.find(x => x.eventId === id);
        const o = m?.outcomes.find(x => x.key === sel.value);
        if (m && o) state.slipMap.set(id, { matchMeta: m, outcome: o });
      }
      renderAll();
    });
    poolList.addEventListener('click', e => {
      const propBtn = e.target.closest('[data-fetch-props]');
      if (propBtn) { fetchEventProps(propBtn.getAttribute('data-fetch-props')); return; }
      const tog = e.target.closest('[data-toggle-event]');
      if (!tog) return;
      const id = tog.getAttribute('data-toggle-event');
      if (state.slipMap.has(id)) state.slipMap.delete(id);
      else {
        const entry = getFilteredEntries(false).find(x => x.matchMeta.eventId === id);
        if (entry) state.slipMap.set(id, { matchMeta: entry.matchMeta, outcome: entry.activeOutcome });
      }
      renderAll();
    });

    // Betslip & Kelly Controls
    document.getElementById('chkAutoLogClv').addEventListener('change', e => { state.autoLogClv = e.target.checked; });
    document.getElementById('btnCopyMintedCode').addEventListener('click', () => { if (state.minted.shareCode) copyToClipboard(state.minted.shareCode, `Copied ${state.minted.shareCode}`); });
    document.getElementById('btnMintCode').addEventListener('click', handleMintMainSlip);
    document.getElementById('slipLegsList').addEventListener('click', e => { const b = e.target.closest('[data-remove-event]'); if (b) { state.slipMap.delete(b.getAttribute('data-remove-event')); renderAll(); } });
    document.getElementById('btnClearSlip').addEventListener('click', () => { state.slipMap.clear(); renderAll(); });
    document.getElementById('btnCopyTextSlip').addEventListener('click', () => {
      const entries = getActiveSlipEntries();
      if (!entries.length) return;
      const txt = entries.map((x, i) => `${i + 1}. ${x.matchMeta.match} -> ${x.outcome.pick} @ ${x.outcome.odds.toFixed(2)}`).join('\n');
      copyToClipboard(txt, 'Copied text slip!');
    });

    document.getElementById('inputBankroll').addEventListener('input', e => { state.bankroll = parseFloat(e.target.value) || 0; renderBetslip(); });
    document.getElementById('selectKellyFraction').addEventListener('change', e => { state.kellyFraction = parseFloat(e.target.value) || 0.25; renderBetslip(); });
    document.getElementById('inputMaxSlipCap').addEventListener('input', e => { state.maxSlipCap = parseFloat(e.target.value) || 5; renderBetslip(); });
    document.getElementById('inputErrorBuffer').addEventListener('input', e => { state.errorBuffer = parseFloat(e.target.value) || 0; renderBetslip(); });
    document.querySelectorAll('.mc-mode-btn').forEach(btn => btn.addEventListener('click', () => {
      state.mcMode = btn.getAttribute('data-mc-mode');
      document.querySelectorAll('.mc-mode-btn').forEach(b => {
        const act = b.getAttribute('data-mc-mode') === state.mcMode;
        b.className = act ? 'mc-mode-btn px-2 py-1 rounded-md bg-sky-500/20 text-sky-300 cursor-pointer' : 'mc-mode-btn px-2 py-1 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer';
      });
      runMonteCarloSimulation();
    }));
    document.getElementById('btnRunMonteCarlo').addEventListener('click', runMonteCarloSimulation);

    // CLV Lab Controls
    document.getElementById('btnRefreshAnalytics').addEventListener('click', () => fetchAnalytics(false));
    document.getElementById('btnRefreshClv').addEventListener('click', handleRefreshClv);
    document.getElementById('btnExportCsv').addEventListener('click', exportForecastsCsv);
    document.getElementById('forecastsTableBody').addEventListener('click', e => {
      const b = e.target.closest('[data-grade-id]');
      if (b) gradeForecast(b.getAttribute('data-grade-id'), b.getAttribute('data-grade-val'));
    });

    // Splitter & Converter
    document.getElementById('splitMode').addEventListener('change', e => {
      state.splitMode = e.target.value;
      document.getElementById('splitCountWrap').classList.toggle('hidden', state.splitMode !== 'count');
      document.getElementById('splitTargetWrap').classList.toggle('hidden', state.splitMode !== 'target');
      computeSubSlips();
    });
    document.getElementById('splitCountInput').addEventListener('input', e => { state.splitCount = parseInt(e.target.value, 10) || 3; computeSubSlips(); });
    document.getElementById('splitTargetInput').addEventListener('input', e => { state.splitTargetOdds = parseFloat(e.target.value) || 6; computeSubSlips(); });
    document.getElementById('btnGenerateSplits').addEventListener('click', computeSubSlips);
    document.getElementById('splitGrid').addEventListener('click', e => { const b = e.target.closest('[data-mint-sub]'); if (b) mintSubSlip(parseInt(b.getAttribute('data-mint-sub'), 10)); });

    document.getElementById('converterForm').addEventListener('submit', handleConvertCode);
    document.getElementById('btnSwapBookies').addEventListener('click', () => {
      // From/To lists are filtered differently (inputDisabled vs outputDisabled),
      // so swap by bookie identity, not by option index.
      const fromSel = document.getElementById('convFromSelect');
      const toSel = document.getElementById('convToSelect');
      const ins = state.bookies.filter(b => !b.inputDisabled);
      const outs = state.bookies.filter(b => !b.outputDisabled);
      const curFrom = ins[parseInt(fromSel.value, 10)];
      const curTo = outs[parseInt(toSel.value, 10)];
      if (!curFrom || !curTo) return;
      const same = (a, b) => a.name === b.name && a.countryShortCode === b.countryShortCode;
      const newFromIdx = ins.findIndex(b => same(b, curTo));
      const newToIdx = outs.findIndex(b => same(b, curFrom));
      if (newFromIdx < 0 || newToIdx < 0) {
        showToast(`${curFrom.name.toUpperCase()} can't be used as a destination — swap not possible.`, 'amber');
        return;
      }
      fromSel.value = String(newFromIdx);
      toSel.value = String(newToIdx);
    });
    document.getElementById('convResultBox').addEventListener('click', e => { const b = e.target.closest('[data-copy-conv]'); if (b) copyToClipboard(b.getAttribute('data-copy-conv'), 'Copied!'); });

    // Mobile Drawer
    const drawer = document.getElementById('betslipDrawer');
    const backdrop = document.getElementById('mobileSlipBackdrop');
    document.getElementById('btnOpenDrawer').addEventListener('click', () => { backdrop.classList.remove('hidden'); drawer.classList.remove('translate-y-full'); });
    const closeD = () => { backdrop.classList.add('hidden'); drawer.classList.add('translate-y-full'); };
    document.getElementById('btnCloseDrawer').addEventListener('click', closeD);
    backdrop.addEventListener('click', closeD);
    window.addEventListener('resize', () => { if (state.lastMcResult) renderMonteCarloOutput(); });
  }

  function init() {
    try {
      const savedApi = localStorage.getItem('accaforge_v3_api_base');
      if (savedApi) { state.apiBase = savedApi; document.getElementById('inputApiBase').value = savedApi; }
      const savedDemo = localStorage.getItem('accaforge_v3_demo_forecasts');
      if (savedDemo) state.demoForecasts = JSON.parse(savedDemo);
    } catch (_) {}

    populateConverterDropdowns();
    bindEvents();
    runAutoBuild(true);
    state.analyticsData = computeLocalAnalytics(state.demoForecasts);
    renderClvLab();
    runMonteCarloSimulation();
    checkBackendConnection(false);
  }

  init();
