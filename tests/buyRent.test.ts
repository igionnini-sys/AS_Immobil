import { describe, expect, it } from 'vitest';
import { calculateBuyVsRent, defaultBuyRent, DEFAULT_BUY_RENT, DEFAULT_BUY_RENT_GERMANY, GERMAN_TRANSFER_TAX_2026, parseScenarioInputs, scenarioSection, validateBuyRent, type BuyRentParams } from '@immobil/core';

/** Parametri del foglio Comprare_vs_Affittare.xlsx: l'inquilino non paga il condominio. */
const EXCEL: BuyRentParams = { ...DEFAULT_BUY_RENT, condominio_inquilino: false };
/** Valori calcolati da Excel (foglio Calcolo): esborso proprietario L, inquilino W, ETF Q/AA, patrimoni AB/AC, vantaggio AD, reale AF. */
const EXCEL_ROWS: Record<number, Record<'L' | 'W' | 'Q' | 'AA' | 'AB' | 'AC' | 'AD' | 'AF', number>> = {
  1: { L: 14254.96568622783, W: 18027.5, Q: 11245.03431377217, AA: 90769.02399999999, AB: 93557.0514, AC: 63691.23570199282, AD: -29865.81569800718, AF: 62442.38794313021 },
  2: { L: 14329.96568622783, W: 16350, Q: 23689.730960880846, AA: 106601.317632, AB: 107821.4987952, AC: 86155.73046778946, AD: -21665.768327410537, AF: 82810.19845039355 },
  5: { L: 14564.08628622783, W: 16350, Q: 69156.56223506828, AA: 164163.2179694248, AB: 158842.7949769258, AC: 161982.0845794807, AD: 3139.289602554898, AF: 146712.16464411098 },
  10: { L: 14986.562818561495, W: 16350, Q: 178709.58407967942, AA: 301859.829436225, AB: 277493.4567163364, AC: 322052.6997091291, AD: 44559.242992792686, AF: 264195.384676588 },
  11: { L: 15826.194761208171, W: 24158.2710694547, Q: 206119.99874575576, AA: 329312.3844782999, AB: 299552.72990232153, AC: 359350.89373424376, AD: 59798.163831922226, AF: 289012.6418955927 },
  20: { L: 17076.150501651704, W: 20113.407929913494, Q: 582728.0410612619, AA: 761088.5209152966, AB: 651094.2831977574, AC: 814941.3603072383, AD: 163847.07710948086, AF: 548432.1736508561 },
  25: { L: 18003.90915477606, W: 24518.132033642843, Q: 934201.2224672036, AA: 1136552.9369909752, AB: 945468.4847166713, AC: 1194080.1774374195, AD: 248611.69272074825, AF: 727828.7300339926 },
  26: { L: 5906.181580073026, W: 24518.132033642843, Q: 1033656.1768737511, AA: 1231155.8575315692, AB: 1019521.4917985729, AC: 1284489.608668218, AD: 264968.11686964496, AF: 767584.3817216349 },
  30: { L: 6393.04088507066, W: 24518.132033642843, Q: 1511704.1105453332, AA: 1687553.1905898242, AB: 1375158.823166952, AC: 1708468.2898688887, AD: 333309.4667019367, AF: 943195.6075819074 },
  40: { L: 7793.081165699476, W: 29887.46613770533, Q: 3506801.0264834045, AA: 3524829.6133153266, AB: 2776354.8272285913, AC: 3382033.6632724945, AD: 605678.8360439031, AF: 1531690.629929926 },
};

