export const liquidWavesVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  // Smooth 2D simplex-style wave combination
  float wave(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return sin(dot(p, dir) * freq + uTime * speed) * amp;
  }

  float calcHeight(vec2 p) {
    float h = 0.0;
    h += wave(p, normalize(vec2(1.0, 0.35)), 0.65, 0.55, 0.48);
    h += wave(p, normalize(vec2(-0.7, 0.8)), 0.95, 0.42, 0.34);
    h += wave(p, normalize(vec2(0.3, -1.0)), 1.45, 0.72, 0.20);
    h += wave(p, normalize(vec2(-0.9, -0.4)), 2.25, 0.85, 0.11);
    // Gentle pointer swell
    float dist = length(p - uPointer * vec2(6.0, 3.0));
    h += sin(dist * 1.4 - uTime * 1.8) * exp(-dist * 0.22) * 0.16;
    return h;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    float h = calcHeight(pos.xz);
    pos.y += h;
    vWaveHeight = h;

    // Finite difference normal
    float eps = 0.08;
    float hx = calcHeight(pos.xz + vec2(eps, 0.0));
    float hz = calcHeight(pos.xz + vec2(0.0, eps));
    vec3 norm = normalize(vec3(h - hx, eps, h - hz));
    vNormal = normalize(normalMatrix * norm);

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const liquidWavesFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uCameraPos;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(uCameraPos - vWorldPos);

    // Fresnel for liquid glass / pearl reflections
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

    // Romantic palette
    vec3 deepBlue = vec3(0.063, 0.102, 0.220);      // #101A38
    vec3 deepNavy = vec3(0.090, 0.149, 0.302);      // #17264D
    vec3 lavender = vec3(0.725, 0.631, 0.835);      // #B9A1D5
    vec3 softPink = vec3(0.945, 0.714, 0.816);      // #F1B6D0
    vec3 champagne = vec3(1.000, 0.839, 0.710);     // #FFD6B5
    vec3 pearlWhite = vec3(1.000, 0.961, 0.973);    // #FFF5F8

    // Horizon light direction (centered behind heart)
    vec3 lightDir = normalize(vec3(0.0, 0.26, -1.0));
    vec3 H = normalize(lightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    float broadGlow = pow(max(dot(N, H), 0.0), 8.0);

    // Subsurface scattering feel on wave crests
    float crest = smoothstep(-0.25, 0.7, vWaveHeight);
    vec3 baseColor = mix(deepBlue, deepNavy, smoothstep(0.0, 1.0, vUv.y));
    baseColor = mix(baseColor, lavender * 0.82, crest * 0.42);
    baseColor = mix(baseColor, softPink * 0.9, fresnel * 0.55);

    // Horizon warm sun / glow path
    float centerBeam = exp(-abs(vWorldPos.x) * 0.24) * smoothstep(-4.0, 10.0, -vWorldPos.z);
    vec3 color = baseColor;
    color += mix(softPink, champagne, 0.6) * broadGlow * 0.55;
    color += champagne * centerBeam * 0.42;
    color += pearlWhite * spec * 1.15;
    color += mix(lavender, pearlWhite, 0.5) * fresnel * 0.52;

    // Distance fade into horizon glow
    float distFade = smoothstep(26.0, 4.0, length(vWorldPos.xz));
    vec3 horizonColor = mix(vec3(0.18, 0.22, 0.42), champagne * 0.88, centerBeam * 0.75 + 0.15);
    color = mix(horizonColor, color, distFade);

    gl_FragColor = vec4(color, uOpacity);
  }
`;
