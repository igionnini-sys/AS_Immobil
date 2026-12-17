import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { BUY_RENT_RULES, buyRentFieldApplies, GERMAN_TRANSFER_TAX_2026, ITALY_RENOVATION_YEARS, italyRenovationRate, type BuyRentBooleanField, type BuyRentCountry, type BuyRentIssue, type BuyRentNumericField, type BuyRentParams, type BuyRentResult, type BuyRentYear } from '@immobil/core';
import { currency, percentage, translations, translator, type Language } from '@immobil/i18n';

type BuyRentField = BuyRentNumericField | BuyRentBooleanField | 'tipo_reddito';
/** Gruppi della sezione: sono anche i passi della procedura guidata. I campi di un solo Paese sono filtrati. */
export const BUY_RENT_GROUPS: { id: 'br_purchase' | 'br_mortgage' | 'br_owner' | 'br_rent' | 'br_invest'; fields: BuyRentField[] }[] = [
  { id: 'br_purchase', fields: ['prezzo_acquisto', 'imposta_trasferimento_perc', 'rendita_catastale', 'abitazione_principale', 'prima_casa', 'venditore_impresa', 'prezzo_valore',
    'notaio_acquisto', 'agenzia_acquisto_perc', 'ristrutturazione', 'detrazione_lavori_auto', 'anno_lavori', 'detrazione_ristrutturazione_perc'] },
  { id: 'br_mortgage', fields: ['quota_finanziata_perc', 'tasso_mutuo_perc', 'durata_mutuo_anni', 'notaio_mutuo', 'perizia_istruttoria', 'polizza_incendio'] },
  { id: 'br_owner', fields: ['spese_condominiali', 'manutenzione_perc', 'assicurazione_rc', 'imu_permille', 'rivalutazione_perc', 'costi_vendita_perc'] },
  { id: 'br_rent', fields: ['canone_mensile', 'crescita_canone_perc', 'cedolare_locatore', 'condominio_inquilino', 'mensilita_cauzione',
    'mensilita_agenzia_affitto', 'anni_cambio_casa', 'costo_trasloco', 'detrazione_affitto', 'anni_detrazione_affitto'] },
  { id: 'br_invest', fields: ['risparmio_annuo', 'limita_detrazioni', 'reddito_imponibile', 'tipo_reddito', 'figli_a_carico', 'rendimento_etf_perc', 'tassazione_etf_perc', 'teilfreistellung_perc', 'basiszins_perc', 'sparerpauschbetrag', 'inflazione_perc', 'anni'] },
];
const MORTGAGE_DETAILS: BuyRentField[] = ['tasso_mutuo_perc', 'durata_mutuo_anni', 'notaio_mutuo', 'perizia_istruttoria', 'polizza_incendio'];
const INCOME_DETAILS: BuyRentField[] = ['reddito_imponibile', 'tipo_reddito', 'figli_a_carico'];
const isBoolean = (field: BuyRentField): field is BuyRentBooleanField => field !== 'tipo_reddito' && !(field in BUY_RENT_RULES);
const INCOME_TYPES: BuyRentParams['tipo_reddito'][] = ['employee', 'pension', 'self_employed', 'none'];
/** Testo del Paese (br_de_…) se esiste, altrimenti quello comune (br_…); null se manca anche quello. */
function countryText(language: Language, country: BuyRentCountry, key: string): string | null {
  const dictionary: Record<string, string> = translations[language];
  return (country === 'germany' ? dictionary[`br_de_${key}`] : undefined) ?? dictionary[`br_${key}`] ?? null;
}
export const buyRentLabel = (language: Language, country: BuyRentCountry, field: BuyRentField) => countryText(language, country, field) ?? field;

