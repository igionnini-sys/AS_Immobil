/** Comprare casa con mutuo o restare in affitto: confronto fra due famiglie con lo stesso risparmio annuo.
 * Il proprietario paga rata e costi della casa, l'inquilino il canone; ciascuno investe in un ETF ciò che avanza
 * (o vende quote se manca). A ogni anno si confrontano i patrimoni come se tutto venisse liquidato.
 * Modello derivato dal foglio Comprare_vs_Affittare.xlsx, con regole 2026 per Italia e Germania: fonti e limiti in docs/FISCALITA.md.
 */
import { italyDeductibleExpenseCap2026, italyDeductionCapacity2026, italyLeaseRegistrationShare, type ItalyIncomeType } from './fiscal';
import { monthlyMortgagePayment, mortgageBalance } from './mortgage';

export const BUY_RENT_MODEL_VERSION = '1.2.1';
export type BuyRentCountry = 'italy' | 'germany';

export interface BuyRentParams {
  kind: 'buy_rent';
  /** Paese dell'immobile e della residenza: decide imposte d'acquisto, detrazioni, regole dell'affitto e tassazione dell'ETF. */
  country: BuyRentCountry;
  /** Risparmio annuo disponibile per entrambi prima di rata o canone, al valore del primo anno; cresce con l'inflazione. */
  risparmio_annuo: number;
  /** Italia: interessi e lavori si detraggono solo entro l'IRPEF dovuta e il limite di spesa oltre 75.000 EUR di reddito. */
  limita_detrazioni: boolean;
  /** Italia: reddito imponibile annuo di chi detrae, costante nella proiezione, e suo tipo prevalente. */
  reddito_imponibile: number;
  tipo_reddito: ItalyIncomeType;
  figli_a_carico: number;
  prezzo_acquisto: number;
  /** Italia: rendita catastale non rivalutata, base del prezzo-valore e dell'IMU. */
  rendita_catastale: number;
  prima_casa: boolean;
  abitazione_principale: boolean;
  venditore_impresa: boolean;
  prezzo_valore: boolean;
  /** Germania: Grunderwerbsteuer del Land, in percentuale del prezzo. */
  imposta_trasferimento_perc: number;
  /** Notaio dell'atto; in Germania comprende il registro fondiario (Grundbuch). */
  notaio_acquisto: number;
  /** Notaio dell'atto di mutuo; in Germania iscrizione della Grundschuld. */
  notaio_mutuo: number;
  agenzia_acquisto_perc: number;
  perizia_istruttoria: number;
  ristrutturazione: number;
  /** Italia: percentuale di detrazione dei lavori ricavata da anno di pagamento e abitazione principale. */
  detrazione_lavori_auto: boolean;
  /** Italia: anno in cui si pagano i lavori. */
  anno_lavori: number;
  /** Italia: detrazione ristrutturazioni in 10 rate, usata se non è automatica. Germania: riduzione §35c EStG per lavori energetici, in 3 anni. */
  detrazione_ristrutturazione_perc: number;
  rivalutazione_perc: number;
  costi_vendita_perc: number;
  quota_finanziata_perc: number;
  tasso_mutuo_perc: number;
  durata_mutuo_anni: number;
  polizza_incendio: number;
  /** Italia: spese condominiali ordinarie. Germania: Nebenkosten ripartibili, Grundsteuer compresa, pagate anche dall'inquilino. */
  spese_condominiali: number;
  /** Italia: le spese condominiali ordinarie sono pagate anche dall'inquilino. In Germania vale sempre (BetrKV). */
  condominio_inquilino: boolean;
  manutenzione_perc: number;
  /** Italia: assicurazione RC. Germania: Hausgeld non ripartibile sull'inquilino (amministrazione). Solo per chi compra. */
  assicurazione_rc: number;
  imu_permille: number;
  inflazione_perc: number;
  /** Canone mensile; in Germania il canone freddo (Kaltmiete). */
  canone_mensile: number;
  crescita_canone_perc: number;
  /** Italia: il locatore sceglie la cedolare, niente registro né ISTAT fino al cambio di casa. */
  cedolare_locatore: boolean;
  detrazione_affitto: number;
  anni_detrazione_affitto: number;
  mensilita_cauzione: number;
  mensilita_agenzia_affitto: number;
  anni_cambio_casa: number;
  costo_trasloco: number;
  rendimento_etf_perc: number;
  /** Italia: 26%. Germania: Abgeltungsteuer e Soli (26,375%), più l'eventuale Kirchensteuer. */
  tassazione_etf_perc: number;
  /** Germania: Teilfreistellung degli ETF azionari (30%). */
  teilfreistellung_perc: number;
  /** Germania: Basiszins della Vorabpauschale (3,20% nel 2026). */
  basiszins_perc: number;
  /** Germania: Sparerpauschbetrag annuo (1.000 EUR, 2.000 EUR per coppie con dichiarazione congiunta). */
  sparerpauschbetrag: number;
  anni: number;
}
export type BuyRentNumericField = { [K in keyof BuyRentParams]: BuyRentParams[K] extends number ? K : never }[keyof BuyRentParams];
export type BuyRentBooleanField = { [K in keyof BuyRentParams]: BuyRentParams[K] extends boolean ? K : never }[keyof BuyRentParams];

