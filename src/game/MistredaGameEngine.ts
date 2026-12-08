import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProceduralAudio } from './audio';
import {
  createMistredaGifCharacter,
  createZombieCharacter,
  MistredaGifRig,
  MistredaPose,
  ZombieRig,
} from './characters';
import {
  loadBestScore,
  loadTotalCoins,
  saveBestScore,
  saveTotalCoins,
} from './storage';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { FloatingPopup, GamePhase, GameSettings, HudSnapshot } from './types';
import { CHUNK_LENGTH, JungleWorld, LANE_X, STAGES } from './world';

export const MISTREDA_GIF_URL =
  '/assets/aistudio/Running_Man_Animation_Frames__0.5x__6e0ccc1a.gif';

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onFloatingPopup: (popup: FloatingPopup) => void;
}

const _projVec = new THREE.Vector3();
const _fogColor = new THREE.Color();
const _sunColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class MistredaGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;
  public readonly audio = new ProceduralAudio();

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh;
  private sunDisc: THREE.Sprite;
  private morningClouds: THREE.Sprite[] = [];
  private fog: THREE.FogExp2;

  private textures: ProceduralTextureSet;
  private world: JungleWorld;
  private player: MistredaGifRig;
  private zombie: ZombieRig;

  private frameId = 0;
  private timeoutId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private elapsedTime = 0;

  private phase: GamePhase = 'menu';
  private previewPose: MistredaPose = 'run';
  private previewYaw = 0;

  private playerZ = 0;
  private currentLane = 1;
  private playerX = 0;
  private jumpY = 0;
  private jumpVel = 0;
  private isGrounded = true;
  private jumpBufferTimer = 0;
  private slideTimer = 0;
  private readonly slideDuration = 0.65;

  private readonly baseSpeed = 13.8;
  private speed = 13.8;
  private runPhase = 0;
  private lastStepHalf = 0;

  private score = 0;
  private runCoins = 0;
  private distance = 0;
  private bestScore = loadBestScore();
  private totalCoins = loadTotalCoins();
  private isNewBest = false;

  private dangerLevel = 0;
  private zombieOffsetZ = 4.6;
  private dangerRecoveryTimer = 0;
  private invulnTimer = 0;
  private stumbleTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitFlash = 0;
  private stumbleMessage: string | null = null;
  private hudEmitAccum = 0;
  private popupCounter = 1;

  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private swipeConsumed = false;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.audio.setSettings(
      initialSettings.musicEnabled,
      initialSettings.sfxEnabled
    );

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQualityPixelRatio();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(STAGES[0].skyHex);
    this.fog = new THREE.FogExp2(STAGES[0].fogHex, STAGES[0].fogDensity);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.1, 220);

    // Crisp Fresh Morning Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xcbefff, 0x35733b, 1.1);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0c4, 1.95);
    this.sunLight.position.set(18, 28, 12);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -24;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy()
    );

    // Panoramic Morning Sky Dome (clear morning blue zenith -> golden sunrise horizon)
    const skyGeo = new THREE.SphereGeometry(165, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.morningSky,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Radiant Morning Sun Disc + Halo
    const sunSpriteMat = new THREE.SpriteMaterial({
      map: this.textures.glowFlare,
      transparent: true,
      opacity: 0.92,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sunDisc = new THREE.Sprite(sunSpriteMat);
    this.sunDisc.scale.set(32, 32, 1);
    this.scene.add(this.sunDisc);

    // Fluffy Morning Clouds Drifting Across the Sky
    for (let i = 0; i < 9; i++) {
      const cMat = new THREE.SpriteMaterial({
        map: this.textures.cloud,
        transparent: true,
        opacity: 0.85,
        fog: false,
        depthWrite: false,
      });
      const c = new THREE.Sprite(cMat);
      c.userData = {
        xOff: -75 + (i % 5) * 38,
        yOff: 18 + (i % 3) * 8,
        zOff: -95 - (i % 4) * 16,
        speed: 1.6 + (i % 3) * 0.7,
      };
      c.scale.set(22 + (i % 3) * 6, 11 + (i % 3) * 3, 1);
      this.scene.add(c);
      this.morningClouds.push(c);
    }

    this.world = new JungleWorld(this.textures);
    this.scene.add(this.world.root);

    this.player = createMistredaGifCharacter(MISTREDA_GIF_URL, this.textures);
    this.scene.add(this.player.root);

    this.zombie = createZombieCharacter(this.textures);
    this.scene.add(this.zombie.root);

    this.world.reset(true);
    this.resize();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.enterMenu();
    this.emitHud();
    this.startLoop();
  }

  private applyQualityPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      const cap = this.settings.graphicsQuality === 'balanced' ? 1.35 : 2;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    }
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    this.audio.setSettings(next.musicEnabled, next.sfxEnabled);
    this.applyQualityPixelRatio();
    this.resize();
    if (this.phase === 'playing' && next.musicEnabled) {
      this.audio.startMusic();
    }
  }

  public setPreviewPose(pose: MistredaPose): void {
    this.previewPose = pose;
  }

  public enterMenu(): void {
    this.phase = 'menu';
    this.audio.stopMusic();
    this.world.reset(true);
    this.playerZ = -4;
    this.currentLane = 1;
    this.playerX = LANE_X[1];
    this.jumpY = 0;
    this.slideTimer = 0;
    this.zombie.root.visible = false;
    this.player.root.position.set(0, 0, this.playerZ);
    this.callbacks.onPhaseChange('menu');
    this.emitHud();
  }

  public enterCharacterPreview(): void {
    this.phase = 'preview';
    this.previewPose = 'run';
    this.previewYaw = 0;
    this.audio.stopMusic();
    this.playerZ = -4;
    this.playerX = 0;
    this.jumpY = 0;
    this.slideTimer = 0;
    this.zombie.root.visible = false;
    this.player.root.position.set(0, 0, this.playerZ);
    this.callbacks.onPhaseChange('preview');
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.world.reset(true);

    this.playerZ = 0;
    this.currentLane = 1;
    this.playerX = LANE_X[1];
    this.jumpY = 0;
    this.jumpVel = 0;
    this.isGrounded = true;
    this.jumpBufferTimer = 0;
    this.slideTimer = 0;

    this.speed = this.baseSpeed;
    this.runPhase = 0;
    this.lastStepHalf = 0;

    this.score = 0;
    this.runCoins = 0;
    this.distance = 0;
    this.isNewBest = false;

    this.dangerLevel = 0;
    this.zombieOffsetZ = 4.6;
    this.dangerRecoveryTimer = 0;
    this.invulnTimer = 0;
    this.stumbleTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hitFlash = 0;
    this.stumbleMessage = null;

    this.zombie.root.visible = true;
    this.player.root.position.set(0, 0, 0);

    if (this.settings.musicEnabled) {
      this.audio.startMusic();
    }

    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.stopMusic();
    this.callbacks.onPhaseChange('paused');
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastTimeMs = performance.now();
    if (this.settings.musicEnabled) {
      this.audio.startMusic();
    }
    this.callbacks.onPhaseChange('playing');
  }

  public moveLeft(): void {
    if (this.phase !== 'playing') return;
    if (this.currentLane > 0) {
      this.currentLane--;
      this.audio.playLaneSwitch();
    }
  }

  public moveRight(): void {
    if (this.phase !== 'playing') return;
    if (this.currentLane < 2) {
      this.currentLane++;
      this.audio.playLaneSwitch();
    }
  }

  public jump(): void {
    if (this.phase !== 'playing') return;
    if (this.isGrounded) {
      this.executeJump();
    } else {
      this.jumpBufferTimer = 0.16;
    }
  }

  private executeJump(): void {
    this.isGrounded = false;
    this.jumpVel = 12.2;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.audio.playJump();
    this.world.spawnBurst(this.playerX, 0.15, this.playerZ, 0xd8c394, 6);
  }

  public slide(): void {
    if (this.phase !== 'playing') return;
    if (!this.isGrounded) {
      this.jumpVel = Math.min(this.jumpVel, -18);
    }
    if (this.slideTimer <= 0.1) {
      this.slideTimer = this.slideDuration;
      this.audio.playSlide();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('touchstart', this.onTouchStart, { passive: false });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: false });
    dom.addEventListener('touchend', this.onTouchEnd);
    dom.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  private onWindowBlur = (): void => {
    if (this.phase === 'playing') {
      this.pauseGame();
    }
  };

  private resize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const code = e.code;

    if (this.phase === 'menu' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }

    if (this.phase === 'playing') {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        this.moveLeft();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        this.moveRight();
      } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
        e.preventDefault();
        this.jump();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        this.slide();
      } else if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.pauseGame();
      }
    } else if (
      this.phase === 'paused' &&
      (code === 'Escape' || code === 'KeyP')
    ) {
      e.preventDefault();
      this.resumeGame();
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    this.pointerStartX = t.clientX;
    this.pointerStartY = t.clientY;
    this.pointerDown = true;
    this.swipeConsumed = false;
    if (this.phase === 'playing' || this.phase === 'preview') {
      e.preventDefault();
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (!this.pointerDown || e.touches.length === 0) return;
    const t = e.touches[0];
    const dx = t.clientX - this.pointerStartX;
    const dy = t.clientY - this.pointerStartY;

    if (this.phase === 'preview') {
      e.preventDefault();
      this.previewYaw += dx * 0.008;
      this.pointerStartX = t.clientX;
      return;
    }

    if (this.phase === 'playing' && !this.swipeConsumed) {
      e.preventDefault();
      if (Math.abs(dx) > 22 || Math.abs(dy) > 22) {
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) this.moveLeft();
          else this.moveRight();
        } else {
          if (dy < 0) this.jump();
          else this.slide();
        }
        this.swipeConsumed = true;
      }
    }
  };

  private onTouchEnd = (): void => {
    this.pointerDown = false;
    this.swipeConsumed = false;
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerDown = true;
    this.swipeConsumed = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;

    if (this.phase === 'preview') {
      this.previewYaw += dx * 0.008;
      this.pointerStartX = e.clientX;
      return;
    }

    if (this.phase === 'playing' && !this.swipeConsumed) {
      if (Math.abs(dx) > 28 || Math.abs(dy) > 28) {
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) this.moveLeft();
          else this.moveRight();
        } else {
          if (dy < 0) this.jump();
          else this.slide();
        }
        this.swipeConsumed = true;
      }
    }
  };

  private onMouseUp = (): void => {
    this.pointerDown = false;
    this.swipeConsumed = false;
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.step(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private step(dt: number): void {
    this.elapsedTime += dt;

    if (this.phase === 'menu') {
      const menuScroll = 6.4 * dt;
      this.playerZ -= menuScroll;
      this.player.root.position.set(0, 0, this.playerZ);
      this.player.animate('run', this.elapsedTime, dt, 0.92, 0, 0, 0);

      this.camera.position.set(
        Math.sin(this.elapsedTime * 0.45) * 1.15,
        2.15,
        this.playerZ + 5.9
      );
      this.camera.lookAt(0, 0.85, this.playerZ - 1.2);

      const stage = this.world.update(
        this.playerZ,
        0,
        this.elapsedTime,
        dt,
        false
      );
      this.updateEnvironmentLighting(stage, dt);
      return;
    }

    if (this.phase === 'preview') {
      const jumpOff =
        this.previewPose === 'jump'
          ? Math.abs(Math.sin(this.elapsedTime * 3.4)) * 0.85
          : 0;
      this.player.root.position.set(0, jumpOff, this.playerZ);
      this.player.root.rotation.y = this.previewYaw;
      this.player.animate(
        this.previewPose,
        this.elapsedTime,
        dt,
        1.0,
        jumpOff,
        this.previewPose === 'slide' ? 0.5 : 0,
        0
      );
      this.camera.position.set(0, 1.85, this.playerZ + 4.8);
      this.camera.lookAt(0, 1.05, this.playerZ);
      const stage = this.world.update(
        this.playerZ,
        0,
        this.elapsedTime,
        dt,
        false
      );
      this.updateEnvironmentLighting(stage, dt);
      return;
    }

    this.player.root.rotation.y = 0;

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'gameover') {
      this.player.animate('caught', this.elapsedTime, dt, 0, 0, 0, 0);
      this.zombie.animate(this.runPhase, 1, this.elapsedTime);
      this.world.update(this.playerZ, this.distance, this.elapsedTime, dt, false);
      return;
    }

    // === PLAYING ===
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
      this.hitFlash = Math.max(0, this.hitFlash - dt * 2.2);
      return;
    }

    this.speed = Math.min(28, this.baseSpeed + this.distance * 0.013);
    const speedRatio = this.speed / this.baseSpeed;
    const dz = this.speed * dt;
    this.playerZ -= dz;
    this.distance += dz;
    this.score += dz * 1.6;

    const targetX = LANE_X[this.currentLane];
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 17, dt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (!this.isGrounded) {
      this.jumpVel -= 34 * dt;
      this.jumpY += this.jumpVel * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVel = 0;
        this.isGrounded = true;
        this.world.spawnBurst(this.playerX, 0.12, this.playerZ, 0xc9b48a, 4);
        if (this.jumpBufferTimer > 0) {
          this.executeJump();
        }
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    if (this.invulnTimer > 0)
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.stumbleTimer > 0)
      this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.hitFlash > 0)
      this.hitFlash = Math.max(0, this.hitFlash - dt * 2.2);
    if (this.shakeIntensity > 0)
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);

    if (this.dangerLevel > 0) {
      this.dangerRecoveryTimer -= dt;
      if (this.dangerRecoveryTimer <= 0) {
        this.dangerLevel = 0;
        this.stumbleMessage = null;
      }
    }

    this.runPhase += dt * this.speed * 0.9;
    if (this.isGrounded && this.slideTimer <= 0) {
      const half = Math.floor(this.runPhase / Math.PI);
      if (half !== this.lastStepHalf) {
        this.lastStepHalf = half;
        this.audio.playFootstep();
        this.world.spawnBurst(this.playerX, 0.08, this.playerZ + 0.25, 0xb8a37e, 2);
      }
    }

    let pose: MistredaPose = 'run';
    if (this.slideTimer > 0) pose = 'slide';
    else if (!this.isGrounded) pose = 'jump';
    else if (this.stumbleTimer > 0) pose = 'stumble';

    const slideProg =
      this.slideTimer > 0 ? 1 - this.slideTimer / this.slideDuration : 0;

    this.player.root.position.set(this.playerX, this.jumpY, this.playerZ);
    this.player.animate(
      pose,
      this.elapsedTime,
      dt,
      speedRatio,
      this.jumpY,
      slideProg,
      this.stumbleTimer
    );

    const targetZOff = this.dangerLevel > 0 ? 2.55 : 4.7;
    this.zombieOffsetZ = THREE.MathUtils.damp(
      this.zombieOffsetZ,
      targetZOff,
      5,
      dt
    );
    const zombieSide = this.playerX >= 0 ? -0.95 : 0.95;
    this.zombie.root.position.set(
      this.playerX + zombieSide * (this.dangerLevel > 0 ? 0.9 : 0.55),
      0,
      this.playerZ + this.zombieOffsetZ
    );
    this.zombie.animate(this.runPhase, this.dangerLevel, this.elapsedTime);

    const camShakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.45;
    const camShakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.3;
    const camTargetX = this.playerX * 0.58 + camShakeX;
    const camTargetY = 3.55 + this.jumpY * 0.3 + camShakeY;
    const camTargetZ = this.playerZ + 6.9;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      camTargetX,
      10,
      dt
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      camTargetY,
      10,
      dt
    );
    this.camera.position.z = camTargetZ;
    this.camera.lookAt(
      this.playerX * 0.35,
      1.15 + this.jumpY * 0.28,
      this.playerZ - 11
    );

    const stage = this.world.update(
      this.playerZ,
      this.distance,
      this.elapsedTime,
      dt,
      true
    );
    this.updateEnvironmentLighting(stage, dt);
    this.checkCollisions();

    if (Math.floor(this.score) > this.bestScore) {
      this.bestScore = Math.floor(this.score);
      this.isNewBest = true;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateEnvironmentLighting(
    stage: (typeof STAGES)[number],
    dt: number
  ): void {
    const k = 1 - Math.exp(-1.5 * dt);
    _fogColor.setHex(stage.fogHex);
    _sunColor.setHex(stage.sunHex);

    this.fog.color.lerp(_fogColor, k);
    this.fog.density = THREE.MathUtils.lerp(
      this.fog.density,
      stage.fogDensity,
      k
    );
    this.sunLight.color.lerp(_sunColor, k);
    this.sunLight.position.set(16, 26, this.playerZ - 10);
    this.sunLight.target.position.set(0, 0, this.playerZ - 18);

    // Morning sky dome & morning sun follow player seamlessly
    this.skyDome.position.set(0, 0, this.playerZ - 10);
    this.sunDisc.position.set(22, 26, this.playerZ - 125);

    for (const c of this.morningClouds) {
      const d = c.userData as {
        xOff: number;
        yOff: number;
        zOff: number;
        speed: number;
      };
      const drift =
        ((((d.xOff + this.elapsedTime * d.speed) % 170) + 170) % 170) - 85;
      c.position.set(drift, d.yOff, this.playerZ + d.zOff);
    }
  }

  private checkCollisions(): void {
    const isSliding = this.slideTimer > 0;
    const playerMinY = this.jumpY;
    const playerMaxY = this.jumpY + (isSliding ? 1.1 : 2.15);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    for (const chunk of this.world.chunks) {
      if (
        chunk.zStart < this.playerZ - CHUNK_LENGTH - 3 ||
        chunk.zStart - CHUNK_LENGTH > this.playerZ + 3
      ) {
        continue;
      }

      for (const c of chunk.coins) {
        if (c.collected) continue;
        const wz = chunk.zStart + c.localZ;
        if (Math.abs(wz - this.playerZ) > 1.25) continue;
        if (Math.abs(LANE_X[c.lane] - this.playerX) > 1.25) continue;
        if (playerMaxY < c.y - 0.55 || playerMinY > c.y + 0.55) continue;

        c.collected = true;
        c.mesh.visible = false;
        this.runCoins += 1;
        this.score += 10;
        this.audio.playCoin();

        const wx = LANE_X[c.lane];
        this.world.spawnBurst(wx, c.y, wz, 0xffe066, 11);

        _projVec.set(wx, c.y + 0.65, wz).project(this.camera);
        if (_projVec.z <= 1) {
          this.callbacks.onFloatingPopup({
            id: this.popupCounter++,
            text: '+10',
            x: (_projVec.x * 0.5 + 0.5) * w,
            y: (-_projVec.y * 0.5 + 0.5) * h,
            createdAt: performance.now(),
          });
        }
      }

      for (const obs of chunk.obstacles) {
        if (obs.hit) continue;
        const wz = chunk.zStart + obs.localZ;
        if (Math.abs(wz - this.playerZ) > 0.95) continue;
        if (Math.abs(LANE_X[obs.lane] - this.playerX) > obs.halfWidth + 0.25)
          continue;

        if (obs.kind === 'hole') {
          if (playerMinY < 0.35) {
            obs.hit = true;
            this.triggerGameOver('Fell into a dangerous temple chasm!');
            return;
          }
          continue;
        }

        if (playerMaxY <= obs.minY + 0.08 || playerMinY >= obs.maxY - 0.1) {
          continue;
        }

        obs.hit = true;
        if (this.invulnTimer > 0) continue;

        if (this.dangerLevel === 0) {
          this.dangerLevel = 1;
          this.dangerRecoveryTimer = 10.5;
          this.invulnTimer = 1.15;
          this.stumbleTimer = 0.72;
          this.hitstopTimer = 0.05;
          this.shakeIntensity = 1.0;
          this.hitFlash = 1.0;
          this.stumbleMessage = 'ZOMBIE IS RIGHT BEHIND YOU!';
          this.audio.playCollision();
          this.world.spawnBurst(this.playerX, 0.9, this.playerZ, 0xff5a36, 12);
          this.emitHud();
        } else {
          this.triggerGameOver('The Zombie caught Mistreda!');
          return;
        }
      }
    }
  }

  private triggerGameOver(reason: string): void {
    this.phase = 'gameover';
    this.audio.stopMusic();
    this.audio.playCollision();
    this.audio.playGameOver();

    this.shakeIntensity = 1.0;
    this.hitFlash = 1.0;
    this.stumbleMessage = reason;

    const finalScore = Math.floor(this.score);
    if (finalScore >= this.bestScore) {
      this.bestScore = finalScore;
      saveBestScore(this.bestScore);
    }
    this.totalCoins += this.runCoins;
    saveTotalCoins(this.totalCoins);

    this.emitHud();
    this.callbacks.onPhaseChange('gameover');
  }

  private emitHud(): void {
    const stageIdx =
      this.distance >= 900
        ? 3
        : this.distance >= 550
          ? 2
          : this.distance >= 250
            ? 1
            : 0;
    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      coins: this.runCoins,
      distance: Math.floor(this.distance),
      bestScore: this.bestScore,
      totalCoins: this.totalCoins,
      dangerLevel: this.dangerLevel,
      speedMultiplier: Number((this.speed / this.baseSpeed).toFixed(1)),
      stageIndex: stageIdx,
      stageName: STAGES[stageIdx].name,
      isNewBest: this.isNewBest,
      hitFlash: this.hitFlash,
      stumbleMessage: this.stumbleMessage,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);

    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('mousedown', this.onMouseDown);

    this.audio.dispose();
    this.player.dispose();
    this.zombie.dispose();
    this.world.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    (this.sunDisc.material as THREE.Material).dispose();
    for (const c of this.morningClouds) {
      (c.material as THREE.Material).dispose();
    }
    this.textures.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
