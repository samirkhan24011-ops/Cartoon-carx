import * as THREE from 'three';
import type { ProceduralTextureLibrary } from './textures';
import { CITY_CONSTANTS, type BoxCollider, type CityLayout, type MinimapBuilding } from './types';

export interface CityBuildResult {
  group: THREE.Group;
  layout: CityLayout;
  facadeMaterials: THREE.MeshStandardMaterial[];
  lampEmissiveMaterials: THREE.MeshStandardMaterial[];
  crownMaterials: THREE.MeshStandardMaterial[];
  roadLightPoolMaterial: THREE.MeshBasicMaterial;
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

export function buildApexMetropolis(textures: ProceduralTextureLibrary): CityBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const clonedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const {
    WORLD_BOUND,
    MAIN_ROAD_WIDTH,
    RING_OFFSET,
    RING_ROAD_WIDTH,
    OUTER_RING_OFFSET,
    OUTER_RING_WIDTH,
  } = CITY_CONSTANTS;

  const colliders: BoxCollider[] = [];
  const minimapBuildings: MinimapBuilding[] = [];
  const facadeMaterials: THREE.MeshStandardMaterial[] = [];
  const lampEmissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const crownMaterials: THREE.MeshStandardMaterial[] = [];

  const rand = mulberry32(2026);

