// Photographs the 3D characters once, from one camera, into small animation
// strips. Drawing pictures instead of models lets a phone field hundreds.
// Characters: KayKit packs by Kay Lousberg (CC0), in public/battle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { UNITS, TEAMS } from './units.js';

export const CELL = 96;                  // pixels per photographed frame
export const FEET = 0.8;                 // where the feet sit, down the frame
export const FRAMES = { idle: 1, attack: 6, run: 8 };
const ORDER = Object.entries(FRAMES).flatMap(([clip, n]) => Array.from({ length: n }, (_, i) => ({ clip, at: i / n })));
export const START = { idle: 0, attack: 1, run: 7 };

export function createStudio(base) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(CELL, CELL);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.8);
  sun.position.set(-2, 4, 3);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a90a8, 2.1));
  const camera = new THREE.OrthographicCamera(-1.65, 1.65, 1.65, -1.65, 0.1, 30);
  const look = new THREE.Vector3(0, 1.65 * 2 * (FEET - 0.5), 0), tilt = 0.5;
  camera.position.set(0, look.y + Math.sin(tilt) * 10, Math.cos(tilt) * 10);
  camera.lookAt(look);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = {};

  async function film(type) {
    const unit = UNITS[type];
    const gltf = await (files[unit.model] ??= loader.loadAsync(`${base}battle/${unit.model}.glb`));
    return TEAMS.map((team) => {
      const body = SkeletonUtils.clone(gltf.scene);
      body.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      body.rotation.y = 1.05; // three quarters, facing right
      scene.add(body);
      const mixer = new THREE.AnimationMixer(body);
      const sheet = document.createElement('canvas');
      sheet.width = CELL * ORDER.length; sheet.height = CELL * 2;
      const g = sheet.getContext('2d');
      let action, playing;
      ORDER.forEach(({ clip, at }, i) => {
        const source = gltf.animations.find((a) => a.name === clip);
        if (playing !== clip) { action?.stop(); action = mixer.clipAction(source); action.play(); playing = clip; }
        mixer.setTime(source.duration * (clip === 'idle' ? 0.2 : at));
        renderer.render(scene, camera);
        g.drawImage(renderer.domElement, i * CELL, 0);
        g.save(); // second row: the same frame facing left
        g.translate((i + 1) * CELL, CELL); g.scale(-1, 1);
        g.drawImage(renderer.domElement, 0, 0);
        g.restore();
      });
      mixer.stopAllAction();
      scene.remove(body);
      // only where the character is: light and shade survive, the team reads at a glance
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = ['skeleton', 'warrior', 'lich'].includes(unit.model) ? 0.18 : 0.3;
      g.fillStyle = team.colour;
      g.fillRect(0, 0, sheet.width, sheet.height);
      return outline(sheet);
    });
  }

  // a dark rim keeps each fighter distinct inside a crowd
  function outline(sheet) {
    const rim = document.createElement('canvas'), out = document.createElement('canvas');
    rim.width = out.width = sheet.width; rim.height = out.height = sheet.height;
    const r = rim.getContext('2d'), g = out.getContext('2d');
    r.drawImage(sheet, 0, 0);
    r.globalCompositeOperation = 'source-in';
    r.fillStyle = '#241a1c'; r.fillRect(0, 0, rim.width, rim.height);
    for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) g.drawImage(rim, x, y);
    g.drawImage(sheet, 0, 0);
    return out;
  }

  return { film };
}
