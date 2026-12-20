// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parseArchive } from '@immobil/storage';
import type { InvestmentParams, ScenarioInputs } from '@immobil/core';
/** Gli input degli scenari sono un'unione: questi test riguardano solo l'investimento in affitto. */
const inv = (inputs: ScenarioInputs) => inputs as InvestmentParams;

import { App } from '../apps/web/src/App';

const mocks = vi.hoisted(() => ({ files: new Map<string, string>(), exportFile: vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined) }));
vi.mock('../apps/web/src/adapters', async () => {
  const { ScenarioRepository } = await import('@immobil/storage');
  return {
    repository: new ScenarioRepository({
      async read(slot: string) { return mocks.files.get(slot) ?? null; },
      async write(slot: string, text: string) { mocks.files.set(slot, text); },
    }),
    exportFile: mocks.exportFile,
    pickAndroidFile: vi.fn(),
  };
});
beforeEach(() => { mocks.files.clear(); mocks.exportFile.mockClear(); });
afterEach(() => cleanup());
/** All'avvio compare la procedura guidata: i flussi dell'interfaccia completa passano dalla modalità esperto. */
const expert = async () => fireEvent.click(await screen.findByRole('button', { name: 'Modalità esperto' }));
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));

describe('Procedura guidata', () => {
  it('calcola e applica la rata del mutuo durante la procedura', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: 'Tipo di simulazione' });
    next(); next(); next(); next();
    fireEvent.click(screen.getByRole('radio', { name: 'Sì, pago una rata' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Importo finanziato/ }), { target: { value: '120000' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Durata finanziamento/ }), { target: { value: '10' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Tasso annuo nominale/ }), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usa nella simulazione' }));
    expect((screen.getByRole('spinbutton', { name: /Rata Mutuo Mensile/ }) as HTMLInputElement).value).toBe('1000');
    next();
    expect(screen.getByRole('heading', { name: 'Durata e mercato' })).toBeTruthy();
  });
  it('guida l’inserimento italiano, blocca i dati incompleti e apre l’interfaccia completa con i risultati', async () => {
    const user = userEvent.setup(); render(<App />);
    await screen.findByRole('heading', { name: 'Tipo di simulazione' });
    await user.click(screen.getByRole('radio', { name: /^Italia/ }));
    next();
    expect(screen.getByRole('heading', { name: 'Immobile e acquisto' })).toBeTruthy();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Valore Immobile/ }), { target: { value: '' } });
    next();
    expect(screen.getByRole('alert').textContent).toMatch(/Correggi i campi evidenziati/);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Valore Immobile/ }), { target: { value: '250000' } });
    next(); next();
    expect(screen.queryByRole('spinbutton', { name: /Tassazione su Affitti/ })).toBeNull();
    next();
    await user.click(screen.getByRole('radio', { name: 'Sì, pago una rata' }));
    next();
    expect(screen.getByRole('alert').textContent).toMatch(/rata mensile maggiore di zero/);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Rata Mutuo Mensile/ }), { target: { value: '600' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Anni Restanti Mutuo/ }), { target: { value: '10' } });
    next();
    expect(screen.getByRole('alert').textContent).toMatch(/debito ancora da rimborsare/);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Debito Residuo Mutuo/ }), { target: { value: '50000' } });
    next(); next();
    expect(screen.getByRole('heading', { name: 'Fiscalità' })).toBeTruthy();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Regime sui canoni' }), 'ordinary');
    next();
    expect(screen.getByRole('heading', { name: 'Riepilogo' })).toBeTruthy();
    expect(screen.getByText('IRPEF ordinaria 2026')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Modifica: Affitto' }));
    expect(screen.getByRole('heading', { name: 'Affitto' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Riepilogo' }));
    expect(screen.getByRole('heading', { name: 'Riepilogo' })).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Nome dello scenario' }), 'Casa guidata');
    await user.click(screen.getByRole('button', { name: 'Calcola e apri l’interfaccia completa' }));
    expect(screen.getByTestId('total-profit').textContent).toContain('€');
    expect(screen.getByRole('button', { name: 'Apri: Casa guidata' })).toBeTruthy();
    expect(screen.getByText('Capitale proprio investito')).toBeTruthy();
    expect(screen.getByText('Tasso annuo implicito (TAN)')).toBeTruthy();
    expect((screen.getByRole('spinbutton', { name: /Valore Immobile/ }) as HTMLInputElement).value).toBe('250000');
    await waitFor(() => {
      const archive = parseArchive(mocks.files.get('archive')!);
      expect(archive.scenarios[0]).toMatchObject({ name: 'Casa guidata' });
      expect(archive.draft!.inputs).toMatchObject({ valore_immobile: 250000, rata_mutuo_mensile: 600, anni_restanti_mutuo: 10, debito_residuo_mutuo: 50000 });
      expect(inv(archive.draft!.inputs).taxProfile).toMatchObject({ country: 'italy', regime: 'ordinary' });
    });
  });
  it('la modalità esperto conserva la bozza se non ci sono modifiche e porta con sé i dati inseriti', async () => {
    const user = userEvent.setup(); const view = render(<App />);
    await expert();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Valore Immobile/ }), { target: { value: '310000' } });
    await waitFor(() => expect(inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).valore_immobile).toBe(310000));
    view.unmount(); render(<App />); await expert();
    expect((screen.getByRole('spinbutton', { name: /Valore Immobile/ }) as HTMLInputElement).value).toBe('310000');
    await user.click(screen.getByRole('button', { name: 'Nuova procedura guidata' }));
    next();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Valore Immobile/ }), { target: { value: '420000' } });
    await expert();
    expect((screen.getByRole('spinbutton', { name: /Valore Immobile/ }) as HTMLInputElement).value).toBe('420000');
    expect(screen.queryByTestId('total-profit')).toBeNull();
  });
  it('si può disattivare all’avvio e riavviare dall’interfaccia completa', async () => {
    const user = userEvent.setup(); const view = render(<App />);
    await expert();
    await user.click(screen.getByRole('checkbox', { name: 'Mostra la procedura guidata all’avvio' }));
    await waitFor(() => expect(parseArchive(mocks.files.get('archive')!).preferences.startWizard).toBe(false));
    view.unmount(); render(<App />);
    await screen.findByRole('button', { name: 'Calcola investimento' });
    expect(screen.queryByRole('button', { name: 'Modalità esperto' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Nuova procedura guidata' }));
    expect(screen.getByRole('heading', { name: 'Tipo di simulazione' })).toBeTruthy();
  });
});

describe('Calcolo rata mutuo', () => {
  it('mostra la rata, rifiuta durate non valide e salva i dati applicati allo scenario', async () => {
    render(<App />); await expert();
    fireEvent.click(screen.getByText('Mutuo e calcolo rata'));
    const apply = screen.getByRole('button', { name: 'Usa nella simulazione' }) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Importo finanziato/ }), { target: { value: '150000' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Durata finanziamento/ }), { target: { value: '0' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Tasso annuo nominale/ }), { target: { value: '3.5' } });
    expect(apply.disabled).toBe(true);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Durata finanziamento/ }), { target: { value: '25' } });
    expect(screen.getByText('750,94 €')).toBeTruthy();
    expect(screen.getByText('75.280,61 €')).toBeTruthy();
    expect(apply.disabled).toBe(false);
    fireEvent.click(apply);
    fireEvent.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByText('Tasso annuo implicito (TAN)')).toBeTruthy();
    await waitFor(() => {
      const draft = inv(parseArchive(mocks.files.get('archive')!).draft!.inputs);
      expect(draft.debito_residuo_mutuo).toBe(150000);
      expect(draft.anni_restanti_mutuo).toBe(25);
      expect(draft.rata_mutuo_mensile).toBeCloseTo(750.935355389, 8);
    });
  });
});

