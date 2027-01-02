// Every app on the site, once. The homepage shows them in this order, and /apps/<id> reads its download from here.
// [address, name, icon and picture (tools-cards.js), colour, other words that find it, a line of its own]
// An address is the app's own page. `site` is the address it has to itself, if it has one.
(() => {
  const C = { green: '#4fd46b', red: '#ff5a4a', blue: '#5fb4ff', purple: '#c08bff', gold: '#ffd84d', orange: '#ffae4d', pink: '#ff7ab8', cyan: '#5fd8ff', lime: '#8fd14f' };
  const app = (id, page, name, icon, c, words, does = '', more = {}) => ({ id, page, name, icon, c: C[c], does, words: `${name} ${words}`.toLowerCase(), ...more });
  const tool = (id, ...rest) => app(id, `/tools/${id}`, ...rest);
  const game = (id, name, c, words, does) => app(id, `/tools/games/${id}`, name, 'game-' + id, c, 'game ' + words, does);
  const get = (id, name, icon, c, words, does) => app(id, `/apps/${id}`, name, icon, c, 'windows pc mac download app ' + words, does, { get: true });
  const site = (id, name, icon, c, words, does) => app(id, `https://${id}.neoragdoll.co.uk/`, name, icon, c, words, does, { site: `https://${id}.neoragdoll.co.uk` });
  window.neoList = [
    tool('chess', 'Chess', 'chess', 'lime', 'puzzles review trainer coach stockfish board game'),
    { ...game('caped-cat', 'Tower of the Caped Cat', 'red', 'cat dungeon slayer sword bow zombies boss cape', 'Climb the tower, sword in its teeth'), site: 'https://cat.neoragdoll.co.uk' },
    tool('ragdoll-lab', 'Ragdoll Lab', 'ragdoll', 'green', 'game physics active ragdoll sandbox puzzle web swing fight neo', 'Mind the trapdoor'),
    game('nine-lives', 'Nine Lives', 'green', 'zombie survival waves sentry guns co-op coop online two players neo creed', 'Zombies in waves, alone or with friends'),
    app('typing-test', '/typetest/', 'Typing test', 'type', 'gold', 'wpm speed monkeytype keyboard', '', { site: 'https://typetest.neoragdoll.co.uk' }),
    tool('notes', 'Notes', 'notes', 'gold', 'write text notepad list places coordinates minecraft'),
    tool('world-map', 'Live World Map', 'world', 'green', 'minecraft server chat 3d players mobs'),
    app('krillion', '/krillion/', 'Krillion', 'krillion', 'red', 'game rarest answer quiz', '', { site: 'https://krillion.neoragdoll.co.uk' }),
    tool('flight-simulator', 'Flight Simulator', 'flight', 'blue', 'game plane fly pilot jet airport islands', 'Fly over the Ragdoll Islands'),
    tool('marrow-lane', 'Marrow Lane', 'marrow', 'red', 'game horror scary tube station london underground ps1 train', 'Miss your stop. Don’t run'),
    game('flappy-cat', 'Flappy Cat', 'pink', 'bird ragdoll arcade', 'Tap to fly, mind the posts'),
    game('deep-miner', 'Deep Miner', 'gold', 'minecraft creeper diamonds lava', 'Dig down, outrun the lava'),
    game('blocks', 'Blocks', 'purple', 'falling blocks puzzle', 'Fill rows, clear lines'),
    game('snake', 'Snake', 'green', 'apple arcade', 'Eat, grow, don’t crash'),
    game('2048', '2048', 'cyan', 'numbers tiles puzzle', 'Join gems up to 2048'),
    game('minesweeper', 'Minesweeper', 'blue', 'mines bombs flags puzzle', 'Find every mine'),
    tool('seed-map', 'Seed Map', 'seed', 'green', 'minecraft biomes villages structures'),
    tool('nether-calculator', 'Nether calculator', 'nether', 'purple', 'minecraft portal coordinates'),
    tool('xray-pack', 'Xray Pack Maker', 'xray', 'cyan', 'minecraft resource pack ores'),
    tool('rocket-league', 'Rocket League Tracker', 'rank', 'blue', 'rl mmr rank'),
    tool('unit-converter', 'Unit converter', 'units', 'gold', 'weight length temperature kg lb miles'),
    tool('file-converter', 'File converter', 'convert', 'cyan', 'png jpg mp3 mp4 image audio video'),
    tool('file-compressor', 'File compressor', 'compress', 'orange', 'smaller shrink size zip'),
    tool('background-remover', 'Background remover', 'background', 'red', 'cut out photo image transparent png'),
    tool('cool-letters', 'Cool Letters', 'letters', 'purple', 'fancy text font cursive'),
    tool('share-a-video', 'Share a video', 'video', 'red', 'upload link clip'),
    tool('reaction-test', 'Reaction time', 'reaction', 'gold', 'speed reflex test'),
    tool('cps-test', 'CPS test', 'cps', 'cyan', 'clicks per second speed'),
    get('neo-launcher', 'NEO Launcher', 'launcher', 'green', 'minecraft mods play', 'Starts Minecraft, any version, with your mods'),
    get('neo-clips', 'NEO Clips', 'clips', 'red', 'record screen replay', 'Saves the last 30 seconds of your screen'),
    get('neo-notes', 'NEO Notes', 'pinnednote', 'gold', 'overlay pins pinned text minecraft coordinates on top', 'Your notes, pinned on top of your games'),
    get('neo-auto-clicker', 'Auto Clicker', 'clicker', 'gold', 'mouse', 'Clicks for you, as fast as you set it'),
    get('neo-macro-recorder', 'Macro Recorder', 'macro', 'cyan', 'keyboard mouse', 'Records your keys and mouse, then plays them back'),
    get('neo-timer', 'Timer', 'timer', 'cyan', 'stopwatch countdown', 'A stopwatch that floats over your games'),
    get('neo-pin', 'Pin', 'pin', 'red', 'always on top', 'Keeps any window on top of the others'),
    site('passwords', 'Passwords', 'pass', 'gold', 'vault login key', 'Your vault'),
    site('2fa', '2FA codes', 'codes', 'cyan', 'authenticator sign in'),
    site('server', 'Server', 'server', 'green', 'minecraft dashboard console'),
  ];
})();
