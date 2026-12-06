import * as THREE from 'three';
import { CharacterDef, EmoteId, LootItemKind, WeaponCategory } from './types';

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  weaponMount: THREE.Group;
  parachuteGroup: THREE.Group;
  armorVest: THREE.Mesh;
  backpackMesh: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
}

export interface CharacterAnimState {
  speed: number; // 0 idle, 1 walk, 1.5 sprint
  crouching: boolean;
  grounded: boolean;
  parachuting: boolean;
  skydiving: boolean;
  recoilTimer: number;
  reloadTimer: number;
  landingTimer?: number;
  aiming: boolean;
  aimPitch?: number;
  time: number;
  emoteId?: EmoteId | null;
  emoteTime?: number;
  dead?: boolean;
  deathTime?: number;
}

export function createWeaponMesh(
  category: WeaponCategory,
  accentHex = '#f59e0b'
): THREE.Group {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.78,
  });
  const gunBodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.6,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.3,
    metalness: 0.5,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.1,
  });

  if (category === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.28), darkMetal);
    slide.position.set(0, 0.04, 0.06);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.24), gunBodyMat);
    frame.position.set(0, 0, 0.04);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.07), gripMat);
    grip.position.set(0, -0.07, -0.04);
    grip.rotation.x = 0.22;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.03), accentMat);
    sight.position.set(0, 0.08, 0.16);
    group.add(slide, frame, grip, sight);
  } else if (category === 'sniper') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.55), gunBodyMat);
    body.position.set(0, 0.02, 0.15);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.65, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.045, 0.65);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.08), accentMat);
    muzzle.position.set(0, 0.045, 0.98);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.26), gripMat);
    stock.position.set(0, 0.0, -0.22);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 8), darkMetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.11, 0.16);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.04, 8),
      accentMat
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.11, 0.3);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.09), darkMetal);
    mag.position.set(0, -0.07, 0.18);
    group.add(body, barrel, muzzle, stock, scopeTube, lens, mag);
  } else if (category === 'shotgun') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.36), darkMetal);
    receiver.position.set(0, 0.02, 0.1);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.5, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.48);
    const underTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), gunBodyMat);
    underTube.rotation.x = Math.PI / 2;
    underTube.position.set(0, 0.01, 0.44);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.18), accentMat);
    pump.position.set(0, 0.0, 0.42);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.26), gripMat);
    stock.position.set(0, -0.01, -0.18);
    group.add(receiver, barrel, underTube, pump, stock);
  } else if (category === 'smg') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.34), gunBodyMat);
    receiver.position.set(0, 0.02, 0.1);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, 0.34);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.055), darkMetal);
    mag.position.set(0, -0.11, 0.18);
    mag.rotation.x = -0.15;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06), gripMat);
    grip.position.set(0, -0.07, 0.0);
    grip.rotation.x = 0.2;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.18), accentMat);
    stripe.position.set(0, 0.05, 0.12);
    group.add(receiver, barrel, mag, grip, stripe);
  } else {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.42), gunBodyMat);
    receiver.position.set(0, 0.02, 0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.46);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.07, 0.22), accentMat);
    handguard.position.set(0, 0.025, 0.36);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.075), darkMetal);
    mag.position.set(0, -0.1, 0.2);
    mag.rotation.x = -0.22;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.065), gripMat);
    grip.position.set(0, -0.07, 0.01);
    grip.rotation.x = 0.25;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.22), gripMat);
    stock.position.set(0, 0.01, -0.18);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.09), darkMetal);
    optic.position.set(0, 0.09, 0.12);
    group.add(receiver, barrel, handguard, mag, grip, stock, optic);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
    }
  });
  return group;
}