describe('Comprare o affittare: parità con il foglio Excel', () => {
  const result = calculateBuyVsRent({ ...EXCEL, anni: 40 }, { excelParity: true });
  it('riproduce rata, imposte e costi iniziali', () => {
    expect(result.monthlyPayment).toBeCloseTo(1001.2471405189858, 9);
    expect(result.upfront.registration).toBeCloseTo(1848, 9);
    expect(result.upfront.taxes).toBeCloseTo(2768, 9);
    expect(result.upfront.accessory).toBeCloseTo(17118, 9);
    expect(result.ownerInitial).toBeCloseTo(82118, 9);
    expect(result.tenantDeposit).toBe(4125);
    expect(result.tenantInitialInvestment).toBeCloseTo(77993, 9);
  });
  it.each(Object.entries(EXCEL_ROWS))('anno %s: flussi, portafogli e patrimoni', (year, row) => {
    const y = result.years[Number(year) - 1];
    expect(y.ownerOutflow).toBeCloseTo(row.L, 6);
    expect(y.tenantOutflow).toBeCloseTo(row.W, 6);
    expect(y.ownerPortfolio).toBeCloseTo(row.Q, 4);
    expect(y.tenantPortfolio).toBeCloseTo(row.AA, 4);
    expect(y.tenantWealth).toBeCloseTo(row.AB, 4);
    expect(y.ownerWealth).toBeCloseTo(row.AC, 4);
    expect(y.advantage).toBeCloseTo(row.AD, 4);
    expect(y.ownerWealthReal).toBeCloseTo(row.AF, 4);
  });
  it('il pareggio cade nel quinto anno e il vantaggio resta positivo', () => {
    expect(result.breakEvenYear).toBe(5);
    expect(result.years[3].advantage).toBeLessThan(0);
  });
});

