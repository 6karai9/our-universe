import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  memoryStarVertexShader,
  memoryStarFragmentShader,
  sparkDiamondVertexShader,
  sparkDiamondFragmentShader,
} from '../../../shaders/starShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { ConstellationRibbons } from './ConstellationRibbons';

const sharedSparkBillboardGeo = new THREE.PlaneGeometry(0.24, 0.24);
const _projVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _posVec = new THREE.Vector3();
const _scaleVec = new THREE.Vector3();
const _worldVec = new THREE.Vector3();
const SKY_BOUNDS_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 2.8, -5.5), 32);

export function MemoryStars() {
  const memories = useUniverseStore((s) => s.memories);
  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const setHoveredProjection = useUniverseStore((s) => s.setHoveredProjection);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  const { camera, size } = useThree();

  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const starMatRef = useRef<THREE.ShaderMaterial>(null);
  const sparkGroupRef = useRef<THREE.Group>(null);
  const sparkOrbitRef = useRef<THREE.Group>(null);

  const worldPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const universeRevealRef = useRef(0);
  const outTimerRef = useRef<number | null>(null);
  const lastProjRef = useRef({ x: -9999, y: -9999 });
  const sparkHoverAmtRef = useRef(0);
  const sparkTargetSizeRef = useRef(1);

  const count = memories.length;
  const densityScale = count <= 12 ? 1 : Math.max(0.46, Math.pow(12 / count, 0.32));

  const runtimeData = useMemo(() => {
    const curX = new Float32Array(count);
    const curY = new Float32Array(count);
    const hoverArr = new Float32Array(count);
    const visitedArr = new Float32Array(count);
    const colors = memories.map((m) => new THREE.Color(m.glowColor));
    memories.forEach((m, i) => {
      curX[i] = m.position.x;
      curY[i] = m.position.y;
    });
    return { curX, curY, hoverArr, visitedArr, colors };
  }, [memories, count]);

  const { starGeo, stateAttr } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1.35, 1.35);
    const colorBuf = new Float32Array(count * 3);
    const twinkleBuf = new Float32Array(count * 2);
    const stateBuf = new Float32Array(count * 3);
    const c = new THREE.Color();

    memories.forEach((m, i) => {
      c.set(m.glowColor);
      colorBuf[i * 3] = c.r;
      colorBuf[i * 3 + 1] = c.g;
      colorBuf[i * 3 + 2] = c.b;
      twinkleBuf[i * 2] = m.twinkleSpeed;
      twinkleBuf[i * 2 + 1] = m.twinklePhase;
      stateBuf[i * 3 + 2] = 1;
    });

    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colorBuf, 3));
    geo.setAttribute('aTwinkle', new THREE.InstancedBufferAttribute(twinkleBuf, 2));
    const dynState = new THREE.InstancedBufferAttribute(stateBuf, 3);
    dynState.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aState', dynState);
    return { starGeo: geo, stateAttr: dynState };
  }, [memories, count]);

  useEffect(() => () => starGeo.dispose(), [starGeo]);

  useEffect(() => {
    document.body.style.cursor = hoveredMemoryId && !selectedMemoryId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredMemoryId, selectedMemoryId]);

  useEffect(
    () => () => {
      if (outTimerRef.current !== null) window.clearTimeout(outTimerRef.current);
    },
    [],
  );

  const starUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const sparkMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: sparkDiamondVertexShader,
        fragmentShader: sparkDiamondFragmentShader,
        uniforms: { uOpacity: { value: 0 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => () => sparkMaterial.dispose(), [sparkMaterial]);

  useLayoutEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh || count === 0) return;
    mesh.boundingSphere = SKY_BOUNDS_SPHERE.clone();
    for (let i = 0; i < count; i += 1) {
      const m = memories[i];
      _posVec.set(m.position.x, m.position.y, m.position.z);
      _scaleVec.setScalar(m.size * 1.12);
      _mat4.compose(_posVec, camera.quaternion, _scaleVec);
      mesh.setMatrixAt(i, _mat4);
      worldPositionsRef.current.set(m.id, new THREE.Vector3(m.position.x, m.position.y, m.position.z));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [memories, count, camera]);

  const projectToScreen = (worldPos: THREE.Vector3) => {
    _projVec.copy(worldPos).project(camera);
    const visible = _projVec.z < 1 && _projVec.z > -1;
    return {
      x: (_projVec.x * 0.5 + 0.5) * size.width,
      y: (-_projVec.y * 0.5 + 0.5) * size.height,
      visible,
    };
  };

  const pickStarIndex = (intersections: THREE.Intersection[]): number => {
    const baseHit = isMobile ? 0.62 : 0.42;
    const hitRadius = Math.min(0.82, baseHit / Math.sqrt(densityScale));
    let bestIdx = -1;
    let bestRadial = Infinity;

    for (const hit of intersections) {
      if (hit.instanceId === undefined || !hit.uv || hit.instanceId >= count) continue;
      const r = Math.hypot((hit.uv.x - 0.5) * 2, (hit.uv.y - 0.5) * 2);
      if (r <= hitRadius && r < bestRadial) {
        bestRadial = r;
        bestIdx = hit.instanceId;
      }
    }
    return bestIdx;
  };

  const scheduleHoverClear = () => {
    if (performance.now() < motionState.focusTarget.lockUntil) return;
    if (outTimerRef.current !== null) window.clearTimeout(outTimerRef.current);
    outTimerRef.current = window.setTimeout(() => {
      outTimerRef.current = null;
      const st = useUniverseStore.getState();
      if (st.hoveredMemoryId && !st.isPopupHovered && !st.isMobile) {
        st.setHoveredMemory(null);
      }
    }, 150);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const idx = pickStarIndex(e.intersections);
    if (idx === -1) {
      if (useUniverseStore.getState().hoveredMemoryId) scheduleHoverClear();
      return;
    }
    e.stopPropagation();
    if (outTimerRef.current !== null) {
      window.clearTimeout(outTimerRef.current);
      outTimerRef.current = null;
    }
    const mem = memories[idx];
    if (useUniverseStore.getState().hoveredMemoryId !== mem.id) {
      const wp = worldPositionsRef.current.get(mem.id);
      setHoveredMemory(mem.id, wp ? projectToScreen(wp) : null);
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const idx = pickStarIndex(e.intersections);
    if (idx === -1) return;
    e.stopPropagation();
    const mem = memories[idx];
    if (isMobile && useUniverseStore.getState().hoveredMemoryId !== mem.id) {
      const wp = worldPositionsRef.current.get(mem.id);
      setHoveredMemory(mem.id, wp ? projectToScreen(wp) : null);
      return;
    }
    setSelectedMemory(mem.id);
  };

  useFrame(({ clock }, delta) => {
    const store = useUniverseStore.getState();
    const mesh = instancedRef.current;
    if (document.hidden || store.sceneState === 'welcome' || !mesh || count === 0) return;

    const dt = Math.min(delta, 0.1);
    const t = clock.getElapsedTime();
    const { pointer, scrollOffset } = motionState;
    const reveal = store.sceneState === 'universe' ? 1 : motionState.universeReveal;
    universeRevealRef.current = reveal;

    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value = t;
    }

    mesh.updateWorldMatrix(true, false);
    const parentWorld = mesh.matrixWorld;
    const viewedSet = new Set(store.viewedMemoryIds);
    const mobileScale = store.isMobile ? 0.42 : 1.0;
    const staggerStep = Math.min(0.07, 0.65 / Math.max(1, count));

    let hoveredWorld: THREE.Vector3 | null = null;
    let hoveredIdx = -1;

    // Select top 12 stars for ocean reflections (hovered & low-altitude brightest stars win)
    const lightSlotCount = motionState.starLights.length;
    for (let s = 0; s < lightSlotCount; s += 1) {
      motionState.starLights[s].intensity = 0;
    }

    for (let i = 0; i < count; i += 1) {
      const m = memories[i];
      const isHov = store.hoveredMemoryId === m.id;
      const isVis = viewedSet.has(m.id);

      const hov = THREE.MathUtils.damp(runtimeData.hoverArr[i], isHov ? 1 : 0, 6.5, dt);
      const vis = THREE.MathUtils.damp(runtimeData.visitedArr[i], isVis ? 1 : 0, 4.0, dt);
      runtimeData.hoverArr[i] = hov;
      runtimeData.visitedArr[i] = vis;

      const staggerStart = Math.min(0.65, i * staggerStep);
      const appear = THREE.MathUtils.smoothstep(reveal, staggerStart, Math.min(1, staggerStart + 0.32));

      stateAttr.array[i * 3] = hov;
      stateAttr.array[i * 3 + 1] = vis;
      stateAttr.array[i * 3 + 2] = appear;

      const pFactor = m.parallaxFactor * 1.2 * mobileScale;
      const targetX = m.position.x - pointer.x * pFactor;
      const targetY =
        m.position.y -
        pointer.y * pFactor * 0.6 +
        scrollOffset * pFactor * 0.35 +
        Math.sin(t * 0.7 + m.twinklePhase) * 0.04;

      const cx = THREE.MathUtils.damp(runtimeData.curX[i], targetX, 3.6, dt);
      const cy = THREE.MathUtils.damp(runtimeData.curY[i], targetY, 3.6, dt);
      runtimeData.curX[i] = cx;
      runtimeData.curY[i] = cy;

      const pulse = 1 + hov * (0.28 + Math.sin(t * 3.5) * 0.04);
      const sScalar = m.size * 1.12 * pulse * (0.35 + 0.65 * appear);

      _posVec.set(cx, cy, m.position.z);
      _scaleVec.setScalar(sScalar);
      _mat4.compose(_posVec, camera.quaternion, _scaleVec);
      mesh.setMatrixAt(i, _mat4);

      _worldVec.copy(_posVec).applyMatrix4(parentWorld);
      let wp = worldPositionsRef.current.get(m.id);
      if (!wp) {
        wp = _worldVec.clone();
        worldPositionsRef.current.set(m.id, wp);
      } else {
        wp.copy(_worldVec);
      }

      if (isHov) {
        hoveredWorld = wp;
        hoveredIdx = i;
      }

      const intensity = (m.size / Math.max(0.55, densityScale)) * appear * (0.85 + hov * 1.65);
      const weight = intensity * (1 + hov * 3.5) / (1 + Math.max(0, wp.y - 1.2) * 0.25);
      // Insert into lowest-intensity ocean reflection slot if stronger
      let minSlot = 0;
      let minVal = motionState.starLights[0].intensity;
      for (let s = 1; s < lightSlotCount; s += 1) {
        if (motionState.starLights[s].intensity < minVal) {
          minVal = motionState.starLights[s].intensity;
          minSlot = s;
        }
      }
      if (weight > minVal) {
        const slot = motionState.starLights[minSlot];
        const col = runtimeData.colors[i];
        slot.x = wp.x;
        slot.y = wp.y;
        slot.z = wp.z;
        slot.r = col.r;
        slot.g = col.g;
        slot.b = col.b;
        slot.intensity = intensity;
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    stateAttr.needsUpdate = true;

    if (hoveredWorld && !store.selectedMemoryId) {
      const proj = projectToScreen(hoveredWorld);
      if (
        Math.abs(proj.x - lastProjRef.current.x) > 0.5 ||
        Math.abs(proj.y - lastProjRef.current.y) > 0.5
      ) {
        lastProjRef.current = { x: proj.x, y: proj.y };
        setHoveredProjection(proj);
      }
    }

    // Shared 4-diamond hover sparkle ornament
    sparkHoverAmtRef.current = THREE.MathUtils.damp(
      sparkHoverAmtRef.current,
      hoveredWorld ? 1 : 0,
      7.0,
      dt,
    );
    if (sparkGroupRef.current && sparkOrbitRef.current) {
      if (hoveredIdx !== -1) {
        sparkGroupRef.current.position.set(
          runtimeData.curX[hoveredIdx],
          runtimeData.curY[hoveredIdx],
          memories[hoveredIdx].position.z,
        );
        sparkTargetSizeRef.current = memories[hoveredIdx].size;
      }
      const sh = sparkHoverAmtRef.current;
      sparkGroupRef.current.visible = sh > 0.04;
      sparkGroupRef.current.quaternion.copy(camera.quaternion);
      sparkOrbitRef.current.rotation.z = t * 0.9;
      sparkOrbitRef.current.scale.setScalar(sparkTargetSizeRef.current * (0.65 + sh * 0.55));
      sparkMaterial.uniforms.uOpacity.value = sh * 0.92;
    }
  });

  if (count === 0) {
    return null;
  }

  return (
    <group>
      <instancedMesh
        key={count}
        ref={instancedRef}
        args={[starGeo, undefined, count]}
        frustumCulled={false}
        onPointerMove={handlePointerMove}
        onPointerOut={scheduleHoverClear}
        onClick={handleClick}
      >
        <shaderMaterial
          ref={starMatRef}
          vertexShader={memoryStarVertexShader}
          fragmentShader={memoryStarFragmentShader}
          uniforms={starUniforms}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      <group ref={sparkGroupRef} visible={false}>
        <group ref={sparkOrbitRef}>
          {[0, 1, 2, 3].map((idx) => {
            const angle = (idx / 4) * Math.PI * 2;
            return (
              <mesh
                key={idx}
                geometry={sharedSparkBillboardGeo}
                material={sparkMaterial}
                position={[Math.cos(angle) * 0.56, Math.sin(angle) * 0.56, 0.05]}
                raycast={() => null}
              />
            );
          })}
        </group>
      </group>

      <ConstellationRibbons
        memories={memories}
        worldPositionsRef={worldPositionsRef}
        hoveredMemoryId={hoveredMemoryId}
        universeRevealRef={universeRevealRef}
      />
    </group>
  );
}
