import {
  BaseWeaponId,
  CatalystDef,
  CatalystId,
  ForgeOutcome,
  FusionRecipe,
  MythicWeaponId,
  SpStatId,
  SwordDef,
  SwordInstance,
  SwordTypeId,
  TagId,
} from './types';

export const MAX_WEAPONS = 3;

export const TAG_META: Record<
  TagId,
  { name: string; code: string; color: string; bg: string; desc: string }
> = {
  slash: { name: '刃', code: 'MELEE', color: '#38f8d4', bg: 'rgba(56, 248, 212, 0.14)', desc: '近战高频刀光、暴击连斩' },
  flame: { name: '光', code: 'LASER', color: '#ff3b7f', bg: 'rgba(255, 59, 127, 0.15)', desc: '高能镭射、热能灼烧、龙息霰弹' },
  thunder: { name: '电', code: 'ARC', color: '#c47bff', bg: 'rgba(196, 123, 255, 0.15)', desc: '黑墙电弧链、轨道离子打击' },
  crack: { name: '狙', code: 'RAIL', color: '#ff9d2e', bg: 'rgba(255, 157, 46, 0.15)', desc: '穿透磁轨狙、单发核爆暴伤' },
  greed: { name: '弹', code: 'SMART', color: '#ffe169', bg: 'rgba(255, 225, 105, 0.16)', desc: '极速智能连射、爆 €$ 欧元' },
};

export interface EnhanceTierVisual {
  tier5: number;
  label: string;
  badgeColor: string;
  auraColor: string;
  sizeBonus: number;
}

export function getEnhanceVisualTier(level: number): EnhanceTierVisual {
  const tier5 = Math.floor(level / 5);
  if (tier5 <= 0) {
    return { tier5: 0, label: '标准型', badgeColor: '#b8c4cc', auraColor: '', sizeBonus: 0 };
  }
  if (tier5 === 1) {
    return { tier5: 1, label: '★+5 超导质变', badgeColor: '#38f8d4', auraColor: '#38f8d4', sizeBonus: 0.22 };
  }
  if (tier5 === 2) {
    return { tier5: 2, label: '★★+10 机制觉醒', badgeColor: '#c47bff', auraColor: '#c47bff', sizeBonus: 0.4 };
  }
  if (tier5 === 3) {
    return { tier5: 3, label: '★★★+15 传说过载', badgeColor: '#ffe169', auraColor: '#ffe169', sizeBonus: 0.58 };
  }
  return { tier5, label: `✦+${tier5 * 5} 奇点超新星`, badgeColor: '#ff3b7f', auraColor: '#ff3b7f', sizeBonus: 0.78 };
}

// Rebalanced curve: crisp +5 quantum leaps (×1.38 per 5 levels) without early runaway inflation!
// +0=1.00x, +4=1.36x, +5=2.00x, +10=3.62x, +15=6.18x, +20=10.2x
export function getEnhanceDamageMultiplier(level: number): number {
  const tier5 = Math.floor(level / 5);
  const linear = 1 + level * 0.09;
  const leap = Math.pow(1.38, tier5);
  return linear * leap;
}

export function getEnhanceSpeedBonus(level: number): number {
  const tier5 = Math.floor(level / 5);
  return level * 0.01 + tier5 * 0.08;
}

// Linear price inflation by Wave + Shop Rerolls!
export function getShopPriceMultiplier(waveCleared: number, rerollCount: number): number {
  return Number((1 + Math.max(0, waveCleared - 1) * 0.28 + rerollCount * 0.16).toFixed(2));
}

export function getRerollPrice(waveCleared: number, rerollCount: number): number {
  return 6 + waveCleared * 3 + rerollCount * 5;
}

// Linear + Exponential enemy HP scaling curve!
// Wave 1=1.0x, Wave 2=1.8x, Wave 3=2.9x, Wave 4=4.5x, Wave 5=6.6x, Wave 10=35x, Wave 15=145x
export function getEnemyHpMultiplier(wave: number): number {
  const w = Math.max(1, wave);
  return (1 + (w - 1) * 0.45) * Math.pow(1.24, w - 1);
}

