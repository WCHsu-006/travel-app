/** Korean (Hangul) part of a name, which Korean map apps search best. */
export function hangulPart(title: string): string | null {
  const runs = title.match(/[\uAC00-\uD7A3][\uAC00-\uD7A3\s]*/g);
  if (!runs) return null;
  return runs.map((s) => s.trim()).sort((a, b) => b.length - a.length)[0] || null;
}

const strip = (s: string) => s.replace(/[(（][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();

export function naverUrl(title: string, destination: string) {
  const q = hangulPart(title) ?? `${destination} ${strip(title)}`.trim();
  return `https://map.naver.com/p/search/${encodeURIComponent(q)}`;
}

export function googleUrl(title: string, destination: string) {
  const q = `${strip(title)} ${destination}`.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

const isUrl = (s?: string) => !!s && /^https?:\/\//i.test(s.trim());

/** Map links for an itinerary entry: a pasted map URL wins, then the place, then the title. */
export function mapLinks(title: string, place: string | undefined, destination: string): { naver: string; google: string; direct?: string } {
  if (isUrl(place)) return { naver: '', google: '', direct: place!.trim() };
  const q = place?.trim() || title;
  return { naver: naverUrl(q, place?.trim() ? '' : destination), google: googleUrl(q, place?.trim() ? '' : destination) };
}