export function createCharacterRig(
  char: CharacterDef,
  weaponCategory: WeaponCategory = 'ar'
): CharacterRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: char.colors.primary,
    roughness: 0.72,
    metalness: 0.12,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: char.colors.secondary,
    roughness: 0.85,
    metalness: 0.08,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: char.colors.armor,
    roughness: 0.36,
    metalness: 0.58,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: char.colors.skin,
    roughness: 0.65,
    metalness: 0.05,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: char.colors.visor,
    emissive: char.colors.visor,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.8,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: char.colors.accent,
    roughness: 0.35,
    metalness: 0.4,
  });

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.18, 0.16, 10),
    secondaryMat
  );
  pelvis.scale.set(1.15, 1, 0.72);
  hips.add(pelvis);

  // Torso (tapered chest + collar + tactical rig)
  const torso = new THREE.Group();
  hips.add(torso);

  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.52, 10),
    primaryMat
  );
  chest.scale.set(1.1, 1, 0.68);
  chest.position.y = 0.3;
  torso.add(chest);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.29), secondaryMat);
  belt.position.y = 0.06;
  torso.add(belt);

  // Holster & utility pouch on belt
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.11), armorMat);
  pouch.position.set(0.24, 0.03, 0.02);
  torso.add(pouch);

  const armorVest = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.4, 0.31), armorMat);
  armorVest.position.y = 0.32;
  torso.add(armorVest);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.325), accentMat);
  chestStripe.position.y = 0.39;
  torso.add(chestStripe);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10), secondaryMat);
  collar.position.y = 0.58;
  torso.add(collar);

  // Backpack
  const backpackMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), secondaryMat);
  backpackMesh.position.set(0, 0.32, -0.2);
  const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.195), accentMat);
  packTrim.position.set(0, 0.1, 0);
  backpackMesh.add(packTrim);
  torso.add(backpackMesh);

  // Head (sculpted rounded cranium + neck)
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.08, 8), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  skull.scale.set(0.92, 1.05, 0.96);
  skull.position.y = 0.16;
  head.add(skull);

  if (char.helmetType === 'tactical' || char.helmetType === 'crown') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      armorMat
    );
    helmet.position.y = 0.18;
    head.add(helmet);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.06), visorMat);
    visor.position.set(0, 0.18, 0.125);
    head.add(visor);
    if (char.helmetType === 'crown') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.24), accentMat);
      crest.position.set(0, 0.34, 0);
      head.add(crest);
    }
  } else if (char.helmetType === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 10), primaryMat);
    hood.position.set(0, 0.17, -0.015);
    head.add(hood);
    const goggle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.065), visorMat);
    goggle.position.set(0, 0.18, 0.13);
    head.add(goggle);
  } else if (char.helmetType === 'beret') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.09, 12), accentMat);
    beret.position.set(0.02, 0.3, 0);
    beret.rotation.z = -0.15;
    head.add(beret);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), visorMat);
    shades.position.set(0, 0.175, 0.125);
    head.add(shades);
  } else {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.164, 12, 10), armorMat);
    shell.position.y = 0.175;
    head.add(shell);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.065), visorMat);
    shield.position.set(0, 0.17, 0.13);
    head.add(shield);
  }

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const buildArm = (side: -1 | 1) => {
    const upperPivot = new THREE.Group();
    upperPivot.position.set(side * 0.3, 0.5, 0);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      armorMat
    );
    pauldron.scale.set(1.0, 0.85, 1.05);
    upperPivot.add(pauldron);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.055, 0.25, 8),
      primaryMat
    );
    upperArm.position.y = -0.13;
    upperPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.26, 0);
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), armorMat);
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.044, 0.24, 8),
      secondaryMat
    );
    forearm.position.y = -0.12;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    hand.position.y = -0.25;
    forearmPivot.add(elbowPad, forearm, hand);
    upperPivot.add(forearmPivot);

    return { upperPivot, forearmPivot };
  };

  const leftArmSet = buildArm(-1);
  const rightArmSet = buildArm(1);
  const leftArm = leftArmSet.upperPivot;
  const leftForearm = leftArmSet.forearmPivot;
  const rightArm = rightArmSet.upperPivot;
  const rightForearm = rightArmSet.forearmPivot;

  torso.add(leftArm, rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.04, -0.24, 0.08);
  const wMesh = createWeaponMesh(weaponCategory, char.hexAccent);
  weaponMount.add(wMesh);
  rightForearm.add(weaponMount);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
    })
  );
  muzzleFlash.position.set(0, 0.04, 0.72);
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Boot)
  const buildLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, -0.02, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.072, 0.44, 8),
      secondaryMat
    );
    thigh.position.y = -0.22;
    leg.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.44, 0);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 8), armorMat);
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.058, 0.38, 8),
      primaryMat
    );
    shin.position.y = -0.2;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.24), secondaryMat);
    boot.position.set(0, -0.4, 0.035);

    shinPivot.add(knee, shin, boot);
    leg.add(shinPivot);
    return { leg, shinPivot };
  };

  const leftLegSet = buildLeg(-0.125);
  const rightLegSet = buildLeg(0.125);
  const leftLeg = leftLegSet.leg;
  const rightLeg = rightLegSet.leg;
  const leftShin = leftLegSet.shinPivot;
  const rightShin = rightLegSet.shinPivot;
  hips.add(leftLeg, rightLeg);

  // Parachute canopy (hidden when grounded)
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.set(0, 2.35, 0);
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
    new THREE.MeshStandardMaterial({
      color: char.colors.accent,
      roughness: 0.6,
      side: THREE.DoubleSide,
    })
  );
  canopy.scale.set(1.2, 0.65, 0.9);
  parachuteGroup.add(canopy);
  const cordMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
  const cordGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-1.8, 0, 0),
    new THREE.Vector3(-0.2, -1.6, 0),
    new THREE.Vector3(1.8, 0, 0),
    new THREE.Vector3(0.2, -1.6, 0),
  ]);
  parachuteGroup.add(new THREE.LineSegments(cordGeo, cordMat));
  parachuteGroup.visible = false;
  torso.add(parachuteGroup);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== muzzleFlash) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    weaponMount,
    parachuteGroup,
    armorVest,
    backpackMesh,
    muzzleFlash,
  };
}

