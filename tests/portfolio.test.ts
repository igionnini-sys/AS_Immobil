import { describe, expect, it } from 'vitest';
import { calculateInvestment, comparePortfolio, DEFAULT_PARAMS, DEFAULT_PORTFOLIO } from '@immobil/core';

describe('Portafoglio teorico di pari capitale', () => {
  it('capitalizza il mix e tassa solo la plusvalenza finale', () => {
    // 60% × 10% + 40% × 0% = 6% per due anni su 100.
    const comparison = comparePortfolio([-100, 0, 100], 0, { ...DEFAULT_PORTFOLIO, equityReturn: 10, bondReturn: 0 });
    expect(comparison!.grossRate).toBeCloseTo(0.06, 12);
    expect(comparison!.gross).toBeCloseTo(112.36, 10);
    expect(comparison!.tax).toBeCloseTo(12.36 * 0.26, 10);
    expect(comparison!.net).toBeCloseTo(112.36 - 12.36 * 0.26, 10);
    expect(comparison!.property).toBe(100);
    expect(comparison!.gap).toBeCloseTo(100 - comparison!.net, 10);
  });

  it('non riconosce un credito d’imposta se il portafoglio perde', () => {
    const comparison = comparePortfolio([-100, 100], 0, { ...DEFAULT_PORTFOLIO, equityShare: 100, equityReturn: -10, gainTax: 26 });
    expect(comparison!.gross).toBeCloseTo(90, 10);
    expect(comparison!.tax).toBe(0);
    expect(comparison!.net).toBeCloseTo(90, 10);
  });

  it('il vantaggio con reinvestimento coincide col valore futuro del VAN', () => {
    const flows = [-100, 40, 90];
    const comparison = comparePortfolio(flows, 2, { equityReturn: 5, bondReturn: 5, equityShare: 60, gainTax: 0 })!;
    const rate = 0.05;
    const reinvested = 40 * (1 + rate) + 90;
    expect(comparison.grossRate).toBeCloseTo(rate, 12);
    expect(comparison.propertyReinvested).toBeCloseTo(reinvested, 10);
    expect(comparison.reinvestedGap).toBeCloseTo(reinvested - 100 * (1 + rate) ** 2, 8);
    expect(comparison.propertyReal).toBeCloseTo(130 / 1.02 ** 2, 10);
    expect(comparison.contributions).toBe(0);
    expect(comparison.netRate).toBeCloseTo(rate, 9);
  });

  it('aggiunge al portafoglio i versamenti richiesti dall’immobile', () => {
    const c = comparePortfolio([-100, -5, 120], 0, { equityReturn: 10, bondReturn: 10, equityShare: 60, gainTax: 20 })!;
    expect(c.contributions).toBe(5);
    expect(c.gross).toBeCloseTo(121 + 5.5, 10);
    expect(c.tax).toBeCloseTo((126.5 - 105) * 0.2, 10);
    expect(c.property).toBe(120);
    expect(c.reinvestedGap).toBeCloseTo(-5 * 1.1 + 120 - 121, 10);
  });

  it('rifiuta ipotesi fuori intervallo', () => {
    expect(comparePortfolio([-100, 110], 0, DEFAULT_PORTFOLIO, [-1])).toBeNull();
    expect(comparePortfolio([-100, 110], 0, { ...DEFAULT_PORTFOLIO, equityShare: 101 })).toBeNull();
    expect(comparePortfolio([-100, 110], 0, { ...DEFAULT_PORTFOLIO, equityReturn: NaN })).toBeNull();
    expect(comparePortfolio([0, 10], 0, DEFAULT_PORTFOLIO)).toBeNull();
  });

  it('usa gli stessi flussi dell’investimento immobiliare', () => {
    const result = calculateInvestment(DEFAULT_PARAMS);
    const comparison = comparePortfolio(result.cash_flows_nominal, DEFAULT_PARAMS.inflazione_perc, DEFAULT_PORTFOLIO)!;
    expect(comparison.capital).toBeCloseTo(result.capitale_proprio, 8);
    expect(comparison.property).toBeCloseTo(result.capitale_proprio + result.rendimento_totale_nominale, 6);
    expect(comparison.net).toBeGreaterThan(comparison.capital);
  });
});
