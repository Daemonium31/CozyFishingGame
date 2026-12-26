import * as THREE from 'three';
import { air } from './art';
import type { Place } from './places';
import type { Forecast, Sky } from './rules';

/** The parts of a scene that the weather changes. `cover` is 1 under a roof, such as in a tunnel. */
export interface Stage { p: Place; fog: THREE.Fog; sun: THREE.Light; hemi: THREE.HemisphereLight; dome: THREE.ShaderMaterial; lake?: THREE.ShaderMaterial; puffs: THREE.Points[]; cover: number }

/** What each kind of weather looks like at a given strength. */
function goal({ sky, strength: s }: Forecast) {
  const by: Record<Sky, Partial<typeof CALM>> = {
    clear: {}, cloudy: { grey: 0.5 + s * 0.4 }, rain: { grey: 0.72 + s * 0.22, rain: 0.25 + s * 0.6, fog: 0.12 + s * 0.16, wet: 1, dark: s * 0.2 },
    storm: { grey: 1, rain: 0.8 + s * 0.2, fog: 0.3, wet: 1, dark: 0.35 + s * 0.2, storm: 0.4 + s * 0.6 }, fog: { grey: 0.55, fog: 0.45 + s * 0.55, wet: 0.25 }, snow: { grey: 0.62 + s * 0.2, snow: 0.25 + s * 0.75, fog: 0.12 + s * 0.25, frost: 0.55 + s * 0.45 },
  };
  return { ...CALM, ...by[sky] };
}
const CALM = { grey: 0, rain: 0, snow: 0, fog: 0, wet: 0, dark: 0, storm: 0, frost: 0 };

