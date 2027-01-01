import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BaseWeaponId,
  CatalystId,
  CombatHudSnapshot,
  GameMode,
  GamePhase,
  MetaSave,
  RunStatMods,
  RunSummary,
  ShopOffer,
  SpStatId,
  SwordInstance,
  TalentId,
} from './game/types';
import {
  BASE_WEAPON_LIST,
  CATALYST_DEFS,
  CATALYST_LIST,
  createSword,
  FUSION_RECIPES,
  getRerollPrice,
  getScrapRefund,
  getShopPriceMultiplier,
  MAX_WEAPONS,
  SWORD_DEFS,
} from './game/swords';
import { RELIC_DEFS, RELIC_MAP } from './game/relics';
import { getTalentCost, loadMeta, saveMeta, TALENT_DEFS } from './game/meta';
import { CombatEngine, TOTAL_WAVES } from './game/engine';
import { sound } from './game/audio';
import { TitleScreen } from './components/TitleScreen';
import { CombatHud } from './components/CombatHud';
import { ForgeShop } from './components/ForgeShop';
import { EndScreen } from './components/EndScreen';

function createInitialMods(): RunStatMods {
  return {
    damagePct: 0,
    attackSpeedPct: 0,
    critChance: 0,
    critDamage: 0,
    maxHpBonus: 0,
    moveSpeedPct: 0,
    pickupRadiusPct: 0,
    swordSizePct: 0,
    goldGainPct: 0,
    forgeLuckBonus: 0,
    enhanceSuccessCount: 0,
    destroyCount: 0,
    spAllocated: { dmg: 0, spd: 0, crit: 0, hp: 0, move: 0, luck: 0 },
  };
}

function createInitialCatalysts(): Record<CatalystId, number> {
  return {
    no_break: 1,
    no_drop: 0,
    guaranteed: 0,
    double_up: 0,
    luck_boost: 1,
  };
}

