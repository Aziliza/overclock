import { MetaSave, TalentDef } from './types';

const STORAGE_KEY = 'cyber_overclock_meta_v3';

export const TALENT_DEFS: TalentDef[] = [
  {
    id: 'atk',
    name: '武器基频强化',
    desc: '跨局永久提升所有枪械/镭射/近战基础输出',
    maxLevel: 8,
    baseCost: 18,
    costStep: 14,
    perLevelText: (lvl) => `+${lvl * 6}% 基础伤害`,
  },
  {
    id: 'forgeLuck',
    name: '黑市稳压固件',
    desc: '跨局永久提高武器注入强化成功率',
    maxLevel: 6,
    baseCost: 22,
    costStep: 18,
    perLevelText: (lvl) => `+${lvl * 2.5}% 注入成功率`,
  },
  {
    id: 'startGold',
    name: '中间人预付款',
    desc: '每局开局自带额外 €$ 欧元',
    maxLevel: 6,
    baseCost: 16,
    costStep: 14,
    perLevelText: (lvl) => `开局 +${lvl * 10} €$`,
  },
  {
    id: 'maxHp',
    name: '重型皮下装甲',
    desc: '跨局永久提升初始最大护盾值',
    maxLevel: 8,
    baseCost: 14,
    costStep: 12,
    perLevelText: (lvl) => `+${lvl * 15} 护盾`,
  },
  {
    id: 'crit',
    name: '歧路司暴击算法',
    desc: '跨局永久提升全武器暴击率',
    maxLevel: 6,
    baseCost: 20,
    costStep: 16,
    perLevelText: (lvl) => `+${lvl * 3}% 暴击率`,
  },
  {
    id: 'speed',
    name: '义体推进伺服',
    desc: '跨局永久提升移速与磁力拾取范围',
    maxLevel: 5,
    baseCost: 16,
    costStep: 14,
    perLevelText: (lvl) => `+${lvl * 5}% 移速 / +${lvl * 8}% 拾取`,
  },
];

export function getTalentCost(def: TalentDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export function createDefaultMeta(): MetaSave {
  return {
    soulFire: 35,
    bestWave: 0,
    bestWavePct: 0,
    bestEndlessWave: 0,
    bestEnhanceLevel: 0,
    totalRuns: 0,
    victories: 0,
    talents: {
      atk: 0,
      forgeLuck: 0,
      startGold: 0,
      maxHp: 0,
      speed: 0,
      crit: 0,
    },
  };
}

export function loadMeta(): MetaSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultMeta();
    const parsed = JSON.parse(raw) as Partial<MetaSave>;
    const def = createDefaultMeta();
    return {
      soulFire: typeof parsed.soulFire === 'number' ? parsed.soulFire : def.soulFire,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 0,
      bestWavePct: typeof parsed.bestWavePct === 'number' ? parsed.bestWavePct : 0,
      bestEndlessWave: typeof parsed.bestEndlessWave === 'number' ? parsed.bestEndlessWave : 0,
      bestEnhanceLevel: typeof parsed.bestEnhanceLevel === 'number' ? parsed.bestEnhanceLevel : 0,
      totalRuns: typeof parsed.totalRuns === 'number' ? parsed.totalRuns : 0,
      victories: typeof parsed.victories === 'number' ? parsed.victories : 0,
      talents: {
        ...def.talents,
        ...(parsed.talents || {}),
      },
    };
  } catch {
    return createDefaultMeta();
  }
}

export function saveMeta(meta: MetaSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}
