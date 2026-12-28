import * as THREE from 'three';
import type { MapDef } from './maps';
import { GLSL, U } from './shared';

/** Water, swamp, ice or lava, all drawn from the depth of the bed below. */
export class Water {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private rt: THREE.WebGLRenderTarget | null = null;
  private cam = new THREE.PerspectiveCamera();
  constructor(geo: THREE.BufferGeometry, private map: MapDef, reflections: boolean) {
    const k = map.liquid;
    if (reflections && k !== 'lava') this.rt = new THREE.WebGLRenderTarget(768, 512, { type: THREE.HalfFloatType, samples: 0 });
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: k === 'ice' || k === 'lava',
      defines: { [`IS_${k.toUpperCase()}`]: 1, ...(this.rt ? { MIRROR: 1 } : {}) },
      uniforms: {
        ...U, deep: { value: new THREE.Color(map.biome.water[0]) }, shallow: { value: new THREE.Color(map.biome.water[1]) },
        sunCol: { value: new THREE.Color() }, skyTop: { value: new THREE.Color() }, skyLow: { value: new THREE.Color() },
        tMirror: { value: this.rt?.texture ?? null }, mirrorM: { value: new THREE.Matrix4() },
      },
      vertexShader: /* glsl */ `
        ${GLSL}
        attribute float depth; varying float vDepth; varying vec3 vW; varying vec4 vM; uniform mat4 mirrorM;
        void main(){ vDepth = depth; vec3 p = position;
          #if defined(IS_WATER)
            p.y += (sin(p.x * .21 + uTime * 1.1) + sin(p.z * .27 - uTime * .9)) * .035;
          #elif defined(IS_LAVA)
            p.y += .1 + sin(p.x * .3 + uTime * .5) * .05;
          #endif
          vW = (modelMatrix * vec4(p, 1.)).xyz; vM = mirrorM * vec4(vW, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: /* glsl */ `
        ${GLSL}
        varying float vDepth; varying vec3 vW; varying vec4 vM; uniform vec3 deep, shallow, sunCol, skyTop, skyLow; uniform sampler2D tMirror;
        float wv(vec2 p){ return vn(p + uTime * vec2(.35,.22)) + vn(p * 1.7 - uTime * vec2(.28,.4)) * .6 + vn(p * 3.9 + uTime * .7) * .25; }
        vec3 bump(vec2 p, float a){ float e = .07; float h = wv(p); return normalize(vec3((h - wv(p + vec2(e,0.))) / e * a, 1., (h - wv(p + vec2(0.,e))) / e * a)); }
        void main(){
          vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW); vec3 col; float al = 1.;
          float shade = cloudShade(vW);
          #ifdef IS_LAVA
            vec2 p = vW.xz * .16; vec2 fl = vec2(uTime * .045, uTime * .02);
            float a = fbm2(p + fl + fbm2(p * 1.9 - fl) * 1.3), b = fbm2(p * 2.7 - fl * 1.5 + a * 1.6);
            float crust = smoothstep(.40, .60, a * .62 + b * .42 - smoothstep(.9, .0, vDepth) * .18);
            float hot = pow(1. - crust, 1.6) * (.75 + .25 * sin(uTime * .7 + a * 20.));
            col = mix(vec3(.030,.018,.016), mix(vec3(1.9,.22,.012), vec3(4.2,1.5,.22), smoothstep(.45, .95, hot)), smoothstep(.05, .5, hot));
            al = smoothstep(-.12, .1, vDepth);
          #else
            #ifdef IS_ICE
              vec3 N = bump(vW.xz * .8, .02);
            #elif defined(IS_SWAMP)
              vec3 N = bump(vW.xz * .7, .045);
            #else
              vec3 N = bump(vW.xz * .55, mix(.17, .05, smoothstep(40., 260., dist)));
            #endif
            float nv = max(dot(N, V), 0.), fr = .025 + .975 * pow(1. - nv, 5.);
            vec3 R = reflect(-V, N); R.y = abs(R.y);
            vec3 sky = mix(skyLow, skyTop, pow(clamp(R.y * 1.2, 0., 1.), .6));
            #ifdef MIRROR
              vec2 muv = vM.xy / vM.w + N.xz * .11; vec4 mr = texture2D(tMirror, clamp(muv, .002, .998)); sky = mix(sky, mr.rgb, .92);
            #endif
            vec3 L = uSunDir; vec3 H = normalize(L + V);
            float d = max(vDepth, 0.);
            vec3 amb = mix(skyLow, skyTop, .4) * .9 + torchLight(vW + vec3(0.,1.,0.), vec3(0.,1.,0.)) * .6;
            vec3 body = mix(shallow, deep, 1. - exp(-d * .85)) * (amb + sunCol * max(L.y, 0.) * .32 * shade);
            float spec = pow(max(dot(N, H), 0.), 420.) * 2.4 + pow(max(dot(N, H), 0.), 60.) * .10;
            col = mix(body, sky, fr) + sunCol * spec * shade;
            vec3 tl = torchLight(vW + vec3(0.,.5,0.), normalize(R + vec3(0.,.4,0.))); col += tl * .35;
            #ifdef IS_ICE
              float f = fbm2(vW.xz * .055); vec2 q = vW.xz * .13 + f * 3.; float ck = 1.;
              ck = min(ck, abs(vn(q) - .5)); ck = min(ck, abs(vn(q * 2.3 + 9.) - .5) * 1.4);
              vec3 ice = mix(vec3(.30,.48,.57), vec3(.72,.82,.88), smoothstep(.3, .75, fbm2(vW.xz * .11 + 4.))) * (amb + sunCol * max(L.y, 0.) * .3 * shade);
              ice += vec3(.35) * smoothstep(.018, .0, ck) * (amb + .1);
              float snow = smoothstep(.46, .62, fbm2(vW.xz * .05 + 20.) + smoothstep(.8, .0, d) * .4);
              ice = mix(ice, vec3(.86,.91,.97) * (amb * 1.1 + sunCol * max(L.y, 0.) * .3 * shade), snow);
              col = mix(ice + tl * .4, sky, fr * (1. - snow) * .85) + sunCol * spec * .6 * (1. - snow);
              al = smoothstep(-.05, .06, vDepth);
            #else
              float fo = smoothstep(.62, .05, d + (vn(vW.xz * 1.3 + uTime * .25) - .5) * .5) * smoothstep(-.05, .06, vDepth);
              float line = smoothstep(.35, .5, sin(d * 9. + uTime * 1.3 + vn(vW.xz * .5) * 5.) * .5) * smoothstep(1.1, .2, d);
              #ifdef IS_SWAMP
                float al2 = smoothstep(.50, .64, fbm2(vW.xz * .16 + 3.)); vec3 algae = vec3(.13,.17,.045) * (.7 + .6 * vn(vW.xz * 6.));
                col = mix(col, algae * (amb * 1.3 + sunCol * .26 * shade), al2 * .85);
                al = clamp(d * 1.7 + .25, 0., .97) * smoothstep(-.02, .1, vDepth);
              #else
                vec3 foam = vec3(.85,.92,.95) * (amb + sunCol * .3 * shade) + tl * .5;
                col = mix(col, foam, clamp(fo * .36 + line * .32, 0., .7) * (1. - uNight * .6) * (.4 + .6 * vn(vW.xz * 4.)));
                al = clamp(1. - exp(-d * 1.9) + fr * .4 + fo * .35, 0., 1.) * smoothstep(-.02, .07, vDepth);
              #endif
            #endif
          #endif
          col += uFlash * .12;
          gl_FragColor = vec4(applyFog(col, vW), al);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.renderOrder = 2;
    this.mesh.layers.set(1); // never in its own mirror
  }
  light(sun: THREE.Color, power: number, top: THREE.Color, low: THREE.Color) {
    const u = this.mat.uniforms;
    u.sunCol.value.copy(sun).multiplyScalar(power); u.skyTop.value.copy(top); u.skyLow.value.copy(low);
  }
  /** Draw the world upside down for the reflection. */
  mirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, main: THREE.PerspectiveCamera) {
    if (!this.rt) return;
    const c = this.cam, look = new THREE.Vector3();
    main.getWorldDirection(look);
    if (main.position.y < 0.3) return;
    c.fov = main.fov; c.aspect = main.aspect; c.near = main.near; c.far = main.far; c.updateProjectionMatrix();
    c.position.set(main.position.x, -main.position.y, main.position.z);
    c.up.set(0, 1, 0);
    c.lookAt(main.position.x + look.x, -(main.position.y + look.y), main.position.z + look.z);
    c.layers.set(0);
    c.updateMatrixWorld();
    // flip left and right back into place when it is read
    const m = this.mat.uniforms.mirrorM.value as THREE.Matrix4;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const old = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, clip = renderer.clippingPlanes;
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.15)];
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sh; renderer.clippingPlanes = clip;
  }
  dispose() { this.rt?.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); }
}