export const SWORD_DEFS: Record<SwordTypeId, SwordDef> = {
  // ==================== 6 BASE CYBERPUNK WEAPONS (Tamed Base Numbers) ====================
  azure: {
    id: 'azure',
    name: '螳螂热能刃',
    title: 'MANTIS-01',
    categoryLabel: '近战高频',
    isMythic: false,
    tag: 'slash',
    color: '#38f8d4',
    glowColor: '#00ffd5',
    secondaryColor: '#c2fff5',
    baseDamage: 16,
    baseCooldown: 0.46,
    baseCritChance: 0.22,
    baseCritMult: 1.95,
    baseRange: 175,
    styleSummary: '近战高速霓虹弧斩，暴击最高，贴身绞肉极爽。',
    perk0: '高频 125° 热能刀光近战横扫',
    perk10: '【+10 机制质变】双连交叉斩击 + 挥出穿透中程真空刀波',
    perk20: '【+20 终极机制】暴击分裂 3 道追踪霓虹飞刃风暴',
    shopPrice: 22,
  },
  gilded: {
    id: 'gilded',
    name: '智能冲锋枪',
    title: 'SMG-02',
    categoryLabel: '极速连射',
    isMythic: false,
    tag: 'greed',
    color: '#ffe169',
    glowColor: '#ffcc00',
    secondaryColor: '#fff7c2',
    baseDamage: 7.5,
    baseCooldown: 0.22,
    baseCritChance: 0.14,
    baseCritMult: 1.8,
    baseRange: 365,
    styleSummary: '0.22s 极速智能微追踪曳光弹，击杀概率爆 €$ 欧元！',
    perk0: '极速智能追踪单发弹道，击杀 24% 额外爆 €$',
    perk10: '【+10 机制质变】双管齐射 + 子弹穿透 1 敌 + 暴击概率爆 €$',
    perk20: '【+20 终极机制】四连发追踪弹幕 + 定期全屏黄金空袭吸金',
    shopPrice: 24,
  },
  obsidian: {
    id: 'obsidian',
    name: '电磁磁轨狙',
    title: 'RAIL-03',
    categoryLabel: '穿透狙击',
    isMythic: false,
    tag: 'crack',
    color: '#ff9d2e',
    glowColor: '#ff7b00',
    secondaryColor: '#fff0d6',
    baseDamage: 48,
    baseCooldown: 1.62,
    baseCritChance: 0.22,
    baseCritMult: 2.35,
    baseRange: 620,
    styleSummary: '超远全屏直线无限穿透磁轨狙，单发核爆自带顿帧震屏！',
    perk0: '超远直线无限穿透磁轨光束，自带超高暴伤',
    perk10: '【+10 机制质变】首目标触发六角核爆冲击波 + 施加护甲崩解(+35%易伤)',
    perk20: '【+20 终极机制】双联平行磁轨炮齐射 + 全路径连环爆破',
    shopPrice: 26,
  },
  crimson: {
    id: 'crimson',
    name: '高能镭射炮',
    title: 'LASER-04',
    categoryLabel: '穿透激光',
    isMythic: false,
    tag: 'flame',
    color: '#ff3b7f',
    glowColor: '#ff1f6b',
    secondaryColor: '#ffd4e5',
    baseDamage: 20,
    baseCooldown: 0.9,
    baseCritChance: 0.14,
    baseCritMult: 1.85,
    baseRange: 420,
    styleSummary: '发射高能聚焦穿透镭射激光，烤穿整排敌军并持续灼烧。',
    perk0: '单束高能穿透镭射光束，附加 3 秒热熔灼烧',
    perk10: '【+10 机制质变】三叉扇形高能镭射 + 灼烧目标死亡触发热核链爆',
    perk20: '【+20 终极机制】五叉超宽镭射 + 释放 360° 恒星热浪环',
    shopPrice: 24,
  },
  violet: {
    id: 'violet',
    name: '黑墙电弧枪',
    title: 'ARC-05',
    categoryLabel: '高压电链',
    isMythic: false,
    tag: 'thunder',
    color: '#c47bff',
    glowColor: '#a23bff',
    secondaryColor: '#efe0ff',
    baseDamage: 16,
    baseCooldown: 0.78,
    baseCritChance: 0.14,
    baseCritMult: 1.85,
    baseRange: 360,
    styleSummary: '黑墙高压锯齿闪电链，敌群间疯狂弹射并附带电磁减速。',
    perk0: '高压电弧弹射 3 个目标并麻痹减速',
    perk10: '【+10 机制质变】电弧暴涨至 7 目标且无衰减 + 链尾小爆',
    perk20: '【+20 终极机制】10 目标全屏电链 + 末段召唤轨道离子光柱轰击',
    shopPrice: 24,
  },
  shotgun: {
    id: 'shotgun',
    name: '热能霰弹炮',
    title: 'SHOT-06',
    categoryLabel: '近中爆射',
    isMythic: false,
    tag: 'flame',
    color: '#ff5c38',
    glowColor: '#ff3d14',
    secondaryColor: '#ffe0a3',
    baseDamage: 11,
    baseCooldown: 1.08,
    baseCritChance: 0.14,
    baseCritMult: 1.9,
    baseRange: 270,
    styleSummary: '扇形爆射高热钨钢弹丸，贴脸满吃伤害爆炸并强力击退。',
    perk0: '单发轰出 5 颗高热霰弹，附带强击退与灼烧',
    perk10: '【+10 机制质变】9 颗穿透热弹 + 命中 45% 引发范围热爆',
    perk20: '【+20 终极机制】14 颗高爆龙息弹幕，颗颗落地炸裂火浪',
    shopPrice: 23,
  },

  // ==================== 3 MYTHIC FUSION SUPER-WEAPONS (×3.0 BASE, RESET TO +0!) ====================
  mythic_beam: {
    id: 'mythic_beam',
    name: '黑墙湮灭炮',
    title: 'OMEGA-BEAM // 神话融合',
    categoryLabel: '神话·粒子电浆',
    isMythic: true,
    tag: 'thunder',
    color: '#f056ff',
    glowColor: '#ff2bd6',
    secondaryColor: '#ffffff',
    baseDamage: 60,
    baseCooldown: 0.74,
    baseCritChance: 0.22,
    baseCritMult: 2.15,
    baseRange: 540,
    styleSummary: '【高能镭射 + 黑墙电弧】融合超武！发射三叉穿透紫红粒子激光并沿途炸出全屏高压闪电链！',
    perk0: '基础×3.0：三叉紫红穿透激光 + 沿途自动弹射 6 链黑墙闪电',
    perk10: '【神话 +10 质变】五叉超宽湮灭炮 + 每次射击召唤 2 道轨道离子天雷柱',
    perk20: '【神话 +20 终极】全屏 360° 黑墙粒子扫射 + 连锁电浆核爆',
    shopPrice: 999,
  },
  mythic_rail: {
    id: 'mythic_rail',
    name: '轨道加特林狙',
    title: 'HYPER-RAIL // 神话融合',
    categoryLabel: '神话·穿甲风暴',
    isMythic: true,
    tag: 'crack',
    color: '#ffcb2b',
    glowColor: '#ff9500',
    secondaryColor: '#fff9db',
    baseDamage: 24,
    baseCooldown: 0.19,
    baseCritChance: 0.24,
    baseCritMult: 2.35,
    baseRange: 560,
    styleSummary: '【智能冲锋枪 + 电磁磁轨狙】融合超武！极速双连追踪穿甲弹，每 5 发免费轰出全屏磁轨核爆狙！',
    perk0: '基础×3.0：0.19s 双连追踪穿甲弹 + 每 5 发穿插全屏磁轨穿透炮',
    perk10: '【神话 +10 质变】三连发穿甲弹 + 每 3 发穿插双联磁轨核爆 + 护甲崩解',
    perk20: '【神话 +20 终极】五连弹幕风暴 + 全屏黄金磁轨天雨',
    shopPrice: 999,
  },
  mythic_saw: {
    id: 'mythic_saw',
    name: '烈焰锯刃重炮',
    title: 'INFERNO-SAW // 神话融合',
    categoryLabel: '神话·近战粉碎',
    isMythic: true,
    tag: 'slash',
    color: '#00f5d4',
    glowColor: '#ff5c38',
    secondaryColor: '#ffe6a3',
    baseDamage: 50,
    baseCooldown: 0.46,
    baseCritChance: 0.26,
    baseCritMult: 2.25,
    baseRange: 270,
    styleSummary: '【螳螂热能刃 + 热能霰弹炮】融合超武！超大范围青红交叉狂斩，同时爆射 7 颗高爆龙息弹！',
    perk0: '基础×3.0：超大范围 180° 热能双斩 + 同步轰出 7 颗高爆穿透霰弹',
    perk10: '【神话 +10 质变】360° 全向锯刃火环 + 11 颗爆裂龙息弹 + 暴击分裂飞刃',
    perk20: '【神话 +20 终极】无限旋风锯刃风暴 + 全屏爆燃火海',
    shopPrice: 999,
  },
};

