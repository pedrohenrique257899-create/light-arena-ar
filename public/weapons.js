// Armas convencionais modeladas em código e suas animações em primeira pessoa.
import * as THREE from 'three';

const M = (color, metalness = 0.7, roughness = 0.38) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const gunmetal = () => M(0x2b2e31);
const black = () => M(0x141516, 0.3, 0.6);
const wood = () => M(0x6e4423, 0.05, 0.6);
const tan = () => M(0x8a7757, 0.2, 0.7);

function box(p, m, w, h, d, x = 0, y = 0, z = 0, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.rotation.x = rx; p.add(mesh);
  return mesh;
}
function tube(p, m, r, len, x = 0, y = 0, z = 0, seg = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  mesh.rotation.x = Math.PI / 2; mesh.position.set(x, y, z); p.add(mesh);
  return mesh;
}
// Silhueta lateral: pontos [z, y] (z positivo = para trás), com espessura e bordas chanfradas.
function profile(p, m, points, width) {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
  g.translate(0, 0, -width / 2);
  g.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); p.add(mesh);
  return mesh;
}
function guard(p, z, y) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 20), gunmetal());
  t.rotation.y = Math.PI / 2; t.position.set(0, y, z); p.add(t);
  box(p, black(), 0.006, 0.028, 0.006, 0, y + 0.008, z, -0.3);
}
function hand(p, x, y, z, side) {
  const g = new THREE.Group();
  const glove = M(0x23261f, 0, 0.95), sleeve = M(0x4a5138, 0, 1);
  box(g, glove, 0.062, 0.062, 0.08);
  for (let i = 0; i < 4; i++) box(g, glove, 0.074, 0.013, 0.018, 0, 0.022 - i * 0.015, -0.035);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, 0.36, 12), sleeve);
  const dir = new THREE.Vector3(side * 0.35, -0.55, 0.76).normalize();
  arm.position.copy(dir).multiplyScalar(0.2);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  g.add(arm);
  g.position.set(x, y, z); p.add(g);
  g.userData.hand = true;
  return g;
}
const part = (p) => { const g = new THREE.Group(); p.add(g); return g; };

