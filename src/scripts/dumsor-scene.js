// The kelewele corner in 3D. It opens as a white sketch, fills with paint, and
// is softened into brushstrokes by a filter over the whole frame.
import * as THREE from 'three';

const NOISE = /* glsl */`
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

const LANTERN = new THREE.Vector3(1.22, 1.28, 0.35);
const CANDLE = new THREE.Vector3(-1.55, 3.05, -1.25);

export function startDumsor(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); } catch { return null; }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene(), lines = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 80);

  const shared = {
    uFill: { value: 0 }, uPower: { value: 0 }, uTime: { value: 0 },
    uTorch: { value: new THREE.Vector3(0, -50, 0) },
    uLantern: { value: LANTERN }, uCandle: { value: CANDLE }
  };
  const materials = new Map();
  // glow: 0 lit by the scene, 1 always shines, 2 shines only with the power on
  const paint = (color, glow = 0) => {
    const key = color + glow;
    if (!materials.has(key)) materials.set(key, new THREE.ShaderMaterial({
      uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uGlow: { value: glow } },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        varying vec3 vWorld, vNormal2;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor, uTorch, uLantern, uCandle;
        uniform float uFill, uPower, uTime, uGlow;
        varying vec3 vWorld, vNormal2;
        ${NOISE}
        vec3 lamp(vec3 at, vec3 tint, float reach) {
          vec3 to = at - vWorld; float d = length(to);
          float facing = 0.35 + 0.65 * abs(dot(normalize(to), vNormal2));
          return tint * facing * pow(max(0.0, 1.0 - d / reach), 2.0);
        }
        void main() {
          // paint arrives in blotches, spreading out from the lantern
          float arrive = noise(vWorld * 2.2) * 0.45 + min(length(vWorld - uLantern), 10.0) * 0.075; // even the sky gets painted
          if (arrive > uFill * 1.25) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          float stroke = noise(vec3(vWorld.x * 5.0, vWorld.y * 17.0, vWorld.z * 5.0) + noise(vWorld * 3.0) * 2.5);
          vec3 base = uColor * (0.68 + 0.64 * stroke);
          float flicker = 0.92 + 0.08 * sin(uTime * 11.0) * sin(uTime * 7.3);
          vec3 light = vec3(0.045, 0.06, 0.14);
          light += lamp(uLantern, vec3(3.4, 1.7, 0.55), 3.8) * flicker;
          light += lamp(uCandle, vec3(2.2, 1.2, 0.4), 1.5) * flicker;
          light += lamp(uTorch, vec3(1.7, 1.55, 1.2), 2.4);
          light = mix(light, vec3(1.12, 1.02, 0.9) * (0.75 + 0.25 * abs(vNormal2.y + vNormal2.z)), uPower);
          vec3 col = base * light;
          if (uGlow > 0.5) {
            float on = uGlow > 1.5 ? uPower : 1.0;
            col = mix(col, uColor * (0.85 + 0.3 * stroke), on);
          }
          gl_FragColor = vec4(col, 1.0);
        }`
    }));
    return materials.get(key);
  };

  const add = (geometry, color, [x, y, z], { rot = [0, 0, 0], scale = [1, 1, 1], glow = 0, sketch = true } = {}) => {
    const mesh = new THREE.Mesh(geometry, paint(color, glow));
    mesh.position.set(x, y, z); mesh.rotation.set(...rot); mesh.scale.set(...scale);
    mesh.userData.sketch = sketch;
    scene.add(mesh);
    return mesh;
  };
  const box = (w, h, d, color, at, o) => add(new THREE.BoxGeometry(w, h, d), color, at, o);
  const ball = (r, color, at, o) => add(new THREE.SphereGeometry(r, 14, 10), color, at, o);
  const tube = (top, bottom, h, color, at, o) => add(new THREE.CylinderGeometry(top, bottom, h, 14), color, at, o);
  // a limb from one point to another
  const limb = (a, b, r, color) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), mid = from.clone().add(to).multiplyScalar(0.5);
    const mesh = add(new THREE.CapsuleGeometry(r, from.distanceTo(to), 4, 8), color, mid.toArray());
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  };

  // sky, ground, road
  add(new THREE.SphereGeometry(40, 20, 12), '#3b3470', [0, 0, 0], { glow: 1, sketch: false });
  box(30, 0.2, 14, '#a45a36', [0, -0.1, 0], { sketch: false });
  box(30, 0.02, 2.2, '#4a4650', [0, 0.01, 3.6]);

  // the store behind her
  box(5.4, 4.2, 0.5, '#d79b45', [-0.2, 2.1, -1.8]);
  box(5.9, 0.16, 1.2, '#9a4232', [-0.2, 4.3, -1.55], { rot: [0.28, 0, 0] });
  for (let x = -3; x < 2.7; x += 0.3) box(0.05, 0.06, 1.2, '#6f2c24', [x, 4.4, -1.55], { rot: [0.28, 0, 0], sketch: false });
  box(0.95, 2.1, 0.08, '#2f7470', [1.5, 1.05, -1.52]);
  for (let y = 0.4; y < 2; y += 0.4) box(0.8, 0.05, 0.04, '#1d504d', [1.5, y, -1.47]);
  box(2.5, 0.42, 0.08, '#23528f', [0.2, 2.45, -1.5]);
  const sign = document.createElement('canvas');
  sign.width = 512; sign.height = 80;
  const s = sign.getContext('2d');
  s.fillStyle = '#fff1cc'; s.font = '800 52px system-ui, sans-serif'; s.textAlign = 'center'; s.fillText('GOD IS GOOD', 256, 58);
  // upstairs window: a student and one candle
  box(1.35, 1.2, 0.08, '#40282a', [-1.8, 3.15, -1.52]);
  box(1.15, 1.0, 0.04, '#7a4a2c', [-1.8, 3.15, -1.46]);
  limb([-1.95, 2.75, -1.38], [-1.95, 3.05, -1.38], 0.16, '#e9e4da');
  ball(0.15, '#5a3422', [-1.9, 3.34, -1.36]);
  ball(0.155, '#1c1210', [-1.93, 3.4, -1.38], { scale: [1, 0.75, 1] });
  limb([-1.85, 2.98, -1.3], [-1.68, 2.74, -1.22], 0.05, '#5a3422'); // arm over the book
  box(0.34, 0.03, 0.2, '#f6efe0', [-1.68, 2.66, -1.2], { rot: [0.35, -0.2, 0] });
  tube(0.035, 0.035, 0.3, '#f4eddc', [-1.55, 2.82, -1.35]);
  ball(0.06, '#ffc04a', [-1.55, 3.03, -1.35], { scale: [1, 1.7, 1], glow: 1 });
  box(0.06, 1.0, 0.04, '#40282a', [-1.8, 3.15, -1.3]);
  box(1.5, 0.1, 0.3, '#6a4030', [-1.8, 2.55, -1.4]);

  // neighbours down the street, windows dead until the power returns
  [[-4.6, 3.4, -2.6, '#4f8f84'], [4.1, 4.6, -2.8, '#8a6a9c'], [6.7, 3.2, -2.2, '#b8604c'], [-7.2, 4.4, -3, '#5d6890']].forEach(([x, h, z, c]) => {
    box(2.2, h, 1, c, [x, h / 2, z]);
    box(2.5, 0.15, 1.3, '#6a3a30', [x, h + 0.06, z]);
    for (const dx of [-0.5, 0.5]) for (let y = 1.1; y < h - 0.4; y += 1.2) box(0.55, 0.65, 0.04, '#ffd07a', [x + dx, y, z + 0.52], { glow: 2 });
  });
  tube(0.07, 0.09, 6.5, '#3a2a26', [2.75, 3.25, -0.9]);
  box(1.1, 0.09, 0.09, '#3a2a26', [2.75, 6.1, -0.9]);

  // her stool, and the seller
  tube(0.3, 0.26, 0.5, '#6b4528', [-0.45, 0.25, 0]);
  tube(0.28, 0.46, 0.75, '#c63e38', [-0.45, 0.72, 0.02]);
  limb([-0.45, 0.9, 0], [-0.42, 1.35, 0.04], 0.23, '#c63e38');
  for (const x of [-0.63, -0.27]) { limb([x, 0.62, 0.05], [x, 0.62, 0.55], 0.12, '#c63e38'); limb([x, 0.58, 0.55], [x, 0.08, 0.62], 0.065, '#5a3422'); box(0.15, 0.07, 0.28, '#2a2020', [x, 0.05, 0.7]); }
  limb([-0.2, 1.42, 0.05], [0.05, 1.1, 0.25], 0.07, '#5a3422');
  limb([0.05, 1.1, 0.25], [0.42, 1.18, 0.38], 0.055, '#5a3422');
  limb([-0.68, 1.42, 0.05], [-0.8, 1.05, 0.2], 0.07, '#5a3422');
  limb([-0.8, 1.05, 0.2], [-0.55, 0.85, 0.5], 0.055, '#5a3422');
  tube(0.07, 0.08, 0.14, '#5a3422', [-0.41, 1.62, 0.05]);
  ball(0.2, '#5a3422', [-0.4, 1.84, 0.07], { scale: [0.92, 1.1, 0.95] });
  for (const x of [-0.46, -0.33]) ball(0.018, '#120c0a', [x, 1.87, 0.255], { sketch: false });
  box(0.09, 0.022, 0.02, '#7a2a24', [-0.395, 1.755, 0.25], { sketch: false });
  ball(0.21, '#e8b13a', [-0.41, 1.99, 0.03], { scale: [1.08, 0.72, 1.05] });
  ball(0.11, '#e8b13a', [-0.33, 2.13, 0.02], { scale: [1.3, 0.8, 0.9] });
  limb([0.42, 1.18, 0.38], [0.66, 1.0, 0.4], 0.018, '#b9b4ac'); // ladle

  // table, pan, kelewele, lantern
  box(1.5, 0.08, 0.8, '#7a4e2c', [0.8, 0.78, 0.4]);
  for (const [x, z] of [[0.12, 0.08], [1.48, 0.08], [0.12, 0.72], [1.48, 0.72]]) box(0.08, 0.76, 0.08, '#4f321d', [x, 0.39, z]);
  tube(0.38, 0.28, 0.14, '#33303a', [0.65, 0.89, 0.42]);
  let n = 3;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 55; i++) {
    const a = rnd() * 7, r = Math.sqrt(rnd()) * 0.31;
    box(0.09, 0.07, 0.09, ['#d8761f', '#a8451a', '#e99a2c'][i % 3], [0.65 + Math.cos(a) * r, 0.95 + rnd() * 0.05, 0.42 + Math.sin(a) * r], { rot: [rnd(), rnd() * 3, rnd()], sketch: i < 18 });
  }
  // a few pieces tossed up and stopped in mid-air
  const tossed = Array.from({ length: 7 }, (_, i) => {
    const mesh = box(0.085, 0.07, 0.085, '#e08424', [0.45 + i * 0.07, 1.25 + Math.sin((i / 6) * Math.PI) * 0.3, 0.45 + rnd() * 0.1], { rot: [rnd() * 3, rnd() * 3, rnd()] });
    mesh.userData.home = mesh.position.y;
    return mesh;
  });
  box(0.22, 0.05, 0.22, '#4a4038', [1.22, 0.85, 0.35]);
  tube(0.085, 0.1, 0.32, '#ffd58a', [1.22, 1.03, 0.35], { glow: 1 });
  tube(0.05, 0.13, 0.1, '#4a4038', [1.22, 1.24, 0.35]);
  add(new THREE.TorusGeometry(0.13, 0.012, 6, 20, Math.PI), '#4a4038', [1.22, 1.24, 0.35]);

  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.36), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sign), transparent: true, opacity: 0 }));
  signMesh.position.set(0.2, 2.45, -1.45);
  scene.add(signMesh);

  // sparks off the oil, hanging still
  const sparkPos = [];
  for (let i = 0; i < 70; i++) sparkPos.push(0.65 + (rnd() - 0.5) * 0.7, 1.05 + rnd() * rnd() * 0.9, 0.42 + (rnd() - 0.5) * 0.5);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: '#ffd08a', size: 0.022, transparent: true }));
  scene.add(sparks);

  // ---- the sketch: every edge, drawn in order from the lantern outwards
  scene.updateMatrixWorld(true);
  const points = [], order = [], v = new THREE.Vector3();
  scene.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.userData.sketch) return;
    const edges = new THREE.EdgesGeometry(mesh.geometry, 24).attributes.position;
    for (let i = 0; i < edges.count; i += 2) {
      let at = 0;
      for (let k = 0; k < 2; k++) {
        v.fromBufferAttribute(edges, i + k).applyMatrix4(mesh.matrixWorld);
        if (k === 0) at = Math.min(1, v.distanceTo(LANTERN) / 9);
        points.push(v.x, v.y, v.z); order.push(at + k * 0.02);
      }
    }
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  lineGeo.setAttribute('order', new THREE.Float32BufferAttribute(order, 1));
  const lineUniforms = { uDraw: { value: 0 }, uFade: { value: 1 } };
  lines.add(new THREE.LineSegments(lineGeo, new THREE.ShaderMaterial({
    uniforms: lineUniforms, transparent: true, depthTest: false,
    vertexShader: 'attribute float order; varying float vOrder; void main() { vOrder = order; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uDraw, uFade; varying float vOrder; void main() { if (vOrder > uDraw) discard; gl_FragColor = vec4(0.93, 0.91, 0.86, 0.75 * uFade); }'
  })));

  // ---- the brush: each pixel takes the calmest patch beside it
  const target = new THREE.WebGLRenderTarget(2, 2);
  const filter = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: target.texture }, uTexel: { value: new THREE.Vector2() } },
    depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 uv = vUv + (vec2(noise(vec3(vUv * 90.0, 1.0)), noise(vec3(vUv * 90.0, 5.0))) - 0.5) * uTexel * 4.5;
        vec3 best = vec3(0.0); float low = 1e5;
        for (int q = 0; q < 4; q++) {
          vec2 dir = vec2(q == 0 || q == 2 ? -1.0 : 1.0, q < 2 ? -1.0 : 1.0);
          vec3 sum = vec3(0.0), sq = vec3(0.0);
          for (int x = 0; x < 3; x++) for (int y = 0; y < 3; y++) {
            vec3 c = texture2D(uMap, uv + dir * vec2(x, y) * uTexel).rgb;
            sum += c; sq += c * c;
          }
          sum /= 9.0;
          float spread = dot(abs(sq / 9.0 - sum * sum), vec3(1.0));
          if (spread < low) { low = spread; best = sum; }
        }
        gl_FragColor = vec4(best, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const flat = new THREE.Scene();
  flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), filter));
  const flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    target.setSize(w * ratio, h * ratio);
    filter.uniforms.uTexel.value.set(1 / (w * ratio), 1 / (h * ratio));
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // ---- the walk: wide street, the seller, over the pan, up to the window
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const from = new THREE.CatmullRomCurve3([V(0.3, 2.5, 10.5), V(1.9, 1.9, 5), V(1.0, 2.15, 2.3), V(-0.9, 2.6, 2.8), V(-1.35, 3.3, 2.3)]);
  const look = new THREE.CatmullRomCurve3([V(0.2, 1.9, 0), V(0.2, 1.35, 0), V(0.55, 0.95, 0.3), V(-0.8, 2.2, -0.6), V(-1.75, 3.1, -1.5)]);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let touching = false, walk = 0, shown = 0, born = null, poweredAt = null, aimIn = 0;

  const frame = (now) => {
    born ??= now;
    const age = calm ? 20 : (now - born) / 1000;
    const since = poweredAt == null ? -1 : Math.max(0, now - poweredAt) / 1000;
    shared.uTime.value = calm ? 0 : now / 1000;
    lineUniforms.uDraw.value = Math.max(0, (age - 0.8) / 2.6) * 1.05;
    shared.uFill.value = Math.min(1, Math.max(0, (age - 2.8) / 3));
    lineUniforms.uFade.value = 1 - Math.min(1, Math.max(0, (age - 4.5) / 2));
    signMesh.material.opacity = Math.max(0, Math.min(1, age - 5)) * (since > 0.5 ? 1 : 0.35);
    sparks.material.opacity = shared.uFill.value;
    shared.uPower.value = since < 0 ? 0 : since < 0.12 || (since > 0.28 && since < 0.4) ? 0.7 : since < 0.55 ? 0.05 : Math.min(1, (since - 0.55) * 2.5);

    // once the light is back, step away and watch the street wake
    if (since > 0.9) walk = 0;
    shown += (walk - shown) * (since > 0.9 ? 0.022 : 0.07);
    camera.position.copy(from.getPoint(shown));
    camera.lookAt(look.getPoint(shown));

    // the torch lights whatever is under the finger
    if (touching && aimIn-- <= 0) {
      aimIn = 3;
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(scene.children.filter((o) => o.isMesh && o.geometry.type !== 'SphereGeometry'))[0];
      if (hit) shared.uTorch.value.copy(hit.point).addScaledVector(raycaster.ray.direction, -0.8);
    }

    // time starts again: the pieces land and the sparks rise
    const fall = Math.max(0, since - 0.6);
    for (const piece of tossed) piece.position.y = Math.max(0.98, piece.userData.home - 2.2 * fall * fall);
    if (fall > 0 && !calm) {
      const p = sparkGeo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, 1.05 + ((p.getY(i) - 1.05 + 0.004 + (i % 5) * 0.001) % 0.9));
      p.needsUpdate = true;
    }

    renderer.setRenderTarget(target); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(flat, flatCamera);
    renderer.autoClear = false; renderer.render(lines, camera); renderer.autoClear = true;
    api.onFrame?.({ age, since, progress: shown });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const api = {
    onFrame: null,
    walkBy(amount) { walk = Math.min(1, Math.max(0, walk + amount)); },
    aim(x, y) { pointer.set(x, y); touching = true; },
    powerBack() { poweredAt = performance.now(); }
  };
  return api;
}
