import { describe, expect, it, vi } from 'vitest';
import { AssetLoader, type AssetBackend } from '../../src/assets/AssetLoader';

const manifest = {
  bundles: [
    { name: 'boot', assets: [] },
    { name: 'core', assets: [] },
    { name: 'area:area_a', assets: [] },
    { name: 'area:area_b', assets: [] },
  ],
};

function createBackend(): AssetBackend {
  return {
    init: vi.fn(async () => {}),
    loadBundle: vi.fn(async () => {}),
    unloadBundle: vi.fn(async () => {}),
  };
}

describe('AssetLoader', () => {
  it('initializes once and loads shared bundles once', async () => {
    const backend = createBackend();
    const loader = new AssetLoader(backend, manifest, ['area_a', 'area_b']);
    await loader.initialize();
    await loader.initialize();
    expect(backend.init).toHaveBeenCalledTimes(1);
    expect(backend.loadBundle).toHaveBeenCalledTimes(2);
    expect(backend.loadBundle).toHaveBeenCalledWith('boot');
    expect(backend.loadBundle).toHaveBeenCalledWith('core');
  });

  it('deduplicates concurrent loads and unloads only requested area bundles', async () => {
    const backend = createBackend();
    const loader = new AssetLoader(backend, manifest, ['area_a', 'area_b']);
    await Promise.all([loader.loadArea('area_a'), loader.loadArea('area_a')]);
    expect(backend.loadBundle).toHaveBeenCalledTimes(1);
    expect(backend.loadBundle).toHaveBeenCalledWith('area:area_a');
    await loader.unloadArea('area_a');
    await loader.unloadArea('area_a');
    expect(backend.unloadBundle).toHaveBeenCalledTimes(1);
    expect(backend.unloadBundle).toHaveBeenCalledWith('area:area_a');
  });

  it('rejects unknown areas and retries after an area load failure with context', async () => {
    const backend = createBackend();
    vi.mocked(backend.loadBundle)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(undefined);
    const loader = new AssetLoader(backend, manifest, ['area_a']);
    await expect(loader.loadArea('unknown')).rejects.toThrow(/unknown/i);
    await expect(loader.loadArea('area_a')).rejects.toThrow(/area:area_a/);
    await expect(loader.loadArea('area_a')).resolves.toBeUndefined();
  });

  it('waits for an in-progress unload before reporting an area loaded again', async () => {
    const backend = createBackend();
    let finishUnload!: () => void;
    vi.mocked(backend.unloadBundle).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishUnload = resolve;
        }),
    );
    const loader = new AssetLoader(backend, manifest, ['area_a']);

    await loader.loadArea('area_a');
    const unloading = loader.unloadArea('area_a');
    const loadingAgain = loader.loadArea('area_a');
    await vi.waitFor(() => expect(backend.unloadBundle).toHaveBeenCalledTimes(1));
    expect(backend.loadBundle).toHaveBeenCalledTimes(1);

    finishUnload();
    await Promise.all([unloading, loadingAgain]);
    expect(backend.loadBundle).toHaveBeenCalledTimes(2);
    expect(backend.loadBundle).toHaveBeenLastCalledWith('area:area_a');
  });
});
