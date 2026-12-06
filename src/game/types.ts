export type GameMode = 'solo' | 'practice' | 'training';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type WeatherType = 'clear' | 'rain' | 'fog';

export type WeaponCategory = 'ar' | 'sniper' | 'shotgun' | 'smg' | 'pistol';
export type AmmoType = '5.56mm' | '.338' | '12G' | '9mm' | '.45';

export interface WeaponSpec {
  id: string;
  name: string;
  category: WeaponCategory;
  ammoType: AmmoType;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number;
  adsSpread: number;
  adsFov: number;
  pellets: number;
  auto: boolean;
  recoil: number;
  color: string;
  accentColor: string;
  description: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  bio: string;
  cost: number; // 0 = starter
  perkLabel: string;
  speedBonus: number;
  armorBonus: number;
  reloadBonus: number;
  colors: {
    primary: number;
    secondary: number;
    armor: number;
    skin: number;
    visor: number;
    accent: number;
  };
  hexAccent: string;
  helmetType: 'tactical' | 'hood' | 'beret' | 'visor' | 'crown';
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  type: 'kills' | 'matches' | 'survival' | 'loot' | 'damage';
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface BattlePassTier {
  tier: number;
  xpRequired: number;
  rewardType: 'coins' | 'character' | 'skin';
  rewardLabel: string;
  rewardAmount: number;
  unlockId?: string;
}

export interface DailyRewardDef {
  day: number;
  coins: number;
  xp: number;
  label: string;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  sensitivity: number; // 0.3 to 2.0
  volume: number; // 0 to 1
  muted: boolean;
  mobileControls: boolean;
  autoLoot: boolean;
}

export interface PlayerProgress {
  playerName: string;
  level: number;
  xp: number;
  coins: number;
  selectedCharacterId: string;
  unlockedCharacters: string[];
  favoriteWeaponId: string;
  unlockedSkins: string[];
  stats: {
    matchesPlayed: number;
    wins: number;
    kills: number;
    damageDealt: number;
    bestSurvivalSeconds: number;
    itemsLooted: number;
  };
  missionProgress: Record<string, number>;
  missionsClaimed: string[];
  battlePassXp: number;
  battlePassClaimed: number[];
  dailyLastClaimDate: string | null;
  dailyStreak: number;
  settings: GameSettings;
}

export type LootItemKind =
  | 'weapon'
  | 'ammo'
  | 'medkit'
  | 'bandage'
  | 'repairkit'
  | 'armor'
  | 'backpack'
  | 'attachment'
  | 'gloowall'
  | 'grenade';

export type EmoteId =
  | 'salute'
  | 'victory'
  | 'taunt'
  | 'backup'
  | 'shield'
  | 'gg';

export interface EmoteDef {
  id: EmoteId;
  label: string;
  quickChat: string;
  color: string;
}

export interface LootItem {
  id: string;
  kind: LootItemKind;
  name: string;
  subLabel: string;
  weaponId?: string;
  ammoType?: AmmoType;
  amount: number;
  level?: number; // 1, 2, 3 for armor/backpack
  attachmentType?: 'optic' | 'extmag' | 'compensator';
}

export interface EquippedWeapon {
  spec: WeaponSpec;
  ammoInMag: number;
  hasOptic: boolean;
  hasExtMag: boolean;
  hasCompensator: boolean;
}

export type MatchPhase =
  | 'aircraft'
  | 'skydiving'
  | 'parachute'
  | 'combat'
  | 'ended';

export interface KillFeedItem {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  isPlayerInvolved: boolean;
  timestamp: number;
}

export interface HudSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  health: number;
  maxHealth: number;
  armour: number;
  maxArmour: number;
  armorLevel: number;
  backpackLevel: number;
  aliveCount: number;
  totalCount: number;
  kills: number;
  damageDealt: number;
  survivalTime: number;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  outsideZone: boolean;
  zoneCenter: { x: number; z: number };
  zoneRadius: number;
  nextZoneCenter: { x: number; z: number };
  nextZoneRadius: number;
  playerPos: { x: number; z: number; yaw: number };
  planePos: { x: number; z: number; yaw: number } | null;
  altitude: number;
  activeSlot: number;
  slots: (EquippedWeapon | null)[];
  ammoReserve: Record<AmmoType, number>;
  medkits: number;
  bandages: number;
  repairKits: number;
  glooWalls: number;
  grenades: number;
  glooPreviewActive: boolean;
  cameraZoom: number;
  shoulderSide: 1 | -1;
  activeEmote: EmoteDef | null;
  activeEmoteProgress: number;
  reloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  sprintLocked: boolean;
  nearbyLoot: LootItem[];
  nearbyDoor: { id: string; isOpen: boolean } | null;
  airdropPos: { x: number; z: number } | null;
  allLootMarkers: { x: number; z: number; kind: LootItemKind }[];
  botMarkers: { x: number; z: number; alive: boolean }[];
  killFeed: KillFeedItem[];
  hitMarkerTime: number;
  headshotMarkerTime: number;
  damageIndicatorTime: number;
  damageDirAngle: number | null;
  aircraftJumpReady: boolean;
  pointerLocked: boolean;
  trainingHits: number;
  victory: boolean;
  placement: number;
}
