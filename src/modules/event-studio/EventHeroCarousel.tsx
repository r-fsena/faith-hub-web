import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { EventPageImage } from '../../config/eventPage';
import './EventHeroCarousel.css';

interface EventHeroCarouselProps {
  images: EventPageImage[];
  enabled: boolean;
  children: ReactNode;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** Manual image carousel: no timers, autoplay, video, or changes to the event's official content. */
export function EventHeroCarousel({ images, enabled, children, label = 'Imagens de capa do evento', className = '', style }: EventHeroCarouselProps) {
  const [index, setIndex] = useState(0), [failed, setFailed] = useState<string[]>([]);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const slidesId = useId();
  const signature = JSON.stringify(images.map(image => [image.image_url, image.alt]));
  const interactive = enabled && images.length > 1;
  const visibleIndex = interactive ? Math.min(index, images.length - 1) : 0;
  const slides = enabled ? images : images.slice(0, 1);

  useEffect(() => { setIndex(0); setFailed([]); gesture.current = null; }, [signature, enabled]);
  const select = (next: number) => setIndex((next + images.length) % images.length);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!interactive) return;
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && !target.closest('[data-hero-controls]')) return;
    const next = event.key === 'ArrowRight' ? visibleIndex + 1 : event.key === 'ArrowLeft' ? visibleIndex - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? images.length - 1 : null;
    if (next === null) return;
    event.preventDefault(); select(next);
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!interactive || !['touch', 'pen'].includes(event.pointerType) || (event.target as HTMLElement).closest('a,button,input,select,textarea')) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = gesture.current; gesture.current = null;
    if (!interactive || !start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) select(visibleIndex + (dx < 0 ? 1 : -1));
  };

  return <section className={`event-hero ${interactive ? 'event-hero--carousel' : ''} ${className}`.trim()} style={style}
    role="region" aria-label={label} aria-roledescription={interactive ? 'carrossel' : undefined}
    tabIndex={interactive ? 0 : undefined} onKeyDown={onKeyDown}
    onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { gesture.current = null; }}>
    <div className="event-hero-slides" id={slidesId}>
      {slides.map((image, at) => <figure className="event-hero-slide" key={image.image_url} hidden={at !== visibleIndex}
        role={interactive ? 'group' : undefined} aria-roledescription={interactive ? 'imagem' : undefined}
        aria-label={interactive ? `${at + 1} de ${images.length}` : undefined}>
        <img src={image.image_url} alt={image.alt} className={`event-hero-image${failed.includes(image.image_url) ? ' event-hero-image--failed' : ''}`}
          loading={at === 0 ? 'eager' : 'lazy'} fetchPriority={at === 0 ? 'high' : 'low'} decoding={at === 0 ? 'auto' : 'async'} draggable={false}
          onError={() => setFailed(current => current.includes(image.image_url) ? current : [...current, image.image_url])} />
      </figure>)}
    </div>
    {children}
    {interactive && <div className="event-hero-controls" data-hero-controls>
      <button type="button" className="event-hero-arrow" aria-label="Imagem anterior" aria-controls={slidesId} onClick={() => select(visibleIndex - 1)}><span aria-hidden="true">‹</span></button>
      <div className="event-hero-pagination" role="group" aria-label="Escolher imagem de capa">
        {images.map((image, at) => <button type="button" key={image.image_url} aria-label={`Ir para a imagem ${at + 1}`} aria-current={at === visibleIndex ? 'true' : undefined}
          aria-controls={slidesId} onClick={() => select(at)}><span aria-hidden="true" /></button>)}
      </div>
      <span className="event-hero-count" aria-hidden="true">{visibleIndex + 1}/{images.length}</span>
      <button type="button" className="event-hero-arrow" aria-label="Próxima imagem" aria-controls={slidesId} onClick={() => select(visibleIndex + 1)}><span aria-hidden="true">›</span></button>
    </div>}
    {interactive && <p className="event-hero-status" role="status" aria-live="polite" aria-atomic="true">{failed.includes(images[visibleIndex]?.image_url) ? 'Esta imagem não carregou. Use os controles para escolher outra capa.' : `Imagem ${visibleIndex + 1} de ${images.length}${images[visibleIndex]?.alt ? `: ${images[visibleIndex].alt}` : ''}`}</p>}
  </section>;
}