describe('Comprare o affittare', () => {
  it('ha un percorso proprio nella procedura guidata e salva lo scenario', async () => {
    const user = userEvent.setup(); render(<App />);
    await screen.findByRole('heading', { name: 'Tipo di simulazione' });
    await user.click(screen.getByRole('radio', { name: /^Comprare o affittare in Italia/ }));
    next();
    expect(screen.getByRole('heading', { name: 'Casa e acquisto' })).toBeTruthy();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Prezzo di acquisto/ }), { target: { value: '' } });
    next();
    expect(screen.getByRole('alert').textContent).toMatch(/Correggi i campi evidenziati/);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Prezzo di acquisto/ }), { target: { value: '300000' } });
    next();
    expect(screen.getByRole('heading', { name: 'Mutuo' })).toBeTruthy();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Quota finanziata/ }), { target: { value: '0' } });
    // Senza mutuo i campi del finanziamento non servono.
    expect(screen.queryByRole('spinbutton', { name: /Tasso annuo nominale/ })).toBeNull();
    next(); next(); next();
    expect(screen.getByRole('heading', { name: 'Risparmio e investimento' })).toBeTruthy();
    next();
    expect(screen.getByRole('heading', { name: 'Riepilogo' })).toBeTruthy();
    expect(screen.getAllByText('300.000,00 €').length).toBeGreaterThan(0);
    await user.type(screen.getByRole('textbox', { name: 'Nome dello scenario' }), 'Casa in contanti');
    await user.click(screen.getByRole('button', { name: 'Calcola e apri l’interfaccia completa' }));
    expect(screen.getByTestId('br-advantage').textContent).toContain('€');
    expect(screen.getByRole('button', { name: 'Apri: Casa in contanti' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Patrimonio di chi compra e di chi affitta/ })).toBeTruthy();
    await waitFor(() => {
      const archive = parseArchive(mocks.files.get('archive')!);
      expect(archive.preferences.section).toBe('buy_rent_italy');
      expect(archive.draft!.inputs).toMatchObject({ kind: 'buy_rent', country: 'italy', prezzo_acquisto: 300000, quota_finanziata_perc: 0 });
      expect(archive.scenarios[0]).toMatchObject({ name: 'Casa in contanti', modelVersion: '1.2.1' });
    });
  });
  it('calcola la percentuale dei lavori e limita le detrazioni al reddito indicato', async () => {
    const user = userEvent.setup(); render(<App />); await expert();
    await user.click(await screen.findByRole('button', { name: 'Comprare o affittare' }));
    const year = () => screen.getByRole('combobox', { name: /Anno di pagamento dei lavori/ });
    await user.selectOptions(year(), '2027');
    expect(year().textContent).toContain('2027 · 36');
    await user.click(screen.getByRole('checkbox', { name: /Sarà l’abitazione principale/ }));
    expect(year().textContent).toContain('2027 · 30');
    await user.click(screen.getByRole('checkbox', { name: /Sarà l’abitazione principale/ }));
    expect(screen.queryByRole('spinbutton', { name: /Detrazione ristrutturazione/ })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: /Figli a carico/ })).toBeNull();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Reddito imponibile di chi detrae/ }), { target: { value: '90000' } });
    expect(screen.getByRole('spinbutton', { name: /Figli a carico/ })).toBeTruthy();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Reddito imponibile di chi detrae/ }), { target: { value: '10000' } });
    await user.click(screen.getByRole('button', { name: 'Calcola il confronto' }));
    expect(screen.getByText(/Una parte delle detrazioni su interessi, oneri del mutuo e lavori va persa/)).toBeTruthy();
    expect(screen.getByText(/lavori pagati nel 2027 è usata la legge vigente/)).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Detrazioni perse' })).toBeTruthy();
    // Senza calcolo automatico torna la percentuale inserita; senza limite spariscono i dati sul reddito.
    await user.click(screen.getByRole('checkbox', { name: /Calcola la percentuale di detrazione/ }));
    expect(screen.getByRole('spinbutton', { name: /Detrazione ristrutturazione/ })).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /Limita le detrazioni/ }));
    expect(screen.queryByRole('spinbutton', { name: /Reddito imponibile di chi detrae/ })).toBeNull();
  });
  it('è un’area separata con bozza, scenari ed export propri', async () => {
    const user = userEvent.setup(); const view = render(<App />); await expert();
    await user.click(await screen.findByRole('button', { name: 'Comprare o affittare' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Canone mensile iniziale/ }), { target: { value: '1500' } });
    await user.click(screen.getByRole('checkbox', { name: /Il proprietario di casa sceglie la cedolare/ }));
    await user.click(screen.getByRole('button', { name: 'Calcola il confronto' }));
    expect(screen.getByTestId('br-break-even').textContent).toMatch(/Anno \d+|Mai/);
    expect(screen.getByText('Costi iniziali dell’acquisto')).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Nome dello scenario' }), 'Affitto 1500');
    await user.click(screen.getByRole('button', { name: 'Salva scenario' }));
    await user.click(screen.getByRole('button', { name: 'Investimento in affitto' }));
    expect(screen.queryByRole('button', { name: 'Germania' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Generale' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('button', { name: 'Apri: Affitto 1500' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Calcola investimento' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Comprare o affittare' }));
    expect((screen.getByRole('spinbutton', { name: /Canone mensile iniziale/ }) as HTMLInputElement).value).toBe('1500');
    // Attende il salvataggio successivo al ritorno nell'area: sezione e scenario devono essere entrambi nell'archivio.
    await waitFor(() => {
      const saved = parseArchive(mocks.files.get('archive')!);
      expect(saved.preferences.section).toBe('buy_rent_italy');
      expect(saved.scenarios.map(s => s.name)).toContain('Affitto 1500');
      expect(saved.sectionDrafts.generic).not.toBeNull();
    });
    view.unmount(); render(<App />); await expert();
    expect((await screen.findByRole('spinbutton', { name: /Canone mensile iniziale/ }) as HTMLInputElement).value).toBe('1500');
    await user.click(screen.getByRole('button', { name: 'Apri: Affitto 1500' }));
    expect(screen.getByTestId('br-advantage')).toBeTruthy();
    expect(screen.queryByText(/modello precedente/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /Esporta archivio/ }));
    const exported = parseArchive(mocks.exportFile.mock.calls[0][0]);
    expect(exported.sectionDrafts.buy_rent_italy!.inputs).toMatchObject({ canone_mensile: 1500, cedolare_locatore: false });
    expect(exported.sectionDrafts.generic).not.toBeNull();
  });

  it('in Germania usa Grunderwerbsteuer del Land e regole tedesche, con bozza separata', async () => {
    const user = userEvent.setup(); render(<App />);
    await screen.findByRole('heading', { name: 'Tipo di simulazione' });
    await user.click(screen.getByRole('radio', { name: /^Comprare o affittare in Germania/ }));
    next();
    expect(screen.queryByRole('spinbutton', { name: /Rendita catastale/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /prima casa/ })).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: /Land/ }), 'Bayern');
    expect((screen.getByRole('spinbutton', { name: /Grunderwerbsteuer/ }) as HTMLInputElement).value).toBe('3.5');
    next(); next(); next();
    expect(screen.getByRole('spinbutton', { name: /Canone freddo mensile/ })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /cedolare/ })).toBeNull();
    next();
    expect(screen.getByRole('spinbutton', { name: /Sparerpauschbetrag/ })).toBeTruthy();
    next();
    await user.click(screen.getByRole('checkbox', { name: 'Salva anche come scenario con nome' }));
    await user.click(screen.getByRole('button', { name: 'Calcola e apri l’interfaccia completa' }));
    expect(screen.getByTestId('br-advantage').textContent).toContain('€');
    expect(screen.getAllByText('Grunderwerbsteuer').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Germania' }).getAttribute('aria-current')).toBe('page');
    await waitFor(() => expect(parseArchive(mocks.files.get('archive')!).sectionDrafts.buy_rent_germany!.inputs).toMatchObject({ country: 'germany', imposta_trasferimento_perc: 3.5 }));
    await user.click(screen.getByRole('button', { name: 'Italia' }));
    expect(screen.getByRole('spinbutton', { name: /Rendita catastale/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Germania' }));
    expect((screen.getByRole('spinbutton', { name: /Grunderwerbsteuer/ }) as HTMLInputElement).value).toBe('3.5');
  });
});