/** Campi rilevanti con Paese e scelte correnti: quelli nascosti conservano il valore ma non incidono sul calcolo. */
export function visibleBuyRentFields(fields: BuyRentField[], p: BuyRentParams): BuyRentField[] {
  const italy = p.country === 'italy';
  return fields.filter(f => buyRentFieldApplies(f, p.country) && !(f === 'detrazione_ristrutturazione_perc' && italy && p.detrazione_lavori_auto)
    && !(INCOME_DETAILS.includes(f) && !p.limita_detrazioni) && !(f === 'figli_a_carico' && !(p.reddito_imponibile > 75000)) && !(f === 'prezzo_valore' && p.venditore_impresa)
    && !(f === 'imu_permille' && p.abitazione_principale) && !(MORTGAGE_DETAILS.includes(f) && p.quota_finanziata_perc === 0));
}

/** Scelta del Land: imposta l'aliquota della Grunderwerbsteuer, che resta modificabile. */
function LandSelect({ params, language, onChange }: { params: BuyRentParams; language: Language; onChange: (params: BuyRentParams) => void }) {
  const t = translator(language), [land, setLand] = useState('');
  const selected = GERMAN_TRANSFER_TAX_2026[land] === params.imposta_trasferimento_perc ? land : '';
  return <label className="field"><span>{t('br_land')}</span><select name="land" value={selected} onChange={e => {
    setLand(e.target.value);
    if (e.target.value) onChange({ ...params, imposta_trasferimento_perc: GERMAN_TRANSFER_TAX_2026[e.target.value] });
  }}><option value="">{t('br_land_manual')}</option>{Object.entries(GERMAN_TRANSFER_TAX_2026).map(([name, rate]) =>
    <option key={name} value={name}>{name} · {percentage(rate, language)}</option>)}</select></label>;
}

export function BuyRentFields({ fields, params, issues, language, onChange }: {
  fields: BuyRentField[]; params: BuyRentParams; issues: BuyRentIssue[]; language: Language; onChange: (params: BuyRentParams) => void;
}) {
  const t = translator(language);
  const visible = visibleBuyRentFields(fields, params);
  return <div className="fields">{visible.map(field => {
    const issue = issues.find(i => i.field === field), help = countryText(language, params.country, `${field}_help`);
    const label = buyRentLabel(language, params.country, field);
    if (isBoolean(field)) return <label className="tax-check br-check" key={field}><input type="checkbox" name={field} checked={params[field]}
      onChange={e => onChange({ ...params, [field]: e.target.checked })} /><span>{label}</span></label>;
    if (field === 'tipo_reddito') return <label className="field" key={field}><span>{label}</span><select name={field} value={params.tipo_reddito}
      onChange={e => onChange({ ...params, tipo_reddito: e.target.value as BuyRentParams['tipo_reddito'] })}>
      {INCOME_TYPES.map(key => <option key={key} value={key}>{t(`incomeType_${key}`)}</option>)}</select></label>;
    if (field === 'anno_lavori') return <label className="field" key={field}><span>{label}</span><select name={field} value={params.anno_lavori}
      onChange={e => onChange({ ...params, anno_lavori: Number(e.target.value) })}>
      {ITALY_RENOVATION_YEARS.map(year => <option key={year} value={year}>{year} · {percentage(italyRenovationRate(year, params.abitazione_principale), language)}</option>)}
    </select>{help && <small>{help}</small>}</label>;
    const rule = BUY_RENT_RULES[field], value = params[field];
    const message = issue && (issue.code === 'integer' ? t('integer') : issue.code === 'required' ? t('fiscalRequired') : `${t('range')}: ${rule.min}–${rule.max}`);
    const input = <label className={`field ${issue ? 'invalid-field' : ''}`} key={field}>
      <span>{label}</span>
      <input name={field} type="number" inputMode={rule.integer ? 'numeric' : 'decimal'} required min={rule.min} max={rule.max} step={rule.integer ? 1 : 'any'}
        value={Number.isFinite(value) ? value : ''} aria-invalid={!!issue} aria-describedby={issue || help ? `${field}-help` : undefined}
        onChange={e => onChange({ ...params, [field]: e.target.value === '' ? NaN : Number(e.target.value) })} />
      {issue ? <small id={`${field}-help`} className="field-error">{message}</small> : help ? <small id={`${field}-help`}>{help}</small> : null}
    </label>;
    return field === 'imposta_trasferimento_perc' ? [<LandSelect key="land" params={params} language={language} onChange={onChange} />, input] : input;
  })}</div>;
}

