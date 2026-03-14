"use client"

import React, { useState, useMemo, useEffect, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, Line } from "recharts";

const currentYear = new Date().getFullYear();

function buildYears(endYear) {
  const length = endYear - currentYear + 1;
  return Array.from({ length }, (_, i) => currentYear + i);
}

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function generateData({
  rate,
  endYear,
  monthlyContribution,
  startContributionYear,
  endContributionYear,
  inflation,
  inflationEnabled,
  initialPortfolio,
  fireEnabled,
  monthlyExpenses,
  currentAge,
  retirementAge,
  statePension,
  withdrawalRate
}) {
  const years = buildYears(endYear);
  const rMonthly = rate / 100 / 12;
  const inflationRate = inflation / 100;
  const monthlyInflationMultiplier = Math.pow(1 + inflationRate, 1 / 12);
  const pensionStartYear = currentYear + Math.max(retirementAge - currentAge, 0);
  const effectiveMonthlyExpensesBeforePension = monthlyExpenses;
  const effectiveMonthlyExpensesAfterPension = Math.max(monthlyExpenses - statePension, 0);

  const getRequiredFirePortfolioAtYear = (candidateYear) => {
    let required = 0;
    let months = 0;

    for (let year = candidateYear; year <= endYear; year++) {
      for (let m = 0; m < 12; m++) {
        const monthsFromStart = (year - currentYear) * 12 + m;
        const baseMonthlyNeed = year >= pensionStartYear
          ? effectiveMonthlyExpensesAfterPension
          : effectiveMonthlyExpensesBeforePension;

        const withdrawal = inflationEnabled
          ? baseMonthlyNeed * Math.pow(monthlyInflationMultiplier, monthsFromStart)
          : baseMonthlyNeed;

        months += 1;
        required += withdrawal / Math.pow(1 + rMonthly, months);
      }
    }

    return required;
  };

  let portfolio = initialPortfolio;
  let invested = 0;
  let fireModeActive = false;
  let fireReachedYear = null;
  let fireFailed = false;
  let fireFailureYear = null;

  const rows = years.map((year) => {
    const fireTarget = fireEnabled ? getRequiredFirePortfolioAtYear(year) : null;

    if (fireEnabled && !fireModeActive && portfolio >= fireTarget) {
      fireModeActive = true;
      fireReachedYear = year;
    }

    const activeContributionYear = !fireModeActive && year >= startContributionYear && year <= endContributionYear;

    for (let m = 0; m < 12; m++) {
      const monthsFromStart = (year - currentYear) * 12 + m;
      const inflationAdjustedContribution = monthlyContribution * Math.pow(monthlyInflationMultiplier, monthsFromStart);
      const contributionValue = activeContributionYear ? (inflationEnabled ? inflationAdjustedContribution : monthlyContribution) : 0;

      const monthlyFireExpenses = year >= pensionStartYear ? effectiveMonthlyExpensesAfterPension : effectiveMonthlyExpensesBeforePension;
      const inflationAdjustedWithdrawal = monthlyFireExpenses * Math.pow(monthlyInflationMultiplier, monthsFromStart);
      const withdrawalValue = fireModeActive ? (inflationEnabled ? inflationAdjustedWithdrawal : monthlyFireExpenses) : 0;

      invested += contributionValue;
      portfolio = Math.max(0, (portfolio + contributionValue - withdrawalValue) * (1 + rMonthly));

      if (fireModeActive && portfolio <= 0 && !fireFailed) {
        fireFailed = true;
        fireFailureYear = year;
      }
    }

    let realPortfolio = portfolio;

    if (inflationEnabled) {
      const yearsFromStart = year - currentYear + 1;
      realPortfolio = portfolio / Math.pow(1 + inflationRate, yearsFromStart);
    }

    const profit = portfolio - invested - initialPortfolio;

    return {
      year,
      invested: invested + initialPortfolio,
      profit,
      portfolio,
      realPortfolio,
      fireTarget,
      fireActive: fireModeActive,
      fireReachedYear,
      fireFailed,
      fireFailureYear
    };
  });

  return rows;
}

