import * as THREE from 'three';
import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';

const MODEL_PRESETS = {
  hq: {
    url: './assets/gsp_ugm_hq_box.ply',
    label: 'gsp_ugm_hq_box.ply · 1,581,352 splats (HQ)',
    camPos: [-1.1, -1.55, 3.9],
    lookAt: [0, -0.30, 0],
    alphaThreshold: 10,
  },
  raw: {
    url: '../data/drone_scene/exports/gsp_ugm_20000.ply',
    label: 'gsp_ugm_20000.ply · RAW MENTAH (180 MB)',
    camPos: [-1.0, -0.4, 5.1],
    lookAt: [0.13, 0.85, 1.19],
    alphaThreshold: 1,
  },
  'raw-hq': {
    url: '../data/drone_scene/exports/gsp_ugm_hq_30000.ply',
    label: 'gsp_ugm_hq_30000.ply · RAW HQ MENTAH (643 MB)',
    camPos: [-1.0, -0.4, 5.1],
    lookAt: [0.13, 0.85, 1.19],
    alphaThreshold: 1,
  },
};

const modelKey = new URLSearchParams(window.location.search).get('model') || 'hq';
const activeModel = MODEL_PRESETS[modelKey] || MODEL_PRESETS.hq;
const SPLAT_URL = activeModel.url;

const viewportEl = document.getElementById('viewport');
const loaderEl = document.getElementById('loader');
const progressBarEl = document.getElementById('progress-bar');
const progressTextEl = document.getElementById('progress-text');
const fpsBadgeEl = document.getElementById('fps-badge');
const gamepadBadgeEl = document.getElementById('gamepad-badge');
const brandSubEl = document.querySelector('.brand-sub');
if (brandSubEl) brandSubEl.textContent = activeModel.label;

const btnModel = document.getElementById('btn-model');
const btnNight = document.getElementById('btn-night');
const btnSnow = document.getElementById('btn-snow');
const btnOrbit = document.getElementById('btn-orbit');
const btnMono = document.getElementById('btn-mono');
const btnReset = document.getElementById('btn-reset');
const btnTop = document.getElementById('btn-top');
const btnStreet = document.getElementById('btn-street');

if (btnModel) {
  const isRaw = modelKey === 'raw' || modelKey === 'raw-hq';
  btnModel.textContent = isRaw ? 'MODEL: RAW' : 'MODEL: FINAL';
  btnModel.classList.toggle('active', isRaw);
  btnModel.addEventListener('click', () => {
    const nextUrl = new URL(window.location.href);
    if (isRaw) {
      nextUrl.searchParams.delete('model');
    } else {
      nextUrl.searchParams.set('model', 'raw');
    }
    window.location.href = nextUrl.toString();
  });
}

// Shared Three.js scene for Night Mode elements (stars, moon, streetlamps)
const threeScene = new THREE.Scene();

// Initialize GaussianSplats3D Viewer
const viewer = new GaussianSplats3D.Viewer({
  threeScene,
  rootElement: viewportEl,
  cameraUp: [0, -1, 0],
  initialCameraPosition: activeModel.camPos,
  initialCameraLookAt: activeModel.lookAt,
  sharedMemoryForWorkers: false,
  gpuAcceleratedSort: false,
  dynamicScene: false,
  sphericalHarmonicsDegree: 0,
  antialiased: true,
});

