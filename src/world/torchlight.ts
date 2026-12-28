import * as THREE from 'three';
import { LF_HALF, U } from './shared';

const MAX = 700;
/**
 * Light from any number of torches, fires and spells at a fixed cost. Every light is stamped into a map of the
 * ground seen from above; each surface then looks up how much light reaches it, and from which way.
 */
export class TorchLight {
  private rt: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-LF_HALF, LF_HALF, LF_HALF, -LF_HALF, 0, 10);
  private mesh: THREE.InstancedMesh;
  private a = new Float32Array(MAX * 4);
  private c = new Float32Array(MAX * 3);
  private n = 0;
  private mat: THREE.ShaderMaterial;
  constructor(size = 512) {
    this.rt = new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const g = new THREE.PlaneGeometry(2, 2);
    g.setAttribute('aL', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `in vec4 aL; in vec3 aC; out vec2 q; flat out vec4 vL; flat out vec3 vC;
        void main(){ q = position.xy; vL = aL; vC = aC; vec2 p = (aL.xz + position.xy * aL.w) / ${LF_HALF.toFixed(1)}; gl_Position = vec4(p, 0., 1.); }`,
      fragmentShader: `precision highp float; in vec2 q; flat in vec4 vL; flat in vec3 vC; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
        void main(){ float d = dot(q, q); if (d >= 1.) discard; float f = (1. - d) * (1. - d) / (1. + d * 9.); vec3 c = vC * f; float w = max(c.r, max(c.g, c.b)) + 1e-4;
          o0 = vec4(c, 0.); o1 = vec4(-q * vL.w * .1 * w, vL.y * w, w); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, MAX);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    U.uLF.value = this.rt.textures[0]; U.uLFD.value = this.rt.textures[1];
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, radius: number, r: number, g: number, b: number) {
    if (this.n >= MAX || radius <= 0) return;
    const i = this.n++;
    this.a.set([x, y, z, radius], i * 4); this.c.set([r, g, b], i * 3);
  }
  end(renderer: THREE.WebGLRenderer) {
    this.mesh.count = this.n;
    const g = this.mesh.geometry;
    for (const k of ['aL', 'aC']) { const at = g.getAttribute(k) as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; }
    const old = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setClearColor(0, 0); renderer.autoClear = true;
    renderer.setRenderTarget(this.rt);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.autoClear = auto;
  }
  dispose() { this.rt.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