describe('Flussi UI', () => {
  it('salva i dati dello sfitto e mostra il reddito imponibile separato dalla cedolare', async () => {
    const user = userEvent.setup(); render(<App />); await expert();
    await screen.findByRole('button', { name: 'Italia' });
    await user.click(screen.getByRole('button', { name: 'Italia' }));
    await user.selectOptions(screen.getByRole('combobox', { name: /Durante lo sfitto/ }), 'yes');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Aliquota IMU durante lo sfitto/ }), { target: { value: '9.5' } });
    await user.click(screen.getByRole('checkbox', { name: /Nuovo contratto a ogni intervallo/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: /Tipo prevalente dell’altro reddito/ }), 'pension');
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByText('Imponibile sfitto IRPEF')).toBeTruthy();
    expect(screen.getByText('di cui detrazioni perse')).toBeTruthy();
    await waitFor(() => expect(inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).taxProfile).toMatchObject({
      vacantSameMunicipality: 'yes', imuVacantRatePermille: 9.5, renegotiateRent: true, otherIncomeType: 'pension',
    }));
  });
  it('mantiene bozze e scenari italiani e tedeschi separati, anche dopo riapertura ed export', async () => {
    const user = userEvent.setup(); const view = render(<App />); await expert();
    await screen.findByRole('button', { name: 'Italia' });
    await user.click(screen.getByRole('button', { name: 'Italia' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Rendita catastale non rivalutata/ }), { target: { value: '900' } });
    await user.type(screen.getByRole('textbox', { name: 'Nome dello scenario' }), 'Casa Italia');
    await user.click(screen.getByRole('button', { name: 'Salva scenario' }));
    await waitFor(() => expect(inv(parseArchive(mocks.files.get('archive')!).scenarios[0].inputs).taxProfile?.country).toBe('italy'));
    await user.click(screen.getByRole('button', { name: 'Germania' }));
    expect(screen.queryByRole('button', { name: 'Apri: Casa Italia' })).toBeNull();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Altro reddito imponibile/ }), { target: { value: '60000' } });
    await user.click(screen.getByRole('button', { name: 'Italia' }));
    expect((screen.getByRole('spinbutton', { name: /Rendita catastale non rivalutata/ }) as HTMLInputElement).value).toBe('900');
    await user.click(screen.getByRole('button', { name: 'Germania' }));
    await waitFor(() => expect(parseArchive(mocks.files.get('archive')!).preferences.section).toBe('germany'));
    view.unmount(); render(<App />); await expert();
    const income = await screen.findByRole('spinbutton', { name: /Altro reddito imponibile/ });
    expect((income as HTMLInputElement).value).toBe('60000');
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByText(/Il carico fiscale del tuo scenario/)).toBeTruthy();
    expect(screen.queryByText(/Calcolo semplificato basato sul valore/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /Esporta archivio/ }));
    const archive = parseArchive(mocks.exportFile.mock.calls[0][0]);
    expect(inv(archive.sectionDrafts.italy!.inputs).taxProfile?.country).toBe('italy');
    expect(inv(archive.sectionDrafts.germany!.inputs).taxProfile?.country).toBe('germany');
  });
  it('richiede i requisiti del 10% prima di calcolare e permette voci personalizzate', async () => {
    const user = userEvent.setup(); render(<App />); await expert();
    await screen.findByRole('button', { name: 'Italia' });
    await user.click(screen.getByRole('button', { name: 'Italia' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Regime sui canoni' }), 'cedolare10');
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.queryByTestId('total-profit')).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: /Confermo i requisiti/ }));
    fireEvent.click(screen.getByText('Voci annuali personalizzate (0/30)'));
    await user.click(screen.getByRole('button', { name: 'Aggiungi voce' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Importo annuo (€)' }), { target: { value: '1200' } });
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByTestId('total-profit')).toBeTruthy();
    await waitFor(() => expect(inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).taxProfile!.customFlows[0].annualAmount).toBe(1200));
  });
  it('mostra i versamenti aggiuntivi e nasconde il CAGR quando i canoni non bastano', async () => {
    const user = userEvent.setup(); render(<App />); await expert();
    await user.click(await screen.findByRole('button', { name: 'Calcola investimento' }));
    expect(screen.queryByTestId('later-contributions')).toBeNull();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Affitto Lordo Mensile/ }), { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByTestId('later-contributions').textContent).toContain('€');
    expect(screen.getByTestId('portfolio-contributed').textContent).toContain('€');
    expect(screen.getByText('CAGR nominale').parentElement!.textContent).toContain('—');
    expect(screen.getByText(/oltre al capitale iniziale servono altri versamenti/)).toBeTruthy();
  });
  it('calcola, segnala risultati obsoleti, salva uno scenario e lo ritrova alla riapertura', async () => {
    const user = userEvent.setup(); const view = render(<App />); await expert();
    await screen.findByRole('button', { name: 'Calcola investimento' });
    await user.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.getByTestId('total-profit').textContent).toContain('€');
    expect(screen.getByRole('region', { name: 'Confronto con un portafoglio teorico' })).toBeTruthy();
    const gap = screen.getByTestId('portfolio-gap').textContent;
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Rendimento annuo azioni (%)' }), { target: { value: '1' } });
    expect(screen.getByTestId('portfolio-gap').textContent).not.toBe(gap);
    expect(screen.getByText(/Calcolo semplificato basato sul valore/)).toBeTruthy();
    const rent = screen.getByRole('spinbutton', { name: /Affitto Lordo Mensile/ });
    fireEvent.change(rent, { target: { value: '1500' } });
    expect(screen.getByText(/Hai modificato i parametri/)).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Nome dello scenario' }), 'Casa Milano');
    await user.click(screen.getByRole('button', { name: 'Salva scenario' }));
    await waitFor(() => expect(parseArchive(mocks.files.get('archive')!).scenarios[0].name).toBe('Casa Milano'));
    expect(inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).affitto_lordo).toBe(18000);
    view.unmount(); render(<App />); await expert();
    const restored = await screen.findByRole('spinbutton', { name: /Affitto Lordo Mensile/ });
    expect((restored as HTMLInputElement).value).toBe('1500');
    expect(screen.getByRole('button', { name: 'Apri: Casa Milano' })).toBeTruthy();
  });
  it('cambia lingua, mantiene lo scenario e produce un archivio JSON esportabile', async () => {
    const user = userEvent.setup(); render(<App />); await expert();
    await screen.findByRole('combobox', { name: 'Lingua' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Lingua' }), 'en');
    await user.click(screen.getByRole('button', { name: 'Calculate investment' }));
    expect(screen.getByText('The future of your investment')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Export archive/ }));
    expect(mocks.exportFile).toHaveBeenCalledOnce();
    expect(parseArchive(mocks.exportFile.mock.calls[0][0]).preferences.language).toBe('en');
  });
  it('un campo vuoto impedisce calcoli e non sostituisce la bozza precedente', async () => {
    render(<App />); await expert();
    const input = await screen.findByRole('spinbutton', { name: /Valore Immobile/ });
    await waitFor(() => expect(mocks.files.has('archive')).toBe(true));
    const original = inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).valore_immobile;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calcola investimento' }));
    expect(screen.queryByTestId('total-profit')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(inv(parseArchive(mocks.files.get('archive')!).draft!.inputs).valore_immobile).toBe(original);
  });
  it('un archivio corrotto sospende le scritture e mostra un errore leggibile', async () => {
    mocks.files.set('archive', '{broken');
    render(<App />);
    await screen.findByText(/Impossibile leggere l’archivio/);
    expect((screen.getByRole('button', { name: 'Salva scenario' }) as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.files.get('archive')).toBe('{broken');
  });
});
