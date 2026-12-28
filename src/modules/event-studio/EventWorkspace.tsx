import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useFeatureFlags } from '../../context/FeatureFlagContext';
import type { EventPageDocument, EventPageBlock, EventPageItem } from '../../config/eventPage';
import { defaultEventPage, validateEventPage } from '../../config/eventPage';
import './EventWorkspace.css';
import { normalizeRole } from '../../config/userRoles';
import EventHeroImagesEditor from './EventHeroImagesEditor';
import EventPagePreview from './EventPagePreview';
import EventFinancialBindingSettings from './EventFinancialBindingSettings';

type Lot = { id?: string; name: string; price: number; total_capacity: number; available_capacity?: number; category_id: string | null; sort_order: number; status: string; sales_start_date: string; sales_end_date: string; sales_window_version: number; auto_closed_at?: string | null; reopen?: boolean };
type EventForm = { id: string; type: number; title: string; description: string; image_url: string; video_url: string; start_date: string; end_date: string; location: string; status: string; is_featured: boolean; show_as_popup: boolean; notify_members: boolean; sales_timezone: string; lot_auto_transition: boolean; lot_auto_transition_trigger: string; caravan_enabled: boolean; caravan_min_size: number; caravan_max_size: number; caravan_discount_bps: number; caravan_max_per_buyer: number; capacity: number | ''; lots: Lot[]; campus_id?: string };
type PageState = { revision: number; published_revision: number | null; document: EventPageDocument; published_document?: EventPageDocument | null; public_url?: string };
type Props = { historyOnly?: boolean; initialOrders?: any[]; userRole?: string; event: any; organizationId: string; campusId: string; campuses?: Array<{ id: string; name: string }>; apiUrl: string; getHeaders: () => Promise<Record<string, string>>; onClose: () => void; onSaved: () => void; onPortaria: (eventId?: string) => void };
const caravanModeLabel = (mode?: string | null) => mode === 'INDIVIDUAL' ? 'Cada participante paga o seu' : mode === 'CENTRAL' ? 'Pagamento pelo responsável' : 'Compra em grupo';
const currencyValue = (cents: unknown) => cents === null || cents === undefined ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(cents) / 100);
const settlementFee = (settlement: any): number | null => {
  if (settlement?.platform_fee_cents === null || settlement?.platform_fee_cents === undefined) return null;
  const original = Number(settlement.platform_fee_cents), refunded = Number(settlement.refunded_fee_cents ?? 0);
  return Number.isSafeInteger(original) && Number.isSafeInteger(refunded) ? Math.max(0, original - refunded) : null;
};
const settlementNet = (settlement: any): number | null => {
  if (settlement?.church_net_cents === null || settlement?.church_net_cents === undefined) return null;
  const original = Number(settlement.church_net_cents), refundedGross = Number(settlement.refunded_gross_cents ?? 0), refundedFee = Number(settlement.refunded_fee_cents ?? 0);
  return [original, refundedGross, refundedFee].every(Number.isSafeInteger) ? Math.max(0, original - refundedGross + refundedFee) : null;
};
const statusLabel = (status: string) => ({ CONFIRMED: 'Confirmado', CANCEL_REQUESTED: 'Cancelamento solicitado', CANCELLED: 'Cancelado', REFUNDED: 'Reembolsado', REFUND_PROCESSING: 'Estorno em processamento', PENDING_PAYMENT: 'Aguardando pagamento', PAYMENT_PENDING: 'Aguardando pagamento', PAYMENT_CREATING: 'Preparando pagamento', RESERVED: 'Reservado', EXPIRED: 'Expirado', PAID: 'Pago', USED: 'Entrada registrada', RECONCILIATION_REQUIRED: 'Em análise', PAID_NEEDS_REVIEW: 'Pagamento em revisão', PAYMENT_SETUP: 'Preparando pagamento', AWAITING_PAYMENT: 'Aguardando pagamento', PAYMENT_RECONCILING: 'Pagamento em conferência' }[status] || status);
const labels: Record<string, string> = { hero: 'Capa', about: 'Sobre', video: 'Vídeo', agenda: 'Programação', gallery: 'Galeria', tickets: 'Inscrições', location: 'Local e contato', faq: 'Perguntas frequentes', footer: 'Rodapé' };
const rawDateTime = (value: string) => value ? value.replace(' ', 'T').slice(0, 16) : '';
const newLot = (index: number): Lot => ({ name: `${index + 1}º lote`, price: 0, total_capacity: 100, category_id: 'Geral', sort_order: index, status: 'ACTIVE', sales_start_date: '', sales_end_date: '', sales_window_version: 2 });
const zonedInput = (value: string, zone: string) => {
  if (!value) return '';
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value.endsWith('Z') ? value : value.replace(' ', 'T') + 'Z'));
  const get = (key: string) => parts.find(p => p.type === key)?.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};
