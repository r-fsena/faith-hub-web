import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useFeatureFlags } from '../../context/FeatureFlagContext';
import { normalizeRole } from '../../config/userRoles';
import { eventFinanceError, isEventFinanceAbort, useEventFinanceClient } from './eventFinanceClient';
import type { EventFinanceClientScope } from './eventFinanceClient';
import './EventFinanceSettings.css';

type BindingScope = 'ORGANIZATION' | 'CAMPUS' | 'EVENT';
type Binding = {
  revision: number; recipient_id: string | null; recipient_name: string | null; scope: BindingScope;
  campus_id: string | null; event_id: string | null; inherited: boolean;
  source_scope: BindingScope | null; charges_eligible: boolean;
};
type RecipientOption = { id: string; display_name: string; campus_id: string | null; charges_eligible: boolean; provider_status: string };
interface Props extends EventFinanceClientScope { eventId?: string | null; userRole?: string; organizationWideAllowed?: boolean }
const roleCanManage = (role?: string) => ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'].includes(normalizeRole(role));
const scopeName = (scope: BindingScope | null) => scope === 'EVENT' ? 'evento' : scope === 'CAMPUS' ? 'unidade' : scope === 'ORGANIZATION' ? 'organização' : 'nenhum';

export default function EventFinancialBindingSettings(props: Props) {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  if (isLoading || !props.organizationId || !roleCanManage(props.userRole) || !isFeatureEnabled('events.financial_bindings', false)) return null;
  if (!props.eventId && !props.campusId && normalizeRole(props.userRole) !== 'SUPERADMIN' && !props.organizationWideAllowed) {
    return <section className="event-finance-panel"><h3>Recebedor dos eventos</h3><p className="event-finance-help">Selecione uma unidade para configurar o recebedor dos seus eventos.</p></section>;
  }
  return <BindingPanel key={`${props.organizationId}:${props.campusId || 'organization'}:${props.eventId || 'default'}`} {...props} />;
}

