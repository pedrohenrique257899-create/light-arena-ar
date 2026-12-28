// Salas X1 e regras. Vida, munição, cadência e resultado existem somente aqui.
import { randomInt, randomUUID } from 'node:crypto';
import { MAX_HP, COUNTDOWN_MS, SWITCH_MS, WEAPONS, SPAWNS, resolveShot } from '../shared/rules.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function attachGame(io, opts = {}) {
  const graceMs = opts.graceMs ?? 20000;
  const lobbyGraceMs = opts.lobbyGraceMs ?? 90000; // tempo para copiar o código e voltar
  const countdownMs = opts.countdownMs ?? COUNTDOWN_MS;
  const idleMs = opts.idleMs ?? 30 * 60 * 1000;
  const now = opts.now ?? Date.now;
  const rooms = new Map();
  const closed = new Set(); // códigos já usados nunca voltam enquanto o servidor estiver ligado

  const newCode = () => {
    let c;
    do { c = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); }
    while (rooms.has(c) || closed.has(c));
    return c;
  };
  const cleanName = (n, fallback) =>
    (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) : '') || fallback;
  const freshAmmo = () => Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, w.mag]));

  const makePlayer = (socket, slot, name) => ({
    slot, name, token: randomUUID(), sid: socket.id, connected: true, timer: null,
    ready: false, mode: null, hp: MAX_HP, ammo: freshAmmo(), weapon: 'pistol',
    pose: { ...SPAWNS[slot] }, poseAt: 0, nextShot: 0, reloadUntil: 0, reloading: null,
  });

  const publicState = (room) => ({
    code: room.code, phase: room.phase,
    players: room.players.filter(Boolean).map((p) => ({
      slot: p.slot, name: p.name, connected: p.connected, ready: p.ready, mode: p.mode, host: p.slot === 1,
    })),
  });
  const broadcast = (room) => io.to(room.code).emit('room:state', publicState(room));
  const toPlayer = (p, ev, data) => { if (p && p.connected) io.to(p.sid).emit(ev, data); };
  const other = (room, p) => room.players[p.slot === 1 ? 1 : 0];
  const hpMap = (room) => Object.fromEntries(room.players.filter(Boolean).map((p) => [p.slot, p.hp]));

  function closeRoom(room, reason) {
    clearTimeout(room.countdown);
    clearTimeout(room.idle);
    room.players.forEach((p) => p && clearTimeout(p.timer));
    room.phase = 'ended';
    rooms.delete(room.code);
    closed.add(room.code);
    if (reason) io.to(room.code).emit('room:closed', { reason });
    io.in(room.code).socketsLeave(room.code);
  }

  function finish(room, winner, reason) {
    if (room.phase === 'ended') return;
    room.phase = 'ended';
    const loser = other(room, winner);
    io.to(room.code).emit('match:over', { winner: winner.slot, loser: loser.slot, reason, hp: hpMap(room) });
    closeRoom(room);
  }

  function cancelCountdown(room) {
    clearTimeout(room.countdown);
    if (room.phase === 'countdown') room.phase = 'preparing';
  }

  // Remove um jogador antes da partida começar.
  function removeBeforeMatch(room, player) {
    cancelCountdown(room);
    clearTimeout(player.timer);
    room.players[player.slot - 1] = null;
    const rest = room.players.find(Boolean);
    if (!rest) return closeRoom(room);
    if (rest.slot === 2) { rest.slot = 1; rest.pose = { ...SPAWNS[1] }; room.players = [rest, null]; }
    rest.ready = false;
    room.phase = 'lobby';
    toPlayer(rest, 'room:slot', { slot: rest.slot });
    broadcast(room);
  }

  function tryCountdown(room) {
    const [a, b] = room.players;
    if (room.phase !== 'preparing' || !a?.ready || !b?.ready || !a.connected || !b.connected) return;
    room.phase = 'countdown';
    io.to(room.code).emit('match:countdown', { ms: countdownMs });
    broadcast(room);
    room.countdown = setTimeout(() => {
      room.phase = 'playing';
      clearTimeout(room.idle);
      room.idle = setTimeout(() => closeRoom(room, 'Tempo máximo da partida esgotado.'), idleMs);
      for (const p of room.players) { p.hp = MAX_HP; p.ammo = freshAmmo(); p.reloading = null; p.nextShot = 0; }
      io.to(room.code).emit('match:start', { hp: hpMap(room), ammo: freshAmmo() });
      broadcast(room);
    }, countdownMs);
  }

  function settleReload(p) {
    if (p.reloading && now() >= p.reloadUntil - 80) {
      p.ammo[p.reloading] = WEAPONS[p.reloading].mag;
      p.reloading = null;
    }
  }

  function validVec(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 100); }

  io.on('connection', (socket) => {
    let room = null;
    let token = null;
    let attempts = [];
    const me = () => (room && rooms.get(room.code) === room ? room.players.find((p) => p && p.token === token && p.sid === socket.id) : null);
    const limited = () => {
      const t = now();
      attempts = attempts.filter((x) => t - x < 60000);
      attempts.push(t);
      return attempts.length > 20;
    };
    const on = (ev, fn) => socket.on(ev, (data, ack) => {
      const reply = typeof ack === 'function' ? ack : typeof data === 'function' ? data : () => {};
      try { fn(data && typeof data === 'object' ? data : {}, reply); }
      catch (err) { console.error(ev, err); reply({ ok: false, error: 'Erro no servidor.' }); }
    });

    function enter(r, player, reply) {
      room = r; token = player.token;
      socket.join(r.code);
      reply({ ok: true, code: r.code, slot: player.slot, token: player.token });
      broadcast(r);
    }

    on('room:create', (data, reply) => {
      if (me()) return reply({ ok: false, error: 'Você já está em uma sala.' });
      if (limited()) return reply({ ok: false, error: 'Muitas tentativas. Aguarde um minuto.' });
      if (rooms.size >= 500) return reply({ ok: false, error: 'Servidor cheio.' });
      const r = { code: newCode(), phase: 'lobby', players: [null, null], countdown: null, idle: null };
      const p = makePlayer(socket, 1, cleanName(data.name, 'Jogador 1'));
      r.players[0] = p;
      rooms.set(r.code, r);
      r.idle = setTimeout(() => closeRoom(r, 'Sala expirada por inatividade.'), idleMs);
      enter(r, p, reply);
    });

    on('room:join', (data, reply) => {
      if (me()) return reply({ ok: false, error: 'Você já está em uma sala.' });
      if (limited()) return reply({ ok: false, error: 'Muitas tentativas. Aguarde um minuto.' });
      const code = String(data.code ?? '').toUpperCase().trim();
      if (closed.has(code)) return reply({ ok: false, error: 'Esta sala já foi encerrada. Crie uma nova.' });
      const r = rooms.get(code);
      if (!r) return reply({ ok: false, error: 'Sala não encontrada. Confira o código.' });
      if (r.players[0] && r.players[1]) return reply({ ok: false, error: 'Sala cheia: já existem 2 jogadores.' });
      if (r.phase !== 'lobby') return reply({ ok: false, error: 'A partida já começou.' });
      const p = makePlayer(socket, 2, cleanName(data.name, 'Jogador 2'));
      r.players[1] = p;
      enter(r, p, reply);
    });

    on('room:rejoin', (data, reply) => {
      const r = rooms.get(String(data.code ?? ''));
      const p = r?.players.find((x) => x && x.token === data.token);
      if (!p) return reply({ ok: false, error: 'A sala não existe mais.' });
      clearTimeout(p.timer);
      p.sid = socket.id; p.connected = true;
      enter(r, p, reply);
      io.to(r.code).emit('opponent:back', { slot: p.slot });
      if (r.phase === 'playing') socket.emit('match:resume', { hp: hpMap(r), ammo: p.ammo });
      tryCountdown(r);
    });

    on('room:leave', (_d, reply) => {
      const p = me();
      if (!p) return reply({ ok: true });
      const r = room;
      socket.leave(r.code);
      if (r.phase === 'playing') finish(r, other(r, p), 'desistencia');
      else removeBeforeMatch(r, p);
      room = null; token = null;
      reply({ ok: true });
    });

    on('match:start', (_d, reply) => {
      const p = me();
      if (!p) return reply({ ok: false, error: 'Você não está em uma sala.' });
      if (p.slot !== 1) return reply({ ok: false, error: 'Só quem criou a sala pode iniciar.' });
      if (room.phase !== 'lobby') return reply({ ok: false, error: 'A partida já foi iniciada.' });
      const [a, b] = room.players;
      if (!a?.connected || !b?.connected) return reply({ ok: false, error: 'São necessários 2 jogadores conectados.' });
      room.phase = 'preparing';
      a.ready = b.ready = false;
      reply({ ok: true });
      io.to(room.code).emit('match:prepare');
      broadcast(room);
    });

    on('player:ready', (data, reply) => {
      const p = me();
      if (!p || !['preparing', 'countdown', 'playing'].includes(room.phase)) return reply({ ok: false });
      p.mode = ['ar', 'camera', 'demo'].includes(data.mode) ? data.mode : 'demo';
      p.ready = data.ready !== false;
      reply({ ok: true });
      if (!p.ready) cancelCountdown(room);
      broadcast(room);
      tryCountdown(room);
    });

    on('pose', (data) => {
      const p = me();
      if (!p || !validVec(data.p)) return;
      let [x, y, z] = data.p;
      x = Math.max(-10, Math.min(10, x)); z = Math.max(-10, Math.min(10, z)); y = Math.max(0.3, Math.min(2.4, y));
      const t = now();
      if (room.phase === 'playing' && p.poseAt) {
        const max = 6 * Math.min(1, (t - p.poseAt) / 1000) + 0.25; // limite contra "teletransporte"
        const dx = x - p.pose.x, dz = z - p.pose.z, dist = Math.hypot(dx, dz);
        if (dist > max) { x = p.pose.x + (dx / dist) * max; z = p.pose.z + (dz / dist) * max; }
      }
      p.pose = { x, y, z, yaw: Number.isFinite(data.yaw) ? data.yaw : 0 };
      p.poseAt = t;
      toPlayer(other(room, p), 'opponent:pose', p.pose);
    });

    on('weapon', (data) => {
      const p = me();
      if (!p || !Object.hasOwn(WEAPONS, data.weapon) || data.weapon === p.weapon) return;
      settleReload(p);
      p.reloading = null;
      p.weapon = data.weapon;
      p.nextShot = Math.max(p.nextShot, now() + SWITCH_MS);
    });

    on('reload', (_d, reply) => {
      const p = me();
      if (!p || room.phase !== 'playing') return reply({ ok: false });
      settleReload(p);
      const w = WEAPONS[p.weapon];
      if (p.reloading || p.ammo[p.weapon] >= w.mag) return reply({ ok: false, mag: p.ammo[p.weapon] });
      p.reloading = p.weapon;
      p.reloadUntil = now() + w.reload;
      reply({ ok: true, ms: w.reload });
    });

    on('fire', (data, reply) => {
      const p = me();
      if (!p || room.phase !== 'playing') return reply({ ok: false, reason: 'fase' });
      const foe = other(room, p);
      if (!foe.connected) return reply({ ok: false, reason: 'pausa', mag: p.ammo[p.weapon] });
      if (!validVec(data.origin) || !validVec(data.dir)) return reply({ ok: false, reason: 'dados' });
      settleReload(p);
      const w = WEAPONS[p.weapon];
      const fail = (reason) => reply({ ok: false, reason, mag: p.ammo[p.weapon], weapon: p.weapon });
      if (data.weapon !== p.weapon) return fail('arma');
      if (p.reloading) return fail('recarregando');
      if (p.ammo[p.weapon] <= 0) return fail('vazio');
      const t = now();
      if (t < p.nextShot - 70) return fail('cadencia');
      const [ox, oy, oz] = data.origin;
      if (Math.hypot(ox - p.pose.x, oy - p.pose.y, oz - p.pose.z) > 1) return fail('origem');
      p.nextShot = Math.max(t, p.nextShot) + w.interval;
      p.ammo[p.weapon]--;
      const shot = resolveShot(data.origin, data.dir, p.weapon, foe.pose);
      const damage = Math.min(shot.damage, foe.hp);
      foe.hp -= damage;
      reply({ ok: true, mag: p.ammo[p.weapon], weapon: p.weapon, damage, head: shot.head, ends: shot.ends });
      toPlayer(foe, 'opponent:shot', { weapon: p.weapon, from: data.origin, ends: shot.ends });
      if (damage > 0) {
        io.to(room.code).emit('hp', { hp: hpMap(room), target: foe.slot, damage, head: shot.head });
        if (foe.hp <= 0) finish(room, p, 'abate');
      }
    });

    socket.on('disconnect', () => {
      const p = me();
      if (!p) return;
      const r = room;
      p.connected = false;
      const inMatch = r.phase === 'playing';
      if (!inMatch) { cancelCountdown(r); p.ready = false; }
      const ms = inMatch || r.phase === 'preparing' ? graceMs : lobbyGraceMs;
      io.to(r.code).emit('opponent:lost', { slot: p.slot, ms });
      broadcast(r);
      p.timer = setTimeout(() => {
        if (rooms.get(r.code) !== r || p.connected) return;
        if (r.phase !== 'playing') return removeBeforeMatch(r, p);
        const foe = other(r, p);
        if (foe.connected) finish(r, foe, 'desconexao');
        else closeRoom(r);
      }, ms);
    });
  });

  return { rooms, closed, close: () => [...rooms.values()].forEach((r) => closeRoom(r)) };
}
