/* ============================================================================
   Student Randomizer — Three.js 3D Toybox Diorama Engine (Phase 1)
   Self-hosted ES module (zero CDN, strict CSP script-src 'self').
   Supports all 12 3D modes:
   Classic: duck | ufo | claw | siamsi | balloon | cauldron
   Wild:    breaking | dog | bsod | blackout | meteor | ghost
   Uses modern Three.js r183 APIs: THREE.Timer, PCFShadowMap, ACESFilmicToneMapping.
   ============================================================================ */
import * as THREE from '../../shared/vendor/three/three.module.min.js';

const SUPPORTED_MODES = new Set([
  'duck', 'ufo', 'claw', 'siamsi', 'balloon', 'cauldron',
  'breaking', 'dog', 'bsod', 'blackout', 'meteor', 'ghost'
]);
const PALETTE = [
  0xef4444, 0xf97316, 0xf59e0b, 0x10b981,
  0x06b6d4, 0x3b82f6, 0x6366f1, 0x8b5cf6,
  0xec4899, 0x14b8a6, 0x84cc16, 0xd946ef
];

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function makeNameSprite(text, bgColor = '#0f172a', fgColor = '#ffffff', borderColor = '#fbbf24') {
  const label = String(text || '').trim().slice(0, 18) || 'นักเรียน';
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const padX = 24;
  const r = 34;
  ctx.font = '700 40px Sarabun, sans-serif';
  const textW = Math.min(canvas.width - padX * 2 - 20, ctx.measureText(label).width);
  const pillW = Math.max(136, textW + 48);
  const pillH = 68;
  const x = (canvas.width - pillW) / 2;
  const y = (canvas.height - pillH) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + pillW, y, x + pillW, y + pillH, r);
  ctx.arcTo(x + pillW, y + pillH, x, y + pillH, r);
  ctx.arcTo(x, y + pillH, x, y, r);
  ctx.arcTo(x, y, x + pillW, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 4;
  ctx.strokeStyle = borderColor;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + pillW, y, x + pillW, y + pillH, r);
  ctx.arcTo(x + pillW, y + pillH, x, y + pillH, r);
  ctx.arcTo(x, y + pillH, x, y, r);
  ctx.arcTo(x, y, x + pillW, y, r);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = fgColor;
  ctx.font = '700 38px Sarabun, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2, pillW - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.575, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function makeCheckeredTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const sq = 16;
  for (let y = 0; y < c.height; y += sq) {
    for (let x = 0; x < c.width; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#1e293b' : '#fffdf7';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function disposeObjectTree(root) {
  if (!root) return;
  const seenGeo = new Set();
  const seenMat = new Set();
  const seenTex = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !seenGeo.has(obj.geometry)) {
      seenGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const m of mats) {
      if (!m || seenMat.has(m)) continue;
      seenMat.add(m);
      if (m.map && !seenTex.has(m.map)) {
        seenTex.add(m.map);
        m.map.dispose();
      }
      m.dispose();
    }
  });
}

function createDuckMesh(bandHex, isWinner, labelText) {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.05 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.02 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.1 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bandMat = new THREE.MeshStandardMaterial({ color: bandHex, roughness: 0.32, metalness: 0.08 });

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), yellow);
  body.scale.set(1.32, 0.78, 0.92);
  body.position.set(0, 0.2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Colored racing band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.075, 10, 24), bandMat);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1.24, 0.88, 1);
  band.position.set(-0.02, 0.24, 0);
  g.add(band);

  // Tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 10), yellow);
  tail.position.set(-0.56, 0.34, 0);
  tail.rotation.z = 0.95;
  tail.castShadow = true;
  g.add(tail);

  // Wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), yellow);
    wing.scale.set(1.35, 0.52, 0.42);
    wing.position.set(-0.04, 0.26, side * 0.38);
    wing.rotation.y = side * 0.18;
    g.add(wing);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), yellow);
  head.position.set(0.34, 0.58, 0);
  head.castShadow = true;
  g.add(head);

  // Beak
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), orange);
  beak.rotation.z = -Math.PI / 2;
  beak.scale.set(1, 1, 1.35);
  beak.position.set(0.64, 0.54, 0);
  g.add(beak);

  // Eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), dark);
    eye.position.set(0.54, 0.66, side * 0.16);
    g.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), white);
    glint.position.set(0.585, 0.68, side * 0.17);
    g.add(glint);
  }

  // Winner golden crown
  if (isWinner) {
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.6 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.14, 6), crownMat);
    crown.position.set(0.32, 0.9, 0);
    crown.name = 'winnerCrown';
    g.add(crown);
  }

  // Wake ring
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55 });
  const wake = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.62, 20), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-0.26, 0.02, 0);
  wake.name = 'wake';
  g.add(wake);

  // Crisp Thai name pill
  const label = makeNameSprite(
    labelText,
    isWinner ? '#1e3a8a' : 'rgba(15, 23, 42, 0.84)',
    '#ffffff',
    isWinner ? '#fbbf24' : 'rgba(255,255,255,0.42)'
  );
  label.position.set(0, 1.48, 0);
  g.add(label);

  return g;
}

function buildDuckScene(scene, cast, seedOffset) {
  scene.background = new THREE.Color(0xbbe8ff);
  scene.fog = new THREE.FogExp2(0xd8f1ff, 0.022);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xfffbeb, 0x3b82f6, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff6e5, 2.0);
  sun.position.set(10, 16, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -16;
  sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 12;
  sun.shadow.camera.bottom = -12;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
  rim.position.set(-10, 6, -8);
  scene.add(rim);

  // Animated water canal
  const waterGeo = new THREE.PlaneGeometry(72, 15, 64, 16);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBaseY = new Float32Array(waterGeo.attributes.position.count);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.16,
    metalness: 0.18
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.receiveShadow = true;
  scene.add(water);

  // Grassy banks
  const bankMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 });
  const bankTop = new THREE.Mesh(new THREE.BoxGeometry(72, 1.1, 10), bankMat);
  bankTop.position.set(0, 0.12, -10.8);
  bankTop.receiveShadow = true;
  scene.add(bankTop);

  const bankBot = new THREE.Mesh(new THREE.BoxGeometry(72, 1.1, 10), bankMat);
  bankBot.position.set(0, 0.12, 10.8);
  bankBot.receiveShadow = true;
  scene.add(bankBot);

  // Trees on far bank
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x3d6b2b, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.78 })
  ];
  for (let i = 0; i < 12; i++) {
    const tx = -18 + i * 3.3 + ((i * 7) % 3) * 0.25;
    const tz = -7.6 - (i % 3) * 1.4;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.4, 8), trunkMat);
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    tree.add(trunk);
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 + (i % 2) * 0.2, 1), leafMats[i % 2]);
    canopy.position.y = 2.25;
    canopy.castShadow = true;
    tree.add(canopy);
    tree.position.set(tx, 0, tz);
    scene.add(tree);
  }

  // Lane buoys
  const buoyMatA = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const buoyMatB = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
  for (let x = -14; x <= 14; x += 4) {
    for (const z of [-4.2, 4.2]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), ((Math.abs(x) / 4) % 2 === 0) ? buoyMatA : buoyMatB);
      b.position.set(x, 0.04, z);
      scene.add(b);
    }
  }

  // Finish arch at x = 6.8
  const finishX = 6.8;
  const archGroup = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.72 });
  for (const z of [-5.8, 5.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.2, 12), postMat);
    post.position.set(0, 2.5, z);
    post.castShadow = true;
    archGroup.add(post);
  }
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.9, 12.2),
    new THREE.MeshStandardMaterial({ map: makeCheckeredTexture(), roughness: 0.4 })
  );
  beam.position.set(0, 4.6, 0);
  beam.castShadow = true;
  archGroup.add(beam);

  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 11.4),
    new THREE.MeshBasicMaterial({ map: makeCheckeredTexture(), transparent: true, opacity: 0.9 })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.07, 0);
  archGroup.add(finishLine);

  archGroup.position.x = finishX;
  scene.add(archGroup);

  // Duck racers
  const racerCount = Math.max(1, Math.min(8, cast.length));
  const laneSpread = racerCount === 1 ? 0 : Math.min(8.8, racerCount * 1.38);
  const racers = [];
  for (let i = 0; i < racerCount; i++) {
    const stu = cast[i];
    const z = racerCount === 1 ? 0 : -laneSpread / 2 + (laneSpread / (racerCount - 1)) * i;
    const isWin = !!stu.isWin;
    const mesh = createDuckMesh(PALETTE[i % PALETTE.length], isWin, stu.label);
    const startX = -10.5;
    mesh.position.set(startX, 0.05, z);
    scene.add(mesh);
    racers.push({
      mesh,
      isWin,
      laneZ: z,
      startX,
      wobbleFreq: 2.2 + ((i + seedOffset) % 5) * 0.35,
      phase: (i * 1.3 + seedOffset) % 6.28,
      surgeOffset: isWin ? 0 : -0.8 - ((i * 3) % 5) * 0.48,
      midBias: Math.sin(i * 2.1 + seedOffset) * 1.3
    });
  }

  return {
    waterGeo,
    waterBaseY,
    racers,
    finishX,
    winner: racers.find((r) => r.isWin) || racers[0],
    update(camera, t, nowSec, phase) {
      // Animate water waves
      const pos = waterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const y = waterBaseY[i] + Math.sin(vx * 0.42 + nowSec * 2.6) * 0.09 + Math.cos(vz * 0.65 - nowSec * 1.9) * 0.06;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;

      let leadX = -10.5;
      for (const r of racers) {
        let rx = r.startX;
        if (phase === 'idle') {
          rx = -8.5 + Math.sin(nowSec * 0.9 + r.phase) * 0.45;
        } else if (phase === 'running') {
          const p = clamp01(t);
          const base = lerp(r.startX, finishX, easeInOutQuad(p));
          const drama = Math.sin(p * Math.PI) * r.midBias + Math.sin(p * Math.PI * 5 + r.phase) * 0.55;
          const finishPush = r.isWin ? Math.pow(p, 3.2) * 1.65 : r.surgeOffset * Math.pow(p, 1.8);
          rx = base + drama * (1 - p * 0.72) + finishPush;
          if (rx > finishX + 0.35 && !r.isWin) rx = finishX - 0.35;
        } else {
          rx = r.isWin ? finishX + 0.9 : finishX - 1.2 + r.surgeOffset * 0.4;
        }
        const bob = Math.sin(nowSec * 5.2 + r.phase) * 0.06;
        const tilt = Math.sin(nowSec * 4.4 + r.phase) * 0.07;
        r.mesh.position.set(rx, 0.05 + bob + (phase === 'reveal' && r.isWin ? 0.16 : 0), r.laneZ);
        r.mesh.rotation.z = tilt;
        r.mesh.rotation.y = Math.sin(nowSec * 2.1 + r.phase) * 0.04;
        const wake = r.mesh.getObjectByName('wake');
        if (wake) {
          const ws = phase === 'running' ? 0.95 + Math.sin(nowSec * 9 + r.phase) * 0.22 : 0.7;
          wake.scale.set(ws, ws, 1);
        }
        const crown = r.mesh.getObjectByName('winnerCrown');
        if (crown) {
          crown.visible = phase === 'reveal' || phase === 'done';
          crown.rotation.y = nowSec * 2.8;
        }
        if (rx > leadX) leadX = rx;
      }

      // Drone camera choreography
      const targetPos = new THREE.Vector3();
      const lookPos = new THREE.Vector3();
      if (phase === 'idle') {
        targetPos.set(-1.6 + Math.sin(nowSec * 0.25) * 1.1, 5.9, 13.4);
        lookPos.set(-0.6, 0.8, 0);
      } else if (phase === 'running') {
        const camX = lerp(leadX - 5.2, finishX + 4.4, Math.pow(t, 2.1));
        const camY = lerp(5.2, 3.2, t);
        const camZ = lerp(10.2, 7.6, t);
        targetPos.set(camX, camY, camZ);
        lookPos.set(leadX + 0.8, 0.65, 0);
      } else {
        const win = this.winner.mesh.position;
        targetPos.set(win.x + 3.2, 2.65, win.z + 4.2);
        lookPos.set(win.x + 0.1, 0.75, win.z);
      }
      camera.position.lerp(targetPos, 0.08);
      camera.lookAt(lookPos);
    }
  };
}

