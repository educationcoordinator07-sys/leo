import * as THREE from 'three';
import { MAP_HALF, MAP_SIZE } from './data';
import { createVehicleMesh } from './models';
import { ProceduralTextureSet } from './textures';
import { GraphicsQuality } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isCover?: boolean;
  disabled?: boolean;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  isStair?: boolean;
  stairAxis?: 'x' | 'z';
  stairDir?: 1 | -1;
  yStart?: number;
  yEnd?: number;
}

export interface InteractiveDoor {
  id: string;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  collider: ColliderBox;
  x: number;
  y: number;
  z: number;
  closedYRot: number;
  openYRot: number;
  isOpen: boolean;
  currentAngle: number;
  targetAngle: number;
}

export interface BuildingBlueprint {
  name: string;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  entries: { x: number; y: number; z: number }[];
  interiorPoints: { x: number; y: number; z: number }[];
}

export interface VehicleCover {
  x: number;
  y: number;
  z: number;
}

export interface LootSpawnPoint {
  x: number;
  y: number;
  z: number;
  tier: 'military' | 'urban' | 'rural';
}

export interface TrainingTarget {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  moving: boolean;
  moveAmp: number;
  moveSpeed: number;
  phase: number;
  hp: number;
  downTimer: number;
  distanceLabel: number;
}

export interface WorldBuildResult {
  colliders: ColliderBox[];
  raycastMeshes: THREE.Object3D[];
  lootSpawns: LootSpawnPoint[];
  treeMeshes: THREE.InstancedMesh[];
  waterMesh: THREE.Mesh | null;
  trainingTargets: TrainingTarget[];
  radarDish: THREE.Object3D | null;
  doors: InteractiveDoor[];
  walkableSurfaces: WalkableSurface[];
  buildings: BuildingBlueprint[];
  interiorLightPositions: THREE.Vector3[];
  vehicles: VehicleCover[];
  clouds: THREE.Group | null;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function riverCenterZ(x: number): number {
  return Math.sin(x * 0.018) * 26 + Math.cos(x * 0.008) * 10;
}

export function groundHeightAt(x: number, z: number, isTraining = false): number {
  if (isTraining) return 0;

  const distFromCenter = Math.hypot(x, z);
  const islandFalloff =
    distFromCenter > 225
      ? Math.max(-4.5, (225 - distFromCenter) * 0.12)
      : 0;

  const flatten = (cx: number, cz: number, r: number): number => {
    const d = Math.hypot(x - cx, z - cz);
    if (d < r) return 0;
    if (d < r + 24) return (d - r) / 24;
    return 1;
  };

  const flatMask = Math.min(
    flatten(-115, -95, 54), // Harbor City
    flatten(115, -105, 54), // Vanguard Base
    flatten(105, 115, 62), // Skyport Airfield
    flatten(-45, 10, 32), // Riverbank Village
    flatten(55, -15, 34), // Ironworks Depot
    flatten(-55, 95, 34), // Bazaar Market
    flatten(-165, -160, 38), // Hilltop Villas
    flatten(-5, -155, 34), // Ruined Outpost
    flatten(0, 165, 30), // Desert Outpost
    flatten(-155, 32, 34), // Taj Mahal
    flatten(12, -72, 26), // India Gate
    flatten(-65, -150, 34), // Red Fort
    flatten(165, 25, 28) // Gateway of India
  );

  let h =
    (Math.sin(x * 0.022) * Math.cos(z * 0.022) * 3.8 +
      Math.sin(x * 0.055 + 1.2) * Math.sin(z * 0.048) * 1.4) *
    flatMask;

  const nwHill = Math.max(0, 1 - Math.hypot(x + 175, z + 175) / 65) * 11 * Math.min(1, flatten(-165, -160, 36));
  const desertDunes =
    Math.max(0, 1 - Math.hypot(x, z - 165) / 70) *
    (2.2 + Math.sin(x * 0.08 + z * 0.04) * 2.2) *
    Math.min(1, flatten(0, 165, 26));

  h += nwHill + desertDunes;
  if (h < 0.2 && islandFalloff === 0) h = 0.2;

  const rZ = riverCenterZ(x);
  const rDist = Math.abs(z - rZ);
  if (rDist < 13 && Math.abs(x) < 235) {
    const depth = (1 - rDist / 13) * 2.2;
    h = Math.min(h, 0.4) - depth;
  }

  return h + islandFalloff;
}

export function getFloorHeightAt(
  x: number,
  currentY: number,
  z: number,
  world: WorldBuildResult,
  isTraining = false
): number {
  let h = groundHeightAt(x, z, isTraining);
  if (isTraining) return h;

  const surfaces = world.walkableSurfaces;
  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    let sy = s.y;
    if (s.isStair && s.yStart !== undefined && s.yEnd !== undefined) {
      let t =
        s.stairAxis === 'x'
          ? (x - s.minX) / Math.max(0.01, s.maxX - s.minX)
          : (z - s.minZ) / Math.max(0.01, s.maxZ - s.minZ);
      t = THREE.MathUtils.clamp(t, 0, 1);
      if (s.stairDir === -1) t = 1 - t;
      sy = THREE.MathUtils.lerp(s.yStart, s.yEnd, t);
    }
    // Only snap onto elevated surface if player feet are within step-up range or already above it
    if (currentY >= sy - 1.05 && sy > h) {
      h = sy;
    }
  }
  return h;
}

