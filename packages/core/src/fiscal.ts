/** Modelli per persone fisiche residenti, immobili residenziali nel medesimo Paese.
 * Regole 2026 verificate il 30/10/2026. Fonti e limiti: docs/FISCALITA.md.
 * Le proiezioni mantengono le regole 2026 costanti, senza predire norme future.
 */
export type Section = 'generic' | 'italy' | 'germany';
export interface CustomFlow {
  id: string; label: string; kind: 'income' | 'expense'; annualAmount: number;
  inflationLinked: boolean; deductible: boolean;
}
interface CommonProfile {
  rulesYear: 2026;
  additionalAcquisitionCosts: number;
  exitTaxAmount: number;
  customFlows: CustomFlow[];
}
/** Tipo prevalente dell'altro reddito, per stimare le detrazioni da lavoro che il canone riduce. */
export type ItalyIncomeType = 'none' | 'employee' | 'pension' | 'self_employed';
/** Tassazione della plusvalenza: sostitutiva del 26% chiesta al notaio, IRPEF con addizionali, o la minore delle due. */
export type ItalyGainMethod = 'substitute' | 'ordinary' | 'best';
export interface ItalyProfile extends CommonProfile {
  country: 'italy';
  regime: 'cedolare21' | 'cedolare10' | 'ordinary' | 'custom';
  reducedRateEligible: boolean;
  customTaxPercent: number;
  otherTaxableIncome: number;
  otherIncomeType: ItalyIncomeType;
  localSurtaxPercent: number;
  vacantSameMunicipality: 'unknown' | 'yes' | 'no';
  renegotiateRent: boolean;
  cadastralRent: number;
  imuRatePermille: number;
  imuVacantRatePermille: number;
  imuConcordatoReduction: boolean;
  ordinaryConcordatoReduction: boolean;
  /** 'auto': quota locatore del registro calcolata sul canone; 'manual': annualLeaseDuties. */
  leaseDutiesMode: 'auto' | 'manual';
  annualLeaseDuties: number;
  purchaseTaxMode: 'manual' | 'second_home_private';
  priceValueEligible: boolean;
  manualPurchaseTax: number;
  /** 'auto': l'imposta stimata sulla plusvalenza entra nei risultati; 'manual': vale exitTaxAmount. */
  exitTaxMode: 'auto' | 'manual';
  capitalGainMethod: ItalyGainMethod;
  /** Anni interi di possesso già trascorsi all'inizio della simulazione. */
  yearsAlreadyOwned: number;
  /** Prezzo, imposte e costi dell'acquisto originario; con zero si usano i costi dello scenario. Conta solo se già posseduto. */
  originalTaxCost: number;
  /** Immobile ereditato, o abitazione principale per la maggior parte del periodo: plusvalenza esente. */
  capitalGainExempt: boolean;
  /** Lavori Superbonus: plusvalenza tassabile fino a 10 anni dalla loro conclusione (art. 67 c. 1 lett. b-bis TUIR). */
  superbonus: boolean;
  superbonusYearsElapsed: number;
  /** Spese al 110% con cessione del credito o sconto in fattura: contano solo al 50%, dopo 5 anni dalla fine dei lavori. */
  superbonusTransferredCosts: number;
}
export interface GermanyProfile extends CommonProfile {
  country: 'germany';
  otherTaxableIncome: number;
  jointAssessment: boolean;
  churchTaxPercent: number;
  applySoli: boolean;
  allowLossOffset: boolean;
  deductibleOperatingAnnual: number;
  deductibleInterestAnnual: number;
  buildingTaxBasis: number;
  alreadyDepreciated: number;
  afaRatePercent: number;
  grundsteuerAnnual: number;
  transferTaxPercent: number;
  /** Deduce la Grundsteuer a parte, senza includerla nei costi operativi deducibili. */
  autoDeductGrundsteuer: boolean;
  /** Aggiunge alla base AfA la quota fabbricato dei costi accessori d'acquisto. */
  afaIncludesAcquisitionCosts: boolean;
}
export type TaxProfile = ItalyProfile | GermanyProfile;
export const sectionOf = (value: { taxProfile?: TaxProfile }): Section => value.taxProfile?.country ?? 'generic';
export function defaultTaxProfile(country: 'italy'): ItalyProfile;
export function defaultTaxProfile(country: 'germany'): GermanyProfile;
export function defaultTaxProfile(country: Exclude<Section, 'generic'>): TaxProfile;
export function defaultTaxProfile(country: Exclude<Section, 'generic'>): TaxProfile {
  const common = { rulesYear: 2026 as const, additionalAcquisitionCosts: 0, exitTaxAmount: 0, customFlows: [] };
  return country === 'italy' ? { ...common, country, regime: 'cedolare21', reducedRateEligible: false,
    customTaxPercent: 21, otherTaxableIncome: 30000, otherIncomeType: 'employee', localSurtaxPercent: 2,
    vacantSameMunicipality: 'unknown', renegotiateRent: false,
    cadastralRent: 800, imuRatePermille: 10.6, imuVacantRatePermille: 10.6, imuConcordatoReduction: false,
    ordinaryConcordatoReduction: false, leaseDutiesMode: 'auto', annualLeaseDuties: 0,
    purchaseTaxMode: 'manual', priceValueEligible: false, manualPurchaseTax: 0,
    exitTaxMode: 'auto', capitalGainMethod: 'best', yearsAlreadyOwned: 0, originalTaxCost: 0, capitalGainExempt: false,
    superbonus: false, superbonusYearsElapsed: 0, superbonusTransferredCosts: 0 }
    : { ...common, country, otherTaxableIncome: 40000, jointAssessment: false, churchTaxPercent: 0,
      applySoli: true, allowLossOffset: true, deductibleOperatingAnnual: 0, deductibleInterestAnnual: 0,
      buildingTaxBasis: 0, alreadyDepreciated: 0, afaRatePercent: 2, grundsteuerAnnual: 0, transferTaxPercent: 3.5,
      autoDeductGrundsteuer: true, afaIncludesAcquisitionCosts: true };
}

