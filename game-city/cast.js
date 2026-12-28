// Draws all the people. Each body type is one mesh drawn many times; the bones and clothes of everybody sit in one small texture,
// so a crowd costs a handful of draw calls. The bodies come from game-city-src/cast.mjs.
import * as THREE from '/vendor/three.js?v=20261228155653';
import { parse } from '/game-city/data.js?v=20261228155653';
import { skin, NB } from '/game-city/body.js?v=20261228155653';
export const MOST = 192;
const W = NB * 3 + 9, FLOAT = 1015, lin = c => { const f = v => Math.pow(v / 255, 2.2); return [f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)]; };
// colour slots: skin, hair, top, bottom, shoe, dark, extra, white, lips
export const SKINS = [0xf0c8a8, 0xe4b088, 0xd49a70, 0xb87a50, 0x96603c, 0x74482c, 0x54321f, 0xecbf9c, 0xc68a5e, 0x855236], HAIRS = [0x1a1412, 0x2c1e16, 0x4a3020, 0x6e4a2c, 0xa87c48, 0xd0a868, 0x8a3a20, 0x9a968e, 0x141418, 0x241a14];
const CLOTHES = [0xe8e6e0, 0x23262c, 0x36507a, 0x8a2f34, 0x2f6a5a, 0xd8a33c, 0x6a7078, 0xb85a36, 0x5a4a7a, 0x9cb4c4, 0x4a5a3a, 0xc87a8a, 0x2a7a94, 0xcfc0a4, 0x7a3a5a, 0xf0d8c0], LEGS = [0x2c3a56, 0x3c4c6a, 0x23252a, 0x5a5448, 0x8a7a60, 0x46505a, 0x6a7888, 0x34302c], SHOES = [0xe8e6e2, 0x2a2a2e, 0x7a4a30, 0xb83a34, 0x3a5a8a, 0x4a4a50], EXTRA = [0xf0eee8, 0x2a2c32, 0xb8c4cc, 0x8a3a3a, 0xd8c8a8, 0x3a5a6a];
export function outfit(type, seed) {
  const r = (n, k) => { const v = Math.imul(seed + 17 * k + 1, 2654435761) >>> 0; return v % n; }, s = SKINS[r(SKINS.length, 1)], h = HAIRS[r(HAIRS.length, 2)]; let top = CLOTHES[r(16, 3)], legs = LEGS[r(8, 4)], shoe = SHOES[r(6, 5)], extra = EXTRA[r(6, 6)];
  if (type === 'suit') { top = [0x23272f, 0x3a3f48, 0x2a3348, 0x54483c][r(4, 3)]; legs = top; shoe = 0x201a18; extra = [0xf2f2ee, 0xdce6f0][r(2, 6)]; }
  if (type === 'officer') { top = 0x5a7590; legs = 0x1c2230; shoe = 0x15161a; extra = 0x1a2130; } if (type === 'hero') { top = 0x2f7a74; legs = 0x2b3140; shoe = 0xe8e4dc; extra = 0xefe9dc; return dress(0xc68a5e, 0x17120f, top, legs, shoe, extra); }
  if (type === 'runner') legs = [0x23262c, 0x36507a, 0x8a2f5a][r(3, 4)];
  return dress(s, h, top, legs, shoe, extra);
}
const calm = c => { const g = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => (v + (g - v) * .22) * .95 + .012); };
function dress(s, h, top, legs, shoe, extra) { const k = lin(s); return [k, lin(h), calm(lin(top)), calm(lin(legs)), calm(lin(shoe)), lin(0x1c1d22), calm(lin(extra))].concat([[.82, .82, .80], [k[0] * .82, k[1] * .5, k[2] * .5]]); }