function addCollider(
  colliders: ColliderBox[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  isCover = true
): ColliderBox {
  const box: ColliderBox = {
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: y,
    maxY: y + h,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    isCover,
  };
  colliders.push(box);
  return box;
}

export function buildIslandWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  quality: GraphicsQuality
): WorldBuildResult {
  const colliders: ColliderBox[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const lootSpawns: LootSpawnPoint[] = [];
  const treeMeshes: THREE.InstancedMesh[] = [];
  const doors: InteractiveDoor[] = [];
  const walkableSurfaces: WalkableSurface[] = [];
  const buildings: BuildingBlueprint[] = [];
  const interiorLightPositions: THREE.Vector3[] = [];
  const vehicles: VehicleCover[] = [];
  const rand = seededRand(4207);

  // 1. Terrain Mesh with biome vertex colors
  const segs = quality === 'low' ? 68 : quality === 'medium' ? 96 : 124;
  const terrainGeo = new THREE.PlaneGeometry(MAP_SIZE + 140, MAP_SIZE + 140, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color(0x4b7438);
  const cForest = new THREE.Color(0x36592b);
  const cDesert = new THREE.Color(0xc9a66b);
  const cRock = new THREE.Color(0x6e7175);
  const cUrban = new THREE.Color(0x5b6166);
  const cSand = new THREE.Color(0xd1bc8a);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz, false);
    posAttr.setY(i, vy);

    const desertFactor = Math.max(0, 1 - Math.hypot(vx, vz - 165) / 85);
    const forestFactor = Math.max(0, 1 - Math.hypot(vx + 120, vz - 105) / 80);
    const urbanFactor = Math.max(
      Math.max(0, 1 - Math.hypot(vx + 115, vz + 95) / 60),
      Math.max(0, 1 - Math.hypot(vx - 105, vz - 115) / 68)
    );

    tmpColor.copy(cGrass);
    if (forestFactor > 0) tmpColor.lerp(cForest, forestFactor * 0.85);
    if (desertFactor > 0) tmpColor.lerp(cDesert, desertFactor);
    if (urbanFactor > 0) tmpColor.lerp(cUrban, urbanFactor * 0.7);
    if (vy > 6) tmpColor.lerp(cRock, Math.min(1, (vy - 6) / 6));
    if (vy < 0.35) tmpColor.lerp(cSand, 0.8);

    const n = (Math.sin(vx * 0.13) + Math.cos(vz * 0.17)) * 0.03;
    colors[i * 3] = THREE.MathUtils.clamp(tmpColor.r + n, 0, 1);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(tmpColor.g + n, 0, 1);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(tmpColor.b + n, 0, 1);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
  raycastMeshes.push(terrainMesh);

  // 2. Ocean & River Water Plane
  const waterGeo = new THREE.PlaneGeometry(1400, 1400);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.water,
    color: 0x0e7490,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.35;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Shared materials
  const matConcrete = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.86, metalness: 0.08 });
  const matBrick = new THREE.MeshStandardMaterial({ map: textures.brick, roughness: 0.82, metalness: 0.05 });
  const matMetal = new THREE.MeshStandardMaterial({ map: textures.metal, roughness: 0.45, metalness: 0.6 });
  const matWood = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.85, metalness: 0.05 });
  const matAsphalt = new THREE.MeshStandardMaterial({ map: textures.asphalt, roughness: 0.9 });
  const matRoofDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.2 });
  const matTileFloor = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.05 });
  const matPlaster = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.85, metalness: 0.02 });
  const matWallTrim = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.2 });
  const matDoorWood = new THREE.MeshStandardMaterial({ color: 0x7c4a28, roughness: 0.72, metalness: 0.08 });
  const matDoorMetal = new THREE.MeshStandardMaterial({ color: 0x3b495e, roughness: 0.45, metalness: 0.6 });
  const matBedCloth = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.88 });
  const matPillow = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  const matSofa = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82 });
  const matLamp = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 1.1 });
  const matAccentOrange = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.3 });
  const matContainerBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5, metalness: 0.45 });
  const matContainerRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5, metalness: 0.45 });
  const matSandstone = new THREE.MeshStandardMaterial({ color: 0xd6b07a, roughness: 0.9, metalness: 0.02 });
  const matTerracotta = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 });
  const matAwning = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.75 });

  const addBox = (
    parent: THREE.Object3D,
    wx: number,
    wy: number,
    wz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    withCollider = true,
    withRaycast = true,
    shadow = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(wx, wy + h / 2, wz);
    if (shadow && quality !== 'low') {
      mesh.castShadow = true;
    }
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (withRaycast) raycastMeshes.push(mesh);
    if (withCollider) addCollider(colliders, wx, wy, wz, w, h, d, true);
    return mesh;
  };

  let doorCounter = 0;
  const addDoorUnit = (
    hx: number,
    hy: number,
    hz: number,
    orientation: 'z' | 'x', // 'z' = wall runs along X, door opens in Z; 'x' = wall runs along Z
    doorW: number,
    doorH: number,
    isMetal = false,
    swingDir: 1 | -1 = 1
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(hx, hy, hz);
    const doorMat = isMetal ? matDoorMetal : matDoorWood;
    const thickness = 0.14;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, thickness), doorMat);
    leaf.position.set(doorW / 2, doorH / 2, 0);
    if (quality !== 'low') leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.22), matAccentOrange);
    handle.position.set(doorW - 0.22, doorH * 0.46, 0);
    pivot.add(handle);

    const closedYRot = orientation === 'z' ? 0 : Math.PI / 2;
    const openYRot = closedYRot + swingDir * (Math.PI * 0.48);
    pivot.rotation.y = closedYRot;
    scene.add(pivot);
    raycastMeshes.push(leaf);

    const cx = orientation === 'z' ? hx + doorW / 2 : hx;
    const cz = orientation === 'z' ? hz : hz - doorW / 2;
    const cw = orientation === 'z' ? doorW : thickness + 0.16;
    const cd = orientation === 'z' ? thickness + 0.16 : doorW;

    const collider = addCollider(colliders, cx, hy, cz, cw, doorH, cd, true);
    doors.push({
      id: `door_${doorCounter++}`,
      pivot,
      hitMesh: leaf,
      collider,
      x: cx,
      y: hy,
      z: cz,
      closedYRot,
      openYRot,
      isOpen: false,
      currentAngle: closedYRot,
      targetAngle: closedYRot,
    });
  };

  // Segmented wall builder along X or Z supporting doorways & real shoot-through windows
  interface WallOpening {
    kind: 'door' | 'window';
    center: number; // local offset from wall center along wall axis
    width: number;
    bottom?: number; // for window sill height
    top?: number; // height from floor
    addInteractiveDoor?: boolean;
    metalDoor?: boolean;
  }

  const buildWallWithOpenings = (
    cx: number,
    baseY: number,
    cz: number,
    length: number,
    height: number,
    thickness: number,
    axis: 'x' | 'z',
    mat: THREE.Material,
    openings: WallOpening[]
  ) => {
    const sorted = [...openings].sort((a, b) => a.center - b.center);
    let cursor = -length / 2;

    const placeSeg = (segStart: number, segEnd: number, segBottom: number, segTop: number, trimMat = mat) => {
      const segLen = segEnd - segStart;
      const segH = segTop - segBottom;
      if (segLen <= 0.08 || segH <= 0.08) return;
      const mid = (segStart + segEnd) / 2;
      const wx = axis === 'x' ? cx + mid : cx;
      const wz = axis === 'x' ? cz : cz + mid;
      const bw = axis === 'x' ? segLen : thickness;
      const bd = axis === 'x' ? thickness : segLen;
      addBox(scene, wx, baseY + segBottom, wz, bw, segH, bd, trimMat, true, true);
    };

    for (const op of sorted) {
      const opStart = op.center - op.width / 2;
      const opEnd = op.center + op.width / 2;
      placeSeg(cursor, opStart, 0, height);

      if (op.kind === 'door') {
        const doorH = op.top ?? 2.4;
        placeSeg(opStart, opEnd, doorH, height);
        if (op.addInteractiveDoor) {
          const hx = axis === 'x' ? cx + opStart : cx;
          const hz = axis === 'x' ? cz : cz + opEnd;
          addDoorUnit(
            hx,
            baseY,
            hz,
            axis === 'x' ? 'z' : 'x',
            op.width,
            doorH - 0.04,
            Boolean(op.metalDoor),
            1
          );
        }
      } else {
        const sillH = op.bottom ?? 1.0;
        const winTop = op.top ?? 2.3;
        placeSeg(opStart, opEnd, 0, sillH);
        placeSeg(opStart, opEnd, winTop, height);
        // Thin window sill trim (visual only, bullets pass cleanly through opening)
        const mid = (opStart + opEnd) / 2;
        const wx = axis === 'x' ? cx + mid : cx;
        const wz = axis === 'x' ? cz : cz + mid;
        addBox(
          scene,
          wx,
          baseY + sillH,
          wz,
          axis === 'x' ? op.width : thickness + 0.14,
          0.08,
          axis === 'x' ? thickness + 0.14 : op.width,
          matWallTrim,
          false,
          false,
          false
        );
      }
      cursor = opEnd;
    }
    placeSeg(cursor, length / 2, 0, height);
  };

  // Furniture builders inside rooms
  const addFurnitureBed = (wx: number, wy: number, wz: number, rot90 = false) => {
    const w = rot90 ? 2.1 : 1.35;
    const d = rot90 ? 1.35 : 2.1;
    addBox(scene, wx, wy, wz, w, 0.42, d, matWood, true, true, false);
    addBox(scene, wx, wy + 0.42, wz, w - 0.1, 0.22, d - 0.1, matBedCloth, true, true, false);
    addBox(
      scene,
      wx + (rot90 ? -w * 0.3 : 0),
      wy + 0.64,
      wz + (rot90 ? 0 : -d * 0.3),
      rot90 ? 0.4 : w - 0.3,
      0.14,
      rot90 ? d - 0.3 : 0.4,
      matPillow,
      false,
      false,
      false
    );
  };

  const addFurnitureSofa = (wx: number, wy: number, wz: number, alongX = true) => {
    const w = alongX ? 2.2 : 0.95;
    const d = alongX ? 0.95 : 2.2;
    addBox(scene, wx, wy, wz, w, 0.48, d, matSofa, true, true, false);
    addBox(
      scene,
      wx + (alongX ? 0 : -0.35),
      wy + 0.48,
      wz + (alongX ? -0.35 : 0),
      alongX ? w : 0.25,
      0.46,
      alongX ? 0.25 : d,
      matSofa,
      true,
      true,
      false
    );
  };

  const addFurnitureTable = (wx: number, wy: number, wz: number, w = 1.5, d = 1.0) => {
    addBox(scene, wx, wy, wz, w * 0.85, 0.72, d * 0.85, matWood, true, true, false);
    addBox(scene, wx, wy + 0.72, wz, w, 0.08, d, matWood, false, true, false);
  };

  const addFurnitureCupboard = (wx: number, wy: number, wz: number, alongX = true) => {
    const w = alongX ? 1.6 : 0.62;
    const d = alongX ? 0.62 : 1.6;
    addBox(scene, wx, wy, wz, w, 1.95, d, matWood, true, true, false);
    addBox(scene, wx, wy + 1.0, wz, alongX ? w + 0.04 : d + 0.04, 0.06, alongX ? d + 0.04 : w + 0.04, matWallTrim, false, false, false);
  };

  const addIndoorLightFixture = (wx: number, ceilingY: number, wz: number) => {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.26), matLamp);
    bulb.position.set(wx, ceilingY - 0.08, wz);
    scene.add(bulb);
    interiorLightPositions.push(new THREE.Vector3(wx, ceilingY - 0.45, wz));
  };

  // =========================================================
  // TEMPLATE 1: ENTERABLE 2-STORY HOUSE WITH ROOMS, STAIRS, BALCONY & ROOFTOP
  // =========================================================
  const buildEnterableHouse2Story = (
    name: string,
    cx: number,
    cz: number,
    w: number,
    d: number,
    wallMat: THREE.Material,
    tier: 'military' | 'urban' | 'rural',
    rooftopShelter = false
  ) => {
    const gy = groundHeightAt(cx, cz, false);
    const slabH = 0.24;
    const floor1Y = gy + slabH;
    const floorH = 3.55;
    const floor2Y = floor1Y + floorH;
    const wallT = 0.34;

    // Ground slab + small entry steps
    addBox(scene, cx, gy, cz, w, slabH, d, matTileFloor, false, true, false);
    walkableSurfaces.push({
      minX: cx - w / 2 - 0.4,
      maxX: cx + w / 2 + 0.4,
      minZ: cz - d / 2 - 0.4,
      maxZ: cz + d / 2 + 0.4,
      y: floor1Y,
    });

    // Ground Floor Exterior Walls (Front +Z, Back -Z, Left -X, Right +X)
    buildWallWithOpenings(cx, floor1Y, cz + d / 2, w, floorH, wallT, 'x', wallMat, [
      { kind: 'window', center: -w * 0.26, width: 1.8, bottom: 1.0, top: 2.35 },
      { kind: 'door', center: 0.4, width: 2.0, top: 2.5, addInteractiveDoor: true },
      { kind: 'window', center: w * 0.32, width: 1.7, bottom: 1.0, top: 2.35 },
    ]);
    buildWallWithOpenings(cx, floor1Y, cz - d / 2, w, floorH, wallT, 'x', wallMat, [
      { kind: 'window', center: -w * 0.28, width: 1.8, bottom: 1.0, top: 2.35 },
      { kind: 'door', center: -0.6, width: 2.0, top: 2.5, addInteractiveDoor: true },
    ]);
    buildWallWithOpenings(cx - w / 2, floor1Y, cz, d - wallT, floorH, wallT, 'z', wallMat, [
      { kind: 'window', center: -d * 0.22, width: 1.8, bottom: 1.0, top: 2.35 },
      { kind: 'window', center: d * 0.22, width: 1.8, bottom: 1.0, top: 2.35 },
    ]);
    buildWallWithOpenings(cx + w / 2, floor1Y, cz, d - wallT, floorH, wallT, 'z', wallMat, [
      { kind: 'window', center: d * 0.18, width: 1.8, bottom: 1.0, top: 2.35 },
    ]);

    // Interior Divider Wall (separates Living Room & Bedroom with a 2.0m doorway)
    const divX = cx - 0.8;
    buildWallWithOpenings(divX, floor1Y, cz, d - 1.2, floorH - 0.2, 0.24, 'z', matPlaster, [
      { kind: 'door', center: d * 0.16, width: 2.0, top: 2.45, addInteractiveDoor: true },
    ]);

    // Ground Floor Furniture
    // Left Room (Bedroom / Study)
    addFurnitureBed(cx - w / 2 + 1.5, floor1Y, cz - d / 2 + 1.6, false);
    addFurnitureCupboard(cx - w / 2 + 1.3, floor1Y, cz + d / 2 - 1.1, true);
    // Right-Front Room (Living / Dining)
    addFurnitureSofa(cx + 1.1, floor1Y, cz + d / 2 - 1.3, true);
    addFurnitureTable(cx + 1.2, floor1Y, cz + 0.9, 1.5, 0.95);

    // Interior Stairwell on Right-Back corner (rising toward -Z or +Z)
    // Stair runs along Z from cz + 0.6 up to cz - d/2 + 0.8
    const stairW = 2.0;
    const stairCenterX = cx + w / 2 - stairW / 2 - 0.4;
    const stairMinX = stairCenterX - stairW / 2;
    const stairMaxX = stairCenterX + stairW / 2;
    const stairZStart = cz + 1.4; // bottom of stairs (floor1Y)
    const stairZEnd = cz - d / 2 + 1.6; // top of stairs (floor2Y)
    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const sz = THREE.MathUtils.lerp(stairZStart, stairZEnd, t);
      const sy = THREE.MathUtils.lerp(floor1Y, floor2Y, t);
      const stepLen = Math.abs(stairZStart - stairZEnd) / steps + 0.08;
      addBox(scene, stairCenterX, floor1Y, sz, stairW - 0.1, sy - floor1Y, stepLen, matWood, false, true, false);
    }
    walkableSurfaces.push({
      minX: stairMinX - 0.15,
      maxX: stairMaxX + 0.15,
      minZ: Math.min(stairZStart, stairZEnd),
      maxZ: Math.max(stairZStart, stairZEnd),
      y: floor2Y,
      isStair: true,
      stairAxis: 'z',
      stairDir: -1, // minZ is top (floor2Y), maxZ is bottom (floor1Y)
      yStart: floor1Y,
      yEnd: floor2Y,
    });

    // 2nd Floor Slab (leaving stairwell hole open on Right-Back corner!)
    const leftSlabW = stairMinX - (cx - w / 2);
    if (leftSlabW > 0.5) {
      addBox(scene, cx - w / 2 + leftSlabW / 2, floor2Y - 0.22, cz, leftSlabW, 0.22, d, matConcrete, true, true, true);
      walkableSurfaces.push({
        minX: cx - w / 2,
        maxX: stairMinX + 0.1,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        y: floor2Y,
      });
    }
    // Landing pad behind/front of stairwell on 2nd floor
    const frontPadLen = cz + d / 2 - stairZStart;
    if (frontPadLen > 0.4) {
      const rightPadW = cx + w / 2 - stairMinX;
      addBox(
        scene,
        stairMinX + rightPadW / 2,
        floor2Y - 0.22,
        stairZStart + frontPadLen / 2,
        rightPadW,
        0.22,
        frontPadLen,
        matConcrete,
        true,
        true,
        true
      );
      walkableSurfaces.push({
        minX: stairMinX,
        maxX: cx + w / 2,
        minZ: stairZStart,
        maxZ: cz + d / 2,
        y: floor2Y,
      });
    }
    const backLandingLen = stairZEnd - (cz - d / 2);
    if (backLandingLen > 0.4) {
      const rightPadW = cx + w / 2 - stairMinX;
      addBox(
        scene,
        stairMinX + rightPadW / 2,
        floor2Y - 0.22,
        cz - d / 2 + backLandingLen / 2,
        rightPadW,
        0.22,
        backLandingLen,
        matConcrete,
        true,
        true,
        true
      );
      walkableSurfaces.push({
        minX: stairMinX,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: stairZEnd + 0.1,
        y: floor2Y,
      });
    }

    // Front Balcony extending +2.2m on +Z
    const balcD = 2.2;
    addBox(scene, cx - 1.2, floor2Y - 0.22, cz + d / 2 + balcD / 2, w * 0.58, 0.22, balcD, matConcrete, true, true, true);
    walkableSurfaces.push({
      minX: cx - 1.2 - (w * 0.58) / 2,
      maxX: cx - 1.2 + (w * 0.58) / 2,
      minZ: cz + d / 2,
      maxZ: cz + d / 2 + balcD,
      y: floor2Y,
    });
    // Balcony chest-high parapet
    addBox(scene, cx - 1.2, floor2Y, cz + d / 2 + balcD - 0.12, w * 0.58, 1.05, 0.2, matWallTrim, true, true, false);
    addBox(scene, cx - 1.2 - (w * 0.58) / 2 + 0.1, floor2Y, cz + d / 2 + balcD / 2, 0.2, 1.05, balcD, matWallTrim, true, true, false);
    addBox(scene, cx - 1.2 + (w * 0.58) / 2 - 0.1, floor2Y, cz + d / 2 + balcD / 2, 0.2, 1.05, balcD, matWallTrim, true, true, false);

    // 2nd Floor: either Rooftop Parapet Terrace OR Upper Penthouse Room + Balcony
    if (rooftopShelter) {
      const upperW = w * 0.55;
      const upperD = d * 0.65;
      const ux = cx - w * 0.18;
      const uz = cz - d * 0.1;
      const uh = 3.2;
      buildWallWithOpenings(ux, floor2Y, uz + upperD / 2, upperW, uh, 0.28, 'x', wallMat, [
        { kind: 'door', center: 0, width: 1.9, top: 2.35, addInteractiveDoor: true },
      ]);
      buildWallWithOpenings(ux, floor2Y, uz - upperD / 2, upperW, uh, 0.28, 'x', wallMat, [
        { kind: 'window', center: 0, width: 1.8, bottom: 0.95, top: 2.2 },
      ]);
      buildWallWithOpenings(ux - upperW / 2, floor2Y, uz, upperD - 0.3, uh, 0.28, 'z', wallMat, [
        { kind: 'window', center: 0, width: 1.8, bottom: 0.95, top: 2.2 },
      ]);
      buildWallWithOpenings(ux + upperW / 2, floor2Y, uz, upperD - 0.3, uh, 0.28, 'z', wallMat, [
        { kind: 'door', center: 0, width: 2.0, top: 2.35 },
      ]);
      addBox(scene, ux, floor2Y + uh, uz, upperW + 0.5, 0.28, upperD + 0.5, matRoofDark, true, true, true);
      addFurnitureTable(ux, floor2Y, uz, 1.3, 0.9);
      addIndoorLightFixture(ux, floor2Y + uh, uz);
      lootSpawns.push({ x: ux + 0.8, y: floor2Y, z: uz + 0.6, tier });
    }

    // Rooftop perimeter parapet walls (1.15m tactical cover)
    buildWallWithOpenings(cx, floor2Y, cz + d / 2, w, 1.15, 0.26, 'x', matWallTrim, [
      { kind: 'door', center: -1.2, width: 2.2, top: 1.15 }, // open gap onto balcony
    ]);
    addBox(scene, cx, floor2Y, cz - d / 2, w, 1.15, 0.26, matWallTrim, true, true, false);
    addBox(scene, cx - w / 2, floor2Y, cz, 0.26, 1.15, d, matWallTrim, true, true, false);
    addBox(scene, cx + w / 2, floor2Y, cz, 0.26, 1.15, d, matWallTrim, true, true, false);

    // Indoor Lights & Loot inside rooms
    addIndoorLightFixture(cx - w * 0.24, floor2Y - 0.24, cz);
    addIndoorLightFixture(cx + w * 0.22, floor2Y - 0.24, cz + 0.6);

    lootSpawns.push(
      { x: cx - w * 0.25, y: floor1Y, z: cz + 0.4, tier },
      { x: cx + 1.0, y: floor1Y, z: cz - 0.5, tier },
      { x: cx - 1.2, y: floor2Y, z: cz + d / 2 + 1.1, tier }, // Balcony loot
      { x: cx + w * 0.15, y: floor2Y, z: cz + 1.8, tier } // Rooftop loot
    );

    buildings.push({
      name,
      centerX: cx,
      centerZ: cz,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      entries: [
        { x: cx + 0.4, y: floor1Y, z: cz + d / 2 + 1.4 },
        { x: cx - 0.6, y: floor1Y, z: cz - d / 2 - 1.4 },
      ],
      interiorPoints: [
        { x: cx + 1.0, y: floor1Y, z: cz + 1.0 },
        { x: cx - w * 0.25, y: floor1Y, z: cz },
        { x: cx - 1.0, y: floor2Y, z: cz + 1.5 },
      ],
    });
  };

  // =========================================================
  // TEMPLATE 2: INDIAN-STYLE VILLAGE COTTAGE (VERANDA + 2 ROOMS + OPEN DOOR)
  // =========================================================
  const buildVillageCottage = (name: string, cx: number, cz: number) => {
    const gy = groundHeightAt(cx, cz, false);
    const w = 9.5;
    const d = 8.4;
    const floorY = gy + 0.22;
    const wallH = 3.35;

    // Raised floor plinth + veranda deck (+2.1m front)
    addBox(scene, cx, gy, cz + 0.9, w, 0.22, d + 2.0, matSandstone, false, true, false);
    walkableSurfaces.push({
      minX: cx - w / 2 - 0.3,
      maxX: cx + w / 2 + 0.3,
      minZ: cz - d / 2 - 0.3,
      maxZ: cz + d / 2 + 2.2,
      y: floorY,
    });

    // Veranda wooden pillars
    [-w / 2 + 0.4, -1.6, 1.6, w / 2 - 0.4].forEach((px) => {
      addBox(scene, cx + px, floorY, cz + d / 2 + 1.7, 0.28, wallH, 0.28, matWood, true, true, true);
    });

    // Exterior walls with openable front door & windows
    buildWallWithOpenings(cx, floorY, cz + d / 2, w, wallH, 0.28, 'x', matPlaster, [
      { kind: 'window', center: -2.6, width: 1.5, bottom: 1.0, top: 2.2 },
      { kind: 'door', center: 0, width: 2.0, top: 2.4, addInteractiveDoor: true },
      { kind: 'window', center: 2.6, width: 1.5, bottom: 1.0, top: 2.2 },
    ]);
    buildWallWithOpenings(cx, floorY, cz - d / 2, w, wallH, 0.28, 'x', matPlaster, [
      { kind: 'window', center: -2.0, width: 1.6, bottom: 1.0, top: 2.2 },
      { kind: 'window', center: 2.0, width: 1.6, bottom: 1.0, top: 2.2 },
    ]);
    buildWallWithOpenings(cx - w / 2, floorY, cz, d - 0.3, wallH, 0.28, 'z', matPlaster, [
      { kind: 'window', center: 0, width: 1.6, bottom: 1.0, top: 2.2 },
    ]);
    buildWallWithOpenings(cx + w / 2, floorY, cz, d - 0.3, wallH, 0.28, 'z', matPlaster, [
      { kind: 'window', center: 0, width: 1.6, bottom: 1.0, top: 2.2 },
    ]);

    // Interior divider separating front room & back sleeping room
    buildWallWithOpenings(cx, floorY, cz - 0.5, w - 0.6, wallH - 0.2, 0.22, 'x', matPlaster, [
      { kind: 'door', center: 1.5, width: 1.9, top: 2.35 },
    ]);

    // Furniture inside rooms
    addFurnitureBed(cx - 2.3, floorY, cz - 2.4, true);
    addFurnitureCupboard(cx + 3.1, floorY, cz - 2.7, true);
    addFurnitureTable(cx - 2.0, floorY, cz + 1.5, 1.4, 0.9);

    // Terracotta pitched roof high above head clearance
    const roofBase = addBox(scene, cx, floorY + wallH, cz + 0.9, w + 0.9, 0.22, d + 2.4, matWood, false, true, true);
    roofBase.castShadow = true;
    const roofCone = new THREE.Mesh(new THREE.ConeGeometry(7.3, 2.3, 4), matTerracotta);
    roofCone.position.set(cx, floorY + wallH + 1.35, cz + 0.6);
    roofCone.rotation.y = Math.PI / 4;
    if (quality !== 'low') roofCone.castShadow = true;
    scene.add(roofCone);

    addIndoorLightFixture(cx, floorY + wallH, cz + 1.2);
    lootSpawns.push(
      { x: cx - 2.2, y: floorY, z: cz + 1.0, tier: 'rural' },
      { x: cx + 1.8, y: floorY, z: cz - 2.2, tier: 'urban' }
    );

    buildings.push({
      name,
      centerX: cx,
      centerZ: cz,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      entries: [{ x: cx, y: floorY, z: cz + d / 2 + 2.4 }],
      interiorPoints: [
        { x: cx, y: floorY, z: cz + 1.6 },
        { x: cx + 1.5, y: floorY, z: cz - 2.0 },
      ],
    });
  };

  // =========================================================
  // TEMPLATE 3: BAZAAR SHOPPING BUILDING (COUNTER + SHELVES + ROOFTOP STAIRS)
  // =========================================================
  const buildBazaarShop = (name: string, cx: number, cz: number) => {
    const gy = groundHeightAt(cx, cz, false);
    const w = 11;
    const d = 9;
    const floor1Y = gy + 0.22;
    const wallH = 3.5;
    const roofY = floor1Y + wallH;

    addBox(scene, cx, gy, cz, w, 0.22, d, matTileFloor, false, true, false);
    walkableSurfaces.push({
      minX: cx - w / 2 - 0.3,
      maxX: cx + w / 2 + 0.3,
      minZ: cz - d / 2 - 0.3,
      maxZ: cz + d / 2 + 0.3,
      y: floor1Y,
    });

    // Open storefront (+Z) with 3.4m wide shop opening + side window
    buildWallWithOpenings(cx, floor1Y, cz + d / 2, w, wallH, 0.3, 'x', matBrick, [
      { kind: 'door', center: -1.8, width: 3.4, top: 2.6 },
      { kind: 'window', center: 2.8, width: 2.0, bottom: 1.0, top: 2.35 },
    ]);
    // Rear door
    buildWallWithOpenings(cx, floor1Y, cz - d / 2, w, wallH, 0.3, 'x', matBrick, [
      { kind: 'door', center: 0, width: 2.0, top: 2.45, addInteractiveDoor: true },
    ]);
    buildWallWithOpenings(cx - w / 2, floor1Y, cz, d - 0.3, wallH, 0.3, 'z', matBrick, [
      { kind: 'window', center: 0, width: 2.0, bottom: 1.0, top: 2.35 },
    ]);
    addBox(scene, cx + w / 2, floor1Y, cz, 0.3, wallH, d - 0.3, matBrick, true, true, true);

    // Awning overhang
    addBox(scene, cx, floor1Y + 2.75, cz + d / 2 + 0.85, w - 0.4, 0.14, 1.7, matAwning, false, false, false);

    // Interior shop counter + display shelves
    addBox(scene, cx + 2.2, floor1Y, cz + 0.8, 3.2, 1.0, 0.8, matWood, true, true, false);
    addFurnitureCupboard(cx - 4.2, floor1Y, cz - 1.5, false);
    addFurnitureTable(cx - 1.2, floor1Y, cz - 1.8, 1.8, 0.9);

    // Walkable roof slab + parapets + exterior side stair on +X
    addBox(scene, cx, roofY - 0.2, cz, w + 0.4, 0.2, d + 0.4, matConcrete, true, true, true);
    walkableSurfaces.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      y: roofY,
    });
    // Parapet
    addBox(scene, cx, roofY, cz + d / 2, w, 1.05, 0.22, matWallTrim, true, true, false);
    addBox(scene, cx, roofY, cz - d / 2, w, 1.05, 0.22, matWallTrim, true, true, false);
    addBox(scene, cx - w / 2, roofY, cz, 0.22, 1.05, d, matWallTrim, true, true, false);
    buildWallWithOpenings(cx + w / 2, roofY, cz, d, 1.05, 0.22, 'z', matWallTrim, [
      { kind: 'door', center: -2.0, width: 2.0, top: 1.05 }, // entry from exterior stair
    ]);

    // Exterior metal stair on +X side
    const stX = cx + w / 2 + 0.95;
    for (let s = 0; s < 8; s++) {
      const t = (s + 0.5) / 8;
      const sz = THREE.MathUtils.lerp(cz + 3.0, cz - 1.2, t);
      const sy = THREE.MathUtils.lerp(floor1Y, roofY, t);
      addBox(scene, stX, floor1Y, sz, 1.4, sy - floor1Y, 0.65, matMetal, false, true, false);
    }
    walkableSurfaces.push({
      minX: stX - 0.8,
      maxX: stX + 0.8,
      minZ: cz - 1.4,
      maxZ: cz + 3.2,
      y: roofY,
      isStair: true,
      stairAxis: 'z',
      stairDir: -1,
      yStart: floor1Y,
      yEnd: roofY,
    });

    addIndoorLightFixture(cx, roofY - 0.22, cz);
    lootSpawns.push(
      { x: cx - 1.4, y: floor1Y, z: cz, tier: 'urban' },
      { x: cx + 2.2, y: floor1Y, z: cz - 1.5, tier: 'urban' },
      { x: cx, y: roofY, z: cz, tier: 'military' }
    );

    buildings.push({
      name,
      centerX: cx,
      centerZ: cz,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      entries: [
        { x: cx - 1.8, y: floor1Y, z: cz + d / 2 + 1.5 },
        { x: cx, y: floor1Y, z: cz - d / 2 - 1.5 },
      ],
      interiorPoints: [
        { x: cx - 1.0, y: floor1Y, z: cz },
        { x: cx + 2.0, y: floor1Y, z: cz - 1.5 },
      ],
    });
  };

  // =========================================================
  // TEMPLATE 4: ENTERABLE INDUSTRIAL WAREHOUSE / HANGAR + MEZZANINE CATWALK
  // =========================================================
  const buildEnterableWarehouse = (
    name: string,
    cx: number,
    cz: number,
    w: number,
    d: number,
    wallMat: THREE.Material,
    tier: 'military' | 'urban'
  ) => {
    const gy = groundHeightAt(cx, cz, false);
    const floor1Y = gy + 0.2;
    const h = 5.8;
    const mezY = floor1Y + 2.95;

    addBox(scene, cx, gy, cz, w, 0.2, d, matConcrete, false, true, false);
    walkableSurfaces.push({
      minX: cx - w / 2 - 0.3,
      maxX: cx + w / 2 + 0.3,
      minZ: cz - d / 2 - 0.3,
      maxZ: cz + d / 2 + 0.3,
      y: floor1Y,
    });

    // Wide cargo bay opening (+Z) + side personnel door (-X) + windows
    buildWallWithOpenings(cx, floor1Y, cz + d / 2, w, h, 0.34, 'x', wallMat, [
      { kind: 'door', center: 0, width: 4.4, top: 3.4 },
    ]);
    buildWallWithOpenings(cx, floor1Y, cz - d / 2, w, h, 0.34, 'x', wallMat, [
      { kind: 'door', center: 0, width: 3.6, top: 3.4 },
    ]);
    buildWallWithOpenings(cx - w / 2, floor1Y, cz, d - 0.4, h, 0.34, 'z', wallMat, [
      { kind: 'window', center: -d * 0.25, width: 2.2, bottom: 1.2, top: 2.6 },
      { kind: 'door', center: 0, width: 2.0, top: 2.5, addInteractiveDoor: true, metalDoor: true },
      { kind: 'window', center: d * 0.25, width: 2.2, bottom: 1.2, top: 2.6 },
    ]);
    buildWallWithOpenings(cx + w / 2, floor1Y, cz, d - 0.4, h, 0.34, 'z', wallMat, [
      { kind: 'window', center: -d * 0.25, width: 2.2, bottom: 1.2, top: 2.6 },
      { kind: 'window', center: d * 0.25, width: 2.2, bottom: 1.2, top: 2.6 },
    ]);

    // Roof
    addBox(scene, cx, floor1Y + h, cz, w + 0.6, 0.35, d + 0.6, matRoofDark, false, true, true);

    // Interior crates & shelving for gunfight cover
    addBox(scene, cx - w * 0.22, floor1Y, cz + 1.4, 1.9, 1.5, 1.9, matContainerBlue, true, true, false);
    addBox(scene, cx + w * 0.2, floor1Y, cz - 1.6, 1.8, 1.6, 2.2, matContainerRed, true, true, false);
    addFurnitureCupboard(cx - w / 2 + 1.1, floor1Y, cz - d / 2 + 1.5, false);

    // Interior Mezzanine Catwalk along +X wall with stairs!
    const mezW = 2.6;
    const mezX = cx + w / 2 - mezW / 2 - 0.35;
    addBox(scene, mezX, mezY - 0.16, cz - d * 0.15, mezW, 0.16, d * 0.55, matMetal, true, true, false);
    walkableSurfaces.push({
      minX: mezX - mezW / 2,
      maxX: mezX + mezW / 2,
      minZ: cz - d * 0.43,
      maxZ: cz + d * 0.13,
      y: mezY,
    });
    // Stairs up to mezzanine
    const stStartZ = cz + d * 0.38;
    const stEndZ = cz + d * 0.12;
    for (let s = 0; s < 7; s++) {
      const t = (s + 0.5) / 7;
      const sz = THREE.MathUtils.lerp(stStartZ, stEndZ, t);
      const sy = THREE.MathUtils.lerp(floor1Y, mezY, t);
      addBox(scene, mezX, floor1Y, sz, mezW - 0.3, sy - floor1Y, 0.55, matMetal, false, true, false);
    }
    walkableSurfaces.push({
      minX: mezX - mezW / 2,
      maxX: mezX + mezW / 2,
      minZ: stEndZ,
      maxZ: stStartZ,
      y: mezY,
      isStair: true,
      stairAxis: 'z',
      stairDir: -1,
      yStart: floor1Y,
      yEnd: mezY,
    });

    addIndoorLightFixture(cx, floor1Y + h, cz);
    lootSpawns.push(
      { x: cx - 1.5, y: floor1Y, z: cz, tier },
      { x: cx + 1.5, y: floor1Y, z: cz + 1.6, tier },
      { x: mezX, y: mezY, z: cz - d * 0.2, tier: 'military' }
    );

    buildings.push({
      name,
      centerX: cx,
      centerZ: cz,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      entries: [
        { x: cx, y: floor1Y, z: cz + d / 2 + 1.6 },
        { x: cx, y: floor1Y, z: cz - d / 2 - 1.6 },
        { x: cx - w / 2 - 1.5, y: floor1Y, z: cz },
      ],
      interiorPoints: [
        { x: cx, y: floor1Y, z: cz },
        { x: cx - 1.5, y: floor1Y, z: cz - 1.5 },
        { x: mezX, y: mezY, z: cz - d * 0.2 },
      ],
    });
  };

  // =========================================================
  // 3. HARBOR CITY (-115, -95) — Enterable Multi-Room 2-Story City Buildings
  // =========================================================
  {
    const cy = groundHeightAt(-115, -95);
    const road1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 94), matAsphalt);
    road1.rotation.x = -Math.PI / 2;
    road1.position.set(-115, cy + 0.04, -95);
    road1.receiveShadow = true;
    scene.add(road1);

    const road2 = new THREE.Mesh(new THREE.PlaneGeometry(94, 14), matAsphalt);
    road2.rotation.x = -Math.PI / 2;
    road2.position.set(-115, cy + 0.05, -95);
    road2.receiveShadow = true;
    scene.add(road2);

    buildEnterableHouse2Story('Harbor Apartments A', -135, -118, 13, 11, matConcrete, 'urban', true);
    buildEnterableHouse2Story('Harbor Residence B', -95, -118, 14, 11, matBrick, 'urban', true);
    buildEnterableHouse2Story('Harbor Corner House', -136, -72, 13, 11, matBrick, 'urban', false);
    buildEnterableHouse2Story('Harbor Loft', -94, -72, 13, 11, matConcrete, 'urban', true);
    buildEnterableHouse2Story('Harbor North Plaza', -115, -138, 14, 10, matConcrete, 'urban', false);
  }

  // =========================================================
  // 4. HILLTOP VILLAS (-165, -160) — Enterable Residential Villas
  // =========================================================
  buildEnterableHouse2Story('Hilltop Villa West', -176, -158, 12.5, 10.5, matPlaster, 'urban', true);
  buildEnterableHouse2Story('Hilltop Villa East', -152, -164, 12.5, 10.5, matSandstone, 'urban', false);

  // =========================================================
  // 5. VANGUARD MILITARY BASE (115, -105) — Enterable Hangars, Barracks & Watchtower
  // =========================================================
  {
    const milY = groundHeightAt(115, -105);
    const milPad = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), matConcrete);
    milPad.rotation.x = -Math.PI / 2;
    milPad.position.set(115, milY + 0.04, -105);
    milPad.receiveShadow = true;
    scene.add(milPad);

    buildEnterableWarehouse('Military Hangar West', 94, -122, 17, 12, matMetal, 'military');
    buildEnterableWarehouse('Military Hangar East', 136, -122, 17, 12, matMetal, 'military');
    buildEnterableHouse2Story('Command Barracks', 115, -82, 18, 10, matConcrete, 'military', true);

    // Watchtower with accessible stairs + radar dish
    const towerX = 142;
    const towerZ = -84;
    const towerY = groundHeightAt(towerX, towerZ);
    const towerGroup = new THREE.Group();
    towerGroup.position.set(towerX, towerY, towerZ);
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(5, 11.5, 5), matMetal);
    towerBase.position.y = 5.75;
    if (quality !== 'low') towerBase.castShadow = true;
    const towerCab = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.8, 6.5), matAccentOrange);
    towerCab.position.y = 12.8;
    const radarDish = new THREE.Group();
    radarDish.position.set(0, 15.2, 0);
    const dishBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 0.4, 0.8, 10), matConcrete);
    dishBowl.rotation.x = Math.PI / 3;
    radarDish.add(dishBowl);
    towerGroup.add(towerBase, towerCab, radarDish);
    scene.add(towerGroup);
    raycastMeshes.push(towerBase, towerCab);
    addCollider(colliders, towerX, towerY, towerZ, 5.4, 14.5, 5.4, true);
    lootSpawns.push({ x: towerX - 4, y: towerY, z: towerZ + 4, tier: 'military' });

    // Sandbag cover walls
    [
      [115, -105, 8, 1.4, 1.4],
      [104, -100, 1.4, 1.4, 8],
      [126, -100, 1.4, 1.4, 8],
    ].forEach(([bx, bz, bw, bh, bd]) => {
      const by = groundHeightAt(bx, bz);
      addBox(scene, bx, by, bz, bw, bh, bd, matSandstone, true, true, true);
    });

    // 6. SKYPORT AIRFIELD (105, 115) — Enterable Terminal & Hangars + Runway
    const airY = groundHeightAt(105, 115);
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 112),
      new THREE.MeshStandardMaterial({ map: textures.runway, roughness: 0.85 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.rotation.z = Math.PI / 2;
    runway.position.set(105, airY + 0.05, 115);
    runway.receiveShadow = true;
    scene.add(runway);

    buildEnterableWarehouse('Skyport Hangar', 78, 92, 18, 12, matMetal, 'military');
    buildEnterableHouse2Story('Skyport Terminal', 115, 138, 16, 11, matConcrete, 'urban', true);
    addBox(scene, 136, airY, 92, 7.5, 14.5, 7.5, matConcrete, true, true, true); // Control tower
    addBox(scene, 136, airY + 14.5, 92, 8.6, 0.5, 8.6, matAccentOrange, true, true, true);
    addBox(scene, 84, airY, 115, 6, 3, 2.8, matContainerBlue, true, true, true);
    addBox(scene, 126, airY, 118, 6, 3, 2.8, matContainerRed, true, true, true);
    lootSpawns.push(
      { x: 84, y: airY, z: 118, tier: 'military' },
      { x: 126, y: airY, z: 114, tier: 'military' }
    );

    // 7. IRONWORKS DEPOT (55, -15) — Enterable Warehouses
    buildEnterableWarehouse('Ironworks Hall A', 44, -22, 16, 11, matMetal, 'urban');
    buildEnterableWarehouse('Ironworks Hall B', 68, -12, 14, 11, matMetal, 'urban');
    addBox(scene, 52, groundHeightAt(52, 4), 4, 6, 2.8, 2.8, matContainerRed, true, true, true);
    addBox(scene, 63, groundHeightAt(63, 6), 6, 6, 2.8, 2.8, matContainerBlue, true, true, true);

    // 8. BAZAAR MARKET (-55, 95) — Enterable Shopping Area
    buildBazaarShop('Bazaar Shop North', -62, 88);
    buildBazaarShop('Bazaar Shop South', -46, 102);

    // 9. RIVERBANK VILLAGE (-45, 10) — Enterable Indian-Style Cottages
    buildVillageCottage('Village Cottage NW', -56, 20);
    buildVillageCottage('Village Cottage NE', -34, 22);
    buildVillageCottage('Village Cottage SW', -54, -4);
    buildVillageCottage('Village Cottage SE', -33, -2);

    // 10. RUINED OUTPOST (-5, -155) — Enterable Ruined Shelters
    buildVillageCottage('Ruined Shelter West', -16, -154);
    buildBazaarShop('Ruined Watchhouse', 9, -158);

    // 11. SUNSCORCHED DUNES DESERT OUTPOST (0, 165) — Enterable Desert Houses
    buildVillageCottage('Dunes Adobe West', -15, 162);
    buildVillageCottage('Dunes Adobe East', 15, 168);

    // 12. TWO BRIDGES WITH SMOOTH ENTRY RAMPS
    const buildBridge = (bx: number) => {
      const rz = riverCenterZ(bx);
      const deckY = 1.45;
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(bx, 0, rz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.7, 30), matConcrete);
      deck.position.y = deckY;
      deck.receiveShadow = true;
      if (quality !== 'low') deck.castShadow = true;
      bridgeGroup.add(deck);
      raycastMeshes.push(deck);

      // Walkable deck & ramps
      walkableSurfaces.push({
        minX: bx - 4.5,
        maxX: bx + 4.5,
        minZ: rz - 15,
        maxZ: rz + 15,
        y: deckY + 0.35,
      });
      // North & South ramps so vehicles/players glide onto bridge smoothly
      addBox(scene, bx, 0, rz - 17, 9.2, 1.1, 4.2, matConcrete, false, true, false);
      addBox(scene, bx, 0, rz + 17, 9.2, 1.1, 4.2, matConcrete, false, true, false);
      walkableSurfaces.push({
        minX: bx - 4.5,
        maxX: bx + 4.5,
        minZ: rz - 19,
        maxZ: rz - 15,
        y: deckY + 0.35,
        isStair: true,
        stairAxis: 'z',
        stairDir: 1,
        yStart: groundHeightAt(bx, rz - 19),
        yEnd: deckY + 0.35,
      });
      walkableSurfaces.push({
        minX: bx - 4.5,
        maxX: bx + 4.5,
        minZ: rz + 15,
        maxZ: rz + 19,
        y: deckY + 0.35,
        isStair: true,
        stairAxis: 'z',
        stairDir: -1,
        yStart: groundHeightAt(bx, rz + 19),
        yEnd: deckY + 0.35,
      });

      [-4.35, 4.35].forEach((gx) => {
        addBox(scene, bx + gx, deckY + 0.35, rz, 0.4, 1.05, 30, matMetal, true, true, false);
      });
      [-10, 0, 10].forEach((pz) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4, 1.4), matConcrete);
        pil.position.set(0, -0.5, pz);
        bridgeGroup.add(pil);
      });

      scene.add(bridgeGroup);
      lootSpawns.push({ x: bx, y: deckY + 0.4, z: rz, tier: 'urban' });
    };
    buildBridge(-35);
    buildBridge(60);

    // 13. ICONIC INDIAN LANDMARKS (Preserved & Upgraded)
    const matMarble = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.08 });
    const matGoldSpire = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
    const matRedSandstone = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82, metalness: 0.05 });
    const matWarmStone = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8, metalness: 0.05 });
    const matDarkArch = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });

    // A. TAJ MAHAL (-155, 32) with walkable marble stairs & plinth terrace
    {
      const tx = -155;
      const tz = 32;
      const ty = groundHeightAt(tx, tz);
      const taj = new THREE.Group();
      taj.position.set(tx, ty, tz);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 28), matMarble);
      plinth.position.y = 0.9;
      plinth.receiveShadow = true;
      if (quality !== 'low') plinth.castShadow = true;
      taj.add(plinth);
      walkableSurfaces.push({
        minX: tx - 14,
        maxX: tx + 14,
        minZ: tz - 14,
        maxZ: tz + 14,
        y: ty + 1.8,
      });
      // Front marble stairs onto plinth
      addBox(scene, tx, ty, tz + 15.2, 6, 0.95, 2.4, matMarble, false, true, false);
      walkableSurfaces.push({
        minX: tx - 3,
        maxX: tx + 3,
        minZ: tz + 14,
        maxZ: tz + 17,
        y: ty + 1.8,
        isStair: true,
        stairAxis: 'z',
        stairDir: -1,
        yStart: ty,
        yEnd: ty + 1.8,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(14, 9.5, 14), matMarble);
      body.position.y = 6.5;
      if (quality !== 'low') body.castShadow = true;
      body.receiveShadow = true;
      taj.add(body);

      const archRecess = new THREE.Mesh(new THREE.BoxGeometry(4.6, 6.2, 14.3), matDarkArch);
      archRecess.position.y = 5.4;
      taj.add(archRecess);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.3, 2.2, 16), matMarble);
      drum.position.y = 12.2;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 12), matMarble);
      dome.scale.set(1, 1.15, 1);
      dome.position.y = 15.2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.2, 8), matGoldSpire);
      spire.position.y = 21.4;
      taj.add(drum, dome, spire);

      [
        [-11.5, -11.5],
        [11.5, -11.5],
        [-11.5, 11.5],
        [11.5, 11.5],
      ].forEach(([mx, mz]) => {
        const min = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.0, 14.5, 10), matMarble);
        min.position.set(mx, 9.0, mz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), matMarble);
        cap.position.set(mx, 16.6, mz);
        taj.add(min, cap);
        addCollider(colliders, tx + mx, ty, tz + mz, 2, 16, 2, true);
      });

      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(5, 18),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.4 })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.15, 26);
      taj.add(pool);

      scene.add(taj);
      raycastMeshes.push(plinth, body);
      addCollider(colliders, tx, ty + 1.7, tz, 14.5, 11.5, 14.5, true);
      lootSpawns.push(
        { x: tx + 9.5, y: ty + 1.8, z: tz + 9.5, tier: 'military' },
        { x: tx - 9.5, y: ty + 1.8, z: tz - 9.5, tier: 'military' }
      );
    }

    // B. INDIA GATE (12, -72)
    {
      const ix = 12;
      const iz = -72;
      const iy = groundHeightAt(ix, iz);
      const gate = new THREE.Group();
      gate.position.set(ix, iy, iz);

      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 0.5, 24), matWarmStone);
      plaza.position.y = 0.25;
      plaza.receiveShadow = true;
      gate.add(plaza);
      walkableSurfaces.push({ minX: ix - 15, maxX: ix + 15, minZ: iz - 15, maxZ: iz + 15, y: iy + 0.5 });

      [-5.2, 5.2].forEach((px) => {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 13, 5.2), matWarmStone);
        pier.position.set(px, 6.8, 0);
        if (quality !== 'low') pier.castShadow = true;
        pier.receiveShadow = true;
        gate.add(pier);
        raycastMeshes.push(pier);
        addCollider(colliders, ix + px, iy, iz, 4.2, 13, 5.2, true);
      });

      const archTop = new THREE.Mesh(new THREE.BoxGeometry(15.2, 4.4, 5.6), matWarmStone);
      archTop.position.y = 14.8;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.4, 6.2), matRedSandstone);
      crown.position.y = 17.6;
      gate.add(archTop, crown);
      raycastMeshes.push(archTop);

      const flameBase = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.8), matDarkArch);
      flameBase.position.set(0, 0.9, 0);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), matGoldSpire);
      flame.position.set(0, 2.0, 0);
      gate.add(flameBase, flame);

      scene.add(gate);
      lootSpawns.push(
        { x: ix, y: iy + 0.5, z: iz + 6, tier: 'military' },
        { x: ix, y: iy + 0.5, z: iz - 6, tier: 'urban' }
      );
    }

    // C. RED FORT (-65, -150) with Enterable Red Sandstone Barracks behind Lahore Gate
    {
      const rx = -65;
      const rz = -150;
      const ry = groundHeightAt(rx, rz);
      const fort = new THREE.Group();
      fort.position.set(rx, ry, rz);

      [-12.5, 12.5].forEach((wx) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 4.5), matRedSandstone);
        wall.position.set(wx, 3.75, 0);
        if (quality !== 'low') wall.castShadow = true;
        wall.receiveShadow = true;
        fort.add(wall);
        raycastMeshes.push(wall);
        addCollider(colliders, rx + wx, ry, rz, 14, 7.5, 4.5, true);
      });

      [-4.2, 4.2].forEach((tx) => {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 11.5, 8), matRedSandstone);
        tower.position.set(tx, 5.75, 1.5);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(2.0, 12, 8), matMarble);
        dome.position.set(tx, 12.6, 1.5);
        fort.add(tower, dome);
        raycastMeshes.push(tower);
        addCollider(colliders, rx + tx, ry, rz + 1.5, 4.8, 12, 4.8, true);
      });

      const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.2, 4.8), matRedSandstone);
      gateLintel.position.set(0, 8.2, 0.6);
      fort.add(gateLintel);

      scene.add(fort);
      buildEnterableWarehouse('Red Fort Armory', rx, rz - 16, 15, 9, matRedSandstone, 'military');
      lootSpawns.push({ x: rx, y: ry, z: rz + 6, tier: 'military' });
    }

    // D. GATEWAY OF INDIA (165, 25)
    {
      const gx = 165;
      const gz = 25;
      const gy = groundHeightAt(gx, gz);
      const gw = new THREE.Group();
      gw.position.set(gx, gy, gz);

      [-6, 6].forEach((px) => {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(4.5, 9.5, 5.0), matWarmStone);
        wing.position.set(px, 4.75, 0);
        gw.add(wing);
        raycastMeshes.push(wing);
        addCollider(colliders, gx + px, gy, gz, 4.5, 9.5, 5.0, true);
      });

      const span = new THREE.Mesh(new THREE.BoxGeometry(16.5, 4.2, 5.2), matWarmStone);
      span.position.y = 10.6;
      const mainDome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 10), matWarmStone);
      mainDome.position.y = 14.2;
      gw.add(span, mainDome);

      [-7.8, 7.8].forEach((tx) => {
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 13.5, 8), matWarmStone);
        turret.position.set(tx, 6.75, 0);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 8), matGoldSpire);
        cap.position.set(tx, 14.4, 0);
        gw.add(turret, cap);
      });

      scene.add(gw);
      lootSpawns.push(
        { x: gx, y: gy, z: gz + 6, tier: 'military' },
        { x: gx - 6, y: gy, z: gz - 7, tier: 'urban' }
      );
    }

    // 14. ROADS, STREET LIGHTS, SIGNS & PARKED VEHICLES
    const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, width = 8.5) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const angle = Math.atan2(x2 - x1, z2 - z1);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, len), matAsphalt);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -angle;
      mesh.position.set(cx, groundHeightAt(cx, cz) + 0.08, cz);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    addRoadSegment(-115, -95, 12, -72, 9);
    addRoadSegment(12, -72, 115, -105, 9);
    addRoadSegment(-35, 25, -55, 95, 8);
    addRoadSegment(60, 20, 105, 115, 8);

    // Street lights & signs along main intersections
    const lightSpots = [
      [-105, -102],
      [-125, -88],
      [-70, -82],
      [5, -80],
      [20, -64],
      [85, -102],
      [135, -98],
      [-55, 80],
      [88, 106],
    ];
    lightSpots.forEach(([lx, lz]) => {
      const ly = groundHeightAt(lx, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6), matMetal);
      pole.position.set(lx, ly + 2.6, lz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.4), matLamp);
      head.position.set(lx + 0.35, ly + 5.15, lz);
      scene.add(pole, head);
      addCollider(colliders, lx, ly, lz, 0.4, 5, 0.4, false);
    });

    // Parked Vehicles for tactical cover & realism
    const vehiclePlacements: { x: number; z: number; rot: number; variant: 'sedan' | 'jeep'; color: number }[] = [
      { x: -115, z: -85, rot: 0.25, variant: 'sedan', color: 0x2563eb },
      { x: -124, z: -108, rot: 1.5, variant: 'sedan', color: 0xdc2626 },
      { x: 105, z: -102, rot: -0.4, variant: 'jeep', color: 0x4d7c0f },
      { x: 125, z: -96, rot: 1.1, variant: 'jeep', color: 0x65a30d },
      { x: 96, z: 120, rot: 0.15, variant: 'jeep', color: 0xd97706 },
      { x: -46, z: 86, rot: 1.4, variant: 'sedan', color: 0xeab308 },
      { x: 22, z: -65, rot: 0.6, variant: 'sedan', color: 0x475569 },
      { x: 56, z: -2, rot: -0.8, variant: 'jeep', color: 0x1e293b },
    ];
    vehiclePlacements.forEach((v) => {
      const vy = groundHeightAt(v.x, v.z);
      const mesh = createVehicleMesh(v.variant, v.color);
      mesh.position.set(v.x, vy, v.z);
      mesh.rotation.y = v.rot;
      scene.add(mesh);
      raycastMeshes.push(mesh);
      const cw = Math.abs(Math.cos(v.rot)) * 2.2 + Math.abs(Math.sin(v.rot)) * 4.3;
      const cd = Math.abs(Math.sin(v.rot)) * 2.2 + Math.abs(Math.cos(v.rot)) * 4.3;
      addCollider(colliders, v.x, vy, v.z, cw, 1.8, cd, true);
      vehicles.push({ x: v.x, y: vy, z: v.z });
    });

    // 15. INSTANCED FOREST TREES, BUSHES, GRASS TUFTS & BOULDERS
    const treeCount = quality === 'low' ? 115 : quality === 'medium' ? 175 : 235;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
    const canopyGeo = new THREE.ConeGeometry(2.2, 5.2, 7);
    canopyGeo.translate(0, 5.0, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.85 });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    trunkInst.castShadow = quality !== 'low';
    canopyInst.castShadow = quality !== 'low';
    canopyInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const cTint = new THREE.Color();
    let placedTrees = 0;
    let attempts = 0;

    const isInsideBuildingZone = (tx: number, tz: number) =>
      buildings.some(
        (b) => tx > b.minX - 4 && tx < b.maxX + 4 && tz > b.minZ - 4 && tz < b.maxZ + 4
      );

    while (placedTrees < treeCount && attempts < treeCount * 6) {
      attempts++;
      const inWoods = rand() < 0.48;
      const tx = inWoods ? -120 + (rand() - 0.5) * 110 : (rand() - 0.5) * (MAP_SIZE - 90);
      const tz = inWoods ? 105 + (rand() - 0.5) * 110 : (rand() - 0.5) * (MAP_SIZE - 90);

      if (Math.hypot(tx, tz - 165) < 62) continue;
      if (Math.hypot(tx + 115, tz + 95) < 50) continue;
      if (Math.hypot(tx - 115, tz + 105) < 50) continue;
      if (Math.hypot(tx - 105, tz - 115) < 58) continue;
      if (Math.hypot(tx + 155, tz - 32) < 36) continue;
      if (Math.hypot(tx - 12, tz + 72) < 28) continue;
      if (Math.hypot(tx + 65, tz + 150) < 36) continue;
      if (Math.hypot(tx - 165, tz - 25) < 30) continue;
      if (Math.hypot(tx + 55, tz - 95) < 26) continue;
      if (Math.hypot(tx + 165, tz + 160) < 32) continue;
      if (isInsideBuildingZone(tx, tz)) continue;

      const ty = groundHeightAt(tx, tz);
      if (ty < 0.35) continue;

      const scale = 0.85 + rand() * 0.45;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.y = rand() * Math.PI * 2;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(placedTrees, dummy.matrix);
      canopyInst.setMatrixAt(placedTrees, dummy.matrix);

      cTint.setHex(0x2d5a27).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.08);
      canopyInst.setColorAt(placedTrees, cTint);

      addCollider(colliders, tx, ty, tz, 0.9 * scale, 4 * scale, 0.9 * scale, true);
      placedTrees++;
    }
    trunkInst.count = placedTrees;
    canopyInst.count = placedTrees;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    scene.add(trunkInst, canopyInst);
    treeMeshes.push(trunkInst, canopyInst);

    // Bushes & Grass Tufts (Instanced for zero performance hit)
    const bushCount = quality === 'low' ? 90 : 180;
    const bushGeo = new THREE.DodecahedronGeometry(0.85, 0);
    bushGeo.translate(0, 0.55, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b6e2d, roughness: 0.9 });
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    let placedBushes = 0;
    for (let i = 0; i < bushCount * 3 && placedBushes < bushCount; i++) {
      const bx = (rand() - 0.5) * (MAP_SIZE - 85);
      const bz = (rand() - 0.5) * (MAP_SIZE - 85);
      if (isInsideBuildingZone(bx, bz)) continue;
      const by = groundHeightAt(bx, bz);
      if (by < 0.3) continue;
      const sc = 0.65 + rand() * 0.75;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.2, sc * 0.8, sc);
      dummy.updateMatrix();
      bushInst.setMatrixAt(placedBushes, dummy.matrix);
      placedBushes++;
    }
    bushInst.count = placedBushes;
    bushInst.computeBoundingSphere();
    scene.add(bushInst);
    treeMeshes.push(bushInst);

    // Rocks (InstancedMesh)
    const rockCount = quality === 'low' ? 50 : 85;
    const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
    rockGeo.translate(0, 0.7, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92, metalness: 0.05 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = quality !== 'low';
    rockInst.receiveShadow = true;

    let placedRocks = 0;
    for (let i = 0; i < rockCount * 4 && placedRocks < rockCount; i++) {
      const rx = (rand() - 0.5) * (MAP_SIZE - 80);
      const rz = (rand() - 0.5) * (MAP_SIZE - 80);
      if (Math.hypot(rx - 105, rz - 115) < 55) continue;
      if (isInsideBuildingZone(rx, rz)) continue;
      const ry = groundHeightAt(rx, rz);
      if (ry < 0.25) continue;
      const sc = 0.75 + rand() * 1.0;
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(sc * 1.2, sc * 0.85, sc);
      dummy.updateMatrix();
      rockInst.setMatrixAt(placedRocks, dummy.matrix);
      addCollider(colliders, rx, ry, rz, 2.2 * sc, 2.2 * sc, 2.0 * sc, true);
      placedRocks++;
    }
    rockInst.count = placedRocks;
    rockInst.computeBoundingSphere();
    scene.add(rockInst);
    treeMeshes.push(rockInst);

    // Sky Clouds Group
    const clouds = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.55,
    });
    const cloudCount = quality === 'low' ? 10 : 18;
    for (let i = 0; i < cloudCount; i++) {
      const cluster = new THREE.Group();
      cluster.position.set(
        (rand() - 0.5) * 440,
        96 + rand() * 24,
        (rand() - 0.5) * 440
      );
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(
          new THREE.BoxGeometry(14 + rand() * 12, 3.2 + rand() * 2, 10 + rand() * 8),
          cloudMat
        );
        puff.position.set((p - 1) * 7, rand() * 1.5, (rand() - 0.5) * 4);
        cluster.add(puff);
      }
      clouds.add(cluster);
    }
    scene.add(clouds);

    // Extra field loot spawns
    for (let i = 0; i < 24; i++) {
      const lx = (rand() - 0.5) * (MAP_SIZE - 110);
      const lz = (rand() - 0.5) * (MAP_SIZE - 110);
      if (isInsideBuildingZone(lx, lz)) continue;
      const ly = groundHeightAt(lx, lz);
      if (ly > 0.4) {
        lootSpawns.push({ x: lx, y: ly, z: lz, tier: 'rural' });
      }
    }

    return {
      colliders,
      raycastMeshes,
      lootSpawns,
      treeMeshes,
      waterMesh,
      trainingTargets: [],
      radarDish,
      doors,
      walkableSurfaces,
      buildings,
      interiorLightPositions,
      vehicles,
      clouds,
    };
  }
}