const BOX = 'vec3(30., 17., 30.)';
/** Drops live in a box that follows the camera. The graphics card moves them, so thousands cost next to nothing. */
function falling(kind: 'rain' | 'snow', count: number) {
  const rain = kind === 'rain', n = count * (rain ? 2 : 1), at = new Float32Array(n * 3), end = new Float32Array(n);
  for (let i = 0; i < count; i++) {
    const p = [Math.random(), Math.random(), Math.random()];
    if (rain) { at.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; } else at.set(p, i * 3);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('end', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uFell: { value: new THREE.Vector3() }, uSlant: { value: new THREE.Vector3() }, uAmount: { value: 0 }, uTint: { value: new THREE.Color() }, uTime: air.uTime },
    vertexShader: `attribute float end; uniform vec3 uFell, uSlant; uniform float uTime, uAmount; varying float vFade;
      void main() {
        float own = fract(position.x * 71.3 + position.z * 37.7);
        vec3 w = position * ${BOX} + uFell * (.8 + own * .4);
        ${rain ? '' : 'w.xz += vec2(sin(uTime * .9 + own * 40.), cos(uTime * .7 + own * 60.)) * .55;'}
        vec3 low = cameraPosition - .5 * ${BOX};
        w = low + mod(w - low, ${BOX});
        float away = distance(w, cameraPosition);
        w += uSlant * end;
        vFade = smoothstep(15., 9., away) * smoothstep(${rain ? '.7, 2.' : '.25, 1.'}, away) * step(own, uAmount) * ${rain ? '(1. - end * .8)' : '1.'};
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        gl_PointSize = clamp((50. + own * 50.) / gl_Position.w, 1.5, 22.);
      }`,
    fragmentShader: `uniform vec3 uTint; varying float vFade;
      void main() {
        float a = vFade * ${rain ? '.42' : 'smoothstep(.5, .15, length(gl_PointCoord - .5)) * .95'};
        if (a < .01) discard;
        gl_FragColor = vec4(uTint, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = rain ? new THREE.LineSegments(geo, mat) : new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, mat, count: n };
}

/** `calm`: no flashes, for people who asked their device for less motion. */
export function createWeather(scene: THREE.Scene, calm: boolean) {
  const now = { ...CALM, wind: 0.3 }, rain = falling('rain', 5200), snow = falling('snow', 3600);
  scene.add(rain.mesh, snow.mesh);
  // One bolt, bent afresh each time
  const JOINTS = 14, boltGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(JOINTS * 6), 3));
  boltGeo.setIndex(Array.from({ length: JOINTS - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const bolt = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.2, 4), side: THREE.DoubleSide, transparent: true, fog: false }));
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);
  let flash = 0, next = 6;
  const grey = new THREE.Color(), tint = new THREE.Color(), base = new THREE.Color();
  const strike = (from: THREE.Vector3) => {
    const a = Math.random() * Math.PI * 2, cx = from.x + Math.cos(a) * 130, cz = from.z + Math.sin(a) * 130, sx = -Math.sin(a), sz = Math.cos(a), pos = boltGeo.attributes.position;
    let off = 0;
    for (let i = 0; i < JOINTS; i++) {
      off += (Math.random() - 0.5) * 9;
      const wide = 0.45 * (1 - i / JOINTS) + 0.12, y = 78 - i * 5.6;
      pos.setXYZ(i * 2, cx + sx * (off - wide), y, cz + sz * (off - wide));
      pos.setXYZ(i * 2 + 1, cx + sx * (off + wide), y, cz + sz * (off + wide));
    }
    pos.needsUpdate = true;
    flash = 1;
  };
  return {
    now,
    /** `snap` skips the slow change, for when you arrive somewhere. Returns true when lightning strikes. */
    update(dt: number, f: Forecast, stage: Stage, camera: THREE.Camera, light: boolean, snap = false) {
      const to = { ...goal(f), wind: f.wind };
      // Clouds roll in within seconds. Snow settles slowly, puddles dry slowly.
      for (const k of Object.keys(to) as (keyof typeof to)[]) {
        const rate = k === 'frost' ? (to[k] > now[k] ? 0.09 : 0.14) : k === 'wet' ? (to[k] > now[k] ? 0.3 : 0.06) : 0.7;
        now[k] += (to[k] - now[k]) * (snap ? 1 : 1 - Math.exp(-rate * dt));
      }
      const { p } = stage, dry = 1 - stage.cover, night = p.sky.night;
      air.uWind.value = now.wind;
      air.uWet.value = now.wet * dry;
      air.uFrost.value = p.id === 'norway' ? Math.max(0.25, now.frost) : now.frost;
      air.uRain.value = now.rain;
      air.uClouds.value = p.air.clouds * (1 - now.grey);

      let struck = false;
      if (now.storm > 0.25 && (next -= dt) < 0) { next = 6 + Math.random() * 9; strike(camera.position); struck = true; }
      flash = Math.max(0, flash - dt * 2.6);
      const glare = calm ? 0 : flash ** 2 * dry;
      bolt.visible = !calm && flash > 0.55 && !stage.cover;

      // The haze loses its colour and its light.
      base.set(p.sky.haze);
      const lum = (base.r * 0.3 + base.g * 0.55 + base.b * 0.15) * (night ? 1 : 0.62) * (1 - now.dark);
      grey.setRGB(lum * 0.93, lum, lum * 1.08);
      tint.copy(base).lerp(grey, now.grey * 0.9);
      air.uHaze.value.copy(tint);
      stage.fog.color.copy(tint).multiplyScalar(1 - stage.cover * 0.85);
      const thick = now.fog;
      stage.fog.near = THREE.MathUtils.lerp(p.sky.fog[0], 2, thick ** 0.7);
      stage.fog.far = THREE.MathUtils.lerp(p.sky.fog[1], 30, thick ** 0.55);
      const sunny = 1 - now.grey * 0.86;
      stage.sun.intensity = p.sky.power * sunny * dry;
      stage.hemi.intensity = p.sky.fill * (1 - now.dark * 0.45) * (1 - stage.cover * 0.72) + glare * 3;
      stage.hemi.color.set(p.sky.above).lerp(tint.setRGB(0.82, 0.88, 0.95), now.grey * 0.7);
      air.uSunGlow.value.set(p.sky.light).multiplyScalar((night ? 0.3 : 1) * sunny * dry);
      const d = stage.dome.uniforms;
      d.uGrey.value = Math.max(now.grey, Math.min(1, thick * 1.5));
      d.uDeck.value.copy(air.uHaze.value);
      d.uFlash.value = glare;
      if (stage.lake) {
        const w = stage.lake.uniforms;
        w.uHaze.value.copy(air.uHaze.value);
        w.uZenith.value.set(p.sky.zenith).lerp(grey, now.grey * 0.85);
        w.uGlow.value.set(p.sky.light).multiplyScalar(sunny);
        w.uFog.value.set(stage.fog.near, stage.fog.far);
        w.uDull.value = now.grey;
      }
      for (const c of stage.puffs) { const m = c.material as THREE.PointsMaterial; m.color.setScalar(1 - now.grey * 0.35 - now.dark * 0.4); m.opacity = 0.42 * (1 - Math.min(1, thick * 1.6)); }

      const gust = now.wind * 7;
      for (const [f, amount, speed, stretch] of [[rain, now.rain, 17, 0.045], [snow, now.snow, 1.7, 0]] as const) {
        f.mesh.visible = amount > 0.02 && !stage.cover;
        if (!f.mesh.visible) continue;
        const u = f.mat.uniforms, blow = speed > 5 ? gust : gust * 0.45;
        u.uFell.value.x += blow * dt; u.uFell.value.z += blow * 0.55 * dt; u.uFell.value.y -= speed * dt;
        u.uSlant.value.set(-blow, speed, -blow * 0.55).multiplyScalar(stretch);
        u.uAmount.value = amount;
        // Drops show what is behind them, only lighter.
        u.uTint.value.copy(air.uHaze.value).lerp(grey.setScalar(speed > 5 ? 1 : 1.25), night ? 0.35 : 0.55);
        f.mesh.geometry.setDrawRange(0, light ? Math.floor(f.count / 4) * 2 : f.count);
      }
      return struck;
    },
  };
}
export type Weather = ReturnType<typeof createWeather>;