/** Detrazione per ristrutturazioni secondo l'anno di pagamento (art. 16-bis TUIR e art. 16 D.L. 63/2013), legge vigente al 16/12/2026.
 * Il disegno di legge di bilancio 2027 propone di confermare 50% e 36% anche nel 2027: aggiornare la riga solo dopo la pubblicazione. */
export const ITALY_RENOVATION_RATES: Record<number, { main: number; other: number }> = { 2026: { main: 50, other: 36 }, 2027: { main: 36, other: 30 } };
export const ITALY_RENOVATION_YEARS = Object.keys(ITALY_RENOVATION_RATES).map(Number);
export const italyRenovationRate = (year: number, mainResidence: boolean): number => ITALY_RENOVATION_RATES[year][mainResidence ? 'main' : 'other'];

/** Valori di esempio del foglio originale; il canone è il 6,6% lordo annuo del prezzo. */
export const DEFAULT_BUY_RENT: BuyRentParams = {
  kind: 'buy_rent', country: 'italy', risparmio_annuo: 25000,
  limita_detrazioni: true, reddito_imponibile: 35000, tipo_reddito: 'employee', figli_a_carico: 0,
  prezzo_acquisto: 250000, rendita_catastale: 800, prima_casa: true, abitazione_principale: true,
  venditore_impresa: false, prezzo_valore: true, imposta_trasferimento_perc: 0, notaio_acquisto: 2500, notaio_mutuo: 1200,
  agenzia_acquisto_perc: 3.66, perizia_istruttoria: 1500, ristrutturazione: 15000,
  detrazione_lavori_auto: true, anno_lavori: 2026, detrazione_ristrutturazione_perc: 50,
  rivalutazione_perc: 2, costi_vendita_perc: 3,
  quota_finanziata_perc: 80, tasso_mutuo_perc: 3.5, durata_mutuo_anni: 25, polizza_incendio: 150,
  spese_condominiali: 1000, condominio_inquilino: true, manutenzione_perc: 1, assicurazione_rc: 100, imu_permille: 10.6,
  inflazione_perc: 2,
  canone_mensile: 1375, crescita_canone_perc: 2, cedolare_locatore: true, detrazione_affitto: 150, anni_detrazione_affitto: 10,
  mensilita_cauzione: 3, mensilita_agenzia_affitto: 1, anni_cambio_casa: 10, costo_trasloco: 2000,
  rendimento_etf_perc: 7, tassazione_etf_perc: 26, teilfreistellung_perc: 0, basiszins_perc: 0, sparerpauschbetrag: 0, anni: 30,
};
/** Esempio tedesco: casa abitata dal proprietario in Nordrhein-Westfalen, canone freddo pari al 3,8% lordo del prezzo.
 * Notaio e Grundbuch 1,5% del prezzo, quota acquirente dell'agenzia 3,57%, nessuna provvigione sull'affitto (Bestellerprinzip). */
export const DEFAULT_BUY_RENT_GERMANY: BuyRentParams = {
  ...DEFAULT_BUY_RENT, country: 'germany', risparmio_annuo: 30000,
  prezzo_acquisto: 350000, rendita_catastale: 0, prima_casa: false, abitazione_principale: true, venditore_impresa: false, prezzo_valore: false,
  imposta_trasferimento_perc: 6.5, notaio_acquisto: 5250, notaio_mutuo: 800, agenzia_acquisto_perc: 3.57, perizia_istruttoria: 0,
  ristrutturazione: 15000, detrazione_ristrutturazione_perc: 0, costi_vendita_perc: 3.57, durata_mutuo_anni: 30, polizza_incendio: 0,
  spese_condominiali: 2400, condominio_inquilino: true, assicurazione_rc: 400, imu_permille: 0,
  canone_mensile: 1100, cedolare_locatore: false, detrazione_affitto: 0, anni_detrazione_affitto: 0, mensilita_agenzia_affitto: 0,
  tassazione_etf_perc: 26.375, teilfreistellung_perc: 30, basiszins_perc: 3.2, sparerpauschbetrag: 1000,
};
/** Nuovo confronto: in Italia i lavori si ipotizzano pagati nell'anno in corso, fra quelli di cui è nota l'aliquota. */
export const defaultBuyRent = (country: BuyRentCountry, today = new Date()): BuyRentParams => country === 'germany' ? { ...DEFAULT_BUY_RENT_GERMANY }
  : { ...DEFAULT_BUY_RENT, anno_lavori: Math.min(Math.max(today.getFullYear(), ITALY_RENOVATION_YEARS[0]), ITALY_RENOVATION_YEARS[ITALY_RENOVATION_YEARS.length - 1]) };

/** Grunderwerbsteuer 2026 per Land (percentuale del prezzo). Da verificare presso il Ministero delle finanze del Land prima del rogito. */
export const GERMAN_TRANSFER_TAX_2026: Record<string, number> = {
  'Baden-Württemberg': 5, Bayern: 3.5, Berlin: 6, Brandenburg: 6.5, Bremen: 5.5, Hamburg: 5.5, Hessen: 6, 'Mecklenburg-Vorpommern': 6,
  Niedersachsen: 5, 'Nordrhein-Westfalen': 6.5, 'Rheinland-Pfalz': 5, Saarland: 6.5, Sachsen: 5.5, 'Sachsen-Anhalt': 5,
  'Schleswig-Holstein': 6.5, Thüringen: 5,
};

