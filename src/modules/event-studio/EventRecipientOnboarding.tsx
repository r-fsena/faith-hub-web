import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useFeatureFlags } from '../../context/FeatureFlagContext';
import { normalizeRole } from '../../config/userRoles';
import EventOnboardingProfileForm, { emptyOnboardingProfile, onboardingProfilePayload } from './EventOnboardingProfileForm';
import type { EventOnboardingProfileFormValue } from './EventOnboardingProfileForm';
import { eventFinanceError, isEventFinanceAbort, safeEventOnboardingUrl, useEventFinanceClient } from './eventFinanceClient';
import type { EventFinanceClientScope } from './eventFinanceClient';
import './EventFinanceSettings.css';

type OnboardingState = 'NOT_PROVISIONED' | 'PROVISIONING' | 'PROVISIONING_UNCERTAIN' | 'PROVISIONED';
type OnboardingDto = {
  recipient_id: string; revision: number; state: OnboardingState; profile_complete: boolean; registry_status: 'DRAFT' | 'SUBMITTED'; can_provision: boolean;
  platform_onboarding_ready: boolean;
  account_status: { general: string; commercialInfo: string; documentation: string; bankAccountInfo: string } | null;
  documents: { id: string; title: string; status: string; onboarding_url: string | null; expires_at: string | null }[];
  next_documents_check_at: string | null; charges_eligible: boolean; payouts_enabled: false;
  commercial_info_expired?: boolean | null; commercial_info_expires_at?: string | null;
};
const states: Record<OnboardingState, string> = {
  NOT_PROVISIONED: 'Ainda não credenciado', PROVISIONING: 'Credenciamento em processamento',
  PROVISIONING_UNCERTAIN: 'Envio em conferência', PROVISIONED: 'Conta criada',
};
const approval = (value?: string) => ({ APPROVED: 'Aprovado', REJECTED: 'Reprovado', PENDING: 'Pendente', AWAITING_APPROVAL: 'Em análise', AWAITING_ACTION: 'Ação necessária', NOT_SENT: 'Aguardando envio', EXPIRED: 'Atualização necessária' }[value || ''] || 'Em conferência');
const roles = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'];
interface Props extends EventFinanceClientScope { recipientId: string; recipientName: string; userRole?: string; onChanged?: () => void }

export default function EventRecipientOnboarding(props: Props) {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  if (isLoading || !props.organizationId || !props.recipientId || !roles.includes(normalizeRole(props.userRole)) || !isFeatureEnabled('events.recipient_onboarding', false)) return null;
  return <OnboardingPanel key={`${props.organizationId}:${props.campusId || 'organization'}:${props.recipientId}`} {...props} />;
}