function BindingPanel(props: Props) {
  const { isFeatureEnabled } = useFeatureFlags();
  const salesReleased = isFeatureEnabled('events.split_payments', false) && isFeatureEnabled('events.payment_inbox', false);
  const request = useEventFinanceClient(props);
  const [data, setData] = useState<Binding | null>(null), [recipients, setRecipients] = useState<RecipientOption[]>([]);
  const [selected, setSelected] = useState(''), [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [message, setMessage] = useState('');
  const mounted = useRef(false), pending = useRef(false);
  const path = '/event-finance/bindings';
  const ownScope: BindingScope = props.eventId ? 'EVENT' : props.campusId ? 'CAMPUS' : 'ORGANIZATION';
  const accept = useCallback((body: any) => {
    const next = body?.data;
    if (!next || !Number.isSafeInteger(next.revision) || next.revision < 0 || next.scope !== ownScope
      || (next.event_id || null) !== (props.eventId || null) || (next.campus_id || null) !== props.campusId
      || typeof next.inherited !== 'boolean' || typeof next.charges_eligible !== 'boolean'
      || !(next.recipient_id === null || typeof next.recipient_id === 'string')
      || !Array.isArray(body.recipients) || body.recipients.some((recipient: any) => !recipient || typeof recipient.id !== 'string' || typeof recipient.display_name !== 'string' || typeof recipient.charges_eligible !== 'boolean'
        || !(recipient.campus_id === null || recipient.campus_id === props.campusId))) {
      throw Error('Não foi possível conferir o vínculo financeiro deste escopo. Recarregue os dados.');
    }
    setData(next); setRecipients(body.recipients); setSelected(next.inherited ? '' : next.recipient_id || ''); setAuthorized(false);
  }, [ownScope, props.eventId, props.campusId]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const body = await request(path, { query: { campus_id: props.campusId || 'all', ...(props.eventId ? { event_id: props.eventId } : {}) } });
      if (mounted.current) accept(body);
    } catch (failure) { if (mounted.current && !isEventFinanceAbort(failure)) { setData(null); setRecipients([]); setSelected(''); setAuthorized(false); setError(eventFinanceError(failure)); } }
    finally { if (mounted.current) setLoading(false); }
  }, [request, accept, props.campusId, props.eventId]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!data || pending.current || loading || !authorized) return;
    if (!selected && ownScope === 'ORGANIZATION') { setError('Selecione um recebedor apto para a organização.'); return; }
    if (selected && !recipients.some(recipient => recipient.id === selected && recipient.charges_eligible)) { setError('Selecione um recebedor com credenciamento apto para emitir cobranças.'); return; }
    pending.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const body = await request(path, { method: 'PUT', body: {
        event_id: props.eventId || null, recipient_id: selected || null,
        expected_revision: data.revision, authorization_confirmed: true,
      } });
      if (!mounted.current) return;
      accept(body); setMessage('Vínculo financeiro salvo para novas compras. Pedidos já emitidos mantêm seus dados financeiros.');
    } catch (failure) { if (mounted.current && !isEventFinanceAbort(failure)) { setError(eventFinanceError(failure)); if ((failure as any)?.conflict) { setData(null); setAuthorized(false); } } }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  };
  const disabled = loading || busy || !data;
  return <section className="event-finance-panel" aria-label="Vínculo financeiro dos eventos">
    <header className="event-finance-heading"><div><span className="event-finance-eyebrow">Destino dos recebimentos</span><h3>{props.eventId ? 'Recebedor deste evento' : props.campusId ? 'Recebedor padrão da unidade' : 'Recebedor padrão da organização'}</h3><p>Escolha o titular responsável pelas novas vendas deste escopo.</p></div><button type="button" className="btn-secondary" disabled={loading || busy} onClick={() => void load()}>Recarregar vínculo</button></header>
    {error && <p className="event-finance-feedback error" role="alert">{error}</p>}{message && <p className="event-finance-feedback" role="status">{message}</p>}
    {!salesReleased && <p className="event-finance-help">Novas vendas com split aguardam liberação. O vínculo financeiro pode ser preparado agora.</p>}
    {loading ? <p className="event-finance-help" aria-busy="true">Consultando vínculo financeiro…</p> : data && <>
      <dl className="event-finance-status-grid"><div><dt>Recebedor aplicado</dt><dd>{data.recipient_name || 'Ainda não definido'}</dd></div><div><dt>Origem da definição</dt><dd>{data.inherited ? `Herdado da ${scopeName(data.source_scope)}` : data.recipient_id ? `Definição específica de ${scopeName(ownScope)}` : 'Aguardando configuração'}</dd></div><div><dt>Condição do recebedor</dt><dd>{data.charges_eligible ? 'Apto para emitir cobranças' : 'Vendas pagas aguardam configuração válida'}</dd></div></dl>
      <form onSubmit={save}>
        <fieldset disabled={disabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <div className="event-finance-grid"><label className="event-finance-wide">Recebedor<select value={selected} onChange={event => { setSelected(event.target.value); setAuthorized(false); }}><option value="">{ownScope === 'ORGANIZATION' ? 'Selecione um recebedor apto' : 'Usar a definição herdada'}</option>{recipients.map(recipient => <option key={recipient.id} value={recipient.id} disabled={!recipient.charges_eligible}>{recipient.display_name}{!recipient.charges_eligible ? ' — credenciamento pendente' : ''}</option>)}</select></label></div>
          {recipients.length === 0 && <p className="event-finance-help">Cadastre e conclua o credenciamento de um recebedor no recebimento de eventos antes de configurar novas vendas.</p>}
          <label className="event-finance-consent"><input type="checkbox" required checked={authorized} onChange={event => setAuthorized(event.target.checked)} /><span>Confirmo que este vínculo corresponde ao titular autorizado a receber pelas vendas deste escopo.</span></label>
        </fieldset>
        <div className="event-finance-actions"><button type="submit" className="btn-primary" disabled={disabled || !authorized || (!selected && ownScope === 'ORGANIZATION')}>{busy ? 'Salvando…' : 'Salvar vínculo financeiro'}</button></div>
      </form>
      <p className="event-finance-help">A definição específica do evento prevalece sobre a unidade e a organização. Alterações valem para novos pedidos; o pagamento de pedidos existentes conserva o destino registrado na compra.</p>
    </>}
  </section>;
}