// Percentuali 0–100, IMU in per mille, importi in euro.
export const BUY_RENT_RULES: Record<BuyRentNumericField, { min: number; max: number; integer?: boolean }> = {
  risparmio_annuo: { min: 0, max: 1e9 }, reddito_imponibile: { min: 0, max: 1e9 }, figli_a_carico: { min: 0, max: 20, integer: true },
  anno_lavori: { min: ITALY_RENOVATION_YEARS[0], max: ITALY_RENOVATION_YEARS[ITALY_RENOVATION_YEARS.length - 1], integer: true }, prezzo_acquisto: { min: 5000, max: 1e10 }, rendita_catastale: { min: 0, max: 1e8 },
  imposta_trasferimento_perc: { min: 0, max: 15 },
  notaio_acquisto: { min: 0, max: 1e8 }, notaio_mutuo: { min: 0, max: 1e8 }, agenzia_acquisto_perc: { min: 0, max: 20 },
  perizia_istruttoria: { min: 0, max: 1e8 }, ristrutturazione: { min: 0, max: 1e10 }, detrazione_ristrutturazione_perc: { min: 0, max: 100 },
  rivalutazione_perc: { min: -20, max: 50 }, costi_vendita_perc: { min: 0, max: 20 },
  quota_finanziata_perc: { min: 0, max: 100 }, tasso_mutuo_perc: { min: 0, max: 30 }, durata_mutuo_anni: { min: 1, max: 40, integer: true },
  polizza_incendio: { min: 0, max: 1e7 }, spese_condominiali: { min: 0, max: 1e8 }, manutenzione_perc: { min: 0, max: 20 },
  assicurazione_rc: { min: 0, max: 1e7 }, imu_permille: { min: 0, max: 30 }, inflazione_perc: { min: -5, max: 50 },
  canone_mensile: { min: 0, max: 1e8 }, crescita_canone_perc: { min: -20, max: 50 }, detrazione_affitto: { min: 0, max: 1e5 },
  anni_detrazione_affitto: { min: 0, max: 60, integer: true },
  // La cauzione non può superare tre mensilità: art. 11 L. 392/1978, §551 BGB (tre canoni freddi).
  mensilita_cauzione: { min: 0, max: 3 }, mensilita_agenzia_affitto: { min: 0, max: 12 },
  anni_cambio_casa: { min: 1, max: 60, integer: true }, costo_trasloco: { min: 0, max: 1e7 },
  rendimento_etf_perc: { min: -20, max: 50 }, tassazione_etf_perc: { min: 0, max: 100 },
  teilfreistellung_perc: { min: 0, max: 100 }, basiszins_perc: { min: 0, max: 20 }, sparerpauschbetrag: { min: 0, max: 1e6 },
  anni: { min: 1, max: 60, integer: true },
};
const BOOLEAN_FIELDS: BuyRentBooleanField[] = ['prima_casa', 'abitazione_principale', 'venditore_impresa', 'prezzo_valore', 'condominio_inquilino', 'cedolare_locatore',
  'detrazione_lavori_auto', 'limita_detrazioni'];
/** Campi che contano solo in un Paese: negli altri sono ignorati dal calcolo e nascosti nell'interfaccia. */
export const BUY_RENT_COUNTRY_FIELDS: Record<BuyRentCountry, (keyof BuyRentParams)[]> = {
  italy: ['rendita_catastale', 'prima_casa', 'abitazione_principale', 'venditore_impresa', 'prezzo_valore', 'polizza_incendio',
    'condominio_inquilino', 'imu_permille', 'cedolare_locatore', 'detrazione_affitto', 'anni_detrazione_affitto',
    'detrazione_lavori_auto', 'anno_lavori', 'limita_detrazioni', 'reddito_imponibile', 'tipo_reddito', 'figli_a_carico'],
  germany: ['imposta_trasferimento_perc', 'teilfreistellung_perc', 'basiszins_perc', 'sparerpauschbetrag'],
};
export const buyRentFieldApplies = (field: keyof BuyRentParams, country: BuyRentCountry) =>
  !BUY_RENT_COUNTRY_FIELDS[country === 'italy' ? 'germany' : 'italy'].includes(field);

/** Campi introdotti con la scelta del Paese: le bozze precedenti sono italiane e li ricevono con i valori italiani. */
const LEGACY_FIELDS: (keyof BuyRentParams)[] = ['country', 'imposta_trasferimento_perc', 'teilfreistellung_perc', 'basiszins_perc', 'sparerpauschbetrag'];
/** Campi del modello 1.2.0: gli scenari precedenti conservano la percentuale inserita e le detrazioni senza limiti. */
const LEGACY_DEDUCTIONS: Partial<BuyRentParams> = { detrazione_lavori_auto: false, anno_lavori: 2026, limita_detrazioni: false,
  reddito_imponibile: DEFAULT_BUY_RENT.reddito_imponibile, tipo_reddito: DEFAULT_BUY_RENT.tipo_reddito, figli_a_carico: 0 };
