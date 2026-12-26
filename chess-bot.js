// How Stockfish plays at a chosen Elo.
// Stockfish can only weaken itself down to 1320. Below that, it scores every
// legal move with a quick look, and those scores are blurred before it picks
// one: the lower the Elo, the bigger the blur, so it misses more and hangs
// more, the way a beginner does.

export const MIN_ELO = 100, MAX_ELO = 3000, ENGINE_MIN = 1320;

// [Elo, blur in centipawns], measured by playing the levels against each other
// and against Stockfish's own 1320.
const BLUR = [[100, 370], [640, 210], [1080, 142], [1320, 105]];

export function blurFor(elo) {
  if (elo <= BLUR[0][0]) return BLUR[0][1];
  for (let i = 1; i < BLUR.length; i++) {
    const [e0, b0] = BLUR[i - 1], [e1, b1] = BLUR[i];
    if (elo <= e1) return b0 * (b1 / b0) ** ((elo - e0) / (e1 - e0));
  }
  return BLUR.at(-1)[1];
}

const gauss = random => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

// lines: every legal move with White's-side scores. Returns a UCI move.
export function pickBlurred(lines, white, blur, random = Math.random) {
  let best = null, top = -Infinity;
  for (const l of lines) {
    const raw = l.mate != null ? (l.mate > 0 ? 1500 : -1500) : Math.max(-1200, Math.min(1200, l.cp));
    const s = (white ? raw : -raw) + gauss(random) * blur;
    if (s > top) { top = s; best = l.pv[0]; }
  }
  return best;
}

export const levelName = elo => elo < 400 ? 'Just learned the rules' : elo < 800 ? 'Beginner' : elo < 1200 ? 'Casual' : elo < 1600 ? 'Club player' : elo < 2000 ? 'Strong club player' : elo < 2300 ? 'Expert' : elo < 2500 ? 'Master' : elo < 2800 ? 'Grandmaster' : 'Beyond any human';
