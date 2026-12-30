import { describe, it, expect } from 'vitest';
import { paginateLines, wrapNoteText } from '@/ui/noteLayout';
import notes from '@/data/notes.json';

// Font monospace: 6px per karakter, cukup untuk menguji logika tanpa DOM/PixiJS.
const measure = (s: string) => s.length * 6;

describe('wrapNoteText', () => {
  it('membungkus kata sesuai lebar maksimum tanpa melewati batas', () => {
    const lines = wrapNoteText('satu dua tiga empat lima enam', 6 * 10, measure);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(60);
    expect(lines.join(' ')).toBe('satu dua tiga empat lima enam');
  });

  it('mempertahankan paragraf sebagai baris kosong dan memangkas baris kosong tepi', () => {
    const lines = wrapNoteText('\n\nParagraf satu.\n\nParagraf dua.\n\n', 300, measure);
    expect(lines).toEqual(['Paragraf satu.', '', 'Paragraf dua.']);
  });

  it('memecah kata yang lebih panjang dari lebar maksimum', () => {
    const lines = wrapNoteText('abcdefghijkl', 6 * 5, measure);
    expect(lines).toEqual(['abcde', 'fghij', 'kl']);
  });

  it('teks kosong tetap menghasilkan satu baris', () => {
    expect(wrapNoteText('', 100, measure)).toEqual(['']);
  });
});

describe('paginateLines', () => {
  it('membagi baris per halaman dan tidak mengawali halaman dengan baris kosong', () => {
    const pages = paginateLines(['a', '', 'b', '', 'c', 'd'], 2);
    expect(pages).toEqual([
      ['a', ''],
      ['b', ''],
      ['c', 'd'],
    ]);
  });

  it('selalu menghasilkan minimal satu halaman', () => {
    expect(paginateLines([''], 5)).toEqual([['']]);
  });
});

describe('catatan dunia', () => {
  const linesPerPage = 8;
  const colWidth = 372;

  it('semua catatan terpecah rapi ke halaman tanpa melewati lebar kolom', () => {
    for (const note of notes) {
      const titleLines = wrapNoteText(note.title, colWidth, (s) => s.length * 6);
      const bodyLines = wrapNoteText(note.text, colWidth, (s) => s.length * 6);
      const pages = paginateLines(bodyLines, linesPerPage);
      expect(pages.length).toBeGreaterThanOrEqual(1);
      for (const page of pages) {
        expect(page.length).toBeLessThanOrEqual(linesPerPage);
        for (const line of page) expect(line.length * 6).toBeLessThanOrEqual(colWidth);
      }
      const joined = pages.flat().join(' ');
      for (const word of note.text.split(/\s+/).filter(Boolean)) {
        expect(joined).toContain(word);
      }
      // Judul punya ruang maksimal dua baris di header jurnal.
      expect(titleLines.length).toBeLessThanOrEqual(2);
    }
  });
});
