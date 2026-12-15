import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { destinationFor } from '../config/studioDestinations';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { studioAreaFor } from '../services/studioNavigation';
import { selectedStudioNavigationItem, studioNavigationItems } from '../services/studioNavigationPresentation';
import { StudioFlyoutContext } from '../context/StudioFlyoutContext';
import './studio-flyout.css';

const mobileQuery = '(max-width: 1024px)';
const subscribeViewport = (callback: () => void) => {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
};
const mobileSnapshot = () => window.matchMedia(mobileQuery).matches;
const serverSnapshot = () => false;

interface Props {
  activeTab: string;
  intelligenceView: string;
  role: string;
  onNavigate: (tab: string) => void;
  onIntelligenceView: (view: string) => void;
  onSelected: (keyboard: boolean) => void;
  children: ReactNode;
}

function placementFor(anchor: HTMLElement) {
  const box = anchor.getBoundingClientRect();
  const mobile = mobileSnapshot();
  const width = Math.min(340, window.innerWidth - 32);
  const left = mobile ? 16 : Math.max(16, Math.min(box.right + 24, window.innerWidth - width - 16));
  const top = mobile ? 24 : Math.max(16, Math.min(box.top, window.innerHeight - 420));
  return { top, left, width, maxHeight: Math.max(120, window.innerHeight - top - 16) };
}