export function setRigWeapon(
  rig: CharacterRig,
  category: WeaponCategory,
  accentHex: string
) {
  const existing = rig.weaponMount.children.filter((c) => c !== rig.muzzleFlash);
  existing.forEach((c) => rig.weaponMount.remove(c));
  const newWep = createWeaponMesh(category, accentHex);
  rig.weaponMount.add(newWep);
  rig.muzzleFlash.position.set(
    0,
    0.04,
    category === 'sniper' ? 1.0 : category === 'pistol' ? 0.35 : 0.7
  );
}

const dampAngle = (cur: number, target: number, alpha = 0.25) =>
  cur + (target - cur) * alpha;

export function animateCharacterRig(rig: CharacterRig, state: CharacterAnimState) {
  const {
    speed,
    crouching,
    grounded,
    parachuting,
    skydiving,
    recoilTimer,
    reloadTimer,
    landingTimer = 0,
    aiming,
    aimPitch = 0,
    time,
    emoteId,
    emoteTime = 0,
    dead = false,
    deathTime = 0,
  } = state;

  if (dead) {
    rig.parachuteGroup.visible = false;
    const collapse = Math.min(1, deathTime * 3.2);
    rig.root.rotation.x = THREE.MathUtils.lerp(0, -Math.PI / 2, collapse);
    rig.hips.position.y = THREE.MathUtils.lerp(0.92, 0.25, collapse);
    rig.leftArm.rotation.set(-0.2, 0, -0.65 * collapse);
    rig.rightArm.rotation.set(-0.2, 0, 0.7 * collapse);
    rig.leftLeg.rotation.x = 0.18 * collapse;
    rig.rightLeg.rotation.x = -0.15 * collapse;
    return;
  }

  rig.parachuteGroup.visible = parachuting;

  if (skydiving) {
    rig.hips.position.y = dampAngle(rig.hips.position.y, 0.92, 0.25);
    rig.torso.rotation.x = dampAngle(rig.torso.rotation.x, 1.25, 0.25);
    rig.leftArm.rotation.set(-0.4, 0, -1.25);
    rig.rightArm.rotation.set(-0.4, 0, 1.25);
    rig.leftForearm.rotation.x = -0.25;
    rig.rightForearm.rotation.x = -0.25;
    rig.leftLeg.rotation.x = 0.25 + Math.sin(time * 8) * 0.16;
    rig.rightLeg.rotation.x = 0.25 - Math.sin(time * 8) * 0.16;
    rig.leftShin.rotation.x = 0.25;
    rig.rightShin.rotation.x = 0.25;
    return;
  }

  if (parachuting) {
    rig.hips.position.y = dampAngle(rig.hips.position.y, 0.92, 0.25);
    rig.torso.rotation.x = 0.08 + Math.sin(time * 2.5) * 0.04;
    rig.leftArm.rotation.set(-2.35, 0, -0.32);
    rig.rightArm.rotation.set(-2.35, 0, 0.32);
    rig.leftForearm.rotation.x = -0.45;
    rig.rightForearm.rotation.x = -0.45;
    rig.leftLeg.rotation.x = 0.25 + Math.sin(time * 2) * 0.1;
    rig.rightLeg.rotation.x = -0.1 - Math.sin(time * 2) * 0.1;
    rig.leftShin.rotation.x = 0.35;
    rig.rightShin.rotation.x = 0.25;
    return;
  }

  // Smooth crouch, landing squash, & jump height
  const landSquash = landingTimer > 0 ? Math.sin(Math.min(1, landingTimer / 0.22) * Math.PI) * 0.2 : 0;
  const targetHipsY = (crouching ? 0.62 : !grounded ? 1.02 : 0.92) - landSquash;
  rig.hips.position.y = dampAngle(rig.hips.position.y, targetHipsY, 0.26);

  if (!grounded) {
    // Jump pose with bent knees
    rig.torso.rotation.x = dampAngle(rig.torso.rotation.x, 0.16, 0.25);
    rig.leftLeg.rotation.x = dampAngle(rig.leftLeg.rotation.x, -0.45, 0.25);
    rig.rightLeg.rotation.x = dampAngle(rig.rightLeg.rotation.x, 0.42, 0.25);
    rig.leftShin.rotation.x = dampAngle(rig.leftShin.rotation.x, 0.85, 0.25);
    rig.rightShin.rotation.x = dampAngle(rig.rightShin.rotation.x, 0.55, 0.25);
  } else if (speed > 0.05) {
    const freq = speed > 1.15 ? 11.5 : 7.8;
    const amp = crouching ? 0.45 : speed > 1.15 ? 0.86 : 0.58;
    const swing = Math.sin(time * freq) * amp;
    rig.leftLeg.rotation.x = dampAngle(rig.leftLeg.rotation.x, swing, 0.35);
    rig.rightLeg.rotation.x = dampAngle(rig.rightLeg.rotation.x, -swing, 0.35);
    // Natural knee flexion during stride
    rig.leftShin.rotation.x = dampAngle(
      rig.leftShin.rotation.x,
      crouching ? 0.72 : Math.max(0.08, Math.sin(time * freq + 0.9) * 0.75 + 0.25),
      0.32
    );
    rig.rightShin.rotation.x = dampAngle(
      rig.rightShin.rotation.x,
      crouching ? 0.72 : Math.max(0.08, Math.sin(time * freq + Math.PI + 0.9) * 0.75 + 0.25),
      0.32
    );
    rig.hips.position.y += Math.abs(Math.cos(time * freq)) * 0.045;
    rig.torso.rotation.x = dampAngle(
      rig.torso.rotation.x,
      (crouching ? 0.34 : speed > 1.15 ? 0.22 : 0.07) + aimPitch * 0.2,
      0.24
    );
  } else {
    // Idle or crouch/sit stance
    rig.leftLeg.rotation.x = dampAngle(
      rig.leftLeg.rotation.x,
      crouching ? -0.68 : 0.04,
      0.24
    );
    rig.rightLeg.rotation.x = dampAngle(
      rig.rightLeg.rotation.x,
      crouching ? -0.35 : -0.04,
      0.24
    );
    rig.leftShin.rotation.x = dampAngle(
      rig.leftShin.rotation.x,
      crouching ? 1.15 : 0.05,
      0.24
    );
    rig.rightShin.rotation.x = dampAngle(
      rig.rightShin.rotation.x,
      crouching ? 0.92 : 0.05,
      0.24
    );
    rig.torso.rotation.x = dampAngle(
      rig.torso.rotation.x,
      (crouching ? 0.26 : Math.sin(time * 2.2) * 0.025) + aimPitch * 0.25,
      0.22
    );
  }

  // Tactical Emote Animations
  if (emoteId && !aiming && recoilTimer <= 0 && reloadTimer <= 0) {
    rig.leftForearm.rotation.x = -0.3;
    rig.rightForearm.rotation.x = -0.3;
    if (emoteId === 'salute') {
      rig.rightArm.rotation.set(-1.95, -0.45, -0.35);
      rig.rightForearm.rotation.x = -1.1;
      rig.leftArm.rotation.set(-0.2, 0.1, -0.15);
      rig.head.rotation.x = -0.05;
    } else if (emoteId === 'victory') {
      const pump = Math.sin(emoteTime * 11) * 0.4;
      rig.rightArm.rotation.set(-2.5 + pump, 0.1, 0.35);
      rig.leftArm.rotation.set(-2.5 - pump, -0.1, -0.35);
      rig.hips.position.y += Math.abs(Math.sin(emoteTime * 11)) * 0.12;
    } else if (emoteId === 'taunt') {
      rig.rightArm.rotation.set(-1.2, 0.2, 0.5 + Math.sin(emoteTime * 10) * 0.4);
      rig.leftArm.rotation.set(-0.6, 0, -0.4);
      rig.torso.rotation.y = Math.sin(emoteTime * 6) * 0.22;
    } else if (emoteId === 'backup') {
      rig.leftArm.rotation.set(-2.6, 0, -0.3 + Math.sin(emoteTime * 12) * 0.45);
      rig.rightArm.rotation.set(-1.0, -0.2, 0.1);
    } else if (emoteId === 'shield') {
      rig.rightArm.rotation.set(-1.25, -0.75, 0.3);
      rig.leftArm.rotation.set(-1.25, 0.75, -0.3);
    } else {
      rig.rightArm.rotation.set(-1.45, -0.55 + Math.sin(emoteTime * 14) * 0.25, 0.1);
      rig.leftArm.rotation.set(-1.45, 0.55 - Math.sin(emoteTime * 14) * 0.25, -0.1);
    }
    return;
  }

  rig.torso.rotation.y = dampAngle(rig.torso.rotation.y, 0, 0.22);
  rig.head.rotation.x = dampAngle(rig.head.rotation.x, aimPitch * 0.4, 0.25);

  // Arms holding weapon + aiming + recoil + reload
  const recoilKick = recoilTimer > 0 ? Math.sin(recoilTimer * 40) * 0.22 : 0;
  if (reloadTimer > 0) {
    rig.rightArm.rotation.set(-0.8 + Math.sin(time * 10) * 0.22, -0.35, 0.15);
    rig.rightForearm.rotation.x = -0.65;
    rig.leftArm.rotation.set(-0.95 + Math.cos(time * 10) * 0.25, 0.48, -0.15);
    rig.leftForearm.rotation.x = -0.75;
  } else if (aiming) {
    rig.rightArm.rotation.set(-1.1 - recoilKick + aimPitch * 0.45, -0.12, 0.04);
    rig.rightForearm.rotation.x = -0.45 - recoilKick * 0.5;
    rig.leftArm.rotation.set(-1.05 - recoilKick + aimPitch * 0.45, 0.52, -0.08);
    rig.leftForearm.rotation.x = -0.52;
  } else if (speed > 1.15 && grounded) {
    rig.rightArm.rotation.set(-0.7 + Math.sin(time * 11.5) * 0.25, -0.2, 0.1);
    rig.rightForearm.rotation.x = -0.48;
    rig.leftArm.rotation.set(-0.45 - Math.sin(time * 11.5) * 0.35, 0.3, -0.1);
    rig.leftForearm.rotation.x = -0.55;
  } else {
    rig.rightArm.rotation.set(-0.92 - recoilKick, -0.16, 0.04);
    rig.rightForearm.rotation.x = -0.42;
    rig.leftArm.rotation.set(-0.88 - recoilKick, 0.44, -0.08);
    rig.leftForearm.rotation.x = -0.48;
  }
}

