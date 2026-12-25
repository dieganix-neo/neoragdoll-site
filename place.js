// Finds the visitor's location without a permission prompt. Cloudflare's reading of
// their connection is usually right to the city. If that isn't available, or it
// disagrees with the device's clock (a VPN), the device's time zone is used instead.

import { zonePlace } from '/tz-places.js?v=20261225003453';

const KEY = 'neo-place';
const deviceZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
};

// The wall-clock time in a zone, to compare two zones that may have different names.
function wallClock(zone, at) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(at);
}
function sameClock(zone, at = new Date()) {
  try { return wallClock(zone, at) === wallClock(undefined, at); } catch { return false; }
}

function fromDevice() {
  // Without a known zone, the clock's offset still gives a rough longitude.
  return zonePlace(deviceZone()) || { lat: 40, lon: Math.max(-180, Math.min(180, -new Date().getTimezoneOffset() / 4)) };
}

// For previewing: /?at=2026-06-21T12:00Z&lat=51.5&lon=-0.13
const params = new URLSearchParams(location.search);
const number = name => params.has(name) && Number.isFinite(Number(params.get(name))) ? Number(params.get(name)) : null;
const started = Date.now(), fakeStart = Date.parse(params.get('at') || '');
export const skyNow = () => Number.isNaN(fakeStart) ? Date.now() : fakeStart + Date.now() - started;

// Calls back straight away with the best guess, then again if a better location arrives.
export function watchPlace(callback) {
  const lat = number('lat'), lon = number('lon');
  if (lat !== null && lon !== null) {
    callback({ lat, lon });
    return;
  }
  let place = null;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.device === deviceZone() && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) place = saved;
  } catch {}
  callback(place || fromDevice());

  async function look() {
    try {
      const res = await fetch('/api/where');
      const found = await res.json();
      if (!Number.isFinite(found.lat) || !Number.isFinite(found.lon)) return;
      if (found.zone && !sameClock(found.zone)) {
        try { localStorage.removeItem(KEY); } catch {}
        callback(fromDevice());
        return;
      }
      try { localStorage.setItem(KEY, JSON.stringify({ lat: found.lat, lon: found.lon, device: deviceZone() })); } catch {}
      callback(found);
    } catch {}   // offline, or no Cloudflare: the first guess stands
  }
  look();
  // Someone who left the tab open and travelled gets their new sky when they come back.
  let looked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - looked < 30 * 60000) return;
    looked = Date.now();
    look();
  });
}
