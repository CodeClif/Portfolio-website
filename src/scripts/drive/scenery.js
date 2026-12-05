// The soft things: swaying grass, leafy trees and drifting petals. All made from code, so nothing extra to download.
import * as THREE from 'three';
import { places } from '../../data/drive-places.js';

// keep roads, parking rings and the things at each stop clear
const open = (x, z) => ![-40, 0, 40].some((r) => (Math.abs(x - r) < 7 && Math.abs(z) < 47) || (Math.abs(z - r) < 7 && Math.abs(x) < 47))
  && !places.some((p) => Math.hypot(x - p.x, z - p.z) < 13 || Math.hypot(x - p.ring[0], z - p.ring[1]) < 5.5);

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function buildScenery(scene, town, light) {
  const time = { value: 0 };
  const o = new THREE.Object3D(), c = new THREE.Color();
  const sway = (material, amount) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = time;
      shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float at = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
        float bend = ${amount};
        transformed.x += sin(time * 1.7 + at) * bend;
        transformed.z += cos(time * 1.3 + at) * bend * 0.6;`);
    };
    return material;
  };

  // grass in tufts
  const blade = new THREE.ConeGeometry(0.17, 1.1, 3, 1, true).translate(0, 0.5, 0);
  const tufts = light ? 600 : 2200;
  const grass = new THREE.InstancedMesh(blade, sway(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'position.y * 0.16'), tufts * 7);
  let n = 0;
  for (let tries = 0; n < tufts * 7 && tries < 20000; tries++) {
    const x = random() * 128 - 64, z = random() * 128 - 64;
    if (!open(x, z)) continue;
    const shade = ['#f2c14e', '#d9b23a', '#f29b3d', '#b5b53c'][Math.floor(random() * 4)];
    for (let i = 0; i < 7 && n < tufts * 7; i++, n++) {
      o.position.set(x + random() * 1.5 - 0.75, 0, z + random() * 1.5 - 0.75);
      o.rotation.set(random() * 0.4 - 0.2, random() * 6, random() * 0.4 - 0.2);
      o.scale.set(1, 0.5 + random() * 0.8, 1);
      o.updateMatrix(); grass.setMatrixAt(n, o.matrix); grass.setColorAt(n, c.set(shade));
    }
  }
  grass.count = n;
  grass.receiveShadow = true;
  scene.add(grass);

  // trees: a trunk and a cloud of small leaves
  const spots = [];
  for (let tries = 0; spots.length < 26 && tries < 3000; tries++) {
    const x = random() * 116 - 58, z = random() * 100 - 52;
    if (open(x, z) && open(x + 3, z) && open(x - 3, z) && Math.abs(x) < 54 && !spots.some(([a, b]) => Math.hypot(a - x, b - z) < 8)) spots.push([x, z]);
  }
  const per = light ? 90 : 210;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.45, 4, 6).translate(0, 2, 0), new THREE.MeshLambertMaterial({ color: '#6b4332' }), spots.length);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 0), sway(new THREE.MeshLambertMaterial(), '0.09'), spots.length * per);
  spots.forEach(([x, z], t) => {
    o.position.set(x, 0, z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); trunks.setMatrixAt(t, o.matrix);
    town.walls.push([x, z, 0.45, 0.45]);
    const hue = ['#e8486d', '#f0762c', '#e9a92e', '#c93a5b'][t % 4];
    for (let i = 0; i < per; i++) {
      const a = random() * 6.28, h = random() * 2 - 1, r = Math.cbrt(random()) * 2.7, flat = Math.sqrt(1 - h * h) * r;
      o.position.set(x + Math.cos(a) * flat, 5 + h * r * 0.7, z + Math.sin(a) * flat);
      o.rotation.set(random() * 6, random() * 6, 0);
      o.scale.setScalar(0.6 + random() * 0.7);
      o.updateMatrix(); leaves.setMatrixAt(t * per + i, o.matrix);
      leaves.setColorAt(t * per + i, c.set(hue).offsetHSL(0, 0, random() * 0.14 - 0.07 + h * 0.07));
    }
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves);

  // leaves that would hide the car shrink out of the way
  const hide = { value: new THREE.Vector2(999, 999) };
  const rustle = leaves.material.onBeforeCompile;
  leaves.material.onBeforeCompile = (shader) => {
    rustle(shader);
    shader.uniforms.hide = hide;
    shader.vertexShader = 'uniform vec2 hide;\n' + shader.vertexShader.replace('#include <project_vertex>', 'transformed *= smoothstep(3.0, 6.0, distance(vec2(instanceMatrix[3].x, instanceMatrix[3].z), hide));\n#include <project_vertex>');
  };
  town.live.push((t, car) => hide.value.set(car.x, car.z + 3.5));

  // petals drifting around wherever the car is
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.2), new THREE.MeshBasicMaterial({ color: '#ff7a8a', side: THREE.DoubleSide }), light ? 40 : 110);
  petals.frustumCulled = false;
  const from = Array.from({ length: petals.count }, () => [random() * 50, random() * 9, random() * 50, 0.5 + random()]);
  scene.add(petals);
  const around = (v, centre) => centre + ((((v - centre + 25) % 50) + 50) % 50) - 25;

  town.live.push((t, car) => {
    time.value = t;
    from.forEach(([x, y, z, s], i) => {
      o.position.set(around(x + t * s * 1.4, car.x), 9 - ((9 - y + t * s * 0.8) % 9), around(z + Math.sin(t + i), car.z));
      o.rotation.set(t * s * 2, i, t * s);
      o.scale.setScalar(1);
      o.updateMatrix(); petals.setMatrixAt(i, o.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
  });
}
