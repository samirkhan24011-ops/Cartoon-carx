import * as THREE from 'three';

export interface SportsCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches/rolls on suspension
  steeringWheel: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Object3D[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  brakeLightMaterial: THREE.MeshStandardMaterial;
  headlightMaterial: THREE.MeshStandardMaterial;
  headlightSpots: THREE.SpotLight[];
  headlightCones: THREE.Mesh[];
  setPaint: (hex: string) => void;
  setHeadlightsIntensity: (nightFactor: number) => void;
  setBraking: (active: boolean) => void;
  dispose: () => void;
}

export function createSportsCar(
  initialPaintHex: string,
  contactShadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): SportsCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Automotive clearcoat metallic paint
  const paintMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialPaintHex),
      metalness: 0.62,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.35,
    }),
  );

  const carbonTrim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171b20,
      roughness: 0.58,
      metalness: 0.22,
    }),
  );

  const darkMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262d35,
      roughness: 0.35,
      metalness: 0.78,
    }),
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dfe6,
      roughness: 0.14,
      metalness: 0.94,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141618,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd93829,
      roughness: 0.32,
      metalness: 0.45,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x11212c,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.78,
      depthWrite: true,
      envMapIntensity: 1.6,
    }),
  );

  const interiorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2026,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );

  const headlightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      emissive: 0xdceeff,
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );

  const brakeLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f1414,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  // Soft radial contact shadow directly beneath the chassis (prevents floating look)
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    }),
  );
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 5.4)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // Sculpted side-profile main coupe hull (local forward is -Z)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.22, 0.28); // rear lower bumper
  hullShape.lineTo(2.08, 0.26); // front splitter line
  hullShape.lineTo(2.26, 0.42); // front nose lip
  hullShape.lineTo(2.14, 0.72); // front bumper curve
  hullShape.lineTo(1.22, 0.88); // sloping hood
  hullShape.lineTo(0.45, 0.94); // windshield base
  hullShape.lineTo(-0.35, 0.96); // beltline crest
  hullShape.lineTo(-1.45, 0.98); // rear haunch
  hullShape.lineTo(-2.14, 0.88); // decklid tail
  hullShape.lineTo(-2.24, 0.68); // tail edge
  hullShape.closePath();

  const hullGeo = trackGeo(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.76,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 8,
    }),
  );
  // Rotate so X in shape (+front) maps to -Z (forward)
  hullGeo.translate(0, 0, -0.88);
  hullGeo.rotateY(Math.PI / 2);

  const hullMesh = new THREE.Mesh(hullGeo, paintMaterial);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Flared front & rear wheel arch haunches
  const archGeo = trackGeo(new THREE.BoxGeometry(2.12, 0.44, 1.18));
  const frontArch = new THREE.Mesh(archGeo, paintMaterial);
  frontArch.position.set(0, 0.62, -1.36);
  frontArch.castShadow = true;
  frontArch.receiveShadow = true;
  bodyGroup.add(frontArch);

  const rearArch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.18, 0.48, 1.24)), paintMaterial);
  rearArch.position.set(0, 0.66, 1.32);
  rearArch.castShadow = true;
  rearArch.receiveShadow = true;
  bodyGroup.add(rearArch);

  // Hood sculpted dark aero vent & intake crease
  const hoodVent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.04, 0.56)), carbonTrim);
  hoodVent.position.set(0, 0.96, -1.32);
  hoodVent.rotation.x = 0.09;
  bodyGroup.add(hoodVent);

  // Carbon lower aero splitter, side skirts, and rear diffuser
  const splitter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.04, 0.08, 0.42)), carbonTrim);
  splitter.position.set(0, 0.28, -2.14);
  bodyGroup.add(splitter);

  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.1, 2.02));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonTrim);
    skirt.position.set(side * 1.01, 0.27, -0.02);
    bodyGroup.add(skirt);
  }

  const diffuser = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.22, 0.34)), carbonTrim);
  diffuser.position.set(0, 0.35, 2.15);
  bodyGroup.add(diffuser);

  // Front grille recess
  const grille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.24, 0.14)), carbonTrim);
  grille.position.set(0, 0.48, -2.23);
  bodyGroup.add(grille);

  // Twin dual chrome exhaust tips
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 14));
  exhaustGeo.rotateX(Math.PI / 2);
  for (const x of [-0.58, -0.42, 0.42, 0.58]) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(x, 0.34, 2.26);
    bodyGroup.add(pipe);
  }

  // Sculpted fastback greenhouse roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.18, 0.94);
  roofShape.lineTo(0.84, 0.92);
  roofShape.lineTo(0.24, 1.38);
  roofShape.lineTo(-0.58, 1.37);
  roofShape.closePath();

  const cabinGeo = trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 1.46,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 2,
    }),
  );
  cabinGeo.translate(0, 0, -0.73);
  cabinGeo.rotateY(Math.PI / 2);
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlass.castShadow = true;
  cabinGlass.renderOrder = 2;
  bodyGroup.add(cabinGlass);

  // Painted roof cap panel so it looks like a proper coupe
  const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.07, 0.94)), paintMaterial);
  roofCap.position.set(0, 1.41, 0.17);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Side mirrors (left & right)
  const mirrorStemGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.05, 0.08));
  const mirrorCapGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.16));
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(mirrorStemGeo, carbonTrim);
    stem.position.set(side * 0.88, 1.02, -0.58);
    bodyGroup.add(stem);

    const cap = new THREE.Mesh(mirrorCapGeo, paintMaterial);
    cap.position.set(side * 0.99, 1.05, -0.56);
    bodyGroup.add(cap);
  }

  // Rear GT spoiler wing with dual pylons
  const wingBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.06, 0.34)), carbonTrim);
  wingBlade.position.set(0, 1.24, 2.02);
  wingBlade.rotation.x = -0.14;
  wingBlade.castShadow = true;
  bodyGroup.add(wingBlade);

  const pylonGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.28, 0.2));
  const endplateGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.2, 0.38));
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(pylonGeo, darkMetal);
    pylon.position.set(side * 0.56, 1.09, 1.98);
    bodyGroup.add(pylon);

    const endplate = new THREE.Mesh(endplateGeo, paintMaterial);
    endplate.position.set(side * 0.97, 1.24, 2.02);
    bodyGroup.add(endplate);
  }

  // Cockpit interior (visible in Cockpit Cam)
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.24, 0.42)), interiorMat);
  dash.position.set(0, 0.95, -0.62);
  bodyGroup.add(dash);

  const clusterMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  const cluster = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.075)), clusterMat);
  cluster.position.set(-0.34, 1.04, -0.4);
  cluster.rotation.x = -0.25;
  bodyGroup.add(cluster);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.34, 1.0, -0.26);
  const wheelRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.145, 0.02, 10, 24)), carbonTrim);
  steeringWheel.add(wheelRim);
  const spokeH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.028, 0.022)), darkMetal);
  steeringWheel.add(spokeH);
  const spokeV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.13, 0.022)), darkMetal);
  spokeV.position.y = -0.065;
  steeringWheel.add(spokeV);
  const hubCenter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 14)), interiorMat);
  hubCenter.rotation.x = Math.PI / 2;
  steeringWheel.add(hubCenter);
  steeringWheel.rotation.x = -0.22;
  bodyGroup.add(steeringWheel);

  // LED headlights (front -Z)
  const hlGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.09));
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headlightMaterial);
    hl.position.set(side * 0.72, 0.74, -2.19);
    hl.rotation.y = side * -0.16;
    bodyGroup.add(hl);
  }

  // Full-width LED tail & brake light bar (rear +Z)
  const tailBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.08, 0.08)), brakeLightMaterial);
  tailBar.position.set(0, 0.84, 2.24);
  bodyGroup.add(tailBar);

  // Soft volumetric headlight cones + real spotlights for Dusk/Night
  const headlightSpots: THREE.SpotLight[] = [];
  const headlightCones: THREE.Mesh[] = [];
  const coneGeo = trackGeo(new THREE.ConeGeometry(2.6, 15, 16, 1, true));
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -7.5);
  const coneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  for (const side of [-1, 1]) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(side * 0.68, 0.66, -2.25);
    cone.rotation.x = -0.05;
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);

    if (!isSoftwareGl) {
      const spot = new THREE.SpotLight(0xfff4df, 0, 48, Math.PI / 5, 0.55, 1.4);
      spot.position.set(side * 0.68, 0.78, -2.2);
      spot.target.position.set(side * 0.68, 0.1, -24);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      headlightSpots.push(spot);
    }
  }

  // Wheels: 4 corners with steering pivots on front axle
  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];

  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.39, 0.39, 0.3, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.31, 20));
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.33, 0.46, 0.045));
  const hubCapGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 14));
  hubCapGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.22, 0.16));

  const wheelPositions: Array<{ x: number; z: number; front: boolean; side: number }> = [
    { x: -0.94, z: -1.36, front: true, side: -1 },
    { x: 0.94, z: -1.36, front: true, side: 1 },
    { x: -0.98, z: 1.32, front: false, side: -1 },
    { x: 0.98, z: 1.32, front: false, side: 1 },
  ];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, 0.39, wp.z);
    root.add(pivot);

    // Non-rotating brake caliper
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(-wp.side * 0.04, 0.06, -0.18);
    pivot.add(caliper);

    const wheelSpin = new THREE.Group();
    pivot.add(wheelSpin);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wheelSpin.add(tire);

    const barrel = new THREE.Mesh(rimBarrelGeo, darkMetal);
    wheelSpin.add(barrel);

    // 5-spoke star pattern (3 crossing bars give crisp motion blur cue when spinning)
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      wheelSpin.add(spoke);
    }

    const cap = new THREE.Mesh(hubCapGeo, paintMaterial);
    wheelSpin.add(cap);

    wheelMeshes.push(wheelSpin);
    if (wp.front) {
      frontWheelPivots.push(pivot);
    }
  }

  const setPaint = (hex: string) => {
    paintMaterial.color.set(hex);
  };

  const setHeadlightsIntensity = (nightFactor: number) => {
    headlightMaterial.emissiveIntensity = 1.0 + nightFactor * 2.8;
    coneMat.opacity = nightFactor * 0.19;
    for (const cone of headlightCones) {
      cone.visible = nightFactor > 0.1;
    }
    for (const spot of headlightSpots) {
      spot.intensity = nightFactor * 125;
    }
  };

  const setBraking = (active: boolean) => {
    brakeLightMaterial.emissiveIntensity = active ? 3.2 : 0.65;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    root,
    bodyGroup,
    steeringWheel,
    frontWheelPivots,
    wheelMeshes,
    paintMaterial,
    brakeLightMaterial,
    headlightMaterial,
    headlightSpots,
    headlightCones,
    setPaint,
    setHeadlightsIntensity,
    setBraking,
    dispose,
  };
}
