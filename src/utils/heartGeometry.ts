import * as THREE from 'three';

export const HEART_BOX_SIZE = 1.469;

const CROP_X = 672.5;
const CROP_Y = 237.0;
const CROP_W = 256.0;

/**
 * Evaluates the exact sub-pixel harmonic contour of the reference crystal heart
 * in normalized [0, 1]^2 UV space (u: left->right, v: bottom->top).
 */
export function evalCrystalHeartRimUv(rawTheta: number): { u: number; v: number } {
  const twoPi = Math.PI * 2;
  const wrapped = ((rawTheta % twoPi) + twoPi) % twoPi;
  const t = wrapped <= Math.PI ? wrapped : twoPi - wrapped;
  const sgn = wrapped <= Math.PI ? 1 : -1;

  const fx =
    sgn *
    (0.9761 * Math.sin(t) +
      0.0294 * Math.sin(2 * t) -
      0.0914 * Math.sin(3 * t) -
      0.0249 * Math.sin(4 * t));
  const sHalf = Math.sin(t * 0.5);
  const cHalf = Math.cos(t * 0.5);
  const fy =
    -2.3803 +
    0.9407 * Math.cos(t) +
    0.1851 * Math.cos(2 * t) -
    0.0507 * Math.cos(3 * t) +
    2.1221 * Math.sqrt(sHalf * sHalf + 1e-4) +
    1.6979 * Math.sqrt(cHalf * cHalf + 1e-4);

  const refPx = 800.5 + fx * 100.0;
  const refPy = 356.0 - fy * 100.0;
  return {
    u: (refPx - CROP_X) / CROP_W,
    v: 1.0 - (refPy - CROP_Y) / CROP_W,
  };
}

export function evalCrystalHeartPoint(
  theta: number,
  _phi: number,
  target: THREE.Vector3,
): THREE.Vector3 {
  const { u, v } = evalCrystalHeartRimUv(theta);
  return target.set((u - 0.5) * HEART_BOX_SIZE, (v - 0.5) * HEART_BOX_SIZE, 0.05);
}

/**
 * Builds a perspective-compensated 3D convex sculpted crystal dome mesh matching
 * `crystal-heart.png` 1:1 in UV space, with analytical finite-difference 3D normals
 * and culled exterior empty cells.
 */
export function createSculptedHeartGeometry(): THREE.BufferGeometry {
  const polyCount = 360;
  const polyU = new Float64Array(polyCount);
  const polyV = new Float64Array(polyCount);
  for (let i = 0; i < polyCount; i += 1) {
    const { u, v } = evalCrystalHeartRimUv((i / polyCount) * Math.PI * 2);
    polyU[i] = u;
    polyV[i] = v;
  }

  const evalSdfUv = (pu: number, pv: number): number => {
    let inside = false;
    let minDistSq = 1e18;
    for (let i = 0, j = polyCount - 1; i < polyCount; j = i++) {
      const u1 = polyU[j];
      const v1 = polyV[j];
      const u2 = polyU[i];
      const v2 = polyV[i];
      if (v1 > pv !== v2 > pv && pu < ((u2 - u1) * (pv - v1)) / (v2 - v1 + 1e-12) + u1) {
        inside = !inside;
      }
      const du = u2 - u1;
      const dv = v2 - v1;
      const lenSq = du * du + dv * dv;
      const t = lenSq > 1e-12 ? Math.max(0, Math.min(1, ((pu - u1) * du + (pv - v1) * dv) / lenSq)) : 0;
      const ddu = pu - (u1 + t * du);
      const ddv = pv - (v1 + t * dv);
      const dSq = ddu * ddu + ddv * ddv;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    const dist = Math.sqrt(minDistSq);
    return inside ? -dist : dist;
  };

  const segs = 128;
  const cols = segs + 1;
  const vertCount = cols * cols;
  const sdfGrid = new Float32Array(vertCount);
  const zGrid = new Float32Array(vertCount);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let iv = 0; iv <= segs; iv += 1) {
    const v = iv / segs;
    for (let iu = 0; iu <= segs; iu += 1) {
      const u = iu / segs;
      const idx = iv * cols + iu;
      const sdf = evalSdfUv(u, v);
      sdfGrid[idx] = sdf;
      const z = sdf < 0 ? 0.28 * Math.pow(Math.min(1, -sdf / 0.28), 0.62) : 0;
      zGrid[idx] = z;

      // Exact camera-ray perspective compensation at rest (cam [0, 0.25, 5.8], heart [0, 0.788, 0])
      const persp = (5.8 - z) / 5.8;
      const x0 = (u - 0.5) * HEART_BOX_SIZE;
      const y0 = (v - 0.5) * HEART_BOX_SIZE;
      positions[idx * 3] = x0 * persp;
      positions[idx * 3 + 1] = (0.538 + y0) * persp - 0.538;
      positions[idx * 3 + 2] = z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  const stepWorld = HEART_BOX_SIZE / segs;
  for (let iv = 0; iv <= segs; iv += 1) {
    for (let iu = 0; iu <= segs; iu += 1) {
      const idx = iv * cols + iu;
      const zL = zGrid[iv * cols + Math.max(0, iu - 1)];
      const zR = zGrid[iv * cols + Math.min(segs, iu + 1)];
      const zD = zGrid[Math.max(0, iv - 1) * cols + iu];
      const zU = zGrid[Math.min(segs, iv + 1) * cols + iu];
      const dzdx = (zR - zL) / (2 * stepWorld);
      const dzdy = (zU - zD) / (2 * stepWorld);
      const nx = -dzdx;
      const ny = -dzdy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      normals[idx * 3] = nx * invLen;
      normals[idx * 3 + 1] = ny * invLen;
      normals[idx * 3 + 2] = nz * invLen;
    }
  }

  const indexList: number[] = [];
  for (let iv = 0; iv < segs; iv += 1) {
    for (let iu = 0; iu < segs; iu += 1) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      if (sdfGrid[a] < 0.025 || sdfGrid[b] < 0.025 || sdfGrid[c] < 0.025 || sdfGrid[d] < 0.025) {
        indexList.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indexList);
  geo.computeBoundingSphere();
  return geo;
}

export const sharedHeartGeometry = createSculptedHeartGeometry();
