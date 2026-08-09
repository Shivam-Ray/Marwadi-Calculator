import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Cell,
} from "recharts";
import { calc } from "./financeEngine";

const C = {
  page: "#f7f2e8",
  pageCool: "#f2f4f1",
  surface: "#fffdf7",
  surfaceWarm: "#fbf4e6",
  ink: "#202124",
  sub: "#65706f",
  faint: "#8c928d",
  line: "#ded5c6",
  lineCool: "#ccd5d8",
  green: "#22724a",
  greenSoft: "#e4f3e8",
  red: "#b84036",
  redSoft: "#f8e5e0",
  amber: "#b27618",
  amberSoft: "#f7ebcf",
  blue: "#2b6098",
  blueSoft: "#e3eef8",
  lab: "#263238",
};

const rupee = (n, d = 1) =>
  (n < 0 ? "-" : "") +
  "₹" +
  Math.abs(n).toLocaleString("en-IN", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });

const pct = (n, d = 1) => `${(n * 100).toFixed(d)}%`;
const sign = (n) => (n > 0 ? "+" : n < 0 ? "-" : "");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const BASE = {
  revenue: 100,
  gm: 0.4,
  cashFC: 20,
  dep: 8,
  taxRate: 0.25,
  wacc: 0.1,
  arDays: 45,
  apDays: 30,
  invDays: 30,
  assetTurnover: 2,
};

const SCENARIOS = {
  kirana: {
    name: "Kirana",
    short: "Low margin, fast rotation, supplier credit.",
    state: {
      ...BASE,
      gm: 0.06,
      cashFC: 2,
      dep: 1,
      assetTurnover: 9,
      arDays: 2,
      apDays: 30,
      invDays: 14,
    },
  },
  distributor: {
    name: "Distributor",
    short: "Moderate margin, inventory, supplier credit softens customer credit.",
    state: { ...BASE, apDays: 60 },
  },
  d2c: {
    name: "D2C / E-Commerce",
    short: "Customers pay fast, but inventory can still trap cash.",
    state: {
      ...BASE,
      gm: 0.18,
      cashFC: 10,
      dep: 2,
      assetTurnover: 3.5,
      arDays: 1,
      apDays: 45,
      invDays: 20,
    },
  },
  saas: {
    name: "SaaS",
    short: "High margin, no stock, capital-light operations.",
    state: {
      ...BASE,
      gm: 0.8,
      cashFC: 42,
      dep: 10,
      assetTurnover: 1.5,
      arDays: 30,
      apDays: 60,
      invDays: 0,
    },
  },
  franchise: {
    name: "Franchise",
    short: "Brand systems, quick cash cycle, low asset need.",
    state: {
      ...BASE,
      gm: 0.45,
      cashFC: 8,
      dep: 2,
      assetTurnover: 6,
      arDays: 5,
      apDays: 30,
      invDays: 3,
    },
  },
  supplierFunded: {
    name: "Supplier-Funded",
    short: "Collect quickly, pay suppliers later, cash funds growth.",
    state: {
      ...BASE,
      arDays: 0,
      apDays: 75,
      invDays: 5,
      gm: 0.3,
      cashFC: 13,
      dep: 3,
    },
  },
  cashTrap: {
    name: "Cash Trap",
    short: "Looks profitable, but cash gets stuck in the cycle.",
    state: {
      ...BASE,
      arDays: 90,
      apDays: 15,
      invDays: 60,
      gm: 0.25,
      cashFC: 18,
      dep: 5,
    },
  },
  heavyIndustry: {
    name: "Heavy Industry",
    short: "Asset-heavy business with slow capital recovery.",
    state: {
      ...BASE,
      gm: 0.32,
      cashFC: 28,
      dep: 18,
      assetTurnover: 0.4,
      arDays: 60,
      apDays: 45,
      invDays: 90,
    },
  },
};

const SCENARIO_ORDER = [
  "kirana",
  "distributor",
  "d2c",
  "saas",
  "franchise",
  "supplierFunded",
  "cashTrap",
  "heavyIndustry",
];

const LABELS = {
  gm: "Gross margin",
  cashFC: "Cash fixed costs",
  arDays: "Customer collection days",
  invDays: "Inventory days",
  apDays: "Supplier payment days",
  assetsNeeded: "Assets needed for ₹100/yr sales",
  taxRate: "Tax rate",
  dep: "Depreciation / maintenance capex",
  wacc: "WACC",
};

function assetNeed(s) {
  return s.revenue / Math.max(s.assetTurnover, 0.001);
}

function stateWithAssetNeed(s, value) {
  return { ...s, assetTurnover: s.revenue / Math.max(value, 0.001) };
}

function getVerdict(m) {
  if (m.nwc < -0.5 && m.fcf > 0) {
    return {
      label: "Supplier-Funded",
      tone: "green",
      text: "Suppliers are funding the operating cycle. Cash rotation is doing real work.",
    };
  }

  if (m.fcf < 0 || m.ccc > 75 || m.ep < 0) {
    return {
      label: "Cash Trap",
      tone: "red",
      text: "Money is getting stuck or capital is not earning enough after its cost.",
    };
  }

  return {
    label: "Healthy Rotation",
    tone: "blue",
    text: "The business converts operations into cash and earns above the capital hurdle.",
  };
}

function getVerdictReason(verdict, m) {
  const fcfText = `FCF is ${rupee(m.fcf)}/yr`;

  if (m.nwc > 0.05) {
    return `${verdict.label} because ${rupee(
      m.nwc
    )} is locked in working capital and ${fcfText}.`;
  }

  if (m.nwc < -0.05) {
    return `${verdict.label} because suppliers fund ${rupee(
      Math.abs(m.nwc)
    )} of the cycle and ${fcfText}.`;
  }

  return `${verdict.label} because working capital is near neutral, ${fcfText}, and ROIC spread is ${pct(
    m.spread
  )}.`;
}