const withLegacy = (data: Record<string, unknown>): Record<string, unknown> => ({ ...LEGACY_DEDUCTIONS,
  ...(data.country === undefined ? Object.fromEntries(LEGACY_FIELDS.map(key => [key, DEFAULT_BUY_RENT[key]])) : {}), ...data });

export interface BuyRentIssue { field: keyof BuyRentParams; code: 'range' | 'integer' | 'boolean' | 'required' }
export function validateBuyRent(value: unknown): BuyRentIssue[] {
  const data = withLegacy(value && typeof value === 'object' ? value as Record<string, unknown> : {});
  const issues: BuyRentIssue[] = [];
  if (data.kind !== 'buy_rent') issues.push({ field: 'kind', code: 'required' });
  if (data.country !== 'italy' && data.country !== 'germany') issues.push({ field: 'country', code: 'required' });
  for (const [field, rule] of Object.entries(BUY_RENT_RULES)) {
    const v = data[field];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < rule.min || v > rule.max) issues.push({ field: field as BuyRentNumericField, code: 'range' });
    else if (rule.integer && !Number.isInteger(v)) issues.push({ field: field as BuyRentNumericField, code: 'integer' });
  }
  if (!['none', 'employee', 'pension', 'self_employed'].includes(data.tipo_reddito as string)) issues.push({ field: 'tipo_reddito', code: 'required' });
  for (const field of BOOLEAN_FIELDS) if (typeof data[field] !== 'boolean') issues.push({ field, code: 'boolean' });
  // Il prezzo-valore usa la rendita: senza rendita non si può calcolare il registro.
  if (data.country === 'italy' && data.prezzo_valore === true && data.venditore_impresa === false && data.rendita_catastale === 0) issues.push({ field: 'rendita_catastale', code: 'required' });
  return issues;
}
export function parseBuyRent(value: unknown): BuyRentParams {
  const issues = validateBuyRent(value);
  if (issues.length) throw new Error(`INVALID_BUY_RENT:${issues.map(i => i.field).join(',')}`);
  const source = withLegacy(value as Record<string, unknown>);
  return Object.fromEntries(Object.keys(DEFAULT_BUY_RENT).map(key => [key, source[key]])) as unknown as BuyRentParams;
}

/** Aliquote e importi fissi 2026. Italia: Agenzia delle Entrate, guide all'acquisto della casa e ai mutui. Germania: GrEStG, EStG, InvStG. */
const RULES = {
  registerFirstHome: 0.02, registerOther: 0.09, registerMinimum: 1000, registerFixedWithVat: 200,
  vatFirstHome: 0.04, vatOther: 0.10,
  mortgageCadastralPrivate: 100, mortgageCadastralWithVat: 400,
  /** Bollo 230 € e tassa ipotecaria 90 €: dovuti con l'IVA, assorbiti dal registro proporzionale (art. 10 c. 3 D.Lgs. 23/2011). */
  stampAndMortgageFeeWithVat: 320,
  coefficientFirstHome: 110, coefficientOther: 120, revaluation: 1.05, imuCoefficient: 160,
  substituteFirstHome: 0.0025, substituteOther: 0.02,
  interestDeductionRate: 0.19, interestDeductionCap: 4000,
  renovationInstalments: 10, renovationCap: 96000,
  /** §35c EStG: 7% nell'anno di fine lavori e nel successivo, 6% nel terzo, su al massimo 200.000 EUR (riduzione massima 40.000 EUR). */
  germanRenovationShares: [0.35, 0.35, 0.30], germanRenovationCap: 200000,
  germanRenovationRate: 20,
  /** Metà del registro del 2% sul canone, a carico dell'inquilino. */
  tenantRegistration: 0.01,
  agencyVatItaly: 1.22, agencyVatGermany: 1.19, etfStampDuty: 0.002,
  /** Plusvalenza su immobili non adibiti ad abitazione principale, venduti entro 5 anni: sostitutiva 26%. */
  capitalGainYears: 5, capitalGainRate: 0.26,
  /** Vorabpauschale: 70% del Basiszins sul valore a inizio anno, al massimo l'aumento di valore dell'anno (§18 InvStG). */
  vorabpauschaleShare: 0.7,
};

