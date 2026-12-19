import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { TIMES, WEATHER } from './atmosphere'
import { WATER_Y } from './layout'

const vert = /* glsl */`
uniform float uTime; varying vec3 vWorld; varying float vDist;
vec3 wave(vec2 p, vec2 d, float k, float a, float sp){ float f = dot(p,d)*k + uTime*sp; return vec3(d*k*a*cos(f), a*sin(f)); }
void main(){
  vec4 wp = modelMatrix * vec4(position,1.);
  float y = 0.;
  y += 0.07*sin(dot(wp.xz,vec2(.8,.6))*.9+uTime*1.1);
  y += 0.045*sin(dot(wp.xz,vec2(-.4,.9))*1.7+uTime*1.5);
  y += 0.02*sin(dot(wp.xz,vec2(.95,-.3))*3.3+uTime*2.3);
  wp.y += y; vWorld = wp.xyz; vDist = length(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
const frag = /* glsl */`
precision highp float;
uniform float uTime; uniform vec3 uSunDir, uSunColor, uSkyTop, uSkyHor, uDeep, uShallow, uFog; uniform float uFogD, uNight, uRain, uSunI;
varying vec3 vWorld; varying float vDist;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec2 grad(vec2 p, float t){
  vec2 g = vec2(0.);
  g += vec2(.8,.6)*.9*.07*cos(dot(p,vec2(.8,.6))*.9+t*1.1);
  g += vec2(-.4,.9)*1.7*.045*cos(dot(p,vec2(-.4,.9))*1.7+t*1.5);
  g += vec2(.95,-.3)*3.3*.02*cos(dot(p,vec2(.95,-.3))*3.3+t*2.3);
  // fine ripples
  for(int i=0;i<3;i++){ float s = 5.+float(i)*6.; vec2 q = p*s + vec2(t*(.6+float(i)*.4), -t*.5); float n = noise(q); float n2 = noise(q+vec2(.1,0.)); float n3 = noise(q+vec2(0.,.1)); g += vec2(n2-n,n3-n)*10.*.012/(1.+float(i)); }
  g += uRain * vec2(noise(p*14.+t*4.)-.5, noise(p*14.-t*4.)-.5) * .05;
  return g;
}
vec3 sky(vec3 d){ float h = clamp(d.y,0.,1.); vec3 c = mix(uSkyHor,uSkyTop,pow(h,.38)); float s = max(dot(d,uSunDir),0.); c += uSunColor*pow(s,8.)*.35*uSunI*.3; c += uSunColor*pow(s,900.)*8.; return c; }
void main(){
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 g = grad(vWorld.xz, uTime);
  vec3 N = normalize(vec3(-g.x,1.,-g.y));
  float cosT = max(dot(N,V),0.);
  float F = .02 + .98*pow(1.-cosT,5.);
  vec3 R = reflect(-V,N); R.y = abs(R.y);
  vec3 refl = sky(R);
  // faux reflection of the far-bank/buildings silhouette as a darker band near horizon
  float band = smoothstep(.0,.12,R.y)*(1.-smoothstep(.12,.3,R.y));
  refl = mix(refl, refl*vec3(.42,.38,.34)+uFog*.12, band*.55);
  float depth = clamp(vDist/220.,0.,1.);
  vec3 body = mix(uShallow,uDeep,clamp(1.-cosT*.7+depth*.3,0.,1.));
  vec3 col = mix(body, refl, F);
  float spec = pow(max(dot(R,uSunDir),0.),260.)*14.*uSunI*.35; float glit = pow(max(dot(R,uSunDir),0.),40.)*.25;
  col += uSunColor*(spec+glit)*(1.-uRain*.6);
  col *= 1.-uNight*.0;
  // foam streaks at edges (cheap noise)
  float f = exp(-pow(vDist*uFogD,2.));
  col = mix(uFog, col, f);
  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
export function Water() {
  const ref = useRef<THREE.ShaderMaterial>(null!)
  const u = useMemo(() => ({
    uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFogD: { value: 0.004 }, uNight: { value: 0 }, uRain: { value: 0 }, uSunI: { value: 1 },
  }), [])
  const tmp = useMemo(() => ({ c: new THREE.Color() }), [])
  useFrame(({ clock }) => {
    const s = useStore.getState(), A = TIMES[s.time], W = WEATHER[s.weather]
    u.uTime.value = clock.elapsedTime
    const e = THREE.MathUtils.degToRad(A.elev), a = THREE.MathUtils.degToRad(A.azim)
    u.uSunDir.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize()
    u.uSunColor.value.set(A.sunColor); u.uSunI.value = A.sunI * W.sunMul
    const grey = new THREE.Color('#8e979d')
    u.uSkyTop.value.set(A.skyTop).lerp(grey, W.cloud * 0.55); u.uSkyHor.value.set(A.skyHorizon).lerp(grey, W.cloud * 0.5)
    u.uDeep.value.set(A.deep); u.uShallow.value.set(A.shallow).lerp(grey, W.cloud * 0.25)
    tmp.c.set(A.fog); if (W.fogTint) tmp.c.lerp(new THREE.Color(W.fogTint), 0.6); u.uFog.value.copy(tmp.c)
    u.uFogD.value = A.fogD * W.fogMul; u.uNight.value = A.night; u.uRain.value = W.rain
  })
  return (
    <mesh position={[0, WATER_Y, 130]} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
      <planeGeometry args={[1400, 520, 280, 120]} />
      <shaderMaterial ref={ref} uniforms={u} vertexShader={vert} fragmentShader={frag} />
    </mesh>
  )
}
