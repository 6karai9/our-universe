export const crystalHeartVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);

    vec4 clipPos = projectionMatrix * mvPosition;
    vScreenUv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

export const crystalHeartFrag = /* glsl */ `
  uniform sampler2D uHeartTexture;
  uniform sampler2D uBgTexture;
  uniform float uTime;
  uniform float uHover;
  uniform float uDissolve;
  uniform vec2 uPointer;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec2 vUv;

  void main() {
    vec4 plate = texture2D(uHeartTexture, vUv);
    if (plate.a < 0.004) discard;

    vec3 N = normalize(vNormal);

    // Live 3D dome refraction delta from background sky & waves
    vec2 refrUv = clamp(vScreenUv - N.xy * 0.055, 0.008, 0.992);
    vec2 baseUv = clamp(vScreenUv, 0.008, 0.992);
    vec3 liveRefrDelta = texture2D(uBgTexture, refrUv).rgb - texture2D(uBgTexture, baseUv).rgb;

    float luma = dot(plate.rgb, vec3(0.2126, 0.7152, 0.0722));

    // Preserve 100% of raytraced crystal plate while infusing live 3D refraction & NeutralToneMapping HDR lift
    vec3 col = plate.rgb * 1.06 + liveRefrDelta * 0.42 * smoothstep(0.35, 0.88, N.z);
    col += plate.rgb * smoothstep(0.50, 0.92, luma) * (0.52 + uHover * 0.35);

    // Subtle living specular shimmer gliding smoothly along the existing crystal rim
    float rimMask = smoothstep(0.36, 0.82, luma) * (1.0 - smoothstep(0.58, 0.94, N.z));
    float angle = atan(vUv.y - 0.53, vUv.x - 0.5);
    float liveWave = 0.5 + 0.5 * sin(angle * 2.0 - uTime * 0.85 + uPointer.x * 2.2);
    col += vec3(1.15, 0.82, 0.65) * rimMask * pow(max(liveWave, 0.0001), 4.0) * (0.26 + uHover * 0.18);

    // Center-outward crystal dissolve mask for UniverseScene transition
    float radial = length((vUv - vec2(0.5, 0.53)) * vec2(1.9, 2.0));
    float dissolveMask = 1.0 - smoothstep(radial * 0.38, radial * 0.38 + 0.50, uDissolve * 1.38);

    col += vec3(1.85, 1.12, 0.78) * rimMask * uDissolve * 1.1;
    float alpha = plate.a * dissolveMask;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export const flareVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const haloFrag = /* glsl */ `
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    p.y -= 0.04;
    float r = length(p * vec2(0.92, 1.05));
    float glow = exp(-r * r * 4.2) * 0.52 + exp(-r * 2.6) * 0.28;
    float falloff = smoothstep(1.0, 0.18, r);
    vec3 col = mix(uColorOuter, uColorInner, exp(-r * 2.2));
    float a = glow * falloff * uIntensity;
    gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
  }
`;

export const flareFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float aa = max(fwidth(p.x), 0.025);
    float core = exp(-r * r * 38.0) * 1.85;
    float bloom = exp(-r * 4.4) * 0.55;
    float h = exp(-abs(p.y) / max(0.028, aa)) * exp(-abs(p.x) * 4.5);
    float v = exp(-abs(p.x) / max(0.028, aa)) * exp(-abs(p.y) * 4.5);
    float a = (core + bloom + (h + v) * 0.55) * smoothstep(1.0, 0.60, r) * uIntensity;
    gl_FragColor = vec4(uColor * 1.2 * a, clamp(a, 0.0, 1.0));
  }
`;

export const burstVert = /* glsl */ `
  attribute vec3 aVelocity;
  attribute float aSeed;

  uniform float uProgress;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    vSeed = aSeed;
    float t = clamp(uProgress, 0.0, 1.0);
    float swirl = t * (1.8 + aSeed * 2.6);
    float cs = cos(swirl);
    float sn = sin(swirl);

    vec3 drift = aVelocity * (t * 1.55 + t * t * 0.65);
    vec3 pos = position + drift;
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz * (1.0 + t * 0.45);
    pos.y += t * 1.35 + sin(t * 6.28318 + aSeed * 12.0) * 0.14;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float lifeFade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.45, 1.0, t));
    vAlpha = lifeFade;

    float baseSize = mix(10.0, 18.0, fract(aSeed * 7.31));
    gl_PointSize = baseSize * (1.0 - t * 0.45) * uPixelRatio * (5.2 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const burstFrag = /* glsl */ `
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float halo = exp(-d * 6.5) * 0.65;
    float mask = smoothstep(0.5, 0.34, d);

    vec3 champagne = vec3(1.55, 1.15, 0.92);
    vec3 rose = vec3(1.35, 0.86, 1.12);
    vec3 col = mix(champagne, rose, fract(vSeed * 3.7));
    float intensity = (core * 1.6 + halo) * mask * vAlpha;
    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
  }
`;