export interface BuyRentYear {
  year: number; propertyValue: number;
  mortgagePayment: number; interest: number; debt: number; interestDeduction: number; renovationDeduction: number;
  /** Italia: detrazioni su interessi e lavori perse per IRPEF insufficiente o per il limite di spesa oltre 75.000 EUR. */
  lostDeductions: number;
  condo: number; maintenance: number; insurance: number; imu: number;
  /** Spesa netta dell'anno del proprietario; il risparmio residuo va nell'ETF. */
  ownerOutflow: number; ownerInvested: number; ownerPortfolio: number;
  rent: number; tenantRegistration: number; agencyAndMoving: number; rentDeduction: number; tenantCondo: number;
  tenantOutflow: number; tenantInvested: number; tenantPortfolio: number;
  /** Imposte annue sull'ETF pagate nell'anno: bollo in Italia, imposta sulla Vorabpauschale dell'anno prima in Germania. */
  ownerEtfTax: number; tenantEtfTax: number;
  capitalGainTax: number;
  /** Patrimoni liquidati a fine anno: ETF al netto delle imposte, casa al netto di costi di vendita e debito, cauzione. */
  ownerWealth: number; tenantWealth: number; advantage: number;
  ownerWealthReal: number; tenantWealthReal: number; advantageReal: number;
}
export interface BuyRentResult {
  modelVersion: string; country: BuyRentCountry; warnings: string[];
  /** Percentuale di detrazione dei lavori applicata. */
  renovationRate: number;
  loan: number; monthlyPayment: number;
  upfront: { registration: number; vat: number; mortgageAndCadastral: number; stampAndMortgageFee: number; mortgageSubstituteTax: number;
    transferTax: number; taxes: number; notary: number; agency: number; mortgageCosts: number; accessory: number; accessoryPercent: number };
  ownerInitial: number; tenantDeposit: number; tenantInitialInvestment: number; fiscalCost: number;
  years: BuyRentYear[];
  final: BuyRentYear;
  /** Primo anno da cui il proprietario resta in vantaggio fino all'orizzonte; null se a fine periodo è in svantaggio. */
  breakEvenYear: number | null;
}
/** excelParity riproduce il foglio originale senza le correzioni: serve solo a verificare la conversione. */
export interface BuyRentOptions { excelParity?: boolean }

interface EtfTaxRules { rate: number; stampDuty: number; exemption: number; baseRate: number; allowance: number; signedGain: boolean }
/** Conto italiano: costo medio di carico, bollo annuo e imposta sulle plusvalenze realizzate. */
class EtfAccount {
  units: number; cost = 100;
  constructor(initial: number, private rules: EtfTaxRules) { this.units = initial / 100; }
  /** Imposte da pagare a inizio anno, sottratte dal risparmio dell'anno. */
  startYear(previousPrice: number): number {
    return Math.max(0, this.units) * previousPrice * this.rules.stampDuty;
  }
  /** Acquisto o vendita al prezzo di fine anno; in vendita si incassa al netto dell'imposta sulla plusvalenza. */
  trade(amount: number, price: number) {
    if (amount === 0) return;
    if (amount > 0) {
      if (this.units < 0) {
        this.units += amount / price;
        this.cost = price;
        return;
      }
      const units = this.units + amount / price;
      this.cost = (this.units * this.cost + amount) / units; this.units = units;
      return;
    }
    const needed = -amount;
    if (!this.rules.signedGain) {
      if (this.units <= 0) {
        this.units -= needed / price;
        return;
      }
      const netAvailable = this.liquidation(price);
      if (needed >= netAvailable) {
        this.units = -(needed - netAvailable) / price;
        this.cost = price;
        return;
      }
    }
    const gain = this.rules.signedGain ? price - this.cost : Math.max(0, price - this.cost);
    this.units -= needed / (price - this.rules.rate * gain);
  }
  /** Valore netto se tutto fosse venduto ora. */
  liquidation(price: number): number {
    if (this.units <= 0) return this.units * price;
    const taxable = Math.max(0, price - this.cost) * this.units;
    return this.units * price - this.rules.rate * taxable;
  }
}

/** Conto tedesco: le quote più vecchie sono cedute per prime (§20 c. 4 EStG).
 * Ogni lotto conserva il suo costo fiscale, aumentato delle Vorabpauschalen già conteggiate (§19 InvStG). */
class GermanEtfAccount {
  private lots: { units: number; cost: number; pendingVp: number }[] = [];
  private deficit = 0;
  private allowanceLeft = 0;

  constructor(initial: number, private rules: EtfTaxRules) {
    if (initial > 0) this.lots.push({ units: initial / 100, cost: 100, pendingVp: 0 });
    else this.deficit = -initial / 100;
  }

  get units(): number { return this.lots.reduce((sum, lot) => sum + lot.units, 0) - this.deficit; }

  startYear(): number {
    let taxable = 0;
    for (const lot of this.lots) {
      taxable += lot.units * lot.pendingVp * (1 - this.rules.exemption);
      lot.cost += lot.pendingVp;
      lot.pendingVp = 0;
    }
    this.allowanceLeft = Math.max(0, this.rules.allowance - taxable);
    return this.rules.rate * Math.max(0, taxable - this.rules.allowance);
  }

  private taxablePerUnit(price: number, cost: number): number {
    return Math.max(0, price - cost) * (1 - this.rules.exemption);
  }

  trade(amount: number, price: number) {
    if (amount >= 0) {
      const covered = Math.min(this.deficit, amount / price);
      this.deficit -= covered;
      const purchased = amount / price - covered;
      if (purchased > 0) this.lots.push({ units: purchased, cost: price, pendingVp: 0 });
      return;
    }
    let needed = -amount;
    while (needed > 0 && this.lots.length) {
      const lot = this.lots[0], taxable = this.taxablePerUnit(price, lot.cost);
      const netAvailable = lot.units * price - this.rules.rate * Math.max(0, lot.units * taxable - this.allowanceLeft);
      if (needed >= netAvailable) {
        needed -= netAvailable;
        this.allowanceLeft = Math.max(0, this.allowanceLeft - lot.units * taxable);
        this.lots.shift();
      } else {
        const sold = needed / price * taxable <= this.allowanceLeft
          ? needed / price : (needed - this.rules.rate * this.allowanceLeft) / (price - this.rules.rate * taxable);
        lot.units -= sold;
        if (lot.units <= 0) this.lots.shift();
        this.allowanceLeft = Math.max(0, this.allowanceLeft - sold * taxable);
        needed = 0;
      }
    }
    this.deficit += needed / price;
  }

