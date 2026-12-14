import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useStudioExperience } from '../context/StudioExperienceContext';
import { searchStudio, type StudioRemoteSearchResult } from '../services/studioExperience';

export { STUDIO_DESTINATIONS, destinationFor } from '../config/studioDestinations';
export type { StudioDestination } from '../config/studioDestinations';
import { STUDIO_DESTINATIONS, destinationFor, type StudioDestination } from '../config/studioDestinations';
import { canAccessStudioDestination } from '../services/studioNavigation';

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function allowed(destination: StudioDestination, role: string, isFeatureEnabled: (key: string) => boolean): boolean {
  return canAccessStudioDestination(destination.tab, role, isFeatureEnabled);
}

export function StudioSearchTrigger() {
  const { searchEnabled, setSearchOpen } = useStudioExperience();
  return (
    <button type="button" className={`search-pill studio-search-trigger ${searchEnabled ? '' : 'is-disabled'}`} onClick={() => searchEnabled && setSearchOpen(true)} disabled={!searchEnabled}>
      <span className="studio-search-icon" aria-hidden="true">⌕</span>
      <span>{searchEnabled ? 'Buscar pessoas, documentos ou ações…' : 'Busca global indisponível'}</span>
      {searchEnabled && <kbd>⌘K</kbd>}
    </button>
  );
}

interface FavoritesProps {
  role: string;
  onCloseMobile: () => void;
}

export function StudioFavoritesNav({ role, onCloseMobile }: FavoritesProps) {
  const { preferences, personalizationEnabled, navigate } = useStudioExperience();
  const { isFeatureEnabled } = useFeatureFlags();
  const items = preferences.favorite_tabs
    .map(destinationFor)
    .filter((item): item is StudioDestination => Boolean(item && allowed(item, role, isFeatureEnabled)));
  if (!personalizationEnabled || items.length === 0) return null;
  return (
    <div className="studio-favorites-nav">
      <div className="nav-category">Favoritos</div>
      {items.slice(0, 4).map(item => (
        <button key={item.tab} type="button" className="nav-item-btn favorite-nav-item" aria-label={item.label} title={item.label} onClick={() => { navigate(item.tab); onCloseMobile(); }}>
          <span className="nav-item-left"><span className="favorite-nav-icon">{item.icon}</span><span className="studio-nav-label">{item.label}</span></span>
          <span aria-hidden="true">★</span>
        </button>
      ))}
    </div>
  );
}

interface PaletteProps {
  organizationId: string;
  campusId: string;
  role: string;
}

type PaletteItem = StudioDestination & { remoteKind?: 'member' | 'document'; remoteId?: string };

export function StudioCommandPalette({ organizationId, campusId, role }: PaletteProps) {
  const {
    searchEnabled, searchOpen, setSearchOpen, navigate, preferences, personalizationEnabled,
    toggleFavorite, isFavorite
  } = useStudioExperience();
  const { isFeatureEnabled } = useFeatureFlags();
  const [term, setTerm] = useState('');
  const [remote, setRemote] = useState<StudioRemoteSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const visibleDestinations = useMemo(() => STUDIO_DESTINATIONS.filter(item => allowed(item, role, isFeatureEnabled)), [isFeatureEnabled, role]);
  const localResults = useMemo(() => {
    const query = normalize(term.trim());
    if (!query) {
      const orderedTabs = [...preferences.favorite_tabs, ...preferences.recent_tabs.map(item => item.tab)];
      return [...new Set(orderedTabs)].map(tab => visibleDestinations.find(item => item.tab === tab)).filter(Boolean).slice(0, 8) as StudioDestination[];
    }
    return visibleDestinations.filter(item => normalize(`${item.label} ${item.area} ${item.description} ${item.keywords}`).includes(query)).slice(0, 10);
  }, [preferences.favorite_tabs, preferences.recent_tabs, term, visibleDestinations]);

  const allResults: PaletteItem[] = useMemo(() => [
    ...localResults,
    ...remote.map(item => ({
      tab: item.tab, label: item.title, area: item.kind === 'member' ? 'Pessoa' : 'Documento',
      description: item.subtitle, icon: item.kind === 'member' ? '👤' : '📄', keywords: '',
      remoteKind: item.kind, remoteId: item.id
    }))
  ], [localResults, remote]);

  useEffect(() => {
    if (!searchEnabled) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setSearchOpen(true);
      }
      if (event.key === 'Escape' && searchOpen) setSearchOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [searchEnabled, searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setTerm(''); setRemote([]); setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen || term.trim().length < 2) { setRemote([]); setSearching(false); return; }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchStudio(organizationId, campusId, term.trim(), controller.signal)
        .then(setRemote).catch(error => { if (error?.name !== 'AbortError') setRemote([]); })
        .finally(() => setSearching(false));
    }, 260);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [campusId, organizationId, searchOpen, term]);

  useEffect(() => setActiveIndex(0), [term, remote.length]);

  if (!searchEnabled || !searchOpen) return null;
  const select = (item: PaletteItem) => navigate(item.tab);
  return createPortal(
    <div className="studio-command-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setSearchOpen(false)}>
      <section className="studio-command-palette" role="dialog" aria-modal="true" aria-label="Busca global do Studio">
        <div className="studio-command-input-row">
          <span aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            value={term}
            onChange={event => setTerm(event.target.value)}
            placeholder="Busque uma pessoa, documento, tela ou ação…"
            onKeyDown={event => {
              if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(index => Math.min(allResults.length - 1, index + 1)); }
              if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(index => Math.max(0, index - 1)); }
              if (event.key === 'Enter' && allResults[activeIndex]) { event.preventDefault(); select(allResults[activeIndex]); }
            }}
          />
          {searching ? <span className="studio-searching">Buscando…</span> : <kbd>ESC</kbd>}
        </div>
        <div className="studio-command-body">
          {!term && <div className="studio-command-section-label">{personalizationEnabled && localResults.length ? 'Favoritos e recentes' : 'Acesso rápido'}</div>}
          {term && <div className="studio-command-section-label">Resultados para “{term}”</div>}
          {allResults.length === 0 && !searching ? (
            <div className="studio-command-empty"><strong>Nenhum resultado encontrado</strong><span>Tente buscar pelo nome de uma pessoa, documento ou atividade.</span></div>
          ) : (
            <div className="studio-command-results">
              {allResults.map((item, index) => (
                <div key={`${item.remoteKind || 'nav'}-${item.remoteId || item.tab}-${index}`} className={`studio-command-result ${activeIndex === index ? 'is-active' : ''}`}>
                  <button type="button" className="studio-command-result-main" onMouseEnter={() => setActiveIndex(index)} onClick={() => select(item)}>
                    <span className="studio-command-result-icon">{item.icon}</span>
                    <span><strong>{item.label}</strong><small>{item.area} · {item.description}</small></span>
                  </button>
                  {!item.remoteKind && personalizationEnabled && (
                    <button type="button" className={`studio-result-favorite ${isFavorite(item.tab) ? 'is-favorite' : ''}`} onClick={() => toggleFavorite(item.tab)} aria-label={isFavorite(item.tab) ? `Remover ${item.label} dos favoritos` : `Favoritar ${item.label}`}>★</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <footer className="studio-command-footer"><span>↑↓ navegar</span><span>↵ abrir</span><span>⌘K buscar</span></footer>
      </section>
    </div>, document.body
  );
}
