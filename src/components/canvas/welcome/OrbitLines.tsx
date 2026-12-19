import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { motionState } from '../../../utils/motionState';

interface OrbitLinesProps {
  visible?: boolean;
  dissolving?: boolean;
  refractTexture: THREE.Texture;
  dropletsGroupRef?: RefObject<THREE.Group>;
}

// Shared geometries (Engineering Invariant #3)
const sharedDropletSphereGeo = new THREE.SphereGeometry(1, 32, 24);
const sharedSparkPlaneGeo = new THREE.PlaneGeometry(1, 1);
const _orbitPt = new THREE.Vector3();

const orbitTubeVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const orbitTubeFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    // Soft radial optical profile feathers silhouettes of the ultra-thin orbital filament
    float coreProfile = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 1.45);
    float alpha = coreProfile * uOpacity;
    gl_FragColor = vec4(uColor * (0.85 + 0.72 * coreProfile), alpha);
  }
`;

const starSparkVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const starSparkFrag = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float aa = max(fwidth(p.x), 0.03);
    float core = exp(-r * r * 26.0) * 1.65;
    float rays = (
      exp(-abs(p.y) / max(0.042, aa)) * exp(-abs(p.x) * 3.0) +
      exp(-abs(p.x) / max(0.042, aa)) * exp(-abs(p.y) * 3.0)
    ) * 0.88;
    float glow = exp(-r * 3.8) * 0.45;
    float a = (core + rays + glow) * smoothstep(1.0, 0.70, r) * uOpacity;
    gl_FragColor = vec4(uColor * a, clamp(a, 0.0, 1.0));
  }
`;