function buildUfoScene(scene, cast) {
  scene.background = new THREE.Color(0x0b1224);
  scene.fog = new THREE.FogExp2(0x101c38, 0.025);

  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x064e3b, 0.7);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
  moonLight.position.set(10, 18, 9);
  moonLight.castShadow = true;
  scene.add(moonLight);

  // Starfield
  const starPos = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 54;
    starPos[i * 3 + 1] = 4 + Math.random() * 18;
    starPos[i * 3 + 2] = -24 + Math.random() * 20;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xfef3c7, size: 0.14, transparent: true, opacity: 0.9 })
  );
  scene.add(stars);

  // Schoolyard turf
  const field = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 11.4, 0.6, 40),
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 })
  );
  field.position.y = -0.3;
  field.receiveShadow = true;
  scene.add(field);

  const fieldRing = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 4.78, 48),
    new THREE.MeshBasicMaterial({ color: 0xdcfce7, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  fieldRing.rotation.x = -Math.PI / 2;
  fieldRing.position.y = 0.02;
  scene.add(fieldRing);

  // Cute 3D student pawns arranged in a ring
  const count = Math.max(1, Math.min(10, cast.length));
  const pawns = [];
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const angle = (i / count) * Math.PI * 2;
    const radius = count === 1 ? 0 : 4.6;
    const px = Math.cos(angle) * radius;
    const pz = Math.sin(angle) * radius;
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], roughness: 0.35, metalness: 0.1 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.95, 16), bodyMat);
    body.position.y = 0.48;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), headMat);
    head.position.y = 1.15;
    head.castShadow = true;
    g.add(head);
    const lbl = makeNameSprite(
      stu.label,
      stu.isWin ? '#065f46' : 'rgba(15, 23, 42, 0.82)',
      '#ffffff',
      stu.isWin ? '#34d399' : 'rgba(255,255,255,0.35)'
    );
    lbl.position.y = 1.85;
    g.add(lbl);
    g.position.set(px, 0, pz);
    scene.add(g);
    pawns.push({ mesh: g, baseX: px, baseZ: pz, angle, isWin: !!stu.isWin });
  }

  // UFO model
  const ufo = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72 });
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88
  });

  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.1, 0.55, 32), hullMat);
  saucer.castShadow = true;
  ufo.add(saucer);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 12), rimMat);
  belly.scale.set(1.85, 0.32, 1.85);
  belly.position.y = -0.22;
  ufo.add(belly);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  dome.position.y = 0.2;
  ufo.add(dome);

  const ringLights = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0x34d399 })
    );
    bulb.position.set(Math.cos(a) * 1.9, -0.1, Math.sin(a) * 1.9);
    ufo.add(bulb);
    ringLights.push(bulb);
  }
  ufo.position.set(0, 6.2, 0);
  scene.add(ufo);

  // Tractor beam cone
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.15, 6.4, 28, 1, true), beamMat);
  beam.position.set(0, -3.2, 0);
  ufo.add(beam);

  const spotLight = new THREE.PointLight(0x34d399, 6, 14);
  spotLight.position.set(0, -1.2, 0);
  ufo.add(spotLight);

  const winner = pawns.find((p) => p.isWin) || pawns[0];

  return {
    ufo,
    beam,
    pawns,
    winner,
    update(camera, t, nowSec, phase) {
      let targetX = 0;
      let targetZ = 0;
      if (phase === 'idle') {
        targetX = Math.sin(nowSec * 0.55) * 2.2;
        targetZ = Math.cos(nowSec * 0.42) * 1.8;
        beamMat.opacity = 0.14 + Math.sin(nowSec * 3) * 0.04;
      } else if (phase === 'running') {
        if (t < 0.72) {
          const sweep = t / 0.72;
          const speed = lerp(7.5, 2.2, sweep);
          const ang = sweep * Math.PI * 5 + Math.sin(nowSec * 1.4) * 0.2;
          targetX = Math.cos(ang) * 4.6 * Math.min(1, sweep * 3);
          targetZ = Math.sin(ang) * 4.6 * Math.min(1, sweep * 3);
          beamMat.opacity = 0.2 + Math.sin(nowSec * speed * 2) * 0.08;
        } else {
          const lockT = clamp01((t - 0.72) / 0.28);
          targetX = winner.baseX;
          targetZ = winner.baseZ;
          beamMat.opacity = lerp(0.22, 0.42, lockT);
          winner.mesh.position.y = easeOutCubic(lockT) * 2.4;
          winner.mesh.rotation.y = lockT * Math.PI * 4;
        }
      } else {
        targetX = winner.baseX;
        targetZ = winner.baseZ;
        beamMat.opacity = 0.36 + Math.sin(nowSec * 6) * 0.08;
        winner.mesh.position.y = 3.1 + Math.sin(nowSec * 4) * 0.16;
        winner.mesh.rotation.y = nowSec * 2.5;
      }

      if (phase !== 'running' || t < 0.72) {
        for (const p of pawns) {
          if (phase === 'idle' || p !== winner) {
            p.mesh.position.y = Math.max(0, Math.sin(nowSec * 2.4 + p.angle) * 0.04);
            p.mesh.rotation.y = 0;
          }
        }
      }

      ufo.position.x = lerp(ufo.position.x, targetX, 0.11);
      ufo.position.z = lerp(ufo.position.z, targetZ, 0.11);
      ufo.position.y = 5.05 + Math.sin(nowSec * 2.4) * 0.16;
      ufo.rotation.y = nowSec * 1.1;

      const camTarget = new THREE.Vector3();
      const lookAt = new THREE.Vector3();
      if (phase === 'reveal' || phase === 'done') {
        camTarget.set(winner.baseX * 1.15 + 4.4, 4.6, winner.baseZ * 1.15 + 8.4);
        lookAt.set(winner.baseX, 2.9, winner.baseZ);
      } else {
        camTarget.set(Math.sin(nowSec * 0.18) * 1.8, 5.3, 14.6);
        lookAt.set(ufo.position.x * 0.35, 2.55, ufo.position.z * 0.35);
      }
      camera.position.lerp(camTarget, 0.07);
      camera.lookAt(lookAt);
    }
  };
}

