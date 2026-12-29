// The picture: how good it is, and keeping it smooth. A device starts on the level its graphics chip suggests.
// While you play, the picture's sharpness follows the frame rate; if that isn't enough the level itself changes.
import { WebGLRenderer, WebGLRenderTarget, HalfFloatType, LinearFilter, ShaderMaterial, Mesh, PlaneGeometry, OrthographicCamera, Vector2, NoBlending, AdditiveBlending, ACESFilmicToneMapping, PCFShadowMap } from '/vendor/three-racing.js?v=20261229170009';

// sharp: most pixels per point. shadows: 0 off to 3. glow: lights bloom. scenery: 0 to 3. shine: car paint and water. smooth: samples per pixel
export const LEVELS = {
  low: { sharp: 1, shadows: 0, glow: 0, scenery: 0, shine: 0, smooth: 1, view: 0 },
  medium: { sharp: 1.25, shadows: 1, glow: 0, scenery: 1, shine: 1, smooth: 1, view: 1 },
  high: { sharp: 1.75, shadows: 2, glow: 1, scenery: 2, shine: 2, smooth: 1, view: 2 },
  ultra: { sharp: 3, shadows: 3, glow: 1, scenery: 3, shine: 2, smooth: 1, view: 3 },
};
export const NAMES = ['low', 'medium', 'high', 'ultra'];

// A first guess from the name of the graphics chip, how many cores there are and the size of the screen
export function guess(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info'), chip = String(info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER)), cores = navigator.hardwareConcurrency || 4, touch = navigator.maxTouchPoints > 1;
  if (/swiftshader|llvmpipe|software|basic render/i.test(chip)) return 0;
  if (/RTX|RX (6|7|9)\d{3}|Radeon Pro|Arc.*A7|M[1-9] (Pro|Max|Ultra)/i.test(chip)) return 3;
  if (/GTX|Radeon RX|Arc|Apple M\d/i.test(chip)) return 2;
  if (/Apple/i.test(chip)) return cores >= 8 ? 2 : 1;   // Safari only ever says "Apple GPU"
  if (/Intel|UHD|Iris|Vega/i.test(chip)) return /Iris Xe|Arc/i.test(chip) ? 1 : 0;
  if (/Adreno.*[67]\d\d|Mali-G[67]\d\d|Immortalis/i.test(chip)) return 1;
  return touch || cores < 8 ? 0 : 1;
}

