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

export const crystalHeartBackFrag = /* glsl */ `
  uniform sampler2D uBgTexture;
  uniform float uTime;
  uniform float uHover;
  uniform float uDissolve;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vScreenUv;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(-vNormal);
    vec3 V = normalize(vViewPosition);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // Secondary internal facet dispersion sampling live background FBO
    vec2 refractOffset = N.xy * (0.048 + (1.0 - ndotv) * 0.032);
    vec2 uvR = clamp(vScreenUv + refractOffset * 1.15, 0.008, 0.992);
    vec2 uvG = clamp(vScreenUv + refractOffset * 1.00, 0.008, 0.992);
    vec2 uvB = clamp(vScreenUv + refractOffset * 0.85, 0.008, 0.992);

    vec3 backRefract = vec3(
      texture2D(uBgTexture, uvR).r,
      texture2D(uBgTexture, uvG).g,
      texture2D(uBgTexture, uvB).b
    );

    vec3 deepRuby = vec3(0.32, 0.055, 0.16);
    vec3 amethyst = vec3(0.11, 0.032, 0.16);
    vec3 champagne = vec3(1.0, 0.66, 0.42);

    float pulse = 0.92 + 0.08 * sin(uTime * 2.1);
    float coreMask = exp(-length(vLocalPos.xy * vec2(1.05, 1.15)) * 1.65);

    vec3 color = backRefract * mix(amethyst, deepRuby, 0.6) * 1.15;
    color += champagne * coreMask * (0.28 + uHover * 0.28) * pulse;
    color += deepRuby * pow(1.0 - ndotv, 2.2) * 0.45;
    color += champagne * uDissolve * 0.95;

    float alpha = clamp(0.68 + (1.0 - ndotv) * 0.24, 0.0, 0.92) * (1.0 - smoothstep(0.38, 0.95, uDissolve));
    gl_FragColor = vec4(color, alpha);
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

    // Schlick + jewel rim Fresnel in true Linear-sRGB space
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.045 + 0.955 * pow(1.0 - ndotv, 3.2);
    float rimCrisp = pow(1.0 - ndotv, 5.2);

    // Dual-depth chromatic crystal refraction sampling live background plate
    vec2 refractOffset = N.xy * (0.068 + (1.0 - ndotv) * 0.028);
    vec2 uvR = clamp(vScreenUv - refractOffset * 1.14, 0.008, 0.992);
    vec2 uvG = clamp(vScreenUv - refractOffset * 1.00, 0.008, 0.992);
    vec2 uvB = clamp(vScreenUv - refractOffset * 0.86, 0.008, 0.992);

    vec3 bgRefract = vec3(
      texture2D(uBgTexture, uvR).r,
      texture2D(uBgTexture, uvG).g,
      texture2D(uBgTexture, uvB).b
    );

    // True Linear-sRGB rose-quartz & champagne crystal palette
    vec3 rubyAbsorption = vec3(0.18, 0.62, 0.44);
    float opticalDepth = 0.42 + 0.85 * ndotv;
    vec3 transmitted = bgRefract * exp(-rubyAbsorption * opticalDepth) * 1.24;

    vec3 roseQuartzLinear = vec3(0.76, 0.28, 0.46);
    vec3 deepAmethystLinear = vec3(0.14, 0.045, 0.18);
    vec3 champagneLinear = vec3(1.0, 0.64, 0.38);
    vec3 pearlLinear = vec3(1.0, 0.91, 0.95);

    float coreGlow = exp(-length(vLocalPos.xy * vec2(0.95, 1.08)) * 1.45);
    float heartCaustic = pow(max(ndotv, 0.0), 2.4) * exp(-length(vLocalPos.xy - vec2(0.0, 0.08)) * 1.8);

    vec3 body = mix(
      transmitted + deepAmethystLinear * 0.26,
      roseQuartzLinear * 0.54 + champagneLinear * 0.18,
      coreGlow * 0.52
    );
    body += champagneLinear * heartCaustic * (0.34 + uHover * 0.36);

    // Polished GGX studio specular highlights (HDR peaks > 1.0 for selective Bloom)
    vec3 L1 = normalize(vec3(-0.62, 0.76, 0.88));
    vec3 H1 = normalize(L1 + V);
    float specKey = distributionGGX(N, H1, 0.095) * max(dot(N, L1), 0.0) * 0.32;
    float specKeyCoat = distributionGGX(N, H1, 0.24) * max(dot(N, L1), 0.0) * 0.18;

    vec3 L2 = normalize(vec3(0.74, -0.44, 0.78));
    vec3 H2 = normalize(L2 + V);
    float specFill = distributionGGX(N, H2, 0.125) * max(dot(N, L2), 0.0) * 0.25;

    vec3 L3 = normalize(vec3(0.05, 0.92, -0.45));
    vec3 H3 = normalize(L3 + V);
    float specTopRim = distributionGGX(N, H3, 0.18) * max(dot(N, L3) + 0.35, 0.0) * 0.16;

    vec3 color = body;
    color += mix(roseQuartzLinear, pearlLinear, 0.62) * fresnel * (0.78 + uHover * 0.44);
    color += pearlLinear * rimCrisp * (1.35 + uHover * 0.65);
    color += pearlLinear * min(specKey + specKeyCoat, 2.6);
    color += champagneLinear * min(specFill + specTopRim, 2.0);
    color += champagneLinear * (uHover * 0.22 + uDissolve * 1.45);

    float alpha = clamp(0.84 + fresnel * 0.16, 0.0, 1.0) * (1.0 - smoothstep(0.45, 1.0, uDissolve));
    gl_FragColor = vec4(color, alpha);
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
