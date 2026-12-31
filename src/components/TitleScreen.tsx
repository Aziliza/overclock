import React from 'react';
import { BaseWeaponId, GameMode, MetaSave, TalentId } from '../game/types';
import { FUSION_RECIPES, MAX_WEAPONS, STARTER_SWORD_IDS, SWORD_DEFS, TAG_META } from '../game/swords';
import { getTalentCost, TALENT_DEFS } from '../game/meta';
import { sound } from '../game/audio';
import { WeaponIcon } from './WeaponIcon';

interface TitleScreenProps {
  meta: MetaSave;
  mode: GameMode;
  selectedStarter: BaseWeaponId;
  onSelectMode: (m: GameMode) => void;
  onSelectStarter: (id: BaseWeaponId) => void;
  onUpgradeTalent: (id: TalentId) => void;
  onStartRun: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  meta,
  mode,
  selectedStarter,
  onSelectMode,
  onSelectStarter,
  onUpgradeTalent,
  onStartRun,
  muted,
  onToggleMute,
}) => {
  return (
    <div className="title-screen">
      <div className="title-hero">
        <h1 className="title-logo">赛博超频 // OVERCLOCK</h1>
        <p className="title-sub">
          3 槽枪械武装 × 锻剑大师四态注入（+5 质变 / +10 机制）× 双 +10 神话融合
        </p>
      </div>

      <div className="title-grid">
        {/* Starter Weapon Selection (Cyan-Steel Arsenal Style) */}
        <div className="panel-box arsenal-panel">
          <div className="panel-title">
            <span style={{ color: 'var(--cyan)' }}>⚔ 军火库 · 初始武装 // WEAPONS</span>
            <span className="kind-badge kind-weapon">上限 {MAX_WEAPONS} 槽</span>
          </div>
          <div className="starter-grid">
            {STARTER_SWORD_IDS.map((id) => {
              const def = SWORD_DEFS[id];
              const tag = TAG_META[def.tag];
              const isSelected = selectedStarter === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`starter-card ${isSelected ? 'selected' : ''}`}
                  style={{ '--card-color': def.color } as React.CSSProperties}
                  onClick={() => {
                    sound.unlock();
                    sound.playSwordAttack(id);
                    onSelectStarter(id);
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <WeaponIcon typeId={id} size={36} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="starter-head">
                          <span className="starter-name" style={{ color: def.color }}>
                            {def.name}
                          </span>
                          <span className="tag-pill" style={{ color: tag.color, background: tag.bg }}>
                            {def.categoryLabel}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                          伤害 {def.baseDamage} / 冷却 {def.baseCooldown}s
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-main)', marginTop: 6, lineHeight: 1.4 }}>
                      {def.styleSummary}
                    </div>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--violet)', marginTop: 3 }}>
                    {def.perk10}
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.55 }}>
            <b style={{ color: 'var(--gold)' }}>★ 三大神话融合配方（双 +10 融为 +0 神话超武，基础 ×3.0）：</b>
            {FUSION_RECIPES.map((r) => (
              <span key={r.id} style={{ display: 'block' }}>
                · {r.desc}
              </span>
            ))}
          </div>
        </div>

        {/* Ripperdoc Permanent Meta Firmware (Distinct Emerald Circuit Style!) */}
        <div className="panel-box meta-panel">
          <div className="panel-title">
            <span style={{ color: '#52e585' }}>🧬 义体诊所 · 跨局永久固件</span>
            <span className="kind-badge kind-meta">⚡ RAM：{meta.soulFire}</span>
          </div>
          <div className="talent-grid">
            {TALENT_DEFS.map((t) => {
              const lvl = meta.talents[t.id] || 0;
              const isMax = lvl >= t.maxLevel;
              const cost = getTalentCost(t, lvl);
              const canBuy = !isMax && meta.soulFire >= cost;
              return (
                <div key={t.id} className="talent-card meta-talent-card">
                  <div>
                    <div className="talent-top">
                      <span style={{ color: '#d6ffe6' }}>{t.name}</span>
                      <span className="talent-lvl" style={{ color: '#52e585' }}>
                        Lv.{lvl}/{t.maxLevel}
                      </span>
                    </div>
                    <div className="talent-desc">{t.desc}</div>
                    <div style={{ fontSize: 11.5, color: '#52e585', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                      永久：{t.perLevelText(lvl)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn talent-btn ${canBuy ? 'btn-meta' : ''}`}
                    disabled={!canBuy}
                    onClick={() => onUpgradeTalent(t.id)}
                  >
                    {isMax ? 'MAXED' : `永久刷写 · ${cost} RAM`}
                  </button>
                </div>
              );
            })}
          </div>
          <div
            style={{
              marginTop: 10,
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 6,
              fontSize: 11.5,
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-dim)',
            }}
          >
            <span>标准最高：{meta.bestWavePct}% · 无限最高：W{meta.bestEndlessWave}</span>
            <span>最高强化：+{meta.bestEnhanceLevel}</span>
          </div>
        </div>
      </div>

      {/* Mode Selector + Deploy */}
      <div className="mode-toggle-row">
        <button
          type="button"
          className={`mode-btn ${mode === 'standard' ? 'active' : ''}`}
          onClick={() => onSelectMode('standard')}
        >
          <span>⚔ 标准 5 波挑战</span>
          <small>第 5 波决战 ADAM-Ω，通关可续打无限</small>
        </button>
        <button
          type="button"
          className={`mode-btn endless ${mode === 'endless' ? 'active' : ''}`}
          onClick={() => onSelectMode('endless')}
        >
          <span>∞ 无限生存模式 // ENDLESS</span>
          <small>怪物血量线性+指数暴涨，每 5 波降临强化 Boss</small>
        </button>
      </div>

      <div className="title-actions">
        <button
          type="button"
          className={`btn start-btn ${mode === 'endless' ? 'btn-flame' : 'btn-primary'}`}
          onClick={() => {
            sound.unlock();
            sound.playAwaken();
            onStartRun();
          }}
        >
          {mode === 'endless' ? '∞ 启动无限模式 // ENDLESS' : '⚡ 接入战区 // DEPLOY'}
        </button>
        <button type="button" className="btn" onClick={onToggleMute}>
          {muted ? '🔇 AUDIO: OFF' : '🔊 AUDIO: ON'}
        </button>
      </div>
    </div>
  );
};
