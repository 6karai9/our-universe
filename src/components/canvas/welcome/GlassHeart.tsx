import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';

/**
 * Generates a smooth, sculpted 3D heart surface with pillowed front & back domes
 * rather than a flat extruded slab, matching a cut crystal jewel.
 */
function createSculptedHeartGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.78);
  shape.bezierCurveTo(0.22, -0.62, 0.98, -0.14, 0.98, 0.36);
  shape.bezierCurveTo(0.98, 0.78, 0.52, 0.94, 0.0, 0.48);
  shape.bezierCurveTo(-0.52, 0.94, -0.98, 0.78, -0.98, 0.36);
  shape.bezierCurveTo(-0.98, -0.14, -0.22, -0.62, 0, -0.78);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSegments: 24,
    steps: 2,
    bevelSize: 0.24,
    bevelThickness: 0.38,
    curveSegments: 64,
  });
  geo.center();

  // Gently round out the center dome and blend seam normals for a liquid crystal look
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r2 = Math.min(1, (x * x) / 1.5 + ((y - 0.05) * (y - 0.05)) / 1.3);
    const dome = (1 - r2) * 0.22;
    pos.setZ(i, z + Math.sign(z || 1) * dome);
  }
  geo.computeVertexNormals();
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const smoothVec = new THREE.Vector3();
  const origVec = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Smooth out the central vertical bevel seam at x ~ 0
    const centerWeight = Math.exp(-x * x * 18.0) * 0.72;
    origVec.set(norm.getX(i), norm.getY(i), norm.getZ(i));
    smoothVec.set(x * 0.65, (y - 0.06) * 0.55, Math.sign(z || 1) * 1.15).normalize();
    origVec.lerp(smoothVec, centerWeight).normalize();
    norm.setXYZ(i, origVec.x, origVec.y, origVec.z);
  }
  return geo;
}

const crystalHeartVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);

    vec4 clipPos = projectionMatrix * mvPosition;
    vScreenUv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

const crystalHeartFrag = /* glsl */ `
  uniform sampler2D uBgTexture;
  uniform float uTime;
  uniform float uHover;
  uniform float uDissolve;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPosition);

    // View-dependent Fresnel for crystal glass edge reflections
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.8);
    float rimCrisp = pow(1.0 - ndotv, 5.5);

    // Chromatic crystal refraction sampling the background liquid-waves plate
    vec2 refractOffset = N.xy * 0.055;
    vec2 uvR = clamp(vScreenUv - refractOffset * 1.08, 0.01, 0.99);
    vec2 uvG = clamp(vScreenUv - refractOffset * 1.00, 0.01, 0.99);
    vec2 uvB = clamp(vScreenUv - refractOffset * 0.92, 0.01, 0.99);

    vec3 bgRefract = vec3(
      texture2D(uBgTexture, uvR).r,
      texture2D(uBgTexture, uvG).g,
      texture2D(uBgTexture, uvB).b
    );

    // Internal rose-pearl subsurface glow
    vec3 softPink = vec3(0.96, 0.72, 0.84);
    vec3 champagne = vec3(1.0, 0.86, 0.75);
    vec3 pearlWhite = vec3(1.0, 0.97, 0.98);
    vec3 deepRose = vec3(0.55, 0.34, 0.56);

    float coreGlow = exp(-length(vLocalPos.xy * vec2(1.0, 1.15)) * 1.55);
    vec3 body = mix(bgRefract * 0.82 + deepRose * 0.22, softPink * 0.88 + champagne * 0.2, coreGlow * 0.65);

    // Studio key specular highlights (top-left & bottom-right crystal bevels)
    vec3 L1 = normalize(vec3(-0.65, 0.75, 0.85));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 68.0);

    vec3 L2 = normalize(vec3(0.75, -0.42, 0.75));
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 52.0);

    vec3 color = body;
    color += mix(softPink, pearlWhite, 0.55) * fresnel * (0.85 + uHover * 0.4);
    color += pearlWhite * rimCrisp * (1.25 + uHover * 0.55);
    color += pearlWhite * spec1 * 1.4;
    color += champagne * spec2 * 1.25;
    color += champagne * (0.14 + uHover * 0.28 + uDissolve * 1.2);

    float alpha = clamp(0.86 + fresnel * 0.14, 0.0, 1.0) * (1.0 - smoothstep(0.45, 1.0, uDissolve));
    gl_FragColor = vec4(color, alpha);
  }
`;

const flareFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float core = exp(-r * r * 30.0);
    float h = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 3.2);
    float v = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 3.2);
    float a = (core * 1.3 + (h + v) * 0.8) * smoothstep(1.0, 0.7, r) * uIntensity;
    gl_FragColor = vec4(uColor * a, clamp(a, 0.0, 1.0));
  }