export function createTransportPlane(): {
  group: THREE.Group;
  propellers: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.45,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.15,
    metalness: 0.9,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 22, 12), hullMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.5, 12), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 13.2;
  group.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.2), glassMat);
  cockpit.position.set(0, 1.1, 11.2);
  group.add(cockpit);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.45, 18), accentMat);
  stripe.position.y = 0.2;
  group.add(stripe);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.5, 4.2), hullMat);
  wing.position.set(0, 1.8, 1);
  group.add(wing);

  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 3.6), accentMat);
  tailV.position.set(0, 3.4, -10);
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(11, 0.4, 2.4), hullMat);
  tailH.position.set(0, 1.8, -10);
  group.add(tailV, tailH);

  const propellers: THREE.Object3D[] = [];
  [-10, -5, 5, 10].forEach((xPos) => {
    const nacelle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 2.6, 8),
      hullMat
    );
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(xPos, 1.5, 3.2);
    group.add(nacelle);

    const prop = new THREE.Group();
    prop.position.set(xPos, 1.5, 4.6);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.08), accentMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.08), accentMat);
    prop.add(b1, b2);
    group.add(prop);
    propellers.push(prop);
  });

  return { group, propellers };
}

export function createLootVisual(kind: LootItemKind, level = 1): THREE.Group {
  const g = new THREE.Group();
  let color = 0xf59e0b;
  if (kind === 'medkit' || kind === 'bandage') color = 0xef4444;
  else if (kind === 'armor' || kind === 'repairkit') color = 0x3b82f6;
  else if (kind === 'backpack') color = 0x8b5cf6;
  else if (kind === 'ammo') color = 0x10b981;
  else if (kind === 'attachment') color = 0x06b6d4;
  else if (kind === 'gloowall') color = 0x22d3ee;
  else if (kind === 'grenade') color = 0x84cc16;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.54, 16),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.35,
    metalness: 0.45,
    emissive: color,
    emissiveIntensity: 0.2,
  });

  if (kind === 'gloowall') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 12), mat);
    core.position.y = 0.26;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
    );
    cap.position.y = 0.4;
    g.add(core, cap);
  } else if (kind === 'grenade') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat);
    body.position.y = 0.28;
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.7, roughness: 0.3 })
    );
    pin.position.y = 0.45;
    g.add(body, pin);
  } else if (kind === 'repairkit') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.32), mat);
    box.position.y = 0.26;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    bar.position.y = 0.4;
    g.add(box, bar);
  } else if (kind === 'weapon') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.72), mat);
    body.position.y = 0.32;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.35, 0.45);
    g.add(body, barrel);
  } else if (kind === 'medkit' || kind === 'bandage') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.24, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    box.position.y = 0.26;
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.08), mat);
    cross1.position.y = 0.39;
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.22), mat);
    cross2.position.y = 0.39;
    g.add(box, cross1, cross2);
  } else if (kind === 'armor') {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.22), mat);
    vest.position.y = 0.34;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.25),
      new THREE.MeshStandardMaterial({
        color: level >= 3 ? 0xfbbf24 : level === 2 ? 0x60a5fa : 0x94a3b8,
        metalness: 0.7,
        roughness: 0.3,
      })
    );
    plate.position.y = 0.36;
    g.add(vest, plate);
  } else if (kind === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.26), mat);
    pack.position.y = 0.32;
    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    flap.position.y = 0.48;
    g.add(pack, flap);
  } else {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.32), mat);
    crate.position.y = 0.25;
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.06, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    lid.position.y = 0.39;
    g.add(crate, lid);
  }

  return g;
}

