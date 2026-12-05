// Shore foam, glowing lanterns and tyre tracks. All code, nothing to download.
import * as THREE from 'three';
import { places } from '../../data/drive-places.js';

export function buildExtras(scene, town, sea) {
  // water: bands of foam that roll in to the beach
  const time = { value: 0 };
  sea.material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = 'varying vec2 spot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n spot = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = 'uniform float time;\nvarying vec2 spot;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float shore = max(abs(spot.x), abs(spot.y)) - 71.0;
      float wobble = sin(spot.x * 0.31 + time) * 0.6 + sin(spot.y * 0.27 - time * 0.8) * 0.6;
      float edge = 1.0 - smoothstep(0.7, 1.4, shore + wobble * 0.5);
      float bands = smoothstep(0.86, 0.95, sin((shore + wobble) * 1.1 + time * 1.6)) * (1.0 - smoothstep(2.0, 13.0, shore));
      float glint = smoothstep(0.93, 1.0, sin(spot.x * 0.22 + spot.y * 0.09 + time * 0.7) * sin(spot.y * 0.35 - time * 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.9), clamp(edge + bands + glint * 0.35, 0.0, 1.0));`);
  };

  // lanterns either side of every parking ring
  const spots = places.flatMap((p) => [-5.2, 5.2].map((dx) => [p.ring[0] + dx, p.ring[1]]));
  const o = new THREE.Object3D();
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 1.9, 6).translate(0, 0.95, 0), new THREE.MeshLambertMaterial({ color: '#3b2a3f' }), spots.length);
  const bulb = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.38).translate(0, 2.2, 0), new THREE.MeshBasicMaterial({ color: '#ffd873' }), spots.length);
  const halos = [];
  spots.forEach(([x, z], i) => {
    o.position.set(x, 0, z); o.updateMatrix();
    post.setMatrixAt(i, o.matrix); bulb.setMatrixAt(i, o.matrix);
    halos.push(x, 2.2, z);
    town.walls.push([x, z, 0.15, 0.15]);
  });
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const pen = dot.getContext('2d'), fade = pen.createRadialGradient(32, 32, 2, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,214,130,.9)'); fade.addColorStop(1, 'rgba(255,170,80,0)');
  pen.fillStyle = fade; pen.fillRect(0, 0, 64, 64);
  const halo = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halos, 3)),
    new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  scene.add(post, bulb, halo);

  // tyre tracks: the oldest marks are reused
  const marks = 700;
  const tracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a1630', transparent: true, opacity: 0.28, depthWrite: false }), marks);
  tracks.frustumCulled = false;
  tracks.count = 0;
  scene.add(tracks);
  let next = 0, last = null;

  town.live.push((t, car) => {
    time.value = t;
    halo.material.opacity = 0.75 + Math.sin(t * 2.4) * 0.15;
    if (car.floats || car.y !== 0) { last = null; return; }
    const gone = last ? Math.hypot(car.x - last[0], car.z - last[1]) : 0;
    if (!last || gone > 4) { last = [car.x, car.z]; return; }
    if (gone < 0.65) return;
    const across = Math.atan2(car.x - last[0], car.z - last[1]);
    for (const side of [-0.8, 0.8]) {
      o.position.set(car.x + Math.cos(car.heading) * side - Math.sin(car.heading) * 1.1, 0.095, car.z - Math.sin(car.heading) * side - Math.cos(car.heading) * 1.1);
      o.rotation.set(0, across, 0);
      o.updateMatrix();
      tracks.setMatrixAt(next, o.matrix);
      next = (next + 1) % marks;
      tracks.count = Math.min(marks, tracks.count + 1);
    }
    tracks.instanceMatrix.needsUpdate = true;
    last = [car.x, car.z];
  });
}
