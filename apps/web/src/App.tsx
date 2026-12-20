import { useEffect, useRef, useState, type FormEvent } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BUY_RENT_SECTIONS, INVESTMENT_SECTIONS, isBuyRentSection, calculateBuyVsRent, calculateInvestment, DEFAULT_PARAMS, isBuyRent, MODEL_VERSION, modelVersionOf, validateBuyRent, validateParams, validateScenarioInputs, scenarioSection, sectionOf, type AppSection, type BuyRentParams, type BuyRentResult, type FiscalYear, type InvestmentParams, type InvestmentResult, type NumericField, type ScenarioInputs } from '@immobil/core';
import { createScenario, emptyArchive, MAX_BYTES, MAX_SCENARIOS, mergeArchive, parseArchive, serializeArchive, withDraft, type Archive } from '@immobil/storage';
import { currency, percentage, plainText, translator } from '@immobil/i18n';
import { exportFile, pickAndroidFile, repository } from './adapters';
import { BUY_RENT_GROUPS, BuyRentFields, BuyRentResults } from './BuyRent';
import { FiscalControls } from './FiscalControls';
import { MortgageCalculator } from './MortgageCalculator';
import { freshInputs, ParameterField } from './parameters';
import { PortfolioCompare } from './PortfolioCompare';
import { Wizard } from './Wizard';

const fieldHelp: Partial<Record<NumericField, string>> = { costo_acquisto: 'purchase_cost_help', costo_ristrutturazione: 'renovation_cost_help', tassa_catastale_perc: 'property_tax_help', debito_residuo_mutuo: 'mortgage_debt_help', costi_iniziali_mutuo: 'mortgage_upfront_help' };
const groups: { label: string; fields: NumericField[] }[] = [
  { label: 'propertyGroup', fields: ['valore_immobile', 'costo_acquisto', 'costo_ristrutturazione', 'affitto_lordo', 'anni_investimento', 'commissione_iniziale', 'commissione_finale'] },
  { label: 'costsGroup', fields: ['costi_assicurazione_euro', 'costi_gestione_euro', 'manutenzione_straordinaria_perc', 'tassazione_affitti_perc', 'tassa_catastale_perc'] },
  { label: 'mortgageGroup', fields: ['rata_mutuo_mensile', 'anni_restanti_mutuo', 'debito_residuo_mutuo', 'costi_iniziali_mutuo'] },
  { label: 'economyGroup', fields: ['rivalutazione_annua', 'periodo_sfitto_perc', 'inflazione_perc', 'adeguamento_affitto_anni'] },
];

