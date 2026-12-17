import { describe, it, expect } from 'vitest';
import { AutosaveService } from '@/save/AutosaveService';
import { LocalSaveRepository } from '@/save/LocalSaveRepository';
import { KeyValueStore } from '@/save/KeyValueStore';
import { createNewSave } from '@/save/newSave';

describe('AutosaveService', () => {
  it('menyimpan ke slot aktif saat ganti area dan istirahat', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    let slot: number | null = 1;
    const saved: number[] = [];
    let counter = 0;
    const auto = new AutosaveService(
      repo,
      {
        buildSave: () => {
          counter++;
          const s = createNewSave('forest', counter, 0);
          return s;
        },
        onSaved: (s) => saved.push(s),
      },
      () => slot,
    );
    auto.trigger('area');
    await auto.idle();
    auto.trigger('rest');
    await auto.idle();
    expect(saved).toEqual([1, 1]);
    expect((await repo.read(1))?.player.x).toBe(2);
    expect(await repo.read(0)).toBeNull();
  });

  it('burst trigger digabung menjadi satu write', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    let writes = 0;
    const orig = repo.write.bind(repo);
    repo.write = async (s, d) => {
      writes++;
      return orig(s, d);
    };
    const auto = new AutosaveService(repo, { buildSave: () => createNewSave() }, () => 0);
    auto.trigger('area');
    auto.trigger('rest');
    auto.trigger('area');
    await auto.idle();
    expect(writes).toBe(1);
  });

  it('tanpa slot aktif tidak menulis apa pun', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    const auto = new AutosaveService(repo, { buildSave: () => createNewSave() }, () => null);
    auto.trigger('area');
    await auto.idle();
    expect(await repo.list()).toEqual([]);
  });

  it('kegagalan tulis dilaporkan lewat onFailed', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    repo.write = async () => {
      throw new Error('disk penuh');
    };
    const failed: number[] = [];
    const auto = new AutosaveService(
      repo,
      { buildSave: () => createNewSave(), onFailed: (s) => failed.push(s) },
      () => 2,
    );
    auto.trigger('rest');
    await auto.idle();
    expect(failed).toEqual([2]);
  });
});
