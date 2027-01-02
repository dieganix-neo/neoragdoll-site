// The homepage with a controller: the arrows choose, A opens, Y shows All Apps.
import { scene } from '/gamepad.js?v=20270102020456';
const home = window.neoHome;
scene({
  active: () => !home.busy(), root: () => home.sheet(), back: () => home.sheeted(false), repeat: true, stick: true,
  play(name) { if (name === 'left') home.step(-1); else if (name === 'right') home.step(1); else if (name === 'a') home.open(); else if (name === 'y' || name === 'up') home.sheeted(true); },
  controls: () => [['arrows', 'Choose'], ['a', 'Open'], ['y', 'All Apps'], ['b', 'Back']],
});