function metricDelta(after, before, key, fmt) {
  const delta = after[key] - before[key];
  return {
    before: fmt(before[key]),
    after: fmt(after[key]),
    delta,
    text: `${sign(delta)}${fmt(Math.abs(delta))}`,
  };
}

function leverValue(key, value) {
  if (["gm", "taxRate", "wacc"].includes(key)) return pct(value);
  if (key === "assetsNeeded") return rupee(value, 0);
  if (["arDays", "invDays", "apDays"].includes(key)) return `${value}d`;
  return String(value);
}

function impactTone(key, delta) {
  if (key === "nwc") return delta <= 0 ? C.green : C.red;
  return delta >= 0 ? C.green : C.red;
}

function explainChange(change) {
  if (!change) {
    return {
      headline: "Try moving Customer collection days first.",
      body:
        "Start with how long customers take to pay. You will immediately see what happens to working capital, free cash flow, and value.",
    };
  }

  const { key, before, after, from, to } = change;
  const fcf = after.fcf - before.fcf;
  const nwc = after.nwc - before.nwc;
  const roic = after.roic - before.roic;
  const ep = after.ep - before.ep;
  const direction = to > from ? "increased" : "decreased";

  if (key === "arDays") {
    return {
      headline: `Customer collection days ${direction}.`,
      body:
        to < from
          ? `Customers pay faster, so receivable cash locked in the business fell by ${rupee(
              Math.abs(nwc),
              1
            )}. Free cash flow moved ${sign(fcf)}${rupee(Math.abs(fcf), 1)}.`
          : `Customers pay slower, so more cash sits in receivables. Working capital moved ${sign(
              nwc
            )}${rupee(Math.abs(nwc), 1)} and free cash flow moved ${sign(fcf)}${rupee(
              Math.abs(fcf),
              1
            )}.`,
    };
  }

  if (key === "invDays") {
    return {
      headline: `Inventory days ${direction}.`,
      body:
        to < from
          ? `Stock turns faster, which releases cash from inventory. Working capital moved ${sign(
              nwc
            )}${rupee(Math.abs(nwc), 1)}.`
          : `Stock sits longer, so more cash is parked in inventory. Free cash flow moved ${sign(
              fcf
            )}${rupee(Math.abs(fcf), 1)}.`,
    };
  }

  if (key === "apDays") {
    return {
      headline: `Supplier payment days ${direction}.`,
      body:
        to > from
          ? `You pay suppliers later, so supplier credit funds more of the cycle. Working capital moved ${sign(
              nwc
            )}${rupee(Math.abs(nwc), 1)}.`
          : `You pay suppliers faster, so the business needs more of its own cash. Free cash flow moved ${sign(
              fcf
            )}${rupee(Math.abs(fcf), 1)}.`,
    };
  }

  if (key === "assetsNeeded") {
    return {
      headline: `Asset need ${direction}.`,
      body:
        to < from
          ? `The business became more asset-light. Invested capital fell, so ROIC moved ${sign(
              roic
            )}${pct(Math.abs(roic))}.`
          : `The business became more asset-heavy. Invested capital rose, so ROIC moved ${sign(
              roic
            )}${pct(Math.abs(roic))}.`,
    };
  }

  if (key === "gm") {
    return {
      headline: `Gross margin ${direction}.`,
      body: `Operating profit changed first, then NOPAT, FCF, and Economic Profit followed. Economic Profit moved ${sign(
        ep
      )}${rupee(Math.abs(ep), 1)}.`,
    };
  }

  if (key === "wacc") {
    return {
      headline: `WACC ${direction}.`,
      body: `WACC is the capital hurdle. It does not change net profit or free cash flow, but Economic Profit moved ${sign(
        ep
      )}${rupee(Math.abs(ep), 1)}.`,
    };
  }

  if (key === "taxRate") {
    return {
      headline: `Tax rate ${direction}.`,
      body: `Tax changes NOPAT when EBIT is positive. Free cash flow moved ${sign(fcf)}${rupee(
        Math.abs(fcf),
        1
      )}.`,
    };
  }

  if (key === "dep") {
    return {
      headline: `Depreciation / maintenance capex ${direction}.`,
      body:
        "Depreciation reduces EBIT and tax, while maintenance capex offsets the non-cash add-back in free cash flow.",
    };
  }

  return {
    headline: `${LABELS[key] || "This lever"} ${direction}.`,
    body: `Free cash flow moved ${sign(fcf)}${rupee(Math.abs(fcf), 1)} and Economic Profit moved ${sign(
      ep
    )}${rupee(Math.abs(ep), 1)}.`,
  };
}

function buildMonthlyTimeline(s) {
  const annual = calc(s);
  const monthRevenue = s.revenue / 12;
  const monthCogs = (s.revenue * (1 - s.gm)) / 12;
  const arMonths = s.arDays / 30;
  const invMonths = s.invDays / 30;
  const apMonths = s.apDays / 30;
  const monthlyNopat = annual.nopat / 12;
  const monthlyDep = s.dep / 12;
  const monthlyCapex = annual.capex / 12;
  let prevNwc = 0;

  return [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ].map((month, index) => {
    const elapsed = index + 1;
    const ar = monthRevenue * Math.min(arMonths, elapsed);
    const inv = monthCogs * Math.min(invMonths, elapsed);
    const ap = monthCogs * Math.min(apMonths, elapsed);
    const nwc = ar + inv - ap;
    const changeNwc = nwc - prevNwc;
    const fcf = monthlyNopat + monthlyDep - monthlyCapex - changeNwc;
    prevNwc = nwc;

    return {
      month,
      fcf: Number(fcf.toFixed(2)),
      changeNwc: Number(changeNwc.toFixed(2)),
      nwc: Number(nwc.toFixed(2)),
      nopat: Number(monthlyNopat.toFixed(2)),
    };
  });
}