export const BASE_WEAPON_LIST: SwordDef[] = [
  SWORD_DEFS.azure,
  SWORD_DEFS.gilded,
  SWORD_DEFS.obsidian,
  SWORD_DEFS.crimson,
  SWORD_DEFS.violet,
  SWORD_DEFS.shotgun,
];

export const STARTER_SWORD_IDS: BaseWeaponId[] = ['azure', 'gilded', 'obsidian', 'crimson'];

export const FUSION_RECIPES: FusionRecipe[] = [
  {
    id: 'fuse_beam',
    inputs: ['crimson', 'violet'],
    output: 'mythic_beam',
    minLevel: 10,
    desc: '高能镭射炮(+10) + 黑墙电弧枪(+10) → 【黑墙湮灭炮 +0】',
  },
  {
    id: 'fuse_rail',
    inputs: ['gilded', 'obsidian'],
    output: 'mythic_rail',
    minLevel: 10,
    desc: '智能冲锋枪(+10) + 电磁磁轨狙(+10) → 【轨道加特林狙 +0】',
  },
  {
    id: 'fuse_saw',
    inputs: ['azure', 'shotgun'],
    output: 'mythic_saw',
    minLevel: 10,
    desc: '螳螂热能刃(+10) + 热能霰弹炮(+10) → 【烈焰锯刃重炮 +0】',
  },
];

