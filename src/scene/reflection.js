// A faint reflection of the metronome in the varnish of the table.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

export function createReflection(radius) {
  const shader = {
    name: "TableReflection",
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec2 vPlane;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vPlane = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      varying vec4 vUv;
      varying vec2 vPlane;
      void main() {
        // a small blur: varnish is not a mirror
        vec3 sum = vec3(0.0);
        for (int x = -2; x <= 2; x++) {
          for (int y = -2; y <= 2; y++) sum += texture2DProj(tDiffuse, vUv + vec4(float(x), float(y), 0.0, 0.0) * 0.0022 * vUv.w).rgb;
        }
        float fade = 1.0 - smoothstep(0.9, 3.2, length(vPlane));
        gl_FragColor = vec4(sum / 25.0 * color, 0.16 * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const mirror = new Reflector(new THREE.CircleGeometry(radius, 64), { shader, color: 0xffffff, textureWidth: 768, textureHeight: 768, multisample: 0 });
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.002;
  return mirror;
}
