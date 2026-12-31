export type BaseWeaponId = 'azure' | 'gilded' | 'obsidian' | 'crimson' | 'violet' | 'shotgun';
export type MythicWeaponId = 'mythic_beam' | 'mythic_rail' | 'mythic_saw';
export type SwordTypeId = BaseWeaponId | MythicWeaponId;

export type TagId = 'slash' | 'flame' | 'thunder' | 'crack' | 'greed';

export type ForgeOutcome = 'upgrade' | 'maintain' | 'downgrade' | 'destroy';

export type CatalystId = 'no_break' | 'guaranteed' | 'no_drop' | 'double_up' | 'luck_boost';

export type SpStatId = 'dmg' | 'spd' | 'crit' | 'hp' | 'move' | 'luck';

export type GameMode = 'standard' | 'endless';

export interface SwordDef {
  id: SwordTypeId;
  name: string;
  title: string;
  categoryLabel: string;
  isMythic: boolean;
  tag: TagId;
  color: string;
  glowColor: string;
  secondaryColor: string;
  baseDamage: number;
  baseCooldown: number;
  baseCritChance: number;
  baseCritMult: number;
  baseRange: number;
  styleSummary: string;
  perk0: string;
  perk10: string;
  perk20: string;
  shopPrice: number;
}

export interface SwordInstance {
  uid: string;
  typeId: SwordTypeId;
  enhanceLevel: number;
}

export interface FusionRecipe {
  id: string;
  inputs: [BaseWeaponId, BaseWeaponId];
  output: MythicWeaponId;
  minLevel: number;
  desc: string;
}

export interface CatalystDef {
  id: CatalystId;
  name: string;
  icon: string;
  color: string;
  price: number;
  shortDesc: string;
  detail: string;
}

export interface RelicDef {
  id: string;
  name: string;
  tag: TagId;
  rarity: 'common' | 'rare' | 'mythic';
  price: number;
  shortEffect: string;
  detail: string;
  synergyHint?: string;
}

export interface RunStatMods {
  damagePct: number;
  attackSpeedPct: number;
  critChance: number;
  critDamage: number;
  maxHpBonus: number;
  moveSpeedPct: number;
  pickupRadiusPct: number;
  swordSizePct: number;
  goldGainPct: number;
  forgeLuckBonus: number;
  enhanceSuccessCount: number;
  destroyCount: number;
  spAllocated: Record<SpStatId, number>;
}

export interface TalentDef {
  id: TalentId;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelText: (lvl: number) => string;
}

export type TalentId = 'atk' | 'forgeLuck' | 'startGold' | 'maxHp' | 'speed' | 'crit';

export interface MetaSave {
  soulFire: number; // RAM
  bestWave: number;
  bestWavePct: number;
  bestEndlessWave: number;
  bestEnhanceLevel: number;
  totalRuns: number;
  victories: number;
  talents: Record<TalentId, number>;
}

export type GamePhase = 'title' | 'combat' | 'shop' | 'gameover' | 'victory';

export interface CombatHudSnapshot {
  mode: GameMode;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  unspentSp: number;
  gold: number;
  wave: number;
  totalWaves: number;
  waveTimeLeft: number;
  waveDuration: number;
  kills: number;
  swordIntent: number;
  awakenedTimeLeft: number;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  fps: number;
}

export interface RunSummary {
  mode: GameMode;
  victory: boolean;
  waveReached: number;
  waveProgressPct: number;
  overallPct: number;
  prevBestPct: number;
  kills: number;
  goldEarned: number;
  soulFireEarned: number;
  maxEnhanceReached: number;
  swords: SwordInstance[];
  relicIds: string[];
}

export interface ShopOffer {
  id: string;
  kind: 'sword' | 'catalyst' | 'relic';
  swordType?: BaseWeaponId;
  catalystId?: CatalystId;
  relicId?: string;
  price: number;
  sold: boolean;
}
