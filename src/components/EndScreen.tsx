import React from 'react';
import { RunSummary } from '../game/types';
import { getEnhanceVisualTier, SWORD_DEFS } from '../game/swords';

interface EndScreenProps {
  summary: RunSummary;
  onContinueEndless?: () => void;
  onInstantRetry: () => void;
  onBackToTitle: () => void;
}

export const EndScreen: React.FC<EndScreenProps> = ({
  summary,
  onContinueEndless,
  onInstantRetry,
  onBackToTitle,
}) => {
  const isNewRecord = summary.overallPct > summary.prevBestPct;

  return (
    <div className="end-screen">
      <div className="end-card">
        <h2
          style={{
            margin: 0,
            fontFamily: 'var(--font-serif)',
            fontSize: 28,
            color: summary.victory ? 'var(--gold)' : '#ff3b7f',
          }}
        >
          {summary.victory
            ? '⚡ MISSION COMPLETE // 传奇诞生 ⚡'
            : summary.mode === 'endless'
              ? `∞ ENDLESS TERMINATED // 止步 WAVE ${summary.waveReached}`
              : 'SIGNAL LOST // 仅差一步破局'}
        </h2>
        <p style={{ margin: '6px 0 0', color: 'var(--text-dim)', fontSize: 13.5 }}>
          {summary.victory
            ? '你击毁了荒坂重装清道夫 ADAM-Ω！你可以带着当前神装直接杀入无限模式！'
            : summary.mode === 'endless'
              ? `你在无限模式第 ${summary.waveReached} 波（本波 ${summary.waveProgressPct}%）力竭断线，已结算全部 RAM 算力！`
              : `你在 WAVE 0${summary.waveReached} / 05（本波 ${summary.waveProgressPct}%）断线 —— 差一点就过！`}
        </p>

        {summary.mode === 'standard' && (
          <div className="so-close-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
              <span>0%</span>
              <span style={{ color: 'var(--gold)', fontWeight: 800 }}>
                本次进度：{summary.overallPct}% {isNewRecord ? '(NEW RECORD!)' : ''}
              </span>
              <span>ADAM-Ω (100%)</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${summary.overallPct}%` }} />
              {summary.prevBestPct > 0 && summary.prevBestPct < 100 && (
                <div
                  className="progress-marker"
                  style={{ left: `${summary.prevBestPct}%`, color: 'var(--cyan)' }}
                >
                  BEST {summary.prevBestPct}% ▼
                </div>
              )}
              <div
                className="progress-marker"
                style={{
                  left: `${Math.min(96, Math.max(4, summary.overallPct))}%`,
                  top: 20,
                  color: summary.victory ? 'var(--gold)' : '#ff3b7f',
                }}
              >
                ▲ {summary.victory ? 'CLEAR' : '断线点'}
              </div>
            </div>
          </div>
        )}

        <div className="end-stats">
          <div className="end-stat-box">
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>结算 RAM 算力</div>
            <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-mono)', color: '#52e585' }}>
              +{summary.soulFireEarned} ⚡
            </div>
          </div>
          <div className="end-stat-box">
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>本局击毁</div>
            <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
              {summary.kills}
            </div>
          </div>
          <div className="end-stat-box">
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>最高强化记录</div>
            <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--flame)' }}>
              +{summary.maxEnhanceReached}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
          {summary.swords.map((sw) => {
            const def = SWORD_DEFS[sw.typeId];
            const vis = getEnhanceVisualTier(sw.enhanceLevel);
            return (
              <span key={sw.uid} className="relic-chip" style={{ borderColor: def.color }}>
                <b style={{ color: vis.badgeColor }}>+{sw.enhanceLevel}</b>{' '}
                <span style={{ color: def.color }}>
                  {def.isMythic ? '★' : ''}
                  {def.name}
                </span>
              </span>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {summary.victory && onContinueEndless && (
            <button
              type="button"
              className="btn btn-flame"
              style={{ fontSize: 16, padding: '12px 26px', fontFamily: 'var(--font-serif)' }}
              onClick={onContinueEndless}
            >
              ∞ 带当前神装杀入无限模式 (WAVE 06+)
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: 15, padding: '12px 26px', fontFamily: 'var(--font-serif)' }}
            onClick={onInstantRetry}
          >
            ⚡ 1 秒重开 // REBOOT
          </button>
          <button
            type="button"
            className="btn btn-meta"
            style={{ fontSize: 14.5, padding: '12px 20px' }}
            onClick={onBackToTitle}
          >
            🧬 返回义体诊所
          </button>
        </div>
      </div>
    </div>
  );
};