function monteCarlo({
  simulations,
  rate,
  volatility,
  endYear,
  monthlyContribution,
  startContributionYear,
  endContributionYear,
  inflation,
  inflationEnabled,
  initialPortfolio
}) {
  const years = buildYears(endYear);
  const results = [];
  const inflationRate = inflation / 100;
  const monthlyInflationMultiplier = Math.pow(1 + inflationRate, 1 / 12);

  for (let s = 0; s < simulations; s++) {
    let portfolio = initialPortfolio;

    years.forEach((year) => {
      const active = year >= startContributionYear && year <= endContributionYear;

      for (let m = 0; m < 12; m++) {
        const monthsFromStart = (year - currentYear) * 12 + m;
        const inflationAdjustedContribution = monthlyContribution * Math.pow(monthlyInflationMultiplier, monthsFromStart);
        const contribution = active ? (inflationEnabled ? inflationAdjustedContribution : monthlyContribution) : 0;
        const randomReturn = (rate + randn() * volatility) / 100 / 12;
        portfolio = (portfolio + contribution) * (1 + randomReturn);
      }
    });

    results.push(portfolio);
  }

  return results;
}

function probability(results, target) {
  const success = results.filter((v) => v >= target).length;
  return success / results.length;
}

export default function InvestmentGrowthChartPreview() {
  const parseNumberInput = (value) => value === "" ? 0 : parseInt(value, 10) || 0;

  const [rate, setRate] = useState(7);
  const [volatility, setVolatility] = useState(12);
  const [endYear, setEndYear] = useState(currentYear + 40);
  const [initialPortfolio, setInitialPortfolio] = useState(0);
  const [monthlyContribution, setMonthlyContribution] = useState(2500);
  const [monthlyExpenses, setMonthlyExpenses] = useState(30000);
  const [currentAge, setCurrentAge] = useState(35);
  const [retirementAge, setRetirementAge] = useState(65);
  const [statePension, setStatePension] = useState(22000);
  const [fireInputsExpanded, setFireInputsExpanded] = useState(true);
  const [startContributionYear, setStartContributionYear] = useState(currentYear);
  const [endContributionYear, setEndContributionYear] = useState(currentYear + 8);
  const [draggingHandle, setDraggingHandle] = useState(null);
  const contributionSliderRef = useRef(null);
  const [inflationEnabled, setInflationEnabled] = useState(false);
  const [inflation, setInflation] = useState(2.5);
  const [withdrawalRate, setWithdrawalRate] = useState(4);
  const [mcResults, setMcResults] = useState([]);

  useEffect(() => {
    const handlePointerMove = (event) => {
      if (!draggingHandle || !contributionSliderRef.current) return;

      const rect = contributionSliderRef.current.getBoundingClientRect();
      const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
      const yearSpan = Math.max(endYear - currentYear, 1);
      const rawYear = currentYear + Math.round(ratio * yearSpan);

      if (draggingHandle === "start") {
        setStartContributionYear(Math.min(Math.max(rawYear, currentYear), endContributionYear - 1));
      }

      if (draggingHandle === "end") {
        setEndContributionYear(Math.max(Math.min(rawYear, endYear), startContributionYear + 1));
      }
    };

    const stopDragging = () => setDraggingHandle(null);

    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", stopDragging);

    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", stopDragging);
    };
  }, [draggingHandle, startContributionYear, endContributionYear, endYear]);

  const data = useMemo(() =>
    generateData({
      rate,
      endYear,
      monthlyContribution,
      startContributionYear,
      endContributionYear,
      inflation,
      inflationEnabled,
      initialPortfolio,
      fireEnabled: fireInputsExpanded,
      monthlyExpenses,
      currentAge,
      retirementAge,
      statePension,
      withdrawalRate
    }),
    [rate, endYear, monthlyContribution, startContributionYear, endContributionYear, inflation, inflationEnabled, initialPortfolio, fireInputsExpanded, monthlyExpenses, currentAge, retirementAge, statePension, withdrawalRate]
  );

  const finalPortfolio = data[data.length - 1]?.portfolio || 0;
  const totalInvested = data[data.length - 1]?.invested || 0;
  const totalProfit = finalPortfolio - totalInvested;
  const monthlyWithdrawalIncome = (finalPortfolio * (withdrawalRate / 100)) / 12;
  const finalRealPortfolio = data[data.length - 1]?.realPortfolio || 0;
  const realTotalProfit = finalRealPortfolio - totalInvested;
  const realMonthlyWithdrawalIncome = (finalRealPortfolio * (withdrawalRate / 100)) / 12;
  const pensionStartYear = currentYear + Math.max(retirementAge - currentAge, 0);
  const effectiveMonthlyExpensesBeforePension = monthlyExpenses;
  const effectiveMonthlyExpensesAfterPension = Math.max(monthlyExpenses - statePension, 0);
  const inflationRateDecimal = inflation / 100;

  const getRequiredFirePortfolioAtYear = (candidateYear) => {
    const rMonthly = rate / 100 / 12;
    const monthlyInflationMultiplier = Math.pow(1 + inflationRateDecimal, 1 / 12);

    let required = 0;
    let months = 0;

    for (let year = candidateYear; year <= endYear; year++) {
      for (let m = 0; m < 12; m++) {
        const monthsFromStart = (year - currentYear) * 12 + m;
        const baseMonthlyNeed = year >= pensionStartYear
          ? effectiveMonthlyExpensesAfterPension
          : effectiveMonthlyExpensesBeforePension;

        const withdrawal = inflationEnabled
          ? baseMonthlyNeed * Math.pow(monthlyInflationMultiplier, monthsFromStart)
          : baseMonthlyNeed;

        months += 1;
        required += withdrawal / Math.pow(1 + rMonthly, months);
      }
    }

    return required;
  };

  const fireTargetToday = getRequiredFirePortfolioAtYear(currentYear);
  const fireYear = fireInputsExpanded ? data.find((d) => d.fireActive)?.year : null;
  const fireFailureYear = fireInputsExpanded ? data.find((d) => d.fireFailed)?.year : null;
  const fireSustainable = fireInputsExpanded ? !data.some((d) => d.fireFailed) : null;

  useEffect(() => {
    const results = monteCarlo({
      simulations: 300,
      rate,
      volatility,
      endYear,
      monthlyContribution,
      startContributionYear,
      endContributionYear,
      inflation,
      inflationEnabled,
      initialPortfolio
    });

    setMcResults(results);
  }, [
    rate,
    volatility,
    endYear,
    monthlyContribution,
    startContributionYear,
    endContributionYear,
    inflation,
    inflationEnabled,
    initialPortfolio
  ]);

  const p1 = mcResults.length ? probability(mcResults, 1000000) : 0;
  const p2 = mcResults.length ? probability(mcResults, 2000000) : 0;
  const p5 = mcResults.length ? probability(mcResults, 5000000) : 0;
  const breakEvenYear = data.find((d) => d.profit > d.invested)?.year;
  const maxPortfolio = data[data.length - 1]?.portfolio || 0;
  const maxMillion = Math.floor(maxPortfolio / 1000000);

  const millionMilestones = Array.from({ length: maxMillion }, (_, i) => (i + 1) * 1000000)
    .map((target) => {
      const row = data.find((d) => d.portfolio >= target);
      return row ? { target, year: row.year } : null;
    })
    .filter(Boolean);

  const milestoneCards = [
    fireInputsExpanded ? { label: "Státní penze od", year: pensionStartYear, color: "text-cyan-400" } : null,
    fireInputsExpanded && fireYear ? { label: "FIRE", year: fireYear, color: "text-purple-400" } : null,
    fireInputsExpanded && fireFailureYear ? { label: "FIRE selhání", year: fireFailureYear, color: "text-red-400" } : null,
    breakEvenYear ? { label: "Zisk > vklady", year: breakEvenYear, color: "text-emerald-400" } : null,
    ...millionMilestones.map((m) => ({
      label: `${m.target / 1000000}M`,
      year: m.year,
      color: "text-amber-400"
    }))
  ].filter(Boolean);

  return (
    <div className="min-h-screen w-full bg-slate-950 flex items-center justify-center p-10">
      <style>{`
        .dual-slider-thumb {
          position: absolute;
          top: 50%;
          width: 18px;
          height: 18px;
          border-radius: 9999px;
          border: 2px solid #0f172a;
          background: #10b981;
          transform: translate(-50%, -50%);
          cursor: grab;
          box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.2);
        }

        .dual-slider-thumb:active {
          cursor: grabbing;
        }
      `}</style>

      <div className="w-full max-w-7xl bg-slate-900 rounded-2xl shadow-2xl p-8 border border-slate-800">
        <div className="grid grid-cols-5 gap-4 mb-8">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="text-slate-400 text-xs">Portfolio</div>
            <div className="text-2xl text-white font-semibold">{Math.round(finalPortfolio).toLocaleString("cs-CZ")} Kč</div>
            {inflationEnabled && <div className="text-sm text-amber-400 mt-1">Reálně: {Math.round(finalRealPortfolio).toLocaleString("cs-CZ")} Kč</div>}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="text-slate-400 text-xs">Vloženo</div>
            <div className="text-2xl text-blue-400 font-semibold">{Math.round(totalInvested).toLocaleString("cs-CZ")} Kč</div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="text-slate-400 text-xs">Zisk</div>
            <div className="text-2xl text-emerald-400 font-semibold">{Math.round(totalProfit).toLocaleString("cs-CZ")} Kč</div>
            {inflationEnabled && <div className="text-sm text-amber-400 mt-1">Reálně: {Math.round(realTotalProfit).toLocaleString("cs-CZ")} Kč</div>}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="text-slate-400 text-xs">Měsíční renta (4%)</div>
            <div className="text-2xl text-yellow-400 font-semibold">{Math.round(monthlyWithdrawalIncome).toLocaleString("cs-CZ")} Kč</div>
            {inflationEnabled && <div className="text-sm text-amber-400 mt-1">Reálně: {Math.round(realMonthlyWithdrawalIncome).toLocaleString("cs-CZ")} Kč</div>}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="text-slate-400 text-xs">Inflace</div>
            <div className="text-white">
              <input type="checkbox" checked={inflationEnabled} onChange={() => setInflationEnabled(!inflationEnabled)} /> zapnuto
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-5 gap-6 mb-10">
          <div>
            <label className="text-slate-400 text-xs">Roční výnos (%)</label>
            <input type="range" min="4" max="12" step="0.1" value={rate} onChange={(e) => setRate(parseFloat(e.target.value))} className="w-full accent-emerald-500" />
            <div className="text-white text-sm mt-1">{rate}%</div>
          </div>

          <div>
            <label className="text-slate-400 text-xs">Volatilita (%)</label>
            <input type="range" min="5" max="25" step="1" value={volatility} onChange={(e) => setVolatility(parseFloat(e.target.value))} className="w-full accent-purple-500" />
            <div className="text-white text-sm mt-1">{volatility}%</div>
          </div>

          <div>
            <label className="text-slate-400 text-xs">Počáteční portfolio</label>
            <input type="number" value={initialPortfolio === 0 ? "" : initialPortfolio} step="10000" onChange={(e) => setInitialPortfolio(parseNumberInput(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white" />
          </div>

          <div>
            <label className="text-slate-400 text-xs">Měsíční vklad</label>
            <input type="number" value={monthlyContribution === 0 ? "" : monthlyContribution} step="500" onChange={(e) => setMonthlyContribution(parseNumberInput(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white" />
          </div>

          <div>
            <label className="text-slate-400 text-xs">Koncový rok</label>
            <input type="number" value={endYear} min={currentYear + 1} max={currentYear + 80} onChange={(e) => setEndYear(parseNumberInput(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white" />
          </div>
        </div>

        <div className="mb-10">
          <div className="flex items-center justify-between mb-3">
            <label className="text-slate-400 text-xs">Období vkladů</label>
            <div className="text-sm text-slate-300">{startContributionYear} — {endContributionYear}</div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
            <div ref={contributionSliderRef} className="relative h-12 select-none">
              <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 rounded-full bg-slate-800" />
              <div className="absolute top-1/2 -translate-y-1/2 h-1 rounded-full bg-emerald-500 pointer-events-none" style={{ left: `calc(${((startContributionYear - currentYear) / Math.max(endYear - currentYear, 1)) * 100}% + 9px)`, right: `calc(${100 - ((endContributionYear - currentYear) / Math.max(endYear - currentYear, 1)) * 100}% + 9px)` }} />
              <button type="button" aria-label="Začátek období vkladů" className="dual-slider-thumb" style={{ left: `${((startContributionYear - currentYear) / Math.max(endYear - currentYear, 1)) * 100}%`, zIndex: 20 }} onMouseDown={() => setDraggingHandle("start")} />
              <button type="button" aria-label="Konec období vkladů" className="dual-slider-thumb" style={{ left: `${((endContributionYear - currentYear) / Math.max(endYear - currentYear, 1)) * 100}%`, zIndex: 30 }} onMouseDown={() => setDraggingHandle("end")} />
            </div>

            <div className="flex justify-between text-xs text-slate-500 mt-2">
              <span>{currentYear}</span>
              <span>{endYear}</span>
            </div>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-sm text-slate-300 font-semibold">FIRE sekce</div>
              <div className="text-xs text-slate-500">Vstupy a výstupy pro fázi finanční nezávislosti</div>
            </div>

            <button type="button" onClick={() => setFireInputsExpanded(!fireInputsExpanded)} className="text-xs text-slate-300 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2">
              {fireInputsExpanded ? "Skrýt" : "Zobrazit"}
            </button>
          </div>

          {fireInputsExpanded && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="grid grid-cols-1 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <label className="text-slate-400 text-xs">Měsíční výdaje ve FIRE fázi</label>
                  <input type="number" value={monthlyExpenses === 0 ? "" : monthlyExpenses} step="1000" onChange={(e) => setMonthlyExpenses(parseNumberInput(e.target.value))} className="w-full mt-2 bg-slate-950 border border-slate-700 rounded p-2 text-white" />
                  <div className="text-xs text-slate-500 mt-2">Kolik chceš měsíčně utrácet po dosažení FIRE.</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <label className="text-slate-400 text-xs">Aktuální věk</label>
                  <input type="number" value={currentAge === 0 ? "" : currentAge} step="1" min="0" onChange={(e) => setCurrentAge(parseNumberInput(e.target.value))} className="w-full mt-2 bg-slate-950 border border-slate-700 rounded p-2 text-white" />
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <label className="text-slate-400 text-xs">Důchodový věk</label>
                  <input type="number" value={retirementAge === 0 ? "" : retirementAge} step="1" min="0" onChange={(e) => setRetirementAge(parseNumberInput(e.target.value))} className="w-full mt-2 bg-slate-950 border border-slate-700 rounded p-2 text-white" />
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <label className="text-slate-400 text-xs">Měsíční státní důchod</label>
                  <input type="number" value={statePension === 0 ? "" : statePension} step="1000" min="0" onChange={(e) => setStatePension(parseNumberInput(e.target.value))} className="w-full mt-2 bg-slate-950 border border-slate-700 rounded p-2 text-white" />
                  <div className="text-xs text-slate-500 mt-2">Od roku dosažení důchodového věku snižuje potřebné výdaje kryté portfoliem.</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Potřebné portfolio do konce horizontu</div>
                  <div className="text-2xl text-purple-400 font-semibold mt-1">{Math.round(fireTargetToday).toLocaleString("cs-CZ")} Kč</div>
                  <div className="text-xs text-slate-500 mt-2">Minimální portfolio, které při zadaných výdajích vydrží do roku {endYear}.</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">FIRE rok</div>
                  <div className="text-2xl text-purple-400 font-semibold mt-1">{fireYear ?? "—"}</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Udržitelnost FIRE</div>
                  <div className={`text-2xl font-semibold mt-1 ${fireSustainable ? "text-emerald-400" : "text-red-400"}`}>{fireSustainable ? "Udržitelné" : "Neudržitelné"}</div>
                  {!fireSustainable && fireFailureYear && <div className="text-xs text-slate-500 mt-2">Portfolio v simulaci klesne na 0 v roce {fireFailureYear}.</div>}
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Státní penze od roku</div>
                  <div className="text-2xl text-cyan-400 font-semibold mt-1">{pensionStartYear}</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Měsíční výdaje ve FIRE</div>
                  <div className="text-2xl text-rose-400 font-semibold mt-1">{Math.round(monthlyExpenses).toLocaleString("cs-CZ")} Kč</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Výdaje kryté portfoliem po penzi</div>
                  <div className="text-2xl text-cyan-400 font-semibold mt-1">{Math.round(effectiveMonthlyExpensesAfterPension).toLocaleString("cs-CZ")} Kč</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Výdaje kryté portfoliem před penzí</div>
                  <div className="text-2xl text-rose-400 font-semibold mt-1">{Math.round(effectiveMonthlyExpensesBeforePension).toLocaleString("cs-CZ")} Kč</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-slate-400 text-xs">Orientační měsíční renta</div>
                  <div className="text-2xl text-yellow-400 font-semibold mt-1">{withdrawalRate}%</div>
                  <div className="text-xs text-slate-500 mt-2">Tato hodnota už neřídí FIRE target, slouží jen jako orientační metrika výběru.</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center">
            <div className="text-slate-400 text-xs">Pravděpodobnost 1M</div>
            <div className="text-xl text-emerald-400 font-semibold">{(p1 * 100).toFixed(1)} %</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center">
            <div className="text-slate-400 text-xs">Pravděpodobnost 2M</div>
            <div className="text-xl text-emerald-400 font-semibold">{(p2 * 100).toFixed(1)} %</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center">
            <div className="text-slate-400 text-xs">Pravděpodobnost 5M</div>
            <div className="text-xl text-emerald-400 font-semibold">{(p5 * 100).toFixed(1)} %</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          {milestoneCards.map((milestone) => (
            <div key={`${milestone.label}-${milestone.year}`} className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3">
              <div className={`text-sm font-semibold ${milestone.color}`}>{milestone.label}</div>
              <div className="text-slate-300 text-sm">{milestone.year}</div>
            </div>
          ))}
        </div>

        <ResponsiveContainer width="100%" height={520}>
          <AreaChart data={data} margin={{ top: 36, right: 30, left: 80, bottom: 10 }}>
            <defs>
              <linearGradient id="invested" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.6} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="profit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22c55e" stopOpacity={0.7} />
                <stop offset="95%" stopColor="#22c55e" stopOpacity={0.05} />
              </linearGradient>
            </defs>

            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
            <XAxis dataKey="year" tick={{ fill: "#94a3b8" }} axisLine={{ stroke: "#334155" }} tickLine={false} />
            <YAxis width={110} tick={{ fill: "#94a3b8" }} axisLine={{ stroke: "#334155" }} tickLine={false} tickFormatter={(v) => Math.round(v).toLocaleString("cs-CZ")} />

            <Tooltip content={({ active, payload, label }) => {
              if (!active || !payload || !payload.length) return null;
              const row = payload[0]?.payload;
              return (
                <div style={{ background: "#020617", border: "1px solid #1e293b", borderRadius: "10px", padding: "10px", color: "white" }}>
                  <div style={{ marginBottom: 6, color: "#94a3b8" }}>{label}</div>
                  <div style={{ color: "#e2e8f0" }}>Portfolio: {Math.round(row.portfolio).toLocaleString("cs-CZ")} Kč</div>
                  <div style={{ color: "#3b82f6" }}>Vloženo: {Math.round(row.invested).toLocaleString("cs-CZ")} Kč</div>
                  <div style={{ color: "#22c55e" }}>Zisk: {Math.round(row.profit).toLocaleString("cs-CZ")} Kč</div>
                  {inflationEnabled && <div style={{ color: "#f59e0b" }}>Reálná hodnota: {Math.round(row.realPortfolio).toLocaleString("cs-CZ")} Kč</div>}
                  {fireInputsExpanded && row.fireTarget && <div style={{ color: "#a855f7" }}>FIRE cíl: {Math.round(row.fireTarget).toLocaleString("cs-CZ")} Kč</div>}
                  {fireInputsExpanded && row.fireActive && <div style={{ color: "#c084fc" }}>FIRE fáze: aktivní</div>}
                  {fireInputsExpanded && row.fireFailed && <div style={{ color: "#ef4444" }}>FIRE selhání: portfolio padlo na 0</div>}
                </div>
              );
            }} />

            <Legend wrapperStyle={{ color: "#e2e8f0" }} />

            {Array.from({ length: Math.floor((data[data.length - 1]?.portfolio || 0) / 1000000) }, (_, i) => (
              <ReferenceLine key={`h-${i}`} y={(i + 1) * 1000000} stroke="#475569" strokeDasharray="4 4" />
            ))}

            {breakEvenYear && <ReferenceLine x={breakEvenYear} stroke="#22c55e" strokeDasharray="6 4" label={{ value: "Zisk > vklady", position: "insideTop", offset: 10, fill: "#22c55e" }} />}
            {fireInputsExpanded && fireYear && <ReferenceLine x={fireYear} stroke="#a855f7" strokeDasharray="6 4" label={{ value: "FIRE", position: "insideTop", offset: 10, fill: "#a855f7" }} />}
            {fireInputsExpanded && fireFailureYear && <ReferenceLine x={fireFailureYear} stroke="#ef4444" strokeDasharray="6 4" label={{ value: "FIRE fail", position: "insideTop", offset: 10, fill: "#ef4444" }} />}
            {millionMilestones.map((m) => (
              <ReferenceLine key={m.target} x={m.year} stroke="#f59e0b" strokeDasharray="6 4" label={{ value: `${m.target / 1000000}M`, position: "insideTop", offset: 10, fill: "#f59e0b" }} />
            ))}

            <Area type="monotone" dataKey="invested" name="Vložené peníze" stackId="1" stroke="#3b82f6" fill="url(#invested)" strokeWidth={2} />
            <Area type="monotone" dataKey="profit" name="Vydělané peníze" stackId="1" stroke="#22c55e" fill="url(#profit)" strokeWidth={2} />
            {fireInputsExpanded && <Line type="monotone" dataKey="fireTarget" name="FIRE cíl" stroke="#a855f7" strokeWidth={2} dot={false} />}
            {inflationEnabled && <Line type="monotone" dataKey="realPortfolio" name="Reálná hodnota" stroke="#f59e0b" strokeWidth={2} dot={false} />}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
