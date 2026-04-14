/* ============================================================
   UTILITY — Math & Formatting
============================================================ */

/**
 * Box-Muller transform: returns a normally-distributed random number.
 * @param {number} mean
 * @param {number} std  Standard deviation
 */
function randNormal(mean, std) {
  let u1;
  do { u1 = Math.random(); } while (u1 === 0);
  const u2 = Math.random();
  const z  = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

/**
 * Interpolated percentile of an array.
 * @param {number[]|Float64Array} arr
 * @param {number} p  Percentile (0–100)
 */
function pct(arr, p) {
  const s   = Float64Array.from(arr).sort();
  const idx = (p / 100) * (s.length - 1);
  const lo  = Math.floor(idx);
  const hi  = Math.ceil(idx);
  const h   = idx - lo;
  return lo === hi ? s[lo] : s[lo] * (1 - h) + s[hi] * h;
}

/** Compact currency: $1.23M / $45.6K / $123 */
function fmtC(v) {
  const sign = v < 0 ? '-' : '';
  const a    = Math.abs(v);
  if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(1) + 'K';
  return sign + '$' + a.toFixed(0);
}

/** Full locale currency: $1,234,567 */
function fmtFull(v) {
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

/** Short month label offset from today: "May '26" */
function monthLabel(offset) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

/** Full date string offset from today: "May 2026" */
function monthToDateStr(m) {
  const d = new Date();
  d.setMonth(d.getMonth() + m);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/* ============================================================
   UI HELPERS
============================================================ */

/** Toggle a sidebar section open/closed. */
function toggleSec(id) {
  document.getElementById(id).classList.toggle('closed');
}

/** Sync a number input's live display label. */
function syncDisp(inputId, dispId, prefix) {
  const v = parseFloat(document.getElementById(inputId).value) || 0;
  document.getElementById(dispId).textContent =
    prefix + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

/** Sync a range input's live display label. */
function syncRange(inputId, dispId, suffix, decimals) {
  const v = parseFloat(document.getElementById(inputId).value);
  document.getElementById(dispId).textContent = v.toFixed(+decimals) + suffix;
}

/** Toggle the methodology/math explanation section. */
function toggleMath() {
  const body    = document.getElementById('mathBody');
  const btn     = document.getElementById('mathToggle');
  const chevron = document.getElementById('mathChevron');
  const open    = body.classList.toggle('open');
  btn.classList.toggle('open', open);
  chevron.textContent = open ? '▲' : '▼';
}

/** Update the header status badge. */
function setStatus(txt, color) {
  const el    = document.getElementById('simStatus');
  el.textContent = txt;
  el.className   = 'badge ' + (color || '');
}

/* ============================================================
   SIMULATION ENGINE
============================================================ */

/** Read all parameter inputs and return a params object. */
function getParams() {
  return {
    salary:   parseFloat(document.getElementById('i-salary').value)    || 0,
    cash:     parseFloat(document.getElementById('i-cash').value)      || 0,
    debt:     parseFloat(document.getElementById('i-debt').value)      || 0,
    apr:      parseFloat(document.getElementById('i-apr').value)       / 100,
    expenses: parseFloat(document.getElementById('i-expenses').value)  || 0,
    infl:     parseFloat(document.getElementById('i-inflation').value) / 100,
    ret:      parseFloat(document.getElementById('i-return').value)    / 100,
    vol:      parseFloat(document.getElementById('i-vol').value)       / 100,
    shockP:   parseFloat(document.getElementById('i-shockp').value)    / 100,
    shockC:   parseFloat(document.getElementById('i-shockc').value)    || 0,
    years:    parseInt(document.getElementById('i-years').value),
    trials:   parseInt(document.getElementById('i-trials').value),
  };
}

/**
 * Core Monte Carlo simulation.
 *
 * Each trial runs month-by-month through the projection horizon:
 *   1. Debt interest accrues on the opening balance (beginning-of-period)
 *   2. Inflation-adjusted expenses are computed
 *   3. Net cash flow = income − expenses − stochastic shock
 *   4. Debt Avalanche: surplus repays debt first, remainder is invested
 *      Shortfall drains savings first, then adds to debt
 *   5. Investments grow by a draw from Normal(μ/12, σ/√12)
 *
 * Returns percentile bands and derived probability metrics.
 *
 * @param {object} p  Params from getParams()
 */
function runSim(p) {
  const M = p.years * 12;   // total months
  const T = p.trials;       // number of simulation trials

  // Column-major storage: nwCols[month][trial] — avoids cache misses during percentile computation
  const nwCols   = Array.from({ length: M }, () => new Float64Array(T));
  const debtCols = Array.from({ length: M }, () => new Float64Array(T));
  const finals   = new Float64Array(T);

  for (let t = 0; t < T; t++) {
    let simCash = p.cash;
    let simDebt = p.debt;

    for (let m = 0; m < M; m++) {
      // Step 1 — Debt interest (beginning-of-period)
      if (simDebt > 0) simDebt *= (1 + p.apr / 12);

      // Step 2 — Inflation-adjusted expenses
      const realExp = p.expenses * Math.pow(1 + p.infl, m / 12);

      // Step 3 — Net cash flow
      const income = p.salary / 12;
      const shock  = Math.random() < p.shockP ? p.shockC : 0;
      const flow   = income - realExp - shock;

      // Step 4 — Debt Avalanche allocation
      if (flow >= 0) {
        if (simDebt > 0) {
          const pmt = Math.min(flow, simDebt);
          simDebt  -= pmt;
          simCash  += (flow - pmt);
        } else {
          simCash += flow;
        }
      } else {
        const shortfall = -flow;
        if (simCash >= shortfall) {
          simCash -= shortfall;
        } else {
          simDebt += (shortfall - simCash);
          simCash  = 0;
        }
      }

      // Step 5 — Stochastic investment growth (log-normal approximation)
      if (simCash > 0) {
        const r  = randNormal(p.ret / 12, p.vol / Math.sqrt(12));
        simCash *= (1 + r);
        if (simCash < 0) simCash = 0; // floor at zero; can't have negative cash balance
      }

      nwCols[m][t]   = simCash - simDebt;
      debtCols[m][t] = Math.max(0, simDebt);
    }

    finals[t] = simCash - simDebt;
  }

  // Compute percentile bands for each month across all trials
  const stats = {
    p10:  new Float64Array(M),
    p25:  new Float64Array(M),
    med:  new Float64Array(M),
    p75:  new Float64Array(M),
    p90:  new Float64Array(M),
    dMed: new Float64Array(M),
  };

  for (let m = 0; m < M; m++) {
    const col  = Array.from(nwCols[m]);
    const dcol = Array.from(debtCols[m]);
    stats.p10[m]  = pct(col, 10);
    stats.p25[m]  = pct(col, 25);
    stats.med[m]  = pct(col, 50);
    stats.p75[m]  = pct(col, 75);
    stats.p90[m]  = pct(col, 90);
    stats.dMed[m] = pct(dcol, 50);
  }

  // Debt-freedom: first month where median debt falls to ≤ $1
  let freedomMonth = -1;
  for (let m = 0; m < M; m++) {
    if (stats.dMed[m] <= 1) { freedomMonth = m; break; }
  }

  // Probability metrics across all trial endpoints
  let debtFreeCount = 0;
  let posNWCount    = 0;
  for (let t = 0; t < T; t++) {
    if (debtCols[M - 1][t] <= 1) debtFreeCount++;
    if (finals[t] > 0)           posNWCount++;
  }

  return {
    M,
    stats,
    finals:         Array.from(finals),
    freedomMonth,
    probDebtFree:   debtFreeCount / T,
    probPositiveNW: posNWCount    / T,
    params:         p,
  };
}

/* ============================================================
   CHART RENDERING
============================================================ */

/** Shared Plotly layout defaults for light theme consistency. */
const LAYOUT_BASE = {
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor:  '#f1f5f9',
  font:   { color: '#64748b', family: 'Inter, sans-serif', size: 11 },
  xaxis:  { gridcolor: '#e2e8f0', linecolor: '#e2e8f0', tickcolor: '#94a3b8', zeroline: false },
  yaxis:  { gridcolor: '#e2e8f0', linecolor: '#e2e8f0', tickcolor: '#94a3b8', zeroline: false },
  margin: { l: 58, r: 18, t: 12, b: 42 },
  legend: { bgcolor: 'rgba(0,0,0,0)', orientation: 'h', y: 1.07, x: 0, font: { size: 10 } },
};

const PLOTLY_CFG = { responsive: true, displayModeBar: false };

/** Build an array of short month labels starting from next month. */
function buildXAxis(M) {
  return Array.from({ length: M }, (_, i) => monthLabel(i + 1));
}

/**
 * Render the main Net Worth trajectory chart with confidence bands.
 * Traces: P10–P90 outer fill, P25–P75 inner fill, P90 / P10 edge lines, Median.
 */
function renderNWChart(r) {
  const { M, stats, freedomMonth } = r;
  const x    = buildXAxis(M);
  const xRev = [...x].reverse();

  const traces = [
    {
      x: [...x, ...xRev],
      y: [...stats.p90, ...Array.from(stats.p10).reverse()],
      fill: 'toself', fillcolor: 'rgba(37,99,235,0.07)',
      line: { color: 'transparent' },
      name: 'P10–P90',
      hoverinfo: 'skip',
    },
    {
      x: [...x, ...xRev],
      y: [...stats.p75, ...Array.from(stats.p25).reverse()],
      fill: 'toself', fillcolor: 'rgba(37,99,235,0.15)',
      line: { color: 'transparent' },
      name: 'P25–P75',
      hoverinfo: 'skip',
    },
    {
      x, y: Array.from(stats.p90),
      mode: 'lines',
      line: { color: 'rgba(5,150,105,0.6)', width: 1, dash: 'dot' },
      name: 'Best (P90)',
    },
    {
      x, y: Array.from(stats.p10),
      mode: 'lines',
      line: { color: 'rgba(220,38,38,0.6)', width: 1, dash: 'dot' },
      name: 'Worst (P10)',
    },
    {
      x, y: Array.from(stats.med),
      mode: 'lines',
      line: { color: '#2563eb', width: 2.5 },
      name: 'Median',
    },
  ];

  const shapes = [
    { type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 0, y1: 0,
      line: { color: '#94a3b8', width: 1 } },
  ];
  const annotations = [];

  if (freedomMonth >= 0) {
    shapes.push({
      type: 'line', xref: 'x', yref: 'paper',
      x0: x[freedomMonth], x1: x[freedomMonth],
      y0: 0, y1: 1,
      line: { color: 'rgba(5,150,105,0.55)', width: 1.5, dash: 'dash' },
    });
    annotations.push({
      x: x[freedomMonth], y: 0.97, yref: 'paper',
      text: '🏁 Debt-Free', showarrow: false,
      font: { color: '#059669', size: 10 },
      yanchor: 'top', xanchor: 'left', xshift: 5,
    });
  }

  Plotly.newPlot('chart-nw', traces, {
    ...LAYOUT_BASE,
    xaxis: { ...LAYOUT_BASE.xaxis, title: { text: 'Month', standoff: 8 }, nticks: 10 },
    yaxis: { ...LAYOUT_BASE.yaxis, title: { text: 'Net Worth ($)', standoff: 8 }, tickformat: '$.3s' },
    shapes,
    annotations,
  }, PLOTLY_CFG);
}

/**
 * Render the Debt Paydown timeline chart.
 * Shows median debt with an optional debt-freedom vertical marker.
 */
function renderDebtChart(r) {
  const { M, stats, freedomMonth } = r;
  const x = buildXAxis(M);

  const shapes = [];
  if (freedomMonth >= 0) {
    shapes.push({
      type: 'line', xref: 'x', yref: 'paper',
      x0: x[freedomMonth], x1: x[freedomMonth],
      y0: 0, y1: 1,
      line: { color: 'rgba(16,185,129,0.5)', width: 1.5, dash: 'dash' },
    });
  }

  Plotly.newPlot('chart-debt', [{
    x, y: Array.from(stats.dMed),
    mode: 'lines',
    fill: 'tozeroy',
    fillcolor: 'rgba(220,38,38,0.08)',
    line: { color: '#dc2626', width: 2 },
    name: 'Median Debt',
  }], {
    ...LAYOUT_BASE,
    showlegend: false,
    xaxis: { ...LAYOUT_BASE.xaxis, title: { text: 'Month', standoff: 8 }, nticks: 8 },
    yaxis: { ...LAYOUT_BASE.yaxis, title: { text: 'Debt ($)', standoff: 8 }, tickformat: '$.3s' },
    shapes,
  }, PLOTLY_CFG);
}

/**
 * Render the final net worth distribution histogram.
 * Median is marked with a dashed vertical line.
 */
function renderDistChart(r) {
  const { finals } = r;

  const medVal = pct(finals, 50);
  const range  = Math.max(...finals) - Math.min(...finals);
  const binSz  = range > 0 ? range / 60 : 1000;

  Plotly.newPlot('chart-dist', [{
    x: finals,
    type: 'histogram',
    marker: { color: 'rgba(99,102,241,0.65)', line: { width: 0 } },
    autobinx: false,
    xbins: { size: binSz },
    name: 'Final Net Worth',
  }], {
    ...LAYOUT_BASE,
    showlegend: false,
    xaxis: { ...LAYOUT_BASE.xaxis, title: { text: 'Final Net Worth ($)', standoff: 8 }, tickformat: '$.3s' },
    yaxis: { ...LAYOUT_BASE.yaxis, title: { text: 'Count', standoff: 8 } },
    shapes: [{
      type: 'line', xref: 'x', yref: 'paper',
      x0: medVal, x1: medVal,
      y0: 0, y1: 1,
      line: { color: '#2563eb', width: 2, dash: 'dash' },
    }],
    annotations: [{
      x: medVal, y: 0.97, yref: 'paper',
      text: 'Median', showarrow: false,
      font: { color: '#2563eb', size: 10 },
      yanchor: 'top',
      xanchor: medVal >= 0 ? 'right' : 'left',
      xshift:  medVal >= 0 ? -5 : 5,
    }],
  }, PLOTLY_CFG);
}

/* ============================================================
   RESULTS RENDERING
============================================================ */

/**
 * Populate all KPIs, insight tiles, analysis card, and charts
 * from a completed simulation result object.
 */
function renderResults(r) {
  const { M, stats, freedomMonth, probDebtFree, probPositiveNW, params, finals } = r;
  const p = params;

  const initNW       = p.cash - p.debt;
  const finalMedNW   = stats.med[M - 1];
  const finalMedDebt = stats.dMed[M - 1];
  const monthlyInc   = p.salary / 12;
  const monthlySurp  = monthlyInc - p.expenses;
  const savingsRate  = monthlyInc > 0 ? (monthlySurp / monthlyInc) * 100 : 0;

  // --- KPI: Net Worth ---
  document.getElementById('kv-nw').textContent = fmtC(finalMedNW);
  const nwDiff  = finalMedNW - initNW;
  const nwDelta = document.getElementById('kd-nw');
  nwDelta.textContent = (nwDiff >= 0 ? '▲ +' : '▼ ') + fmtFull(nwDiff) + ' vs today';
  nwDelta.className   = 'kpi-delta ' + (nwDiff >= 0 ? 'pos' : 'neg');

  // --- KPI: Debt ---
  document.getElementById('kv-debt').textContent = finalMedDebt < 1 ? '$0' : fmtC(finalMedDebt);
  const debtDelta = document.getElementById('kd-debt');
  if (finalMedDebt < 1) {
    debtDelta.textContent = '✓ Fully eliminated';
    debtDelta.className   = 'kpi-delta pos';
  } else {
    debtDelta.textContent = fmtFull(p.debt - finalMedDebt) + ' paid down';
    debtDelta.className   = 'kpi-delta neu';
  }

  // --- KPI: Debt Freedom ---
  const kvFree = document.getElementById('kv-free');
  const kdFree = document.getElementById('kd-free');
  if (freedomMonth >= 0) {
    kvFree.textContent = monthToDateStr(freedomMonth + 1);
    kdFree.textContent = `Month ${freedomMonth + 1} of ${M}`;
    kdFree.className   = 'kpi-delta pos';
  } else {
    kvFree.textContent = 'Beyond horizon';
    kdFree.textContent = `${(probDebtFree * 100).toFixed(0)}% chance debt-free`;
    kdFree.className   = 'kpi-delta neu';
  }

  // --- KPI: Savings Rate ---
  document.getElementById('kv-savings').textContent = savingsRate.toFixed(1) + '%';
  const kdSav = document.getElementById('kd-savings');
  kdSav.textContent = (monthlySurp >= 0 ? '+' : '') + fmtFull(monthlySurp) + '/mo';
  kdSav.className   = 'kpi-delta ' + (monthlySurp >= 0 ? 'pos' : 'neg');

  // --- Insight tiles ---
  const insightDefs = [
    { label: 'Best Case (P90)',          val: fmtFull(stats.p90[M - 1]), color: 'var(--green)' },
    { label: 'Worst Case (P10)',         val: fmtFull(stats.p10[M - 1]), color: 'var(--red)'   },
    {
      label: 'Prob. Positive Net Worth',
      val:   (probPositiveNW * 100).toFixed(1) + '%',
      color: probPositiveNW > 0.7 ? 'var(--green)' : probPositiveNW > 0.4 ? 'var(--yellow)' : 'var(--red)',
    },
    {
      label: 'Prob. Debt-Free',
      val:   (probDebtFree * 100).toFixed(1) + '%',
      color: probDebtFree > 0.7 ? 'var(--green)' : probDebtFree > 0.4 ? 'var(--yellow)' : 'var(--red)',
    },
    { label: 'Outcome Spread (P90−P10)',  val: fmtFull(stats.p90[M - 1] - stats.p10[M - 1]), color: 'var(--accent)' },
    {
      label: 'Monthly Surplus / Deficit',
      val:   (monthlySurp >= 0 ? '+' : '') + fmtFull(monthlySurp),
      color: monthlySurp >= 0 ? 'var(--green)' : 'var(--red)',
    },
  ];

  document.getElementById('insightGrid').innerHTML = insightDefs
    .map(d => `<div class="insight">
      <div class="insight-label">${d.label}</div>
      <div class="insight-val" style="color:${d.color}">${d.val}</div>
    </div>`).join('');

  // --- Analysis card ---
  const card  = document.getElementById('analysisCard');
  const title = document.getElementById('analysisTitle');
  const body  = document.getElementById('analysisBody');

  if (finalMedNW < 0) {
    card.className  = 'analysis danger';
    title.innerHTML = '⚠️ Warning: Insolvency Risk Detected';
    body.innerHTML  = `The median simulation ends at <strong>${fmtFull(finalMedNW)}</strong> — your debt interest and
      expenses are outrunning your income.
      ${savingsRate < 0 ? `Your savings rate is <strong>${savingsRate.toFixed(1)}%</strong>, meaning you are spending more than you earn.` : ''}
      Consider reducing fixed costs, negotiating a lower APR, or increasing income. Even small improvements compound significantly over time.`;

  } else if (freedomMonth < 0 && p.debt > 0) {
    card.className  = 'analysis warning';
    title.innerHTML = '⚡ Caution: Debt Persists Through the Full Projection';
    body.innerHTML  = `You carry debt for the entire <strong>${p.years}-year</strong> window.
      Median remaining debt: <strong>${fmtFull(finalMedDebt)}</strong>.
      With a <strong>${(p.apr * 100).toFixed(1)}% APR</strong>, interest compounding is a significant headwind —
      consider balance transfers, consolidation, or aggressive extra payments.
      Despite the persistent debt, your net worth is projected to reach <strong>${fmtFull(finalMedNW)}</strong>,
      and there is a <strong>${(probPositiveNW * 100).toFixed(0)}%</strong> chance of a positive final net worth outcome.`;

  } else {
    const freedomStr = freedomMonth >= 0
      ? `debt-free by <strong>${monthToDateStr(freedomMonth + 1)}</strong> (month&nbsp;${freedomMonth + 1})`
      : 'on track for positive net worth';
    const srQuality  = savingsRate > 20 ? 'excellent' : savingsRate > 10 ? 'solid' : 'a healthy start';

    card.className  = 'analysis success';
    title.innerHTML = '🚀 On Track: Strong Financial Trajectory';
    body.innerHTML  = `The median simulation projects you becoming ${freedomStr}, finishing with a net worth of
      <strong>${fmtFull(finalMedNW)}</strong> after ${p.years} years.
      Your savings rate of <strong>${savingsRate.toFixed(1)}%</strong> is ${srQuality}.
      <br><br>
      Even in the worst 10% of simulated universes you end at <strong>${fmtFull(stats.p10[M - 1])}</strong>;
      in the best 10% you reach <strong>${fmtFull(stats.p90[M - 1])}</strong>.
      There is a <strong>${(probDebtFree * 100).toFixed(0)}%</strong> probability of being completely debt-free
      within the projection window.`;
  }

  // --- Render charts ---
  renderNWChart(r);
  renderDebtChart(r);
  renderDistChart(r);

  // Show results panel, hide empty state
  document.getElementById('emptyState').classList.remove('visible');
  document.getElementById('results').classList.remove('hidden');
}

/* ============================================================
   MAIN ENTRY POINT
============================================================ */

/**
 * Orchestrates a full simulation run:
 * shows loading overlay → reads params → runs engine → renders results.
 */
async function handleRun() {
  const btn     = document.getElementById('runBtn');
  const overlay = document.getElementById('loading');
  const txt     = document.getElementById('loadingTxt');
  const params  = getParams();

  btn.disabled = true;
  overlay.classList.add('visible');
  txt.textContent = `Running ${params.trials.toLocaleString()} simulations over ${params.years} year${params.years > 1 ? 's' : ''}…`;
  setStatus('Running…', '');

  // Yield to the browser so the loading overlay paints before the blocking computation
  await new Promise(resolve => setTimeout(resolve, 30));

  try {
    const result = runSim(params);
    renderResults(result);
    setStatus('Complete', 'green');
  } catch (err) {
    console.error(err);
    setStatus('Error', '');
    alert('Simulation error: ' + err.message);
  } finally {
    btn.disabled = false;
    overlay.classList.remove('visible');
  }
}

// Auto-run on page load with the default parameter values
window.addEventListener('load', handleRun);