// Load the selected PLY model
viewer.addSplatScene(SPLAT_URL, {
  splatAlphaRemovalThreshold: activeModel.alphaThreshold,
  showLoadingUI: false,
  onProgress: (percent, message) => {
    const pct = Math.min(100, Math.max(0, Math.round(percent)));
    progressBarEl.style.width = `${pct}%`;
    progressTextEl.textContent = message ? `${pct}% — ${message}` : `${pct}% — ${activeModel.label}`;
  },
})
  .then(() => {
    progressBarEl.style.width = '100%';
    loaderEl.classList.add('hidden');
    if (viewer.controls) {
      viewer.controls.enableDamping = true;
      viewer.controls.dampingFactor = 0.06;
      viewer.controls.minDistance = 1.0;
      viewer.controls.maxDistance = 18.0;
      viewer.controls.maxPolarAngle = Math.PI * 0.49;
    }
    patchSplatNightShader();
    viewer.start();
  })
  .catch((err) => {
    console.error(err);
    progressTextEl.textContent = `Gagal memuat model: ${err?.message || err}`;
  });

// Camera helper
function setCamera(pos, lookAt) {
  if (!viewer.camera || !viewer.controls) return;
  viewer.camera.position.set(...pos);
  viewer.controls.target.set(...lookAt);
  viewer.controls.update();
}

const [lx, ly, lz] = activeModel.lookAt;
btnReset.addEventListener('click', () => setCamera(activeModel.camPos, activeModel.lookAt));
btnTop.addEventListener('click', () => setCamera([lx, ly - 8.5, lz + 0.01], [lx, ly + 0.3, lz]));
btnStreet.addEventListener('click', () => setCamera([lx, ly - 0.55, lz + 3.3], activeModel.lookAt));

// Monochrome toggle (off by default so GSP renders in original color)
let isMono = false;
btnMono.addEventListener('click', () => {
  isMono = !isMono;
  viewportEl.classList.toggle('monochrome', isMono);
  btnMono.classList.toggle('active', isMono);
  btnMono.textContent = isMono ? 'MONOCHROME: ON' : 'MONOCHROME: OFF';
});

// --- Night Mode: Starfield, Moon & Streetlamps ---
function createRadialTexture(stops) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const nightGroup = new THREE.Group();
nightGroup.visible = false;
threeScene.add(nightGroup);

// 1. Starfield dome (remember: -Y is UP in this scene)
const starCount = 950;
const starPositions = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starPalette = [
  new THREE.Color('#ffffff'),
  new THREE.Color('#cfe4ff'),
  new THREE.Color('#ffe8bd'),
];