/** Resolve wall clock in the event zone; refuse nonexistent/ambiguous times rather than guessing. */
export function wallClockToUtc(value: string, zone: string): string | null {
  if (!value) return null;
  const target = Date.parse(value + ':00Z');
  if (!Number.isFinite(target)) throw Error('Confira as datas dos lotes.');
  const candidates: number[] = [];
  for (let offset = -14 * 60; offset <= 14 * 60; offset += 15) {
    const instant = target - offset * 60000;
    if (zonedInput(new Date(instant).toISOString(), zone) === value) candidates.push(instant);
  }
  if (candidates.length !== 1) throw Error('Esse horário não existe ou é ambíguo no fuso do evento. Escolha outro horário.');
  return new Date(candidates[0]).toISOString();
}
function initialForm(ev: any): EventForm {
  const timezone = ev?.sales_timezone || 'America/Sao_Paulo';
  return { id: ev?.id || '', type: Number(ev?.type || 0), title: ev?.title || '', description: ev?.description || '', image_url: ev?.image_url || '', video_url: ev?.video_url || '', start_date: ev?.start_date?.slice(0, 10) || new Date().toISOString().slice(0, 10), end_date: ev?.end_date?.slice(0, 10) || new Date().toISOString().slice(0, 10), location: ev?.location || '', status: ev?.status || 'DRAFT', is_featured: !!ev?.is_featured, show_as_popup: !!ev?.show_as_popup, notify_members: !!ev?.notify_members, sales_timezone: timezone, lot_auto_transition: !!ev?.lot_auto_transition, lot_auto_transition_trigger: ev?.lot_auto_transition_trigger || 'BOTH', caravan_enabled: !!ev?.caravan_enabled, caravan_min_size: Number(ev?.caravan_min_size ?? 2), caravan_max_size: Number(ev?.caravan_max_size ?? 50), caravan_discount_bps: Number(ev?.caravan_discount_bps ?? 0), caravan_max_per_buyer: Number(ev?.caravan_max_per_buyer ?? 100), capacity: ev?.capacity === null || ev?.capacity === undefined ? '' : Number(ev.capacity), campus_id: ev?.campus_id, lots: ev?.lots?.length ? ev.lots.map((l: any) => ({ ...l, price: Number(l.price), total_capacity: Number(l.total_capacity), category_id: l.category_id || null, sort_order: Number(l.sort_order || 0), status: l.status || 'ACTIVE', sales_window_version: Number(l.sales_window_version || 1), sales_start_date: Number(l.sales_window_version) === 2 ? zonedInput(l.sales_start_date || '', timezone) : rawDateTime(l.sales_start_date || ''), sales_end_date: Number(l.sales_window_version) === 2 ? zonedInput(l.sales_end_date || '', timezone) : rawDateTime(l.sales_end_date || '') })) : [newLot(0)] };
}

