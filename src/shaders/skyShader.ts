export const skyVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const skyFragmentShader = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uReveal;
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

  // Triangular-PDF Interleaved Gradient Noise (eliminates 8-bit/10-bit Mach banding in smooth sky gradients)
  vec3 ditherIGN(vec2 fragCoord) {
    float n1 = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    float n2 = fract(52.9829189 * fract(dot(fragCoord + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
    return vec3((n1 + n2 - 1.0) / 255.0);
  }

  void main() {
    vec2 uv = (vUv - 0.5) * 0.94 + 0.5;
    uv += uParallax * vec2(0.016, 0.010);
    uv = clamp(uv, 0.002, 0.998);

    // Strip painted static waves below the horizon (uv.y < 0.340) and replace with clean twilight atmosphere
    float horizonLine = 0.340;
    float aboveHorizon = smoothstep(horizonLine - 0.006, horizonLine + 0.004, uv.y);
    vec2 skySampleUv = vec2(uv.x, max(uv.y, horizonLine + 0.004));
    vec3 skyCol = texture2D(uTexture, skySampleUv).rgb;

    float depthBelow = max(0.0, horizonLine - uv.y);
    vec3 abyssalMist = mix(vec3(0.025, 0.042, 0.115), skyCol * 0.78, exp(-depthBelow * 16.0));
    vec3 col = mix(abyssalMist, skyCol, aboveHorizon);

    // Gentle living shimmer along the diagonal Milky Way nebula
    float nebShimmer = noise(uv * vec2(8.0, 6.0) + vec2(uTime * 0.05, -uTime * 0.04));
    float violetBand = smoothstep(0.15, 0.65, col.b - col.g * 0.6) * smoothstep(0.45, 0.95, uv.y);
    col += vec3(0.72, 0.55, 0.92) * violetBand * (nebShimmer - 0.35) * 0.14;

    // Breathing golden-rose glow around the horizon sun (x ~ 0.606, y ~ 0.355..0.435)
    float sunDist = length((uv - vec2(0.606, 0.365)) * vec2(1.25, 2.1));
    float sunPulse = 0.88 + 0.12 * sin(uTime * 0.95);
    col += vec3(1.0, 0.84, 0.72) * exp(-sunDist * 4.6) * 0.14 * sunPulse;

    col = max(col + ditherIGN(gl_FragCoord.xy), vec3(0.0));
    gl_FragColor = vec4(col, clamp(uReveal, 0.0, 1.0));
  }
`;
