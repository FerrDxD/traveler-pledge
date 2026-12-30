// Tata letak catatan murni (tanpa PixiJS): wrapping dan paginasi agar teks tidak overflow panel.

export type TextMeasure = (text: string) => number;

/**
 * Pecah teks menjadi baris yang muat dalam `maxWidth`.
 * Baris kosong dipertahankan sebagai pemisah paragraf; kata yang terlalu panjang dipecah per karakter.
 */
export function wrapNoteText(text: string, maxWidth: number, measure: TextMeasure): string[] {
  const lines: string[] = [];
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (trimmed === '') {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of trimmed.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (measure(word) > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (chunk && measure(chunk + ch) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  while (lines.length > 0 && lines[0] === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines.length > 0 ? lines : [''];
}

/** Pecah baris menjadi halaman; halaman baru tidak diawali baris kosong. */
export function paginateLines(lines: string[], linesPerPage: number): string[][] {
  const per = Math.max(1, Math.floor(linesPerPage));
  const pages: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    if (current.length >= per) {
      pages.push(current);
      current = [];
    }
    if (current.length === 0 && line === '' && pages.length > 0) continue;
    current.push(line);
  }
  if (current.length > 0 || pages.length === 0) pages.push(current.length > 0 ? current : ['']);
  return pages;
}
