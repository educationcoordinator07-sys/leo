import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  BOT_NAMES,
  CHARACTERS,
  EMOTES,
  MAP_HALF,
  WEAPON_LIST,
  WEAPONS,
} from './data';
import { afterDraw, detectSoftwareGl, disposeObject3D } from './glUtils';
import {
  buildIslandWorld,
  buildTrainingGround,
  ColliderBox,
  getFloorHeightAt,
  groundHeightAt,
  InteractiveDoor,
  LootSpawnPoint,
  resolveHorizontalCollision,
  riverCenterZ,
  WorldBuildResult,
} from './island';
import {
  animateCharacterRig,
  CharacterRig,
  createCharacterRig,
  createGlooPreviewMesh,
  createGlooWallMesh,
  createGrenadeMesh,
  createLootVisual,
  createSupplyDropCrate,
  createTransportPlane,
  setRigWeapon,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  AmmoType,
  CharacterDef,
  EmoteDef,
  EmoteId,
  EquippedWeapon,
  GameMode,
  GameSettings,
  HudSnapshot,
  KillFeedItem,
  LootItem,
  MatchPhase,
  WeaponSpec,
} from './types';

interface GlooWallEntity {
  id: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  collider: ColliderBox;
  hp: number;
}

interface WorldLoot {
  id: string;
  item: LootItem;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface GrenadeEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  throwerId: string;
}

interface SupplyDropEntity {
  id: string;
  group: THREE.Group;
  chute: THREE.Group;
  beacon: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  targetY: number;
  landed: boolean;
  looted: boolean;
}

interface BotEntity {
  id: string;
  name: string;
  character: CharacterDef;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armour: number;
  alive: boolean;
  deathTime: number;
  weapon: WeaponSpec;
  ammoInMag: number;
  reloadTimer: number;
  fireCooldown: number;
  recoilTimer: number;
  crouching: boolean;
  parachuting: boolean;
  skydiving: boolean;
  state: 'loot' | 'rotate' | 'combat' | 'cover';
  stateTimer: number;
  targetPos: { x: number; z: number };
  strafeDir: number;
  targetEnemyId: string | null;
  healCharges: number;
}

interface PooledTracer {
  line: THREE.Line;
  active: boolean;
  life: number;
  positions: Float32Array;
}

