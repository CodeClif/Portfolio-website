// The downloaded part: buildings, street furniture and the taxi (KayKit City Builder Bits, CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// compressed models store whole numbers; unpack them so they can be moved and joined
function plain(geometry) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = geometry.attributes[name], size = a.itemSize, data = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) data[i * size + k] = a.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  out.setIndex(geometry.index ? [...geometry.index.array] : [...Array(geometry.attributes.position.count).keys()]);
  return out;
}

// x, z, turn, model
const LAYOUT = [
  ...['A', 'B', 'C', 'D', 'E', 'F'].map((k, i) => [[-63, -63, -8, 4, 63, 51][i], -61, 0, `building_${k}`]),
  [-7, -62, 0, 'building_G'], [-51, -62, 0, 'building_H'], [38, -62, 0, 'watertower'],
  [62, -48, -1.57, 'building_C'], [62, -4, -1.57, 'building_A'], [62, 48, -1.57, 'building_E'],
  [-62, -48, 1.57, 'building_F'], [-62, -4, 1.57, 'building_B'], [-62, 48, 1.57, 'building_D'],
  [-48, 56, 1.57, 'building_A'], [48, 56, -1.57, 'building_B'],
  ...[-32, -20, -8, 8, 20, 32].flatMap((s) => [[s, -33, 0, 'bush'], [s, 47, 0, 'bush'], [-47, s + 4, 0, 'bush'], [47, s + 4, 0, 'bush']]),
  [-9, -9, 0, 'trafficlight_A'], [9, 9, 3.14, 'trafficlight_A'],
  [-7, 11, 1.57, 'bench'], [7, -22, -1.57, 'bench'], [-33, -7, 0, 'firehydrant'], [33, 7, 0, 'firehydrant'],
  [-12, 56, 1.57, 'car_sedan'], [14, 57, -1.2, 'car_hatchback'], [-31, -29, 0.4, 'car_police']
];
const LOOSE = [[-8, 6, 'trash_A'], [8, -6, 'trash_A'], [-34, 33, 'box_A'], [-32, 34, 'box_B'], [33, -34, 'box_A'], [31, -33, 'box_B'], [8, 34, 'dumpster']];
const SCALE = 4;

export async function loadModels(url, scene, town) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const models = Object.fromEntries(gltf.scene.children.map((c) => [c.name, c]));
  let material;
  gltf.scene.traverse((o) => { if (o.isMesh) material ??= new THREE.MeshLambertMaterial({ map: o.material.map, emissive: 0xffffff, emissiveMap: o.material.map, emissiveIntensity: 0.12 }); });

  const joined = (name) => {
    const parts = [];
    models[name].traverse((o) => { if (o.isMesh) parts.push(plain(o.geometry).applyMatrix4(o.matrixWorld)); });
    const g = mergeGeometries(parts);
    g.scale(SCALE, SCALE, SCALE);
    g.computeBoundingBox();
    return g;
  };

  const still = [];
  for (const [x, z, turn, name] of LAYOUT) {
    const g = joined(name).rotateY(turn).translate(x, 0, z);
    g.computeBoundingBox();
    const b = g.boundingBox;
    if (name !== 'bush') {
      const thin = /traffic|hydrant/.test(name);
      town.walls.push(thin ? [x, z, 0.5, 0.5] : [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2]);
    }
    still.push(g);
  }
  // street lamps along the ring road
  for (const [x, z] of town.lamps) {
    const outer = Math.abs(x) === 40 ? [x + Math.sign(x) * 5.4, z] : [x, z + Math.sign(z) * 5.4];
    still.push(joined('streetlight').rotateY(Math.abs(x) === 40 ? (x > 0 ? 0 : Math.PI) : (z > 0 ? -1.57 : 1.57)).translate(outer[0], 0, outer[1]));
    town.walls.push([outer[0], outer[1], 0.3, 0.3]);
  }
  const city = new THREE.Mesh(mergeGeometries(still), material);
  city.castShadow = city.receiveShadow = true;
  scene.add(city);

  for (const [x, z, name] of LOOSE) {
    const g = joined(name);
    const size = g.boundingBox.getSize(new THREE.Vector3());
    g.translate(0, -size.y / 2, 0);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(x, size.y / 2, z);
    scene.add(mesh);
    town.props.push({ mesh, r: Math.max(size.x, size.z) / 2, h: size.y, home: mesh.position.clone(), v: new THREE.Vector3(), spin: new THREE.Vector3(), awake: false });
  }

  // the taxi keeps its four wheels separate so they can roll and steer
  const taxi = new THREE.Group();
  const wheels = [];
  const model = models.car_taxi;
  const inverse = model.matrixWorld.clone().invert();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const g = plain(o.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld)).scale(SCALE, SCALE, SCALE);
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    const name = `${o.name} ${o.parent.name}`;
    if (name.includes('wheel')) {
      const c = g.boundingBox.getCenter(new THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z);
      const hub = new THREE.Group();
      hub.position.copy(c);
      hub.add(mesh);
      taxi.add(hub);
      wheels.push({ hub, mesh, front: name.includes('front') });
    } else taxi.add(mesh);
  });
  return { taxi, wheels };
}
