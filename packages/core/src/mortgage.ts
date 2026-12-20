/** Rata mensile costante a tasso fisso (tasso annuo nominale in forma decimale). */
export function monthlyMortgagePayment(principal: number, annualRate: number, years: number): number {
  if (principal === 0) return 0;
  const rate = annualRate / 12, months = years * 12;
  return rate === 0 ? principal / months : principal * (rate / -Math.expm1(-months * Math.log1p(rate)));
}
