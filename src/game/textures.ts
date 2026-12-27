import * as THREE from 'three';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProceduralTextureLibrary {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  lightPool: THREE.CanvasTexture;
  facades: FacadeTextureSet[];
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#2d333a';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  const rand = mulberry32(101);
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = 34 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);

    const rv = 185 + Math.floor(rand() * 55);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Subtle longitudinal tire polish streaks
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, 'rgba(20,24,28,0)');
  grad.addColorStop(0.28, 'rgba(18,22,26,0.16)');
  grad.addColorStop(0.5, 'rgba(20,24,28,0)');
  grad.addColorStop(0.72, 'rgba(18,22,26,0.16)');
  grad.addColorStop(1, 'rgba(20,24,28,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rGrad = rctx.createLinearGradient(0, 0, size, 0);
  rGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rGrad.addColorStop(0.28, 'rgba(120,120,120,0.35)');
  rGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  rGrad.addColorStop(0.72, 'rgba(120,120,120,0.35)');
  rGrad.addColorStop(1, 'rgba(255,255,255,0)');
  rctx.fillStyle = rGrad;
  rctx.fillRect(0, 0, size, size);

  return {
    map: configureTexture(colorCanvas, true, anisotropy, 1, 1),
    roughness: configureTexture(roughCanvas, false, anisotropy, 1, 1),
  };
}

function createSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9aa2a8';
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(202);
  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = 135 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(65, 72, 78, 0.35)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  return configureTexture(canvas, true, anisotropy, 2, 2);
}

function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4c6d56';
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(303);
  for (let i = 0; i < 5000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const g = 88 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.74)})`;
    ctx.fillRect(x, y, 2, 3);
  }

  return configureTexture(canvas, true, anisotropy, 26, 26);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(6, 10, 14, 0.78)');
  grad.addColorStop(0.55, 'rgba(6, 10, 14, 0.42)');
  grad.addColorStop(0.85, 'rgba(6, 10, 14, 0.12)');
  grad.addColorStop(1, 'rgba(6, 10, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(226, 232, 238, 0.65)');
  grad.addColorStop(0.45, 'rgba(203, 213, 222, 0.35)');
  grad.addColorStop(1, 'rgba(180, 192, 204, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLightPoolTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.03,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(255, 224, 152, 0.92)');
  grad.addColorStop(0.28, 'rgba(255, 198, 108, 0.52)');
  grad.addColorStop(0.62, 'rgba(255, 172, 76, 0.18)');
  grad.addColorStop(1, 'rgba(255, 156, 64, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFacadeSet(
  seed: number,
  wallColor: string,
  bandColor: string,
  glassColor: string,
  cols: number,
  rows: number,
  style: 'curtain' | 'modern' | 'masonry',
  anisotropy: number,
): FacadeTextureSet {
  const width = 256;
  const height = 256;

  const albedo = document.createElement('canvas');
  albedo.width = width;
  albedo.height = height;
  const actx = albedo.getContext('2d')!;

  const emissive = document.createElement('canvas');
  emissive.width = width;
  emissive.height = height;
  const ectx = emissive.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = width;
  rough.height = height;
  const rctx = rough.getContext('2d')!;

  actx.fillStyle = wallColor;
  actx.fillRect(0, 0, width, height);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, width, height);

  // Masonry/concrete high roughness (~0.85)
  rctx.fillStyle = style === 'curtain' ? '#6a6a6a' : '#dcdcdc';
  rctx.fillRect(0, 0, width, height);

  const rand = mulberry32(seed);
  const cellW = width / cols;
  const cellH = height / rows;

  const warmTones = ['#ffdca0', '#ffe8be', '#b8e0ff', '#ffcb88', '#e6f4ff'];

  for (let r = 0; r < rows; r++) {
    const yBase = r * cellH;
    // Horizontal spandrel band
    if (style !== 'curtain') {
      actx.fillStyle = bandColor;
      actx.fillRect(0, yBase + cellH - 3, width, 3);
    }

    for (let c = 0; c < cols; c++) {
      const xBase = c * cellW;
      const padX = style === 'curtain' ? 2 : style === 'modern' ? 3 : 6;
      const padY = style === 'curtain' ? 4 : style === 'modern' ? 6 : 7;

      const wx = xBase + padX;
      const wy = yBase + padY;
      const ww = Math.max(4, cellW - padX * 2);
      const wh = Math.max(4, cellH - padY * 2);

      // Subtle tint variation per glass pane
      actx.fillStyle = glassColor;
      actx.fillRect(wx, wy, ww, wh);

      // Slight reflection diagonal sheen
      const sheen = rand() * 0.14;
      actx.fillStyle = `rgba(180, 215, 240, ${0.08 + sheen})`;
      actx.fillRect(wx, wy, ww, wh * 0.35);

      // Smooth glass roughness (~0.18)
      rctx.fillStyle = '#303030';
      rctx.fillRect(wx, wy, ww, wh);

      // Window lighting pattern for night/golden hour emissive
      const litChance = style === 'curtain' ? 0.38 : style === 'modern' ? 0.3 : 0.24;
      if (rand() < litChance) {
        const tone = warmTones[Math.floor(rand() * warmTones.length)];
        const alpha = 0.55 + rand() * 0.45;
        ectx.fillStyle = tone;
        ectx.globalAlpha = alpha;
        ectx.fillRect(wx + 1, wy + 1, Math.max(2, ww - 2), Math.max(2, wh - 2));
        ectx.globalAlpha = 1;
      }
    }
  }

  return {
    map: configureTexture(albedo, true, anisotropy, 1, 1),
    emissiveMap: configureTexture(emissive, true, anisotropy, 1, 1),
    roughnessMap: configureTexture(rough, false, anisotropy, 1, 1),
  };
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureLibrary {
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const asphalt = createAsphaltTextures(anisotropy);
  const sidewalkMap = createSidewalkTexture(anisotropy);
  const grassMap = createGrassTexture(anisotropy);
  grassMap.repeat.set(52, 52);
  const contactShadow = createContactShadowTexture();
  const smokePuff = createSmokePuffTexture();
  const lightPool = createLightPoolTexture();

  const facades: FacadeTextureSet[] = [
    createFacadeSet(401, '#607484', '#4b5c69', '#1e3a4c', 8, 12, 'curtain', anisotropy),
    createFacadeSet(402, '#8b99a3', '#6f7e88', '#203a49', 6, 10, 'modern', anisotropy),
    createFacadeSet(403, '#9a9188', '#7d746c', '#253c48', 5, 8, 'masonry', anisotropy),
    createFacadeSet(404, '#506472', '#3d4d58', '#1b3140', 10, 14, 'curtain', anisotropy),
    createFacadeSet(405, '#7e868e', '#656c73', '#223645', 6, 8, 'modern', anisotropy),
  ];

  const dispose = () => {
    asphalt.map.dispose();
    asphalt.roughness.dispose();
    sidewalkMap.dispose();
    grassMap.dispose();
    contactShadow.dispose();
    smokePuff.dispose();
    lightPool.dispose();
    facades.forEach((f) => {
      f.map.dispose();
      f.emissiveMap.dispose();
      f.roughnessMap.dispose();
    });
  };

  return {
    asphaltMap: asphalt.map,
    asphaltRoughness: asphalt.roughness,
    sidewalkMap,
    grassMap,
    contactShadow,
    smokePuff,
    lightPool,
    facades,
    dispose,
  };
}
