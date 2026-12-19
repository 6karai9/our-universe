import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';

interface OrbitLinesProps {
  visible?: boolean;
  dissolving?: boolean;
}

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
    float core = exp(-r * r * 26.0) * 1.4;
    float rays = (exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 3.0) + exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 3.0)) * 0.75;
    float glow = exp(-r * 3.8) * 0.45;
    float a = (core + rays + glow) * smoothstep(1.0, 0.72, r) * uOpacity;
    gl_FragColor = vec4(uColor * a, clamp(a, 0.0, 1.0));
  }
`;

const dropletVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vScreenUv;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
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

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

    vec2 uv = clamp(vScreenUv - N.xy * 0.035, 0.01, 0.99);
    vec3 refracted = texture2D(uBgTexture, uv).rgb * 0.85;

    vec3 L = normalize(vec3(-0.6, 0.75, 0.8));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0);

    vec3 col = mix(refracted, vec3(1.0, 0.92, 0.96), fresnel * 0.75) + vec3(1.0, 0.96, 0.98) * spec * 1.4;
    gl_FragColor = vec4(col, uOpacity * (0.78 + fresnel * 0.22));
  }
`;

export function OrbitLines({ visible = true, dissolving = false }: OrbitLinesProps) {
  const groupRef = useRef<THREE.Group>(null);
  const node1Ref = useRef<THREE.Mesh>(null);
  const node2Ref = useRef<THREE.Mesh>(null);
  const dropletsRef = useRef<THREE.Group>(null);
  const { camera } = useThree();

  const bgTexture = useTexture(resolveEnvAssetUrl('welcome-waves.webp'));
  bgTexture.colorSpace = THREE.SRGBColorSpace;

  const { curve, tubeGeo } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 128;
    const rx = 2.85;
    const rz = 1.18;
    for (let i = 0; i <= segments; i += 1) {
      const t = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * rx, Math.sin(t) * 0.12, Math.sin(t) * rz));
    }
    const c = new THREE.CatmullRomCurve3(pts, true);
    const geo = new THREE.TubeGeometry(c, 160, 0.006, 8, true);
    return { curve: c, tubeGeo: geo };
  }, []);

  const sparkUniforms1 = useMemo(
    () => ({ uOpacity: { value: 1 }, uColor: { value: new THREE.Color('#FFF5F8') } }),
    [],
  );
  const sparkUniforms2 = useMemo(
    () => ({ uOpacity: { value: 0.9 }, uColor: { value: new THREE.Color('#FFD6B5') } }),
    [],
  );
  const dropletUniforms = useMemo(
    () => ({ uBgTexture: { value: bgTexture }, uOpacity: { value: 1 } }),
    [bgTexture],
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

  useFrame(({ clock }) => {
    if (document.hidden) return;
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      const targetScale = dissolving ? 1.8 : visible ? 1 : 0.01;
      groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.05);
      groupRef.current.rotation.z = THREE.MathUtils.lerp(
        groupRef.current.rotation.z,
        0.26 + pointer.x * 0.04,
        0.04,
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        0.54 + pointer.y * 0.04,
        0.04,
      );
    }

    if (node1Ref.current) {
      const p1 = curve.getPointAt((t * 0.08 + 0.14) % 1);
      node1Ref.current.position.copy(p1);
      node1Ref.current.quaternion.copy(camera.quaternion);
    }
    if (node2Ref.current) {
      const p2 = curve.getPointAt((t * 0.08 + 0.64) % 1);
      node2Ref.current.position.copy(p2);
      node2Ref.current.quaternion.copy(camera.quaternion);
    }

    sparkUniforms1.uOpacity.value = dissolving ? 0.1 : 1.0;
    sparkUniforms2.uOpacity.value = dissolving ? 0.1 : 0.88;
    dropletUniforms.uOpacity.value = dissolving ? 0.15 : 0.95;

    if (dropletsRef.current) {
      dropletsRef.current.children.forEach((child, idx) => {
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
      {/* Tilted luminous orbit ring matching Reference 2 */}
      <group ref={groupRef} position={[0.08, 0.76, -0.15]} rotation={[0.54, 0.1, 0.26]}>
        <mesh geometry={tubeGeo}>
          <meshBasicMaterial
            color="#FFD6B5"
            transparent
            opacity={dissolving ? 0.1 : 0.62}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={node1Ref}>
          <planeGeometry args={[0.36, 0.36]} />
          <shaderMaterial
            vertexShader={starSparkVert}
            fragmentShader={starSparkFrag}
            uniforms={sparkUniforms1}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={node2Ref}>
          <planeGeometry args={[0.26, 0.26]} />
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

      {/* Floating refractive glass water droplets */}
      <group ref={dropletsRef}>
        {droplets.map((d, idx) => (
          <mesh key={idx} position={d.pos}>
            <sphereGeometry args={[d.r, 24, 24]} />
            <shaderMaterial
              vertexShader={dropletVert}
              fragmentShader={dropletFrag}
              uniforms={dropletUniforms}
              transparent
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
