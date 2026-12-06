import * as THREE from 'three';

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat = 1,
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  concrete: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  runway: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  helipad: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(
  maxAniso = 4
): ProceduralTextureSet {
  const concrete = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#7c828a';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const v = 105 + Math.floor(Math.random() * 45);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        ctx.fillRect(
          Math.random() * s,
          Math.random() * s,
          2 + Math.random() * 4,
          2 + Math.random() * 4
        );
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      ctx.beginPath();
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
    },
    2,
    maxAniso
  );

  const brick = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#8b6f5c';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const shade = 120 + Math.floor(Math.random() * 35);
          ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.72)}, ${Math.floor(shade * 0.56)})`;
          ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
    },
    3,
    maxAniso
  );

  const metal = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(x, 0, 4, s);
      }
      ctx.strokeStyle = 'rgba(15,23,42,0.3)';
      ctx.strokeRect(0, 0, s, s);
    },
    2,
    maxAniso
  );

  const wood = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#785032';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = `rgba(40,20,5,${0.12 + Math.random() * 0.14})`;
        ctx.fillRect(0, y, s, 2);
        ctx.fillStyle = `rgba(180,120,70,0.1)`;
        ctx.fillRect(0, y + 6, s, 4);
      }
    },
    2,
    maxAniso
  );

  const asphalt = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#2a2f38';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const g = 34 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 6})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
      ctx.fillStyle = '#eab308';
      ctx.fillRect(s / 2 - 2, 8, 4, 24);
      ctx.fillRect(s / 2 - 2, 56, 4, 24);
      ctx.fillRect(s / 2 - 2, 100, 4, 20);
    },
    1,
    maxAniso
  );

  const runway = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#232830';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(8, 0, 4, s);
      ctx.fillRect(s - 12, 0, 4, s);
      ctx.fillRect(s / 2 - 3, 12, 6, 36);
      ctx.fillRect(s / 2 - 3, 72, 6, 36);
    },
    1,
    maxAniso
  );

  const water = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#0e5b78';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 10; y < s; y += 22) {
        ctx.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const wy = y + Math.sin((x / s) * Math.PI * 2 + y) * 3;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    },
    10,
    maxAniso
  );

  const helipad = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1e242e';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.41, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245,158,11,0.35)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(248,250,252,0.85)';
      ctx.fillRect(s * 0.36, s * 0.28, 18, s * 0.44);
      ctx.fillRect(s * 0.64 - 18, s * 0.28, 18, s * 0.44);
      ctx.fillRect(s * 0.36, s * 0.46, s * 0.28, 18);
    },
    1,
    maxAniso
  );

  return {
    concrete,
    brick,
    metal,
    wood,
    asphalt,
    runway,
    water,
    helipad,
    dispose: () => {
      concrete.dispose();
      brick.dispose();
      metal.dispose();
      wood.dispose();
      asphalt.dispose();
      runway.dispose();
      water.dispose();
      helipad.dispose();
    },
  };
}
