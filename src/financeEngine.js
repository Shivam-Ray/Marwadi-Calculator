const MIN_CAPITAL = 0.001;
const MAX_ROIC = 10;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const finiteNumber = (v, fallback = 0) =>
  Number.isFinite(Number(v)) ? Number(v) : fallback;

const nonNegative = (v) => Math.max(0, finiteNumber(v));

export function calc(input = {}) {
  const revenue = nonNegative(input.revenue);
  const gm = clamp(finiteNumber(input.gm), 0, 1);
  const cashFC = nonNegative(input.cashFC);
  const dep = nonNegative(input.dep);
  const taxRate = clamp(finiteNumber(input.taxRate), 0, 1);
  const wacc = Math.max(0, finiteNumber(input.wacc));
  const arDays = nonNegative(input.arDays);
  const apDays = nonNegative(input.apDays);
  const invDays = nonNegative(input.invDays);
  const assetTurnover = Math.max(MIN_CAPITAL, finiteNumber(input.assetTurnover, 1));

  const cogs = revenue * (1 - gm);
  const gp = revenue * gm;
  const fc = cashFC + dep;
  const ebit = gp - fc;
  const ebitM = revenue > 0 ? ebit / revenue : 0;

  const tax = ebit > 0 ? ebit * taxRate : 0;
  const nopat = ebit - tax;

  // No financing structure is modeled, so accounting profit equals operating
  // profit after tax. WACC is used only for economic profit.
  const intExp = 0;
  const ebt = ebit;
  const netInc = ebit > 0 ? ebit * (1 - taxRate) : ebit;

  const fixedOperatingAssets = revenue / assetTurnover;

  const ar = (revenue / 365) * arDays;
  const ap = (cogs / 365) * apDays;
  const inv = (cogs / 365) * invDays;
  const nwc = ar + inv - ap;
  const changeNwc = nwc;

  const ic = fixedOperatingAssets + nwc;
  const capitalForReturns = Math.max(ic, MIN_CAPITAL);
  const roic = clamp(nopat / capitalForReturns, -MAX_ROIC, MAX_ROIC);
  const capitalChargeBase = Math.max(ic, 0);
  const ep = nopat - wacc * capitalChargeBase;
  const spread = roic - wacc;
  const ccc = arDays + invDays - apDays;

  const floatAdv = Math.max(0, -nwc);
  const cashTrap = Math.max(0, nwc);
  const floatInc = 0;
  const capex = dep;
  const fcf = nopat + dep - capex - changeNwc + floatInc;

  const breakeven = fc / Math.max(gm, MIN_CAPITAL);

  const hMargin = Math.round(clamp(ebitM / 0.3, 0, 1) * 25);
  const hWC = Math.round(clamp((60 - ccc) / 90, 0, 1) * 25);
  const hValue = Math.round(clamp((spread + 0.05) / 0.25, 0, 1) * 25);
  const hCash = Math.round(
    ((fcf > 0 ? 0.6 : 0) + (floatAdv > 0 ? 0.4 : 0)) * 25
  );
  const health = hMargin + hWC + hValue + hCash;

  return {
    cogs,
    gp,
    fc,
    ebit,
    ebitM,
    tax,
    nopat,
    fixedOperatingAssets,
    capex,
    changeNwc,
    ic,
    intExp,
    ebt,
    netInc,
    ar,
    ap,
    inv,
    nwc,
    roic,
    ep,
    spread,
    ccc,
    floatAdv,
    cashTrap,
    floatInc,
    fcf,
    breakeven,
    health,
    hMargin,
    hWC,
    hValue,
    hCash,
  };
}
