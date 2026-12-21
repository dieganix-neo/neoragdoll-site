// Parser for the SNBT text that "/data get entity" prints, e.g.
// {Health: 20.0f, Pos: [1.5d, 64.0d, -3.2d], UUID: [I; 1, 2, 3, 4], id: "minecraft:stone"}
export function parseSNBT(src) {
  let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const fail = m => { throw new Error(`SNBT ${m} at ${i}`); };
  function str() {
    const q = src[i++]; let out = '';
    while (i < src.length) {
      const c = src[i++];
      if (c === '\\') {
        const n = src[i++];
        if (n === 'n') out += '\n';
        else if (n === 't') out += '\t';
        else if (n === 'u') { out += String.fromCharCode(parseInt(src.substr(i, 4), 16)); i += 4; }
        else out += n;
      } else if (c === q) return out;
      else out += c;
    }
    fail('unterminated string');
  }
  function bare() {
    const s = i;
    while (i < src.length && /[\w.+\-]/.test(src[i])) i++;
    if (s === i) fail('unexpected ' + JSON.stringify(src[i]));
    return src.slice(s, i);
  }
  function scalar(tok) {
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([bslfd]?)$/i.exec(tok);
    if (m) return Number(m[1]);
    if (tok === 'true') return true;
    if (tok === 'false') return false;
    return tok;
  }
  function value() {
    ws();
    const c = src[i];
    if (c === '{') {
      i++; const o = {}; ws();
      if (src[i] === '}') { i++; return o; }
      for (;;) {
        ws();
        const k = (src[i] === '"' || src[i] === "'") ? str() : bare();
        ws(); if (src[i++] !== ':') fail('expected :');
        o[k] = value(); ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return o; }
        fail('expected , or }');
      }
    }
    if (c === '[') {
      i++; ws();
      if (/^[BIL];/.test(src.substr(i, 2))) { i += 2; }
      const a = []; ws();
      if (src[i] === ']') { i++; return a; }
      for (;;) {
        a.push(value()); ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return a; }
        fail('expected , or ]');
      }
    }
    if (c === '"' || c === "'") return str();
    return scalar(bare());
  }
  const v = value();
  return v;
}

// "/data get entity X" output -> object (or null when the player is not found).
export function entityData(text) {
  const k = text.indexOf('entity data: ');
  if (k < 0) return null;
  try { return parseSNBT(text.slice(k + 13)); } catch (e) { console.warn(e); return null; }
}

// Plain text of a text component (string, {text, extra} or array).
export function textOf(c) {
  if (c == null) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(textOf).join('');
  return (c.text ?? c.translate ?? '') + (c.extra ? c.extra.map(textOf).join('') : '');
}