function generateShopOffers(
  waveCleared: number,
  rerollCount: number,
  ownedRelicIds: string[]
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const ownedSet = new Set(ownedRelicIds);
  const priceMult = getShopPriceMultiplier(waveCleared, rerollCount);

  // 2 Base Weapons
  const pickedWpn = new Set<BaseWeaponId>();
  for (let i = 0; i < 2; i++) {
    let guard = 0;
    while (guard < 20) {
      guard++;
      const def = BASE_WEAPON_LIST[Math.floor(Math.random() * BASE_WEAPON_LIST.length)];
      if (pickedWpn.has(def.id as BaseWeaponId)) continue;
      pickedWpn.add(def.id as BaseWeaponId);
      offers.push({
        id: `off_sw_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'sword',
        swordType: def.id as BaseWeaponId,
        price: Math.round(def.shopPrice * priceMult),
        sold: false,
      });
      break;
    }
  }

  // 2 Forge Catalysts (consumables)
  const pickedCat = new Set<CatalystId>();
  for (let i = 0; i < 2; i++) {
    let guard = 0;
    while (guard < 15) {
      guard++;
      const c = CATALYST_LIST[Math.floor(Math.random() * CATALYST_LIST.length)];
      if (pickedCat.has(c.id)) continue;
      pickedCat.add(c.id);
      offers.push({
        id: `off_cat_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'catalyst',
        catalystId: c.id,
        price: Math.round(c.price * priceMult),
        sold: false,
      });
      break;
    }
  }

  // 1 Permanent Synergy Chip
  const availRelics = RELIC_DEFS.filter((r) => !ownedSet.has(r.id));
  if (availRelics.length > 0) {
    const r = availRelics[Math.floor(Math.random() * availRelics.length)];
    offers.push({
      id: `off_rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'relic',
      relicId: r.id,
      price: Math.round(r.price * priceMult),
      sold: false,
    });
  }

  return offers;
}

const DEFAULT_HUD: CombatHudSnapshot = {
  mode: 'standard',
  hp: 100,
  maxHp: 100,
  xp: 0,
  xpToNext: 24,
  level: 1,
  unspentSp: 0,
  gold: 0,
  wave: 1,
  totalWaves: TOTAL_WAVES,
  waveTimeLeft: 24,
  waveDuration: 24,
  kills: 0,
  swordIntent: 0,
  awakenedTimeLeft: 0,
  bossHp: 0,
  bossMaxHp: 0,
  bossName: '',
  fps: 60,
};

export const App: React.FC = () => {
  const [meta, setMeta] = useState<MetaSave>(() => loadMeta());
  const [mode, setMode] = useState<GameMode>('standard');
  const [phase, setPhase] = useState<GamePhase>('title');
  const [selectedStarter, setSelectedStarter] = useState<BaseWeaponId>('gilded');
  const [muted, setMuted] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [autoMode, setAutoMode] = useState<boolean>(false);

  // Run state
  const [wave, setWave] = useState<number>(1);
  const [rerollCount, setRerollCount] = useState<number>(0);
  const [gold, setGold] = useState<number>(0);
  const [unspentSp, setUnspentSp] = useState<number>(0);
  const [swords, setSwords] = useState<SwordInstance[]>([]);
  const [relicIds, setRelicIds] = useState<string[]>([]);
  const [catalysts, setCatalysts] = useState<Record<CatalystId, number>>(() => createInitialCatalysts());
  const [offers, setOffers] = useState<ShopOffer[]>([]);
  const [freeDropNotice, setFreeDropNotice] = useState<string | null>(null);
  const [modsTick, setModsTick] = useState<number>(0);
  const [hud, setHud] = useState<CombatHudSnapshot>(DEFAULT_HUD);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CombatEngine | null>(null);
  const modsRef = useRef<RunStatMods>(createInitialMods());
  const metaRef = useRef<MetaSave>(meta);
  const modeRef = useRef<GameMode>(mode);
  const swordsRef = useRef<SwordInstance[]>(swords);
  const relicIdsRef = useRef<string[]>(relicIds);
  const starterRef = useRef<BaseWeaponId>(selectedStarter);
  const runProgressRef = useRef({
    hp: 100,
    level: 1,
    xp: 0,
    xpToNext: 24,
    kills: 0,
    goldEarned: 0,
    maxEnhanceReached: 0,
  });

  metaRef.current = meta;
  modeRef.current = mode;
  swordsRef.current = swords;
  relicIdsRef.current = relicIds;
  starterRef.current = selectedStarter;

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      return next;
    });
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const toggleAutoMode = useCallback(() => {
    setAutoMode((prev) => {
      const next = !prev;
      engineRef.current?.setAutoMode(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (phase !== 'combat') {
      setIsPaused(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        togglePause();
      } else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        toggleAutoMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, togglePause, toggleAutoMode]);

  const handleUpgradeTalent = useCallback((id: TalentId) => {
    const def = TALENT_DEFS.find((t) => t.id === id);
    if (!def) return;
    setMeta((prev) => {
      const cur = prev.talents[id] || 0;
      if (cur >= def.maxLevel) return prev;
      const cost = getTalentCost(def, cur);
      if (prev.soulFire < cost) return prev;
      sound.playBuy();
      const next: MetaSave = {
        ...prev,
        soulFire: prev.soulFire - cost,
        talents: { ...prev.talents, [id]: cur + 1 },
      };
      saveMeta(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new CombatEngine(canvas, {
      onHudUpdate: (snap) => {
        setHud(snap);
        runProgressRef.current.hp = snap.hp;
        runProgressRef.current.level = snap.level;
        runProgressRef.current.xp = snap.xp;
        runProgressRef.current.xpToNext = snap.xpToNext;
        runProgressRef.current.kills = snap.kills;
      },
      onWaveClear: (clearedWave, endGold, endHp, _maxHp, nextSp, nextLvl, nextXp, nextXpNeed) => {
        runProgressRef.current.hp = endHp;
        runProgressRef.current.level = nextLvl;
        runProgressRef.current.xp = nextXp;
        runProgressRef.current.xpToNext = nextXpNeed;
        setGold(endGold);
        setUnspentSp(nextSp);
        setRerollCount(0);
        setOffers(generateShopOffers(clearedWave, 0, relicIdsRef.current));

        if (relicIdsRef.current.includes('smuggler_pass')) {
          const bonusCat = CATALYST_LIST[Math.floor(Math.random() * CATALYST_LIST.length)];
          setCatalysts((prev) => ({ ...prev, [bonusCat.id]: (prev[bonusCat.id] || 0) + 1 }));
          setFreeDropNotice(`📦 走私空投：免费获得 ${bonusCat.icon}${bonusCat.name} ×1！`);
        } else {
          setFreeDropNotice(null);
        }

        setPhase('shop');
        sound.playForgeUpgrade(5);
      },
      onRunEnd: (victory, waveReached, waveProgressPct, kills, goldEarned) => {
        const curMode = modeRef.current;
        const overallPct = victory
          ? 100
          : curMode === 'endless'
            ? 100
            : Math.min(99, Math.round(((waveReached - 1) / TOTAL_WAVES) * 100 + waveProgressPct / TOTAL_WAVES));
        const soulFireEarned =
          (victory ? 55 : 0) + waveReached * 10 + Math.floor(kills / 12) + Math.floor(overallPct / 6);

        const prevMeta = metaRef.current;
        const prevBestPct = prevMeta.bestWavePct;
        const updatedMeta: MetaSave = {
          ...prevMeta,
          soulFire: prevMeta.soulFire + soulFireEarned,
          bestWave: Math.max(prevMeta.bestWave, Math.min(5, waveReached)),
          bestWavePct: curMode === 'standard' ? Math.max(prevMeta.bestWavePct, overallPct) : prevMeta.bestWavePct,
          bestEndlessWave:
            curMode === 'endless'
              ? Math.max(prevMeta.bestEndlessWave, waveReached)
              : prevMeta.bestEndlessWave,
          bestEnhanceLevel: Math.max(prevMeta.bestEnhanceLevel, runProgressRef.current.maxEnhanceReached),
          totalRuns: prevMeta.totalRuns + 1,
          victories: prevMeta.victories + (victory ? 1 : 0),
        };
        saveMeta(updatedMeta);
        setMeta(updatedMeta);

        setSummary({
          mode: curMode,
          victory,
          waveReached,
          waveProgressPct,
          overallPct,
          prevBestPct,
          kills,
          goldEarned,
          soulFireEarned,
          maxEnhanceReached: runProgressRef.current.maxEnhanceReached,
          swords: [...swordsRef.current],
          relicIds: [...relicIdsRef.current],
        });
        setPhase(victory ? 'victory' : 'gameover');
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const startNewRun = useCallback(() => {
    const startGold = 18 + metaRef.current.talents.startGold * 10;
    const starter = createSword(selectedStarter, 0);
    const freshMods = createInitialMods();
    modsRef.current = freshMods;

    const startMaxHp = 100 + metaRef.current.talents.maxHp * 15;
    runProgressRef.current = {
      hp: startMaxHp,
      level: 1,
      xp: 0,
      xpToNext: 24,
      kills: 0,
      goldEarned: startGold,
      maxEnhanceReached: 0,
    };

    const initialSwords = [starter];
    swordsRef.current = initialSwords;
    relicIdsRef.current = [];
    setSwords(initialSwords);
    setRelicIds([]);
    setCatalysts(createInitialCatalysts());
    setGold(startGold);
    setUnspentSp(0);
    setWave(1);
    setRerollCount(0);
    setFreeDropNotice(null);
    setSummary(null);
    setIsPaused(false);
    setModsTick((t) => t + 1);
    setPhase('combat');

    requestAnimationFrame(() => {
      engineRef.current?.resize();
      engineRef.current?.startWave({
        mode: modeRef.current,
        swords: initialSwords,
        relicIds: [],
        mods: freshMods,
        meta: metaRef.current,
        wave: 1,
        gold: startGold,
        hp: startMaxHp,
        level: 1,
        unspentSp: 0,
        xp: 0,
        xpToNext: 24,
        kills: 0,
        goldEarned: startGold,
      });
    });
  }, [selectedStarter]);

  // Seamless Standard Victory -> Continue into Endless Mode Wave 6!
  const handleContinueEndless = useCallback(() => {
    modeRef.current = 'endless';
    setMode('endless');
    setSummary(null);
    setGold((g) => g + 65); // Wave 5 Boss victory bounty!
    setUnspentSp((sp) => sp + 2);
    setRerollCount(0);
    setOffers(generateShopOffers(wave, 0, relicIdsRef.current));
    setFreeDropNotice('∞ 已无缝转入无限模式！备战 WAVE 06！');
    setPhase('shop');
    sound.playAwaken();
  }, [wave]);

  const handleExitToTitle = useCallback(() => {
    engineRef.current?.stop();
    setIsPaused(false);
    setPhase('title');
  }, []);

  const handleNextWave = useCallback(() => {
    const nextWave = wave + 1;
    setWave(nextWave);
    setIsPaused(false);
    setPhase('combat');
    requestAnimationFrame(() => {
      engineRef.current?.resize();
      engineRef.current?.startWave({
        mode: modeRef.current,
        swords: swordsRef.current,
        relicIds: relicIdsRef.current,
        mods: modsRef.current,
        meta: metaRef.current,
        wave: nextWave,
        gold,
        hp: runProgressRef.current.hp,
        level: runProgressRef.current.level,
        unspentSp,
        xp: runProgressRef.current.xp,
        xpToNext: runProgressRef.current.xpToNext,
        kills: runProgressRef.current.kills,
        goldEarned: runProgressRef.current.goldEarned,
      });
    });
  }, [wave, gold, unspentSp]);

  const handleAllocateSp = useCallback(
    (stat: SpStatId) => {
      if (unspentSp <= 0) return;
      const m = modsRef.current;
      m.spAllocated[stat] = (m.spAllocated[stat] || 0) + 1;
      switch (stat) {
        case 'dmg':
          m.damagePct += 0.1;
          break;
        case 'spd':
          m.attackSpeedPct += 0.09;
          break;
        case 'crit':
          m.critChance += 0.05;
          m.critDamage += 0.14;
          break;
        case 'hp':
          m.maxHpBonus += 20;
          runProgressRef.current.hp += 25;
          break;
        case 'move':
          m.moveSpeedPct += 0.08;
          m.pickupRadiusPct += 0.2;
          break;
        case 'luck':
          m.forgeLuckBonus += 0.02;
          break;
      }
      sound.playBuy();
      setUnspentSp((sp) => Math.max(0, sp - 1));
      setModsTick((t) => t + 1);
    },
    [unspentSp]
  );

  const handleInjectResult = useCallback(
    (
      swordUid: string,
      cost: number,
      outcome: 'upgrade' | 'maintain' | 'downgrade' | 'destroy',
      gainLevels: number,
      usedCatalysts: CatalystId[]
    ) => {
      let goldDelta = -cost;

      if (usedCatalysts.length > 0) {
        setCatalysts((prev) => {
          const next = { ...prev };
          for (const cid of usedCatalysts) {
            next[cid] = Math.max(0, (next[cid] || 0) - 1);
          }
          return next;
        });
      }

      if (outcome === 'upgrade') {
        modsRef.current.enhanceSuccessCount += 1;
        setModsTick((t) => t + 1);
        const curSw = swordsRef.current.find((s) => s.uid === swordUid);
        if (curSw) {
          runProgressRef.current.maxEnhanceReached = Math.max(
            runProgressRef.current.maxEnhanceReached,
            curSw.enhanceLevel + gainLevels
          );
        }
        setSwords((prev) =>
          prev.map((sw) => (sw.uid === swordUid ? { ...sw, enhanceLevel: sw.enhanceLevel + gainLevels } : sw))
        );
      } else if (outcome === 'downgrade') {
        setSwords((prev) =>
          prev.map((sw) =>
            sw.uid === swordUid ? { ...sw, enhanceLevel: Math.max(0, sw.enhanceLevel - 1) } : sw
          )
        );
      } else if (outcome === 'destroy') {
        modsRef.current.destroyCount += 1;
        setModsTick((t) => t + 1);
        const victim = swordsRef.current.find((s) => s.uid === swordUid);
        if (victim) {
          goldDelta += getScrapRefund(victim, relicIdsRef.current.includes('ash_rebirth_seal'));
        }
        setSwords((prev) => {
          const remaining = prev.filter((s) => s.uid !== swordUid);
          if (remaining.length === 0) {
            return [createSword(starterRef.current, 0)];
          }
          return remaining;
        });
      }

      setGold((g) => Math.max(0, g + goldDelta));
    },
    []
  );

  const handleFuseMythic = useCallback((recipeId: string, uidA: string, uidB: string) => {
    const recipe = FUSION_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    setSwords((prev) => {
      const a = prev.find((s) => s.uid === uidA);
      const b = prev.find((s) => s.uid === uidB);
      if (!a || !b || a.enhanceLevel < recipe.minLevel || b.enhanceLevel < recipe.minLevel) {
        return prev;
      }
      const mythic = createSword(recipe.output, 0);
      return prev.filter((s) => s.uid !== uidA && s.uid !== uidB).concat(mythic);
    });
  }, []);

  const handleSellSword = useCallback((uid: string) => {
    setSwords((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((s) => s.uid === uid);
      if (!target) return prev;
      const refund = getScrapRefund(target, false);
      setGold((g) => g + refund);
      sound.playGold();
      return prev.filter((s) => s.uid !== uid);
    });
  }, []);

  const handleBuyOffer = useCallback(
    (offerId: string) => {
      const offer = offers.find((o) => o.id === offerId);
      if (!offer || offer.sold || gold < offer.price) return;

      if (offer.kind === 'catalyst' && offer.catalystId) {
        if (!CATALYST_DEFS[offer.catalystId]) return;
        setGold((g) => g - offer.price);
        sound.playBuy();
        setCatalysts((prev) => ({
          ...prev,
          [offer.catalystId!]: (prev[offer.catalystId!] || 0) + 1,
        }));
        setOffers((prev) => prev.map((o) => (o.id === offerId ? { ...o, sold: true } : o)));
      } else if (offer.kind === 'sword' && offer.swordType) {
        if (swords.length >= MAX_WEAPONS) return;
        setGold((g) => g - offer.price);
        sound.playBuy();
        setSwords((prev) => [...prev, createSword(offer.swordType!, 0)]);
        setOffers((prev) => prev.map((o) => (o.id === offerId ? { ...o, sold: true } : o)));
      } else if (offer.kind === 'relic' && offer.relicId) {
        if (!RELIC_MAP[offer.relicId]) return;
        setGold((g) => g - offer.price);
        sound.playBuy();
        setRelicIds((prev) => (prev.includes(offer.relicId!) ? prev : [...prev, offer.relicId!]));
        setOffers((prev) => prev.map((o) => (o.id === offerId ? { ...o, sold: true } : o)));
      }
    },
    [offers, gold, swords.length]
  );

  const rerollCost = getRerollPrice(wave, rerollCount);

  const handleRerollShop = useCallback(() => {
    if (gold < rerollCost) return;
    const nextReroll = rerollCount + 1;
    setGold((g) => g - rerollCost);
    setRerollCount(nextReroll);
    setOffers(generateShopOffers(wave, nextReroll, relicIdsRef.current));
    sound.playGold();
  }, [gold, rerollCost, rerollCount, wave]);

  void modsTick;

  return (
    <div className="app-root">
      <canvas ref={canvasRef} className="combat-canvas" />

      {phase === 'title' && (
        <TitleScreen
          meta={meta}
          mode={mode}
          selectedStarter={selectedStarter}
          onSelectMode={setMode}
          onSelectStarter={setSelectedStarter}
          onUpgradeTalent={handleUpgradeTalent}
          onStartRun={startNewRun}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {phase === 'combat' && (
        <CombatHud
          hud={hud}
          swords={swords}
          isPaused={isPaused}
          autoMode={autoMode}
          muted={muted}
          onTogglePause={togglePause}
          onToggleAutoMode={toggleAutoMode}
          onToggleMute={toggleMute}
          onRestartRun={startNewRun}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {phase === 'shop' && (
        <ForgeShop
          mode={mode}
          waveCleared={wave}
          rerollCount={rerollCount}
          gold={gold}
          unspentSp={unspentSp}
          swords={swords}
          relicIds={relicIds}
          catalysts={catalysts}
          offers={offers}
          rerollCost={rerollCost}
          mods={modsRef.current}
          meta={meta}
          freeDropNotice={freeDropNotice}
          onAllocateSp={handleAllocateSp}
          onInjectResult={handleInjectResult}
          onFuseMythic={handleFuseMythic}
          onSellSword={handleSellSword}
          onBuyOffer={handleBuyOffer}
          onRerollShop={handleRerollShop}
          onNextWave={handleNextWave}
        />
      )}

      {(phase === 'gameover' || phase === 'victory') && summary && (
        <EndScreen
          summary={summary}
          onContinueEndless={summary.victory && summary.mode === 'standard' ? handleContinueEndless : undefined}
          onInstantRetry={startNewRun}
          onBackToTitle={() => setPhase('title')}
        />
      )}
    </div>
  );
};

export default App;
