/** Rata mensile costante a tasso fisso (tasso annuo nominale in forma decimale). */
export function monthlyMortgagePayment(principal: number, annualRate: number, years: number): number {
  if (principal === 0) return 0;
  const rate = annualRate / 12, months = years * 12;
  return rate === 0 ? principal / months : principal * (rate / -Math.expm1(-months * Math.log1p(rate)));
}

/** Mutuo a rata mensile costante: il tasso è ricavato da debito, rata e mesi residui. */
export interface MortgagePlan { debt: number; monthlyPayment: number; months: number; monthlyRate: number }
export function mortgagePlan(debt: number, monthlyPayment: number, years: number): MortgagePlan | null {
  const months = Math.round(years * 12);
  if (!(debt > 0) || !(monthlyPayment > 0) || !(months > 0)) return null;
  const presentValue = (rate: number) => rate === 0 ? monthlyPayment * months : monthlyPayment * (-Math.expm1(-months * Math.log1p(rate)) / rate);
  // Le rate devono almeno rimborsare il capitale; oltre il 100% mensile il dato è certamente errato.
  if (presentValue(0) < debt * (1 - 1e-12) || presentValue(1) > debt) return null;
  let lo = 0, hi = 1;
  if (presentValue(0) > debt * (1 + 1e-12)) for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (presentValue(mid) > debt) lo = mid; else hi = mid;
  } else hi = 0;
  return { debt, monthlyPayment, months, monthlyRate: (lo + hi) / 2 };
}

/** Debito dopo k mesi: valore attuale delle rate ancora da pagare.
 * Evita la sottrazione di due importi esponenzialmente grandi nei mutui lunghi. */
export function mortgageBalance(plan: MortgagePlan, afterMonths: number): number {
  const k = Math.min(Math.max(0, afterMonths), plan.months);
  if (k === 0) return plan.debt;
  if (k === plan.months) return 0;
  const remaining = plan.months - k, r = plan.monthlyRate;
  if (r === 0) return Math.max(0, plan.debt - plan.monthlyPayment * k);
  return plan.monthlyPayment * (-Math.expm1(-remaining * Math.log1p(r)) / r);
}