describe('Comprare o affittare: correzioni al foglio', () => {
  const base = { ...EXCEL, anni: 30 };
  it('da privato bollo e tassa ipotecaria sono assorbiti dal registro; con IVA si pagano', () => {
    expect(calculateBuyVsRent(base).upfront.stampAndMortgageFee).toBe(0);
    const vat = calculateBuyVsRent({ ...base, venditore_impresa: true });
    expect(vat.upfront).toMatchObject({ stampAndMortgageFee: 320, registration: 200, vat: 10000, mortgageAndCadastral: 400 });
    // Senza i 320 € iniziali l'inquilino investe lo stesso importo in meno all'inizio.
    expect(calculateBuyVsRent(base).tenantInitialInvestment).toBeCloseTo(77993 - 320, 9);
  });
  it('l’inquilino paga anche le spese condominiali ordinarie, se indicato', () => {
    const without = calculateBuyVsRent(base), withCondo = calculateBuyVsRent({ ...base, condominio_inquilino: true });
    expect(withCondo.years[0].tenantCondo).toBe(1000);
    expect(withCondo.years[0].tenantOutflow - without.years[0].tenantOutflow).toBeCloseTo(1000, 9);
    expect(withCondo.final.advantage).toBeGreaterThan(without.final.advantage);
  });
  it('plusvalenza al 26% se non è abitazione principale e si vende entro 5 anni', () => {
    const r = calculateBuyVsRent({ ...base, abitazione_principale: false, prima_casa: false, rivalutazione_perc: 15, anni: 6 });
    const y5 = r.years[4], gain = y5.propertyValue * 0.97 - r.fiscalCost;
    expect(y5.capitalGainTax).toBeCloseTo(0.26 * gain, 6);
    expect(r.years[5].capitalGainTax).toBe(0);
    // Il costo fiscale esclude i costi del mutuo (notaio del mutuo, perizia, imposta sostitutiva).
    expect(r.fiscalCost).toBeCloseTo(250000 + r.upfront.registration + 100 + 2500 + 250000 * 0.0366 + 15000, 6);
    expect(r.warnings).toEqual(expect.arrayContaining(['br_capital_gain', 'br_not_main_residence']));
    expect(calculateBuyVsRent({ ...base, rivalutazione_perc: 15, anni: 6 }).years[4].capitalGainTax).toBe(0);
  });
  it('senza mutuo niente polizza incendio, costi del mutuo né detrazione interessi', () => {
    const r = calculateBuyVsRent({ ...base, quota_finanziata_perc: 0 });
    expect(r.loan).toBe(0);
    expect(r.upfront.mortgageCosts).toBe(0);
    expect(r.years[0]).toMatchObject({ mortgagePayment: 0, interest: 0, interestDeduction: 0, insurance: 100, debt: 0 });
  });
  it('detrae gli oneri accessori del mutuo anche a tasso zero, solo nell’anno di pagamento', () => {
    const r = calculateBuyVsRent({ ...base, tasso_mutuo_perc: 0, anni: 2 });
    expect(r.years[0].interest).toBe(0);
    expect(r.years[0].interestDeduction).toBeCloseTo((1200 + 1500 + 500) * 0.19, 8);
    expect(r.years[1].interestDeduction).toBe(0);
  });
  it('le minusvalenze ETF non producono crediti d’imposta in vendita', () => {
    // Rendimento negativo e risparmio nullo: entrambi vendono quote in perdita.
    const params = { ...base, rendimento_etf_perc: -10, risparmio_annuo: 0, anni: 3 };
    const corrected = calculateBuyVsRent(params), parity = calculateBuyVsRent(params, { excelParity: true });
    expect(corrected.years[2].tenantPortfolio).toBeLessThan(parity.years[2].tenantPortfolio);
    expect(corrected.warnings).toContain('br_savings_short');
  });
  it('applica il tetto di 96.000 € alla detrazione per ristrutturazione', () => {
    const r = calculateBuyVsRent({ ...base, ristrutturazione: 200000 });
    expect(r.years[0].renovationDeduction).toBeCloseTo(96000 * 0.5 / 10, 9);
    expect(r.years[10].renovationDeduction).toBe(0);
    expect(r.warnings).toContain('br_renovation_cap');
  });
  it('senza cedolare il canone segue l’ISTAT e l’inquilino paga metà registro', () => {
    const r = calculateBuyVsRent({ ...base, cedolare_locatore: false });
    expect(r.years[1].rent).toBeCloseTo(16500 * 1.02, 9);
    expect(r.years[1].tenantRegistration).toBeCloseTo(16500 * 1.02 * 0.01, 9);
    expect(calculateBuyVsRent(base).years[1].rent).toBe(16500);
  });
  it('non applica inflazione extra al risparmio del primo anno e indicizza il trasloco', () => {
    const r = calculateBuyVsRent({ ...base, inflazione_perc: 3, anni_cambio_casa: 5, costo_trasloco: 2000, anni: 6 });
    expect(r.years[0].ownerOutflow + r.years[0].ownerInvested + r.years[0].ownerEtfTax).toBeCloseTo(base.risparmio_annuo, 9);
    expect(r.years[5].agencyAndMoving).toBeCloseTo(r.years[5].rent / 12 * base.mensilita_agenzia_affitto * 1.22 + 2000 * 1.03 ** 5, 9);
  });
  it('applica il minimo di registro di 67 € (33,50 € quota inquilino) al primo anno e ai cambi casa', () => {
    const r = calculateBuyVsRent({ ...base, cedolare_locatore: false, canone_mensile: 200, crescita_canone_perc: 0, anni_cambio_casa: 3, anni: 4 });
    expect(r.years.map(y => y.tenantRegistration)).toEqual([33.5, 24, 24, 33.5]);
  });
  it('gestisce deficit ETF e risalita da quote negative senza bollo o crediti fiscali negativi', () => {
    const itShort = calculateBuyVsRent({ ...base, risparmio_annuo: 5000, quota_finanziata_perc: 80, durata_mutuo_anni: 5, inflazione_perc: 0, rendimento_etf_perc: 7, anni: 12 });
    expect(itShort.warnings).toContain('br_savings_short');
    for (const y of itShort.years) {
      expect(Number.isFinite(y.ownerWealth)).toBe(true);
      expect(y.ownerEtfTax).toBeGreaterThanOrEqual(0);
      const houseNet = y.propertyValue * (1 - base.costi_vendita_perc / 100) - y.debt;
      expect(y.ownerWealth - houseNet).toBeLessThanOrEqual(y.ownerPortfolio + 1e-6);
    }
    // Verifica la transizione da quote negative a positive senza NaN né corruzione del costo medio.
    const recover = calculateBuyVsRent({ ...base, risparmio_annuo: 13000, durata_mutuo_anni: 2, quota_finanziata_perc: 10, inflazione_perc: 0, rendimento_etf_perc: 10, anni: 5 });
    expect(recover.years[1].ownerPortfolio).toBeLessThan(0);
    expect(recover.years[2].ownerPortfolio).toBeGreaterThan(0);
    for (const y of recover.years) {
      expect(Number.isFinite(y.ownerWealth)).toBe(true);
      expect(y.ownerEtfTax).toBeGreaterThanOrEqual(0);
      const houseNet = y.propertyValue * (1 - base.costi_vendita_perc / 100) - y.debt;
      expect(y.ownerWealth - houseNet).toBeLessThanOrEqual(y.ownerPortfolio + 1e-6);
    }
    // Anche nel ramo tedesco la liquidazione di quote negative non deve ridurre il debito con imposte negative.
    const deShort = calculateBuyVsRent({ ...DEFAULT_BUY_RENT_GERMANY, risparmio_annuo: 10000, durata_mutuo_anni: 10, anni: 12 });
    expect(deShort.warnings).toContain('br_savings_short');
    for (const y of deShort.years) {
      expect(Number.isFinite(y.ownerWealth)).toBe(true);
      const houseNet = y.propertyValue * (1 - DEFAULT_BUY_RENT_GERMANY.costi_vendita_perc / 100) - y.debt;
      expect(y.ownerWealth - houseNet).toBeLessThanOrEqual(y.ownerPortfolio + 1e-6);
    }
  });
  it('in Germania applica l’IVA del 19% sull’eventuale agenzia di affitto', () => {
    const deAgency = calculateBuyVsRent({ ...DEFAULT_BUY_RENT_GERMANY, mensilita_agenzia_affitto: 2, anni: 2 });
    expect(deAgency.years[0].agencyAndMoving).toBeCloseTo(1100 * 2 * 1.19, 9);
  });
  it('se il proprietario non resta mai avanti non c’è anno di pareggio', () => {
    expect(calculateBuyVsRent({ ...base, rivalutazione_perc: 0, canone_mensile: 500, anni: 10 }).breakEvenYear).toBeNull();
  });
});

