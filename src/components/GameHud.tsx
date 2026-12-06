import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUp,
  Award,
  Backpack,
  Bomb,
  Crosshair,
  DoorOpen,
  Eye,
  Flame,
  Heart,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Smile,
  Sparkles,
  Trophy,
  Users,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EMOTES, MAP_SIZE, MAP_ZONES } from '../game/data';
import { riverCenterZ } from '../game/island';
import { BattleRoyaleEngine } from '../game/GameEngine';
import {
  AmmoType,
  EmoteId,
  GameMode,
  GameSettings,
  HudSnapshot,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  engine: BattleRoyaleEngine | null;
  settings: GameSettings;
  showMap: boolean;
  showInventory: boolean;
  showPause: boolean;
  showEmoteWheel: boolean;
  matchResult: {
    victory: boolean;
    placement: number;
    kills: number;
    damageDealt: number;
    survivalTime: number;
    lootCollected: number;
    earnedCoins: number;
    earnedXp: number;
  } | null;
  onCloseMap: () => void;
  onCloseInventory: () => void;
  onCloseEmoteWheel: () => void;
  onResume: () => void;
  onOpenMap: () => void;
  onOpenInventory: () => void;
  onOpenPause: () => void;
  onOpenEmoteWheel: () => void;
  onPlayAgain: (mode: GameMode) => void;
  onExitToLobby: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getEmoteIcon(id: EmoteId) {
  switch (id) {
    case 'salute':
      return Award;
    case 'victory':
      return Trophy;
    case 'taunt':
      return Flame;
    case 'backup':
      return Users;
    case 'shield':
      return Shield;
    case 'gg':
      return Sparkles;
  }
}

export function GameHud({
  hud,
  engine,
  settings,
  showMap,
  showInventory,
  showPause,
  showEmoteWheel,
  matchResult,
  onCloseMap,
  onCloseInventory,
  onCloseEmoteWheel,
  onResume,
  onOpenMap,
  onOpenInventory,
  onOpenPause,
  onOpenEmoteWheel,
  onPlayAgain,
  onExitToLobby,
}: GameHudProps) {
  const miniCanvasRef = useRef<HTMLCanvasElement>(null);
  const fullMapCanvasRef = useRef<HTMLCanvasElement>(null);
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const aimTouchId = useRef<number | null>(null);
  const aimLast = useRef({ x: 0, y: 0 });

  const isTouchDevice =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches;
  const showMobile = settings.mobileControls || isTouchDevice;

  useEffect(() => {
    if (!showEmoteWheel) return;
    const onKey = (e: KeyboardEvent) => {
      const idxMap: Record<string, number> = {
        Digit1: 0,
        Digit2: 1,
        Digit3: 2,
        Digit4: 3,
        Digit5: 4,
        Digit6: 5,
      };
      if (e.code in idxMap) {
        e.preventDefault();
        e.stopPropagation();
        const emote = EMOTES[idxMap[e.code]];
        if (emote) {
          engine?.triggerEmote(emote.id);
          onCloseEmoteWheel();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showEmoteWheel, engine, onCloseEmoteWheel]);

  // Render Mini-Map
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0c2d42';
    ctx.fillRect(0, 0, size, size);

    const toCanvas = (wx: number, wz: number) => ({
      x: ((wx + MAP_SIZE / 2) / MAP_SIZE) * size,
      y: ((wz + MAP_SIZE / 2) / MAP_SIZE) * size,
    });

    ctx.fillStyle = '#2f4928';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    ctx.fill();

    if (hud.mode !== 'training') {
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = -230; x <= 230; x += 20) {
        const pt = toCanvas(x, riverCenterZ(x));
        if (x === -230) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      const zc = toCanvas(hud.zoneCenter.x, hud.zoneCenter.z);
      const zr = (hud.zoneRadius / MAP_SIZE) * size;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(zc.x, zc.y, zr, 0, Math.PI * 2);
      ctx.stroke();

      const nzc = toCanvas(hud.nextZoneCenter.x, hud.nextZoneCenter.z);
      const nzr = (hud.nextZoneRadius / MAP_SIZE) * size;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(nzc.x, nzc.y, nzr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#f59e0b';
    hud.allLootMarkers.forEach((l) => {
      const lp = toCanvas(l.x, l.z);
      ctx.fillRect(lp.x - 1, lp.y - 1, 2, 2);
    });

    if (hud.airdropPos) {
      const ap = toCanvas(hud.airdropPos.x, hud.airdropPos.z);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ap.x - 3, ap.y - 3, 6, 6);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ap.x - 3, ap.y - 3, 6, 6);
    }

    if (hud.planePos) {
      const pp = toCanvas(hud.planePos.x, hud.planePos.z);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const pl = toCanvas(hud.playerPos.x, hud.playerPos.z);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(-hud.playerPos.yaw);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud]);

  // Render Full Tactical Map (M)
  useEffect(() => {
    if (!showMap) return;
    const canvas = fullMapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    ctx.fillStyle = '#0a2638';
    ctx.fillRect(0, 0, size, size);

    const toC = (wx: number, wz: number) => ({
      x: ((wx + MAP_SIZE / 2) / MAP_SIZE) * size,
      y: ((wz + MAP_SIZE / 2) / MAP_SIZE) * size,
    });

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 8; g++) {
      const p = (g / 8) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.fillStyle = '#33512b';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    ctx.fill();

    const des = toC(0, 165);
    ctx.fillStyle = '#b49257';
    ctx.beginPath();
    ctx.arc(des.x, des.y, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let x = -235; x <= 235; x += 15) {
      const pt = toC(x, riverCenterZ(x));
      if (x === -235) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    [-35, 60].forEach((bx) => {
      const bp = toC(bx, riverCenterZ(bx));
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(bp.x - 4, bp.y - 10, 8, 20);
    });

    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    MAP_ZONES.forEach((z) => {
      const zp = toC(z.x, z.z);
      const boxW = Math.max(78, ctx.measureText(z.name).width + 12);
      ctx.fillStyle = 'rgba(15,23,42,0.84)';
      ctx.fillRect(zp.x - boxW / 2, zp.y - 8, boxW, 16);
      ctx.fillStyle = z.color;
      ctx.fillText(z.name, zp.x, zp.y + 3.5);
    });

    if (hud.airdropPos) {
      const ap = toC(hud.airdropPos.x, hud.airdropPos.z);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ap.x - 6, ap.y - 6, 12, 12);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(ap.x - 6, ap.y - 6, 12, 12);
    }

    const zc = toC(hud.zoneCenter.x, hud.zoneCenter.z);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(zc.x, zc.y, (hud.zoneRadius / MAP_SIZE) * size, 0, Math.PI * 2);
    ctx.stroke();

    const nzc = toC(hud.nextZoneCenter.x, hud.nextZoneCenter.z);
    ctx.strokeStyle = '#ffffff';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(
      nzc.x,
      nzc.y,
      (hud.nextZoneRadius / MAP_SIZE) * size,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.setLineDash([]);

    const pl = toC(hud.playerPos.x, hud.playerPos.z);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [showMap, hud]);

  const activeWeapon = hud.slots[hud.activeSlot];

  return (
    <div className="fixed inset-0 pointer-events-none select-none z-20">
      {/* Damage & Out-of-Zone Screen Vignette */}
      {(hud.damageIndicatorTime > 0 || hud.outsideZone) && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity"
          style={{
            boxShadow:
              hud.damageIndicatorTime > 0
                ? 'inset 0 0 110px rgba(239,68,68,0.62)'
                : 'inset 0 0 85px rgba(14,165,233,0.45)',
          }}
        />
      )}

      {/* Directional Red Damage Arc Indicator */}
      {hud.damageIndicatorTime > 0 && hud.damageDirAngle !== null && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="w-56 h-56 relative"
            style={{ transform: `rotate(${hud.damageDirAngle}deg)` }}
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-3 rounded-full bg-gradient-to-b from-red-500 via-red-500/80 to-transparent shadow-[0_0_16px_rgba(239,68,68,0.95)]" />
          </div>
        </div>
      )}

      {/* TOP-LEFT: Mini-map & Zone Status */}
      <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-auto">
        <div className="rounded-lg border border-white/15 bg-[#0b0f17]/90 p-1.5 shadow-xl">
          <canvas
            ref={miniCanvasRef}
            width={142}
            height={142}
            onClick={onOpenMap}
            className="rounded cursor-pointer block"
            title="Click or press M for Tactical Map"
          />
          {hud.mode !== 'training' ? (
            <div className="mt-1.5 px-1 flex items-center justify-between text-[11px] font-mono-num">
              <span
                className={
                  hud.outsideZone
                    ? 'text-red-400 font-bold'
                    : hud.zoneShrinking
                      ? 'text-cyan-400 font-bold'
                      : 'text-slate-300'
                }
              >
                {hud.outsideZone
                  ? 'OUTSIDE ZONE'
                  : hud.zoneShrinking
                    ? `SHRINKING P${hud.zonePhase}`
                    : `ZONE P${hud.zonePhase}`}
              </span>
              <span className="text-white font-bold">
                {formatTime(hud.zoneTimer)}
              </span>
            </div>
          ) : (
            <div className="mt-1.5 px-1 text-[11px] font-mono-num text-amber-400 text-center">
              TRAINING ARENA
            </div>
          )}
        </div>

        {/* Kill Feed */}
        <div className="space-y-1 max-w-[250px] pointer-events-none">
          {hud.killFeed.map((kf) => (
            <div
              key={kf.id}
              className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                kf.isPlayerInvolved
                  ? 'bg-amber-500/25 border border-amber-500/40 text-amber-100'
                  : 'bg-black/65 text-slate-300'
              }`}
            >
              <span className="font-bold text-white">{kf.killer}</span>{' '}
              <span className="text-slate-400">[{kf.weapon}]</span>{' '}
              <span className="font-bold text-red-300">{kf.victim}</span>
            </div>
          ))}
        </div>
      </div>

      {/* TOP-RIGHT: Match Counters, Camera Controls & Menu Buttons */}
      <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg border border-white/15 bg-[#0b0f17]/90 text-xs font-mono-num">
            <div className="flex items-center gap-1.5 text-slate-200">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-bold text-white">{hud.aliveCount}</span>
              <span className="text-slate-400">Alive</span>
            </div>
            <span className="text-white/15">|</span>
            <div className="flex items-center gap-1.5 text-slate-200">
              <Skull className="w-3.5 h-3.5 text-red-400" />
              <span className="font-bold text-white">
                {hud.mode === 'training' ? hud.trainingHits : hud.kills}
              </span>
              <span className="text-slate-400">
                {hud.mode === 'training' ? 'Hits' : 'Kills'}
              </span>
            </div>
            <span className="text-white/15">|</span>
            <div className="text-slate-200 font-bold">
              {formatTime(hud.survivalTime)}
            </div>
          </div>

          <button
            onClick={onOpenEmoteWheel}
            className={`p-2 rounded-lg border transition-colors ${
              showEmoteWheel
                ? 'border-amber-500 bg-amber-500 text-slate-950'
                : 'border-white/15 bg-[#0b0f17]/90 text-slate-200 hover:text-amber-400 hover:border-amber-500/40'
            }`}
            title="Emote Wheel (T or B)"
          >
            <Smile className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenMap}
            className="p-2 rounded-lg border border-white/15 bg-[#0b0f17]/90 text-slate-200 hover:text-amber-400 hover:border-amber-500/40 transition-colors"
            title="Map (M)"
          >
            <MapIcon className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenInventory}
            className="p-2 rounded-lg border border-white/15 bg-[#0b0f17]/90 text-slate-200 hover:text-amber-400 hover:border-amber-500/40 transition-colors"
            title="Inventory (Tab)"
          >
            <Backpack className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenPause}
            className="p-2 rounded-lg border border-white/15 bg-[#0b0f17]/90 text-slate-200 hover:text-amber-400 hover:border-amber-500/40 transition-colors"
            title="Pause (Esc)"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Zoom & Shoulder Aim Quick Controls */}
        {hud.phase === 'combat' && (
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              onClick={() => engine?.adjustCameraZoom(-0.14)}
              className="p-1.5 rounded-lg border border-white/15 bg-[#0b0f17]/88 text-slate-200 hover:border-amber-400"
              title="Camera Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => engine?.adjustCameraZoom(0.14)}
              className="p-1.5 rounded-lg border border-white/15 bg-[#0b0f17]/88 text-slate-200 hover:border-amber-400"
              title="Camera Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => engine?.toggleShoulderSide()}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#0b0f17]/88 text-[11px] font-mono-num text-slate-200 hover:border-amber-400"
              title="Switch Shoulder Camera (V)"
            >
              CAM {hud.shoulderSide === 1 ? 'R' : 'L'} (V)
            </button>
            <button
              onClick={() => engine?.toggleSprintLock()}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-display font-bold transition-colors ${
                hud.sprintLocked || hud.isSprinting
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                  : 'border-white/15 bg-[#0b0f17]/88 text-slate-200 hover:border-white/40'
              }`}
              title="Toggle Auto-Sprint (Shift)"
            >
              SPRINT
            </button>
          </div>
        )}

        {!showMobile &&
          !hud.pointerLocked &&
          hud.phase === 'combat' &&
          !showPause &&
          !showMap &&
          !showInventory &&
          !showEmoteWheel &&
          !matchResult && (
            <div className="px-3 py-1 rounded bg-black/75 border border-white/10 text-[11px] text-slate-300">
              Click battlefield to aim · E: Door / Loot · F: Grenade · Z: Gloo Preview
            </div>
          )}
      </div>

      {/* ACTIVE EMOTE QUICK-CHAT INDICATOR */}
      {hud.activeEmote && !matchResult && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="min-w-[210px] rounded-xl border border-white/20 bg-[#0b0f17]/95 px-4 py-2.5 shadow-2xl">
            <div className="flex items-center gap-2.5">
              {(() => {
                const Icon = getEmoteIcon(hud.activeEmote.id);
                return (
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${hud.activeEmote.color}25`,
                      border: `1px solid ${hud.activeEmote.color}`,
                      color: hud.activeEmote.color,
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                );
              })()}
              <div>
                <div
                  className="font-display text-xs font-bold uppercase tracking-wider"
                  style={{ color: hud.activeEmote.color }}
                >
                  {hud.activeEmote.label}
                </div>
                <div className="text-xs font-semibold text-white">
                  "{hud.activeEmote.quickChat}"
                </div>
              </div>
            </div>
            <div className="mt-2 h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, hud.activeEmoteProgress * 100))}%`,
                  backgroundColor: hud.activeEmote.color,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* CENTER: Crosshair, Hitmarker & Gold Headshot Feedback */}
      {hud.phase === 'combat' && !showMap && !showInventory && !showPause && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className={`relative flex items-center justify-center transition-transform duration-75 ${
              hud.isAds ? 'scale-75' : 'scale-100'
            }`}
          >
            <div className="w-2.5 h-[2px] bg-white/90 -translate-x-2.5 shadow" />
            <div className="w-2.5 h-[2px] bg-white/90 translate-x-2.5 shadow" />
            <div className="h-2.5 w-[2px] bg-white/90 -translate-y-2.5 absolute shadow" />
            <div className="h-2.5 w-[2px] bg-white/90 translate-y-2.5 absolute shadow" />
            <div className="w-1 h-1 rounded-full bg-amber-400 absolute" />

            {(hud.hitMarkerTime > 0 || hud.headshotMarkerTime > 0) && (
              <div className="absolute w-7 h-7 flex items-center justify-center">
                <div
                  className={`w-6 h-[2.5px] rotate-45 absolute ${
                    hud.headshotMarkerTime > 0 ? 'bg-amber-400' : 'bg-red-500'
                  }`}
                />
                <div
                  className={`w-6 h-[2.5px] -rotate-45 absolute ${
                    hud.headshotMarkerTime > 0 ? 'bg-amber-400' : 'bg-red-500'
                  }`}
                />
              </div>
            )}
          </div>

          {hud.headshotMarkerTime > 0 && (
            <div className="absolute -translate-y-9 px-2 py-0.5 rounded bg-amber-500/90 text-slate-950 font-display text-[10px] font-bold tracking-wider">
              HEADSHOT!
            </div>
          )}

          {hud.glooPreviewActive && (
            <div className="absolute translate-y-10 px-3 py-1 rounded bg-cyan-500/90 text-slate-950 font-display text-[11px] font-bold">
              GLOO PREVIEW ACTIVE · Click SHOOT or G to Place
            </div>
          )}

          {hud.reloading && (
            <div className="absolute translate-y-12 px-3 py-1 rounded bg-black/80 border border-amber-500/40 text-xs font-mono-num text-amber-300">
              Reloading {Math.round(hud.reloadProgress * 100)}%
            </div>
          )}
        </div>
      )}

      {/* Aircraft / Parachute Banner */}
      {(hud.phase === 'aircraft' ||
        hud.phase === 'skydiving' ||
        hud.phase === 'parachute') && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto">
          <div className="px-5 py-2.5 rounded-xl border border-amber-500/50 bg-[#0b0f17]/90 text-center shadow-xl">
            <div className="font-display text-sm font-bold text-amber-400">
              {hud.phase === 'aircraft'
                ? 'AIRCRAFT DEPLOYMENT'
                : hud.phase === 'skydiving'
                  ? `FREEFALL · ALTITUDE ${hud.altitude}m`
                  : `PARACHUTE GLIDE · ALTITUDE ${hud.altitude}m`}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {hud.phase === 'aircraft'
                ? 'Press SPACE or click Jump to drop onto the island'
                : hud.phase === 'skydiving'
                  ? 'Steer with WASD · Press SPACE to deploy parachute early'
                  : 'Land near buildings & enter houses to collect supplies'}
            </div>
            {hud.phase === 'aircraft' && (
              <button
                onClick={() => engine?.jumpFromAircraft()}
                className="mt-2 px-5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs tracking-wide"
              >
                JUMP NOW (SPACE)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive Prompts: Nearby Door (E) & Nearby Loot (E) */}
      {hud.phase === 'combat' &&
        (hud.nearbyDoor || hud.nearbyLoot.length > 0) && (
          <div className="absolute bottom-40 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
            {hud.nearbyDoor && (
              <button
                onClick={() => engine?.toggleNearestDoor()}
                className="px-4 py-2 rounded-lg border border-cyan-400/60 bg-[#0b0f17]/92 hover:bg-cyan-500/20 text-xs font-semibold text-white shadow-lg flex items-center gap-2"
              >
                <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 font-mono-num font-bold">
                  E
                </span>
                <DoorOpen className="w-3.5 h-3.5 text-cyan-300" />
                <span>{hud.nearbyDoor.isOpen ? 'Close Door' : 'Open Door'}</span>
              </button>
            )}

            {hud.nearbyLoot.length > 0 && (
              <button
                onClick={() => engine?.collectNearestLoot()}
                className="px-4 py-2 rounded-lg border border-amber-500/60 bg-[#0b0f17]/92 hover:bg-amber-500/20 text-xs font-semibold text-white shadow-lg flex items-center gap-2"
              >
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-mono-num font-bold">
                  E
                </span>
                <span>Collect {hud.nearbyLoot[0].name}</span>
                <span className="text-slate-400">
                  ({hud.nearbyLoot[0].subLabel})
                </span>
              </button>
            )}
          </div>
        )}

      {/* BOTTOM HUD: 200 HP, Armour, Medkit (+75), Small Kit (+30), Repair (+65), Grenade, Gloo & 2-Gun Slots */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(640px,94vw)] flex flex-col gap-2 pointer-events-auto">
        <div className="flex items-stretch gap-2">
          <div className="flex-1 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((slotIdx) => {
              const w = hud.slots[slotIdx];
              const active = hud.activeSlot === slotIdx;
              const slotLabel =
                slotIdx === 0 ? 'GUN 1' : slotIdx === 1 ? 'GUN 2' : 'SIDEARM';
              return (
                <button
                  key={slotIdx}
                  onClick={() => engine?.switchWeaponSlot(slotIdx)}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'border-amber-500 bg-[#141b29]/95 text-white'
                      : 'border-white/10 bg-[#0b0f17]/85 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-num">
                    <span>
                      {slotIdx + 1} · {slotLabel}
                    </span>
                    {w && (
                      <span className="text-amber-400">{w.spec.ammoType}</span>
                    )}
                  </div>
                  <div className="font-display text-xs font-bold truncate mt-0.5">
                    {w ? w.spec.name : 'Empty'}
                  </div>
                  {w && (
                    <div className="font-mono-num text-[11px] text-slate-300 mt-0.5">
                      {w.ammoInMag} /{' '}
                      {hud.mode === 'training'
                        ? '∞'
                        : hud.ammoReserve[w.spec.ammoType]}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => engine?.swapPrimaryGuns()}
            className="px-3 rounded-lg border border-amber-500/45 bg-[#0b0f17]/90 hover:bg-amber-500/20 text-amber-300 flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors"
            title="Quick Change Between Gun 1 & Gun 2 (Q)"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span className="font-mono-num text-[10px] font-bold">Q SWAP</span>
          </button>
        </div>

        {/* Vitals & Tactical Supplies Row */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-2.5 rounded-xl border border-white/15 bg-[#0b0f17]/92">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => engine?.useMedkit()}
              className="px-2 py-1.5 rounded bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-[11px] font-mono-num text-red-200 flex items-center gap-1"
              title="Medkit +75 HP (H or 4)"
            >
              <Heart className="w-3.5 h-3.5 text-red-400" />
              <span>{hud.medkits}</span>
            </button>
            <button
              onClick={() => engine?.useBandage()}
              className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-mono-num text-slate-200"
              title="Small Health Kit +30 HP (5)"
            >
              +{hud.bandages}
            </button>
            <button
              onClick={() => engine?.useRepairKit()}
              className="px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-500/40 text-[11px] font-mono-num text-sky-200 flex items-center gap-1"
              title="Armour Repair Kit +65 Armour (7)"
            >
              <Wrench className="w-3.5 h-3.5 text-sky-400" />
              <span>{hud.repairKits}</span>
            </button>
            <button
              onClick={() => engine?.throwGrenade()}
              className="px-2 py-1.5 rounded bg-lime-500/20 hover:bg-lime-500/35 border border-lime-500/40 text-[11px] font-mono-num text-lime-200 flex items-center gap-1"
              title="Throw Frag Grenade (F or 6)"
            >
              <Bomb className="w-3.5 h-3.5 text-lime-400" />
              <span>{hud.mode === 'training' ? '∞' : hud.grenades}</span>
            </button>
          </div>

          {/* 200 HP & Armour Bars */}
          <div className="flex-1 min-w-[160px] space-y-1.5">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <div className="flex-1 h-2 bg-black/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{
                    width: `${hud.maxArmour > 0 ? Math.min(100, (hud.armour / hud.maxArmour) * 100) : 0}%`,
                  }}
                />
              </div>
              <span className="w-14 text-right text-[11px] font-mono-num text-sky-300">
                {hud.armour}/{hud.maxArmour}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="flex-1 h-2.5 bg-black/60 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.health < 55 ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.min(100, (hud.health / hud.maxHealth) * 100)}%`,
                  }}
                />
              </div>
              <span className="w-14 text-right text-xs font-mono-num font-bold text-white">
                {hud.health}/{hud.maxHealth}
              </span>
            </div>
          </div>

          {activeWeapon && (
            <div className="pl-2 border-l border-white/10 text-right shrink-0">
              <div className="font-mono-num text-lg font-bold text-white leading-none">
                {activeWeapon.ammoInMag}
              </div>
              <div className="font-mono-num text-[11px] text-slate-400 mt-0.5">
                {hud.mode === 'training'
                  ? '∞'
                  : hud.ammoReserve[activeWeapon.spec.ammoType]}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TOUCH JOYSTICK & AIM PAD (MOBILE) */}
      {showMobile && !showMap && !showInventory && !showPause && !matchResult && (
        <>
          <div
            className="absolute bottom-36 left-5 w-28 h-28 rounded-full border-2 border-white/25 bg-black/40 pointer-events-auto touch-none flex items-center justify-center"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              joyTouchId.current = t.identifier;
              const rect = e.currentTarget.getBoundingClientRect();
              joyCenter.current = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              };
            }}
            onTouchMove={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === joyTouchId.current) {
                  const dx = t.clientX - joyCenter.current.x;
                  const dy = t.clientY - joyCenter.current.y;
                  const maxR = 42;
                  const d = Math.hypot(dx, dy);
                  const clamped = d > maxR ? maxR / d : 1;
                  const nx = (dx * clamped) / maxR;
                  const ny = (dy * clamped) / maxR;
                  setJoyOffset({ x: dx * clamped, y: dy * clamped });
                  engine?.setTouchMove(nx, ny);
                }
              }
            }}
            onTouchEnd={() => {
              joyTouchId.current = null;
              setJoyOffset({ x: 0, y: 0 });
              engine?.setTouchMove(0, 0);
            }}
          >
            <div
              className="w-11 h-11 rounded-full bg-amber-500/80 border border-white/50"
              style={{
                transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)`,
              }}
            />
          </div>

          <div
            className="absolute top-20 right-0 bottom-40 left-1/2 pointer-events-auto touch-none"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              aimTouchId.current = t.identifier;
              aimLast.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === aimTouchId.current) {
                  const dx = t.clientX - aimLast.current.x;
                  const dy = t.clientY - aimLast.current.y;
                  aimLast.current = { x: t.clientX, y: t.clientY };
                  engine?.addTouchAim(dx, dy);
                }
              }
            }}
            onTouchEnd={() => {
              aimTouchId.current = null;
            }}
          />
        </>
      )}

      {/* TACTICAL ACTION BUTTONS: SHOOT, JUMP, SIT, GLOO WALL + PREVIEW, GRENADE, 2-GUN, EMOTE */}
      {!showMap && !showInventory && !showPause && !matchResult && (
        <div className="absolute bottom-36 right-3 lg:bottom-4 lg:right-4 flex flex-col items-end gap-2 pointer-events-auto z-20">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenEmoteWheel}
              className={`h-10 px-2.5 rounded-full border text-[11px] font-display font-bold flex items-center gap-1 transition-colors ${
                showEmoteWheel
                  ? 'bg-amber-500 text-slate-950 border-white'
                  : 'bg-[#0b0f17]/88 text-white border-white/25 hover:border-amber-400'
              }`}
              title="Emote Wheel (T)"
            >
              <Smile className="w-3.5 h-3.5" />
              <span>EMOTE</span>
            </button>
            <button
              onClick={() => engine?.swapPrimaryGuns()}
              className="h-10 px-2.5 rounded-full bg-[#0b0f17]/88 border border-amber-500/45 hover:border-amber-400 text-amber-300 text-[11px] font-display font-bold flex items-center gap-1 transition-colors"
              title="Change 2 Guns (Q)"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>2 GUN</span>
            </button>
            <button
              onClick={() => engine?.toggleGlooPreview()}
              className={`h-10 px-2.5 rounded-full border text-[10px] font-display font-bold flex items-center gap-1 transition-colors ${
                hud.glooPreviewActive
                  ? 'bg-cyan-400 text-slate-950 border-white'
                  : 'bg-[#0b0f17]/88 text-cyan-300 border-cyan-500/40 hover:border-cyan-300'
              }`}
              title="Toggle Gloo Wall Preview (Z)"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>PREVIEW</span>
            </button>
            <button
              onClick={() => engine?.toggleAds()}
              className={`w-10 h-10 rounded-full border text-[10px] font-bold transition-colors ${
                hud.isAds
                  ? 'bg-amber-500 text-slate-950 border-white'
                  : 'bg-[#0b0f17]/88 text-white border-white/25 hover:border-white/50'
              }`}
              title="Aim Down Sights (Right Click)"
            >
              ADS
            </button>
            <button
              onClick={() => engine?.triggerReload()}
              className="w-10 h-10 rounded-full bg-[#0b0f17]/88 border border-white/25 hover:border-white/50 text-white text-[10px] font-bold transition-colors"
              title="Reload (R)"
            >
              RLD
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => engine?.throwGrenade()}
              disabled={hud.mode !== 'training' && hud.grenades <= 0}
              className={`relative w-12 h-12 rounded-full border text-[10px] font-display font-bold flex flex-col items-center justify-center transition-colors ${
                hud.mode === 'training' || hud.grenades > 0
                  ? 'bg-lime-700/80 hover:bg-lime-600 border-lime-300 text-white'
                  : 'bg-black/60 border-white/15 text-slate-500 cursor-not-allowed'
              }`}
              title="Throw Frag Grenade (F)"
            >
              <Bomb className="w-4 h-4" />
              <span>FRAG</span>
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-[#0b0f17] border border-lime-400 text-[9px] font-mono-num text-lime-300">
                {hud.mode === 'training' ? '∞' : hud.grenades}
              </span>
            </button>

            <button
              onClick={() => engine?.deployGlooWall()}
              disabled={hud.mode !== 'training' && hud.glooWalls <= 0}
              className={`relative w-12 h-12 rounded-full border-2 text-[10px] font-display font-bold flex flex-col items-center justify-center transition-colors ${
                hud.mode === 'training' || hud.glooWalls > 0
                  ? 'bg-cyan-600/85 hover:bg-cyan-500 border-cyan-300 text-white shadow-lg'
                  : 'bg-black/60 border-white/15 text-slate-500 cursor-not-allowed'
              }`}
              title="Place Gloo Wall (G)"
            >
              <Shield className="w-4 h-4" />
              <span>GLOO</span>
              <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-[#0b0f17] border border-cyan-400 text-[9px] font-mono-num text-cyan-300">
                {hud.mode === 'training' ? '∞' : hud.glooWalls}
              </span>
            </button>

            <button
              onClick={() => engine?.triggerCrouch()}
              className={`w-12 h-12 rounded-full border text-[11px] font-display font-bold flex flex-col items-center justify-center transition-colors ${
                hud.isCrouching
                  ? 'bg-cyan-500 text-slate-950 border-white'
                  : 'bg-[#0b0f17]/88 text-white border-white/25 hover:border-white/50'
              }`}
              title="Sit / Crouch (C)"
            >
              <span>SIT</span>
            </button>

            <button
              onClick={() => engine?.triggerJump()}
              className="w-12 h-12 rounded-full bg-[#0b0f17]/88 border border-white/25 hover:border-amber-400 text-white text-[11px] font-display font-bold flex flex-col items-center justify-center transition-colors"
              title="Jump / Drop (Space)"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>JUMP</span>
            </button>

            <button
              onTouchStart={(e) => {
                e.preventDefault();
                engine?.setTouchFire(true);
              }}
              onTouchEnd={() => engine?.setTouchFire(false)}
              onTouchCancel={() => engine?.setTouchFire(false)}
              onMouseDown={() => engine?.setTouchFire(true)}
              onMouseUp={() => engine?.setTouchFire(false)}
              onMouseLeave={() => engine?.setTouchFire(false)}
              className="w-16 h-16 rounded-full bg-red-600/90 hover:bg-red-500 active:scale-95 border-2 border-white/70 text-white font-display font-bold text-xs shadow-xl flex flex-col items-center justify-center transition-transform"
              title="Shoot (Left Click)"
            >
              <Crosshair className="w-4 h-4 mb-0.5" />
              <span>SHOOT</span>
            </button>
          </div>
        </div>
      )}

      {/* TACTICAL EMOTE WHEEL OVERLAY (T / B) */}
      {showEmoteWheel && !matchResult && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 pointer-events-auto"
          onClick={onCloseEmoteWheel}
        >
          <div
            className="relative w-80 h-80 rounded-full border border-white/20 bg-[#0b0f17]/95 shadow-2xl flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute inset-6 rounded-full border border-white/10 pointer-events-none" />

            {EMOTES.map((emote, idx) => {
              const angle = ((idx * 60 - 90) * Math.PI) / 180;
              const radius = 108;
              const tx = Math.cos(angle) * radius;
              const ty = Math.sin(angle) * radius;
              const Icon = getEmoteIcon(emote.id);
              return (
                <button
                  key={emote.id}
                  onClick={() => {
                    engine?.triggerEmote(emote.id);
                    onCloseEmoteWheel();
                  }}
                  style={{
                    transform: `translate(${tx}px, ${ty}px)`,
                  }}
                  className="absolute w-24 py-2 px-1.5 rounded-xl border border-white/15 bg-[#151c29] hover:bg-[#1e293b] hover:border-amber-400 transition-colors flex flex-col items-center text-center shadow-lg"
                >
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center mb-1"
                    style={{
                      backgroundColor: `${emote.color}22`,
                      color: emote.color,
                      border: `1px solid ${emote.color}88`,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="font-display text-[11px] font-bold text-white leading-tight">
                    {emote.label}
                  </div>
                  <div className="text-[9px] text-slate-400 truncate max-w-full">
                    [{idx + 1}] {emote.quickChat}
                  </div>
                </button>
              );
            })}

            <button
              onClick={onCloseEmoteWheel}
              className="w-20 h-20 rounded-full border border-white/20 bg-[#141b29] hover:bg-white/10 text-slate-200 flex flex-col items-center justify-center gap-0.5 shadow-inner"
            >
              <X className="w-4 h-4 text-amber-400" />
              <span className="font-display text-[10px] font-bold">CLOSE</span>
              <span className="text-[9px] text-slate-400">(T / B)</span>
            </button>
          </div>
        </div>
      )}

      {/* TACTICAL MAP MODAL (M) */}
      {showMap && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4 pointer-events-auto">
          <div className="rounded-xl border border-white/15 bg-[#10151f] p-4 max-w-xl w-full flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-bold text-white">
                Island Tactical Map
              </h3>
              <button
                onClick={onCloseMap}
                className="px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                Close (M)
              </button>
            </div>
            <canvas
              ref={fullMapCanvasRef}
              width={460}
              height={460}
              className="rounded-lg border border-white/10 max-w-full h-auto"
            />
            <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs text-slate-300">
              <span className="text-amber-400">● Your Position</span>
              <span className="text-red-400">■ Supply Airdrop</span>
              <span className="text-sky-400">○ Safe Zone</span>
              <span className="text-white">◌ Next Zone</span>
            </div>
          </div>
        </div>
      )}

      {/* INVENTORY MODAL (Tab) */}
      {showInventory && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4 pointer-events-auto">
          <div className="rounded-xl border border-white/15 bg-[#10151f] p-6 max-w-2xl w-full space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-lg font-bold text-white">
                Tactical Loadout & Backpack (Lv.{hud.backpackLevel})
              </h3>
              <button
                onClick={onCloseInventory}
                className="px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                Close (Tab)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hud.slots.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-white/10 bg-[#151c29]"
                >
                  <div className="text-[11px] text-slate-400">
                    Slot {idx + 1}
                  </div>
                  <div className="font-display font-bold text-white mt-0.5">
                    {s ? s.spec.name : 'Empty'}
                  </div>
                  {s && (
                    <div className="mt-2 space-y-1 text-[11px] text-slate-300">
                      <div>Mag: {s.ammoInMag} rounds</div>
                      <div>Optic: {s.hasOptic ? '2x Holo' : 'Iron Sights'}</div>
                      <div>
                        Magazine: {s.hasExtMag ? 'Extended' : 'Standard'}
                      </div>
                      <div>
                        Muzzle: {s.hasCompensator ? 'Compensator' : 'None'}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-5 gap-2">
              {(['5.56mm', '.338', '12G', '9mm', '.45'] as AmmoType[]).map(
                (at) => (
                  <div
                    key={at}
                    className="p-2.5 rounded-lg border border-white/10 bg-[#151c29] text-center"
                  >
                    <div className="text-[11px] text-slate-400">{at}</div>
                    <div className="font-mono-num font-bold text-white text-sm mt-0.5">
                      {hud.ammoReserve[at]}
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs text-slate-300">
              <span>
                HP: {hud.health}/{hud.maxHealth} · Armour: {hud.armour}/{hud.maxArmour} (Lv.{hud.armorLevel})
              </span>
              <span>
                Medkits: {hud.medkits} · Small Kits: {hud.bandages} · Repair Kits: {hud.repairKits} · Grenades: {hud.mode === 'training' ? '∞' : hud.grenades} · Gloo: {hud.mode === 'training' ? '∞' : hud.glooWalls}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MENU (Esc) */}
      {showPause && !matchResult && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 pointer-events-auto">
          <div className="rounded-xl border border-white/15 bg-[#10151f] p-6 max-w-sm w-full space-y-4 text-center">
            <h3 className="font-display text-2xl font-bold text-white">
              Match Paused
            </h3>
            <div className="text-xs text-slate-400 space-y-1 text-left bg-[#151c29] p-3 rounded-lg border border-white/10">
              <div>WASD: Move · Shift: Sprint · C: Sit / Crouch</div>
              <div>Space: Jump / Drop · E: Open Door / Collect Loot</div>
              <div>Left Click: Shoot · Right Click: Aim (ADS)</div>
              <div>R: Reload · Q: Swap 2 Guns · V: Shoulder Camera</div>
              <div>G: Place Gloo · Z: Gloo Preview · F: Frag Grenade</div>
              <div>H/5/7: Medkit / Small Kit / Armour Repair · T: Emotes</div>
              <div>Tab: Inventory · M: Tactical Map · Esc: Pause</div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={onResume}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" /> Resume Match
              </button>
              <button
                onClick={onExitToLobby}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-display font-bold text-sm"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MATCH ENDING / GAME OVER SCREEN */}
      {matchResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 pointer-events-auto">
          <div className="rounded-2xl border border-white/15 bg-[#10151f] p-7 max-w-md w-full text-center shadow-2xl">
            <div
              className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${
                matchResult.victory
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-red-500/20 text-red-400 border border-red-500/40'
              }`}
            >
              {matchResult.victory ? (
                <Trophy className="w-7 h-7" />
              ) : (
                <Crosshair className="w-7 h-7" />
              )}
            </div>

            <div className="text-xs font-mono-num text-slate-400">
              RANK #{matchResult.placement}
            </div>
            <h2 className="font-display text-3xl font-bold text-white mt-1">
              {matchResult.victory ? 'LAST SURVIVOR!' : 'ELIMINATED'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {matchResult.victory
                ? 'You outlasted every opponent in the Last Zone.'
                : 'Better luck on your next island deployment.'}
            </p>

            <div className="grid grid-cols-2 gap-3 my-6 text-left">
              <div className="p-3 rounded-lg bg-[#151c29] border border-white/10">
                <div className="text-[11px] text-slate-400">Survival Time</div>
                <div className="font-display text-xl font-bold font-mono-num text-white">
                  {formatTime(matchResult.survivalTime)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#151c29] border border-white/10">
                <div className="text-[11px] text-slate-400">Eliminations</div>
                <div className="font-display text-xl font-bold font-mono-num text-white">
                  {matchResult.kills}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#151c29] border border-white/10">
                <div className="text-[11px] text-slate-400">Damage Dealt</div>
                <div className="font-display text-xl font-bold font-mono-num text-white">
                  {matchResult.damageDealt}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#151c29] border border-white/10">
                <div className="text-[11px] text-slate-400">Rewards Earned</div>
                <div className="font-mono-num text-sm font-bold text-amber-400">
                  +{matchResult.earnedCoins} Coins · +{matchResult.earnedXp} XP
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onPlayAgain(hud.mode)}
                className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <button
                onClick={onExitToLobby}
                className="flex-1 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-display font-bold text-sm"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
