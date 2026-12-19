export const liquidWavesVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Only displace the liquid wave region (lower 65% of composition)
    float waveZone = smoothstep(0.66, 0.05, uv.y);
    float swell1 = sin(pos.x * 0.55 + uTime * 0.75) * cos(pos.y * 0.65 - uTime * 0.45);
    float swell2 = sin(pos.x * 1.15 - uTime * 0.9 + pos.y * 0.8);
    pos.z += (swell1 * 0.24 + swell2 * 0.10) * waveZone;
    pos.y += (swell1 * 0.06) * waveZone;

    // Subtle pointer ripple
    vec2 pDelta = uv - (uPointer * 0.35 + 0.5);
    float pDist = length(pDelta);
    pos.z += sin(pDist * 18.0 - uTime * 3.0) * exp(-pDist * 5.0) * 0.14 * waveZone;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const liquidWavesFragmentShader = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec2 uPointer;
  uniform vec2 uParallax;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Parallax shift subtly moves the plate without exposing edges
    vec2 uv = vUv;
    uv = (uv - 0.5) * 0.94 + 0.5;
    uv += uParallax * vec2(0.018, 0.010);

    // Dual-layer liquid glass flow animation strongest across foreground waves
    float waveMask = smoothstep(0.62, 0.04, vUv.y);
    float flowA = noise(vUv * vec2(5.5, 4.0) + vec2(uTime * 0.18, -uTime * 0.12));
    float flowB = noise(vUv * vec2(11.0, 8.5) - vec2(uTime * 0.24, uTime * 0.15));
    vec2 flowOffset = vec2(
      sin(vUv.y * 16.0 + uTime * 1.15 + flowA * 3.5) * 0.0055,
      cos(vUv.x * 12.0 - uTime * 0.95 + flowB * 3.2) * 0.0042
    ) * waveMask;

    // Gentle sky mist drift in upper region
    float skyMask = smoothstep(0.45, 0.95, vUv.y);
    flowOffset += vec2(sin(uTime * 0.22 + vUv.y * 3.0) * 0.0018, 0.0) * skyMask;

    // Pointer ripple UV warp
    vec2 pointerUv = uPointer * 0.35 + 0.5;
    vec2 toPointer = vUv - pointerUv;
    float pDist = length(toPointer);
    vec2 rippleOffset = normalize(toPointer + 0.0001) * sin(pDist * 26.0 - uTime * 3.6) * exp(-pDist * 6.5) * 0.004 * waveMask;

    vec2 sampleUv = clamp(uv + flowOffset + rippleOffset, 0.002, 0.998);
    vec3 col = texture2D(uTexture, sampleUv).rgb;

    // Dynamic golden-pink shimmer along wave crests & horizon light path
    float shimmer = pow(noise(vUv * vec2(14.0, 22.0) + vec2(uTime * 0.35, -uTime * 0.22)), 6.0);
    float centerBeam = exp(-abs(vUv.x - 0.51) * 5.0) * waveMask;
    col += vec3(1.0, 0.85, 0.74) * shimmer * centerBeam * 0.42;

    // Subtle pulsing warmth behind central heart area
    float heartGlow = exp(-length((vUv - vec2(0.5, 0.56)) * vec2(1.4, 2.0)) * 3.2);
    col += vec3(1.0, 0.82, 0.76) * heartGlow * (0.06 + 0.03 * sin(uTime * 1.4));

    gl_FragColor = vec4(col, uOpacity);
  }
`;
