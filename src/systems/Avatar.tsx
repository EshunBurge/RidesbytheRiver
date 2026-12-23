import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { GLTFLoader } from 'three-stdlib'
import * as THREE from 'three'
import { SkeletonUtils } from 'three-stdlib'
import personUrl from '../assets/person.glb'
import { player } from './player'
import { useStore } from '../store'
import { CHARACTERS } from '../data/characters'

const ARM_DEG = 78
/** Builds a skinned, retargeted rig (Idle/Walk/Run) from the Michelle body and the donor motion clips; `outfit` is a shared colour uniform. */
export function buildRig(gltf: any, src: any, outfit: { value: THREE.Color }, body: { current: THREE.MeshStandardMaterial | null }) {
    const root = SkeletonUtils.clone(gltf.scene) as THREE.Object3D
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root), k = 1.78 / (box.max.y - box.min.y)
    root.scale.multiplyScalar(k); root.position.y -= box.min.y * k
    root.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false
      if (o.material) { const m = o.material.clone(); m.roughness = 0.75; m.metalness = 0; m.envMapIntensity = 0.6; body.current = m; o.material = m
        m.onBeforeCompile = (sh: any) => { sh.uniforms.uOutfit = outfit; sh.fragmentShader = 'uniform vec3 uOutfit;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn; float h = 0.0;
            if (d > 1e-4) { if (mx == c.r) h = mod((c.g - c.b) / d, 6.0); else if (mx == c.g) h = (c.b - c.r) / d + 2.0; else h = (c.r - c.g) / d + 4.0; } h /= 6.0;
            float sat = mx > 0.0 ? d / mx : 0.0; float m2 = step(0.11, h) * step(h, 0.22) * smoothstep(0.45, 0.7, sat) * smoothstep(0.35, 0.6, mx);
            diffuseColor.rgb = mix(c, uOutfit * (0.55 + 0.6 * mx), m2); }`) } } } })
    const srcRoot = SkeletonUtils.clone(src.scene) as THREE.Object3D; srcRoot.updateMatrixWorld(true)
    const rest = (r: THREE.Object3D) => { const m = new Map<string, { w: THREE.Quaternion; pw: THREE.Quaternion }>(); r.updateMatrixWorld(true)
      r.traverse(o => { if (!(o as any).isBone) return; const w = new THREE.Quaternion(), pw = new THREE.Quaternion(); o.getWorldQuaternion(w); (o.parent || o).getWorldQuaternion(pw); m.set(o.name, { w, pw }) }); return m }
    const tposeRest = (r: THREE.Object3D, clips: THREE.AnimationClip[]) => { const c = clips.find(x => /^tpose$/i.test(x.name)); if (!c) return rest(r); const m = new THREE.AnimationMixer(r); m.clipAction(c).play(); m.update(0); r.updateMatrixWorld(true); const out = rest(r); m.stopAllAction(); m.uncacheRoot(r); r.updateMatrixWorld(true); return out }
    const rs = tposeRest(srcRoot, src.animations), rt = tposeRest(root, gltf.animations), qa = new THREE.Quaternion()
    // Rest-pose-corrected quaternion retarget: q_t = PW_t^-1 · PW_s · q_anim · RW_s^-1 · RW_t. Translation tracks are dropped so body proportions cannot distort the pose.
    const anims: THREE.AnimationClip[] = src.animations.map((c: THREE.AnimationClip) => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t: THREE.KeyframeTrack) => t.name.endsWith('.quaternion')).flatMap((t: THREE.KeyframeTrack) => {
      const bone = t.name.slice(0, -11); if (/(Arm|ForeArm|Hand)/.test(bone) && !/Hips|Spine/.test(bone)) return []
      const key = [...rs.keys()].find(k => THREE.PropertyBinding.sanitizeNodeName(k) === bone); if (!key || !rt.has(key)) return []
      const S = rs.get(key)!, T = rt.get(key)!, out = new Float32Array(t.values.length), a = new THREE.Quaternion(), b = new THREE.Quaternion()
      for (let k = 0; k < t.values.length; k += 4) { qa.fromArray(t.values, k); a.copy(T.pw).invert().multiply(S.pw).multiply(qa).multiply(b.copy(S.w).invert()).multiply(T.w); a.toArray(out, k) }
      return [new THREE.QuaternionKeyframeTrack(t.name, Array.from(t.times), Array.from(out))] })))
    // Arms: the donor skeleton's arm axes differ, so hang them in a relaxed pose (world-space rotation from the T-pose) instead of retargeting.
    const armTrack = (name: string, side: number, deg: number) => { const T = rt.get(name); if (!T) return null; const qw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * THREE.MathUtils.degToRad(deg))
      const q = T.pw.clone().invert().multiply(qw).multiply(T.w); return new THREE.QuaternionKeyframeTrack(name + '.quaternion', [0, 1], [...q.toArray(), ...q.toArray()]) }
    const extra = [armTrack('mixamorigLeftArm', -1, ARM_DEG), armTrack('mixamorigRightArm', 1, ARM_DEG), armTrack('mixamorigLeftForeArm', -1, 0), armTrack('mixamorigRightForeArm', 1, 0)].filter(Boolean) as THREE.KeyframeTrack[]
    for (const a of anims) a.tracks.push(...extra)
    const tgtMesh = root as THREE.Object3D
    const mixer = new THREE.AnimationMixer(tgtMesh), acts: Record<string, THREE.AnimationAction> = {}
    for (const n of ['Idle', 'Walk', 'Run']) { const a = mixer.clipAction(anims.find(c => new RegExp('^' + n + '$', 'i').test(c.name))!); a.play(); a.setEffectiveWeight(n === 'Idle' ? 1 : 0); acts[n] = a }
    return { root, mixer, acts }
}

/** Skinned Mixamo-rigged character with native Idle / Walk / Run clips, blended by ground speed. Placeholder: swap src/assets/person.glb for any model with clips named Idle, Walk, Run. */
function Person({ gltf, src }: { gltf: any; src: any }) {
  const outfit = useMemo(() => ({ value: new THREE.Color('#3a4a6a') }), [])
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.MeshStandardMaterial | null>(null)
  const { root, mixer, acts } = useMemo(() => buildRig(gltf, src, outfit, body), [gltf, src])
  useFrame((_, dt) => {
    const st = useStore.getState(); g.current.visible = !st.driving && (st.view !== 'first' || st.phase2 === 'select') && !(st.panel && !st.photo) && !st.photo || (st.photo && st.view !== 'first')
    const def = CHARACTERS.find(x => x.id === st.character.id) || CHARACTERS[0], want = st.character.shirt || def.outfit
    outfit.value.set(want)
    g.current.position.copy(player.pos); g.current.rotation.y = player.facing
    const sp = player.speed, wk = THREE.MathUtils.clamp(sp / 1.0, 0, 1), run = THREE.MathUtils.clamp((sp - 2.7) / 1.3, 0, 1), dir = player.backward ? -1 : 1
    acts.Idle.setEffectiveWeight(1 - wk); acts.Walk.setEffectiveWeight(wk * (1 - run)); acts.Run.setEffectiveWeight(wk * run)
    acts.Walk.setEffectiveTimeScale(Math.min(1.8, Math.max(0.4, sp / 1.45)) * dir); acts.Run.setEffectiveTimeScale(Math.max(0.6, sp / 4.2))
    mixer.update(Math.min(dt, 0.05))
  })
  return <group ref={g}><primitive object={root} /></group>
}
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }; static getDerivedStateFromError() { return { bad: true } }; componentDidCatch(e: unknown) { console.warn('avatar disabled', e) }
  render() { return this.state.bad ? null : this.props.children }
}
/** Decodes the embedded model directly (no network fetch), so strict-CSP hosts cannot block it. */
export function Avatar() {
  const [d, setD] = useState<{ gltf: any; src: any } | null>(null)
  useEffect(() => {
    let dead = false
    const load = async (url: string) => { const buf = url.startsWith('data:') ? (() => { const bin = atob(url.split(',')[1]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer })() : await (await fetch(url)).arrayBuffer()
      return new Promise<any>((res, rej) => new GLTFLoader().parse(buf as ArrayBuffer, '', res, rej)) }
    ;(async () => {
      try {
        const [body, motion] = await Promise.all([load(((import.meta as any).env?.BASE_URL || './') + 'models/characters/michelle.glb'), load(personUrl)])
        if (!dead) setD({ gltf: body, src: motion })
      } catch (e) { console.warn('avatar load failed', e) }
    })()
    return () => { dead = true }
  }, [])
  return <Guard><Suspense fallback={null}>{d ? <Person gltf={d.gltf} src={d.src} /> : null}</Suspense></Guard>
}
