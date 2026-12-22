// Pictogrammes communs aux deux registres.
const paths = {
  edit: '<path d="m15 5 4 4M4 20l5-1 12-12a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L5 15zM13 20h8"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
  restore: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2"/>',
  dots: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
  photos: '<rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="m4 18 5-4 3 2 4-5 5 5"/>',
  thermo: '<path d="M14.75 13.3V5a3 3 0 1 0-6 0v8.3a5 5 0 1 0 6 0Z"/><path d="M11.75 17V9.5M17.8 5h2.3M17.8 9h1.7"/><circle cx="11.75" cy="17.25" r="1" fill="currentColor"/>',
  camera: '<path d="M4.6 6.7h2.8L9 4.1h6l1.6 2.6h2.8A2.6 2.6 0 0 1 22 9.3v8A2.7 2.7 0 0 1 19.3 20H4.7A2.7 2.7 0 0 1 2 17.3v-8a2.6 2.6 0 0 1 2.6-2.6Z"/><circle cx="12" cy="13" r="3.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  adjust: '<path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h3m5 0h10"/><circle cx="8.5" cy="6" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/><circle cx="8.5" cy="18" r="2.2"/>',
  minus: '<path d="M5 12h14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="3.7"/><path d="M4.6 20c0-3.4 3.3-5.8 7.4-5.8s7.4 2.4 7.4 5.8"/>',
  search: '<circle cx="10.6" cy="10.6" r="7.1"/><path d="m16 16 5 5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4M16.5 3v4M3 10.1h18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  list: '<path d="M8.8 5.5H21M8.8 12H21M8.8 18.5H21M3.3 5.5H4M3.3 12H4M3.3 18.5H4" stroke-width="2.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.8v5.5l3.5 2"/>',
  expand: '<path d="M9 4H5a1 1 0 0 0-1 1v4M15 4h4a1 1 0 0 1 1 1v4M15 20h4a1 1 0 0 0 1-1v-4M9 20H5a1 1 0 0 1-1-1v-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  fridge: '<rect x="5" y="2.5" width="14" height="18.5" rx="2.5"/><path d="M5 9h14M8.5 5.5v1M8.5 12.5V15M8 21v1M16 21v1"/>',
  cloud: '<path d="M5.5 18.5a4.5 4.5 0 0 1 0-9 6.5 6.5 0 0 1 12.8 1.2 4 4 0 0 1-.3 7.8Z"/>',
  ok: '<path d="m4.5 12 5 5 10-10"/>',
  refresh: '<path d="M3 9a9.3 9.3 0 0 1 16-3l2 3M21 4v5h-5M21 15a9.3 9.3 0 0 1-16 3l-2-3M3 20v-5h5"/>',
  pending: '<path d="M6 17.5A4.4 4.4 0 0 1 6 9a6 6 0 0 1 12 1 4.2 4.2 0 0 1 0 8M12 21v-9m-3 3 3-3 3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  zoom: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M10 7v6M7 10h6"/>',
  reduce: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/>',
};

export function icon(name, size = 20) {
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
