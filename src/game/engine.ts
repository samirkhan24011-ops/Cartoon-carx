import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DrivingAudio } from './audio';
import { createSportsCar, type SportsCarRig } from './car';
import { buildApexMetropolis, type CityBuildResult } from './city';
import { createProceduralTextures, type ProceduralTextureLibrary } from './textures';
import {
  CAR_PAINTS,
  CITY_CONSTANTS,
  type CameraMode,
  type CityLayout,
  type ControlKey,
  type TelemetrySnapshot,
  type TimeOfDay,
} from './types';

interface AtmospherePreset {
  sky: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  rimColor: THREE.Color;
  rimIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  windowEmissive: number;
  lampEmissive: number;
  crownEmissive: number;
  poolOpacity: number;
  nightFactor: number;
}

const ATMOSPHERES: Record<TimeOfDay, AtmospherePreset> = {
  day: {
    sky: new THREE.Color(0x9ac6dd),
    fogColor: new THREE.Color(0x9ac6dd),
    fogNear: 190,
    fogFar: 1120,
    sunColor: new THREE.Color(0xfff1d6),
    sunIntensity: 2.65,
    sunPos: new THREE.Vector3(-120, 175, 95),
    rimColor: new THREE.Color(0xbce0f7),
    rimIntensity: 0.72,
    hemiSky: new THREE.Color(0xd7efff),
    hemiGround: new THREE.Color(0x566066),
    hemiIntensity: 1.65,
    exposure: 1.1,
    windowEmissive: 0.05,
    lampEmissive: 0.18,
    crownEmissive: 0.25,
    poolOpacity: 0.0,
    nightFactor: 0.0,
  },
  golden: {
    sky: new THREE.Color(0xd99b72),
    fogColor: new THREE.Color(0xd4966e),
    fogNear: 160,
    fogFar: 980,
    sunColor: new THREE.Color(0xffb56b),
    sunIntensity: 2.75,
    sunPos: new THREE.Vector3(-210, 56, 88),
    rimColor: new THREE.Color(0x88a8e0),
    rimIntensity: 0.88,
    hemiSky: new THREE.Color(0xffcfa0),
    hemiGround: new THREE.Color(0x3f4354),
    hemiIntensity: 1.25,
    exposure: 1.06,
    windowEmissive: 0.8,
    lampEmissive: 1.45,
    crownEmissive: 1.2,
    poolOpacity: 0.34,
    nightFactor: 0.52,
  },
  night: {
    sky: new THREE.Color(0x0b1524),
    fogColor: new THREE.Color(0x0e1a2c),
    fogNear: 120,
    fogFar: 820,
    sunColor: new THREE.Color(0x8fb8f0),
    sunIntensity: 1.15,
    sunPos: new THREE.Vector3(105, 145, -110),
    rimColor: new THREE.Color(0xffc98a),
    rimIntensity: 0.72,
    hemiSky: new THREE.Color(0x3e5c82),
    hemiGround: new THREE.Color(0x16202c),
    hemiIntensity: 1.12,
    exposure: 1.16,
    windowEmissive: 1.65,
    lampEmissive: 3.1,
    crownEmissive: 2.25,
    poolOpacity: 0.62,
    nightFactor: 1.0,
  },
};

interface SmokeParticle {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
}

export interface ApexEngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onReady: (layout: CityLayout) => void;
  onCameraChange?: (mode: CameraMode) => void;
  onContextLost?: (lost: boolean) => void;
}

