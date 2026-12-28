// Elementos virtuais da arena, representação do adversário e efeitos.
import * as THREE from 'three';
import { OBSTACLES, MAX_HP, hitbox } from '/shared/rules.js';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...extra });
function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function crate(o) {
  const g = new THREE.Group();
  const wood = mat(0x9a6b38), frame = mat(0x5e3f1f);
  box(g, o.w - 0.04, o.h - 0.04, o.d - 0.04, wood, 0, o.h / 2, 0);
  const t = 0.07;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, t, o.h, t, frame, sx * (o.w - t) / 2, o.h / 2, sz * (o.d - t) / 2);
  for (const y of [t / 2, o.h - t / 2]) {
    for (const s of [-1, 1]) { box(g, o.w, t, t, frame, 0, y, s * (o.d - t) / 2); box(g, t, t, o.d, frame, s * (o.w - t) / 2, y, 0); }
  }
  return g;
}

function barrel(o) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(o.w / 2, o.w / 2, o.h, 20), mat(0x55603a, { metalness: 0.5, roughness: 0.5 }));
  body.position.y = o.h / 2;
  g.add(body);
  for (const y of [0.04, o.h * 0.33, o.h * 0.66, o.h - 0.04]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.w / 2, 0.018, 8, 24), mat(0x2d3222, { metalness: 0.6 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  return g;
}

function flatRing(inner, outer, color, opacity) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

export class Opponent {
  constructor(parent, name) {
    this.name = name;
    this.group = new THREE.Group();
    parent.add(this.group);
    // Alvo (placa de tiro) usado quando o adversário não está fisicamente no local.
    this.plate = new THREE.Group();
    const steel = mat(0x3b4036, { metalness: 0.6, roughness: 0.45 });
    this.body = box(this.plate, 0.52, 0.8, 0.05, steel);
    this.stripe = box(this.plate, 0.54, 0.08, 0.06, mat(0xff5a1f));
    this.headDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 24), steel);
    this.headDisc.rotation.x = Math.PI / 2;
    this.post = box(this.plate, 0.06, 1, 0.06, mat(0x222222));
    this.plate.add(this.headDisc);
    this.group.add(this.plate);
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xff4438 }));
    this.base = flatRing(0.28, 0.34, 0xff4438, 0.8);
    this.group.add(this.marker, this.base);
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256; this.canvas.height = 72;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = 'srgb';
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, depthTest: false }));
    this.label.scale.set(0.8, 0.225, 1);
    this.group.add(this.label);
    this.pose = { x: 0, y: 1.5, z: -2.5 };
    this.target = { ...this.pose };
    this.flashTime = 0;
    this.setHp(MAX_HP);
    this.update(1);
  }
  setHp(hp) {
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, 256, 72);
    c.font = 'bold 30px system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 5; c.strokeStyle = '#000'; c.fillStyle = '#fff';
    c.strokeText(this.name, 128, 30); c.fillText(this.name, 128, 30);
    c.fillStyle = '#000a'; c.fillRect(28, 46, 200, 16);
    c.fillStyle = '#ff4438'; c.fillRect(30, 48, 196 * Math.max(0, hp) / MAX_HP, 12);
    this.texture.needsUpdate = true;
  }
  setPose(p, snap = false) { this.target = { ...p }; if (snap) this.pose = { ...p }; }
  flash() { this.flashTime = 0.12; }
  update(dt) {
    const k = Math.min(1, dt * 14);
    for (const a of ['x', 'y', 'z']) this.pose[a] += (this.target[a] - this.pose[a]) * k;
    const hb = hitbox(this.pose);
    this.group.position.set(hb.x, 0, hb.z);
    this.body.position.y = hb.top - 0.4;
    this.stripe.position.y = hb.top - 0.3;
    this.headDisc.position.y = hb.headY;
    this.post.scale.y = Math.max(0.05, hb.top - 0.8);
    this.post.position.y = this.post.scale.y / 2;
    this.marker.position.y = hb.headY + 0.34;
    this.marker.rotation.y += dt * 2;
    this.base.position.y = 0.01;
    this.label.position.y = hb.headY + 0.56;
    this.flashTime = Math.max(0, this.flashTime - dt);
    this.marker.scale.setScalar(this.flashTime > 0 ? 2 : 1);
  }
  faceTo(x, z) { this.plate.rotation.y = Math.atan2(x - this.pose.x, z - this.pose.z); }
  remove() { this.group.removeFromParent(); this.texture.dispose(); }
}

export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); // origem da referência compartilhada
    scene.add(this.root);
    for (const o of OBSTACLES) {
      const g = o.type === 'crate' ? crate(o) : barrel(o);
      g.position.set(o.x, 0, o.z);
      this.root.add(g);
    }
    const edge = flatRing(3.95, 4.02, 0xff7a1a, 0.7);
    const center = flatRing(0.22, 0.27, 0xffffff, 0.6);
    const a = flatRing(0.14, 0.2, 0x8fd14f, 0.8); a.position.set(0, 0.005, 1.5);
    const b = flatRing(0.14, 0.2, 0x4fb4d1, 0.8); b.position.set(0, 0.005, -1.5);
    this.root.add(edge, center, a, b);

    this.field = new THREE.Group(); // cenário só do modo demonstração
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat(0x6b6448, { roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
    this.field.add(ground);
    const grid = new THREE.GridHelper(30, 30, 0x4d4833, 0x58523b);
    this.field.add(grid);
    const wall = mat(0x77735f), bag = mat(0x8c7f58);
    for (const [x, z, w, d] of [[0, -9, 18, 0.3], [0, 9, 18, 0.3], [-9, 0, 0.3, 18], [9, 0, 0.3, 18]]) box(this.field, w, 2.2, d, wall, x, 1.1, z);
    for (let i = -8; i <= 8; i += 2) for (const z of [-8.6, 8.6]) box(this.field, 1.2, 0.35, 0.45, bag, i, 0.18, z);
    this.root.add(this.field);
    this.effects = [];
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.75 });
    this.tracerGeo = new THREE.BoxGeometry(0.008, 0.008, 1);
    this.sparkGeo = new THREE.BoxGeometry(0.02, 0.02, 0.02);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    this.setVisible(false);
  }
  setVisible(v) { this.root.visible = v; }
  setDemo(on) {
    this.field.visible = on;
    this.scene.background = on ? new THREE.Color(0x9fb4c4) : null;
  }
  // from e to em coordenadas da arena.
  tracer(from, to) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    if (len > 0.4) {
      const t = new THREE.Mesh(this.tracerGeo, this.tracerMat);
      t.scale.z = len;
      t.position.copy(a).add(b).multiplyScalar(0.5);
      this.root.add(t);
      t.lookAt(this.root.localToWorld(b.clone()));
      this.effects.push({ mesh: t, life: 0.06 });
    }
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      s.position.copy(b);
      this.root.add(s);
      this.effects.push({ mesh: s, life: 0.25, v: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(1.6) });
    }
  }
  update(dt) {
    this.effects = this.effects.filter((e) => {
      e.life -= dt;
      if (e.v) { e.v.y -= 6 * dt; e.mesh.position.addScaledVector(e.v, dt); }
      if (e.life > 0) return true;
      e.mesh.removeFromParent();
      return false;
    });
  }
}
