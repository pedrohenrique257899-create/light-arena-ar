import { WEAPONS } from '/shared/rules.js';
import { createEngine } from './engine.js';
import { Arena } from './arena.js';
import { ViewModel, buildWeapon } from './weapons.js';
import { arSupport } from './ar.js';
import { Match } from './match.js';
import { net } from './net.js';
import { settings, saveSettings } from './settings.js';
import { sfx, unlockAudio, applyVolume } from './audio.js';

const $ = (id) => document.getElementById(id);
let engine, arena, viewModel, match = null;
let room = null; // { code, slot, token, state }
let training = false, mode = 'demo', arInfo = { ok: false, why: 'verificando…' };
let preview = null;

function toast(text, ms = 3500) {
  const t = $('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('on'), ms);
}
function show(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `s-${name}`));
  if (name !== 'arsenal') closePreview();
}

function endMatch() {
  if (!match) return;
  const m = match;
  match = null;
  m.dispose();
}
function goHome() {
  endMatch();
  room = null; training = false;
  show('home');
}
async function leave() {
  const inRoom = !!room;
  endMatch();
  if (inRoom) await net.request('room:leave');
  goHome();
}

// ---------- preparação ----------
const HELP = {
  ar: 'A câmera será pedida agora. Você vai marcar dois pontos no chão (A e B). No X1, os dois jogadores usam as MESMAS marcas, no mesmo lugar.',
  camera: 'A câmera e o sensor de movimento serão pedidos agora. Gire o celular para mirar e use o controle para andar. O adversário aparece como um alvo na arena virtual.',
  demo: 'Sem câmera. Computador: clique para travar o mouse, WASD anda, clique atira, R recarrega, 1–4 troca. Celular: arraste para mirar.',
};
function selectMode(m) {
  mode = m;
  document.querySelectorAll('.mode').forEach((b) => b.classList.toggle('selected', b.dataset.mode === m));
  $('prepare-help').textContent = HELP[m];
}
async function openPrepare() {
  $('prepare-title').textContent = training ? 'Treino solo' : 'Preparar para o X1';
  show('prepare');
  arInfo = await arSupport();
  const b = document.querySelector('[data-mode="ar"]');
  b.disabled = !arInfo.ok;
  $('ar-status').textContent = arInfo.ok ? 'Recomendado. Você anda de verdade pela arena.' : arInfo.why;
  const phone = matchMedia('(pointer: coarse)').matches;
  selectMode(arInfo.ok ? 'ar' : phone && window.isSecureContext ? 'camera' : 'demo');
}

async function enterArena() {
  if (match) return;
  const players = room?.state?.players || [];
  const foe = players.find((p) => p.slot !== room?.slot);
  const m = new Match({
    engine, arena, viewModel, net,
    online: !training,
    slot: room?.slot || 1,
    foeName: foe?.name || 'Adversário',
    foeMode: foe?.mode,
    onReady: (md) => net.request('player:ready', { mode: md }),
    onQuit: (why) => {
      if (why === 'menu') return leave();
      // saiu da AR pelo botão voltar do celular
      endMatch();
      if (room) net.request('player:ready', { ready: false, mode });
      toast('Você saiu da AR. Toque em ENTRAR NA ARENA para voltar.');
      openPrepare();
    },
  });
  match = m;
  try {
    await m.enter(mode);
    if (match !== m) return;
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    if (room?.state?.phase === 'playing') { const r = await net.request('room:rejoin', room); if (!r.ok) toast(r.error); }
  } catch (err) {
    console.error(err);
    if (match === m) endMatch();
    const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
    toast(denied ? 'Permissão negada. Libere a câmera no navegador ou use o modo Demonstração.' : `Não foi possível iniciar este modo: ${err.message}`, 6000);
    openPrepare();
  }
}

