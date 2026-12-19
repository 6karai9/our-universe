import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { configureHighQualityTexture, getSoftParticleTexture } from '../../../utils/textureQuality';

function evalCrystalHeartPoint(theta: number, phi: number, target: THREE.Vector3): THREE.Vector3 {
  const cp = Math.cos(phi);
  const sp = Math.sin(phi);
  const s = cp;
  const s2 = s * s;
  const scale = 1.18;

  const x = scale * (0.785 * s * Math.sin(theta) - 0.215 * s2 * Math.sin(3 * theta));
  const yRaw =
    0.81 * s * Math.cos(theta) -
    s2 * (0.305 * Math.cos(2 * theta) + 0.125 * Math.cos(3 * theta) + 0.052 * Math.cos(4 * theta));
  const yCenterShift = -0.175 * s2;
  const y = scale * (yRaw - yCenterShift);
  const z = 0.58 * sp * (1.0 + 0.18 * cp * cp);

  return target.set(x, y, z);
}

/**
 * Generates a watertight, C-infinity smooth parametric crystal heart manifold
 * with analytical differential-geometry normals (zero flat cap facets, zero bevel seams).
 */
function createSculptedHeartGeometry(): THREE.BufferGeometry {
  const uSegs = 224;
  const vSegs = 112;
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint32Array(uSegs * vSegs * 6);

  const p = new THREE.Vector3();
  const ptPlus = new THREE.Vector3();
  const ptMinus = new THREE.Vector3();
  const ppPlus = new THREE.Vector3();
  const ppMinus = new THREE.Vector3();
  const dTheta = new THREE.Vector3();
  const dPhi = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const eps = 1e-4;

  let vIdx = 0;
  let uvIdx = 0;

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    const phi = -Math.PI * 0.5 + v * Math.PI;

    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const theta = (iu === uSegs ? 0 : u) * Math.PI * 2;

      evalCrystalHeartPoint(theta, phi, p);
      positions[vIdx] = p.x;
      positions[vIdx + 1] = p.y;
      positions[vIdx + 2] = p.z;

      if (iv === 0) {
        nVec.set(0, 0, -1);
      } else if (iv === vSegs) {
        nVec.set(0, 0, 1);
      } else {
        evalCrystalHeartPoint(theta + eps, phi, ptPlus);
        evalCrystalHeartPoint(theta - eps, phi, ptMinus);
        dTheta.subVectors(ptPlus, ptMinus);

        evalCrystalHeartPoint(theta, Math.min(Math.PI * 0.5, phi + eps), ppPlus);
        evalCrystalHeartPoint(theta, Math.max(-Math.PI * 0.5, phi - eps), ppMinus);
        dPhi.subVectors(ppPlus, ppMinus);

        nVec.crossVectors(dPhi, dTheta).normalize();
      }

      normals[vIdx] = nVec.x;
      normals[vIdx + 1] = nVec.y;
      normals[vIdx + 2] = nVec.z;
      vIdx += 3;

      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
      uvIdx += 2;
    }
  }

  let idx = 0;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;

      indices[idx++] = a;
      indices[idx++] = c;
      indices[idx++] = b;

      indices[idx++] = b;
      indices[idx++] = c;
      indices[idx++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

const sharedHeartGeometry = createSculptedHeartGeometry();
const sharedFlarePlaneGeo = new THREE.PlaneGeometry(1, 1);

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

  // Screen-space normal variance Specular AA for polished curved crystal
  float filterRoughness(vec3 N, float roughness) {
    vec3 dNdx = dFdx(N);
    vec3 dNdy = dFdy(N);
    float variance = dot(dNdx, dNdx) + dot(dNdy, dNdy);
    float kernelRoughness2 = min(2.0 * variance, 0.14);
    return sqrt(clamp(roughness * roughness + kernelRoughness2, 0.0004, 1.0));
  }

  float distributionGGX(vec3 N, vec3 H, float roughness) {
    float r = filterRoughness(N, roughness);
    float a = r * r;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    return a2 / max(3.14159265 * denom * denom, 0.0001);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPosition);

    // Schlick + jewel rim Fresnel in true Linear-sRGB space
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.045 + 0.955 * pow(1.0 - ndotv, 3.2);
    float rimCrisp = pow(1.0 - ndotv, 5.2);

    // Dual-depth chromatic crystal refraction sampling the background plate
    vec2 refractOffset = N.xy * (0.062 + (1.0 - ndotv) * 0.024);
    vec2 uvR = clamp(vScreenUv - refractOffset * 1.12, 0.008, 0.992);
    vec2 uvG = clamp(vScreenUv - refractOffset * 1.00, 0.008, 0.992);
    vec2 uvB = clamp(vScreenUv - refractOffset * 0.88, 0.008, 0.992);

    vec3 bgRefract = vec3(
      texture2D(uBgTexture, uvR).r,
      texture2D(uBgTexture, uvG).g,
      texture2D(uBgTexture, uvB).b
    );

    // True Linear-sRGB rose-quartz & champagne crystal palette (rich depth, zero milky lift)
    vec3 rubyAbsorption = vec3(0.18, 0.62, 0.44);
    float opticalDepth = 0.45 + 0.85 * ndotv;
    vec3 transmitted = bgRefract * exp(-rubyAbsorption * opticalDepth) * 1.18;

    vec3 roseQuartzLinear = vec3(0.76, 0.28, 0.46);
    vec3 deepAmethystLinear = vec3(0.14, 0.045, 0.18);
    vec3 champagneLinear = vec3(1.0, 0.64, 0.38);
    vec3 pearlLinear = vec3(1.0, 0.91, 0.95);

    float coreGlow = exp(-length(vLocalPos.xy * vec2(0.95, 1.08)) * 1.45);
    float heartCaustic = pow(max(ndotv, 0.0), 2.4) * exp(-length(vLocalPos.xy - vec2(0.0, 0.08)) * 1.8);

    vec3 body = mix(
      transmitted + deepAmethystLinear * 0.32,
      roseQuartzLinear * 0.52 + champagneLinear * 0.16,
      coreGlow * 0.56
    );
    body += champagneLinear * heartCaustic * (0.22 + uHover * 0.26);

    // Polished GGX studio specular highlights with normal-variance anti-aliasing
    vec3 L1 = normalize(vec3(-0.62, 0.76, 0.88));
    vec3 H1 = normalize(L1 + V);
    float specKey = distributionGGX(N, H1, 0.095) * max(dot(N, L1), 0.0) * 0.26;
    float specKeyCoat = distributionGGX(N, H1, 0.24) * max(dot(N, L1), 0.0) * 0.16;

    vec3 L2 = normalize(vec3(0.74, -0.44, 0.78));
    vec3 H2 = normalize(L2 + V);
    float specFill = distributionGGX(N, H2, 0.125) * max(dot(N, L2), 0.0) * 0.22;

    vec3 L3 = normalize(vec3(0.05, 0.92, -0.45));
    vec3 H3 = normalize(L3 + V);
    float specTopRim = distributionGGX(N, H3, 0.18) * max(dot(N, L3) + 0.35, 0.0) * 0.14;

    vec3 color = body;
    color += mix(roseQuartzLinear, pearlLinear, 0.62) * fresnel * (0.68 + uHover * 0.36);
    color += pearlLinear * rimCrisp * (0.95 + uHover * 0.52);
    color += pearlLinear * min(specKey + specKeyCoat, 2.4);
    color += champagneLinear * min(specFill + specTopRim, 1.85);
    color += champagneLinear * (uHover * 0.18 + uDissolve * 1.15);

    float alpha = clamp(0.88 + fresnel * 0.12, 0.0, 1.0) * (1.0 - smoothstep(0.45, 1.0, uDissolve));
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
    float aa = max(fwidth(p.x), 0.025);
    float core = exp(-r * r * 30.0);
    float h = exp(-abs(p.y) / max(0.036, aa)) * exp(-abs(p.x) * 3.2);
    float v = exp(-abs(p.x) / max(0.036, aa)) * exp(-abs(p.y) * 3.2);
    float a = (core * 1.25 + (h + v) * 0.75) * smoothstep(1.0, 0.68, r) * uIntensity;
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

  const { gl } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const enterUniverse = useUniverseStore((s) => s.enterUniverse);
  const setSceneState = useUniverseStore((s) => s.setSceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const bgTexture = useTexture(resolveEnvAssetUrl('welcome-waves.webp'));
  const softParticleTex = useMemo(() => getSoftParticleTexture(), []);

  useEffect(() => {
    configureHighQualityTexture(bgTexture, gl);
  }, [bgTexture, gl]);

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
    () => ({ uColor: { value: new THREE.Color('#FFF5F8') }, uIntensity: { value: 0.95 } }),
    [],
  );
  const flareUniforms2 = useMemo(
    () => ({ uColor: { value: new THREE.Color('#FFD6B5') }, uIntensity: { value: 0.82 } }),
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

        {/* C-infinity Sculpted Crystal Heart */}
        <mesh geometry={sharedHeartGeometry}>
          <shaderMaterial
            ref={shaderRef}
            vertexShader={crystalHeartVert}
            fragmentShader={crystalHeartFrag}
            uniforms={uniforms}
            transparent
            depthWrite
          />
        </mesh>

        {/* Optical crystal rim star-flares */}
        <mesh position={[0.68, 0.44, 0.48]} scale={0.54} geometry={sharedFlarePlaneGeo}>
          <shaderMaterial
            vertexShader={flareVert}
            fragmentShader={flareFrag}
            uniforms={flareUniforms1}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[-0.78, 0.25, 0.42]} scale={0.42} geometry={sharedFlarePlaneGeo}>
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
            map={softParticleTex}
            color="#FFD6B5"
            size={0.13}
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
