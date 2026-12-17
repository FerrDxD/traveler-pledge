// Buffer input pendek dengan timestamp tekan simulasi.
export interface BufferedPress {
  action: 'attack' | 'dash' | 'interact';
  pressedAtMs: number;
  consumed: boolean;
}

export class InputBuffer {
  presses: BufferedPress[] = [];

  constructor(private windowMs: number) {}

  /** Tambah penekanan baru dengan timestamp simulasi saat ditekan. */
  push(action: BufferedPress['action'], pressedAtMs: number): void {
    this.prune(pressedAtMs);
    this.presses.push({ action, pressedAtMs, consumed: false });
  }

  /** Buang penekanan yang sudah dikonsumsi atau kedaluwarsa. */
  prune(nowMs: number): void {
    this.presses = this.presses.filter((p) => !p.consumed && nowMs - p.pressedAtMs <= this.windowMs);
  }

  /** Ambil penekanan tertua yang masih berlaku untuk aksi ini. */
  consume(action: BufferedPress['action'], nowMs: number): BufferedPress | null {
    this.prune(nowMs);
    const p = this.presses.find((x) => x.action === action && !x.consumed);
    if (!p) return null;
    p.consumed = true;
    this.presses = this.presses.filter((x) => !x.consumed);
    return p;
  }

  has(action: BufferedPress['action'], nowMs: number): boolean {
    this.prune(nowMs);
    return this.presses.some((x) => x.action === action);
  }

  clear(): void {
    this.presses.length = 0;
  }

  load(presses: BufferedPress[]): void {
    this.presses = presses.map((p) => ({ ...p }));
  }
}