export interface ApexEngineController {
  setCameraMode: (mode: CameraMode) => void;
  setTimeOfDay: (time: TimeOfDay) => void;
  setCarPaint: (hex: string) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setVirtualControl: (key: ControlKey, active: boolean) => void;
  resetCar: () => void;
  dispose: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createApexEngine(
  mount: HTMLElement,
  callbacks: ApexEngineCallbacks,
): ApexEngineController {
  const isSoftwareGl = detectSoftwareWebGL();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ATMOSPHERES.day.exposure;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const initialWidth = mount.clientWidth || window.innerWidth;
  const initialHeight = mount.clientHeight || window.innerHeight;
  renderer.setSize(initialWidth, initialHeight);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  mount.innerHTML = '';
  mount.appendChild(renderer.domElement);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    callbacks.onContextLost?.(true);
  };
  const handleContextRestored = () => {
    callbacks.onContextLost?.(false);
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(ATMOSPHERES.day.fogColor.clone(), ATMOSPHERES.day.fogNear, ATMOSPHERES.day.fogFar);
  scene.background = ATMOSPHERES.day.sky.clone();
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(62, initialWidth / initialHeight, 0.12, 1800);

  // Studio IBL environment map via RoomEnvironment (identical across GPU/SoftwareGL)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmremGenerator.dispose();

  // Warm key sun + cool sky/ground hemisphere fill + opposite rim backlight
  const hemiLight = new THREE.HemisphereLight(
    ATMOSPHERES.day.hemiSky.clone(),
    ATMOSPHERES.day.hemiGround.clone(),
    ATMOSPHERES.day.hemiIntensity,
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(ATMOSPHERES.day.sunColor.clone(), ATMOSPHERES.day.sunIntensity);
  sunLight.position.copy(ATMOSPHERES.day.sunPos);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 620;
  const d = 175;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(ATMOSPHERES.day.rimColor.clone(), ATMOSPHERES.day.rimIntensity);
  rimLight.position.set(140, 85, -130);
  scene.add(rimLight);
  scene.add(rimLight.target);

  // Procedural textures, city & car
  const textures: ProceduralTextureLibrary = createProceduralTextures(renderer);
  const city: CityBuildResult = buildApexMetropolis(textures);
  scene.add(city.group);

  const car: SportsCarRig = createSportsCar(CAR_PAINTS[0].hex, textures.contactShadow, isSoftwareGl);
  scene.add(car.root);

  // Tire smoke pool (soft fading puffs for drifts & hard launches)
  const smokePool: SmokeParticle[] = [];
  const smokeCount = 34;
  for (let i = 0; i < smokeCount; i++) {
    const smMat = new THREE.SpriteMaterial({
      map: textures.smokePuff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(smMat);
    sprite.visible = false;
    scene.add(sprite);
    smokePool.push({
      sprite,
      life: 0,
      maxLife: 0.7,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.6,
    });
  }
  let smokeCursor = 0;
  let smokeTimer = 0;

  const audio = new DrivingAudio();

  // State
  let cameraMode: CameraMode = 'chase';
  let timeOfDay: TimeOfDay = 'day';
  let targetAtmo = ATMOSPHERES.day;
  let curWindowEmissive = ATMOSPHERES.day.windowEmissive;
  let curLampEmissive = ATMOSPHERES.day.lampEmissive;
  let curCrownEmissive = ATMOSPHERES.day.crownEmissive;
  let curPoolOpacity = ATMOSPHERES.day.poolOpacity;
  let curNightFactor = ATMOSPHERES.day.nightFactor;

  // Vehicle kinematics state
  const carPos = new THREE.Vector3(0, 0, 28);
  let heading = 0; // radians; 0 faces -Z
  let speed = 0; // forward m/s along car heading
  let lateralVel = 0; // sideways slip m/s
  let steer = 0; // normalized -1..1 (positive = left)
  let wheelSpinAngle = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let prevSpeed = 0;
  let impactCooldown = 0;

  // Controls
  const keysPressed: Record<string, boolean> = {};
  const virtualPressed: Record<ControlKey, boolean> = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
  };

  const resetCar = () => {
    carPos.set(0, 0, 28);
    heading = 0;
    speed = 0;
    lateralVel = 0;
    steer = 0;
    bodyPitch = 0;
    bodyRoll = 0;
    prevSpeed = 0;
    car.root.position.copy(carPos);
    car.root.rotation.y = heading;
    car.bodyGroup.rotation.set(0, 0, 0);
  };

  resetCar();

  // Snap camera initially behind car so frame 1 looks crisp immediately
  camera.position.set(0, 4.4, 37.5);
  camera.lookAt(0, 1.3, 18);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  callbacks.onReady(city.layout);

  // Keyboard handlers
  const onKeyDown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      e.preventDefault();
    }
    keysPressed[key] = true;
    if (key === 'c' && !e.repeat) {
      const modes: CameraMode[] = ['chase', 'cockpit', 'orbit'];
      cameraMode = modes[(modes.indexOf(cameraMode) + 1) % modes.length];
      callbacks.onCameraChange?.(cameraMode);
    }
    if (key === 'r' && !e.repeat) {
      resetCar();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keysPressed[e.key.toLowerCase()] = false;
  };

  const onBlur = () => {
    for (const k of Object.keys(keysPressed)) keysPressed[k] = false;
    (Object.keys(virtualPressed) as ControlKey[]).forEach((k) => {
      virtualPressed[k] = false;
    });
  };

  const onResize = () => {
    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);

  // Pre-allocated scratch math helpers (zero GC inside animation loop)
  const _vecTargetPos = new THREE.Vector3();
  const _vecLookAt = new THREE.Vector3();
  const _vecOffset = new THREE.Vector3();
  const _vecEye = new THREE.Vector3();
  const _sunOffset = new THREE.Vector3();
  const _yAxis = new THREE.Vector3(0, 1, 0);

  const isHeld = (k: ControlKey): boolean => {
    if (virtualPressed[k]) return true;
    switch (k) {
      case 'gas':
        return Boolean(keysPressed['w'] || keysPressed['arrowup']);
      case 'brake':
        return Boolean(keysPressed['s'] || keysPressed['arrowdown']);
      case 'left':
        return Boolean(keysPressed['a'] || keysPressed['arrowleft']);
      case 'right':
        return Boolean(keysPressed['d'] || keysPressed['arrowright']);
      case 'drift':
        return Boolean(keysPressed[' ']);
    }
  };

  const spawnSmoke = (localX: number, localZ: number, strength: number) => {
    const p = smokePool[smokeCursor];
    smokeCursor = (smokeCursor + 1) % smokePool.length;
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    p.sprite.position.set(
      carPos.x + localX * cosH + localZ * sinH,
      0.28,
      carPos.z - localX * sinH + localZ * cosH,
    );
    p.life = 0;
    p.maxLife = 0.45 + Math.random() * 0.3;
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 0.9 + Math.random() * 0.9;
    p.vz = (Math.random() - 0.5) * 1.4;
    p.startScale = 0.55 + strength * 0.55;
    p.sprite.scale.set(p.startScale, p.startScale, 1);
    p.sprite.material.opacity = 0.45 * Math.min(1, strength);
    p.sprite.visible = true;
  };

  // Simulated 6-speed gear curve for realistic tachometer & engine sound
  const computeDrivetrain = (absSpeedMs: number): { gear: string; rpmRatio: number } => {
    if (speed < -0.5) {
      const r = Math.min(1, 0.25 + (Math.abs(speed) / 16) * 0.7);
      return { gear: 'R', rpmRatio: r };
    }
    if (absSpeedMs < 0.3) {
      return { gear: 'N', rpmRatio: isHeld('gas') ? 0.45 : 0.12 };
    }
    const maxGearSpeeds = [13, 23, 34, 46, 58, 74];
    for (let i = 0; i < maxGearSpeeds.length; i++) {
      if (absSpeedMs < maxGearSpeeds[i] || i === maxGearSpeeds.length - 1) {
        const floor = i === 0 ? 0 : maxGearSpeeds[i - 1] * 0.72;
        const ceil = maxGearSpeeds[i];
        const ratio = THREE.MathUtils.clamp((absSpeedMs - floor) / (ceil - floor), 0.18, 0.98);
        return { gear: String(i + 1), rpmRatio: ratio };
      }
    }
    return { gear: '6', rpmRatio: 0.95 };
  };

  // Resolve sliding AABB collisions against city buildings
  const carRadius = 1.65;
  const resolveCollisions = () => {
    const colliders = city.layout.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const closestX = THREE.MathUtils.clamp(carPos.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(carPos.z, b.minZ, b.maxZ);
      const dx = carPos.x - closestX;
      const dz = carPos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < carRadius * carRadius) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 0;
        let overlap = 0;
        if (dist > 0.0001) {
          nx = dx / dist;
          nz = dz / dist;
          overlap = carRadius - dist;
        } else {
          // Inside box edge fallback
          const dLeft = Math.abs(carPos.x - b.minX);
          const dRight = Math.abs(b.maxX - carPos.x);
          const dTop = Math.abs(carPos.z - b.minZ);
          const dBottom = Math.abs(b.maxZ - carPos.z);
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) nx = -1;
          else if (m === dRight) nx = 1;
          else if (m === dTop) nz = -1;
          else nz = 1;
          overlap = carRadius + m;
        }
        carPos.x += nx * overlap;
        carPos.z += nz * overlap;

        // Impact velocity along normal
        const fx = -Math.sin(heading);
        const fz = -Math.cos(heading);
        const rx = Math.cos(heading);
        const rz = -Math.sin(heading);
        const vx = fx * speed + rx * lateralVel;
        const vz = fz * speed + rz * lateralVel;
        const vn = vx * nx + vz * nz;
        if (vn < -1.5 && impactCooldown <= 0) {
          audio.playImpact(Math.abs(vn) / 28);
          impactCooldown = 0.25;
        }
        if (vn < 0) {
          speed *= 0.72;
          lateralVel *= 0.55;
        }
      }
    }