describe('Comprare o affittare: detrazioni italiane', () => {
  const base = { ...DEFAULT_BUY_RENT, anni: 12 };
  it('ricava la percentuale dei lavori da anno di pagamento e abitazione principale', () => {
    const rate = (p: Partial<BuyRentParams>) => calculateBuyVsRent({ ...base, ...p }).renovationRate;
    expect([rate({}), rate({ abitazione_principale: false })]).toEqual([50, 36]);
    expect([rate({ anno_lavori: 2027 }), rate({ anno_lavori: 2027, abitazione_principale: false })]).toEqual([36, 30]);
    expect(rate({ detrazione_lavori_auto: false, detrazione_ristrutturazione_perc: 42 })).toBe(42);
    expect(calculateBuyVsRent({ ...base, anno_lavori: 2027 }).years[0].renovationDeduction).toBeCloseTo(540, 9);
    expect(calculateBuyVsRent({ ...base, anno_lavori: 2027 }).warnings).toContain('br_renovation_2027');
    expect(calculateBuyVsRent(base).warnings).not.toContain('br_renovation_2027');
    expect(calculateBuyVsRent({ ...base, detrazione_lavori_auto: false, abitazione_principale: false }).warnings).toContain('br_renovation_rate');
  });
  it('un nuovo confronto parte dall’anno in corso, fra quelli con aliquota nota', () => {
    const year = (text: string) => defaultBuyRent('italy', new Date(text)).anno_lavori;
    expect([year('2025-06-01'), year('2026-12-16'), year('2027-01-02'), year('2029-01-02')]).toEqual([2026, 2026, 2027, 2027]);
  });
  it('non detrae più dell’IRPEF dovuta', () => {
    // Dipendente a 12.000 EUR: 2.760 di imposta lorda meno 1.955 di detrazione da lavoro. Interessi 760, lavori 750.
    const r = calculateBuyVsRent({ ...base, reddito_imponibile: 12000 });
    expect(r.years[0].interestDeduction).toBeCloseTo(760, 9);
    expect(r.years[0].renovationDeduction).toBeCloseTo(45, 9);
    expect(r.years[0].lostDeductions).toBeCloseTo(705, 9);
    expect(r.warnings).toContain('br_deductions_limited');
    expect(r.warnings).not.toContain('br_deductions_capacity');
    const enough = calculateBuyVsRent(base);
    expect(enough.years.every(y => Math.abs(y.lostDeductions) < 1e-9)).toBe(true);
    expect(enough.warnings).not.toContain('br_deductions_limited');
    const none = calculateBuyVsRent({ ...base, reddito_imponibile: 0 }).years[0];
    expect([none.interestDeduction, none.renovationDeduction]).toEqual([0, 0]);
  });
  it('oltre 75.000 € limita la spesa detraibile secondo reddito e figli a carico', () => {
    const first = (p: Partial<BuyRentParams>) => calculateBuyVsRent({ ...base, ristrutturazione: 96000, reddito_imponibile: 90000, ...p }).years[0];
    // Spesa dell'anno: 9.600 EUR di lavori e 4.000 di interessi. Senza figli il limite è 7.000: si usano i lavori, al 50%.
    expect(first({})).toMatchObject({ interestDeduction: 0, renovationDeduction: 3500 });
    expect(first({}).lostDeductions).toBeCloseTo(5560 - 3500, 9);
    expect(first({ figli_a_carico: 1 }).renovationDeduction).toBeCloseTo(4800, 9);
    expect(first({ figli_a_carico: 1 }).interestDeduction).toBeCloseTo(200 * 0.19, 9);
    expect(first({ figli_a_carico: 3 }).interestDeduction).toBeCloseTo(760, 9);
    expect(first({ reddito_imponibile: 120000 }).renovationDeduction).toBeCloseTo(2000, 9);
    expect(first({ reddito_imponibile: 75000 }).lostDeductions).toBeCloseTo(0, 9);
    // Con una percentuale sotto il 19% conviene tenere prima gli interessi.
    const low = first({ detrazione_lavori_auto: false, detrazione_ristrutturazione_perc: 10 });
    expect(low.interestDeduction).toBeCloseTo(760, 9);
    expect(low.renovationDeduction).toBeCloseTo(300, 9);
  });
  it('oltre 200.000 € riduce la detrazione del mutuo fino a 440 €', () => {
    const first = (income: number) => calculateBuyVsRent({ ...base, reddito_imponibile: income, ristrutturazione: 0 }).years[0];
    expect(first(200000).interestDeduction).toBe(760);
    expect(first(200001).interestDeduction).toBe(320);
    expect(first(200001).lostDeductions).toBe(440);
  });
  it('gli scenari precedenti conservano percentuale inserita e detrazioni senza limiti', () => {
    const legacy: Record<string, unknown> = { ...base, abitazione_principale: false };
    for (const key of ['detrazione_lavori_auto', 'anno_lavori', 'limita_detrazioni', 'reddito_imponibile', 'tipo_reddito', 'figli_a_carico']) delete legacy[key];
    const parsed = parseScenarioInputs(legacy) as BuyRentParams;
    expect(parsed).toMatchObject({ detrazione_lavori_auto: false, limita_detrazioni: false, detrazione_ristrutturazione_perc: 50 });
    expect(calculateBuyVsRent(parsed).years[0].renovationDeduction).toBeCloseTo(750, 9);
    expect(validateBuyRent({ ...base, tipo_reddito: 'altro' })).toEqual([{ field: 'tipo_reddito', code: 'required' }]);
  });
});

