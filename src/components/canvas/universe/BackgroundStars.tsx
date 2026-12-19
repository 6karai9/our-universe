import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';

const bgStarsVertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    // Gentle distant starlight flicker (subtler than interactive MemoryStars)
    float twinkle = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
    vAlpha = twinkle;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (18.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const bgStarsFragment = /* glsl */ `
  uniform float uReveal;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    // Smooth anti-aliased radial fade + delicate cross hint
    float edgeMask = smoothstep(0.5, 0.34, d);
    float core = exp(-d * 10.0);
    float crossHint = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 6.0)
                    + exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 6.0);
    float glow = (core + crossHint * 0.35) * edgeMask;

    gl_FragColor = vec4(vColor, glow * vAlpha * 0.85 * clamp(uReveal, 0.0, 1.0));
  }
`;

interface StarStratumProps {
  count: number;
  zRange: [number, number];
  parallaxMultiplier: number;
  sizeRange: [number, number];
}

function StarStratum({ count, zRange, parallaxMultiplier, sizeRange }: StarStratumProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const { positions, sizes, phases, speeds, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    const sp = new Float32Array(count);
    const col = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#FFF5F8'),
      new THREE.Color('#FFD6B5'),
      new THREE.Color('#B9A1D5'),
      new THREE.Color('#F1B6D0'),
    ];

    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 58;
      pos[i * 3 + 1] = -0.2 + Math.random() * 20;
      pos[i * 3 + 2] = zRange[0] + Math.random() * (zRange[1] - zRange[0]);

      sz[i] = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      ph[i] = Math.random() * Math.PI * 2;
      sp[i] = 0.6 + Math.random() * 1.4;

      const c = palette[Math.floor(Math.random() * palette.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }

    return { positions: pos, sizes: sz, phases: ph, speeds: sp, colors: col };
  }, [count, zRange, sizeRange]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    }),
    [],
  );

  useFrame(({ clock, gl }, delta) => {
    const sceneState = useUniverseStore.getState().sceneState;
    if (document.hidden || sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer, scrollOffset } = motionState;
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
      matRef.current.uniforms.uReveal.value =
        sceneState === 'universe' ? 1 : motionState.universeReveal;
      matRef.current.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
    if (pointsRef.current) {
      const mobileScale = isMobile ? 0.35 : 1.0;
      const targetX = -pointer.x * parallaxMultiplier * mobileScale;
      const targetY = -pointer.y * parallaxMultiplier * 0.55 * mobileScale + scrollOffset * parallaxMultiplier * 0.25;
      pointsRef.current.position.x = THREE.MathUtils.damp(pointsRef.current.position.x, targetX, 2.8, dt);
      pointsRef.current.position.y = THREE.MathUtils.damp(pointsRef.current.position.y, targetY, 2.8, dt);
    }
  });

  return (
    <points ref={pointsRef} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aSize" count={count} array={sizes} itemSize={1} />
        <bufferAttribute attach="attributes-aPhase" count={count} array={phases} itemSize={1} />
        <bufferAttribute attach="attributes-aSpeed" count={count} array={speeds} itemSize={1} />
        <bufferAttribute attach="attributes-aColor" count={count} array={colors} itemSize={3} />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        vertexShader={bgStarsVertex}
        fragmentShader={bgStarsFragment}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export function BackgroundStars() {
  const isMobile = useUniverseStore((s) => s.isMobile);
  const scale = isMobile ? 0.55 : 1;

  return (
    <group>
      {/* Layer 2: Distant deep-space starfield */}
      <StarStratum
        count={Math.floor(520 * scale)}
        zRange={[-30, -24]}
        parallaxMultiplier={0.28}
        sizeRange={[2.2, 5.2]}
      />
      {/* Layer 3: Mid-depth stars */}
      <StarStratum
        count={Math.floor(320 * scale)}
        zRange={[-23, -15]}
        parallaxMultiplier={0.62}
        sizeRange={[3.0, 6.8]}
      />
      {/* Layer 5: Foreground luminous micro-particles */}
      <StarStratum
        count={Math.floor(140 * scale)}
        zRange={[-9, -3]}
        parallaxMultiplier={1.35}
        sizeRange={[2.4, 5.0]}
      />
    </group>
  );
}
