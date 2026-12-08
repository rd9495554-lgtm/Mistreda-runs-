import { GameSettings } from './types';

const KEYS = {
  BEST_SCORE: 'mistreda_runs_best_score_v1',
  TOTAL_COINS: 'mistreda_runs_total_coins_v1',
  SETTINGS: 'mistreda_runs_settings_v1',
};

export const DEFAULT_SETTINGS: GameSettings = {
  musicEnabled: true,
  sfxEnabled: true,
  touchControlsMode: 'auto',
  graphicsQuality: 'high',
};

export function loadBestScore(): number {
  try {
    const raw = localStorage.getItem(KEYS.BEST_SCORE);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    localStorage.setItem(KEYS.BEST_SCORE, String(Math.max(0, Math.floor(score))));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTotalCoins(): number {
  try {
    const raw = localStorage.getItem(KEYS.TOTAL_COINS);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function saveTotalCoins(coins: number): void {
  try {
    localStorage.setItem(KEYS.TOTAL_COINS, String(Math.max(0, Math.floor(coins))));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_SETTINGS.musicEnabled,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_SETTINGS.sfxEnabled,
      touchControlsMode:
        parsed.touchControlsMode === 'always' ||
        parsed.touchControlsMode === 'off' ||
        parsed.touchControlsMode === 'auto'
          ? parsed.touchControlsMode
          : DEFAULT_SETTINGS.touchControlsMode,
      graphicsQuality:
        parsed.graphicsQuality === 'balanced' || parsed.graphicsQuality === 'high'
          ? parsed.graphicsQuality
          : DEFAULT_SETTINGS.graphicsQuality,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
