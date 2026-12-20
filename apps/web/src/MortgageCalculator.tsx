import { useState } from 'react';
import { BUY_RENT_RULES, FIELD_RULES, monthlyMortgagePayment, mortgagePlan, type InvestmentParams } from '@immobil/core';
import { currency, translator, type Language } from '@immobil/i18n';

type MortgageInputs = Pick<InvestmentParams, 'debito_residuo_mutuo' | 'anni_restanti_mutuo' | 'rata_mutuo_mensile'>;

export function MortgageCalculator({ params, language, onApply }: {
  params: MortgageInputs; language: Language; onApply: (inputs: MortgageInputs) => void;
}) {
  const t = translator(language);
  const plan = mortgagePlan(params.debito_residuo_mutuo, params.rata_mutuo_mensile, params.anni_restanti_mutuo);
  const [principal, setPrincipal] = useState(params.debito_residuo_mutuo > 0 ? params.debito_residuo_mutuo : NaN);
  const [years, setYears] = useState(params.anni_restanti_mutuo > 0 ? params.anni_restanti_mutuo : NaN);
  const [rate, setRate] = useState(plan ? Number((plan.monthlyRate * 1200).toFixed(8)) : NaN);
  const maxPrincipal = FIELD_RULES.debito_residuo_mutuo.max;
  const maxYears = FIELD_RULES.anni_restanti_mutuo.max;
  const maxRate = BUY_RENT_RULES.tasso_mutuo_perc.max;
  const valid = principal >= 0.01 && principal <= maxPrincipal && Number.isInteger(years) && years >= 1 && years <= maxYears && rate >= 0 && rate <= maxRate;
  const payment = valid ? monthlyMortgagePayment(principal, rate / 100, years) : null;
  const total = payment === null ? null : payment * years * 12;
  const field = (label: string, value: number, min: number, max: number, update: (value: number) => void, integer = false) => {
    const invalid = !Number.isNaN(value) && (value < min || value > max || (integer && !Number.isInteger(value)));
    return <label className={`field ${invalid ? 'invalid-field' : ''}`}>
      <span>{t(label)}</span>
      <input type="number" inputMode={integer ? 'numeric' : 'decimal'} min={min} max={max} step={integer ? 1 : 'any'}
        value={Number.isFinite(value) ? value : ''} aria-invalid={invalid} onChange={event => update(event.target.value === '' ? NaN : Number(event.target.value))} />
      {invalid && <small className="field-error">{integer && !Number.isInteger(value) ? t('integer') : `${t('range')}: ${min}–${max}`}</small>}
    </label>;
  };
  return <section className="mortgage-calculator" aria-label={t('mortgage_calculator')}>
    <h3>{t('mortgage_calculator')}</h3>
    <p className="small muted">{t('mortgage_calculator_help')}</p>
    <div className="mortgage-calculator-fields">
      {field('mortgage_calculator_amount', principal, 0.01, maxPrincipal, setPrincipal)}
      {field('mortgage_calculator_years', years, 1, maxYears, setYears, true)}
      {field('mortgage_calculator_rate', rate, 0, maxRate, setRate)}
    </div>
    <div className="mortgage-quote" role="status">
      <div className="stat primary-stat"><span>{t('br_monthly_payment')}</span><strong>{payment === null ? '—' : currency(payment, language)}</strong></div>
      {total !== null && <div className="mortgage-totals">
        <div className="stat"><span>{t('mortgage_calculator_interest')}</span><strong>{currency(Math.max(0, total - principal), language)}</strong></div>
        <div className="stat"><span>{t('mortgage_calculator_total')}</span><strong>{currency(total, language)}</strong></div>
      </div>}
    </div>
    <button className="button secondary" type="button" disabled={payment === null} onClick={() => {
      if (payment !== null) onApply({ debito_residuo_mutuo: principal, anni_restanti_mutuo: years, rata_mutuo_mensile: payment });
    }}>{t('mortgage_calculator_apply')}</button>
  </section>;
}
