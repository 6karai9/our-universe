import * as THREE from 'three';

/**
 * Configures an environment or plate texture for maximum clarity:
 * hardware sRGB decoding, full trilinear mipmaps, and max GPU anisotropic filtering.
 */
export function configureHighQualityTexture(
  texture: THREE.Texture,
  gl: THREE.WebGLRenderer,
): void {
  const maxAnisotropy = Math.max(1, gl.capabilities.getMaxAnisotropy());
  let needsUpdate = false;

  if (texture.colorSpace !== THREE.SRGBColorSpace) {
    texture.colorSpace = THREE.SRGBColorSpace;
    needsUpdate = true;
  }
  if (!texture.generateMipmaps) {
    texture.generateMipmaps = true;
    needsUpdate = true;
  }
  if (texture.minFilter !== THREE.LinearMipmapLinearFilter) {
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    needsUpdate = true;
  }
  if (texture.magFilter !== THREE.LinearFilter) {
    texture.magFilter = THREE.LinearFilter;
    needsUpdate = true;
  }
  if (texture.anisotropy !== maxAnisotropy) {
    texture.anisotropy = maxAnisotropy;
    needsUpdate = true;
  }
  if (texture.wrapS !== THREE.ClampToEdgeWrapping || texture.wrapT !== THREE.ClampToEdgeWrapping) {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    needsUpdate = true;
  }

  if (needsUpdate) {
    texture.needsUpdate = true;
  }
}

let cachedSoftParticleTex: THREE.CanvasTexture | null = null;

/**
 * Returns a shared radial glow sprite texture so THREE.PointsMaterial
 * renders smooth anti-aliased luminous pearls instead of hard square pixels.
 */
export function getSoftParticleTexture(): THREE.CanvasTexture {
  if (cachedSoftParticleTex) {
    return cachedSoftParticleTex;
  }

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 250, 252, 0.86)');
    grad.addColorStop(0.62, 'rgba(255, 235, 244, 0.28)');
    grad.addColorStop(1.0, 'rgba(255, 235, 244, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedSoftParticleTex = tex;
  return tex;
}