  // Extended terrain fading seamlessly into distant horizon fog
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.grassMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const ground = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2800, 2800)), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  group.add(ground);

  // Distant mountain ridge ring for natural outdoor framing across the larger world
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3d515e,
      roughness: 0.98,
      metalness: 0.0,
    }),
  );
  const hillGeo = trackGeo(new THREE.ConeGeometry(210, 175, 7));
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const dist = 820 + rand() * 260;
    const h = new THREE.Mesh(hillGeo, hillMat);
    const sx = 1.2 + rand() * 1.6;
    const sy = 0.65 + rand() * 1.25;
    h.scale.set(sx, sy, 0.95 + rand() * 0.9);
    h.position.set(Math.cos(angle) * dist, (175 * sy) / 2 - 24, Math.sin(angle) * dist);
    h.rotation.y = rand() * Math.PI;
    group.add(h);
  }

  // Helper to create road material with tiled asphalt matching road dimensions
  const createRoadMat = (length: number, width: number) => {
    const mapClone = textures.asphaltMap.clone();
    mapClone.repeat.set(Math.max(1, width / 12), Math.max(1, length / 12));
    mapClone.needsUpdate = true;
    clonedTextures.push(mapClone);

    const roughClone = textures.asphaltRoughness.clone();
    roughClone.repeat.set(Math.max(1, width / 12), Math.max(1, length / 12));
    roughClone.needsUpdate = true;
    clonedTextures.push(roughClone);

    return trackMat(
      new THREE.MeshStandardMaterial({
        map: mapClone,
        roughnessMap: roughClone,
        roughness: 0.86,
        metalness: 0.08,
      }),
    );
  };

  const addRoad = (w: number, d: number, x: number, z: number, y: number) => {
    const mat = createRoadMat(Math.max(w, d), Math.min(w, d));
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.14, d)), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Grand crossing boulevards extending across the entire 1080m map
  const mainLen = WORLD_BOUND * 2 + 28;
  addRoad(MAIN_ROAD_WIDTH, mainLen, 0, 0, -0.055);
  addRoad(mainLen, MAIN_ROAD_WIDTH, 0, 0, -0.04);

  // Inner downtown ring loop (±130)
  const innerSpan = RING_OFFSET * 2 + RING_ROAD_WIDTH;
  for (const s of [-1, 1]) {
    addRoad(RING_ROAD_WIDTH, innerSpan, s * RING_OFFSET, 0, -0.025);
    addRoad(innerSpan, RING_ROAD_WIDTH, 0, s * RING_OFFSET, -0.015);
  }

  // Outer expressway ring loop (±320)
  const outerSpan = OUTER_RING_OFFSET * 2 + OUTER_RING_WIDTH;
  for (const s of [-1, 1]) {
    addRoad(OUTER_RING_WIDTH, outerSpan, s * OUTER_RING_OFFSET, 0, -0.01);
    addRoad(outerSpan, OUTER_RING_WIDTH, 0, s * OUTER_RING_OFFSET, -0.002);
  }

  // Lane markings & crosswalks (instanced for fast performance across the huge map!)
  const lineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebe6d6,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const yellowLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca93d,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const whiteMarkTransforms: Array<{ x: number; z: number; sx: number; sz: number }> = [];
  const yellowMarkTransforms: Array<{ x: number; z: number; sx: number; sz: number }> = [];

  const nearJunction = (p: number) =>
    Math.abs(p) < MAIN_ROAD_WIDTH * 0.65 ||
    Math.abs(Math.abs(p) - RING_OFFSET) < RING_ROAD_WIDTH * 0.72 ||
    Math.abs(Math.abs(p) - OUTER_RING_OFFSET) < OUTER_RING_WIDTH * 0.7;

  // Main boulevard markings
  for (let p = -WORLD_BOUND + 12; p <= WORLD_BOUND - 12; p += 14) {
    if (nearJunction(p)) continue;
    yellowMarkTransforms.push({ x: -0.45, z: p, sx: 0.24, sz: 14 });
    yellowMarkTransforms.push({ x: 0.45, z: p, sx: 0.24, sz: 14 });
    whiteMarkTransforms.push({ x: -8, z: p, sx: 0.18, sz: 4.8 });
    whiteMarkTransforms.push({ x: 8, z: p, sx: 0.18, sz: 4.8 });

    yellowMarkTransforms.push({ x: p, z: -0.45, sx: 14, sz: 0.24 });
    yellowMarkTransforms.push({ x: p, z: 0.45, sx: 14, sz: 0.24 });
    whiteMarkTransforms.push({ x: p, z: -8, sx: 4.8, sz: 0.18 });
    whiteMarkTransforms.push({ x: p, z: 8, sx: 4.8, sz: 0.18 });
  }

  // Inner ring markings
  for (const s of [-1, 1]) {
    for (let p = -RING_OFFSET + 14; p <= RING_OFFSET - 14; p += 14) {
      if (Math.abs(p) < MAIN_ROAD_WIDTH * 0.65) continue;
      whiteMarkTransforms.push({ x: s * RING_OFFSET, z: p, sx: 0.2, sz: 5.0 });
      whiteMarkTransforms.push({ x: p, z: s * RING_OFFSET, sx: 5.0, sz: 0.2 });
    }
  }

  // Outer expressway ring markings (double yellow center + dashed lane dividers)
  for (const s of [-1, 1]) {
    for (let p = -OUTER_RING_OFFSET + 16; p <= OUTER_RING_OFFSET - 16; p += 14) {
      if (Math.abs(p) < MAIN_ROAD_WIDTH * 0.65 || Math.abs(Math.abs(p) - RING_OFFSET) < RING_ROAD_WIDTH * 0.72) {
        continue;
      }
      yellowMarkTransforms.push({ x: s * OUTER_RING_OFFSET - 0.35, z: p, sx: 0.2, sz: 14 });
      yellowMarkTransforms.push({ x: s * OUTER_RING_OFFSET + 0.35, z: p, sx: 0.2, sz: 14 });
      whiteMarkTransforms.push({ x: s * OUTER_RING_OFFSET - 7, z: p, sx: 0.18, sz: 4.6 });
      whiteMarkTransforms.push({ x: s * OUTER_RING_OFFSET + 7, z: p, sx: 0.18, sz: 4.6 });

      yellowMarkTransforms.push({ x: p, z: s * OUTER_RING_OFFSET - 0.35, sx: 14, sz: 0.2 });
      yellowMarkTransforms.push({ x: p, z: s * OUTER_RING_OFFSET + 0.35, sx: 14, sz: 0.2 });
      whiteMarkTransforms.push({ x: p, z: s * OUTER_RING_OFFSET - 7, sx: 4.6, sz: 0.18 });
      whiteMarkTransforms.push({ x: p, z: s * OUTER_RING_OFFSET + 7, sx: 4.6, sz: 0.18 });
    }
  }

  // Zebra crosswalks at central grand intersection and 4 inner ring junctions
  const addCrosswalk = (cx: number, cz: number, roadW: number) => {
    const cwOff = roadW / 2 + 2.2;
    for (let i = -roadW / 2 + 2.4; i <= roadW / 2 - 2.4; i += 2.6) {
      whiteMarkTransforms.push({ x: cx + i, z: cz + cwOff, sx: 1.2, sz: 3.6 });
      whiteMarkTransforms.push({ x: cx + i, z: cz - cwOff, sx: 1.2, sz: 3.6 });
      whiteMarkTransforms.push({ x: cx + cwOff, z: cz + i, sx: 3.6, sz: 1.2 });
      whiteMarkTransforms.push({ x: cx - cwOff, z: cz + i, sx: 3.6, sz: 1.2 });
    }
  };
  addCrosswalk(0, 0, MAIN_ROAD_WIDTH);
  for (const s of [-1, 1]) {
    addCrosswalk(s * RING_OFFSET, 0, RING_ROAD_WIDTH);
    addCrosswalk(0, s * RING_OFFSET, RING_ROAD_WIDTH);
  }

  const unitPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const dummy = new THREE.Object3D();

  const whiteMarks = new THREE.InstancedMesh(unitPlaneGeo, lineMat, whiteMarkTransforms.length);
  whiteMarkTransforms.forEach((m, i) => {
    dummy.position.set(m.x, 0.072, m.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(m.sx, m.sz, 1);
    dummy.updateMatrix();
    whiteMarks.setMatrixAt(i, dummy.matrix);
  });
  whiteMarks.instanceMatrix.needsUpdate = true;
  whiteMarks.computeBoundingSphere();
  whiteMarks.receiveShadow = true;
  group.add(whiteMarks);

  const yellowMarks = new THREE.InstancedMesh(unitPlaneGeo, yellowLineMat, yellowMarkTransforms.length);
  yellowMarkTransforms.forEach((m, i) => {
    dummy.position.set(m.x, 0.073, m.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(m.sx, m.sz, 1);
    dummy.updateMatrix();
    yellowMarks.setMatrixAt(i, dummy.matrix);
  });
  yellowMarks.instanceMatrix.needsUpdate = true;
  yellowMarks.computeBoundingSphere();
  yellowMarks.receiveShadow = true;
  group.add(yellowMarks);

  // Raised concrete sidewalk plaza blocks for all city sectors
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalkMap,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const addPlazaBlock = (cx: number, cz: number, w: number, d: number) => {
    const plaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.28, d)), sidewalkMat);
    plaza.position.set(cx, 0.0, cz);
    plaza.receiveShadow = true;
    group.add(plaza);
  };

  // Compute intervals along one axis between main road, inner ring, outer ring, and world edge
  const intervals: Array<{ min: number; max: number }> = [
    { min: MAIN_ROAD_WIDTH / 2 + 0.5, max: RING_OFFSET - RING_ROAD_WIDTH / 2 - 0.5 },
    { min: RING_OFFSET + RING_ROAD_WIDTH / 2 + 0.5, max: OUTER_RING_OFFSET - OUTER_RING_WIDTH / 2 - 0.5 },
    { min: OUTER_RING_OFFSET + OUTER_RING_WIDTH / 2 + 0.5, max: WORLD_BOUND - 14 },
  ];

  for (const ix of intervals) {
    const wx = ix.max - ix.min;
    const cx = (ix.min + ix.max) / 2;
    for (const iz of intervals) {
      const wz = iz.max - iz.min;
      const cz = (iz.min + iz.max) / 2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPlazaBlock(sx * cx, sz * cz, wx, wz);
        }
      }
    }
  }

  // Shared materials for building facades (5 distinct architectural styles)
  for (const set of textures.facades) {
    const fm = trackMat(
      new THREE.MeshStandardMaterial({
        map: set.map,
        roughnessMap: set.roughnessMap,
        emissiveMap: set.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.05,
        roughness: 0.7,
        metalness: 0.3,
      }),
    );
    facadeMaterials.push(fm);
  }

  // Skyscraper illuminated crown strips (warm amber, cool cyan, crisp white)
  const crownColors = [0x38bdf8, 0xffc86b, 0xf1f5f9];
  for (const cc of crownColors) {
    const cm = trackMat(
      new THREE.MeshStandardMaterial({
        color: cc,
        emissive: cc,
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.3,
      }),
    );
    crownMaterials.push(cm);
  }

  const roofConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b535b,
      roughness: 0.9,
      metalness: 0.08,
    }),
  );

  const penthouseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a434c,
      roughness: 0.78,
      metalness: 0.25,
    }),
  );

  const spireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaab4bd,
      roughness: 0.3,
      metalness: 0.85,
    }),
  );

  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff3b30,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  lampEmissiveMaterials.push(beaconMat);

  const isOnRoad = (x: number, z: number, halfW: number, halfD: number): boolean => {
    const pad = 6;
    if (Math.abs(x) < MAIN_ROAD_WIDTH / 2 + halfW + pad) return true;
    if (Math.abs(z) < MAIN_ROAD_WIDTH / 2 + halfD + pad) return true;
    if (Math.abs(Math.abs(x) - RING_OFFSET) < RING_ROAD_WIDTH / 2 + halfW + pad) return true;
    if (Math.abs(Math.abs(z) - RING_OFFSET) < RING_ROAD_WIDTH / 2 + halfD + pad) return true;
    if (Math.abs(Math.abs(x) - OUTER_RING_OFFSET) < OUTER_RING_WIDTH / 2 + halfW + pad) return true;
    if (Math.abs(Math.abs(z) - OUTER_RING_OFFSET) < OUTER_RING_WIDTH / 2 + halfD + pad) return true;
    return false;
  };

  // Shared geometries for buildings so draw calls stay light across 200+ structures
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const spireGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.55, 1, 8));
  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.55, 8, 8));

  const addBuilding = (x: number, z: number, w: number, d: number, h: number) => {
    const styleIdx = Math.floor(rand() * facadeMaterials.length);
    const mat = facadeMaterials[styleIdx];

    const hasPodium = h > 40 && rand() > 0.35;
    if (hasPodium) {
      const podiumH = 9 + rand() * 6;
      const podium = new THREE.Mesh(unitBoxGeo, mat);
      podium.scale.set(w, podiumH, d);
      podium.position.set(x, podiumH / 2, z);
      podium.castShadow = true;
      podium.receiveShadow = true;
      group.add(podium);

      const towerW = w * 0.78;
      const towerD = d * 0.78;
      const tower = new THREE.Mesh(unitBoxGeo, mat);
      tower.scale.set(towerW, h, towerD);
      tower.position.set(x, h / 2, z);
      tower.castShadow = true;
      tower.receiveShadow = true;
      group.add(tower);

      // Flat roof cap + glowing architectural crown band
      const cap = new THREE.Mesh(unitBoxGeo, roofConcreteMat);
      cap.scale.set(towerW + 0.45, 0.8, towerD + 0.45);
      cap.position.set(x, h + 0.4, z);
      group.add(cap);

      const crownMat = crownMaterials[Math.floor(rand() * crownMaterials.length)];
      const crown = new THREE.Mesh(unitBoxGeo, crownMat);
      crown.scale.set(towerW + 0.65, 0.75, towerD + 0.65);
      crown.position.set(x, h - 0.55, z);
      group.add(crown);

      const mechH = 2.8 + rand() * 2.8;
      const mech = new THREE.Mesh(unitBoxGeo, penthouseMat);
      mech.scale.set(towerW * 0.46, mechH, towerD * 0.46);
      mech.position.set(x, h + 0.8 + mechH / 2, z);
      group.add(mech);

      if (h > 58) {
        const spireH = 14 + rand() * 18;
        const spire = new THREE.Mesh(spireGeo, spireMat);
        spire.scale.set(1, spireH, 1);
        spire.position.set(x, h + 0.8 + mechH + spireH / 2, z);
        group.add(spire);

        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(x, h + 0.8 + mechH + spireH + 0.35, z);
        group.add(beacon);
      }
    } else {
      const mesh = new THREE.Mesh(unitBoxGeo, mat);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const cap = new THREE.Mesh(unitBoxGeo, roofConcreteMat);
      cap.scale.set(w + 0.35, 0.65, d + 0.35);
      cap.position.set(x, h + 0.32, z);
      group.add(cap);

      if (h > 30 && rand() > 0.45) {
        const crownMat = crownMaterials[Math.floor(rand() * crownMaterials.length)];
        const crown = new THREE.Mesh(unitBoxGeo, crownMat);
        crown.scale.set(w + 0.48, 0.55, d + 0.48);
        crown.position.set(x, h - 0.5, z);
        group.add(crown);
      }

      if (rand() > 0.5) {
        const hvac = new THREE.Mesh(unitBoxGeo, penthouseMat);
        hvac.scale.set(w * 0.36, 1.9, d * 0.36);
        hvac.position.set(x + (rand() - 0.5) * w * 0.2, h + 1.55, z + (rand() - 0.5) * d * 0.2);
        group.add(hvac);
      }
    }

    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
    minimapBuildings.push({ x, z, w, d });
  };

  // Grid placement spanning downtown, midtown, and outer boulevard districts
  const step = 42;
  for (let gx = -480; gx <= 480; gx += step) {
    for (let gz = -480; gz <= 480; gz += step) {
      const dist = Math.hypot(gx, gz);
      // Downtown core is slightly denser/taller, tapering toward outer boulevard
      const isOuter = dist > 360;
      if (isOuter && rand() < 0.28) continue;

      const w = isOuter ? 20 + rand() * 12 : 18 + rand() * 11;
      const d = isOuter ? 20 + rand() * 12 : 18 + rand() * 11;
      const cx = gx + (rand() - 0.5) * 4;
      const cz = gz + (rand() - 0.5) * 4;
      if (isOnRoad(cx, cz, w / 2, d / 2)) continue;

      const h =
        dist < 165
          ? 42 + rand() * 62 // Soaring downtown glass towers
          : dist < 340
            ? 24 + rand() * 38 // Commercial midtown district
            : 14 + rand() * 22; // Lower outer boulevard district
      addBuilding(cx, cz, w, d, h);
    }
  }

  // Extended Instanced Street Trees along main boulevards & rings
  const treePositions: Array<{ x: number; z: number; scale: number; shade: number }> = [];
  for (let p = -505; p <= 505; p += 32) {
    if (nearJunction(p)) continue;
    for (const s of [-1, 1]) {
      treePositions.push({ x: s * (MAIN_ROAD_WIDTH / 2 + 3.4), z: p, scale: 0.9 + rand() * 0.3, shade: rand() });
      treePositions.push({ x: p, z: s * (MAIN_ROAD_WIDTH / 2 + 3.4), scale: 0.9 + rand() * 0.3, shade: rand() });
    }
  }
  for (let p = -OUTER_RING_OFFSET + 28; p <= OUTER_RING_OFFSET - 28; p += 46) {
    if (nearJunction(p)) continue;
    for (const s of [-1, 1]) {
      treePositions.push({ x: s * (OUTER_RING_OFFSET + OUTER_RING_WIDTH / 2 + 3.2), z: p, scale: 0.95 + rand() * 0.32, shade: rand() });
      treePositions.push({ x: p, z: s * (OUTER_RING_OFFSET + OUTER_RING_WIDTH / 2 + 3.2), scale: 0.95 + rand() * 0.32, shade: rand() });
    }
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 7));
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.96, metalness: 0.0 }),
  );
  const foliageGeo = trackGeo(new THREE.DodecahedronGeometry(1.75, 1));
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.0 }),
  );

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, treePositions.length);
  trunks.castShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const colorTmp = new THREE.Color();
  treePositions.forEach((tp, i) => {
    dummy.position.set(tp.x, 1.4 * tp.scale, tp.z);
    dummy.scale.set(tp.scale, tp.scale, tp.scale);
    dummy.rotation.set(0, tp.shade * Math.PI, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tp.x, 3.6 * tp.scale, tp.z);
    dummy.scale.set(tp.scale * 1.05, tp.scale * 1.15, tp.scale * 1.05);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);

    colorTmp.setHSL(0.32 + tp.shade * 0.05, 0.34, 0.28 + tp.shade * 0.1);
    canopies.setColorAt(i, colorTmp);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks);
  group.add(canopies);

  // Extended Streetlight Network covering Main Boulevards + Inner Ring + Outer Expressway
  const polePositions: Array<{ x: number; z: number; rotY: number }> = [];
  // Main boulevards end-to-end
  for (let p = -510; p <= 510; p += 40) {
    if (nearJunction(p)) continue;
    for (const s of [-1, 1]) {
      polePositions.push({ x: s * (MAIN_ROAD_WIDTH / 2 + 1.4), z: p, rotY: s > 0 ? Math.PI : 0 });
      polePositions.push({ x: p, z: s * (MAIN_ROAD_WIDTH / 2 + 1.4), rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  // Inner ring streetlights
  for (let p = -RING_OFFSET + 24; p <= RING_OFFSET - 24; p += 42) {
    if (Math.abs(p) < MAIN_ROAD_WIDTH / 2 + 10) continue;
    for (const s of [-1, 1]) {
      polePositions.push({ x: s * (RING_OFFSET + RING_ROAD_WIDTH / 2 + 1.2), z: p, rotY: s > 0 ? Math.PI : 0 });
      polePositions.push({ x: p, z: s * (RING_OFFSET + RING_ROAD_WIDTH / 2 + 1.2), rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  // Outer expressway streetlights (both sides!)
  for (let p = -OUTER_RING_OFFSET + 28; p <= OUTER_RING_OFFSET - 28; p += 48) {
    if (nearJunction(p)) continue;
    for (const s of [-1, 1]) {
      polePositions.push({ x: s * (OUTER_RING_OFFSET + OUTER_RING_WIDTH / 2 + 1.3), z: p, rotY: s > 0 ? Math.PI : 0 });
      polePositions.push({ x: p, z: s * (OUTER_RING_OFFSET + OUTER_RING_WIDTH / 2 + 1.3), rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }

  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x263138, roughness: 0.45, metalness: 0.72 }),
  );
  const lampHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffd175,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    }),
  );
  lampEmissiveMaterials.push(lampHeadMat);

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 7.8, 8));
  const armGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.15, 0.18));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.14, 0.36));

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, polePositions.length);
  const bulbs = new THREE.InstancedMesh(bulbGeo, lampHeadMat, polePositions.length);

  // Instanced soft warm road light pools beneath EVERY streetlight (zero-cost night glow across the whole city!)
  const roadLightPoolMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.lightPool,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const lightPools = new THREE.InstancedMesh(unitPlaneGeo, roadLightPoolMaterial, polePositions.length);

  polePositions.forEach((pp, i) => {
    dummy.position.set(pp.x, 3.9, pp.z);
    dummy.rotation.set(0, pp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    const dx = Math.cos(-pp.rotY);
    const dz = Math.sin(-pp.rotY);
    dummy.position.set(pp.x + dx * 1.2, 7.75, pp.z + dz * 1.2);
    dummy.updateMatrix();
    arms.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pp.x + dx * 2.1, 7.64, pp.z + dz * 2.1);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);

    // Light pool spread on the asphalt directly beneath the lamp arm
    dummy.position.set(pp.x + dx * 5.2, 0.09, pp.z + dz * 5.2);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(22, 22, 1);
    dummy.updateMatrix();
    lightPools.setMatrixAt(i, dummy.matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  lightPools.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  lightPools.computeBoundingSphere();
  group.add(poles);
  group.add(arms);
  group.add(bulbs);
  group.add(lightPools);

  // Highway Steel Portal Gantries spanning the main boulevards with glowing LED underside strips
  const gantryStripCyan = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
  );
  crownMaterials.push(gantryStripCyan);

  const addGantryArch = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    const span = MAIN_ROAD_WIDTH + 6;
    const h = 11.5;

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(unitBoxGeo, poleMat);
      col.scale.set(0.9, h, 0.9);
      col.position.set(side * (span / 2), h / 2, 0);
      g.add(col);
    }
    const beam = new THREE.Mesh(unitBoxGeo, poleMat);
    beam.scale.set(span + 1.4, 1.35, 1.4);
    beam.position.set(0, h + 0.4, 0);
    g.add(beam);

    const ledStrip = new THREE.Mesh(unitBoxGeo, gantryStripCyan);
    ledStrip.scale.set(span - 3, 0.26, 1.5);
    ledStrip.position.set(0, h - 0.1, 0);
    g.add(ledStrip);

    // Subtle overhead warm down-glow light pools under gantry
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    group.add(g);
  };

  for (const dist of [-225, 225, -425, 425]) {
    addGantryArch(0, dist, 0);
    addGantryArch(dist, 0, Math.PI / 2);
  }

  // Central Intersection Traffic Signal Gantries with glowing red/amber/green lamp heads
  const sigGreen = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }));
  const sigRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 }));
  lampEmissiveMaterials.push(sigGreen, sigRed);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const sg = new THREE.Group();
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 6.8, 8)), poleMat);
      post.position.y = 3.4;
      sg.add(post);

      const boxHead = new THREE.Mesh(unitBoxGeo, poleMat);
      boxHead.scale.set(0.55, 1.45, 0.42);
      boxHead.position.set(0, 6.2, 0);
      sg.add(boxHead);

      const lamp = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
        sx * sz > 0 ? sigGreen : sigRed,
      );
      lamp.position.set(0, sx * sz > 0 ? 5.85 : 6.5, 0.22);
      sg.add(lamp);

      sg.position.set(sx * (MAIN_ROAD_WIDTH / 2 + 1.1), 0, sz * (MAIN_ROAD_WIDTH / 2 + 1.1));
      sg.rotation.y = sx * sz > 0 ? 0 : Math.PI / 2;
      group.add(sg);
    }
  }

  // Outer perimeter concrete jersey barriers at all 4 boulevard ends
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e969c, roughness: 0.9, metalness: 0.05 }),
  );
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      roughness: 0.55,
      metalness: 0.05,
    }),
  );
  lampEmissiveMaterials.push(stripeMat);

  const addEndBarrier = (x: number, z: number, rotY: number) => {
    const bGroup = new THREE.Group();
    const base = new THREE.Mesh(unitBoxGeo, barrierMat);
    base.scale.set(MAIN_ROAD_WIDTH + 6, 1.5, 1.6);
    base.position.y = 0.75;
    bGroup.add(base);
    const stripe = new THREE.Mesh(unitBoxGeo, stripeMat);
    stripe.scale.set(MAIN_ROAD_WIDTH + 5.6, 0.32, 1.68);
    stripe.position.y = 1.15;
    bGroup.add(stripe);
    bGroup.position.set(x, 0, z);
    bGroup.rotation.y = rotY;
    group.add(bGroup);
  };
  addEndBarrier(0, -WORLD_BOUND - 2.5, 0);
  addEndBarrier(0, WORLD_BOUND + 2.5, 0);
  addEndBarrier(-WORLD_BOUND - 2.5, 0, Math.PI / 2);
  addEndBarrier(WORLD_BOUND + 2.5, 0, Math.PI / 2);

  // Central landmark plaza arch monument just off-road on NE corner
  const archMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd0d8df, roughness: 0.35, metalness: 0.65 }),
  );
  const monumentBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.6, 20)), roofConcreteMat);
  monumentBase.position.set(23, 0.4, -23);
  group.add(monumentBase);
  const torusArch = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.6, 0.32, 12, 32, Math.PI * 1.15)), archMat);
  torusArch.position.set(23, 2.2, -23);
  torusArch.rotation.y = -Math.PI / 4;
  torusArch.rotation.z = -0.25;
  torusArch.castShadow = true;
  group.add(torusArch);

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    clonedTextures.forEach((t) => t.dispose());
  };

  return {
    group,
    layout: {
      colliders,
      minimapBuildings,
      worldBound: WORLD_BOUND,
      roadWidth: MAIN_ROAD_WIDTH,
      ringOffset: RING_OFFSET,
      ringWidth: RING_ROAD_WIDTH,
      outerRingOffset: OUTER_RING_OFFSET,
      outerRingWidth: OUTER_RING_WIDTH,
    },
    facadeMaterials,
    lampEmissiveMaterials,
    crownMaterials,
    roadLightPoolMaterial,
    dispose,
  };
}