export function getFusionPartner(typeId: SwordTypeId): { partnerId: BaseWeaponId; outputId: MythicWeaponId } | null {
  for (const r of FUSION_RECIPES) {
    if (r.inputs[0] === typeId) return { partnerId: r.inputs[1], outputId: r.output };
    if (r.inputs[1] === typeId) return { partnerId: r.inputs[0], outputId: r.output };
  }
  return null;
}

export function findReadyFusions(
  swords: SwordInstance[]
): { recipe: FusionRecipe; uidA: string; uidB: string }[] {
  const ready: { recipe: FusionRecipe; uidA: string; uidB: string }[] = [];
  for (const r of FUSION_RECIPES) {
    const a = swords.find((s) => s.typeId === r.inputs[0] && s.enhanceLevel >= r.minLevel);
    const b = swords.find((s) => s.typeId === r.inputs[1] && s.enhanceLevel >= r.minLevel);
    if (a && b) {
      ready.push({ recipe: r, uidA: a.uid, uidB: b.uid });
    }
  }
  return ready;
}

export const CATALYST_DEFS: Record<CatalystId, CatalystDef> = {
  no_break: {
    id: 'no_break',
    name: '防爆护盾卡',
    icon: '🛡️',
    color: '#38f8d4',
    price: 16,
    shortDesc: '本次不会损坏',
    detail: '一次性消耗：若本次注入触发「损坏」，自动转化为「维持」，保住武器！',
  },
  no_drop: {
    id: 'no_drop',
    name: '稳压锚定卡',
    icon: '⚓',
    color: '#6ce5ff',
    price: 20,
    shortDesc: '不降级且不损坏',
    detail: '一次性消耗：屏蔽「降级」与「损坏」，失败最多维持原级！',
  },
  guaranteed: {
    id: 'guaranteed',
    name: '100% 必成芯片',
    icon: '⭐',
    color: '#ffe169',
    price: 34,
    shortDesc: '本次不会失败',
    detail: '一次性消耗：强制 100% 升级！冲 +10 / +15 / +20 临门一脚神器！',
  },
  double_up: {
    id: 'double_up',
    name: '双倍跃迁核心',
    icon: '🚀',
    color: '#c47bff',
    price: 22,
    shortDesc: '成功直接 +2 级',
    detail: '一次性消耗：若本次注入成功直接 +2 级！可与必成/防爆叠加！',
  },
  luck_boost: {
    id: 'luck_boost',
    name: '超频幸运剂',
    icon: '🍀',
    color: '#52e585',
    price: 13,
    shortDesc: '成功率 +25%',
    detail: '一次性消耗：本次成功率 +25%，并大幅压缩降级与损坏风险。',
  },
};

export const CATALYST_LIST: CatalystDef[] = [
  CATALYST_DEFS.no_break,
  CATALYST_DEFS.no_drop,
  CATALYST_DEFS.guaranteed,
  CATALYST_DEFS.double_up,
  CATALYST_DEFS.luck_boost,
];

