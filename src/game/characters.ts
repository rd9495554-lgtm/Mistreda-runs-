import * as THREE from 'three';
import { DecodedGifFrame, loadAnimatedGifFrames } from './gifLoader';
import { ProceduralTextureSet } from './textures';

export type MistredaPose = 'idle' | 'run' | 'jump' | 'slide' | 'stumble' | 'caught';

export interface MistredaGifRig {
  root: THREE.Group;
  spriteMesh: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  animate: (
    pose: MistredaPose,
    elapsed: number,
    dt: number,
    speedRatio: number,
    jumpHeight: number,
    slideProgress: number,
    stumbleTimer: number
  ) => void;
  dispose: () => void;
}

export interface ZombieRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  animate: (runPhase: number, dangerLevel: number, elapsed: number) => void;
  dispose: () => void;
}

export function createMistredaGifCharacter(
  gifUrl: string,
  textures: ProceduralTextureSet
): MistredaGifRig {
  const root = new THREE.Group();

  const texCanvas = document.createElement('canvas');
  texCanvas.width = 384;
  texCanvas.height = 512;
  const texCtx = texCanvas.getContext('2d')!;

  const map = new THREE.CanvasTexture(texCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;

  let frames: DecodedGifFrame[] = [];
  let currentFrameIdx = -1;
  let frameTimer = 0;

  const fallbackImg = new Image();
  fallbackImg.crossOrigin = 'anonymous';
  fallbackImg.onload = () => {
    if (frames.length === 0) {
      texCanvas.width = fallbackImg.naturalWidth || 384;
      texCanvas.height = fallbackImg.naturalHeight || 512;
      texCtx.clearRect(0, 0, texCanvas.width, texCanvas.height);
      texCtx.drawImage(fallbackImg, 0, 0);
      map.needsUpdate = true;
    }
  };
  fallbackImg.src = gifUrl;

  loadAnimatedGifFrames(gifUrl)
    .then((decoded) => {
      if (decoded.frames.length > 0) {
        frames = decoded.frames;
        texCanvas.width = decoded.width;
        texCanvas.height = decoded.height;
        texCtx.clearRect(0, 0, decoded.width, decoded.height);
        texCtx.drawImage(frames[0].canvas, 0, 0);
        currentFrameIdx = 0;
        map.needsUpdate = true;
      }
    })
    .catch((err) => {
      console.error('Failed to decode character GIF frames:', err);
    });

  // Crisp 3:4 full-body billboard anchored at y = 0 so head-to-shoe visibility is 100% clear
  const charHeight = 2.42;
  const charWidth = charHeight * (384 / 512);
  const geom = new THREE.PlaneGeometry(charWidth, charHeight);
  geom.translate(0, charHeight * 0.5, 0);

  const mat = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
  });

  const spriteMesh = new THREE.Mesh(geom, mat);
  spriteMesh.renderOrder = 3;
  root.add(spriteMesh);

  const shadowGeo = new THREE.PlaneGeometry(1.55, 1.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const setFrame = (idx: number) => {
    if (frames.length === 0) return;
    const safeIdx = ((idx % frames.length) + frames.length) % frames.length;
    if (safeIdx !== currentFrameIdx) {
      currentFrameIdx = safeIdx;
      texCtx.clearRect(0, 0, texCanvas.width, texCanvas.height);
      texCtx.drawImage(frames[safeIdx].canvas, 0, 0);
      map.needsUpdate = true;
    }
  };

  const animate = (
    pose: MistredaPose,
    elapsed: number,
    dt: number,
    speedRatio: number,
    jumpHeight: number,
    slideProgress: number,
    stumbleTimer: number
  ) => {
    const sScale = Math.max(0.45, 1 - jumpHeight * 0.25);
    shadowPlane.position.y = 0.025 - jumpHeight;
    shadowPlane.scale.set(sScale, 1, sScale);
    shadowMat.opacity = 0.56 * sScale;

    if (pose === 'idle') {
      frameTimer += dt;
      if (frames.length > 0 && frameTimer >= 0.16) {
        frameTimer = 0;
        setFrame(currentFrameIdx + 1);
      }
      spriteMesh.position.set(0, Math.sin(elapsed * 3.2) * 0.03, 0);
      spriteMesh.scale.set(1, 1, 1);
      spriteMesh.rotation.set(0, 0, 0);
    } else if (pose === 'slide') {
      const t = Math.sin(slideProgress * Math.PI);
      if (frames.length > 0) setFrame(2);
      spriteMesh.scale.set(1 + t * 0.1, 1 - t * 0.44, 1);
      spriteMesh.rotation.set(-t * 0.35, 0, 0);
      spriteMesh.position.set(0, 0, 0);
    } else if (pose === 'jump') {
      if (frames.length > 0) setFrame(1);
      spriteMesh.scale.set(0.96, 1.05, 1);
      spriteMesh.rotation.set(0.08, 0, 0);
      spriteMesh.position.set(0, 0, 0);
    } else if (pose === 'caught') {
      if (frames.length > 0) setFrame(4);
      spriteMesh.scale.set(1, 0.96, 1);
      spriteMesh.rotation.set(-0.22, 0, 0.12);
      spriteMesh.position.set(0, 0, 0);
    } else {
      const frameDuration = 0.07 / Math.max(0.8, speedRatio * 0.92);
      frameTimer += dt;
      while (frameTimer >= frameDuration && frames.length > 0) {
        frameTimer -= frameDuration;
        setFrame(currentFrameIdx + 1);
      }
      const strideBob = Math.abs(Math.sin(elapsed * 13 * speedRatio)) * 0.055;
      const stumbleRoll =
        stumbleTimer > 0 ? Math.sin(stumbleTimer * 30) * 0.16 : 0;
      spriteMesh.position.set(0, strideBob, 0);
      spriteMesh.scale.set(1, 1, 1);
      spriteMesh.rotation.set(0.04, 0, stumbleRoll);
    }

    mat.opacity =
      stumbleTimer > 0 && Math.floor(stumbleTimer * 16) % 2 === 0 ? 0.65 : 1;
  };

  return {
    root,
    spriteMesh,
    shadowPlane,
    animate,
    dispose: () => {
      geom.dispose();
      mat.dispose();
      map.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    },
  };
}

