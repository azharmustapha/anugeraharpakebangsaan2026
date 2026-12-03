import Image from 'next/image';
import { resolveEventTheme } from '@/lib/event-theme';

export function EventTheme({ tema, large = false, label = 'Tema perhimpunan' }: {
  tema?: string | null;
  large?: boolean;
  label?: string;
}) {
  const theme = resolveEventTheme(tema);
  if (!theme) return null;

  return (
    <div className={`event-theme${large ? ' event-theme-display' : ''}`}>
      <p className="event-theme-label">{label}</p>
      {theme.kind === 'image' ? (
        <div data-passport-theme>
          <Image src={theme.src} alt={theme.alt} width={theme.width} height={theme.height}
            unoptimized className="event-theme-image" />
        </div>
      ) : <p className="event-theme-text">{theme.text}</p>}
    </div>
  );
}