export function App() {
  const [archive, setArchive] = useState<Archive>(emptyArchive);
  const [params, setParams] = useState<InvestmentParams>({ ...DEFAULT_PARAMS });
  const [name, setName] = useState('');
  const [ready, setReady] = useState(false), [loadFailed, setLoadFailed] = useState(false);
  const [saveStatus, setSaveStatus] = useState(''), [notice, setNotice] = useState('');
  const [result, setResult] = useState<{ params: InvestmentParams; values: InvestmentResult } | null>(null);
  // Sezione Comprare o affittare: non nullo quando è la sezione attiva.
  const [buyRent, setBuyRent] = useState<BuyRentParams | null>(null);
  const [buyRentResult, setBuyRentResult] = useState<{ params: BuyRentParams; values: BuyRentResult } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // La procedura guidata compare all'avvio salvo preferenza contraria; la chiave la riavvia da zero.
  const [mode, setMode] = useState<'wizard' | 'expert'>('expert');
  const [wizardRun, setWizardRun] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const inputs: ScenarioInputs = buyRent ?? params;
  const current = useRef({ archive, inputs, ready, loadFailed });
  current.current = { archive, inputs, ready, loadFailed };
  const lang = archive.preferences.language, t = translator(lang);
  const money = (value: number) => currency(value, lang);
  const pct = (value: number | null) => percentage(value, lang);
  const issues = validateParams(params);
  const buyRentIssues = buyRent ? validateBuyRent(buyRent) : [];
  const valid = buyRent ? buyRentIssues.length === 0 : issues.length === 0;
  const section: AppSection = buyRent ? scenarioSection(buyRent) : sectionOf(params);
  const buyArea = isBuyRentSection(section);
  const scenarios = archive.scenarios.filter(s => scenarioSection(s.inputs) === section);
  /** Mostra gli input nella loro sezione; le altre sezioni restano nelle bozze dell'archivio. */
  const showInputs = (next: ScenarioInputs) => { if (isBuyRent(next)) setBuyRent(next); else { setBuyRent(null); setParams(next); } };
  const resultsFor = (next: ScenarioInputs) => {
    if (isBuyRent(next)) { setBuyRentResult({ params: { ...next }, values: calculateBuyVsRent(next) }); setResult(null); }
    else { setResult({ params: { ...next }, values: calculateInvestment(next) }); setBuyRentResult(null); }
  };

  useEffect(() => {
    let cancelled = false;
    void repository.load().then(({ archive: saved, recovered }) => {
      if (cancelled) return;
      setArchive(saved);
      const active = saved.scenarios.find(s => s.id === saved.preferences.activeScenarioId);
      showInputs(saved.draft?.inputs ?? saved.sectionDrafts[saved.preferences.section ?? 'generic']?.inputs ?? active?.inputs ?? freshInputs(saved.preferences.section ?? 'generic'));
      setName(active?.name ?? '');
      if (recovered) setNotice('recovered');
      if (saved.preferences.startWizard !== false) setMode('wizard');
      setReady(true);
    }).catch(() => { if (!cancelled) { setLoadFailed(true); setReady(true); setNotice('loadError'); } });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { document.documentElement.lang = lang; document.title = t('page_title'); }, [lang, t]);
  useEffect(() => { if (ready) window.immobilDesktop?.applicationReady(); }, [ready]);

  useEffect(() => {
    if (!ready || loadFailed || !valid) return;
    let cancelled = false;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      const snapshot = withDraft(archive, { ...inputs });
      void repository.save(snapshot).then(() => { if (!cancelled) setSaveStatus('saved'); })
        .catch(() => { if (!cancelled) setSaveStatus('saveError'); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [archive, params, buyRent, ready, loadFailed, valid]);

  useEffect(() => {
    const persist = async () => {
      const state = current.current;
      if (!state.ready || state.loadFailed || validateScenarioInputs(state.inputs).length) return true;
      try {
        await repository.save(withDraft(state.archive, state.inputs));
        setSaveStatus('saved');
        return true;
      } catch { setSaveStatus('saveError'); return false; }
    };
    const visibility = () => { if (document.visibilityState === 'hidden') void persist(); };
    document.addEventListener('visibilitychange', visibility);
    const removeBeforeClose = window.immobilDesktop?.onBeforeClose(persist);
    let handle: { remove(): Promise<void> } | undefined, cancelled = false;
    if (Capacitor.isNativePlatform()) {
      void NativeApp.addListener('appStateChange', ({ isActive }) => { if (!isActive) void persist(); }).then(h => {
        if (cancelled) void h.remove(); else handle = h;
      });
    }
    return () => { cancelled = true; document.removeEventListener('visibilitychange', visibility); removeBeforeClose?.(); void handle?.remove(); };
  }, []);

  const calculate = (event?: FormEvent) => {
    event?.preventDefault();
    if (!valid) { setNotice('invalid'); return; }
    try { resultsFor(inputs); setNotice(''); }
    catch { setNotice('invalid'); }
  };
  const saveScenario = () => {
    if (!valid || loadFailed) return;
    const active = archive.preferences.activeScenarioId;
    const scenario = archive.scenarios.find(s => s.id === active);
    const next = scenario ? { ...scenario, name: name.trim() || t('defaultName'), inputs: { ...inputs }, updatedAt: new Date().toISOString(), modelVersion: modelVersionOf(inputs) }
      : createScenario(name.trim() || t('defaultName'), inputs);
    setArchive(a => ({ ...a, scenarios: scenario ? a.scenarios.map(s => s.id === next.id ? next : s) : [...a.scenarios, next],
      preferences: { ...a.preferences, activeScenarioId: next.id } }));
    setName(next.name);
  };
  const newScenario = () => {
    showInputs(freshInputs(section)); setResult(null); setBuyRentResult(null); setName(''); setNotice('');
    setArchive(a => ({ ...a, preferences: { ...a.preferences, activeScenarioId: null } }));
  };
  const switchSection = (next: AppSection) => {
    const snapshot = valid ? withDraft(archive, inputs) : archive;
    const draft = snapshot.sectionDrafts[next];
    setArchive({ ...snapshot, draft, preferences: { ...snapshot.preferences, section: next, activeScenarioId: null } });
    showInputs(draft?.inputs ?? freshInputs(next)); setResult(null); setBuyRentResult(null); setName(''); setNotice(''); setDeleteId(null);
  };
  /** Cambiando area si riapre la sezione dell'area con la bozza più recente. */
  const switchArea = (toBuyArea: boolean) => {
    if (toBuyArea === buyArea) return;
    const candidates = toBuyArea ? BUY_RENT_SECTIONS : INVESTMENT_SECTIONS;
    const recent = [...candidates].sort((a, b) => (archive.sectionDrafts[b]?.updatedAt ?? '').localeCompare(archive.sectionDrafts[a]?.updatedAt ?? ''))[0];
    switchSection(archive.sectionDrafts[recent] ? recent : candidates[0]);
  };
  const subSections: readonly AppSection[] = buyArea ? BUY_RENT_SECTIONS : INVESTMENT_SECTIONS;
  const scopeKey: Partial<Record<AppSection, string>> = { italy: 'fiscalScopeItaly', germany: 'fiscalScopeGermany', buy_rent_italy: 'buyRentScopeItaly', buy_rent_germany: 'buyRentScopeGermany' };
  const importText = (text: string) => {
    try {
      const imported = parseArchive(text);
      setArchive(mergeArchive(archive, imported, t('importedDraft'))); setNotice('imported');
    } catch { setNotice('importError'); }
  };
  const handleImport = async () => {
    if (Capacitor.isNativePlatform()) {
      try { const text = await pickAndroidFile(); if (text !== null) importText(text); }
      catch { setNotice('importError'); }
    } else fileInput.current?.click();
  };
  const handleExport = async () => {
    try {
      const data = valid ? withDraft(archive, inputs) : archive;
      await exportFile(serializeArchive(data));
    } catch { setNotice('exportError'); }
  };

  const field = (key: NumericField) => <ParameterField key={key} name={key} params={params} issues={issues} language={lang} help={fieldHelp[key]}
    onChange={value => setParams(p => ({ ...p, [key]: value }))} />;

  const startWizard = () => { setWizardRun(run => run + 1); setMode('wizard'); setNotice(''); setDeleteId(null); };
  /** Applica i dati della procedura come nuovo scenario non ancora salvato; la bozza si aggiorna col salvataggio automatico. */
  const applyWizardInputs = (wizardInputs: ScenarioInputs, scenarioName: string | null) => {
    const scenario = scenarioName ? createScenario(scenarioName, wizardInputs) : null;
    setArchive(a => ({ ...a, scenarios: scenario ? [...a.scenarios, scenario] : a.scenarios,
      preferences: { ...a.preferences, activeScenarioId: scenario?.id ?? null } }));
    showInputs(wizardInputs); setName(scenario?.name ?? ''); setNotice(''); setDeleteId(null);
  };
  const finishWizard = (wizardInputs: ScenarioInputs, scenarioName: string | null) => {
    applyWizardInputs(wizardInputs, scenarioName);
    try { resultsFor(wizardInputs); }
    catch { setResult(null); setBuyRentResult(null); setNotice('invalid'); }
    setMode('expert');
  };
  const leaveWizard = (wizardSection: AppSection, wizardInputs: ScenarioInputs | null) => {
    if (wizardInputs) { applyWizardInputs(wizardInputs, null); setResult(null); setBuyRentResult(null); }
    else if (wizardSection !== section) switchSection(wizardSection);
    setMode('expert');
  };

  const r = result?.values, rp = result?.params;
  const stale = result && JSON.stringify(params) !== JSON.stringify(result.params);
  const stat = (label: string, value: string, primary = false) => <div className={`stat ${primary ? 'primary-stat' : ''}`} key={label}><span>{plainText(t(label))}</span><strong>{value}</strong></div>;
  if (!ready) return <div className="loading" role="status">Immobiliare…</div>;
  const noticeBanner = notice && <p className={`notice ${/Error|invalid/.test(notice) ? 'error' : ''}`} role={/Error|invalid/.test(notice) ? 'alert' : 'status'}>{t(notice)}</p>;
  const footer = <footer><p>{t('educational')}</p><p>{t('privacy')}</p><span>Immobiliare · {MODEL_VERSION}</span></footer>;
  return <>
    <header className="topbar"><a className="brand" href="#"><span className="brand-icon" aria-hidden="true">⌂</span>Immobiliare<span className="brand-dot">.</span></a>
      <div className="topbar-right"><span className="local-badge"><i />{t('local')}</span>
        <label className="language">{t('language')}<select aria-label={t('language')} value={lang} onChange={e => setArchive(a => ({ ...a, preferences: { ...a.preferences, language: e.target.value as 'it' | 'en' } }))}><option value="it">Italiano</option><option value="en">English</option></select></label>
      </div>
    </header>
    {mode === 'wizard' ? <main className="wizard-main">{noticeBanner}
      <Wizard key={wizardRun} language={lang} initialSection={section} canSaveScenario={!loadFailed && archive.scenarios.length < MAX_SCENARIOS}
        onFinish={finishWizard} onExpert={leaveWizard} />
      {footer}
    </main> : <main>
      <section className="hero"><div><p className="eyebrow">{t(buyArea ? 'br_eyebrow' : 'eyebrow')}</p><h1>{t(buyArea ? 'br_headline' : 'headline')}</h1><p className="intro">{t(buyArea ? 'br_intro' : 'intro')}</p></div><div className="hero-mark" aria-hidden="true"><span>⌂</span><i /><i /><i /><i /></div></section>
      <div className="mode-bar"><button className="button secondary" type="button" onClick={startWizard}>{t('wizard_start')}</button>
        <label className="tax-check"><input type="checkbox" checked={archive.preferences.startWizard !== false} onChange={e => { const startWizard = e.target.checked; setArchive(a => ({ ...a, preferences: { ...a.preferences, startWizard } })); }} /><span>{t('wizard_on_startup')}</span></label>
      </div>
      <nav className="area-tabs" aria-label={t('areas')}>{[false, true].map(toBuy => <button key={String(toBuy)} type="button" aria-current={toBuy === buyArea ? 'page' : undefined}
        onClick={() => switchArea(toBuy)}><strong>{t(toBuy ? 'buy_rent' : 'area_investment')}</strong></button>)}</nav>
      <nav className="country-tabs" aria-label={t('sections')}>{subSections.map(key => <button key={key} type="button" aria-current={key === section ? 'page' : undefined} onClick={() => { if (key !== section) switchSection(key); }}>{t(key === 'buy_rent_italy' ? 'italy' : key === 'buy_rent_germany' ? 'germany' : key)}</button>)}</nav>
      {scopeKey[section] && <p className="country-scope">{t(scopeKey[section]!)}</p>}
      {noticeBanner}
      <div className="workspace">
        <aside>
          <form className="parameter-card" onSubmit={calculate} noValidate>
            <div className="card-heading"><div><p className="eyebrow">01 / INPUT</p><h2>{t('parameters')}</h2></div><button className="icon-button" type="button" onClick={newScenario} title={t('newScenario')} aria-label={t('newScenario')}>＋</button></div>
            {buyRent && BUY_RENT_GROUPS.map((group, index) => <details className="field-group" key={group.id} open={index === 0}>
              <summary><span className="group-index">0{index + 1}</span>{t(`br_group_${group.id.slice(3)}`)}<span className="chevron">⌄</span></summary>
              <BuyRentFields fields={group.fields} params={buyRent} issues={buyRentIssues} language={lang} onChange={setBuyRent} />
            </details>)}
            {!buyRent && groups.map((group, index) => <details className="field-group" key={group.label} open={index === 0}>
              <summary><span className="group-index">0{index + 1}</span>{t(group.label)}<span className="chevron">⌄</span></summary>
              {group.label === 'mortgageGroup' && <MortgageCalculator key={`${section}:${params.debito_residuo_mutuo}:${params.anni_restanti_mutuo}:${params.rata_mutuo_mensile}`}
                params={params} language={lang} onApply={mortgage => setParams(p => ({ ...p, ...mortgage }))} />}
              <div className="fields">{group.fields.filter(key => !params.taxProfile || !['tassazione_affitti_perc', 'tassa_catastale_perc'].includes(key)).map(field)}
                {group.label === 'economyGroup' && <label className="field"><span>{t('rent_adjustment_mode')}</span><select name="tipo_adeguamento" value={params.tipo_adeguamento} onChange={e => setParams(p => ({ ...p, tipo_adeguamento: e.target.value as InvestmentParams['tipo_adeguamento'] }))}>
                  <option value="property_value">{t('property_value_adj')}</option><option value="inflation">{t('inflation_adj')}</option><option value="none">{t('no_adjustment')}</option>
                </select></label>}
              </div>
            </details>)}
            {!buyRent && params.taxProfile && <><p className="tax-replacement">{t('inactiveGenericTaxes')}</p><FiscalControls profile={params.taxProfile} language={lang} onChange={taxProfile => setParams(p => ({ ...p, taxProfile }))} /></>}
            <div className="calculate-area"><button className="button main-button" type="submit">{t(buyRent ? 'br_calculate' : 'calculate')}<span aria-hidden="true">↗</span></button>
              <p className={saveStatus === 'saveError' || !valid ? 'save-state error-text' : 'save-state'} role="status">{!valid ? t('invalid') : t(saveStatus)}</p>
            </div>
          </form>
          <section className="scenario-card"><h2>{t('savedScenarios')}</h2>
            <label className="field"><span>{t('scenarioName')}</span><input type="text" maxLength={120} value={name} placeholder={t('defaultName')} onChange={e => setName(e.target.value)} /></label>
            <button className="button secondary" type="button" onClick={saveScenario} disabled={!valid || loadFailed || archive.scenarios.length >= 1000 && !archive.preferences.activeScenarioId}>{t('save')}</button>
            {scenarios.length === 0 && <p className="muted small">{t('empty')}</p>}
            <ul className="scenario-list">{scenarios.map(s => <li key={s.id} className={s.id === archive.preferences.activeScenarioId ? 'active' : ''}>
              <button className="scenario-open" type="button" aria-label={`${t('load')}: ${s.name}`} onClick={() => {
                showInputs({ ...s.inputs }); setName(s.name); resultsFor(s.inputs);
                setArchive(a => { const next = withDraft(a, s.inputs); return { ...next, preferences: { ...next.preferences, activeScenarioId: s.id } }; });
                setNotice(s.modelVersion !== modelVersionOf(s.inputs) ? 'olderModel' : '');
              }}><strong>{s.name}</strong><small>{isBuyRent(s.inputs) ? `${money(s.inputs.prezzo_acquisto)} · ${s.inputs.anni}` : `${money(s.inputs.valore_immobile)} · ${s.inputs.anni_investimento}`} {t('years')}</small></button>
              <button className="icon-button delete-button" type="button" aria-label={`${t('remove')}: ${s.name}`} onClick={() => setDeleteId(s.id)}>×</button>
              {deleteId === s.id && <div className="delete-confirm"><p>{t('confirmDelete')}</p><button className="button danger" onClick={() => { setArchive(a => ({ ...a, scenarios: a.scenarios.filter(item => item.id !== s.id), preferences: { ...a.preferences, activeScenarioId: a.preferences.activeScenarioId === s.id ? null : a.preferences.activeScenarioId } })); setDeleteId(null); }}>{t('remove')}</button><button className="icon-button" aria-label={t('cancel')} onClick={() => setDeleteId(null)}>×</button></div>}
            </li>)}</ul>
            <div className="archive-actions"><button type="button" onClick={() => void handleExport()}>{t('export')} ↗</button><button type="button" onClick={() => void handleImport()} disabled={loadFailed}>{t('import')} ↙</button></div>
            <p className="small muted">{t('importNote')}</p>
            <input ref={fileInput} className="visually-hidden" type="file" accept="application/json,.json" aria-label={t('import')} onChange={async e => {
              const file = e.target.files?.[0]; e.target.value = '';
              if (!file) return;
              if (file.size > MAX_BYTES) { setNotice('importError'); return; }
              try { importText(await file.text()); } catch { setNotice('importError'); }
            }} />
          </section>
        </aside>
        {buyRent ? <section className="results" aria-label={t('results_title')} aria-live="polite">
          {buyRentResult && JSON.stringify(buyRent) !== JSON.stringify(buyRentResult.params) && <p className="notice">{t('stale')}</p>}
          {buyRentResult ? <BuyRentResults result={buyRentResult.values} params={buyRentResult.params} language={lang} />
            : <div className="empty-result"><div className="empty-icon" aria-hidden="true">⌂<span>↗</span></div><p className="eyebrow">02 / OUTPUT</p><h2>{t('br_start_title')}</h2><p>{t('br_start_body')}</p></div>}
          <details className="notes"><summary>{t('notes')}</summary>{(buyRent.country === 'italy' ? ['br_note_method', 'br_note_wealth', 'br_note_corrections', 'br_note_limits'] : ['br_note_method', 'br_de_note_rules', 'br_note_wealth', 'br_de_note_limits']).map(key => <p key={key}>{t(key)}</p>)}</details>
        </section> : <section className="results" aria-label={t('results_title')} aria-live="polite">
          {stale && <p className="notice">{t('stale')}</p>}
          {r && rp ? <>
            <div className="result-heading"><div><p className="eyebrow">02 / {rp.anni_investimento} {t('years').toUpperCase()}</p><h2>{t('resultTitle')}</h2><p className="muted">{t('resultIntro')}</p></div><span className="model-badge">{t('model')} {r.modelVersion}</span></div>
            <div className="profit-card"><div><p>{t('profit')} · {t('nominal')}</p><strong data-testid="total-profit">{money(r.rendimento_totale_nominale)}</strong><span>{t('real')}: {money(r.rendimento_totale_reale)}</span></div><div className="profit-detail"><span>{t(r.mutuo ? 'equity' : 'invested')}</span><strong>{money(r.capitale_proprio)}</strong>{r.versamenti_aggiuntivi > 0 && <><span>{t('laterContributions')}</span><strong data-testid="later-contributions">{money(r.versamenti_aggiuntivi)}</strong></>}<span>{rp.anni_investimento} {t('years')} · EUR</span></div></div>
            <div className="metrics">{stat('nominalCagr', pct(r.cagr_nominale === null ? null : r.cagr_nominale * 100), r.versamenti_aggiuntivi === 0)}{stat('realCagr', pct(r.cagr_reale === null ? null : r.cagr_reale * 100))}{stat('nominalIrr', pct(r.tir_nominale), r.versamenti_aggiuntivi > 0)}{stat('realIrr', pct(r.tir_reale))}</div>
            <section className="result-card"><h3>{t('propertyGroup')}</h3><div className="stat-grid">{stat('terminal', money(r.valore_finale_nominale))}{stat('real', money(r.valore_finale_reale))}{stat('netRent', money(r.totale_affitti_netti))}{stat('netRentReal', money(r.totale_affitti_netti_reale))}{stat('initialGain', money(r.plusvalore_minusvalore_iniziale))}{stat('finalCapital', money(r.capitale_versato + r.rendimento_totale_nominale))}</div></section>
            <PortfolioCompare flows={r.cash_flows_nominal} contributions={r.versamenti_annuali} inflation={rp.inflazione_perc} language={lang} />
            <section className="result-card"><h3>{t('rent_analysis')}</h3><div className="stat-grid">{stat('initialRent', money(rp.affitto_lordo / 12))}{stat('finalRent', money(r.affitto_finale / 12))}{stat('rentGrowth', pct(r.crescita_affitto_totale))}{stat('avgRent', money(r.totale_affitti_netti_reale / (12 * rp.anni_investimento)))}{stat('managementGrowth', pct(r.crescita_costi_gestione))}{stat('mortgageTotal', money(r.totale_costi_mutuo))}</div></section>
            {rp.rata_mutuo_mensile > 0 && rp.affitto_lordo > 0 && <section className="result-card"><h3>{plainText(t('mortgage_analysis'))}</h3><p className="small">{plainText(t('monthly_payment_vs_initial_rent'))}: {pct(rp.rata_mutuo_mensile * 12 / rp.affitto_lordo * 100)}</p>{r.mutuo && <div className="stat-grid">{stat('initial_debt', money(r.mutuo.debito_iniziale))}{stat('implied_rate', pct(r.mutuo.tasso_annuo_implicito))}{stat('final_debt', money(r.mutuo.debito_residuo_finale))}{rp.costi_iniziali_mutuo > 0 && stat('mortgage_upfront', money(rp.costi_iniziali_mutuo))}</div>}<p className="notice">{t(rp.rata_mutuo_mensile * 12 / rp.affitto_lordo < 0.5 ? 'sustainable_mortgage_monthly' : rp.rata_mutuo_mensile * 12 / rp.affitto_lordo < 0.7 ? 'challenging_mortgage_monthly' : 'risky_mortgage_monthly')}</p></section>}
            <section className="result-card"><h3>{t('secondary_metrics')}</h3><div className="stat-grid">{stat('nominalRoi', pct(r.roi_nominale))}{stat('realRoi', pct(r.roi_reale))}{stat('nominalRoe', pct(r.roe_nominale))}{stat('realRoe', pct(r.roe_reale))}{stat('annualRoi', pct(r.roi_annualizzato === null ? null : r.roi_annualizzato * 100))}{stat('annualRoe', pct(r.roe_annualizzato === null ? null : r.roe_annualizzato * 100))}</div></section>
            {r.fiscal && <>
              <section className="result-card fiscal-summary"><h3>{t('fiscalSummary')} · {t(r.fiscal.country)}</h3><div className="stat-grid">
                {stat('purchaseTax', money(r.fiscal.purchaseTax))}{stat('totalIncomeTax', money(r.fiscal.totalIncomeTax))}{stat('totalPropertyTax', money(r.fiscal.totalPropertyTax))}
                {stat('totalLeaseDuties', money(r.fiscal.totalLeaseDuties))}{stat('exitTaxAmount', money(r.fiscal.exitTax))}{stat('totalTaxes', money(r.fiscal.totalTaxes))}
                {r.fiscal.capitalGainTaxEstimate !== null && !r.fiscal.exitTaxIncluded && stat('capitalGainTaxEstimate', money(r.fiscal.capitalGainTaxEstimate))}
                {r.fiscal.capitalGain && r.fiscal.capitalGain.gain > 0 && <>{stat('capitalGain', money(r.fiscal.capitalGain.gain))}{stat('capitalGainSubstitute', money(r.fiscal.capitalGain.substituteTax))}{stat('capitalGainOrdinary', money(r.fiscal.capitalGain.ordinaryTax))}</>}
              </div></section>
              <details className="result-card annual-table" open><summary>{t('fiscalBreakdown')}</summary><div className="table-scroll" tabIndex={0}><table><thead><tr><th>{t('year')}</th>{(['rentReceived', 'customIncome', 'customExpenses', 'operatingDeduction', 'interestDeduction', 'depreciation', 'taxableRentalIncome', 'vacantTaxableIncome', 'incomeTax', 'lostDeductions', 'surtax', 'solidarity', 'churchTax', 'propertyTax', 'leaseDuties', 'lossCarryforward'] as const).map(key => <th key={key}>{t(key)}</th>)}<th>{t('netCash')}</th></tr></thead><tbody>{r.fiscal.years.map((row, index) => <tr key={row.year}><td>{row.year}</td>{(['rentReceived', 'customIncome', 'customExpenses', 'operatingDeduction', 'interestDeduction', 'depreciation', 'taxableRentalIncome', 'vacantTaxableIncome', 'incomeTax', 'lostDeductions', 'surtax', 'solidarity', 'churchTax', 'propertyTax', 'leaseDuties', 'lossCarryforward'] as (keyof FiscalYear)[]).map(key => <td key={key}>{money(row[key])}</td>)}<td>{money(r.affitti_netti_annuali[index])}</td></tr>)}</tbody></table></div></details>
            </>}
            <details className="result-card annual-table"><summary>{t('annualDetails')}</summary><div className="table-scroll" tabIndex={0}><table><thead><tr>{['year', 'property', 'grossRent', 'annualNet', 'management', 'mortgage', 'annualYield'].map(key => <th key={key}>{t(key)}</th>)}</tr></thead><tbody>{r.valori_annuali.map((value, i) => <tr key={i}><td>{i + 1}</td><td>{money(value)}</td><td>{money(r.affitti_lordi_annuali[i])}</td><td>{money(r.affitti_netti_annuali[i])}</td><td>{money(r.costi_gestione_annuali[i])}</td><td>{money(r.costi_mutuo_annuali[i])}</td><td>{pct(r.rendimenti_annuali[i])}</td></tr>)}</tbody></table></div></details>
            {r.warnings.map(w => <p className="notice" key={w}>{t(w)}</p>)}
            {(r.tir_nominale === null || r.tir_reale === null) && !r.warnings.includes('irr_ambiguous') && <p className="notice">{t('irrUnavailable')}</p>}
          </> : <div className="empty-result"><div className="empty-icon" aria-hidden="true">⌂<span>↗</span></div><p className="eyebrow">02 / OUTPUT</p><h2>{t('startTitle')}</h2><p>{t('startBody')}</p><div className="empty-metrics"><span>CAGR</span><span>TIR / IRR</span><span>ROI & ROE</span></div></div>}
          <details className="notes"><summary>{t('notes')}</summary><p>{t('cashflowNote')}</p>{['appreciation_note', 'rent_adjustment_note', 'management_costs_note', 'fixed_mortgage_note', 'property_tax_note', 'tir_note']
            // Con un profilo nazionale l'imposta sulla proprietà non è calcolata sul valore dell'immobile.
            .filter(key => !params.taxProfile || key !== 'property_tax_note').map(key => <p key={key}>{plainText(t(key))}</p>)}</details>
        </section>}
      </div>
      {footer}
    </main>}
  </>;
}
