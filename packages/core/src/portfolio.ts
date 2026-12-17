import { calculateIrr, externalContributions } from './cashflow';

/** Ipotesi di un portafoglio teorico azioni/obbligazioni, in percentuale. */
export interface PortfolioAssumptions {
  /** Rendimento nominale annuo della quota azionaria. */
  equityReturn: number;
  /** Rendimento nominale annuo della quota obbligazionaria. */
  bondReturn: number;
  /** Peso delle azioni. Il resto è obbligazioni. */
  equityShare: number;
  /** Imposta sulla plusvalenza realizzata alla fine. Una perdita non genera credito. */
  gainTax: number;
}

/** 60/40, 7% azioni e 3% obbligazioni, imposta del 26% sulla plusvalenza finale. */
export const DEFAULT_PORTFOLIO: PortfolioAssumptions = {
  equityReturn: 7, bondReturn: 3, equityShare: 60, gainTax: 26,
};

export const PORTFOLIO_RULES: Record<keyof PortfolioAssumptions, { min: number; max: number }> = {
  equityReturn: { min: -20, max: 50 }, bondReturn: { min: -20, max: 50 },
  equityShare: { min: 0, max: 100 }, gainTax: { min: 0, max: 100 },
};

export interface PortfolioComparison {
  capital: number;
  /** Versamenti successivi al capitale iniziale, uguali per immobile e portafoglio. */
  contributions: number;
  years: number;
  /** Rendimento nominale annuo del mix, in decimale. */
  grossRate: number;
  /** Valore del portafoglio prima dell'imposta. */
  gross: number;
  tax: number;
  /** Valore del portafoglio dopo l'imposta sulla plusvalenza. */
  net: number;
  /** Rendimento annuo netto dell'imposta, in decimale: TIR di capitale, versamenti e valore finale. */
  netRate: number | null;
  /** Ricavo di vendita e saldi accantonati senza reinvestimento, dopo i versamenti che coprono i saldi negativi. */
  property: number;
  propertyReal: number;
  portfolioReal: number;
  /** Patrimonio immobile meno portafoglio netto. Positivo: a scadenza l'immobile vale di più. */
  gap: number;
  gapReal: number;
  /** Valore a scadenza di flussi immobiliari e versamenti, reinvestiti ogni anno al rendimento lordo del portafoglio. */
  propertyReinvested: number;
  /** propertyReinvested meno il portafoglio lordo. Stesso segno del VAN al rendimento del portafoglio. */
  reinvestedGap: number;
}

function allowed(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Confronta i flussi dell'immobile con un portafoglio che riceve lo stesso denaro: capitale iniziale e,
 * a fine anno, gli stessi versamenti che l'immobile richiede quando i canoni non coprono le spese.
 * Il primo flusso è il capitale proprio, negativo. I versamenti, dall'anno 1, si ricavano dai flussi se non indicati:
 * l'ultimo flusso comprende la vendita, quindi conviene passare quelli calcolati sui soli saldi annui. Il rendimento del mix è costante:
 * quota azionaria per il rendimento azioni, il resto per le obbligazioni.
 * Nessun costo, bollo o ribilanciamento. L'imposta si applica solo alla plusvalenza finale.
 */
export function comparePortfolio(
  cashFlows: readonly number[],
  inflationPercent: number,
  assumptions: PortfolioAssumptions,
  contributions: readonly number[] = externalContributions(cashFlows.slice(1)),
): PortfolioComparison | null {
  const years = cashFlows.length - 1;
  const capital = -cashFlows[0];
  const rules = PORTFOLIO_RULES;
  if (years < 1 || !(capital > 0) || !cashFlows.every(Number.isFinite)
    || contributions.length !== years || !contributions.every(v => Number.isFinite(v) && v >= 0)) return null;
  if (!allowed(assumptions.equityReturn, rules.equityReturn.min, rules.equityReturn.max)
    || !allowed(assumptions.bondReturn, rules.bondReturn.min, rules.bondReturn.max)
    || !allowed(assumptions.equityShare, rules.equityShare.min, rules.equityShare.max)
    || !allowed(assumptions.gainTax, rules.gainTax.min, rules.gainTax.max)
    || !Number.isFinite(inflationPercent) || inflationPercent < 0) return null;
  const grossRate = (assumptions.equityShare * assumptions.equityReturn
    + (100 - assumptions.equityShare) * assumptions.bondReturn) / 10000;
  if (grossRate <= -1) return null;
  const contributed = contributions.reduce((sum, value) => sum + value, 0);
  const futureValue = (values: readonly number[]) => values.reduce((sum, value, index) => sum + value * (1 + grossRate) ** (years - index - 1), 0);
  const gross = capital * (1 + grossRate) ** years + futureValue(contributions);
  const tax = Math.max(0, gross - capital - contributed) * assumptions.gainTax / 100;
  const net = gross - tax;
  const covered = contributions.map((value, index) => cashFlows[index + 1] + value);
  const property = covered.reduce((sum, value) => sum + value, 0);
  const propertyReinvested = futureValue(covered);
  const portfolioFlows = [-capital, ...contributions.map((value, index) => (index === years - 1 ? net : 0) - value)];
  const deflator = (1 + inflationPercent / 100) ** years;
  return {
    capital, contributions: contributed, years, grossRate, gross, tax, net, netRate: calculateIrr(portfolioFlows).value,
    property, propertyReal: property / deflator, portfolioReal: net / deflator,
    gap: property - net, gapReal: (property - net) / deflator,
    propertyReinvested, reinvestedGap: propertyReinvested - gross,
  };
}