export default function EventWorkspace(props: Props) {
  const { isFeatureEnabled } = useFeatureFlags();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRequest = useRef(props.onClose);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const trap = (event: KeyboardEvent) => {
      // The scanner is another dialog rendered after this workspace; let it own keyboard focus.
      if (!dialogRef.current?.contains(document.activeElement)) return;
      if (event.key === 'Escape') { event.preventDefault(); closeRequest.current(); return; }
      if (event.key !== 'Tab') return;
      const targets = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary')).filter(el => el.getClientRects().length);
      const first = targets[0], last = targets.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', trap); previousFocus?.focus(); };
  }, []);
  const [form, setForm] = useState(() => initialForm(props.event));
  const savedEventSignature = useRef(JSON.stringify(initialForm(props.event)));
  const [needsEventRefresh, setNeedsEventRefresh] = useState(false);
  const [tab, setTab] = useState(props.historyOnly ? 'Inscrições' : 'Informações');
  const initialHistoryUsed = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [page, setPage] = useState<PageState>(() => ({ revision: 0, published_revision: null, document: defaultEventPage(form) }));
  const [pageLoaded, setPageLoaded] = useState(false);
  const [pageDirty, setPageDirty] = useState(false);
  const pageDirtyRef = useRef(pageDirty); pageDirtyRef.current = pageDirty;
  const [history, setHistory] = useState<{ revision: number; created_at: string; action: string }[]>([]);
  const [preview, setPreview] = useState<'desktop' | 'mobile'>('desktop');
  const [orders, setOrders] = useState<any[]>(props.initialOrders || []);
  const [inscriptionView, setInscriptionView] = useState('Pessoas');
  const canEditEvent = !props.historyOnly && ['SUPERADMIN', 'PASTOR', 'ADMIN', 'LEADER'].includes(normalizeRole(props.userRole));
  const eventCampusId = form.campus_id || (props.campusId === 'all' ? '' : props.campusId);
  const canSeeRegistrations = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER', 'LEADER'].includes(normalizeRole(props.userRole));
  const canManageFinance = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'].includes(normalizeRole(props.userRole));
  const financialBindingsEnabled = !props.historyOnly && canManageFinance && !!form.id && !!eventCampusId && isFeatureEnabled('events.financial_bindings', false);
  const pagesEnabled = canEditEvent && isFeatureEnabled('events.public_pages', false);
  const builderEnabled = pagesEnabled && isFeatureEnabled('events.page_builder', false);
  const individualCaravanEnabled = isFeatureEnabled('events.caravan_sales', false) && isFeatureEnabled('events.caravan_individual_signup', false);
  const heroCarouselEnabled = builderEnabled && isFeatureEnabled('events.hero_carousel', false);
  const protectedHeroImages = !heroCarouselEnabled && page.document.blocks.some(block => block.type === 'hero' && (block.content.images?.length || 0) > 0);
  closeRequest.current = () => {
    if (busy) { setError('Aguarde a operação atual terminar antes de fechar.'); return; }
    if ((pageDirty || JSON.stringify(form) !== savedEventSignature.current) && !window.confirm('Há alterações não salvas. Deseja fechar e descartá-las?')) return;
    props.onClose();
  };
  const api = async (path: string, method = 'GET', payload?: any, signal?: AbortSignal) => {
    const headers = await props.getHeaders();
    const query = new URLSearchParams({ organization_id: props.organizationId });
    const response = await fetch(`${props.apiUrl}${path}?${query}`, { method, headers: { ...headers, 'x-organization-id': props.organizationId, ...(form.campus_id || props.campusId !== 'all' ? { 'x-campus-id': form.campus_id || props.campusId } : {}) }, body: payload === undefined ? undefined : JSON.stringify({ ...payload, organization_id: props.organizationId }), signal });
    const body = await response.json();
    if (!response.ok) throw Error(body.message || body.error || 'Não foi possível concluir.');
    return body;
  };
  const loadPage = async (isActive: () => boolean = () => true) => {
    if (!form.id) return;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 20000);
    setBusy(true); setError('');
    try {
      const body = await api(`/events/${form.id}/page`, 'GET', undefined, controller.signal);
      if (!body.data?.document) throw Error('A resposta da página veio incompleta. Tente novamente.');
      const loaded = { ...body.data, document: validateEventPage(body.data.document) };
      if (!isActive()) return;
      // A reload recovers transport errors; it must never replace unsaved local content.
      if (!pageDirtyRef.current) { setPage(loaded); setPageDirty(false); }
      setPageLoaded(true);
    } catch (error) {
      if (isActive()) setError(controller.signal.aborted ? 'O carregamento demorou mais que o esperado. Tente novamente.' : (error as Error).message);
    } finally { clearTimeout(timeout); if (isActive()) setBusy(false); }
  };
  useEffect(() => {
    if (!form.id || tab !== 'Página pública' || !pagesEnabled || pageLoaded) return;
    let active = true; void loadPage(() => active);
    return () => { active = false; };
  }, [tab, form.id, pagesEnabled, pageLoaded]);
  useEffect(() => {
    if (!form.id || tab !== 'Inscrições') return;
    if (props.historyOnly && props.initialOrders?.length && !initialHistoryUsed.current) { initialHistoryUsed.current = true; return; }
    let active = true;
    setBusy(true); setError('');
    api(`/events/${form.id}/orders`).then(body => active && setOrders(body.data || [])).catch(e => active && setError(e.message)).finally(() => active && setBusy(false));
    return () => { active = false; };
  }, [tab, form.id]);
  const update = <K extends keyof EventForm>(key: K, value: EventForm[K]) => { setMessage(''); setForm(prev => ({ ...prev, [key]: value })); };
  const lotUpdate = (index: number, values: Partial<Lot>) => { setMessage(''); setForm(prev => ({ ...prev, lots: prev.lots.map((lot, i) => i === index ? { ...lot, ...values } : lot) })); };
  const reloadSavedEvent = async (id: string) => {
    const body = await api(`/events/${encodeURIComponent(id)}`);
    if (!body.data?.id || !Array.isArray(body.data.lots) || body.data.lots.some((lot: any) => !lot.id)) throw Error('Não foi possível confirmar os dados atualizados dos lotes.');
    const fresh = initialForm(body.data); setForm(fresh); savedEventSignature.current = JSON.stringify(fresh); setNeedsEventRefresh(false);
  };
  const recoverEvent = async () => { setBusy(true); setError(''); try { await reloadSavedEvent(form.id); setMessage('Dados atualizados. Você pode continuar editando.'); } catch (error) { setError((error as Error).message); } finally { setBusy(false); } };
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (needsEventRefresh) return; setBusy(true); setError(''); setMessage('');
    let committed = false;
    try {
      if (!form.title.trim() || !form.location.trim() || !form.start_date || !form.end_date) { setTab('Informações'); throw Error('Preencha nome, local e datas do evento.'); }
      if (form.end_date < form.start_date) throw Error('O fim do evento deve ser posterior ao início.');
      if (!eventCampusId) { setTab('Informações'); throw Error('Selecione a unidade do evento.'); }
      const payload = { ...form, capacity: form.capacity === '' ? null : form.capacity, campus_id: eventCampusId, lots: form.lots.map(l => ({ ...l, sales_start_date: l.sales_window_version === 2 ? wallClockToUtc(l.sales_start_date, form.sales_timezone) : l.sales_start_date || null, sales_end_date: l.sales_window_version === 2 ? wallClockToUtc(l.sales_end_date, form.sales_timezone) : l.sales_end_date || null })) };
      const body = await api('/events', 'POST', payload);
      if (!body.id) throw Error('O servidor não confirmou o evento salvo.');
      committed = true;
      const committedForm = { ...form, id: body.id, lots: form.lots.map(lot => lot.reopen ? { ...lot, reopen: false, auto_closed_at: null } : lot) };
      setForm(committedForm); savedEventSignature.current = JSON.stringify(committedForm); setNeedsEventRefresh(true); props.onSaved();
      await reloadSavedEvent(body.id);
      setMessage('Informações e condições de venda salvas. A página pública tem publicação própria.');
    } catch (e) { if (committed) setMessage('O evento foi salvo. Recarregue seus dados antes de editar novamente.'); setError((e as Error).message); } finally { setBusy(false); }
  };
  const changeDocument = (document: EventPageDocument) => { setMessage(''); setPage(prev => ({ ...prev, document })); setPageDirty(true); };
  const changeBlock = (index: number, content: Partial<EventPageBlock['content']>) => {
    setMessage(''); setPage(previous => ({ ...previous, document: { ...previous.document, blocks: previous.document.blocks.map((block, at) => at === index ? { ...block, content: { ...block.content, ...content } } : block) } })); setPageDirty(true);
  };
  const changeCoverImages = (blockId: string, images: NonNullable<EventPageBlock['content']['images']>) => {
    setMessage(''); setPage(previous => ({ ...previous, document: { ...previous.document, blocks: previous.document.blocks.map(block => block.id === blockId ? { ...block, content: { ...block.content, images } } : block) } })); setPageDirty(true);
  };
  const pageAction = async (action: 'save' | 'publish' | 'unpublish' | 'history' | 'restore', revision?: number) => {
    setBusy(true); setError(''); setMessage('');
    try {
      if (action === 'history') { const body = await api(`/events/${form.id}/page/history`); setHistory(body.data || []); return; }
      if (action === 'publish' && pageDirty) throw Error('Salve o rascunho antes de publicar.');
      let body;
      if (action === 'save') body = await api(`/events/${form.id}/page`, 'PUT', { expected_revision: page.revision, document: validateEventPage(page.document) });
      else body = await api(`/events/${form.id}/page/${action}`, 'POST', { expected_revision: page.revision, ...(action === 'restore' ? { revision } : {}) });
      const refreshed = body.data?.document ? body : await api(`/events/${form.id}/page`);
      setPage(refreshed.data); setPageDirty(false); setMessage(action === 'publish' ? 'Página publicada. O link já pode ser compartilhado.' : action === 'unpublish' ? 'Página despublicada. Pedidos e ingressos preservados.' : 'Rascunho salvo.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const sendImage = async (file: File, pageMedia = false, maxBytes = 5 * 1024 * 1024): Promise<string> => {
    const allowed = pageMedia ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] : ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type) || file.size < 1 || file.size > maxBytes) throw Error(`Escolha uma imagem de até ${Math.round(maxBytes / 1024 / 1024)} MB.`);
    if (pageMedia && !form.id) throw Error('Salve o evento antes de enviar mídias.');
    const headers = await props.getHeaders();
    const params = new URLSearchParams({ organization_id: props.organizationId, filename: file.name, contentType: file.type, size: String(file.size), prefix: pageMedia ? `events/${form.id}` : 'events' });
    const res = await fetch(`${props.apiUrl}/upload-url?${params}`, { headers: { ...headers, 'x-organization-id': props.organizationId } });
    const body = await res.json();
    if (!res.ok || !body.uploadUrl || !(body.publicUrl || body.fileUrl)) throw Error(body.message || 'Não foi possível enviar a imagem.');
    const sent = await fetch(body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!sent.ok) throw Error('Falha ao enviar a imagem. Tente novamente.');
    return body.publicUrl || body.fileUrl;
  };
  const upload = async (file: File, onUrl: (url: string) => void, pageMedia = false) => {
    setBusy(true); setError('');
    try { onUrl(await sendImage(file, pageMedia, pageMedia ? 10 * 1024 * 1024 : 5 * 1024 * 1024)); }
    catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  };
  const moveBlock = (index: number, delta: number) => { const blocks = [...page.document.blocks]; const target = index + delta; if (target < 0 || target >= blocks.length) return; [blocks[index], blocks[target]] = [blocks[target], blocks[index]]; changeDocument({ ...page.document, blocks }); };
  const refreshInscriptions = async () => {
    if (!form.id) return; setBusy(true); setError('');
    try { const body = await api(`/events/${form.id}/orders`); setOrders(body.data || []); }
    catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  };
  const approveCancellation = async (orderId: string, itemId: string) => {
    if (!window.confirm('Aprovar o cancelamento deste participante? Em compras pagas, o estorno só estará concluído após confirmação do provedor.')) return;
    setBusy(true); setError('');
    try {
      await api(`/event-orders/${orderId}/items/${itemId}/cancel`, 'POST', { approve: true });
      const body = await api(`/events/${form.id}/orders`); setOrders(body.data || []);
      setMessage('Solicitação processada. Confira o estado financeiro atualizado do item.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const entries = orders.flatMap(order => (order.items || []).map((item: any) => ({ ...item, order_id: order.id, order_status: order.status, caravan_id: order.caravan_id })));
  const caravans = Array.from(new Map(orders.filter(o => o.caravan_id).map(o => [o.caravan_id, { id: o.caravan_id, name: o.caravan_name || o.caravan_id, mode: o.caravan_mode || o.caravan?.mode || null }])).values());
  return <div className="event-workspace" ref={dialogRef} role="dialog" aria-modal="true" aria-label={form.id ? 'Gerenciar evento' : 'Criar evento'} onClick={e => e.stopPropagation()}>
    <header className="event-workspace-header"><div><span className="event-eyebrow">Eventos e inscrições</span><h2>{form.title || 'Novo evento'}</h2><p>{props.historyOnly ? 'Consulte pedidos e acompanhe o atendimento de cada participante.' : 'Prepare o encontro, organize inscrições e acompanhe cada participante.'}</p></div><button type="button" className="btn-secondary" aria-label="Fechar evento" disabled={busy} onClick={() => closeRequest.current()}>Fechar</button></header>
    <nav className="event-workspace-tabs" aria-label="Áreas do evento">{[...(!props.historyOnly ? ['Informações', 'Ingressos e lotes'] : []), ...(pagesEnabled ? ['Página pública'] : []), ...(canSeeRegistrations ? ['Inscrições'] : []), ...(financialBindingsEnabled ? ['Financeiro'] : []), 'Portaria'].map(label => <button type="button" key={label} disabled={busy} className={tab === label ? 'active' : ''} aria-current={tab === label ? 'page' : undefined} onClick={() => setTab(label)}>{label}</button>)}</nav>
    {props.historyOnly && <div className="event-notice" role="note">Atendimento de inscrições existentes. As configurações, a página pública e as novas vendas permanecem desativadas nesta área.</div>}
    {error && <div className="event-notice error" role="alert">{error}</div>}{message && <div className="event-notice" role="status">{message}</div>}{needsEventRefresh && <div className="event-notice" role="note">Recarregue os dados salvos para continuar com os lotes corretos. <button type="button" className="btn-secondary" disabled={busy} onClick={() => void recoverEvent()}>Recarregar dados do evento</button></div>}
    <div className="event-workspace-content">
      <form id="event-workspace-form" onSubmit={save} noValidate><fieldset disabled={!canEditEvent || busy || needsEventRefresh} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <section hidden={tab !== 'Informações'} className="event-section">
          <h3>Informações do evento</h3><div className="event-form-grid">
            <label>Nome oficial<input required maxLength={255} value={form.title} onChange={e => update('title', e.target.value)} /></label>
            <label>Tipo<select value={form.type} onChange={e => update('type', Number(e.target.value))}><option value={0}>Evento / encontro</option><option value={1}>Curso / trilha</option></select></label>
            {props.campusId === 'all' && (!form.id || !form.campus_id) && <label>Unidade<select required value={eventCampusId} onChange={e => update('campus_id', e.target.value)}><option value="">Selecione uma unidade</option>{(props.campuses || []).map(campus => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select></label>}
            <label>Data de início<input required type="date" value={form.start_date} onChange={e => update('start_date', e.target.value)} /></label>
            <label>Data de término<input required type="date" min={form.start_date} value={form.end_date} onChange={e => update('end_date', e.target.value)} /></label>
            <label className="event-span">Descrição<textarea rows={4} maxLength={8000} value={form.description} onChange={e => update('description', e.target.value)} /></label>
            <label>Local<input required value={form.location} onChange={e => update('location', e.target.value)} /></label>
            <label>Fuso das vendas<select value={form.sales_timezone} onChange={e => update('sales_timezone', e.target.value)}>{['America/Sao_Paulo', 'America/Manaus', 'America/Recife', 'America/Belem', 'America/Cuiaba', 'America/Rio_Branco', 'America/Noronha', 'UTC'].map(zone => <option key={zone}>{zone}</option>)}</select></label>
            <label>Imagem de capa<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => e.target.files?.[0] && upload(e.target.files[0], url => update('image_url', url))} />{form.image_url && <img className="event-cover" src={form.image_url} alt="Capa do evento" />}</label>
            <label>Vídeo de apresentação (YouTube/Vimeo)<input type="url" value={form.video_url} onChange={e => update('video_url', e.target.value)} placeholder="https://…" /></label>
          </div>
          <div className="event-options"><label><input type="checkbox" checked={form.status === 'PUBLISHED'} onChange={e => update('status', e.target.checked ? 'PUBLISHED' : 'DRAFT')} />Evento visível no PWA</label><label><input type="checkbox" checked={form.is_featured} onChange={e => update('is_featured', e.target.checked)} />Destacar na página inicial</label><label><input type="checkbox" checked={form.show_as_popup} onChange={e => update('show_as_popup', e.target.checked)} />Exibir aviso de destaque</label><label><input type="checkbox" checked={form.notify_members} onChange={e => update('notify_members', e.target.checked)} />Notificar membros</label></div>
          <p className="event-help">A visibilidade do evento, a publicação da página e a abertura das inscrições têm controles próprios.</p>
        </section>
        <section hidden={tab !== 'Ingressos e lotes'} className="event-section">
          <div className="event-section-heading"><div><h3>Ingressos e lotes</h3><p>Categoria identifica o ingresso; a sequência define a ordem de venda dos lotes.</p></div><button type="button" className="btn-secondary" onClick={() => update('lots', [...form.lots, newLot(form.lots.length)])}>Adicionar lote</button></div>
          <label className="event-limit">Capacidade global do evento (opcional)<input type="number" min={0} max={1000000} value={form.capacity} onChange={e => update('capacity', e.target.value === '' ? '' : Number(e.target.value))} /></label>
          {form.lots.map((lot, i) => <fieldset className={`event-lot ${lot.status === 'ARCHIVED' ? 'archived' : ''}`} key={lot.id || `new-${i}`}><legend>{lot.name || `Lote ${i + 1}`}</legend><div className="event-form-grid">
            <label>Nome<input required maxLength={100} value={lot.name} onChange={e => lotUpdate(i, { name: e.target.value })} /></label>
            <label>Categoria<input maxLength={64} value={lot.category_id || ''} placeholder="Sem categoria (legado)" onChange={e => lotUpdate(i, { category_id: e.target.value || null })} /></label>
            <label>Preço por pessoa (R$)<input required type="number" min={0} max={9999999} step="0.01" value={lot.price} onChange={e => lotUpdate(i, { price: Number(e.target.value) })} /></label>
            <label>Capacidade do lote<input required type="number" min={0} max={1000000} value={lot.total_capacity} onChange={e => lotUpdate(i, { total_capacity: Number(e.target.value) })} /></label>
            <label>Ordem na categoria<input type="number" min={0} value={lot.sort_order} onChange={e => lotUpdate(i, { sort_order: Number(e.target.value) })} /></label>
            <label>Estado<select value={lot.status} onChange={e => lotUpdate(i, { status: e.target.value })}><option value="ACTIVE">Ativo</option><option value="PAUSED">Pausado</option><option value="ARCHIVED">Arquivado</option></select></label>
            <label>Início de vendas<input type="datetime-local" value={lot.sales_start_date} onChange={e => lotUpdate(i, { sales_start_date: e.target.value })} /></label>
            <label>Encerramento de vendas<input type="datetime-local" value={lot.sales_end_date} onChange={e => lotUpdate(i, { sales_end_date: e.target.value })} /></label>
          </div>{lot.sales_window_version === 1 ? <div className="event-notice"><p>Janela legada sem fuso identificado, com encerramento inclusivo. As datas acima mantêm a interpretação anterior.</p><button type="button" className="btn-secondary" onClick={() => { if (window.confirm(`Confirma que revisou estas datas no fuso ${form.sales_timezone}? O fim passará a ser exclusivo.`)) lotUpdate(i, { sales_window_version: 2 }); }}>Revisar e usar o fuso do evento</button></div> : <p className="event-help">Horários em {form.sales_timezone}. O encerramento é exclusivo: para vender até o fim de um dia, use 00:00 do dia seguinte.</p>}<div>{lot.auto_closed_at && <div className="event-notice"><p>Este lote foi encerrado pela sequência automática. Uma devolução não o reabre.</p><button type="button" className="btn-secondary" disabled={lot.reopen} onClick={() => { if (window.confirm('Reabrir este lote para novas inscrições? Confira validade, vagas e categoria antes de salvar.')) lotUpdate(i, { reopen: true, status: 'ACTIVE' }); }}>{lot.reopen ? 'Reabertura pendente de salvar' : 'Reabrir para novas inscrições'}</button></div>}</div><p className="event-help">Arquivar impede novas reservas e preserva o histórico. Disponíveis no último carregamento: {lot.available_capacity ?? 'lote novo'}.</p></fieldset>)}
          {isFeatureEnabled('events.lot_auto_transition', false) && <div className="event-settings"><label><input type="checkbox" checked={form.lot_auto_transition} onChange={e => update('lot_auto_transition', e.target.checked)} />Avançar automaticamente os lotes</label>{form.lot_auto_transition && <label>Avançar por<select value={form.lot_auto_transition_trigger} onChange={e => update('lot_auto_transition_trigger', e.target.value)}><option value="BOTH">Validade e esgotamento confirmado</option><option value="TIME">Validade</option><option value="SOLD_OUT">Esgotamento confirmado</option></select></label>}<p className="event-help">A validade sempre é respeitada. Reservas temporárias não encerram definitivamente um lote.</p></div>}
          {isFeatureEnabled('events.caravan_sales', false) && <div className="event-settings"><h3>Compras por caravana</h3><label><input type="checkbox" checked={form.caravan_enabled} onChange={e => update('caravan_enabled', e.target.checked)} />{individualCaravanEnabled ? 'Permitir inscrições por caravana' : 'Permitir compra centralizada por um responsável'}</label>{form.caravan_enabled && <div className="event-form-grid"><label>Mínimo na compra centralizada<input type="number" min={2} max={100} value={form.caravan_min_size} onChange={e => update('caravan_min_size', Number(e.target.value))} /></label><label>Máximo de participantes<input type="number" min={form.caravan_min_size} max={100} value={form.caravan_max_size} onChange={e => update('caravan_max_size', Number(e.target.value))} /></label><label>Limite cumulativo por comprador<input type="number" min={form.caravan_max_size} value={form.caravan_max_per_buyer} onChange={e => update('caravan_max_per_buyer', Number(e.target.value))} /></label><label>Desconto na compra centralizada (%)<input type="number" min={0} max={100} step="0.01" value={form.caravan_discount_bps / 100} onChange={e => update('caravan_discount_bps', Math.round(Number(e.target.value) * 100))} /></label></div>}{individualCaravanEnabled ? <div className="event-caravan-modalities"><article><strong>Pagamento pelo responsável</strong><p>Uma cobrança para os participantes do pedido. O responsável pode comprar sem participar.</p></article><article><strong>Cada participante paga o seu</strong><p>O responsável compartilha um convite. Cada pessoa faz sua compra e recebe seu próprio ingresso, sem desconto agregado.</p></article><p className="event-help">O máximo vale por pedido centralizado e pelo total da caravana com pagamentos individuais. O coordenador vê apenas os totais e os nomes cuja divulgação foi autorizada.</p></div> : <p className="event-help">Uma cobrança para o grupo e um ingresso por pessoa. O responsável pode comprar sem participar. Desconto é opcional.</p>}</div>}
        </section>
      </fieldset></form>
      {tab === 'Página pública' && <section className="event-section">{!form.id ? <p>Salve o evento para preparar sua página pública.</p> : !pageLoaded ? <div className="event-page-load-state"><p role={busy ? 'status' : undefined}>{busy ? 'Carregando página…' : 'Não foi possível carregar a página.'}</p>{!busy && <button type="button" className="btn-secondary" onClick={() => void loadPage()}>Tentar novamente</button>}</div> : <>
        <div className="event-section-heading"><div><h3>Página pública</h3><p>Rascunho {page.revision} · {page.published_revision ? `Versão publicada ${page.published_revision}` : 'Ainda não publicada'}{pageDirty ? ' · Alterações não salvas' : ''}</p></div><div className="event-actions">{builderEnabled && <button type="button" className="btn-secondary" disabled={busy} onClick={() => pageAction('save')}>Salvar rascunho</button>}<button type="button" className="btn-primary" disabled={busy || pageDirty} onClick={() => pageAction('publish')}>Publicar página</button>{page.published_revision && <button type="button" className="btn-secondary" disabled={busy} onClick={() => pageAction('unpublish')}>Despublicar</button>}</div></div>
        {page.public_url && <div className="event-link"><span>{page.public_url}</span><button type="button" className="btn-secondary" disabled={!page.published_revision} onClick={async () => { try { await navigator.clipboard.writeText(page.public_url!); setMessage('Link copiado.'); } catch { setError('Não foi possível copiar. Selecione o endereço acima.'); } }}>Copiar link</button>{page.published_revision && <a href={page.public_url} target="_blank" rel="noreferrer">Abrir página</a>}</div>}
        <div className="event-page-grid"><div>{builderEnabled ? <><fieldset className="event-page-editor-fields" disabled={busy}><div className="event-theme"><label>Cor principal<input type="color" value={page.document.theme.primary_color} onChange={e => changeDocument({ ...page.document, theme: { ...page.document.theme, primary_color: e.target.value } })} /></label><label>Fundo<input type="color" value={page.document.theme.background_color} onChange={e => changeDocument({ ...page.document, theme: { ...page.document.theme, background_color: e.target.value } })} /></label><button type="button" className="btn-secondary" disabled={busy || protectedHeroImages} title={protectedHeroImages ? 'As imagens existentes são preservadas enquanto a edição do carrossel está desativada.' : undefined} onClick={() => { if (window.confirm('Substituir o rascunho atual pelo modelo padrão?')) changeDocument(defaultEventPage(form)); }}>Usar modelo padrão</button></div>{page.document.blocks.map((block, i) => <details className="event-block" key={block.id}><summary>{labels[block.type]}{!block.visible ? ' · Oculto' : ''}</summary><div className="event-block-controls"><label><input type="checkbox" checked={block.visible} disabled={busy || block.type === 'hero'} onChange={e => changeDocument({ ...page.document, blocks: page.document.blocks.map((b, n) => n === i ? { ...b, visible: e.target.checked } : b) })} />Visível</label><button type="button" aria-label={`Mover ${labels[block.type]} para cima`} disabled={busy || i === 0} onClick={() => moveBlock(i, -1)}>↑</button><button type="button" aria-label={`Mover ${labels[block.type]} para baixo`} disabled={busy || i === page.document.blocks.length - 1} onClick={() => moveBlock(i, 1)}>↓</button></div>
          <label>{block.type === 'hero' ? 'Subtítulo da capa' : 'Título'}<input maxLength={240} value={block.content.title || ''} onChange={e => changeBlock(i, { title: e.target.value })} /></label>{!['tickets', 'hero', 'gallery', 'agenda', 'faq'].includes(block.type) && <label>Texto<textarea rows={4} maxLength={8000} value={block.content.text || ''} onChange={e => changeBlock(i, { text: e.target.value })} /></label>}{block.type === 'hero' && <><p className="event-help">O nome oficial, a data e o local vêm da aba Informações.</p><label>Texto de apresentação<textarea maxLength={8000} value={block.content.text || ''} onChange={e => changeBlock(i, { text: e.target.value })} /></label><label>Texto do botão<input maxLength={240} value={block.content.cta_label || ''} onChange={e => changeBlock(i, { cta_label: e.target.value })} /></label>{heroCarouselEnabled || (block.content.images?.length || 0) > 0 ? <EventHeroImagesEditor images={block.content.images || []} enabled={heroCarouselEnabled} disabled={busy} fallbackUrl={block.content.image_url || form.image_url} uploadImage={file => sendImage(file, true, 10 * 1024 * 1024)} onChange={images => changeCoverImages(block.id, images)} onUploadingChange={setBusy} /> : <><label>Imagem da página<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => e.target.files?.[0] && upload(e.target.files[0], url => changeBlock(i, { image_url: url }), true)} /></label>{block.content.image_url && <button type="button" disabled={busy} onClick={() => changeBlock(i, { image_url: '' })}>Usar capa do evento</button>}</>}</>}{block.type === 'video' && <label>URL YouTube/Vimeo<input type="url" value={block.content.video_url || ''} onChange={e => changeBlock(i, { video_url: e.target.value })} /></label>}{block.type === 'tickets' && <p className="event-help">Preços, lotes e vagas vêm do cadastro. Nenhum preço é digitado nesta página.</p>}
          {['agenda', 'gallery', 'faq'].includes(block.type) && <><div className="event-items">{(block.content.items || []).map((item, j) => <div className="event-item" key={j}>{block.type === 'agenda' && <label>Horário<input maxLength={240} value={item.time || ''} onChange={e => changeBlock(i, { items: (block.content.items || []).map((it, n) => n === j ? { ...it, time: e.target.value } : it) })} /></label>}<label>{block.type === 'faq' ? 'Pergunta' : 'Título'}<input maxLength={240} value={item.title || ''} onChange={e => changeBlock(i, { items: (block.content.items || []).map((it, n) => n === j ? { ...it, title: e.target.value } : it) })} /></label><label>{block.type === 'faq' ? 'Resposta' : 'Descrição'}<textarea maxLength={2000} value={item.text || ''} onChange={e => changeBlock(i, { items: (block.content.items || []).map((it, n) => n === j ? { ...it, text: e.target.value } : it) })} /></label>{block.type === 'gallery' && <><label>Imagem<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => e.target.files?.[0] && upload(e.target.files[0], url => changeBlock(i, { items: (block.content.items || []).map((it, n) => n === j ? { ...it, image_url: url } : it) }), true)} /></label><label>Descrição acessível<input maxLength={240} value={item.alt || ''} onChange={e => changeBlock(i, { items: (block.content.items || []).map((it, n) => n === j ? { ...it, alt: e.target.value } : it) })} /></label></>}<button type="button" className="btn-secondary" onClick={() => changeBlock(i, { items: (block.content.items || []).filter((_, n) => n !== j) })}>Remover item</button></div>)}</div><button type="button" className="btn-secondary" disabled={(block.content.items?.length || 0) >= 40} onClick={() => changeBlock(i, { items: [...(block.content.items || []), {} as EventPageItem] })}>Adicionar item</button></>}
        </details>)}<button type="button" className="btn-secondary" disabled={busy} onClick={() => pageAction('history')}>Ver histórico</button>{history.map(entry => <div className="event-history" key={entry.revision}><span>Versão {entry.revision} · {new Date(entry.created_at).toLocaleString('pt-BR')} · {entry.action}</span><button type="button" disabled={busy} onClick={() => { if (window.confirm('Restaurar esta versão como rascunho? A página publicada só muda após nova publicação.')) pageAction('restore', entry.revision); }}>Restaurar</button></div>)}</fieldset></> : <div className="event-notice">A personalização por blocos não está habilitada neste ambiente.</div>}</div>
        <div className="event-preview-column"><div className="event-preview-device-switch"><button type="button" aria-pressed={preview === 'desktop'} onClick={() => setPreview('desktop')}>Desktop</button><button type="button" aria-pressed={preview === 'mobile'} onClick={() => setPreview('mobile')}>Celular</button></div><p className="event-help">Prévia de rascunho. Nenhuma compra é realizada aqui.</p><EventPagePreview document={page.document} event={form} mode={preview} heroCarouselEnabled={isFeatureEnabled('events.hero_carousel', false)} /></div></div>
      </>}</section>}
      {tab === 'Inscrições' && <section className="event-section"><div className="event-section-heading"><h3>Inscrições</h3><div className="event-actions"><button type="button" disabled={busy || !form.id} onClick={() => void refreshInscriptions()}>Atualizar inscrições</button>{['Pessoas', 'Pedidos', 'Caravanas'].map(view => <button type="button" key={view} aria-pressed={inscriptionView === view} onClick={() => setInscriptionView(view)}>{view}</button>)}</div></div>{!form.id ? <p>Salve o evento para acompanhar inscrições.</p> : busy ? <p>Carregando inscrições…</p> : orders.length === 0 ? <p>Ainda não há pedidos na nova jornada deste evento.</p> : <div className="event-table-wrap"><table><thead><tr>{(inscriptionView === 'Pessoas' ? ['Participante', 'Pedido', 'Situação', 'Entrada', ...(canManageFinance ? ['Atendimento'] : [])] : inscriptionView === 'Pedidos' ? ['Pedido', 'Comprador', 'Situação', 'Valor vendido', ...(canManageFinance ? ['Taxa Faith Hubs', 'Líquido da igreja'] : [])] : ['Caravana', 'Modalidade', 'Pedidos exibidos', 'Participantes exibidos']).map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{inscriptionView === 'Pessoas' ? entries.map(item => <tr key={item.id}><td>{item.attendee_name || item.name}</td><td>{item.order_id}</td><td>{statusLabel(item.status)}</td><td>{item.ticket?.status === 'USED' || item.scanned_at ? 'Presente' : 'Aguardando'}</td>{canManageFinance && <td>{item.status === 'CANCEL_REQUESTED' ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => approveCancellation(item.order_id, item.id)}>Aprovar cancelamento</button> : '—'}</td>}</tr>) : inscriptionView === 'Pedidos' ? orders.map(order => <tr key={order.id}><td>{order.id}</td><td>{order.buyer_name || order.buyer_id}</td><td>{statusLabel(order.status)}</td><td>{order.total_cents === null ? 'Restrito' : currencyValue(order.total_cents)}</td>{canManageFinance && <><td>{currencyValue(settlementFee(order.settlement))}</td><td>{order.settlement?.status === 'HELD_FOR_REVIEW' ? 'Líquido em revisão' : currencyValue(settlementNet(order.settlement))}</td></>}</tr>) : caravans.map(group => <tr key={group.id}><td>{group.name}</td><td>{caravanModeLabel(group.mode)}</td><td>{orders.filter(o => o.caravan_id === group.id).length}</td><td>{entries.filter(item => item.caravan_id === group.id).length}</td></tr>)}</tbody></table></div>}<p className="event-help">Exibindo {orders.length} pedidos recentes deste evento. Valor vendido preserva o total original do pedido. Taxa e líquido consideram os estornos confirmados e não representam saldo bancário disponível. O repasse manual exige conferência financeira; reembolsos e cancelamentos têm confirmação própria.</p></section>}
      {tab === 'Financeiro' && financialBindingsEnabled && <EventFinancialBindingSettings organizationId={props.organizationId} campusId={eventCampusId} eventId={form.id} apiUrl={props.apiUrl} getHeaders={props.getHeaders} userRole={props.userRole} />}
      {tab === 'Portaria' && <section className="event-section"><h3>Portaria do evento</h3><p>Valide o QR ou código de cada ingresso. O código da caravana não libera todos os participantes.</p><button type="button" className="btn-primary" onClick={() => props.onPortaria(form.id || undefined)}>Abrir validador de ingressos</button></section>}
    </div>
    <footer className="event-workspace-footer"><span>{busy ? 'Processando…' : props.historyOnly ? 'Histórico e atendimento de pedidos existentes.' : 'Evento e página pública são salvos separadamente.'}</span><div className="event-actions"><button type="button" className="btn-secondary" disabled={busy} onClick={() => closeRequest.current()}>Concluir</button>{canEditEvent && ['Informações', 'Ingressos e lotes'].includes(tab) && <button type="submit" form="event-workspace-form" className="btn-primary" disabled={busy || needsEventRefresh}>Salvar evento</button>}</div></footer>
  </div>;
}
