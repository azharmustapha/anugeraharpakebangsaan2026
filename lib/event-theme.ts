export const DEFAULT_EVENT_THEME = 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026';

// Kept for historical session metadata and existing saved cards.
export const METAMORFOSIS_THEME_IMAGE = '/metamorfosis.png';

type EventThemeContent =
  | { kind: 'text'; text: string }
  | { kind: 'image'; src: string; alt: string; width: number; height: number };

export function resolveEventTheme(value: string | null | undefined): EventThemeContent | null {
  const text = value?.trim();
  if (!text) return { kind: 'text', text: DEFAULT_EVENT_THEME };
  if (text === METAMORFOSIS_THEME_IMAGE) {
    return { kind: 'image', src: METAMORFOSIS_THEME_IMAGE, alt: 'METAMORFOSIS', width: 2172, height: 724 };
  }
  return { kind: 'text', text };
}
