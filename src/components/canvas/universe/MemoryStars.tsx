import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { memoryStarVertexShader, memoryStarFragmentShader } from '../../../shaders/starShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { getSoftParticleTexture } from '../../../utils/textureQuality';
import type { MemoryItem } from '../../../types/memory';

// Shared geometries across all memory star instances to minimize GPU allocations
const sharedStarPlaneGeo = new THREE.PlaneGeometry(1.35, 1.35);
const sharedSparkSphereGeo = new THREE.SphereGeometry(0.028, 28, 22);

interface SingleMemoryStarProps {
  memory: MemoryItem;
  registerWorldPos: (id: string, pos: THREE.Vector3) => void;
}

function SingleMemoryStar({ memory, registerWorldPos }: SingleMemoryStarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const sparkGroupRef = useRef<THREE.Group>(null);
  const hoverAmt = useRef(0);
  const lastProjRef = useRef({ x: -9999, y: -9999 });
  const worldVec = useMemo(() => new THREE.Vector3(), []);

  const { camera, size } = useThree();

  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const isPopupHovered = useUniverseStore((s) => s.isPopupHovered);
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
      uColor: { value: new THREE.Color(memory.glowColor) },
    }),
    [memory.twinkleSpeed, memory.twinklePhase, memory.glowColor],
  );

  const projectToScreen = (worldPos: THREE.Vector3) => {
    const projected = worldPos.clone().project(camera);
    const visible = projected.z < 1 && projected.z > -1;
    const x = (projected.x * 0.5 + 0.5) * size.width;
    const y = (-projected.y * 0.5 + 0.5) * size.height;
    return { x, y, visible };
  };

  useFrame(({ clock }) => {
    if (document.hidden) return;
    const { pointer, scrollOffset } = motionState;
    const t = clock.getElapsedTime();
    hoverAmt.current = THREE.MathUtils.lerp(hoverAmt.current, isHovered ? 1 : 0, 0.1);

    if (groupRef.current) {
      const mobileScale = isMobile ? 0.42 : 1.0;
      const pFactor = memory.parallaxFactor * 1.2 * mobileScale;
      const targetX = memory.position.x - pointer.x * pFactor;
      const targetY =
        memory.position.y -
        pointer.y * pFactor * 0.6 +
        scrollOffset * pFactor * 0.35 +
        Math.sin(t * 0.7 + memory.twinklePhase) * 0.04;

      groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, targetX, 0.06);
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, 0.06);
      groupRef.current.position.z = memory.position.z;

      groupRef.current.getWorldPosition(worldVec);
      registerWorldPos(memory.id, worldVec);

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
      meshRef.current.scale.setScalar(memory.size * 1.12 * pulse);
    }

    if (matRef.current) {
      matRef.current.uniforms.uTime.value = t;
      matRef.current.uniforms.uHover.value = hoverAmt.current;
    }

    if (sparkGroupRef.current) {
      sparkGroupRef.current.rotation.z = t * 0.9;
      sparkGroupRef.current.scale.setScalar(0.65 + hoverAmt.current * 0.55);
      sparkGroupRef.current.visible = hoverAmt.current > 0.04;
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

  void isPopupHovered;

  return (
    <group ref={groupRef} position={[memory.position.x, memory.position.y, memory.position.z]}>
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
              geometry={sharedSparkSphereGeo}
              position={[Math.cos(angle) * r, Math.sin(angle) * r, 0.05]}
            >
              <meshBasicMaterial color="#FFF5F8" transparent opacity={0.88} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

export function MemoryStars() {
  const memories = useUniverseStore((s) => s.memories);
  const worldPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const lineGeoRef = useRef<THREE.BufferGeometry>(null);
  const beadPointsRef = useRef<THREE.BufferGeometry>(null);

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
  const softParticleTex = useMemo(() => getSoftParticleTexture(), []);

  const arcSegments = 64;
  const pairCount = Math.max(0, sortedMemories.length - 1);
  const beadsPerArc = 5;

  const linePositions = useMemo(
    () => new Float32Array(pairCount * arcSegments * 2 * 3),
    [pairCount],
  );
  const beadPositions = useMemo(
    () => new Float32Array(pairCount * beadsPerArc * 3),
    [pairCount],
  );

  useFrame(({ clock }) => {
    if (document.hidden || sortedMemories.length < 2) return;
    const t = clock.getElapsedTime();
    const attr = lineGeoRef.current?.attributes.position as THREE.BufferAttribute | undefined;
    const beadAttr = beadPointsRef.current?.attributes.position as THREE.BufferAttribute | undefined;

    let offset = 0;
    let beadOffset = 0;

    for (let i = 0; i < sortedMemories.length - 1; i += 1) {
      const a = worldPositionsRef.current.get(sortedMemories[i].id);
      const b = worldPositionsRef.current.get(sortedMemories[i + 1].id);
      if (!a || !b) continue;

      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const dist = a.distanceTo(b);
      mid.y += Math.min(0.95, dist * 0.16) * (i % 2 === 0 ? 1 : -0.6);

      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);

      if (attr) {
        const pts = curve.getPoints(arcSegments);
        for (let s = 0; s < arcSegments; s += 1) {
          const p0 = pts[s];
          const p1 = pts[s + 1];
          attr.array[offset++] = p0.x;
          attr.array[offset++] = p0.y;
          attr.array[offset++] = p0.z;
          attr.array[offset++] = p1.x;
          attr.array[offset++] = p1.y;
          attr.array[offset++] = p1.z;
        }
      }

      if (beadAttr) {
        for (let bIdx = 0; bIdx < beadsPerArc; bIdx += 1) {
          const u = ((bIdx + 0.5) / beadsPerArc + t * 0.035 * (i % 2 === 0 ? 1 : -1)) % 1;
          const pt = curve.getPoint(u < 0 ? u + 1 : u);
          beadAttr.array[beadOffset++] = pt.x;
          beadAttr.array[beadOffset++] = pt.y;
          beadAttr.array[beadOffset++] = pt.z;
        }
      }
    }

    if (attr) attr.needsUpdate = true;
    if (beadAttr) beadAttr.needsUpdate = true;
  });

  if (memories.length === 0) {
    return null;
  }

  return (
    <group>
      {memories.map((memory) => (
        <SingleMemoryStar
          key={memory.id}
          memory={memory}
          registerWorldPos={registerWorldPos}
        />
      ))}

      {sortedMemories.length >= 2 && (
        <>
          <lineSegments>
            <bufferGeometry ref={lineGeoRef}>
              <bufferAttribute
                attach="attributes-position"
                count={linePositions.length / 3}
                array={linePositions}
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial
              color="#FFD6B5"
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </lineSegments>

          <points>
            <bufferGeometry ref={beadPointsRef}>
              <bufferAttribute
                attach="attributes-position"
                count={beadPositions.length / 3}
                array={beadPositions}
                itemSize={3}
              />
            </bufferGeometry>
            <pointsMaterial
              map={softParticleTex}
              color="#FFF5F8"
              size={0.105}
              transparent
              opacity={0.84}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </points>
        </>
      )}
    </group>
  );
}