function buildWaterfall(m) {
  let running = 0;
  const moves = [
    { name: "Revenue", delta: 100, kind: "revenue" },
    { name: "COGS", delta: -m.cogs, kind: "cost" },
    { name: "Fixed Costs", delta: -m.fc, kind: "cost" },
    { name: "Tax", delta: -m.tax, kind: "cost" },
    { name: "WC Impact", delta: -m.changeNwc, kind: "workingCapital" },
  ];

  const steps = moves.map((move) => {
    const start = running;
    const end = running + move.delta;
    running = end;

    return {
      ...move,
      start,
      end,
      value: move.delta,
      lo: Math.min(start, end),
      hi: Math.max(start, end),
    };
  });

  steps.push({
    name: "Free Cash",
    delta: m.fcf,
    value: m.fcf,
    start: 0,
    end: m.fcf,
    lo: Math.min(0, m.fcf),
    hi: Math.max(0, m.fcf),
    kind: "final",
  });

  const rawValues = steps.flatMap((s) => [0, s.start, s.end, s.lo, s.hi]);
  const rawMin = Math.min(...rawValues, -10);
  const rawMax = Math.max(...rawValues, 10);
  const pad = Math.max((rawMax - rawMin) * 0.12, 4);
  const min = rawMin - pad;
  const max = rawMax + pad;
  const range = max - min || 1;
  const chartW = 560;
  const chartH = 230;
  const barW = 48;
  const gap = 28;
  const toY = (v) => chartH - ((v - min) / range) * chartH + 20;
  const zeroY = toY(0);

  return { steps, chartW, chartH, barW, gap, toY, zeroY };
}

function Control({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  note,
  tone = C.green,
}) {
  const pctWidth = clamp(((value - min) / (max - min)) * 100, 0, 100);
  return (
    <label className="control">
      <span className="control-row">
        <span>{label}</span>
        <strong style={{ color: tone }}>{format(value)}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(90deg, ${tone} ${pctWidth}%, #d9d2c5 ${pctWidth}%)`,
        }}
      />
      {note && <small>{note}</small>}
    </label>
  );
}

