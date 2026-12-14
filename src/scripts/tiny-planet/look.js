// Textures and materials: the dirt, grass, rock, bark and leaves that make the planets look real.
import * as THREE from 'three';

const FILES = ['clay', 'track', 'grass', 'rock', 'rock-n', 'bark', 'leaves', 'tuft', 'cloud'];

export async function loadTextures(base, renderer, onProgress = () => {}) {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const out = {};
  let count = 0;
  const tick = () => onProgress(++count / FILES.length);
  await Promise.all(FILES.map((name) => new Promise((done) => {
    loader.load(`${base}tiny-planet/${name}.webp`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = name.endsWith('-n') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      out[name] = t; tick(); done();
    }, undefined, () => { out[name] = new THREE.Texture(); tick(); done(); });
  })));
  return out;
}

// Adds world-space texturing to a standard material, so round, bumpy things (the planet, rocks)
// get texture without stretched UVs. `layers` decides how textures mix.
const TRI_VERT_HEAD = `varying vec3 vTriPos; varying vec3 vTriN;`;
const TRI_VERT = `
  vec4 triP = vec4(transformed, 1.0);
  vec3 triN = objectNormal;
  #ifdef USE_INSTANCING
    triP = instanceMatrix * triP; triN = mat3(instanceMatrix) * triN;
  #endif
  vTriPos = (modelMatrix * triP).xyz; vTriN = normalize(mat3(modelMatrix) * triN);`;
const TRI_FRAG_HEAD = `varying vec3 vTriPos; varying vec3 vTriN;
  vec3 triW() { vec3 w = pow(abs(normalize(vTriN)), vec3(4.0)); return w / (w.x + w.y + w.z); }
  vec4 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.yz) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }`;

// The planet's skin: smooth red-brown clay, with grass where the trees grow.
export function groundMaterial(tex, colors) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const u = { tGrass: { value: tex.grass }, tClay: { value: tex.clay }, uClay: { value: new THREE.Color(colors.clay) }, uGreen: { value: new THREE.Color(colors.green) }, uSand: { value: new THREE.Color(colors.sand) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${TRI_VERT_HEAD}\nattribute vec3 mixw; attribute float shade; varying vec3 vMix; varying float vShade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TRI_VERT}\nvMix = mixw; vShade = shade;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${TRI_FRAG_HEAD}\nuniform sampler2D tGrass, tClay; uniform vec3 uClay, uGreen, uSand; varying vec3 vMix; varying float vShade;`)
      .replace('#include <map_fragment>', `
        vec3 w = triW();
        float soft = tri(tClay, vTriPos * 0.05, w).r;
        vec3 c = uClay * soft;
        c = mix(c, tri(tGrass, vTriPos * 0.3, w).rgb * uGreen, vMix.y);
        c = mix(c, uSand * soft, vMix.z);
        diffuseColor.rgb *= c * vShade;`);
  };
  return m;
}

export function rockMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, flatShading: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tRock = { value: tex.rock };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${TRI_VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TRI_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${TRI_FRAG_HEAD}\nuniform sampler2D tRock;`)
      .replace('#include <map_fragment>', `diffuseColor.rgb *= tri(tRock, vTriPos * 0.16, triW()).rgb * 1.15;`);
  };
  return m;
}

// Leaves sway a little. `time` is shared so one uniform drives every tree.
export const wind = { value: 0 };
export function leafMaterial(tex, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
        #endif
        float sway = max(0.0, position.y - 1.0) * 0.025;
        transformed.x += sin(uWind * 1.6 + ph + position.y * 0.6) * sway;
        transformed.z += cos(uWind * 1.3 + ph * 1.3) * sway;`);
  };
  return m;
}
export function leafDepth(tex) {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.leaves, alphaTest: 0.45, side: THREE.DoubleSide });
}

// Sign boards painted the way roadside shops in Ghana paint them.
export const SIGNS = [
  ['GOD\'S TIME IS THE BEST', 'CHOP BAR', '#f6d36b', '#b0121b'],
  ['ALWAYS JESUS', 'ELECTRICALS', '#2a6cc4', '#ffffff'],
  ['MOBILE MONEY', 'CASH IN · CASH OUT', '#fcd116', '#1d1d1f'],
  ['AUNTIE AKOS', 'WAAKYE', '#ffffff', '#1e7a3c'],
  ['NO WEAPON FORMED', 'SPARE PARTS', '#b0121b', '#fcd116'],
  ['BLESSED HANDS', 'TAILORING', '#8e44ad', '#ffffff'],
  ['TRUST IN GOD', 'BARBERING SALON', '#1d1d1f', '#f6d36b'],
  ['GIVE THANKS', 'PHONE REPAIRS', '#16a085', '#ffffff'],
  ['SHIKA NTI', 'PROVISIONS STORE', '#f28c28', '#1d1d1f'],
  ['KELEWELE', 'HOT HOT', '#e8412f', '#ffffff'],
  ['ONYAME BEKYERE', 'BEAUTY SALON', '#f0b8c4', '#7a1d3a'],
  ['FATHER\'S LOVE', 'FUFU JOINT', '#ffffff', '#b0121b'],
  ['GOOD LUCK', 'VULCANIZER', '#1d1d1f', '#fcd116'],
  ['EXCEL LEARNERS', 'PRINTING & PHOTOCOPY', '#2a6cc4', '#fcd116'],
  ['SANKOFA', 'BOOKSHOP', '#006b3f', '#ffffff'],
  ['DIVINE FAVOUR', 'COLD STORE', '#3aa7d8', '#ffffff']
];
export function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const x = c.getContext('2d');
  SIGNS.forEach(([a, b, bg, fg], i) => {
    const cx = (i % 4) * 256, cy = Math.floor(i / 4) * 256;
    x.fillStyle = bg; x.fillRect(cx + 4, cy + 70, 248, 116);
    x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(cx + 12, cy + 78, 232, 100);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 25px Impact, "Arial Black", system-ui, sans-serif';
    x.fillText(a, cx + 128, cy + 112, 220);
    x.font = '800 20px "Arial Black", system-ui, sans-serif';
    x.fillText(b, cx + 128, cy + 148, 220);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