function createCapsule(hexColor, isWin, labelText) {
  const g = new THREE.Group();
  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: hexColor, roughness: 0.22, metalness: 0.08 })
  );
  bottom.castShadow = true;
  g.add(bottom);

  const top = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.62
    })
  );
  top.name = 'capTop';
  g.add(top);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.032, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.3 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  if (isWin) {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.6 })
    );
    core.name = 'winCore';
    g.add(core);
  }

  const label = makeNameSprite(
    labelText,
    isWin ? '#991b1b' : 'rgba(15,23,42,0.78)',
    '#ffffff',
    isWin ? '#fbbf24' : 'rgba(255,255,255,0.3)'
  );
  label.scale.set(1.9, 0.48, 1);
  label.position.set(0, 0.72, 0);
  label.visible = isWin;
  label.name = 'capLabel';
  g.add(label);

  return g;
}

function buildClawScene(scene, cast) {
  scene.background = new THREE.Color(0x1f1224);
  scene.fog = new THREE.FogExp2(0x1f1224, 0.025);

  const hemi = new THREE.HemisphereLight(0xfff7ed, 0x3b0764, 0.85);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfffbeb, 1.9);
  key.position.set(6, 12, 10);
  key.castShadow = true;
  scene.add(key);
  const warmFill = new THREE.PointLight(0xfbbf24, 4, 16);
  warmFill.position.set(0, 5.2, 2.2);
  scene.add(warmFill);

  // Arcade cabinet frame
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.12 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.5, 6.2), creamMat);
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 6.8, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.65 })
  );
  backWall.position.set(0, 3.2, -3.1);
  scene.add(backWall);

  for (const x of [-4.15, 4.15]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.8, 6.2), redMat);
    pillar.position.set(x, 3.2, 0);
    pillar.castShadow = true;
    scene.add(pillar);
  }
  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.9, 6.4),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.25, roughness: 0.3 })
  );
  marquee.position.set(0, 6.65, 0);
  scene.add(marquee);

  // Capsules pile
  const capsules = [];
  const capCount = Math.max(8, Math.min(18, Math.max(cast.length, 14)));
  for (let i = 0; i < capCount; i++) {
    const stu = cast[i % cast.length];
    const isWin = i === Math.floor(capCount / 2) || (i < cast.length && stu.isWin && !capsules.some((c) => c.isWin));
    const col = Math.floor(i % 5);
    const row = Math.floor(i / 5);
    const x = -2.6 + col * 1.3 + ((row % 2) * 0.45 - 0.2);
    const z = -1.6 + row * 1.05;
    const y = 0.42 + (row === 1 && col === 2 ? 0.52 : 0);
    const mesh = createCapsule(PALETTE[i % PALETTE.length], isWin, stu.label);
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.sin(i) * 0.4, i * 0.7, Math.cos(i) * 0.3);
    scene.add(mesh);
    capsules.push({ mesh, baseX: x, baseY: y, baseZ: z, isWin });
  }
  const winner = capsules.find((c) => c.isWin) || capsules[0];

  // Articulated 3-axis steel claw
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.22, 0.26), metalMat);
  rail.position.set(0, 5.85, 0);
  scene.add(rail);

  const gantry = new THREE.Group();
  gantry.position.set(0, 5.85, 0);
  scene.add(gantry);

  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.7), redMat);
  gantry.add(trolley);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 10), metalMat);
  cable.position.y = -0.5;
  gantry.add(cable);

  const head = new THREE.Group();
  head.position.y = -1.0;
  gantry.add(head);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.32, 14), metalMat);
  head.add(hub);

  const prongs = [];
  for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.09), metalMat);
    arm.position.set(0.32, -0.36, 0);
    arm.rotation.z = 0.24;
    pivot.add(arm);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), tipMat);
    tip.position.set(0.24, -0.7, 0);
    pivot.add(tip);
    head.add(pivot);
    prongs.push(pivot);
  }

  return {
    gantry,
    rail,
    cable,
    head,
    prongs,
    winner,
    update(camera, t, nowSec, phase) {
      let gx = 0;
      let gz = 0;
      let dropLen = 1.0;
      let openAngle = 0.35;
      const winLabel = winner.mesh.getObjectByName('capLabel');
      const winTop = winner.mesh.getObjectByName('capTop');

      if (phase === 'idle') {
        gx = Math.sin(nowSec * 0.9) * 2.2;
        gz = Math.cos(nowSec * 0.65) * 1.1;
        dropLen = 1.1;
        openAngle = 0.28;
        winner.mesh.position.set(winner.baseX, winner.baseY, winner.baseZ);
        if (winLabel) winLabel.visible = false;
        if (winTop) winTop.position.set(0, 0, 0);
      } else if (phase === 'running') {
        if (t < 0.42) {
          const p = t / 0.42;
          gx = lerp(Math.sin(p * Math.PI * 4) * 2.6, winner.baseX, Math.pow(p, 2));
          gz = lerp(Math.cos(p * Math.PI * 3) * 1.2, winner.baseZ, Math.pow(p, 2));
          dropLen = 1.1;
          openAngle = 0.48;
        } else if (t < 0.62) {
          const p = (t - 0.42) / 0.2;
          gx = winner.baseX;
          gz = winner.baseZ;
          dropLen = lerp(1.1, 5.1 - winner.baseY, easeInOutQuad(p));
          openAngle = lerp(0.48, 0.55, p);
        } else if (t < 0.72) {
          const p = (t - 0.62) / 0.1;
          gx = winner.baseX;
          gz = winner.baseZ;
          dropLen = 5.1 - winner.baseY;
          openAngle = lerp(0.55, -0.08, p);
        } else {
          const p = clamp01((t - 0.72) / 0.28);
          gx = lerp(winner.baseX, 0, easeInOutQuad(p));
          gz = lerp(winner.baseZ, 1.35, easeInOutQuad(p));
          dropLen = lerp(5.1 - winner.baseY, 2.3, easeOutCubic(p));
          openAngle = -0.08;
          winner.mesh.position.set(gx, 5.85 - dropLen - 0.75, gz);
          winner.mesh.rotation.z = Math.sin(nowSec * 6) * 0.08 * (1 - p);
        }
        if (winLabel) winLabel.visible = t > 0.85;
      } else {
        gx = 0;
        gz = 1.35;
        dropLen = 2.0;
        openAngle = 0.52;
        winner.mesh.position.set(0, 3.05 + Math.sin(nowSec * 3.2) * 0.1, 2.1);
        winner.mesh.rotation.set(0, nowSec * 1.4, 0);
        if (winTop) {
          winTop.position.set(0, easeOutBack(0.9) * 0.55, 0);
        }
        if (winLabel) {
          winLabel.visible = true;
          winLabel.position.set(0, 1.15, 0);
        }
      }

      gantry.position.set(gx, 5.85, gz);
      rail.position.z = gz;
      cable.scale.y = dropLen;
      cable.position.y = -dropLen / 2;
      head.position.y = -dropLen;
      for (const pv of prongs) {
        pv.children[0].rotation.z = openAngle;
      }

      const camTarget = phase === 'reveal' || phase === 'done'
        ? new THREE.Vector3(0, 3.65, 8.2)
        : new THREE.Vector3(Math.sin(nowSec * 0.25) * 0.8, 3.9, 11.4);
      const lookPos = phase === 'reveal' || phase === 'done'
        ? new THREE.Vector3(0, 3.05, 1.8)
        : new THREE.Vector3(0, 2.95, 0);
      camera.position.lerp(camTarget, 0.08);
      camera.lookAt(lookPos);
    }
  };
}