function Metric({ label, value, tone = C.ink, note }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong style={{ color: tone }}>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function VerdictPanel({ verdict, m }) {
  const tone = verdict.tone === "green" ? C.green : verdict.tone === "red" ? C.red : C.blue;
  const reason = getVerdictReason(verdict, m);
  const wcLocked = m.nwc >= 0;
  const scoreCues = [
    {
      label: "Cash flow",
      value: m.hCash,
      tone: m.fcf >= 0 ? C.green : C.red,
    },
    {
      label: "Working capital",
      value: m.hWC,
      tone: m.nwc <= 0 ? C.green : m.ccc > 75 ? C.red : C.amber,
    },
    {
      label: "ROIC spread",
      value: m.hValue,
      tone: m.spread >= 0 ? C.green : C.red,
    },
  ];

  return (
    <section className={`verdict verdict-${verdict.tone}`}>
      <div className="verdict-copy">
        <p className="eyebrow">Current verdict</p>
        <h2>{verdict.label}</h2>
        <p>{verdict.text}</p>
        <p className="reason-line">{reason}</p>
        <div className="verdict-metrics">
          <Metric
            label="Free Cash Flow /yr"
            value={rupee(m.fcf)}
            tone={m.fcf >= 0 ? C.green : C.red}
          />
          <Metric
            label={wcLocked ? "Cash Locked" : "Supplier-Funded"}
            value={rupee(Math.abs(m.nwc))}
            tone={wcLocked ? C.red : C.green}
            note="working-capital balance"
          />
          <Metric
            label="Accounting Profit /yr"
            value={rupee(m.netInc)}
            tone={m.netInc >= 0 ? C.green : C.red}
          />
        </div>
      </div>
      <div className="score-card">
        <div className="score-ring" style={{ "--scoreColor": tone, "--score": m.health }}>
          <strong>{m.health}</strong>
          <span>Pesa Ghumao Score</span>
        </div>
        <div className="score-cues">
          {scoreCues.map((cue) => (
            <div key={cue.label}>
              <span>{cue.label}</span>
              <i style={{ "--cueColor": cue.tone, "--cueWidth": `${(cue.value / 25) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function WorkingCapitalBridge({ m }) {
  const locked = m.nwc >= 0;
  return (
    <section className="wc-bridge">
      <div className="bridge-part">
        <span>Inventory</span>
        <strong>{rupee(m.inv)}</strong>
        <small>+ stock cash locked</small>
      </div>
      <div className="bridge-part">
        <span>AR</span>
        <strong>{rupee(m.ar)}</strong>
        <small>+ customer cash locked</small>
      </div>
      <div className="bridge-part">
        <span>AP</span>
        <strong>{rupee(m.ap)}</strong>
        <small>- supplier funding</small>
      </div>
      <div className={`bridge-result ${locked ? "locked" : "funded"}`}>
        <span>{locked ? "Cash locked" : "Supplier-funded"}</span>
        <strong>{rupee(Math.abs(m.nwc))}</strong>
        <small>= inventory + AR - AP</small>
      </div>
    </section>
  );
}

function CashCycleVisual({ s, m }) {
  const resultText =
    m.nwc < 0
      ? `${rupee(Math.abs(m.nwc))} supplier-funded`
      : `${rupee(m.nwc)} cash locked`;

  return (
    <section className="cash-cycle">
      <div className="cycle-step flow inventory">
        <span className="cycle-index">1</span>
        <h3>Stock waits</h3>
        <strong>{s.invDays} days</strong>
        <small>{rupee(m.inv)} inventory balance</small>
      </div>
      <div className="cycle-step flow receivable">
        <span className="cycle-index">2</span>
        <h3>Customer pays</h3>
        <strong>{s.arDays} days</strong>
        <small>{rupee(m.ar)} receivables balance</small>
      </div>
      <div className="cycle-step flow supplier">
        <span className="cycle-index">3</span>
        <h3>Supplier credit</h3>
        <strong>{s.apDays} days</strong>
        <small>{rupee(m.ap)} supplier funding</small>
      </div>
      <div className={`cycle-result ${m.nwc < 0 ? "funded" : "locked"}`}>
        <h3>{resultText}</h3>
        <small>CCC: {s.arDays} + {s.invDays} - {s.apDays} = {m.ccc} days</small>
      </div>
    </section>
  );
}

function WhyPanel({ change }) {
  const explanation = explainChange(change);
  return (
    <section className="why-panel">
      <p className="eyebrow">Why did this change?</p>
      <h3>{explanation.headline}</h3>
      <p>{explanation.body}</p>
    </section>
  );
}

function ValueSnapshot({ m, s }) {
  const spreadTone = m.spread >= 0 ? C.green : C.red;
  return (
    <section className="value-snapshot">
      <Metric label="ROIC" value={pct(m.roic)} tone={spreadTone} />
      <Metric label="WACC" value={pct(s.wacc)} tone={C.amber} />
      <Metric
        label="Economic Profit"
        value={rupee(m.ep)}
        tone={m.ep >= 0 ? C.green : C.red}
      />
    </section>
  );
}

function ScenarioSelect({ scenario, onChange }) {
  const current = SCENARIOS[scenario];
  const currentMath = calc(current.state);
  return (
    <div className="scenario-select">
      <div className="scenario-field">
        <label htmlFor="scenario">Business type</label>
        <select id="scenario" value={scenario} onChange={(e) => onChange(e.target.value)}>
          {SCENARIO_ORDER.map((id) => (
            <option key={id} value={id}>
              {SCENARIOS[id].name}
            </option>
          ))}
        </select>
      </div>
      <div className="scenario-story">
        <span>Business story</span>
        <p>{current.short}</p>
        <div>
          <small>{pct(current.state.gm, 0)} margin</small>
          <small>{current.state.invDays}d stock</small>
          <small>{currentMath.nwc < 0 ? "supplier-funded" : "cash needed"}</small>
        </div>
      </div>
    </div>
  );
}

function ModeSwitch({ mode, setMode }) {
  return (
    <div className="mode-switch" aria-label="Simulator mode">
      <button
        type="button"
        className={mode === "learning" ? "on" : ""}
        aria-pressed={mode === "learning"}
        onClick={() => setMode("learning")}
      >
        Learning
      </button>
      <button
        type="button"
        className={mode === "experiment" ? "on" : ""}
        aria-pressed={mode === "experiment"}
        onClick={() => setMode("experiment")}
      >
        Experiment
      </button>
    </div>
  );
}

function CoreControls({ s, update }) {
  return (
    <>
      <Control
        label="Gross margin"
        value={s.gm}
        min={0.01}
        max={0.95}
        step={0.01}
        format={(v) => pct(v, 0)}
        onChange={update("gm")}
      />
      <Control
        label="Customer collection days"
        value={s.arDays}
        min={0}
        max={120}
        step={1}
        format={(v) => `${v}d`}
        onChange={update("arDays")}
        tone={s.arDays > 60 ? C.red : C.amber}
        note="Lower means customers pay faster."
      />
      <Control
        label="Inventory days"
        value={s.invDays}
        min={0}
        max={120}
        step={1}
        format={(v) => `${v}d`}
        onChange={update("invDays")}
        tone={s.invDays > 60 ? C.red : C.amber}
        note="Lower means stock rotates faster."
      />
      <Control
        label="Supplier payment days"
        value={s.apDays}
        min={0}
        max={120}
        step={1}
        format={(v) => `${v}d`}
        onChange={update("apDays")}
        tone={C.green}
        note="Higher means more supplier funding."
      />
      <Control
        label="Assets needed for ₹100/yr sales"
        value={assetNeed(s)}
        min={5}
        max={250}
        step={1}
        format={(v) => rupee(v, 0)}
        onChange={update("assetsNeeded")}
        tone={C.blue}
        note="Lower means more asset-light."
      />
    </>
  );
}

function LearningControls({ s, update }) {
  return (
    <section className="controls-panel">
      <p className="eyebrow">Move one lever</p>
      <h3>Core cash drivers</h3>
      <CoreControls s={s} update={update} />
    </section>
  );
}

function ExperimentControls({ s, update }) {
  return (
    <section className="controls-panel compact">
      <p className="eyebrow">Experiment lab</p>
      <h3>Deeper assumptions</h3>
      <CoreControls s={s} update={update} />
      <Control
        label="Cash fixed costs"
        value={s.cashFC}
        min={0}
        max={150}
        step={1}
        format={(v) => rupee(v, 0)}
        onChange={update("cashFC")}
        tone={C.red}
      />
      <Control
        label="Depreciation / maintenance capex"
        value={s.dep}
        min={0}
        max={60}
        step={1}
        format={(v) => rupee(v, 0)}
        onChange={update("dep")}
        tone={C.amber}
      />
      <Control
        label="Tax rate"
        value={s.taxRate}
        min={0}
        max={0.5}
        step={0.01}
        format={(v) => pct(v, 0)}
        onChange={update("taxRate")}
        tone={C.sub}
      />
      <Control
        label="WACC"
        value={s.wacc}
        min={0.03}
        max={0.3}
        step={0.005}
        format={(v) => pct(v)}
        onChange={update("wacc")}
        tone={C.lab}
        note="Used only for Economic Profit."
      />
    </section>
  );
}

function ComparisonPanel({ change }) {
  if (!change) {
    return (
      <section className="comparison-panel">
        <p className="eyebrow">Before / after</p>
        <h3>Move one lever to create a comparison.</h3>
        <p>Try Customer collection days first. This panel will show what changed and whether the impact helped or hurt.</p>
      </section>
    );
  }

  const rows = [
    ["Free Cash Flow", metricDelta(change.after, change.before, "fcf", rupee)],
    ["Working Capital", metricDelta(change.after, change.before, "nwc", rupee)],
    ["ROIC", metricDelta(change.after, change.before, "roic", pct)],
    ["Economic Profit", metricDelta(change.after, change.before, "ep", rupee)],
  ];

  return (
    <section className="comparison-panel">
      <p className="eyebrow">Before / after</p>
      <h3>{LABELS[change.key]}</h3>
      <div className="lever-change">
        <span>Changed lever</span>
        <strong>
          {leverValue(change.key, change.from)} → {leverValue(change.key, change.to)}
        </strong>
      </div>
      <div className="comparison-rows">
        {rows.map(([label, row]) => {
          const metricKey =
            label === "Free Cash Flow"
              ? "fcf"
              : label === "Working Capital"
              ? "nwc"
              : label === "ROIC"
              ? "roic"
              : "ep";

          return (
          <div key={label}>
            <span>
              {label}
              <small>{row.before} → {row.after}</small>
            </span>
            <strong style={{ color: impactTone(metricKey, row.delta) }}>{row.text}</strong>
          </div>
          );
        })}
      </div>
    </section>
  );
}

function Waterfall({ m }) {
  const { steps, chartW, chartH, barW, gap, toY, zeroY } = buildWaterfall(m);

  return (
    <section className="chart-panel">
      <div className="section-head">
        <p className="eyebrow">Money journey</p>
        <h3>Waterfall</h3>
      </div>
      <svg viewBox={`0 0 ${chartW} ${chartH + 70}`} className="waterfall">
        <line x1="24" x2={chartW - 24} y1={zeroY} y2={zeroY} stroke={C.lineCool} />
        {steps.map((step, index) => {
          const x = 42 + index * (barW + gap);
          const y = toY(step.hi);
          const h = Math.max(4, toY(step.lo) - toY(step.hi));
          const nextX = 42 + (index + 1) * (barW + gap);
          const label =
            step.kind === "final"
              ? rupee(step.end)
              : `${step.value > 0 ? "+" : ""}${rupee(
                  step.value,
                  Math.abs(step.value) < 10 ? 1 : 0
                )}`;
          const fill =
            step.kind === "final"
              ? step.end >= 0
                ? C.green
                : C.red
              : step.value < 0
              ? C.red
              : step.kind === "workingCapital"
              ? C.blue
              : C.amber;

          return (
            <g key={step.name}>
              {index < steps.length - 1 && (
                <line
                  x1={x + barW}
                  x2={nextX}
                  y1={toY(step.end)}
                  y2={toY(step.end)}
                  stroke={C.lineCool}
                  strokeDasharray="4 5"
                />
              )}
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx="2"
                fill={fill}
                opacity="0.86"
              />
              <text x={x + barW / 2} y={y - 10} textAnchor="middle">
                {label}
              </text>
              <text x={x + barW / 2} y={chartH + 52} textAnchor="middle">
                {step.name}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function MonthlyTimeline({ s }) {
  const data = buildMonthlyTimeline(s);
  return (
    <section className="chart-panel">
      <div className="section-head">
        <p className="eyebrow">Monthly cash timeline</p>
        <h3>FCF after change in working capital</h3>
      </div>
      <div className="timeline-chart">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} barCategoryGap="22%">
            <XAxis dataKey="month" tick={{ fill: C.sub, fontSize: 12 }} axisLine={false} />
            <YAxis
              tick={{ fill: C.sub, fontSize: 12 }}
              tickFormatter={(v) => rupee(v, 0)}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                background: C.surface,
                border: `1px solid ${C.lineCool}`,
                borderRadius: 8,
                color: C.ink,
              }}
              formatter={(v, name) => [rupee(v), name]}
            />
            <ReferenceLine y={0} stroke={C.lineCool} />
            <Bar dataKey="fcf" name="Monthly FCF" radius={[2, 2, 0, 0]}>
              {data.map((d) => (
                <Cell key={d.month} fill={d.fcf >= 0 ? C.green : C.red} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default function App() {
  const [mode, setMode] = useState("learning");
  const [scenario, setScenario] = useState("distributor");
  const [s, setS] = useState(SCENARIOS.distributor.state);
  const [change, setChange] = useState(null);

  const m = useMemo(() => calc(s), [s]);
  const verdict = useMemo(() => getVerdict(m), [m]);

  const setScenarioState = (id) => {
    setScenario(id);
    setS({ ...SCENARIOS[id].state });
    setChange(null);
  };

  const update = (key) => (value) => {
    const next =
      key === "assetsNeeded" ? stateWithAssetNeed(s, value) : { ...s, [key]: value };
    setChange({
      key,
      from: key === "assetsNeeded" ? assetNeed(s) : s[key],
      to: value,
      before: m,
      after: calc(next),
    });
    setS(next);
  };

  return (
    <main className={`app ${mode === "experiment" ? "experiment" : "learning"}`}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; background: ${C.page}; color: ${C.ink}; }
        button, input, select { font: inherit; }
        .app {
          min-height: 100vh;
          padding: 18px 22px 28px;
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          background: linear-gradient(180deg, ${C.page} 0%, #fbf8ef 100%);
        }
        .app.experiment {
          background:
            linear-gradient(135deg, rgba(38, 50, 56, 0.1), rgba(43, 96, 152, 0.05) 34%, rgba(247, 242, 232, 0) 66%),
            linear-gradient(90deg, rgba(38, 50, 56, 0.055) 1px, transparent 1px),
            linear-gradient(180deg, rgba(38, 50, 56, 0.055) 1px, transparent 1px),
            linear-gradient(180deg, ${C.pageCool} 0%, #fbfaf6 72%);
          background-size: auto, 46px 46px, 46px 46px, auto;
          box-shadow: inset 0 90px 150px rgba(38, 50, 56, 0.08);
        }
        .topbar {
          display: grid;
          grid-template-columns: minmax(320px, 1fr) minmax(480px, 560px) 300px;
          gap: 14px;
          align-items: center;
          margin: 0 auto 12px;
          max-width: 1440px;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }
        .brand-logo {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          object-fit: cover;
          flex: 0 0 auto;
          box-shadow: 0 8px 22px rgba(32, 33, 36, 0.12);
        }
        .brand h1 {
          margin: 0;
          font-size: clamp(24px, 3vw, 36px);
          line-height: 1;
          letter-spacing: 0;
        }
        .brand p, .scenario-select p, section p {
          color: ${C.sub};
          line-height: 1.55;
        }
        .brand p { max-width: 660px; margin: 6px 0 0; font-size: 14px; }
        .scenario-select {
          display: grid;
          grid-template-columns: minmax(190px, 230px) minmax(0, 1fr);
          gap: 12px;
          align-items: stretch;
          background: ${C.surface};
          border: 1px solid transparent;
          border-radius: 8px;
          padding: 10px;
          box-shadow: 0 14px 35px rgba(86, 63, 30, 0.08);
        }
        .scenario-field {
          min-width: 0;
        }
        .scenario-select label, .eyebrow {
          display: block;
          margin: 0 0 8px;
          color: ${C.faint};
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          font-weight: 700;
        }
        .scenario-select select {
          width: 100%;
          border: 1px solid ${C.line};
          border-radius: 8px;
          background: #fffaf0;
          color: ${C.ink};
          padding: 11px 12px;
          font-family: inherit;
          font-weight: 800;
          cursor: pointer;
        }
        .scenario-story {
          padding: 9px 10px;
          border-radius: 8px;
          background: rgba(255, 250, 240, 0.72);
          min-width: 0;
        }
        .scenario-story span {
          display: block;
          margin-bottom: 4px;
          color: ${C.faint};
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .scenario-story p { margin: 0 0 9px; font-size: 13px; }
        .scenario-story div {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .scenario-story small {
          border-radius: 999px;
          padding: 4px 8px;
          background: white;
          color: ${C.sub};
          font-size: 11px;
          font-weight: 800;
        }
        .mode-switch {
          display: grid;
          grid-template-columns: 1fr 1fr;
          min-width: 300px;
          padding: 6px;
          background: rgba(255, 253, 247, 0.78);
          border: 2px solid ${C.line};
          border-radius: 8px;
          box-shadow: 0 10px 28px rgba(86, 63, 30, 0.08);
        }
        .mode-switch button {
          border: 0;
          border-radius: 6px;
          min-height: 42px;
          padding: 10px 13px;
          background: transparent;
          color: ${C.sub};
          cursor: pointer;
          font-weight: 800;
        }
        .mode-switch button.on {
          color: white;
        }
        .learning .mode-switch button.on { background: ${C.green}; }
        .experiment .mode-switch button.on { background: ${C.lab}; }
        button:focus-visible, select:focus-visible, input:focus-visible {
          outline: 3px solid rgba(43, 96, 152, 0.28);
          outline-offset: 2px;
        }
        .verdict {
          max-width: 1440px;
          margin: 0 auto 12px;
          padding: 16px;
          border-radius: 8px;
          display: grid;
          grid-template-columns: minmax(0, 1fr) 250px;
          gap: 18px;
          align-items: stretch;
        }
        .learning .verdict { box-shadow: 0 18px 45px rgba(86, 63, 30, 0.1); }
        .experiment .verdict { border: 1px solid ${C.lineCool}; box-shadow: none; }
        .verdict-green { background: ${C.greenSoft}; }
        .verdict-red { background: ${C.redSoft}; }
        .verdict-blue { background: ${C.blueSoft}; }
        .verdict-copy { min-width: 0; }
        .verdict h2 { margin: 0 0 6px; font-size: clamp(24px, 3vw, 36px); letter-spacing: 0; }
        .verdict p { margin: 0; max-width: 760px; }
        .reason-line {
          margin-top: 8px !important;
          color: ${C.ink} !important;
          font-weight: 800;
        }
        .verdict-metrics {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 14px;
        }
        .verdict-metrics .metric {
          background: transparent;
          border: 0;
          border-right: 1px solid rgba(32, 33, 36, 0.12);
          border-radius: 0;
          padding: 0 12px 0 0;
        }
        .verdict-metrics .metric:last-child {
          border-right: 0;
        }
        .experiment .verdict-metrics .metric {
          background: transparent;
          border-top: 0;
          border-bottom: 0;
          border-left: 0;
        }
        .score-card {
          display: grid;
          grid-template-columns: 84px minmax(0, 1fr);
          gap: 14px;
          align-items: center;
          justify-content: end;
        }
        .score-ring {
          width: 84px;
          min-height: 84px;
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          text-align: center;
          flex-shrink: 0;
          background: rgba(255, 255, 255, 0.58);
          border: 1px solid rgba(32, 33, 36, 0.1);
        }
        .score-ring strong { font-size: 30px; line-height: 1; color: var(--scoreColor); }
        .score-ring span { font-size: 10px; color: ${C.sub}; font-weight: 800; max-width: 72px; }
        .score-cues {
          display: grid;
          gap: 8px;
          min-width: 0;
        }
        .score-cues div {
          display: grid;
          gap: 4px;
        }
        .score-cues span {
          color: ${C.sub};
          font-size: 11px;
          font-weight: 800;
        }
        .score-cues i {
          display: block;
          height: 7px;
          border-radius: 999px;
          background:
            linear-gradient(90deg, var(--cueColor) var(--cueWidth), rgba(255, 255, 255, 0.72) 0);
          border: 1px solid rgba(255, 255, 255, 0.8);
        }
        .layout {
          max-width: 1440px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 300px minmax(0, 1fr) 340px;
          gap: 18px;
          align-items: start;
        }
        .experiment-layout {
          grid-template-columns: 300px minmax(0, 1fr);
        }
        .experiment-board {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 350px;
          gap: 18px;
          min-width: 0;
        }
        section {
          border-radius: 8px;
          background: ${C.surface};
          border: 1px solid transparent;
        }
        .learning section {
          border-color: transparent;
          box-shadow: 0 14px 36px rgba(86, 63, 30, 0.08);
        }
        .experiment section {
          border: 1px solid ${C.lineCool};
          box-shadow: none;
        }
        .controls-panel, .why-panel, .comparison-panel, .chart-panel, .value-snapshot {
          padding: 16px;
        }
        .controls-panel h3, .why-panel h3, .comparison-panel h3, .section-head h3 {
          margin: 0 0 16px;
          font-size: 20px;
          letter-spacing: 0;
        }
        .control { display: block; margin: 0 0 18px; }
        .control-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 8px;
          color: ${C.sub};
          font-size: 14px;
        }
        .control-row strong { white-space: nowrap; font-size: 15px; }
        input[type="range"] {
          width: 100%;
          height: 8px;
          border-radius: 999px;
          appearance: none;
          outline: none;
        }
        input[type="range"]::-webkit-slider-thumb {
          appearance: none;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: white;
          border: 5px solid ${C.green};
          box-shadow: 0 3px 10px rgba(0,0,0,.18);
          cursor: pointer;
        }
        input[type="range"]::-moz-range-thumb {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: white;
          border: 5px solid ${C.green};
          box-shadow: 0 3px 10px rgba(0,0,0,.18);
          cursor: pointer;
        }
        .control small, .metric small, .bridge-part small, .cycle-step small, .cycle-result small {
          display: block;
          margin-top: 6px;
          color: ${C.faint};
          font-size: 12px;
          line-height: 1.35;
        }
        .main-stack { display: grid; gap: 18px; min-width: 0; }
        .cash-cycle {
          padding: 18px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
          align-items: stretch;
          overflow: visible;
        }
        .cycle-step, .cycle-result {
          position: relative;
          background: rgba(255,255,255,.64);
          border: 1px solid rgba(222, 213, 198, 0.72);
          border-radius: 8px;
          padding: 16px;
          min-height: 148px;
        }
        .experiment .cycle-step, .experiment .cycle-result { background: #f7f9f8; }
        .cycle-step.flow::after {
          content: "→";
          position: absolute;
          top: 50%;
          right: -18px;
          transform: translateY(-50%);
          z-index: 2;
          width: 20px;
          color: ${C.faint};
          font-size: 20px;
          font-weight: 900;
          text-align: center;
        }
        .cycle-index {
          display: inline-grid;
          place-items: center;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: ${C.ink};
          color: white;
          font-weight: 800;
          font-size: 12px;
        }
        .cycle-step h3, .cycle-result h3 { margin: 12px 0 6px; font-size: 17px; }
        .cycle-step strong { color: ${C.blue}; font-size: 22px; }
        .cycle-step.inventory strong { color: ${C.amber}; }
        .cycle-step.supplier strong, .cycle-result.funded h3 { color: ${C.green}; }
        .cycle-result.locked h3 { color: ${C.red}; }
        .wc-bridge {
          padding: 14px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
          align-items: stretch;
        }
        .bridge-part, .bridge-result, .metric {
          background: rgba(255,255,255,.65);
          border: 1px solid rgba(222, 213, 198, 0.62);
          border-radius: 8px;
          padding: 14px;
        }
        .experiment .bridge-part, .experiment .bridge-result, .experiment .metric { background: #f8faf8; }
        .bridge-part span, .bridge-result span, .metric span {
          display: block;
          color: ${C.faint};
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .bridge-part strong, .bridge-result strong, .metric strong {
          display: block;
          margin-top: 8px;
          font-size: 22px;
        }
        .bridge-result.locked strong { color: ${C.red}; }
        .bridge-result.funded strong { color: ${C.green}; }
        .why-panel p, .comparison-panel p { margin: 0; }
        .why-panel, .comparison-panel { min-width: 0; overflow-wrap: break-word; }
        .why-panel h3 { margin-bottom: 10px; }
        .value-snapshot {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .comparison-rows { display: grid; gap: 10px; }
        .comparison-rows div {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          padding: 12px 0;
          border-bottom: 1px solid ${C.lineCool};
        }
        .comparison-rows span { color: ${C.sub}; font-weight: 800; }
        .comparison-rows small {
          display: block;
          margin-top: 4px;
          color: ${C.faint};
          font-size: 12px;
          font-weight: 700;
        }
        .comparison-rows strong {
          min-width: 76px;
          text-align: right;
          font-size: 16px;
        }
        .lever-change {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin: 2px 0 8px;
          padding: 12px;
          border-radius: 8px;
          background: rgba(43, 96, 152, 0.08);
        }
        .lever-change span {
          color: ${C.faint};
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .lever-change strong { color: ${C.lab}; text-align: right; }
        .chart-panel { padding: 18px; overflow: hidden; }
        .section-head { display: flex; justify-content: space-between; gap: 18px; align-items: baseline; }
        .waterfall {
          display: block;
          width: 100%;
          height: 300px;
        }
        .waterfall text {
          fill: ${C.sub};
          font-size: 13px;
          font-weight: 700;
        }
        .timeline-chart { width: 100%; height: 260px; }
        .experiment-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(120px, 1fr));
          gap: 12px;
          margin-bottom: 0;
          padding: 12px;
          border-radius: 8px;
          border: 1px solid ${C.lineCool};
          background: rgba(255, 253, 247, 0.62);
        }
        .experiment-metrics .metric {
          background: transparent;
          border: 0;
          border-right: 1px solid ${C.lineCool};
          border-radius: 0;
          padding: 2px 12px;
        }
        .experiment-metrics .metric:last-child {
          border-right: 0;
        }
        .mode-note {
          margin: 0 auto 12px;
          max-width: 1440px;
          color: ${C.sub};
          font-size: 13px;
          font-weight: 700;
        }
        .experiment-side {
          align-content: start;
        }
        .experiment-side .wc-bridge {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .experiment-side .bridge-part, .experiment-side .bridge-result {
          padding: 12px;
        }
        @media (max-width: 1120px) {
          .topbar { grid-template-columns: 1fr; }
          .scenario-select { grid-template-columns: 1fr; }
          .mode-switch { width: 100%; min-width: 0; }
          .layout, .experiment-layout, .experiment-board { grid-template-columns: 1fr; }
          .verdict { grid-template-columns: 1fr; }
          .score-card { grid-template-columns: 84px minmax(0, 1fr); justify-content: start; }
          .cash-cycle, .wc-bridge { grid-template-columns: 1fr; }
          .cycle-step.flow::after { display: none; }
          .experiment-metrics { grid-template-columns: repeat(2, minmax(120px, 1fr)); }
        }
        @media (max-width: 620px) {
          .app { padding: 12px; }
          .brand { align-items: flex-start; gap: 10px; }
          .brand-logo { width: 52px; height: 52px; }
          .brand h1 { font-size: 26px; }
          .brand p { display: none; }
          .scenario-story { padding: 8px; }
          .verdict { padding: 14px; }
          .verdict-metrics, .value-snapshot, .experiment-metrics { grid-template-columns: 1fr; }
          .score-card { grid-template-columns: 1fr; }
          .score-ring { width: 100%; min-height: auto; align-items: flex-start; padding: 12px; text-align: left; }
          .score-ring span { max-width: none; }
          .cash-cycle, .wc-bridge { gap: 10px; padding: 12px; }
          .waterfall { height: 270px; }
          .experiment-metrics .metric {
            border-right: 0;
            border-bottom: 1px solid ${C.lineCool};
            padding: 0 0 10px;
          }
          .experiment-metrics .metric:last-child { border-bottom: 0; padding-bottom: 0; }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <img src="/being-marwadi-logo.png" alt="Being Marwadi logo" className="brand-logo" />
          <div>
            <h1>Being Marwadi Simulator</h1>
            <p>
              Learn whether a ₹100/yr business creates cash, traps it, or gets funded by suppliers.
            </p>
          </div>
        </div>
        <ScenarioSelect scenario={scenario} onChange={setScenarioState} />
        <ModeSwitch mode={mode} setMode={setMode} />
      </header>

      <VerdictPanel verdict={verdict} m={m} />

      {mode === "learning" ? (
        <>
          <p className="mode-note">Learning Mode is for one-lever experiments on a ₹100/yr business.</p>
          <div className="layout">
            <LearningControls s={s} update={update} />
            <div className="main-stack">
              <CashCycleVisual s={s} m={m} />
              <WorkingCapitalBridge m={m} />
            </div>
            <div className="main-stack">
              <WhyPanel change={change} />
              <ValueSnapshot m={m} s={s} />
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="mode-note">
            Experiment Mode keeps the same ₹100/yr base, but exposes tax, depreciation,
            WACC, timeline, and before/after simulation.
          </p>
          <div className="layout experiment-layout">
            <ExperimentControls s={s} update={update} />
            <div className="experiment-board">
              <div className="main-stack">
                <div className="experiment-metrics">
                  <Metric label="FCF /yr" value={rupee(m.fcf)} tone={m.fcf >= 0 ? C.green : C.red} />
                  <Metric label="ROIC" value={pct(m.roic)} tone={m.spread >= 0 ? C.green : C.red} />
                  <Metric label="WACC" value={pct(s.wacc)} tone={C.amber} />
                  <Metric label="Economic Profit /yr" value={rupee(m.ep)} tone={m.ep >= 0 ? C.green : C.red} />
                </div>
                <CashCycleVisual s={s} m={m} />
                <Waterfall m={m} />
                <MonthlyTimeline s={s} />
              </div>
              <div className="main-stack experiment-side">
                <WhyPanel change={change} />
                <ComparisonPanel change={change} />
                <WorkingCapitalBridge m={m} />
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
