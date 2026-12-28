export const FALLBACK_SCENES = ['station', 'summit', 'sea', 'ladder', 'key', 'spark', 'bridge', 'eye', 'magnet', 'mirror', 'clock', 'tree', 'storm', 'fire', 'orbit', 'split', 'gift'];

export const FALLBACK_PALETTES: [string, string, string][] = [
  ['#12172b', '#ff5b36', '#ffd166'],
  ['#0c1445', '#38bdf8', '#f472b6'],
  ['#052e2b', '#14b8a6', '#fde047'],
  ['#3b0764', '#c084fc', '#fde68a'],
  ['#451a03', '#fb923c', '#fef3c7'],
  ['#1e1b4b', '#818cf8', '#fde68a'],
];

export function shortZh(zh: string, max = 18): string {
  const s = String(zh || '').split(/[；;，,（(]/)[0].trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export function artFor(word: any) {
  const w = word?.word || word || {};
  const text = String(w.w || '');
  const hash = [...text].reduce((a, c) => a + c.charCodeAt(0) * 7, 0);
  const scene = w.scene || FALLBACK_SCENES[hash % FALLBACK_SCENES.length];
  const palette = Array.isArray(w.palette) && w.palette.length === 3 ? w.palette : FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
  const caption = w.caption || `${text} · ${shortZh(w.zh || '')}`;
  return { scene, palette, caption, word: text };
}
