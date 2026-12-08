export type GamePhase = 'menu' | 'preview' | 'playing' | 'paused' | 'gameover';

export type TouchControlsMode = 'auto' | 'always' | 'off';

export type GraphicsQuality = 'high' | 'balanced';

export interface GameSettings {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  touchControlsMode: TouchControlsMode;
  graphicsQuality: GraphicsQuality;
}

export interface HudSnapshot {
  score: number;
  coins: number;
  distance: number;
  bestScore: number;
  totalCoins: number;
  dangerLevel: number; // 0 = safe, 1 = zombie right behind!
  speedMultiplier: number;
  stageIndex: number;
  stageName: string;
  isNewBest: boolean;
  hitFlash: number; // 0..1
  stumbleMessage: string | null;
}

export interface FloatingPopup {
  id: number;
  text: string;
  x: number;
  y: number;
  createdAt: number;
}
