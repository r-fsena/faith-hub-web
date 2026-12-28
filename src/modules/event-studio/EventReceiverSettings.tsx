import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useFeatureFlags } from '../../context/FeatureFlagContext';
import { normalizeRole } from '../../config/userRoles';
import { getAuthHeaders } from '../../services/apiClient';
import EventSplitSimulator from './EventSplitSimulator';
import EventRecipientOnboarding from './EventRecipientOnboarding';
import EventFinancialBindingSettings from './EventFinancialBindingSettings';
import './EventReceiverSettings.css';

const FINANCIAL_ROLES = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'];
const API_URL = import.meta.env.VITE_API_URL || 'https://usl72lj2m5.execute-api.us-east-2.amazonaws.com';

type Campus = { id: string; name: string };
type Recipient = {
  id: string;
  organization_id: string;
  campus_id: string | null;
  environment: string;
  display_name: string;
  tax_id_masked: string;
  bank_account: {
    bank_code: string;
    owner_name_masked: string;
    owner_document_masked: string;
    agency_masked: string;
    account_masked: string;
    account_type: 'CHECKING' | 'SAVINGS';
  };
  revision: number;
  status: 'DRAFT' | 'SUBMITTED';
  provider_status: 'NOT_PROVISIONED';
  payouts_enabled: false;
  submitted_at: string | null;
};

interface Props {
  organizationId: string;
  campusId?: string;
  campuses?: Campus[];
  userRole?: string;
  canManageOrganizationRecipients?: boolean;
}

type RecipientForm = {
  campus_id: string;
  display_name: string;
  tax_id: string;
  owner_name: string;
  bank_code: string;
  agency: string;
  account: string;
  account_digit: string;
  account_type: 'CHECKING' | 'SAVINGS';
  consent: boolean;
};

const documentValue = (value: string) => value.replace(/[\s./-]/g, '').toUpperCase();
const initialForm = (campusId: string, canManageOrganization: boolean): RecipientForm => ({
  campus_id: campusId !== 'all' ? campusId : canManageOrganization ? 'organization' : '',
  display_name: '', tax_id: '', owner_name: '', bank_code: '', agency: '', account: '', account_digit: '',
  account_type: 'CHECKING', consent: false,
});
const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

/** Financial data is only requested inside the canonical role and flag boundary. */
export default function EventReceiverSettings(props: Props) {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  const role = normalizeRole(props.userRole);
  if (isLoading || !props.organizationId || !FINANCIAL_ROLES.includes(role) || !isFeatureEnabled('events.receiver_registry', false)) return null;
  const campus = props.campusId || 'all';
  const organizationAccess = role === 'SUPERADMIN' || props.canManageOrganizationRecipients === true;
  // Remounting erases sensitive fields and in-flight state before another tenant is rendered.
  return <ReceiverPanel key={`${props.organizationId}:${campus}:${organizationAccess}`} {...props} campusId={campus} canManageOrganizationRecipients={organizationAccess} />;
}

