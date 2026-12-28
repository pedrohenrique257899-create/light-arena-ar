// Conexão com o servidor (Socket.IO). Só conecta quando o jogador usa o modo online.
export const net = {
  socket: null,
  handlers: {},
  connect() {
    if (!window.io) return false;
    if (!this.socket) {
      this.socket = window.io();
      for (const [ev, fn] of Object.entries(this.handlers)) this.socket.on(ev, fn);
    } else if (!this.socket.connected) this.socket.connect();
    return true;
  },
  on(ev, fn) { this.handlers[ev] = fn; },
  send(ev, data) { if (this.socket?.connected) this.socket.emit(ev, data); },
  request(ev, data = {}) {
    return new Promise((resolve) => {
      if (!this.connect()) return resolve({ ok: false, error: 'Servidor de multiplayer indisponível.' });
      const timer = setTimeout(() => resolve({ ok: false, error: 'O servidor não respondeu. Se ele estava parado, aguarde 1 minuto e tente de novo.' }), 8000);
      this.socket.emit(ev, data, (res) => { clearTimeout(timer); resolve(res); });
    });
  },
};
