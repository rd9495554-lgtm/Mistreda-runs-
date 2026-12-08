import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Footprints,
  Home,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Skull,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import {
  MISTREDA_GIF_URL,
  MistredaGameEngine,
} from './game/MistredaGameEngine';
import { MistredaPose } from './game/characters';
import { loadSettings, saveSettings } from './game/storage';
import {
  FloatingPopup,
  GamePhase,
  GameSettings,
  HudSnapshot,
} from './game/types';

const PREVIEW_POSES: { id: MistredaPose; label: string }[] = [
  { id: 'run', label: 'RUN' },
  { id: 'jump', label: 'JUMP' },
  { id: 'slide', label: 'SLIDE' },
  { id: 'idle', label: 'IDLE' },
];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MistredaGameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('menu');
  const [previewPose, setPreviewPose] = useState<MistredaPose>('run');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);

  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    coins: 0,
    distance: 0,
    bestScore: 0,
    totalCoins: 0,
    dangerLevel: 0,
    speedMultiplier: 1.0,
    stageIndex: 0,
    stageName: 'Morning Temple Ruins',
    isNewBest: false,
    hitFlash: 0,
    stumbleMessage: null,
  });

  useEffect(() => {
    const touchCapable =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touchCapable);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new MistredaGameEngine(mount, settings, {
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        if (nextPhase === 'preview') {
          setPreviewPose('run');
        }
        if (nextPhase !== 'playing') {
          setPopups([]);
        }
      },
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onFloatingPopup: (popup) => {
        setPopups((prev) => [...prev.slice(-8), popup]);
        window.setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popup.id));
        }, 720);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const soundOn = settings.musicEnabled || settings.sfxEnabled;
  const toggleGlobalSound = () => {
    const nextState = !soundOn;
    updateSettings({ musicEnabled: nextState, sfxEnabled: nextState });
  };

  const showTouchButtons =
    settings.touchControlsMode === 'always' ||
    (settings.touchControlsMode === 'auto' && isTouchDevice);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1f1a] font-sans text-amber-50 select-none">
      {/* Isolated WebGL Viewport */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Danger / Collision Screen Vignette */}
      {phase === 'playing' && (hud.dangerLevel > 0 || hud.hitFlash > 0.05) && (
        <div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
          style={{
            boxShadow: 'inset 0 0 95px 32px rgba(220, 38, 38, 0.78)',
            opacity: Math.max(hud.hitFlash, hud.dangerLevel * 0.65),
          }}
        />
      )}

      {/* Floating +10 Coin Score Popups */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {popups.map((p) => (
            <div
              key={p.id}
              className="coin-popup absolute text-xl font-black tracking-wide text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
              style={{ left: p.x, top: p.y }}
            >
              {p.text}
            </div>
          ))}
        </div>
      )}

      {/* ==================== MAIN MENU ==================== */}
      {phase === 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          {/* Top Bar: Title Lockup + Stats */}
          <div className="flex flex-col items-center gap-2 pt-1 sm:pt-3">
            {/* Bespoke SVG Title Lockup */}
            <svg
              viewBox="0 0 640 135"
              className="w-full max-w-[460px] drop-shadow-[0_8px_18px_rgba(0,0,0,0.75)]"
              aria-label="MISTREDA RUNS"
            >
              <defs>
                <linearGradient id="titleGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff3b0" />
                  <stop offset="45%" stopColor="#f7b731" />
                  <stop offset="100%" stopColor="#b86b09" />
                </linearGradient>
                <linearGradient id="titleRed" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#ef4444" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              <rect
                x="56"
                y="14"
                width="528"
                height="106"
                rx="18"
                fill="rgba(9, 28, 22, 0.84)"
                stroke="#f5b82e"
                strokeWidth="3"
              />
              <text
                x="320"
                y="68"
                textAnchor="middle"
                fontFamily="system-ui, -apple-system, sans-serif"
                fontWeight="900"
                fontSize="50"
                letterSpacing="5"
                fill="url(#titleGold)"
              >
                MISTREDA
              </text>
              <rect x="200" y="79" width="240" height="4" rx="2" fill="url(#titleRed)" />
              <text
                x="320"
                y="108"
                textAnchor="middle"
                fontFamily="system-ui, -apple-system, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="12"
                fill="#fef3c7"
              >
                RUNS
              </text>
            </svg>

            {/* Compact Best Score & Banked Coins */}
            <div className="flex items-center gap-3 rounded-xl border border-amber-400/30 bg-[#0c241d]/90 px-4 py-1.5 text-xs font-bold shadow-lg sm:text-sm">
              <span className="flex items-center gap-1.5 text-amber-300 tabular-nums">
                <Trophy className="h-4 w-4 text-amber-400" />
                BEST: {hud.bestScore}
              </span>
              <span className="h-3.5 w-px bg-amber-400/30" />
              <span className="flex items-center gap-1.5 text-yellow-300 tabular-nums">
                <Coins className="h-4 w-4 text-yellow-400" />
                COINS: {hud.totalCoins}
              </span>
            </div>
          </div>

          {/* Bottom Menu Action Cluster (keeps Mistreda visible in center!) */}
          <div className="pointer-events-auto mx-auto flex w-full max-w-md flex-col items-center gap-2.5 pb-2">
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 px-6 py-4 text-xl font-black tracking-wider text-emerald-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <Play className="h-6 w-6 fill-emerald-950" />
              START GAME
            </button>

            <div className="grid w-full grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.enterCharacterPreview()}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-300/30 bg-[#0d2820]/95 px-2 py-2.5 text-xs font-bold text-amber-100 shadow-lg transition hover:border-amber-300/70 hover:bg-[#13382d] active:scale-95"
              >
                <User className="h-4 w-4 text-amber-400" />
                <span>CHARACTER</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-300/30 bg-[#0d2820]/95 px-2 py-2.5 text-xs font-bold text-amber-100 shadow-lg transition hover:border-amber-300/70 hover:bg-[#13382d] active:scale-95"
              >
                <Settings className="h-4 w-4 text-amber-400" />
                <span>SETTINGS</span>
              </button>

              <button
                type="button"
                onClick={toggleGlobalSound}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-300/30 bg-[#0d2820]/95 px-2 py-2.5 text-xs font-bold text-amber-100 shadow-lg transition hover:border-amber-300/70 hover:bg-[#13382d] active:scale-95"
              >
                {soundOn ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                )}
                <span>{soundOn ? 'SOUND ON' : 'SOUND OFF'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <PWAInstallButton />
            </div>

            <p className="text-center text-[11px] font-semibold tracking-wide text-amber-100/80 drop-shadow">
              Swipe or Arrow Keys / WASD · Space Jump · S/Down Slide · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* ==================== ARTICULATED 2D CHARACTER PREVIEW ==================== */}
      {phase === 'preview' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          {/* Top Bar */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => engineRef.current?.enterMenu()}
              className="flex items-center gap-2 rounded-xl border border-amber-300/40 bg-[#0d2820]/95 px-4 py-2 text-sm font-bold text-amber-100 whitespace-nowrap shadow-lg transition hover:bg-[#143a2f]"
            >
              <ArrowLeft className="h-4 w-4" />
              HOME
            </button>
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-[#0d2820]/95 p-1.5 shadow-lg">
              {PREVIEW_POSES.map((pose) => {
                const active = previewPose === pose.id;
                return (
                  <button
                    key={pose.id}
                    type="button"
                    onClick={() => {
                      setPreviewPose(pose.id);
                      engineRef.current?.setPreviewPose(pose.id);
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-black tracking-wider whitespace-nowrap transition ${
                      active
                        ? 'bg-amber-400 text-emerald-950 shadow'
                        : 'text-amber-100 hover:bg-white/10'
                    }`}
                  >
                    {pose.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Comparison Card (Animated GIF Reference + Specs + Start CTA) */}
          <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl border border-amber-400/35 bg-[#0b231c]/95 p-4 shadow-2xl">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <img
                  src={MISTREDA_GIF_URL}
                  alt="Uploaded Running Mistreda Character"
                  className="h-24 w-20 shrink-0 rounded-xl border-2 border-amber-400/60 bg-emerald-950 object-contain p-0.5 shadow-md"
                />
                <div className="text-xs leading-relaxed text-amber-100/90">
                  <h2 className="text-base font-black tracking-wide text-amber-300">
                    MISTREDA — ANIMATED RUNNER
                  </h2>
                  <p className="mt-0.5 text-amber-100/85">
                    Your exact animated running character dashing under a bright
                    morning sky through the 3D jungle temple & wooden bridge
                    world. Drag to inspect!
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-black tracking-wide text-emerald-950 whitespace-nowrap shadow-lg transition hover:bg-amber-400 active:scale-95"
              >
                <Play className="h-4 w-4 fill-emerald-950" />
                RUN NOW
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAMEPLAY HUD ==================== */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top HUD Row */}
          <div className="flex items-start justify-between gap-2">
            {/* Score, Distance, Stage */}
            <div className="rounded-2xl border border-amber-400/35 bg-[#0a2019]/90 px-3.5 py-2 shadow-xl">
              <div className="text-[10px] font-bold tracking-widest text-amber-300/80 uppercase">
                {hud.stageName}
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-black text-amber-300 tabular-nums sm:text-3xl">
                  {hud.score.toLocaleString()}
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-emerald-200 tabular-nums sm:text-sm">
                  <Footprints className="h-3.5 w-3.5 text-emerald-400" />
                  {hud.distance}m
                </span>
              </div>
            </div>

            {/* Coins + Mute + Pause */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-[#0a2019]/90 px-3 py-2 text-base font-black text-yellow-300 shadow-xl tabular-nums">
                <Coins className="h-4 w-4 text-yellow-400" />
                {hud.coins}
              </div>

              <button
                type="button"
                aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
                onClick={toggleGlobalSound}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/35 bg-[#0a2019]/90 text-amber-100 shadow-xl transition hover:bg-[#13382d] active:scale-95"
              >
                {soundOn ? (
                  <Volume2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <VolumeX className="h-5 w-5 text-rose-400" />
                )}
              </button>

              <button
                type="button"
                aria-label="Pause game"
                onClick={() => engineRef.current?.pauseGame()}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/45 bg-[#0a2019]/90 text-amber-200 shadow-xl transition hover:bg-[#13382d] active:scale-95"
              >
                <Pause className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Zombie Danger Alert */}
          {hud.dangerLevel > 0 && (
            <div className="mx-auto flex items-center gap-2 rounded-xl border border-rose-400/70 bg-rose-950/95 px-4 py-2 text-xs font-black tracking-wider text-rose-100 shadow-2xl sm:text-sm">
              <Skull className="h-4 w-4 text-rose-400" />
              <span>{hud.stumbleMessage ?? 'DANGER! ZOMBIE CLOSE!'}</span>
            </div>
          )}

          {/* Optional Mobile Touch Controls */}
          {showTouchButtons ? (
            <div className="pointer-events-auto flex items-end justify-between pb-2">
              {/* Left / Right */}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  aria-label="Move Left"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.moveLeft();
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#0b231c]/85 text-amber-200 shadow-lg active:scale-90 active:bg-amber-500 active:text-emerald-950"
                >
                  <ArrowLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  aria-label="Move Right"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.moveRight();
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#0b231c]/85 text-amber-200 shadow-lg active:scale-90 active:bg-amber-500 active:text-emerald-950"
                >
                  <ArrowRight className="h-7 w-7" />
                </button>
              </div>

              {/* Jump / Slide */}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  aria-label="Slide"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.slide();
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#0b231c]/85 text-amber-200 shadow-lg active:scale-90 active:bg-amber-500 active:text-emerald-950"
                >
                  <ArrowDown className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  aria-label="Jump"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.jump();
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#0b231c]/85 text-amber-200 shadow-lg active:scale-90 active:bg-amber-500 active:text-emerald-950"
                >
                  <ArrowUp className="h-7 w-7" />
                </button>
              </div>
            </div>
          ) : (
            <div />
          )}
        </div>
      )}

      {/* ==================== PAUSE MODAL ==================== */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-3xl border-2 border-amber-400/50 bg-[#0d261f] p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-black tracking-wider text-amber-300">
              PAUSED
            </h2>
            <p className="mt-1 text-xs font-semibold text-amber-100/75 tabular-nums">
              Score: {hud.score} · Coins: {hud.coins} · {hud.distance}m
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-base font-black text-emerald-950 shadow-lg transition hover:bg-amber-400"
              >
                <Play className="h-5 w-5 fill-emerald-950" />
                RESUME
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-300/35 bg-[#13382d] py-3 text-sm font-bold text-amber-100 transition hover:bg-[#1a4a3c]"
              >
                <RotateCcw className="h-4 w-4" />
                RESTART
              </button>

              <button
                type="button"
                onClick={toggleGlobalSound}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-300/35 bg-[#13382d] py-3 text-sm font-bold text-amber-100 transition hover:bg-[#1a4a3c]"
              >
                {soundOn ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                )}
                {soundOn ? 'SOUND: ON' : 'SOUND: OFF'}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.enterMenu()}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-300/25 bg-transparent py-2.5 text-sm font-bold text-amber-200 transition hover:bg-white/5"
              >
                <Home className="h-4 w-4" />
                HOME
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER MODAL ==================== */}
      {phase === 'gameover' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-amber-400/60 bg-[#0d261f] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-900/60 text-rose-300">
              <Skull className="h-7 w-7" />
            </div>
            <h2 className="text-3xl font-black tracking-wider text-rose-400">
              GAME OVER
            </h2>
            {hud.stumbleMessage && (
              <p className="mt-1 text-xs font-semibold text-amber-100/80">
                {hud.stumbleMessage}
              </p>
            )}
            {hud.isNewBest && (
              <div className="mx-auto mt-2 inline-block rounded-lg bg-amber-400 px-3 py-1 text-xs font-black tracking-wider text-emerald-950">
                NEW BEST SCORE!
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-amber-300/25 bg-[#081b15] p-3">
                <div className="text-[10px] font-bold text-amber-200/70">
                  FINAL SCORE
                </div>
                <div className="mt-1 text-xl font-black text-amber-300 tabular-nums">
                  {hud.score}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-300/25 bg-[#081b15] p-3">
                <div className="text-[10px] font-bold text-amber-200/70">
                  COINS
                </div>
                <div className="mt-1 text-xl font-black text-yellow-300 tabular-nums">
                  {hud.coins}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-300/25 bg-[#081b15] p-3">
                <div className="text-[10px] font-bold text-amber-200/70">
                  BEST SCORE
                </div>
                <div className="mt-1 text-xl font-black text-emerald-300 tabular-nums">
                  {hud.bestScore}
                </div>
              </div>
            </div>

            <div className="mt-2 text-xs font-semibold text-amber-100/70 tabular-nums">
              Distance: {hud.distance}m · Total Banked Coins: {hud.totalCoins}
            </div>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-base font-black text-emerald-950 shadow-lg transition hover:bg-amber-400 active:scale-95"
              >
                <RotateCcw className="h-5 w-5" />
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.enterMenu()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-300/35 bg-[#13382d] py-3.5 text-base font-bold text-amber-100 transition hover:bg-[#1a4a3c] active:scale-95"
              >
                <Home className="h-5 w-5" />
                HOME
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SETTINGS MODAL ==================== */}
      {showSettings && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-3xl border-2 border-amber-400/50 bg-[#0d261f] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black tracking-wider text-amber-300">
                SETTINGS
              </h2>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setShowSettings(false)}
                className="rounded-lg p-1.5 text-amber-200 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-3.5 text-sm">
              <div className="flex items-center justify-between rounded-xl border border-amber-300/20 bg-[#081b15] px-4 py-3">
                <span className="font-bold text-amber-100">Adventure Music</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ musicEnabled: !settings.musicEnabled })
                  }
                  className={`rounded-lg px-3 py-1 text-xs font-black ${
                    settings.musicEnabled
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'bg-rose-900/70 text-rose-200'
                  }`}
                >
                  {settings.musicEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-300/20 bg-[#081b15] px-4 py-3">
                <span className="font-bold text-amber-100">Sound Effects</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ sfxEnabled: !settings.sfxEnabled })
                  }
                  className={`rounded-lg px-3 py-1 text-xs font-black ${
                    settings.sfxEnabled
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'bg-rose-900/70 text-rose-200'
                  }`}
                >
                  {settings.sfxEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-300/20 bg-[#081b15] px-4 py-3">
                <span className="font-bold text-amber-100">Touch Buttons</span>
                <button
                  type="button"
                  onClick={() => {
                    const order: GameSettings['touchControlsMode'][] = [
                      'auto',
                      'always',
                      'off',
                    ];
                    const nextMode =
                      order[
                        (order.indexOf(settings.touchControlsMode) + 1) %
                          order.length
                      ];
                    updateSettings({ touchControlsMode: nextMode });
                  }}
                  className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-black uppercase text-emerald-950"
                >
                  {settings.touchControlsMode}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-300/20 bg-[#081b15] px-4 py-3">
                <span className="font-bold text-amber-100">3D Graphics</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      graphicsQuality:
                        settings.graphicsQuality === 'high'
                          ? 'balanced'
                          : 'high',
                    })
                  }
                  className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-black uppercase text-emerald-950"
                >
                  {settings.graphicsQuality}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="mt-6 w-full rounded-xl bg-amber-500 py-3 text-sm font-black text-emerald-950 shadow-lg transition hover:bg-amber-400"
            >
              DONE
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
