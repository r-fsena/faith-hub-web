import { useCallback, useEffect, useRef } from 'react';

export interface EventFinanceClientScope {
  organizationId: string;
  campusId: string | null;
  apiUrl: string;
  getHeaders: () => Promise<Record<string, string>>;
}
export interface EventFinanceRequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: Record<string, unknown>;
  query?: Record<string, string>;
}
export type EventFinanceRequest = (path: string, options?: EventFinanceRequestOptions) => Promise<any>;
export const isEventFinanceAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

/** Every request carries the current trusted UI scope; the server enforces it independently. */
export function useEventFinanceClient({ organizationId, campusId, apiUrl, getHeaders }: EventFinanceClientScope): EventFinanceRequest {
  const requests = useRef(new Set<AbortController>());
  const headerSource = useRef(getHeaders); headerSource.current = getHeaders;
  useEffect(() => {
    const active = requests.current;
    return () => { for (const controller of active) controller.abort(); active.clear(); };
  }, []);
  return useCallback(async (path, options = {}) => {
    const controller = new AbortController(); requests.current.add(controller);
    const method = options.method || 'GET';
    try {
      const headers = await headerSource.current();
      if (controller.signal.aborted) throw new DOMException('Request cancelled', 'AbortError');
      const query = new URLSearchParams({ ...(options.query || {}), organization_id: organizationId });
      const response = await fetch(`${apiUrl}${path}?${query}`, {
        method, signal: controller.signal, cache: 'no-store',
        headers: { ...headers, 'Content-Type': 'application/json', 'x-organization-id': organizationId, ...(campusId ? { 'x-campus-id': campusId } : {}) },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ ...(options.body || {}), organization_id: organizationId, campus_id: campusId }) }),
      });
      let body: any;
      try { body = await response.json(); } catch { throw Error('Não foi possível conferir os dados financeiros. Tente novamente.'); }
      if (!response.ok) {
        const error = new Error(response.status === 409 ? 'Os dados foram atualizados. Recarregue antes de continuar.'
          : typeof body?.message === 'string' ? body.message : 'Não foi possível concluir a operação financeira.');
        Object.assign(error, { conflict: response.status === 409 }); throw error;
      }
      return body;
    } catch (error) {
      if (error instanceof TypeError) throw Error('Não foi possível conectar ao serviço financeiro. Tente novamente.');
      throw error;
    } finally { requests.current.delete(controller); }
  }, [organizationId, campusId, apiUrl]);
}

export function eventFinanceError(error: unknown): string {
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
}

/** Provider onboarding URLs may contain private access tokens; never persist or log them in the UI. */
export function safeEventOnboardingUrl(value: unknown, expiresAt: string | null): string | null {
  if (typeof value !== 'string' || value.length > 4096) return null;
  if (expiresAt !== null && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || !(url.hostname === 'asaas.com' || url.hostname.endsWith('.asaas.com'))) return null;
    return url.toString();
  } catch { return null; }
}
