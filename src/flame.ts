import * as THREE from 'three';
import { air, soft } from './art';

/** A campfire: tongues of flame, a bed of coals, sparks and smoke. All drawn by the graphics card from one noise texture. */
export function createFire() {
  const group = new THREE.Group(), size = { value: 0 }, shared = { uTime: air.uTime, uSurface: air.uSurface, uRelief: air.uRelief, uWind: air.uWind, uSize: size };
  // Three cards at different depths, each turning to face you, so the fire has body from every side.
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const flames = [[0, 0, 1.25, 1.75, 0], [0.16, 0.1, 0.85, 1.15, 0.37], [-0.17, -0.08, 0.8, 1.3, 0.71]].map(([x, z, w, h, seed], i) => {
    const m = new THREE.Mesh(card, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uSeed: { value: seed }, uScale: { value: new THREE.Vector2(w, h) } },
      vertexShader: `uniform vec2 uScale; uniform float uSize; varying vec2 vUv;
        void main() {
          vUv = vec2(position.x * 2., position.y);
          vec4 at = modelMatrix * vec4(0., 0., 0., 1.);
          vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - at.xyz));
          at.xyz += side * position.x * uScale.x * (.55 + .45 * uSize) + vec3(0., position.y * uScale.y * uSize, 0.);
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: `uniform float uTime, uSeed, uWind, uSize; uniform sampler2D uSurface; varying vec2 vUv;
        void main() {
          float y = vUv.y, t = uTime;
          // Two layers of noise race upward. The slow one bends the flame, the fast one tears its edge.
          float slow = texture2D(uSurface, vec2(vUv.x * .09 + uSeed, y * .3 - t * .3)).b;
          float fast = texture2D(uSurface, vec2(vUv.x * .17 - uSeed, y * .36 - t * .62)).g;
          float x = vUv.x + (slow - .5) * 1.5 * y + sin(t * 2.3 + uSeed * 9. + y * 5.) * .07 * y - (uWind - .2) * .5 * y * y;
          float wide = .8 * pow(1. - y, 1.15) * smoothstep(-.12, .2, y) * (.55 + slow * .85);
          float edge = wide - abs(x) + (fast - .5) * (.3 + y * .8);
          // Separate tongues near the top, and gaps where the fire breaks up
          float torn = smoothstep(.2, .46, fast + (1. - y) * .55 - .2);
          // Dark threads between the licks
          float lick = texture2D(uSurface, vec2(x * .27 + uSeed, y * .34 - t * .52)).g;
          float body = smoothstep(.0, .2, edge) * torn * smoothstep(.0, .05, y);
          float heat = clamp(edge * 1.35 + (.5 - y) * .62 + (lick - .5) * 1.25, 0., 1.);
          vec3 col = mix(vec3(.5, .045, .005), vec3(.98, .2, .015), smoothstep(.0, .35, heat));
          col = mix(col, vec3(1.12, .5, .05), smoothstep(.3, .62, heat));
          col = mix(col, vec3(1.3, .98, .42), smoothstep(.66, 1., heat));
          // Blue where the gas starts to burn
          col = mix(col, vec3(.1, .2, .8), smoothstep(.13, .0, y) * smoothstep(.75, .2, heat) * .7);
          float a = body * mix(.92, .5, y);
          if (a < .01) discard;
          gl_FragColor = vec4(col * a, a * .86);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.position.set(x, 0.1, z);
    m.renderOrder = 4 + i;
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  // Coals breathe between dull red and bright orange along the cracks.
  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 8, 0, Math.PI * 2, 0, 1.2).scale(1, 0.3, 1), new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uRelief, uSurface; uniform float uTime, uSize; varying vec3 vAt;
      void main() {
        float crack = 1. - texture2D(uRelief, vAt.xz * .62).r, breath = texture2D(uSurface, vAt.xz * .35 + uTime * vec2(.02, .013)).b;
        float hot = smoothstep(.3, .75, crack * .8 + breath * .75) * smoothstep(.5, .15, length(vAt.xz)) * (.35 + .65 * uSize) * (.85 + .15 * sin(uTime * 3. + breath * 20.));
        vec3 ash = vec3(.055, .03, .02) + vec3(.1, .06, .045) * texture2D(uSurface, vAt.xz * 1.7).g;
        gl_FragColor = vec4(mix(ash, mix(vec3(1.1, .1, .01), vec3(2.6, .95, .16), hot), hot), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  coals.position.y = 0.03;
  group.add(coals);

  const cloud = (n: number, color: THREE.ColorRepresentation, px: number, opacity: number, blend: THREE.Blending) => {
    const m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.PointsMaterial({ color, size: px, alphaMap: soft, transparent: true, opacity, depthWrite: false, blending: blend }));
    m.frustumCulled = false;
    m.renderOrder = 8;
    group.add(m);
    return { m, n, pos: m.geometry.attributes.position };
  };
  const sparks = cloud(40, new THREE.Color(3.4, 1.5, 0.4), 0.075, 1, THREE.AdditiveBlending), smoke = cloud(16, '#b9b2aa', 1.15, 0.09, THREE.NormalBlending);
  return {
    group,
    /** How big the fire burns, 0 to 1. */
    size,
    update(t: number) {
      const s = size.value, blow = (air.uWind.value - 0.1) * 1.3;
      for (const f of flames) f.visible = s > 0.03;
      sparks.m.visible = s > 0.2;
      for (let i = 0; i < sparks.n; i++) {
        const k = (t * (0.22 + (i % 7) * 0.05) + i * 0.618) % 1, curl = Math.sin(t * 2.4 + i * 4) * 0.22 * k;
        sparks.pos.setXYZ(i, Math.sin(i * 7) * 0.22 + curl + blow * k * k * 1.6, 0.25 + k * (1.6 + (i % 5) * 0.55) * s, Math.cos(i * 5) * 0.22 + Math.cos(t * 1.9 + i) * 0.2 * k + blow * k * k * 0.9);
      }
      for (let i = 0; i < smoke.n; i++) {
        const k = (t * 0.13 + i / smoke.n) % 1;
        smoke.pos.setXYZ(i, Math.sin(i * 3 + t * 0.6) * 0.3 * k + blow * k * 2.4, 0.9 + k * 3.4, Math.cos(i * 5 + t * 0.5) * 0.3 * k + blow * k * 1.3);
      }
      sparks.pos.needsUpdate = smoke.pos.needsUpdate = true;
    },
  };
}
