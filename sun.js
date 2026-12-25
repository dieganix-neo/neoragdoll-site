// Where the sun is in the sky, for any place and moment. Uses the Astronomical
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