describe('Comprare o affittare: Germania', () => {
  const de = { ...DEFAULT_BUY_RENT_GERMANY, anni: 10 };
  const r = calculateBuyVsRent(de);
  it('costi d’acquisto: Grunderwerbsteuer, notaio e Grundbuch, quota acquirente dell’agenzia, Grundschuld', () => {
    expect(r.upfront).toMatchObject({ registration: 0, vat: 0, mortgageAndCadastral: 0, stampAndMortgageFee: 0, mortgageSubstituteTax: 0 });
    expect(r.upfront.transferTax).toBeCloseTo(350000 * 0.065, 9);
    expect(r.upfront.agency).toBeCloseTo(350000 * 0.0357, 9);
    expect(r.upfront.accessory).toBeCloseTo(22750 + 5250 + 800 + 12495, 9);
    expect(r.ownerInitial).toBeCloseTo(350000 - 280000 + 41295 + 15000, 9);
    expect(r.tenantDeposit).toBe(3300);
  });
  it('niente deduzione degli interessi, IMU o plusvalenza; l’inquilino paga le Nebenkosten e il canone cresce ogni anno', () => {
    const y = r.years[1];
    expect(y.interest).toBeGreaterThan(0);
    expect(y).toMatchObject({ interestDeduction: 0, imu: 0, capitalGainTax: 0, tenantRegistration: 0, rentDeduction: 0, renovationDeduction: 0 });
    expect(y.tenantCondo).toBeCloseTo(2400 * 1.02, 9);
    expect(y.insurance).toBeCloseTo(400 * 1.02, 9);
    expect(y.rent).toBeCloseTo(13200 * 1.02, 9);
    // Senza agenzia sull'affitto (Bestellerprinzip) il primo anno non ci sono costi di ingresso.
    expect(r.years[0].agencyAndMoving).toBe(0);
    expect(calculateBuyVsRent({ ...de, abitazione_principale: false, rivalutazione_perc: 15, anni: 3 }).years[2].capitalGainTax).toBe(0);
  });
  it('tassa la Vorabpauschale a inizio dell’anno dopo, con Teilfreistellung e Sparerpauschbetrag', () => {
    // Anno 1: l'inquilino tiene le quote iniziali tutto l'anno; Vorabpauschale = 70% del Basiszins sul valore iniziale.
    const units = r.tenantInitialInvestment / 100, vp = units * 100 * 0.032 * 0.7;
    expect(r.years[0].tenantEtfTax).toBe(0);
    expect(r.years[1].tenantEtfTax).toBeCloseTo(0.26375 * Math.max(0, vp * 0.7 - 1000), 6);
    // Chi compra parte senza quote: nel secondo anno non ha Vorabpauschale da pagare.
    expect(r.years[1].ownerEtfTax).toBe(0);
    const noBase = calculateBuyVsRent({ ...de, basiszins_perc: 0 });
    expect(noBase.years.every(y => y.tenantEtfTax === 0 && y.ownerEtfTax === 0)).toBe(true);
    // Teilfreistellung e Sparerpauschbetrag riducono le imposte e aumentano il patrimonio.
    const noRelief = calculateBuyVsRent({ ...de, teilfreistellung_perc: 0, sparerpauschbetrag: 0 });
    expect(r.final.tenantWealth).toBeGreaterThan(noRelief.final.tenantWealth);
    // Nessun bollo sull'ETF in Germania: senza imposte sulle plusvalenze il patrimonio è il valore delle quote più la cauzione.
    const untaxed = calculateBuyVsRent({ ...de, tassazione_etf_perc: 0 });
    expect(untaxed.final.tenantWealth).toBeCloseTo(untaxed.final.tenantPortfolio + 3300 * 1.02 ** 10, 6);
  });
  it('riduzione §35c per lavori energetici: 7%, 7%, 6% su al massimo 200.000 €', () => {
    const works = calculateBuyVsRent({ ...de, ristrutturazione: 50000, detrazione_ristrutturazione_perc: 20 });
    expect(works.years.slice(0, 4).map(y => y.renovationDeduction)).toEqual([3500, 3500, 3000, 0].map(v => expect.closeTo(v, 9)));
    expect(works.warnings).toContain('br_de_renovation');
    const capped = calculateBuyVsRent({ ...de, ristrutturazione: 300000, detrazione_ristrutturazione_perc: 20 });
    expect(capped.years.slice(0, 3).reduce((s, y) => s + y.renovationDeduction, 0)).toBeCloseTo(40000, 9);
    expect(capped.warnings).toContain('br_de_renovation_cap');
  });
  it('ha le aliquote 2026 dei 16 Land e ignora i campi solo italiani', () => {
    expect(Object.keys(GERMAN_TRANSFER_TAX_2026)).toHaveLength(16);
    expect(GERMAN_TRANSFER_TAX_2026).toMatchObject({ Bayern: 3.5, Bremen: 5.5, Thüringen: 5, 'Nordrhein-Westfalen': 6.5 });
    expect(validateBuyRent({ ...de, prezzo_valore: true, rendita_catastale: 0 })).toEqual([]);
    const italianNoise = calculateBuyVsRent({ ...de, prima_casa: true, cedolare_locatore: true, imu_permille: 10, polizza_incendio: 500, detrazione_affitto: 300, anni_detrazione_affitto: 10 });
    expect(italianNoise.final.advantage).toBeCloseTo(r.final.advantage, 6);
  });
  it('limita la riduzione per lavori energetici al 20% e al massimo di 40.000 €', () => {
    const capped = calculateBuyVsRent({ ...de, ristrutturazione: 200000, detrazione_ristrutturazione_perc: 100 });
    expect(capped.renovationRate).toBe(20);
    expect(capped.years.slice(0, 3).map(y => y.renovationDeduction)).toEqual([14000, 14000, 12000]);
    expect(capped.warnings).toContain('br_de_renovation_cap');
  });
  it('in Germania vende prima le quote ETF più vecchie, con il loro costo fiscale', () => {
    const params = { ...de, prezzo_acquisto: 10000, quota_finanziata_perc: 0, ristrutturazione: 0,
      imposta_trasferimento_perc: 0, notaio_acquisto: 0, agenzia_acquisto_perc: 0, spese_condominiali: 0,
      manutenzione_perc: 0, assicurazione_rc: 0, canone_mensile: 500, mensilita_cauzione: 0,
      risparmio_annuo: 7000, crescita_canone_perc: 50, inflazione_perc: 0, rendimento_etf_perc: 10,
      tassazione_etf_perc: 25, teilfreistellung_perc: 0, basiszins_perc: 0, sparerpauschbetrag: 0, anni: 2 };
    const r = calculateBuyVsRent(params);
    // 100 quote a 100 €, poi 1.000 € investiti a 110 €. Nell'anno 2 servono 2.000 € netti.
    const sold = 2000 / (121 - 0.25 * (121 - 100));
    const oldUnits = 100 - sold, newUnits = 1000 / 110;
    const gross = (oldUnits + newUnits) * 121;
    const taxable = oldUnits * 21 + newUnits * 11;
    expect(r.tenantInitialInvestment).toBe(10000);
    expect(r.years[1].tenantPortfolio).toBeCloseTo(gross, 8);
    expect(r.final.tenantWealth).toBeCloseTo(gross - taxable * 0.25, 8);
    const prepaid = calculateBuyVsRent({ ...params, basiszins_perc: 3.2, sparerpauschbetrag: 100 });
    // Vorabpauschale sull'acquisto iniziale: 224 €, di cui 100 esenti. Costo fiscale delle quote iniziali 102,24 €.
    const vpTax = (224 - 100) * 0.25;
    const taxableOld = 121 - 102.24;
    const soldAfterVp = (2000 + vpTax) / (121 - 0.25 * taxableOld);
    const remainingOld = 100 - soldAfterVp;
    expect(prepaid.final.tenantEtfTax).toBeCloseTo(vpTax, 8);
    expect(prepaid.final.tenantWealth).toBeCloseTo((remainingOld + newUnits) * 121 - (remainingOld * taxableOld + newUnits * 11) * 0.25, 8);
  });
});

