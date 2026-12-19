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
    // Map plane UV into upper sky+horizon region of the 16:9 environment plate
    vec2 uv = (vUv - 0.5) * 0.94 + 0.5;
    uv += uParallax * vec2(0.016, 0.010);
    uv = clamp(uv, 0.002, 0.998);

    vec3 col = texture2D(uTexture, uv).rgb;

    // Gentle living shimmer along the diagonal Milky Way nebula
    float nebShimmer = noise(uv * vec2(8.0, 6.0) + vec2(uTime * 0.05, -uTime * 0.04));
    float violetBand = smoothstep(0.15, 0.65, col.b - col.g * 0.6) * smoothstep(0.45, 0.95, uv.y);
    col += vec3(0.72, 0.55, 0.92) * violetBand * (nebShimmer - 0.35) * 0.14;

    // Breathing golden-rose glow around the horizon sun (x ~ 0.605, y ~ 0.435 in image UV)
    float sunDist = length((uv - vec2(0.606, 0.435)) * vec2(1.25, 2.0));
    float sunPulse = 0.85 + 0.15 * sin(uTime * 1.1);
    col += vec3(1.0, 0.84, 0.72) * exp(-sunDist * 4.5) * 0.14 * sunPulse;

    gl_FragColor = vec4(col, 1.0);
  }
`;