export function createGlooWallMesh(): {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.4,
    transparent: true,
    opacity: 0.85,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.8,
  });

  const hitMesh = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.35, 0.35), shieldMat);
  hitMesh.position.y = 1.18;
  hitMesh.castShadow = true;
  hitMesh.receiveShadow = true;
  group.add(hitMesh);

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.55), frameMat);
  base.position.y = 0.14;
  group.add(base);

  [-1.95, 0, 1.95].forEach((rx) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.45, 0.42), frameMat);
    rib.position.set(rx, 1.22, 0);
    group.add(rib);
  });

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.15, 0.3), shieldMat);
    wing.position.set(side * 2.35, 1.08, 0.25);
    wing.rotation.y = side * -0.42;
    group.add(wing);
  });

  return { group, hitMesh };
}

export function createGlooPreviewMesh(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    wireframe: true,
  });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.35, 0.35), mat);
  wall.position.y = 1.18;
  const wire = new THREE.Mesh(new THREE.BoxGeometry(4.02, 2.37, 0.37), wireMat);
  wire.position.y = 1.18;
  group.add(wall, wire);

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.15, 0.3), mat);
    wing.position.set(side * 2.35, 1.08, 0.25);
    wing.rotation.y = side * -0.42;
    group.add(wing);
  });
  return group;
}