// ---------- salas ----------
function renderLobby() {
  const s = room.state;
  $('room-code').textContent = room.code;
  const list = $('player-list');
  list.textContent = '';
  for (const slot of [1, 2]) {
    const p = s?.players.find((x) => x.slot === slot);
    const li = document.createElement('li');
    const a = document.createElement('span'), b = document.createElement('span');
    if (p) {
      a.textContent = `${p.name}${slot === room.slot ? ' (você)' : ''}`;
      b.textContent = !p.connected ? 'reconectando…' : p.host ? 'criador' : 'conectado';
      li.className = p.connected ? '' : 'off';
    } else { a.textContent = 'Aguardando jogador…'; b.textContent = `vaga ${slot}`; li.className = 'empty'; }
    li.append(a, b);
    list.appendChild(li);
  }
  const full = s?.players.filter((p) => p.connected).length === 2;
  $('btn-start').disabled = !(full && room.slot === 1);
  $('lobby-hint').textContent = !full ? 'São necessários exatamente 2 jogadores.' : room.slot === 1 ? 'Tudo pronto. Pode iniciar.' : 'Aguardando o criador iniciar.';
}

async function enterRoom(ev, data) {
  const r = await net.request(ev, data);
  if (!r.ok) return toast(r.error);
  room = { code: r.code, slot: r.slot, token: r.token, state: room?.state?.code === r.code ? room.state : null };
  training = false;
  renderLobby();
  show('lobby');
}

function bindNetwork() {
  net.on('room:state', (state) => {
    // o primeiro estado pode chegar junto com a resposta de criar/entrar
    if (!room) { pendingState = state; return; }
    if (state.code !== room.code) return;
    room.state = state;
    renderLobby();
    const foe = state.players.find((p) => p.slot !== room.slot);
    if (match && foe) match.setFoeMode(foe.mode);
    if (state.phase === 'lobby') {
      if (match) { endMatch(); toast('O adversário saiu. Voltando à sala.'); }
      show('lobby');
    }
  });
  net.on('room:slot', ({ slot }) => { if (room) room.slot = slot; });
  net.on('match:prepare', () => openPrepare());
  net.on('match:countdown', ({ ms }) => match?.countdown(ms));
  net.on('match:start', ({ ammo }) => { if (room?.state) room.state.phase = 'playing'; match?.begin(ammo); });
  net.on('match:resume', ({ hp, ammo }) => match?.resume(hp, ammo));
  net.on('opponent:pose', (p) => match?.foe?.setPose(p));
  net.on('opponent:shot', (d) => match?.opponentShot(d));
  net.on('opponent:lost', ({ ms }) => {
    const text = `Adversário desconectado. Aguardando até ${Math.round(ms / 1000)} s…`;
    match?.say(text); toast(text);
  });
  net.on('opponent:back', ({ slot }) => { if (room && slot !== room.slot) match?.say('Adversário voltou!', 1500); });
  net.on('hp', ({ hp, target }) => {
    if (!match || !room) return;
    match.setHp(hp);
    if (target === room.slot) match.hurt();
  });
  net.on('match:over', ({ winner, reason, hp }) => {
    if (!room) return;
    const win = winner === room.slot;
    const names = Object.fromEntries((room.state?.players || []).map((p) => [p.slot, p.name]));
    endMatch();
    $('result-title').textContent = win ? 'VITÓRIA' : 'DERROTA';
    document.querySelector('.result').className = `result ${win ? 'win' : 'lose'}`;
    const why = { abate: win ? 'Você zerou a vida do adversário.' : 'Sua vida chegou a zero.', desistencia: win ? 'O adversário saiu da partida.' : 'Você saiu da partida.', desconexao: win ? 'O adversário perdeu a conexão.' : 'Você perdeu a conexão.' };
    $('result-text').textContent = why[reason] || '';
    $('result-score').textContent = [1, 2].map((s) => `${names[s] || `Jogador ${s}`}: ${hp[s]}`).join('  ×  ');
    room = null;
    show('result');
    sfx.result(win);
  });
  net.on('room:closed', ({ reason }) => { toast(reason); goHome(); });
  net.on('connect', async () => {
    if (!room?.token) return;
    const r = await net.request('room:rejoin', { code: room.code, token: room.token });
    if (!r.ok && room) { toast(r.error); goHome(); return; }
    if (match?.playing === false && match.calibrating !== true && room) net.request('player:ready', { mode: match.mode });
  });
  net.on('disconnect', () => { if (room) { toast('Conexão perdida. Reconectando…'); match?.say('Reconectando…'); } });
}
let pendingState = null;

