import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Coins,
  Crosshair,
  Gift,
  Play,
  Settings,
  Target,
  User,
  Users,
} from 'lucide-react';
import { GameHud } from './components/GameHud';
import { LobbyCanvas } from './components/LobbyCanvas';
import { LobbyModals, LobbyModalType } from './components/LobbyModals';
import { soundEngine } from './game/audio';
import { CHARACTERS, MISSIONS, WEAPONS } from './game/data';
import { BattleRoyaleEngine } from './game/GameEngine';
import {
  addExperience,
  DEFAULT_PROGRESS,
  loadProgress,
  saveProgress,
  xpForLevel,
} from './game/storage';
import { GameMode, HudSnapshot, PlayerProgress } from './game/types';

export default function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() =>
    loadProgress()
  );
  const [selectedMode, setSelectedMode] = useState<GameMode>('solo');
  const [activeModal, setActiveModal] = useState<LobbyModalType>(null);
  const [inMatch, setInMatch] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const [showEmoteWheel, setShowEmoteWheel] = useState(false);
  const [matchResult, setMatchResult] = useState<{
    victory: boolean;
    placement: number;
    kills: number;
    damageDealt: number;
    survivalTime: number;
    lootCollected: number;
    earnedCoins: number;
    earnedXp: number;
  } | null>(null);

  const gameContainerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);

  const activeCharacter =
    CHARACTERS.find((c) => c.id === progress.selectedCharacterId) ??
    CHARACTERS[0];

  // Sync sound engine & LocalStorage on progress changes
  useEffect(() => {
    soundEngine.volume = progress.settings.volume;
    soundEngine.muted = progress.settings.muted;
    saveProgress(progress);
    engineRef.current?.updateSettings(progress.settings);
  }, [progress]);

  const handleMatchEnd = useCallback(
    (res: {
      victory: boolean;
      placement: number;
      kills: number;
      damageDealt: number;
      survivalTime: number;
      lootCollected: number;
    }) => {
      const earnedCoins =
        (res.victory ? 250 : 45) +
        res.kills * 40 +
        Math.floor(res.survivalTime / 15) * 8;
      const earnedXp =
        (res.victory ? 180 : 40) +
        res.kills * 35 +
        Math.floor(res.survivalTime / 10) * 6;

      setMatchResult({ ...res, earnedCoins, earnedXp });

      setProgress((prev) => {
        const nextMissionProg = { ...prev.missionProgress };
        MISSIONS.forEach((m) => {
          const cur = nextMissionProg[m.id] ?? 0;
          if (m.type === 'matches') nextMissionProg[m.id] = cur + 1;
          else if (m.type === 'kills') nextMissionProg[m.id] = cur + res.kills;
          else if (m.type === 'loot')
            nextMissionProg[m.id] = cur + res.lootCollected;
          else if (m.type === 'damage')
            nextMissionProg[m.id] = cur + res.damageDealt;
          else if (m.type === 'survival')
            nextMissionProg[m.id] = Math.max(cur, res.survivalTime);
        });

        const updated: PlayerProgress = addExperience(
          {
            ...prev,
            coins: prev.coins + earnedCoins,
            stats: {
              matchesPlayed: prev.stats.matchesPlayed + 1,
              wins: prev.stats.wins + (res.victory ? 1 : 0),
              kills: prev.stats.kills + res.kills,
              damageDealt: prev.stats.damageDealt + res.damageDealt,
              bestSurvivalSeconds: Math.max(
                prev.stats.bestSurvivalSeconds,
                res.survivalTime
              ),
              itemsLooted: prev.stats.itemsLooted + res.lootCollected,
            },
            missionProgress: nextMissionProg,
          },
          earnedXp
        );
        return updated;
      });
    },
    []
  );

  const startMatch = useCallback(
    (mode: GameMode) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      setSelectedMode(mode);
      setActiveModal(null);
      setShowMap(false);
      setShowInventory(false);
      setShowPause(false);
      setShowEmoteWheel(false);
      setMatchResult(null);
      setInMatch(true);
    },
    []
  );

  // Mount / Destroy BattleRoyaleEngine when entering/exiting match
  useEffect(() => {
    if (!inMatch) return;
    const container = gameContainerRef.current;
    if (!container) return;

    const engine = new BattleRoyaleEngine({
      container,
      mode: selectedMode,
      settings: progress.settings,
      character: activeCharacter,
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: handleMatchEnd,
      onToggleMap: () => {
        setShowInventory(false);
        setShowEmoteWheel(false);
        setShowMap((v) => !v);
      },
      onToggleInventory: () => {
        setShowMap(false);
        setShowEmoteWheel(false);
        setShowInventory((v) => !v);
      },
      onTogglePause: () => {
        setShowMap(false);
        setShowInventory(false);
        setShowEmoteWheel(false);
        setShowPause((v) => !v);
      },
      onToggleEmoteWheel: () => {
        setShowMap(false);
        setShowInventory(false);
        setShowPause(false);
        setShowEmoteWheel((v) => !v);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      setHud(null);
    };
    // Intentionally start engine only on match start / mode change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMatch, selectedMode]);

  useEffect(() => {
    engineRef.current?.setPaused(showPause || showMap || showInventory);
  }, [showPause, showMap, showInventory]);

  const exitToLobby = () => {
    soundEngine.stopAmbient();
    soundEngine.playUiClick();
    setInMatch(false);
    setMatchResult(null);
    setShowPause(false);
    setShowMap(false);
    setShowInventory(false);
    setShowEmoteWheel(false);
  };

  const restartMatch = (mode: GameMode) => {
    soundEngine.playUiClick();
    setInMatch(false);
    setTimeout(() => startMatch(mode), 20);
  };

  const xpNeeded = xpForLevel(progress.level);
  const xpPct = Math.min(100, Math.round((progress.xp / xpNeeded) * 100));

  if (inMatch) {
    return (
      <div className="relative w-screen h-screen overflow-hidden bg-[#0a0c10]">
        <div ref={gameContainerRef} className="w-full h-full" />
        {hud && (
          <GameHud
            hud={hud}
            engine={engineRef.current}
            settings={progress.settings}
            showMap={showMap}
            showInventory={showInventory}
            showPause={showPause}
            showEmoteWheel={showEmoteWheel}
            matchResult={matchResult}
            onCloseMap={() => setShowMap(false)}
            onCloseInventory={() => setShowInventory(false)}
            onCloseEmoteWheel={() => setShowEmoteWheel(false)}
            onResume={() => setShowPause(false)}
            onOpenMap={() => {
              setShowInventory(false);
              setShowEmoteWheel(false);
              setShowMap(true);
            }}
            onOpenInventory={() => {
              setShowMap(false);
              setShowEmoteWheel(false);
              setShowInventory(true);
            }}
            onOpenPause={() => {
              setShowEmoteWheel(false);
              setShowPause(true);
            }}
            onOpenEmoteWheel={() => {
              setShowMap(false);
              setShowInventory(false);
              setShowPause(false);
              setShowEmoteWheel((v) => !v);
            }}
            onPlayAgain={restartMatch}
            onExitToLobby={exitToLobby}
          />
        )}
      </div>
    );
  }

  const favWeapon = WEAPONS[progress.favoriteWeaponId] ?? WEAPONS.vx47;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0c10]">
      {/* 3D Animated Battlefield Character Background */}
      <LobbyCanvas
        character={activeCharacter}
        weaponId={progress.favoriteWeaponId}
        graphics={progress.settings.graphics}
        timeOfDay={progress.settings.timeOfDay}
      />

      {/* Top Navigation & Player Status Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-[#0b0f17]/85 border-b border-white/10">
        {/* Player Profile Button */}
        <button
          onClick={() => {
            soundEngine.playUiClick();
            setActiveModal('profile');
          }}
          className="flex items-center gap-3 text-left group shrink-0"
        >
          <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-400 group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
            <User className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-sm text-white">
                {progress.playerName}
              </span>
              <span className="text-xs font-mono-num text-amber-400">
                Lv.{progress.level}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-24 h-1.5 bg-black/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-num text-slate-400">
                {progress.xp}/{xpNeeded} XP
              </span>
            </div>
          </div>
        </button>

        {/* Game Brand Center */}
        <div className="hidden md:flex flex-col items-center">
          <h1 className="font-display text-xl font-bold tracking-wider text-white whitespace-nowrap">
            LAST ZONE
          </h1>
          <span className="text-[11px] tracking-[0.2em] text-amber-400">
            BATTLE ROYALE
          </span>
        </div>

        {/* Coins & Quick Settings */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#151c29] border border-white/10 text-sm font-mono-num font-bold text-amber-400">
            <Coins className="w-4 h-4" />
            <span>{progress.coins.toLocaleString()}</span>
          </div>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setActiveModal('settings');
            }}
            className="p-2.5 rounded-lg bg-[#151c29] border border-white/10 text-slate-200 hover:text-amber-400 hover:border-amber-500/40 transition-colors"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Left Lobby Menu Dock */}
      <aside className="absolute left-5 top-24 z-10 flex flex-col gap-2 w-48">
        {[
          {
            id: 'characters' as const,
            label: 'Characters',
            sub: activeCharacter.name,
            icon: Users,
          },
          {
            id: 'weapons' as const,
            label: 'Armory',
            sub: favWeapon.name,
            icon: Crosshair,
          },
          {
            id: 'battlepass' as const,
            label: 'Battle Pass',
            sub: `${progress.battlePassXp} XP`,
            icon: Award,
          },
          {
            id: 'missions' as const,
            label: 'Missions',
            sub: `${MISSIONS.length} Active`,
            icon: Target,
          },
          {
            id: 'daily' as const,
            label: 'Daily Rewards',
            sub: `Streak Day ${(progress.dailyStreak % 7) + 1}`,
            icon: Gift,
          },
          {
            id: 'profile' as const,
            label: 'Player Profile',
            sub: `${progress.stats.wins} Wins · ${progress.stats.kills} Kills`,
            icon: User,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveModal(item.id);
              }}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-white/10 bg-[#0b0f17]/88 hover:bg-[#151c29] hover:border-amber-500/50 text-left transition-colors group"
            >
              <Icon className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white group-hover:text-amber-300 truncate">
                  {item.label}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {item.sub}
                </div>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Bottom-Center Character Tag */}
      <div className="hidden sm:flex absolute bottom-6 left-1/2 -translate-x-1/2 z-10 flex-col items-center pointer-events-none">
        <div className="px-4 py-1.5 rounded-lg bg-[#0b0f17]/85 border border-white/10 text-center">
          <div className="font-display text-sm font-bold text-white">
            {activeCharacter.name}{' '}
            <span className="text-slate-400 font-normal">·</span>{' '}
            <span className="text-amber-400 text-xs">
              {activeCharacter.perkLabel}
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Drag character to inspect 360°
          </div>
        </div>
      </div>

      {/* Bottom-Right Mode Selector & Primary PLAY CTA */}
      <div className="absolute right-5 bottom-6 z-10 flex flex-col items-end gap-2.5 w-64">
        <div className="w-full rounded-xl border border-white/10 bg-[#0b0f17]/90 p-1.5 grid grid-cols-3 gap-1">
          {[
            { id: 'solo' as const, label: 'Solo BR' },
            { id: 'practice' as const, label: 'Practice' },
            { id: 'training' as const, label: 'Training' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => {
                soundEngine.playUiClick();
                setSelectedMode(m.id);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-display font-bold transition-colors whitespace-nowrap ${
                selectedMode === m.id
                  ? 'bg-white/15 text-amber-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => startMatch(selectedMode)}
          className="w-full py-4 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display text-lg font-bold tracking-wider shadow-xl flex items-center justify-center gap-2.5 transition-all"
        >
          <Play className="w-5 h-5 fill-slate-950" />
          <span>DEPLOY</span>
        </button>

        <div className="text-[11px] text-slate-300 bg-[#0b0f17]/80 px-3 py-1 rounded border border-white/10 w-full text-center">
          {selectedMode === 'solo'
            ? '18-Player Island Survival · Aircraft Drop'
            : selectedMode === 'practice'
              ? 'Instant Ground Drop · 14 AI Opponents'
              : 'Shooting Range · All Weapons & Targets'}
        </div>
      </div>

      {/* Active Lobby Modal */}
      <LobbyModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        progress={progress}
        onUpdateProgress={setProgress}
        onResetProgress={() => setProgress(structuredClone(DEFAULT_PROGRESS))}
      />
    </div>
  );
}
