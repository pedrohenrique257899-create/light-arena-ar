// Realidade aumentada (WebXR) e calibração da referência compartilhada.
import * as THREE from 'three';

export async function arSupport() {
  if (!window.isSecureContext) return { ok: false, why: 'Requer endereço seguro (https).' };
  if (!navigator.xr) return { ok: false, why: 'Este navegador não tem WebXR (ex.: iPhone). Use outro modo.' };
  try {
    if (await navigator.xr.isSessionSupported('immersive-ar')) return { ok: true };
  } catch { /* não suportado */ }
  return { ok: false, why: 'Aparelho sem suporte a AR (Android precisa do "Google Play Services para RA").' };
}

export class ARSession {
  constructor(engine, overlay) {
    this.engine = engine;
    this.overlay = overlay;
    this.session = null;
    this.points = [];
    this.anchors = [];
    this.lastHit = null;
    this.hitSource = null;
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.095, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }));
    this.reticle.visible = false;
    this.marks = [];
    engine.scene.add(this.reticle);
  }
  async start(onEnd) {
    const session = await navigator.xr.requestSession('immersive-ar', {
      optionalFeatures: ['hit-test', 'anchors', 'dom-overlay'],
      domOverlay: { root: this.overlay },
    });
    this.session = session;
    this.onBeforeSelect = (e) => e.preventDefault();
    this.overlay.addEventListener('beforexrselect', this.onBeforeSelect);
    session.addEventListener('end', () => {
      this.overlay.removeEventListener('beforexrselect', this.onBeforeSelect);
      this.hitSource = null; this.session = null; this.reticle.visible = false;
      this.reset();
      setTimeout(() => this.engine.resize(), 100);
      onEnd();
    });
    await this.engine.renderer.xr.setSession(session);
    try {
      const viewer = await session.requestReferenceSpace('viewer');
      this.hitSource = await session.requestHitTestSource({ space: viewer });
    } catch { this.hitSource = null; }
  }
  stop() { this.session?.end().catch(() => {}); }
  reset() {
    this.points = [];
    this.anchors.forEach((a) => a?.delete?.());
    this.anchors = [];
    this.marks.forEach((m) => m.removeFromParent());
    this.marks = [];
    this.lastHit = null;
  }
  // Marca um ponto. Retorna 'ok', 'semchao' ou 'perto'.
  mark(usePhone) {
    let p, hit = null;
    if (usePhone) {
      p = this.engine.camera.getWorldPosition(new THREE.Vector3());
      p.y -= 1.2;
    } else {
      if (!this.reticle.visible) return 'semchao';
      p = this.reticle.position.clone();
      hit = this.lastHit;
    }
    if (this.points.length === 1 && Math.hypot(p.x - this.points[0].x, p.z - this.points[0].z) < 1) return 'perto';
    const index = this.points.length;
    this.points.push(p);
    const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12), new THREE.MeshBasicMaterial({ color: index ? 0x4fb4d1 : 0x8fd14f }));
    mark.position.copy(p); mark.position.y += 0.15;
    this.engine.scene.add(mark);
    this.marks.push(mark);
    hit?.createAnchor?.().then((a) => { this.anchors[index] = a; }).catch(() => {});
    return 'ok';
  }
  // Coloca a raiz da arena a partir das marcas A e B.
  place(root) {
    const [a, b] = this.points;
    root.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    root.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 0);
    root.updateMatrixWorld(true);
  }
  update(frame, root) {
    if (!frame || !this.session) return;
    const ref = this.engine.renderer.xr.getReferenceSpace();
    this.reticle.visible = false;
    if (this.hitSource && this.points.length < 2) {
      const hit = frame.getHitTestResults(this.hitSource)[0];
      const pose = hit?.getPose(ref);
      if (pose) {
        this.lastHit = hit;
        this.reticle.visible = true;
        const p = pose.transform.position;
        this.reticle.position.set(p.x, p.y, p.z);
      }
    }
    // Âncoras mantêm os objetos no lugar quando o rastreamento se ajusta.
    let moved = false;
    this.anchors.forEach((a, i) => {
      if (!a || !frame.trackedAnchors?.has(a)) return;
      const pose = frame.getPose(a.anchorSpace, ref);
      if (!pose) return;
      const p = pose.transform.position;
      this.points[i].set(p.x, p.y, p.z);
      moved = true;
    });
    if (moved && this.points.length === 2) this.place(root);
  }
}
