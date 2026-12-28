// One material draws the whole city: a stack of textures, tints, lit windows at night and a cheap reflection of the sky.
import * as THREE from '/vendor/three.js?v=20261228220334';
import { paint } from '/game-city/textures.js?v=20261228220334';
export const shared = { uTex: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uWet: { value: 0 } };
export function loadTextures(aniso) {
  const p = paint(), t = new THREE.DataArrayTexture(p.data, p.size, p.size, p.layers);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; shared.uTex.value = t; return t;
}
export function cityMaterial(o = {}) {
  const m = new THREE.MeshLambertMaterial({ side: o.side || THREE.FrontSide, polygonOffset: !!o.paint, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = 'attribute vec4 nrm;\nattribute vec4 tint;\nvarying vec2 vT; varying vec3 vTint; varying vec3 vInst; varying float vLit; varying vec3 vWP; varying vec3 vWN; flat varying float vLayer;\n' + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vT = uv; vTint = tint.rgb; vLayer = floor(tint.a * 255. + .5); vLit = nrm.w * 127.; vInst = vec3(1.);
        #ifdef USE_INSTANCING_COLOR
          vInst = instanceColor.rgb;
        #endif
        vec4 wp4 = vec4(transformed, 1.); vec3 wn3 = normal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;
        #endif
        vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn3);`)
      .replace('#include <color_vertex>', '');
    s.fragmentShader = 'uniform highp sampler2DArray uTex; uniform float uNight, uTime; uniform vec3 uZenith, uHorizon, uSun, uSunCol;\nvarying vec2 vT; varying vec3 vTint; varying vec3 vInst; varying float vLit; varying vec3 vWP; varying vec3 vWN; flat varying float vLayer;\nfloat gEm; float gShine;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 tx = texture(uTex, vec3(vT, vLayer)); float L = vLayer;
        if (L == 27. || L == 28. || L == 32.) { if (tx.a < .45) discard; tx.a = 1.; tx.rgb = clamp(tx.rgb, 0., 1.); }
        vec3 tn = vTint; if (L > 32.5 && L < 33.5 || L > 34.5) tn *= vInst;
        vec3 cc = pow(tx.rgb * tn, vec3(2.)); cc = max(vec3(0.), mix(vec3(dot(cc, vec3(.3, .59, .11))), cc, 1.16)) * 1.16; diffuseColor.rgb = L > 32.5 && L < 33.5 ? pow(tx.rgb, vec3(1.3)) * tn * tn * 1.75 : cc; gEm = L > 15.5 ? clamp((1. - tx.a) * 2.1, 0., 1.) : 0.; gShine = L > 34.5 ? .35 : gEm;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', `
        float on = gEm * mix(1., .3, smoothstep(250., 900., length(cameraPosition - vWP))) * step(vLit, uNight * 74.) * step(.5, vLit); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.9, 1.35, .72) * on * smoothstep(0., .5, uNight) * (L == 20. || L == 21. || L == 34. ? 1.05 : 2.0);
        if (L == 0. && vLit > .5) totalEmissiveRadiance += diffuseColor.rgb * (.25 + uNight * 2.2);`)
      .replace('#include <opaque_fragment>', `
        { vec3 V = normalize(cameraPosition - vWP), Nn = normalize(vWN);
          #ifdef WATER
            float t = uTime; vec2 q = vWP.xz; float far = 1. / (1. + length(cameraPosition - vWP) * .012);
            Nn = normalize(vec3((sin(q.x * .9 + t * 1.1) + sin(q.y * 1.7 - t * 1.4 + q.x * .6) + .6 * sin(q.x * 3.1 - q.y * 2.3 + t * 2.3)) * .030 * far, 1., (sin(q.y * 1.1 - t) + sin(q.x * 1.9 + t * 1.2 - q.y * .5) + .6 * sin(q.y * 3.7 + q.x * 2.1 - t * 2.)) * .030 * far)); gShine = 1.;
          #endif
          float f = pow(1. - max(dot(Nn, V), 0.), 4.); vec3 R = reflect(-V, Nn); vec3 sky = mix(uHorizon, uZenith, smoothstep(0., .7, R.y)); if (R.y < 0.) sky = uHorizon * .45;
          float k = gShine * (.10 + .62 * f); outgoingLight = mix(outgoingLight, sky, k); outgoingLight += uSunCol * pow(max(dot(R, uSun), 0.), 180.) * gShine * 2.; }
        #include <opaque_fragment>`);
    if (o.water) s.fragmentShader = '#define WATER\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => 'city' + (o.water ? 'w' : ''); return m;
}
export function geometry(a) {
  const g = new THREE.BufferGeometry(), n = new THREE.BufferAttribute(a.nor, 4, true); g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); g.setAttribute('normal', n); g.setAttribute('nrm', n); g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); g.setAttribute('tint', new THREE.BufferAttribute(a.col, 4, true)); g.setIndex(new THREE.BufferAttribute(a.idx, 1)); g.computeBoundingSphere();
  const free = function () { this.array = null; }; for (const k in g.attributes) g.attributes[k].onUpload(free); g.index.onUpload(free); return g;      // the graphics card has it now
}
