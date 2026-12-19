import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { memoryStarVertexShader, memoryStarFragmentShader } from '../../../shaders/starShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { ConstellationRibbons } from './ConstellationRibbons';
import type { MemoryItem } from '../../../types/memory';

// Shared geometries across all memory star instances to minimize GPU allocations
const sharedStarPlaneGeo = new THREE.PlaneGeometry(1.35, 1.35);
const sharedMobileHitPlaneGeo = new THREE.PlaneGeometry(1.85, 1.85);
const sharedSparkBillboardGeo = new THREE.PlaneGeometry(0.24, 0.24);
const _projVec = new THREE.Vector3();

const sparkDiamondVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const sparkDiamondFrag = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float core = exp(-r * r * 18.0) * 1.9;
    float rays = exp(-abs(p.x) * 8.0) * exp(-abs(p.y) * 2.6)
               + exp(-abs(p.y) * 8.0) * exp(-abs(p.x) * 2.6);
    float a = (core + rays * 0.75) * smoothstep(1.0, 0.65, r) * uOpacity;
    gl_FragColor = vec4(vec3(1.35, 1.25, 1.30) * a, clamp(a, 0.0, 1.0));
  }
`;

interface SingleMemoryStarProps {
  memory: MemoryItem;
  starIndex: number;
  registerWorldPos: (id: string, pos: THREE.Vector3) => void;
}

function SingleMemoryStar({ memory, starIndex, registerWorldPos }: SingleMemoryStarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const hitMeshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const sparkGroupRef = useRef<THREE.Group>(null);
  const sparkMatRef = useRef<THREE.ShaderMaterial>(null);
  const hoverAmt = useRef(0);
  const visitedAmt = useRef(0);
  const lastProjRef = useRef({ x: -9999, y: -9999 });
  const worldVec = useMemo(() => new THREE.Vector3(), []);
  const linearColor = useMemo(() => new THREE.Color(memory.glowColor), [memory.glowColor]);

  const { camera, size } = useThree();

  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const setHoveredProjection = useUniverseStore((s) => s.setHoveredProjection);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  const isHovered = hoveredMemoryId === memory.id;
  const isSelected = selectedMemoryId === memory.id;

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uTwinkleSpeed: { value: memory.twinkleSpeed },
      uTwinklePhase: { value: memory.twinklePhase },
      uHover: { value: 0 },
      uVisited: { value: 0 },
      uAppear: { value: 1 },
      uColor: { value: new THREE.Color(memory.glowColor) },
    }),
    [memory.twinkleSpeed, memory.twinklePhase, memory.glowColor],
  );

  const sparkUniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);

  const projectToScreen = (worldPos: THREE.Vector3) => {
    _projVec.copy(worldPos).project(camera);
    const visible = _projVec.z < 1 && _projVec.z > -1;
    const x = (_projVec.x * 0.5 + 0.5) * size.width;
    const y = (-_projVec.y * 0.5 + 0.5) * size.height;
    return { x, y, visible };
  };

  useFrame(({ clock }, delta) => {
    const storeState = useUniverseStore.getState();
    if (document.hidden || storeState.sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer, scrollOffset } = motionState;
    const t = clock.getElapsedTime();

    hoverAmt.current = THREE.MathUtils.damp(hoverAmt.current, isHovered ? 1 : 0, 6.5, dt);
    const isViewed = Boolean(
      (storeState as { viewedMemoryIds?: string[] }).viewedMemoryIds?.includes(memory.id),
    );
    visitedAmt.current = THREE.MathUtils.damp(visitedAmt.current, isViewed ? 1 : 0, 4.0, dt);

    const reveal = storeState.sceneState === 'universe' ? 1 : motionState.universeReveal;
    const staggerStart = Math.min(0.65, starIndex * 0.07);
    const appear = THREE.MathUtils.smoothstep(
      reveal,
      staggerStart,
      Math.min(1, staggerStart + 0.32),
    );

    if (groupRef.current) {
      const mobileScale = isMobile ? 0.42 : 1.0;
      const pFactor = memory.parallaxFactor * 1.2 * mobileScale;
      const targetX = memory.position.x - pointer.x * pFactor;
      const targetY =
        memory.position.y -
        pointer.y * pFactor * 0.6 +
        scrollOffset * pFactor * 0.35 +
        Math.sin(t * 0.7 + memory.twinklePhase) * 0.04;

      groupRef.current.position.x = THREE.MathUtils.damp(groupRef.current.position.x, targetX, 3.6, dt);
      groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, targetY, 3.6, dt);
      groupRef.current.position.z = memory.position.z;

      groupRef.current.getWorldPosition(worldVec);
      registerWorldPos(memory.id, worldVec);

      if (starIndex < motionState.starLights.length) {
        const slot = motionState.starLights[starIndex];
        slot.x = worldVec.x;
        slot.y = worldVec.y;
        slot.z = worldVec.z;
        slot.r = linearColor.r;
        slot.g = linearColor.g;
        slot.b = linearColor.b;
        slot.intensity = memory.size * appear * (0.85 + hoverAmt.current * 1.45);
      }

      if (isHovered && !isSelected) {
        const proj = projectToScreen(worldVec);
        if (
          Math.abs(proj.x - lastProjRef.current.x) > 0.5 ||
          Math.abs(proj.y - lastProjRef.current.y) > 0.5
        ) {
          lastProjRef.current = { x: proj.x, y: proj.y };
          setHoveredProjection(proj);
        }
      }
    }

    if (meshRef.current) {
      meshRef.current.quaternion.copy(camera.quaternion);
      const pulse = 1 + hoverAmt.current * (0.45 + Math.sin(t * 3.5) * 0.05);
      meshRef.current.scale.setScalar(memory.size * 1.12 * pulse * (0.35 + 0.65 * appear));
    }

    if (hitMeshRef.current) {
      hitMeshRef.current.quaternion.copy(camera.quaternion);
    }

    if (matRef.current) {
      matRef.current.uniforms.uTime.value = t;
      matRef.current.uniforms.uHover.value = hoverAmt.current;
      matRef.current.uniforms.uVisited.value = visitedAmt.current;
      matRef.current.uniforms.uAppear.value = appear;
    }

    if (sparkGroupRef.current) {
      sparkGroupRef.current.quaternion.copy(camera.quaternion);
      sparkGroupRef.current.rotateZ(t * 0.9);
      sparkGroupRef.current.scale.setScalar(0.65 + hoverAmt.current * 0.55);
      sparkGroupRef.current.visible = hoverAmt.current > 0.04;
      if (sparkMatRef.current) {
        sparkMatRef.current.uniforms.uOpacity.value = hoverAmt.current * 0.92;
      }
    }
  });

  useEffect(() => {
    if (isHovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [isHovered]);

  const handlePointerOver = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (groupRef.current) {
      groupRef.current.getWorldPosition(worldVec);
      setHoveredMemory(memory.id, projectToScreen(worldVec));
    } else {
      setHoveredMemory(memory.id);
    }
  };

  const handlePointerOut = () => {
    window.setTimeout(() => {
      const state = useUniverseStore.getState();
      if (state.hoveredMemoryId === memory.id && !state.isPopupHovered && !state.isMobile) {
        state.setHoveredMemory(null);
      }
    }, 150);
  };

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (isMobile && hoveredMemoryId !== memory.id) {
      if (groupRef.current) {
        groupRef.current.getWorldPosition(worldVec);
        setHoveredMemory(memory.id, projectToScreen(worldVec));
      }
      return;
    }
    setSelectedMemory(memory.id);
  };

  return (
    <group ref={groupRef} position={[memory.position.x, memory.position.y, memory.position.z]}>
      {isMobile && (
        <mesh
          ref={hitMeshRef}
          geometry={sharedMobileHitPlaneGeo}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        >
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}

      <mesh
        ref={meshRef}
        geometry={sharedStarPlaneGeo}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <shaderMaterial
          ref={matRef}
          vertexShader={memoryStarVertexShader}
          fragmentShader={memoryStarFragmentShader}
          uniforms={uniforms}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <group ref={sparkGroupRef} visible={false}>
        {[0, 1, 2, 3].map((idx) => {
          const angle = (idx / 4) * Math.PI * 2;
          const r = 0.56 * memory.size;
          return (
            <mesh
              key={idx}
              geometry={sharedSparkBillboardGeo}
              position={[Math.cos(angle) * r, Math.sin(angle) * r, 0.05]}
              raycast={() => null}
            >
              <shaderMaterial
                ref={idx === 0 ? sparkMatRef : undefined}
                vertexShader={sparkDiamondVert}
                fragmentShader={sparkDiamondFrag}
                uniforms={sparkUniforms}
                transparent
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

export function MemoryStars() {
  const memories = useUniverseStore((s) => s.memories);
  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const worldPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const universeRevealRef = useRef(0);

  const registerWorldPos = (id: string, pos: THREE.Vector3) => {
    const existing = worldPositionsRef.current.get(id);
    if (existing) {
      existing.copy(pos);
    } else {
      worldPositionsRef.current.set(id, pos.clone());
    }
  };

  const sortedMemories = useMemo(
    () => [...memories].sort((a, b) => a.position.x - b.position.x),
    [memories],
  );

  useFrame(() => {
    if (document.hidden || sceneState === 'welcome') return;
    universeRevealRef.current = sceneState === 'universe' ? 1 : motionState.universeReveal;
    // Clear any unused star light slots
    const activeCount = Math.min(memories.length, motionState.starLights.length);
    for (let i = activeCount; i < motionState.starLights.length; i += 1) {
      motionState.starLights[i].intensity = 0;
    }
  });

  if (memories.length === 0) {
    return null;
  }

  return (
    <group>
      {memories.map((memory, idx) => (
        <SingleMemoryStar
          key={memory.id}
          memory={memory}
          starIndex={idx}
          registerWorldPos={registerWorldPos}
        />
      ))}

      <ConstellationRibbons
        sortedMemories={sortedMemories}
        worldPositionsRef={worldPositionsRef}
        hoveredMemoryId={hoveredMemoryId}
        universeRevealRef={universeRevealRef}
      />
    </group>
  );
}
