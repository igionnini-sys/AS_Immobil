import { useState } from 'react';
import { comparePortfolio, DEFAULT_PORTFOLIO, PORTFOLIO_RULES, type PortfolioAssumptions } from '@immobil/core';
import { currency, percentage, translator, type Language } from '@immobil/i18n';

const FIELDS: (keyof PortfolioAssumptions)[] = ['equityShare', 'equityReturn', 'bondReturn', 'gainTax'];

/** Confronto fra il patrimonio immobiliare e un portafoglio teorico che riceve lo stesso denaro. */
export function PortfolioCompare({ flows, contributions, inflation, language }: {
  flows: readonly number[]; contributions: readonly number[]; inflation: number; language: Language;
}) {
  const [assumptions, setAssumptions] = useState<PortfolioAssumptions>({ ...DEFAULT_PORTFOLIO });
  const t = translator(language);
  const money = (value: number) => currency(value, language);
  const pct = (value: number | null) => percentage(value, language);
  const comparison = comparePortfolio(flows, inflation, assumptions, contributions);
  const labels: Record<keyof PortfolioAssumptions, string> = {
    equityShare: 'portfolioEquityShare', equityReturn: 'portfolioEquityReturn',
    bondReturn: 'portfolioBondReturn', gainTax: 'portfolioGainTax',
  };
  return <section className="result-card" aria-label={t('portfolioTitle')}>
    <h3>{t('portfolioTitle')}</h3>
    <p className="portfolio-note">{t('portfolioIntro')}</p>
    <div className="portfolio-fields">
      {FIELDS.map(key => {
        const rule = PORTFOLIO_RULES[key];
        const invalid = !Number.isFinite(assumptions[key]) || assumptions[key] < rule.min || assumptions[key] > rule.max;
        return <label className={`field ${invalid ? 'invalid-field' : ''}`} key={key}>
          <span>{t(labels[key])}</span>
          <input type="number" inputMode="decimal" min={rule.min} max={rule.max} step="any"
            aria-invalid={invalid} value={Number.isFinite(assumptions[key]) ? assumptions[key] : ''}
            onChange={event => {
              const value = event.target.value === '' ? NaN : Number(event.target.value);
              setAssumptions(current => ({ ...current, [key]: value }));
            }} />
        </label>;
      })}
    </div>
    {comparison ? <>
      <div className="stat-grid">
        <div className="stat"><span>{t('portfolioGrossRate')}</span><strong>{pct(comparison.grossRate * 100)}</strong></div>
        <div className="stat"><span>{t('portfolioNetRate')}</span><strong>{pct(comparison.netRate === null ? null : comparison.netRate * 100)}</strong></div>
        <div className="stat"><span>{t('portfolioProperty')}</span><strong>{money(comparison.property)}</strong><span className="portfolio-real">{t('real')}: {money(comparison.propertyReal)}</span></div>
        <div className="stat"><span>{t('portfolioTerminal')}</span><strong data-testid="portfolio-terminal">{money(comparison.net)}</strong><span className="portfolio-real">{t('real')}: {money(comparison.portfolioReal)}</span></div>
        <div className="stat"><span>{t('portfolioTax')}</span><strong>{money(comparison.tax)}</strong></div>
        <div className="stat"><span>{t('portfolioTimingGap')}</span><strong>{money(comparison.reinvestedGap)}</strong></div>
        {comparison.contributions > 0 && <div className="stat"><span>{t('totalContributed')}</span><strong data-testid="portfolio-contributed">{money(comparison.capital + comparison.contributions)}</strong></div>}
      </div>
      <div className={`portfolio-gap ${comparison.gap >= 0 ? 'ahead' : 'behind'}`}>
        <span>{t('portfolioGap')}</span>
        <strong data-testid="portfolio-gap">{money(comparison.gap)}</strong>
      </div>
      {comparison.contributions > 0 && <p className="notice">{t('portfolioExtra')}</p>}
      <p className="portfolio-note">{t('portfolioNote')}</p>
    </> : <p className="notice error">{t('portfolioInvalid')}</p>}
  </section>;
}
