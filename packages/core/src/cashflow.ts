export type IrrStatus = 'ok' | 'same_sign' | 'ambiguous' | 'no_convergence' | 'invalid';
/** positiveOnly: i flussi cambiano segno più volte e si riporta l'unico TIR positivo garantito dal criterio di Norström. */
export interface IrrResult { value: number | null; status: IrrStatus; residual: number | null; positiveOnly?: boolean }
export function npv(rate: number, flows: readonly number[]): number {
  // Horner evita potenze molto grandi vicino al limite inferiore del tasso.
  let result = 0;
  for (let i = flows.length - 1; i >= 0; i--) result = result / (1 + rate) + flows[i];
  return result;
}
/** Criterio di Norström: flussi cumulati che partono negativi e cambiano segno una sola volta implicano un unico TIR positivo. */
function norstromUnique(flows: readonly number[]): boolean {
  let total = 0;
  const signs: number[] = [];
  for (const flow of flows) { total += flow; if (total !== 0) signs.push(Math.sign(total)); }
  if (signs[0] !== -1 || total <= 0) return false;
  let changes = 0;
  for (let i = 1; i < signs.length; i++) if (signs[i] !== signs[i - 1]) changes++;
  return changes === 1;
}
export function calculateIrr(flows: readonly number[]): IrrResult {
  const absent = (status: IrrStatus): IrrResult => ({ value: null, status, residual: null });
  if (flows.length < 2 || !flows.every(Number.isFinite)) return absent('invalid');
  const signs = flows.filter(v => v !== 0).map(Math.sign);
  let changes = 0;
  for (let i = 1; i < signs.length; i++) if (signs[i] !== signs[i - 1]) changes++;
  if (changes === 0) return absent('same_sign');
  // Una sola variazione di segno: NPV ha al massimo una radice per r > -1.
  // Con più variazioni si accetta solo il caso di Norström e si cerca la radice sopra zero.
  const positiveOnly = changes > 1;
  if (positiveOnly && !norstromUnique(flows)) return absent('ambiguous');
  // Cerchiamo anche rendimenti superiori al 1000%, possibili con capitale proprio molto basso.
  // Gli zeri iniziali/finali non modificano le radici, ma possono nascondere il segno del VAN a tassi estremi.
  const first = flows.findIndex(v => v !== 0);
  let last = flows.length - 1;
  while (flows[last] === 0) last--;
  const relevant = flows.slice(first, last + 1);
  const absolute = relevant.map(Math.abs);
  const evaluate = (rate: number) => npv(rate, relevant);
  let lo = positiveOnly ? 0 : -1 + Number.EPSILON / 2, hi = 10;
  let left = evaluate(lo), right = evaluate(hi);
  while (Math.sign(left) === Math.sign(right) && hi < Number.MAX_VALUE / 2 && Math.sign(right) !== Math.sign(relevant[0])) {
    hi = hi * 2 + 1;
    right = evaluate(hi);
  }
  if (left === 0) return { value: lo, status: 'ok', residual: 0, ...(positiveOnly ? { positiveOnly } : {}) };
  if (Number.isNaN(left) || Number.isNaN(right) || Math.sign(left) === Math.sign(right)) return absent('no_convergence');
  for (let i = 0; i < 2048; i++) {
    const mid = lo + (hi - lo) / 2, residual = evaluate(mid);
    const scale = npv(mid, absolute);
    if (Number.isFinite(residual) && Number.isFinite(scale) && Math.abs(residual) <= 1e-10 * scale && hi - lo <= 1e-10 * (1 + mid)) {
      return { value: mid, status: 'ok', residual: npv(mid, flows), ...(positiveOnly ? { positiveOnly } : {}) };
    }
    if (mid === lo || mid === hi) break;
    if (Math.sign(residual) === Math.sign(left)) { lo = mid; left = residual; }
    else { hi = mid; right = residual; }
  }
  return absent('no_convergence');
}

/** Versamenti esterni richiesti ogni anno da una serie di saldi, dal primo anno.
 * I saldi positivi restano accantonati, senza rendimento, e coprono i saldi negativi successivi:
 * si versa denaro nuovo solo quando l'accantonamento non basta. */
export function externalContributions(balances: readonly number[]): number[] {
  let reserve = 0;
  return balances.map(balance => {
    reserve += balance;
    if (reserve >= 0) return 0;
    const paid = -reserve;
    reserve = 0;
    return paid;
  });
}
