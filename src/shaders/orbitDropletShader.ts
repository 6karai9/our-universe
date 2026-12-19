export const orbitTubeVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const orbitTubeFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float coreProfile = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 1.35);

    // Subtle traveling crystalline shimmer along the fine golden light-filament
    float crystalSpark = pow(
      max(0.5 + 0.5 * sin(vUv.x * 64.0 - uTime * 1.8) * cos(vUv.x * 38.0 + uTime * 1.2), 0.0001),
      5.0
    );

    float du = fract(vUv.x - 0.67 + 0.5) - 0.5;
    float arcFade = 1.0 - 0.72 * exp(-(du * du) / 0.016);
    float alpha = coreProfile * arcFade * uOpacity;
    gl_FragColor = vec4(uColor * (1.05 + 0.95 * coreProfile + 0.38 * crystalSpark) * arcFade, alpha);
  }
`;

export const starSparkVert = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const starSparkFrag = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float aa = max(fwidth(p.x), 0.03);
    float core = exp(-r * r * 36.0) * 2.6;
    float rays = (
      exp(-abs(p.y) / max(0.032, aa)) * exp(-abs(p.x) * 4.2) +
      exp(-abs(p.x) / max(0.032, aa)) * exp(-abs(p.y) * 4.2)
    ) * 0.95;
    float glow = exp(-r * 4.6) * 0.72;
    float a = (core + rays + glow) * smoothstep(1.0, 0.65, r) * uOpacity;
    gl_FragColor = vec4(uColor * 1.55 * a, clamp(a, 0.0, 1.0));
  }
`;

export const dropletVert = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vScreenUv;

  void main() {
    float wobble = 1.0 + 0.04 * sin(position.y * 4.2 + uTime * 2.0 + uPhase)
                        * cos(position.x * 3.6 - uTime * 1.6 + uPhase);
    vec3 deformed = position * vec3(wobble, 1.0 / sqrt(wobble), wobble);

    vec4 mvPos = modelViewMatrix * vec4(deformed, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    vec4 clipPos = projectionMatrix * mvPos;
    vScreenUv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

export const dropletFrag = /* glsl */ `
  uniform sampler2D uBgTexture;
  uniform float uOpacity;
  uniform float uSoftness;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vScreenUv;

  float filterRoughness(vec3 N, float roughness) {
    vec3 dNdx = dFdx(N);
    vec3 dNdy = dFdy(N);
    float variance = dot(dNdx, dNdx) + dot(dNdy, dNdy);
    float kernelRoughness2 = min(2.0 * variance, 0.16);
    return sqrt(clamp(roughness * roughness + kernelRoughness2, 0.0004, 1.0));
  }

  float distributionGGX(vec3 N, vec3 H, float roughness) {
    float r = filterRoughness(N, roughness);
    float a = r * r;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    return a2 / max(3.14159265 * denom * denom, 0.0001);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 3.4);

    // Inverted spherical water-lens refraction with twilight depth inside
    vec2 uv = clamp(vScreenUv + N.xy * 0.055, 0.008, 0.992);
    vec3 refracted = texture2D(uBgTexture, uv).rgb * mix(vec3(0.72, 0.70, 0.86), vec3(1.02, 0.90, 0.96), fresnel);

    vec3 L1 = normalize(vec3(-0.55, 0.68, 0.85));
    vec3 H1 = normalize(L1 + V);
    float spec1 = distributionGGX(N, H1, 0.085) * max(dot(N, L1), 0.0) * 0.42;

    vec3 L2 = normalize(vec3(0.62, -0.58, 0.52));
    vec3 H2 = normalize(L2 + V);
    float spec2 = distributionGGX(N, H2, 0.16) * max(dot(N, L2), 0.0) * 0.24;

    vec3 rimTint = vec3(1.05, 0.86, 0.90);
    vec3 col = mix(refracted, rimTint, fresnel * 0.56)
             + vec3(1.25, 1.12, 1.16) * min(spec1, 2.4)
             + vec3(1.12, 0.82, 0.72) * min(spec2, 1.4);

    float edgeFeather = mix(1.0, smoothstep(0.0, 0.45, ndotv), uSoftness);
    gl_FragColor = vec4(col, uOpacity * (0.86 + fresnel * 0.14) * edgeFeather);
  }
`;