// ---------- arsenal ----------
function openArsenal() {
  show('arsenal');
  const list = $('arsenal-list');
  list.textContent = '';
  for (const [id, w] of Object.entries(WEAPONS)) {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = w.name;
    b.addEventListener('click', () => { sfx.swap(); previewWeapon(id); });
    b.dataset.w = id;
    list.appendChild(b);
  }
  previewWeapon('pistol');
}
function previewWeapon(id) {
  closePreview();
  const w = WEAPONS[id];
  document.querySelectorAll('#arsenal-list .btn').forEach((b) => b.classList.toggle('selected', b.dataset.w === id));
  $('arsenal-info').textContent = `Dano ${w.damage}${w.pellets > 1 ? ` × ${w.pellets}` : ''} · Carregador ${w.mag} · ${(1000 / w.interval).toFixed(1)} tiros/s · Recarga ${(w.reload / 1000).toFixed(1)} s`;
  const { root } = buildWeapon(id);
  root.traverse((o) => { if (o.userData.hand) o.visible = false; }); // vitrine sem as mãos
  engine.scene.add(root);
  const tick = (dt) => {
    const e = engine.camera.projectionMatrix.elements;
    const depth = Math.max(1.1, 0.55 * e[0]);
    engine.camera.position.set(0, 0, 0);
    engine.camera.quaternion.set(0, 0, 0, 1);
    root.position.set(0, 0.05, -depth);
    root.rotation.y += dt * 0.8;
  };
  engine.updaters.add(tick);
  preview = { root, tick };
}
function closePreview() {
  if (!preview) return;
  engine.updaters.delete(preview.tick);
  preview.root.removeFromParent();
  preview = null;
}

// ---------- configurações ----------
function bindSettings() {
  const fields = { 'set-name': 'name', 'set-volume': 'volume', 'set-mute': 'mute', 'set-sens': 'sens', 'set-vibrate': 'vibrate', 'set-low': 'low' };
  for (const [id, key] of Object.entries(fields)) {
    const el = $(id);
    if (el.type === 'checkbox') el.checked = settings[key]; else el.value = settings[key];
    el.addEventListener('input', () => {
      settings[key] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
      saveSettings(); applyVolume(); engine.resize();
    });
  }
}

const actions = {
  home: goHome,
  train: () => { training = true; room = null; openPrepare(); },
  create: async () => { pendingState = null; await enterRoom('room:create', { name: settings.name }); applyPending(); },
  join: () => { show('join'); $('code-input').focus(); },
  'do-join': async () => {
    const code = $('code-input').value.trim().toUpperCase();
    if (code.length !== 6) return toast('Digite os 6 caracteres do código.');
    pendingState = null;
    await enterRoom('room:join', { code, name: settings.name }); applyPending();
  },
  copy: async () => {
    try { await navigator.clipboard.writeText(room.code); toast('Código copiado'); }
    catch { toast('Copie manualmente o código exibido.'); }
  },
  start: async () => { const r = await net.request('match:start'); if (!r.ok) toast(r.error); },
  leave,
  enter: enterArena,
  arsenal: openArsenal,
  settings: () => show('settings'),
};
function applyPending() {
  if (room && pendingState?.code === room.code) { room.state = pendingState; renderLobby(); }
  pendingState = null;
}

try {
  engine = createEngine($('gl'));
  arena = new Arena(engine.scene);
  viewModel = new ViewModel(engine.camera, engine.renderer);
  bindNetwork();
  bindSettings();
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act], [data-mode]');
    if (!el || el.disabled) return;
    unlockAudio(); sfx.ui();
    if (el.dataset.mode) selectMode(el.dataset.mode);
    else actions[el.dataset.act]?.();
  });
  document.addEventListener('pointerdown', unlockAudio);
  window.__ready = true;
} catch (err) {
  console.error(err);
  toast('Este aparelho não conseguiu iniciar os gráficos 3D (WebGL).', 60000);
}
