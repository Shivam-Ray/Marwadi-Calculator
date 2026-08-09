import { calc } from "./financeEngine";

const base = {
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

const closeTo = (received, expected, precision = 6) => {
  expect(received).toBeCloseTo(expected, precision);
};

const expectFiniteMetrics = (m) => {
  Object.values(m).forEach((value) => {
    if (typeof value === "number") {
      expect(Number.isFinite(value)).toBe(true);
    }
  });
};

describe("finance engine", () => {
  test("calculates the base case with working capital included in cash flow and invested capital", () => {
    const m = calc(base);

    closeTo(m.cogs, 60);
    closeTo(m.gp, 40);
    closeTo(m.ebit, 12);
    closeTo(m.nopat, 9);
    closeTo(m.ar, (100 / 365) * 45);
    closeTo(m.ap, (60 / 365) * 30);
    closeTo(m.inv, (60 / 365) * 30);
    closeTo(m.nwc, m.ar + m.inv - m.ap);
    closeTo(m.fixedOperatingAssets, 50);
    closeTo(m.ic, 50 + m.nwc);
    closeTo(m.fcf, m.nopat - m.nwc);
    closeTo(m.roic, m.nopat / m.ic);
    closeTo(m.ep, m.nopat - base.wacc * m.ic);
    expectFiniteMetrics(m);
  });

  test("marks a cash trap as cash negative once receivables and inventory are funded", () => {
    const m = calc({
      ...base,
      arDays: 90,
      apDays: 15,
      invDays: 60,
      gm: 0.25,
      cashFC: 18,
      dep: 5,
    });

    expect(m.ccc).toBe(135);
    expect(m.nwc).toBeGreaterThan(30);
    expect(m.cashTrap).toBeCloseTo(m.nwc, 6);
    expect(m.floatAdv).toBe(0);
    expect(m.fcf).toBeLessThan(0);
    expect(m.ep).toBeLessThan(0);
    expect(m.roic).toBeLessThan(base.wacc);
    expectFiniteMetrics(m);
  });

  test("negative working capital increases free cash flow and lowers invested capital", () => {
    const m = calc({
      ...base,
      arDays: 0,
      apDays: 75,
      invDays: 5,
      gm: 0.3,
      cashFC: 13,
      dep: 3,
    });

    expect(m.ccc).toBe(-70);
    expect(m.nwc).toBeLessThan(0);
    expect(m.floatAdv).toBeCloseTo(Math.abs(m.nwc), 6);
    expect(m.floatInc).toBe(0);
    expect(m.cashTrap).toBe(0);
    expect(m.ic).toBeLessThan(m.fixedOperatingAssets);
    expect(m.fcf).toBeGreaterThan(m.nopat);
    expect(m.ep).toBeGreaterThan(0);
    expectFiniteMetrics(m);
  });

  test("inventory prevents false float when AP is greater than AR but total NWC is positive", () => {
    const m = calc({
      ...base,
      arDays: 0,
      apDays: 30,
      invDays: 120,
    });

    expect(m.ap).toBeGreaterThan(m.ar);
    expect(m.nwc).toBeGreaterThan(0);
    expect(m.floatAdv).toBe(0);
    expect(m.cashTrap).toBeCloseTo(m.nwc, 6);
    expect(m.fcf).toBeLessThan(m.nopat);
    expectFiniteMetrics(m);
  });

  test("WACC changes economic profit but not operating cash flow or accounting profit", () => {
    const lowWacc = calc({ ...base, wacc: 0.05 });
    const highWacc = calc({ ...base, wacc: 0.25 });

    closeTo(lowWacc.netInc, highWacc.netInc);
    closeTo(lowWacc.fcf, highWacc.fcf);
    expect(highWacc.ep).toBeLessThan(lowWacc.ep);
    expect(highWacc.spread).toBeLessThan(lowWacc.spread);
    expectFiniteMetrics(lowWacc);
    expectFiniteMetrics(highWacc);
  });

  test("asset turnover affects capital efficiency without changing operating cash flow", () => {
    const slowTurns = calc({ ...base, assetTurnover: 0.5 });
    const fastTurns = calc({ ...base, assetTurnover: 8 });

    closeTo(slowTurns.fcf, fastTurns.fcf);
    expect(slowTurns.ic).toBeGreaterThan(fastTurns.ic);
    expect(slowTurns.roic).toBeLessThan(fastTurns.roic);
    expect(slowTurns.ep).toBeLessThan(fastTurns.ep);
    expectFiniteMetrics(slowTurns);
    expectFiniteMetrics(fastTurns);
  });

  test("zero revenue and fixed costs remain finite and cash negative", () => {
    const m = calc({
      ...base,
      revenue: 0,
      cashFC: 10,
      dep: 2,
      arDays: 120,
      apDays: 120,
      invDays: 120,
    });

    closeTo(m.cogs, 0);
    closeTo(m.ar, 0);
    closeTo(m.ap, 0);
    closeTo(m.inv, 0);
    closeTo(m.nwc, 0);
    expect(m.nopat).toBeLessThan(0);
    expect(m.fcf).toBeLessThan(0);
    expectFiniteMetrics(m);
  });

  test("bad or extreme inputs are sanitized to finite values", () => {
    const m = calc({
      revenue: -100,
      gm: 2,
      cashFC: -5,
      dep: -1,
      taxRate: 2,
      wacc: -0.5,
      arDays: -30,
      apDays: Number.NaN,
      invDays: Infinity,
      assetTurnover: 0,
    });

    expect(m.cogs).toBe(0);
    expect(m.nwc).toBe(0);
    expect(m.ic).toBe(0);
    expect(m.roic).toBe(0);
    expect(m.ep).toBe(0);
    expectFiniteMetrics(m);
  });

  test("missing inputs default to a finite zero case", () => {
    const m = calc();

    expect(m.cogs).toBe(0);
    expect(m.nwc).toBe(0);
    expect(m.ic).toBe(0);
    expect(m.fcf).toBe(0);
    expect(m.ep).toBe(0);
    expectFiniteMetrics(m);
  });

  test("supplier-funded businesses with negative invested capital stay finite", () => {
    const m = calc({
      ...base,
      revenue: 100,
      gm: 0.2,
      cashFC: 5,
      dep: 1,
      arDays: 0,
      invDays: 0,
      apDays: 365,
      assetTurnover: 100,
    });

    expect(m.nwc).toBeLessThan(0);
    expect(m.ic).toBeLessThan(0);
    expect(m.floatAdv).toBeCloseTo(Math.abs(m.nwc), 6);
    expect(m.fcf).toBeGreaterThan(m.nopat);
    expect(m.roic).toBeLessThanOrEqual(10);
    expectFiniteMetrics(m);
  });
});
