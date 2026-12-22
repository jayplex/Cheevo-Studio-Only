// 👁 Shows one saved key to the person at this computer, so they can check it. Keys are otherwise only ever sent to
// the page as dots. Only the boxes listed here, one at a time, and only for the app's own page on this computer.
const PATHS = ['apiKey', 'updates.token', 'obs.password', 'alertVoice.apiKey', 'video.apiKey', 'streamelements.jwt', 'extras.discord.webhook',
  'bot.ai.apiKey', 'bot.ai.tts.apiKey', 'bot.ai.voice.sttKey', 'chat.youtube.clientSecret', 'chat.kick.clientSecret', 'chat.tiktok.apiKey', 'chat.facebook.token', 'chat.rumble.url'];
const HOOK = 'extras.discord.hooks'; // extra Discord webhooks: looked up by their id

function value(config, key, id) {
  const get = p => p.split('.').reduce((o, k) => o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined, config);
  let v;
  if (key === HOOK) { const h = get(HOOK); v = ((Array.isArray(h) ? h : []).find(x => x && id && x.id === id) || {}).webhook; }
  else if (PATHS.includes(key)) v = get(key);
  else return null; // not a key box
  return typeof v === 'string' ? v : '';
}
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
// Asked from this computer, by the app's own page (not another website, another device or a tunnel)?
function allowed(req) {
  const h = req.headers || {}, ip = String((req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, '');
  if (ip !== '::1' && !ip.startsWith('127.')) return false;
  if (!LOCAL.test(h.host || '') || h['x-forwarded-for'] || h.forwarded || h['cf-connecting-ip']) return false;
  return h.origin === 'http://' + h.host;
}
module.exports = { PATHS, HOOK, value, allowed };