export function createGrenadeMesh(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(0.16, 10, 8);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x4d7c0f,
    roughness: 0.4,
    metalness: 0.5,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
  });
  return new THREE.Mesh(geo, mat);
}

export function createSupplyDropCrate(): {
  group: THREE.Group;
  chute: THREE.Group;
  beacon: THREE.Mesh;
} {
  const group = new THREE.Group();

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.6,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 1.7), crateMat);
  body.position.y = 0.7;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.25, 1.78), trimMat);
  band.position.y = 0.75;
  group.add(band);

  const chute = new THREE.Group();
  chute.position.y = 3.2;
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.6,
      side: THREE.DoubleSide,
    })
  );
  canopy.scale.set(1.1, 0.7, 1.1);
  chute.add(canopy);
  group.add(chute);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.35, 38, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 20;
  group.add(beacon);

  return { group, chute, beacon };
}

export function createVehicleMesh(
  variant: 'sedan' | 'jeep',
  colorHex: number
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.38,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.85,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.12,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.7,
  });

  const isJeep = variant === 'jeep';
  const bodyH = isJeep ? 0.85 : 0.72;
  const len = isJeep ? 4.4 : 4.2;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, bodyH, len), bodyMat);
  hull.position.y = 0.68;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, isJeep ? 0.82 : 0.68, isJeep ? 2.2 : 1.95),
    bodyMat
  );
  cabin.position.set(0, 0.68 + bodyH / 2 + (isJeep ? 0.38 : 0.32), isJeep ? -0.35 : -0.15);
  cabin.castShadow = true;
  g.add(cabin);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 0.52, 2.02),
    glassMat
  );
  windshield.position.copy(cabin.position);
  g.add(windshield);

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 0.24), bumperMat);
  bumperF.position.set(0, 0.42, len / 2 + 0.05);
  const bumperB = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 0.24), bumperMat);
  bumperB.position.set(0, 0.42, -len / 2 - 0.05);
  g.add(bumperF, bumperB);

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-1.02, 0.4, 1.32],
    [1.02, 0.4, 1.32],
    [-1.02, 0.4, -1.32],
    [1.02, 0.4, -1.32],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    g.add(w);
  });

  return g;
}
