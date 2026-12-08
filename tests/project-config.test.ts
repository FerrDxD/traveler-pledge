import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('project configuration', () => {
  it('defines the expected project scripts', async () => {
    const packageJson = JSON.parse(await readFile('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };

    for (const script of ['dev', 'build', 'typecheck', 'test', 'lint', 'format']) {
      expect(packageJson.scripts[script]).toBeTruthy();
    }
  });

  it('uses a relative Vite base for embedded production builds', async () => {
    const config = await readFile('vite.config.ts', 'utf8');

    expect(config).toContain("base: './'");
  });
});
