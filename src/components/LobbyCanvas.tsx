import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS } from '../game/data';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../game/glUtils';
import {
  animateCharacterRig,
  CharacterRig,
  createCharacterRig,
  setRigWeapon,
} from '../game/models';
import { createProceduralTextures } from '../game/textures';
import { CharacterDef, GraphicsQuality, TimeOfDay } from '../game/types';

interface LobbyCanvasProps {
  character: CharacterDef;
  weaponId: string;
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
}

export function LobbyCanvas({
  character,
  weaponId,
  graphics,
  timeOfDay,
}: LobbyCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<CharacterRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const charRef = useRef<CharacterDef>(character);
  const weaponRef = useRef<string>(weaponId);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const userRotYRef = useRef(0.28);

  useEffect(() => {
    charRef.current = character;
    weaponRef.current = weaponId;
    const scene = sceneRef.current;
    if (!scene) return;

    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeObject3D(rigRef.current.root);
    }
    const wSpec = WEAPONS[weaponId] ?? WEAPONS.vx47;
    const newRig = createCharacterRig(character, wSpec.category);
    newRig.root.position.set(0, 0.25, 0);
    newRig.root.rotation.y = userRotYRef.current;
    scene.add(newRig.root);
    rigRef.current = newRig;
  }, [character, weaponId]);

  useEffect(() => {
    if (!rigRef.current) return;
    const wSpec = WEAPONS[weaponId] ?? WEAPONS.vx47;
    setRigWeapon(rigRef.current, wSpec.category, character.hexAccent);
  }, [weaponId, character.hexAccent]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && graphics !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : graphics === 'low' ? 0.85 : Math.min(window.devicePixelRatio, 1.75)
    );
    renderer.shadowMap.enabled = !isSoftwareGl && graphics !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const skyColor =
      timeOfDay === 'night'
        ? 0x0b101b
        : timeOfDay === 'sunset'
          ? 0x2c1b28
          : 0x162233;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.FogExp2(skyColor, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 180);
    camera.position.set(0.3, 1.85, 5.2);
    camera.lookAt(0, 1.2, 0);

    const textures = createProceduralTextures(
      renderer.capabilities.getMaxAnisotropy()
    );

    // Three-Point Battlefield Showcase Lighting
    const hemi = new THREE.HemisphereLight(
      timeOfDay === 'sunset' ? 0xfdba74 : 0x7dd3fc,
      0x1e293b,
      0.75
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      timeOfDay === 'sunset' ? 0xffa76c : 0xfff4e0,
      1.75
    );
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl && graphics !== 'low') {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -5;
      keyLight.shadow.camera.right = 5;
      keyLight.shadow.camera.top = 5;
      keyLight.shadow.camera.bottom = -5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.2);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Battlefield Helipad Platform
    const padGroup = new THREE.Group();
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.55, 0.25, 32),
      new THREE.MeshStandardMaterial({
        map: textures.helipad,
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    padBase.position.y = 0.125;
    padBase.receiveShadow = true;
    padGroup.add(padBase);

    const ringGlow = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.04, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.y = 0.25;
    padGroup.add(ringGlow);
    scene.add(padGroup);

    // Tactical Battlefield Backdrop Props (ground, crates, distant silhouettes)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({
        map: textures.concrete,
        color: 0x334155,
        roughness: 0.9,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const crateMat = new THREE.MeshStandardMaterial({
      map: textures.metal,
      color: 0x475569,
      roughness: 0.55,
      metalness: 0.5,
    });
    [
      [-3.8, 0.7, -3.5, 1.8, 1.4, 1.8],
      [-5.2, 0.5, -2.5, 1.2, 1.0, 1.2],
      [4.2, 0.85, -4.5, 2.2, 1.7, 1.5],
      [-9, 4, -18, 8, 8, 8],
      [11, 5, -22, 10, 10, 9],
      [0, 3.5, -26, 14, 7, 6],
    ].forEach(([cx, cy, cz, cw, ch, cd]) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), crateMat);
      box.position.set(cx, cy, cz);
      box.castShadow = true;
      box.receiveShadow = true;
      scene.add(box);
    });

    // Subtle floating embers
    const emberCount = 45;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 14;
      emberPos[i * 3 + 1] = Math.random() * 5;
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const embers = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        color: 0xf59e0b,
        size: 0.06,
        transparent: true,
        opacity: 0.7,
      })
    );
    scene.add(embers);

    // Spawn initial character rig
    const wSpec = WEAPONS[weaponRef.current] ?? WEAPONS.vx47;
    const rig = createCharacterRig(charRef.current, wSpec.category);
    rig.root.position.set(0, 0.25, 0);
    rig.root.rotation.y = userRotYRef.current;
    scene.add(rig.root);
    rigRef.current = rig;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Drag to rotate character
    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastXRef.current = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      userRotYRef.current += dx * 0.01;
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    const timers: number[] = [];
    let disposed = false;
    let lastT = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      elapsed += dt;

      if (!draggingRef.current) {
        userRotYRef.current += dt * 0.16;
      }

      if (rigRef.current) {
        rigRef.current.root.rotation.y = THREE.MathUtils.damp(
          rigRef.current.root.rotation.y,
          userRotYRef.current,
          10,
          dt
        );
        animateCharacterRig(rigRef.current, {
          speed: 0,
          crouching: false,
          grounded: true,
          parachuting: false,
          skydiving: false,
          recoilTimer: 0,
          reloadTimer: 0,
          aiming: false,
          time: elapsed,
        });
      }

      const posAttr = emberGeo.attributes.position;
      for (let i = 0; i < emberCount; i++) {
        let ey = posAttr.getY(i) + dt * 0.35;
        if (ey > 5.5) ey = 0.1;
        posAttr.setY(i, ey);
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(renderer, tick, (id) => timers.push(id));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      timers.forEach((id) => clearTimeout(id));
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      disposeObject3D(scene);
      textures.dispose();
      renderer.dispose();
    };
  }, [graphics, timeOfDay]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      aria-label="3D Character Showcase"
    />
  );
}
