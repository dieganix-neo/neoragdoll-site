// Where the sun and moon are in the sky, for any place and moment. The sun uses the Astronomical
// Almanac's low-precision formulas, good to about a hundredth of a degree, so
// sunrise and sunset land within a few seconds of the published times.

const rad = Math.PI / 180;
const mod = (a, n) => ((a % n) + n) % n;

// Returns degrees: altitude above the horizon (true, without the air's bending)
// and azimuth clockwise from north.
export function sunPosition(ms, lat, lon) {
  const d = ms / 86400000 - 10957.5;                       // days since noon on 1 Jan 2000
  const g = mod(357.529 + .98560028 * d, 360) * rad;       // where the Earth is on its ellipse
  const q = mod(280.459 + .98564736 * d, 360);
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad;
  const tilt = (23.439 - .00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(tilt) * Math.sin(L));
  const sidereal = mod(280.46061837 + 360.98564736629 * d + lon, 360) * rad;
  const hour = sidereal - ra, phi = lat * rad;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(hour));
  return { altitude: altitude / rad, azimuth: mod(azimuth / rad, 360) };
}

// The air lifts the sun by about half a degree near the horizon (Saemundsson's formula).
export function apparent(altitude) {
  if (altitude < -1.5) return altitude + .57;
  return altitude + 1.02 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * rad) / 60;
}

// The moon, from the largest terms of its orbit: within about a third of a degree.
// Also how much of it is lit (0 new, 1 full), and whether it's still growing.
export function moonPosition(ms, lat, lon) {
  const d = ms / 86400000 - 10957.5, sin = a => Math.sin(a * rad), cos = a => Math.cos(a * rad);
  const L = 218.316 + 13.176396 * d;       // mean longitude
  const M = 134.963 + 13.064993 * d;       // distance along its ellipse
  const F = 93.272 + 13.22935 * d;         // distance from where its orbit crosses the Sun's path
  const D = 297.850 + 12.190749 * d;       // angle from the Sun
  const S = 357.529 + .98560028 * d;       // the Sun's place on its ellipse
  const long = L + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + .658 * sin(2 * D) + .214 * sin(2 * M) - .186 * sin(S) - .114 * sin(2 * F);
  const wide = 5.128 * sin(F) + .281 * sin(M + F) + .278 * sin(M - F) + .173 * sin(2 * D - F);
  const tilt = 23.439;
  const x = cos(wide) * cos(long), y = cos(tilt) * cos(wide) * sin(long) - sin(tilt) * sin(wide), z = sin(tilt) * cos(wide) * sin(long) + cos(tilt) * sin(wide);
  const dec = Math.asin(z), hour = mod(280.46061837 + 360.98564736629 * d + lon, 360) * rad - Math.atan2(y, x), phi = lat * rad;
  const high = Math.asin(Math.sin(phi) * z + Math.cos(phi) * Math.cos(dec) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(hour));
  const ahead = mod(long - (280.459 + .98564736 * d + 1.915 * sin(S)), 360);
  // It's near enough for our place on the Earth to lower it by up to a degree.
  return { altitude: high / rad - .95 * Math.cos(high), azimuth: mod(azimuth / rad, 360), lit: (1 - cos(ahead)) / 2, growing: ahead < 180 };
}
