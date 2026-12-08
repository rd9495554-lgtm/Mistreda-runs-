import * as THREE from 'three';

export interface ProceduralTextureSet {
  morningSky: THREE.CanvasTexture;
  cloud: THREE.CanvasTexture;
  stoneRoad: THREE.CanvasTexture;
  woodBridge: THREE.CanvasTexture;
  templeSandstone: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  zombieSkin: THREE.CanvasTexture;
  zombieTunic: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  glowFlare: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = false,
  anisotropy = 4
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

export function createProceduralTextures(
  maxAnisotropy: number
): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // Crisp Morning Sky Gradient Dome Texture
  const morningSky = makeCanvas(
    512,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0.0, '#1f78cc'); // Deep clear morning sky zenith
      g.addColorStop(0.32, '#5cb5ee'); // Crisp bright morning blue
      g.addColorStop(0.5, '#aee2fb'); // Soft azure morning horizon
      g.addColorStop(0.62, '#fff0c4'); // Warm golden morning sunrise glow
      g.addColorStop(1.0, '#dff5e6');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    false,
    aniso
  );

  // Soft Fluffy Morning Cloud Sprite Texture
  const cloud = makeCanvas(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(255, 252, 245, 0.88)';
      const drawPuff = (x: number, y: number, r: number) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      drawPuff(s * 0.34, s * 0.56, s * 0.16);
      drawPuff(s * 0.48, s * 0.45, s * 0.21);
      drawPuff(s * 0.64, s * 0.54, s * 0.17);
      drawPuff(s * 0.52, s * 0.6, s * 0.16);
    },
    false,
    aniso
  );

  // Ancient sunlit carved cobblestone 3-lane road
  const stoneRoad = makeCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#736957';
      ctx.fillRect(0, 0, s, s);

      const rows = 8;
      const cols = 6;
      const rw = s / cols;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const stagger = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + stagger;
          const y = r * rh;
          const shade = ((r * 17 + c * 31) & 15) - 7;
          ctx.fillStyle = `rgb(${122 + shade}, ${111 + shade}, ${92 + shade})`;
          ctx.fillRect(x + 3, y + 3, rw - 6, rh - 6);
          ctx.strokeStyle = 'rgba(42, 36, 26, 0.42)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 3, y + 3, rw - 6, rh - 6);
        }
      }

      // Golden carved lane divider inlays (3 lanes)
      ctx.fillStyle = 'rgba(245, 194, 88, 0.6)';
      ctx.fillRect(s * 0.333 - 4, 0, 8, s);
      ctx.fillRect(s * 0.667 - 4, 0, 8, s);

      // Morning moss accents on outer curbs
      ctx.fillStyle = 'rgba(68, 128, 56, 0.42)';
      ctx.fillRect(0, 0, 22, s);
      ctx.fillRect(s - 22, 0, 22, s);
    },
    true,
    aniso
  );
  stoneRoad.repeat.set(1, 3);

  // Wooden bridge planks
  const woodBridge = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6b4223';
      ctx.fillRect(0, 0, s, s);
      const planks = 10;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        const shade = ((i * 19) % 18) - 9;
        ctx.fillStyle = `rgb(${120 + shade}, ${76 + Math.floor(shade * 0.6)}, ${44})`;
        ctx.fillRect(4, i * ph + 2, s - 8, ph - 4);
        ctx.fillStyle = 'rgba(255, 215, 165, 0.14)';
        ctx.fillRect(4, i * ph + 3, s - 8, 3);
      }
    },
    true,
    aniso
  );
  woodBridge.repeat.set(1, 3);

  // Ancient warm sandstone blocks
  const templeSandstone = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#a38d68';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) {
        const off = ((y / 32) % 2) * 32;
        for (let x = -32; x < s; x += 64) {
          const v = ((x * 7 + y * 13) % 16) - 8;
          ctx.fillStyle = `rgb(${168 + v}, ${146 + v}, ${110 + v})`;
          ctx.fillRect(x + off + 2, y + 2, 60, 28);
        }
      }
      ctx.fillStyle = 'rgba(72, 118, 56, 0.25)';
      ctx.fillRect(0, s - 28, s, 28);
    },
    true,
    aniso
  );

  // Tree bark
  const bark = makeCanvas(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#5a3b24';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#3d2614';
      for (let x = 4; x < s; x += 12) {
        ctx.fillRect(x, 0, 5, s);
      }
    },
    true,
    aniso
  );

  // Fresh morning jungle foliage
  const foliage = makeCanvas(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#30853a';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#45b04d' : '#22662b';
        ctx.beginPath();
        ctx.arc((i * 37) % s, (i * 53) % s, 10 + (i % 12), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    aniso
  );

  // Morning dewy ground grass
  const grass = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#2d7034';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#429446' : '#235c29';
        ctx.beginPath();
        ctx.arc((i * 41) % s, (i * 67) % s, 8 + (i % 14), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    aniso
  );
  grass.repeat.set(4, 3);

  // Sparkling morning jungle river water
  const water = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1b899e';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(205, 250, 255, 0.3)';
      for (let y = 12; y < s; y += 28) {
        ctx.fillRect((y * 3) % (s - 60), y, 52, 4);
      }
    },
    true,
    aniso
  );
  water.repeat.set(4, 2);

  const zombieSkin = makeCanvas(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#6da665';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#4e7d48';
      ctx.fillRect(10, 20, 26, 16);
      ctx.fillRect(72, 68, 30, 18);
    },
    false,
    aniso
  );

  const zombieTunic = makeCanvas(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#3b4a3d';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#283329';
      ctx.fillRect(0, s * 0.72, s, s * 0.28);
    },
    false,
    aniso
  );

  const contactShadow = makeCanvas(
    128,
    (ctx, s) => {
      const g = ctx.createRadialGradient(
        s / 2,
        s / 2,
        s * 0.08,
        s / 2,
        s / 2,
        s * 0.5
      );
      g.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
      g.addColorStop(0.6, 'rgba(0, 0, 0, 0.24)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    false,
    aniso
  );

  const glowFlare = makeCanvas(
    128,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255, 248, 205, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 208, 102, 0.45)');
      g.addColorStop(1, 'rgba(255, 165, 45, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    false,
    aniso
  );

  return {
    morningSky,
    cloud,
    stoneRoad,
    woodBridge,
    templeSandstone,
    bark,
    foliage,
    grass,
    water,
    zombieSkin,
    zombieTunic,
    contactShadow,
    glowFlare,
    dispose: () => {
      morningSky.dispose();
      cloud.dispose();
      stoneRoad.dispose();
      woodBridge.dispose();
      templeSandstone.dispose();
      bark.dispose();
      foliage.dispose();
      grass.dispose();
      water.dispose();
      zombieSkin.dispose();
      zombieTunic.dispose();
      contactShadow.dispose();
      glowFlare.dispose();
    },
  };
}