/** Uses the real navigation callbacks and catalog; no global click interception. */
export function StudioFlyoutNavigation({ activeTab, intelligenceView, role, onNavigate, onIntelligenceView, onSelected, children }: Props) {
  const { isFeatureEnabled } = useFeatureFlags();
  const mobile = useSyncExternalStore(subscribeViewport, mobileSnapshot, serverSnapshot);
  const id = useId();
  const [opened, setOpened] = useState<{ tab: string; position: ReturnType<typeof placementFor> } | null>(null);
  const [tip, setTip] = useState<{ tab: string; label: string; top: number; left: number } | null>(null);
  const nav = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepTip = useCallback(() => { if (tipTimer.current) clearTimeout(tipTimer.current); }, []);
  const leaveTip = () => {
    keepTip();
    tipTimer.current = setTimeout(() => {
      // Focus remains an independent trigger after the pointer leaves the icon.
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || focused.getAttribute('aria-describedby') !== `${id}-tip`) setTip(null);
    }, 120);
  };
  useEffect(() => () => keepTip(), [keepTip]);
  useEffect(() => {
    if (!tip) return;
    const dismiss = () => setTip(null);
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss(); };
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    document.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
      document.removeEventListener('keydown', key);
    };
  }, [tip]);
  const close = useCallback((restoreFocus = false) => {
    setOpened(null);
    setTip(null);
    if (restoreFocus) {
      const button = trigger.current;
      requestAnimationFrame(() => button?.isConnected && button.focus({ preventScroll: true }));
    }
  }, []);
  const openTab = opened?.tab;
  const navRef = useCallback((element: HTMLElement | null) => { nav.current = element; }, []);

  useEffect(() => {
    if (!openTab) return;
    panel.current?.querySelector<HTMLButtonElement>('[data-flyout-destination]')?.focus({ preventScroll: true });
    const outside = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Node && !nav.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
      if (!mobile || event.key !== 'Tab' || !panel.current) return;
      const controls = [...panel.current.querySelectorAll<HTMLButtonElement>('button')];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const reposition = () => {
      const button = trigger.current;
      if (button) setOpened(current => current ? { ...current, position: placementFor(button) } : null);
    };
    const history = () => close();
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('popstate', history);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('popstate', history);
    };
  }, [openTab, mobile, close]);

  useEffect(() => {
    if (!openTab || !mobile) return;
    const app = nav.current?.closest<HTMLElement>('.app-container');
    const priorInert = app?.inert;
    const priorOverflow = document.body.style.overflow;
    if (app) app.inert = true;
    document.body.style.overflow = 'hidden';
    return () => {
      if (app) app.inert = priorInert || false;
      document.body.style.overflow = priorOverflow;
    };
  }, [openTab, mobile]);

  const items = openTab ? studioNavigationItems(openTab, role, isFeatureEnabled) : [];
  const selected = openTab ? selectedStudioNavigationItem(openTab, activeTab, intelligenceView, role, isFeatureEnabled) : undefined;
  const label = destinationFor(openTab || '')?.label || '';
  const showTip = (tab: string, name: string, button: HTMLButtonElement) => {
    if (opened || mobile) return;
    keepTip();
    const position = placementFor(button);
    setTip({ tab, label: name, top: Math.min(button.getBoundingClientRect().top, window.innerHeight - 52), left: position.left });
  };
  const choose = (key: string, keyboard: boolean) => {
    close();
    if (openTab === 'intelligence') onIntelligenceView(key); else onNavigate(key);
    onSelected(keyboard);
  };
  return <StudioFlyoutContext.Provider value={{
      navRef,
      buttonProps: (tab, name) => {
        const options = studioNavigationItems(tab, role, isFeatureEnabled);
        const expandable = options.length > 1;
        return {
          'aria-haspopup': expandable ? 'dialog' : undefined,
          'aria-expanded': expandable ? openTab === tab : undefined,
          'aria-controls': expandable && openTab === tab ? `${id}-panel` : undefined,
          'aria-describedby': tip?.tab === tab ? `${id}-tip` : undefined,
          onMouseEnter: event => showTip(tab, name, event.currentTarget),
          onMouseLeave: leaveTip,
          onFocus: event => showTip(tab, name, event.currentTarget),
          onBlur: () => setTip(null),
          onClick: event => {
            trigger.current = event.currentTarget;
            setTip(null);
            if (!options.length) return;
            if (!expandable) {
              close();
              if (tab === 'intelligence') onIntelligenceView(options[0].key); else onNavigate(tab);
              onSelected(event.detail === 0);
            } else if (openTab === tab) close(true);
            else setOpened({ tab, position: placementFor(event.currentTarget) });
          }
        };
      }
    }}>
    {children}
    {createPortal(<>
      {tip && !opened && !mobile && <div id={`${id}-tip`} className="studio-flyout-tooltip" role="tooltip" onMouseEnter={keepTip} onMouseLeave={leaveTip} style={{ top: tip.top, left: tip.left }}>{tip.label}</div>}
      {opened && items.length > 0 && <>
        {mobile && <div className="studio-flyout-mobile-scrim" aria-hidden="true" onPointerDown={() => close(true)} />}
        <div ref={panel} id={`${id}-panel`} className="studio-flyout-panel" role="dialog" aria-modal={mobile || undefined} aria-labelledby={`${id}-title`} style={opened.position}>
          <header className="studio-flyout-header">
            <div><span className="studio-flyout-eyebrow">Navegar para</span><h2 id={`${id}-title`}>{label}</h2></div>
            <button type="button" className="studio-flyout-close" aria-label={`Fechar menu de ${label}`} onClick={() => close(true)}>×</button>
          </header>
          <nav aria-label={`Seções de ${label}`} className="studio-flyout-items">
            {items.map((item, index) => <div key={item.key}>
              {item.group && item.group !== items[index - 1]?.group && <h3 className="studio-flyout-group">{item.group}</h3>}
              <button type="button" data-flyout-destination={item.key} className="studio-flyout-item" aria-current={studioAreaFor(activeTab)?.tab === openTab && selected === item.key ? 'page' : undefined} onClick={event => choose(item.key, event.detail === 0)}>
                <span>{item.label}</span><span className="studio-flyout-item-mark" aria-hidden="true">{studioAreaFor(activeTab)?.tab === openTab && selected === item.key ? '●' : '›'}</span>
              </button>
            </div>)}
          </nav>
        </div>
      </>}
    </>, document.body)}
  </StudioFlyoutContext.Provider>;
}