function OnboardingPanel(props: Props) {
  const request = useEventFinanceClient(props);
  const [data, setData] = useState<OnboardingDto | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [message, setMessage] = useState('');
  const [formOpen, setFormOpen] = useState(false), [profile, setProfile] = useState<EventOnboardingProfileFormValue>(emptyOnboardingProfile);
  const mounted = useRef(false), pending = useRef(false);
  const path = `/event-recipients/${encodeURIComponent(props.recipientId)}`;
  const accept = useCallback((body: any) => {
    const next = body?.data;
    if (!next || next.recipient_id !== props.recipientId || !Number.isSafeInteger(next.revision) || next.revision < 0
      || !Object.hasOwn(states, next.state) || typeof next.profile_complete !== 'boolean' || typeof next.charges_eligible !== 'boolean' || typeof next.can_provision !== 'boolean' || !['DRAFT', 'SUBMITTED'].includes(next.registry_status)
      || next.platform_onboarding_ready !== undefined && typeof next.platform_onboarding_ready !== 'boolean'
      || !Array.isArray(next.documents) || next.documents.some((document: any) => !document || typeof document.id !== 'string' || typeof document.title !== 'string' || typeof document.status !== 'string')) {
      throw Error('Não foi possível conferir a situação do credenciamento. Recarregue os dados.');
    }
    const accepted = { ...next, platform_onboarding_ready: next.platform_onboarding_ready === true, can_provision: next.can_provision === true && next.platform_onboarding_ready === true } as OnboardingDto;
    setData(accepted); return accepted;
  }, [props.recipientId]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const body = await request(`${path}/onboarding`); if (mounted.current) accept(body); }
    catch (failure) { if (mounted.current && !isEventFinanceAbort(failure)) { setData(null); setError(eventFinanceError(failure)); } }
    finally { if (mounted.current) setLoading(false); }
  }, [request, path, accept]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  const clearProfile = () => { setProfile(emptyOnboardingProfile()); setFormOpen(false); };
  const action = async (kind: 'provision' | 'sync') => {
    if (!data || pending.current || loading) return;
    if (kind === 'provision' && (!data.platform_onboarding_ready || !data.can_provision)) return;
    pending.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const body = await request(`${path}/${kind}`, { method: 'POST', body: { expected_revision: data.revision } });
      if (!mounted.current) return;
      accept(body); clearProfile();
      setMessage(kind === 'provision' ? 'Solicitação de credenciamento registrada. Acompanhe a situação e os documentos necessários.' : 'Situação do credenciamento atualizada.');
      props.onChanged?.();
    } catch (failure) { if (mounted.current && !isEventFinanceAbort(failure)) { setError(eventFinanceError(failure)); if ((failure as any)?.conflict) { clearProfile(); setData(null); } } }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  };
  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); if (!data || pending.current || loading) return;
    setError(''); setMessage('');
    let payload;
    try { payload = onboardingProfilePayload(profile); } catch (failure) { setError(eventFinanceError(failure)); return; }
    pending.current = true; setBusy(true);
    try {
      const body = await request(`${path}/onboarding`, { method: 'PUT', body: { expected_revision: data.revision, authorization_confirmed: true, profile: payload } });
      if (!mounted.current) return;
      accept(body); clearProfile(); setMessage('Perfil de credenciamento salvo. A aprovação da conta é acompanhada separadamente.'); props.onChanged?.();
    } catch (failure) { if (mounted.current && !isEventFinanceAbort(failure)) { setError(eventFinanceError(failure)); if ((failure as any)?.conflict) { clearProfile(); setData(null); } } }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  };
  const disabled = loading || busy || !data;
  const provisionAllowed = data?.can_provision === true;
  return <section className="event-finance-panel" aria-label={`Credenciamento de ${props.recipientName}`}>
    <header className="event-finance-heading"><div><span className="event-finance-eyebrow">Credenciamento Asaas</span><h3>{props.recipientName}</h3><p>Acompanhe o cadastro do titular, a análise documental e a permissão para emitir cobranças.</p></div><button type="button" className="btn-secondary" disabled={loading || busy} onClick={() => void load()}>Recarregar credenciamento</button></header>
    {error && <p className="event-finance-feedback error" role="alert">{error}</p>}{message && <p className="event-finance-feedback" role="status">{message}</p>}
    {loading ? <p className="event-finance-help" aria-busy="true">Consultando credenciamento…</p> : data && <>
      <dl className="event-finance-status-grid"><div><dt>Cadastro no Asaas</dt><dd>{states[data.state]}</dd></div><div><dt>Emissão de cobranças</dt><dd>{data.charges_eligible ? 'Recebedor apto para vinculação financeira' : 'Aguardando conclusão do credenciamento'}</dd></div>{data.account_status && <><div><dt>Aprovação geral</dt><dd>{approval(data.account_status.general)}</dd></div><div><dt>Dados cadastrais</dt><dd>{approval(data.account_status.commercialInfo)}</dd></div><div><dt>Documentação</dt><dd>{approval(data.account_status.documentation)}</dd></div><div><dt>Informações bancárias</dt><dd>{approval(data.account_status.bankAccountInfo)}</dd></div></>}</dl>
      {data.state === 'PROVISIONING_UNCERTAIN' && <p className="event-finance-feedback">A resposta do envio anterior precisa ser conferida antes de uma nova solicitação. O atendimento da plataforma acompanhará a recuperação.</p>}
      {data.commercial_info_expired === true && <p className="event-finance-feedback">Atualização cadastral necessária. Regularize os dados do titular para voltar a emitir novas cobranças.</p>}
      {data.registry_status !== 'SUBMITTED' && <p className="event-finance-help">Envie primeiro o cadastro do titular e do banco para revisão. Depois, preencha o perfil de credenciamento.</p>}
      {data.state === 'NOT_PROVISIONED' && !data.platform_onboarding_ready && <p className="event-finance-feedback" role="status">Aguardando a configuração da conta principal PJ da plataforma. Você pode preparar o cadastro e o perfil; o envio ao Asaas será liberado após essa etapa.</p>}
      {data.platform_onboarding_ready && data.registry_status === 'SUBMITTED' && data.state === 'NOT_PROVISIONED' && data.profile_complete && !data.can_provision && <p className="event-finance-help">O cadastro foi atualizado. Substitua o perfil com os dados completos da revisão atual antes de solicitar o credenciamento.</p>}
      {data.documents.length > 0 && <ul className="event-finance-documents" aria-label="Documentos do credenciamento">{data.documents.map(document => {
        const url = safeEventOnboardingUrl(document.onboarding_url, document.expires_at);
        return <li key={document.id}><div><strong>{document.title}</strong><span>{approval(document.status)}</span></div>{url ? <a href={url} target="_blank" rel="noopener noreferrer">Abrir solicitação de documentos</a> : <span>{document.onboarding_url ? 'Solicite a atualização do link ao atendimento.' : 'Acompanhe as instruções do credenciamento.'}</span>}</li>;
      })}</ul>}
      <div className="event-finance-actions">{data.state === 'NOT_PROVISIONED' && <button type="button" className="btn-secondary" disabled={disabled || data.registry_status !== 'SUBMITTED'} onClick={() => { clearProfile(); setFormOpen(true); }}>{data.profile_complete ? 'Substituir perfil de credenciamento' : 'Preencher perfil de credenciamento'}</button>}{provisionAllowed && <button type="button" className="btn-primary" disabled={disabled} onClick={() => void action('provision')}>Solicitar credenciamento</button>}{data.state === 'PROVISIONED' && <button type="button" className="btn-secondary" disabled={disabled} onClick={() => void action('sync')}>Atualizar situação no Asaas</button>}</div>
      {formOpen && <EventOnboardingProfileForm value={profile} replacing={data.profile_complete} disabled={disabled} onChange={setProfile} onSubmit={saveProfile} onCancel={clearProfile} />}
      <p className="event-finance-help">A aptidão do recebedor não altera os pedidos existentes. Vendas com split dependem também do vínculo financeiro do evento e das condições da plataforma.</p>
    </>}
  </section>;
}