export class Cast {
  static async load(url) { let b = await (await fetch(url)).arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return b; }
  constructor(scene, buf) {
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, T = { i2: Int16Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array }, get = a => new T[a[0]](buf, o + a[1], a[2]);
    this.names = head.names; this.sex = head.sex; this.data = new Float32Array(W * MOST * 4); this.used = 0;
    this.tex = new THREE.Texture({ data: this.data, width: W, height: MOST }); Object.assign(this.tex, { isDataTexture: true, format: THREE.RGBAFormat, type: FLOAT, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, flipY: false, unpackAlignment: 1, colorSpace: THREE.NoColorSpace });
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.FrontSide }); this.hurt = { value: 0 };
    this.mat.onBeforeCompile = s => {
      s.uniforms.uBones = { value: this.tex };
      s.vertexShader = 'uniform highp sampler2D uBones; attribute vec4 bone; attribute vec4 nrm; attribute float row; varying vec3 vCol; varying float vShine; varying vec3 vWp;\nmat4 boneAt(int b, int r){ vec4 x = texelFetch(uBones, ivec2(b*3, r), 0), y = texelFetch(uBones, ivec2(b*3+1, r), 0), z = texelFetch(uBones, ivec2(b*3+2, r), 0); return mat4(x.x,y.x,z.x,0., x.y,y.y,z.y,0., x.z,y.z,z.z,0., x.w,y.w,z.w,1.); }\nmat4 sk;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', `int rw = int(row + .5); sk = boneAt(int(bone.x + .5), rw) * bone.z / 255. + boneAt(int(bone.y + .5), rw) * (1. - bone.z / 255.);
          vec3 objectNormal = normalize(mat3(sk) * nrm.xyz); int slot = int(nrm.w * 127. + .5); vec4 c4 = texelFetch(uBones, ivec2(${NB * 3} + slot, rw), 0); vCol = c4.rgb; vShine = slot == 0 || slot == 8 ? .10 : slot == 7 ? .25 : .03;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(position * 2.0479375, 1.)).xyz; vWp = transformed;');
      s.fragmentShader = 'varying vec3 vCol; varying float vShine; varying vec3 vWp;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vCol;')
        .replace('#include <opaque_fragment>', '{ vec3 V = normalize(cameraPosition - vWp); float f = pow(1. - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.), 3.); outgoingLight += outgoingLight * f * .55 + vec3(vShine) * f * .5; }\n#include <opaque_fragment>');
    };
    this.meshes = head.names.map((_, i) => head.lods[i].map(l => {
      const g = new THREE.BufferGeometry(), nor = new THREE.BufferAttribute(get(l.nor), 4, true); g.setAttribute('position', new THREE.BufferAttribute(get(l.pos), 3, true)); g.setAttribute('normal', nor); g.setAttribute('nrm', nor); g.setAttribute('bone', new THREE.BufferAttribute(get(l.bone), 4)); g.setIndex(new THREE.BufferAttribute(get(l.idx), 1));
      const row = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('row', row); const m = new THREE.InstancedMesh(g, this.mat, MOST), I = new THREE.Matrix4(); for (let k = 0; k < MOST; k++) m.setMatrixAt(k, I); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.row = row; scene.add(m); return m;
    }));
  }
  begin() { this.used = 0; for (const t of this.meshes) for (const m of t) m.count = 0; }
  // joints: 18 world positions. Returns false if there is no room left.
  put(type, joints, look, detail, scale = 1) {
    const r = this.used; if (r >= MOST) return false; this.used++; const o = r * W * 4, D = this.data; skin(joints, this.sex[type], D, o, scale); for (let i = 0; i < 9; i++) { const q = o + (NB * 3 + i) * 4, c = look[i]; D[q] = c[0]; D[q + 1] = c[1]; D[q + 2] = c[2]; }
    const m = this.meshes[type][detail]; m.row.array[m.count++] = r; return true;
  }
  end() { this.tex.needsUpdate = true; for (const t of this.meshes) for (const m of t) { m.visible = m.count > 0; if (m.visible) m.row.needsUpdate = true; } }
}
