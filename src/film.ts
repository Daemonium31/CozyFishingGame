import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** For pictures with light brighter than white. Half the memory of the usual format, and nothing drawn here needs see-through pixels. */
export const packed = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };

/**
 * Full graphics: the scene with smooth edges and bright spots that glow, then a photographer's last touch.
 * Only the scene itself is drawn at 4 samples per pixel. EffectComposer did that for every step, which took twice as long for the same picture.
 */
export function createFilm(renderer: THREE.WebGLRenderer) {
  const shot = new THREE.WebGLRenderTarget(1, 1, { ...packed, samples: 4, resolveDepthBuffer: false, resolveStencilBuffer: false });
  // Whatever is brighter than white glows. `packed` rounds down by up to 1.5%, and lanterns that only just pass must still pass.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.6, 0.985);
  for (const t of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) Object.assign(t.texture, packed);
  // The pass reads the picture and adds the glow back onto it, 4 samples and all. Here it reads the shot but adds to a spare pixel; the last step puts them together.
  const spare = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), bright = bloom.materialHighPassFilter;
  bright.fragmentShader = bright.fragmentShader.replaceAll('tDiffuse', 'tShot');
  bright.uniforms.tShot = { value: shot.texture };
  const last = new FullScreenQuad(new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tShot: { value: shot.texture }, tGlow: { value: bloom.renderTargetsHorizontal[0].texture }, uFull: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tShot, tGlow; uniform float uFull; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(tShot, vUv).rgb + texture2D(tGlow, vUv).rgb * uFull, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (uFull < .5) return;
        // Deeper shadows, warmer lights, quiet corners
        vec3 c = gl_FragColor.rgb;
        float l = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(l), c, 1.1);
        c = mix(c, c * c * (3. - 2. * c), .28);
        c += mix(vec3(-.012, -.004, .02), vec3(.022, .008, -.016), smoothstep(.15, .8, l));
        vec2 q = vUv - .5;
        gl_FragColor = vec4(c * (1. - dot(q, q) * .34), 1.);
      }`,
  }));
  return {
    setSize(width: number, height: number) { shot.setSize(width, height); bloom.setSize(width, height); },
    /** `plain`: only the smooth edges, for light graphics. */
    render(scene: THREE.Scene, camera: THREE.Camera, plain = false) {
      renderer.setRenderTarget(shot);
      renderer.render(scene, camera);
      if (!plain) bloom.render(renderer, spare, spare, 0, false);
      (last.material as THREE.ShaderMaterial).uniforms.uFull.value = plain ? 0 : 1;
      renderer.setRenderTarget(null);
      last.render(renderer);
    },
  };
}
