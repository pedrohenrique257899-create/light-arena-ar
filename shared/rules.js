// Regras usadas pelo servidor (que decide tudo) e pelo navegador (treino e desenho).
export const MAX_HP = 200;
export const COUNTDOWN_MS = 3000;
export const SWITCH_MS = 450;

export const WEAPONS = {
  pistol:  { name: 'Pistola 9mm',     damage: 22, head: 1.6, mag: 15, interval: 230,  reload: 1400, auto: false, pellets: 1, spread: 0.008, recoil: 1.0 },
  rifle:   { name: 'Fuzil de assalto', damage: 14, head: 1.5, mag: 30, interval: 115,  reload: 2100, auto: true,  pellets: 1, spread: 0.016, recoil: 0.7 },
  shotgun: { name: 'Espingarda 12',   damage: 11, head: 1.3, mag: 6,  interval: 850,  reload: 2600, auto: false, pellets: 8, spread: 0.065, recoil: 2.2, falloff: true },
  sniper:  { name: 'Rifle de precisão', damage: 85, head: 1.8, mag: 5,  interval: 1300, reload: 2900, auto: false, pellets: 1, spread: 0.001, recoil: 2.6 },
};

// Coordenadas da arena em metros. Jogador 1 no lado +Z (marca A), jogador 2 no lado -Z (marca B).
export const SPAWNS = { 1: { x: 0, y: 1.5, z: 2.5, yaw: 0 }, 2: { x: 0, y: 1.5, z: -2.5, yaw: Math.PI } };

// Coberturas virtuais: bloqueiam tiros no servidor.
export const OBSTACLES = [
  { type: 'crate',  x: -1.7, z: 0.2,  w: 0.8, h: 0.9,  d: 0.7 },
  { type: 'crate',  x: 1.8,  z: -0.6, w: 0.9, h: 1.1,  d: 0.7 },
  { type: 'barrel', x: 1.4,  z: 1.5,  w: 0.6, h: 0.95, d: 0.6 },
  { type: 'barrel', x: -1.3, z: -1.7, w: 0.6, h: 0.95, d: 0.6 },
];

export function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function rayBox(o, d, b) {
  const min = [b.x - b.w / 2, 0, b.z - b.d / 2];
  const max = [b.x + b.w / 2, b.h, b.z + b.d / 2];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return null; continue; }
    let a = (min[i] - o[i]) / d[i], c = (max[i] - o[i]) / d[i];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0;
}

function raySphere(o, d, c, r) {
  const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

function rayCylinder(o, d, x, z, r, y0, y1) {
  const ox = o[0] - x, oz = o[2] - z;
  const a = d[0] * d[0] + d[2] * d[2];
  if (a < 1e-9) return null;
  const b = ox * d[0] + oz * d[2];
  const disc = b * b - a * (ox * ox + oz * oz - r * r);
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0) return null;
  const y = o[1] + d[1] * t;
  return y >= y0 && y <= y1 ? t : null;
}

// A área atingível do adversário é calculada a partir da posição do celular dele.
export function hitbox(pose) {
  const h = Math.min(1.9, Math.max(0.8, pose.y));
  return { x: pose.x, z: pose.z, top: h + 0.12, headY: h + 0.32, radius: 0.3, headRadius: 0.18 };
}

export function castRay(origin, dir, target) {
  let wall = 40;
  for (const b of OBSTACLES) { const t = rayBox(origin, dir, b); if (t !== null && t < wall) wall = t; }
  if (dir[1] < 0) wall = Math.min(wall, -origin[1] / dir[1]); // chão
  const hb = hitbox(target);
  const head = raySphere(origin, dir, [hb.x, hb.headY, hb.z], hb.headRadius);
  const body = rayCylinder(origin, dir, hb.x, hb.z, hb.radius, 0.1, hb.top);
  let dist = wall, hit = null;
  if (head !== null && head < dist) { dist = head; hit = 'head'; }
  if (body !== null && body < dist) { dist = body; hit = 'body'; }
  dist = Math.max(0, dist);
  return { hit, dist, end: [origin[0] + dir[0] * dist, origin[1] + dir[1] * dist, origin[2] + dir[2] * dist] };
}

export function resolveShot(origin, dir, weaponId, target, rng = Math.random) {
  const w = WEAPONS[weaponId];
  const base = normalize(dir);
  let damage = 0, head = false;
  const ends = [];
  for (let i = 0; i < w.pellets; i++) {
    const s = w.spread;
    const d = normalize([base[0] + (rng() - 0.5) * 2 * s, base[1] + (rng() - 0.5) * 2 * s, base[2] + (rng() - 0.5) * 2 * s]);
    const r = castRay(origin, d, target);
    ends.push(r.end);
    if (!r.hit) continue;
    let dmg = w.damage * (r.hit === 'head' ? w.head : 1);
    if (w.falloff) dmg *= Math.min(1, Math.max(0.3, 1 - (r.dist - 3) / 10));
    if (r.hit === 'head') head = true;
    damage += dmg;
  }
  return { damage: Math.round(damage), head, ends };
}