  endYear(startPrice: number, price: number, unitsAtStart: number) {
    const vp = Math.min(startPrice * this.rules.baseRate * RULES.vorabpauschaleShare, Math.max(0, price - startPrice));
    let held = Math.max(0, unitsAtStart);
    // Gli acquisti sono a fine anno: la Vorabpauschale riguarda le quote già detenute a inizio anno.
    for (const lot of this.lots) {
      const eligible = Math.min(held, lot.units);
      lot.pendingVp = vp * (eligible / lot.units);
      held -= eligible;
    }
  }

  liquidation(price: number): number {
    const taxable = this.lots.reduce((sum, lot) => sum + lot.units * this.taxablePerUnit(price, lot.cost), 0);
    return this.units * price - this.rules.rate * Math.max(0, taxable - this.allowanceLeft);
  }
}

export function calculateBuyVsRent(input: BuyRentParams, options: BuyRentOptions = {}): BuyRentResult {
  const p = parseBuyRent(input), parity = options.excelParity === true, italy = p.country === 'italy';
  const pct = (value: number) => value / 100;
  const inflation = 1 + pct(p.inflazione_perc);
  const rate = pct(p.tasso_mutuo_perc), mortgageYears = p.durata_mutuo_anni;
  const loan = p.prezzo_acquisto * pct(p.quota_finanziata_perc);
  const payment = monthlyMortgagePayment(loan, rate, mortgageYears);
  const plan = { debt: loan, monthlyPayment: payment, months: mortgageYears * 12, monthlyRate: rate / 12 };
  // In Germania il confronto riguarda la casa abitata dal proprietario: nessuna Spekulationssteuer alla vendita (§23 EStG).
  const mainResidence = italy ? p.abitazione_principale : true;

  // Italia: registro proporzionale da privato (prezzo-valore se richiesto), IVA e importi fissi da impresa. Germania: Grunderwerbsteuer.
  const fromPrivate = !p.venditore_impresa;
  const registerBase = fromPrivate && p.prezzo_valore
    ? p.rendita_catastale * RULES.revaluation * (p.prima_casa ? RULES.coefficientFirstHome : RULES.coefficientOther) : p.prezzo_acquisto;
  const registration = !italy ? 0 : fromPrivate ? Math.max(RULES.registerMinimum, registerBase * (p.prima_casa ? RULES.registerFirstHome : RULES.registerOther)) : RULES.registerFixedWithVat;
  const vat = !italy || fromPrivate ? 0 : p.prezzo_acquisto * (p.prima_casa ? RULES.vatFirstHome : RULES.vatOther);
  const mortgageAndCadastral = !italy ? 0 : fromPrivate ? RULES.mortgageCadastralPrivate : RULES.mortgageCadastralWithVat;
  const stampAndMortgageFee = italy && (parity || !fromPrivate) ? RULES.stampAndMortgageFeeWithVat : 0;
  const mortgageSubstituteTax = italy ? loan * (p.prima_casa ? RULES.substituteFirstHome : RULES.substituteOther) : 0;
  const transferTax = italy ? 0 : p.prezzo_acquisto * pct(p.imposta_trasferimento_perc);
  const taxes = registration + vat + mortgageAndCadastral + stampAndMortgageFee + mortgageSubstituteTax + transferTax;
  const mortgageCosts = loan > 0 ? p.notaio_mutuo + p.perizia_istruttoria : 0;
  const agency = p.prezzo_acquisto * pct(p.agenzia_acquisto_perc);
  const accessory = taxes + p.notaio_acquisto + mortgageCosts + agency;
  const ownerInitial = p.prezzo_acquisto - loan + accessory + p.ristrutturazione;
  const tenantDeposit = p.canone_mensile * p.mensilita_cauzione;
  const tenantInitialInvestment = ownerInitial - tenantDeposit;
  // Costo fiscale per la plusvalenza: prezzo, imposte e oneri dell'acquisto e lavori; esclusi i costi del finanziamento.
  const fiscalCost = p.prezzo_acquisto + registration + vat + mortgageAndCadastral + stampAndMortgageFee + transferTax + p.notaio_acquisto + agency + p.ristrutturazione;
  const renovationBase = parity ? p.ristrutturazione : Math.min(p.ristrutturazione, italy ? RULES.renovationCap : RULES.germanRenovationCap);
  const statutoryRate = italyRenovationRate(p.anno_lavori, mainResidence);
  const renovationRate = italy
    ? (p.detrazione_lavori_auto ? statutoryRate : p.detrazione_ristrutturazione_perc)
    : Math.min(p.detrazione_ristrutturazione_perc, RULES.germanRenovationRate);
  // Italia: spesa detraibile dell'anno, interessi dell'abitazione principale e rata dei lavori, e quanto se ne può usare davvero.
  // Il reddito resta costante come le regole. Parte oltre il limite di spesa: il contribuente rinuncia a quella con l'aliquota minore.
  const limited = italy && p.limita_detrazioni && !parity;
  const expenseCap = limited ? italyDeductibleExpenseCap2026(p.reddito_imponibile, p.figli_a_carico) : Infinity;
  const capacity = limited ? italyDeductionCapacity2026(p.tipo_reddito, p.reddito_imponibile) : Infinity;
  // Art. 16-ter c. 5-bis TUIR: riduzione 2026 degli oneri al 19%, con le altre spese personali escluse dal modello.
  const creditReduction = limited && p.reddito_imponibile > 200000 ? 440 : 0;
  const italianDeductions = (year: number, interest: number) => {
    // Oneri accessori del mutuo detraibili nell'anno di pagamento, entro lo stesso tetto degli interessi.
    const loanFees = year === 1 && !parity ? mortgageCosts + mortgageSubstituteTax : 0;
    const interestExpense = mainResidence ? Math.min(interest + loanFees, RULES.interestDeductionCap) : 0;
    const worksExpense = year <= RULES.renovationInstalments ? renovationBase / RULES.renovationInstalments : 0;
    const interestRate = RULES.interestDeductionRate, worksRate = pct(renovationRate);
    const full = interestExpense * interestRate + worksExpense * worksRate;
    const credits = (worksFirst: boolean) => {
      const works = Math.min(worksExpense, worksFirst ? expenseCap : Math.max(0, expenseCap - interestExpense));
      const mortgage = Math.min(interestExpense, worksFirst ? Math.max(0, expenseCap - worksExpense) : expenseCap);
      const interest = Math.max(0, mortgage * interestRate - creditReduction);
      const interestDeduction = Math.min(capacity, interest);
      const renovationDeduction = Math.min(capacity - interestDeduction, works * worksRate);
      return { interestDeduction, renovationDeduction };
    };
    const worksPriority = credits(true), mortgagePriority = credits(false);
    const total = (c: typeof worksPriority) => c.interestDeduction + c.renovationDeduction;
    const { interestDeduction, renovationDeduction } = total(worksPriority) >= total(mortgagePriority) ? worksPriority : mortgagePriority;
    return { interestDeduction, renovationDeduction, lostDeductions: limited ? full - interestDeduction - renovationDeduction : 0 };
  };
  const germanRenovationCredit = (year: number) => renovationBase * pct(renovationRate) * (RULES.germanRenovationShares[year - 1] ?? 0);
  const imu = italy && !mainResidence ? p.rendita_catastale * RULES.revaluation * RULES.imuCoefficient * p.imu_permille / 1000 : 0;
  const tenantPaysCondo = !italy || (p.condominio_inquilino && !parity);

  const etfRules: EtfTaxRules = italy
    ? { rate: pct(p.tassazione_etf_perc), stampDuty: RULES.etfStampDuty, exemption: 0, baseRate: 0, allowance: 0, signedGain: parity }
    : { rate: pct(p.tassazione_etf_perc), stampDuty: 0, exemption: pct(p.teilfreistellung_perc), baseRate: pct(p.basiszins_perc), allowance: p.sparerpauschbetrag, signedGain: false };
  const Account = italy ? EtfAccount : GermanEtfAccount;
  const owner = new Account(0, etfRules), tenant = new Account(tenantInitialInvestment, etfRules);
  let rent = 0, shortfall = tenantInitialInvestment < 0, previousPrice = 100;
  const years: BuyRentYear[] = [];
  for (let year = 1; year <= p.anni; year++) {
    const index = inflation ** (year - 1), budget = p.risparmio_annuo * (parity ? inflation ** year : index);
    const price = 100 * (1 + pct(p.rendimento_etf_perc)) ** year;
    const propertyValue = p.prezzo_acquisto * (1 + pct(p.rivalutazione_perc)) ** year;
    const paying = year <= mortgageYears && loan > 0;
    const mortgagePayment = paying ? payment * 12 : 0;
    const debt = paying ? mortgageBalance(plan, 12 * year) : 0;
    const interest = paying ? Math.max(0, mortgagePayment - (mortgageBalance(plan, 12 * (year - 1)) - debt)) : 0;
    // In Germania gli interessi del mutuo sulla casa abitata non sono deducibili.
    const { interestDeduction, renovationDeduction, lostDeductions } = italy ? italianDeductions(year, interest)
      : { interestDeduction: 0, renovationDeduction: germanRenovationCredit(year), lostDeductions: 0 };
    const condo = p.spese_condominiali * index;
    const maintenance = p.prezzo_acquisto * pct(p.manutenzione_perc) * index;
    // Italia: la polizza incendio e scoppio è richiesta dalla banca solo finché c'è il mutuo. In Germania è nelle Nebenkosten.
    const fireInsured = italy && (parity ? year <= mortgageYears : paying);
    const insurance = (p.assicurazione_rc + (fireInsured ? p.polizza_incendio : 0)) * index;
    const ownerOutflow = mortgagePayment + condo + maintenance + insurance + imu - interestDeduction - renovationDeduction;

    // Italia con cedolare: canone fermo fino al cambio di casa, poi riallineato al mercato. Germania: indicizzato ogni anno.
    const marketRent = p.canone_mensile * 12 * (1 + pct(p.crescita_canone_perc)) ** (year - 1);
    const moving = (year - 1) % p.anni_cambio_casa === 0;
    rent = !italy || !p.cedolare_locatore || moving ? marketRent : rent;
    const tenantRegistration = italy && !p.cedolare_locatore
      ? (parity ? rent * RULES.tenantRegistration : italyLeaseRegistrationShare(rent, moving, false))
      : 0;
    const agencyVat = italy ? RULES.agencyVatItaly : RULES.agencyVatGermany;
    const agencyAndMoving = moving
      ? rent / 12 * p.mensilita_agenzia_affitto * agencyVat + (year > 1 ? p.costo_trasloco * (parity ? 1 : index) : 0)
      : 0;
    const rentDeduction = italy && year <= p.anni_detrazione_affitto ? p.detrazione_affitto : 0;
    const tenantCondo = tenantPaysCondo ? condo : 0;
    const tenantOutflow = rent + tenantRegistration + agencyAndMoving - rentDeduction + tenantCondo;

    const step = (account: EtfAccount | GermanEtfAccount, outflow: number) => {
      const tax = account.startYear(previousPrice), invested = budget - outflow - tax, unitsAtStart = account.units;
      account.trade(invested, price);
      if (account instanceof GermanEtfAccount) account.endYear(previousPrice, price, unitsAtStart);
      if (account.units < 0) shortfall = true;
      return { tax, invested };
    };
    const ownerStep = step(owner, ownerOutflow), tenantStep = step(tenant, tenantOutflow);
    previousPrice = price;

    const saleNet = propertyValue * (1 - pct(p.costi_vendita_perc));
    const capitalGainTax = !parity && !mainResidence && year <= RULES.capitalGainYears
      ? RULES.capitalGainRate * Math.max(0, saleNet - fiscalCost) : 0;
    const tenantWealth = tenant.liquidation(price) + tenantDeposit * inflation ** year;
    const ownerWealth = owner.liquidation(price) + saleNet - debt - capitalGainTax;
    const deflator = inflation ** year;
    years.push({ year, propertyValue, mortgagePayment, interest, debt, interestDeduction, renovationDeduction, lostDeductions, condo, maintenance, insurance, imu,
      ownerOutflow, ownerInvested: ownerStep.invested, ownerPortfolio: owner.units * price, rent, tenantRegistration, agencyAndMoving, rentDeduction, tenantCondo,
      tenantOutflow, tenantInvested: tenantStep.invested, tenantPortfolio: tenant.units * price, ownerEtfTax: ownerStep.tax, tenantEtfTax: tenantStep.tax,
      capitalGainTax, ownerWealth, tenantWealth, advantage: ownerWealth - tenantWealth,
      ownerWealthReal: ownerWealth / deflator, tenantWealthReal: tenantWealth / deflator, advantageReal: (ownerWealth - tenantWealth) / deflator });
  }
  let breakEvenYear: number | null = null;
  for (let i = years.length - 1; i >= 0 && years[i].advantage >= 0; i--) breakEvenYear = years[i].year;

  const warnings: string[] = [];
  if (shortfall) warnings.push('br_savings_short');
  if (italy) {
    if (p.prima_casa && !p.abitazione_principale) warnings.push('br_first_home_residence');
    if (!p.abitazione_principale) warnings.push('br_not_main_residence');
    if (years.some(y => y.capitalGainTax > 0)) warnings.push('br_capital_gain');
    if (p.ristrutturazione > RULES.renovationCap) warnings.push('br_renovation_cap');
    if (p.ristrutturazione > 0) {
      if (p.anno_lavori === 2027 && renovationRate === statutoryRate) warnings.push('br_renovation_2027');
      if (!p.detrazione_lavori_auto && renovationRate > statutoryRate) warnings.push('br_renovation_rate');
    }
    if (!limited && ((p.abitazione_principale && loan > 0) || (p.ristrutturazione > 0 && renovationRate > 0))) warnings.push('br_deductions_capacity');
    if (years.some(y => y.lostDeductions > 0.005)) warnings.push('br_deductions_limited');
  } else if (p.detrazione_ristrutturazione_perc > 0 && p.ristrutturazione > 0) {
    warnings.push('br_de_renovation');
    if (p.ristrutturazione > RULES.germanRenovationCap || p.detrazione_ristrutturazione_perc > RULES.germanRenovationRate) warnings.push('br_de_renovation_cap');
  }
  return { modelVersion: BUY_RENT_MODEL_VERSION, country: p.country, warnings, renovationRate, loan, monthlyPayment: payment,
    upfront: { registration, vat, mortgageAndCadastral, stampAndMortgageFee, mortgageSubstituteTax, transferTax, taxes,
      notary: p.notaio_acquisto, agency, mortgageCosts, accessory, accessoryPercent: accessory / p.prezzo_acquisto * 100 },
    ownerInitial, tenantDeposit, tenantInitialInvestment, fiscalCost, years, final: years[years.length - 1], breakEvenYear };
}