function buildSiamsiScene(scene, cast) {
  scene.background = new THREE.Color(0x2a0a0d);
  scene.fog = new THREE.FogExp2(0x2a0a0d, 0.028);

  const hemi = new THREE.HemisphereLight(0xfef3c7, 0x450a0a, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6e0, 2.0);
  key.position.set(5, 11, 9);
  key.castShadow = true;
  scene.add(key);
  const lantern = new THREE.PointLight(0xf59e0b, 7, 18);
  lantern.position.set(-4.2, 5.2, 2.4);
  scene.add(lantern);

  // Wooden altar table
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x5c2314, roughness: 0.55, metalness: 0.08 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 10), tableMat);
  table.position.set(0, -0.4, 0);
  table.receiveShadow = true;
  scene.add(table);

  // Decorative temple backdrop arch
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.78 });
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(16, 8, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.75 })
  );
  backWall.position.set(0, 3.6, -4.6);
  scene.add(backWall);

  // Ambient glowing lanterns on left & right
  for (const lx of [-4.2, 4.2]) {
    const lGroup = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.65, roughness: 0.4 })
    );
    body.scale.set(1, 1.25, 1);
    lGroup.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12), goldMat);
    cap.position.y = 0.68;
    lGroup.add(cap);
    lGroup.position.set(lx, 4.8, -2.5);
    scene.add(lGroup);
  }

  // Golden floating dust motes
  const dustPos = new Float32Array(70 * 3);
  for (let i = 0; i < 70; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 11;
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 5.8;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xfde68a, size: 0.1, transparent: true, opacity: 0.75 })
  );
  scene.add(dust);

  // Lacquered red & gold cylinder
  const cupGroup = new THREE.Group();
  const redLacquer = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.22, metalness: 0.25 });
  const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.88, 2.9, 28, 1, false), redLacquer);
  cupBody.position.y = 1.45;
  cupBody.castShadow = true;
  cupGroup.add(cupBody);
  const cupInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.18, 24),
    new THREE.MeshStandardMaterial({ color: 0x1c0808, roughness: 0.9 })
  );
  cupInner.position.y = 2.86;
  cupGroup.add(cupInner);
  for (const ry of [0.35, 1.45, 2.72]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(lerp(0.89, 1.05, ry / 2.9), 0.06, 10, 32), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    cupGroup.add(ring);
  }
  cupGroup.position.set(0, 0, 0);
  scene.add(cupGroup);

  // Bamboo sticks inside
  const stickMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.52 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const sticks = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const rad = 0.22 + (i % 3) * 0.22;
    const sg = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.6, 0.045), stickMat);
    shaft.position.y = 1.3;
    sg.add(shaft);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.35, 0.05), tipMat);
    tip.position.y = 2.48;
    sg.add(tip);
    sg.position.set(Math.cos(ang) * rad, 1.25, Math.sin(ang) * rad);
    sg.rotation.z = Math.cos(ang) * 0.14;
    sg.rotation.x = Math.sin(ang) * 0.14;
    cupGroup.add(sg);
    sticks.push({ mesh: sg, baseY: 1.25, phase: i * 0.85 });
  }

  // Winning golden fortune stick
  const winStu = cast.find((c) => c.isWin) || cast[0];
  const winStick = new THREE.Group();
  const winShaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 2.85, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.55 })
  );
  winShaft.position.y = 1.42;
  winShaft.castShadow = true;
  winStick.add(winShaft);
  const winTip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.08), redLacquer);
  winTip.position.y = 2.68;
  winStick.add(winTip);
  const winLabel = makeNameSprite(winStu.label, '#7f1d1d', '#fef3c7', '#fbbf24');
  winLabel.position.set(0, 1.8, 0.35);
  winLabel.scale.set(2.5, 0.62, 1);
  winLabel.visible = false;
  winStick.add(winLabel);
  winStick.position.set(0, 1.6, 0.2);
  scene.add(winStick);

  return {
    update(camera, t, nowSec, phase) {
      dust.rotation.y = nowSec * 0.05;
      if (phase === 'idle') {
        cupGroup.rotation.z = Math.sin(nowSec * 1.1) * 0.04;
        cupGroup.position.set(0, 0, 0);
        winStick.visible = false;
        winLabel.visible = false;
        for (const s of sticks) s.mesh.position.y = s.baseY + Math.sin(nowSec * 2 + s.phase) * 0.03;
      } else if (phase === 'running') {
        const shakeAmt = t < 0.72 ? (0.18 + Math.sin(t * Math.PI) * 0.14) : lerp(0.28, 0.04, (t - 0.72) / 0.28);
        cupGroup.rotation.z = Math.sin(nowSec * 26) * shakeAmt;
        cupGroup.rotation.x = 0.24 + Math.cos(nowSec * 20) * 0.09 * shakeAmt;
        cupGroup.position.y = Math.abs(Math.sin(nowSec * 18)) * 0.22 * (1 - t * 0.5);
        for (const s of sticks) {
          s.mesh.position.y = s.baseY + Math.abs(Math.sin(nowSec * 22 + s.phase)) * 0.42 * (1 - Math.max(0, t - 0.75));
        }
        if (t > 0.68) {
          const ep = clamp01((t - 0.68) / 0.32);
          winStick.visible = true;
          winStick.position.set(
            lerp(0, 1.95, easeOutCubic(ep)),
            lerp(2.7, 0.38, easeOutCubic(ep)) + Math.sin(ep * Math.PI) * 1.9,
            lerp(0.2, 2.25, easeOutCubic(ep))
          );
          winStick.rotation.set(lerp(-0.4, -Math.PI / 2, ep), 0, lerp(0.1, -0.35, ep));
          winLabel.visible = ep > 0.45;
          winLabel.rotation.set(0, 0, 0);
        } else {
          winStick.visible = false;
        }
      } else {
        cupGroup.rotation.set(0, 0, -0.06);
        cupGroup.position.set(-1.35, 0, -0.6);
        winStick.visible = true;
        winStick.position.set(0.85, 1.35 + Math.sin(nowSec * 2.8) * 0.12, 2.2);
        winStick.rotation.set(0, nowSec * 0.9, -0.18);
        winLabel.visible = true;
      }

      const camTarget = (phase === 'reveal' || phase === 'done')
        ? new THREE.Vector3(0.4, 2.9, 7.6)
        : new THREE.Vector3(Math.sin(nowSec * 0.22) * 0.8, 3.6, 8.8);
      const lookPos = (phase === 'reveal' || phase === 'done')
        ? new THREE.Vector3(0.3, 1.8, 1.2)
        : new THREE.Vector3(0, 2.0, 0);
      camera.position.lerp(camTarget, 0.08);
      camera.lookAt(lookPos);
    }
  };
}

