import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTiledMap } from '@/world/TiledMap';
import { loadContent } from '@/content/ContentRepository';
import {
  ENEMY_ATTACK_GAP_MS,
  attackTriggerRange,
  computeEnemyAttackHitbox,
  enemySafeWindowMs,
  enemyTelegraphSpec,
  isEnemySafeWindow,
} from '@/combat/EnemyAttack';
import {
  createLifestealCapState,
  lifestealHeal,
  lifestealHealCapped,
} from '@/combat/DamageCalc';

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

describe('boss lebih sulit: HP, damage, dan efek lumpuh', () => {
  const content = loadContent();
  const boss = content.enemy('enemy_boss_warden');

  it('HP boss 510', () => {
    expect(boss.hp).toBe(510);
  });

  it('setiap serangan boss +120% damage dari nilai awal dan punya efek lumpuh', () => {
    // nilai awal power: sweep/lunge 2, slam/nova/eruption 3 → x2,2
    const oldPower: Record<string, number> = {
      attack_boss_sweep: 2,
      attack_boss_slam: 3,
      attack_boss_lunge: 2,
      attack_boss_nova: 3,
      attack_boss_eruption: 3,
    };
    for (const id of boss.attacks) {
      const atk = content.attack(id);
      expect(atk.power, id).toBeCloseTo(oldPower[id]! * 2.2, 5);
      expect(atk.statusOnHit?.id, id).toBe('paralyze');
    }
  });

  it('serangan berat selalu melumpuhkan, serangan cepat 50%', () => {
    expect(content.attack('attack_boss_slam').statusOnHit?.chance ?? 1).toBe(1);
    expect(content.attack('attack_boss_nova').statusOnHit?.chance ?? 1).toBe(1);
    expect(content.attack('attack_boss_eruption').statusOnHit?.chance ?? 1).toBe(1);
    expect(content.attack('attack_boss_sweep').statusOnHit?.chance).toBe(0.5);
    expect(content.attack('attack_boss_lunge').statusOnHit?.chance).toBe(0.5);
  });

  it('paralyze membekukan pemain 1,2 detik', () => {
    expect(content.status('paralyze').durationMs).toBe(1200);
    expect(content.status('paralyze').speedMult).toBe(0);
    expect(content.status('paralyze').affectsAttackTiming).toBe(true);
  });

  it('serangan non-boss tidak punya efek status', () => {
    expect(content.attack('attack_demon_slash').statusOnHit).toBeUndefined();
    expect(content.attack('attack_brute_smash').statusOnHit).toBeUndefined();
    expect(content.attack('attack_slime_bump').statusOnHit).toBeUndefined();
  });
});

describe('telegraf 5 serangan bos dan jendela aman', () => {
  const content = loadContent();
  const boss = content.enemy('enemy_boss_warden');
  const bossAttacks = boss.attacks.map((id) => content.attack(id));

  it('setiap serangan bos punya gaya telegraf unik', () => {
    expect(bossAttacks.map((a) => a.telegraphStyle)).toEqual(['sweep', 'slam', 'lunge', 'nova', 'eruption']);
    const specs = bossAttacks.map((a) => enemyTelegraphSpec(a));
    expect(new Set(specs.map((s) => s.pattern)).size).toBe(5);
    expect(new Set(specs.map((s) => s.color)).size).toBe(5);
    expect(new Set(specs.map((s) => s.label)).size).toBe(5);
  });

  it('musuh biasa tetap memakai telegraf basic', () => {
    expect(enemyTelegraphSpec(content.attack('attack_slime_bump')).pattern).toBe('box');
  });

  it('setiap serangan bos punya windup dan recovery yang cukup', () => {
    for (const a of bossAttacks) {
      expect(a.windupMs, a.id).toBeGreaterThanOrEqual(500);
      expect(a.recoveryMs, a.id).toBeGreaterThanOrEqual(500);
      expect(enemySafeWindowMs(a), a.id).toBe(a.recoveryMs + ENEMY_ATTACK_GAP_MS);
      expect(enemySafeWindowMs(a), a.id).toBeGreaterThanOrEqual(750);
    }
  });

  it('jendela aman aktif saat recovery dan jeda cooldown, bukan saat windup/serangan', () => {
    const base = { attackRecoverUntilMs: 1000, attackCooldownUntilMs: 1250 };
    expect(isEnemySafeWindow({ ...base, state: 'windup' }, 900)).toBe(false);
    expect(isEnemySafeWindow({ ...base, state: 'attack' }, 950)).toBe(false);
    expect(isEnemySafeWindow({ ...base, state: 'recover' }, 900)).toBe(true);
    expect(isEnemySafeWindow({ ...base, state: 'recover' }, 1000)).toBe(false);
    expect(isEnemySafeWindow({ ...base, state: 'chase' }, 1100)).toBe(true);
    expect(isEnemySafeWindow({ ...base, state: 'chase' }, 1250)).toBe(false);
    expect(isEnemySafeWindow({ ...base, state: 'stagger' }, 1100)).toBe(false);
  });
});

describe('drop pedang boss dan pasif lifesteal', () => {
  const content = loadContent();
  const boss = content.enemy('enemy_boss_warden');
  const blade = content.equipment('equip_warden_blade');

  it('boss menjatuhkan equip_warden_blade dengan peluang 100%', () => {
    expect(boss.equipmentDrops).toEqual([{ equipmentId: 'equip_warden_blade', chance: 1 }]);
  });

  it('pedang memberi ATK +18 dan lifesteal dengan batas 4 HP per detik', () => {
    expect(blade.slot).toBe('weapon');
    expect(blade.atk).toBe(18);
    expect(blade.lifesteal).toBe(0.2);
    expect(blade.lifestealMaxPerSecond).toBe(4);
  });

  it('lifesteal memulihkan fraksi damage dengan minimal 1 HP', () => {
    expect(lifestealHeal(20, 0.2)).toBe(4);
    expect(lifestealHeal(1, 0.2)).toBe(1);
    expect(lifestealHeal(0, 0.2)).toBe(0);
    expect(lifestealHeal(20, 0)).toBe(0);
  });

  it('batas per detik membatasi heal beruntun menjadi 4 HP/detik', () => {
    // Serangan tiap 320 ms: botol heal terisi 4 HP di awal lalu 1,28 HP per serangan.
    let state = createLifestealCapState();
    const heals: number[] = [];
    let total = 0;
    for (let i = 0; i < 32; i++) {
      const result = lifestealHealCapped(state, i * 320, 19, 0.2, blade.lifestealMaxPerSecond);
      state = result.state;
      heals.push(result.heal);
      total += result.heal;
    }
    expect(heals.slice(0, 5)).toEqual([4, 1, 1, 1, 2]);
    // 32 serangan dalam 9,92 detik: tanpa batas 128 HP, dengan batas 4 HP/detik + simpanan awal 4 = 43 HP.
    expect(total).toBe(43);
  });

  it('tanpa batas per detik, lifesteal tetap memakai fraksi penuh', () => {
    let state = createLifestealCapState();
    const first = lifestealHealCapped(state, 0, 25, 0.2);
    state = first.state;
    const second = lifestealHealCapped(state, 320, 25, 0.2);
    expect(first.heal).toBe(5);
    expect(second.heal).toBe(5);
  });
});
