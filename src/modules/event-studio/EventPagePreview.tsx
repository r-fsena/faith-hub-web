import type { CSSProperties } from 'react';
import type { EventPageDocument } from '../../config/eventPage';
import { videoEmbedUrl } from '../../config/eventPage';
import { contrast, validHex } from '../../config/pwaExperience';
import { EventHeroCarousel } from './EventHeroCarousel';
import './EventPagePreview.css';

type PreviewEvent = { title: string; start_date: string; location: string; image_url: string };
type Props = { document: EventPageDocument; event: PreviewEvent; mode: 'desktop' | 'mobile'; heroCarouselEnabled: boolean };

// Same black/white decision used by the public page and PWA checkout.
function actionTextColor(hex: string): string {
  if (!validHex(hex)) return '#ffffff';
  const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179 ? '#000000' : '#ffffff';
}
function bodyTextColor(background: string): string {
  return validHex(background) && contrast('#172c3c', background) >= 4.5 ? '#172c3c' : actionTextColor(background);
}

/** Uses the same manual carousel as the public page; all purchase controls stay inactive. */
export default function EventPagePreview({ document, event, mode, heroCarouselEnabled }: Props) {
  return <div className={`event-page-preview ${mode}`} aria-label={`Prévia da página pública em ${mode === 'mobile' ? 'celular' : 'desktop'}`}
    style={{ background: document.theme.background_color, color: bodyTextColor(document.theme.background_color), '--event-page-color': document.theme.primary_color, '--event-page-on-primary': actionTextColor(document.theme.primary_color) } as CSSProperties}>
    {document.blocks.filter(block => block.visible).map(block => {
      if (block.type === 'hero') {
        const fallback = block.content.image_url || event.image_url;
        const images = block.content.images?.length ? block.content.images : fallback ? [{ image_url: fallback, alt: '' }] : [];
        return <EventHeroCarousel key={block.id} images={images} enabled={heroCarouselEnabled} className="event-preview-hero" style={{ minHeight: mode === 'mobile' ? 400 : 380 }}>
          <div className="event-hero-copy"><span className="event-preview-kicker">Um encontro para viver juntos</span><h1>{event.title || 'Nome do evento'}</h1>
            {block.content.title && block.content.title !== event.title && <h2>{block.content.title}</h2>}
            <p className="event-preview-date">{event.start_date || 'Data a definir'} · {event.location || 'Local a definir'}</p>
            {block.content.text && <p>{block.content.text}</p>}
            <button type="button" className="event-preview-cta" disabled>{block.content.cta_label || 'Quero participar'}</button>
          </div>
        </EventHeroCarousel>;
      }
      return <section key={block.id} className={`event-preview-block ${block.type}`}>
        {block.content.title && <h3>{block.content.title}</h3>}
        {block.content.text && <p>{block.content.text}</p>}
        {block.type === 'video' && block.content.video_url && videoEmbedUrl(block.content.video_url) && <iframe title={block.content.title || 'Vídeo do evento'} src={videoEmbedUrl(block.content.video_url)!} loading="lazy" allowFullScreen />}
        {block.type === 'location' && <p>{event.location || 'Local a definir'}</p>}
        {block.type === 'tickets' && <div><p>Ingressos e disponibilidade atualizados no momento da compra.</p><button type="button" disabled>Escolher ingresso</button></div>}
        {block.content.items?.map((item, index) => <div key={index}>{item.image_url && <img src={item.image_url} alt={item.alt || ''} loading="lazy" />}<strong>{item.time} {item.title}</strong><p>{item.text}</p></div>)}
      </section>;
    })}
  </div>;
}
