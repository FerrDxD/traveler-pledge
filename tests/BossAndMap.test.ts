import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTiledMap } from '@/world/TiledMap';
import { loadContent } from '@/content/ContentRepository';
import { computeEnemyAttackHitbox, attackTriggerRange } from '@/combat/EnemyAttack';
import { lifestealHeal } from '@/combat/DamageCalc';

function collisionAt(data: number[], width: number, tx: number, ty: number): number {
  return data[ty * width + tx] ?? 0;
}

const demon2Raw = readFileSync(new URL('../public/assets/maps/demon_2.tmj', import.meta.url), 'utf8');

describe('peta demon_2: ruang boss bisa dimasuki', () => {
  const map = parseTiledMap(JSON.parse(demon2Raw), 'demon_2');

  it('lantai ruang boss tidak solid', () => {
    for (let ty = 5; ty <= 13; ty++) {
      for (let tx = 41; tx <= 56; tx++) {
        expect(collisionAt(map.collision, map.width, tx, ty), `tile ${tx},${ty}`).toBe(0);
      }
    }
  });

  it('kedua tile gerbang tidak solid di collision dasar', () => {
    expect(collisionAt(map.collision, map.width, 48, 14)).toBe(0);
    expect(collisionAt(map.collision, map.width, 49, 14)).toBe(0);
  });

  it('ada gerbang terkunci dan spawn boss di ruang boss', () => {
    expect(map.objects.some((o) => o.type === 'locked_gate' && o.name === 'gate_boss')).toBe(true);
    const boss = map.objects.find((o) => o.type === 'enemy_spawn' && o.name === 'boss_d2');
    expect(boss).toBeDefined();
    expect(boss?.props.enemyId).toBe('enemy_boss_warden');
  });
});

describe('boss Penjaga Reruntuhan: 5 pola serangan', () => {
  const content = loadContent();
  const boss = content.enemy('enemy_boss_warden');

  it('punya 5 serangan unik dan semuanya valid', () => {
    expect(boss.attacks).toHaveLength(5);
    expect(new Set(boss.attacks).size).toBe(5);
    for (const id of boss.attacks) expect(() => content.attack(id)).not.toThrow();
  });

  it('mencakup bentuk depan, lingkaran, dan area target', () => {
    const shapes = new Set(boss.attacks.map((id) => content.attack(id).shape ?? 'forward'));
    expect(shapes).toEqual(new Set(['forward', 'ring', 'targeted']));
  });

  it('hitbox mengikuti bentuk serangan', () => {
    const forward = content.attack('attack_boss_lunge');
    const hbF = computeEnemyAttackHitbox(100, 100, 200, 100, forward);
    expect(hbF.x).toBeGreaterThan(100);
    expect(hbF.w).toBe(forward.hitbox.w);

    const ring = content.attack('attack_boss_nova');
    const hbR = computeEnemyAttackHitbox(100, 100, 300, 300, ring);
    expect(hbR).toEqual({ x: 48, y: 40, w: 104, h: 104 });

    const targeted = content.attack('attack_boss_eruption');
    const hbT = computeEnemyAttackHitbox(0, 0, 200, 150, targeted);
    expect(hbT).toEqual({ x: 177, y: 119, w: 46, h: 46 });
  });

  it('range pemicu memakai range serangan lalu fallback attackRange', () => {
    expect(attackTriggerRange(content.attack('attack_boss_eruption'), boss.attackRange)).toBe(150);
    expect(attackTriggerRange(content.attack('attack_player_slash'), 34)).toBe(34);
    expect(attackTriggerRange(undefined, 34)).toBe(34);
  });
});

describe('drop pedang boss dan pasif lifesteal', () => {
  const content = loadContent();
  const boss = content.enemy('enemy_boss_warden');
  const blade = content.equipment('equip_warden_blade');

  it('boss menjatuhkan equip_warden_blade dengan peluang 100%', () => {
    expect(boss.equipmentDrops).toEqual([{ equipmentId: 'equip_warden_blade', chance: 1 }]);
  });

  it('pedang memberi ATK +18 dan lifesteal', () => {
    expect(blade.slot).toBe('weapon');
    expect(blade.atk).toBe(18);
    expect(blade.lifesteal).toBeGreaterThan(0);
  });

  it('lifesteal memulihkan fraksi damage dengan minimal 1 HP', () => {
    expect(lifestealHeal(20, 0.2)).toBe(4);
    expect(lifestealHeal(1, 0.2)).toBe(1);
    expect(lifestealHeal(0, 0.2)).toBe(0);
    expect(lifestealHeal(20, 0)).toBe(0);
  });
});
