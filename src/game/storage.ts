import { PlayerProgress } from './types';

const STORAGE_KEY = 'last_zone_battle_royale_v1';

export const DEFAULT_PROGRESS: PlayerProgress = {
  playerName: 'Striker_01',
  level: 1,
  xp: 0,
  coins: 500,
  selectedCharacterId: 'jax',
  unlockedCharacters: ['jax'],
  favoriteWeaponId: 'vx47',
  unlockedSkins: [],
  stats: {
    matchesPlayed: 0,
    wins: 0,
    kills: 0,
    damageDealt: 0,
    bestSurvivalSeconds: 0,
    itemsLooted: 0,
  },
  missionProgress: {},
  missionsClaimed: [],
  battlePassXp: 0,
  battlePassClaimed: [],
  dailyLastClaimDate: null,
  dailyStreak: 0,
  settings: {
    graphics: 'medium',
    timeOfDay: 'day',
    weather: 'clear',
    sensitivity: 1.0,
    volume: 0.7,
    muted: false,
    mobileControls: false,
    autoLoot: true,
  },
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      stats: { ...DEFAULT_PROGRESS.stats, ...(parsed.stats ?? {}) },
      settings: { ...DEFAULT_PROGRESS.settings, ...(parsed.settings ?? {}) },
      missionProgress: parsed.missionProgress ?? {},
      missionsClaimed: parsed.missionsClaimed ?? [],
      unlockedCharacters:
        parsed.unlockedCharacters && parsed.unlockedCharacters.length > 0
          ? parsed.unlockedCharacters
          : ['jax'],
      unlockedSkins: parsed.unlockedSkins ?? [],
      battlePassClaimed: parsed.battlePassClaimed ?? [],
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function xpForLevel(level: number): number {
  return 150 + (level - 1) * 80;
}

export function addExperience(
  progress: PlayerProgress,
  gainedXp: number
): PlayerProgress {
  let { level, xp, battlePassXp } = progress;
  xp += gainedXp;
  battlePassXp += gainedXp;
  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
  }
  return { ...progress, level, xp, battlePassXp };
}

export function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