export interface FiscalIssue { field: string; code: 'range' | 'boolean' | 'choice' | 'required' }
export const fiscalIssues = (value: unknown): FiscalIssue[] => {
  const issues: FiscalIssue[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [{ field: 'country', code: 'required' }];
  const p = value as Record<string, unknown>;
  function number(field: string, min = 0, max = 1e12) {
    if (typeof p[field] !== 'number' || !Number.isFinite(p[field]) || Number(p[field]) < min || Number(p[field]) > max) issues.push({ field, code: 'range' });
  }
  function bool(field: string) { if (typeof p[field] !== 'boolean') issues.push({ field, code: 'boolean' }); }
  function choice(field: string, options: unknown[]) { if (!options.includes(p[field])) issues.push({ field, code: 'choice' }); }
  choice('country', ['italy', 'germany']); choice('rulesYear', [2026]);
  number('additionalAcquisitionCosts'); number('exitTaxAmount');
  if (!Array.isArray(p.customFlows) || p.customFlows.length > 30) issues.push({ field: 'customFlows', code: 'range' });
  else {
    const ids = new Set<string>();
    for (const flow of p.customFlows) {
      if (!flow || typeof flow !== 'object' || typeof flow.id !== 'string' || !flow.id || flow.id.length > 80 || ids.has(flow.id)
        || typeof flow.label !== 'string' || !flow.label.trim() || flow.label.length > 80
        || !['income', 'expense'].includes(flow.kind) || typeof flow.annualAmount !== 'number'
        || !Number.isFinite(flow.annualAmount) || flow.annualAmount < 0 || flow.annualAmount > 1e12
        || typeof flow.inflationLinked !== 'boolean' || typeof flow.deductible !== 'boolean') issues.push({ field: 'customFlows', code: 'required' });
      if (flow && typeof flow.id === 'string') ids.add(flow.id);
    }
  }
  if (p.country === 'italy') {
    choice('regime', ['cedolare21', 'cedolare10', 'ordinary', 'custom']);
    choice('purchaseTaxMode', ['manual', 'second_home_private']);
    // Assente negli archivi creati prima del modello 3.1.0: vedi LEGACY_DEFAULTS.
    if (p.leaseDutiesMode !== undefined) choice('leaseDutiesMode', ['auto', 'manual']);
    if (p.vacantSameMunicipality !== undefined) choice('vacantSameMunicipality', ['unknown', 'yes', 'no']);
    if (p.renegotiateRent !== undefined) bool('renegotiateRent');
    if (p.otherIncomeType !== undefined) choice('otherIncomeType', ['none', 'employee', 'pension', 'self_employed']);
    if (p.imuVacantRatePermille !== undefined) number('imuVacantRatePermille', 0, 30);
    // Assenti nei profili creati prima del modello 3.4.0: vedi LEGACY_DEFAULTS.
    if (p.exitTaxMode !== undefined) choice('exitTaxMode', ['auto', 'manual']);
    if (p.capitalGainMethod !== undefined) choice('capitalGainMethod', ['substitute', 'ordinary', 'best']);
    for (const f of ['capitalGainExempt', 'superbonus']) if (p[f] !== undefined) bool(f);
    for (const f of ['originalTaxCost', 'superbonusTransferredCosts']) if (p[f] !== undefined) number(f);
    for (const f of ['yearsAlreadyOwned', 'superbonusYearsElapsed']) if (p[f] !== undefined) {
      number(f, 0, 100);
      if (typeof p[f] === 'number' && Number.isFinite(p[f]) && !Number.isInteger(p[f])) issues.push({ field: f, code: 'range' });
    }
    for (const f of ['reducedRateEligible', 'imuConcordatoReduction', 'ordinaryConcordatoReduction', 'priceValueEligible']) bool(f);
    for (const f of ['otherTaxableIncome', 'cadastralRent', 'annualLeaseDuties', 'manualPurchaseTax']) number(f);
    number('customTaxPercent', 0, 100); number('localSurtaxPercent', 0, 20); number('imuRatePermille', 0, 30);
    if (p.regime === 'cedolare10' && p.reducedRateEligible !== true) issues.push({ field: 'reducedRateEligible', code: 'required' });
    if (p.purchaseTaxMode === 'second_home_private' && p.priceValueEligible !== true) issues.push({ field: 'priceValueEligible', code: 'required' });
    if (p.purchaseTaxMode === 'second_home_private' && Number(p.cadastralRent) <= 0) issues.push({ field: 'cadastralRent', code: 'required' });
  } else if (p.country === 'germany') {
    for (const f of ['otherTaxableIncome', 'deductibleOperatingAnnual', 'deductibleInterestAnnual', 'buildingTaxBasis', 'alreadyDepreciated', 'grundsteuerAnnual']) number(f);
    for (const f of ['jointAssessment', 'applySoli', 'allowLossOffset']) bool(f);
    // Assenti nei profili creati prima del modello 3.3.0: vedi LEGACY_DEFAULTS.
    for (const f of ['autoDeductGrundsteuer', 'afaIncludesAcquisitionCosts']) if (p[f] !== undefined) bool(f);
    choice('churchTaxPercent', [0, 8, 9]); number('afaRatePercent', 0, 100); number('transferTaxPercent', 0, 10);
    if (Number(p.alreadyDepreciated) > Number(p.buildingTaxBasis)) issues.push({ field: 'alreadyDepreciated', code: 'range' });
  }
  return issues;
};
/** Valori per campi introdotti dopo la creazione dell'archivio: conservano il comportamento precedente. */
const LEGACY_DEFAULTS: Record<string, unknown> = { leaseDutiesMode: 'manual', vacantSameMunicipality: 'unknown', renegotiateRent: false, otherIncomeType: 'none',
  autoDeductGrundsteuer: false, afaIncludesAcquisitionCosts: false,
  exitTaxMode: 'manual', capitalGainMethod: 'substitute', yearsAlreadyOwned: 0, originalTaxCost: 0, capitalGainExempt: false,
  superbonus: false, superbonusYearsElapsed: 0, superbonusTransferredCosts: 0 };
export function parseTaxProfile(value: unknown): TaxProfile {
  const issues = fiscalIssues(value);
  if (issues.length) throw new Error(`INVALID_TAX_PROFILE:${issues.map(i => i.field).join(',')}`);
  const p = value as TaxProfile;
  const source = p as unknown as Record<string, unknown>;
  const defaults = defaultTaxProfile(p.country);
  return Object.fromEntries(Object.keys(defaults).map(key => [key,
    key === 'customFlows' ? p.customFlows.map(f => ({ id: f.id, label: f.label.trim(), kind: f.kind,
      annualAmount: f.annualAmount, inflationLinked: f.inflationLinked, deductible: f.deductible }))
      : source[key] ?? (key === 'imuVacantRatePermille' ? source.imuRatePermille : LEGACY_DEFAULTS[key])])) as unknown as TaxProfile;
}

export function italyIrpef2026(taxable: number): number {
  const x = Math.max(0, taxable);
  return Math.min(x, 28000) * 0.23 + Math.min(Math.max(0, x - 28000), 22000) * 0.33 + Math.max(0, x - 50000) * 0.43;
}
/** Detrazioni 2026 non rimborsabili che calano col reddito complessivo: art. 13 TUIR per tipo di reddito
 * e, per i dipendenti, ulteriore detrazione dell'art. 1 c. 6 L. 207/2024. Anno intero, nessuna altra detrazione. */
export function italyWorkDeduction2026(type: ItalyIncomeType, complessivo: number): number {
  const x = Math.max(0, complessivo);
  if (type === 'employee') {
    const base = x <= 15000 ? 1955 : x <= 28000 ? 1910 + 1190 * (28000 - x) / 13000 : x <= 50000 ? 1910 * (50000 - x) / 22000 : 0;
    const extra = x > 20000 && x <= 32000 ? 1000 : x > 32000 && x <= 40000 ? 1000 * (40000 - x) / 8000 : 0;
    return base + (x > 25000 && x <= 35000 ? 65 : 0) + extra;
  }
  if (type === 'pension') {
    const base = x <= 8500 ? 1955 : x <= 28000 ? 700 + 1255 * (28000 - x) / 19500 : x <= 50000 ? 700 * (50000 - x) / 22000 : 0;
    return base + (x > 25000 && x <= 29000 ? 50 : 0);
  }
  if (type === 'self_employed') {
    const base = x <= 5500 ? 1265 : x <= 28000 ? 500 + 765 * (28000 - x) / 22500 : x <= 50000 ? 500 * (50000 - x) / 22000 : 0;
    return base + (x > 11000 && x <= 17000 ? 50 : 0);
  }
  return 0;
}
/** Somma esente per dipendenti con reddito complessivo fino a 20.000 EUR (art. 1 c. 4 L. 207/2024),
 * in percentuale del reddito di lavoro: 7,1% fino a 8.500, 5,3% fino a 15.000, 4,8% oltre. */
export function italyEmployeeExemptSum2026(workIncome: number, complessivo: number): number {
  if (workIncome <= 0 || complessivo > 20000) return 0;
  return workIncome * (workIncome <= 8500 ? 0.071 : workIncome <= 15000 ? 0.053 : 0.048);
}
/** Trattamento integrativo per dipendenti (art. 1 c. 1 D.L. 3/2020): 1.200 EUR con reddito complessivo fino a 15.000 EUR,
 * se l'imposta lorda sul reddito di lavoro supera la detrazione dell'art. 13 c. 1 TUIR diminuita di 75 EUR.
 * Fra 15.000 e 28.000 EUR spetta solo se altre detrazioni superano l'imposta lorda: con la sola detrazione da lavoro non accade. */
export function italyIntegrativeTreatment2026(workIncome: number, complessivo: number): number {
  if (workIncome <= 0 || complessivo > 15000) return 0;
  return italyIrpef2026(workIncome) > italyWorkDeduction2026('employee', complessivo) - 75 ? 1200 : 0;
}
/** IRPEF netta delle detrazioni da lavoro, meno somma esente e trattamento integrativo. L'altro reddito è tutto del tipo indicato;
 * il reddito a imposta sostitutiva non entra nell'IRPEF ma conta per detrazioni e benefici (art. 3 c. 7 D.Lgs. 23/2011). */
export function italyPersonalTax2026(type: ItalyIncomeType, otherIncome: number, addedTaxable = 0, addedSubstitute = 0): number {
  if (type === 'none' || otherIncome <= 0) return italyIrpef2026(otherIncome + addedTaxable);
  const complessivo = otherIncome + addedTaxable + addedSubstitute;
  const net = Math.max(0, italyIrpef2026(otherIncome + addedTaxable) - italyWorkDeduction2026(type, complessivo));
  return net - (type === 'employee' ? italyEmployeeExemptSum2026(otherIncome, complessivo) + italyIntegrativeTreatment2026(otherIncome, complessivo) : 0);
}
/** Imposta netta che le detrazioni per oneri possono ancora ridurre: IRPEF lorda meno la detrazione da lavoro o pensione. */
export const italyDeductionCapacity2026 = (type: ItalyIncomeType, income: number): number =>
  Math.max(0, italyIrpef2026(income) - italyWorkDeduction2026(type, income));
/** Spese detraibili massime con reddito complessivo oltre 75.000 EUR (art. 16-ter TUIR, circolare 6/E del 2025):
 * 14.000 EUR, o 8.000 oltre i 100.000, per un coefficiente che cresce con i figli a carico. Senza limite fino a 75.000. */
export function italyDeductibleExpenseCap2026(income: number, children: number): number {
  if (income <= 75000) return Infinity;
  return (income <= 100000 ? 14000 : 8000) * ([0.5, 0.7, 0.85][children] ?? 1);
}

/** «Acquistati da non più di cinque anni» (art. 67 TUIR): tassabile anche a 5 anni esatti, e a 10 dalla fine dei lavori Superbonus. */
export const ITALY_CAPITAL_GAIN_YEARS = 5, ITALY_CAPITAL_GAIN_RATE = 0.26;
export const ITALY_SUPERBONUS_GAIN_YEARS = 10, ITALY_SUPERBONUS_COST_YEARS = 5;
export interface ItalyCapitalGain {
  gain: number; taxBasis: number;
  substituteTax: number; ordinaryTax: number;
  /** Regime applicato: con 'best' è quello meno costoso. */
  applied: 'substitute' | 'ordinary'; tax: number;
}
/** Plusvalenza sulla vendita di un immobile (artt. 67 e 68 TUIR, circolare 13/E del 2024). Null se non è tassabile:
 * oltre 5 anni dall'acquisto e, con Superbonus, oltre 10 dalla fine dei lavori, oppure in presenza di un'esenzione. */
export function italyCapitalGain2026(profile: ItalyProfile, input: {
  years: number; netSalePrice: number; inflation: number;
  /** Costi dello scenario: acquisto con imposte e oneri, e lavori. */
  purchasePrice: number; purchaseCosts: number; renovation: number;
  lastYear: Pick<FiscalYear, 'taxableRentalIncome' | 'vacantTaxableIncome'>;
}): ItalyCapitalGain | null {
  const owned = profile.yearsAlreadyOwned + input.years, sinceWorks = profile.superbonusYearsElapsed + input.years;
  const recentPurchase = owned <= ITALY_CAPITAL_GAIN_YEARS, recentWorks = profile.superbonus && sinceWorks <= ITALY_SUPERBONUS_GAIN_YEARS;
  if (profile.capitalGainExempt || !(recentPurchase || recentWorks)) return null;
  const original = profile.yearsAlreadyOwned > 0 && profile.originalTaxCost > 0;
  const purchase = original ? profile.originalTaxCost : input.purchasePrice;
  // Lett. b-bis: oltre 5 anni dall'acquisto il costo è rivalutato con l'indice ISTAT, qui con l'inflazione dello scenario.
  const revalued = recentPurchase ? purchase : purchase * Math.max(1, input.inflation ** owned);
  const recognisedWorks = recentWorks && sinceWorks > ITALY_SUPERBONUS_COST_YEARS ? profile.superbonusTransferredCosts * 0.5 : 0;
  const taxBasis = revalued + (original ? 0 : input.purchaseCosts) + input.renovation + recognisedWorks;
  const gain = Math.max(0, input.netSalePrice - taxBasis);
  const ordinary = profile.regime === 'ordinary';
  const irpefIncome = input.lastYear.vacantTaxableIncome + (ordinary ? input.lastYear.taxableRentalIncome : 0);
  const substituteIncome = ordinary ? 0 : input.lastYear.taxableRentalIncome;
  const personalTax = (added: number) => italyPersonalTax2026(profile.otherIncomeType, profile.otherTaxableIncome, irpefIncome + added, substituteIncome);
  const substituteTax = gain * ITALY_CAPITAL_GAIN_RATE;
  const ordinaryTax = personalTax(gain) - personalTax(0) + gain * profile.localSurtaxPercent / 100;
  const applied = profile.capitalGainMethod === 'best' ? (ordinaryTax < substituteTax ? 'ordinary' : 'substitute') : profile.capitalGainMethod;
  return { gain, taxBasis, substituteTax, ordinaryTax, applied, tax: applied === 'ordinary' ? ordinaryTax : substituteTax };
}
/** Quota del locatore (50%) dell'imposta di registro annua sulla locazione abitativa:
 * 2% del canone; base al 70% per canone concordato in comuni ad alta tensione abitativa
 * (art. 8 L. 431/1998); minimo 67 EUR sulla prima annualità. Bollo escluso. */
export function italyLeaseRegistrationShare(annualRent: number, firstYear: boolean, concordato: boolean): number {
  if (annualRent <= 0) return 0;
  const tax = annualRent * (concordato ? 0.7 : 1) * 0.02;
  return (firstYear ? Math.max(67, tax) : tax) / 2;
}
export function germanyIncomeTax2026(taxable: number, joint = false): number {
  const divisor = joint ? 2 : 1, x = Math.floor(Math.max(0, taxable) / divisor);
  const y = (x - 12348) / 10000, z = (x - 17799) / 10000;
  const tax = x <= 12348 ? 0 : x <= 17799 ? (914.51 * y + 1400) * y
    : x <= 69878 ? (173.10 * z + 2397) * z + 1034.87
      : x <= 277825 ? 0.42 * x - 11135.63 : 0.45 * x - 19470.38;
  return divisor * Math.floor(Math.max(0, tax));
}
export function germanySoli2026(incomeTax: number, joint = false): number {
  const threshold = joint ? 40700 : 20350;
  return Math.floor(Math.max(0, Math.min(incomeTax * 0.055, (incomeTax - threshold) * 0.119)) * 100 + 1e-8) / 100;
}
/** Vendita privata entro 10 anni (§23 EStG): plusvalenza all'aliquota personale, esente sotto 1.000 EUR (Freigrenze).
 * Le perdite ancora riportate la riducono. Restituisce l'aumento di imposta sul reddito, Soli e Kirchensteuer. */
export const GERMANY_PRIVATE_SALE_YEARS = 10, GERMANY_PRIVATE_SALE_EXEMPTION = 1000;
export function germanyPrivateSaleTax2026(profile: GermanyProfile, gain: number, assessedIncome: number, lossCarryforward = 0): number {
  if (gain < GERMANY_PRIVATE_SALE_EXEMPTION) return 0;
  const tax = (income: number) => {
    const est = germanyIncomeTax2026(income, profile.jointAssessment);
    return est + (profile.applySoli ? germanySoli2026(est, profile.jointAssessment) : 0) + est * profile.churchTaxPercent / 100;
  };
  return tax(assessedIncome + Math.max(0, gain - lossCarryforward)) - tax(assessedIncome);
}
export function acquisitionTax(profile: TaxProfile, purchasePrice: number): number {
  if (profile.country === 'germany') return Math.floor(purchasePrice * profile.transferTaxPercent / 100);
  return profile.purchaseTaxMode === 'manual' ? profile.manualPurchaseTax
    : Math.max(1000, profile.cadastralRent * 1.05 * 120 * 0.09) + 100;
}

export interface FiscalYear {
  year: number; rentReceived: number; taxableRentalIncome: number;
  vacantTaxableIncome: number;
  /** Parte di incomeTax dovuta alla riduzione di detrazioni, somma esente e trattamento integrativo (solo Italia). */
  lostDeductions: number;
  /** Germania: perdite da locazione ancora da riportare a fine anno (§10d EStG). */
  lossCarryforward: number;
  /** Germania: reddito imponibile complessivo con l'investimento, dopo l'uso delle perdite riportate. */
  assessedIncome: number;
  incomeTax: number; propertyTax: number; surtax: number; solidarity: number; churchTax: number;
  leaseDuties: number; depreciation: number; operatingDeduction: number; interestDeduction: number;
  operatingDeductionRequested: number;
  customIncome: number; customExpenses: number;
}
export function annualFiscal(profile: TaxProfile, input: {
  year: number; rentReceived: number; operatingCashCosts: number; mortgageCash: number; inflation: number; occupiedFraction?: number;
  /** Canone dell'anno diviso per il canone iniziale: con la cedolare le voci accessorie indicizzate seguono il nuovo accordo. */
  rentIndex?: number;
  /** Germania: perdite riportate dagli anni precedenti. */
  lossCarryforward?: number;
  /** Germania: interessi effettivi dell'anno dal piano del mutuo; se assente si usa l'importo inserito. */
  mortgageInterest?: number;
  /** Germania: quota fabbricato dei costi accessori d'acquisto da aggiungere alla base AfA. */
  afaBasisExtra?: number;
}): FiscalYear {
  const { year, rentReceived, operatingCashCosts, mortgageCash, inflation } = input;
  const index = inflation ** (year - 1);
  let customIncome = 0, customExpenses = 0, customDeductible = 0;
  for (const flow of profile.customFlows) {
    const fixedAccessoryRent = profile.country === 'italy' && ['cedolare21', 'cedolare10'].includes(profile.regime) && flow.kind === 'income';
    const occupancy = profile.country === 'italy' && flow.kind === 'income' ? (input.occupiedFraction ?? 1) : 1;
    const amount = flow.annualAmount * (flow.inflationLinked ? (fixedAccessoryRent ? input.rentIndex ?? 1 : index) : 1) * occupancy;
    if (flow.kind === 'income') customIncome += amount;
    else { customExpenses += amount; if (flow.deductible) customDeductible += amount; }
  }
  const base: FiscalYear = { year, rentReceived, taxableRentalIncome: 0, vacantTaxableIncome: 0, lostDeductions: 0, lossCarryforward: 0, assessedIncome: 0, incomeTax: 0, propertyTax: 0,
    surtax: 0, solidarity: 0, churchTax: 0, leaseDuties: 0, depreciation: 0,
    operatingDeduction: 0, operatingDeductionRequested: 0, interestDeduction: 0, customIncome, customExpenses };
  if (profile.country === 'italy') {
    const occupied = input.occupiedFraction ?? 1;
    const vacant = 1 - occupied;
    const vacantRate = profile.imuVacantRatePermille ?? profile.imuRatePermille;
    base.propertyTax = profile.cadastralRent * 1.05 * 160 / 1000 *
      (occupied * profile.imuRatePermille * (profile.imuConcordatoReduction ? 0.75 : 1) + vacant * vacantRate);
    // Ipotesi: intero anno, intera proprietà, immobile residenziale locato.
    // La quota sfitto riduce il canone contrattuale simulato, non simula morosità.
    const rentBase = profile.regime === 'ordinary'
      ? Math.max(profile.cadastralRent * 1.05 * (input.occupiedFraction ?? 1), (rentReceived + customIncome) * 0.95)
      : profile.regime === 'custom' ? rentReceived + customIncome
        : Math.max(profile.cadastralRent * 1.05 * occupied, rentReceived + customIncome);
    const reducedBase = profile.regime === 'ordinary' && profile.ordinaryConcordatoReduction ? rentBase * 0.7 : rentBase;
    base.taxableRentalIncome = reducedBase;
    // Durante lo sfitto l'immobile è ipotizzato a disposizione: rendita maggiorata di un terzo.
    base.vacantTaxableIncome = profile.vacantSameMunicipality === 'yes' ? profile.cadastralRent * 1.05 * 4 / 3 * vacant * 0.5 : 0;
    const ordinaryIncome = base.vacantTaxableIncome + (profile.regime === 'ordinary' ? base.taxableRentalIncome : 0);
    const other = profile.otherTaxableIncome, type = profile.otherIncomeType;
    const substituteIncome = profile.regime === 'ordinary' ? 0 : base.taxableRentalIncome;
    base.incomeTax = italyPersonalTax2026(type, other, ordinaryIncome, substituteIncome) - italyPersonalTax2026(type, other);
    base.lostDeductions = base.incomeTax - (italyIrpef2026(other + ordinaryIncome) - italyIrpef2026(other));
    base.surtax = ordinaryIncome * profile.localSurtaxPercent / 100;
    // Il registro è dovuto fuori dalla cedolare, quindi anche con l'aliquota personalizzata.
    if (profile.regime === 'ordinary' || profile.regime === 'custom') {
      base.leaseDuties = profile.leaseDutiesMode === 'auto'
        ? italyLeaseRegistrationShare(rentReceived + customIncome, year === 1, profile.regime === 'ordinary' && profile.ordinaryConcordatoReduction)
        : profile.annualLeaseDuties;
    }
    if (profile.regime !== 'ordinary') {
      const rate = profile.regime === 'cedolare21' ? 21 : profile.regime === 'cedolare10' ? 10 : profile.customTaxPercent;
      base.incomeTax += base.taxableRentalIncome * rate / 100;
    }
    // Le voci di ricavo personalizzate italiane rappresentano canoni accessori
    // soggetti allo stesso regime. Spese effettive non dedotte dalla cedolare/IRPEF fondiaria.
    return base;
  }
  base.propertyTax = profile.grundsteuerAnnual;
  // La Grundsteuer rimasta al proprietario è sempre deducibile: se automatica, è esclusa dai costi operativi indicati.
  const grundsteuerDeduction = profile.autoDeductGrundsteuer ? base.propertyTax : 0;
  base.operatingDeductionRequested = profile.deductibleOperatingAnnual * index + grundsteuerDeduction + customDeductible;
  base.operatingDeduction = Math.min(profile.deductibleOperatingAnnual * index, operatingCashCosts + base.propertyTax - grundsteuerDeduction)
    + grundsteuerDeduction + customDeductible;
  // Con il piano del mutuo gli interessi sono quelli effettivi dell'anno; altrimenti l'importo inserito.
  base.interestDeduction = input.mortgageInterest ?? Math.min(profile.deductibleInterestAnnual, mortgageCash);
  const afaBasis = profile.buildingTaxBasis + (input.afaBasisExtra ?? 0);
  base.depreciation = Math.min(afaBasis * profile.afaRatePercent / 100,
    Math.max(0, afaBasis - profile.alreadyDepreciated - (year - 1) * afaBasis * profile.afaRatePercent / 100));
  base.taxableRentalIncome = rentReceived + customIncome - base.operatingDeduction - base.interestDeduction - base.depreciation;
  // Perdite riconosciute: compensazione con gli altri redditi dello stesso anno (§2 EStG) e riporto
  // dell'eccedenza agli anni successivi (§10d EStG). Senza riconoscimento le perdite sono ignorate.
  const deltaIncome = profile.allowLossOffset ? base.taxableRentalIncome : Math.max(0, base.taxableRentalIncome);
  let total = profile.otherTaxableIncome + deltaIncome, carry = profile.allowLossOffset ? input.lossCarryforward ?? 0 : 0;
  if (total < 0) { carry -= total; total = 0; } else { const used = Math.min(carry, total); total -= used; carry -= used; }
  base.lossCarryforward = carry; base.assessedIncome = total;
  const before = germanyIncomeTax2026(profile.otherTaxableIncome, profile.jointAssessment);
  const after = germanyIncomeTax2026(total, profile.jointAssessment);
  base.incomeTax = after - before;
  if (profile.applySoli) base.solidarity = germanySoli2026(after, profile.jointAssessment) - germanySoli2026(before, profile.jointAssessment);
  base.churchTax = (after - before) * profile.churchTaxPercent / 100;
  return base;
}

export const FISCAL_SOURCES = {
  italy: [
    { title: 'Agenzia delle Entrate · Guida agli affitti', url: 'https://www.agenziaentrate.gov.it/portale/documents/20143/3015794/GUIDA%2BAFFITTI%2B17%2BOTTOBRE%2BINTERNET%2B%281%29.pdf' },
    { title: 'Agenzia delle Entrate · Locazioni abitative', url: 'https://infoprecompilata.agenziaentrate.gov.it/portale/sl/web/guest/semplificata-mod-fabbricati' },
    { title: 'Agenzia delle Entrate · Cedolare e rendita catastale', url: 'https://def.finanze.it/DocTribFrontend/getPrassiDetail.do?id=%7B228FB61E-DAC6-4403-A1AF-98840C064364%7D' },
    { title: 'MEF · TUIR art. 11 (2026)', url: 'https://def.finanze.it/DocTribFrontend/getArticoloDetailFromResultList.do?codiceOrdinamento=0000000000000110000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000&id=%7BD5368F6F-A959-4AF5-A60F-8CB8BD99E176%7D&idAttoNormativo=%7B31D694E8-4398-4030-873B-FEAF5A6647F9%7D' },
    { title: 'Agenzia delle Entrate · Acquisto della casa', url: 'https://www1.agenziaentrate.gov.it/web_app_entrate/guida_acquisto_casa.html' },
    { title: 'Agenzia delle Entrate · Plusvalenze e Superbonus, circolare 13/E del 2024', url: 'https://dirittobancario.it/wp-content/uploads/2024/06/Circolare-AE-13-giugno-2024-n.-13.pdf' },
    { title: 'Comune di Venezia · Base imponibile IMU', url: 'https://www.comune.venezia.it/it/node/28631' },
    { title: 'Comune di Milano · IMU canone concordato', url: 'https://servizicrm.comune.milano.it/centro-supporto/KA-01874/IMU-calcolo-abitazione-locata-con-canone-concordato' },
  ],
  germany: [
    { title: 'EStG § 32a · Einkommensteuertarif 2026', url: 'https://www.gesetze-im-internet.de/estg/__32a.html' },
    { title: 'EStG § 7 · AfA', url: 'https://www.gesetze-im-internet.de/estg/__7.html' },
    { title: 'EStG § 9 · Werbungskosten', url: 'https://www.gesetze-im-internet.de/estg/__9.html' },
    { title: 'SolzG · Solidaritätszuschlag', url: 'https://www.gesetze-im-internet.de/solzg_1995/BJNR097500993.html' },
    { title: 'BMF · Grundsteuer', url: 'https://www.bundesfinanzministerium.de/Content/DE/FAQ/faq-die-neue-grundsteuer.htm' },
  ],
};
