import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getAuthHeaders } from '../../services/apiClient';
import { normalizeRole } from '../../config/userRoles';
import './EventPlatformSettings.css';
const API_URL = import.meta.env.VITE_API_URL || 'https://usl72lj2m5.execute-api.us-east-2.amazonaws.com';
type Settings = { revision: number; enabled: boolean; platform_fee_bps: number | null; environment: string; gateway_cost_bearer: 'PLATFORM'; payout_mode: 'MANUAL' };
const empty: Settings = { revision: 0, enabled: false, platform_fee_bps: null, environment: '', gateway_cost_bearer: 'PLATFORM', payout_mode: 'MANUAL' };
/** Only mounted with the canonical profile returned by /members/me; the API enforces it again. */
export default function EventPlatformSettings({ userRole }: { userRole?: string }) {
  return normalizeRole(userRole) === 'SUPERADMIN' ? <SettingsForm /> : null;
}
function SettingsForm() {
  const [settings, setSettings] = useState<Settings>(empty);
  const [percent, setPercent] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const accept = (value: Settings) => { setSettings(value); setPercent(value.platform_fee_bps === null ? '' : String(value.platform_fee_bps / 100)); setEnabled(value.enabled); setLoaded(true); };
  const request = async (method = 'GET', payload?: unknown) => {
    const response = await fetch(`${API_URL}/event-platform/settings`, { method, headers: await getAuthHeaders({ 'x-organization-id': 'global' }), body: payload === undefined ? undefined : JSON.stringify(payload) });
    const body = await response.json();
    if (!response.ok) throw Error(response.status === 409 ? 'Outra pessoa atualizou esta política. Recarregue e revise antes de salvar.' : body.message || 'Não foi possível consultar o recebimento de eventos.');
    return body.data as Settings;
  };
  const load = async () => { setLoading(true); setError(''); try { accept(await request()); } catch (e) { setError((e as Error).message); setLoaded(false); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, []);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    const rate = percent === '' ? null : Number(percent);
    if (rate === null || !Number.isFinite(rate) || rate < 0 || rate > 100 || Math.abs(rate * 100 - Math.round(rate * 100)) > .00001) { setError('Informe um percentual entre 0 e 100, com até duas casas decimais.'); return; }
    if (!window.confirm(`Salvar a política de ${rate.toLocaleString('pt-BR')}% para novas vendas pagas de eventos no ambiente ${settings.environment}? Pedidos já emitidos mantêm suas condições. O repasse bancário continua manual.`)) return;
    setSaving(true);
    try { accept(await request('PUT', { expected_revision: settings.revision, enabled, platform_fee_bps: Math.round(rate * 100) })); setMessage('Política salva. As novas vendas elegíveis usarão estas condições; pedidos existentes foram preservados.'); }
    catch (e) { setError((e as Error).message); } finally { setSaving(false); }
  };
  return <section className="event-platform-settings" aria-labelledby="event-platform-title">
    <div className="event-platform-heading"><div><span className="event-platform-eyebrow">Administração da plataforma</span><h2 id="event-platform-title">Recebimento de eventos</h2><p>Recebimento centralizado no Faith Hubs e repasse posterior para a igreja.</p></div><span className="event-platform-environment">{settings.environment || 'Consultando ambiente'}</span></div>
    <p className="event-platform-policy">A taxa é um percentual fixo para as igrejas deste ambiente. Os custos do gateway são absorvidos pela plataforma. O repasse é manual: salvar esta política não transfere dinheiro para contas bancárias.</p>
    {error && <div className="event-platform-feedback error" role="alert">{error}<button type="button" className="btn-secondary" disabled={loading || saving} onClick={() => void load()}>Recarregar</button></div>}
    {message && <div className="event-platform-feedback" role="status">{message}</div>}
    {loading ? <p aria-busy="true">Carregando política de recebimento…</p> : <form onSubmit={save}>
      <label className="event-platform-rate">Percentual da plataforma (%)<input type="number" min={0} max={100} step="0.01" required value={percent} disabled={!loaded || saving} placeholder="Ainda não definido" onChange={e => setPercent(e.target.value)} /><small>Exemplo: 5 significa 5% do valor pago pelo ingresso.</small></label>
      <label className="event-platform-toggle"><input type="checkbox" checked={enabled} disabled={!loaded || saving} onChange={e => setEnabled(e.target.checked)} />Habilitar esta política para novas vendas pagas</label>
      <p className="event-platform-policy">As vendas também dependem dos controles de Eventos, do direito contratado e da integração de pagamento homologada. Desabilitar novas vendas preserva pagamentos, ingressos e obrigações existentes.</p>
      <div className="event-platform-footer"><span>Revisão {settings.revision} · Repasse manual</span><button type="submit" className="btn-primary" disabled={!loaded || saving}>{saving ? 'Salvando…' : 'Salvar política de eventos'}</button></div>
    </form>}
  </section>;
}