export function createZombieCharacter(
  textures: ProceduralTextureSet
): ZombieRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const skinMat = new THREE.MeshStandardMaterial({
    map: textures.zombieSkin,
    roughness: 0.78,
    metalness: 0.02,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    map: textures.zombieTunic,
    roughness: 0.88,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x2a241f,
    roughness: 0.9,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1d261d,
    roughness: 0.95,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xd9ff3b,
    emissive: 0xa4f018,
    emissiveIntensity: 1.5,
  });
  disposables.push(skinMat, tunicMat, pantsMat, hairMat, eyeMat);

  const makeLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.88, 0);
    const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.82, 8);
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.y = -0.41;
    legMesh.castShadow = true;
    const footGeo = new THREE.BoxGeometry(0.2, 0.12, 0.34);
    const footMesh = new THREE.Mesh(footGeo, pantsMat);
    footMesh.position.set(0, -0.82, -0.06);
    g.add(legMesh, footMesh);
    disposables.push(legGeo, footGeo);
    return g;
  };
  const leftLeg = makeLeg(-0.18);
  const rightLeg = makeLeg(0.18);
  root.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.set(0, 0.9, 0);
  const chestGeo = new THREE.BoxGeometry(0.62, 0.78, 0.36);
  const chestMesh = new THREE.Mesh(chestGeo, tunicMat);
  chestMesh.position.y = 0.39;
  chestMesh.castShadow = true;
  const beltGeo = new THREE.BoxGeometry(0.65, 0.1, 0.39);
  const beltMesh = new THREE.Mesh(beltGeo, hairMat);
  beltMesh.position.y = 0.08;
  torso.add(chestMesh, beltMesh);
  disposables.push(chestGeo, beltGeo);
  root.add(torso);

  const makeArm = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 1.54, 0);
    const armGeo = new THREE.CylinderGeometry(0.085, 0.07, 0.72, 8);
    const armMesh = new THREE.Mesh(armGeo, skinMat);
    armMesh.rotation.x = -Math.PI / 2.2;
    armMesh.position.set(0, -0.05, -0.34);
    armMesh.castShadow = true;
    g.add(armMesh);
    disposables.push(armGeo);
    return g;
  };
  const leftArm = makeArm(-0.4);
  const rightArm = makeArm(0.4);
  root.add(leftArm, rightArm);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const skullGeo = new THREE.BoxGeometry(0.46, 0.48, 0.44);
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.position.y = 0.24;
  skull.castShadow = true;
  const hairCapGeo = new THREE.BoxGeometry(0.49, 0.14, 0.46);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.y = 0.46;
  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.1, 0.27, -0.22);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.1, 0.27, -0.22);
  head.add(skull, hairCap, eyeL, eyeR);
  disposables.push(skullGeo, hairCapGeo, eyeGeo);
  root.add(head);

  const shadowGeo = new THREE.PlaneGeometry(1.3, 1.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.02;
  root.add(shadow);
  disposables.push(shadowGeo, shadowMat);

  const animate = (runPhase: number, dangerLevel: number, elapsed: number) => {
    const stride = Math.sin(runPhase * 0.92);
    leftLeg.rotation.x = stride * 0.72;
    rightLeg.rotation.x = -stride * 0.72;
    torso.position.y = 0.9 + Math.abs(Math.cos(runPhase * 0.92)) * 0.08;
    torso.rotation.x = 0.18 + (dangerLevel > 0 ? 0.14 : 0);
    head.rotation.z = Math.sin(elapsed * 4.5) * 0.1;
    leftArm.rotation.x = Math.sin(elapsed * 7) * 0.16;
    rightArm.rotation.x = -Math.sin(elapsed * 7) * 0.16;
  };

  return {
    root,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    torso,
    head,
    animate,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