    // Perimeter highway bounds
    const maxPos = CITY_CONSTANTS.WORLD_BOUND - 2.2;
    if (carPos.x < -maxPos) {
      carPos.x = -maxPos;
      speed *= 0.75;
    } else if (carPos.x > maxPos) {
      carPos.x = maxPos;
      speed *= 0.75;
    }
    if (carPos.z < -maxPos) {
      carPos.z = -maxPos;
      speed *= 0.75;
    } else if (carPos.z > maxPos) {
      carPos.z = maxPos;
      speed *= 0.75;
    }
  };

  let frameId = 0;
  let disposed = false;
  let telemetryTimer = 0;
  let lastTime = performance.now();

  const updateSimulation = (dt: number) => {
    if (impactCooldown > 0) impactCooldown -= dt;

    const gas = isHeld('gas');
    const brake = isHeld('brake');
    const left = isHeld('left');
    const right = isHeld('right');
    const drift = isHeld('drift');

    const maxSpeed = 68; // ~245 km/h
    const maxReverse = -15;

    // Acceleration & braking curves
    if (gas) {
      const accelCurve = 24 * (1 - (Math.max(0, speed) / maxSpeed) * 0.52);
      speed += accelCurve * dt;
    } else if (!brake) {
      // Natural aerodynamic drag & rolling resistance
      speed *= Math.pow(0.982, dt * 60);
      if (Math.abs(speed) < 0.08) speed = 0;
    }

    if (brake) {
      if (speed > 1.2) {
        speed -= 42 * dt;
      } else {
        speed = Math.max(maxReverse, speed - 18 * dt);
      }
    }

    if (drift && Math.abs(speed) > 2) {
      speed *= Math.pow(0.968, dt * 60);
    }

    speed = THREE.MathUtils.clamp(speed, maxReverse, maxSpeed);

    // Steering with speed-sensitive curve
    const turnInput = (left ? 1 : 0) - (right ? 1 : 0);
    const steerResponsiveness = drift ? 8.5 : 6.5;
    steer = THREE.MathUtils.damp(steer, turnInput, steerResponsiveness, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(speed) / 9, 0, 1);
    const highSpeedDamp = 1 - Math.min(0.45, (Math.abs(speed) / maxSpeed) * 0.45);
    const reverseSign = speed >= -0.05 ? 1 : -1;
    const yawRate = drift ? 2.45 : 1.85;
    heading += steer * speedFactor * highSpeedDamp * yawRate * reverseSign * dt;

    // Lateral slip physics for crisp handbrake drifting
    const targetSlip = drift ? -steer * Math.abs(speed) * 0.42 : -steer * Math.abs(speed) * 0.08;
    const slipGrip = drift ? 3.2 : 9.5;
    lateralVel = THREE.MathUtils.damp(lateralVel, targetSlip, slipGrip, dt);

    // Correct right-handed forward vector (-sin(h), 0, -cos(h))
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    carPos.x += (fwdX * speed + rightX * lateralVel) * dt;
    carPos.z += (fwdZ * speed + rightZ * lateralVel) * dt;

    resolveCollisions();

    // Update car transforms & suspension pitch/roll
    const accel = (speed - prevSpeed) / Math.max(dt, 0.001);
    prevSpeed = speed;
    const targetPitch = THREE.MathUtils.clamp(accel * 0.0022, -0.055, 0.045);
    const targetRoll = THREE.MathUtils.clamp(-steer * (Math.abs(speed) / maxSpeed) * 0.095, -0.085, 0.085);

    bodyPitch = THREE.MathUtils.damp(bodyPitch, targetPitch, 9, dt);
    bodyRoll = THREE.MathUtils.damp(bodyRoll, targetRoll, 9, dt);

    car.root.position.copy(carPos);
    car.root.rotation.y = heading;
    car.bodyGroup.rotation.x = bodyPitch;
    car.bodyGroup.rotation.z = bodyRoll;

    // Wheel steering, rolling spin, and cockpit steering wheel
    const wheelSteerAngle = steer * 0.44;
    for (const pivot of car.frontWheelPivots) {
      pivot.rotation.y = wheelSteerAngle;
    }
    wheelSpinAngle -= (speed / 0.39) * dt;
    for (const w of car.wheelMeshes) {
      w.rotation.x = wheelSpinAngle;
    }
    car.steeringWheel.rotation.z = steer * 1.15;

    const brakingVisual = brake && speed > 0.2;
    car.setBraking(brakingVisual);

    // Tire smoke when drifting or hard braking at speed
    const isDrifting = (drift && Math.abs(speed) > 9) || Math.abs(lateralVel) > 5.5;
    smokeTimer -= dt;
    if ((isDrifting || (brakingVisual && speed > 22)) && smokeTimer <= 0) {
      const strength = isDrifting ? 0.95 : 0.48;
      spawnSmoke(-0.92, 1.4, strength);
      spawnSmoke(0.92, 1.4, strength);
      smokeTimer = 0.045;
    }

    // Update active smoke sprites
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.startScale + t * 2.1;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = (1 - t) * 0.34;
    }

    // Smoothly transition atmosphere lighting & fog
    const atmoRate = 3.2;
    (scene.background as THREE.Color).lerp(targetAtmo.sky, 1 - Math.exp(-atmoRate * dt));
    fog.color.lerp(targetAtmo.fogColor, 1 - Math.exp(-atmoRate * dt));
    fog.near = THREE.MathUtils.damp(fog.near, targetAtmo.fogNear, atmoRate, dt);
    fog.far = THREE.MathUtils.damp(fog.far, targetAtmo.fogFar, atmoRate, dt);
    sunLight.color.lerp(targetAtmo.sunColor, 1 - Math.exp(-atmoRate * dt));
    sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, targetAtmo.sunIntensity, atmoRate, dt);
    rimLight.color.lerp(targetAtmo.rimColor, 1 - Math.exp(-atmoRate * dt));
    rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, targetAtmo.rimIntensity, atmoRate, dt);
    hemiLight.color.lerp(targetAtmo.hemiSky, 1 - Math.exp(-atmoRate * dt));
    hemiLight.groundColor.lerp(targetAtmo.hemiGround, 1 - Math.exp(-atmoRate * dt));
    hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetAtmo.hemiIntensity, atmoRate, dt);
    renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure, targetAtmo.exposure, atmoRate, dt);

    curWindowEmissive = THREE.MathUtils.damp(curWindowEmissive, targetAtmo.windowEmissive, atmoRate, dt);
    for (const fm of city.facadeMaterials) {
      fm.emissiveIntensity = curWindowEmissive;
    }
    curLampEmissive = THREE.MathUtils.damp(curLampEmissive, targetAtmo.lampEmissive, atmoRate, dt);
    for (const lm of city.lampEmissiveMaterials) {
      lm.emissiveIntensity = curLampEmissive;
    }
    curCrownEmissive = THREE.MathUtils.damp(curCrownEmissive, targetAtmo.crownEmissive, atmoRate, dt);
    for (const cm of city.crownMaterials) {
      cm.emissiveIntensity = curCrownEmissive;
    }
    curPoolOpacity = THREE.MathUtils.damp(curPoolOpacity, targetAtmo.poolOpacity, atmoRate, dt);
    city.roadLightPoolMaterial.opacity = curPoolOpacity;

    curNightFactor = THREE.MathUtils.damp(curNightFactor, targetAtmo.nightFactor, atmoRate, dt);
    car.setHeadlightsIntensity(curNightFactor);

    // Keep sun shadow frustum & rim backlight centered near player car
    _sunOffset.lerp(targetAtmo.sunPos, 1 - Math.exp(-atmoRate * dt));
    sunLight.position.set(carPos.x + _sunOffset.x, _sunOffset.y, carPos.z + _sunOffset.z);
    sunLight.target.position.set(carPos.x, 0, carPos.z);
    rimLight.position.set(carPos.x - _sunOffset.x * 0.85, 95, carPos.z - _sunOffset.z * 0.85);
    rimLight.target.position.set(carPos.x, 0, carPos.z);

    // Dynamic FOV widening for sensation of speed
    const targetFov = cameraMode === 'cockpit' ? 68 + (Math.abs(speed) / maxSpeed) * 9 : 60 + (Math.abs(speed) / maxSpeed) * 14;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
      camera.updateProjectionMatrix();
    }

    // Smooth camera choreography
    if (cameraMode === 'chase') {
      _vecOffset.set(steer * 1.15, 4.15 + Math.abs(speed) * 0.015, 9.2 + Math.abs(speed) * 0.045);
      _vecOffset.applyAxisAngle(_yAxis, heading);
      _vecTargetPos.copy(carPos).add(_vecOffset);
      camera.position.lerp(_vecTargetPos, 1 - Math.exp(-7.5 * dt));

      _vecLookAt.set(
        carPos.x + fwdX * 8,
        carPos.y + 1.35,
        carPos.z + fwdZ * 8,
      );
      camera.lookAt(_vecLookAt);
    } else if (cameraMode === 'cockpit') {
      _vecEye.set(-0.34, 1.24, -0.05);
      _vecEye.applyAxisAngle(_yAxis, heading);
      camera.position.copy(carPos).add(_vecEye);

      _vecLookAt.set(
        camera.position.x + fwdX * 26 - rightX * steer * 3.5,
        camera.position.y - 0.1,
        camera.position.z + fwdZ * 26 - rightZ * steer * 3.5,
      );
      camera.lookAt(_vecLookAt);
    } else {
      // Overhead dynamic tracking angle
      _vecOffset.set(0, 26, 22);
      _vecOffset.applyAxisAngle(_yAxis, heading);
      _vecTargetPos.copy(carPos).add(_vecOffset);
      camera.position.lerp(_vecTargetPos, 1 - Math.exp(-4.5 * dt));
      camera.lookAt(carPos.x, 1.0, carPos.z);
    }

    // Audio & throttled React HUD telemetry (~18 Hz)
    const drivetrain = computeDrivetrain(Math.abs(speed));
    audio.update(drivetrain.rpmRatio, gas, isDrifting ? 1 : brakingVisual && speed > 18 ? 0.55 : 0);

    telemetryTimer -= dt;
    if (telemetryTimer <= 0) {
      telemetryTimer = 0.055;
      callbacks.onTelemetry({
        speedKmh: Math.round(Math.abs(speed) * 3.6),
        gear: drivetrain.gear,
        rpmRatio: drivetrain.rpmRatio,
        headingRad: heading,
        x: carPos.x,
        z: carPos.z,
        drifting: isDrifting,
        braking: brakingVisual,
      });
    }
  };

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    updateSimulation(dt);
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  tick();

  const setCameraMode = (mode: CameraMode) => {
    cameraMode = mode;
    callbacks.onCameraChange?.(mode);
  };

  const setTimeOfDay = (time: TimeOfDay) => {
    timeOfDay = time;
    targetAtmo = ATMOSPHERES[timeOfDay];
  };

  const setCarPaint = (hex: string) => {
    car.setPaint(hex);
  };

  const setSoundEnabled = (enabled: boolean) => {
    audio.setEnabled(enabled);
  };

  const setVirtualControl = (key: ControlKey, active: boolean) => {
    if (active) audio.unlock();
    virtualPressed[key] = active;
  };

  const dispose = () => {
    disposed = true;
    cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

    audio.dispose();
    car.dispose();
    city.dispose();
    textures.dispose();
    smokePool.forEach((p) => {
      p.sprite.material.dispose();
    });
    envTarget.dispose();
    renderer.dispose();
  };

  return {
    setCameraMode,
    setTimeOfDay,
    setCarPaint,
    setSoundEnabled,
    setVirtualControl,
    resetCar,
    dispose,
  };
}
