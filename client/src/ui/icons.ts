// Hand-authored icon set (24x24, rounded strokes). Original drawings.
const S = 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor"';

const P: Record<string, string> = {
  home: `<path ${S} d="M3.5 11.2 12 4l8.5 7.2"/><path ${S} d="M6 9.6V19a1.5 1.5 0 0 0 1.5 1.5H10v-5.2h4v5.2h2.5A1.5 1.5 0 0 0 18 19V9.6"/>`,
  shop: `<path ${S} d="M5 8h14l-1.2 11.2A1.8 1.8 0 0 1 16 21H8a1.8 1.8 0 0 1-1.8-1.8z"/><path ${S} d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>`,
  trophy: `<path ${S} d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path ${S} d="M7.5 6H4.5v1.5A3 3 0 0 0 7.8 10.5M16.5 6h3v1.5a3 3 0 0 1-3.3 3"/><path ${S} d="M12 14v3.5M8.5 20.5h7M9.5 20.5l.6-3h3.8l.6 3"/>`,
  user: `<circle ${S} cx="12" cy="8.5" r="4"/><path ${S} d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>`,
  friends: `<circle ${S} cx="9" cy="9" r="3.5"/><path ${S} d="M2.8 19.5c.6-3.4 3-5.2 6.2-5.2s5.6 1.8 6.2 5.2"/><path ${S} d="M15.2 5.8a3.3 3.3 0 0 1 0 6.4M17.4 14.6c2 .6 3.4 2.2 3.8 4.9"/>`,
  gear: `<circle ${S} cx="12" cy="12" r="3.2"/><path ${S} d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle ${S} cx="12" cy="12" r="6.6"/>`,
  chat: `<path ${S} d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/><path ${S} d="M8.5 9.2h7M8.5 12.2h4"/>`,
  lock: `<rect ${S} x="5" y="10.5" width="14" height="10" rx="2.5"/><path ${S} d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle ${F} cx="12" cy="15.5" r="1.6"/>`,
  crown: `<path ${F} d="M3.2 8.2 7.6 12 12 5l4.4 7 4.4-3.8-1.6 10.3H4.8z"/><rect ${F} x="4.6" y="19.2" width="14.8" height="2.2" rx="1.1"/>`,
  plus: `<path ${S} stroke-width="3.2" d="M12 5v14M5 12h14"/>`,
  minus: `<path ${S} stroke-width="3.2" d="M5 12h14"/>`,
  close: `<path ${S} stroke-width="3.2" d="M6 6l12 12M18 6 6 18"/>`,
  back: `<path ${S} stroke-width="3" d="M14.5 5.5 8 12l6.5 6.5"/>`,
  next: `<path ${S} stroke-width="3" d="M9.5 5.5 16 12l-6.5 6.5"/>`,
  sound: `<path ${F} d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path ${S} d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>`,
  music: `<path ${S} d="M9 17.5V6l10-2v11.5"/><circle ${F} cx="6.8" cy="17.6" r="2.6"/><circle ${F} cx="16.8" cy="15.6" r="2.6"/>`,
  fullscreen: `<path ${S} d="M4.5 9V5.5a1 1 0 0 1 1-1H9M15 4.5h3.5a1 1 0 0 1 1 1V9M19.5 15v3.5a1 1 0 0 1-1 1H15M9 19.5H5.5a1 1 0 0 1-1-1V15"/>`,
  exit: `<path ${S} d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14"/><path ${S} d="M10.5 12h9.5M16.5 8.5 20 12l-3.5 3.5"/>`,
  play: `<path ${F} d="M7.5 4.8c0-1 1.1-1.6 2-1.1l10.3 6.9a1.6 1.6 0 0 1 0 2.8L9.5 20.3c-.9.5-2-.1-2-1.1z"/>`,
  bolt: `<path ${F} d="M13.5 2.5 4.8 13.2h6.1l-1.4 8.3 8.7-10.7h-6.1z"/>`,
  robot: `<rect ${S} x="5" y="8" width="14" height="11" rx="3.5"/><path ${S} d="M12 8V4.5"/><circle ${F} cx="12" cy="3.8" r="1.5"/><circle ${F} cx="9.3" cy="13" r="1.6"/><circle ${F} cx="14.7" cy="13" r="1.6"/><path ${S} d="M2.8 12.5v3M21.2 12.5v3"/>`,
  refresh: `<path ${S} d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path ${S} d="M19.5 4.5v4.2h-4.2"/>`,
  check: `<path ${S} stroke-width="3.4" d="M5 12.5l4.5 4.5L19 7.5"/>`,
  star: `<path ${F} d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>`,
  gift: `<rect ${S} x="4" y="9" width="16" height="11.5" rx="2"/><path ${S} d="M3 9h18M12 9v11.5"/><path ${S} d="M12 9c-1.5-3.8-6-4.6-6-2 0 1.6 2.6 2 6 2zm0 0c1.5-3.8 6-4.6 6-2 0 1.6-2.6 2-6 2z"/>`,
  calendar: `<rect ${S} x="4" y="5.5" width="16" height="15" rx="2.5"/><path ${S} d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><circle ${F} cx="9" cy="14.5" r="1.3"/><circle ${F} cx="15" cy="14.5" r="1.3"/>`,
  shirt: `<path ${S} d="M8.5 4 4 6.5 5.8 10.5l2.2-1V20h8V9.5l2.2 1L20 6.5 15.5 4c-.5 1.6-1.8 2.5-3.5 2.5S9 5.6 8.5 4z"/>`,
  hat: `<path ${S} d="M5.5 15c0-5 2.8-9 6.5-9s6.5 4 6.5 9"/><path ${S} d="M3 15.5c0 1.6 4 3 9 3s9-1.4 9-3-4-1.8-9-1.8-9 .2-9 1.8z"/>`,
  bomb: `<circle ${S} cx="10.5" cy="13.5" r="6.5"/><path ${S} d="M15 9l2.5-2.5"/><path ${S} d="M17.5 6.5c.8-1.6 2.6-1.6 3-.2"/><path ${S} stroke-width="2" d="M7.6 11.2a3.2 3.2 0 0 1 2.6-2"/>`,
  sparkle: `<path ${F} d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5z"/><path ${F} d="M19 15.5c.3 2 1.2 2.9 3.2 3.2-2 .3-2.9 1.2-3.2 3.2-.3-2-1.2-2.9-3.2-3.2 2-.3 2.9-1.2 3.2-3.2z"/>`,
  search: `<circle ${S} cx="10.5" cy="10.5" r="6"/><path ${S} d="M15 15l5 5"/>`,
  send: `<path ${F} d="M3.5 11.1 19.6 4.2c.9-.4 1.8.5 1.4 1.4l-6.9 16.1c-.4.9-1.7.8-1.9-.1l-1.6-6.2-6.2-1.6c-.9-.2-1-1.5-.1-1.9z"/>`,
  map: `<path ${S} d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path ${S} d="M9 4.5v13M15 6.5v13"/>`,
  edit: `<path ${S} d="M14.5 5.5l4 4L9 19H5v-4z"/><path ${S} d="M12.5 7.5l4 4"/>`,
  keyboard: `<rect ${S} x="2.5" y="6" width="19" height="12" rx="2.5"/><path ${S} d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h1.5M6.5 14h11"/>`,
  flame: `<path ${F} d="M12 2.5c.8 3.4 5.8 6 5.8 11a5.8 5.8 0 0 1-11.6 0c0-2.6 1.4-4.2 2.6-5.4.2 1.8 1 2.9 2.1 3.4-.6-3.1.2-6.3 1.1-9z"/>`,
  shoe: `<path ${F} d="M3 15.5c0-2.8.6-6.2 1.6-8.4.3-.7 1.2-.8 1.7-.2 1 1.2 2.3 1.6 3.6 1.3l1.6 3c2.5.7 6 1.3 8 2.3 1 .5 1.5 1.5 1.5 2.6v1.4H3z"/><rect ${F} x="3" y="18.2" width="18" height="2.3" rx="1.1"/>`,
  boot: `<path ${F} d="M7 3h6.5v8.5l5.4 2.2c1.3.5 2.1 1.8 2.1 3.2V19H4.5V14c0-1.2.8-2 1.7-2.4L7 11.2z"/><rect ${F} x="4.5" y="19.6" width="16.5" height="1.9" rx=".9"/>`,
  shield: `<path ${F} d="M12 2.5 20 5.5v6.2c0 4.6-3.3 8.4-8 9.8-4.7-1.4-8-5.2-8-9.8V5.5z"/>`,
  needle: `<path ${S} d="M5 19l9.8-9.8M14 6.5l3.5 3.5M16 4.5l3.5 3.5M18 3.5l2.5 2.5"/><path ${S} d="M7.5 13.5l3 3"/>`,
  skull: `<path ${F} d="M12 3c-4.7 0-8 3.2-8 7.4 0 2.6 1.3 4.4 3 5.4V19a1 1 0 0 0 1 1h1.5v-2h1.5v2h2v-2h1.5v2H16a1 1 0 0 0 1-1v-3.2c1.7-1 3-2.8 3-5.4C20 6.2 16.7 3 12 3zM8.8 13.4a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm6.4 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/>`,
  bubble: `<circle ${S} cx="12" cy="12" r="8.5"/><path ${S} stroke-width="2.2" d="M8 9.5a4.5 4.5 0 0 1 3-2.5"/>`,
  sword: `<path ${S} d="M14.5 4.5H19.5V9.5L10 19l-5-5z"/><path ${S} d="M4 15l5 5M3 21l2.5-2.5"/>`,
  medal: `<path ${S} d="M8 3h3l1.5 5M16 3h-3l-1.5 5"/><circle ${S} cx="12" cy="14.5" r="6"/><path ${F} d="M12 11.2l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z"/>`,
  heart: `<path ${F} d="M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 6.1-8.5 11.2-8.5 11.2z"/>`,
  info: `<circle ${S} cx="12" cy="12" r="8.5"/><path ${S} d="M12 11v5.5"/><circle ${F} cx="12" cy="7.8" r="1.5"/>`,
  warn: `<path ${S} d="M12 3.5 21 19.5H3z"/><path ${S} d="M12 10v4.5"/><circle ${F} cx="12" cy="17" r="1.4"/>`,
  users: `<circle ${S} cx="8" cy="9" r="3"/><circle ${S} cx="16" cy="9" r="3"/><path ${S} d="M2.5 19c.5-3 2.6-4.6 5.5-4.6s5 1.6 5.5 4.6M13.4 14.6c.8-.2 1.7-.2 2.6-.2 2.9 0 5 1.6 5.5 4.6"/>`,
  palette: `<path ${S} d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.8-1 1.3-2-.6-1.2.1-2.5 1.5-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/><circle ${F} cx="7.8" cy="11" r="1.4"/><circle ${F} cx="10.5" cy="7.3" r="1.4"/><circle ${F} cx="15" cy="7.8" r="1.4"/>`,
  gem: `<path ${S} d="M7 4.5h10l3.5 5L12 20 3.5 9.5z"/><path ${S} d="M3.5 9.5h17M9.5 4.5 8 9.5l4 10.5 4-10.5-1.5-5"/>`,
  coin: `<circle ${S} cx="12" cy="12" r="8.5"/><path ${S} d="M12 7.5v9M9.5 9.8c.5-1 1.4-1.3 2.5-1.3 1.5 0 2.5.8 2.5 1.8 0 2.4-5 1.3-5 3.7 0 1 1 1.8 2.5 1.8 1.1 0 2-.3 2.5-1.3"/>`,
  eye: `<path ${S} d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle ${F} cx="12" cy="12" r="3"/>`,
  eyeOff: `<path ${S} d="M4 4l16 16M10 6c.6-.1 1.3-.2 2-.2 6 0 9.5 6.4 9.5 6.4s-1 1.8-2.9 3.5M6.7 7.6C4 9.3 2.5 12.2 2.5 12.2S6 18.5 12 18.5c1.7 0 3.1-.4 4.3-1"/>`,
  pause: `<rect ${F} x="6" y="4.5" width="4.2" height="15" rx="1.6"/><rect ${F} x="13.8" y="4.5" width="4.2" height="15" rx="1.6"/>`,
  logout: `<path ${S} d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10"/><path ${S} d="M9.5 12h11M17 8.5l3.5 3.5-3.5 3.5"/>`,
  filter: `<path ${S} d="M4 5.5h16l-6.2 7.3v5.4l-3.6 1.8v-7.2z"/>`,
  target: `<circle ${S} cx="12" cy="12" r="8"/><circle ${S} cx="12" cy="12" r="4"/><circle ${F} cx="12" cy="12" r="1.4"/>`,
  rank: `<rect ${F} x="3.5" y="13" width="5" height="8" rx="1.2"/><rect ${F} x="9.5" y="7.5" width="5" height="13.5" rx="1.2"/><rect ${F} x="15.5" y="10.5" width="5" height="10.5" rx="1.2"/>`,
  copy: `<rect ${S} x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path ${S} d="M15.5 5.5v-.8A1.7 1.7 0 0 0 13.8 3H5.2A1.7 1.7 0 0 0 3.5 4.7v8.6A1.7 1.7 0 0 0 5.2 15h.8"/>`,
  trash: `<path ${S} d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-13"/>`,
  invite: `<circle ${S} cx="9.5" cy="8.5" r="3.8"/><path ${S} d="M2.8 20c.6-3.6 3.2-5.6 6.7-5.6 1.4 0 2.6.3 3.6.9M18.5 13v7M15 16.5h7"/>`,
  dice: `<rect ${S} x="4" y="4" width="16" height="16" rx="4"/><circle ${F} cx="8.5" cy="8.5" r="1.5"/><circle ${F} cx="15.5" cy="15.5" r="1.5"/><circle ${F} cx="12" cy="12" r="1.5"/>`,
  flag: `<path ${S} d="M5.5 21V4M5.5 4.5h11l-2.2 4 2.2 4h-11"/>`,
  timer: `<circle ${S} cx="12" cy="13.5" r="7.5"/><path ${S} d="M12 9.5v4l2.5 2M9.5 2.8h5"/>`,
};

export type IconName = keyof typeof P | string;

/** Returns a span containing the inline SVG icon. */
export function icon(name: IconName, size = 22, extraClass = ''): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'ico' + (extraClass ? ' ' + extraClass : '');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24">${P[name] ?? P.info}</svg>`;
  return s;
}
