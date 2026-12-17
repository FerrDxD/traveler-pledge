// Memuat bundle awal (atlas sprite), lalu pindah ke menu utama.
import { Container, Graphics } from 'pixi.js';
import type { Scene } from '@/core/Scene';
import type { Services } from '@/core/Services';
import { COLORS } from '@/ui/tokens';
import { makeText } from '@/ui/primitives';

export class BootScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  private bg = new Graphics();
  private status: ReturnType<typeof makeText>;

  constructor(private game: Services) {
    this.view.addChild(this.bg);
    this.bg.rect(0, 0, 480, 270).fill({ color: COLORS.canvas });
    const title = makeText('A TRAVELER PLEDGE', 'display', COLORS.accent);
    title.anchor.set(0.5);
    title.position.set(240, 112);
    this.view.addChild(title);
    this.status = makeText('Memuat aset...', 'meta', COLORS.meta, 400, 'center');
    this.status.anchor.set(0.5);
    this.status.position.set(240, 146);
    this.view.addChild(this.status);
  }

  async enter(): Promise<void> {
    try {
      await this.game.assets.loadSheets(['player', 'actors', 'objects']);
      if (this.status.destroyed) return;
      await this.game.scenes.replace(new (await import('./MenuScene')).MenuScene(this.game));
    } catch (e) {
      if (this.status.destroyed) return;
      const msg = e instanceof Error ? e.message : String(e);
      this.status.text = `Gagal memuat aset.\n${msg}\nPeriksa koneksi internet lalu muat ulang halaman.`;
      this.status.style.fill = COLORS.danger;
      this.status.position.set(240, 170);
    }
  }

  update(): void {
    // tidak ada logika per frame
  }

  exit(): void {
    this.view.removeChildren().forEach((c) => c.destroy({ children: true }));
  }
}