function buildBalloonScene(scene, cast) {
  scene.background = new THREE.Color(0xc7ebff);
  scene.fog = new THREE.FogExp2(0xe0f2fe, 0.022);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x7dd3fc, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.9);
  sun.position.set(8, 14, 10);
  sun.castShadow = true;
  scene.add(sun);

  // Festive wooden stage floor
  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 9, 0.6, 40),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 })
  );
  stage.position.y = -0.3;
  stage.receiveShadow = true;
  scene.add(stage);

  // Decorative clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.95 + (j === 1 ? 0.35 : 0), 12, 10), cloudMat);
      puff.position.set((j - 1) * 0.9, j === 1 ? 0.25 : 0, 0);
      cg.add(puff);
    }
    cg.position.set(-10 + i * 4.2, 6.2 + (i % 2) * 1.4, -7.5 - (i % 3) * 1.5);
    scene.add(cg);
  }

  // Surrounding balloons
  const ringCount = Math.max(4, Math.min(8, cast.length));
  const sideBalloons = [];
  const strMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
  for (let i = 0; i < ringCount; i++) {
    const stu = cast[i];
    const ang = (i / ringCount) * Math.PI * 2;
    const bx = Math.cos(ang) * 4.2;
    const bz = Math.sin(ang) * 2.4 - 0.8;
    const g = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], roughness: 0.16, metalness: 0.08 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.72, 20, 16), bMat);
    sphere.scale.set(0.94, 1.15, 0.94);
    sphere.castShadow = true;
    g.add(sphere);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 8), bMat);
    knot.position.y = -0.84;
    g.add(knot);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.1, 6), strMat);
    string.position.y = -1.9;
    g.add(string);
    const lbl = makeNameSprite(stu.label, 'rgba(15,23,42,0.78)', '#ffffff', 'rgba(255,255,255,0.4)');
    lbl.scale.set(1.7, 0.42, 1);
    lbl.position.y = 1.18;
    g.add(lbl);
    g.position.set(bx, 2.8, bz);
    scene.add(g);
    sideBalloons.push({ mesh: g, baseY: 2.8, phase: i * 1.1 });
  }

  // Hero giant center balloon
  const winStu = cast.find((c) => c.isWin) || cast[0];
  const heroGroup = new THREE.Group();
  const heroMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.14, metalness: 0.08 });
  const heroBall = new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 22), heroMat);
  heroBall.scale.set(0.96, 1.12, 0.96);
  heroBall.castShadow = true;
  heroGroup.add(heroBall);
  const heroKnot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 10), heroMat);
  heroKnot.position.y = -1.3;
  heroGroup.add(heroKnot);
  heroGroup.position.set(0, 2.4, 0.8);
  scene.add(heroGroup);

  const heroLabel = makeNameSprite(winStu.label, '#9d174d', '#ffffff', '#fbbf24');
  heroLabel.scale.set(2.6, 0.65, 1);
  heroLabel.position.set(0, 2.6, 1.2);
  heroLabel.visible = false;
  scene.add(heroLabel);

  // Burst shards
  const shards = [];
  for (let i = 0; i < 28; i++) {
    const sm = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.16),
      new THREE.MeshBasicMaterial({ color: PALETTE[i % PALETTE.length], side: THREE.DoubleSide })
    );
    sm.visible = false;
    scene.add(sm);
    const phi = Math.random() * Math.PI * 2;
    const elev = (Math.random() - 0.3) * Math.PI;
    shards.push({
      mesh: sm,
      vx: Math.cos(phi) * Math.cos(elev) * (3 + Math.random() * 4),
      vy: Math.sin(elev) * 3.5 + 2.5,
      vz: Math.sin(phi) * Math.cos(elev) * (2.5 + Math.random() * 3),
      rx: Math.random() * 6,
      ry: Math.random() * 6
    });
  }

  return {
    update(camera, t, nowSec, phase) {
      for (const b of sideBalloons) {
        b.mesh.position.y = b.baseY + Math.sin(nowSec * 1.9 + b.phase) * 0.22;
        b.mesh.rotation.z = Math.sin(nowSec * 1.4 + b.phase) * 0.06;
      }

      if (phase === 'idle') {
        heroGroup.visible = true;
        heroGroup.scale.set(1, 1, 1);
        heroGroup.position.set(0, 2.45 + Math.sin(nowSec * 2.1) * 0.14, 0.8);
        heroMat.color.setHex(0xec4899);
        heroLabel.visible = false;
        for (const sh of shards) sh.mesh.visible = false;
      } else if (phase === 'running') {
        const swell = lerp(1.0, 2.05, easeInOutQuad(t));
        const pulse = Math.sin(nowSec * (6 + t * 24)) * 0.055 * t;
        heroGroup.visible = t < 0.94;
        heroGroup.scale.set(swell + pulse, swell - pulse * 0.6, swell + pulse);
        heroGroup.position.set(
          Math.sin(nowSec * 36) * 0.08 * t,
          2.55 + t * 0.65,
          0.8
        );
        heroMat.color.lerpColors(new THREE.Color(0xec4899), new THREE.Color(0xdc2626), t);
        heroLabel.visible = false;
        for (const sh of shards) sh.mesh.visible = false;
      } else {
        heroGroup.visible = false;
        heroLabel.visible = true;
        heroLabel.position.set(0, 2.75 + Math.sin(nowSec * 3.0) * 0.12, 1.3);
        const age = (nowSec * 0.9) % 2.4;
        for (const sh of shards) {
          sh.mesh.visible = true;
          sh.mesh.position.set(sh.vx * age * 0.55, 2.6 + sh.vy * age * 0.4 - 1.2 * age * age * 0.35, 0.8 + sh.vz * age * 0.5);
          sh.mesh.rotation.set(sh.rx * age, sh.ry * age, age * 2);
        }
      }

      const camTarget = (phase === 'reveal' || phase === 'done')
        ? new THREE.Vector3(0, 3.0, 9.2)
        : new THREE.Vector3(Math.sin(nowSec * 0.25) * 0.9, 3.3, 10.6);
      camera.position.lerp(camTarget, 0.08);
      camera.lookAt(0, 2.5, 0);
    }
  };
}

function buildCauldronScene(scene, cast) {
  scene.background = new THREE.Color(0x160c2e);
  scene.fog = new THREE.FogExp2(0x1e1140, 0.028);

  const hemi = new THREE.HemisphereLight(0xc4b5fd, 0x0f172a, 0.78);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfef3c7, 1.45);
  key.position.set(7, 11, 9);
  key.castShadow = true;
  scene.add(key);
  const brewGlow = new THREE.PointLight(0xa855f7, 7, 14);
  brewGlow.position.set(0, 2.8, 0.5);
  scene.add(brewGlow);

  // Stone alchemy floor
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(9.5, 10, 0.5, 36),
    new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.82 })
  );
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  scene.add(floor);

  // Cast-iron cauldron
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 });
  const pot = new THREE.Group();
  const belly = new THREE.Mesh(new THREE.SphereGeometry(2.05, 28, 20, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72), ironMat);
  belly.position.y = 1.65;
  belly.castShadow = true;
  pot.add(belly);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.2, 12, 32), ironMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 2.55;
  pot.add(rim);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.65, 10), ironMat);
    foot.position.set(Math.cos(a) * 1.15, 0.3, Math.sin(a) * 1.15);
    pot.add(foot);
  }
  scene.add(pot);

  // Glowing liquid surface
  const brewMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x7c3aed,
    emissiveIntensity: 0.65,
    roughness: 0.14
  });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(1.64, 32), brewMat);
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.y = 2.48;
  scene.add(liquid);

  // Rising bubbles
  const bubbles = [];
  for (let i = 0; i < 20; i++) {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.11 + (i % 4) * 0.04, 10, 8),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x34d399 : 0xc084fc, emissive: i % 2 === 0 ? 0x10b981 : 0x7c3aed, emissiveIntensity: 0.55, roughness: 0.1 })
    );
    const rad = Math.random() * 1.25;
    const ang = Math.random() * Math.PI * 2;
    b.position.set(Math.cos(ang) * rad, 2.5 + Math.random() * 2.2, Math.sin(ang) * rad);
    scene.add(b);
    bubbles.push({ mesh: b, speed: 0.8 + Math.random() * 1.2, offset: Math.random() * 3, baseX: Math.cos(ang) * rad, baseZ: Math.sin(ang) * rad });
  }

  // Orbiting potion flasks representing students
  const count = Math.max(4, Math.min(8, cast.length));
  const flasks = [];
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const g = new THREE.Group();
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 12),
      new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], emissive: PALETTE[i % PALETTE.length], emissiveIntensity: 0.25, roughness: 0.15, transparent: true, opacity: 0.88 })
    );
    g.add(bulb);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.34, 12), corkMat);
    neck.position.y = 0.42;
    g.add(neck);
    const lbl = makeNameSprite(stu.label, stu.isWin ? '#581c87' : 'rgba(15,23,42,0.8)', '#ffffff', stu.isWin ? '#fbbf24' : 'rgba(255,255,255,0.35)');
    lbl.scale.set(1.65, 0.42, 1);
    lbl.position.y = 0.85;
    g.add(lbl);
    scene.add(g);
    flasks.push({ mesh: g, angle: (i / count) * Math.PI * 2, isWin: !!stu.isWin });
  }

  // Winner hero floating badge
  const winStu = cast.find((c) => c.isWin) || cast[0];
  const heroLabel = makeNameSprite(winStu.label, '#4c1d95', '#fef3c7', '#fbbf24');
  heroLabel.scale.set(2.7, 0.68, 1);
  heroLabel.position.set(0, 4.15, 0.6);
  heroLabel.visible = false;
  scene.add(heroLabel);

  return {
    update(camera, t, nowSec, phase) {
      const spinRate = phase === 'running' ? lerp(1.1, 4.2, t) : 0.42;
      for (const f of flasks) {
        const a = f.angle + nowSec * spinRate;
        const rad = phase === 'running' ? lerp(4.1, 2.35, Math.pow(t, 1.5)) : 4.1;
        f.mesh.position.set(Math.cos(a) * rad, 2.1 + Math.sin(nowSec * 2.5 + f.angle) * 0.3, Math.sin(a) * rad * 0.85);
        f.mesh.rotation.z = phase === 'running' ? Math.sin(nowSec * 6 + f.angle) * 0.35 * t : 0;
      }

      for (const b of bubbles) {
        const h = ((nowSec * b.speed * (phase === 'running' ? 1.8 : 1.0) + b.offset) % 3.2);
        b.mesh.position.set(b.baseX + Math.sin(nowSec * 3 + b.offset) * 0.14, 2.52 + h, b.baseZ);
        const s = 1 - (h / 3.5) * 0.55;
        b.mesh.scale.set(s, s, s);
      }

      if (phase === 'running') {
        const hue = (nowSec * 0.35) % 1;
        brewGlow.color.setHSL(hue, 0.85, 0.58);
        brewMat.emissive.setHSL(hue, 0.85, 0.45);
        heroLabel.visible = false;
      } else if (phase === 'reveal' || phase === 'done') {
        brewGlow.color.setHex(0xfbbf24);
        brewMat.emissive.setHex(0xd97706);
        heroLabel.visible = true;
        heroLabel.position.set(0, 4.05 + Math.sin(nowSec * 3) * 0.14, 0.8);
      } else {
        brewGlow.color.setHex(0xa855f7);
        brewMat.emissive.setHex(0x7c3aed);
        heroLabel.visible = false;
      }

      const camTarget = (phase === 'reveal' || phase === 'done')
        ? new THREE.Vector3(0, 4.4, 8.8)
        : new THREE.Vector3(Math.sin(nowSec * 0.22) * 1.6, 5.2, 10.6);
      camera.position.lerp(camTarget, 0.08);
      camera.lookAt(0, 2.4, 0);
    }
  };
}

