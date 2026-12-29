// How every leaderboard keeps its scores in KV, so that a lower score can never take the place of a higher one.
//   <prefix><name>:<score>:<time>   nothing inside; the score is in the key's metadata, so one list() reads a board
// KV can take a minute to show a new key everywhere, so "is this better than the old score?" may be answered
// from an old list. That is why a save only ever adds a key and never writes over one: a board shows the best
// key of each name, and a key is deleted only when a better one of the same name has been seen.
// (Scores from before 2026-12-29 have no score and time in their key. They count like any other.)
export const KEPT = 200;
const owner = (prefix, key) => prefix + key.slice(prefix.length).split(':')[0];   // names are URI encoded: no colons
const clean = ({ key, id, ...score }) => score;

// Every name's best score, best first, and the keys those have beaten
async function read(kv, prefix, order) {
  const all = [], best = new Map(), beaten = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    for (const k of page.keys) if (k.metadata) all.push({ key: k.name, id: owner(prefix, k.name), ...k.metadata });
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  for (const s of all.sort(order)) best.has(s.id) ? beaten.push(s.key) : best.set(s.id, s);
  return { board: [...best.values()], beaten };
}
export const board = async (kv, prefix, order) => (await read(kv, prefix, order)).board.map(clean);

// Saves entry ({ name, at, and the score }) if it beats the name's best. tag: the score as text, for the key.
export async function keep(kv, prefix, order, entry, tag) {
  const id = prefix + encodeURIComponent(entry.name.toLowerCase()), key = `${id}:${tag}:${entry.at}`;
  let { board: all, beaten } = await read(kv, prefix, order);
  const before = all.find(s => s.id === id), better = !before || order({ ...entry, at: 0 }, { ...before, at: 0 }) < 0;
  if (better) {
    all = [...all.filter(s => s.id !== id), { key, id, ...entry }].sort(order);
    if (all.findIndex(s => s.id === id) < KEPT) {
      await kv.put(key, '', { metadata: entry });
      if (before) beaten.push(before.key);
    }
    beaten.push(...all.splice(KEPT).filter(s => s.id !== id).map(s => s.key));
  }
  return { all: all.map(clean), rank: all.findIndex(s => s.id === id) + 1, better, best: better ? entry : clean(before), beaten: beaten.slice(0, 10) };
}
