import React, { useMemo, useState } from 'react';
import {
  CatalystId,
  GameMode,
  MetaSave,
  RunStatMods,
  ShopOffer,
  SpStatId,
  SwordInstance,
} from '../game/types';
import {
  CATALYST_DEFS,
  CATALYST_LIST,
  findReadyFusions,
  getEnhanceDamageMultiplier,
  getEnhanceOdds,
  getEnhanceVisualTier,
  getFusionPartner,
  getScrapRefund,
  getShopPriceMultiplier,
  MAX_WEAPONS,
  rollEnhanceOutcome,
  SP_STAT_DEFS,
  SWORD_DEFS,
  TAG_META,
} from '../game/swords';
import { RELIC_MAP } from '../game/relics';
import { sound } from '../game/audio';
import { WeaponIcon } from './WeaponIcon';

interface ForgeShopProps {
  mode: GameMode;
  waveCleared: number;
  rerollCount: number;
  gold: number;
  unspentSp: number;
  swords: SwordInstance[];
  relicIds: string[];
  catalysts: Record<CatalystId, number>;
  offers: ShopOffer[];
  rerollCost: number;
  mods: RunStatMods;
  meta: MetaSave;
  freeDropNotice: string | null;
  onAllocateSp: (stat: SpStatId) => void;
  onInjectResult: (
    swordUid: string,
    cost: number,
    outcome: 'upgrade' | 'maintain' | 'downgrade' | 'destroy',
    gainLevels: number,
    usedCatalysts: CatalystId[]
  ) => void;
  onFuseMythic: (recipeId: string, uidA: string, uidB: string) => void;
  onSellSword: (uid: string) => void;
  onBuyOffer: (offerId: string) => void;
  onRerollShop: () => void;
  onNextWave: () => void;
}

