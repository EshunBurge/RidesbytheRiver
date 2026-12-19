import * as THREE from 'three'
// Poly Haven CC0 PBR sets (public/textures/<name>/{diff,nor,rough,ao}.jpg) with world-space macro variation to hide tiling.
const loader = new THREE.TextureLoader()
const BASE = (import.meta as any).env?.BASE_URL || './'
const cache = new Map<string, THREE.Texture>()
function tex(path: string, srgb: boolean, anis = 8) {
  let t = cache.get(path)
  if (!t) { t = loader.load(BASE + path); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anis; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; cache.set(path, t) }
  return t
}
export function pbr(name: string, o: { tint?: string; normalScale?: number; rough?: number; macro?: number; envMapIntensity?: number; side?: THREE.Side } = {}) {
  const d = `textures/${name}/`
  const m = new THREE.MeshStandardMaterial({ map: tex(d + 'diff.jpg', true), normalMap: tex(d + 'nor.jpg', false), roughnessMap: tex(d + 'rough.jpg', false), aoMap: tex(d + 'ao.jpg', false),
    roughness: o.rough ?? 1, normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1), color: o.tint ?? '#ffffff', envMapIntensity: o.envMapIntensity ?? 0.5, side: o.side ?? THREE.FrontSide })
  const macro = o.macro ?? 0.28
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ float n = vn(vWP.xz*0.07)*0.55 + vn(vWP.xz*0.23+7.0)*0.3 + vn(vWP.xz*0.9)*0.15; diffuseColor.rgb *= 1.0 - ${macro.toFixed(2)} + n*${(macro * 1.6).toFixed(2)}; }`)
  }
  return m
}
