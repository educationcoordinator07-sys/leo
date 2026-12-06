import { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crosshair,
  Gift,
  Lock,
  Shield,
  Sliders,
  Target,
  User,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  BATTLE_PASS_TIERS,
  CHARACTERS,
  DAILY_REWARDS,
  MISSIONS,
  WEAPON_LIST,
} from '../game/data';
import { getTodayKey, xpForLevel } from '../game/storage';
import {
  GameSettings,
  GraphicsQuality,
  PlayerProgress,
  TimeOfDay,
  WeatherType,
} from '../game/types';

export type LobbyModalType =
  | null
  | 'characters'
  | 'weapons'
  | 'battlepass'
  | 'missions'
  | 'daily'
  | 'settings'
  | 'profile';

interface LobbyModalsProps {
  activeModal: LobbyModalType;
  onClose: () => void;
  progress: PlayerProgress;
  onUpdateProgress: (next: PlayerProgress) => void;
  onResetProgress: () => void;
}

export function LobbyModals({
  activeModal,
  onClose,
  progress,
  onUpdateProgress,
  onResetProgress,
}: LobbyModalsProps) {
  const [nameInput, setNameInput] = useState(progress.playerName);

  if (!activeModal) return null;

  const close = () => {
    soundEngine.playUiClick();
    onClose();
  };

  const selectOrUnlockChar = (charId: string, cost: number) => {
    soundEngine.playUiClick();
    if (progress.unlockedCharacters.includes(charId)) {
      onUpdateProgress({ ...progress, selectedCharacterId: charId });
      return;
    }
    if (progress.coins >= cost) {
      soundEngine.playPickup();
      onUpdateProgress({
        ...progress,
        coins: progress.coins - cost,
        unlockedCharacters: [...progress.unlockedCharacters, charId],
        selectedCharacterId: charId,
      });
    }
  };

  const claimMission = (missionId: string, coins: number, xp: number) => {
    if (progress.missionsClaimed.includes(missionId)) return;
    soundEngine.playPickup();
    let nextLevel = progress.level;
    let nextXp = progress.xp + xp;
    while (nextXp >= xpForLevel(nextLevel)) {
      nextXp -= xpForLevel(nextLevel);
      nextLevel += 1;
    }
    onUpdateProgress({
      ...progress,
      coins: progress.coins + coins,
      level: nextLevel,
      xp: nextXp,
      battlePassXp: progress.battlePassXp + xp,
      missionsClaimed: [...progress.missionsClaimed, missionId],
    });
  };

  const claimBattlePassTier = (tierNum: number) => {
    const tier = BATTLE_PASS_TIERS.find((t) => t.tier === tierNum);
    if (!tier || progress.battlePassClaimed.includes(tierNum)) return;
    if (progress.battlePassXp < tier.xpRequired) return;
    soundEngine.playPickup();

    let nextCoins = progress.coins;
    let nextChars = [...progress.unlockedCharacters];
    let nextSkins = [...progress.unlockedSkins];

    if (tier.rewardType === 'coins') {
      nextCoins += tier.rewardAmount;
    } else if (tier.rewardType === 'character' && tier.unlockId) {
      if (!nextChars.includes(tier.unlockId)) nextChars.push(tier.unlockId);
    } else if (tier.rewardType === 'skin' && tier.unlockId) {
      if (!nextSkins.includes(tier.unlockId)) nextSkins.push(tier.unlockId);
    }

    onUpdateProgress({
      ...progress,
      coins: nextCoins,
      unlockedCharacters: nextChars,
      unlockedSkins: nextSkins,
      battlePassClaimed: [...progress.battlePassClaimed, tierNum],
    });
  };

  const today = getTodayKey();
  const canClaimDaily = progress.dailyLastClaimDate !== today;
  const currentDayNum = (progress.dailyStreak % 7) + 1;

  const claimDailyReward = () => {
    if (!canClaimDaily) return;
    const reward = DAILY_REWARDS[currentDayNum - 1];
    soundEngine.playPickup();
    let nextLevel = progress.level;
    let nextXp = progress.xp + reward.xp;
    while (nextXp >= xpForLevel(nextLevel)) {
      nextXp -= xpForLevel(nextLevel);
      nextLevel += 1;
    }
    onUpdateProgress({
      ...progress,
      coins: progress.coins + reward.coins,
      level: nextLevel,
      xp: nextXp,
      battlePassXp: progress.battlePassXp + reward.xp,
      dailyLastClaimDate: today,
      dailyStreak: progress.dailyStreak + 1,
    });
  };

  const updateSettings = (patch: Partial<GameSettings>) => {
    const nextSettings = { ...progress.settings, ...patch };
    soundEngine.volume = nextSettings.volume;
    soundEngine.muted = nextSettings.muted;
    soundEngine.syncAmbientVolume();
    onUpdateProgress({ ...progress, settings: nextSettings });
  };

  const titles: Record<Exclude<LobbyModalType, null>, string> = {
    characters: 'Operative Roster',
    weapons: 'Weapon Armory & Ballistics',
    battlepass: 'Season 01 Battle Pass',
    missions: 'Combat Missions',
    daily: 'Daily Supply Check-In',
    settings: 'Game & Graphics Settings',
    profile: 'Operative Profile & Career',
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-xl border border-white/15 bg-[#10151f] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0b0f17]">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              {titles[activeModal]}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-sm font-mono-num font-bold text-amber-400">
              <Coins className="w-4 h-4" />
              <span>{progress.coins.toLocaleString()}</span>
            </div>
            <button
              onClick={close}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeModal === 'characters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {CHARACTERS.map((char) => {
                const unlocked = progress.unlockedCharacters.includes(char.id);
                const selected = progress.selectedCharacterId === char.id;
                const affordable = progress.coins >= char.cost;

                return (
                  <div
                    key={char.id}
                    className={`flex flex-col justify-between p-4 rounded-xl border transition-colors ${
                      selected
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-white/10 bg-[#151c29] hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span
                          className="w-3 h-3 rounded-sm"
                          style={{ backgroundColor: char.hexAccent }}
                        />
                        <span className="text-xs text-slate-400">
                          {char.role}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-white">
                        {char.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {char.bio}
                      </p>
                      <div className="mt-3 pt-3 border-t border-white/10 text-xs font-medium text-amber-300">
                        Perk: {char.perkLabel}
                      </div>
                    </div>

                    <button
                      onClick={() => selectOrUnlockChar(char.id, char.cost)}
                      disabled={!unlocked && !affordable}
                      className={`mt-4 w-full py-2.5 px-4 rounded-lg text-xs font-bold tracking-wide transition-colors flex items-center justify-center gap-2 ${
                        selected
                          ? 'bg-amber-500 text-slate-950'
                          : unlocked
                            ? 'bg-white/10 hover:bg-white/20 text-white'
                            : affordable
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                              : 'bg-white/5 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {selected ? (
                        <>
                          <Check className="w-4 h-4" /> Equipped
                        </>
                      ) : unlocked ? (
                        'Select Operative'
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Unlock · {char.cost} Coins
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeModal === 'weapons' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {WEAPON_LIST.map((w) => {
                const isFav = progress.favoriteWeaponId === w.id;
                const dmgPct = Math.min(100, Math.round((w.damage * w.pellets) / 1.0));
                const rofPct = Math.min(100, Math.round((w.fireRate / 13) * 100));
                const rngPct = Math.min(100, Math.round((w.range / 240) * 100));

                return (
                  <div
                    key={w.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isFav
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-white/10 bg-[#151c29]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-400">
                          {w.category.toUpperCase()} · {w.ammoType} · {w.magSize} Mag
                        </div>
                        <h3 className="font-display text-lg font-bold text-white mt-0.5">
                          {w.name}
                        </h3>
                      </div>
                      <button
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateProgress({
                            ...progress,
                            favoriteWeaponId: w.id,
                          });
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          isFav
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        {isFav ? 'Showcase Active' : 'Display in Lobby'}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-slate-300">
                      {w.description}
                    </p>

                    <div className="mt-4 space-y-2 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="w-16 text-slate-400">Damage</span>
                        <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500"
                            style={{ width: `${dmgPct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono-num text-slate-200">
                          {w.damage * w.pellets}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="w-16 text-slate-400">Fire Rate</span>
                        <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-cyan-400"
                            style={{ width: `${rofPct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono-num text-slate-200">
                          {w.fireRate}/s
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="w-16 text-slate-400">Range</span>
                        <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${rngPct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono-num text-slate-200">
                          {w.range}m
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeModal === 'battlepass' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-[#151c29]">
                <div>
                  <div className="text-xs text-slate-400">
                    Season 01: Operation Vanguard
                  </div>
                  <div className="font-display text-lg font-bold text-white">
                    Battle Pass XP:{' '}
                    <span className="font-mono-num text-amber-400">
                      {progress.battlePassXp}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-300">
                  Earn XP by playing matches and claiming missions.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {BATTLE_PASS_TIERS.map((t) => {
                  const unlocked = progress.battlePassXp >= t.xpRequired;
                  const claimed = progress.battlePassClaimed.includes(t.tier);
                  return (
                    <div
                      key={t.tier}
                      className={`p-4 rounded-xl border flex flex-col justify-between ${
                        claimed
                          ? 'border-emerald-500/40 bg-emerald-500/5'
                          : unlocked
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-white/10 bg-[#151c29]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span>Tier {t.tier}</span>
                          <span className="font-mono-num">
                            {t.xpRequired} XP
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                          <Award className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>{t.rewardLabel}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => claimBattlePassTier(t.tier)}
                        disabled={!unlocked || claimed}
                        className={`mt-4 w-full py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                          claimed
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : unlocked
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? 'Claimed' : unlocked ? 'Claim Reward' : 'Locked'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeModal === 'missions' && (
            <div className="space-y-3">
              {MISSIONS.map((m) => {
                const cur = Math.min(
                  m.target,
                  progress.missionProgress[m.id] ?? 0
                );
                const ready = cur >= m.target;
                const claimed = progress.missionsClaimed.includes(m.id);
                const pct = Math.round((cur / m.target) * 100);

                return (
                  <div
                    key={m.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-[#151c29]"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Target className="w-4 h-4 text-amber-400" />
                        <h3 className="font-display font-bold text-white">
                          {m.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        {m.description}
                      </p>
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="flex-1 max-w-xs h-2 bg-black/50 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono-num text-slate-300">
                          {cur} / {m.target}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right text-xs">
                        <div className="text-amber-400 font-bold font-mono-num">
                          +{m.rewardCoins} Coins
                        </div>
                        <div className="text-cyan-400 font-mono-num">
                          +{m.rewardXp} XP
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          claimMission(m.id, m.rewardCoins, m.rewardXp)
                        }
                        disabled={!ready || claimed}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          claimed
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : ready
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeModal === 'daily' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-[#151c29]">
                <div>
                  <div className="text-xs text-slate-400">
                    Current Check-In Streak
                  </div>
                  <div className="font-display text-lg font-bold text-white">
                    Day{' '}
                    <span className="font-mono-num text-amber-400">
                      {currentDayNum}
                    </span>{' '}
                    of 7
                  </div>
                </div>
                <button
                  onClick={claimDailyReward}
                  disabled={!canClaimDaily}
                  className={`px-5 py-2.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-2 ${
                    canClaimDaily
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Gift className="w-4 h-4" />
                  {canClaimDaily ? 'Claim Today’s Supply' : 'Claimed Today'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {DAILY_REWARDS.map((d) => {
                  const past = d.day < currentDayNum;
                  const isToday = d.day === currentDayNum;
                  return (
                    <div
                      key={d.day}
                      className={`p-3 rounded-xl border text-center flex flex-col justify-between ${
                        isToday && canClaimDaily
                          ? 'border-amber-500 bg-amber-500/15'
                          : past || (isToday && !canClaimDaily)
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-white/10 bg-[#151c29]'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-300">
                        Day {d.day}
                      </div>
                      <div className="my-3">
                        <div className="font-mono-num text-sm font-bold text-amber-400">
                          +{d.coins}
                        </div>
                        <div className="text-[11px] text-slate-400">Coins</div>
                        <div className="mt-1 font-mono-num text-xs text-cyan-400">
                          +{d.xp} XP
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {past || (isToday && !canClaimDaily)
                          ? 'Collected'
                          : d.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeModal === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-amber-400 flex items-center gap-2">
                  <Sliders className="w-4 h-4" /> Graphics & Environment
                </h3>

                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">
                    Graphics Quality (Low optimizes for low-end PCs)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['low', 'medium', 'high'] as GraphicsQuality[]).map(
                      (q) => (
                        <button
                          key={q}
                          onClick={() => {
                            soundEngine.playUiClick();
                            updateSettings({ graphics: q });
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold capitalize transition-colors ${
                            progress.settings.graphics === q
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {q}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">
                    Time of Day Lighting
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['day', 'sunset', 'night'] as TimeOfDay[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          soundEngine.playUiClick();
                          updateSettings({ timeOfDay: t });
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-bold capitalize transition-colors ${
                          progress.settings.timeOfDay === t
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">
                    Weather Effects
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['clear', 'rain', 'fog'] as WeatherType[]).map((w) => (
                      <button
                        key={w}
                        onClick={() => {
                          soundEngine.playUiClick();
                          updateSettings({ weather: w });
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-bold capitalize transition-colors ${
                          progress.settings.weather === w
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-amber-400 flex items-center gap-2">
                  <Crosshair className="w-4 h-4" /> Controls & Audio
                </h3>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Mouse / Aim Sensitivity</span>
                    <span className="font-mono-num">
                      {progress.settings.sensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="2.0"
                    step="0.05"
                    value={progress.settings.sensitivity}
                    onChange={(e) =>
                      updateSettings({ sensitivity: parseFloat(e.target.value) })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Master Sound Volume</span>
                    <span className="font-mono-num">
                      {Math.round(progress.settings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={progress.settings.volume}
                    onChange={(e) =>
                      updateSettings({ volume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#151c29] border border-white/10">
                  <span className="text-xs text-slate-200">
                    Mute All Audio
                  </span>
                  <button
                    onClick={() =>
                      updateSettings({ muted: !progress.settings.muted })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold ${
                      progress.settings.muted
                        ? 'bg-red-500 text-white'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {progress.settings.muted ? 'Muted' : 'Active'}
                  </button>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#151c29] border border-white/10">
                  <span className="text-xs text-slate-200">
                    Show On-Screen Mobile Touch Controls
                  </span>
                  <button
                    onClick={() =>
                      updateSettings({
                        mobileControls: !progress.settings.mobileControls,
                      })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold ${
                      progress.settings.mobileControls
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {progress.settings.mobileControls ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#151c29] border border-white/10">
                  <span className="text-xs text-slate-200">
                    Auto-Collect Ammo & Medkits
                  </span>
                  <button
                    onClick={() =>
                      updateSettings({ autoLoot: !progress.settings.autoLoot })
                    }
                    className={`px-3 py-1.5 rounded text-xs font-bold ${
                      progress.settings.autoLoot
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {progress.settings.autoLoot ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeModal === 'profile' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-[#151c29]">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                    <User className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">
                      Level {progress.level} Operative
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="text"
                        maxLength={18}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="px-2.5 py-1 rounded bg-black/40 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                      />
                      <button
                        onClick={() => {
                          const trimmed = nameInput.trim();
                          if (trimmed) {
                            soundEngine.playUiClick();
                            onUpdateProgress({
                              ...progress,
                              playerName: trimmed,
                            });
                          }
                        }}
                        className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">XP to Next Level</div>
                  <div className="font-mono-num text-sm font-bold text-cyan-400">
                    {progress.xp} / {xpForLevel(progress.level)} XP
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  {
                    label: 'Matches Played',
                    val: progress.stats.matchesPlayed,
                  },
                  { label: 'Victories (Booyah)', val: progress.stats.wins },
                  { label: 'Total Eliminations', val: progress.stats.kills },
                  {
                    label: 'Total Damage Dealt',
                    val: progress.stats.damageDealt.toLocaleString(),
                  },
                  {
                    label: 'Best Survival Time',
                    val: `${Math.floor(progress.stats.bestSurvivalSeconds / 60)}m ${progress.stats.bestSurvivalSeconds % 60}s`,
                  },
                  {
                    label: 'Supplies Collected',
                    val: progress.stats.itemsLooted,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-4 rounded-xl border border-white/10 bg-[#151c29]"
                  >
                    <div className="text-xs text-slate-400">{stat.label}</div>
                    <div className="font-display text-2xl font-bold font-mono-num text-white mt-1">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-white/10">
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    onResetProgress();
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-bold text-red-300 flex items-center gap-2"
                >
                  <Shield className="w-3.5 h-3.5" /> Reset Local Progress
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
