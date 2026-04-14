# Wealth OS — Monte Carlo Financial Simulator

A browser-based personal finance simulator that uses Monte Carlo methods to project your net worth, debt paydown, and savings across thousands of possible futures.

## What it does

Rather than giving you a single deterministic forecast, Wealth OS runs thousands of independent simulations. Each simulation randomizes market returns, inflation shocks, and unexpected expenses and shows you the full distribution of outcomes. This gives you a realistic picture of best-case, worst-case, and median scenarios for your financial situation.

## Features

- **Monte Carlo engine** — up to 5,000 simulation trials per run using a Box-Muller normal distribution
- **Confidence bands** — P10, P25, median, P75, and P90 percentile trajectories across your projection horizon
- **Debt Avalanche strategy** — surplus income pays down debt before investing; shortfalls drain savings before adding to debt
- **Stochastic shock events** — configurable probability and cost of unexpected monthly expenses
- **Four KPI cards** — Median Net Worth, Projected Debt, Debt Freedom date, and Savings Rate
- **Three interactive charts** — Net Worth trajectory, Debt Paydown timeline, and Final Net Worth distribution histogram
- **Insight grid** — six quick stats including best/worst case outcomes and probability metrics
- **Contextual analysis** — written summary that adapts based on your projected outcome (on track, caution, or insolvency risk)
- **Collapsible methodology** — full explanation of the math and model assumptions

## How to use

1. Open `index.html` in any modern browser — no build step or server required
2. Adjust the parameters in the left sidebar:
   - **Income & Assets** — annual salary (post-tax) and current savings/investments
   - **Debt & Expenses** — total debt balance, APR, and monthly fixed expenses
   - **Market & Risk** — inflation rate, expected annual return, volatility (σ), and shock event settings
   - **Simulation Settings** — projection horizon (1–30 years) and number of trials (100–5,000)
3. Click **Run Simulation** — results render instantly in the main panel

The simulation auto-runs on page load with sensible default values so you can see results immediately.

## Tech stack

- **Vanilla HTML / CSS / JavaScript** — no frameworks, no build tools
- **[Plotly.js](https://plotly.com/javascript/)** (CDN) — interactive charting
- **Google Fonts** — Inter (UI) + JetBrains Mono (numbers)

## Model assumptions & limitations

- Income is treated as constant (no raises, bonuses, or job loss)
- Expenses grow with inflation only
- Investments are assumed liquid and reinvested each month
- Investment returns are drawn from a normal distribution — tail events may be underrepresented
- Results are probabilistic estimates, not financial advice
