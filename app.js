/* ============================================================
   ValuLens — Investor-Grade Valuation & Pitch Deck Grader
   Client-side valuation, readiness and red-flag engine.
   Runs 100% in the browser — no data leaves this tab.
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- Config ---------------- */
  var CFG = {
    CHECKOUT_URL_MEMO: '',
    CHECKOUT_URL_ADVISOR: '',
    LEAD_ENDPOINT: '',
    CONTACT_EMAIL: 'clara@starion.partners'
  };
  if (window.VALU_LENS_CONFIG) {
    Object.keys(CFG).forEach(function (k) {
      var val = window.VALU_LENS_CONFIG[k];
      if (typeof val === 'string' && val.trim() !== '') CFG[k] = val.trim();
    });
  }

  /* ---------------- Benchmark model (2026) ---------------- */
  var SECTORS = {
    saas:     { label: 'SaaS / B2B Software',   short: 'SaaS',     gmBench: 78, seedMult: [5.0, 10.0], aMult: [6.5, 12.0], preFactor: 1.0 },
    ai:       { label: 'AI / AI-Native',        short: 'AI',       gmBench: 62, seedMult: [8.0, 16.0], aMult: [9.0, 18.0], preFactor: 1.25 },
    consumer: { label: 'Consumer',              short: 'Consumer', gmBench: 55, seedMult: [2.5, 5.5],  aMult: [3.0, 6.5],  preFactor: 0.85 },
    fintech:  { label: 'Fintech',               short: 'Fintech',  gmBench: 60, seedMult: [4.5, 9.0],  aMult: [5.5, 10.5], preFactor: 1.0 },
    commerce: { label: 'Commerce / Marketplace', short: 'Commerce', gmBench: 42, seedMult: [2.0, 4.5],  aMult: [2.5, 5.5],  preFactor: 0.75 }
  };

  var STAGES = {
    preseed: { label: 'Pre-Seed', targetArr: 120000,   growthBench: 150, anchor: [1500000, 2800000, 4500000] },
    seed:    { label: 'Seed',     targetArr: 750000,   growthBench: 100, anchor: [3500000, 5800000, 8500000], blendMinRev: 50000, blendTargetRev: 750000 },
    seriesa: { label: 'Series A', targetArr: 4000000,  growthBench: 70,  anchor: [10000000, 15000000, 22000000] }
  };

  var GRADES = [
    { min: 85, label: 'Investor-Ready',           tone: 'emerald', blurb: 'Top-quartile profile — you can open an investor process now.' },
    { min: 72, label: 'Strong — Minor Gaps',      tone: 'blue',    blurb: 'Investable profile with a few proof points to tighten.' },
    { min: 58, label: 'Promising — Needs Proof',  tone: 'amber',   blurb: 'Fix the lowest-scoring areas before you launch the raise.' },
    { min: 42, label: 'Early — Fix Fundamentals', tone: 'orange',  blurb: 'Fundamentals need work before institutional investor meetings.' },
    { min: 0,  label: 'High Risk',                tone: 'red',     blurb: 'Significant structural gaps for an institutional raise.' }
  ];

  var CHECK_TAGS = {
    1: 'Runway', 2: 'Capital efficiency', 3: 'Gross margin', 4: 'Growth durability', 5: 'Rule of 40',
    6: 'Traction scale', 7: 'Valuation–growth multiple', 8: 'Funding gap to 18 months', 9: 'Pitch evidence', 10: 'Overall readiness'
  };

  var PRODUCTS = {
    memo: {
      label: 'Full Investor-Grade Valuation & 10-Point Red-Flag Memo',
      price: '$49',
      points: [
        'Complete 10-point red-flag checklist with severity + fix roadmap',
        'Full valuation breakdown: multiple band, adjustments, benchmark comparison',
        'Investor-ready one-page valuation story for your deck appendix',
        '2-page PDF + private web report, delivered within 24 hours'
      ]
    },
    advisor: {
      label: '1:1 Async Deal-Advisor Deck & Financial Model Review',
      price: '$199',
      points: [
        'Everything in the $49 Memo',
        'Slide-by-slide pitch deck feedback in a private async video review',
        'Valuation, runway and cap-table sanity check',
        'Three rounds of async email Q&A over two weeks'
      ]
    }
  };

  /* ---------------- Helpers ---------------- */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var a = Math.abs(n);
    function trim(x, d) { return String(parseFloat(x.toFixed(d))); }
    if (a >= 1e9) return '$' + trim(n / 1e9, 2) + 'B';
    if (a >= 1e6) {
      var m = n / 1e6;
      return '$' + trim(m, m >= 100 ? 0 : m >= 10 ? 1 : 2) + 'M';
    }
    if (a >= 1e3) return '$' + trim(n / 1e3, a >= 1e5 ? 0 : 1) + 'K';
    return '$' + Math.round(n);
  }

  function roundNice(n) {
    if (!isFinite(n) || n <= 0) return 0;
    var mag = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / mag) * mag;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function gradeFor(total) {
    for (var i = 0; i < GRADES.length; i++) if (total >= GRADES[i].min) return GRADES[i];
    return GRADES[GRADES.length - 1];
  }

  /* ---------------- Pitch summary analysis ---------------- */
  var METRIC_WORDS = ['arr', 'mrr', 'revenue', 'customer', 'customers', 'user', 'users', 'waitlist', 'signup', 'signups', 'sign-up', 'sign-ups',
    'pilot', 'pilots', 'loi', 'lois', 'retention', 'nrr', 'churn', 'cac', 'ltv', 'pipeline', 'cohort', 'cohorts', 'mom', 'yoy',
    'gmv', 'dau', 'mau', 'download', 'downloads', 'pre-order', 'pre-orders', 'preorder', 'preorders', 'contract', 'contracts',
    'signed', 'booking', 'bookings', 'backlog', 'paying', 'account', 'accounts'];

  function analyzePitch(text) {
    var t = (text || '').trim();
    if (!t) return { numHits: 0, metricHits: 0, score: 0, empty: true };
    var lower = t.toLowerCase();
    var found = {};
    METRIC_WORDS.forEach(function (w) {
      var re = new RegExp('(^|[^a-z0-9])' + w.replace(/[-]/g, '\\-') + '([^a-z0-9]|$)');
      if (re.test(lower)) found[w] = true;
    });
    var metricHits = Object.keys(found).length;
    var numMatches = lower.match(/\$\s?\d[\d,.]*|\d[\d,.]*\s?(?:%|x(?![a-z])|×|k(?![a-z])|m(?![a-z])|bn(?![a-z])|b(?![a-z]))|\b\d{2,}\b/g) || [];
    var uniq = {};
    numMatches.forEach(function (m) { uniq[m.replace(/\s+/g, '')] = true; });
    var numHits = Object.keys(uniq).length;
    var score = clamp(0.1 + 0.11 * Math.min(numHits, 4) + 0.09 * Math.min(metricHits, 4), 0.1, 1);
    return { numHits: numHits, metricHits: metricHits, score: score, empty: false };
  }

  /* ---------------- Valuation engine ---------------- */
  function qualityFactor(i) {
    var S = STAGES[i.stage], sec = SECTORS[i.sector];
    var growthRatio = i.growth / S.growthBench;
    var gF = clamp(0.78 + 0.22 * growthRatio, 0.78, 1.32);
    var mF = clamp(1 + ((i.grossMargin - sec.gmBench) / 100) * 0.9, 0.82, 1.12);
    var burnAnnual = i.monthlyBurn * 12;
    var eff = burnAnnual <= 0 ? Infinity : i.revenue / burnAnnual;
    var eF = eff >= 1 ? 1.12 : eff >= 0.5 ? 1.06 : eff >= 0.25 ? 1.0 : eff >= 0.10 ? 0.93 : 0.86;
    var rF = i.runway >= 18 ? 1.06 : i.runway >= 12 ? 1.0 : i.runway >= 9 ? 0.96 : i.runway >= 6 ? 0.90 : 0.82;
    var w = i.stage === 'preseed'
      ? { g: (i.revenue > 0 ? 0.5 : 0.2), m: 0.6, e: 0.35, r: 0.6 }
      : { g: 1, m: 1, e: 0.8, r: 0.8 };
    var Q = 1;
    Q *= 1 + (gF - 1) * w.g;
    Q *= 1 + (mF - 1) * w.m;
    Q *= 1 + (eF - 1) * w.e;
    Q *= 1 + (rF - 1) * w.r;
    return clamp(Q, 0.55, 1.45);
  }

  function tractionBonus(rev) {
    if (rev >= 250000) return 1.15;
    if (rev >= 100000) return 1.10;
    if (rev >= 25000) return 1.05;
    if (rev > 0) return 1.02;
    return 1.0;
  }

  function computeValuation(i) {
    var S = STAGES[i.stage], sec = SECTORS[i.sector];
    var Q = qualityFactor(i);
    var low, mid, high, method, benchText, band = null, blendWeight = 1;

    if (i.stage === 'preseed') {
      var f = sec.preFactor * Q * tractionBonus(i.revenue);
      var aLow0 = S.anchor[0] * sec.preFactor, aHigh0 = S.anchor[2] * sec.preFactor;
      low = S.anchor[0] * f; mid = S.anchor[1] * f; high = S.anchor[2] * f;
      method = 'Stage anchor — team, market & traction';
      benchText = 'Pre-seed anchor ' + money(aLow0) + '–' + money(aHigh0) + ' × Q ' + Q.toFixed(2) + (tractionBonus(i.revenue) > 1 ? ' × traction ' + tractionBonus(i.revenue).toFixed(2) : '');
    } else if (i.stage === 'seed') {
      band = sec.seedMult;
      var mLow = band[0] * Q, mHigh = band[1] * Q, mMid = (mLow + mHigh) / 2;
      var w = clamp((i.revenue - S.blendMinRev) / (S.blendTargetRev - S.blendMinRev), 0, 1);
      blendWeight = w;
      var af = sec.preFactor * (1 + (Q - 1) * 0.5);
      var aLow = S.anchor[0] * af, aMid = S.anchor[1] * af, aHigh = S.anchor[2] * af;
      low = w * i.revenue * mLow + (1 - w) * aLow;
      mid = w * i.revenue * mMid + (1 - w) * aMid;
      high = w * i.revenue * mHigh + (1 - w) * aHigh;
      if (w <= 0.01) {
        method = 'Seed stage anchor (low revenue blend)';
        benchText = 'Seed anchor ' + money(S.anchor[0] * sec.preFactor) + '–' + money(S.anchor[2] * sec.preFactor) + ' × Q ' + Q.toFixed(2);
      } else if (w >= 0.99) {
        method = 'EV/ARR multiple';
        benchText = band[0].toFixed(1) + '–' + band[1].toFixed(1) + '× ARR × Q ' + Q.toFixed(2) + ' = ' + mLow.toFixed(1) + '–' + mHigh.toFixed(1) + '×';
      } else {
        method = 'Blended: EV/ARR multiple (' + Math.round(w * 100) + '%) + stage anchor (' + Math.round((1 - w) * 100) + '%)';
        benchText = 'Seed band ' + band[0].toFixed(1) + '–' + band[1].toFixed(1) + '× ARR → ' + mLow.toFixed(1) + '–' + mHigh.toFixed(1) + '× after Q ' + Q.toFixed(2);
      }
    } else {
      band = sec.aMult;
      var xLow = band[0] * Q, xHigh = band[1] * Q, xMid = (xLow + xHigh) / 2;
      var penalty = i.revenue < 1000000 ? 0.8 : 1;
      low = i.revenue * xLow * penalty; mid = i.revenue * xMid * penalty; high = i.revenue * xHigh * penalty;
      method = penalty < 1 ? 'EV/ARR multiple — 0.8× stage-mismatch discount applied' : 'EV/ARR multiple';
      benchText = band[0].toFixed(1) + '–' + band[1].toFixed(1) + '× ARR × Q ' + Q.toFixed(2) + ' = ' + xLow.toFixed(1) + '–' + xHigh.toFixed(1) + '×' + (penalty < 1 ? ' × 0.8' : '');
    }

    return {
      low: roundNice(low), mid: roundNice(mid), high: roundNice(high),
      Q: Q, method: method, benchText: benchText, band: band, blendWeight: blendWeight,
      impliedMultiple: i.revenue > 0 ? mid / i.revenue : null
    };
  }

  /* ---------------- Investor Readiness Score (0–100) ---------------- */
  function computeReadiness(i, v, ev) {
    var S = STAGES[i.stage], sec = SECTORS[i.sector];
    var burnAnnual = i.monthlyBurn * 12;
    var eff = burnAnnual <= 0 ? Infinity : i.revenue / burnAnnual;

    var tractionRatio = i.revenue / S.targetArr;
    var tractionS = clamp(0.08 + 0.92 * Math.sqrt(Math.max(tractionRatio, 0)), 0, 1);

    var growthRatio = i.growth / S.growthBench;
    var growthS = (i.revenue <= 0 && i.stage === 'preseed') ? 0.6 : clamp(0.2 + 0.6 * growthRatio, 0.2, 1);

    var marginS = clamp(0.7 + ((i.grossMargin - sec.gmBench) / 100) * 1.5, 0.15, 1);

    var effS = eff >= 1 ? 1 : eff >= 0.5 ? 0.85 : eff >= 0.25 ? 0.7 : eff >= 0.1 ? 0.5 : eff >= 0.05 ? 0.3 : 0.15;

    var runwayS = clamp(Math.pow(Math.max(i.runway, 0) / 18, 0.75), 0.04, 1);

    var rule40 = i.growth + i.grossMargin;
    var rule40S = (i.stage === 'preseed' && i.revenue < 100000) ? 0.7 : clamp((rule40 - 10) / 60, 0.05, 1);

    var parts = [
      { key: 'traction',   short: 'Traction',     weight: 22, score: tractionS, label: 'Traction vs ' + S.label + ' scale (target ' + money(S.targetArr) + ' ARR)' },
      { key: 'growth',     short: 'Growth',       weight: 18, score: growthS,   label: 'Growth vs ' + S.growthBench + '% ' + S.label + ' benchmark' },
      { key: 'margin',     short: 'Gross margin', weight: 14, score: marginS,   label: 'Gross margin vs ' + sec.gmBench + '% ' + sec.short + ' benchmark' },
      { key: 'efficiency', short: 'Burn efficiency', weight: 14, score: effS,   label: 'Capital efficiency (annual revenue ÷ annual burn)' },
      { key: 'runway',     short: 'Runway',       weight: 16, score: runwayS,   label: 'Runway (18+ months = full marks)' },
      { key: 'rule40',     short: 'Rule of 40',   weight: 8,  score: rule40S,   label: 'Rule of 40 (growth + gross margin)' },
      { key: 'evidence',   short: 'Pitch evidence', weight: 8, score: ev.score,  label: 'Quantified traction evidence in pitch summary' }
    ];
    var total = 0;
    parts.forEach(function (p) { p.points = p.weight * p.score; total += p.points; });
    total = Math.round(total);
    return { total: total, grade: gradeFor(total), parts: parts };
  }

  /* ---------------- 10-Point Red-Flag Checklist ---------------- */
  function buildFlags(i, v, r, ev) {
    var S = STAGES[i.stage], sec = SECTORS[i.sector];
    var runway = i.runway;
    var burnAnnual = i.monthlyBurn * 12;
    var flags = [];

    function add(id, weight, severity, title, body, fix) {
      flags.push({ id: id, weight: weight, severity: severity, title: title, body: body, fix: fix || '', tag: CHECK_TAGS[id] });
    }

    /* 1 — Runway */
    if (runway < 6) {
      add(1, 10, 'fail', 'Runway under 6 months (' + runway + ' mo)',
        'At ' + money(i.monthlyBurn) + '/mo burn you have roughly ' + runway + ' months of cash. Investors treat under 6 months as a financing emergency — they will ask for a bridge plan or reprice the round.',
        'Cut burn or close a bridge to reach at least 9–12 months before opening the raise.');
    } else if (runway < 9) {
      add(1, 10, 'warn', 'Thin runway (' + runway + ' months)',
        'Investors typically want at least 9–12 months of runway before a raise and 12–18 months after it. At ' + money(i.monthlyBurn) + '/mo you are near the edge.',
        'Trim burn or extend runway to 12+ months; state the plan explicitly in the deck.');
    } else if (runway < 12) {
      add(1, 10, 'pass', 'Adequate runway (' + runway + ' months)',
        'You clear the 9-month floor, but top-quartile companies show 12–18 months. Not a red flag — still a point investors will probe.',
        '');
    } else {
      add(1, 10, 'pass', 'Healthy runway (' + runway + ' months)',
        'Runway of ' + runway + ' months sits in the range most Seed and Series A investors are comfortable with.', '');
    }

    /* 2 — Capital efficiency */
    if (i.monthlyBurn <= 0) {
      add(2, 9, 'pass', 'No burn — operations covered by revenue',
        'Monthly burn is $0: the business funds itself. That is rare at this stage and a strong negotiation point.', '');
    } else if (i.revenue <= 0) {
      add(2, 9, 'fail', 'Pre-revenue burn of ' + money(i.monthlyBurn) + '/mo',
        'With no revenue yet, every dollar of burn is investor money. You will spend ' + money(burnAnnual) + ' a year before showing willingness to pay.',
        'Attach demand evidence (pilots, LOIs, design partners) and a milestone-based use of funds to the ask.');
    } else {
      var ratio = burnAnnual / i.revenue;
      if (ratio > 10) {
        add(2, 9, 'fail', 'Burning ' + ratio.toFixed(1) + '× annual revenue',
          'Annual burn (' + money(burnAnnual) + ') is ' + ratio.toFixed(1) + '× your ' + money(i.revenue) + ' revenue — far below the efficiency investors tolerate even at Seed.',
          'Show a credible plan to bring the burn multiple below 2–3× with the next round.');
      } else if (ratio > 4) {
        add(2, 9, 'warn', 'High burn multiple (' + ratio.toFixed(1) + '× annual revenue)',
          'You spend about $' + ratio.toFixed(1) + ' for every $1 of annual revenue. Top-quartile Seed companies run under ~2–3×; strong Series A profiles run below 1.5×.',
          'Tie the next raise to net-new ARR per dollar burned below 1.5–2×.');
      } else {
        add(2, 9, 'pass', 'Capital efficiency in range (' + ratio.toFixed(1) + '× annual revenue)',
          'You burn about $' + ratio.toFixed(1) + ' per $1 of annual revenue — acceptable at your stage. Best-in-class is under 2×.', '');
      }
    }

    /* 3 — Gross margin */
    var mDelta = i.grossMargin - sec.gmBench;
    if (mDelta <= -15 || i.grossMargin < 30) {
      add(3, 7, 'fail', 'Gross margin ' + i.grossMargin + '% vs ' + sec.gmBench + '% ' + sec.short + ' benchmark',
        'Your margin is ' + Math.abs(mDelta) + ' points below the sector benchmark. Investors will discount revenue quality and ask whether the business can ever earn software-like margins.',
        'Lift margin toward ' + sec.gmBench + '%+: raise prices, shift mix to recurring/software revenue, or cut COGS.');
    } else if (mDelta < -3) {
      add(3, 7, 'warn', 'Gross margin below benchmark (' + i.grossMargin + '% vs ' + sec.gmBench + '%)',
        'You are ' + Math.abs(mDelta) + ' points under the ' + sec.short + ' benchmark. Fixable, but investors will ask for the path to ' + sec.gmBench + '%+.',
        'Show a 12–24 month margin bridge (pricing, hosting efficiency, mix).');
    } else {
      add(3, 7, 'pass',
        mDelta >= 0 ? 'Gross margin ' + i.grossMargin + '% — at or above the ' + sec.gmBench + '% benchmark' : 'Gross margin ' + i.grossMargin + '% — in line with the ' + sec.gmBench + '% benchmark',
        mDelta < 0 ? 'Within 3 points of the ' + sec.short + ' benchmark — investors will treat it as in line.' : mDelta >= 10 ? 'Top-quartile margin for ' + sec.short + ' — a real leverage point in pricing.' : 'In line with the ' + sec.short + ' benchmark.', '');
    }

    /* 4 — Growth */
    var gRatio = i.growth / S.growthBench;
    if (i.revenue <= 0 && i.stage === 'preseed') {
      add(4, 8, 'pass', 'Growth not yet measurable (pre-revenue)',
        'At pre-seed without revenue, investors look at engagement, pipeline and waitlist growth rather than YoY revenue growth.', '');
    } else if (gRatio < 0.5) {
      add(4, 8, 'fail', 'Growth ' + i.growth + '% — well below the ' + S.growthBench + '% ' + S.label + ' benchmark',
        'At this pace investors will question product-market fit and whether the next round is a down-round risk.',
        'Bring a 3–6 month re-acceleration trend (channel tests, pricing, retention) before raising.');
    } else if (gRatio < 0.85) {
      add(4, 8, 'warn', 'Growth ' + i.growth + '% — below the ' + S.growthBench + '% ' + S.label + ' benchmark',
        'Close, but under the bar most ' + S.label + ' investors underwrite. You need a stronger efficiency story to hold the multiple.',
        'Offset with NRR >100%, payback under 12 months and accelerating MoM growth.');
    } else {
      add(4, 8, 'pass', 'Growth ' + i.growth + '% — meets or beats the ' + S.growthBench + '% ' + S.label + ' benchmark',
        gRatio >= 1.5 ? 'Top-quartile pace — the single strongest lever behind your valuation range.' : 'Growth is holding up your multiple band.', '');
    }

    /* 5 — Rule of 40 */
    var r40 = i.growth + i.grossMargin;
    if (i.stage === 'preseed' && i.revenue < 100000) {
      add(5, 4, 'pass', 'Rule of 40 not yet meaningful (pre-revenue)', 'Rule of 40 (growth + margin) matters once revenue has a base; at pre-seed it is noise.', '');
    } else if (r40 < 20) {
      add(5, 4, 'fail', 'Rule of 40 score ' + r40 + ' — below 20',
        'Growth ' + i.growth + '% + margin ' + i.grossMargin + '% = ' + r40 + '. The rule of thumb: healthy companies score 40+. Below 20 means slow growth at low margin.',
        'Pick the higher-return lever: margin (pricing/mix) or repeatable growth.');
    } else if (r40 < 40) {
      add(5, 4, 'warn', 'Rule of 40 score ' + r40 + ' — below 40',
        'Growth ' + i.growth + '% + margin ' + i.grossMargin + '% = ' + r40 + '. Investors prefer 40+; below that they look for a clear path.',
        'Show a 4–6 quarter path to a Rule of 40 above 40.');
    } else {
      add(5, 4, 'pass', 'Rule of 40 score ' + r40 + ' — healthy',
        'Growth + margin of ' + r40 + ' clears the 40-point threshold — a favourite shortcut of growth investors.', '');
    }

    /* 6 — Traction scale */
    var tRatio = i.revenue / S.targetArr;
    if (i.revenue <= 0) {
      if (i.stage === 'preseed') {
        add(6, 7, 'warn', 'Pre-revenue — no paying revenue yet',
          'Pre-revenue rounds are priced on team, market and evidence. Investors will still look for proof of demand: pilots, LOIs, design partners or a waitlist.',
          'Add 3–5 quantified proof points to your pitch before raising.');
      } else {
        add(6, 7, 'fail', 'No revenue yet — far below the ' + S.label + ' bar',
          'The typical ' + S.label + ' company raises with roughly ' + money(S.targetArr) + '+ ARR. Without revenue, expect Seed-level pricing at best.',
          'Target ' + money(S.targetArr) + '+ ARR or reframe the raise as Seed/Pre-Seed.');
      }
    } else if (tRatio < 0.2) {
      add(6, 7, 'fail', 'Revenue ' + money(i.revenue) + ' is far below the ' + S.label + ' bar (' + money(S.targetArr) + '+)',
        'Your scale is roughly ' + Math.round(tRatio * 100) + '% of the typical ' + S.label + ' benchmark — a stage mismatch that caps valuation and invites down-round risk.',
        'Reframe the round size and stage, or build 6–12 months of growth first.');
    } else if (tRatio < 0.5) {
      add(6, 7, 'warn', 'Revenue ' + money(i.revenue) + ' is below the typical ' + S.label + ' range (' + money(S.targetArr) + '+)',
        'You are at ' + Math.round(tRatio * 100) + '% of the typical ' + S.label + ' benchmark. Workable with outstanding growth, but it narrows your investor pool.',
        'Lead with growth rate and efficiency to compensate for scale.');
    } else {
      add(6, 7, 'pass', 'Revenue ' + money(i.revenue) + ' is within ' + S.label + ' range',
        'At ' + Math.round(tRatio * 100) + '%+ of the ' + S.label + ' benchmark, scale is not your bottleneck.', '');
    }

    /* 7 — Valuation–growth multiple gap */
    if (i.stage === 'preseed') {
      add(7, 6, 'pass', 'Pre-seed pricing is anchor-driven, not multiple-driven',
        i.revenue > 0
          ? 'Your range is built from stage anchors adjusted for quality; at this stage investors price team and evidence more than revenue multiples (implied ' + (v.impliedMultiple ? v.impliedMultiple.toFixed(1) + '× ARR' : 'n/m') + ').'
          : 'Your range is built from stage anchors; pre-revenue companies are priced on team, market and evidence, not revenue multiples.', '');
    } else {
      var bMid = (v.band[0] + v.band[1]) / 2;
      if (gRatio < 0.5) {
        add(7, 6, 'fail', sec.short + ' sector band (~' + bMid.toFixed(1) + '× ARR) is not supported by ' + i.growth + '% growth',
          'The ~' + bMid.toFixed(1) + '× ARR band typically requires ' + S.growthBench + '%+ growth. At ' + i.growth + '% your growth-adjusted multiple is closer to ' + (bMid * Math.max(gRatio, 0.25)).toFixed(1) + '× — expect valuation pushback or a flat/down round.',
          'Re-accelerate growth, or anchor the raise on efficiency and a smaller milestone-based round.');
      } else if (gRatio < 0.85) {
        add(7, 6, 'warn', 'Multiple requires more growth (' + i.growth + '% vs ' + S.growthBench + '% benchmark)',
          'The ' + sec.short + ' band (~' + bMid.toFixed(1) + '× ARR) assumes ' + S.growthBench + '%+ growth. You are at ' + i.growth + '%, so investors will push toward the low end of the range.',
          'Make growth acceleration and capital efficiency the centre of the story.');
      } else {
        add(7, 6, 'pass', 'Valuation multiple is supported by growth',
          'At ' + i.growth + '% growth you clear the ' + S.growthBench + '% benchmark behind the ~' + bMid.toFixed(1) + '× base multiple.', '');
      }
    }

    /* 8 — Funding gap to an 18-month runway */
    var gapMonths = Math.max(0, 18 - runway);
    var gap = gapMonths * i.monthlyBurn;
    if (gap <= 0) {
      add(8, 5, 'pass', 'No runway funding gap (' + runway + ' months)',
        'You already hold 18+ months of runway — you can raise from a position of strength.', '');
    } else if (runway < 9) {
      add(8, 5, 'fail', '~' + money(gap) + ' needed to reach 18 months of runway',
        'You are ' + gapMonths + ' months short of an 18-month buffer at ' + money(i.monthlyBurn) + '/mo. Investors read this as survival capital and will price it accordingly.',
        'Size the round at ' + money(gap) + ' + a 20% buffer, with a milestone plan.');
    } else {
      add(8, 5, 'warn', '~' + money(gap) + ' gap to an 18-month runway',
        gapMonths + ' months short at ' + money(i.monthlyBurn) + '/mo. Normal while raising — but put the number in the deck so investors do not find it in diligence.',
        'Add a use-of-funds table that lands at 18+ months post-close.');
    }

    /* 9 — Pitch evidence */
    if (ev.empty) {
      add(9, 3, 'warn', 'No traction summary provided',
        'In a 30-second screen, investors look for quantified proof: revenue, growth, retention, pipeline. Your pitch summary is empty.',
        'Add 3–5 numbers: ARR, growth, customers, retention, pipeline or LOIs.');
    } else if (ev.numHits === 0 || (ev.numHits < 2 && ev.metricHits < 2)) {
      add(9, 3, 'warn', 'Pitch summary lacks quantified proof',
        'We found few hard numbers or traction metrics in your summary. Qualitative claims ("great team", "huge market") do not move investors.',
        'Rewrite the summary around 3–5 verifiable numbers and what they prove.');
    } else {
      add(9, 3, 'pass', 'Pitch summary includes quantified traction (' + ev.numHits + ' data point' + (ev.numHits === 1 ? '' : 's') + ')',
        'Concrete metrics are what investors repeat to partners. Make sure each one is verifiable in your data room.', '');
    }

    /* 10 — Overall readiness */
    var weakestParts = r.parts.slice().sort(function (a, b) { return a.score - b.score; }).slice(0, 2).map(function (p) { return p.short; });
    var weakestText = 'Smallest scoring areas: ' + weakestParts.join(' and ') + '.';
    if (r.total >= 72) {
      add(10, 3, 'pass', 'Investor-readiness score ' + r.total + '/100 — ' + r.grade.label,
        'You score in the ' + r.grade.label + ' band. ' + weakestText, '');
    } else if (r.total >= 58) {
      add(10, 3, 'warn', 'Investor-readiness score ' + r.total + '/100 — ' + r.grade.label,
        'You are mid-pack: fixable gaps hold back a stronger multiple. ' + weakestText,
        'Close the lowest-scoring areas in score order before launching the raise.');
    } else {
      add(10, 3, 'fail', 'Investor-readiness score ' + r.total + '/100 — ' + r.grade.label,
        'Several fundamentals sit below the bar investors use to filter deals. Most successful raises fix 2–3 of them first. ' + weakestText,
        'Work through the list in score order before booking investor meetings.');
    }

    var order = { fail: 0, warn: 1, pass: 2 };
    flags.sort(function (a, b) {
      return (order[a.severity] - order[b.severity]) || (b.weight - a.weight) || (a.id - b.id);
    });
    return flags;
  }

  /* ---------------- DOM refs ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var form = $('grader-form');
  var resultsEl = $('results');
  var state = { revMode: 'arr', last: null, modalKind: null, triggerEl: null };
  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var GAUGE_CIRC = 2 * Math.PI * 66;

  /* ---------------- Revenue mode toggle ---------------- */
  var segBtns = document.querySelectorAll('.seg-btn');
  Array.prototype.forEach.call(segBtns, function (btn) {
    btn.addEventListener('click', function () {
      state.revMode = btn.getAttribute('data-mode');
      Array.prototype.forEach.call(segBtns, function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $('revenue-hint').textContent = state.revMode === 'mrr'
        ? 'Monthly recurring revenue — we annualise it (×12) for the model.'
        : 'Annual recurring revenue — enter 0 if pre-revenue.';
    });
  });

  /* ---------------- Validation & reading inputs ---------------- */
  function parseNum(raw) {
    if (raw === null || raw === undefined) return NaN;
    var s = String(raw).replace(/,/g, '').trim();
    if (s === '') return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function setError(id, msg) {
    var errEl = $('err-' + id);
    var input = $(id);
    if (errEl) errEl.textContent = msg || '';
    if (input) {
      if (msg) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  function readAndValidate() {
    var fd = new FormData(form);
    var stage = fd.get('stage') || 'seed';
    var sector = fd.get('sector') || 'saas';
    var errors = [];

    var rawRev = parseNum(fd.get('revenue'));
    if (isNaN(rawRev)) { setError('revenue', 'Enter your ARR (or 0 if pre-revenue).'); errors.push('revenue'); }
    else if (rawRev < 0) { setError('revenue', 'Revenue must be 0 or more.'); errors.push('revenue'); }
    else setError('revenue', '');

    var growth = parseNum(fd.get('growth'));
    if (isNaN(growth)) { setError('growth', 'Enter your YoY growth %. Enter 0 if flat.'); errors.push('growth'); }
    else if (growth < -100 || growth > 2000) { setError('growth', 'Growth must be between -100% and 2,000%.'); errors.push('growth'); }
    else setError('growth', '');

    var gm = parseNum(fd.get('grossMargin'));
    if (isNaN(gm)) { setError('grossMargin', 'Enter gross margin %.'); errors.push('grossMargin'); }
    else if (gm < 0 || gm > 100) { setError('grossMargin', 'Gross margin must be between 0% and 100%.'); errors.push('grossMargin'); }
    else setError('grossMargin', '');

    var burn = parseNum(fd.get('monthlyBurn'));
    if (isNaN(burn)) { setError('monthlyBurn', 'Enter monthly burn (0 if profitable).'); errors.push('monthlyBurn'); }
    else if (burn < 0) { setError('monthlyBurn', 'Burn must be 0 or more.'); errors.push('monthlyBurn'); }
    else setError('monthlyBurn', '');

    var runway = parseNum(fd.get('runway'));
    if (isNaN(runway)) { setError('runway', 'Enter runway in months.'); errors.push('runway'); }
    else if (runway < 0 || runway > 120) { setError('runway', 'Runway must be between 0 and 120 months.'); errors.push('runway'); }
    else setError('runway', '');

    if (errors.length) {
      var first = $(errors[0]);
      if (first && first.focus) first.focus();
      return { ok: false };
    }

    var revenue = state.revMode === 'mrr' ? rawRev * 12 : rawRev;
    return {
      ok: true,
      inputs: {
        stage: stage, sector: sector,
        rawRev: rawRev, revMode: state.revMode,
        revenue: revenue,
        growth: growth, grossMargin: gm,
        monthlyBurn: burn, runway: runway,
        pitch: (fd.get('pitch') || '').toString()
      }
    };
  }

  /* ---------------- Run the model ---------------- */
  function run(inputs) {
    var v = computeValuation(inputs);
    var ev = analyzePitch(inputs.pitch);
    var r = computeReadiness(inputs, v, ev);
    var flags = buildFlags(inputs, v, r, ev);
    return { inputs: inputs, val: v, read: r, flags: flags, ev: ev };
  }

  /* ---------------- Rendering ---------------- */
  function flagHtml(f) {
    var chip = f.severity === 'fail' ? 'Critical' : f.severity === 'warn' ? 'Watch' : 'Strength';
    return '<div class="flag flag-' + f.severity + '">' +
      '<div class="flag-top"><span class="chip chip-' + f.severity + '">' + chip + '</span><h4>' + esc(f.title) + '</h4></div>' +
      '<p>' + esc(f.body) + '</p>' +
      (f.fix ? '<p class="flag-fix"><strong>Fix:</strong> ' + esc(f.fix) + '</p>' : '') +
      '</div>';
  }

  function render(out) {
    var i = out.inputs, v = out.val, r = out.read, flags = out.flags;
    var S = STAGES[i.stage], sec = SECTORS[i.sector];

    /* summary line */
    $('results-sub').textContent = S.label + ' · ' + sec.label + ' · ' + money(i.revenue) + ' ARR' +
      ' · ' + i.growth + '% YoY growth · ' + i.grossMargin + '% gross margin · ' + money(i.monthlyBurn) + '/mo burn · ' + i.runway + ' mo runway';

    /* valuation card */
    $('val-stage-chip').textContent = S.label + ' · ' + sec.short;
    $('val-low').textContent = money(v.low);
    $('val-high').textContent = money(v.high);
    $('val-mid').textContent = money(v.mid);
    $('val-mult').textContent = v.impliedMultiple ? v.impliedMultiple.toFixed(1) + '× ARR' : 'n/m';
    $('val-q').textContent = v.Q.toFixed(2) + '×';
    $('val-method').textContent = v.method;
    $('val-bench').textContent = v.benchText;

    /* score card */
    $('score-num').textContent = r.total;
    var fill = $('gauge-fill');
    fill.style.strokeDasharray = GAUGE_CIRC.toFixed(2);
    fill.style.strokeDashoffset = (GAUGE_CIRC * (1 - r.total / 100)).toFixed(2);
    var gradeChip = $('grade-chip');
    gradeChip.textContent = r.grade.label;
    gradeChip.className = 'grade-chip tone-' + r.grade.tone;
    $('grade-blurb').textContent = r.grade.blurb;
    $('score-rank').textContent = r.total >= 85 ? 'Top quartile (85+) — you can run a competitive process.'
      : r.total >= 72 ? 'Strong band (72+) — investable with small gaps.'
      : 'Target 72+ to enter the strong band; 85+ is top quartile.';
    $('score-band-chip').textContent = '0–100';

    $('breakdown').innerHTML = r.parts.map(function (p) {
      var pct = Math.round(p.score * 100);
      var tone = pct >= 70 ? 'good' : pct >= 45 ? 'mid' : 'low';
      return '<li class="bd-row">' +
        '<div class="bd-head"><span class="bd-label">' + esc(p.label) + '</span><span class="bd-pts">' + (Math.round(p.points * 10) / 10) + ' / ' + p.weight + '</span></div>' +
        '<div class="bd-bar"><span class="bd-fill ' + tone + '" style="width:' + pct + '%"></span></div>' +
        '</li>';
    }).join('');

    /* metrics strip */
    var burnAnnual = i.monthlyBurn * 12;
    var ratio = burnAnnual > 0 && i.revenue > 0 ? burnAnnual / i.revenue : null;
    var r40 = i.growth + i.grossMargin;
    var gap = Math.max(0, 18 - i.runway) * i.monthlyBurn;
    var mDelta = i.grossMargin - sec.gmBench;
    var tiles = [
      { k: 'Annualised revenue', v: money(i.revenue), s: i.revenue <= 0 ? 'Pre-revenue' : (i.revMode === 'mrr' ? money(i.rawRev) + '/mo × 12' : 'ARR') },
      { k: 'YoY growth', v: i.growth + '%', s: 'benchmark ' + S.growthBench + '%' },
      { k: 'Gross margin', v: i.grossMargin + '%', s: mDelta === 0 ? 'at ' + sec.short + ' benchmark' : (mDelta > 0 ? '+' : '') + mDelta + ' pts vs ' + sec.short },
      { k: 'Monthly burn', v: money(i.monthlyBurn), s: money(burnAnnual) + ' / year' },
      { k: 'Runway', v: i.runway + ' mo', s: i.runway >= 18 ? '18+ healthy' : i.runway >= 9 ? 'acceptable' : 'thin' },
      { k: 'Burn multiple', v: i.monthlyBurn <= 0 ? 'Profitable' : ratio === null ? 'n/m' : ratio.toFixed(1) + '×', s: 'annual burn ÷ revenue' },
      { k: 'Rule of 40', v: (i.stage === 'preseed' && i.revenue < 100000) ? 'n/m' : String(r40), s: 'growth + gross margin' },
      { k: 'Gap to 18-mo runway', v: gap <= 0 ? 'None' : money(gap), s: gap <= 0 ? 'You hold 18+ months' : 'at today\'s burn' }
    ];
    $('metrics-strip').innerHTML = tiles.map(function (t) {
      return '<div class="metric"><span class="k">' + esc(t.k) + '</span><span class="v">' + esc(t.v) + '</span><span class="s">' + esc(t.s) + '</span></div>';
    }).join('');

    /* top 3 flags + locked rest */
    var issues = flags.filter(function (f) { return f.severity !== 'pass'; }).length;
    $('flag-count-chip').textContent = issues === 0 ? 'No red flags — all 10 checks in range' : issues + ' of 10 checks flagged';
    var flagsSub = $('flags-sub');
    if (flagsSub) {
      flagsSub.textContent = issues === 0
        ? 'No critical red flags in the top checks — here are your three strongest signals.'
        : 'Ranked by how much they move your valuation and close rate.';
    }
    $('top-flags').innerHTML = flags.slice(0, 3).map(flagHtml).join('');

    var rest = flags.slice(3);
    $('locked-title').textContent = rest.length + ' more checks in your 10-Point Red-Flag Memo';
    $('locked-flags').innerHTML = rest.map(function (f) {
      return '<li class="locked-item">' +
        '<svg class="lock-ico" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M5.5 9V6.8a4.5 4.5 0 019 0V9M4 9h12v8H4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>' +
        '<span class="lt">Check #' + f.id + ' · ' + esc(f.tag) + '</span>' +
        '<span class="locked-peek">' + esc(f.title + ' — ' + f.body) + '</span>' +
        '</li>';
    }).join('');
  }

  /* ---------------- Form submit ---------------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var res = readAndValidate();
    if (!res.ok) return;
    var out = run(res.inputs);
    state.last = out;
    render(out);
    resultsEl.classList.remove('hidden');
    resultsEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    try { resultsEl.focus({ preventScroll: true }); } catch (err) { }
  });

  /* clear errors as the founder types */
  ['revenue', 'growth', 'grossMargin', 'monthlyBurn', 'runway'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', function () { setError(id, ''); });
  });

  $('edit-inputs').addEventListener('click', function () {
    var card = $('grader-card');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
    var rev = $('revenue');
    if (rev) rev.focus({ preventScroll: true });
  });

  /* ---------------- Sample data ---------------- */
  var SAMPLES = {
    seedSaaS: {
      stage: 'seed', sector: 'saas', mode: 'arr', revenue: 400000, growth: 120, grossMargin: 78, monthlyBurn: 40000, runway: 18,
      pitch: '$400K ARR, 120% YoY, 38 paying teams, NRR 118%, CAC payback 11 months, 2 signed enterprise LOIs.'
    },
    preSeedAI: {
      stage: 'preseed', sector: 'ai', mode: 'mrr', revenue: 5000, growth: 210, grossMargin: 60, monthlyBurn: 18000, runway: 14,
      pitch: 'Launched 6 months ago: 9 paying pilots at $5K MRR, 12% MoM growth, 3 signed LOIs with logistics firms, 400-person waitlist.'
    },
    seriesAFintech: {
      stage: 'seriesa', sector: 'fintech', mode: 'arr', revenue: 2800000, growth: 85, grossMargin: 66, monthlyBurn: 210000, runway: 15,
      pitch: '$2.8M ARR, 85% YoY growth, 1,900 SMB accounts, NRR 112%, CAC payback 11 months.'
    },
    seedCommerce: {
      stage: 'seed', sector: 'commerce', mode: 'arr', revenue: 300000, growth: 35, grossMargin: 32, monthlyBurn: 55000, runway: 5,
      pitch: 'Growing fast with a great team in a huge market.'
    }
  };

  function setRadio(name, value) {
    var els = form.querySelectorAll('input[name="' + name + '"]');
    Array.prototype.forEach.call(els, function (el) { el.checked = (el.value === value); });
  }

  function setMode(mode) {
    state.revMode = mode;
    Array.prototype.forEach.call(segBtns, function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('revenue-hint').textContent = mode === 'mrr'
      ? 'Monthly recurring revenue — we annualise it (×12) for the model.'
      : 'Annual recurring revenue — enter 0 if pre-revenue.';
  }

  var sampleSelect = $('sample-select');
  sampleSelect.addEventListener('change', function () {
    var key = sampleSelect.value;
    if (!key || !SAMPLES[key]) return;
    var s = SAMPLES[key];
    setRadio('stage', s.stage);
    setRadio('sector', s.sector);
    setMode(s.mode);
    $('revenue').value = s.revenue;
    $('growth').value = s.growth;
    $('grossMargin').value = s.grossMargin;
    $('monthlyBurn').value = s.monthlyBurn;
    $('runway').value = s.runway;
    $('pitch').value = s.pitch;
    ['revenue', 'growth', 'grossMargin', 'monthlyBurn', 'runway'].forEach(function (id) { setError(id, ''); });
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });

  /* ---------------- Checkout & lead capture ---------------- */
  var modal = $('checkout-modal');
  var step1 = $('modal-step-1');
  var step2 = $('modal-step-2');
  var leadForm = $('lead-form');
  var leadEmail = $('lead-email');

  function summaryLine(out) {
    var i = out.inputs, v = out.val, r = out.read;
    return STAGES[i.stage].label + ' · ' + SECTORS[i.sector].short +
      ' · Pre-money range ' + money(v.low) + '–' + money(v.high) + ' (mid ' + money(v.mid) + ')' +
      ' · Readiness ' + r.total + '/100 (' + r.grade.label + ')';
  }

  function buildMailto(prod, email, summary) {
    var lines = [
      'Hi Clara,', '',
      'Please send me the secure checkout link for the ' + prod.label + ' (' + prod.price + ').', '',
      'Email: ' + email
    ];
    if (summary) lines.push('', 'My ValuLens result: ' + summary);
    lines.push('', 'Thanks!');
    return 'mailto:' + CFG.CONTACT_EMAIL +
      '?subject=' + encodeURIComponent('ValuLens — ' + prod.label + ' (' + prod.price + ') request') +
      '&body=' + encodeURIComponent(lines.join('\n'));
  }

  function saveLead(lead) {
    try {
      var arr = JSON.parse(localStorage.getItem('valulens_leads') || '[]');
      arr.push(lead);
      localStorage.setItem('valulens_leads', JSON.stringify(arr.slice(-20)));
    } catch (e) { /* storage unavailable — still proceed */ }
  }

  function openModal(kind, triggerEl) {
    var prod = PRODUCTS[kind] || PRODUCTS.memo;
    state.modalKind = kind;
    state.triggerEl = triggerEl || null;
    $('modal-title').textContent = 'Checkout link connecting…';
    $('modal-desc').textContent = 'We are connecting secure checkout for the ' + prod.price + ' ' + prod.label +
      '. Leave your email and we will send your private checkout link as soon as it is live — within 24 hours.';
    $('modal-points').innerHTML = prod.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('');
    $('lead-submit').textContent = 'Reserve my ' + prod.price + ' checkout link';
    leadForm.reset();
    $('err-lead-email').textContent = '';
    leadEmail.removeAttribute('aria-invalid');
    step1.classList.remove('hidden');
    step2.classList.add('hidden');
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(function () { try { leadEmail.focus(); } catch (e) { } }, 40);
  }

  function closeModal() {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    if (state.triggerEl && state.triggerEl.focus) { try { state.triggerEl.focus(); } catch (e) { } }
    state.triggerEl = null;
  }

  $('modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });

  function showStep2(posted, prod, email, summary) {
    step1.classList.add('hidden');
    step2.classList.remove('hidden');
    $('mailto-link').href = buildMailto(prod, email, summary);
    $('contact-email-text').textContent = CFG.CONTACT_EMAIL;
    $('copy-email').textContent = 'Copy our email: ' + CFG.CONTACT_EMAIL;
    if (posted) {
      $('step2-title').textContent = 'Request received ✓';
      $('step2-desc').textContent = 'We have got your request for the ' + prod.label + ' (' + prod.price + '). We will email your secure checkout link to ' + email +
        ' within 24 hours. You can also send the prefilled email below to speed things up.';
    } else {
      $('step2-title').textContent = 'One last step — send your request';
      $('step2-desc').textContent = 'Your request is saved in this browser. To confirm and receive your checkout link, email us — the message is prefilled with your email and result summary (' + email + ').';
    }
  }

  leadForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = leadEmail.value.trim();
    var errEl = $('err-lead-email');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errEl.textContent = 'Enter a valid email address.';
      leadEmail.setAttribute('aria-invalid', 'true');
      leadEmail.focus();
      return;
    }
    errEl.textContent = '';
    leadEmail.removeAttribute('aria-invalid');

    var kind = state.modalKind || 'memo';
    var prod = PRODUCTS[kind];
    var summary = state.last ? summaryLine(state.last) : '';
    var lead = { email: email, product: kind, price: prod.price, summary: summary, ts: new Date().toISOString() };
    saveLead(lead);

    var submitBtn = $('lead-submit');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving…';

    if (CFG.LEAD_ENDPOINT) {
      fetch(CFG.LEAD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(lead)
      }).then(function (resp) {
        showStep2(resp.ok, prod, email, summary);
      }).catch(function () {
        showStep2(false, prod, email, summary);
      }).then(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Reserve my ' + prod.price + ' checkout link';
      });
    } else {
      showStep2(false, prod, email, summary);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Reserve my ' + prod.price + ' checkout link';
    }
  });

  $('copy-email').addEventListener('click', function () {
    var btn = $('copy-email');
    var text = CFG.CONTACT_EMAIL;
    function done() { btn.textContent = 'Copied ✓ — ' + text; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { btn.textContent = text; });
    } else {
      btn.textContent = text;
    }
  });

  function handleCheckout(kind, btn) {
    var url = kind === 'advisor' ? CFG.CHECKOUT_URL_ADVISOR : CFG.CHECKOUT_URL_MEMO;
    if (url) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    openModal(kind, btn);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.checkout-btn'), function (btn) {
    btn.addEventListener('click', function () {
      handleCheckout(btn.getAttribute('data-product'), btn);
    });
  });

  /* ---------------- Bootstrapping ---------------- */
  var footerEmail = $('footer-email');
  if (footerEmail) {
    footerEmail.textContent = CFG.CONTACT_EMAIL;
    footerEmail.href = 'mailto:' + CFG.CONTACT_EMAIL;
  }
  var contactText = $('contact-email-text');
  if (contactText) contactText.textContent = CFG.CONTACT_EMAIL;
  var copyBtn = $('copy-email');
  if (copyBtn) copyBtn.textContent = 'Copy our email: ' + CFG.CONTACT_EMAIL;
  var yearEl = $('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* expose for testing / debugging */
  window.ValuLens = {
    run: run,
    computeValuation: computeValuation,
    computeReadiness: computeReadiness,
    buildFlags: buildFlags,
    analyzePitch: analyzePitch,
    money: money,
    sectors: SECTORS,
    stages: STAGES,
    config: CFG,
    state: state
  };
})();