export function buildTrainingGround(
  scene: THREE.Scene,
  textures: ProceduralTextureSet
): WorldBuildResult {
  const colliders: ColliderBox[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const lootSpawns: LootSpawnPoint[] = [];
  const trainingTargets: TrainingTarget[] = [];

  const floorGeo = new THREE.PlaneGeometry(240, 240);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0x94a3b8,
    roughness: 0.88,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  scene.add(floor);
  raycastMeshes.push(floor);

  const matWood = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.85 });
  const matMetal = new THREE.MeshStandardMaterial({ map: textures.metal, roughness: 0.4, metalness: 0.7 });
  const matRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

  [
    [0, -95, 220, 12, 16],
    [0, 95, 220, 12, 16],
    [-95, 0, 16, 12, 200],
    [95, 0, 16, 12, 200],
  ].forEach(([bx, bz, bw, bh, bd]) => {
    const berm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), matWood);
    berm.position.set(bx, bh / 2, bz);
    berm.receiveShadow = true;
    scene.add(berm);
    raycastMeshes.push(berm);
    addCollider(colliders, bx, 0, bz, bw, bh, bd, true);
  });

  for (let i = -2; i <= 2; i++) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.1, 1.4), matWood);
    table.position.set(i * 8, 0.55, 20);
    table.castShadow = true;
    table.receiveShadow = true;
    scene.add(table);
    raycastMeshes.push(table);
    addCollider(colliders, i * 8, 0, 20, 4.5, 1.1, 1.4, true);

    lootSpawns.push({ x: i * 8, y: 1.15, z: 22.5, tier: 'military' });
  }

  [
    [-22, -5, 4, 2.2, 1.2],
    [-14, -15, 4, 2.2, 1.2],
    [22, -5, 4, 2.2, 1.2],
  ].forEach(([cx, cz, cw, ch, cd]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), matMetal);
    wall.position.set(cx, ch / 2, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    raycastMeshes.push(wall);
    addCollider(colliders, cx, 0, cz, cw, ch, cd, true);
  });

  [25, 45, 70, 95].forEach((dist) => {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 0.6),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.03, 20 - dist);
    scene.add(strip);
  });

  const targetConfigs = [
    { x: -12, z: -5, moving: false, amp: 0, speed: 0, dist: 25 },
    { x: 0, z: -5, moving: false, amp: 0, speed: 0, dist: 25 },
    { x: 12, z: -5, moving: true, amp: 5, speed: 1.5, dist: 25 },
    { x: -16, z: -25, moving: true, amp: 7, speed: 1.8, dist: 45 },
    { x: 0, z: -25, moving: false, amp: 0, speed: 0, dist: 45 },
    { x: 16, z: -25, moving: true, amp: 6, speed: 2.1, dist: 45 },
    { x: -10, z: -50, moving: false, amp: 0, speed: 0, dist: 70 },
    { x: 10, z: -50, moving: true, amp: 9, speed: 1.4, dist: 70 },
  ];

  targetConfigs.forEach((cfg, idx) => {
    const g = new THREE.Group();
    g.position.set(cfg.x, 0, cfg.z);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 0.3), matMetal);
    post.position.y = 0.7;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 0.16), matWhite);
    board.position.y = 1.6;
    board.castShadow = true;
    const bullseye = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), matRed);
    bullseye.position.set(0, 1.65, 0.09);

    g.add(post, board, bullseye);
    scene.add(g);
    raycastMeshes.push(board);

    trainingTargets.push({
      group: g,
      hitMesh: board,
      baseX: cfg.x,
      baseZ: cfg.z,
      moving: cfg.moving,
      moveAmp: cfg.amp,
      moveSpeed: cfg.speed,
      phase: idx * 1.1,
      hp: 100,
      downTimer: 0,
      distanceLabel: cfg.dist,
    });
  });

  for (let i = -3; i <= 3; i++) {
    lootSpawns.push({ x: i * 5, y: 0, z: 25, tier: 'military' });
  }

  return {
    colliders,
    raycastMeshes,
    lootSpawns,
    treeMeshes: [],
    waterMesh: null,
    trainingTargets,
    radarDish: null,
    doors: [],
    walkableSurfaces: [],
    buildings: [],
    interiorLightPositions: [],
    vehicles: [],
    clouds: null,
  };
}

export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: ColliderBox[]
): { x: number; z: number } {
  let nx = THREE.MathUtils.clamp(x, -MAP_HALF + 12, MAP_HALF - 12);
  let nz = THREE.MathUtils.clamp(z, -MAP_HALF + 12, MAP_HALF - 12);

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.disabled) continue;
    // Allow stepping smoothly onto slabs/curbs and walking cleanly under lintels/ceilings
    if (y >= c.maxY - 0.3 || y + 1.62 <= c.minY) continue;

    const closestX = THREE.MathUtils.clamp(nx, c.minX, c.maxX);
    const closestZ = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(nx - c.minX);
        const penRight = Math.abs(c.maxX - nx);
        const penTop = Math.abs(nz - c.minZ);
        const penBot = Math.abs(c.maxZ - nz);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen === penLeft) nx = c.minX - radius;
        else if (minPen === penRight) nx = c.maxX + radius;
        else if (minPen === penTop) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
  }
  return { x: nx, z: nz };
}
