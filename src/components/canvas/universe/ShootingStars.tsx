import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';

const sharedMeteorGeo = new THREE.PlaneGeometry(1, 1);

const meteorVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const meteorFrag = /* glsl */ `
  uniform float uEnvelope;
  varying vec2 vUv;

  void main() {
    // Head at vUv.x = 1.0, tapering gracefully toward tail at vUv.x = 0.0
    float along = clamp(vUv.x, 0.0, 1.0);
    float crossDist = abs(vUv.y - 0.5) * 2.0;

    float tailProfile = pow(along, 2.4);
    float width = mix(0.05, 0.28, along);
    float coreBeam = exp(-crossDist / max(width, 0.02)) * tailProfile;
    float headGlow = exp(-length(vec2((along - 0.96) * 6.0, crossDist * 2.4)) * 2.6);

    vec3 tailCol = vec3(1.0, 0.72, 0.78);
    vec3 headCol = vec3(1.85, 1.62, 1.48);
    vec3 col = mix(tailCol, headCol, clamp(headGlow * 0.8 + along * 0.35, 0.0, 1.0));

    float alpha = (coreBeam * 0.78 + headGlow * 1.45) * smoothstep(1.0, 0.96, along) * uEnvelope;
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

export function ShootingStars() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const stateRef = useRef({
    active: false,
    elapsed: 0,
    duration: 1.0,
    cooldown: 5.5,
    startX: 0,
    startY: 6.5,
    startZ: -16,
    vx: 4.5,
    vy: -2.2,
    length: 3.6,
  });

  const uniforms = useMemo(() => ({ uEnvelope: { value: 0 } }), []);

  useFrame((_, delta) => {
    const storeState = useUniverseStore.getState();
    if (document.hidden || storeState.sceneState !== 'universe') return;
    const dt = Math.min(delta, 0.1);
    const s = stateRef.current;
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;

    if (!s.active) {
      s.cooldown -= dt;
      if (s.cooldown <= 0) {
        s.active = true;
        s.elapsed = 0;
        s.duration = 0.9 + Math.random() * 0.35;
        const fromLeft = Math.random() > 0.45;
        s.startX = fromLeft ? -12 + Math.random() * 10 : 2 + Math.random() * 10;
        s.startY = 4.8 + Math.random() * 4.0;
        s.startZ = -19 + Math.random() * 5;
        const speed = 5.4 + Math.random() * 2.2;
        const dirX = fromLeft ? 1 : -1;
        s.vx = dirX * speed * 0.88;
        s.vy = -speed * (0.42 + Math.random() * 0.18);
        s.length = 3.2 + Math.random() * 1.1;
        mesh.rotation.z = Math.atan2(s.vy, s.vx);
        mesh.scale.set(s.length, 0.14, 1);
      }
      mesh.visible = false;
      return;
    }

    s.elapsed += dt;
    const progress = s.elapsed / s.duration;
    if (progress >= 1) {
      s.active = false;
      s.cooldown = 8.0 + Math.random() * 7.0;
      mesh.visible = false;
      mat.uniforms.uEnvelope.value = 0;
      return;
    }

    const envelope = Math.sin(progress * Math.PI) * motionState.universeReveal;
    mesh.visible = envelope > 0.01;
    mesh.position.set(
      s.startX + s.vx * s.elapsed,
      s.startY + s.vy * s.elapsed,
      s.startZ,
    );
    mat.uniforms.uEnvelope.value = envelope * 0.92;
  });

  return (
    <mesh
      ref={meshRef}
      visible={false}
      geometry={sharedMeteorGeo}
      raycast={() => null}
    >
      <shaderMaterial
        ref={matRef}
        vertexShader={meteorVert}
        fragmentShader={meteorFrag}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}
