// A whole evening you scroll through. Everything on screen is worked out from how far down the
// page you are (plus the clock for flames and steam), so scrolling up runs it backwards.
import * as THREE from 'three';
import { buildCity, GAP } from './city.js';

const LAMPS = 8;
const at = (x, y, z, tx, ty, tz) => ({ eye: new THREE.Vector3(x, y, z), look: new THREE.Vector3(tx, ty, tz) });
const stop = (i, text, x = 0) => ({ ...at(i * GAP + x + 0.5, 2.5, 8.9, i * GAP + x, 1.35, -0.6), text });

export const STOPS = [
  { ...at(34, 27, 34, 46, 1, -24), text: 'Accra. 19:14.' },
  { ...at(52, 24, 32, 54, 1, -22), text: 'Then the light went off.' },
  stop(0, 'Auntie keeps frying. Her lantern is the shop sign now.'),
  stop(1, 'Her exam is on Monday. The candle has one hour.'),
  stop(2, 'Half a haircut.'),
  stop(3, 'The fish has until morning.'),
  stop(4, 'Three dresses due Saturday. The machine is quiet.'),
  stop(5, 'One generator. Thirty phones.'),
  stop(6, 'Too hot to sleep indoors.'),
  { ...at(7 * GAP + 1, 5.4, 17, 7 * GAP, 1.2, 2), text: 'No traffic lights. Somebody has to stand there.' },
  stop(8, 'One house has a generator. Everyone can hear it.'),
  stop(9, 'Second half. No television.'),
  { ...at(108, 17, 30, 80, 2, -28), text: 'Everyone is waiting for the same thing.' },
  { ...at(60, 25, 34, 56, 1, -22), text: 'Light! The whole city shouts at once.' }
];

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function startDumsor(canvas, onFrame) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { return false; }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const shared = {
    uTime: { value: 0 }, uOff: { value: 0 }, uBack: { value: 0 },
    uAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 1)) },
    uTint: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) }
  };
  // The dark spreads out from one corner of town, and later the light comes back the same way.
  const POWER = /* glsl */`
    float powered(vec3 w) {
      float far = distance(w.xz, vec2(150.0, -60.0)) + noise(floor(w.xz / 9.0)) * 22.0;
      return max(step(uOff, far), step(far, uBack));
    }`;
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 colour; attribute float kind;
      varying vec3 vWorld, vNormal2, vColour; varying float vKind;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal);
        vColour = colour; vKind = kind;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uOff, uBack;
      uniform vec4 uAt[${LAMPS}]; uniform vec3 uTint[${LAMPS}];
      varying vec3 vWorld, vNormal2, vColour; varying float vKind;
      ${NOISE}
      ${POWER}
      void main() {
        float on = powered(vWorld);
        // brush marks that follow the walls
        float stroke = noise(vec2((vWorld.x + vWorld.z) * 3.2, vWorld.y * 13.0 + noise(vWorld.xz * 2.5) * 2.5));
        float dab = noise(vWorld.xy * 4.0 + vWorld.z * 3.0);
        vec3 base = vColour * (0.72 + 0.4 * stroke + 0.2 * dab);
        vec3 colour;
        if (vKind > 1.5) colour = vColour * (1.15 + 0.1 * sin(uTime * 9.0 + vWorld.x * 7.0));
        else if (vKind > 0.5) colour = mix(vColour * 0.07 + vec3(0.01, 0.012, 0.03), vColour * (0.95 + 0.15 * dab), on);
        else {
          float up = 0.75 + 0.25 * vNormal2.y + 0.18 * max(0.0, vNormal2.z);
          vec3 light = mix(vec3(0.27, 0.34, 0.66), vec3(0.62, 0.5, 0.46), on) * up;
          light += on * vec3(0.5, 0.3, 0.08) * (1.0 - smoothstep(0.0, 5.0, vWorld.y)) * 0.6;
          for (int i = 0; i < ${LAMPS}; i++) {
            vec3 to = uAt[i].xyz - vWorld; float d = length(to);
            float face = 0.4 + 0.6 * max(0.0, dot(to / max(d, 0.001), gl_FrontFacing ? vNormal2 : -vNormal2));
            light += uTint[i] * face * pow(max(0.0, 1.0 - d / uAt[i].w), 2.0) * (1.0 - on * 0.7);
          }
          colour = base * light;
        }
        // the far city sinks into the blue of the night
        float haze = smoothstep(30.0, 130.0, distance(vWorld, cameraPosition));
        colour = mix(colour, mix(vec3(0.07, 0.09, 0.22), vec3(0.2, 0.13, 0.2), on), haze * (vKind > 0.5 ? 0.25 : 0.65));
        gl_FragColor = vec4(colour, 1.0);
      }`
  });

  const scene = new THREE.Scene();
  const city = buildCity(material);
  scene.add(city.group);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uTime, uOff, uBack; varying vec3 vDir;
      ${NOISE}
      void main() {
        float dark = clamp(uOff / 230.0, 0.0, 1.0) * (1.0 - clamp(uBack / 230.0, 0.0, 1.0));
        float h = clamp(vDir.y * 1.6 + 0.15, 0.0, 1.0);
        vec2 swirl = vec2(atan(vDir.x, vDir.z) * 5.0, vDir.y * 16.0);
        swirl += vec2(noise(swirl * 0.7), noise(swirl * 0.7 + 9.0)) * 2.0;
        vec3 colour = mix(mix(vec3(0.34, 0.17, 0.22), vec3(0.1, 0.09, 0.22), h), mix(vec3(0.07, 0.07, 0.18), vec3(0.015, 0.02, 0.07), h), dark);
        colour *= 0.85 + 0.35 * noise(swirl);
        // stars show once the city stops glowing
        vec2 cell = vec2(atan(vDir.x, vDir.z), vDir.y) * 90.0;
        float star = step(0.985, hash(floor(cell))) * smoothstep(0.32, 0.0, length(fract(cell) - 0.5));
        colour += star * dark * step(0.02, vDir.y) * (0.7 + 0.3 * sin(uTime * 2.0 + hash(floor(cell)) * 40.0));
        gl_FragColor = vec4(colour, 1.0);
      }`
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // the opening sketch: the same city, only its edges
  const sketch = new THREE.Scene();
  const ink = new THREE.LineBasicMaterial({ color: 0xcfc8ba, transparent: true });
  for (const mesh of city.group.children) {
    if (!mesh.geometry.attributes.kind || mesh.geometry.attributes.position.count < 3000) continue;
    sketch.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 40), ink));
  }

  // the brush: smear along a slow swirl, then keep the calmest patch around each point
  const target = new THREE.WebGLRenderTarget(2, 2);
  const brush = {
    uniforms: { uMap: { value: target.texture }, uPixel: { value: new THREE.Vector2() }, uPaint: { value: 0 }, uSize: { value: 1 } },
    depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec2 uPixel; uniform float uPaint, uSize; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 grain = gl_FragCoord.xy / (uSize * 13.0);
        float turn = noise(grain * 0.35) * 6.283;
        vec2 uv = vUv + (vec2(noise(grain), noise(grain + 31.0)) - 0.5) * uPixel * 3.6 * uSize;
        vec2 along = vec2(cos(turn), sin(turn)) * uPixel * 1.3 * uSize, across = vec2(-along.y, along.x * 1.0) * 0.7;
        vec3 best = vec3(0.0); float calm = 1e5;
        for (int k = 0; k < 4; k++) {
          vec2 way = vec2(k < 2 ? 1.0 : -1.0, (k == 0 || k == 2) ? 1.0 : -1.0);
          vec3 sum = vec3(0.0), squares = vec3(0.0);
          for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
            vec3 c = texture2D(uMap, uv + way.x * float(i) * along + way.y * float(j) * across).rgb;
            sum += c; squares += c * c;
          }
          sum /= 9.0;
          float spread = dot(abs(squares / 9.0 - sum * sum), vec3(1.0));
          if (spread < calm) { calm = spread; best = sum; }
        }
        // paint arrives over the sketch in loose patches
        float arrive = noise(gl_FragCoord.xy / (uSize * 70.0)) * 0.75 + noise(gl_FragCoord.xy / (uSize * 17.0)) * 0.25;
        float shown = smoothstep(arrive - 0.08, arrive + 0.08, uPaint * 1.25 - 0.1);
        float weave = 0.94 + 0.12 * noise(gl_FragCoord.xy / uSize * 0.8);
        vec2 edge = vUv - 0.5;
        float shade = 1.0 - dot(edge, edge) * 0.55;
        gl_FragColor = vec4(best * weave * shade, shown);
      }`,
    transparent: true
  };
  const screen = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(brush)));

  const camera = new THREE.PerspectiveCamera(52, 1, 0.3, 260);
  let sharp = Math.min(devicePixelRatio || 1, 1.5);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    target.setSize(Math.round(w * sharp), Math.round(h * sharp));
    brush.uniforms.uPixel.value.set(1 / (w * sharp), 1 / (h * sharp));
    brush.uniforms.uSize.value = sharp;
    camera.aspect = w / h;
    // wide screens get a narrower lens so people stay large
    camera.fov = w > h ? 40 : 52;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  const last = STOPS.length - 1;
  let place = null, previous = 0, started = null, slow = 0;

  function frame(time) {
    requestAnimationFrame(frame);
    if (started === null) started = previous = time;
    const dt = Math.min(0.1, (time - previous) / 1000), age = (time - started) / 1000;
    previous = time;

    const room = document.documentElement.scrollHeight - innerHeight;
    const goal = room > 0 ? Math.min(1, Math.max(0, scrollY / room)) * last : 0;
    place = place === null || calm ? goal : place + (goal - place) * Math.min(1, dt * 7);

    // linger at each stop, travel between them
    const i = Math.min(last - 1, Math.floor(place)), part = place - i, t = smooth(0.12, 0.88, part);
    const a = STOPS[i], b = STOPS[i + 1];
    eye.lerpVectors(a.eye, b.eye, t);
    look.lerpVectors(a.look, b.look, t);
    // pull up and back between two street scenes, so the city shows in passing
    if (a.eye.y < 8 && b.eye.y < 8) { const arc = Math.sin(t * Math.PI); eye.y += arc * 3.6; eye.z += arc * 5; }
    if (!calm) eye.x += Math.sin(age * 0.35) * 0.12;
    camera.position.copy(eye);
    camera.lookAt(look);

    shared.uTime.value = calm ? 0 : age;
    shared.uOff.value = smooth(0.25, 1.35, place) * 250;
    shared.uBack.value = smooth(last - 0.7, last - 0.05, place) * 250;

    // only the lamps nearest to what we are looking at are worked out
    const near = city.lamps.map((l) => [l.at.distanceToSquared(look) - l.strength * 4, l]).sort((x, y) => x[0] - y[0]);
    for (let k = 0; k < LAMPS; k++) {
      const l = near[k][1], flicker = calm || l.car ? 1 : 0.9 + 0.1 * Math.sin(age * 11 + k * 3) * Math.sin(age * 7.3 + k);
      shared.uAt.value[k].set(l.at.x, l.at.y, l.at.z, l.reach);
      shared.uTint.value[k].set(l.colour.r, l.colour.g, l.colour.b).multiplyScalar(l.strength * 2.8 * flicker);
    }
    for (const mover of city.movers) mover.motion(mover.mesh, calm ? 0 : age);
    const dark = smooth(0.4, 1.2, place) * (1 - smooth(last - 0.5, last, place));
    for (const s of city.signs) s.material.color.setScalar(1 - dark * 0.55);

    const painted = calm ? 1 : smooth(1.1, 3.6, age);
    brush.uniforms.uPaint.value = painted;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.autoClear = false;
    if (painted < 1) { ink.opacity = smooth(0, 1.2, age) * (1 - painted) * 0.8; renderer.render(sketch, camera); }
    renderer.render(screen, flat);
    renderer.autoClear = true;

    // a phone that cannot keep up gets a slightly softer picture
    if (age > 5 && sharp > 0.9) {
      slow = dt > 0.04 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 40) { sharp = Math.max(0.9, sharp - 0.3); slow = 0; resize(); }
    }
    onFrame(place);
  }
  requestAnimationFrame(frame);
  return true;
}
