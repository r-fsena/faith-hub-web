import { useId, useMemo, useState } from 'react';
import { simulateEventSplit } from './eventSplitSimulation';
import './EventSplitSimulator.css';

const currency = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const decimalHundredths = (value: string) => {
  if (!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
};

/** Local hypothetical values only. This component never fetches or saves financial policy. */
export default function EventSplitSimulator() {
  const id = useId();
  const [sale, setSale] = useState('100,00');
  const [rate, setRate] = useState('5,00');
  const [gateway, setGateway] = useState('2,00');
  const [external, setExternal] = useState('0,00');
  const result = useMemo(() => {
    const gross = decimalHundredths(sale), bps = decimalHundredths(rate);
    const deduction = decimalHundredths(gateway), costs = decimalHundredths(external);
    if (gross === null || bps === null || deduction === null || costs === null) return null;
    try { return simulateEventSplit({ gross_cents: gross, platform_fee_bps: bps, gateway_deduction_cents: deduction, external_cost_cents: costs }); }
    catch { return null; }
  }, [sale, rate, gateway, external]);
  return <section className="event-split-simulator" aria-labelledby={`${id}-title`}>
    <div><span className="event-split-eyebrow">Planejamento financeiro</span><h3 id={`${id}-title`}>Simular valores</h3>
      <p>Veja como a comissão e os custos afetam o valor da igreja. Os valores iniciais são exemplos; esta simulação não altera a política de cobrança.</p></div>
    <div className="event-split-fields">
      <label htmlFor={`${id}-sale`}>Venda após descontos (R$)<input id={`${id}-sale`} type="text" inputMode="decimal" maxLength={16} value={sale} onChange={e => setSale(e.target.value)} /></label>
      <label htmlFor={`${id}-rate`}>Comissão simulada (%)<input id={`${id}-rate`} type="text" inputMode="decimal" maxLength={6} value={rate} onChange={e => setRate(e.target.value)} /></label>
      <label htmlFor={`${id}-gateway`}>Tarifa estimada da cobrança (R$)<input id={`${id}-gateway`} type="text" inputMode="decimal" maxLength={16} value={gateway} onChange={e => setGateway(e.target.value)} /></label>
      <label htmlFor={`${id}-external`}>Outros custos da plataforma (R$)<input id={`${id}-external`} type="text" inputMode="decimal" maxLength={16} value={external} onChange={e => setExternal(e.target.value)} /></label>
    </div>
    <div aria-live="polite" aria-atomic="true">
      {!result ? <p className="event-split-notice">Informe valores positivos ou zero, com até duas casas decimais, comissão até 100% e tarifa da cobrança até o valor vendido.</p> : <>
        <dl className="event-split-results">
          <div><dt>Comissão comercial</dt><dd>{currency(result.platform_fee_cents)}</dd></div>
          <div className="event-split-organizer"><dt>Valor devido à igreja</dt><dd>{currency(result.organizer_due_cents)}</dd></div>
          <div><dt>Líquido da cobrança</dt><dd>{currency(result.available_cents)}</dd></div>
          <div><dt>Parcela do Faith Hubs após tarifa</dt><dd>{currency(result.platform_cash_cents)}</dd></div>
          <div><dt>Resultado após outros custos</dt><dd>{currency(result.platform_result_cents)}</dd></div>
        </dl>
        {!result.cash_distribution_feasible ? <p className="event-split-notice">Faltam {currency(result.funding_gap_cents)} para preservar o valor da igreja com os recursos desta venda. A operação precisa de revisão ou complemento financeiro.</p>
          : !result.costs_covered ? <p className="event-split-notice">A distribuição cabe no líquido, mas os demais custos deixam a plataforma com resultado negativo.</p>
          : <p className="event-split-footnote">O valor da igreja considera a comissão sobre a venda. Os custos informados ficam com o Faith Hubs. Tarifas reais e disponibilidade serão conferidas na integração.</p>}
      </>}
    </div>
  </section>;
}
