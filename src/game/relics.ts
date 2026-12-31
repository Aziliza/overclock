import { RelicDef, SwordInstance, TagId } from './types';
import { SWORD_DEFS } from './swords';

export const RELIC_DEFS: RelicDef[] = [
  // === 刃 (MELEE) ===
  {
    id: 'whetstone_jade',
    name: '克伦齐科夫反射器',
    tag: 'slash',
    rarity: 'common',
    price: 20,
    shortEffect: '全体射速/攻速 +18%',
    detail: '神经反应加速，【刃】系武器额外 +12% 攻速。',
    synergyHint: '每装备 1 把【刃】武器，全队暴伤 +12%',
  },
  {
    id: 'ten_thousand_swords',
    name: '三核共振阵列',
    tag: 'slash',
    rarity: 'mythic',
    price: 36,
    shortEffect: '每装备 1 把武器，总伤害 ×1.16（满 3 槽 ×1.56）',
    detail: '3 武器槽满载直接激活独立大乘区！',
    synergyHint: '核心乘区芯片：塞满 3 槽直接质变',
  },
  {
    id: 'phantom_talisman',
    name: '斯安威斯坦散热器',
    tag: 'slash',
    rarity: 'rare',
    price: 26,
    shortEffect: '暴击率 +15%，暴击充能斯安威斯坦 +2.5%',
    detail: '极速拉满「SANDEVISTAN 时停超频」爆发条。',
  },

  // === 光 (LASER / HEAT) ===
  {
    id: 'crimson_furnace_core',
    name: '超频锻造核心',
    tag: 'flame',
    rarity: 'rare',
    price: 28,
    shortEffect: '本局每成功注入升级 1 次，全队伤害 +4%（无上限）',
    detail: '强化狂人神器！疯狂注入冲 +10 / +20 直接把伤害叠上天！',
  },
  {
    id: 'oil_gourd',
    name: '军用聚焦透镜',
    tag: 'flame',
    rarity: 'common',
    price: 20,
    shortEffect: '灼烧伤害 ×1.8，光束与范围 +22%',
    detail: '大幅增幅热熔灼烧与激光/霰弹覆盖面积。',
  },
  {
    id: 'phoenix_feather',
    name: '军用白磷弹头',
    tag: 'flame',
    rarity: 'mythic',
    price: 34,
    shortEffect: '全武器命中附带灼烧；斯安威斯坦 +3 秒',
    detail: '让所有武器附带灼烧并激活电浆联动！',
  },

  // === 电 (ARC) ===
  {
    id: 'thunder_fire_array',
    name: '电浆过载矩阵',
    tag: 'thunder',
    rarity: 'mythic',
    price: 34,
    shortEffect: '【电】命中灼烧目标触发 ×2.2 电浆爆！',
    detail: '跨属性核爆乘区！与【黑墙湮灭炮】或双修阵容毁天灭地。',
  },
  {
    id: 'storm_bell',
    name: '黑墙超导电容',
    tag: 'thunder',
    rarity: 'common',
    price: 22,
    shortEffect: '【电】系链数 +2，移速 +12%',
    detail: '黑墙电弧与湮灭炮清屏效率飙升。',
  },
  {
    id: 'sky_seal',
    name: '天基离子炮信标',
    tag: 'thunder',
    rarity: 'rare',
    price: 28,
    shortEffect: '每击杀 10 敌召唤 1 道追踪轨道离子炮',
    detail: '从低轨道轰落 200% 综合伤害的高能离子柱。',
  },

  // === 狙 (RAIL / FORGE) ===
  {
    id: 'ash_rebirth_seal',
    name: '破而后立重写芯片',
    tag: 'crack',
    rarity: 'mythic',
    price: 30,
    shortEffect: '本局每损坏 1 把武器，全队伤害永久 ×1.32 且残骸返还 ×2',
    detail: '炸毁武器不再绝望！专门垫武器炸炉也能叠出逆天独立乘区！',
  },
  {
    id: 'titan_anvil',
    name: '军用稳压注入仪',
    tag: 'crack',
    rarity: 'rare',
    price: 26,
    shortEffect: '武器注入成功率永久 +7%，弹道/光束尺寸 +22%',
    detail: '实打实拉高强化成功率，冲 +10 / +15 / +20 核心护航芯片！',
  },
  {
    id: 'smuggler_pass',
    name: '黑市走私通道',
    tag: 'crack',
    rarity: 'rare',
    price: 28,
    shortEffect: '每波结束免费空投 1 个随机锻造辅助道具',
    detail: '白嫖防爆卡、必成芯片、双倍跃迁核心，越打越富！',
  },

  // === 弹 (SMART / EDDIES) ===
  {
    id: 'treasure_bowl',
    name: '夜之城黑金终端',
    tag: 'greed',
    rarity: 'rare',
    price: 26,
    shortEffect: '每持有 10 €$，全队伤害 +3.5%（上限 +140%）',
    detail: '忍住不花钱，把存款直接转化成暴力输出！',
  },
  {
    id: 'golden_abacus',
    name: '企业黑客收割脚本',
    tag: 'greed',
    rarity: 'common',
    price: 20,
    shortEffect: '€$ 掉落 +40%，每波结束利息 +20%',
    detail: '滚雪球经济核心，让你每波都能疯狂敲强化！',
  },
  {
    id: 'magnet_jade',
    name: '纳米磁吸回收器',
    tag: 'greed',
    rarity: 'common',
    price: 18,
    shortEffect: '拾取范围 +70%，拾取 €$ 修复 1 点护盾',
    detail: '边扫射边吸钱边回血，夜之城永动机。',
  },
];

export const RELIC_MAP: Record<string, RelicDef> = Object.fromEntries(
  RELIC_DEFS.map((r) => [r.id, r])
);

export function countTags(swords: SwordInstance[], relicIds: string[]): Record<TagId, number> {
  const counts: Record<TagId, number> = {
    slash: 0,
    flame: 0,
    thunder: 0,
    crack: 0,
    greed: 0,
  };
  for (const s of swords) {
    counts[SWORD_DEFS[s.typeId].tag] += 1;
  }
  for (const rid of relicIds) {
    const r = RELIC_MAP[rid];
    if (r) counts[r.tag] += 1;
  }
  return counts;
}
