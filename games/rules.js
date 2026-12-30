// The games in the Games folder, and what a score may be. Shared by the pages (/games/) and the
// leaderboards (functions/api/games.js), so keep it free of imports.
export const GAMES = {
  blocks: { name: 'Blocks', about: 'Fill rows with falling blocks before they reach the top.' },
  snake: { name: 'Snake', about: 'Eat apples, grow longer, and don’t bite yourself.' },
  2048: { name: '2048', about: 'Slide matching gems together until you reach 2048.' },
  minesweeper: { name: 'Minesweeper', about: 'Clear the field without setting off a mine. The first tap is always safe.' },
  'flappy-cat': { name: 'Flappy Cat', about: 'Fly a ragdoll cat between the scratching posts.' },
  'caped-cat': { name: 'Caped Cat', title: 'Tower of the Caped Cat', about: 'Fight up a tower of zombies in a very good cape. Alone, or two cats on one screen or online.' },
  'nine-lives': { name: 'Nine Lives', about: 'Neo and Creed against waves of zombies. Buy guns, build sentries, and play alone, together or online.' },
  'deep-miner': { name: 'Deep Miner', about: 'Dig for diamonds, dodge creepers and stay ahead of the lava.' },
};
// low: the lowest score wins (a time, in tenths of a second). most: the points nobody can beat in one second.
// before: a word in front of the score. min: the lowest score that can go on the board.
export const BOARDS = {
  blocks: { label: 'Blocks', most: 5000, min: 1 },
  snake: { label: 'Snake', most: 4, min: 1 },
  2048: { label: '2048', most: 600, min: 4 },
  'mines-easy': { label: 'Easy', low: true, min: 5 },
  'mines-medium': { label: 'Medium', low: true, min: 80 },
  'mines-hard': { label: 'Hard', low: true, min: 250 },
  'flappy-cat': { label: 'Flappy Cat', most: 1.1, min: 1 },
  'caped-cat': { label: 'One cat', most: .25, min: 1, before: 'Floor ' },
  'caped-cat-duo': { label: 'Two cats', most: .25, min: 1, before: 'Floor ' },
  'nine-lives': { label: 'Alone', most: .12, min: 1, before: 'Wave ' },
  'nine-lives-team': { label: 'Together', most: .12, min: 1, before: 'Wave ' },
  'deep-miner': { label: 'Deep Miner', most: 150, min: 1 },
  // The flight simulator (/flight/)
  'flight-islands': { label: 'Down the river', low: true, min: 1200 },
  'flight-landing': { label: 'Landings', most: 40, top: 3000, min: 1 },
};
export const boardOf = id => Object.hasOwn(BOARDS, id) ? BOARDS[id] : undefined;
export const better = (board, a, b) => boardOf(board).low ? a < b : a > b;
export const shown = (board, score) => boardOf(board).low ? `${(score / 10).toFixed(1)}s` : (boardOf(board).before || '') + score.toLocaleString('en-GB');
// Why a score can't go on a board, or nothing. ms: how long ago the server heard the game start.
export function refuse(board, score, ms) {
  const b = boardOf(board);
  if (!Number.isInteger(score) || score < b.min || score > (b.top || 1e7)) return 'That score can’t go on the leaderboard.';
  if (b.low ? ms < score * 100 - 1500 : score > b.most * (ms / 1000 + 2)) return 'That was too quick to be a real game.';
}
