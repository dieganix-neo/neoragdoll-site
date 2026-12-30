// Makes the cat voices away from the game, so a new song never makes it stutter.
// In: [key, 'meow', ...what tower-meow.js wants]. Out: the same key with the samples.
import * as cat from '/games/tower-meow.js?v=20261230032022';
onmessage = ({ data: [key, how, ...args] }) => { const s = cat[how](...args); postMessage([key, s], [s.buffer]); };
