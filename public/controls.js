// Modos sem AR: câmera com sensores de movimento, toque, teclado e mouse.
import * as THREE from 'three';
import { settings } from './settings.js';
import { OBSTACLES } from '/shared/rules.js';

export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Câmera indisponível. Abra o jogo por um endereço https.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  video.srcObject = stream;
  video.style.display = 'block';
  await video.play().catch(() => {});
}
export function stopCamera(video) {
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  video.style.display = 'none';
}
// No iPhone precisa ser chamado dentro do toque do botão.
export async function askMotionPermission() {
  const D = window.DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission === 'function') {
    try { return (await D.requestPermission()) === 'granted'; } catch { return false; }
  }
  return true;
}

export class VirtualControls {
  constructor({ lookArea, stick, canvas, onFire, onReload, onWeapon }) {
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.gyro = null; this.useGyro = false;
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.active = false;
    const off = [];
    const listen = (t, ev, fn) => { t.addEventListener(ev, fn); off.push(() => t.removeEventListener(ev, fn)); };
    this.dispose = () => { off.forEach((f) => f()); if (document.pointerLockElement) document.exitPointerLock(); };

    listen(window, 'deviceorientation', (e) => { if (e.alpha !== null) this.gyro = e; });
    let look = null;
    listen(lookArea, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        if (!document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {});
        else if (e.button === 0) onFire(true);
        return;
      }
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    listen(window, 'pointermove', (e) => {
      if (look && e.pointerId === look.id) {
        this.turn(e.clientX - look.x, e.clientY - look.y, 0.005);
        look.x = e.clientX; look.y = e.clientY;
      }
    });
    listen(window, 'pointerup', (e) => {
      if (e.pointerType === 'mouse') onFire(false);
      if (look && e.pointerId === look.id) look = null;
    });
    listen(window, 'mousemove', (e) => { if (document.pointerLockElement) this.turn(e.movementX, e.movementY, 0.0022); });
    listen(window, 'keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      this.keys.add(e.code);
      if (e.code === 'KeyR') onReload();
      if (e.code === 'Space' && !e.repeat) { e.preventDefault(); onFire(true); }
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (n >= 0) onWeapon(n);
    });
    listen(window, 'keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') onFire(false); });
    listen(window, 'blur', () => { this.keys.clear(); onFire(false); });

    let stickId = null;
    const knob = stick.querySelector('i');
    const moveStick = (e) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
      let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.move = { x, y };
      knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`;
    };
    const release = (e) => { if (e.pointerId === stickId) { stickId = null; this.move = { x: 0, y: 0 }; knob.style.transform = ''; } };
    listen(stick, 'pointerdown', (e) => { stickId = e.pointerId; moveStick(e); });
    listen(window, 'pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
    listen(window, 'pointerup', release);
    listen(window, 'pointercancel', release);
  }
  turn(dx, dy, k) {
    this.yaw -= dx * k * settings.sens;
    if (!(this.useGyro && this.gyro)) this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * k * settings.sens));
  }
  spawn(s) { this.pos.set(s.x, s.y, s.z); this.heading = s.yaw; this.recenter(); }
  deviceQuaternion() {
    const { alpha, beta, gamma } = this.gyro;
    const r = THREE.MathUtils.degToRad;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r(beta), r(alpha), -r(gamma), 'YXZ'));
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -r(screen.orientation?.angle || 0)));
    return q;
  }
  recenter() {
    let current = 0;
    if (this.useGyro && this.gyro) current = new THREE.Euler().setFromQuaternion(this.deviceQuaternion(), 'YXZ').y;
    this.yaw = this.heading - current;
    this.pitch = 0;
    this.needsCenter = this.useGyro && !this.gyro;
  }
  update(dt, camera) {
    if (this.needsCenter && this.gyro) this.recenter();
    if (this.active) {
      const k = this.keys;
      let x = this.move.x + (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      let y = this.move.y + (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.speed = Math.min(1, l);
      if (l > 0.05) {
        const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y;
        const step = 2.2 * dt;
        this.tryMove((x * Math.cos(e) + y * Math.sin(e)) * step, 0);
        this.tryMove(0, (-x * Math.sin(e) + y * Math.cos(e)) * step);
        this.bob = (this.bob || 0) + dt * 9;
      }
    } else this.speed = 0;
    camera.position.copy(this.pos);
    camera.position.y += this.speed > 0.05 ? Math.sin(this.bob) * 0.025 : 0;
    if (this.useGyro && this.gyro) {
      camera.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiply(this.deviceQuaternion());
    } else camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }
  tryMove(dx, dz) {
    const x = Math.max(-6, Math.min(6, this.pos.x + dx)), z = Math.max(-6, Math.min(6, this.pos.z + dz));
    const blocked = OBSTACLES.some((o) => Math.abs(x - o.x) < o.w / 2 + 0.25 && Math.abs(z - o.z) < o.d / 2 + 0.25);
    if (!blocked) { this.pos.x = x; this.pos.z = z; }
  }
}