function ReceiverPanel({ organizationId, campusId = 'all', campuses = [], canManageOrganizationRecipients = false, userRole }: Props) {
  const { isFeatureEnabled } = useFeatureFlags();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Recipient | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => initialForm(campusId, canManageOrganizationRecipients));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [onboardingRecipient, setOnboardingRecipient] = useState<Recipient | null>(null);
  const mounted = useRef(false);
  const writePending = useRef(false);
  const requests = useRef(new Set<AbortController>());
  const formHeading = useRef<HTMLHeadingElement>(null);

  const request = useCallback(async (method: string, suffix = '', payload?: unknown) => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      const writeCampus = payload && typeof payload === 'object' && 'campus_id' in payload ? (payload as { campus_id: string | null }).campus_id : undefined;
      const headerCampus = method === 'GET' ? (campusId === 'all' ? null : campusId) : writeCampus;
      const headers = await getAuthHeaders({
        'x-organization-id': organizationId,
        ...(headerCampus ? { 'x-campus-id': headerCampus } : {}),
      });
      if (controller.signal.aborted) throw new DOMException('Request cancelled', 'AbortError');
      const query = new URLSearchParams({ organization_id: organizationId, ...(method === 'GET' ? { campus_id: campusId } : {}) });
      const response = await fetch(`${API_URL}/event-recipients${suffix}?${query}`, {
        method, headers, signal: controller.signal, cache: 'no-store',
        ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
      });
      let body;
      try { body = await response.json(); }
      catch { throw Error('Não foi possível consultar os dados de recebimento. Tente novamente.'); }
      if (!response.ok) {
        const locked = response.status === 409 && body?.code === 'RECIPIENT_ONBOARDING_LOCKED';
        const failure = new Error(locked
          ? 'Este recebedor já iniciou o credenciamento. Alterações do titular e da conta precisam de atualização assistida. Os dados foram preservados.'
          : response.status === 409
          ? 'Este cadastro foi atualizado por outra pessoa. Recarregue os dados antes de continuar.'
          : typeof body?.message === 'string' ? body.message : 'Não foi possível concluir o cadastro de recebimento.');
        Object.assign(failure, { conflict: response.status === 409 && !locked, locked });
        throw failure;
      }
      return body;
    } catch (failure) {
      if (failure instanceof TypeError) throw Error('Não foi possível conectar ao serviço de recebimento. Tente novamente.');
      throw failure;
    } finally { requests.current.delete(controller); }
  }, [organizationId, campusId]);

  const clearForm = useCallback(() => {
    setForm(initialForm(campusId, canManageOrganizationRecipients));
    setEditing(null);
    setFormOpen(false);
  }, [campusId, canManageOrganizationRecipients]);

  const load = useCallback(async () => {
    setLoading(true); setError(''); setConflict(false);
    try {
      const body = await request('GET');
      const validRecipient = (record: Recipient | null): record is Recipient => !!record &&
        typeof record.id === 'string' && record.organization_id === organizationId &&
        (record.campus_id === null || typeof record.campus_id === 'string') &&
        (campusId === 'all' || record.campus_id === campusId) &&
        (canManageOrganizationRecipients || record.campus_id !== null) &&
        typeof record.display_name === 'string' && typeof record.tax_id_masked === 'string' &&
        Number.isSafeInteger(record.revision) && ['DRAFT', 'SUBMITTED'].includes(record.status) &&
        !!record.bank_account && ['bank_code', 'agency_masked', 'account_masked'].every(key => typeof record.bank_account[key as keyof Recipient['bank_account']] === 'string') &&
        ['CHECKING', 'SAVINGS'].includes(record.bank_account.account_type);
      if (!Array.isArray(body?.data) || !body.data.every(validRecipient)) throw Error('Não foi possível carregar os cadastros de recebimento. Recarregue para tentar novamente.');
      if (!mounted.current) return;
      setRecipients(body.data); setLoaded(true);
    } catch (failure) {
      if (isAbort(failure) || !mounted.current) return;
      setLoaded(false); setError((failure as Error).message);
    } finally { if (mounted.current) setLoading(false); }
  }, [request, organizationId, campusId, canManageOrganizationRecipients]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const activeRequests = requests.current;
    return () => { mounted.current = false; for (const controller of activeRequests) controller.abort(); };
  }, [load]);

  useEffect(() => { if (formOpen) formHeading.current?.focus(); }, [formOpen, editing]);

  const change = <K extends keyof RecipientForm>(field: K, value: RecipientForm[K]) => setForm(current => ({ ...current, [field]: value }));
  const open = (recipient?: Recipient) => {
    setError(''); setMessage(''); setConflict(false);
    setEditing(recipient || null);
    setForm({
      ...initialForm(campusId, canManageOrganizationRecipients),
      ...(recipient ? { campus_id: recipient.campus_id || 'organization', display_name: recipient.display_name } : {}),
    });
    setFormOpen(true);
  };
  const failureMessage = (failure: unknown) => {
    setError((failure as Error).message || 'Não foi possível concluir a operação.');
    if ((failure as Error & { conflict?: boolean }).conflict) { setConflict(true); clearForm(); }
    if ((failure as Error & { locked?: boolean }).locked) clearForm();
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (writePending.current || saving || loading || !loaded || conflict) return;
    setError(''); setMessage('');
    if (!form.campus_id) { setError('Selecione a unidade que receberá os valores.'); return; }
    if (!form.consent) { setError('Confirme a autorização para cadastrar os dados de recebimento.'); return; }
    const payload = {
      organization_id: organizationId,
      campus_id: form.campus_id === 'organization' ? null : form.campus_id,
      display_name: form.display_name.trim(),
      tax_id: documentValue(form.tax_id),
      bank_account: {
        bank_code: form.bank_code.trim(), owner_name: form.owner_name.trim(),
        owner_document: documentValue(form.tax_id), agency: form.agency.trim(),
        account: form.account.trim(), account_digit: form.account_digit.trim().toUpperCase(),
        account_type: form.account_type,
      },
      expected_revision: editing?.revision || 0,
      authorization_confirmed: true,
    };
    writePending.current = true; setSaving(true);
    try {
      await request(editing ? 'PUT' : 'POST', editing ? `/${encodeURIComponent(editing.id)}` : '', payload);
      if (!mounted.current) return;
      clearForm();
      setMessage('Cadastro salvo. Você já pode enviá-lo para revisão.');
      await load();
    } catch (failure) { if (!isAbort(failure) && mounted.current) failureMessage(failure); }
    finally { writePending.current = false; if (mounted.current) setSaving(false); }
  };

  const submit = async (recipient: Recipient) => {
    if (writePending.current || saving || loading || !loaded || conflict) return;
    writePending.current = true; setError(''); setMessage(''); setSaving(true);
    try {
      await request('POST', `/${encodeURIComponent(recipient.id)}/submit`, {
        organization_id: organizationId, campus_id: recipient.campus_id, expected_revision: recipient.revision,
      });
      if (!mounted.current) return;
      clearForm(); setMessage('Cadastro enviado para revisão. O recebimento ainda depende da conclusão do credenciamento.');
      await load();
    } catch (failure) { if (!isAbort(failure) && mounted.current) failureMessage(failure); }
    finally { writePending.current = false; if (mounted.current) setSaving(false); }
  };

  const campusLabel = (id: string | null) => !id ? 'Organização inteira' : campuses.find(campus => campus.id === id)?.name || 'Unidade vinculada';
  const disabled = loading || saving || !loaded || conflict;
  return <section className="event-receiver-settings" aria-labelledby="event-receiver-title">
    <header className="event-receiver-heading">
      <div><span className="event-receiver-eyebrow">Organização financeira</span><h2 id="event-receiver-title">Recebimento dos eventos</h2><p>Cadastre o titular e a conta bancária para preparar o recebimento dos ingressos.</p></div>
      {!formOpen && <button type="button" className="btn-secondary" onClick={() => open()} disabled={disabled}>Adicionar recebedor</button>}
    </header>
    <p className="event-receiver-note">O cadastro passa por revisão. Salvar ou enviar os dados não ativa cobranças, split ou transferências bancárias.</p>
    {error && <div className="event-receiver-feedback error" role="alert"><span>{error}</span><button type="button" className="btn-secondary" disabled={loading || saving} onClick={() => { clearForm(); void load(); }}>Recarregar cadastros</button></div>}
    {message && <p className="event-receiver-feedback" role="status">{message}</p>}
    {loading ? <p className="event-receiver-loading" aria-busy="true">Carregando cadastros de recebimento…</p> : loaded && <>
      {recipients.length === 0 && !formOpen && <div className="event-receiver-empty"><strong>Nenhum recebedor cadastrado</strong><p>Adicione a igreja ou o produtor responsável pelos ingressos e informe uma conta bancária de mesma titularidade.</p></div>}
      {recipients.length > 0 && <ul className="event-receiver-list" aria-label="Recebedores cadastrados">{recipients.map(recipient => <li key={recipient.id}>
        <div className="event-receiver-card-top"><div><h3>{recipient.display_name}</h3><p>{campusLabel(recipient.campus_id)}</p></div><span className={`event-receiver-status ${recipient.status === 'SUBMITTED' ? 'submitted' : ''}`}>{recipient.status === 'SUBMITTED' ? 'Enviado para revisão' : 'Cadastro salvo'}</span></div>
        <dl><div><dt>CNPJ</dt><dd>{recipient.tax_id_masked}</dd></div><div><dt>Banco</dt><dd>{recipient.bank_account.bank_code}</dd></div><div><dt>Agência / conta</dt><dd>{recipient.bank_account.agency_masked} / {recipient.bank_account.account_masked}</dd></div><div><dt>Tipo de conta</dt><dd>{recipient.bank_account.account_type === 'SAVINGS' ? 'Poupança' : 'Conta corrente'}</dd></div></dl>
        <div className="event-receiver-card-actions"><span>Consulte o credenciamento para acompanhar a aptidão do recebedor.</span><button type="button" className="btn-secondary" disabled={disabled} onClick={() => open(recipient)}>Editar cadastro</button>{recipient.status === 'DRAFT' && <button type="button" className="btn-primary" disabled={disabled} onClick={() => void submit(recipient)}>Enviar para revisão</button>}{isFeatureEnabled('events.recipient_onboarding', false) && <button type="button" className="btn-secondary" disabled={disabled} aria-expanded={onboardingRecipient?.id === recipient.id} onClick={() => setOnboardingRecipient(current => current?.id === recipient.id ? null : recipient)}>{onboardingRecipient?.id === recipient.id ? 'Fechar credenciamento' : 'Credenciamento'}</button>}</div>
      </li>)}</ul>}
    </>}
    {formOpen && <form className="event-receiver-form" onSubmit={save} autoComplete="off">
      <h3 tabIndex={-1} ref={formHeading}>{editing ? 'Editar dados de recebimento' : 'Novo recebedor'}</h3>
      {editing && <p className="event-receiver-note">Informe novamente o CNPJ e os dados bancários completos para substituir este cadastro. Uma alteração volta para revisão.</p>}
      {editing && isFeatureEnabled('events.recipient_onboarding', false) && <p className="event-receiver-note">Depois de iniciar o credenciamento, a alteração do titular e da conta exige atualização assistida.</p>}
      <fieldset disabled={disabled}>
        <legend>Titular do recebimento</legend>
        <div className="event-receiver-grid">
          <label>Unidade<select required value={form.campus_id} disabled={!!editing || campusId !== 'all'} onChange={event => change('campus_id', event.target.value)}><option value="">Selecione uma unidade</option>{canManageOrganizationRecipients && <option value="organization">Organização inteira</option>}{campuses.map(campus => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select></label>
          <label>Identificação do recebedor<input required maxLength={160} value={form.display_name} placeholder="Ex.: Igreja — unidade central" onChange={event => change('display_name', event.target.value)} /></label>
          <label>CNPJ do titular<input required maxLength={18} value={form.tax_id} placeholder="00.000.000/0000-00" spellCheck={false} onChange={event => change('tax_id', event.target.value)} /></label>
        </div>
      </fieldset>
      <fieldset disabled={disabled}>
        <legend>Conta bancária</legend>
        <p className="event-receiver-field-help">A conta deve pertencer ao CNPJ informado acima.</p>
        <div className="event-receiver-grid">
          <label className="event-receiver-wide">Nome do titular no banco<input required maxLength={160} value={form.owner_name} onChange={event => change('owner_name', event.target.value)} /></label>
          <label>Banco (código)<input required inputMode="numeric" pattern="[0-9]{3}" maxLength={3} placeholder="Ex.: 001" value={form.bank_code} onChange={event => change('bank_code', event.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
          <label>Agência sem dígito<input required inputMode="numeric" maxLength={6} value={form.agency} onChange={event => change('agency', event.target.value.replace(/\D/g, ''))} /></label>
          <label>Número da conta<input required inputMode="numeric" maxLength={20} value={form.account} onChange={event => change('account', event.target.value.replace(/\D/g, ''))} /></label>
          <label>Dígito da conta<input required maxLength={2} value={form.account_digit} onChange={event => change('account_digit', event.target.value.toUpperCase())} /></label>
          <label>Tipo de conta<select value={form.account_type} onChange={event => change('account_type', event.target.value as RecipientForm['account_type'])}><option value="CHECKING">Conta corrente</option><option value="SAVINGS">Poupança</option></select></label>
        </div>
        <label className="event-receiver-consent"><input required type="checkbox" checked={form.consent} onChange={event => change('consent', event.target.checked)} /><span>Confirmo que tenho autorização para informar os dados deste titular e desta conta bancária.</span></label>
      </fieldset>
      <footer className="event-receiver-form-actions"><button type="button" className="btn-secondary" disabled={saving} onClick={clearForm}>Cancelar</button><button type="submit" className="btn-primary" disabled={disabled}>{saving ? 'Salvando…' : 'Salvar cadastro'}</button></footer>
    </form>}
    {onboardingRecipient && <EventRecipientOnboarding organizationId={organizationId} campusId={onboardingRecipient.campus_id} apiUrl={API_URL} getHeaders={getAuthHeaders} recipientId={onboardingRecipient.id} recipientName={onboardingRecipient.display_name} userRole={userRole} onChanged={() => void load()} />}
    <EventFinancialBindingSettings organizationId={organizationId} campusId={campusId === 'all' ? null : campusId} apiUrl={API_URL} getHeaders={getAuthHeaders} userRole={userRole} organizationWideAllowed={canManageOrganizationRecipients} />
    <EventSplitSimulator />
  </section>;
}