for (let i = 0; i < starCount; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(Math.random() * 0.92 + 0.05); // upper sky dome
  const radius = 16 + Math.random() * 14;
  starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = -radius * Math.cos(phi) + 0.6; // -Y is up
  starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

  const c = starPalette[i % starPalette.length];
  const brightness = 0.65 + Math.random() * 0.35;
  starColors[i * 3] = c.r * brightness;
  starColors[i * 3 + 1] = c.g * brightness;
  starColors[i * 3 + 2] = c.b * brightness;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

const starTexture = createRadialTexture([
  [0, 'rgba(255,255,255,1)'],
  [0.28, 'rgba(255,255,255,0.85)'],
  [0.65, 'rgba(200,225,255,0.22)'],
  [1, 'rgba(0,0,0,0)'],
]);

const starMaterial = new THREE.PointsMaterial({
  size: 0.28,
  map: starTexture,
  vertexColors: true,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const starField = new THREE.Points(starGeo, starMaterial);
nightGroup.add(starField);

// 2. Moon sprite
const moonTexture = createRadialTexture([
  [0, 'rgba(255, 252, 240, 1)'],
  [0.18, 'rgba(255, 246, 214, 0.95)'],
  [0.36, 'rgba(210, 228, 255, 0.25)'],
  [1, 'rgba(0, 0, 0, 0)'],
]);
const moonSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: moonTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
moonSprite.position.set(6.8, -10.5, -14.5);
moonSprite.scale.set(2.8, 2.8, 1);
nightGroup.add(moonSprite);

// 3. Real-time 3D Night & GSP Interior Lighting injected into the Splat Vertex Shader
let nightUniforms = null;

function patchSplatNightShader() {
  const mat = viewer.splatMesh?.material;
  if (!mat || !mat.vertexShader || mat.userData._nightPatched) return;

  const vs = mat.vertexShader;
  const mainMatch = vs.match(/void\s+main\s*\(\s*\)/);
  const lastBraceIdx = vs.lastIndexOf('}');
  const centerVar = vs.includes('splatCenter')
    ? 'splatCenter'
    : vs.includes('sampledCenter')
    ? 'sampledCenter'
    : null;

  if (!mainMatch || lastBraceIdx === -1 || !centerVar || !vs.includes('vColor')) {
    console.warn('Splat shader structure unexpected; skipping night shader patch.', {
      hasMain: !!mainMatch,
      centerVar,
      hasVColor: vs.includes('vColor'),
    });
    return;
  }

  const mainIdx = mainMatch.index;

  nightUniforms = {
    uNightAmount: { value: isNight ? 1.0 : 0.0 },
    uNightTime: { value: 0.0 },
    uSnowAmount: { value: isSnow ? 1.0 : 0.0 },
  };
  mat.uniforms.uNightAmount = nightUniforms.uNightAmount;
  mat.uniforms.uNightTime = nightUniforms.uNightTime;
  mat.uniforms.uSnowAmount = nightUniforms.uSnowAmount;

  const uniformDecl = `
uniform float uNightAmount;
uniform float uNightTime;
uniform float uSnowAmount;
`;

  const lightingSnippet = `
  if (uSnowAmount > 0.001) {
    vec3 sp = ${centerVar}.xyz;
    vec3 sRgb = vColor.rgb;
    // Crisp winter cool shift
    vec3 winterRgb = sRgb * vec3(0.92, 0.96, 1.05) + vec3(0.02, 0.03, 0.05);

    // Organic patchy snow dusting on upper Joglo roof, ridges, and tree tops (-Y is up)
    float n1 = sin(sp.x * 9.2 + sp.z * 6.4) * cos(sp.z * 10.8 - sp.x * 5.6) * 0.5 + 0.5;
    float n2 = sin(sp.x * 24.0 - sp.z * 21.0 + sp.y * 14.0) * 0.5 + 0.5;
    float patchNoise = mix(n1, n2, 0.38);

    // Higher roof surfaces catch thicker snow; lower foliage/ground get lighter frost
    float roofFrost = smoothstep(-0.06, -0.58, sp.y) * smoothstep(0.18, 0.78, patchNoise);
    float groundFrost = smoothstep(0.35, 0.85, patchNoise) * 0.28;
    float snowCover = clamp(roofFrost * 0.78 + groundFrost, 0.0, 0.82);

    vec3 snowColor = vec3(0.91, 0.95, 0.99);
    vec3 snowResult = mix(winterRgb, snowColor, snowCover);
    vColor.rgb = mix(sRgb, snowResult, uSnowAmount);
  }

  if (uNightAmount > 0.001) {
    vec3 baseRgb = vColor.rgb;
    // Deep twilight/night ambient (keeps upper roof & foliage dark blue-tinted)
    vec3 nightBase = baseRgb * vec3(0.18, 0.24, 0.39);

    // Shield upper roof tiles so interior light stays under the eaves & inside GSP
    vec3 p = ${centerVar}.xyz;
    float roofMask = smoothstep(-0.44, -0.12, p.y);
    float luma = dot(baseRgb, vec3(0.299, 0.587, 0.114));
    // White walls, stairs & lattice catch warm interior light softly; foliage stays muted
    float wallBoost = mix(0.45, 1.32, smoothstep(0.18, 0.65, luma));

    float lightSum = 0.0;

    // 8 evenly distributed warm perimeter lights around all 4 sides of GSP veranda/corridors
    vec3 l0 = vec3(-0.95, 0.05,  0.52); // front-left
    vec3 l1 = vec3( 0.00, 0.08,  0.62); // front-center
    vec3 l2 = vec3( 0.95, 0.05,  0.52); // front-right
    vec3 l3 = vec3( 1.05, 0.05,  0.00); // right wing
    vec3 l4 = vec3( 0.90, 0.05, -0.52); // back-right
    vec3 l5 = vec3( 0.00, 0.06, -0.62); // back-center
    vec3 l6 = vec3(-0.90, 0.05, -0.52); // back-left
    vec3 l7 = vec3(-1.05, 0.05,  0.00); // left wing

    lightSum += 1.0 / (1.0 + dot(p - l0, p - l0) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l1, p - l1) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l2, p - l2) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l3, p - l3) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l4, p - l4) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l5, p - l5) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l6, p - l6) * 5.6);
    lightSum += 1.0 / (1.0 + dot(p - l7, p - l7) * 5.6);

    float shimmer = 0.98 + 0.02 * sin(uNightTime * 1.6);
    float warmIntensity = min(lightSum * 0.68, 1.35) * roofMask * wallBoost * shimmer;

    // Warm 2700K tungsten amber-gold lighting without washed-out additive lift
    vec3 warmLight = baseRgb * vec3(1.44, 0.76, 0.20) * warmIntensity;

    // Soft filmic highlight roll-off so bright walls stay rich gold instead of clipping white
    vec3 combined = nightBase + warmLight;
    vec3 nightFinal = combined / (vec3(1.0) + combined * 0.35);

    vColor.rgb = mix(baseRgb, nightFinal, uNightAmount);
  }
`;

  mat.vertexShader =
    vs.slice(0, mainIdx) +
    uniformDecl +
    vs.slice(mainIdx, lastBraceIdx) +
    lightingSnippet +
    vs.slice(lastBraceIdx);

  mat.userData._nightPatched = true;
  mat.needsUpdate = true;
}

let isNight = false;
let nightBlend = 0;

btnNight.addEventListener('click', () => {
  isNight = !isNight;
  nightGroup.visible = isNight;
  threeScene.background = isNight ? new THREE.Color(0x07152e) : null;
  viewportEl.classList.toggle('night', isNight);
  btnNight.classList.toggle('active', isNight);
  btnNight.textContent = isNight ? 'NIGHT: ON' : 'NIGHT: OFF';
});

// --- Winter 3D Snowfall (THREE.Points) ---
const snowCount = 2200;
const snowPositions = new Float32Array(snowCount * 3);
const snowSpeeds = new Float32Array(snowCount);
const snowPhases = new Float32Array(snowCount);

for (let i = 0; i < snowCount; i++) {
  snowPositions[i * 3] = (Math.random() - 0.5) * 11.0;
  snowPositions[i * 3 + 1] = -4.5 + Math.random() * 6.7; // -Y is up, +Y is down
  snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 10.5;
  snowSpeeds[i] = 0.006 + Math.random() * 0.009;
  snowPhases[i] = Math.random() * Math.PI * 2;
}

const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

const snowTexture = createRadialTexture([
  [0, 'rgba(255, 255, 255, 1)'],
  [0.35, 'rgba(240, 248, 255, 0.85)'],
  [0.72, 'rgba(220, 236, 255, 0.25)'],
  [1, 'rgba(0, 0, 0, 0)'],
]);

const snowMaterial = new THREE.PointsMaterial({
  size: 0.065,
  map: snowTexture,
  transparent: true,
  opacity: 0.0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

const snowField = new THREE.Points(snowGeo, snowMaterial);
snowField.visible = false;
threeScene.add(snowField);

let isSnow = false;
let snowBlend = 0;

btnSnow.addEventListener('click', () => {
  isSnow = !isSnow;
  if (isSnow) snowField.visible = true;
  btnSnow.classList.toggle('active', isSnow);
  btnSnow.textContent = isSnow ? 'SNOW: ON' : 'SNOW: OFF';
});

let isOrbit = false;
btnOrbit.addEventListener('click', () => {
  isOrbit = !isOrbit;
  if (viewer.controls) {
    viewer.controls.autoRotate = isOrbit;
    viewer.controls.autoRotateSpeed = 1.6;
  }
  btnOrbit.classList.toggle('active', isOrbit);
  btnOrbit.textContent = isOrbit ? 'ORBIT: ON' : 'ORBIT: OFF';
});

// WASD keyboard movement + FPS + Gamepad status loop
const keys = new Set();
window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));

let frames = 0;
let lastFpsTime = performance.now();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();

function loop() {
  requestAnimationFrame(loop);

  const targetNight = isNight ? 1.0 : 0.0;
  if (Math.abs(nightBlend - targetNight) > 0.001) {
    nightBlend += (targetNight - nightBlend) * 0.12;
  } else {
    nightBlend = targetNight;
  }

  const targetSnow = isSnow ? 1.0 : 0.0;
  if (Math.abs(snowBlend - targetSnow) > 0.001) {
    snowBlend += (targetSnow - snowBlend) * 0.08;
  } else {
    snowBlend = targetSnow;
  }

  if (nightUniforms) {
    nightUniforms.uNightAmount.value = nightBlend;
    nightUniforms.uSnowAmount.value = snowBlend;
    if (nightBlend > 0.001) {
      nightUniforms.uNightTime.value = performance.now() * 0.001;
    }
  }

  if (snowBlend > 0.002) {
    snowField.visible = true;
    snowMaterial.opacity = snowBlend * (isNight ? 0.78 : 0.9);
    const t = performance.now() * 0.001;
    const posAttr = snowGeo.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      arr[idx + 1] += snowSpeeds[i]; // fall downward (+Y)
      arr[idx] += Math.sin(t * 0.9 + snowPhases[i]) * 0.0022;
      arr[idx + 2] += Math.cos(t * 0.7 + snowPhases[i]) * 0.0018;
      if (arr[idx + 1] > 2.2) {
        arr[idx + 1] = -4.5;
        arr[idx] = (Math.random() - 0.5) * 11.0;
        arr[idx + 2] = (Math.random() - 0.5) * 10.5;
      }
    }
    posAttr.needsUpdate = true;
  } else if (snowField.visible) {
    snowField.visible = false;
  }

  if (isNight) {
    const t = performance.now() * 0.001;
    starField.rotation.y = t * 0.004;
    starMaterial.opacity = 0.88 + Math.sin(t * 1.8) * 0.08;
  }

  // Keyboard WASD pan/move
  if (viewer.camera && viewer.controls && keys.size > 0) {
    const speed = 0.08;
    viewer.camera.getWorldDirection(forward);
    right.crossVectors(forward, viewer.camera.up).normalize();

    const delta = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) delta.addScaledVector(forward, speed);
    if (keys.has('KeyS') || keys.has('ArrowDown')) delta.addScaledVector(forward, -speed);
    if (keys.has('KeyD') || keys.has('ArrowRight')) delta.addScaledVector(right, speed);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) delta.addScaledVector(right, -speed);

    if (delta.lengthSq() > 0) {
      viewer.camera.position.add(delta);
      viewer.controls.target.add(delta);
      viewer.controls.update();
    }
  }

  // FPS counter
  frames++;
  const now = performance.now();
  if (now - lastFpsTime >= 500) {
    const fps = Math.round((frames * 1000) / (now - lastFpsTime));
    fpsBadgeEl.textContent = `${fps} FPS`;
    frames = 0;
    lastFpsTime = now;

    // Check steering wheel / gamepad connection
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads.length > 0) {
      gamepadBadgeEl.textContent = `WHEEL: CONNECTED`;
      gamepadBadgeEl.classList.add('connected');
    } else {
      gamepadBadgeEl.textContent = `WHEEL: STANDBY`;
      gamepadBadgeEl.classList.remove('connected');
    }
  }
}

requestAnimationFrame(loop);