const quadVert = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export function makeGfx(canvas) {
  // Some drivers turn down the wishes, so ask again with none. null: the browser won't give 3D at the moment.
  const wish = { antialias: true, powerPreference: 'high-performance', stencil: false, alpha: false }, context = canvas.getContext('webgl2', wish) || canvas.getContext('webgl2'); if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, ...wish });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.type = PCFShadowMap; renderer.info.autoReset = false;
  const gl = renderer.getContext(), best = guess(gl), canGlow = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const quad = new Mesh(new PlaneGeometry(2, 2)), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
  const pass = (frag, uniforms, extra) => new ShaderMaterial({ uniforms, vertexShader: quadVert, fragmentShader: frag, depthTest: false, depthWrite: false, blending: NoBlending, ...extra });
  const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 u; vec3 g(vec2 o){ vec3 c = min(texture2D(t, u + o * px).rgb, 40.); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.1, 2.6, l) / (1. + l * .06); } return c; }
    void main(){ vec3 c = g(vec2(0.)) * .125 + (g(vec2(-1, -1)) + g(vec2(1, -1)) + g(vec2(-1, 1)) + g(vec2(1, 1))) * .125 + (g(vec2(-2, 0)) + g(vec2(2, 0)) + g(vec2(0, -2)) + g(vec2(0, 2))) * .0625 + (g(vec2(-2, -2)) + g(vec2(2, -2)) + g(vec2(-2, 2)) + g(vec2(2, 2))) * .03125; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new Vector2() }, first: { value: 0 } });
  const up = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 u; vec3 g(float x, float y){ return texture2D(t, u + vec2(x, y) * px).rgb; } void main(){ gl_FragColor = vec4((g(0., 0.) * 4. + (g(-1., 0.) + g(1., 0.) + g(0., -1.) + g(0., 1.)) * 2. + g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) / 16., 1.); }`, { t: { value: null }, px: { value: new Vector2() } }, { blending: AdditiveBlending, transparent: true });
  const last = pass(`uniform sampler2D t, b; uniform float glow, rush; varying vec2 u; void main(){ vec2 q = u - .5; vec3 c = texture2D(t, u).rgb; if (rush > .01) { float r = dot(q, q) * rush * .05; c = (c + texture2D(t, u - q * r).rgb + texture2D(t, u - q * r * 2.).rgb) / 3.; } c += texture2D(b, u).rgb * glow; c *= 1. - dot(q, q) * .42; gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`, { t: { value: null }, b: { value: null }, glow: { value: .16 }, rush: { value: 0 } }); last.toneMapped = true;
  let main = null, chain = [], w = 0, h = 0, scale = 1;
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(quad, eye); };
  function drop() { main?.dispose(); chain.forEach(c => c.dispose()); main = null; chain = []; }

  const gfx = { renderer, level: LEVELS[NAMES[best]], best, canGlow, last,
    size(W, H, set) {
      if (!W || !H) return;
      gfx.level = set; const dpr = Math.min(devicePixelRatio || 1, set.sharp) * scale; w = W; h = H;
      renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); drop();
      if (set.glow && canGlow) {
        const x = Math.max(2, Math.floor(W * dpr)), y = Math.max(2, Math.floor(H * dpr)), opts = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter };
        main = new WebGLRenderTarget(x, y, { ...opts, samples: set.smooth ? 4 : 0 });
        for (let i = 1, a = x >> 1, b = y >> 1; i <= 6 && a > 6 && b > 6; i++, a >>= 1, b >>= 1) chain.push(new WebGLRenderTarget(a, b, { ...opts, depthBuffer: false }));
      }
    },
    get scale() { return scale; }, setScale(s) { s = Math.round(Math.max(.5, Math.min(1, s)) * 20) / 20; if (s === scale) return false; scale = s; gfx.size(w, h, gfx.level); return true; },
    // Every program is made ready here, one after the other with the page still running. All at once can hang a driver
    // for so long that the browser stops it, and then refuses 3D to the whole site for a while.
    async warm(scene, camera, step = () => {}) {
      const reps = new Map(); scene.traverse(o => { if (!o.material) return; for (const m of [o.material].flat()) reps.set(`${m.uuid}${!!o.isInstancedMesh}${!!o.instanceColor}${o.receiveShadow}`, o); }); let n = 0;
      for (const o of reps.values()) { if (gl.isContextLost()) return; const kids = o.children; o.children = []; renderer.setRenderTarget(main); try { await Promise.race([renderer.compileAsync(o, camera, scene), new Promise(r => setTimeout(r, 15000))]); } catch {} finally { o.children = kids; renderer.setRenderTarget(null); } step(++n / reps.size); }
    },
    render(scene, camera, rush = 0) {
      renderer.info.reset();
      if (!main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      renderer.autoClear = false; let src = main;
      chain.forEach((c, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, c); src = c; });
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); draw(up, chain[i - 1]); }
      last.uniforms.t.value = main.texture; last.uniforms.b.value = chain[0].texture; last.uniforms.rush.value = rush; draw(last, null); renderer.autoClear = true;
    } };
  return gfx;
}

// Watches the time between frames. ask: 'less' or 'more' when the level itself should change; sharpness it moves on its own.
export function makePilot(gfx) {
  let sum = 0, n = 0, good = 0, bad = 0, wait = 0, ceiling = 3;
  return { fps: 60, fail(level) { ceiling = Math.min(ceiling, level); }, get ceiling() { return ceiling; }, pause() { sum = n = 0; wait = 40; },
    frame(ms, on, cap) {
      if (ms > 2500) { sum = n = 0; return; }   // the tab was away
      if (wait > 0) { wait -= Math.max(1, ms / 17); return; }
      sum += ms; n++; if (sum < 900) return;
      const each = sum / n; this.fps = Math.round(1000 / each); sum = n = 0; if (!on) return;
      const goal = 1000 / (cap || 60);
      if (each > goal * 1.13) {
        good = 0; bad++;
        if (each > goal * 1.7 && gfx.scale < .8 || gfx.scale <= .6) { if (bad > 1) { bad = 0; wait = 40; return 'less'; } }
        if (gfx.setScale(gfx.scale * Math.max(.72, Math.min(.92, Math.sqrt(goal / each))))) wait = 12;
      } else { bad = 0; if (++good >= 5) { good = 0; if (gfx.scale < 1) { if (gfx.setScale(gfx.scale + .1)) wait = 12; } else return 'more'; } }
    } };
}