function buildBreakingScene(scene, cast) {
  scene.background = new THREE.Color(0x111827);
  scene.fog = new THREE.FogExp2(0x111827, 0.025);

  scene.add(new THREE.HemisphereLight(0xfef2f2, 0x1e3a8a, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(6, 10, 10);
  key.castShadow = true;
  scene.add(key);
  const redRim = new THREE.PointLight(0xef4444, 6, 16);
  redRim.position.set(-4.5, 4.5, 2.5);
  scene.add(redRim);

  // Curved newsroom floor & red ticker bar
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 10, 0.4, 40),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.4 })
  );
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  scene.add(floor);

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.2, 2.1),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.25, metalness: 0.35 })
  );
  desk.position.set(0, 0.6, 1.4);
  desk.castShadow = true;
  scene.add(desk);

  const ticker = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.55, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5, roughness: 0.25 })
  );
  ticker.position.set(0, 1.0, 2.55);
  scene.add(ticker);

  // Spinning news globe
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, wireframe: true, emissive: 0x1d4ed8, emissiveIntensity: 0.35 })
  );
  globe.position.set(0, 3.2, -3.2);
  scene.add(globe);

  // Orbiting TV monitor screens with student names
  const count = Math.max(4, Math.min(8, cast.length));
  const monitors = [];
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.1, 0.18),
      new THREE.MeshStandardMaterial({ color: stu.isWin ? 0xfbbf24 : 0x334155, roughness: 0.28, metalness: 0.5 })
    );
    g.add(frame);
    const lbl = makeNameSprite(
      stu.label,
      stu.isWin ? '#b91c1c' : '#0f172a',
      '#ffffff',
      stu.isWin ? '#fde047' : '#38bdf8'
    );
    lbl.scale.set(1.9, 0.48, 1);
    lbl.position.z = 0.15;
    g.add(lbl);
    scene.add(g);
    monitors.push({ mesh: g, angle: (i / count) * Math.PI * 2, isWin: !!stu.isWin });
  }
  const winner = monitors.find((m) => m.isWin) || monitors[0];

  // Flashing LIVE beacon
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), beaconMat);
  beacon.position.set(-4.2, 5.2, 0.2);
  scene.add(beacon);

  return {
    update(camera, t, nowSec, phase) {
      globe.rotation.y = nowSec * 0.45;
      beacon.visible = Math.sin(nowSec * 8) > -0.2;
      const speed = phase === 'running' ? lerp(1.0, 4.5, t) : 0.32;
      for (const m of monitors) {
        if ((phase === 'reveal' || phase === 'done') && m === winner) {
          m.mesh.position.set(0, 3.0 + Math.sin(nowSec * 3) * 0.08, 3.1);
          m.mesh.scale.set(1.38, 1.38, 1.38);
          m.mesh.rotation.y = Math.sin(nowSec * 1.6) * 0.08;
        } else {
          const a = m.angle + nowSec * speed;
          m.mesh.position.set(Math.cos(a) * 4.5, 2.75 + Math.sin(a * 2) * 0.28, Math.sin(a) * 2.2 - 0.6);
          m.mesh.scale.set(1, 1, 1);
          m.mesh.lookAt(0, 2.8, 10);
        }
      }
      camera.position.lerp(new THREE.Vector3(Math.sin(nowSec * 0.2) * 0.7, 3.2, (phase === 'reveal' || phase === 'done') ? 8.8 : 10.6), 0.08);
      camera.lookAt(0, 2.5, 0);
    }
  };
}

function buildDogScene(scene, cast) {
  scene.background = new THREE.Color(0xdbeafe);
  scene.fog = new THREE.FogExp2(0xeff6ff, 0.02);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x65a30d, 0.95));
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.9);
  sun.position.set(7, 13, 9);
  sun.castShadow = true;
  scene.add(sun);

  // Sunny lawn
  const lawn = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 11.4, 0.5, 40),
    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.86 })
  );
  lawn.position.y = -0.25;
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Spinning prize wheel lying on a wooden stand
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 2.65, -1.6);
  const wheelCount = Math.max(4, Math.min(8, cast.length));
  for (let i = 0; i < wheelCount; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.24, 10, 1, false, (i / wheelCount) * Math.PI * 2, (Math.PI * 2) / wheelCount),
      new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], roughness: 0.35 })
    );
    seg.rotation.x = Math.PI / 2;
    seg.castShadow = true;
    wheelGroup.add(seg);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.36, 18),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3 })
  );
  hub.rotation.x = Math.PI / 2;
  wheelGroup.add(hub);
  scene.add(wheelGroup);

  // Cute 3D naughty dog!
  const dog = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 0.72), fur);
  body.position.y = 0.72;
  body.castShadow = true;
  dog.add(body);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.6), cream);
  belly.position.set(0, 0.48, 0);
  dog.add(belly);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.64), fur);
  head.position.set(0.86, 1.05, 0);
  head.castShadow = true;
  dog.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.34), cream);
  snout.position.set(1.24, 0.94, 0);
  dog.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), dark);
  nose.position.set(1.4, 0.98, 0);
  dog.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 6), fur);
    ear.position.set(0.76, 1.46, s * 0.22);
    dog.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), dark);
    eye.position.set(1.19, 1.14, s * 0.16);
    dog.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.55, 8), fur);
  tail.position.set(-0.78, 1.05, 0);
  tail.rotation.z = 0.7;
  tail.name = 'dogTail';
  dog.add(tail);
  const legs = [];
  for (const lx of [-0.45, 0.45]) {
    for (const lz of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.2), fur);
      leg.position.set(lx, 0.26, lz);
      dog.add(leg);
      legs.push(leg);
    }
  }
  const winStu = cast.find((c) => c.isWin) || cast[0];
  const stolenTag = makeNameSprite(winStu.label, '#92400e', '#fef3c7', '#fbbf24');
  stolenTag.scale.set(2.3, 0.58, 1);
  stolenTag.position.set(1.65, 1.35, 0.2);
  stolenTag.visible = false;
  dog.add(stolenTag);
  dog.position.set(-8, 0, 1.8);
  scene.add(dog);

  return {
    update(camera, t, nowSec, phase) {
      if (phase === 'idle') {
        wheelGroup.rotation.z = nowSec * 0.25;
        dog.position.set(-2.6, 0, 2.2);
        dog.rotation.y = -0.35;
        stolenTag.visible = false;
      } else if (phase === 'running') {
        wheelGroup.rotation.z = nowSec * lerp(8.5, 0.8, t);
        if (t < 0.5) {
          dog.position.set(lerp(-7.5, -2.5, t / 0.5), 0, 2.0);
          stolenTag.visible = false;
        } else {
          const dt = (t - 0.5) / 0.5;
          dog.position.set(lerp(-2.5, 0.4, easeOutCubic(dt)), Math.abs(Math.sin(nowSec * 14)) * 0.25, lerp(2.0, 2.4, dt));
          stolenTag.visible = dt > 0.28;
        }
        dog.rotation.y = 0.2;
      } else {
        dog.position.set(-0.2, Math.abs(Math.sin(nowSec * 6)) * 0.14, 2.6);
        dog.rotation.y = Math.sin(nowSec * 1.4) * 0.25;
        stolenTag.visible = true;
      }
      tail.rotation.z = 0.7 + Math.sin(nowSec * 14) * 0.35;
      legs.forEach((l, idx) => {
        l.rotation.z = phase === 'running' ? Math.sin(nowSec * 18 + idx * Math.PI) * 0.45 : 0;
      });
      camera.position.lerp(new THREE.Vector3(0, 3.3, (phase === 'reveal' || phase === 'done') ? 8.2 : 10.2), 0.08);
      camera.lookAt(0, 2.0, 0);
    }
  };
}