interface PooledSpark {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

interface SafeZoneStage {
  waitDuration: number;
  shrinkDuration: number;
  targetRadius: number;
  dps: number;
}

const ZONE_STAGES: SafeZoneStage[] = [
  { waitDuration: 28, shrinkDuration: 22, targetRadius: 170, dps: 2 },
  { waitDuration: 22, shrinkDuration: 20, targetRadius: 112, dps: 4 },
  { waitDuration: 18, shrinkDuration: 16, targetRadius: 64, dps: 6 },
  { waitDuration: 15, shrinkDuration: 14, targetRadius: 30, dps: 9 },
  { waitDuration: 12, shrinkDuration: 12, targetRadius: 14, dps: 14 },
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _camRay = new THREE.Raycaster();

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private mode: GameMode;
  private settings: GameSettings;
  private character: CharacterDef;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (result: {
    victory: boolean;
    placement: number;
    kills: number;
    damageDealt: number;
    survivalTime: number;
    lootCollected: number;
  }) => void;
  private onToggleMap: () => void;
  private onToggleInventory: () => void;
  private onTogglePause: () => void;
  private onToggleEmoteWheel: () => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private world!: WorldBuildResult;

  private frameId = 0;
  private timerIds: number[] = [];
  private disposed = false;
  private paused = false;
  private lastTime = performance.now();
  private elapsed = 0;

  // Player state (200 Max HP + 50 Starting Armour balanced combat)
  private phase: MatchPhase = 'aircraft';
  private playerRig!: CharacterRig;
  private px = 0;
  private py = 0;
  private pz = 0;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private grounded = true;
  private wasGrounded = true;
  private landingTimer = 0;
  private yaw = 0;
  private pitch = 0.14;
  private health = 200;
  private maxHealth = 200;
  private armour = 50;
  private maxArmour = 100;
  private armorLevel = 1;
  private backpackLevel = 1;
  private slots: (EquippedWeapon | null)[] = [null, null, null];
  private activeSlot = 0;
  private ammoReserve: Record<AmmoType, number> = {
    '5.56mm': 60,
    '.338': 10,
    '12G': 12,
    '9mm': 60,
    '.45': 24,
  };
  private medkits = 2;
  private bandages = 3;
  private repairKits = 1;
  private glooWalls = 2;
  private grenades = 2;
  private glooPreviewActive = false;
  private glooPreviewMesh: THREE.Group | null = null;
  private glooWallEntities: GlooWallEntity[] = [];
  private activeGrenades: GrenadeEntity[] = [];
  private activeEmote: EmoteDef | null = null;
  private activeEmoteTimer = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.5;
  private fireCooldown = 0;
  private recoilTimer = 0;
  private isAds = false;
  private isCrouching = false;
  private isSprinting = false;
  private sprintLocked = false;
  private footstepTimer = 0;
  private kills = 0;
  private damageDealt = 0;
  private lootCollected = 0;
  private survivalTime = 0;
  private trainingHits = 0;
  private hitMarkerTime = 0;
  private headshotMarkerTime = 0;
  private damageIndicatorTime = 0;
  private damageDirAngle: number | null = null;
  private botDamageCooldown = 0;
  private victory = false;
  private placement = 1;

  // Third-person camera customization
  private cameraZoom = 1.0;
  private shoulderSide: 1 | -1 = 1;
  private camDistSmooth = 4.5;

  // Aircraft & Airdrops
  private planeGroup: THREE.Group | null = null;
  private planeProps: THREE.Object3D[] = [];
  private planeStart = new THREE.Vector3(-230, 82, -160);
  private planeEnd = new THREE.Vector3(230, 82, 160);
  private planeProgress = 0;
  private supplyDrops: SupplyDropEntity[] = [];
  private nextAirdropTimer = 38;
  private airdropsSpawned = 0;

  // Safe Zone
  private zonePhase = 0;
  private zoneTimer = ZONE_STAGES[0].waitDuration;
  private zoneShrinking = false;
  private zoneCenter = { x: 0, z: 0 };
  private zoneRadius = 235;
  private zoneStartCenter = { x: 0, z: 0 };
  private zoneStartRadius = 235;
  private nextZoneCenter = { x: 15, z: -10 };
  private nextZoneRadius = ZONE_STAGES[0].targetRadius;
  private zoneWallMesh!: THREE.Mesh;
  private zoneDmgAccum = 0;

  // Entities & Pools
  private worldLoot: WorldLoot[] = [];
  private bots: BotEntity[] = [];
  private killFeed: KillFeedItem[] = [];
  private tracers: PooledTracer[] = [];
  private sparks: PooledSpark[] = [];
  private indoorLights: THREE.PointLight[] = [];
  private rainPoints: THREE.Points | null = null;

  // Inputs
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private draggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pointerLocked = false;
  private touchMove = { x: 0, y: 0 };
  private touchFiring = false;
  private hudAccum = 0;
  private currentFov = 68;
  private camPosSmooth = new THREE.Vector3();

  constructor(opts: {
    container: HTMLElement;
    mode: GameMode;
    settings: GameSettings;
    character: CharacterDef;
    onHudUpdate: (hud: HudSnapshot) => void;
    onMatchEnd: (res: {
      victory: boolean;
      placement: number;
      kills: number;
      damageDealt: number;
      survivalTime: number;
      lootCollected: number;
    }) => void;
    onToggleMap: () => void;
    onToggleInventory: () => void;
    onTogglePause: () => void;
    onToggleEmoteWheel: () => void;
  }) {
    this.container = opts.container;
    this.mode = opts.mode;
    this.settings = { ...opts.settings };
    this.character = opts.character;
    this.onHudUpdate = opts.onHudUpdate;
    this.onMatchEnd = opts.onMatchEnd;
    this.onToggleMap = opts.onToggleMap;
    this.onToggleInventory = opts.onToggleInventory;
    this.onTogglePause = opts.onTogglePause;
    this.onToggleEmoteWheel = opts.onToggleEmoteWheel;
    this.isSoftwareGl = detectSoftwareGl();

    this.initThree();
    this.initWorldAndEntities();
    this.bindEvents();
    this.pushHud();
    this.startLoop();
  }

  private initThree() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    const qualityRatio =
      this.settings.graphics === 'low'
        ? 0.8
        : this.settings.graphics === 'medium'
          ? 1.0
          : Math.min(window.devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : qualityRatio);

    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.2, 650);
    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy()
    );

    this.applyAtmosphere();
    this.initPools();
  }

  private applyAtmosphere() {
    const toRemove = this.scene.children.filter(
      (c) => (c as THREE.Light).isLight || c === this.rainPoints
    );
    toRemove.forEach((c) => this.scene.remove(c));
    this.indoorLights = [];

    const tod = this.settings.timeOfDay;
    const weather = this.settings.weather;

    let skyHex = 0x7ec8e3;
    let sunHex = 0xfff3d6;
    let sunInt = 1.45;
    let hemiSky = 0x93c5fd;
    let hemiGround = 0x4d5e3a;
    let hemiInt = 0.72;

    if (tod === 'sunset') {
      skyHex = 0xd97757;
      sunHex = 0xff9e5e;
      sunInt = 1.25;
      hemiSky = 0xfdba74;
      hemiGround = 0x3b2f3d;
      hemiInt = 0.58;
    } else if (tod === 'night') {
      skyHex = 0x0f172a;
      sunHex = 0x93c5fd;
      sunInt = 0.65;
      hemiSky = 0x334155;
      hemiGround = 0x090d16;
      hemiInt = 0.55;
    }

    if (weather === 'fog') {
      skyHex = tod === 'night' ? 0x1e293b : 0x94a3b8;
    }

    this.scene.background = new THREE.Color(skyHex);
    const fogDist =
      weather === 'fog'
        ? 155
        : this.settings.graphics === 'low'
          ? 240
          : 350;
    this.scene.fog = new THREE.Fog(skyHex, fogDist * 0.26, fogDist);

    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiInt);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(sunHex, sunInt);
    sun.position.set(110, 145, 85);
    if (!this.isSoftwareGl && this.settings.graphics !== 'low') {
      sun.castShadow = true;
      const mapRes = this.settings.graphics === 'high' ? 2048 : 1024;
      sun.shadow.mapSize.set(mapRes, mapRes);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 380;
      const d = 140;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun);

    // Pooled warm indoor ceiling point lights (non-shadow for optimal performance)
    if (this.settings.graphics !== 'low') {
      const poolCount = this.settings.graphics === 'high' ? 3 : 2;
      for (let i = 0; i < poolCount; i++) {
        const pt = new THREE.PointLight(0xffdca8, 1.5, 13, 1.6);
        pt.position.set(0, -100, 0);
        this.scene.add(pt);
        this.indoorLights.push(pt);
      }
    }

    if (weather === 'rain') {
      const count = this.settings.graphics === 'low' ? 350 : 900;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 70;
        positions[i * 3 + 1] = Math.random() * 32;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xcbd5e1,
        size: 0.18,
        transparent: true,
        opacity: 0.55,
      });
      this.rainPoints = new THREE.Points(geo, mat);
      this.scene.add(this.rainPoints);
    } else {
      this.rainPoints = null;
    }
  }

  private initPools() {
    for (let i = 0; i < 24; i++) {
      const positions = new Float32Array(6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({ line, active: false, life: 0, positions });
    }

    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparks.push({ mesh, active: false, life: 0, vx: 0, vy: 0, vz: 0 });
    }
  }

  private initWorldAndEntities() {
    if (this.mode === 'training') {
      this.world = buildTrainingGround(this.scene, this.textures);
    } else {
      this.world = buildIslandWorld(
        this.scene,
        this.textures,
        this.settings.graphics
      );
    }

    this.playerRig = createCharacterRig(this.character, 'pistol');
    this.scene.add(this.playerRig.root);

    this.glooPreviewMesh = createGlooPreviewMesh();
    this.glooPreviewMesh.visible = false;
    this.scene.add(this.glooPreviewMesh);

    // Balanced Starting Stats: 200 Max HP, 50 Starting Armour (+ character bonus)
    this.maxHealth = 200;
    this.health = 200;
    this.armour = 50 + this.character.armorBonus;
    this.maxArmour = 100;
    this.armorLevel = 1;
    this.playerRig.armorVest.visible = this.armour > 0;

    const zoneGeo = new THREE.CylinderGeometry(1, 1, 80, 48, 1, true);
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneWallMesh = new THREE.Mesh(zoneGeo, zoneMat);
    this.zoneWallMesh.position.y = 35;
    this.scene.add(this.zoneWallMesh);

    if (this.mode === 'training') {
      this.zoneWallMesh.visible = false;
      this.phase = 'combat';
      this.px = 0;
      this.pz = 25;
      this.py = 0;
      this.yaw = 0;
      this.equipWeaponSlot(0, WEAPONS.vx47);
      this.equipWeaponSlot(1, WEAPONS.m90);
      this.equipWeaponSlot(2, WEAPONS.kestrel);
      this.glooWalls = 5;
      this.grenades = 5;
      this.ammoReserve = {
        '5.56mm': 240,
        '.338': 60,
        '12G': 48,
        '9mm': 240,
        '.45': 120,
      };
      this.spawnTrainingLoot();
      this.spawnBots(2);
    } else if (this.mode === 'practice') {
      this.phase = 'combat';
      // Drop near Riverbank Village & Harbor City road so player can immediately enter houses
      this.px = -38;
      this.pz = 34;
      this.py = groundHeightAt(this.px, this.pz);
      this.equipWeaponSlot(0, WEAPONS.vx47);
      this.equipWeaponSlot(1, WEAPONS.sg12);
      this.equipWeaponSlot(2, WEAPONS.kestrel);
      this.glooWalls = 3;
      this.grenades = 3;
      this.ammoReserve['5.56mm'] = 90;
      this.ammoReserve['12G'] = 24;
      this.spawnIslandLoot(this.world.lootSpawns);
      this.spawnBots(14);
    } else {
      this.phase = 'aircraft';
      const { group, propellers } = createTransportPlane();
      this.planeGroup = group;
      this.planeProps = propellers;
      const angle = Math.random() * Math.PI * 2;
      const r = 240;
      this.planeStart.set(Math.cos(angle) * r, 84, Math.sin(angle) * r);
      this.planeEnd.set(-Math.cos(angle) * r, 84, -Math.sin(angle) * r);
      this.planeGroup.position.copy(this.planeStart);
      this.planeGroup.lookAt(this.planeEnd);
      this.scene.add(this.planeGroup);

      this.px = this.planeStart.x;
      this.py = this.planeStart.y;
      this.pz = this.planeStart.z;
      this.yaw = Math.atan2(
        this.planeStart.x - this.planeEnd.x,
        this.planeStart.z - this.planeEnd.z
      );
      this.playerRig.root.visible = false;

      this.equipWeaponSlot(0, WEAPONS.viper9);
      this.equipWeaponSlot(1, WEAPONS.kestrel);
      this.activeSlot = 0;
      setRigWeapon(this.playerRig, WEAPONS.viper9.category, this.character.hexAccent);
      this.glooWalls = 2;
      this.grenades = 2;

      this.spawnIslandLoot(this.world.lootSpawns);
      this.spawnBots(17);
    }

    this.camPosSmooth.set(this.px, this.py + 6, this.pz + 10);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private spawnTrainingLoot() {
    const spots = this.world.lootSpawns;
    WEAPON_LIST.forEach((w, idx) => {
      const s = spots[idx % spots.length];
      this.addWorldLoot(
        {
          id: `t_wep_${w.id}`,
          kind: 'weapon',
          name: w.name,
          subLabel: w.ammoType,
          weaponId: w.id,
          amount: 1,
        },
        s.x,
        s.y,
        s.z
      );
    });
    this.addWorldLoot(
      {
        id: 't_optic',
        kind: 'attachment',
        name: '2x Tactical Optic',
        subLabel: 'ADS Zoom +',
        attachmentType: 'optic',
        amount: 1,
      },
      -12,
      1.15,
      22.5
    );
    this.addWorldLoot(
      {
        id: 't_ext',
        kind: 'attachment',
        name: 'Extended Magazine',
        subLabel: '+35% Mag Size',
        attachmentType: 'extmag',
        amount: 1,
      },
      -4,
      1.15,
      22.5
    );
    this.addWorldLoot(
      {
        id: 't_armor3',
        kind: 'armor',
        name: 'Tactical Vest Lv.3',
        subLabel: '100 Armor',
        level: 3,
        amount: 100,
      },
      12,
      1.15,
      22.5
    );
    this.addWorldLoot(
      {
        id: 't_repair',
        kind: 'repairkit',
        name: 'Armour Repair Kit',
        subLabel: '+65 Armour',
        amount: 1,
      },
      16,
      1.15,
      22.5
    );
  }

  private spawnIslandLoot(spawns: LootSpawnPoint[]) {
    let idx = 0;
    spawns.forEach((sp) => {
      const r = Math.random();
      let item: LootItem;
      if (r < 0.34) {
        const pool =
          sp.tier === 'military'
            ? [WEAPONS.vx47, WEAPONS.m90, WEAPONS.sg12, WEAPONS.viper9]
            : [WEAPONS.vx47, WEAPONS.viper9, WEAPONS.sg12, WEAPONS.kestrel];
        const w = pool[Math.floor(Math.random() * pool.length)];
        item = {
          id: `loot_${idx++}`,
          kind: 'weapon',
          name: w.name,
          subLabel: w.ammoType,
          weaponId: w.id,
          amount: 1,
        };
        const ammoOffsetX = sp.x + 1.05;
        const ammoOffsetZ = sp.z + 0.65;
        this.addWorldLoot(
          {
            id: `loot_${idx++}`,
            kind: 'ammo',
            name: `${w.ammoType} Ammo`,
            subLabel: '30 Rounds',
            ammoType: w.ammoType,
            amount: w.category === 'sniper' ? 12 : 30,
          },
          ammoOffsetX,
          sp.y,
          ammoOffsetZ
        );
      } else if (r < 0.52) {
        const ammos: AmmoType[] = ['5.56mm', '9mm', '12G', '.338', '.45'];
        const at = ammos[Math.floor(Math.random() * ammos.length)];
        item = {
          id: `loot_${idx++}`,
          kind: 'ammo',
          name: `${at} Ammo`,
          subLabel: 'Ammo Pack',
          ammoType: at,
          amount: at === '.338' ? 10 : 30,
        };
      } else if (r < 0.7) {
        const roll = Math.random();
        if (roll < 0.42) {
          item = {
            id: `loot_${idx++}`,
            kind: 'medkit',
            name: 'Combat Medkit',
            subLabel: '+75 HP',
            amount: 1,
          };
        } else if (roll < 0.78) {
          item = {
            id: `loot_${idx++}`,
            kind: 'bandage',
            name: 'Small Health Kit',
            subLabel: '+30 HP',
            amount: 1,
          };
        } else {
          item = {
            id: `loot_${idx++}`,
            kind: 'repairkit',
            name: 'Armour Repair Kit',
            subLabel: '+65 Armour',
            amount: 1,
          };
        }
      } else if (r < 0.82) {
        const lv =
          sp.tier === 'military' && Math.random() < 0.55
            ? 3
            : Math.random() < 0.5
              ? 2
              : 1;
        item = {
          id: `loot_${idx++}`,
          kind: 'armor',
          name: `Tactical Vest Lv.${lv}`,
          subLabel: `${lv === 3 ? 100 : lv === 2 ? 75 : 50} Armour`,
          level: lv,
          amount: lv === 3 ? 100 : lv === 2 ? 75 : 50,
        };
      } else if (r < 0.89) {
        const lv = Math.random() < 0.4 ? 3 : 2;
        item = {
          id: `loot_${idx++}`,
          kind: 'backpack',
          name: `Tactical Pack Lv.${lv}`,
          subLabel: '+Capacity',
          level: lv,
          amount: lv,
        };
      } else if (r < 0.95) {
        const isGrenade = Math.random() < 0.48;
        item = {
          id: `loot_${idx++}`,
          kind: isGrenade ? 'grenade' : 'gloowall',
          name: isGrenade ? 'Frag Grenade' : 'Gloo Wall Grenade',
          subLabel: isGrenade ? 'Explosive' : '+1 Cover',
          amount: 1,
        };
      } else {
        const attTypes: ('optic' | 'extmag' | 'compensator')[] = [
          'optic',
          'extmag',
          'compensator',
        ];
        const at = attTypes[Math.floor(Math.random() * attTypes.length)];
        item = {
          id: `loot_${idx++}`,
          kind: 'attachment',
          name:
            at === 'optic'
              ? '2x Holo Optic'
              : at === 'extmag'
                ? 'Extended Mag'
                : 'Recoil Compensator',
          subLabel: 'Attachment',
          attachmentType: at,
          amount: 1,
        };
      }

      this.addWorldLoot(item, sp.x, sp.y, sp.z);
    });
  }

  private addWorldLoot(item: LootItem, x: number, y: number, z: number) {
    const mesh = createLootVisual(item.kind, item.level ?? 1);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.worldLoot.push({
      id: item.id,
      item,
      x,
      y,
      z,
      mesh,
      collected: false,
    });
  }

  private spawnBots(count: number) {
    const botWeapons = [WEAPONS.vx47, WEAPONS.viper9, WEAPONS.sg12, WEAPONS.m90];
    for (let i = 0; i < count; i++) {
      const char = CHARACTERS[i % CHARACTERS.length];
      const w = botWeapons[i % botWeapons.length];
      const rig = createCharacterRig(char, w.category);

      let bx = 0;
      let bz = 0;
      let by = 0;
      let parachuting = false;

      if (this.mode === 'training') {
        bx = i === 0 ? -42 : 42;
        bz = -35;
        by = 0;
      } else if (this.mode === 'solo') {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 60 + Math.random() * 145;
        bx = Math.cos(angle) * dist;
        bz = Math.sin(angle) * dist;
        by = 55 + Math.random() * 25;
        parachuting = true;
      } else {
        const angle = (i / count) * Math.PI * 2;
        const dist = 55 + Math.random() * 125;
        bx = Math.cos(angle) * dist;
        bz = Math.sin(angle) * dist;
        by = groundHeightAt(bx, bz);
      }

      rig.root.position.set(bx, by, bz);
      this.scene.add(rig.root);

      this.bots.push({
        id: `bot_${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        character: char,
        rig,
        x: bx,
        y: by,
        z: bz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        hp: 150,
        maxHp: 150,
        armour: this.mode === 'training' ? 50 : Math.random() < 0.45 ? 40 : 0,
        alive: true,
        deathTime: 0,
        weapon: w,
        ammoInMag: w.magSize,
        reloadTimer: 0,
        fireCooldown: Math.random() * 0.6,
        recoilTimer: 0,
        crouching: false,
        parachuting,
        skydiving: false,
        state: 'loot',
        stateTimer: 1 + Math.random() * 3,
        targetPos: { x: bx, z: bz },
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        targetEnemyId: null,
        healCharges: 2,
      });
    }
  }

  private equipWeaponSlot(slot: number, spec: WeaponSpec) {
    this.slots[slot] = {
      spec,
      ammoInMag: spec.magSize,
      hasOptic: false,
      hasExtMag: false,
      hasCompensator: false,
    };
    if (slot === this.activeSlot) {
      setRigWeapon(this.playerRig, spec.category, this.character.hexAccent);
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'Escape') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.onTogglePause();
      return;
    }
    if (this.paused || this.phase === 'ended') return;

    if (e.code === 'Tab') {
      e.preventDefault();
      if (document.pointerLockElement) document.exitPointerLock();
      this.onToggleInventory();
    } else if (e.code === 'KeyM') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.onToggleMap();
    } else if (e.code === 'KeyT' || e.code === 'KeyB') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.onToggleEmoteWheel();
    } else if (e.code === 'KeyZ') {
      this.toggleGlooPreview();
    } else if (e.code === 'KeyG') {
      this.deployGlooWall();
    } else if (e.code === 'KeyF' || e.code === 'Digit6') {
      this.throwGrenade();
    } else if (e.code === 'KeyV') {
      this.toggleShoulderSide();
    } else if (e.code === 'KeyQ') {
      this.swapPrimaryGuns();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyC') {
      this.isCrouching = !this.isCrouching;
    } else if (e.code === 'KeyE') {
      this.interactNearby();
    } else if (e.code === 'Digit1') {
      this.switchWeaponSlot(0);
    } else if (e.code === 'Digit2') {
      this.switchWeaponSlot(1);
    } else if (e.code === 'Digit3') {
      this.switchWeaponSlot(2);
    } else if (e.code === 'KeyH' || e.code === 'Digit4') {
      this.useMedkit();
    } else if (e.code === 'Digit5') {
      this.useBandage();
    } else if (e.code === 'Digit7') {
      this.useRepairKit();
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.paused || this.phase === 'ended') return;
    const sens = 0.0022 * this.settings.sensitivity;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + e.movementY * sens,
        -0.55,
        0.95
      );
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sens * 1.4;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + dy * sens * 1.4,
        -0.55,
        0.95
      );
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    soundEngine.unlock();
    if (this.paused || this.phase === 'ended') return;
    if (e.target !== this.renderer.domElement) return;

    if (
      !this.settings.mobileControls &&
      document.pointerLockElement !== this.renderer.domElement
    ) {
      this.renderer.domElement.requestPointerLock?.();
    }

    if (e.button === 0) {
      if (this.glooPreviewActive && this.phase === 'combat') {
        this.deployGlooWall();
        return;
      }
      this.mouseDownLeft = true;
      this.draggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (this.phase === 'combat') {
        const w = this.slots[this.activeSlot];
        if (w && !w.spec.auto) this.tryPlayerShoot();
      }
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.isAds = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.draggingLook = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
      this.isAds = false;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.paused || this.phase !== 'combat') return;
    if (e.shiftKey || e.ctrlKey) {
      this.adjustCameraZoom(e.deltaY > 0 ? 0.1 : -0.1);
      return;
    }
    const dir = e.deltaY > 0 ? 1 : -1;
    this.cycleWeapon(dir);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked =
      document.pointerLockElement === this.renderer.domElement;
  };

  private onResize = () => {
    if (!this.container || this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('resize', this.onResize);
  }

  // Public HUD / Controls API
  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.touchFiring = false;
    }
  }

  public updateSettings(newSettings: GameSettings) {
    const needAtmo =
      newSettings.timeOfDay !== this.settings.timeOfDay ||
      newSettings.weather !== this.settings.weather ||
      newSettings.graphics !== this.settings.graphics;
    this.settings = { ...newSettings };
    soundEngine.syncAmbientVolume();
    if (needAtmo) {
      this.applyAtmosphere();
    }
  }

  public setTouchMove(x: number, y: number) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  public addTouchAim(dx: number, dy: number) {
    const sens = 0.0045 * this.settings.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * sens, -0.55, 0.95);
  }

  public setTouchFire(firing: boolean) {
    soundEngine.unlock();
    if (firing && this.glooPreviewActive && this.phase === 'combat') {
      this.deployGlooWall();
      return;
    }
    this.touchFiring = firing;
    if (firing && this.phase === 'combat') {
      const w = this.slots[this.activeSlot];
      if (w && !w.spec.auto) this.tryPlayerShoot();
    }
  }

  public toggleAds() {
    this.isAds = !this.isAds;
  }

  public triggerCrouch() {
    this.isCrouching = !this.isCrouching;
  }

  public toggleSprintLock() {
    this.sprintLocked = !this.sprintLocked;
  }

  public adjustCameraZoom(delta: number) {
    this.cameraZoom = THREE.MathUtils.clamp(this.cameraZoom + delta, 0.72, 1.45);
  }

  public toggleShoulderSide() {
    this.shoulderSide = this.shoulderSide === 1 ? -1 : 1;
    soundEngine.playUiClick();
  }

  public toggleGlooPreview() {
    if (this.phase !== 'combat') return;
    if (this.mode !== 'training' && this.glooWalls <= 0) {
      this.glooPreviewActive = false;
      return;
    }
    this.glooPreviewActive = !this.glooPreviewActive;
    soundEngine.playUiClick();
  }

  public triggerJump() {
    soundEngine.unlock();
    soundEngine.startAmbient();
    if (this.phase === 'aircraft') {
      this.jumpFromAircraft();
      return;
    }
    if (
      this.phase === 'skydiving' &&
      this.py - groundHeightAt(this.px, this.pz) < 60
    ) {
      this.phase = 'parachute';
      soundEngine.playParachuteOpen();
      return;
    }
    if (this.phase === 'combat' && this.grounded) {
      this.pvy = 8.4;
      this.grounded = false;
      this.isCrouching = false;
    }
  }

  public jumpFromAircraft() {
    if (this.phase !== 'aircraft') return;
    soundEngine.startAmbient();
    this.phase = 'skydiving';
    this.playerRig.root.visible = true;
    this.pvy = -16;
    soundEngine.playParachuteOpen();
  }

  public switchWeaponSlot(slot: number) {
    if (slot < 0 || slot > 2) return;
    if (!this.slots[slot]) return;
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.reloading = false;
    this.reloadTimer = 0;
    const w = this.slots[slot];
    if (w) {
      setRigWeapon(this.playerRig, w.spec.category, this.character.hexAccent);
    }
    soundEngine.playUiClick();
  }

  public cycleWeapon(dir = 1) {
    for (let step = 1; step <= 3; step++) {
      const next = (this.activeSlot + dir * step + 3) % 3;
      if (this.slots[next]) {
        this.switchWeaponSlot(next);
        return;
      }
    }
  }

  public swapPrimaryGuns() {
    if (this.slots[0] && this.slots[1]) {
      this.switchWeaponSlot(this.activeSlot === 0 ? 1 : 0);
    } else {
      this.cycleWeapon(1);
    }
  }

  public deployGlooWall() {
    soundEngine.unlock();
    if (this.phase !== 'combat') return;
    if (this.mode !== 'training' && this.glooWalls <= 0) {
      this.glooPreviewActive = false;
      return;
    }
    if (this.mode !== 'training') {
      this.glooWalls -= 1;
    }
    this.glooPreviewActive = false;
    if (this.glooPreviewMesh) this.glooPreviewMesh.visible = false;

    const dist = 3.2;
    const gx = this.px - Math.sin(this.yaw) * dist;
    const gz = this.pz - Math.cos(this.yaw) * dist;
    const gy = getFloorHeightAt(gx, this.py, gz, this.world, this.mode === 'training');

    const { group, hitMesh } = createGlooWallMesh();
    group.position.set(gx, gy, gz);
    group.rotation.y = this.yaw;
    this.scene.add(group);

    const halfSpan =
      Math.abs(Math.cos(this.yaw)) * 2.0 + Math.abs(Math.sin(this.yaw)) * 0.45;
    const halfDepth =
      Math.abs(Math.sin(this.yaw)) * 2.0 + Math.abs(Math.cos(this.yaw)) * 0.45;
    const collider: ColliderBox = {
      minX: gx - halfSpan,
      maxX: gx + halfSpan,
      minY: gy,
      maxY: gy + 2.4,
      minZ: gz - halfDepth,
      maxZ: gz + halfDepth,
      isCover: true,
    };
    this.world.colliders.push(collider);
    this.world.raycastMeshes.push(hitMesh);

    this.glooWallEntities.push({
      id: `gloo_${Date.now()}_${Math.random()}`,
      group,
      hitMesh,
      collider,
      hp: 260,
    });
    soundEngine.playGlooWall();
  }

  public throwGrenade() {
    soundEngine.unlock();
    if (this.phase !== 'combat') return;
    if (this.mode !== 'training' && this.grenades <= 0) return;
    if (this.mode !== 'training') this.grenades -= 1;

    const mesh = createGrenadeMesh();
    const ox = this.px - Math.sin(this.yaw) * 0.6;
    const oy = this.py + (this.isCrouching ? 1.1 : 1.55);
    const oz = this.pz - Math.cos(this.yaw) * 0.6;
    mesh.position.set(ox, oy, oz);
    this.scene.add(mesh);

    const throwPitch = Math.max(-0.25, -this.pitch + 0.34);
    const speed = 19.5;
    const vx = -Math.sin(this.yaw) * Math.cos(throwPitch) * speed;
    const vy = Math.sin(throwPitch) * speed + 2.5;
    const vz = -Math.cos(this.yaw) * Math.cos(throwPitch) * speed;

    this.activeGrenades.push({
      mesh,
      x: ox,
      y: oy,
      z: oz,
      vx,
      vy,
      vz,
      fuse: 2.0,
      throwerId: 'player',
    });
    soundEngine.playUiClick();
  }

  public triggerEmote(emoteId: EmoteId) {
    const def = EMOTES.find((e) => e.id === emoteId);
    if (!def) return;
    this.activeEmote = def;
    this.activeEmoteTimer = 2.6;
    soundEngine.playEmote();
    this.pushKillFeed('YOU', def.quickChat, def.label, true);
  }

  public triggerReload() {
    const w = this.slots[this.activeSlot];
    if (!w || this.reloading || this.phase !== 'combat') return;
    const maxMag = w.hasExtMag
      ? Math.ceil(w.spec.magSize * 1.35)
      : w.spec.magSize;
    if (w.ammoInMag >= maxMag) return;
    if (this.ammoReserve[w.spec.ammoType] <= 0 && this.mode !== 'training') return;

    this.reloading = true;
    this.reloadDuration = w.spec.reloadTime * (1 - this.character.reloadBonus);
    this.reloadTimer = this.reloadDuration;
    soundEngine.playReload();
  }

  public useMedkit() {
    if (
      this.medkits <= 0 ||
      this.health >= this.maxHealth ||
      this.phase !== 'combat'
    )
      return;
    this.medkits -= 1;
    this.health = Math.min(this.maxHealth, this.health + 75);
    soundEngine.playHeal();
  }

  public useBandage() {
    if (
      this.bandages <= 0 ||
      this.health >= this.maxHealth ||
      this.phase !== 'combat'
    )
      return;
    this.bandages -= 1;
    this.health = Math.min(this.maxHealth, this.health + 30);
    soundEngine.playHeal();
  }

  public useRepairKit() {
    if (
      this.repairKits <= 0 ||
      this.armour >= this.maxArmour ||
      this.phase !== 'combat'
    )
      return;
    this.repairKits -= 1;
    this.armour = Math.min(this.maxArmour, this.armour + 65);
    this.armorLevel = Math.max(1, this.armorLevel);
    this.playerRig.armorVest.visible = true;
    soundEngine.playRepair();
  }

  private getNearestDoor(): InteractiveDoor | null {
    let best: InteractiveDoor | null = null;
    let bestD = 2.9;
    for (const d of this.world.doors) {
      if (Math.abs(d.y - this.py) > 2.4) continue;
      const dist = Math.hypot(d.x - this.px, d.z - this.pz);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  public toggleNearestDoor(): boolean {
    const door = this.getNearestDoor();
    if (!door) return false;
    this.setDoorState(door, !door.isOpen);
    return true;
  }

  private setDoorState(door: InteractiveDoor, open: boolean) {
    if (door.isOpen === open) return;
    door.isOpen = open;
    door.targetAngle = open ? door.openYRot : door.closedYRot;
    door.collider.disabled = open;
    soundEngine.playDoorToggle(open);
  }

  public interactNearby() {
    // Check Supply Drop first if nearby
    for (const sd of this.supplyDrops) {
      if (sd.landed && !sd.looted && Math.hypot(sd.x - this.px, sd.z - this.pz) < 3.2) {
        this.collectSupplyDrop(sd);
        return;
      }
    }
    // Check loot distance vs door distance
    let bestLoot: WorldLoot | null = null;
    let bestLootD = 3.2;
    for (const wl of this.worldLoot) {
      if (wl.collected || Math.abs(wl.y - this.py) > 2.2) continue;
      const d = Math.hypot(wl.x - this.px, wl.z - this.pz);
      if (d < bestLootD) {
        bestLootD = d;
        bestLoot = wl;
      }
    }
    const door = this.getNearestDoor();
    if (door && (!bestLoot || Math.hypot(door.x - this.px, door.z - this.pz) <= bestLootD + 0.3)) {
      this.setDoorState(door, !door.isOpen);
      return;
    }
    if (bestLoot) {
      this.pickupLootItem(bestLoot);
    }
  }

  public collectNearestLoot() {
    let best: WorldLoot | null = null;
    let bestD = 3.2;
    for (const wl of this.worldLoot) {
      if (wl.collected || Math.abs(wl.y - this.py) > 2.2) continue;
      const d = Math.hypot(wl.x - this.px, wl.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = wl;
      }
    }
    if (best) this.pickupLootItem(best);
  }

  private collectSupplyDrop(sd: SupplyDropEntity) {
    sd.looted = true;
    sd.beacon.visible = false;
    soundEngine.playPickup();
    this.lootCollected += 4;
    this.medkits += 2;
    this.repairKits += 1;
    this.glooWalls += 2;
    this.grenades += 2;
    this.armorLevel = 3;
    this.armour = 100;
    this.maxArmour = 100;
    this.playerRig.armorVest.visible = true;
    const w = Math.random() < 0.5 ? WEAPONS.m90 : WEAPONS.vx47;
    const slot = !this.slots[0] ? 0 : !this.slots[1] ? 1 : this.activeSlot === 2 ? 0 : this.activeSlot;
    this.equipWeaponSlot(slot, w);
    this.switchWeaponSlot(slot);
    this.ammoReserve[w.ammoType] += w.magSize * 2;
    this.pushKillFeed('YOU', 'Supply Airdrop', w.name, true);
  }

  private pickupLootItem(wl: WorldLoot) {
    const item = wl.item;
    if (this.mode !== 'training') {
      wl.collected = true;
      wl.mesh.visible = false;
    }
    this.lootCollected += 1;
    soundEngine.playPickup();

    if (item.kind === 'weapon' && item.weaponId) {
      const spec = WEAPONS[item.weaponId];
      if (!spec) return;
      const targetSlot =
        spec.category === 'pistol'
          ? 2
          : !this.slots[0]
            ? 0
            : !this.slots[1]
              ? 1
              : this.activeSlot === 2
                ? 0
                : this.activeSlot;
      this.equipWeaponSlot(targetSlot, spec);
      this.switchWeaponSlot(targetSlot);
      this.ammoReserve[spec.ammoType] += spec.magSize;
    } else if (item.kind === 'ammo' && item.ammoType) {
      this.ammoReserve[item.ammoType] += item.amount;
    } else if (item.kind === 'medkit') {
      this.medkits += 1;
    } else if (item.kind === 'bandage') {
      this.bandages += 1;
    } else if (item.kind === 'repairkit') {
      this.repairKits += 1;
    } else if (item.kind === 'gloowall') {
      this.glooWalls += item.amount;
    } else if (item.kind === 'grenade') {
      this.grenades += item.amount;
    } else if (item.kind === 'armor') {
      const lv = item.level ?? 1;
      if (lv >= this.armorLevel || this.armour < item.amount) {
        this.armorLevel = lv;
        this.armour = item.amount;
        this.maxArmour = 100;
        this.playerRig.armorVest.visible = true;
      }
    } else if (item.kind === 'backpack') {
      this.backpackLevel = Math.max(this.backpackLevel, item.level ?? 1);
    } else if (item.kind === 'attachment' && item.attachmentType) {
      const w = this.slots[this.activeSlot] ?? this.slots[0] ?? this.slots[1];
      if (w) {
        if (item.attachmentType === 'optic') w.hasOptic = true;
        if (item.attachmentType === 'extmag') w.hasExtMag = true;
        if (item.attachmentType === 'compensator') w.hasCompensator = true;
      }
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (!this.paused && this.phase !== 'ended') {
        this.update(dt);
      }
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(this.renderer, tick, (id) => this.timerIds.push(id));
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private update(dt: number) {
    this.elapsed += dt;
    if (this.phase !== 'ended') {
      this.survivalTime += dt;
    }

    if (this.world.radarDish) {
      this.world.radarDish.rotation.y += dt * 0.8;
    }
    if (this.world.waterMesh) {
      this.textures.water.offset.x += dt * 0.025;
      this.textures.water.offset.y += dt * 0.015;
    }
    if (this.world.clouds) {
      this.world.clouds.children.forEach((c, idx) => {
        c.position.x += dt * (1.2 + (idx % 3) * 0.4);
        if (c.position.x > 260) c.position.x = -260;
      });
    }
    if (this.rainPoints) {
      const pos = this.rainPoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let ry = pos.getY(i) - dt * 28;
        if (ry < 0) ry = 30;
        pos.setY(i, ry);
      }
      pos.needsUpdate = true;
      this.rainPoints.position.set(this.px, this.py, this.pz);
    }

    this.updateDoors(dt);
    this.updateIndoorLighting();
    this.updatePlayer(dt);
    this.updateGlooPreview();
    this.updateGrenades(dt);
    this.updateSupplyDrops(dt);
    this.updateCamera(dt);
    this.updateLootVisuals(dt);
    this.updateBots(dt);
    this.updateSafeZone(dt);
    this.updatePools(dt);
    this.updateTrainingTargets(dt);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.pushHud();
    }
  }

  private updateDoors(dt: number) {
    for (const d of this.world.doors) {
      if (Math.abs(d.currentAngle - d.targetAngle) > 0.005) {
        d.currentAngle = THREE.MathUtils.damp(
          d.currentAngle,
          d.targetAngle,
          10,
          dt
        );
        d.pivot.rotation.y = d.currentAngle;
      }
    }
  }

  private updateIndoorLighting() {
    if (this.indoorLights.length === 0 || this.world.interiorLightPositions.length === 0)
      return;
    const sorted = [...this.world.interiorLightPositions].sort(
      (a, b) =>
        (a.x - this.px) * (a.x - this.px) +
        (a.z - this.pz) * (a.z - this.pz) -
        ((b.x - this.px) * (b.x - this.px) + (b.z - this.pz) * (b.z - this.pz))
    );
    for (let i = 0; i < this.indoorLights.length; i++) {
      const pos = sorted[i];
      if (pos && Math.hypot(pos.x - this.px, pos.z - this.pz) < 36) {
        this.indoorLights[i].position.copy(pos);
        this.indoorLights[i].intensity = 1.65;
      } else {
        this.indoorLights[i].intensity = 0;
      }
    }
  }

  private updateGlooPreview() {
    if (!this.glooPreviewMesh) return;
    if (!this.glooPreviewActive || this.phase !== 'combat') {
      this.glooPreviewMesh.visible = false;
      return;
    }
    const dist = 3.2;
    const gx = this.px - Math.sin(this.yaw) * dist;
    const gz = this.pz - Math.cos(this.yaw) * dist;
    const gy = getFloorHeightAt(gx, this.py, gz, this.world, this.mode === 'training');
    this.glooPreviewMesh.position.set(gx, gy, gz);
    this.glooPreviewMesh.rotation.y = this.yaw;
    this.glooPreviewMesh.visible = true;
  }

  private updateGrenades(dt: number) {
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.fuse -= dt;
      g.vy -= 22 * dt;
      const nx = g.x + g.vx * dt;
      const ny = g.y + g.vy * dt;
      const nz = g.z + g.vz * dt;

      const floorY = getFloorHeightAt(nx, g.y, nz, this.world, this.mode === 'training');
      if (ny <= floorY + 0.16) {
        g.y = floorY + 0.16;
        g.vy = -g.vy * 0.42;
        g.vx *= 0.65;
        g.vz *= 0.65;
      } else {
        g.y = ny;
      }
      g.x = nx;
      g.z = nz;
      g.mesh.position.set(g.x, g.y, g.z);
      g.mesh.rotation.x += dt * 8;

      if (g.fuse <= 0) {
        this.detonateGrenade(g);
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(g: GrenadeEntity) {
    const distToPlayer = Math.hypot(g.x - this.px, g.z - this.pz);
    soundEngine.playExplosion(Math.max(0.2, 1 - distToPlayer / 75));
    this.spawnSparks(new THREE.Vector3(g.x, g.y + 0.4, g.z), 16);

    // Damage bots in 7.5m blast radius
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const d = Math.hypot(bot.x - g.x, bot.z - g.z);
      if (d < 7.5) {
        const dmg = Math.round(95 * (1 - d / 8.5));
        this.applyDamageToBot(bot, dmg, g.throwerId, 'Frag Grenade', false);
      }
    }
    // Damage Gloo Walls in blast radius
    for (let i = this.glooWallEntities.length - 1; i >= 0; i--) {
      const gw = this.glooWallEntities[i];
      const cx = (gw.collider.minX + gw.collider.maxX) / 2;
      const cz = (gw.collider.minZ + gw.collider.maxZ) / 2;
      if (Math.hypot(cx - g.x, cz - g.z) < 5.5) {
        this.destroyGlooWall(i);
      }
    }
    // Self/player splash damage
    if (this.phase === 'combat' && distToPlayer < 6.5 && this.mode !== 'training') {
      const dmg = Math.round(52 * (1 - distToPlayer / 7.5));
      this.applyDamageToPlayer(dmg, g.throwerId, 'Frag Grenade', g.x, g.z);
    }
  }

  private updateSupplyDrops(dt: number) {
    if (this.mode === 'training') return;

    if (this.airdropsSpawned < 3 && this.phase === 'combat') {
      this.nextAirdropTimer -= dt;
      if (this.nextAirdropTimer <= 0) {
        this.nextAirdropTimer = 46;
        this.airdropsSpawned += 1;
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * Math.max(15, this.zoneRadius * 0.55);
        const ax = this.zoneCenter.x + Math.cos(ang) * rad;
        const az = this.zoneCenter.z + Math.sin(ang) * rad;
        const targetY = groundHeightAt(ax, az, false);
        const { group, chute, beacon } = createSupplyDropCrate();
        group.position.set(ax, 78, az);
        this.scene.add(group);
        this.supplyDrops.push({
          id: `airdrop_${this.airdropsSpawned}`,
          group,
          chute,
          beacon,
          x: ax,
          y: 78,
          z: az,
          targetY,
          landed: false,
          looted: false,
        });
        soundEngine.playAirdropChime();
        this.pushKillFeed('COMMAND', 'Supply Crate', 'Inbound Airdrop', true);
      }
    }

    for (const sd of this.supplyDrops) {
      if (!sd.landed) {
        sd.y -= 9.5 * dt;
        if (sd.y <= sd.targetY) {
          sd.y = sd.targetY;
          sd.landed = true;
          sd.chute.visible = false;
        }
        sd.group.position.y = sd.y;
      } else if (!sd.looted) {
        sd.beacon.rotation.y += dt * 1.4;
        if (
          this.phase === 'combat' &&
          Math.hypot(sd.x - this.px, sd.z - this.pz) < 2.6
        ) {
          this.collectSupplyDrop(sd);
        }
      }
    }
  }

  private updatePlayer(dt: number) {
    if (this.hitMarkerTime > 0) this.hitMarkerTime = Math.max(0, this.hitMarkerTime - dt);
    if (this.headshotMarkerTime > 0)
      this.headshotMarkerTime = Math.max(0, this.headshotMarkerTime - dt);
    if (this.damageIndicatorTime > 0)
      this.damageIndicatorTime = Math.max(0, this.damageIndicatorTime - dt);
    if (this.botDamageCooldown > 0)
      this.botDamageCooldown = Math.max(0, this.botDamageCooldown - dt);
    if (this.landingTimer > 0)
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.recoilTimer > 0) this.recoilTimer = Math.max(0, this.recoilTimer - dt);

    if (this.recoilTimer < 0.04) {
      this.playerRig.muzzleFlash.visible = false;
    }

    if (this.phase === 'aircraft' && this.planeGroup) {
      this.planeProgress += dt / 20;
      this.planeGroup.position.lerpVectors(
        this.planeStart,
        this.planeEnd,
        Math.min(1, this.planeProgress)
      );
      this.planeProps.forEach((p) => {
        p.rotation.z += dt * 28;
      });
      this.px = this.planeGroup.position.x;
      this.py = this.planeGroup.position.y;
      this.pz = this.planeGroup.position.z;

      if (this.planeProgress >= 0.88) {
        this.jumpFromAircraft();
      }
      return;
    }

    if (this.planeGroup && this.planeProgress < 1.3) {
      this.planeProgress += dt / 20;
      this.planeGroup.position.lerpVectors(
        this.planeStart,
        this.planeEnd,
        this.planeProgress
      );
      this.planeProps.forEach((p) => {
        p.rotation.z += dt * 28;
      });
    }

    const moveFwd =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
      this.touchMove.y;
    const moveSide =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) +
      this.touchMove.x;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let dirX = fwdX * moveFwd + rightX * moveSide;
    let dirZ = fwdZ * moveFwd + rightZ * moveSide;
    const mag = Math.hypot(dirX, dirZ);
    if (mag > 0.001) {
      dirX /= mag;
      dirZ /= mag;
    }

    if (this.phase === 'skydiving' || this.phase === 'parachute') {
      const horizSpeed = this.phase === 'skydiving' ? 16 : 12;
      this.px += dirX * horizSpeed * dt;
      this.pz += dirZ * horizSpeed * dt;
      const fallSpeed = this.phase === 'skydiving' ? -22 : -8.5;
      this.py += fallSpeed * dt;

      const groundY = groundHeightAt(this.px, this.pz, false);
      if (this.phase === 'skydiving' && this.py - groundY < 26) {
        this.phase = 'parachute';
        soundEngine.playParachuteOpen();
      }
      if (this.py <= groundY) {
        this.py = groundY;
        this.pvy = 0;
        this.grounded = true;
        this.landingTimer = 0.24;
        this.phase = 'combat';
      }

      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.yaw + Math.PI;
      animateCharacterRig(this.playerRig, {
        speed: mag,
        crouching: false,
        grounded: false,
        parachuting: this.phase === 'parachute',
        skydiving: this.phase === 'skydiving',
        recoilTimer: 0,
        reloadTimer: 0,
        aiming: false,
        time: this.elapsed,
      });
      return;
    }

    // Combat Ground & Indoor Movement
    const wantsSprint =
      Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) ||
      this.sprintLocked;
    this.isSprinting =
      wantsSprint && moveFwd > 0.2 && !this.isAds && !this.isCrouching;

    let speed = 6.9 * (1 + this.character.speedBonus);
    if (this.isSprinting) speed *= 1.38;
    if (this.isCrouching) speed *= 0.6;
    if (this.isAds) speed *= 0.74;

    const rz = riverCenterZ(this.px);
    if (
      this.mode !== 'training' &&
      Math.abs(this.pz - rz) < 11 &&
      this.py < 0.2
    ) {
      speed *= 0.68;
    }

    this.pvx = dirX * speed * Math.min(1, mag);
    this.pvz = dirZ * speed * Math.min(1, mag);

    this.px += this.pvx * dt;
    this.pz += this.pvz * dt;

    // Gravity + Building Floor/Stairs/Balcony/Bridge support
    this.pvy -= 22 * dt;
    this.py += this.pvy * dt;

    const floorY = getFloorHeightAt(
      this.px,
      this.py,
      this.pz,
      this.world,
      this.mode === 'training'
    );

    this.wasGrounded = this.grounded;
    if (this.py <= floorY) {
      if (!this.wasGrounded && this.pvy < -4.5) {
        this.landingTimer = 0.22;
      }
      this.py = floorY;
      this.pvy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Horizontal collision against building walls, doors, furniture, rocks, trees
    const resolved = resolveHorizontalCollision(
      this.px,
      this.py,
      this.pz,
      0.42,
      this.world.colliders
    );
    this.px = resolved.x;
    this.pz = resolved.z;

    if (this.grounded && mag > 0.2) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        soundEngine.playFootstep();
        this.footstepTimer = this.isSprinting ? 0.28 : 0.4;
      }
    }

    // Auto-loot consumables, ammo & gear upgrades
    if (this.settings.autoLoot) {
      for (const wl of this.worldLoot) {
        if (wl.collected || Math.abs(wl.y - this.py) > 1.8) continue;
        if (Math.hypot(wl.x - this.px, wl.z - this.pz) < 1.85) {
          if (
            wl.item.kind === 'ammo' ||
            wl.item.kind === 'medkit' ||
            wl.item.kind === 'bandage' ||
            wl.item.kind === 'repairkit' ||
            wl.item.kind === 'gloowall' ||
            wl.item.kind === 'grenade' ||
            (wl.item.kind === 'armor' && (wl.item.level ?? 1) > this.armorLevel) ||
            (wl.item.kind === 'backpack' &&
              (wl.item.level ?? 1) > this.backpackLevel)
          ) {
            this.pickupLootItem(wl);
          }
        }
      }
    }

    if (this.activeEmoteTimer > 0) {
      this.activeEmoteTimer -= dt;
      if (this.activeEmoteTimer <= 0) {
        this.activeEmote = null;
        this.activeEmoteTimer = 0;
      }
    }

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.finishReload();
      }
    }

    if (this.mouseDownLeft || this.touchFiring) {
      const w = this.slots[this.activeSlot];
      if (w && w.spec.auto) {
        this.tryPlayerShoot();
      }
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.yaw + Math.PI;
    animateCharacterRig(this.playerRig, {
      speed: mag > 0.1 ? (this.isSprinting ? 1.5 : 1.0) : 0,
      crouching: this.isCrouching,
      grounded: this.grounded,
      parachuting: false,
      skydiving: false,
      recoilTimer: this.recoilTimer,
      reloadTimer: this.reloading ? 1 : 0,
      landingTimer: this.landingTimer,
      aiming: this.isAds || this.mouseDownLeft || this.touchFiring,
      aimPitch: this.pitch - 0.14,
      time: this.elapsed,
      emoteId: this.activeEmote?.id ?? null,
      emoteTime: 2.6 - this.activeEmoteTimer,
    });
  }

  private finishReload() {
    this.reloading = false;
    this.reloadTimer = 0;
    const w = this.slots[this.activeSlot];
    if (!w) return;
    const maxMag = w.hasExtMag
      ? Math.ceil(w.spec.magSize * 1.35)
      : w.spec.magSize;
    const needed = maxMag - w.ammoInMag;
    if (this.mode === 'training') {
      w.ammoInMag = maxMag;
      return;
    }
    const available = this.ammoReserve[w.spec.ammoType];
    const load = Math.min(needed, available);
    w.ammoInMag += load;
    this.ammoReserve[w.spec.ammoType] -= load;
  }

  private tryPlayerShoot() {
    if (this.reloading || this.fireCooldown > 0 || this.phase !== 'combat')
      return;
    const w = this.slots[this.activeSlot];
    if (!w) return;
    if (w.ammoInMag <= 0) {
      this.triggerReload();
      return;
    }

    w.ammoInMag -= 1;
    this.fireCooldown = 1 / w.spec.fireRate;
    this.recoilTimer = 0.12;
    this.playerRig.muzzleFlash.visible = true;
    soundEngine.playGunshot(w.spec.category, 1);

    const recoilFactor = w.hasCompensator ? 0.65 : 1.0;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - w.spec.recoil * recoilFactor,
      -0.55,
      0.95
    );

    const spread =
      (this.isAds ? w.spec.adsSpread : w.spec.spread) *
      (this.isCrouching ? 0.72 : 1) *
      recoilFactor;

    const muzzleOrigin = _v1.set(
      this.px + Math.cos(this.yaw) * 0.35 * this.shoulderSide,
      this.py + (this.isCrouching ? 1.0 : 1.45),
      this.pz - Math.sin(this.yaw) * 0.35 * this.shoulderSide
    );

    this.camera.getWorldPosition(_v2);
    this.camera.getWorldDirection(_v3);

    for (let p = 0; p < w.spec.pellets; p++) {
      const dir = _v3.clone();
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();

      this.fireBulletRay(
        _v2.clone(),
        dir,
        muzzleOrigin.clone(),
        w.spec,
        'player'
      );
    }

    if (w.ammoInMag === 0) {
      this.triggerReload();
    }
  }

  private destroyGlooWall(glooIdx: number) {
    const gw = this.glooWallEntities[glooIdx];
    if (!gw) return;
    this.scene.remove(gw.group);
    const rmIdx = this.world.raycastMeshes.indexOf(gw.hitMesh);
    if (rmIdx >= 0) this.world.raycastMeshes.splice(rmIdx, 1);
    const colIdx = this.world.colliders.indexOf(gw.collider);
    if (colIdx >= 0) this.world.colliders.splice(colIdx, 1);
    this.glooWallEntities.splice(glooIdx, 1);
    soundEngine.playGlooBreak();
  }

  private fireBulletRay(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    visualStart: THREE.Vector3,
    weapon: WeaponSpec,
    shooterId: string
  ) {
    let bestDist = weapon.range;
    const hitPoint = rayOrigin.clone().addScaledVector(rayDir, weapon.range);

    // Check world obstacles, walls, doors & Gloo Walls
    _ray.set(rayOrigin, rayDir);
    _ray.far = weapon.range;
    const worldHits = _ray.intersectObjects(this.world.raycastMeshes, false);
    for (const wh of worldHits) {
      // Skip open door hitMesh so bullets pass cleanly through open doorways!
      const isOpenDoor = this.world.doors.some(
        (d) => d.isOpen && d.hitMesh === wh.object
      );
      if (isOpenDoor) continue;

      if (wh.distance < bestDist) {
        bestDist = wh.distance;
        hitPoint.copy(wh.point);
        const glooIdx = this.glooWallEntities.findIndex(
          (g) => g.hitMesh === wh.object
        );
        if (glooIdx >= 0) {
          const gw = this.glooWallEntities[glooIdx];
          gw.hp -= weapon.damage;
          if (gw.hp <= 0) {
            this.destroyGlooWall(glooIdx);
          }
        }
      }
      break;
    }

    // Training Targets
    if (shooterId === 'player' && this.world.trainingTargets.length > 0) {
      for (const tgt of this.world.trainingTargets) {
        if (tgt.downTimer > 0) continue;
        const hits = _ray.intersectObject(tgt.hitMesh, false);
        if (hits.length > 0 && hits[0].distance < bestDist) {
          bestDist = hits[0].distance;
          hitPoint.copy(hits[0].point);
          tgt.hp -= weapon.damage;
          this.hitMarkerTime = 0.22;
          this.trainingHits += 1;
          soundEngine.playHitmarker(tgt.hp <= 0);
          if (tgt.hp <= 0) {
            tgt.downTimer = 2.5;
            tgt.group.rotation.x = -Math.PI / 2;
          }
        }
      }
    }

    // Bots hitbox check (with headshot detection)
    let hitBot: BotEntity | null = null;
    let isBotHeadshot = false;
    for (const bot of this.bots) {
      if (!bot.alive || bot.id === shooterId) continue;
      const bx = bot.x;
      const by = bot.y + (bot.crouching ? 0.72 : 1.05);
      const bz = bot.z;
      const ocX = bx - rayOrigin.x;
      const ocY = by - rayOrigin.y;
      const ocZ = bz - rayOrigin.z;
      const proj = ocX * rayDir.x + ocY * rayDir.y + ocZ * rayDir.z;
      if (proj < 1.0 || proj > bestDist) continue;
      const closestX = rayOrigin.x + rayDir.x * proj;
      const closestY = rayOrigin.y + rayDir.y * proj;
      const closestZ = rayOrigin.z + rayDir.z * proj;
      const dx = closestX - bx;
      const dy = (closestY - by) * 0.62;
      const dz = closestZ - bz;
      if (dx * dx + dy * dy + dz * dz < 0.62 * 0.62) {
        bestDist = proj;
        hitPoint.set(closestX, closestY, closestZ);
        hitBot = bot;
        isBotHeadshot = closestY >= bot.y + (bot.crouching ? 1.08 : 1.46);
      }
    }

    // Player hitbox check (from bots)
    let hitPlayer = false;
    let isPlayerHeadshot = false;
    if (shooterId !== 'player' && this.phase === 'combat') {
      const pyCenter = this.py + (this.isCrouching ? 0.7 : 1.05);
      const ocX = this.px - rayOrigin.x;
      const ocY = pyCenter - rayOrigin.y;
      const ocZ = this.pz - rayOrigin.z;
      const proj = ocX * rayDir.x + ocY * rayDir.y + ocZ * rayDir.z;
      if (proj > 0.5 && proj < bestDist) {
        const cx = rayOrigin.x + rayDir.x * proj;
        const cy = rayOrigin.y + rayDir.y * proj;
        const cz = rayOrigin.z + rayDir.z * proj;
        const dx = cx - this.px;
        const dy = (cy - pyCenter) * 0.65;
        const dz = cz - this.pz;
        if (dx * dx + dy * dy + dz * dz < 0.52 * 0.52) {
          bestDist = proj;
          hitPoint.set(cx, cy, cz);
          hitBot = null;
          hitPlayer = true;
          isPlayerHeadshot = cy >= this.py + (this.isCrouching ? 1.06 : 1.48);
        }
      }
    }

    this.spawnTracer(visualStart, hitPoint);
    this.spawnSparks(hitPoint, hitBot || hitPlayer ? 4 : 2);

    // Distance-based damage falloff
    let dmg = weapon.damage;
    if (weapon.category === 'shotgun') {
      const falloff = Math.max(0.35, 1 - Math.max(0, bestDist - 10) / 36);
      dmg = weapon.damage * falloff;
    } else if (weapon.category !== 'sniper' && bestDist > weapon.range * 0.45) {
      const t = (bestDist - weapon.range * 0.45) / (weapon.range * 0.55);
      dmg = weapon.damage * (1 - Math.min(0.38, t * 0.38));
    }

    if (hitBot) {
      if (isBotHeadshot) dmg *= 1.65;
      this.applyDamageToBot(hitBot, dmg, shooterId, weapon.name, isBotHeadshot);
    } else if (hitPlayer) {
      // Rebalanced AI damage against 200 HP player
      let botDmg = 8 + Math.random() * 4; // 8-12 normal bullet
      if (weapon.category === 'shotgun') {
        botDmg = THREE.MathUtils.lerp(34, 20, Math.min(1, bestDist / 28));
      } else if (isPlayerHeadshot || Math.random() < 0.1) {
        botDmg = 18 + Math.random() * 7; // 18-25 headshot
      }
      this.applyDamageToPlayer(botDmg, shooterId, weapon.name, rayOrigin.x, rayOrigin.z);
    }
  }

  private applyDamageToBot(
    bot: BotEntity,
    rawDmg: number,
    attackerId: string,
    weaponName: string,
    isHeadshot = false
  ) {
    let dmg = rawDmg;
    if (bot.armour > 0) {
      const absorbed = Math.min(bot.armour, dmg * 0.45);
      bot.armour -= absorbed;
      dmg -= absorbed;
    }
    bot.hp -= dmg;

    if (attackerId === 'player') {
      this.damageDealt += Math.round(dmg);
      this.hitMarkerTime = 0.22;
      if (isHeadshot) {
        this.headshotMarkerTime = 0.3;
        soundEngine.playHeadshot();
      } else {
        soundEngine.playHitmarker(bot.hp <= 0);
      }
    }

    if (bot.hp <= 0 && bot.alive) {
      bot.alive = false;
      bot.deathTime = 0;

      const killerName =
        attackerId === 'player'
          ? 'YOU'
          : this.bots.find((b) => b.id === attackerId)?.name ?? 'Unknown';

      if (attackerId === 'player') {
        this.kills += 1;
      }

      this.pushKillFeed(
        killerName,
        bot.name,
        isHeadshot ? `${weaponName} · HS` : weaponName,
        attackerId === 'player'
      );

      if (this.mode !== 'training') {
        this.addWorldLoot(
          {
            id: `drop_${bot.id}_${Date.now()}`,
            kind: 'medkit',
            name: 'Combat Medkit',
            subLabel: '+75 HP',
            amount: 1,
          },
          bot.x,
          getFloorHeightAt(bot.x, bot.y, bot.z, this.world, false),
          bot.z
        );
      }

      if (this.mode === 'training') {
        const respawnTimer = window.setTimeout(() => {
          if (this.disposed) return;
          bot.alive = true;
          bot.hp = 150;
          bot.armour = 50;
          bot.deathTime = 0;
          bot.rig.root.rotation.x = 0;
          bot.rig.root.position.y = groundHeightAt(bot.x, bot.z, true);
        }, 4000);
        this.timerIds.push(respawnTimer);
      } else {
        this.checkVictoryCondition();
      }
    } else if (bot.alive) {
      bot.targetEnemyId = attackerId;
      bot.state = bot.hp < 45 ? 'cover' : 'combat';
    }
  }

  private applyDamageToPlayer(
    rawDmg: number,
    attackerId: string,
    weaponName: string,
    attackerX?: number,
    attackerZ?: number
  ) {
    if (this.mode === 'training') return;

    // Short damage cooldown against rapid overlapping bot hits
    if (attackerId !== 'zone' && attackerId !== 'player') {
      if (this.botDamageCooldown > 0) return;
      this.botDamageCooldown = 0.22;
    }

    let dmg = rawDmg;
    if (attackerId !== 'zone' && this.armour > 0) {
      const absorbed = Math.min(this.armour, dmg * 0.45);
      this.armour -= absorbed;
      dmg -= absorbed;
      if (this.armour <= 0) {
        this.armour = 0;
        this.armorLevel = 0;
        this.playerRig.armorVest.visible = false;
      }
    }
    this.health = Math.max(0, this.health - dmg);
    this.damageIndicatorTime = 0.55;

    if (attackerX !== undefined && attackerZ !== undefined) {
      const dx = attackerX - this.px;
      const dz = attackerZ - this.pz;
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const fwdDot = dx * fwdX + dz * fwdZ;
      const rightDot = dx * rightX + dz * rightZ;
      this.damageDirAngle = (Math.atan2(rightDot, fwdDot) * 180) / Math.PI;
    } else {
      this.damageDirAngle = null;
    }

    if (this.health <= 0 && this.phase !== 'ended') {
      const killerName =
        attackerId === 'zone'
          ? 'Safe Zone'
          : this.bots.find((b) => b.id === attackerId)?.name ?? 'Opponent';
      this.pushKillFeed(killerName, 'YOU', weaponName, true);
      this.endMatch(false);
    }
  }

  private checkVictoryCondition() {
    if (this.mode === 'training' || this.phase === 'ended') return;
    const aliveBots = this.bots.filter((b) => b.alive).length;
    if (aliveBots === 0) {
      this.endMatch(true);
    }
  }

  private endMatch(victory: boolean) {
    this.phase = 'ended';
    this.victory = victory;
    const aliveBots = this.bots.filter((b) => b.alive).length;
    this.placement = victory ? 1 : aliveBots + 1;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.pushHud();
    this.onMatchEnd({
      victory,
      placement: this.placement,
      kills: this.kills,
      damageDealt: this.damageDealt,
      survivalTime: Math.round(this.survivalTime),
      lootCollected: this.lootCollected,
    });
  }

  private updateCamera(dt: number) {
    const w = this.slots[this.activeSlot];
    const targetFov =
      this.isAds && w
        ? w.hasOptic
          ? Math.max(24, w.spec.adsFov - 10)
          : w.spec.adsFov
        : this.phase === 'aircraft'
          ? 74
          : this.phase === 'skydiving'
            ? 78
            : 66;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 12, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.phase === 'aircraft') {
      const camX = this.px - Math.sin(this.yaw) * 26;
      const camZ = this.pz - Math.cos(this.yaw) * 26;
      this.camera.position.set(camX, this.py + 12, camZ);
      this.camera.lookAt(this.px, this.py, this.pz);
      return;
    }

    const baseDist =
      this.phase === 'skydiving' || this.phase === 'parachute'
        ? 8.5
        : this.isAds
          ? 2.15
          : 4.35 * this.cameraZoom;
    const shoulder = (this.isAds ? 0.58 : 0.74) * this.shoulderSide;
    const height = this.isCrouching ? 1.32 : 1.72;
    const walkBob =
      this.grounded && (Math.abs(this.pvx) + Math.abs(this.pvz) > 0.5)
        ? Math.sin(this.elapsed * (this.isSprinting ? 11.5 : 8)) * 0.04
        : 0;
    const recoilShake = this.recoilTimer > 0 ? this.recoilTimer * 0.25 : 0;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    const desiredX = this.px + sinY * cosP * baseDist + cosY * shoulder;
    const desiredY = this.py + height + walkBob + recoilShake + sinP * baseDist;
    const desiredZ = this.pz + cosY * cosP * baseDist - sinY * shoulder;

    const minGround =
      groundHeightAt(desiredX, desiredZ, this.mode === 'training') + 0.45;
    let finalX = desiredX;
    let finalY = Math.max(desiredY, minGround);
    let finalZ = desiredZ;

    // Anti-wall-clipping raycast so camera never goes inside buildings or walls
    if (this.phase === 'combat') {
      _camOrigin.set(this.px, this.py + height, this.pz);
      _camDir.set(finalX - _camOrigin.x, finalY - _camOrigin.y, finalZ - _camOrigin.z);
      const targetLen = _camDir.length();
      if (targetLen > 0.2) {
        _camDir.divideScalar(targetLen);
        _camRay.set(_camOrigin, _camDir);
        _camRay.far = targetLen;
        const hits = _camRay.intersectObjects(this.world.raycastMeshes, false);
        for (const h of hits) {
          const isOpenDoor = this.world.doors.some(
            (d) => d.isOpen && d.hitMesh === h.object
          );
          if (isOpenDoor) continue;
          const safeDist = Math.max(0.75, h.distance - 0.35);
          this.camDistSmooth = THREE.MathUtils.damp(this.camDistSmooth, safeDist, 22, dt);
          finalX = _camOrigin.x + _camDir.x * this.camDistSmooth;
          finalY = Math.max(minGround, _camOrigin.y + _camDir.y * this.camDistSmooth);
          finalZ = _camOrigin.z + _camDir.z * this.camDistSmooth;
          break;
        }
        if (hits.length === 0) {
          this.camDistSmooth = THREE.MathUtils.damp(this.camDistSmooth, targetLen, 14, dt);
        }
      }
    }

    this.camPosSmooth.x = THREE.MathUtils.damp(this.camPosSmooth.x, finalX, 20, dt);
    this.camPosSmooth.y = THREE.MathUtils.damp(this.camPosSmooth.y, finalY, 20, dt);
    this.camPosSmooth.z = THREE.MathUtils.damp(this.camPosSmooth.z, finalZ, 20, dt);

    this.camera.position.copy(this.camPosSmooth);
    const lookX = this.px - sinY * 14 + cosY * shoulder * 0.4;
    const lookY = this.py + height - sinP * 10;
    const lookZ = this.pz - cosY * 14 - sinY * shoulder * 0.4;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private updateLootVisuals(dt: number) {
    for (const wl of this.worldLoot) {
      if (wl.collected) continue;
      wl.mesh.rotation.y += dt * 1.4;
    }
  }

  private updateBots(dt: number) {
    const isTraining = this.mode === 'training';

    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.deathTime < 1.0) {
          bot.deathTime += dt;
          animateCharacterRig(bot.rig, {
            speed: 0,
            crouching: false,
            grounded: true,
            parachuting: false,
            skydiving: false,
            recoilTimer: 0,
            reloadTimer: 0,
            aiming: false,
            time: this.elapsed,
            dead: true,
            deathTime: bot.deathTime,
          });
        }
        continue;
      }

      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      if (bot.recoilTimer > 0) bot.recoilTimer = Math.max(0, bot.recoilTimer - dt);
      if (bot.recoilTimer < 0.04) bot.rig.muzzleFlash.visible = false;

      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) {
          bot.ammoInMag = bot.weapon.magSize;
        }
      }

      if (bot.parachuting) {
        bot.y -= 9.5 * dt;
        const gy = groundHeightAt(bot.x, bot.z, isTraining);
        if (bot.y <= gy) {
          bot.y = gy;
          bot.parachuting = false;
        }
        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        animateCharacterRig(bot.rig, {
          speed: 0,
          crouching: false,
          grounded: false,
          parachuting: true,
          skydiving: false,
          recoilTimer: 0,
          reloadTimer: 0,
          aiming: false,
          time: this.elapsed,
        });
        continue;
      }

      // Open any closed door near the bot so AI smoothly enters & exits houses
      for (const d of this.world.doors) {
        if (
          !d.isOpen &&
          Math.abs(d.y - bot.y) < 2.2 &&
          Math.hypot(d.x - bot.x, d.z - bot.z) < 2.35
        ) {
          this.setDoorState(d, true);
        }
      }

      // Bot collects nearby ground/indoor loot (weapons, armor, meds)
      if (!isTraining) {
        for (const wl of this.worldLoot) {
          if (wl.collected || Math.abs(wl.y - bot.y) > 1.8) continue;
          if (Math.hypot(wl.x - bot.x, wl.z - bot.z) < 1.9) {
            if (wl.item.kind === 'armor' && (wl.item.amount ?? 50) > bot.armour) {
              bot.armour = wl.item.amount;
              wl.collected = true;
              wl.mesh.visible = false;
            } else if (wl.item.kind === 'medkit' || wl.item.kind === 'bandage') {
              bot.healCharges += 1;
              wl.collected = true;
              wl.mesh.visible = false;
            }
          }
        }
      }

      // Zone damage for bots
      if (!isTraining) {
        const distZone = Math.hypot(
          bot.x - this.zoneCenter.x,
          bot.z - this.zoneCenter.z
        );
        if (distZone > this.zoneRadius) {
          const dps =
            ZONE_STAGES[Math.min(this.zonePhase, ZONE_STAGES.length - 1)].dps;
          bot.hp -= dps * dt;
          if (bot.hp <= 0) {
            this.applyDamageToBot(bot, 999, 'zone', 'Safe Zone', false);
            continue;
          }
        }
      }

      if (isTraining) {
        bot.rig.root.position.set(bot.x, groundHeightAt(bot.x, bot.z, true), bot.z);
        bot.rig.root.lookAt(this.px, bot.y, this.pz);
        animateCharacterRig(bot.rig, {
          speed: 0.4,
          crouching: false,
          grounded: true,
          parachuting: false,
          skydiving: false,
          recoilTimer: 0,
          reloadTimer: 0,
          aiming: true,
          time: this.elapsed,
        });
        continue;
      }

      bot.stateTimer -= dt;
      const distToZone = Math.hypot(
        bot.x - this.zoneCenter.x,
        bot.z - this.zoneCenter.z
      );

      // Find nearest visible enemy
      let nearestId: string | null = null;
      let nearestDist = 60;
      let nearestX = 0;
      let nearestY = 0;
      let nearestZ = 0;

      if (this.phase === 'combat') {
        const dp = Math.hypot(this.px - bot.x, this.pz - bot.z);
        if (dp < nearestDist) {
          nearestDist = dp;
          nearestId = 'player';
          nearestX = this.px;
          nearestY = this.py;
          nearestZ = this.pz;
        }
      }

      for (const other of this.bots) {
        if (!other.alive || other.id === bot.id || other.parachuting) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestId = other.id;
          nearestX = other.x;
          nearestY = other.y;
          nearestZ = other.z;
        }
      }

      if (distToZone > this.zoneRadius * 0.86) {
        bot.state = 'rotate';
        bot.crouching = false;
        bot.targetPos = {
          x: this.zoneCenter.x + (Math.random() - 0.5) * this.zoneRadius * 0.4,
          z: this.zoneCenter.z + (Math.random() - 0.5) * this.zoneRadius * 0.4,
        };
      } else if (bot.hp < 50 && bot.healCharges > 0) {
        bot.state = 'cover';
        bot.crouching = true;
        bot.healCharges -= 1;
        bot.hp = Math.min(bot.maxHp, bot.hp + 45);
        // Pick nearest vehicle or building interior for cover
        if (this.world.vehicles.length > 0) {
          const v = this.world.vehicles.reduce((best, cur) =>
            Math.hypot(cur.x - bot.x, cur.z - bot.z) <
            Math.hypot(best.x - bot.x, best.z - bot.z)
              ? cur
              : best
          );
          bot.targetPos = { x: v.x + 2.4, z: v.z + 2.4 };
        }
      } else if (nearestId && bot.hp > 35) {
        bot.state = 'combat';
        bot.targetEnemyId = nearestId;
        bot.crouching = bot.hp < 75 && Math.sin(this.elapsed * 2 + bot.x) > 0.3;
      } else if (bot.stateTimer <= 0) {
        bot.stateTimer = 3.2 + Math.random() * 4.0;
        bot.strafeDir *= -1;
        bot.crouching = false;
        bot.state = 'loot';
        // Search enterable buildings or nearby loot
        if (this.world.buildings.length > 0 && Math.random() < 0.65) {
          const nearB = this.world.buildings
            .filter((b) => Math.hypot(b.centerX - bot.x, b.centerZ - bot.z) < 95)
            .sort(
              (a, b) =>
                Math.hypot(a.centerX - bot.x, a.centerZ - bot.z) -
                Math.hypot(b.centerX - bot.x, b.centerZ - bot.z)
            )[0];
          if (nearB && nearB.interiorPoints.length > 0) {
            const pt =
              nearB.interiorPoints[
                Math.floor(Math.random() * nearB.interiorPoints.length)
              ];
            bot.targetPos = { x: pt.x, z: pt.z };
          } else {
            bot.targetPos = {
              x: THREE.MathUtils.clamp(
                bot.x + (Math.random() - 0.5) * 65,
                -MAP_HALF + 25,
                MAP_HALF - 25
              ),
              z: THREE.MathUtils.clamp(
                bot.z + (Math.random() - 0.5) * 65,
                -MAP_HALF + 25,
                MAP_HALF - 25
              ),
            };
          }
        } else {
          bot.targetPos = {
            x: THREE.MathUtils.clamp(
              bot.x + (Math.random() - 0.5) * 65,
              -MAP_HALF + 25,
              MAP_HALF - 25
            ),
            z: THREE.MathUtils.clamp(
              bot.z + (Math.random() - 0.5) * 65,
              -MAP_HALF + 25,
              MAP_HALF - 25
            ),
          };
        }
      }

      let moveX = 0;
      let moveZ = 0;
      let botSpeed = 5.4;

      if (bot.state === 'combat' && nearestId) {
        const dx = nearestX - bot.x;
        const dz = nearestZ - bot.z;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        bot.yaw = Math.atan2(dx, dz);

        const idealDist = bot.weapon.category === 'shotgun' ? 13 : 25;
        const radial = d > idealDist ? 0.65 : d < idealDist * 0.6 ? -0.55 : 0;
        const perpX = -dz / d;
        const perpZ = dx / d;
        moveX = (dx / d) * radial + perpX * bot.strafeDir * 0.78;
        moveZ = (dz / d) * radial + perpZ * bot.strafeDir * 0.78;
        botSpeed = bot.crouching ? 3.2 : 4.6;

        // Only shoot when bot actually has clear line of sight (no wall between)
        if (bot.fireCooldown <= 0 && bot.reloadTimer <= 0 && d < 54) {
          if (this.hasLineOfSight(bot.x, bot.y + 1.35, bot.z, nearestX, nearestY + 1.1, nearestZ, d)) {
            this.botFire(bot, nearestX, nearestY, nearestZ);
          }
        }
      } else {
        const dx = bot.targetPos.x - bot.x;
        const dz = bot.targetPos.z - bot.z;
        const d = Math.hypot(dx, dz);
        if (d > 2) {
          moveX = dx / d;
          moveZ = dz / d;
          bot.yaw = Math.atan2(moveX, moveZ);
        }
      }

      const nextX = bot.x + moveX * botSpeed * dt;
      const nextZ = bot.z + moveZ * botSpeed * dt;
      const resolved = resolveHorizontalCollision(
        nextX,
        bot.y,
        nextZ,
        0.44,
        this.world.colliders
      );

      if (
        Math.hypot(resolved.x - bot.x, resolved.z - bot.z) <
        botSpeed * dt * 0.25
      ) {
        bot.strafeDir *= -1;
        bot.targetPos.x = bot.x + (Math.random() - 0.5) * 35;
        bot.targetPos.z = bot.z + (Math.random() - 0.5) * 35;
      }

      bot.x = resolved.x;
      bot.z = resolved.z;
      bot.y = getFloorHeightAt(bot.x, bot.y, bot.z, this.world, false);

      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      animateCharacterRig(bot.rig, {
        speed: Math.hypot(moveX, moveZ) > 0.1 ? 1.0 : 0,
        crouching: bot.crouching,
        grounded: true,
        parachuting: false,
        skydiving: false,
        recoilTimer: bot.recoilTimer,
        reloadTimer: bot.reloadTimer > 0 ? 1 : 0,
        aiming: bot.state === 'combat',
        time: this.elapsed + bot.x * 0.1,
      });
    }
  }

  private hasLineOfSight(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    dist: number
  ): boolean {
    _camOrigin.set(x1, y1, z1);
    _camDir.set(x2 - x1, y2 - y1, z2 - z1).normalize();
    _camRay.set(_camOrigin, _camDir);
    _camRay.far = Math.max(0.5, dist - 0.8);
    const hits = _camRay.intersectObjects(this.world.raycastMeshes, false);
    for (const h of hits) {
      const isOpenDoor = this.world.doors.some(
        (d) => d.isOpen && d.hitMesh === h.object
      );
      if (!isOpenDoor) return false;
    }
    return true;
  }

  private botFire(
    bot: BotEntity,
    targetX: number,
    targetYBase: number,
    targetZ: number
  ) {
    if (bot.ammoInMag <= 0) {
      bot.reloadTimer = bot.weapon.reloadTime;
      return;
    }
    bot.ammoInMag -= 1;
    bot.fireCooldown = Math.max(0.45, 1 / bot.weapon.fireRate + 0.3);
    bot.recoilTimer = 0.1;
    bot.rig.muzzleFlash.visible = true;

    const distToPlayer = Math.hypot(bot.x - this.px, bot.z - this.pz);
    if (distToPlayer < 95) {
      soundEngine.playGunshot(
        bot.weapon.category,
        Math.max(0.1, 1 - distToPlayer / 95) * 0.6
      );
    }

    const origin = new THREE.Vector3(bot.x, bot.y + 1.38, bot.z);
    const targetY = targetYBase + 1.0;
    const dir = new THREE.Vector3(
      targetX - bot.x,
      targetY - origin.y,
      targetZ - bot.z
    ).normalize();

    // Imperfect tactical AI accuracy
    const botInaccuracy = 0.105;
    dir.x += (Math.random() - 0.5) * botInaccuracy;
    dir.y += (Math.random() - 0.5) * botInaccuracy * 0.55;
    dir.z += (Math.random() - 0.5) * botInaccuracy;
    dir.normalize();

    this.fireBulletRay(origin, dir, origin, bot.weapon, bot.id);
  }

  private updateSafeZone(dt: number) {
    if (this.mode === 'training') return;

    const stageIdx = Math.min(this.zonePhase, ZONE_STAGES.length - 1);
    const stage = ZONE_STAGES[stageIdx];
    this.zoneTimer -= dt;

    if (!this.zoneShrinking) {
      if (this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneTimer = stage.shrinkDuration;
        this.zoneStartCenter = { ...this.zoneCenter };
        this.zoneStartRadius = this.zoneRadius;
      }
    } else {
      const progress = Math.min(
        1,
        1 - this.zoneTimer / Math.max(0.1, stage.shrinkDuration)
      );
      this.zoneCenter.x = THREE.MathUtils.lerp(
        this.zoneStartCenter.x,
        this.nextZoneCenter.x,
        progress
      );
      this.zoneCenter.z = THREE.MathUtils.lerp(
        this.zoneStartCenter.z,
        this.nextZoneCenter.z,
        progress
      );
      this.zoneRadius = THREE.MathUtils.lerp(
        this.zoneStartRadius,
        this.nextZoneRadius,
        progress
      );

      if (this.zoneTimer <= 0) {
        this.zoneShrinking = false;
        if (this.zonePhase < ZONE_STAGES.length - 1) {
          this.zonePhase += 1;
          const nextStage = ZONE_STAGES[this.zonePhase];
          this.zoneTimer = nextStage.waitDuration;
          const shift = (this.zoneRadius - nextStage.targetRadius) * 0.45;
          const ang = Math.random() * Math.PI * 2;
          this.nextZoneCenter = {
            x: this.zoneCenter.x + Math.cos(ang) * shift,
            z: this.zoneCenter.z + Math.sin(ang) * shift,
          };
          this.nextZoneRadius = nextStage.targetRadius;
        } else {
          this.zoneTimer = 999;
        }
      }
    }

    this.zoneWallMesh.position.set(this.zoneCenter.x, 35, this.zoneCenter.z);
    this.zoneWallMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);

    if (this.phase === 'combat') {
      const dist = Math.hypot(
        this.px - this.zoneCenter.x,
        this.pz - this.zoneCenter.z
      );
      if (dist > this.zoneRadius) {
        this.zoneDmgAccum += dt;
        if (this.zoneDmgAccum >= 1.0) {
          this.zoneDmgAccum = 0;
          this.applyDamageToPlayer(stage.dps, 'zone', 'Safe Zone');
        }
      }
    }
  }

  private updateTrainingTargets(dt: number) {
    for (const tgt of this.world.trainingTargets) {
      if (tgt.downTimer > 0) {
        tgt.downTimer -= dt;
        if (tgt.downTimer <= 0) {
          tgt.hp = 100;
          tgt.group.rotation.x = 0;
        }
      } else if (tgt.moving) {
        tgt.group.position.x =
          tgt.baseX +
          Math.sin(this.elapsed * tgt.moveSpeed + tgt.phase) * tgt.moveAmp;
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3) {
    const t = this.tracers.find((tr) => !tr.active);
    if (!t) return;
    t.active = true;
    t.life = 0.075;
    t.positions[0] = start.x;
    t.positions[1] = start.y;
    t.positions[2] = start.z;
    t.positions[3] = end.x;
    t.positions[4] = end.y;
    t.positions[5] = end.z;
    t.line.geometry.attributes.position.needsUpdate = true;
    t.line.visible = true;
  }

  private spawnSparks(point: THREE.Vector3, count: number) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.active) continue;
      s.active = true;
      s.life = 0.24;
      s.mesh.position.copy(point);
      s.vx = (Math.random() - 0.5) * 6;
      s.vy = 1.5 + Math.random() * 4;
      s.vz = (Math.random() - 0.5) * 6;
      s.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updatePools(dt: number) {
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
      }
    }
    for (const s of this.sparks) {
      if (!s.active) continue;
      s.life -= dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
      }
    }
  }

  private pushKillFeed(
    killer: string,
    victim: string,
    weapon: string,
    isPlayerInvolved: boolean
  ) {
    this.killFeed.unshift({
      id: `${Date.now()}_${Math.random()}`,
      killer,
      victim,
      weapon,
      isPlayerInvolved,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private pushHud() {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const nearbyLoot: LootItem[] = [];
    for (const wl of this.worldLoot) {
      if (wl.collected || Math.abs(wl.y - this.py) > 2.2) continue;
      if (Math.hypot(wl.x - this.px, wl.z - this.pz) < 3.4) {
        nearbyLoot.push(wl.item);
      }
    }

    const nearDoor = this.getNearestDoor();
    const activeDrop = this.supplyDrops.find((sd) => !sd.looted);
    const groundY = groundHeightAt(this.px, this.pz, this.mode === 'training');
    const distZone = Math.hypot(
      this.px - this.zoneCenter.x,
      this.pz - this.zoneCenter.z
    );

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      armour: Math.ceil(this.armour),
      maxArmour: this.maxArmour,
      armorLevel: this.armorLevel,
      backpackLevel: this.backpackLevel,
      aliveCount:
        this.mode === 'training'
          ? aliveBots
          : aliveBots + (this.health > 0 ? 1 : 0),
      totalCount: this.mode === 'training' ? aliveBots : this.bots.length + 1,
      kills: this.kills,
      damageDealt: this.damageDealt,
      survivalTime: this.survivalTime,
      zonePhase: this.zonePhase + 1,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      zoneShrinking: this.zoneShrinking,
      outsideZone: this.mode !== 'training' && distZone > this.zoneRadius,
      zoneCenter: { ...this.zoneCenter },
      zoneRadius: this.zoneRadius,
      nextZoneCenter: { ...this.nextZoneCenter },
      nextZoneRadius: this.nextZoneRadius,
      playerPos: { x: this.px, z: this.pz, yaw: this.yaw },
      planePos:
        this.phase === 'aircraft' && this.planeGroup
          ? {
              x: this.planeGroup.position.x,
              z: this.planeGroup.position.z,
              yaw: Math.atan2(
                this.planeEnd.x - this.planeStart.x,
                this.planeEnd.z - this.planeStart.z
              ),
            }
          : null,
      altitude: Math.max(0, Math.round(this.py - groundY)),
      activeSlot: this.activeSlot,
      slots: this.slots.map((s) => (s ? { ...s } : null)),
      ammoReserve: { ...this.ammoReserve },
      medkits: this.medkits,
      bandages: this.bandages,
      repairKits: this.repairKits,
      glooWalls: this.glooWalls,
      grenades: this.grenades,
      glooPreviewActive: this.glooPreviewActive,
      cameraZoom: this.cameraZoom,
      shoulderSide: this.shoulderSide,
      activeEmote: this.activeEmote,
      activeEmoteProgress:
        this.activeEmote && this.activeEmoteTimer > 0
          ? 1 - this.activeEmoteTimer / 2.6
          : 0,
      reloading: this.reloading,
      reloadProgress:
        this.reloading && this.reloadDuration > 0
          ? 1 - this.reloadTimer / this.reloadDuration
          : 0,
      isAds: this.isAds,
      isCrouching: this.isCrouching,
      isSprinting: this.isSprinting,
      sprintLocked: this.sprintLocked,
      nearbyLoot,
      nearbyDoor: nearDoor ? { id: nearDoor.id, isOpen: nearDoor.isOpen } : null,
      airdropPos: activeDrop ? { x: activeDrop.x, z: activeDrop.z } : null,
      allLootMarkers: this.worldLoot
        .filter((l) => !l.collected)
        .slice(0, 60)
        .map((l) => ({ x: l.x, z: l.z, kind: l.item.kind })),
      botMarkers: this.bots.map((b) => ({ x: b.x, z: b.z, alive: b.alive })),
      killFeed: [...this.killFeed],
      hitMarkerTime: this.hitMarkerTime,
      headshotMarkerTime: this.headshotMarkerTime,
      damageIndicatorTime: this.damageIndicatorTime,
      damageDirAngle: this.damageDirAngle,
      aircraftJumpReady:
        this.phase === 'aircraft' &&
        Math.abs(this.px) < MAP_HALF - 35 &&
        Math.abs(this.pz) < MAP_HALF - 35,
      pointerLocked: this.pointerLocked,
      trainingHits: this.trainingHits,
      victory: this.victory,
      placement: this.placement,
    });
  }

  public dispose() {
    this.disposed = true;
    soundEngine.stopAmbient();
    cancelAnimationFrame(this.frameId);
    this.timerIds.forEach((id) => clearTimeout(id));

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener(
      'contextmenu',
      this.onContextMenu
    );
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('resize', this.onResize);

    disposeObject3D(this.scene);
    this.textures.dispose();
    this.renderer.dispose();
  }
}