const builders = {
  pistol() {
    const root = new THREE.Group(), slide = part(root), mag = part(root);
    profile(slide, gunmetal(), [[-0.13, 0], [0.07, 0], [0.07, 0.038], [0.055, 0.048], [-0.12, 0.048], [-0.13, 0.038]], 0.032);
    for (let i = 0; i < 5; i++) box(slide, black(), 0.043, 0.034, 0.004, 0, 0.024, 0.02 + i * 0.01);
    box(slide, black(), 0.006, 0.012, 0.008, 0, 0.056, -0.115);
    box(slide, black(), 0.02, 0.012, 0.01, 0, 0.056, 0.055);
    tube(root, black(), 0.009, 0.012, 0, 0.026, -0.138);
    profile(root, black(), [[-0.11, 0], [0.065, 0], [0.085, -0.02], [0.075, -0.03], [0.11, -0.125], [0.055, -0.14], [0.02, -0.045], [-0.04, -0.035], [-0.11, -0.025]], 0.03);
    box(mag, gunmetal(), 0.034, 0.018, 0.064, 0, -0.14, 0.085, -0.3);
    guard(root, -0.01, -0.045);
    hand(root, 0.002, -0.085, 0.075, 1);
    hand(root, -0.028, -0.1, 0.055, -1);
    return { root, slide, mag, muzzle: [0, 0.026, -0.15], eject: [0.03, 0.035, -0.02], slideTravel: 0.045 };
  },
  rifle() {
    const root = new THREE.Group(), slide = part(root), mag = part(root);
    profile(root, gunmetal(), [[-0.16, -0.025], [0.14, -0.025], [0.14, 0.04], [-0.16, 0.04]], 0.044);
    profile(root, tan(), [[-0.38, -0.02], [-0.165, -0.025], [-0.165, 0.04], [-0.38, 0.035]], 0.05);
    for (let i = 0; i < 5; i++) box(root, black(), 0.061, 0.012, 0.022, 0, 0.008, -0.35 + i * 0.04);
    tube(root, black(), 0.011, 0.24, 0, 0.012, -0.49);
    tube(root, gunmetal(), 0.018, 0.06, 0, 0.012, -0.62);
    for (let i = 0; i < 18; i++) box(root, black(), 0.03, 0.01, 0.009, 0, 0.05, -0.36 + i * 0.027);
    box(root, black(), 0.012, 0.05, 0.018, 0, 0.078, -0.34);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.005, 8, 20), black());
    ring.position.set(0, 0.084, 0.09); root.add(ring);
    box(root, black(), 0.014, 0.022, 0.02, 0, 0.058, 0.09);
    profile(root, tan(), [[0.14, 0.03], [0.34, 0.025], [0.35, -0.09], [0.31, -0.095], [0.23, -0.035], [0.14, -0.015]], 0.036);
    profile(root, black(), [[0.07, -0.025], [0.115, -0.025], [0.155, -0.14], [0.11, -0.15]], 0.03);
    profile(mag, black(), [[-0.075, -0.02], [-0.005, -0.02], [-0.02, -0.11], [-0.05, -0.19], [-0.115, -0.17], [-0.09, -0.1]], 0.028);
    box(slide, M(0xb5b8ba), 0.006, 0.016, 0.06, 0.028, 0.012, -0.01);
    guard(root, 0.04, -0.045);
    hand(root, 0.002, -0.09, 0.13, 1);
    hand(root, -0.01, -0.05, -0.29, -1);
    return { root, slide, mag, muzzle: [0, 0.012, -0.66], eject: [0.035, 0.015, -0.01], slideTravel: 0.04 };
  },
  shotgun() {
    const root = new THREE.Group(), slide = part(root), mag = part(root);
    profile(root, gunmetal(), [[-0.12, -0.035], [0.1, -0.035], [0.12, 0.02], [0.09, 0.045], [-0.12, 0.045]], 0.046);
    tube(root, gunmetal(), 0.017, 0.5, 0, 0.026, -0.37);
    tube(root, black(), 0.015, 0.4, 0, -0.012, -0.32);
    box(root, M(0xd9b45a), 0.008, 0.01, 0.008, 0, 0.047, -0.605);
    tube(slide, wood(), 0.028, 0.15, 0, -0.012, -0.34, 10);
    for (let i = 0; i < 6; i++) tube(slide, black(), 0.0295, 0.006, 0, -0.012, -0.4 + i * 0.024, 10);
    hand(slide, -0.01, -0.045, -0.34, -1);
    profile(root, wood(), [[0.1, 0.015], [0.2, -0.005], [0.38, -0.025], [0.39, -0.13], [0.33, -0.13], [0.18, -0.075], [0.09, -0.08], [0.06, -0.035]], 0.038);
    tube(mag, M(0xb3261e, 0.2, 0.6), 0.012, 0.05, 0, -0.1, -0.03);
    tube(mag, M(0xc9a24a), 0.0125, 0.014, 0, -0.1, -0.001);
    mag.visible = false;
    guard(root, 0.03, -0.055);
    hand(root, 0.002, -0.085, 0.12, 1);
    return { root, slide, mag, muzzle: [0, 0.026, -0.63], eject: [0.035, 0.01, -0.02], slideTravel: 0.085, pump: true };
  },
  sniper() {
    const root = new THREE.Group(), slide = part(root), mag = part(root);
    profile(root, M(0x4d5638, 0.1, 0.75), [[-0.3, -0.03], [-0.3, 0.008], [0.1, 0.012], [0.19, 0], [0.4, 0.008], [0.41, -0.115], [0.35, -0.12], [0.2, -0.07], [0.12, -0.105], [0.09, -0.09], [0.07, -0.038]], 0.046);
    tube(root, gunmetal(), 0.02, 0.24, 0, 0.026, -0.02);
    tube(root, black(), 0.013, 0.52, 0, 0.026, -0.4);
    tube(root, gunmetal(), 0.022, 0.07, 0, 0.026, -0.69);
    tube(root, black(), 0.022, 0.22, 0, 0.092, -0.01);
    tube(root, black(), 0.034, 0.07, 0, 0.092, -0.14);
    tube(root, black(), 0.028, 0.055, 0, 0.092, 0.12);
    tube(root, M(0x2e6f8f, 0.9, 0.1), 0.029, 0.004, 0, 0.092, -0.177);
    for (const z of [-0.07, 0.06]) box(root, gunmetal(), 0.018, 0.04, 0.02, 0, 0.062, z);
    tube(root, black(), 0.012, 0.02, 0, 0.122, -0.01).rotation.x = 0;
    tube(slide, gunmetal(), 0.006, 0.06, 0.045, 0.018, 0.08).rotation.set(0, 0, Math.PI / 2 - 0.3);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), black());
    knob.position.set(0.075, 0.008, 0.08); slide.add(knob);
    box(mag, black(), 0.03, 0.055, 0.075, 0, -0.058, -0.02);
    guard(root, 0.055, -0.055);
    hand(root, 0.004, -0.08, 0.14, 1);
    hand(root, -0.008, -0.062, -0.2, -1);
    return { root, slide, mag, muzzle: [0, 0.026, -0.73], eject: [0.035, 0.03, 0.02], slideTravel: 0.07, bolt: true };
  },
};