function buildBsodScene(scene, cast) {
  scene.background = new THREE.Color(0x0b1528);
  scene.fog = new THREE.FogExp2(0x0b1528, 0.025);

  scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.8));
  const screenGlow = new THREE.PointLight(0x3b82f6, 6, 14);
  screenGlow.position.set(0, 2.8, 2.5);
  scene.add(screenGlow);

  // Desk
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  desk.position.y = -0.25;
  scene.add(desk);

  // Chunky retro 3D monitor
  const mon = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 3.8, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
  );
  bezel.position.y = 2.4;
  mon.add(bezel);
  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.55, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 })
  );
  stand.position.y = 0.28;
  mon.add(stand);

  const screenMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.8), screenMat);
  screen.position.set(0, 2.45, 1.02);
  mon.add(screen);
  scene.add(mon);

  const winStu = cast.find((c) => c.isWin) || cast[0];
  const errSprite = makeNameSprite('ERROR 404!', '#0078d7', '#ffffff', '#e0f2fe');
  errSprite.scale.set(2.5, 0.65, 1);
  errSprite.position.set(0, 2.5, 1.35);
  errSprite.visible = false;
  scene.add(errSprite);

  const winSprite = makeNameSprite(winStu.label, '#0284c7', '#ffffff', '#fbbf24');
  winSprite.scale.set(2.8, 0.72, 1);
  winSprite.position.set(0, 2.55, 1.7);
  winSprite.visible = false;
  scene.add(winSprite);

  // Floating glitch cubes
  const cubes = [];
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x38bdf8 : 0xfbbf24, emissive: 0x0284c7, emissiveIntensity: 0.4 })
    );
    c.visible = false;
    scene.add(c);
    cubes.push({ mesh: c, angle: (i / 12) * Math.PI * 2 });
  }

  return {
    update(camera, t, nowSec, phase) {
      if (phase === 'idle') {
        screenMat.color.setHex(0x0ea5e9);
        screenGlow.color.setHex(0x38bdf8);
        mon.rotation.set(0, Math.sin(nowSec * 0.4) * 0.1, 0);
        errSprite.visible = false;
        winSprite.visible = false;
        cubes.forEach((c) => { c.mesh.visible = false; });
      } else if (phase === 'running') {
        if (t > 0.35 && t < 0.85) {
          screenMat.color.setHex(0x0078d7);
          screenGlow.color.setHex(0x0078d7);
          errSprite.visible = true;
          winSprite.visible = false;
          mon.rotation.z = Math.sin(nowSec * 30) * 0.05;
          cubes.forEach((c) => {
            c.mesh.visible = true;
            const a = c.angle + nowSec * 3;
            c.mesh.position.set(Math.cos(a) * 3.6, 2.4 + Math.sin(a * 2) * 1.2, 1.1);
            c.mesh.rotation.set(nowSec * 4, nowSec * 3, 0);
          });
        } else {
          screenMat.color.setHex(t >= 0.85 ? 0x10b981 : 0x0ea5e9);
          errSprite.visible = false;
          winSprite.visible = t >= 0.85;
          mon.rotation.z = 0;
        }
      } else {
        screenMat.color.setHex(0x10b981);
        screenGlow.color.setHex(0xfbbf24);
        errSprite.visible = false;
        winSprite.visible = true;
        winSprite.position.set(0, 2.6 + Math.sin(nowSec * 3) * 0.12, 2.0);
        mon.rotation.set(0, Math.sin(nowSec * 0.8) * 0.08, 0);
        cubes.forEach((c) => {
          c.mesh.visible = true;
          const a = c.angle + nowSec * 1.2;
          c.mesh.position.set(Math.cos(a) * 3.8, 2.5 + Math.sin(a) * 1.4, 0.8);
          c.mesh.rotation.set(nowSec * 1.5, nowSec * 1.2, 0);
        });
      }
      camera.position.lerp(new THREE.Vector3(0, 2.9, (phase === 'reveal' || phase === 'done') ? 8.2 : 9.6), 0.08);
      camera.lookAt(0, 2.3, 0);
    }
  };
}

function buildBlackoutScene(scene, cast) {
  scene.background = new THREE.Color(0x04070d);
  scene.fog = new THREE.FogExp2(0x04070d, 0.04);

  const ambient = new THREE.HemisphereLight(0x94a3b8, 0x020617, 0.25);
  scene.add(ambient);
  const ceiling = new THREE.DirectionalLight(0xfffbeb, 0.1);
  ceiling.position.set(0, 12, 6);
  scene.add(ceiling);

  // Dark floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Glowing pairs of blinking eyes
  const count = Math.max(4, Math.min(8, cast.length));
  const eyePairs = [];
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const row = Math.floor(i / 4);
    const col = i % 4;
    const x = -3.6 + col * 2.4;
    const z = -1.6 + row * 2.6;
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), eyeMat);
      ew.position.set(s * 0.24, 1.35, 0);
      g.add(ew);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pupilMat);
      ep.position.set(s * 0.24, 1.35, 0.15);
      g.add(ep);
    }
    const lbl = makeNameSprite(stu.label, stu.isWin ? '#065f46' : 'rgba(15,23,42,0.8)', '#ffffff', stu.isWin ? '#34d399' : 'rgba(255,255,255,0.35)');
    lbl.scale.set(1.8, 0.45, 1);
    lbl.position.set(0, 2.05, 0);
    lbl.visible = false;
    g.add(lbl);
    g.position.set(x, 0, z);
    scene.add(g);
    eyePairs.push({ mesh: g, lbl, x, z, isWin: !!stu.isWin, phase: i * 1.4 });
  }
  const winner = eyePairs.find((e) => e.isWin) || eyePairs[0];

  // Sweeping flashlight beam cone
  const torchMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const torch = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.2, 22, 1, true), torchMat);
  torch.position.set(0, 3.1, 0);
  scene.add(torch);
  const torchLight = new THREE.PointLight(0x6ee7b7, 7, 10);
  torchLight.position.set(0, 2.4, 0.6);
  scene.add(torchLight);

  return {
    update(camera, t, nowSec, phase) {
      let tx = 0;
      let tz = 0;
      if (phase === 'idle') {
        tx = Math.sin(nowSec * 0.9) * 3.4;
        tz = Math.cos(nowSec * 0.6) * 1.5;
        ceiling.intensity = 0.12;
        ambient.intensity = 0.28;
        scene.background.setHex(0x04070d);
        eyePairs.forEach((e) => { e.lbl.visible = false; });
      } else if (phase === 'running') {
        if (t < 0.78) {
          tx = Math.sin(nowSec * 4.2) * 3.8;
          tz = Math.cos(nowSec * 3.1) * 1.8;
          ceiling.intensity = 0.08;
          ambient.intensity = 0.2;
          eyePairs.forEach((e) => { e.lbl.visible = false; });
        } else {
          tx = winner.x;
          tz = winner.z;
          winner.lbl.visible = true;
        }
      } else {
        tx = winner.x;
        tz = winner.z;
        ceiling.intensity = 1.65;
        ambient.intensity = 0.9;
        scene.background.setHex(0x0f172a);
        eyePairs.forEach((e) => { e.lbl.visible = e === winner; });
      }
      torch.position.set(tx, 3.0, tz);
      torchLight.position.set(tx, 2.2, tz + 0.5);
      eyePairs.forEach((e) => {
        const blink = Math.sin(nowSec * 2.2 + e.phase) > 0.94 ? 0.15 : 1;
        e.mesh.scale.y = blink;
      });
      camera.position.lerp(new THREE.Vector3(0, 4.2, (phase === 'reveal' || phase === 'done') ? 8.2 : 9.8), 0.08);
      camera.lookAt(0, 1.3, 0);
    }
  };
}

function buildMeteorScene(scene, cast) {
  scene.background = new THREE.Color(0x1e1326);
  scene.fog = new THREE.FogExp2(0x1e1326, 0.025);

  scene.add(new THREE.HemisphereLight(0xfed7aa, 0x1e293b, 0.78));
  const sun = new THREE.DirectionalLight(0xffedd5, 1.35);
  sun.position.set(8, 12, 8);
  sun.castShadow = true;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 10.4, 0.5, 40),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
  );
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  scene.add(ground);

  const count = Math.max(4, Math.min(8, cast.length));
  const pawns = [];
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const ang = (i / count) * Math.PI * 2;
    const x = Math.cos(ang) * 4.2;
    const z = Math.sin(ang) * 2.6;
    const g = new THREE.Group();
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.4, 1.0, 16),
      new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], roughness: 0.35 })
    );
    b.position.y = 0.5;
    b.castShadow = true;
    g.add(b);
    const h = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.45 })
    );
    h.position.y = 1.2;
    g.add(h);
    const lbl = makeNameSprite(stu.label, stu.isWin ? '#9a3412' : 'rgba(15,23,42,0.8)', '#ffffff', stu.isWin ? '#fbbf24' : 'rgba(255,255,255,0.35)');
    lbl.scale.set(1.8, 0.45, 1);
    lbl.position.y = 1.88;
    g.add(lbl);
    g.position.set(x, 0, z);
    scene.add(g);
    pawns.push({ mesh: g, x, z, isWin: !!stu.isWin });
  }
  const winner = pawns.find((p) => p.isWin) || pawns[0];
  const decoy = pawns.find((p) => !p.isWin) || pawns[0];

  // Fiery 3D meteor
  const meteor = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.75, 1),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 0.65, roughness: 0.65 })
  );
  meteor.add(rock);
  const mGlow = new THREE.PointLight(0xf97316, 7, 14);
  meteor.add(mGlow);
  meteor.position.set(0, 6.5, 0);
  scene.add(meteor);

  // Shockwave ring
  const shock = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.72, 28),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  shock.rotation.x = -Math.PI / 2;
  shock.position.y = 0.05;
  scene.add(shock);

  return {
    update(camera, t, nowSec, phase) {
      rock.rotation.x = nowSec * 2.2;
      rock.rotation.y = nowSec * 1.8;
      if (phase === 'idle') {
        meteor.position.set(Math.sin(nowSec * 0.6) * 2.2, 5.4 + Math.sin(nowSec * 2) * 0.25, 0);
        shock.material.opacity = 0;
      } else if (phase === 'running') {
        if (t < 0.55) {
          const p = t / 0.55;
          meteor.position.set(lerp(3.5, decoy.x, p), lerp(7.5, 1.5, easeInOutQuad(p)), lerp(-2, decoy.z, p));
          shock.material.opacity = 0;
        } else {
          const p = (t - 0.55) / 0.45;
          meteor.position.set(
            lerp(decoy.x, winner.x, p),
            lerp(1.5, 1.85, p) + Math.sin(p * Math.PI) * 3.6,
            lerp(decoy.z, winner.z, p)
          );
          shock.position.set(decoy.x, 0.05, decoy.z);
          shock.scale.setScalar(1 + p * 3.2);
          shock.material.opacity = Math.max(0, 0.85 * (1 - p));
        }
      } else {
        meteor.position.set(winner.x, 2.55 + Math.sin(nowSec * 3) * 0.16, winner.z);
        shock.position.set(winner.x, 0.05, winner.z);
        const s = 1 + ((nowSec * 1.5) % 2.5);
        shock.scale.setScalar(s);
        shock.material.opacity = Math.max(0, 0.65 - s * 0.2);
      }
      camera.position.lerp(new THREE.Vector3(0, 5.0, (phase === 'reveal' || phase === 'done') ? 9.5 : 12.2), 0.07);
      camera.lookAt(0, 1.6, 0);
    }
  };
}