describe('Comprare o affittare: validazione', () => {
  it('rifiuta campi mancanti, fuori intervallo o non interi', () => {
    expect(validateBuyRent(DEFAULT_BUY_RENT)).toEqual([]);
    expect(validateBuyRent({ ...DEFAULT_BUY_RENT, anni: 2.5 })).toEqual([{ field: 'anni', code: 'integer' }]);
    expect(validateBuyRent({ ...DEFAULT_BUY_RENT, mensilita_cauzione: 4 })).toEqual([{ field: 'mensilita_cauzione', code: 'range' }]);
    expect(validateBuyRent({ ...DEFAULT_BUY_RENT, prima_casa: 1 })).toEqual([{ field: 'prima_casa', code: 'boolean' }]);
    expect(validateBuyRent({ ...DEFAULT_BUY_RENT, rendita_catastale: 0 })).toEqual([{ field: 'rendita_catastale', code: 'required' }]);
    expect(() => calculateBuyVsRent({ ...DEFAULT_BUY_RENT, prezzo_acquisto: NaN })).toThrow('INVALID_BUY_RENT');
  });
  it('distingue gli input degli scenari e scarta campi estranei', () => {
    const parsed = parseScenarioInputs({ ...DEFAULT_BUY_RENT, extra: 1 });
    expect(parsed).toEqual(DEFAULT_BUY_RENT);
    expect(scenarioSection(parsed)).toBe('buy_rent_italy');
  });
});