export function buildWeapon(id) { return builders[id](); }

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, '#fff'); r.addColorStop(0.3, '#ffd36b'); r.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class ViewModel {
  constructor(camera, renderer) {
    this.camera = camera;
    this.holder = new THREE.Group();
    camera.add(this.holder);
    // Objeto invisível que limpa a profundidade: a arma nunca "atravessa" caixas virtuais.
    const cleaner = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
    cleaner.frustumCulled = false;
    cleaner.renderOrder = 100;
    cleaner.onBeforeRender = () => renderer.clearDepth();
    this.holder.add(cleaner);
    this.models = {};
    for (const id of Object.keys(builders)) {
      const m = buildWeapon(id);
      m.home = { slide: m.slide.position.clone(), mag: m.mag.position.clone() };
      m.root.traverse((o) => { o.renderOrder = 101; if (o.material) o.material.transparent = true; });
      m.root.visible = false;
      this.holder.add(m.root);
      this.models[id] = m;
    }
    this.flash = new THREE.Group();
    const fm = new THREE.MeshBasicMaterial({ map: flashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const [ry, rz] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 4]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), fm);
      p.rotation.set(0, ry, rz); p.renderOrder = 102; this.flash.add(p);
    }
    this.flashLight = new THREE.PointLight(0xffa040, 0, 3);
    this.flash.visible = false;
    this.holder.add(this.flash, this.flashLight);
    this.shellGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.022, 8);
    this.shellMat = M(0xc9a24a, 0.9, 0.3);
    this.shellMat.transparent = true;
    this.shells = [];
    this.id = null; this.pending = null;
    this.t = 0; this.kick = 0; this.slideT = 1; this.swapT = 1; this.reloadT = 1; this.reloadDur = 1; this.flashT = 0;
    this.moving = 0;
    this.holder.visible = false;
  }
  set visible(v) { this.holder.visible = v; }
  equip(id, instant = false) {
    this.reloadT = 1;
    if (instant || !this.id) { this.show(id); this.swapT = 1; this.pending = null; return; }
    this.pending = id; this.swapT = 0;
  }
  show(id) {
    for (const [k, m] of Object.entries(this.models)) m.root.visible = k === id;
    this.id = id;
    const m = this.models[id];
    m.slide.position.copy(m.home.slide); m.mag.position.copy(m.home.mag);
    m.mag.visible = !m.pump;
  }
  fire(recoil) {
    const m = this.models[this.id];
    this.kick = Math.min(3, this.kick + recoil);
    this.slideT = 0; this.flashT = 0.05;
    this.flash.rotation.z = Math.random() * 3;
    const s = new THREE.Mesh(this.shellGeo, this.shellMat);
    s.position.set(...m.eject).multiply(m.root.scale).add(m.root.position);
    s.renderOrder = 101;
    this.holder.add(s);
    this.shells.push({ s, life: 0.5, v: new THREE.Vector3(0.5 + Math.random() * 0.3, 0.6, 0.1) });
    if (this.shells.length > 12) this.shells.shift().s.removeFromParent();
  }
  reload(ms) { this.reloadT = 0; this.reloadDur = ms / 1000; }
  update(dt) {
    if (!this.holder.visible || !this.id) return;
    this.t += dt;
    if (this.pending) {
      this.swapT += dt / 0.4;
      if (this.swapT >= 0.5) { this.show(this.pending); this.pending = null; }
    } else this.swapT = Math.min(1, this.swapT + dt / 0.4);
    const m = this.models[this.id];
    const e = this.camera.projectionMatrix.elements;
    const depth = 0.55, halfW = depth / e[0], halfH = depth / e[5];
    const scale = Math.min(0.95, Math.max(0.6, halfW / 0.36));
    const down = Math.sin(Math.PI * this.swapT); // troca: abaixa e levanta
    this.kick *= Math.exp(-dt * 11);
    const walk = this.moving > 0.1 ? 1 : 0.25;
    const bobX = Math.sin(this.t * (walk === 1 ? 8 : 1.6)) * 0.005 * walk;
    const bobY = Math.abs(Math.cos(this.t * (walk === 1 ? 8 : 1.6))) * 0.006 * walk;

    let tilt = 0, pitch = 0;
    m.slide.position.copy(m.home.slide);
    m.mag.position.copy(m.home.mag);
    m.mag.visible = !m.pump;
    // ferrolho / bomba
    this.slideT = Math.min(1, this.slideT + dt / (m.pump ? 0.7 : m.bolt ? 1.0 : 0.09));
    if (this.slideT < 1) {
      const late = m.pump || m.bolt ? Math.max(0, (this.slideT - 0.35) / 0.65) : this.slideT;
      m.slide.position.z += Math.sin(Math.PI * late) * m.slideTravel;
      if (m.bolt) pitch += Math.sin(Math.PI * late) * 0.07;
    }
    // recarga
    if (this.reloadT < 1) {
      this.reloadT = Math.min(1, this.reloadT + dt / this.reloadDur);
      const p = this.reloadT;
      const ease = Math.min(1, Math.min(p, 1 - p) * 6);
      tilt = 0.55 * ease; pitch = 0.3 * ease;
      if (m.pump) { // cartuchos um a um, depois bombeia
        if (p > 0.12 && p < 0.82) {
          const c = ((p - 0.12) / 0.14) % 1;
          m.mag.visible = true;
          m.mag.position.y = m.home.mag.y - (1 - c) * 0.08;
        } else if (p >= 0.82) m.slide.position.z += Math.sin(Math.PI * (p - 0.82) / 0.18) * m.slideTravel;
      } else { // carregador sai e entra
        const drop = p < 0.2 ? 0 : p < 0.4 ? (p - 0.2) / 0.2 : p < 0.55 ? 1 : p < 0.78 ? 1 - (p - 0.55) / 0.23 : 0;
        m.mag.position.y = m.home.mag.y - drop * 0.24;
        m.mag.visible = !(p > 0.4 && p < 0.55);
        if (p > 0.8) m.slide.position.z += Math.sin(Math.PI * (p - 0.8) / 0.2) * m.slideTravel;
      }
    }
    m.root.scale.setScalar(scale);
    m.root.position.set(halfW * 0.38 + bobX, -halfH * 0.46 - bobY - down * halfH + this.kick * 0.004, -depth + this.kick * 0.035);
    m.root.rotation.set(this.kick * 0.07 + pitch - down * 0.8, 0.06, tilt);

    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    this.flashLight.intensity = this.flash.visible ? 3 : 0;
    this.flash.position.set(...m.muzzle).multiplyScalar(scale).applyEuler(m.root.rotation).add(m.root.position);
    this.flashLight.position.copy(this.flash.position);
    this.shells = this.shells.filter((sh) => {
      sh.life -= dt; sh.v.y -= 4 * dt;
      sh.s.position.addScaledVector(sh.v, dt); sh.s.rotation.x += dt * 20; sh.s.rotation.z += dt * 13;
      if (sh.life > 0) return true;
      sh.s.removeFromParent(); return false;
    });
  }
}