export const SP_STAT_DEFS: {
  id: SpStatId;
  name: string;
  icon: string;
  color: string;
  perPoint: string;
}[] = [
  { id: 'dmg', name: '火力增幅', icon: '▲', color: '#ff5c38', perPoint: '+10% 伤害' },
  { id: 'spd', name: '射速超频', icon: '⚡', color: '#38f8d4', perPoint: '+9% 射速' },
  { id: 'crit', name: '暴击火控', icon: '◎', color: '#ffe169', perPoint: '+5% 暴率 / +14% 暴伤' },
  { id: 'hp', name: '装甲护盾', icon: '✚', color: '#52e585', perPoint: '+20 护盾上限并回血' },
  { id: 'move', name: '推进磁吸', icon: '»', color: '#6ce5ff', perPoint: '+8% 移速 / +20% 拾取' },
  { id: 'luck', name: '黑市手气', icon: '🍀', color: '#c47bff', perPoint: '+2% 注入成功率' },
];

export interface EnhanceOdds {
  cost: number;
  upgrade: number;
  maintain: number;
  downgrade: number;
  destroy: number;
  gainLevels: number;
}

export function getEnhanceOdds(
  level: number,
  luckBonus: number,
  armed: Set<CatalystId>,
  waveCleared = 1
): EnhanceOdds {
  // Linear cost growth with level + gentle wave inflation
  const baseCost = 5 + level * 2.2 + Math.floor(level / 5) * 4;
  const waveFactor = 1 + Math.max(0, waveCleared - 1) * 0.12;
  const cost = Math.round(baseCost * waveFactor);
  const gainLevels = armed.has('double_up') ? 2 : 1;

  if (armed.has('guaranteed')) {
    return { cost, upgrade: 1, maintain: 0, downgrade: 0, destroy: 0, gainLevels };
  }

  let up = 0.95;
  let down = 0;
  let destroy = 0;

  if (level <= 4) {
    up = 0.94 - level * 0.06; // 94, 88, 82, 76, 70
    down = 0;
    destroy = 0;
  } else if (level === 5) {
    up = 0.64;
    down = 0.16;
    destroy = 0;
  } else if (level === 6) {
    up = 0.58;
    down = 0.2;
    destroy = 0;
  } else if (level <= 9) {
    const k = level - 7;
    up = 0.52 - k * 0.04; // 52, 48, 44
    down = 0.2 + k * 0.02; // 20, 22, 24
    destroy = 0.1 + k * 0.04; // 10, 14, 18
  } else if (level <= 14) {
    const k = level - 10;
    up = 0.4 - k * 0.03; // 40..28
    down = 0.24 + k * 0.015;
    destroy = 0.22 + k * 0.025;
  } else {
    const k = Math.min(8, level - 15);
    up = Math.max(0.16, 0.25 - k * 0.012);
    down = 0.28;
    destroy = Math.min(0.45, 0.36 + k * 0.015);
  }

  let maint = Math.max(0.06, 1 - up - down - destroy);

  const totalLuck = luckBonus + (armed.has('luck_boost') ? 0.25 : 0);
  if (totalLuck > 0) {
    const maxGain = 0.98 - up;
    const addUp = Math.min(maxGain, totalLuck);
    up += addUp;
    let rem = addUp;
    const cutDest = Math.min(destroy * 0.65, rem * 0.45);
    destroy -= cutDest;
    rem -= cutDest;
    const cutDown = Math.min(down * 0.65, rem * 0.5);
    down -= cutDown;
    rem -= cutDown;
    maint = Math.max(0, 1 - up - down - destroy);
  }

  if (armed.has('no_drop')) {
    maint += down + destroy;
    down = 0;
    destroy = 0;
  } else if (armed.has('no_break')) {
    maint += destroy;
    destroy = 0;
  }

  const sum = up + maint + down + destroy;
  return {
    cost,
    upgrade: up / sum,
    maintain: maint / sum,
    downgrade: down / sum,
    destroy: destroy / sum,
    gainLevels,
  };
}

export function rollEnhanceOutcome(odds: EnhanceOdds): ForgeOutcome {
  const r = Math.random();
  if (r < odds.upgrade) return 'upgrade';
  if (r < odds.upgrade + odds.maintain) return 'maintain';
  if (r < odds.upgrade + odds.maintain + odds.downgrade) return 'downgrade';
  return 'destroy';
}

export function getScrapRefund(sw: SwordInstance, hasRebirthRelic: boolean): number {
  const base = Math.round(8 + sw.enhanceLevel * 3.8 + (SWORD_DEFS[sw.typeId].isMythic ? 28 : 0));
  return hasRebirthRelic ? base * 2 : base;
}

let uidCounter = 1;
export function createSword(typeId: SwordTypeId, enhanceLevel = 0): SwordInstance {
  return {
    uid: `wpn_${Date.now().toString(36)}_${uidCounter++}`,
    typeId,
    enhanceLevel,
  };
}