export const ForgeShop: React.FC<ForgeShopProps> = ({
  mode,
  waveCleared,
  rerollCount,
  gold,
  unspentSp,
  swords,
  relicIds,
  catalysts,
  offers,
  rerollCost,
  mods,
  meta,
  freeDropNotice,
  onAllocateSp,
  onInjectResult,
  onFuseMythic,
  onSellSword,
  onBuyOffer,
  onRerollShop,
  onNextWave,
}) => {
  const [selectedUid, setSelectedUid] = useState<string>(swords[0]?.uid || '');
  const [mobileTab, setMobileTab] = useState<'market' | 'forge'>('market');
  const [spExpanded, setSpExpanded] = useState<boolean>(false);
  const [armed, setArmed] = useState<Set<CatalystId>>(() => new Set());
  const [feedback, setFeedback] = useState<{ text: string; tone: 'neutral' | 'good' | 'milestone' | 'danger' }>({
    text: '选一把武器开始注入！每 +5 级属性与视觉跃迁，每 +10 级解锁机制质变！',
    tone: 'neutral',
  });
  const [animClass, setAnimClass] = useState<string>('');

  const activeSword = useMemo(() => {
    return swords.find((s) => s.uid === selectedUid) || swords[0] || null;
  }, [swords, selectedUid]);

  const effectiveArmed = useMemo(() => {
    const next = new Set<CatalystId>();
    for (const cid of armed) {
      if ((catalysts[cid] || 0) > 0) next.add(cid);
    }
    return next;
  }, [armed, catalysts]);

  const readyFusions = useMemo(() => findReadyFusions(swords), [swords]);
  const hasAnvilRelic = relicIds.includes('titan_anvil');
  const hasRebirthRelic = relicIds.includes('ash_rebirth_seal');
  const totalLuckBonus =
    meta.talents.forgeLuck * 0.025 + mods.forgeLuckBonus + (hasAnvilRelic ? 0.07 : 0);

  const odds = useMemo(() => {
    if (!activeSword) return null;
    return getEnhanceOdds(activeSword.enhanceLevel, totalLuckBonus, effectiveArmed, waveCleared);
  }, [activeSword, totalLuckBonus, effectiveArmed, waveCleared]);

  const priceMult = getShopPriceMultiplier(waveCleared, rerollCount);

  // Split offers into 3 unmistakable categories!
  const weaponOffers = useMemo(() => offers.filter((o) => o.kind === 'sword'), [offers]);
  const catalystOffers = useMemo(() => offers.filter((o) => o.kind === 'catalyst'), [offers]);
  const relicOffers = useMemo(() => offers.filter((o) => o.kind === 'relic'), [offers]);

  const triggerAnim = (cls: string) => {
    setAnimClass('');
    requestAnimationFrame(() => setAnimClass(cls));
  };

  const toggleCatalyst = (cid: CatalystId) => {
    if ((catalysts[cid] || 0) <= 0) return;
    setArmed((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) {
        next.delete(cid);
      } else {
        if (cid === 'guaranteed') {
          next.delete('no_break');
          next.delete('no_drop');
          next.delete('luck_boost');
        } else if (cid === 'no_break' || cid === 'no_drop' || cid === 'luck_boost') {
          next.delete('guaranteed');
          if (cid === 'no_drop') next.delete('no_break');
          if (cid === 'no_break') next.delete('no_drop');
        }
        next.add(cid);
      }
      return next;
    });
  };

  const handleInject = () => {
    if (!activeSword || !odds) return;
    if (gold < odds.cost) return;

    const usedList = Array.from(effectiveArmed);
    const outcome = rollEnhanceOutcome(odds);
    const def = SWORD_DEFS[activeSword.typeId];
    const oldLvl = activeSword.enhanceLevel;

    onInjectResult(activeSword.uid, odds.cost, outcome, odds.gainLevels, usedList);

    setArmed((prev) => {
      const next = new Set<CatalystId>();
      for (const cid of prev) {
        if ((catalysts[cid] || 0) - 1 > 0) next.add(cid);
      }
      return next;
    });

    if (outcome === 'upgrade') {
      const newLvl = oldLvl + odds.gainLevels;
      sound.playForgeUpgrade(newLvl);
      triggerAnim('shake-hit');
      const crossed10 = Math.floor(newLvl / 10) > Math.floor(oldLvl / 10);
      const crossed5 = Math.floor(newLvl / 5) > Math.floor(oldLvl / 5);
      if (crossed10) {
        setFeedback({
          text: `★★ 机制质变突破！${def.name} 升至 +${newLvl}！解锁全新战斗机制 + 巨额倍伤飞跃！★★`,
          tone: 'milestone',
        });
      } else if (crossed5) {
        setFeedback({
          text: `★ +${Math.floor(newLvl / 5) * 5} 视觉与属性质变！${def.name} 升至 +${newLvl}（独立乘区 ×1.38 + 光阶进化）！`,
          tone: 'milestone',
        });
      } else {
        setFeedback({
          text: `🟢 注入成功！${def.name} 强化至 +${newLvl}${odds.gainLevels > 1 ? '（🚀双倍跃迁 +2!）' : ''}！`,
          tone: 'good',
        });
      }
    } else if (outcome === 'maintain') {
      sound.playForgeMaintain();
      triggerAnim('shake-hit');
      const protectedHint =
        usedList.includes('no_break') || usedList.includes('no_drop') ? '（护盾/锚定生效！）' : '';
      setFeedback({
        text: `⚪ 注入波动：${def.name} 维持在 +${oldLvl}，未发生损毁${protectedHint}。`,
        tone: 'neutral',
      });
    } else if (outcome === 'downgrade') {
      sound.playForgeDowngrade();
      triggerAnim('shake-shatter');
      const newLvl = Math.max(0, oldLvl - 1);
      setFeedback({
        text: `🟡 能量回落！${def.name} 降级至 +${newLvl}……再冲回来！`,
        tone: 'danger',
      });
    } else {
      sound.playForgeDestroy();
      triggerAnim('shake-shatter');
      const scrap = getScrapRefund(activeSword, hasRebirthRelic);
      setFeedback({
        text: hasRebirthRelic
          ? `💥 武器损坏！${def.name}(+${oldLvl}) 已炸毁！但【破而后立】发动：全队永久 ×1.32 伤 + 回收残骸 +${scrap} €$`
          : `💥 惨烈损坏！${def.name}(+${oldLvl}) 彻底炸毁！回收残骸 +${scrap} €$！`,
        tone: 'danger',
      });
    }
  };

  const nextWaveNum = waveCleared + 1;
  const isNextBoss = nextWaveNum % 5 === 0;
  const unsoldOffersCount = offers.filter((o) => !o.sold).length;
  const showSpButtons = unspentSp > 0 || spExpanded;

  return (
    <div className="shop-screen">
      {/* Top Bar */}
      <div className="shop-topbar">
        <div className="shop-topbar-info">
          <span
            className="shop-title-text"
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 900,
              color: mode === 'endless' ? '#f056ff' : 'var(--cyan)',
            }}
          >
            {mode === 'endless' ? `∞ 无限黑市 // WAVE ${waveCleared} CLEARED` : `黑市锻造站 // WAVE 0${waveCleared} CLEARED`}
          </span>
          <div className="shop-topbar-chips">
            <span
              className="hud-chip"
              style={{ color: 'var(--gold)', fontSize: 15, borderColor: 'rgba(255,225,105,0.5)' }}
            >
              €$ {gold}
            </span>
            <span
              className="hud-chip"
              style={{
                color: unspentSp > 0 ? '#061414' : 'var(--text-dim)',
                background: unspentSp > 0 ? 'var(--cyan)' : undefined,
                fontSize: 12.5,
              }}
            >
              ⚡ SP：{unspentSp}
            </span>
          </div>
          {freeDropNotice && (
            <span className="shop-drop-notice" style={{ fontSize: 12, color: 'var(--gold)', fontWeight: 700 }}>
              {freeDropNotice}
            </span>
          )}
        </div>

        <button
          type="button"
          className={`btn shop-next-btn ${isNextBoss ? 'btn-flame' : 'btn-primary'}`}
          onClick={onNextWave}
        >
          {isNextBoss
            ? `⚠ WAVE ${nextWaveNum} · 迎战 ADAM-Ω BOSS！`
            : `DEPLOY WAVE ${nextWaveNum < 10 ? `0${nextWaveNum}` : nextWaveNum} →`}
        </button>
      </div>

      {/* Wave-End SP Allocation Bar */}
      <div className={`sp-strip ${unspentSp > 0 ? 'sp-active' : ''} ${showSpButtons ? 'sp-open' : 'sp-collapsed'}`}>
        <div
          className="sp-strip-header"
          onClick={() => {
            if (unspentSp <= 0) setSpExpanded((v) => !v);
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, color: unspentSp > 0 ? 'var(--cyan)' : 'var(--text-dim)', whiteSpace: 'nowrap' }}>
            {unspentSp > 0 ? `⚡ 分配点数 (剩 ${unspentSp} SP)` : '本局属性加点'}
          </span>
          {unspentSp <= 0 && (
            <span className="sp-collapse-hint">
              {spExpanded ? '收起 ▲' : '查看已加点 ▼'}
            </span>
          )}
        </div>
        <div className="sp-buttons-row">
          {SP_STAT_DEFS.map((st) => {
            const count = mods.spAllocated[st.id] || 0;
            return (
              <button
                key={st.id}
                type="button"
                className="sp-btn"
                style={{ '--sp-color': st.color } as React.CSSProperties}
                disabled={unspentSp <= 0}
                onClick={() => onAllocateSp(st.id)}
                title={`${st.name}：每点 ${st.perPoint}`}
              >
                <span style={{ color: st.color, fontWeight: 900 }}>
                  {st.icon} {st.name} ({count})
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{st.perPoint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Tab Switcher (hidden on desktop > 900px) */}
      <div className="shop-mobile-tabs" role="tablist" aria-label="黑市与强化切换">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'market'}
          className={`shop-mobile-tab ${mobileTab === 'market' ? 'active' : ''}`}
          onClick={() => setMobileTab('market')}
        >
          <span>🛒 黑市购买</span>
          <span className="shop-tab-badge">{unsoldOffersCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'forge'}
          className={`shop-mobile-tab ${mobileTab === 'forge' ? 'active' : ''}`}
          onClick={() => setMobileTab('forge')}
        >
          <span>⚒ 武装强化</span>
          <span className="shop-tab-badge">{swords.length}/{MAX_WEAPONS}</span>
          {readyFusions.length > 0 && <span className="shop-tab-fusion-dot">✦融合</span>}
        </button>
      </div>

      {/* Main 3 Columns */}
      <div className={`shop-main-grid mobile-tab-${mobileTab}`}>
        {/* Col 1: 3 Weapon Slots + Mythic Fusion */}
        <div className="shop-col shop-col-forge">
          <div className="panel-title">
            <span style={{ color: 'var(--cyan)' }}>⚔ 已挂载武装（{swords.length}/{MAX_WEAPONS}）</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              点击选枪注入
            </span>
          </div>

          {readyFusions.map((rf) => {
            const outDef = SWORD_DEFS[rf.recipe.output];
            return (
              <div key={rf.recipe.id} className="fusion-ready-box">
                <div style={{ fontSize: 12, fontWeight: 900, color: '#ffe169' }}>
                  ✦ 双 +10 神话融合就绪！✦
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 8px' }}>
                  <WeaponIcon typeId={rf.recipe.output} size={36} />
                  <div style={{ fontSize: 12, color: '#fff' }}>
                    合成 <b style={{ color: outDef.color }}>【{outDef.name} +0】</b>（基础 <b>×3.0</b>，重新冲 +5/+10 并空出 1 槽！）
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-flame"
                  style={{ width: '100%', padding: '8px 12px', fontSize: 13.5 }}
                  onClick={() => {
                    sound.playMythicFusion();
                    onFuseMythic(rf.recipe.id, rf.uidA, rf.uidB);
                    setFeedback({
                      text: `✦ 神话降临！成功融合出【${outDef.name} +0】（基础×3.0）！现在可以重新爽冲它的 +5 / +10 质变！`,
                      tone: 'milestone',
                    });
                  }}
                >
                  ⚡ 立即融合为 {outDef.name}
                </button>
              </div>
            );
          })}

          <div className="sword-slots-grid">
            {Array.from({ length: MAX_WEAPONS }).map((_, idx) => {
              const sw = swords[idx];
              if (!sw) {
                return (
                  <div key={`empty_${idx}`} className="sword-slot-card empty">
                    [ EMPTY SLOT 0{idx + 1} ] — 可在右侧「军火武装」购入新武器
                  </div>
                );
              }
              const def = SWORD_DEFS[sw.typeId];
              const vis = getEnhanceVisualTier(sw.enhanceLevel);
              const mult = getEnhanceDamageMultiplier(sw.enhanceLevel);
              const partner = getFusionPartner(sw.typeId);
              const isSelected = activeSword?.uid === sw.uid;
              const next5 = (Math.floor(sw.enhanceLevel / 5) + 1) * 5;
              const sellValue = getScrapRefund(sw, false);

              return (
                <div
                  key={sw.uid}
                  className={`sword-slot-card ${isSelected ? 'active' : ''}`}
                  style={{
                    '--slot-color': def.isMythic ? '#f056ff' : def.color,
                    borderLeft: `4px solid ${def.color}`,
                  } as React.CSSProperties}
                  onClick={() => setSelectedUid(sw.uid)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <WeaponIcon typeId={sw.typeId} size={34} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="enhance-pill" style={{ color: vis.badgeColor, borderColor: vis.badgeColor }}>
                            +{sw.enhanceLevel}
                          </span>
                          <span style={{ color: def.color, fontWeight: 900, fontSize: 14.5 }}>
                            {def.isMythic ? '★' : ''}
                            {def.name}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', marginTop: 2 }}>
                          倍率 <b style={{ color: 'var(--gold)' }}>×{mult.toFixed(2)}</b> ·{' '}
                          <span style={{ color: vis.badgeColor }}>{vis.label}</span>
                        </div>
                      </div>
                    </div>

                    {swords.length > 1 && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '3px 8px', fontSize: 11, color: 'var(--text-dim)', flexShrink: 0 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSellSword(sw.uid);
                        }}
                      >
                        拆+{sellValue}
                      </button>
                    )}
                  </div>

                  <div style={{ fontSize: 11, color: 'rgba(215,235,248,0.85)', marginTop: 6, lineHeight: 1.4 }}>
                    {sw.enhanceLevel >= 20 ? def.perk20 : sw.enhanceLevel >= 10 ? def.perk10 : def.perk0}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-dim)', marginTop: 3 }}>
                    <span style={{ color: 'var(--violet)' }}>
                      {sw.enhanceLevel < 10 ? `下阶段：${def.perk10.slice(0, 22)}…` : '已觉醒 +10 机制'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>距+{next5}差{next5 - sw.enhanceLevel}级</span>
                  </div>
                  {partner && (
                    <div style={{ fontSize: 10.5, color: 'var(--gold)', marginTop: 3 }}>
                      🔗 搭档：{SWORD_DEFS[partner.partnerId].name}(+10) → 【{SWORD_DEFS[partner.outputId].name}】
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Col 2: SWORD MASTER 4-OUTCOME ENHANCEMENT FORGE */}
        <div className="shop-col shop-col-forge">
          <div className="panel-title">
            <span style={{ color: 'var(--flame)' }}>⚒ 武器注入炉 // FORGE MASTER</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              成功 {mods.enhanceSuccessCount} · 损坏 {mods.destroyCount}
            </span>
          </div>

          {activeSword && odds ? (
            <div className={`furnace-stage ${animClass}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <WeaponIcon typeId={activeSword.typeId} size={42} />
                  <div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                      {SWORD_DEFS[activeSword.typeId].isMythic ? 'MYTHIC SUPER-WEAPON' : 'INJECTION TARGET'}
                    </div>
                    <div style={{ fontSize: 19, fontWeight: 900, color: SWORD_DEFS[activeSword.typeId].color }}>
                      {SWORD_DEFS[activeSword.typeId].name}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                  <div style={{ fontSize: 23, fontWeight: 900 }}>
                    <span style={{ color: getEnhanceVisualTier(activeSword.enhanceLevel).badgeColor }}>
                      +{activeSword.enhanceLevel}
                    </span>
                    <span style={{ color: 'var(--text-dim)', margin: '0 5px', fontSize: 15 }}>→</span>
                    <span style={{ color: '#ffe169' }}>+{activeSword.enhanceLevel + odds.gainLevels}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--cyan)' }}>
                    {(activeSword.enhanceLevel + odds.gainLevels) % 10 === 0
                      ? '★★ 下一级【+10 机制质变】！'
                      : (activeSword.enhanceLevel + odds.gainLevels) % 5 === 0
                        ? '★ 下一级【+5 视觉大跃迁】！'
                        : `当前倍率 ×${getEnhanceDamageMultiplier(activeSword.enhanceLevel).toFixed(2)}`}
                  </div>
                </div>
              </div>

              <div className="odds-panel">
                <div className="odds-bar">
                  {odds.upgrade > 0 && <div style={{ width: `${odds.upgrade * 100}%`, background: '#38f8d4' }} />}
                  {odds.maintain > 0 && <div style={{ width: `${odds.maintain * 100}%`, background: '#6c8094' }} />}
                  {odds.downgrade > 0 && <div style={{ width: `${odds.downgrade * 100}%`, background: '#ffcb47' }} />}
                  {odds.destroy > 0 && <div style={{ width: `${odds.destroy * 100}%`, background: '#ff385c' }} />}
                </div>
                <div className="odds-legend">
                  <span style={{ color: '#38f8d4' }}>🟢 升级 {Math.round(odds.upgrade * 100)}%</span>
                  <span style={{ color: '#a8bbc9' }}>⚪ 维持 {Math.round(odds.maintain * 100)}%</span>
                  <span style={{ color: odds.downgrade > 0 ? '#ffcb47' : 'rgba(140,160,180,0.4)' }}>
                    🟡 降级 {Math.round(odds.downgrade * 100)}%
                  </span>
                  <span style={{ color: odds.destroy > 0 ? '#ff385c' : 'rgba(140,160,180,0.4)', fontWeight: odds.destroy > 0 ? 900 : 600 }}>
                    🔴 损坏 {Math.round(odds.destroy * 100)}%
                  </span>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11.5, color: '#ffe169', marginBottom: 5, fontWeight: 700 }}>
                  🧪 勾选消耗品（仅本次生效 · 右侧琥珀区购买）：
                </div>
                <div className="catalyst-bar">
                  {CATALYST_LIST.map((c) => {
                    const count = catalysts[c.id] || 0;
                    const isArmed = effectiveArmed.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`catalyst-toggle ${isArmed ? 'armed' : ''}`}
                        style={{ '--cat-color': c.color } as React.CSSProperties}
                        disabled={count <= 0}
                        onClick={() => toggleCatalyst(c.id)}
                        title={`${c.name}：${c.detail}`}
                      >
                        <span>
                          {c.icon} {c.shortDesc}
                        </span>
                        <span className="cat-count">×{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                className={`btn ${odds.destroy > 0 ? 'btn-flame' : 'btn-primary'}`}
                style={{ width: '100%', padding: '13px 12px', fontSize: 15.5 }}
                disabled={gold < odds.cost}
                onClick={handleInject}
              >
                {gold < odds.cost
                  ? `€$ 不足（需要 ${odds.cost} €\$）`
                  : odds.destroy > 0
                    ? `⚠ 赌命注入 +${activeSword.enhanceLevel} → +${activeSword.enhanceLevel + odds.gainLevels} (-${odds.cost} €\$)`
                    : `⚡ 注入强化 +${activeSword.enhanceLevel} → +${activeSword.enhanceLevel + odds.gainLevels} (-${odds.cost} €\$)`}
              </button>

              <div
                className="forge-feedback"
                style={{
                  color:
                    feedback.tone === 'milestone'
                      ? '#ffe169'
                      : feedback.tone === 'good'
                        ? '#8fffe9'
                        : feedback.tone === 'danger'
                          ? '#ff85a8'
                          : 'var(--text-dim)',
                  borderColor: feedback.tone === 'milestone' ? 'rgba(255,225,105,0.65)' : undefined,
                }}
              >
                {feedback.text}
              </div>
            </div>
          ) : null}

          <div style={{ marginTop: 'auto', paddingTop: 10, fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.55 }}>
            💡 <b>强化法则</b>：+0~+4 安全冲 +5；+5 起有降级；+7 起可能直接<b>损坏销毁</b>！刷新商店会线性涨价，合理规划 €$！
          </div>
        </div>

        {/* Col 3: HIGH-DISTINCTION BLACK MARKET (3 Visually Separate Sections!) */}
        <div className="shop-col shop-col-market">
          <div className="panel-title">
            <div>
              <span>夜之城黑市</span>
              <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', marginLeft: 8 }}>
                物价 ×{priceMult.toFixed(2)}
              </span>
            </div>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              disabled={gold < rerollCost}
              onClick={onRerollShop}
            >
              🔄 刷新 (-{rerollCost} €$)
            </button>
          </div>

          <div className="market-sections">
            {/* Section A: WEAPONS (Steel-Cyan Arsenal Cards + SVG Icons) */}
            <div className="market-group">
              <div className="market-group-label label-weapon">
                <span>⚔ 军火武装 // WEAPONS</span>
                <span>占武器槽 (3/3)</span>
              </div>
              {weaponOffers.map((offer) => {
                if (!offer.swordType) return null;
                const def = SWORD_DEFS[offer.swordType];
                const tag = TAG_META[def.tag];
                const slotsFull = swords.length >= MAX_WEAPONS;
                const partner = getFusionPartner(offer.swordType);
                const hasPartnerEquipped = partner ? swords.some((s) => s.typeId === partner.partnerId) : false;
                const disabled = offer.sold || gold < offer.price || slotsFull;

                return (
                  <div
                    key={offer.id}
                    className={`offer-card offer-weapon ${offer.sold ? 'sold' : ''}`}
                    style={{ borderLeftColor: def.color }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <WeaponIcon typeId={offer.swordType} size={34} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ color: def.color, fontWeight: 900, fontSize: 13.5 }}>{def.name}</span>
                          <span className="tag-pill" style={{ color: tag.color, background: tag.bg, fontSize: 10 }}>
                            {def.categoryLabel}
                          </span>
                          {hasPartnerEquipped && !offer.sold && (
                            <span style={{ fontSize: 10.5, color: '#ffe169', fontWeight: 900 }}>★融合搭档!</span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                          伤 {def.baseDamage} · {def.baseCooldown}s · {def.styleSummary.slice(0, 18)}…
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flexShrink: 0, padding: '6px 10px', fontSize: 12 }}
                      disabled={disabled}
                      onClick={() => onBuyOffer(offer.id)}
                    >
                      {offer.sold ? '已装' : slotsFull ? '3/3满' : `装备 €$${offer.price}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Section B: CONSUMABLE FORGE CATALYSTS (Warm Amber Dashed Cards) */}
            <div className="market-group">
              <div className="market-group-label label-catalyst">
                <span>🧪 锻造消耗道具 // CONSUMABLES</span>
                <span>一次性 · 注入前勾选</span>
              </div>
              {catalystOffers.map((offer) => {
                if (!offer.catalystId) return null;
                const c = CATALYST_DEFS[offer.catalystId];
                const disabled = offer.sold || gold < offer.price;
                return (
                  <div key={offer.id} className={`offer-card offer-catalyst ${offer.sold ? 'sold' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <div className="catalyst-icon-badge" style={{ borderColor: c.color }}>
                        {c.icon}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: c.color, fontWeight: 900, fontSize: 13.5 }}>{c.name}</span>
                          <span className="kind-badge kind-catalyst">消耗品</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#e6dcc5', marginTop: 2 }}>{c.shortDesc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-gold"
                      style={{ flexShrink: 0, padding: '6px 10px', fontSize: 12 }}
                      disabled={disabled}
                      onClick={() => onBuyOffer(offer.id)}
                    >
                      {offer.sold ? '已购' : `囤货 €$${offer.price}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Section C: PERMANENT RUN CHIPS (Deep Violet Gradient Cards) */}
            <div className="market-group">
              <div className="market-group-label label-chip">
                <span>💠 永久强化芯片 // PERMANENT CHIPS</span>
                <span>本局永久生效</span>
              </div>
              {relicOffers.map((offer) => {
                if (!offer.relicId) return null;
                const r = RELIC_MAP[offer.relicId];
                if (!r) return null;
                const disabled = offer.sold || gold < offer.price;
                return (
                  <div key={offer.id} className={`offer-card offer-chip ${offer.sold ? 'sold' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <div className="chip-icon-badge">◈</div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontWeight: 900,
                              fontSize: 13.5,
                              color: r.rarity === 'mythic' ? '#ffe169' : '#e0b3ff',
                            }}
                          >
                            {r.name}
                          </span>
                          <span className="kind-badge kind-chip">
                            {r.rarity === 'mythic' ? '神话永久' : '本局永久'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#f3e6ff', marginTop: 2, fontWeight: 700 }}>
                          {r.shortEffect}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-chip"
                      style={{ flexShrink: 0, padding: '6px 10px', fontSize: 12 }}
                      disabled={disabled}
                      onClick={() => onBuyOffer(offer.id)}
                    >
                      {offer.sold ? '已植' : `植入 €$${offer.price}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relics-bag">
            <div style={{ fontSize: 11.5, color: '#d29eff', fontWeight: 700 }}>
              💠 已植入永久芯片（{relicIds.length} 枚）
            </div>
            <div className="relic-chips">
              {relicIds.length === 0 ? (
                <span style={{ fontSize: 11.5, color: 'rgba(150,175,190,0.5)' }}>暂无芯片</span>
              ) : (
                relicIds.map((rid) => {
                  const r = RELIC_MAP[rid];
                  if (!r) return null;
                  return (
                    <span
                      key={rid}
                      className="relic-chip"
                      style={{ borderColor: '#c47bff', color: '#e6c4ff', background: 'rgba(92, 34, 145, 0.28)' }}
                      title={`${r.shortEffect} — ${r.detail}`}
                    >
                      ◈ {r.name}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
