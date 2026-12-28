const KEY = 'light-arena-settings';
const defaults = { name: '', volume: 0.7, mute: false, sens: 1, vibrate: true, low: false };
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* sem armazenamento */ }
export const settings = { ...defaults, ...saved };
export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignora */ }
}
