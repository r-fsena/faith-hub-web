import { useEffect, useRef, useState } from 'react';
import type { EventPageImage } from '../../config/eventPage';
import { MAX_HERO_IMAGES } from '../../config/eventPage';
import './EventHeroImagesEditor.css';

const MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 10 * 1024 * 1024;
type Props = {
  images: EventPageImage[];
  enabled: boolean;
  disabled?: boolean;
  fallbackUrl?: string;
  uploadImage: (file: File) => Promise<string>;
  onChange: (images: EventPageImage[]) => void;
  onUploadingChange: (uploading: boolean) => void;
};

/** Edits an ordered list without ever replacing successful uploads after a later failure. */
export default function EventHeroImagesEditor({ images, enabled, disabled = false, fallbackUrl, uploadImage, onChange, onUploadingChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef(images);
  const mounted = useRef(true);
  const uploadingRef = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  imagesRef.current = images;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (uploadingRef.current) onUploadingChange(false); }; }, [onUploadingChange]);
  const locked = !enabled || disabled || uploading;
  const commit = (next: EventPageImage[]) => { imagesRef.current = next; onChange(next); };
  const move = (index: number, delta: number) => {
    if (locked) return;
    const next = [...imagesRef.current], destination = index + delta;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    commit(next); setNotice(`Imagem movida para a posição ${destination + 1} de ${next.length}.`);
  };
  const remove = (index: number) => {
    if (locked) return;
    commit(imagesRef.current.filter((_, position) => position !== index));
    setNotice('Imagem removida do rascunho. A página publicada só muda após uma nova publicação.');
    requestAnimationFrame(() => inputRef.current?.previousElementSibling instanceof HTMLButtonElement && (inputRef.current.previousElementSibling as HTMLButtonElement).focus());
  };
  const addFiles = async (files: FileList | null) => {
    if (!files?.length || locked) return;
    const queue = Array.from(files);
    setErrors([]); setNotice(''); setUploading(true); uploadingRef.current = true; onUploadingChange(true);
    let succeeded = 0;
    try {
      for (let index = 0; index < queue.length; index++) {
        if (!mounted.current) break;
        const file = queue[index];
        setProgress({ done: index, total: queue.length, current: file.name });
        try {
          if (imagesRef.current.length >= MAX_HERO_IMAGES) throw Error(`O limite é de ${MAX_HERO_IMAGES} imagens na capa.`);
          if (!MIME_TYPES.includes(file.type) || file.size < 1 || file.size > MAX_BYTES) throw Error('Use uma imagem JPG, PNG, WebP ou GIF de até 10 MB.');
          const imageUrl = await uploadImage(file);
          if (!mounted.current) break;
          if (imagesRef.current.some(image => image.image_url === imageUrl)) throw Error('Esta imagem já está na capa.');
          commit([...imagesRef.current, { image_url: imageUrl, alt: '' }]); succeeded++;
        } catch (error) {
          if (mounted.current) setErrors(previous => [...previous, `${file.name}: ${(error as Error).message}`]);
        }
        if (mounted.current) setProgress({ done: index + 1, total: queue.length, current: '' });
      }
      if (mounted.current) setNotice(succeeded ? `${succeeded} ${succeeded === 1 ? 'imagem adicionada' : 'imagens adicionadas'} ao rascunho. Revise as descrições e salve antes de publicar.` : 'Nenhuma nova imagem foi adicionada. As imagens anteriores foram preservadas.');
    } finally {
      uploadingRef.current = false;
      if (mounted.current) { setUploading(false); onUploadingChange(false); if (inputRef.current) inputRef.current.value = ''; }
    }
  };
  return <section className="event-hero-editor" aria-label="Imagens da capa">
    <div className="event-hero-editor-heading"><div><h4>Imagens da capa</h4><p>Adicione até {MAX_HERO_IMAGES} imagens e escolha a ordem. Sem troca automática.</p></div><span className="event-hero-image-count">{images.length} de {MAX_HERO_IMAGES}</span></div>
    {!enabled && <p className="event-hero-readonly" role="note">A edição do carrossel está desativada neste ambiente. As imagens já salvas serão preservadas; a prévia usa a primeira imagem.</p>}
    <div className="event-hero-add"><button type="button" className="btn-secondary" disabled={locked || images.length >= MAX_HERO_IMAGES} onClick={() => inputRef.current?.click()}>Adicionar imagens</button><input type="file" ref={inputRef} hidden multiple disabled={locked || images.length >= MAX_HERO_IMAGES} accept={MIME_TYPES.join(',')} aria-label="Adicionar imagens à capa" onChange={event => void addFiles(event.target.files)} /><span>JPG, PNG, WebP ou GIF · até 10 MB · prefira imagens horizontais</span></div>
    {progress && <div className="event-hero-upload-progress" role="status" aria-live="polite"><span>{uploading && progress.current ? `Enviando ${progress.done + 1} de ${progress.total}: ${progress.current}` : `${progress.done} de ${progress.total} arquivos processados`}</span><progress max={progress.total} value={progress.done} aria-label="Progresso do envio das imagens" /></div>}
    {errors.length > 0 && <div className="event-hero-upload-errors" role="alert"><strong>Alguns arquivos não foram adicionados</strong><ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul><p>As imagens enviadas com sucesso continuam no rascunho.</p></div>}
    {notice && <p className="event-hero-announcement" role="status" aria-live="polite">{notice}</p>}
    {images.length > 0 ? <ol className="event-hero-image-list">{images.map((image, index) => <li className="event-hero-image-item" key={image.image_url}>
      <div className="event-hero-thumbnail"><img src={image.image_url} alt={image.alt} loading="lazy" /><span>{index + 1}</span></div>
      <div className="event-hero-image-content"><label>Descrição da imagem {index + 1}<input maxLength={240} disabled={locked} value={image.alt} onChange={event => { if (!locked) commit(imagesRef.current.map((entry, position) => position === index ? { ...entry, alt: event.target.value } : entry)); }} placeholder="Descreva o que a imagem comunica" /></label><small>Deixe vazio quando a imagem for apenas decorativa.</small><div className="event-hero-image-actions"><button type="button" className="btn-secondary" disabled={locked || index === 0} aria-label={`Mover imagem ${index + 1} para cima`} onClick={() => move(index, -1)}>↑ <span>Subir</span></button><button type="button" className="btn-secondary" disabled={locked || index === images.length - 1} aria-label={`Mover imagem ${index + 1} para baixo`} onClick={() => move(index, 1)}>↓ <span>Descer</span></button><button type="button" className="event-hero-remove" disabled={locked} aria-label={`Remover imagem ${index + 1}`} onClick={() => remove(index)}>Remover</button></div></div>
    </li>)}</ol> : <div className="event-hero-empty">{fallbackUrl ? <><img src={fallbackUrl} alt="Capa atual do evento" /><p>A imagem atual continua sendo usada até você adicionar imagens à capa.</p></> : <p>Comece pela imagem que melhor apresenta seu encontro. Você pode adicionar outras depois.</p>}</div>}
  </section>;
}
