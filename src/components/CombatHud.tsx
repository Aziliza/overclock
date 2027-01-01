import React from 'react';
import { CombatHudSnapshot, SwordInstance } from '../game/types';
import { getEnhanceVisualTier, SWORD_DEFS } from '../game/swords';

interface CombatHudProps {
  hud: CombatHudSnapshot;
  swords: SwordInstance[];
  isPaused: boolean;
  autoMode: boolean;
  muted: boolean;
  onTogglePause: () => void;
  onToggleAutoMode: () => void;
  onToggleMute: () => void;
  onRestartRun: () => void;
  onExitToTitle: () => void;
}

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  swords,
  isPaused,
  autoMode,
  muted,
  onTogglePause,
  onToggleAutoMode,
  onToggleMute,
  onRestartRun,
  onExitToTitle,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const isAwakened = hud.awakenedTimeLeft > 0;
  const intentPct = isAwakened ? Math.min(100, (hud.awakenedTimeLeft / 6) * 100) : hud.swordIntent;

  return (
    <>
      <div className="hud-overlay">
        <div className="hud-top">
          {/* Left: Shield HP, XP (0-pause!), Eddies, Unspent SP */}
          <div className="hud-left">
            <div className="bar-wrap">
              <div
                className="bar-fill"
                style={{
                  width: `${hpPct}%`,
                  background:
                    hpPct < 30
                      ? 'linear-gradient(90deg, #b81d38, #ff385c)'
                      : 'linear-gradient(90deg, #1b8f55, #52e585)',
                }}
              />
              <div className="bar-label">
                <span>
                  ✚ 护盾<span className="hud-label-extra"> HULL</span>
                </span>
                <span>
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>
            </div>

            <div className="bar-wrap hud-xp-bar" style={{ height: 18 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${xpPct}%`,
                  background: 'linear-gradient(90deg, #0d8d86, #38f8d4)',
                }}
              />
              <div className="bar-label" style={{ fontSize: 11 }}>
                <span>
                  LV.{hud.level}
                  <span className="hud-label-extra"> SYNC</span>
                </span>
                <span>
                  {hud.xp}/{hud.xpToNext}
                </span>
              </div>
            </div>

            <div className="hud-stats-row">
              <span className="hud-chip" style={{ color: 'var(--gold)' }}>
                €$ {hud.gold}
              </span>
              <span className="hud-chip" style={{ color: 'var(--cyan)' }}>
                SP: {hud.unspentSp}
              </span>
              <span className="hud-chip" style={{ color: 'var(--text-dim)' }}>
                KILLS: {hud.kills}
              </span>
            </div>
          </div>

          {/* Center: Wave Timer OR Boss Bar */}
          {hud.wave % 5 === 0 && hud.bossMaxHp > 0 ? (
            <div className="hud-center boss-bar-box">
              <div className="boss-name">
                ⚠ {hud.mode === 'endless' ? `ENDLESS W${hud.wave} BOSS` : 'FINAL TARGET'} // {hud.bossName}
              </div>
              <div className="bar-wrap" style={{ height: 22, borderColor: 'rgba(255, 59, 127, 0.7)' }}>
                <div
                  className="bar-fill"
                  style={{
                    width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`,
                    background: 'linear-gradient(90deg, #910e2d, #ff2b55, #ff7b54)',
                  }}
                />
                <div className="bar-label">
                  <span>BOSS ARMOR</span>
                  <span>
                    {hud.bossHp} / {hud.bossMaxHp}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="hud-center">
              <div className="wave-title" style={{ color: hud.mode === 'endless' ? '#f056ff' : 'var(--cyan)' }}>
                {hud.mode === 'endless'
                  ? `∞ ENDLESS WAVE ${hud.wave < 10 ? `0${hud.wave}` : hud.wave}`
                  : `WAVE 0${hud.wave} / 0${hud.totalWaves}`}
              </div>
              <div className="wave-timer">{Math.ceil(hud.waveTimeLeft)}s</div>
            </div>
          )}

          {/* Right: Sandevistan Power Spike + Pause & Audio */}
          <div className="hud-right">
            <div className={`intent-box ${isAwakened ? 'awakened' : ''}`}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11.5,
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 800,
                  marginBottom: 4,
                  color: isAwakened ? 'var(--gold)' : 'var(--cyan)',
                }}
              >
                <span>{isAwakened ? '⚡ SANDEVISTAN' : '⚡ 斯安威斯坦'}</span>
                <span>{isAwakened ? `${hud.awakenedTimeLeft.toFixed(1)}s` : `${hud.swordIntent}%`}</span>
              </div>
              <div className="bar-wrap" style={{ height: 10 }}>
                <div
                  className="bar-fill"
                  style={{
                    width: `${intentPct}%`,
                    background: isAwakened
                      ? 'linear-gradient(90deg, #ff3b7f, #ffe169)'
                      : 'linear-gradient(90deg, #1b7e99, #38f8d4)',
                  }}
                />
              </div>
            </div>
            <div className="hud-action-row" style={{ display: 'flex', gap: 6, pointerEvents: 'auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className={`btn ${autoMode ? 'btn-auto-active' : ''}`}
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={onToggleAutoMode}
                title="开启自动模式：2倍速 + 自动躲避 + 自动追击 + 自动拾取（快捷键 Space）"
              >
                {autoMode ? '🤖 自动 2×' : '🤖 自动'}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={onTogglePause}
              >
                {isPaused ? '▶ 继续' : '⏸ 暂停'}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={onToggleMute}
              >
                {muted ? '🔇' : '🔊'}
              </button>
            </div>
          </div>
        </div>

        <div className="hud-bottom">
          <div className="hud-swords-strip">
            {swords.map((sw) => {
              const def = SWORD_DEFS[sw.typeId];
              const vis = getEnhanceVisualTier(sw.enhanceLevel);
              return (
                <div
                  key={sw.uid}
                  className="mini-sword-badge"
                  style={{
                    borderColor: def.isMythic ? '#f056ff' : vis.tier5 > 0 ? vis.badgeColor : def.color,
                    boxShadow: def.isMythic || vis.tier5 >= 2 ? `0 0 12px ${def.color}55` : undefined,
                  }}
                >
                  <span style={{ color: vis.badgeColor, fontWeight: 900 }}>+{sw.enhanceLevel}</span>
                  <span style={{ color: def.color, fontWeight: 800 }}>
                    {def.isMythic ? '★' : ''}
                    {def.name}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="controls-hint">
            {autoMode
              ? '🤖 自动模式已开启（2× 倍速 · 自动走位/躲避/追击/拾取）· Space 关闭'
              : 'PC：跟随鼠标 / WASD · Space 开启自动2× · 手机：滑动轮盘 · ESC 暂停'}
          </div>
        </div>
      </div>

      {/* ESC / Touch Pause Modal */}
      {isPaused && (
        <div className="modal-backdrop">
          <div className="pause-modal">
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-serif)',
                color: 'var(--cyan)',
                fontSize: 26,
                letterSpacing: '0.08em',
              }}
            >
              ⏸ SYSTEM PAUSED // 战斗暂停
            </h2>
            <p style={{ margin: '8px 0 18px', fontSize: 13, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              WAVE 0{hud.wave} / 0{hud.totalWaves} · €$ {hud.gold} · 待分配 SP: {hud.unspentSp}
            </p>
            <div className="pause-actions">
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 20px', fontSize: 15 }}
                onClick={onTogglePause}
              >
                ▶ 继续战斗 (ESC)
              </button>
              <button
                type="button"
                className={`btn ${autoMode ? 'btn-auto-active' : ''}`}
                style={{ padding: '10px 20px', fontSize: 14 }}
                onClick={onToggleAutoMode}
              >
                {autoMode ? '🤖 自动模式 2×：开启（点击关闭）' : '🤖 自动模式 2×：关闭（点击开启）'}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '10px 20px', fontSize: 14 }}
                onClick={onToggleMute}
              >
                {muted ? '🔇 音效：关闭（点击开启）' : '🔊 音效：开启（点击静音）'}
              </button>
              <button
                type="button"
                className="btn btn-gold"
                style={{ padding: '10px 20px', fontSize: 14 }}
                onClick={onRestartRun}
              >
                ⚡ 1 秒重开本局 // REBOOT
              </button>
              <button
                type="button"
                className="btn btn-flame"
                style={{ padding: '10px 20px', fontSize: 14 }}
                onClick={onExitToTitle}
              >
                🏠 返回主界面 // EXIT
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