function buildGhostScene(scene, cast) {
  scene.background = new THREE.Color(0x141530);
  scene.fog = new THREE.FogExp2(0x141530, 0.028);

  scene.add(new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 0.8));
  const moon = new THREE.DirectionalLight(0xe0e7ff, 1.4);
  moon.position.set(6, 12, 8);
  moon.castShadow = true;
  scene.add(moon);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(9.5, 10, 0.45, 36),
    new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.78 })
  );
  floor.position.y = -0.22;
  floor.receiveShadow = true;
  scene.add(floor);

  const count = Math.max(4, Math.min(8, cast.length));
  const ghosts = [];
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.02 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let i = 0; i < count; i++) {
    const stu = cast[i];
    const g = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), sheetMat);
    head.position.y = 1.6;
    head.castShadow = true;
    g.add(head);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 1.35, 16), sheetMat);
    drape.position.y = 0.95;
    drape.castShadow = true;
    g.add(drape);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeMat);
      eye.scale.set(1, 1.35, 0.5);
      eye.position.set(s * 0.2, 1.62, 0.5);
      g.add(eye);
    }
    const lbl = makeNameSprite(stu.label, stu.isWin ? '#3730a3' : 'rgba(15,23,42,0.82)', '#ffffff', stu.isWin ? '#fbbf24' : 'rgba(255,255,255,0.35)');
    lbl.scale.set(2.0, 0.5, 1);
    lbl.position.y = 2.55;
    lbl.visible = false;
    g.add(lbl);
    scene.add(g);
    ghosts.push({ mesh: g, lbl, angle: (i / count) * Math.PI * 2, isWin: !!stu.isWin, idx: i });
  }
  const winner = ghosts.find((g) => g.isWin) || ghosts[0];

  return {
    update(camera, t, nowSec, phase) {
      const rate = phase === 'running' ? lerp(1.0, 4.8, t) : 0.45;
      for (const gh of ghosts) {
        if (phase === 'idle') {
          const a = gh.angle + nowSec * rate;
          gh.mesh.position.set(Math.cos(a) * 3.8, Math.sin(nowSec * 2.4 + gh.idx) * 0.22, Math.sin(a) * 2.1);
          gh.lbl.visible = false;
        } else if (phase === 'running') {
          const a = gh.angle + nowSec * rate;
          const fadeLift = (t > 0.55 && gh !== winner) ? Math.max(0, (t - 0.55 - gh.idx * 0.04) * 14) : 0;
          gh.mesh.position.set(
            Math.cos(a) * lerp(3.8, gh === winner ? 0 : 4.2, Math.max(0, (t - 0.55) / 0.45)),
            fadeLift + Math.sin(nowSec * 3.5 + gh.idx) * 0.18,
            Math.sin(a) * lerp(2.1, gh === winner ? 1.5 : 2.1, Math.max(0, (t - 0.55) / 0.45))
          );
          gh.lbl.visible = gh === winner && t > 0.85;
        } else {
          if (gh === winner) {
            gh.mesh.position.set(0, 0.45 + Math.sin(nowSec * 3) * 0.18, 1.5);
            gh.lbl.visible = true;
          } else {
            gh.mesh.position.y = 12;
            gh.lbl.visible = false;
          }
        }
      }
      camera.position.lerp(new THREE.Vector3(0, 3.8, (phase === 'reveal' || phase === 'done') ? 8.2 : 10.6), 0.08);
      camera.lookAt(0, 1.6, 0);
    }
  };
}

class Randomizer3DEngine {
  constructor() {
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.timer = null;
    this.activeMode = null;
    this.controller = null;
    this.canvas = null;
    this.supported = null;
  }

  supportsMode(mode) {
    return SUPPORTED_MODES.has(mode);
  }

  isSupported() {
    if (this.supported !== null) return this.supported;
    if (typeof window === 'undefined' || !window.WebGLRenderingContext) {
      this.supported = false;
      return false;
    }
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.supported = false;
        return false;
      }
      const probe = document.createElement('canvas');
      const ok = !!(probe.getContext('webgl2') || probe.getContext('webgl'));
      this.supported = ok;
      return ok;
    } catch {
      this.supported = false;
      return false;
    }
  }

  ensureRenderer(canvas) {
    if (this.renderer && this.canvas === canvas) return true;
    this.dispose();
    if (!this.isSupported()) return false;
    try {
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 120);
      this.camera.position.set(0, 5, 11);
      this.timer = new THREE.Timer();
      this.timer.connect(document);
      this.resize();
      return true;
    } catch {
      this.supported = false;
      return false;
    }
  }

  resize() {
    if (!this.renderer || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 640));
    const h = Math.max(220, Math.round(rect.height || 360));
    this.renderer.setSize(w, h, false);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  resetScene() {
    if (this.scene) {
      disposeObjectTree(this.scene);
      this.scene = null;
    }
    this.controller = null;
    this.activeMode = null;
  }

  buildForMode(mode, cast, seedOffset) {
    this.resetScene();
    this.scene = new THREE.Scene();
    const safeCast = Array.isArray(cast) && cast.length
      ? cast
      : [{ label: 'นักเรียน 1', isWin: true }, { label: 'นักเรียน 2', isWin: false }];
    if (mode === 'duck') this.controller = buildDuckScene(this.scene, safeCast, seedOffset || 0);
    else if (mode === 'ufo') this.controller = buildUfoScene(this.scene, safeCast);
    else if (mode === 'claw') this.controller = buildClawScene(this.scene, safeCast);
    else if (mode === 'siamsi') this.controller = buildSiamsiScene(this.scene, safeCast);
    else if (mode === 'balloon') this.controller = buildBalloonScene(this.scene, safeCast);
    else if (mode === 'cauldron') this.controller = buildCauldronScene(this.scene, safeCast);
    else if (mode === 'breaking') this.controller = buildBreakingScene(this.scene, safeCast);
    else if (mode === 'dog') this.controller = buildDogScene(this.scene, safeCast);
    else if (mode === 'bsod') this.controller = buildBsodScene(this.scene, safeCast);
    else if (mode === 'blackout') this.controller = buildBlackoutScene(this.scene, safeCast);
    else if (mode === 'meteor') this.controller = buildMeteorScene(this.scene, safeCast);
    else if (mode === 'ghost') this.controller = buildGhostScene(this.scene, safeCast);
    this.activeMode = mode;
  }

  renderFrame(canvas, mode, payload) {
    if (!this.supportsMode(mode)) return false;
    if (!this.ensureRenderer(canvas)) return false;
    if (this.activeMode !== mode || !this.scene || !this.controller || payload.sceneDirty) {
      this.buildForMode(mode, payload.cast, payload.seedOffset);
      this.resize();
    }
    this.timer.update();
    const nowSec = this.timer.getElapsed();
    this.controller.update(this.camera, clamp01(payload.t || 0), nowSec, payload.phase || 'idle');
    this.renderer.render(this.scene, this.camera);
    return true;
  }

  dispose() {
    this.resetScene();
    if (this.timer) {
      this.timer.dispose();
      this.timer = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.canvas = null;
  }
}

window.AcademicRandomizer3D = new Randomizer3DEngine();
