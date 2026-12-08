import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export const LANE_X = [-2.35, 0, 2.35] as const;
export const CHUNK_LENGTH = 26;
export const CHUNK_COUNT = 8;
export const ROAD_WIDTH = 7.4;

export type ObstacleKind =
  | 'rock'
  | 'barrier'
  | 'trunk'
  | 'wall'
  | 'lintel'
  | 'hole';

export interface ObstacleInstance {
  mesh: THREE.Group;
  lane: number;
  localZ: number;
  kind: ObstacleKind;
  halfWidth: number;
  minY: number;
  maxY: number;
  hit: boolean;
}

export interface CoinInstance {
  mesh: THREE.Group;
  lane: number;
  localZ: number;
  y: number;
  collected: boolean;
  phase: number;
}

export interface WorldChunk {
  group: THREE.Group;
  zStart: number;
  isBridge: boolean;
  obstacles: ObstacleInstance[];
  coins: CoinInstance[];
  torchFlames: THREE.Mesh[];
  glowSprites: THREE.Sprite[];
}

export interface BiomeStage {
  name: string;
  skyHex: number;
  fogHex: number;
  sunHex: number;
  fogDensity: number;
}

// Fresh Crisp Morning Sky across all stages
export const STAGES: BiomeStage[] = [
  {
    name: 'Morning Temple Ruins',
    skyHex: 0x7fd0f5,
    fogHex: 0xcbeed9,
    sunHex: 0xfff1c2,
    fogDensity: 0.0095,
  },
  {
    name: 'Morning River Bridges',
    skyHex: 0x75ccf2,
    fogHex: 0xc2ebd7,
    sunHex: 0xfff5cc,
    fogDensity: 0.01,
  },
  {
    name: 'Morning Breeze Sanctuary',
    skyHex: 0x6ac3ec,
    fogHex: 0xbce6d4,
    sunHex: 0xffebb8,
    fogDensity: 0.0105,
  },
  {
    name: 'Golden Morning Citadel',
    skyHex: 0x8ad6f7,
    fogHex: 0xd9eed6,
    sunHex: 0xffe49e,
    fogDensity: 0.01,
  },
];

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class JungleWorld {
  public readonly root = new THREE.Group();
  public readonly chunks: WorldChunk[] = [];

  private readonly textures: ProceduralTextureSet;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private roadMat: THREE.MeshStandardMaterial;
  private bridgeMat: THREE.MeshStandardMaterial;
  private sandstoneMat: THREE.MeshStandardMaterial;
  private darkStoneMat: THREE.MeshStandardMaterial;
  private grassMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private barkMat: THREE.MeshStandardMaterial;
  private foliageMat: THREE.MeshStandardMaterial;
  private barrierWoodMat: THREE.MeshStandardMaterial;
  private warningPaintMat: THREE.MeshStandardMaterial;
  private coinGoldMat: THREE.MeshStandardMaterial;
  private coinRimMat: THREE.MeshStandardMaterial;
  private flameMat: THREE.MeshStandardMaterial;
  private holeVoidMat: THREE.MeshBasicMaterial;

  private coinDiscGeo: THREE.CylinderGeometry;
  private coinRimGeo: THREE.TorusGeometry;
  private particles: BurstParticle[] = [];
  private waveCounter = 1;

  constructor(textures: ProceduralTextureSet) {
    this.textures = textures;

    this.roadMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoad,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.bridgeMat = new THREE.MeshStandardMaterial({
      map: textures.woodBridge,
      roughness: 0.82,
      metalness: 0.04,
    });
    this.sandstoneMat = new THREE.MeshStandardMaterial({
      map: textures.templeSandstone,
      roughness: 0.88,
      metalness: 0.05,
    });
    this.darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x4b4a3e,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.grassMat = new THREE.MeshStandardMaterial({
      map: textures.grass,
      roughness: 0.95,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      map: textures.water,
      roughness: 0.18,
      metalness: 0.35,
    });
    this.barkMat = new THREE.MeshStandardMaterial({
      map: textures.bark,
      roughness: 0.9,
    });
    this.foliageMat = new THREE.MeshStandardMaterial({
      map: textures.foliage,
      roughness: 0.78,
    });
    this.barrierWoodMat = new THREE.MeshStandardMaterial({
      color: 0x6e4323,
      roughness: 0.8,
    });
    this.warningPaintMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x854d0e,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    this.coinGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x78350f,
      emissiveIntensity: 0.22,
      metalness: 0.92,
      roughness: 0.18,
    });
    this.coinRimMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      metalness: 0.95,
      roughness: 0.14,
    });
    this.flameMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff6a00,
      emissiveIntensity: 1.8,
      roughness: 0.3,
    });
    this.holeVoidMat = new THREE.MeshBasicMaterial({
      color: 0x07120e,
    });

    this.coinDiscGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 18);
    this.coinDiscGeo.rotateX(Math.PI / 2);
    this.coinRimGeo = new THREE.TorusGeometry(0.42, 0.055, 8, 20);

    this.disposables.push(
      this.roadMat,
      this.bridgeMat,
      this.sandstoneMat,
      this.darkStoneMat,
      this.grassMat,
      this.waterMat,
      this.barkMat,
      this.foliageMat,
      this.barrierWoodMat,
      this.warningPaintMat,
      this.coinGoldMat,
      this.coinRimMat,
      this.flameMat,
      this.holeVoidMat,
      this.coinDiscGeo,
      this.coinRimGeo
    );

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = this.buildChunkShell(i);
      this.chunks.push(chunk);
      this.root.add(chunk.group);
    }

    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.disposables.push(pGeo);
    for (let i = 0; i < 42; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.root.add(mesh);
      this.disposables.push(pMat);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.6,
      });
    }
  }

  private buildChunkShell(index: number): WorldChunk {
    const group = new THREE.Group();
    const isBridge = index % 4 === 3;
    const torchFlames: THREE.Mesh[] = [];
    const glowSprites: THREE.Sprite[] = [];

    if (isBridge) {
      const riverGeo = new THREE.PlaneGeometry(70, CHUNK_LENGTH);
      riverGeo.rotateX(-Math.PI / 2);
      const river = new THREE.Mesh(riverGeo, this.waterMat);
      river.position.set(0, -1.6, -CHUNK_LENGTH / 2);
      group.add(river);
      this.disposables.push(riverGeo);

      const deckGeo = new THREE.BoxGeometry(ROAD_WIDTH, 0.35, CHUNK_LENGTH);
      const deck = new THREE.Mesh(deckGeo, this.bridgeMat);
      deck.position.set(0, -0.175, -CHUNK_LENGTH / 2);
      deck.receiveShadow = true;
      group.add(deck);
      this.disposables.push(deckGeo);

      const railGeo = new THREE.BoxGeometry(0.18, 0.16, CHUNK_LENGTH);
      for (const sx of [-ROAD_WIDTH / 2 + 0.12, ROAD_WIDTH / 2 - 0.12]) {
        const rail = new THREE.Mesh(railGeo, this.barrierWoodMat);
        rail.position.set(sx, 0.92, -CHUNK_LENGTH / 2);
        rail.castShadow = true;
        group.add(rail);
      }
      this.disposables.push(railGeo);

      const postGeo = new THREE.BoxGeometry(0.24, 1.25, 0.24);
      const flameGeo = new THREE.ConeGeometry(0.14, 0.28, 6);
      this.disposables.push(postGeo, flameGeo);

      for (let z = -3; z >= -CHUNK_LENGTH + 3; z -= 6.5) {
        for (const sx of [-ROAD_WIDTH / 2 + 0.12, ROAD_WIDTH / 2 - 0.12]) {
          const post = new THREE.Mesh(postGeo, this.barrierWoodMat);
          post.position.set(sx, 0.62, z);
          post.castShadow = true;
          group.add(post);

          const flame = new THREE.Mesh(flameGeo, this.flameMat);
          flame.position.set(sx, 1.38, z);
          group.add(flame);
          torchFlames.push(flame);

          const spriteMat = new THREE.SpriteMaterial({
            map: this.textures.glowFlare,
            transparent: true,
            opacity: 0.68,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const flare = new THREE.Sprite(spriteMat);
          flare.position.set(sx, 1.4, z);
          flare.scale.set(1.4, 1.4, 1.4);
          group.add(flare);
          glowSprites.push(flare);
          this.disposables.push(spriteMat);
        }
      }
    } else {
      const roadGeo = new THREE.BoxGeometry(ROAD_WIDTH, 0.4, CHUNK_LENGTH);
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.position.set(0, -0.2, -CHUNK_LENGTH / 2);
      road.receiveShadow = true;
      group.add(road);
      this.disposables.push(roadGeo);

      const curbGeo = new THREE.BoxGeometry(0.45, 0.28, CHUNK_LENGTH);
      for (const sx of [-ROAD_WIDTH / 2 - 0.22, ROAD_WIDTH / 2 + 0.22]) {
        const curb = new THREE.Mesh(curbGeo, this.sandstoneMat);
        curb.position.set(sx, 0.05, -CHUNK_LENGTH / 2);
        curb.receiveShadow = true;
        group.add(curb);
      }
      this.disposables.push(curbGeo);

      const flankGeo = new THREE.PlaneGeometry(36, CHUNK_LENGTH);
      flankGeo.rotateX(-Math.PI / 2);
      for (const sx of [-22, 22]) {
        const flank = new THREE.Mesh(flankGeo, this.grassMat);
        flank.position.set(sx, -0.05, -CHUNK_LENGTH / 2);
        flank.receiveShadow = true;
        group.add(flank);
      }
      this.disposables.push(flankGeo);
    }

    this.populateScenery(group, index, isBridge, torchFlames, glowSprites);

    return {
      group,
      zStart: -index * CHUNK_LENGTH,
      isBridge,
      obstacles: [],
      coins: [],
      torchFlames,
      glowSprites,
    };
  }

  private populateScenery(
    group: THREE.Group,
    index: number,
    isBridge: boolean,
    torchFlames: THREE.Mesh[],
    glowSprites: THREE.Sprite[]
  ): void {
    const sideOffsets = isBridge ? [-9.5, 9.5] : [-6.2, 6.2, -11.5, 11.5];
    const pillarBaseGeo = new THREE.BoxGeometry(1.5, 0.55, 1.5);
    const pillarShaftGeo = new THREE.BoxGeometry(1.05, 4.2, 1.05);
    const pillarCapGeo = new THREE.BoxGeometry(1.6, 0.5, 1.6);
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 5.4, 7);
    const crownGeo = new THREE.DodecahedronGeometry(2.35, 1);
    const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
    const torchBowlGeo = new THREE.CylinderGeometry(0.28, 0.18, 0.35, 8);
    const flameGeo = new THREE.ConeGeometry(0.18, 0.42, 6);

    this.disposables.push(
      pillarBaseGeo,
      pillarShaftGeo,
      pillarCapGeo,
      trunkGeo,
      crownGeo,
      rockGeo,
      torchBowlGeo,
      flameGeo
    );

    if (!isBridge) {
      if (index % 2 === 0) {
        for (const sx of [-ROAD_WIDTH / 2 - 0.8, ROAD_WIDTH / 2 + 0.8]) {
          const base = new THREE.Mesh(pillarBaseGeo, this.darkStoneMat);
          base.position.set(sx, 0.27, -CHUNK_LENGTH * 0.5);
          const shaft = new THREE.Mesh(pillarShaftGeo, this.sandstoneMat);
          shaft.position.set(sx, 2.55, -CHUNK_LENGTH * 0.5);
          shaft.castShadow = true;
          const cap = new THREE.Mesh(pillarCapGeo, this.darkStoneMat);
          cap.position.set(sx, 4.85, -CHUNK_LENGTH * 0.5);
          const bowl = new THREE.Mesh(torchBowlGeo, this.darkStoneMat);
          bowl.position.set(sx, 5.25, -CHUNK_LENGTH * 0.5);
          const flame = new THREE.Mesh(flameGeo, this.flameMat);
          flame.position.set(sx, 5.58, -CHUNK_LENGTH * 0.5);

          const spriteMat = new THREE.SpriteMaterial({
            map: this.textures.glowFlare,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const flare = new THREE.Sprite(spriteMat);
          flare.position.set(sx, 5.65, -CHUNK_LENGTH * 0.5);
          flare.scale.set(2.2, 2.2, 2.2);

          group.add(base, shaft, cap, bowl, flame, flare);
          torchFlames.push(flame);
          glowSprites.push(flare);
          this.disposables.push(spriteMat);
        }

        const topBeamGeo = new THREE.BoxGeometry(ROAD_WIDTH + 3.2, 0.85, 1.3);
        const topBeam = new THREE.Mesh(topBeamGeo, this.sandstoneMat);
        topBeam.position.set(0, 5.25, -CHUNK_LENGTH * 0.5);
        topBeam.castShadow = true;
        group.add(topBeam);
        this.disposables.push(topBeamGeo);
      }

      if (index % 3 === 1) {
        const sx = index % 2 === 0 ? -9.5 : 9.5;
        const shrine = new THREE.Group();
        shrine.position.set(sx, 0, -CHUNK_LENGTH * 0.65);
        const step1 = new THREE.Mesh(
          new THREE.BoxGeometry(4.4, 1.2, 4.4),
          this.sandstoneMat
        );
        step1.position.y = 0.6;
        const step2 = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 1.4, 3.2),
          this.darkStoneMat
        );
        step2.position.y = 1.9;
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(2.6, 1.8, 4),
          this.sandstoneMat
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 3.5;
        shrine.add(step1, step2, roof);
        group.add(shrine);
        this.disposables.push(step1.geometry, step2.geometry, roof.geometry);
      }
    }

    for (let i = 0; i < sideOffsets.length; i++) {
      const sx = sideOffsets[i];
      for (let z = -3.5; z > -CHUNK_LENGTH; z -= 8.5) {
        const tree = new THREE.Group();
        const jitterX = (((i * 19 + Math.abs(z) * 7) % 10) - 5) * 0.25;
        const scale = 0.85 + (((i + Math.abs(z)) * 13) % 5) * 0.1;
        tree.position.set(sx + jitterX, isBridge ? -1.4 : 0, z);
        tree.scale.setScalar(scale);

        const trunk = new THREE.Mesh(trunkGeo, this.barkMat);
        trunk.position.y = 2.7;
        trunk.castShadow = true;
        const crown1 = new THREE.Mesh(crownGeo, this.foliageMat);
        crown1.position.set(0, 5.7, 0);
        crown1.castShadow = true;
        const crown2 = new THREE.Mesh(crownGeo, this.foliageMat);
        crown2.scale.setScalar(0.72);
        crown2.position.set(1.1, 4.9, 0.6);
        const crown3 = new THREE.Mesh(crownGeo, this.foliageMat);
        crown3.scale.setScalar(0.68);
        crown3.position.set(-1.1, 5.0, -0.5);
        tree.add(trunk, crown1, crown2, crown3);
        group.add(tree);

        if (!isBridge && i < 2) {
          const rock = new THREE.Mesh(rockGeo, this.darkStoneMat);
          rock.position.set(sx + (sx < 0 ? 1.2 : -1.2), 0.35, z - 3.5);
          rock.scale.set(1.1, 0.72, 0.9);
          group.add(rock);
        }
      }
    }
  }

  public reset(safeStart: boolean): void {
    this.waveCounter = 1;
    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      chunk.zStart = -i * CHUNK_LENGTH;
      chunk.group.position.z = chunk.zStart;
      this.clearChunkEntities(chunk);
      if (safeStart && i < 2) {
        this.spawnStarterCoins(chunk);
      } else {
        this.populateChunkGameplay(chunk);
      }
    }
  }

  private clearChunkEntities(chunk: WorldChunk): void {
    for (const obs of chunk.obstacles) {
      chunk.group.remove(obs.mesh);
    }
    for (const c of chunk.coins) {
      chunk.group.remove(c.mesh);
    }
    chunk.obstacles = [];
    chunk.coins = [];
  }

  private spawnStarterCoins(chunk: WorldChunk): void {
    for (let i = 0; i < 4; i++) {
      this.addCoin(chunk, 1, -8 - i * 3.8, 0.9, i * 0.4);
    }
  }

  private addCoin(
    chunk: WorldChunk,
    lane: number,
    localZ: number,
    y: number,
    phase: number
  ): void {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(this.coinDiscGeo, this.coinGoldMat);
    const rim = new THREE.Mesh(this.coinRimGeo, this.coinRimMat);
    g.add(disc, rim);
    g.position.set(LANE_X[lane], y, localZ);
    chunk.group.add(g);
    chunk.coins.push({
      mesh: g,
      lane,
      localZ,
      y,
      collected: false,
      phase,
    });
  }

  private addObstacle(
    chunk: WorldChunk,
    lane: number,
    localZ: number,
    kind: ObstacleKind
  ): void {
    const g = new THREE.Group();
    g.position.set(LANE_X[lane], 0, localZ);
    let halfWidth = 0.85;
    let minY = 0;
    let maxY = 1.15;

    if (kind === 'rock') {
      const r1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.82, 0),
        this.darkStoneMat
      );
      r1.scale.set(1.15, 0.88, 1.0);
      r1.position.y = 0.62;
      r1.castShadow = true;
      const r2 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45, 0),
        this.foliageMat
      );
      r2.position.set(-0.32, 0.95, 0.25);
      g.add(r1, r2);
      this.disposables.push(r1.geometry, r2.geometry);
      maxY = 1.15;
    } else if (kind === 'barrier') {
      const postL = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.15, 0.18),
        this.barrierWoodMat
      );
      postL.position.set(-0.78, 0.57, 0);
      const postR = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.15, 0.18),
        this.barrierWoodMat
      );
      postR.position.set(0.78, 0.57, 0);
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.42, 0.18),
        this.warningPaintMat
      );
      plank.position.set(0, 0.92, 0);
      plank.castShadow = true;
      g.add(postL, postR, plank);
      this.disposables.push(postL.geometry, postR.geometry, plank.geometry);
      maxY = 1.15;
    } else if (kind === 'trunk') {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.58, 1.95, 10),
        this.barkMat
      );
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.52;
      log.castShadow = true;
      const moss = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.18, 0.5),
        this.foliageMat
      );
      moss.position.set(0.2, 0.98, 0);
      g.add(log, moss);
      this.disposables.push(log.geometry, moss.geometry);
      maxY = 1.05;
    } else if (kind === 'wall') {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 2.35, 0.72),
        this.sandstoneMat
      );
      block.position.y = 1.17;
      block.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(2.05, 0.28, 0.84),
        this.darkStoneMat
      );
      cap.position.y = 2.42;
      g.add(block, cap);
      this.disposables.push(block.geometry, cap.geometry);
      maxY = 2.5;
    } else if (kind === 'lintel') {
      const pL = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 2.75, 0.28),
        this.barrierWoodMat
      );
      pL.position.set(-0.98, 1.37, 0);
      const pR = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 2.75, 0.28),
        this.barrierWoodMat
      );
      pR.position.set(0.98, 1.37, 0);
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 1.18, 0.45),
        this.sandstoneMat
      );
      beam.position.set(0, 2.02, 0);
      beam.castShadow = true;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.18, 0.5),
        this.warningPaintMat
      );
      trim.position.set(0, 1.46, 0);
      g.add(pL, pR, beam, trim);
      this.disposables.push(
        pL.geometry,
        pR.geometry,
        beam.geometry,
        trim.geometry
      );
      minY = 1.35;
      maxY = 2.75;
    } else if (kind === 'hole') {
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(2.05, 0.08, 2.85),
        this.warningPaintMat
      );
      rim.position.y = 0.04;
      const voidPit = new THREE.Mesh(
        new THREE.PlaneGeometry(1.78, 2.55),
        this.holeVoidMat
      );
      voidPit.rotation.x = -Math.PI / 2;
      voidPit.position.y = 0.09;
      g.add(rim, voidPit);
      this.disposables.push(rim.geometry, voidPit.geometry);
      halfWidth = 0.92;
      maxY = 0.35;
    }

    chunk.group.add(g);
    chunk.obstacles.push({
      mesh: g,
      lane,
      localZ,
      kind,
      halfWidth,
      minY,
      maxY,
      hit: false,
    });
  }

  private populateChunkGameplay(chunk: WorldChunk): void {
    const seed = this.waveCounter++;
    const zPositions = [-8.5, -20.5];

    for (let w = 0; w < zPositions.length; w++) {
      const lz = zPositions[w];
      const pattern = (seed + w * 3) % 6;
      const laneA = (seed + w) % 3;
      const laneB = (laneA + 1) % 3;
      const laneC = (laneA + 2) % 3;

      if (pattern === 0) {
        this.addObstacle(
          chunk,
          laneA,
          lz,
          chunk.isBridge ? 'barrier' : 'rock'
        );
        for (let i = -1; i <= 1; i++) {
          this.addCoin(chunk, laneA, lz + i * 2.1, i === 0 ? 2.15 : 1.35, i);
        }
      } else if (pattern === 1) {
        this.addObstacle(chunk, laneA, lz, 'lintel');
        for (let i = -1; i <= 1; i++) {
          this.addCoin(chunk, laneA, lz + i * 2.0, 0.65, i);
        }
        this.addObstacle(chunk, laneB, lz, 'wall');
      } else if (pattern === 2) {
        this.addObstacle(chunk, laneA, lz, 'wall');
        this.addObstacle(chunk, laneB, lz, 'barrier');
        for (let i = 0; i < 3; i++) {
          this.addCoin(chunk, laneC, lz + 2 - i * 2.2, 0.9, i);
        }
      } else if (pattern === 3) {
        this.addObstacle(chunk, laneA, lz, 'trunk');
        for (let i = 0; i < 3; i++) {
          this.addCoin(chunk, laneB, lz + 2 - i * 2.2, 0.95, i);
        }
      } else if (pattern === 4 && !chunk.isBridge) {
        this.addObstacle(chunk, laneA, lz, 'hole');
        for (let i = -1; i <= 1; i++) {
          this.addCoin(chunk, laneA, lz + i * 2.0, i === 0 ? 2.1 : 1.35, i);
        }
      } else {
        this.addObstacle(chunk, laneA, lz, 'barrier');
        this.addObstacle(chunk, laneC, lz, 'rock');
        for (let i = 0; i < 3; i++) {
          this.addCoin(chunk, laneB, lz + 2 - i * 2.2, 0.9, i);
        }
      }
    }
  }

  public spawnBurst(
    wx: number,
    wy: number,
    wz: number,
    colorHex: number,
    count: number
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.life = 0.45 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.mesh.position.set(wx, wy, wz);
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      p.vel.set(
        Math.cos(ang) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(ang) * spd
      );
      spawned++;
      if (spawned >= count) break;
    }
  }

  public update(
    playerZ: number,
    distance: number,
    elapsed: number,
    dt: number,
    animateGameplayItems: boolean
  ): BiomeStage {
    for (const chunk of this.chunks) {
      if (chunk.zStart - CHUNK_LENGTH > playerZ + 18) {
        let minZ = chunk.zStart;
        for (const other of this.chunks) {
          if (other.zStart < minZ) minZ = other.zStart;
        }
        chunk.zStart = minZ - CHUNK_LENGTH;
        chunk.group.position.z = chunk.zStart;
        if (animateGameplayItems) {
          this.clearChunkEntities(chunk);
          this.populateChunkGameplay(chunk);
        }
      }

      for (const c of chunk.coins) {
        if (!c.collected) {
          c.mesh.rotation.y = elapsed * 3.6 + c.phase;
          c.mesh.position.y = c.y + Math.sin(elapsed * 4.2 + c.phase) * 0.14;
        }
      }
      for (let i = 0; i < chunk.torchFlames.length; i++) {
        const fl = chunk.torchFlames[i];
        const flicker = 0.85 + Math.sin(elapsed * 16 + i * 2.1) * 0.22;
        fl.scale.set(flicker, 0.9 + flicker * 0.3, flicker);
        if (chunk.glowSprites[i]) {
          chunk.glowSprites[i].scale.setScalar(1.7 * flicker);
        }
      }
    }

    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 5 * dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity =
        p.life / p.maxLife;
    }

    this.textures.water.offset.y -= dt * 0.28;

    const stageIdx =
      distance >= 900 ? 3 : distance >= 550 ? 2 : distance >= 250 ? 1 : 0;
    return STAGES[stageIdx];
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
