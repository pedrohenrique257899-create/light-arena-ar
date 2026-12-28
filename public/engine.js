import * as THREE from 'three';
import { settings } from './settings.js';

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !settings.low, powerPreference: 'high-performance' });
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.02, 100);
  scene.add(camera); // a arma é filha da câmera
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x404830, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(2, 5, 3);
  scene.add(sun);

  function resize() {
    if (renderer.xr.isPresenting) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.low ? 1 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = camera.aspect < 1 ? 72 : 60;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const updaters = new Set();
  let last = 0;
  renderer.setAnimationLoop((time, xrFrame) => {
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    for (const fn of updaters) fn(dt, xrFrame);
    renderer.render(scene, camera);
  });
  return { renderer, scene, camera, updaters, resize };
}