`;

const flareVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BURST_PARTICLES = 220;

export function GlassHeart() {
  const heartGroupRef = useRef<THREE.Group>(null);
  const shaderRef = useRef<THREE.ShaderMaterial>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);
  const burstPointsRef = useRef<THREE.Points>(null);

  const [hovered, setHovered] = useState(false);
  const hoverProgress = useRef(0);
  const dissolveProgress = useRef(0);
  const transitionDoneRef = useRef(false);

  const { camera } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const enterUniverse = useUniverseStore((s) => s.enterUniverse);
  const setSceneState = useUniverseStore((s) => s.setSceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const bgTexture = useTexture(resolveEnvAssetUrl('welcome-waves.webp'));
  bgTexture.colorSpace = THREE.SRGBColorSpace;

  const heartGeometry = useMemo(() => createSculptedHeartGeometry(), []);

  const uniforms = useMemo(
    () => ({
      uBgTexture: { value: bgTexture },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uDissolve: { value: 0 },
    }),
    [bgTexture],
  );

  const flareUniforms1 = useMemo(
    () => ({ uColor: { value: new THREE.Color('#FFF5F8') }, uIntensity: { value: 1.05 } }),
    [],
  );
  const flareUniforms2 = useMemo(
    () => ({ uColor: { value: new THREE.Color('#FFD6B5') }, uIntensity: { value: 0.9 } }),
    [],
  );

  const { burstPositions, burstVelocities } = useMemo(() => {
    const pos = new Float32Array(BURST_PARTICLES * 3);
    const vel = new Float32Array(BURST_PARTICLES * 3);
    for (let i = 0; i < BURST_PARTICLES; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.15 + Math.random() * 0.65;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 0.55;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r * 0.5;

      vel[i * 3] = (Math.random() - 0.5) * 4.2;
      vel[i * 3 + 1] = Math.random() * 3.8 + 0.8;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 3.4;
    }
    return { burstPositions: pos, burstVelocities: vel };
  }, []);

  useEffect(() => {
    document.body.style.cursor = hovered && sceneState === 'welcome' ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, sceneState]);

  useFrame(({ clock }, delta) => {
    if (document.hidden) return;
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    const isTransitioning = sceneState === 'transitioning';
    hoverProgress.current = THREE.MathUtils.lerp(hoverProgress.current, hovered ? 1 : 0, 0.08);

    if (isTransitioning) {
      dissolveProgress.current = Math.min(1, dissolveProgress.current + delta * 0.72);
      if (dissolveProgress.current >= 1 && !transitionDoneRef.current) {
        transitionDoneRef.current = true;
        setSceneState('universe');
      }
    }

    if (shaderRef.current) {
      shaderRef.current.uniforms.uTime.value = t;
      shaderRef.current.uniforms.uHover.value = hoverProgress.current;
      shaderRef.current.uniforms.uDissolve.value = dissolveProgress.current;
    }

    if (heartGroupRef.current) {
      const heartbeat = 1 + Math.sin(t * 2.1) * 0.022 + Math.sin(t * 4.2) * 0.01;
      const hoverScale = 1 + hoverProgress.current * 0.12;
      const dissolveScale = isTransitioning ? 1 + dissolveProgress.current * 1.15 : 1;
      const baseScale = isMobile ? 0.54 : 0.63;
      heartGroupRef.current.scale.setScalar(baseScale * heartbeat * hoverScale * dissolveScale);

      heartGroupRef.current.position.y =
        0.74 + Math.sin(t * 1.3) * 0.05 + (isTransitioning ? dissolveProgress.current * 1.4 : 0);

      heartGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        heartGroupRef.current.rotation.y,
        pointer.x * 0.22 + Math.sin(t * 0.55) * 0.06,
        0.05,
      );
      heartGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        heartGroupRef.current.rotation.x,
        -pointer.y * 0.14,
        0.05,
      );
    }

    if (coreLightRef.current) {
      coreLightRef.current.intensity =
        2.6 + hoverProgress.current * 2.4 + (isTransitioning ? dissolveProgress.current * 6.0 : 0);
    }

    if (burstPointsRef.current && isTransitioning) {
      const posAttr = burstPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < BURST_PARTICLES; i += 1) {
        const ix = i * 3;
        posAttr.array[ix] += burstVelocities[ix] * delta * 1.45;
        posAttr.array[ix + 1] += burstVelocities[ix + 1] * delta * 1.55;
        posAttr.array[ix + 2] += burstVelocities[ix + 2] * delta * 1.45;
      }
      posAttr.needsUpdate = true;
      const pMat = burstPointsRef.current.material as THREE.PointsMaterial;
      pMat.opacity = Math.max(0, 1 - dissolveProgress.current * 0.95);
    }

    void camera;
  });

  if (sceneState === 'universe') return null;

  return (
    <group>
      <group
        ref={heartGroupRef}
        position={[0, 0.58, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={(e) => {
          e.stopPropagation();
          enterUniverse();
        }}
      >
        <pointLight ref={coreLightRef} color="#F1B6D0" intensity={2.6} distance={6} />

        {/* Sculpted Crystal Heart */}
        <mesh geometry={heartGeometry}>
          <shaderMaterial
            ref={shaderRef}
            vertexShader={crystalHeartVert}
            fragmentShader={crystalHeartFrag}
            uniforms={uniforms}
            transparent
            depthWrite
          />
        </mesh>

        {/* Optical crystal rim star-flares matching Reference 2 */}
        <mesh position={[0.66, 0.42, 0.45]}>
          <planeGeometry args={[0.55, 0.55]} />
          <shaderMaterial
            vertexShader={flareVert}
            fragmentShader={flareFrag}
            uniforms={flareUniforms1}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[-0.78, 0.25, 0.4]}>
          <planeGeometry args={[0.42, 0.42]} />
          <shaderMaterial
            vertexShader={flareVert}
            fragmentShader={flareFrag}
            uniforms={flareUniforms2}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {sceneState === 'transitioning' && (
        <points ref={burstPointsRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={BURST_PARTICLES}
              array={burstPositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#FFD6B5"
            size={0.095}
            transparent
            opacity={0.95}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}
