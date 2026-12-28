// All narration clips of one language live in a single file, public/narration/<locale>.bin:
// 4-byte little-endian header length, a JSON header {file: {text, offset, length}}, then the MP3 bytes.
type Clip = { text: string; offset: number; length: number };
type Pack = { index: Record<string, Clip>; data: ArrayBuffer; start: number };

const packs = new Map<string, Promise<Pack>>();
const urls = new Map<string, string>();

export function loadNarration(locale: 'ar' | 'en'): Promise<Pack> {
  const existing = packs.get(locale);
  if (existing) return existing;
  const loading = (async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}narration/${locale}.bin`);
    if (!response.ok) throw new Error(`Narration unavailable: ${response.status}`);
    const data = await response.arrayBuffer();
    const headerLength = new DataView(data).getUint32(0, true);
    const index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headerLength))) as Pack['index'];
    return { index, data, start: 4 + headerLength };
  })();
  packs.set(locale, loading);
  // Allow another try after a network failure.
  loading.catch(() => packs.delete(locale));
  return loading;
}

export async function narrationUrl(locale: 'ar' | 'en', file: string): Promise<string> {
  const cached = urls.get(file);
  if (cached) return cached;
  const { index, data, start } = await loadNarration(locale);
  const clip = index[file];
  if (!clip) throw new Error(`Missing narration clip: ${file}`);
  const bytes = new Uint8Array(data, start + clip.offset, clip.length);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  urls.set(file, url);
  return url;
}
