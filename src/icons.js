// Vector icon set. 24x24 grid, stroke icons drawn with currentColor.
const P = {
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/>',
  bag: '<rect x="5" y="8" width="14" height="13" rx="3"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 13h6"/>',
  graut: '<path d="M8 7 9.5 3.5h5L16 7c2.5 2 3 4.5 3 7.5 0 3.5-2.5 6-7 6s-7-2.5-7-6c0-3 .5-5.5 3-7.5z"/><path d="M7.5 12.5h9"/>',
  sand: '<path d="M2.5 19.5C5 12 8.5 9.5 12 9.5s7 2.5 9.5 10z"/><path d="M8 16.5h.01M12 14.5h.01M15.5 17h.01"/>',
  brick: '<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><path d="M2.5 12h19M8.5 6.5v5.5M15.5 12v5.5"/>',
  mortar: '<path d="M3 11h18c0 4.5-3.5 8-9 8s-9-3.5-9-8z"/><path d="M9.5 6.5 15.5 3"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.3 6.5 20.4l1-6.3-4.5-4.4 6.2-.9z"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7"/><path d="M12 17h.01"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  music: '<path d="M9 17.5V5l10-2v12.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  musicOff: '<path d="M9 17.5V5l10-2v12.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/><path d="M3 3l18 18"/>',
  tree: '<path d="M12 2.5 18.5 11h-3.2L20 17.5H4L8.7 11H5.5z"/><path d="M12 17.5V21.5"/>',
  mixer: '<rect x="3" y="8" width="18" height="8" rx="3"/><path d="M3 12h18M7 16v4M17 16v4"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  boots: '<path d="M8 3h5v10h6.5v4a2.5 2.5 0 0 1-2.5 2.5H8z"/>',
  magnet: '<path d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3z"/>',
  axe: '<path d="M4 20 12.5 11.5"/><path d="M9.5 6.5c2-2.5 6-3 9.5-1.5-1.5 3.5-4 6-6.5 6.5z"/>',
  hammer: '<path d="M14 4.5 19.5 10l-2 2-5.5-5.5z"/><path d="M12 7 4.5 14.5a1.6 1.6 0 0 0 2.3 2.3L14.3 9.3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  arrow: '<path d="M12 3l7 18-7-4-7 4z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8 20h8M9 17h6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  moon: '<path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z"/>',
  wall: '<path d="M3 20.5V8h3.5V5h3.5v3h4V5h3.5v3H21v12.5z"/><path d="M3 14h18M9.5 8v6M15 14v6.5M7 14v6.5"/>',
  titan: '<circle cx="12" cy="4.8" r="2.6"/><path d="M7.5 21.5 9 11h6l1.5 10.5"/><path d="M9 11 4.5 15.5M15 11l4.5 4.5M10.5 21.5v-4.5M13.5 21.5v-4.5"/>',
  alert: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  land: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M12 3.5v17M3.5 12h17"/>',
  shield: '<path d="M12 3 20 6v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5L15.5 9.5"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6"/>',
};

export function icon(name, cls = '') {
  const body = P[name];
  if (!body) return '';
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

// Fill every [data-icon] placeholder in the markup with its vector icon.
export function hydrate(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
}
