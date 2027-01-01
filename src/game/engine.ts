import {
  CombatHudSnapshot,
  GameMode,
  MetaSave,
  RunStatMods,
  SwordInstance,
} from './types';
import {
  getEnemyHpMultiplier,
  getEnhanceDamageMultiplier,
  getEnhanceSpeedBonus,
  getEnhanceVisualTier,
  SWORD_DEFS,
} from './swords';
import { RELIC_MAP } from './relics';
import { sound } from './audio';

export const TOTAL_WAVES = 5;

const WORLD_W = 1600;
const WORLD_H = 1040;

interface Enemy {
  id: number;
  kind: 'slime' | 'wolf' | 'golem' | 'wraith' | 'elite' | 'boss';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  goldChance: number;
  goldAmount: number;
  color: string;
  accent: string;
  hitFlash: number;
  burnTimer: number;
  burnDps: number;
  slowTimer: number;
  vulnTimer: number;
  aiTimer: number;
  aiState: 'chase' | 'windup_ring' | 'windup_dash' | 'dashing' | 'recover';
  aimAngle: number;
  telegraphX: number;
  telegraphY: number;
  telegraphRadius: number;
  dashVx: number;
  dashVy: number;
}

interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
}

interface PlayerBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  secondary: string;
  life: number;
  pierceLeft: number;
  homing: boolean;
  explosive: boolean;
  knockback: number;
  applyBurn: boolean;
  sourceSword: SwordInstance;
  dmgMult: number;
  hitSet: Set<number>;
}

interface WeaponRuntime {
  instance: SwordInstance;
  orbitAngle: number;
  x: number;
  y: number;
  angle: number;
  recoil: number;
  cooldown: number;
  attackCount: number;
}

interface VisualEffect {
  kind: 'arc' | 'ring' | 'hexring' | 'lightning' | 'skybolt' | 'beam' | 'railbeam' | 'phantom' | 'goldblade';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  points?: { x: number; y: number }[];
  angle?: number;
  arcSpan?: number;
  radius: number;
  width?: number;
  color: string;
  secondary?: string;
  life: number;
  maxLife: number;
  vx?: number;
  vy?: number;
  damage?: number;
}

interface PlayerAfterimage {
  x: number;
  y: number;
  facing: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface DropItem {
  kind: 'xp' | 'gold' | 'heal';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: CombatHudSnapshot) => void;
  onWaveClear: (
    wave: number,
    gold: number,
    hp: number,
    maxHp: number,
    unspentSp: number,
    level: number,
    xp: number,
    xpToNext: number
  ) => void;
  onRunEnd: (victory: boolean, waveReached: number, waveProgressPct: number, kills: number, goldEarned: number) => void;
}

export interface WaveConfig {
  mode: GameMode;
  swords: SwordInstance[];
  relicIds: string[];
  mods: RunStatMods;
  meta: MetaSave;
  wave: number;
  gold: number;
  hp: number;
  level: number;
  unspentSp: number;
  xp: number;
  xpToNext: number;
  kills: number;
  goldEarned: number;
}

function distPointToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class CombatEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: EngineCallbacks;

  private rafId = 0;
  private running = false;
  private paused = false;
  private autoMode = false;
  private autoDirX = 0;
  private autoDirY = 0;
  private autoStrafeSign = 1;
  private autoStrafeTimer = 2.5;
  private lastTime = 0;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;
  private radarAngle = 0;

  // Input (PC auto-mouse follow + WASD + Mobile virtual joystick)
  private keys = new Set<string>();
  private mouseActive = false;
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private keyboardOverride = false;

  // Touch Virtual Joystick (screen coords)
  private isTouchDevice = false;
  private joyTouchId: number | null = null;
  private joyBaseX = 0;
  private joyBaseY = 0;
  private joyKnobX = 0;
  private joyKnobY = 0;
  private readonly joyMaxRadius = 56;

  // Camera & Juice
  private camX = WORLD_W / 2;
  private camY = WORLD_H / 2;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private redFlash = 0;
  private bgMotes: { x: number; y: number; r: number; speed: number; alpha: number }[] = [];

  // Player
  private playerX = WORLD_W / 2;
  private playerY = WORLD_H / 2;
  private playerFacing = 0;
  private afterimageTimer = 0;
  private afterimages: PlayerAfterimage[] = [];
  private hp = 100;
  private maxHp = 100;
  private invulnTimer = 0;
  private level = 1;
  private unspentSp = 0;
  private xp = 0;
  private xpToNext = 24;
  private gold = 0;
  private goldEarned = 0;
  private kills = 0;
  private skySealKillCounter = 0;
  private swordIntent = 0;
  private awakenedTimeLeft = 0;
  private globalMagnetTimer = 0;

  // Run context
  private mode: GameMode = 'standard';
  private wave = 1;
  private waveDuration = 25;
  private waveTimeLeft = 25;
  private spawnTimer = 0;
  private eliteSpawned = 0;
  private bossSpawned = false;
  private bossRef: Enemy | null = null;
  private relicSet = new Set<string>();
  private relicIds: string[] = [];
  private mods!: RunStatMods;
  private meta!: MetaSave;

  // Entities
  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: EnemyProjectile[] = [];
  private playerBullets: PlayerBullet[] = [];
  private weapons: WeaponRuntime[] = [];
  private effects: VisualEffect[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private drops: DropItem[] = [];

  // Listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerLeaveBound: () => void;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: (e: TouchEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.cb = callbacks;

    for (let i = 0; i < 60; i++) {
      this.bgMotes.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        r: 1 + Math.random() * 2,
        speed: 10 + Math.random() * 22,
        alpha: 0.08 + Math.random() * 0.22,
      });
    }

    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this.onKeyDownBound = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keyboardOverride = true;
      }
      sound.unlock();
    };
    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys.delete(e.key.toLowerCase());
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const moved = Math.hypot(e.clientX - this.mouseScreenX, e.clientY - this.mouseScreenY);
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
      this.mouseActive = true;
      if (moved > 3) {
        this.keyboardOverride = false;
      }
    };
    this.onPointerLeaveBound = () => {
      this.mouseActive = false;
    };
    this.onTouchStartBound = (e: TouchEvent) => {
      if (this.paused || !this.running) return;
      e.preventDefault();
      sound.unlock();
      this.isTouchDevice = true;
      if (this.joyTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        const rect = this.canvas.getBoundingClientRect();
        this.joyTouchId = t.identifier;
        this.joyBaseX = t.clientX - rect.left;
        this.joyBaseY = t.clientY - rect.top;
        this.joyKnobX = this.joyBaseX;
        this.joyKnobY = this.joyBaseY;
      }
    };
    this.onTouchMoveBound = (e: TouchEvent) => {
      if (this.joyTouchId === null) return;
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          const tx = t.clientX - rect.left;
          const ty = t.clientY - rect.top;
          const dx = tx - this.joyBaseX;
          const dy = ty - this.joyBaseY;
          const dist = Math.hypot(dx, dy);
          if (dist > this.joyMaxRadius) {
            this.joyKnobX = this.joyBaseX + (dx / dist) * this.joyMaxRadius;
            this.joyKnobY = this.joyBaseY + (dy / dist) * this.joyMaxRadius;
          } else {
            this.joyKnobX = tx;
            this.joyKnobY = ty;
          }
          break;
        }
      }
    };
    this.onTouchEndBound = (e: TouchEvent) => {
      if (this.joyTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.joyTouchId) {
          this.joyTouchId = null;
          break;
        }
      }
    };
    this.onResizeBound = () => this.resize();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    document.addEventListener('pointerleave', this.onPointerLeaveBound);
    canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEndBound);
    canvas.addEventListener('touchcancel', this.onTouchEndBound);
    window.addEventListener('resize', this.onResizeBound);
    this.resize();
  }

  public destroy(): void {
    this.stop();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    document.removeEventListener('pointerleave', this.onPointerLeaveBound);
    this.canvas.removeEventListener('touchstart', this.onTouchStartBound);
    this.canvas.removeEventListener('touchmove', this.onTouchMoveBound);
    this.canvas.removeEventListener('touchend', this.onTouchEndBound);
    this.canvas.removeEventListener('touchcancel', this.onTouchEndBound);
    window.removeEventListener('resize', this.onResizeBound);
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public startWave(cfg: WaveConfig): void {
    this.mode = cfg.mode;
    this.wave = cfg.wave;
    this.relicIds = [...cfg.relicIds];
    this.relicSet = new Set(cfg.relicIds);
    this.mods = cfg.mods;
    this.meta = cfg.meta;
    this.gold = cfg.gold;
    this.goldEarned = cfg.goldEarned;
    this.kills = cfg.kills;
    this.level = cfg.level;
    this.unspentSp = cfg.unspentSp;
    this.xp = cfg.xp;
    this.xpToNext = cfg.xpToNext;

    this.maxHp = 100 + cfg.meta.talents.maxHp * 15 + cfg.mods.maxHpBonus;
    this.hp = Math.min(this.maxHp, cfg.wave === 1 ? this.maxHp : Math.max(cfg.hp, Math.ceil(cfg.hp + this.maxHp * 0.3)));

    this.playerX = WORLD_W / 2;
    this.playerY = WORLD_H / 2;
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.invulnTimer = 0.8;
    this.awakenedTimeLeft = 0;
    this.globalMagnetTimer = 0;

    const isBossWave = cfg.wave % 5 === 0;
    this.waveDuration = isBossWave ? 99 : Math.min(34, 24 + Math.floor(cfg.wave / 2) * 2);
    this.waveTimeLeft = this.waveDuration;
    this.spawnTimer = 0.2;
    this.eliteSpawned = 0;
    this.bossSpawned = false;
    this.bossRef = null;

    this.enemies = [];
    this.projectiles = [];
    this.playerBullets = [];
    this.effects = [];
    this.particles = [];
    this.texts = [];
    this.drops = [];
    this.afterimages = [];

    const count = Math.max(1, cfg.swords.length);
    this.weapons = cfg.swords.map((inst, idx) => {
      const ang = (idx / count) * Math.PI * 2;
      return {
        instance: inst,
        orbitAngle: ang,
        x: this.playerX + Math.cos(ang) * 52,
        y: this.playerY + Math.sin(ang) * 52,
        angle: ang,
        recoil: 0,
        cooldown: 0.08 + idx * 0.05,
        attackCount: 0,
      };
    });

    if (isBossWave) {
      this.spawnBoss();
      sound.playBossWarn();
    } else {
      for (let i = 0; i < Math.min(18, 6 + this.wave * 2); i++) {
        this.spawnWaveEnemy();
      }
    }

    this.paused = false;
    this.running = true;
    this.lastTime = performance.now();
    this.emitHud();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.joyTouchId = null;
    } else {
      this.lastTime = performance.now();
    }
  }

  public setAutoMode(enabled: boolean): void {
    this.autoMode = enabled;
    if (!enabled) {
      this.autoDirX = 0;
      this.autoDirY = 0;
    }
  }

  public stop(): void {
    this.running = false;
    this.joyTouchId = null;
    cancelAnimationFrame(this.rafId);
  }

  private loop(now: number): void {
    if (!this.running) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.paused) {
      const simSteps = this.autoMode ? 2 : 1;
      for (let s = 0; s < simSteps; s++) {
        if (!this.running || this.paused) break;
        if (this.hitstopTimer > 0) {
          this.hitstopTimer -= rawDt;
          this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
        } else {
          this.update(rawDt);
        }
      }
    }
    this.render();

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.065) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private emitHud(): void {
    const bossTier = Math.max(1, Math.floor(this.wave / 5));
    this.cb.onHudUpdate({
      mode: this.mode,
      hp: Math.max(0, Math.ceil(this.hp)),
      maxHp: Math.ceil(this.maxHp),
      xp: Math.floor(this.xp),
      xpToNext: Math.ceil(this.xpToNext),
      level: this.level,
      unspentSp: this.unspentSp,
      gold: Math.floor(this.gold),
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      waveTimeLeft: Math.max(0, this.waveTimeLeft),
      waveDuration: this.waveDuration,
      kills: this.kills,
      swordIntent: Math.min(100, Math.floor(this.swordIntent)),
      awakenedTimeLeft: Math.max(0, this.awakenedTimeLeft),
      bossHp: this.bossRef && this.bossRef.hp > 0 ? Math.ceil(this.bossRef.hp) : 0,
      bossMaxHp: this.bossRef ? Math.ceil(this.bossRef.maxHp) : 0,
      bossName: bossTier === 1 ? '荒坂重装清道夫 · ADAM-Ω' : `荒坂重装清道夫 · ADAM-Ω Mk.${bossTier}`,
      fps: this.fps,
    });
  }

  private getGlobalDamageMult(weapon: SwordInstance): { dmg: number; critChance: number; critMult: number } {
    const def = SWORD_DEFS[weapon.typeId];
    const enhanceMult = getEnhanceDamageMultiplier(weapon.enhanceLevel);
    let dmg = def.baseDamage * enhanceMult;

    let addPct = this.mods.damagePct + this.meta.talents.atk * 0.06;
    if (this.relicSet.has('crimson_furnace_core')) {
      addPct += this.mods.enhanceSuccessCount * 0.04;
    }
    if (this.relicSet.has('treasure_bowl')) {
      addPct += Math.min(1.4, Math.floor(this.gold / 10) * 0.035);
    }
    dmg *= 1 + addPct;

    // Multiplicative Relics
    if (this.relicSet.has('ten_thousand_swords')) {
      dmg *= Math.pow(1.16, this.weapons.length);
    }
    if (this.relicSet.has('ash_rebirth_seal') && this.mods.destroyCount > 0) {
      dmg *= Math.pow(1.32, this.mods.destroyCount);
    }
    if (this.awakenedTimeLeft > 0) {
      dmg *= 1.3;
    }

    let critChance =
      def.baseCritChance +
      this.mods.critChance +
      this.meta.talents.crit * 0.03 +
      Math.floor(weapon.enhanceLevel / 5) * 0.04;
    let critMult = def.baseCritMult + this.mods.critDamage + Math.floor(weapon.enhanceLevel / 5) * 0.15;

    if (this.relicSet.has('phantom_talisman')) {
      critChance += 0.12;
    }
    if (this.relicSet.has('whetstone_jade')) {
      const meleeCount = this.weapons.filter((w) => SWORD_DEFS[w.instance.typeId].tag === 'slash').length;
      critMult += meleeCount * 0.1;
    }

    return { dmg, critChance: Math.min(0.95, critChance), critMult };
  }

  private getAttackSpeedMult(weapon: SwordInstance): number {
    let spd = 1 + this.mods.attackSpeedPct + getEnhanceSpeedBonus(weapon.enhanceLevel);
    if (this.relicSet.has('whetstone_jade')) {
      spd += 0.18;
      if (SWORD_DEFS[weapon.typeId].tag === 'slash') spd += 0.12;
    }
    if (this.relicSet.has('storm_bell')) {
      const arcChips = this.relicIds.filter((id) => RELIC_MAP[id]?.tag === 'thunder').length;
      spd += arcChips * 0.07;
    }
    if (this.awakenedTimeLeft > 0) {
      spd *= 1.95;
    }
    return spd;
  }

  private getWeaponSizeScale(weapon: SwordInstance): number {
    const vis = getEnhanceVisualTier(weapon.enhanceLevel);
    let s = 1 + this.mods.swordSizePct + vis.sizeBonus + (SWORD_DEFS[weapon.typeId].isMythic ? 0.3 : 0);
    if (this.relicSet.has('titan_anvil')) s += 0.22;
    if (this.relicSet.has('oil_gourd') && SWORD_DEFS[weapon.typeId].tag === 'flame') s += 0.22;
    if (this.awakenedTimeLeft > 0) s *= 1.2;
    return s;
  }

  private update(dt: number): void {
    this.radarAngle += dt * 0.45;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.redFlash = Math.max(0, this.redFlash - dt * 2.5);
    this.globalMagnetTimer = Math.max(0, this.globalMagnetTimer - dt);

    if (this.awakenedTimeLeft > 0) {
      this.awakenedTimeLeft = Math.max(0, this.awakenedTimeLeft - dt);
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.055;
        this.afterimages.push({
          x: this.playerX,
          y: this.playerY,
          facing: this.playerFacing,
          life: 0.28,
          maxLife: 0.28,
        });
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    const isBossWave = this.wave % 5 === 0;
    if (!isBossWave) {
      this.waveTimeLeft -= dt;
      if (this.waveTimeLeft <= 0) {
        this.finishWave(false);
        return;
      }
      this.updateWaveSpawner(dt);
    } else {
      this.waveTimeLeft = Math.max(0, this.waveTimeLeft - dt);
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < 18 + Math.min(12, Math.floor(this.wave / 5) * 3)) {
        this.spawnTimer = Math.max(1.4, 2.4 - Math.floor(this.wave / 5) * 0.2);
        this.spawnEnemy(Math.random() < 0.6 ? 'slime' : 'wolf');
      }
      if (this.bossSpawned && (!this.bossRef || this.bossRef.hp <= 0)) {
        if (this.mode === 'standard' && this.wave >= TOTAL_WAVES) {
          this.running = false;
          this.emitHud();
          this.cb.onRunEnd(true, this.wave, 100, this.kills, Math.floor(this.goldEarned));
          return;
        }
        // Endless Mode: Boss defeated -> Fat Boss Bounty & advance to Shop for Wave + 1!
        this.finishWave(true);
        return;
      }
    }

    this.updatePlayer(dt);
    this.camX += (this.playerX - this.camX) * Math.min(1, dt * 8.5);
    this.camY += (this.playerY - this.camY) * Math.min(1, dt * 8.5);

    this.updateWeapons(dt);
    this.updatePlayerBullets(dt);
    this.updateEnemies(dt);
    this.updateEnemyProjectiles(dt);
    this.updateEffects(dt);
    this.updateDrops(dt);
    this.updateParticles(dt);
    this.updateTexts(dt);

    for (const m of this.bgMotes) {
      m.y -= m.speed * dt;
      if (m.y < 0) {
        m.y = WORLD_H;
        m.x = Math.random() * WORLD_W;
      }
    }
  }

  private finishWave(wasBossWave: boolean): void {
    for (const d of this.drops) {
      if (d.kind === 'gold') {
        this.gold += d.value;
        this.goldEarned += d.value;
      } else if (d.kind === 'xp') {
        this.addXp(d.value);
      }
    }
    this.drops = [];
    // Linear wave clear economy!
    const baseBonus = (wasBossWave ? 22 : 12) + this.wave * (wasBossWave ? 9 : 6);
    this.gold += baseBonus;
    this.goldEarned += baseBonus;
    if (this.relicSet.has('golden_abacus')) {
      const interest = Math.floor(this.gold * 0.2);
      this.gold += interest;
      this.goldEarned += interest;
    }
    // +1 SP per wave clear (+2 SP for Boss clear in Endless!)
    this.unspentSp += wasBossWave ? 2 : 1;

    this.running = false;
    this.emitHud();
    this.cb.onWaveClear(
      this.wave,
      Math.floor(this.gold),
      Math.ceil(this.hp),
      Math.ceil(this.maxHp),
      this.unspentSp,
      this.level,
      Math.floor(this.xp),
      Math.ceil(this.xpToNext)
    );
  }

  private addXp(val: number): void {
    this.xp += val;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.unspentSp++;
      this.xpToNext = Math.round(this.xpToNext * 1.36 + 10);
      sound.playLevelUp();
      // ZERO PAUSE! Juicy non-blocking toast & cyan pulse ring!
      this.effects.push({
        kind: 'ring',
        x: this.playerX,
        y: this.playerY,
        radius: 95,
        color: '#38f8d4',
        life: 0.35,
        maxLife: 0.35,
      });
      this.spawnFloatingText(this.playerX, this.playerY - 40, `⚡ LV.${this.level} · +1 SP`, '#38f8d4', 17);
    }
  }

  private updatePlayer(dt: number): void {
    let mx = 0;
    let my = 0;
    let throttle = 1;

    // 1. Mobile Touch Virtual Joystick (highest priority when touching)
    if (this.joyTouchId !== null) {
      const jdx = this.joyKnobX - this.joyBaseX;
      const jdy = this.joyKnobY - this.joyBaseY;
      const jdist = Math.hypot(jdx, jdy);
      if (jdist > 6) {
        mx = jdx / jdist;
        my = jdy / jdist;
        throttle = Math.min(1, jdist / this.joyMaxRadius);
      }
    } else {
      // 2. Keyboard WASD / Arrows
      if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;

      // 3. Auto-Pilot AI (when enabled and no manual WASD/joystick override)
      if (mx === 0 && my === 0 && this.autoMode) {
        const ai = this.computeAutoMove(dt);
        mx = ai.mx;
        my = ai.my;
        throttle = ai.throttle;
      } else if (mx === 0 && my === 0 && this.mouseActive && !this.keyboardOverride) {
        // 4. PC Auto-Follow Mouse (no click needed!)
        const rect = this.canvas.getBoundingClientRect();
        const worldPtrX = this.camX - rect.width / 2 + (this.mouseScreenX - rect.left);
        const worldPtrY = this.camY - rect.height / 2 + (this.mouseScreenY - rect.top);
        const dx = worldPtrX - this.playerX;
        const dy = worldPtrY - this.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          mx = dx / dist;
          my = dy / dist;
          // Smooth arrival deceleration near cursor so it never jitters
          throttle = Math.min(1, (dist - 10) / 48);
        }
      }
    }

    const len = Math.hypot(mx, my);
    if (len > 0.01) {
      mx /= len;
      my /= len;
      this.playerFacing = Math.atan2(my, mx);
      let speed = 250 * (1 + this.mods.moveSpeedPct + this.meta.talents.speed * 0.06) * throttle;
      if (this.relicSet.has('storm_bell')) speed *= 1.12;
      if (this.awakenedTimeLeft > 0) speed *= 1.24;

      this.playerX = Math.max(46, Math.min(WORLD_W - 46, this.playerX + mx * speed * dt));
      this.playerY = Math.max(46, Math.min(WORLD_H - 46, this.playerY + my * speed * dt));

      if (Math.random() < 0.4) {
        this.particles.push({
          x: this.playerX - mx * 14 + (Math.random() - 0.5) * 6,
          y: this.playerY - my * 14 + (Math.random() - 0.5) * 6,
          vx: -mx * 36,
          vy: -my * 36,
          size: 2.2 + Math.random() * 2,
          color: this.awakenedTimeLeft > 0 ? '#ffe169' : '#38f8d4',
          life: 0.24,
          maxLife: 0.24,
          drag: 0.9,
        });
      }
    }
  }

  private computeAutoMove(dt: number): { mx: number; my: number; throttle: number } {
    const px = this.playerX;
    const py = this.playerY;

    this.autoStrafeTimer -= dt;
    if (this.autoStrafeTimer <= 0) {
      this.autoStrafeTimer = 2.6 + Math.random() * 1.8;
      this.autoStrafeSign *= -1;
    }

    // Effective player speed for lookahead projections
    let moveSpeed = 250 * (1 + this.mods.moveSpeedPct + this.meta.talents.speed * 0.06);
    if (this.relicSet.has('storm_bell')) moveSpeed *= 1.12;
    if (this.awakenedTimeLeft > 0) moveSpeed *= 1.24;

    // Optimal engagement range based on equipped weapons
    let minWeaponRange = 280;
    for (const w of this.weapons) {
      const r = SWORD_DEFS[w.instance.typeId].baseRange;
      if (r < minWeaponRange) minWeaponRange = r;
    }
    const optimalRange = Math.max(135, Math.min(250, minWeaponRange * 0.74));

    // Pre-scan global battlefield: nearest enemy, distant threat center, and urgency
    let nearestEnemy: Enemy | null = null;
    let nearestDist = Infinity;
    let nearbyThreatCount = 0;

    for (const e of this.enemies) {
      const d = Math.hypot(e.x - px, e.y - py);
      if (d < nearestDist) {
        nearestDist = d;
        nearestEnemy = e;
      }
      if (d < 240) nearbyThreatCount++;
    }

    // Pre-scan ALL drops on the entire map (no short-range cutoff!)
    const hpRatio = this.hp / Math.max(1, this.maxHp);
    let bestDrop: DropItem | null = null;
    let bestDropScore = 0;

    for (const d of this.drops) {
      if (d.magnetized && d.kind !== 'heal') continue;
      const dist = Math.hypot(d.x - px, d.y - py);

      // Value by kind (heal is top priority when injured; gold > xp)
      let value = d.kind === 'heal' ? (hpRatio < 0.85 ? 520 : 80) : d.kind === 'gold' ? 140 : 75;

      // Cluster bonus: reward drops near other drops so AI sweeps rich piles across the map
      if (d.kind !== 'heal') {
        let clusterBonus = 0;
        for (const other of this.drops) {
          if (other === d || other.magnetized) continue;
          const od = Math.hypot(other.x - d.x, other.y - d.y);
          if (od < 160) clusterBonus += other.kind === 'gold' ? 28 : 14;
          if (clusterBonus >= 120) break;
        }
        value += clusterBonus;
      }

      // Danger penalty around the drop
      let dropDanger = 1;
      for (const e of this.enemies) {
        const ed = Math.hypot(e.x - d.x, e.y - d.y);
        if (ed < e.radius + 95) {
          dropDanger += e.kind === 'boss' || e.kind === 'elite' ? 3.2 : 1.8;
        }
      }

      // Gentle distance decay so distant high-value drops / heals are still considered
      const score = value / ((dist + 180) * dropDanger);
      if (score > bestDropScore) {
        bestDropScore = score;
        bestDrop = d;
      }
    }

    // Evaluate 24 candidate directions with Near (0.22s), Mid (0.6s), and Far (1.25s) lookahead
    const NUM_DIRS = 24;
    const lookNear = Math.min(85, moveSpeed * 0.24);
    const lookMid = Math.min(210, moveSpeed * 0.62);
    const lookFar = Math.min(410, moveSpeed * 1.25);

    const hasPrev = Math.hypot(this.autoDirX, this.autoDirY) > 0.1;
    let bestScore = -Infinity;
    let bestDx = 0;
    let bestDy = 0;

    for (let i = 0; i < NUM_DIRS; i++) {
      const angle = (i / NUM_DIRS) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);

      const nearX = Math.max(46, Math.min(WORLD_W - 46, px + dx * lookNear));
      const nearY = Math.max(46, Math.min(WORLD_H - 46, py + dy * lookNear));
      const midX = Math.max(46, Math.min(WORLD_W - 46, px + dx * lookMid));
      const midY = Math.max(46, Math.min(WORLD_H - 46, py + dy * lookMid));
      const farX = Math.max(46, Math.min(WORLD_W - 46, px + dx * lookFar));
      const farY = Math.max(46, Math.min(WORLD_H - 46, py + dy * lookFar));

      let score = 0;

      // A. Arena wall & corner avoidance (proactive at mid & far range!)
      const edgeNear = Math.min(nearX - 46, WORLD_W - 46 - nearX, nearY - 46, WORLD_H - 46 - nearY);
      const edgeMid = Math.min(midX - 46, WORLD_W - 46 - midX, midY - 46, WORLD_H - 46 - midY);
      const edgeFar = Math.min(farX - 46, WORLD_W - 46 - farX, farY - 46, WORLD_H - 46 - farY);
      if (edgeNear < 90) score -= ((90 - edgeNear) / 90) * 140;
      if (edgeMid < 150) score -= ((150 - edgeMid) / 150) * 65;
      if (edgeFar < 180) score -= ((180 - edgeFar) / 180) * 30;
      // Extra corner penalty when both X and Y are close to walls
      const xEdge = Math.min(midX - 46, WORLD_W - 46 - midX);
      const yEdge = Math.min(midY - 46, WORLD_H - 46 - midY);
      if (xEdge < 200 && yEdge < 200) {
        score -= ((200 - xEdge) / 200) * ((200 - yEdge) / 200) * 85;
      }

      // B. Enemy projectile avoidance (near + mid trajectory check)
      for (const p of this.projectiles) {
        const pDist = Math.hypot(p.x - px, p.y - py);
        if (pDist > 420) continue;
        const pEndX = p.x + p.vx * 0.75;
        const pEndY = p.y + p.vy * 0.75;
        const dNear = distPointToSegment(nearX, nearY, p.x, p.y, pEndX, pEndY);
        const dMid = distPointToSegment(midX, midY, p.x, p.y, pEndX, pEndY);
        const safeP = p.radius + 54;
        if (dNear < safeP) {
          score -= Math.pow((safeP - dNear) / safeP, 1.4) * 320;
        }
        if (dMid < safeP * 0.9) {
          score -= ((safeP * 0.9 - dMid) / (safeP * 0.9)) * 95;
        }
      }

      // C. Multi-range enemy threat evaluation (Near contact + Mid crowd + Far horde density!)
      for (const e of this.enemies) {
        const isHeavy = e.kind === 'boss' || e.kind === 'elite';

        // Boss/Elite ring telegraph
        if (e.aiState === 'windup_ring') {
          const safeR = e.telegraphRadius + 58;
          const rNear = Math.hypot(nearX - e.telegraphX, nearY - e.telegraphY);
          const rMid = Math.hypot(midX - e.telegraphX, midY - e.telegraphY);
          if (rNear < safeR) score -= ((safeR - rNear) / safeR) * 380;
          if (rMid < safeR) score -= ((safeR - rMid) / safeR) * 140;
        }

        // Boss dash corridor
        if (e.aiState === 'windup_dash' || e.aiState === 'dashing') {
          const dEndX = e.x + Math.cos(e.aimAngle) * 380;
          const dEndY = e.y + Math.sin(e.aimAngle) * 380;
          const safeDash = e.radius + 68;
          const lNear = distPointToSegment(nearX, nearY, e.x, e.y, dEndX, dEndY);
          const lMid = distPointToSegment(midX, midY, e.x, e.y, dEndX, dEndY);
          if (lNear < safeDash) score -= ((safeDash - lNear) / safeDash) * 360;
          if (lMid < safeDash) score -= ((safeDash - lMid) / safeDash) * 130;
        }

        // Near-term collision avoidance (predict enemy 0.2s ahead)
        const exNear = e.x + e.vx * 0.2;
        const eyNear = e.y + e.vy * 0.2;
        const distNear = Math.hypot(nearX - exNear, nearY - eyNear);
        const safeNear = e.radius + (isHeavy ? 135 : 88);
        if (distNear < safeNear) {
          score -= Math.pow((safeNear - distNear) / safeNear, 1.6) * (isHeavy ? 280 : 175);
        }

        // Mid-range encirclement avoidance (predict enemy 0.55s ahead)
        const exMid = e.x + e.vx * 0.55;
        const eyMid = e.y + e.vy * 0.55;
        const distMid = Math.hypot(midX - exMid, midY - eyMid);
        const safeMid = e.radius + (isHeavy ? 200 : 145);
        if (distMid < safeMid) {
          score -= ((safeMid - distMid) / safeMid) * (isHeavy ? 65 : 32);
        }

        // Far-range horde density awareness (avoid steering into dense distant swarms up to 680px away!)
        const exFar = e.x + e.vx * 1.0;
        const eyFar = e.y + e.vy * 1.0;
        const distFar = Math.hypot(farX - exFar, farY - eyFar);
        if (distFar < 260) {
          score -= ((260 - distFar) / 260) * (isHeavy ? 26 : 12);
        }
      }

      // D. Full-map drop pickup attraction (heals, gold, XP clusters at any distance)
      if (bestDrop && bestDropScore > 0.04) {
        const ddx = bestDrop.x - px;
        const ddy = bestDrop.y - py;
        const ddist = Math.hypot(ddx, ddy) || 1;
        const align = (dx * ddx + dy * ddy) / ddist;
        const dropWeight =
          bestDrop.kind === 'heal' && hpRatio < 0.85
            ? 95
            : bestDrop.kind === 'gold'
              ? 46
              : 32;
        score += align * dropWeight;
      }

      // E. Global enemy chase & optimal-range orbital kiting
      const target = nearestEnemy || this.bossRef;
      if (target) {
        const tdx = target.x - px;
        const tdy = target.y - py;
        const tdist = Math.hypot(tdx, tdy) || 1;
        const tnx = tdx / tdist;
        const tny = tdy / tdist;
        const towardTarget = dx * tnx + dy * tny;

        if (tdist > optimalRange + 35) {
          // Enemy is far: strongly chase toward target across the map so weapons stay engaged!
          const urgency = Math.min(78, 38 + (tdist - optimalRange) * 0.09);
          score += towardTarget * urgency;
        } else {
          // Within range: reward smooth orbital strafing around the horde
          const tangX = -tny * this.autoStrafeSign;
          const tangY = tnx * this.autoStrafeSign;
          const strafeAlign = dx * tangX + dy * tangY;
          score += strafeAlign * (nearbyThreatCount >= 4 ? 42 : 28);
          // Slight bias to stay near optimalRange
          if (tdist > optimalRange) {
            score += towardTarget * 14;
          }
        }
      } else {
        // No enemies yet: drift smoothly toward arena center
        const cx = WORLD_W / 2 - px;
        const cy = WORLD_H / 2 - py;
        const cdist = Math.hypot(cx, cy);
        if (cdist > 140) {
          score += ((dx * cx + dy * cy) / cdist) * 32;
        }
      }

      // F. Momentum / hysteresis so AI commits smoothly without vibrating
      if (hasPrev) {
        score += (dx * this.autoDirX + dy * this.autoDirY) * 20;
      }

      if (score > bestScore) {
        bestScore = score;
        bestDx = dx;
        bestDy = dy;
      }
    }

    // Smooth steering output
    const blend = Math.min(1, dt * 10);
    this.autoDirX += (bestDx - this.autoDirX) * blend;
    this.autoDirY += (bestDy - this.autoDirY) * blend;

    const outLen = Math.hypot(this.autoDirX, this.autoDirY);
    if (outLen < 0.05) {
      return { mx: bestDx, my: bestDy, throttle: 1 };
    }
    return {
      mx: this.autoDirX / outLen,
      my: this.autoDirY / outLen,
      throttle: 1,
    };
  }

  private updateWaveSpawner(dt: number): void {
    this.spawnTimer -= dt;
    const cap = Math.min(72, 26 + this.wave * 8);
    const interval = Math.max(0.18, 0.9 - this.wave * 0.08);

    if (this.spawnTimer <= 0 && this.enemies.length < cap) {
      this.spawnTimer = interval;
      const batch = this.wave >= 7 ? 4 : this.wave >= 4 ? 3 : this.wave >= 2 ? 2 : 1;
      for (let i = 0; i < batch; i++) {
        this.spawnWaveEnemy();
      }
    }

    const elapsed = this.waveDuration - this.waveTimeLeft;
    const maxElites = this.wave < 3 ? 0 : this.wave === 3 ? 1 : Math.min(4, Math.floor(this.wave / 2));
    if (this.eliteSpawned < maxElites && elapsed >= 7 + this.eliteSpawned * 8) {
      this.eliteSpawned++;
      this.spawnEnemy('elite');
      this.spawnFloatingText(this.playerX, this.playerY - 70, '⚠ 高危警卫核接入战区！', '#ff5c38', 17);
    }
  }

  private spawnWaveEnemy(): void {
    const r = Math.random();
    if (this.wave === 1) {
      this.spawnEnemy('slime');
    } else if (this.wave === 2) {
      this.spawnEnemy(r < 0.6 ? 'slime' : 'wolf');
    } else if (this.wave === 3) {
      if (r < 0.42) this.spawnEnemy('slime');
      else if (r < 0.68) this.spawnEnemy('wolf');
      else if (r < 0.86) this.spawnEnemy('golem');
      else this.spawnEnemy('wraith');
    } else {
      if (r < 0.3) this.spawnEnemy('slime');
      else if (r < 0.58) this.spawnEnemy('wolf');
      else if (r < 0.8) this.spawnEnemy('golem');
      else this.spawnEnemy('wraith');
    }
  }

  private spawnEnemy(kind: Enemy['kind']): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = 420 + Math.random() * 140;
    const x = Math.max(55, Math.min(WORLD_W - 55, this.playerX + Math.cos(angle) * dist));
    const y = Math.max(55, Math.min(WORLD_H - 55, this.playerY + Math.sin(angle) * dist));
    // Linear + Exponential HP scaling!
    const hpMult = getEnemyHpMultiplier(this.wave);
    const dmgScale = 1 + (this.wave - 1) * 0.12;
    const speedScale = 1 + Math.min(0.45, (this.wave - 1) * 0.03);
    const goldLinear = Math.floor((this.wave - 1) * 0.65);

    let radius = 15;
    let hp = 28 * hpMult;
    let speed = 84;
    let damage = 9;
    let xpValue = 7;
    let goldChance = 0.42;
    let goldAmount = 2 + goldLinear;
    let color = '#1a1f2e';
    let accent = '#ff3b7f';

    switch (kind) {
      case 'slime':
        radius = 14;
        hp = 26 * hpMult;
        speed = (88 + Math.random() * 16) * speedScale;
        damage = Math.round(9 * dmgScale);
        xpValue = 7;
        goldChance = 0.42;
        goldAmount = 2 + goldLinear;
        color = '#181e2c';
        accent = '#ff3b7f';
        break;
      case 'wolf':
        radius = 15;
        hp = 38 * hpMult;
        speed = (138 + Math.random() * 16) * speedScale;
        damage = Math.round(13 * dmgScale);
        xpValue = 10;
        goldChance = 0.48;
        goldAmount = 3 + goldLinear;
        color = '#291522';
        accent = '#ff4444';
        break;
      case 'golem':
        radius = 23;
        hp = 120 * hpMult;
        speed = 62 * speedScale;
        damage = Math.round(17 * dmgScale);
        xpValue = 18;
        goldChance = 0.7;
        goldAmount = 5 + goldLinear;
        color = '#24201a';
        accent = '#ff9d2e';
        break;
      case 'wraith':
        radius = 16;
        hp = 50 * hpMult;
        speed = 76 * speedScale;
        damage = Math.round(12 * dmgScale);
        xpValue = 14;
        goldChance = 0.58;
        goldAmount = 4 + goldLinear;
        color = '#211636';
        accent = '#c47bff';
        break;
      case 'elite':
        radius = 29;
        hp = 420 * hpMult;
        speed = 92 * speedScale;
        damage = Math.round(21 * dmgScale);
        xpValue = 45;
        goldChance = 1.0;
        goldAmount = 16 + this.wave * 2;
        color = '#33121c';
        accent = '#ffe169';
        break;
    }

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      rot: Math.random() * Math.PI * 2,
      radius,
      hp,
      maxHp: hp,
      speed,
      damage,
      xpValue,
      goldChance,
      goldAmount,
      color,
      accent,
      hitFlash: 0,
      burnTimer: 0,
      burnDps: 0,
      slowTimer: 0,
      vulnTimer: 0,
      aiTimer: 1.5 + Math.random(),
      aiState: 'chase',
      aimAngle: 0,
      telegraphX: x,
      telegraphY: y,
      telegraphRadius: 0,
      dashVx: 0,
      dashVy: 0,
    });
  }

  private spawnBoss(): void {
    this.bossSpawned = true;
    const bossTier = Math.max(1, Math.floor(this.wave / 5));
    const hpMult = getEnemyHpMultiplier(this.wave);
    const bossHp = Math.round(1250 * hpMult);
    const boss: Enemy = {
      id: this.nextEnemyId++,
      kind: 'boss',
      x: WORLD_W / 2,
      y: Math.max(140, this.playerY - 300),
      vx: 0,
      vy: 0,
      rot: 0,
      radius: 48,
      hp: bossHp,
      maxHp: bossHp,
      speed: 96 + Math.min(40, (bossTier - 1) * 12),
      damage: Math.round(24 * (1 + (bossTier - 1) * 0.28)),
      xpValue: 160,
      goldChance: 1.0,
      goldAmount: 45 + this.wave * 6,
      color: '#1b0b16',
      accent: '#ff2b55',
      hitFlash: 0,
      burnTimer: 0,
      burnDps: 0,
      slowTimer: 0,
      vulnTimer: 0,
      aiTimer: 2.1,
      aiState: 'chase',
      aimAngle: 0,
      telegraphX: 0,
      telegraphY: 0,
      telegraphRadius: 180,
      dashVx: 0,
      dashVy: 0,
    };
    this.bossRef = boss;
    this.enemies.push(boss);
    this.spawnFloatingText(
      boss.x,
      boss.y - 62,
      bossTier === 1 ? '⚠ 荒坂重装清道夫 · ADAM-Ω 接入！' : `⚠ ADAM-Ω Mk.${bossTier} 降临战区！`,
      '#ff3b5c',
      21
    );
    this.addShake(0.35, 9);
  }

  private findTarget(x: number, y: number, maxRange: number, preferHighHp = false): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    const maxR2 = maxRange * maxRange;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d2 > maxR2) continue;
      const score = preferHighHp ? e.hp * 2 - Math.sqrt(d2) * 0.25 : -d2;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private updateWeapons(dt: number): void {
    const orbitRadius = 52;
    const count = Math.max(1, this.weapons.length);

    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      const inst = w.instance;
      const def = SWORD_DEFS[inst.typeId];
      w.orbitAngle += dt * (this.awakenedTimeLeft > 0 ? 2.4 : 1.3);
      w.recoil = Math.max(0, w.recoil - dt * 45);

      const restAngle = w.orbitAngle + (i / count) * Math.PI * 2;
      const baseX = this.playerX + Math.cos(restAngle) * orbitRadius;
      const baseY = this.playerY + Math.sin(restAngle) * orbitRadius;

      const range = def.baseRange * (1 + this.mods.swordSizePct * 0.25 + Math.floor(inst.enhanceLevel / 5) * 0.08);
      const target = this.findTarget(
        this.playerX,
        this.playerY,
        range,
        inst.typeId === 'obsidian' || inst.typeId === 'mythic_rail'
      );

      if (target) {
        w.angle = Math.atan2(target.y - baseY, target.x - baseX);
      } else {
        w.angle = restAngle;
      }

      w.x = baseX - Math.cos(w.angle) * w.recoil;
      w.y = baseY - Math.sin(w.angle) * w.recoil;

      w.cooldown -= dt * this.getAttackSpeedMult(inst);
      if (w.cooldown <= 0 && target) {
        w.cooldown = def.baseCooldown;
        w.attackCount++;
        this.fireWeapon(w, target);
      }
    }
  }

  private fireRailBeam(
    w: WeaponRuntime,
    aim: number,
    beamLen: number,
    beamHalfW: number,
    color: string,
    dmgMult: number,
    withShockwave: boolean,
    withVuln: boolean,
    perpOffset = 0
  ): void {
    const ox = w.x + Math.cos(aim + Math.PI / 2) * perpOffset;
    const oy = w.y + Math.sin(aim + Math.PI / 2) * perpOffset;
    const endX = ox + Math.cos(aim) * beamLen;
    const endY = oy + Math.sin(aim) * beamLen;

    this.effects.push({
      kind: 'railbeam',
      x: ox,
      y: oy,
      x2: endX,
      y2: endY,
      radius: beamHalfW,
      width: beamHalfW * 2,
      color,
      secondary: '#ffffff',
      life: 0.34,
      maxLife: 0.34,
    });

    let firstHit: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (distPointToSegment(e.x, e.y, ox, oy, endX, endY) <= beamHalfW + e.radius) {
        if (!firstHit) firstHit = e;
        this.dealDamage(e, w.instance, dmgMult, false, false);
        if (withVuln) e.vulnTimer = Math.max(e.vulnTimer, 4.0);
        if (e.kind !== 'boss') {
          e.vx += Math.cos(aim) * 170;
          e.vy += Math.sin(aim) * 170;
        }
      }
    }
    if (firstHit && withShockwave) {
      const blastR = 105 * this.getWeaponSizeScale(w.instance);
      this.effects.push({
        kind: 'hexring',
        x: firstHit.x,
        y: firstHit.y,
        radius: blastR,
        color,
        life: 0.3,
        maxLife: 0.3,
      });
      for (const e of this.enemies) {
        if (e.hp > 0 && e.id !== firstHit.id && Math.hypot(e.x - firstHit.x, e.y - firstHit.y) <= blastR + e.radius) {
          this.dealDamage(e, w.instance, dmgMult * 0.55, false, false);
        }
      }
    }
  }

  private fireArcChain(
    startX: number,
    startY: number,
    firstTarget: Enemy,
    inst: SwordInstance,
    bounces: number,
    sizeScale: number,
    color: string,
    noDecay: boolean,
    skyBoltAtEnd: boolean,
    dmgMult = 1.0
  ): void {
    const visited = new Set<number>();
    const chainPts: { x: number; y: number }[] = [{ x: startX, y: startY }];
    let cur: Enemy | null = firstTarget;
    let lastHit: Enemy = firstTarget;

    for (let b = 0; b < bounces && cur; b++) {
      visited.add(cur.id);
      chainPts.push({ x: cur.x, y: cur.y });
      lastHit = cur;
      const decay = noDecay ? 1.0 : Math.pow(0.9, b);
      this.dealDamage(cur, inst, dmgMult * decay, false, true);
      cur.slowTimer = Math.max(cur.slowTimer, 1.15);

      let next: Enemy | null = null;
      let bestD2 = (240 * sizeScale) ** 2;
      for (const cand of this.enemies) {
        if (cand.hp <= 0 || visited.has(cand.id)) continue;
        const d2 = (cand.x - cur.x) ** 2 + (cand.y - cur.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          next = cand;
        }
      }
      cur = next;
    }

    this.effects.push({
      kind: 'lightning',
      x: chainPts[0].x,
      y: chainPts[0].y,
      points: chainPts,
      radius: 4,
      color,
      secondary: '#ffffff',
      life: 0.24,
      maxLife: 0.24,
    });

    if (skyBoltAtEnd) {
      this.triggerSkyThunder(lastHit.x, lastHit.y, inst, 1.7);
    }
  }

  private fireWeapon(w: WeaponRuntime, target: Enemy): void {
    const inst = w.instance;
    const def = SWORD_DEFS[inst.typeId];
    const lvl = inst.enhanceLevel;
    const tier5 = Math.floor(lvl / 5);
    const mech = Math.floor(lvl / 10); // 0 (<10), 1 (+10..+19), 2 (+20+)
    const vis = getEnhanceVisualTier(lvl);
    const sizeScale = this.getWeaponSizeScale(inst);
    const fxColor = tier5 >= 3 && !def.isMythic ? vis.badgeColor : def.color;
    const aim = Math.atan2(target.y - w.y, target.x - w.x);
    w.angle = aim;
    sound.playSwordAttack(inst.typeId);

    switch (inst.typeId) {
      case 'azure': {
        // 1. MANTIS THERMAL BLADE
        const radius = (118 + tier5 * 14) * sizeScale;
        const arcSpan = mech >= 1 ? Math.PI * 0.92 : Math.PI * 0.7;
        w.recoil = -14;

        this.effects.push({
          kind: 'arc',
          x: this.playerX,
          y: this.playerY,
          angle: aim,
          arcSpan,
          radius,
          color: fxColor,
          secondary: '#ffffff',
          life: 0.22,
          maxLife: 0.22,
        });
        if (mech >= 1 || tier5 >= 1) {
          this.effects.push({
            kind: 'arc',
            x: this.playerX,
            y: this.playerY,
            angle: aim + 0.16,
            arcSpan: arcSpan * 0.88,
            radius: radius * 0.82,
            color: '#ffffff',
            secondary: fxColor,
            life: 0.18,
            maxLife: 0.18,
          });
        }

        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const dx = e.x - this.playerX;
          const dy = e.y - this.playerY;
          if (Math.hypot(dx, dy) > radius + e.radius) continue;
          let diff = Math.atan2(dy, dx) - aim;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > arcSpan * 0.55) continue;
          const wasCrit = this.dealDamage(e, inst, mech >= 1 ? 1.25 : 1.0, false, false);
          if (wasCrit && mech >= 2) {
            for (let k = 0; k < 3; k++) {
              const ra = aim + (Math.random() - 0.5) * 1.6;
              this.effects.push({
                kind: 'phantom',
                x: e.x,
                y: e.y,
                vx: Math.cos(ra) * 560,
                vy: Math.sin(ra) * 560,
                radius: 15,
                color: fxColor,
                life: 0.55,
                maxLife: 0.55,
                damage: this.getGlobalDamageMult(inst).dmg * 0.75,
              });
            }
          }
        }

        // +10 Mechanical Breakthrough: Piercing vacuum wave!
        if (mech >= 1) {
          this.playerBullets.push({
            x: w.x,
            y: w.y,
            vx: Math.cos(aim) * 660,
            vy: Math.sin(aim) * 660,
            radius: 12 * Math.min(1.8, sizeScale),
            color: fxColor,
            secondary: '#ffffff',
            life: 0.48,
            pierceLeft: 5,
            homing: false,
            explosive: false,
            knockback: 45,
            applyBurn: false,
            sourceSword: inst,
            dmgMult: 0.85,
            hitSet: new Set<number>(),
          });
        }
        break;
      }

      case 'gilded': {
        // 2. SMART SMG
        w.recoil = 7;
        const shots = mech >= 2 ? 4 : mech >= 1 ? 2 : 1;
        const spreadStep = 0.13;
        for (let s = 0; s < shots; s++) {
          const offset = (s - (shots - 1) / 2) * spreadStep + (Math.random() - 0.5) * 0.05;
          const a = aim + offset;
          this.playerBullets.push({
            x: w.x + Math.cos(a) * 14,
            y: w.y + Math.sin(a) * 14,
            vx: Math.cos(a) * 780,
            vy: Math.sin(a) * 780,
            radius: 4.5 * Math.min(1.7, sizeScale),
            color: fxColor,
            secondary: '#ffffff',
            life: 0.75,
            pierceLeft: mech >= 1 ? 2 : 1,
            homing: true,
            explosive: false,
            knockback: 25,
            applyBurn: false,
            sourceSword: inst,
            dmgMult: 1.0,
            hitSet: new Set<number>(),
          });
        }
        this.spawnBurst(w.x + Math.cos(aim) * 14, w.y + Math.sin(aim) * 14, fxColor, 3, 95);

        if (mech >= 2 && w.attackCount % 8 === 0) {
          this.globalMagnetTimer = Math.max(this.globalMagnetTimer, 2.0);
          const targets = this.enemies.filter((e) => e.hp > 0).slice(0, 6);
          for (const t of targets) {
            this.effects.push({
              kind: 'goldblade',
              x: t.x + (Math.random() - 0.5) * 35,
              y: t.y - 170,
              x2: t.x,
              y2: t.y,
              radius: 28,
              color: '#ffe169',
              life: 0.26,
              maxLife: 0.26,
              damage: this.getGlobalDamageMult(inst).dmg * 2.4,
            });
          }
        }
        break;
      }

      case 'obsidian': {
        // 3. ELECTROMAGNETIC RAILGUN SNIPER
        w.recoil = 18;
        const beamLen = mech >= 1 ? 1150 : 820;
        const beamHalfW = (13 + tier5 * 4) * Math.min(1.9, sizeScale);
        this.spawnBurst(w.x + Math.cos(aim) * 18, w.y + Math.sin(aim) * 18, fxColor, 10, 180);

        if (mech >= 2) {
          // +20 Dual Parallel Railbeams!
          this.fireRailBeam(w, aim, beamLen, beamHalfW, fxColor, 1.0, true, true, -18);
          this.fireRailBeam(w, aim, beamLen, beamHalfW, fxColor, 1.0, true, true, 18);
        } else {
          this.fireRailBeam(w, aim, beamLen, beamHalfW, fxColor, 1.0, mech >= 1, mech >= 1, 0);
        }
        break;
      }

      case 'crimson': {
        // 4. HIGH-ENERGY LASER CANNON
        w.recoil = 9;
        const totalBeams = mech >= 2 ? 5 : mech >= 1 ? 3 : tier5 >= 1 ? 2 : 1;
        const beamLen = (400 + tier5 * 45) * Math.min(1.6, sizeScale);
        const beamW = (10 + tier5 * 2.5) * Math.min(1.8, sizeScale);
        const spread = totalBeams === 1 ? 0 : Math.min(1.25, 0.24 * (totalBeams - 1));
        const burnDpsBase =
          (14 + lvl * 2.5) * getEnhanceDamageMultiplier(lvl) * 0.45 * (this.relicSet.has('oil_gourd') ? 1.8 : 1);

        const hitIds = new Set<number>();
        for (let b = 0; b < totalBeams; b++) {
          const offset = totalBeams === 1 ? 0 : -spread / 2 + (b / (totalBeams - 1)) * spread;
          const a = aim + offset;
          const endX = w.x + Math.cos(a) * beamLen;
          const endY = w.y + Math.sin(a) * beamLen;

          this.effects.push({
            kind: 'beam',
            x: w.x,
            y: w.y,
            x2: endX,
            y2: endY,
            radius: beamW * 0.5,
            width: beamW,
            color: fxColor,
            secondary: '#ffe6f0',
            life: 0.26,
            maxLife: 0.26,
          });

          for (const e of this.enemies) {
            if (e.hp <= 0 || hitIds.has(e.id)) continue;
            if (distPointToSegment(e.x, e.y, w.x, w.y, endX, endY) <= beamW * 0.55 + e.radius) {
              hitIds.add(e.id);
              this.dealDamage(e, inst, 1.0, true, false);
              e.burnTimer = Math.max(e.burnTimer, 3.2);
              e.burnDps = Math.max(e.burnDps, burnDpsBase);
            }
          }
        }

        if (mech >= 2) {
          const ringR = 185 * Math.min(1.6, sizeScale);
          this.effects.push({
            kind: 'ring',
            x: this.playerX,
            y: this.playerY,
            radius: ringR,
            color: fxColor,
            life: 0.3,
            maxLife: 0.3,
          });
          for (const e of this.enemies) {
            if (e.hp > 0 && Math.hypot(e.x - this.playerX, e.y - this.playerY) <= ringR + e.radius) {
              this.dealDamage(e, inst, 0.75, true, false);
              e.burnTimer = Math.max(e.burnTimer, 3.5);
              e.burnDps = Math.max(e.burnDps, burnDpsBase);
            }
          }
        }
        break;
      }

      case 'violet': {
        // 5. BLACKWALL ARC EMITTER
        w.recoil = 6;
        const bounces =
          (mech >= 2 ? 10 : mech >= 1 ? 7 : tier5 >= 1 ? 5 : 3) + (this.relicSet.has('storm_bell') ? 2 : 0);
        this.fireArcChain(w.x, w.y, target, inst, bounces, sizeScale, fxColor, mech >= 1, mech >= 2, 1.0);
        break;
      }

      case 'shotgun': {
        // 6. THERMAL SHOTGUN
        w.recoil = 15;
        const pellets = mech >= 2 ? 14 : mech >= 1 ? 9 : tier5 >= 1 ? 7 : 5;
        const cone = 0.65;
        for (let p = 0; p < pellets; p++) {
          const frac = p / (pellets - 1) - 0.5;
          const a = aim + frac * cone + (Math.random() - 0.5) * 0.08;
          const speed = 640 + Math.random() * 140;
          this.playerBullets.push({
            x: w.x + Math.cos(a) * 14,
            y: w.y + Math.sin(a) * 14,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            radius: 5.2 * Math.min(1.6, sizeScale),
            color: fxColor,
            secondary: '#ffe6a3',
            life: 0.44,
            pierceLeft: mech >= 1 ? 2 : 1,
            homing: false,
            explosive: mech >= 2 || (mech >= 1 && Math.random() < 0.45),
            knockback: 135,
            applyBurn: true,
            sourceSword: inst,
            dmgMult: 1.0,
            hitSet: new Set<number>(),
          });
        }
        this.spawnBurst(w.x + Math.cos(aim) * 16, w.y + Math.sin(aim) * 16, fxColor, 9, 175);
        break;
      }

      // ==================== 3 MYTHIC FUSION SUPER-WEAPONS ====================
      case 'mythic_beam': {
        // OMEGA-BEAM: Multi piercing violet-magenta beams + instant chaining Blackwall lightning!
        w.recoil = 11;
        const totalBeams = mech >= 1 ? 5 : 3;
        const beamLen = 580 * Math.min(1.5, sizeScale);
        const beamW = (14 + tier5 * 3) * Math.min(1.8, sizeScale);
        const spread = Math.min(1.2, 0.25 * (totalBeams - 1));
        const burnDpsBase = 28 * getEnhanceDamageMultiplier(lvl) * (this.relicSet.has('oil_gourd') ? 1.8 : 1);

        const hitIds = new Set<number>();
        let chainSeed: Enemy = target;
        for (let b = 0; b < totalBeams; b++) {
          const offset = -spread / 2 + (b / (totalBeams - 1)) * spread;
          const a = aim + offset;
          const endX = w.x + Math.cos(a) * beamLen;
          const endY = w.y + Math.sin(a) * beamLen;
          this.effects.push({
            kind: 'beam',
            x: w.x,
            y: w.y,
            x2: endX,
            y2: endY,
            radius: beamW * 0.5,
            width: beamW,
            color: '#f056ff',
            secondary: '#ffffff',
            life: 0.28,
            maxLife: 0.28,
          });
          for (const e of this.enemies) {
            if (e.hp <= 0 || hitIds.has(e.id)) continue;
            if (distPointToSegment(e.x, e.y, w.x, w.y, endX, endY) <= beamW * 0.6 + e.radius) {
              hitIds.add(e.id);
              chainSeed = e;
              this.dealDamage(e, inst, 1.0, true, false);
              e.burnTimer = Math.max(e.burnTimer, 3.5);
              e.burnDps = Math.max(e.burnDps, burnDpsBase);
            }
          }
        }
        // Simultaneous Blackwall Arc Chain!
        const bounces = (mech >= 1 ? 9 : 6) + (this.relicSet.has('storm_bell') ? 2 : 0);
        this.fireArcChain(w.x, w.y, chainSeed, inst, bounces, sizeScale, '#c47bff', true, mech >= 1, 0.72);
        if (mech >= 1) {
          this.triggerSkyThunder(target.x, target.y, inst, 1.15);
        }
        break;
      }

      case 'mythic_rail': {
        // HYPER-RAIL: Ultra-fast homing piercing rounds + auto Railgun Sniper blast every 5th (3rd at +10) shot!
        w.recoil = 8;
        const shots = mech >= 2 ? 5 : mech >= 1 ? 3 : 2;
        for (let s = 0; s < shots; s++) {
          const offset = (s - (shots - 1) / 2) * 0.12 + (Math.random() - 0.5) * 0.04;
          const a = aim + offset;
          this.playerBullets.push({
            x: w.x + Math.cos(a) * 14,
            y: w.y + Math.sin(a) * 14,
            vx: Math.cos(a) * 840,
            vy: Math.sin(a) * 840,
            radius: 5.5 * Math.min(1.6, sizeScale),
            color: '#ffcb2b',
            secondary: '#ffffff',
            life: 0.78,
            pierceLeft: 2,
            homing: true,
            explosive: false,
            knockback: 35,
            applyBurn: false,
            sourceSword: inst,
            dmgMult: 1.0,
            hitSet: new Set<number>(),
          });
        }

        const railEvery = mech >= 1 ? 3 : 5;
        if (w.attackCount % railEvery === 0) {
          sound.playSwordAttack('obsidian');
          if (mech >= 1) {
            this.fireRailBeam(w, aim, 1150, 16 * sizeScale, '#ffcb2b', 2.2, true, true, -14);
            this.fireRailBeam(w, aim, 1150, 16 * sizeScale, '#ffcb2b', 2.2, true, true, 14);
          } else {
            this.fireRailBeam(w, aim, 1050, 15 * sizeScale, '#ffcb2b', 2.4, true, false, 0);
          }
        }
        break;
      }

      case 'mythic_saw': {
        // INFERNO-SAW: Huge dual thermal saw-arc + simultaneous explosive dragon-breath shotgun blast!
        w.recoil = -12;
        const radius = (155 + tier5 * 18) * Math.min(1.7, sizeScale);
        const arcSpan = mech >= 1 ? Math.PI * 2 : Math.PI * 1.05;

        this.effects.push({
          kind: 'arc',
          x: this.playerX,
          y: this.playerY,
          angle: aim,
          arcSpan,
          radius,
          color: '#00f5d4',
          secondary: '#ffffff',
          life: 0.24,
          maxLife: 0.24,
        });
        this.effects.push({
          kind: 'arc',
          x: this.playerX,
          y: this.playerY,
          angle: aim + 0.2,
          arcSpan,
          radius: radius * 0.84,
          color: '#ff5c38',
          secondary: '#ffe6a3',
          life: 0.22,
          maxLife: 0.22,
        });

        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const dx = e.x - this.playerX;
          const dy = e.y - this.playerY;
          if (Math.hypot(dx, dy) > radius + e.radius) continue;
          if (arcSpan < Math.PI * 1.95) {
            let diff = Math.atan2(dy, dx) - aim;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) > arcSpan * 0.55) continue;
          }
          const wasCrit = this.dealDamage(e, inst, 1.05, true, false);
          if (wasCrit && mech >= 1) {
            const ra = aim + (Math.random() - 0.5) * 1.8;
            this.effects.push({
              kind: 'phantom',
              x: e.x,
              y: e.y,
              vx: Math.cos(ra) * 560,
              vy: Math.sin(ra) * 560,
              radius: 15,
              color: '#00f5d4',
              life: 0.5,
              maxLife: 0.5,
              damage: this.getGlobalDamageMult(inst).dmg * 0.65,
            });
          }
        }

        const pellets = mech >= 2 ? 15 : mech >= 1 ? 11 : 7;
        for (let p = 0; p < pellets; p++) {
          const frac = p / (pellets - 1) - 0.5;
          const a = aim + frac * 0.85;
          this.playerBullets.push({
            x: w.x + Math.cos(a) * 14,
            y: w.y + Math.sin(a) * 14,
            vx: Math.cos(a) * 680,
            vy: Math.sin(a) * 680,
            radius: 5.5 * Math.min(1.6, sizeScale),
            color: '#ff5c38',
            secondary: '#ffe6a3',
            life: 0.45,
            pierceLeft: 2,
            homing: false,
            explosive: true,
            knockback: 140,
            applyBurn: true,
            sourceSword: inst,
            dmgMult: 0.42,
            hitSet: new Set<number>(),
          });
        }
        break;
      }
    }
  }

  private updatePlayerBullets(dt: number): void {
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.playerBullets.splice(i, 1);
        continue;
      }

      if (b.homing) {
        const nearest = this.findTarget(b.x, b.y, 260, false);
        if (nearest && !b.hitSet.has(nearest.id)) {
          const speed = Math.hypot(b.vx, b.vy);
          const desired = Math.atan2(nearest.y - b.y, nearest.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = cur + Math.max(-7.5 * dt, Math.min(7.5 * dt, diff));
          b.vx = Math.cos(nextAng) * speed;
          b.vy = Math.sin(nextAng) * speed;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      for (const e of this.enemies) {
        if (e.hp <= 0 || b.hitSet.has(e.id)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) <= b.radius + e.radius) {
          b.hitSet.add(e.id);
          b.pierceLeft--;
          const wasCrit = this.dealDamage(e, b.sourceSword, b.dmgMult, b.applyBurn, false);
          if (
            wasCrit &&
            (b.sourceSword.typeId === 'mythic_rail' ||
              (b.sourceSword.typeId === 'gilded' && b.sourceSword.enhanceLevel >= 10))
          ) {
            this.spawnDrop('gold', e.x, e.y, 1);
          }
          if (b.applyBurn) {
            const burnMult = this.relicSet.has('oil_gourd') ? 1.8 : 1;
            e.burnTimer = Math.max(e.burnTimer, 2.5);
            e.burnDps = Math.max(e.burnDps, 14 * getEnhanceDamageMultiplier(b.sourceSword.enhanceLevel) * 0.4 * burnMult);
          }
          if (b.knockback > 0 && e.kind !== 'boss') {
            const ang = Math.atan2(b.vy, b.vx);
            const kb = e.kind === 'elite' ? b.knockback * 0.35 : b.knockback;
            e.vx += Math.cos(ang) * kb;
            e.vy += Math.sin(ang) * kb;
          }
          if (b.explosive) {
            sound.playExplosion(false);
            this.effects.push({
              kind: 'ring',
              x: b.x,
              y: b.y,
              radius: 64,
              color: b.color,
              life: 0.22,
              maxLife: 0.22,
            });
            for (const other of this.enemies) {
              if (other.id !== e.id && other.hp > 0 && Math.hypot(other.x - b.x, other.y - b.y) <= 64 + other.radius) {
                this.dealDamage(other, b.sourceSword, b.dmgMult * 0.55, true, false);
              }
            }
          }
          if (b.pierceLeft <= 0) {
            b.life = 0;
            break;
          }
        }
      }

      if (b.life <= 0) {
        this.playerBullets.splice(i, 1);
      }
    }
  }

  private triggerSkyThunder(x: number, y: number, inst: SwordInstance | null, mult: number): void {
    sound.playExplosion(true);
    this.effects.push({
      kind: 'skybolt',
      x,
      y,
      radius: 86,
      color: '#c47bff',
      secondary: '#ffffff',
      life: 0.36,
      maxLife: 0.36,
    });
    const base = inst
      ? this.getGlobalDamageMult(inst).dmg * mult
      : (45 + this.wave * 24) * (1 + this.mods.damagePct + this.meta.talents.atk * 0.08) * mult;

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= 88 + e.radius) {
        this.applyRawDamage(e, base, true, '#d89eff', null);
      }
    }
    this.spawnBurst(x, y, '#c47bff', 14, 210);
  }

  private dealDamage(
    enemy: Enemy,
    weapon: SwordInstance,
    mult: number,
    isHeat: boolean,
    isThunder: boolean
  ): boolean {
    const calc = this.getGlobalDamageMult(weapon);
    const isCrit = Math.random() < calc.critChance;
    let finalDmg = calc.dmg * mult * (isCrit ? calc.critMult : 1);

    if (this.relicSet.has('phoenix_feather')) {
      enemy.burnTimer = Math.max(enemy.burnTimer, 2.5);
      enemy.burnDps = Math.max(enemy.burnDps, calc.dmg * 0.28 * (this.relicSet.has('oil_gourd') ? 1.8 : 1));
    }

    if (isThunder && enemy.burnTimer > 0 && this.relicSet.has('thunder_fire_array')) {
      finalDmg *= 2.2;
      sound.playExplosion(true);
      this.effects.push({
        kind: 'hexring',
        x: enemy.x,
        y: enemy.y,
        radius: 92,
        color: '#ff47c2',
        life: 0.3,
        maxLife: 0.3,
      });
      this.spawnFloatingText(enemy.x, enemy.y - 34, '电浆爆!', '#ff77e9', 15);
      for (const other of this.enemies) {
        if (other.id !== enemy.id && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 92) {
          this.applyRawDamage(other, finalDmg * 0.55, false, '#ff85d0', weapon);
        }
      }
    }

    if (isCrit && this.relicSet.has('phantom_talisman') && this.awakenedTimeLeft <= 0) {
      this.addSwordIntent(2.5);
    }

    const color = isCrit
      ? '#ffe169'
      : isHeat
        ? '#ff5c8a'
        : isThunder
          ? '#d699ff'
          : '#e8f7ff';

    this.applyRawDamage(enemy, finalDmg, isCrit, color, weapon);
    return isCrit;
  }

  private applyRawDamage(
    enemy: Enemy,
    amount: number,
    isCrit: boolean,
    color: string,
    sourceWeapon: SwordInstance | null
  ): void {
    if (enemy.hp <= 0) return;
    const dmg = Math.max(1, Math.round(amount * (enemy.vulnTimer > 0 ? 1.35 : 1)));
    enemy.hp -= dmg;
    enemy.hitFlash = 0.11;
    sound.playHit(isCrit);

    if (this.texts.length < 48) {
      this.spawnFloatingText(
        enemy.x + (Math.random() - 0.5) * 18,
        enemy.y - enemy.radius - 4,
        isCrit ? `${dmg}!` : `${dmg}`,
        color,
        isCrit ? 17 : 12
      );
    }

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy, sourceWeapon);
    }
  }

  private onEnemyKilled(enemy: Enemy, sourceWeapon: SwordInstance | null): void {
    this.kills++;
    this.skySealKillCounter++;
    this.spawnBurst(enemy.x, enemy.y, enemy.accent, enemy.kind === 'boss' ? 44 : enemy.kind === 'elite' ? 22 : 9, 180);

    if (this.awakenedTimeLeft <= 0) {
      this.addSwordIntent(enemy.kind === 'elite' ? 16 : 3.4);
    }

    const hasFlameExplode = this.weapons.some(
      (w) =>
        w.instance.typeId === 'mythic_beam' ||
        (w.instance.typeId === 'crimson' && w.instance.enhanceLevel >= 10)
    );
    if (enemy.burnTimer > 0 && hasFlameExplode) {
      sound.playExplosion(false);
      this.effects.push({
        kind: 'ring',
        x: enemy.x,
        y: enemy.y,
        radius: 95,
        color: '#ff3b7f',
        life: 0.28,
        maxLife: 0.28,
      });
      for (const other of this.enemies) {
        if (other.id !== enemy.id && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 95) {
          other.burnTimer = Math.max(other.burnTimer, 2.5);
          other.burnDps = Math.max(other.burnDps, enemy.burnDps);
          this.applyRawDamage(other, enemy.burnDps * 2.2, false, '#ff5c8a', null);
        }
      }
    }

    if (this.relicSet.has('sky_seal') && this.skySealKillCounter >= 10) {
      this.skySealKillCounter = 0;
      const target = this.findTarget(this.playerX, this.playerY, 480, false);
      if (target) {
        this.triggerSkyThunder(target.x, target.y, null, 2.0);
      }
    }

    this.spawnDrop('xp', enemy.x, enemy.y, enemy.xpValue);

    let goldChance = enemy.goldChance;
    const goldMult = 1 + this.mods.goldGainPct + (this.relicSet.has('golden_abacus') ? 0.4 : 0);
    if (sourceWeapon && (sourceWeapon.typeId === 'gilded' || sourceWeapon.typeId === 'mythic_rail')) {
      goldChance += 0.3;
    }
    if (Math.random() < goldChance) {
      const amt = Math.max(1, Math.round(enemy.goldAmount * goldMult));
      this.spawnDrop('gold', enemy.x + 8, enemy.y - 6, amt);
    }

    if (enemy.kind === 'elite' || Math.random() < 0.04) {
      this.spawnDrop('heal', enemy.x - 8, enemy.y + 6, enemy.kind === 'elite' ? 28 : 14);
    }
  }

  private addSwordIntent(amount: number): void {
    this.swordIntent = Math.min(100, this.swordIntent + amount);
    if (this.swordIntent >= 100 && this.awakenedTimeLeft <= 0) {
      this.swordIntent = 0;
      this.awakenedTimeLeft = 6.0 + (this.relicSet.has('phoenix_feather') ? 3.0 : 0);
      sound.playAwaken();
      this.addShake(0.28, 7);
      this.effects.push({
        kind: 'hexring',
        x: this.playerX,
        y: this.playerY,
        radius: 280,
        color: '#38f8d4',
        life: 0.45,
        maxLife: 0.45,
      });
      this.spawnFloatingText(this.playerX, this.playerY - 56, '⚡ SANDEVISTAN · 斯安威斯坦启动 ⚡', '#ffe169', 20);
    }
  }

  private updateEnemies(dt: number): void {
    const timeWarp = this.awakenedTimeLeft > 0 ? 0.48 : 1.0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.vulnTimer = Math.max(0, e.vulnTimer - dt);
      e.rot += dt * (e.kind === 'slime' ? 2.5 : e.kind === 'boss' ? 0.8 : 1.4) * timeWarp;

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= e.burnDps * dt;
        if (Math.random() < 0.16) {
          this.particles.push({
            x: e.x + (Math.random() - 0.5) * e.radius,
            y: e.y + (Math.random() - 0.5) * e.radius,
            vx: (Math.random() - 0.5) * 20,
            vy: -35 - Math.random() * 25,
            size: 2.8,
            color: '#ff3b7f',
            life: 0.28,
            maxLife: 0.28,
            drag: 0.94,
          });
        }
        if (e.hp <= 0) {
          this.onEnemyKilled(e, null);
          this.enemies.splice(i, 1);
          continue;
        }
      }

      const dx = this.playerX - e.x;
      const dy = this.playerY - e.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speedMult = (e.slowTimer > 0 ? 0.5 : 1) * timeWarp;

      if (e.kind === 'boss') {
        this.updateBossAI(e, dx, dy, dist, dt * timeWarp, speedMult);
      } else if (e.kind === 'wraith') {
        const desired = dist > 240 ? 1 : dist < 165 ? -0.6 : 0;
        e.x += ((dx / dist) * e.speed * desired * speedMult + e.vx) * dt;
        e.y += ((dy / dist) * e.speed * desired * speedMult + e.vy) * dt;
        e.aiTimer -= dt * timeWarp;
        if (e.aiTimer <= 0 && dist < 460) {
          e.aiTimer = 2.6;
          const ang = Math.atan2(dy, dx);
          this.projectiles.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(ang) * 245,
            vy: Math.sin(ang) * 245,
            radius: 7,
            damage: e.damage,
            life: 2.6,
          });
        }
      } else {
        if (e.kind === 'wolf') e.rot = Math.atan2(dy, dx);
        e.x += ((dx / dist) * e.speed * speedMult + e.vx) * dt;
        e.y += ((dy / dist) * e.speed * speedMult + e.vy) * dt;
      }

      e.vx *= Math.pow(0.06, dt);
      e.vy *= Math.pow(0.06, dt);

      for (let j = i - 1; j >= Math.max(0, i - 6); j--) {
        const o = this.enemies[j];
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sd = Math.hypot(sdx, sdy);
        const minD = e.radius + o.radius;
        if (sd > 0.1 && sd < minD) {
          const push = (minD - sd) * 0.35;
          e.x += (sdx / sd) * push;
          e.y += (sdy / sd) * push;
        }
      }

      e.x = Math.max(30, Math.min(WORLD_W - 30, e.x));
      e.y = Math.max(30, Math.min(WORLD_H - 30, e.y));

      if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 16) {
        this.damagePlayer(e.damage);
      }
    }
  }

  private updateBossAI(e: Enemy, dx: number, dy: number, dist: number, dt: number, speedMult: number): void {
    e.aiTimer -= dt;
    if (e.aiState === 'chase') {
      e.x += (dx / dist) * e.speed * speedMult * dt;
      e.y += (dy / dist) * e.speed * speedMult * dt;
      if (e.aiTimer <= 0) {
        if (Math.random() < 0.5) {
          e.aiState = 'windup_ring';
          e.aiTimer = 0.85;
          e.telegraphX = e.x;
          e.telegraphY = e.y;
          e.telegraphRadius = 180;
        } else {
          e.aiState = 'windup_dash';
          e.aiTimer = 0.72;
          e.aimAngle = Math.atan2(dy, dx);
        }
      }
    } else if (e.aiState === 'windup_ring') {
      e.telegraphX = e.x;
      e.telegraphY = e.y;
      if (e.aiTimer <= 0) {
        sound.playExplosion(false);
        this.addShake(0.22, 8);
        this.effects.push({
          kind: 'hexring',
          x: e.x,
          y: e.y,
          radius: e.telegraphRadius,
          color: '#ff2b55',
          life: 0.35,
          maxLife: 0.35,
        });
        if (Math.hypot(this.playerX - e.x, this.playerY - e.y) <= e.telegraphRadius + 12) {
          this.damagePlayer(28);
        }
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          this.projectiles.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 240,
            vy: Math.sin(a) * 240,
            radius: 8,
            damage: 16,
            life: 2.2,
          });
        }
        e.aiState = 'recover';
        e.aiTimer = 0.9;
      }
    } else if (e.aiState === 'windup_dash') {
      if (e.aiTimer <= 0) {
        e.aiState = 'dashing';
        e.aiTimer = 0.42;
        e.dashVx = Math.cos(e.aimAngle) * 560;
        e.dashVy = Math.sin(e.aimAngle) * 560;
        sound.playSwordAttack('shotgun');
      }
    } else if (e.aiState === 'dashing') {
      e.x += e.dashVx * dt;
      e.y += e.dashVy * dt;
      if (Math.random() < 0.7) {
        this.particles.push({
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          size: 13,
          color: '#ff2b55',
          life: 0.22,
          maxLife: 0.22,
          drag: 0.9,
        });
      }
      if (e.aiTimer <= 0) {
        e.aiState = 'recover';
        e.aiTimer = 0.85;
      }
    } else if (e.aiState === 'recover') {
      if (e.aiTimer <= 0) {
        e.aiState = 'chase';
        e.aiTimer = 1.9;
      }
    }
  }

  private updateEnemyProjectiles(dt: number): void {
    const timeWarp = this.awakenedTimeLeft > 0 ? 0.5 : 1.0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt * timeWarp;
      p.y += p.vy * dt * timeWarp;
      p.life -= dt;
      if (p.life <= 0 || p.x < 0 || p.x > WORLD_W || p.y < 0 || p.y > WORLD_H) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (Math.hypot(p.x - this.playerX, p.y - this.playerY) < p.radius + 14) {
        this.damagePlayer(p.damage);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0) return;
    this.hp -= amount;
    this.invulnTimer = 0.45;
    this.redFlash = 0.7;
    this.addShake(0.18, 6);
    sound.playPlayerHurt();
    this.spawnFloatingText(this.playerX, this.playerY - 26, `-${Math.round(amount)}`, '#ff4466', 16);

    if (this.hp <= 0) {
      this.hp = 0;
      this.running = false;
      const isBossWave = this.wave % 5 === 0;
      const wavePct =
        isBossWave && this.bossRef
          ? Math.round((1 - Math.max(0, this.bossRef.hp) / this.bossRef.maxHp) * 100)
          : Math.round(((this.waveDuration - this.waveTimeLeft) / this.waveDuration) * 100);
      this.emitHud();
      this.cb.onRunEnd(false, this.wave, Math.min(99, Math.max(1, wavePct)), this.kills, Math.floor(this.goldEarned));
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.kind === 'phantom') {
        const nearest = this.findTarget(fx.x, fx.y, 290, false);
        if (nearest) {
          const ang = Math.atan2(nearest.y - fx.y, nearest.x - fx.x);
          fx.vx = (fx.vx || 0) * 0.84 + Math.cos(ang) * 580 * 0.16;
          fx.vy = (fx.vy || 0) * 0.84 + Math.sin(ang) * 580 * 0.16;
        }
        fx.x += (fx.vx || 0) * dt;
        fx.y += (fx.vy || 0) * dt;
        for (const e of this.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - fx.x, e.y - fx.y) <= fx.radius + e.radius) {
            this.applyRawDamage(e, fx.damage || 15, false, fx.color, null);
            fx.life = 0;
            break;
          }
        }
      } else if (fx.kind === 'goldblade') {
        const p = 1 - fx.life / fx.maxLife;
        if (p >= 0.92 && fx.damage && fx.x2 !== undefined && fx.y2 !== undefined) {
          for (const e of this.enemies) {
            if (e.hp > 0 && Math.hypot(e.x - fx.x2, e.y - fx.y2) <= 60 + e.radius) {
              this.applyRawDamage(e, fx.damage, true, '#ffe169', null);
            }
          }
          this.spawnBurst(fx.x2, fx.y2, '#ffe169', 8, 140);
          fx.damage = 0;
        }
      }
      if (fx.life <= 0) {
        this.effects.splice(i, 1);
      }
    }
  }

  private spawnDrop(kind: DropItem['kind'], x: number, y: number, value: number): void {
    const a = Math.random() * Math.PI * 2;
    this.drops.push({
      kind,
      x,
      y,
      vx: Math.cos(a) * (40 + Math.random() * 50),
      vy: Math.sin(a) * (40 + Math.random() * 50),
      value,
      magnetized: false,
    });
  }

  private updateDrops(dt: number): void {
    let pickupRad = 100 * (1 + this.mods.pickupRadiusPct + this.meta.talents.speed * 0.1);
    if (this.relicSet.has('magnet_jade')) pickupRad *= 1.7;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const dx = this.playerX - d.x;
      const dy = this.playerY - d.y;
      const dist = Math.hypot(dx, dy);

      if (dist < pickupRad || this.globalMagnetTimer > 0) {
        d.magnetized = true;
      }

      if (d.magnetized) {
        const pullSpeed = 560;
        d.x += (dx / Math.max(1, dist)) * pullSpeed * dt;
        d.y += (dy / Math.max(1, dist)) * pullSpeed * dt;
      } else {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= Math.pow(0.05, dt);
        d.vy *= Math.pow(0.05, dt);
      }

      if (dist < 22) {
        if (d.kind === 'xp') {
          sound.playXp();
          this.addXp(d.value);
        } else if (d.kind === 'gold') {
          this.gold += d.value;
          this.goldEarned += d.value;
          sound.playGold();
          if (this.relicSet.has('magnet_jade')) {
            this.hp = Math.min(this.maxHp, this.hp + 1);
          }
        } else if (d.kind === 'heal') {
          this.hp = Math.min(this.maxHp, this.hp + d.value);
          this.spawnFloatingText(this.playerX, this.playerY - 24, `+${d.value}`, '#52e585', 14);
          sound.playXp();
        }
        this.drops.splice(i, 1);
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) break;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 2 + Math.random() * 3.2,
        color,
        life: 0.2 + Math.random() * 0.22,
        maxLife: 0.42,
        drag: 0.9,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size: number): void {
    this.texts.push({ x, y, vy: -52, text, color, size, life: 0.65, maxLife: 0.65 });
  }

  private addShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateTexts(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y += t.vy * dt;
      t.vy *= 0.93;
      t.life -= dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  // ===================== RENDERER =====================

  private render(): void {
    const ctx = this.ctx;
    const viewW = this.canvas.clientWidth || window.innerWidth;
    const viewH = this.canvas.clientHeight || window.innerHeight;

    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
    }
    ctx.translate(viewW / 2 - this.camX + shakeX, viewH / 2 - this.camY + shakeY);

    this.renderArena(ctx);
    this.renderDrops(ctx);
    this.renderEnemies(ctx);
    this.renderEnemyProjectiles(ctx);
    this.renderPlayerAfterimages(ctx);
    this.renderPlayer(ctx);
    this.renderWeapons(ctx);
    this.renderPlayerBullets(ctx);
    this.renderEffects(ctx);
    this.renderParticles(ctx);
    this.renderTexts(ctx);

    ctx.restore();

    if (this.redFlash > 0) {
      const grad = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.25, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.7);
      grad.addColorStop(0, 'rgba(255, 35, 75, 0)');
      grad.addColorStop(1, `rgba(255, 35, 75, ${this.redFlash * 0.45})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (this.awakenedTimeLeft > 0) {
      const warnFlash = this.awakenedTimeLeft <= 2 ? 0.35 + Math.sin(performance.now() * 0.025) * 0.25 : 0.45;
      ctx.strokeStyle =
        this.awakenedTimeLeft <= 2 ? `rgba(255, 110, 50, ${warnFlash})` : `rgba(56, 248, 212, ${warnFlash})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, viewW - 6, viewH - 6);
    }

    this.renderVirtualJoystick(ctx, viewW, viewH);
  }

  private renderVirtualJoystick(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    if (this.joyTouchId !== null) {
      // Active glowing floating cyber joystick
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 248, 212, 0.55)';
      ctx.fillStyle = 'rgba(8, 16, 28, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.joyBaseX, this.joyBaseY, this.joyMaxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tether line
      ctx.strokeStyle = 'rgba(56, 248, 212, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.joyBaseX, this.joyBaseY);
      ctx.lineTo(this.joyKnobX, this.joyKnobY);
      ctx.stroke();

      // Inner glowing hex knob
      ctx.translate(this.joyKnobX, this.joyKnobY);
      ctx.fillStyle = 'rgba(56, 248, 212, 0.85)';
      ctx.shadowColor = '#38f8d4';
      ctx.shadowBlur = 14;
      this.tracePoly(ctx, 6, 20);
      ctx.fill();
      ctx.restore();
    } else if (this.isTouchDevice && this.running && !this.paused) {
      // Subtle standby hint ring at bottom-left on touch devices
      const hx = 92;
      const hy = viewH - 115;
      if (viewW > 200 && viewH > 200) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 248, 212, 0.24)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(hx, hy, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(56, 248, 212, 0.28)';
        ctx.beginPath();
        ctx.arc(hx, hy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private renderArena(ctx: CanvasRenderingContext2D): void {
    const grad = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 100, WORLD_W / 2, WORLD_H / 2, 960);
    grad.addColorStop(0, '#0f1826');
    grad.addColorStop(0.65, '#090e18');
    grad.addColorStop(1, '#05070c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    ctx.strokeStyle = 'rgba(56, 248, 212, 0.05)';
    ctx.lineWidth = 1;
    const step = 80;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
    }
    for (let y = 0; y <= WORLD_H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
    }
    ctx.stroke();

    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = this.awakenedTimeLeft > 0 ? 'rgba(255, 225, 105, 0.16)' : 'rgba(56, 248, 212, 0.1)';
    ctx.lineWidth = 1.5;
    for (const r of [140, 240, 360]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-380, 0);
    ctx.lineTo(380, 0);
    ctx.moveTo(0, -380);
    ctx.lineTo(0, 380);
    ctx.stroke();

    ctx.rotate(this.radarAngle);
    ctx.fillStyle = this.awakenedTimeLeft > 0 ? 'rgba(255, 225, 105, 0.05)' : 'rgba(56, 248, 212, 0.045)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 360, 0, 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const m of this.bgMotes) {
      ctx.fillStyle = `rgba(56, 248, 212, ${m.alpha})`;
      ctx.fillRect(m.x, m.y, m.r, m.r);
    }

    ctx.strokeStyle = 'rgba(255, 59, 127, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, WORLD_W - 40, WORLD_H - 40);
  }

  private renderDrops(ctx: CanvasRenderingContext2D): void {
    for (const d of this.drops) {
      if (d.kind === 'xp') {
        ctx.fillStyle = '#38f8d4';
        ctx.shadowColor = '#38f8d4';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - 6);
        ctx.lineTo(d.x + 5, d.y);
        ctx.lineTo(d.x, d.y + 6);
        ctx.lineTo(d.x - 5, d.y);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'gold') {
        ctx.fillStyle = '#ffe169';
        ctx.shadowColor = '#ffaa00';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = d.x + Math.cos(a) * 6;
          const py = d.y + Math.sin(a) * 6;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#52e585';
        ctx.shadowColor = '#52e585';
        ctx.shadowBlur = 10;
        ctx.fillRect(d.x - 6, d.y - 2, 12, 4);
        ctx.fillRect(d.x - 2, d.y - 6, 4, 12);
      }
      ctx.shadowBlur = 0;
    }
  }

  private renderEnemies(ctx: CanvasRenderingContext2D): void {
    for (const e of this.enemies) {
      if (e.kind === 'boss') {
        if (e.aiState === 'windup_ring') {
          const p = 1 - e.aiTimer / 0.85;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 43, 85, 0.88)';
          ctx.fillStyle = `rgba(255, 43, 85, ${0.08 + p * 0.16})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(e.telegraphX, e.telegraphY, e.telegraphRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(e.telegraphX, e.telegraphY, e.telegraphRadius * p, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffe169';
          ctx.stroke();
          ctx.restore();
        } else if (e.aiState === 'windup_dash') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 59, 127, 0.35)';
          ctx.lineWidth = 28;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + Math.cos(e.aimAngle) * 300, e.y + Math.sin(e.aimAngle) * 300);
          ctx.stroke();
          ctx.strokeStyle = '#ffe169';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([12, 8]);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(e.x, e.y);

      const fill = e.hitFlash > 0 ? '#ffffff' : e.color;
      const stroke = e.burnTimer > 0 ? '#ff5c38' : e.vulnTimer > 0 ? '#ffe169' : e.accent;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = e.kind === 'boss' ? 3.5 : e.kind === 'elite' ? 2.8 : 2;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = e.kind === 'boss' ? 24 : e.kind === 'elite' ? 15 : 8;

      ctx.save();
      ctx.rotate(e.rot);

      if (e.kind === 'slime') {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          const px = Math.cos(a) * e.radius * 1.15;
          const py = Math.sin(a) * e.radius * 1.15;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.kind === 'wolf') {
        ctx.beginPath();
        ctx.moveTo(e.radius * 1.35, 0);
        ctx.lineTo(-e.radius * 0.9, -e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.4, 0);
        ctx.lineTo(-e.radius * 0.9, e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.kind === 'golem') {
        this.tracePoly(ctx, 6, e.radius);
        ctx.fill();
        ctx.stroke();
        this.tracePoly(ctx, 6, e.radius * 0.55);
        ctx.stroke();
      } else if (e.kind === 'wraith') {
        const s = e.radius * 0.95;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'elite') {
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const r = k % 2 === 0 ? e.radius * 1.15 : e.radius * 0.62;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        this.tracePoly(ctx, 8, e.radius);
        ctx.fill();
        ctx.stroke();
        ctx.rotate(-e.rot * 2.2);
        this.tracePoly(ctx, 4, e.radius * 0.68);
        ctx.strokeStyle = '#ffe169';
        ctx.stroke();
        ctx.fillStyle = '#ff2b55';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (e.hp < e.maxHp && e.kind !== 'boss') {
        ctx.shadowBlur = 0;
        const bw = e.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(-bw / 2, -e.radius - 11, bw, 4);
        ctx.fillStyle = e.kind === 'elite' ? '#ffe169' : '#ff3b7f';
        ctx.fillRect(-bw / 2, -e.radius - 11, bw * Math.max(0, e.hp / e.maxHp), 4);
      }

      ctx.restore();
    }
  }

  private tracePoly(ctx: CanvasRenderingContext2D, sides: number, r: number): void {
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private renderEnemyProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.fillStyle = '#ff3864';
      ctx.shadowColor = '#ff2b55';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0f5';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderPlayerAfterimages(ctx: CanvasRenderingContext2D): void {
    for (const g of this.afterimages) {
      const a = g.life / g.maxLife;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.facing);
      ctx.globalAlpha = a * 0.45;
      ctx.strokeStyle = a > 0.5 ? '#38f8d4' : '#ffe169';
      ctx.lineWidth = 2;
      this.tracePoly(ctx, 6, 15);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(this.playerX, this.playerY);

    if (this.awakenedTimeLeft > 0) {
      const pulse = 1 + Math.sin(performance.now() * 0.02) * 0.12;
      ctx.strokeStyle = 'rgba(255, 225, 105, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ffe169';
      ctx.shadowBlur = 18;
      this.tracePoly(ctx, 6, 32 * pulse);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 248, 212, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const blink = this.invulnTimer > 0 && Math.floor(performance.now() / 65) % 2 === 0;
    ctx.globalAlpha = blink ? 0.5 : 1;
    ctx.rotate(this.playerFacing);

    ctx.shadowColor = this.awakenedTimeLeft > 0 ? '#ffe169' : '#38f8d4';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#0d1a26';
    ctx.strokeStyle = this.awakenedTimeLeft > 0 ? '#ffe169' : '#38f8d4';
    ctx.lineWidth = 2.5;
    this.tracePoly(ctx, 6, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e8fffb';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private renderWeapons(ctx: CanvasRenderingContext2D): void {
    const t = performance.now() * 0.004;
    for (const w of this.weapons) {
      const def = SWORD_DEFS[w.instance.typeId];
      const vis = getEnhanceVisualTier(w.instance.enhanceLevel);
      const scale = 0.95 + Math.min(0.65, vis.tier5 * 0.14) + (def.isMythic ? 0.22 : 0);

      ctx.save();
      ctx.translate(w.x, w.y);

      // +5 / +10 / +15 / +20 Quantum Leap Rotating Halo Aura!
      if (vis.tier5 > 0 || def.isMythic) {
        ctx.save();
        ctx.rotate(t * (def.isMythic ? 1.8 : 1.1));
        ctx.strokeStyle = def.isMythic ? def.color : vis.auraColor;
        ctx.shadowColor = def.isMythic ? def.glowColor : vis.auraColor;
        ctx.shadowBlur = 16;
        ctx.lineWidth = def.isMythic ? 2.2 : 1.6;
        const sides = def.isMythic ? 6 : vis.tier5 >= 3 ? 6 : vis.tier5 === 2 ? 4 : 3;
        this.tracePoly(ctx, sides, 14 + vis.tier5 * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(w.angle);
      ctx.scale(scale, scale);

      ctx.shadowColor = vis.tier5 >= 2 ? vis.auraColor : def.glowColor;
      ctx.shadowBlur = 12 + vis.tier5 * 5 + (def.isMythic ? 10 : 0);
      ctx.strokeStyle = def.color;
      ctx.fillStyle = '#101824';
      ctx.lineWidth = 1.9;

      switch (w.instance.typeId) {
        case 'azure':
          ctx.beginPath();
          ctx.moveTo(18, -3);
          ctx.lineTo(-4, -8);
          ctx.lineTo(0, -2);
          ctx.closePath();
          ctx.moveTo(18, 3);
          ctx.lineTo(-4, 8);
          ctx.lineTo(0, 2);
          ctx.closePath();
          ctx.fillStyle = def.secondaryColor;
          ctx.fill();
          ctx.stroke();
          break;
        case 'gilded':
          ctx.fillRect(-8, -4.5, 16, 9);
          ctx.strokeRect(-8, -4.5, 16, 9);
          ctx.fillStyle = def.color;
          ctx.fillRect(8, -2, 8, 4);
          break;
        case 'obsidian':
          ctx.fillRect(-10, -5, 14, 10);
          ctx.strokeRect(-10, -5, 14, 10);
          ctx.fillStyle = def.color;
          ctx.fillRect(4, -4, 18, 2.2);
          ctx.fillRect(4, 1.8, 18, 2.2);
          break;
        case 'crimson':
          ctx.beginPath();
          ctx.moveTo(15, 0);
          ctx.lineTo(-6, -8);
          ctx.lineTo(-9, 0);
          ctx.lineTo(-6, 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = def.color;
          ctx.beginPath();
          ctx.arc(4, 0, 3, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'violet':
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'shotgun':
          ctx.fillRect(-9, -6, 17, 12);
          ctx.strokeRect(-9, -6, 17, 12);
          ctx.fillStyle = def.color;
          ctx.fillRect(8, -5, 6, 4);
          ctx.fillRect(8, 1, 6, 4);
          break;
        case 'mythic_beam':
          // Mythic Omega-Beam Prism Cannon
          this.tracePoly(ctx, 6, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(5, -5, 14, 3);
          ctx.fillRect(5, 2, 14, 3);
          break;
        case 'mythic_rail':
          // Mythic Hyper-Rail Gatling Railgun
          ctx.fillRect(-11, -7, 16, 14);
          ctx.strokeRect(-11, -7, 16, 14);
          ctx.fillStyle = '#ffe169';
          ctx.fillRect(5, -6, 18, 2.5);
          ctx.fillRect(5, -1.2, 20, 2.5);
          ctx.fillRect(5, 3.5, 18, 2.5);
          break;
        case 'mythic_saw':
          // Mythic Inferno-Saw Hybrid Twin-Blade Cannon
          ctx.fillStyle = '#ff5c38';
          ctx.fillRect(-9, -6, 14, 12);
          ctx.strokeRect(-9, -6, 14, 12);
          ctx.fillStyle = '#00f5d4';
          ctx.beginPath();
          ctx.moveTo(21, -5);
          ctx.lineTo(2, -11);
          ctx.lineTo(5, -3);
          ctx.closePath();
          ctx.moveTo(21, 5);
          ctx.lineTo(2, 11);
          ctx.lineTo(5, 3);
          ctx.closePath();
          ctx.fill();
          break;
      }

      ctx.restore();
    }
  }

  private renderPlayerBullets(ctx: CanvasRenderingContext2D): void {
    for (const b of this.playerBullets) {
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.radius * 2.1, b.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.secondary;
      ctx.beginPath();
      ctx.ellipse(b.radius * 0.4, 0, b.radius * 1.1, b.radius * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderEffects(ctx: CanvasRenderingContext2D): void {
    for (const fx of this.effects) {
      const alpha = Math.max(0, fx.life / fx.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (fx.kind === 'arc') {
        const ang = fx.angle || 0;
        const span = fx.arcSpan || Math.PI * 0.7;
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 14 * alpha + 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * (1.05 - alpha * 0.12), ang - span / 2, ang + span / 2);
        ctx.stroke();

        ctx.strokeStyle = fx.secondary || '#fff';
        ctx.lineWidth = 4 * alpha + 1;
        ctx.stroke();
      } else if (fx.kind === 'ring') {
        const progress = 1 - alpha;
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 6 * alpha + 1.5;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * (0.35 + progress * 0.65), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'hexring') {
        const progress = 1 - alpha;
        ctx.translate(fx.x, fx.y);
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 6 * alpha + 1.5;
        this.tracePoly(ctx, 6, fx.radius * (0.3 + progress * 0.7));
        ctx.stroke();
      } else if (fx.kind === 'beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const w = (fx.width || 12) * (0.55 + alpha * 0.6);
        ctx.lineCap = 'round';
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 22;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.x2, fx.y2);
        ctx.stroke();

        ctx.strokeStyle = fx.secondary || '#fff';
        ctx.lineWidth = w * 0.36;
        ctx.stroke();
      } else if (fx.kind === 'railbeam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const w = (fx.width || 22) * (0.45 + alpha * 0.75);
        ctx.lineCap = 'round';
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 28;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.x2, fx.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = w * 0.42;
        ctx.stroke();

        const ang = Math.atan2(fx.y2 - fx.y, fx.x2 - fx.x);
        for (let k = 1; k <= 4; k++) {
          const dist = k * 130;
          const rx = fx.x + Math.cos(ang) * dist;
          const ry = fx.y + Math.sin(ang) * dist;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ang);
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 2.5 * alpha;
          ctx.beginPath();
          ctx.ellipse(0, 0, 5, 18 + (1 - alpha) * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (fx.kind === 'lightning' && fx.points && fx.points.length > 1) {
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 5 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(fx.points[0].x, fx.points[0].y);
        for (let i = 1; i < fx.points.length; i++) {
          const prev = fx.points[i - 1];
          const cur = fx.points[i];
          const midX = (prev.x + cur.x) / 2 + (Math.random() - 0.5) * 26;
          const midY = (prev.y + cur.y) / 2 + (Math.random() - 0.5) * 26;
          ctx.lineTo(midX, midY);
          ctx.lineTo(cur.x, cur.y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * alpha;
        ctx.stroke();
      } else if (fx.kind === 'skybolt') {
        ctx.strokeStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 26;
        ctx.lineWidth = 22 * alpha + 3;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y - 380);
        ctx.lineTo(fx.x, fx.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7 * alpha;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * (1.1 - alpha * 0.4), 0, Math.PI * 2);
        ctx.lineWidth = 4 * alpha;
        ctx.stroke();
      } else if (fx.kind === 'phantom') {
        const ang = Math.atan2(fx.vy || 0, fx.vx || 1);
        ctx.translate(fx.x, fx.y);
        ctx.rotate(ang);
        ctx.fillStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -5);
        ctx.lineTo(-10, 5);
        ctx.closePath();
        ctx.fill();
      } else if (fx.kind === 'goldblade' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const p = 1 - alpha;
        const cx = fx.x + (fx.x2 - fx.x) * p;
        const cy = fx.y + (fx.y2 - fx.y) * p;
        ctx.translate(cx, cy);
        ctx.fillStyle = '#ffe169';
        ctx.shadowColor = '#ffcc00';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.lineTo(-5, -14);
        ctx.lineTo(5, -14);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderTexts(ctx: CanvasRenderingContext2D): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.font = `800 ${t.size}px "JetBrains Mono", "Consolas", "Microsoft YaHei", monospace`;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
