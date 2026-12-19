export const skyVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const skyFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uParallax;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

  // Lightweight 2D value noise for smooth nebula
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    uv += uParallax * 0.025;

    // Color palette
    vec3 midnightBlue = vec3(0.039, 0.067, 0.165);  // deeper midnight top
    vec3 deepNavy = vec3(0.090, 0.149, 0.302);      // #17264D
    vec3 violet = vec3(0.463, 0.392, 0.624);        // #76649F
    vec3 lavender = vec3(0.725, 0.631, 0.835);      // #B9A1D5
    vec3 softPink = vec3(0.945, 0.714, 0.816);      // #F1B6D0
    vec3 champagne = vec3(1.000, 0.839, 0.710);     // #FFD6B5
    vec3 pearl = vec3(1.000, 0.961, 0.973);         // #FFF5F8

    // Vertical twilight gradient
    float h = clamp(uv.y, 0.0, 1.0);
    vec3 col = mix(softPink * 0.88, violet * 0.82, smoothstep(0.08, 0.38, h));
    col = mix(col, deepNavy, smoothstep(0.32, 0.68, h));
    col = mix(col, midnightBlue, smoothstep(0.62, 0.98, h));

    // Diagonal Milky Way nebula band (top-left to horizon-center)
    vec2 nebCoord = vec2(uv.x - 0.32 + (uv.y - 0.5) * 0.55, uv.y);
    float bandMask = exp(-pow(nebCoord.x * 3.4, 2.0)) * smoothstep(0.1, 0.95, uv.y);
    float nebNoise = fbm(uv * vec2(4.2, 3.2) + vec2(uTime * 0.008, -uTime * 0.005));
    float nebCore = fbm(uv * vec2(9.0, 7.0) - vec2(uTime * 0.012, 0.0));

    float nebula = bandMask * smoothstep(0.28, 0.78, nebNoise);
    col += mix(violet, lavender, nebCore) * nebula * 0.55;
    col += softPink * bandMask * smoothstep(0.55, 0.88, nebCore) * 0.28;

    // Warm sunset / starlight sun glow right above the ocean horizon (slightly right of center like ref)
    vec2 sunCenter = vec2(0.56, 0.14);
    vec2 sunDelta = (uv - sunCenter) * vec2(1.45, 2.2);
    float sunDist = length(sunDelta);
    float sunHalo = exp(-sunDist * 3.4);
    float sunCore = exp(-sunDist * 13.0);

    col += mix(softPink, champagne, 0.75) * sunHalo * 0.62;
    col += pearl * sunCore * 0.9;

    gl_FragColor = vec4(col, 1.0);
  }
`;
