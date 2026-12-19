import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';

const sharedMistPlaneGeo = new THREE.PlaneGeometry(1, 1);

const cloudVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const cloudFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uReveal;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(7.3, 11.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(2.0, 2.25);
    float radial = exp(-dot(p, p) * 2.1);

    vec2 drift = vec2(uTime * 0.018, -uTime * 0.008) + vec2(uSeed * 3.7, uSeed * 1.9);
    float wisps = fbm3(vUv * vec2(3.4, 2.2) + drift);
    float density = radial * smoothstep(0.18, 0.78, wisps);

    // Warm rose-champagne horizon rim-light at bottom edge -> twilight lavender above
    float rimWeight = smoothstep(0.75, 0.15, vUv.y);
    vec3 twilightLavender = vec3(0.725, 0.631, 0.835);
    vec3 sunsetRoseChampagne = mix(vec3(0.945, 0.714, 0.816), vec3(1.0, 0.839, 0.710), 0.45);
    vec3 col = mix(twilightLavender, sunsetRoseChampagne, rimWeight * 0.78);

    float alpha = density * 0.24 * clamp(uReveal, 0.0, 1.0);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export function CloudLayers() {
  const groupRef = useRef<THREE.Group>(null);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const mistSpecs = useMemo(
    () => [
      { pos: [-11.5, 0.4, -14] as [number, number, number], scale: [14, 5.5, 1] as [number, number, number], p: 0.75, s: 0.09, seed: 1.2 },
      { pos: [11.5, 0.6, -15] as [number, number, number], scale: [14, 5.5, 1] as [number, number, number], p: 0.72, s: -0.08, seed: 2.7 },
      { pos: [1.5, -0.35, -13] as [number, number, number], scale: [21, 4.4, 1] as [number, number, number], p: 0.52, s: 0.05, seed: 4.1 },
      { pos: [-3.2, 1.35, -16] as [number, number, number], scale: [17, 4.8, 1] as [number, number, number], p: 0.64, s: -0.06, seed: 5.9 },
    ],
    [],
  );

  const uniformsList = useMemo(
    () =>
      mistSpecs.map((m) => ({
        uTime: { value: 0 },
        uSeed: { value: m.seed },
        uReveal: { value: 0 },
      })),
    [mistSpecs],
  );

  useFrame(({ clock }, delta) => {
    const sceneState = useUniverseStore.getState().sceneState;
    if (!groupRef.current || document.hidden || sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    const mobileScale = isMobile ? 0.35 : 1.0;
    const reveal = sceneState === 'universe' ? 1 : motionState.universeReveal;

    groupRef.current.children.forEach((child, idx) => {
      const m = mistSpecs[idx];
      if (!m) return;
      const tx = m.pos[0] + Math.sin(t * m.s) * 0.75 - pointer.x * m.p * mobileScale;
      const ty = m.pos[1] + Math.cos(t * m.s * 0.8) * 0.14 - pointer.y * m.p * 0.35 * mobileScale;
      child.position.x = THREE.MathUtils.damp(child.position.x, tx, 2.5, dt);
      child.position.y = THREE.MathUtils.damp(child.position.y, ty, 2.5, dt);

      uniformsList[idx].uTime.value = t;
      uniformsList[idx].uReveal.value = reveal;
    });
  });

  return (
    <group ref={groupRef}>
      {mistSpecs.map((m, idx) => (
        <mesh key={idx} position={m.pos} scale={m.scale} geometry={sharedMistPlaneGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={cloudVertexShader}
            fragmentShader={cloudFragmentShader}
            uniforms={uniformsList[idx]}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
