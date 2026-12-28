// Controla a partida (online ou treino): armas, HUD, tiros e efeitos.
import * as THREE from 'three';
import { WEAPONS, MAX_HP, SPAWNS, SWITCH_MS, resolveShot, hitbox } from '/shared/rules.js';
import { Opponent } from './arena.js';
import { ARSession } from './ar.js';
import { VirtualControls, startCamera, stopCamera, askMotionPermission } from './controls.js';
import { sfx, applyVolume } from './audio.js';
import { settings, saveSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const ids = Object.keys(WEAPONS);
const fullAmmo = () => Object.fromEntries(ids.map((k) => [k, WEAPONS[k].mag]));

export class Match {
  constructor({ engine, arena, viewModel, net, online, slot, foeName, foeMode, onReady, onQuit }) {
    Object.assign(this, { engine, arena, viewModel, net, online, slot, foeName, foeMode, onReady, onQuit });
    this.playing = false; this.disposed = false;
    this.weapon = 'pistol'; this.ammo = fullAmmo();
    this.nextShot = 0; this.reloading = null; this.firing = false;
    this.hp = MAX_HP; this.bots = [];
    this.poseClock = 0; this.kills = 0;
    this.off = [];
  }

  listen(el, ev, fn) { el.addEventListener(ev, fn); this.off.push(() => el.removeEventListener(ev, fn)); }

  // Deve ser chamado direto do toque do botão (permissões).
  async enter(mode) {
    this.mode = mode;
    if (mode === 'ar') {
      this.ar = new ARSession(this.engine, $('ui'));
      await this.ar.start(() => this.arEnded());
    } else if (mode === 'camera') {
      const motion = await askMotionPermission();
      await startCamera($('video'));
      this.motion = motion;
    }
    this.arena.setDemo(mode === 'demo');
    this.bindHud();
    $('hud').hidden = false;
    this.viewModel.visible = true;
    this.viewModel.equip(this.weapon, true);
    if (mode !== 'ar') {
      this.controls = new VirtualControls({
        lookArea: $('look'), stick: $('stick'), canvas: $('gl'),
        onFire: (on) => this.trigger(on), onReload: () => this.reload(), onWeapon: (i) => this.select(ids[i]),
      });
      this.controls.useGyro = mode === 'camera' && this.motion;
      this.controls.spawn(SPAWNS[this.slot]);
      this.arena.root.position.set(0, 0, 0);
      this.arena.root.rotation.set(0, 0, 0);
      this.arena.setVisible(true);
    }
    $('stick').hidden = mode === 'ar';
    $('look').hidden = mode === 'ar';
    this.spawnFoes();
    this.tick = (dt, frame) => this.update(dt, frame);
    this.engine.updaters.add(this.tick);
    if (mode === 'ar') this.startCalibration();
    else this.calibrated();
    this.refreshHud();
  }

  spawnFoes() {
    if (this.online) {
      this.foe = new Opponent(this.arena.root, this.foeName);
      this.foe.setPose(SPAWNS[this.slot === 1 ? 2 : 1], true);
      this.setFoeMode(this.foeMode);
    } else {
      const z = this.slot === 1 ? -2.5 : 2.5;
      this.bots = [-1.1, 0.2, 1.1].map((x, i) => {
        const o = new Opponent(this.arena.root, `Alvo ${i + 1}`);
        const bot = { o, hp: MAX_HP, x: x * 0.9, z: z - i * 0.4, phase: i * 2.1 };
        o.setPose({ x: bot.x, y: 1.4, z: bot.z }, true);
        return bot;
      });
    }
  }
  setFoeMode(mode) { this.foeMode = mode; if (this.foe) this.foe.plate.visible = mode !== 'ar'; }

  startCalibration() {
    this.calibrating = true;
    this.trigger(false);
    $('hud').classList.add('calibrating');
    if (this.online) this.net.send('player:ready', { ready: false, mode: this.mode });
    this.arena.setVisible(false);
    this.ar.reset();
    $('calib').hidden = false;
    this.calibText();
  }
  calibText() {
    const second = this.ar.points.length === 1;
    $('calib-title').textContent = second ? 'Passo 2: ponto B (azul)' : 'Passo 1: ponto A (verde)';
    $('calib-text').textContent = this.online
      ? `Os DOIS jogadores marcam os mesmos pontos do chão, na mesma ordem. Mire na marca ${second ? 'B (cerca de 3 m de A)' : 'A'} e toque em MARCAR.`
      : `Mire no chão ${second ? 'a cerca de 3 m do primeiro ponto' : 'perto de você'} e toque em MARCAR.`;
  }
  mark(usePhone) {
    const r = this.ar.mark(usePhone);
    if (r === 'semchao') return this.say('Chão ainda não detectado. Mova o celular devagar.', 2000);
    if (r === 'perto') return this.say('Pontos muito próximos (mínimo 1 m).', 2000);
    sfx.ui();
    if (this.ar.points.length < 2) return this.calibText();
    this.ar.place(this.arena.root);
    this.arena.setVisible(true);
    this.calibrating = false;
    $('calib').hidden = true;
    $('hud').classList.remove('calibrating');
    this.calibrated();
  }
  calibrated() {
    if (this.controls) this.controls.active = !this.online || this.playing;
    if (this.online) {
      this.onReady(this.mode);
      if (!this.playing) this.say('Pronto! Aguardando o adversário…');
    } else {
      this.playing = true;
      this.say('Treino: acerte os alvos', 2500);
    }
  }
  arEnded() {
    if (this.disposed) return;
    this.say('');
    this.onQuit('ar');
  }

  countdown(ms) {
    clearInterval(this.counter);
    let n = Math.round(ms / 1000);
    const step = () => {
      if (n <= 0) return clearInterval(this.counter);
      this.say(String(n--)); sfx.beep(false);
    };
    step();
    this.counter = setInterval(step, 1000);
  }
  begin(ammo) {
    clearInterval(this.counter);
    this.ammo = { ...ammo };
    this.playing = true;
    if (this.controls) { this.controls.spawn(SPAWNS[this.slot]); this.controls.active = true; }
    this.say('FOGO!', 1200); sfx.beep(true);
    this.setHp({ 1: MAX_HP, 2: MAX_HP });
    this.refreshHud();
  }
  resume(hp, ammo) { this.playing = true; this.ammo = { ...ammo }; if (this.controls) this.controls.active = true; this.setHp(hp); this.refreshHud(); }

  setHp(hp) {
    this.hp = hp[this.slot];
    const foe = hp[this.slot === 1 ? 2 : 1];
    $('hp-me').textContent = `${this.hp}/${MAX_HP}`;
    $('bar-me').style.width = `${(this.hp / MAX_HP) * 100}%`;
    $('hp-foe').textContent = `${foe}/${MAX_HP}`;
    $('bar-foe').style.width = `${(foe / MAX_HP) * 100}%`;
    this.foe?.setHp(foe);
  }
  hurt() {
    $('damage').classList.add('on');
    setTimeout(() => $('damage').classList.remove('on'), 120);
    sfx.hurt();
    if (settings.vibrate) navigator.vibrate?.(120);
  }
  opponentShot({ weapon, from, ends }) {
    sfx.shot(weapon, true);
    ends.forEach((e) => this.arena.tracer(from, e));
  }

  say(text, ms) {
    clearTimeout(this.msgTimer);
    $('message').textContent = text;
    if (ms) this.msgTimer = setTimeout(() => { $('message').textContent = ''; }, ms);
  }

  bindHud() {
    const box = $('weapons');
    box.textContent = '';
    const short = { pistol: 'PISTOLA', rifle: 'FUZIL', shotgun: 'ESPINGARDA', sniper: 'PRECISÃO' };
    ids.forEach((id) => {
      const b = document.createElement('button');
      b.textContent = short[id]; b.dataset.w = id;
      b.addEventListener('click', () => this.select(id));
      box.appendChild(b);
    });
    this.listen($('btn-fire'), 'pointerdown', (e) => { e.preventDefault(); this.trigger(true); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.listen($('btn-fire'), ev, () => this.trigger(false));
    this.listen($('btn-fire'), 'contextmenu', (e) => e.preventDefault());
    this.listen($('btn-reload'), 'click', () => this.reload());
    this.listen($('btn-mark'), 'click', () => this.mark(false));
    this.listen($('btn-mark-phone'), 'click', () => this.mark(true));
    this.listen($('btn-menu'), 'click', () => {
      this.trigger(false);
      if (document.pointerLockElement) document.exitPointerLock();
      $('pause-note').textContent = this.online ? 'A partida NÃO pausa. Sair conta como derrota se ela já começou.' : `Alvos derrubados: ${this.kills}`;
      $('pause').hidden = false;
    });
    this.listen($('btn-resume'), 'click', () => { $('pause').hidden = true; });
    this.listen($('btn-mute'), 'click', () => { settings.mute = !settings.mute; saveSettings(); applyVolume(); });
    this.listen($('btn-recenter'), 'click', () => {
      $('pause').hidden = true;
      if (this.ar) this.startCalibration(); else this.controls.recenter();
    });
    this.listen($('btn-quit'), 'click', () => this.onQuit('menu'));
  }

  select(id) {
    if (!id || id === this.weapon) return;
    this.weapon = id;
    this.reloading = null;
    clearTimeout(this.reloadTimer);
    this.nextShot = performance.now() + SWITCH_MS;
    this.viewModel.equip(id);
    sfx.swap();
    if (this.online) this.net.send('weapon', { weapon: id });
    this.refreshHud();
  }

  trigger(on) {
    const was = this.firing;
    this.firing = on;
    if (on && !was) this.shoot();
  }

  // Origem e direção do tiro em coordenadas da arena.
  aim() {
    const cam = this.engine.camera;
    cam.updateMatrixWorld();
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    const tip = origin.clone().add(forward);
    this.arena.root.updateMatrixWorld(true);
    this.arena.root.worldToLocal(origin);
    this.arena.root.worldToLocal(tip);
    return { origin: origin.toArray(), dir: tip.sub(origin).normalize().toArray() };
  }

  shoot() {
    if (!this.playing || this.calibrating || this.disposed || !$('pause').hidden) return;
    const t = performance.now();
    if (t < this.nextShot || this.reloading) return;
    const id = this.weapon, w = WEAPONS[id];
    if (this.ammo[id] <= 0) { sfx.empty(); this.reload(); return; }
    this.nextShot = t + w.interval;
    this.ammo[id]--;
    this.viewModel.fire(w.recoil);
    sfx.shot(id);
    if (id === 'shotgun' || id === 'sniper') sfx.cycle();
    if (this.controls && !this.controls.useGyro) this.controls.pitch += w.recoil * 0.008;
    if (settings.vibrate) navigator.vibrate?.(20);
    const { origin, dir } = this.aim();
    const muzzle = [origin[0] + dir[0] * 0.5, origin[1] + dir[1] * 0.5 - 0.12, origin[2] + dir[2] * 0.5];
    if (this.online) {
      this.net.send('pose', { p: origin, yaw: 0 });
      this.net.request('fire', { weapon: id, origin, dir }).then((r) => {
        if (this.disposed) return;
        if (r.weapon && r.mag !== undefined) { this.ammo[r.weapon] = r.mag; this.refreshHud(); }
        if (!r.ok) return;
        r.ends.forEach((e) => this.arena.tracer(muzzle, e));
        if (r.damage > 0) this.hitMarker(r.head, this.foe);
      });
    } else this.trainingShot(origin, dir, muzzle);
    this.refreshHud();
    if (this.ammo[id] <= 0) setTimeout(() => { if (this.weapon === id) this.reload(); }, 300);
  }

  trainingShot(origin, dir, muzzle) {
    // o tiro atinge o alvo mais próximo na linha de mira
    const alive = this.bots.filter((b) => b.hp > 0);
    const dist = (b) => Math.hypot(b.o.pose.x - origin[0], b.o.pose.z - origin[2]);
    alive.sort((a, b) => dist(a) - dist(b));
    let shot = null;
    for (const bot of alive) {
      const s = resolveShot(origin, dir, this.weapon, bot.o.pose);
      shot ??= s;
      if (s.damage <= 0) continue;
      shot = s;
      bot.hp -= s.damage;
      bot.o.setHp(bot.hp);
      this.hitMarker(s.head, bot.o);
      if (bot.hp <= 0) {
        this.kills++;
        this.say(`Alvo derrubado! Total: ${this.kills}`, 1500);
        bot.o.group.visible = false;
        setTimeout(() => { if (!this.disposed) { bot.hp = MAX_HP; bot.o.setHp(MAX_HP); bot.o.group.visible = true; } }, 2500);
      }
      break;
    }
    (shot?.ends || []).forEach((e) => this.arena.tracer(muzzle, e));
  }

  hitMarker(head, target) {
    const el = $('hitmarker');
    el.classList.toggle('head', head);
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), 90);
    target?.flash();
    sfx.hit(head);
  }

  async reload() {
    if (!this.playing || this.reloading) return;
    const id = this.weapon, w = WEAPONS[id];
    if (this.ammo[id] >= w.mag) return;
    const token = {};
    this.reloading = token;
    if (this.online) {
      const r = await this.net.request('reload', {});
      if (this.reloading !== token) return;
      if (!r.ok) { this.reloading = null; if (r.mag !== undefined) this.ammo[id] = r.mag; this.refreshHud(); return; }
    }
    this.viewModel.reload(w.reload);
    sfx.reload(w.reload);
    this.refreshHud();
    this.reloadTimer = setTimeout(() => {
      if (this.reloading !== token) return;
      this.reloading = null;
      this.ammo[id] = w.mag;
      this.refreshHud();
    }, w.reload);
  }

  refreshHud() {
    const w = WEAPONS[this.weapon];
    $('ammo').textContent = this.ammo[this.weapon];
    $('ammo-max').textContent = ` / ${w.mag}`;
    $('weapon-name').textContent = this.reloading ? 'Recarregando…' : w.name;
    $('crosshair').className = this.weapon;
    document.querySelectorAll('#weapons button').forEach((b) => b.classList.toggle('selected', b.dataset.w === this.weapon));
    $('name-foe').textContent = this.online ? this.foeName : 'Alvos (treino)';
  }

  update(dt, frame) {
    if (this.ar) this.ar.update(frame, this.arena.root);
    else this.controls.update(dt, this.engine.camera);
    if (this.firing && WEAPONS[this.weapon].auto) this.shoot();
    this.viewModel.moving = this.controls?.speed || 0;
    this.viewModel.update(dt);
    this.arena.update(dt);
    if (this.calibrating) return;
    const { origin, dir } = this.aim();
    this.time = (this.time || 0) + dt;
    if (this.foe) { this.foe.update(dt); this.foe.faceTo(origin[0], origin[2]); this.pointToFoe(origin, dir); }
    else $('arrow').hidden = true;
    for (const b of this.bots) {
      b.o.setPose({ x: b.x + Math.sin(this.time * 0.6 + b.phase) * 0.7, y: 1.4, z: b.z });
      b.o.update(dt); b.o.faceTo(origin[0], origin[2]);
    }
    if (this.online) {
      this.poseClock += dt;
      if (this.poseClock >= 1 / 15) { this.poseClock = 0; this.net.send('pose', { p: origin, yaw: Math.atan2(-dir[0], -dir[2]) }); }
    }
  }

  // Seta indicando onde está o adversário quando ele sai da tela.
  pointToFoe(origin, dir) {
    const hb = hitbox(this.foe.pose);
    const to = Math.atan2(hb.x - origin[0], hb.z - origin[2]);
    const facing = Math.atan2(dir[0], dir[2]);
    const diff = Math.atan2(Math.sin(to - facing), Math.cos(to - facing));
    const a = $('arrow');
    a.hidden = Math.abs(diff) < 0.45;
    if (!a.hidden) a.style.transform = `translate(-50%,-50%) rotate(${-diff}rad) translateY(-90px)`;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.playing = false; this.firing = false;
    clearInterval(this.counter); clearTimeout(this.reloadTimer); clearTimeout(this.msgTimer);
    this.engine.updaters.delete(this.tick);
    this.off.forEach((f) => f());
    this.controls?.dispose();
    this.ar?.stop();
    this.ar?.reticle.removeFromParent();
    stopCamera($('video'));
    this.foe?.remove();
    this.bots.forEach((b) => b.o.remove());
    this.arena.setVisible(false);
    this.arena.setDemo(false);
    this.viewModel.visible = false;
    this.say('');
    $('hud').hidden = true;
    $('pause').hidden = true;
    $('calib').hidden = true;
    $('hud').classList.remove('calibrating');
  }
}