const PERCENT = (f: BuyRentField) => f.endsWith('_perc');
const PLAIN: BuyRentField[] = ['anno_lavori', 'figli_a_carico'];
const YEARS: BuyRentField[] = ['durata_mutuo_anni', 'anni_detrazione_affitto', 'anni_cambio_casa', 'anni'];
/** Righe del riepilogo della procedura guidata. */
export function buyRentSummaryRows(fields: BuyRentField[], p: BuyRentParams, language: Language): [string, string][] {
  const t = translator(language);
  return visibleBuyRentFields(fields, p).map(f => {
    const v = p[f];
    const text = typeof v === 'string' ? t(`incomeType_${v}`) : PLAIN.includes(f) ? String(v) : typeof v === 'boolean' ? t(v ? 'br_yes' : 'br_no') : PERCENT(f) ? percentage(v, language)
      : f === 'imu_permille' ? `${v}‰` : YEARS.includes(f) ? `${v} ${t('years')}` : f.startsWith('mensilita_') ? String(v) : currency(v, language);
    return [buyRentLabel(language, p.country, f), text];
  });
}

const OWNER = '#1f7a4d', TENANT = '#6a4fc4';
/** Importi del confronto arrotondati all'euro: su orizzonti lunghi i centesimi non sono significativi. */
const euros = (value: number, language: Language) => new Intl.NumberFormat(language === 'it' ? 'it-IT' : 'en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
/** Due linee: patrimonio di chi compra e di chi affitta. Mirino e tooltip al passaggio, etichette dirette a fine linea. */
function WealthChart({ years, language }: { years: BuyRentYear[]; language: Language }) {
  const t = translator(language), [hover, setHover] = useState<number | null>(null);
  // L'SVG usa la larghezza reale del contenitore: testi e linee restano in pixel veri anche su smartphone.
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(640);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width > 0) setWidth(Math.max(280, Math.round(entry.contentRect.width))); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const narrow = width < 480, W = width, H = narrow ? 220 : 260, left = narrow ? 48 : 64, right = narrow ? 56 : 112, top = 16, bottom = 32;
  const values = years.flatMap(y => [y.ownerWealth, y.tenantWealth]);
  const rawMin = Math.min(0, ...values), rawMax = Math.max(...values, 1);
  const step = 10 ** Math.floor(Math.log10((rawMax - rawMin) / 4 || 1)), unit = [1, 2, 2.5, 5, 10].map(m => m * step).find(s => (rawMax - rawMin) / s <= 5) ?? step * 10;
  const min = Math.floor(rawMin / unit) * unit, max = Math.ceil(rawMax / unit) * unit;
  const ticks = Array.from({ length: Math.round((max - min) / unit) + 1 }, (_, i) => min + i * unit);
  const x = (i: number) => left + (years.length === 1 ? (W - left - right) / 2 : i * (W - left - right) / (years.length - 1));
  const y = (v: number) => top + (max - v) / (max - min || 1) * (H - top - bottom);
  const compact = new Intl.NumberFormat(language === 'it' ? 'it-IT' : 'en-GB', { notation: 'compact', maximumFractionDigits: 1, style: 'currency', currency: 'EUR' });
  const path = (key: 'ownerWealth' | 'tenantWealth') => years.map((row, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(row[key]).toFixed(1)}`).join('');
  const labelEvery = Math.max(1, Math.ceil(years.length / (narrow ? 5 : 8)));
  const move = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect(), px = (event.clientX - box.left) / box.width * W;
    const i = Math.round((px - left) / ((W - left - right) / Math.max(1, years.length - 1)));
    setHover(Math.min(years.length - 1, Math.max(0, i)));
  };
  const last = years[years.length - 1], ownerEnd = y(last.ownerWealth), tenantEnd = y(last.tenantWealth);
  // Etichette finali distanziate di almeno 14px per non sovrapporsi.
  const gap = 14, [ownerLabel, tenantLabel] = Math.abs(ownerEnd - tenantEnd) >= gap ? [ownerEnd, tenantEnd]
    : ownerEnd <= tenantEnd ? [(ownerEnd + tenantEnd - gap) / 2, (ownerEnd + tenantEnd + gap) / 2] : [(ownerEnd + tenantEnd + gap) / 2, (ownerEnd + tenantEnd - gap) / 2];
  const row = hover === null ? null : years[hover];
  return <div className="br-chart">
    <div className="br-legend"><span><i style={{ background: OWNER }} />{t('br_owner_wealth')}</span><span><i style={{ background: TENANT }} />{t('br_tenant_wealth')}</span></div>
    <div className="br-plot" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('br_chart_label')} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ticks.map(v => <g key={v}><line x1={left} x2={W - right} y1={y(v)} y2={y(v)} className={v === 0 ? 'br-zero' : 'br-grid'} />
          <text x={left - 8} y={y(v) + 4} textAnchor="end" className="br-axis">{compact.format(v)}</text></g>)}
        {years.map((r, i) => (i % labelEvery === labelEvery - 1 || years.length === 1) && <text key={r.year} x={x(i)} y={H - 10} textAnchor="middle" className="br-axis">{r.year}</text>)}
        <path d={path('tenantWealth')} stroke={TENANT} className="br-line" />
        <path d={path('ownerWealth')} stroke={OWNER} className="br-line" />
        <text x={W - right + 8} y={ownerLabel + 4} className="br-end">{t('br_owner_short')}</text>
        <text x={W - right + 8} y={tenantLabel + 4} className="br-end">{t('br_tenant_short')}</text>
        {row && hover !== null && <g>
          <line x1={x(hover)} x2={x(hover)} y1={top} y2={H - bottom} className="br-cross" />
          <circle cx={x(hover)} cy={y(row.tenantWealth)} r={4.5} fill={TENANT} className="br-dot" />
          <circle cx={x(hover)} cy={y(row.ownerWealth)} r={4.5} fill={OWNER} className="br-dot" />
        </g>}
      </svg>
      {row && hover !== null && <div className="br-tooltip" style={{ left: `${x(hover) / W * 100}%` }} role="status">
        <strong>{t('year')} {row.year}</strong>
        <span><i style={{ background: OWNER }} />{t('br_owner_short')}<b>{euros(row.ownerWealth, language)}</b></span>
        <span><i style={{ background: TENANT }} />{t('br_tenant_short')}<b>{euros(row.tenantWealth, language)}</b></span>
        <span>{t('br_col_advantage')}<b>{euros(row.advantage, language)}</b></span>
      </div>}
    </div>
  </div>;
}

export function BuyRentResults({ result, params, language }: { result: BuyRentResult; params: BuyRentParams; language: Language }) {
  const t = translator(language), money = (v: number) => euros(v, language);
  const f = result.final, buyWins = f.advantage >= 0;
  const stat = (label: string, value: string, primary = false) => <div className={`stat ${primary ? 'primary-stat' : ''}`} key={label}><span>{t(label)}</span><strong>{value}</strong></div>;
  const u = result.upfront;
  const columns: [string, (y: BuyRentYear) => number][] = [
    ['property', y => y.propertyValue], ['br_col_owner_outflow', y => y.ownerOutflow], ['br_col_interest_deduction', y => y.interestDeduction + y.renovationDeduction],
    ...(result.years.some(y => y.lostDeductions > 0) ? [['br_col_lost_deductions', (y: BuyRentYear) => y.lostDeductions] as [string, (y: BuyRentYear) => number]] : []),
    ['br_col_debt', y => y.debt], ['br_col_owner_invested', y => y.ownerInvested], ['br_col_rent', y => y.rent], ['br_col_tenant_outflow', y => y.tenantOutflow],
    ['br_col_tenant_invested', y => y.tenantInvested], ['br_owner_wealth', y => y.ownerWealth], ['br_tenant_wealth', y => y.tenantWealth],
    ['br_col_advantage', y => y.advantage], ['br_col_advantage_real', y => y.advantageReal],
  ];
  return <>
    <div className="result-heading"><div><p className="eyebrow">02 / {params.anni} {t('years').toUpperCase()}</p><h2>{t('br_result_title')}</h2><p className="muted">{t('br_result_intro')}</p></div><span className="model-badge">{t('model')} {result.modelVersion}</span></div>
    <div className="profit-card"><div><p>{t(buyWins ? 'br_buy_wins' : 'br_rent_wins')} · {t('nominal')}</p><strong data-testid="br-advantage">{money(Math.abs(f.advantage))}</strong><span>{t('real')}: {money(Math.abs(f.advantageReal))}</span></div>
      <div className="profit-detail"><span>{t('br_break_even')}</span><strong data-testid="br-break-even">{result.breakEvenYear === null ? t('br_break_even_none') : `${t('year')} ${result.breakEvenYear}`}</strong><span>{t('br_break_even_help')}</span></div></div>
    <div className="metrics br-metrics">{stat('br_owner_wealth', money(f.ownerWealth), buyWins)}{stat('br_tenant_wealth', money(f.tenantWealth), !buyWins)}
      {stat('br_owner_initial', money(result.ownerInitial))}{stat('br_monthly_payment', money(result.monthlyPayment))}</div>
    {result.warnings.map(w => <p className="notice" key={w}>{t(w)}</p>)}
    <section className="result-card"><h3>{t('br_chart_title')}</h3><WealthChart years={result.years} language={language} /></section>
    <section className="result-card"><h3>{t('br_upfront')}</h3><div className="stat-grid">
      {result.country === 'italy' ? <>
        {stat('br_registration', money(u.registration))}{u.vat > 0 && stat('br_vat', money(u.vat))}{stat('br_mortgage_cadastral', money(u.mortgageAndCadastral))}
        {u.stampAndMortgageFee > 0 && stat('br_stamp_fee', money(u.stampAndMortgageFee))}{result.loan > 0 && stat('br_mortgage_substitute', money(u.mortgageSubstituteTax))}
        {stat('br_taxes_total', money(u.taxes))}
      </> : <>{stat('br_transfer_tax', money(u.transferTax))}{stat('br_de_notary_cost', money(u.notary))}</>}
      {stat('br_agency', money(u.agency))}{result.loan > 0 && stat(result.country === 'italy' ? 'br_mortgage_costs' : 'br_de_land_charge_cost', money(u.mortgageCosts))}
      {stat('br_accessory_total', money(u.accessory))}{stat('br_accessory_percent', percentage(u.accessoryPercent, language))}
      {result.loan > 0 && stat('br_loan', money(result.loan))}{stat('br_tenant_deposit', money(result.tenantDeposit))}{stat('br_tenant_initial', money(result.tenantInitialInvestment))}
    </div></section>
    <details className="result-card annual-table"><summary>{t('br_annual_title')}</summary><div className="table-scroll" tabIndex={0}><table>
      <thead><tr><th>{t('year')}</th>{columns.map(([key]) => <th key={key}>{t(key)}</th>)}</tr></thead>
      <tbody>{result.years.map(y => <tr key={y.year}><td>{y.year}</td>{columns.map(([key, value]) => <td key={key}>{money(value(y))}</td>)}</tr>)}</tbody>
    </table></div></details>
  </>;
}