const dropletVert = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vScreenUv;

  void main() {
    // Subtle surface-tension organic micro-oscillation
    float wobble = 1.0 + 0.045 * sin(position.y * 4.2 + uTime * 2.1 + uPhase)
                        * cos(position.x * 3.6 - uTime * 1.7 + uPhase);
    vec3 deformed = position * vec3(wobble, 1.0 / sqrt(wobble), wobble);

    vec4 mvPos = modelViewMatrix * vec4(deformed, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    vec4 clipPos = projectionMatrix * mvPos;
    vScreenUv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

const dropletFrag = /* glsl */ `
  uniform sampler2D uBgTexture;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vScreenUv;

  float filterRoughness(vec3 N, float roughness) {
    vec3 dNdx = dFdx(N);
    vec3 dNdy = dFdy(N);
    float variance = dot(dNdx, dNdx) + dot(dNdy, dNdy);
    float kernelRoughness2 = min(2.0 * variance, 0.16);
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
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 3.0);

    vec2 uv = clamp(vScreenUv - N.xy * 0.045, 0.008, 0.992);
    vec3 refracted = texture2D(uBgTexture, uv).rgb * vec3(1.02, 0.88, 0.96);

    vec3 L = normalize(vec3(-0.6, 0.76, 0.82));
    vec3 H = normalize(L + V);
    float spec = distributionGGX(N, H, 0.105) * max(dot(N, L), 0.0) * 0.34;

    vec3 rimTintLinear = vec3(0.96, 0.72, 0.84);
    vec3 col = mix(refracted, rimTintLinear, fresnel * 0.62) + vec3(1.2, 1.08, 1.15) * min(spec, 2.2);
    gl_FragColor = vec4(col, uOpacity * (0.80 + fresnel * 0.20));
  }
`;

export function OrbitLines({
  visible = true,
  dissolving = false,
  refractTexture,
  dropletsGroupRef,
}: OrbitLinesProps) {
  const groupRef = useRef<THREE.Group>(null);
  const secondaryGroupRef = useRef<THREE.Group>(null);
  const node1Ref = useRef<THREE.Mesh>(null);
  const node2Ref = useRef<THREE.Mesh>(null);
  const { camera } = useThree();

  const { curve, tubeGeo, secondaryTubeGeo } = useMemo(() => {
    const buildRing = (rx: number, rz: number, yAmp: number, radius: number) => {
      const pts: THREE.Vector3[] = [];
      const segments = 256;
      for (let i = 0; i < segments; i += 1) {
        const t = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(t) * rx, Math.sin(t) * yAmp, Math.sin(t) * rz));
      }
      const c = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
      const geo = new THREE.TubeGeometry(c, 320, radius, 16, true);
      return { c, geo };
    };

    const primary = buildRing(2.85, 1.18, 0.12, 0.011);
    const secondary = buildRing(2.35, 0.92, -0.09, 0.0075);
    return { curve: primary.c, tubeGeo: primary.geo, secondaryTubeGeo: secondary.geo };
  }, []);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      secondaryTubeGeo.dispose();
    };
  }, [tubeGeo, secondaryTubeGeo]);

  const orbitTubeUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#FFD6B5') },
      uOpacity: { value: 0.72 },
    }),
    [],
  );
  const secondaryTubeUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#F1B6D0') },
      uOpacity: { value: 0.26 },
    }),
    [],
  );
  const sparkUniforms1 = useMemo(
    () => ({ uOpacity: { value: 1 }, uColor: { value: new THREE.Color('#FFF5F8') } }),
    [],
  );
  const sparkUniforms2 = useMemo(
    () => ({ uOpacity: { value: 0.9 }, uColor: { value: new THREE.Color('#FFD6B5') } }),
    [],
  );

  const droplets = useMemo(
    () => [
      { pos: [-1.45, 0.22, 1.1] as [number, number, number], r: 0.068, speed: 0.9, phase: 0.3 },
      { pos: [-1.52, -0.35, 1.3] as [number, number, number], r: 0.082, speed: 0.7, phase: 1.5 },
      { pos: [1.65, -0.42, 1.25] as [number, number, number], r: 0.092, speed: 0.85, phase: 2.4 },
      { pos: [2.25, 0.32, 0.8] as [number, number, number], r: 0.056, speed: 1.05, phase: 3.7 },
      { pos: [0.85, 0.08, 1.15] as [number, number, number], r: 0.044, speed: 0.95, phase: 4.9 },
    ],
    [],
  );

  const dropletUniformsList = useMemo(
    () =>
      droplets.map((d) => ({
        uBgTexture: { value: refractTexture },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uPhase: { value: d.phase },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [droplets],
  );

  useEffect(() => {
    for (const u of dropletUniformsList) {
      u.uBgTexture.value = refractTexture;
    }
  }, [dropletUniformsList, refractTexture]);

  useFrame(({ clock }, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      const targetScale = dissolving ? 1.8 : visible ? 1 : 0.01;
      groupRef.current.scale.x = THREE.MathUtils.damp(groupRef.current.scale.x, targetScale, 3.0, dt);
      groupRef.current.scale.y = THREE.MathUtils.damp(groupRef.current.scale.y, targetScale, 3.0, dt);
      groupRef.current.scale.z = THREE.MathUtils.damp(groupRef.current.scale.z, targetScale, 3.0, dt);
      groupRef.current.rotation.z = THREE.MathUtils.damp(
        groupRef.current.rotation.z,
        0.26 + pointer.x * 0.04,
        2.5,
        dt,
      );
      groupRef.current.rotation.x = THREE.MathUtils.damp(
        groupRef.current.rotation.x,
        0.54 + pointer.y * 0.04,
        2.5,
        dt,
      );
    }

    if (secondaryGroupRef.current) {
      const targetScale = dissolving ? 1.8 : visible ? 1 : 0.01;
      secondaryGroupRef.current.scale.x = THREE.MathUtils.damp(
        secondaryGroupRef.current.scale.x,
        targetScale,
        2.6,
        dt,
      );
      secondaryGroupRef.current.scale.y = THREE.MathUtils.damp(
        secondaryGroupRef.current.scale.y,
        targetScale,
        2.6,
        dt,
      );
      secondaryGroupRef.current.scale.z = THREE.MathUtils.damp(
        secondaryGroupRef.current.scale.z,
        targetScale,
        2.6,
        dt,
      );
      secondaryGroupRef.current.rotation.z = THREE.MathUtils.damp(
        secondaryGroupRef.current.rotation.z,
        -0.34 - pointer.x * 0.035,
        2.5,
        dt,
      );
      secondaryGroupRef.current.rotation.x = THREE.MathUtils.damp(
        secondaryGroupRef.current.rotation.x,
        0.48 - pointer.y * 0.035,
        2.5,
        dt,
      );
    }

    if (node1Ref.current) {
      curve.getPointAt((t * 0.08 + 0.14) % 1, _orbitPt);
      node1Ref.current.position.copy(_orbitPt);
      node1Ref.current.quaternion.copy(camera.quaternion);
    }
    if (node2Ref.current) {
      curve.getPointAt((t * 0.08 + 0.64) % 1, _orbitPt);
      node2Ref.current.position.copy(_orbitPt);
      node2Ref.current.quaternion.copy(camera.quaternion);
    }

    orbitTubeUniforms.uOpacity.value = dissolving ? 0.12 : 0.72;
    secondaryTubeUniforms.uOpacity.value = dissolving ? 0.05 : 0.26;
    sparkUniforms1.uOpacity.value = dissolving ? 0.1 : 1.0;
    sparkUniforms2.uOpacity.value = dissolving ? 0.1 : 0.88;

    const dropletOpacity = dissolving ? 0.15 : 0.95;
    for (let i = 0; i < dropletUniformsList.length; i += 1) {
      dropletUniformsList[i].uTime.value = t;
      dropletUniformsList[i].uOpacity.value = dropletOpacity;
    }

    if (dropletsGroupRef?.current) {
      dropletsGroupRef.current.children.forEach((child, idx) => {
        const d = droplets[idx];
        if (!d) return;
        child.position.y = d.pos[1] + Math.sin(t * d.speed + d.phase) * 0.12;
        child.position.x = d.pos[0] + pointer.x * 0.16 * (idx % 2 === 0 ? 1 : -1);
      });
    }
  });

  if (!visible && !dissolving) return null;

  return (
    <group>
      {/* Primary tilted luminous orbit ring */}
      <group ref={groupRef} position={[0.08, 0.76, -0.15]} rotation={[0.54, 0.1, 0.26]}>
        <mesh geometry={tubeGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={orbitTubeVert}
            fragmentShader={orbitTubeFrag}
            uniforms={orbitTubeUniforms}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={node1Ref} scale={0.36} geometry={sharedSparkPlaneGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={starSparkVert}
            fragmentShader={starSparkFrag}
            uniforms={sparkUniforms1}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={node2Ref} scale={0.26} geometry={sharedSparkPlaneGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={starSparkVert}
            fragmentShader={starSparkFrag}
            uniforms={sparkUniforms2}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Delicate counter-tilted secondary orbit ring */}
      <group ref={secondaryGroupRef} position={[-0.05, 0.74, -0.2]} rotation={[0.48, -0.08, -0.34]}>
        <mesh geometry={secondaryTubeGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={orbitTubeVert}
            fragmentShader={orbitTubeFrag}
            uniforms={secondaryTubeUniforms}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Floating refractive glass droplets */}
      <group ref={dropletsGroupRef}>
        {droplets.map((d, idx) => (
          <mesh key={idx} position={d.pos} scale={d.r} geometry={sharedDropletSphereGeo} raycast={() => null}>
            <shaderMaterial
              vertexShader={dropletVert}
              fragmentShader={dropletFrag}
              uniforms={dropletUniformsList[idx]}
              transparent
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
