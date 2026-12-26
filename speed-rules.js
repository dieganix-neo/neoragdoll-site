// The rules both speed tests share with their leaderboard (functions/api/speed.js), so the page and
// the server always work a score out the same way.
export const TIMES = [1, 5, 10, 30, 60];          // seconds a CPS test can last
export const ROUNDS = 5;                          // rounds in a reaction test
export const TOO_SOON = 100;                      // ms: nobody reacts faster, so the tap was a guess
export const TOO_SLOW = 3000;                     // ms: nobody is there
export const WAIT = [1500, 5000];                 // ms before the screen turns green
export const BOARDS = ['reaction', ...TIMES.map(t => `cps-${t}`)];
const MAX_CPS = 30, MIN_AVERAGE = 130;

export const average = list => list.reduce((a, b) => a + b, 0) / list.length;
export const cps = (count, secs) => Math.round(count / secs * 10) / 10;

// Clicks per second over the test, in at most 30 slices. A click is its time in ms since the first one.
export function slices(clicks, secs) {
  const size = { 1: .2, 5: .5, 60: 2 }[secs] || 1, list = Array(Math.round(secs / size)).fill(0);
  for (const at of clicks) list[Math.min(list.length - 1, Math.floor(at / 1000 / size))]++;
  return list.map((n, i) => ({ from: i * size, to: (i + 1) * size, value: n / size }));
}
// The most clicks in any one second.
export function peak(clicks) {
  let most = 0;
  for (let i = 0, j = 0; i < clicks.length; i++) { while (clicks[i] - clicks[j] >= 1000) j++; most = Math.max(most, i - j + 1); }
  return most;
}
// An auto clicker is far steadier than a hand: its gaps are all nearly the same.
export function robotic(clicks) {
  const gaps = clicks.slice(1).map((at, i) => at - clicks[i]);
  if (gaps.length < 10) return false;
  const mean = average(gaps);
  return Math.sqrt(average(gaps.map(g => (g - mean) ** 2))) < mean * .03;
}

const whole = (list, low, high) => Array.isArray(list) && list.every(n => Number.isInteger(n) && n >= low && n <= high);
// What a finished test scores on a board, or why it can't go on one.
export function judge(board, data) {
  if (board === 'reaction') {
    if (!whole(data, TOO_SOON, TOO_SLOW) || data.length !== ROUNDS) return { error: 'Bad request' };
    const score = Math.round(average(data));
    return score < MIN_AVERAGE ? { error: `Averages under ${MIN_AVERAGE} ms can’t go on the leaderboard.` } : { score };
  }
  const secs = Number(board.slice(4));
  if (!whole(data, 0, secs * 1000) || !data.length || data.some((at, i) => i && at < data[i - 1])) return { error: 'Bad request' };
  const score = cps(data.length, secs);
  if (score > MAX_CPS) return { error: `Scores over ${MAX_CPS} CPS can’t go on the leaderboard.` };
  if (robotic(data)) return { error: 'That looks like an auto clicker, so it can’t go on the leaderboard.' };
  return { score };
}
// The quickest a real test could have been over, in ms, counted from when the server heard it start.
export const shortest = (board, data) => board === 'reaction' ? average(data) * ROUNDS + WAIT[0] * ROUNDS : Number(board.slice(4)) * 1000;
export const better = (board, a, b) => board === 'reaction' ? a < b : a > b;
