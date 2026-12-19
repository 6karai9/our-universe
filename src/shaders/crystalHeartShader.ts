export const crystalHeartVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);

    vec4 clipPos = projectionMatrix * mvPosition;
    vScreenUv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

export const crystalHeartFrag = /* glsl */ `
  uniform sampler2D uBgTexture;
  uniform float uTime;
  uniform float uHover;
  uniform float uDissolve;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec3 vLocalPos;

  // Screen-space normal variance Specular AA for polished curved crystal
  float filterRoughness(vec3 N, float roughness) {
    vec3 dNdx = dFdx(N);
    vec3 dNdy = dFdy(N);
    float variance = dot(dNdx, dNdx) + dot(dNdy, dNdy);
    float kernelRoughness2 = min(2.0 * variance, 0.14);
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
    vec3 V = normalize(vViewPosition);
    vec3 opticalN = normalize(N + vec3(vLocalPos.x * 0.30, (vLocalPos.y - 0.10) * 0.26, 0.0));

    // Schlick + jewel rim Fresnel in true Linear-sRGB space
    float ndotv = clamp(dot(opticalN, V), 0.0, 1.0);
    float fresnel = 0.045 + 0.955 * pow(1.0 - ndotv, 3.2);
    float rimCrisp = pow(1.0 - ndotv, 5.2);

    // Dual-layer chromatic crystal refraction + subtle internal back-facet reflection
    vec2 refractOffset = opticalN.xy * (0.082 + (1.0 - ndotv) * 0.042);
    vec2 uvR = clamp(vScreenUv - refractOffset * 1.15, 0.008, 0.992);
    vec2 uvG = clamp(vScreenUv - refractOffset * 1.00, 0.008, 0.992);
    vec2 uvB = clamp(vScreenUv - refractOffset * 0.85, 0.008, 0.992);

    vec3 bgRefract = vec3(
      texture2D(uBgTexture, uvR).r,
      texture2D(uBgTexture, uvG).g,
      texture2D(uBgTexture, uvB).b
    );

    vec2 uvBack = clamp(vScreenUv + opticalN.xy * 0.045, 0.008, 0.992);
    vec3 backBounce = texture2D(uBgTexture, uvBack).rgb;

    // Optically clear rose-quartz glass (waves & orbit ring refract cleanly through center)
    vec3 transmitted = bgRefract * vec3(1.06, 0.78, 0.90) + backBounce * vec3(0.22, 0.06, 0.14);

    vec3 roseQuartzLinear = vec3(0.76, 0.28, 0.46);
    vec3 champagneLinear = vec3(1.0, 0.64, 0.38);
    vec3 pearlLinear = vec3(1.0, 0.91, 0.95);

    float heartCaustic = pow(max(ndotv, 0.0), 2.4) * exp(-length(vLocalPos.xy - vec2(0.0, 0.08)) * 1.8);
    vec3 body = transmitted + champagneLinear * heartCaustic * (0.18 + uHover * 0.28);

    // Polished GGX studio specular highlights sweeping across the curved heart lobes
    vec3 L1 = normalize(vec3(-0.42, 0.52, 0.92));
    vec3 H1 = normalize(L1 + V);
    float specKey = distributionGGX(opticalN, H1, 0.11) * max(dot(opticalN, L1), 0.0) * 0.36;
    float specKeyCoat = distributionGGX(opticalN, H1, 0.26) * max(dot(opticalN, L1), 0.0) * 0.20;

    vec3 L2 = normalize(vec3(0.55, -0.38, 0.86));
    vec3 H2 = normalize(L2 + V);
    float specFill = distributionGGX(opticalN, H2, 0.14) * max(dot(opticalN, L2), 0.0) * 0.28;

    vec3 L3 = normalize(vec3(0.05, 0.92, -0.45));
    vec3 H3 = normalize(L3 + V);
    float specTopRim = distributionGGX(opticalN, H3, 0.18) * max(dot(opticalN, L3) + 0.35, 0.0) * 0.16;

    // Radial-to-rim crystal melt mask (dissolves cleanly from center outward without flat fill)
    float radial = length(vLocalPos.xy * vec2(0.85, 0.95));
    float dissolveMask = 1.0 - smoothstep(radial * 0.38, radial * 0.38 + 0.50, uDissolve * 1.38);

    vec3 color = body;
    color += mix(roseQuartzLinear, pearlLinear, 0.65) * fresnel * (0.82 + uHover * 0.44);
    color += pearlLinear * rimCrisp * (1.55 + uHover * 0.65);
    color += pearlLinear * min(specKey + specKeyCoat, 2.8);
    color += champagneLinear * min(specFill + specTopRim, 2.0);
    color += champagneLinear * (fresnel * 0.65 + rimCrisp) * uDissolve * 1.35;

    float alpha = dissolveMask;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export const flareVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
    float core = exp(-r * r * 30.0);
    float h = exp(-abs(p.y) / max(0.036, aa)) * exp(-abs(p.x) * 3.2);
    float v = exp(-abs(p.x) / max(0.036, aa)) * exp(-abs(p.y) * 3.2);
    float a = (core * 1.45 + (h + v) * 0.85) * smoothstep(1.0, 0.68, r) * uIntensity;
    gl_FragColor = vec4(uColor * a, clamp(a, 0.0, 1.0));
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
