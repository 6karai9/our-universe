export const oceanVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform vec2 uParallax;
  uniform float uHorizonY;
  uniform float uSkyWidth;
  uniform float uSkyHeight;
  uniform float uCamZ;
  uniform float uAspect;
  uniform float uTanHalfFov;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;
  varying float vCompression;
  varying float vCrestFactor;

  // Anisotropic coastal Gerstner swell with deep-water dispersion w = sqrt(g * k)
  void addGerstnerWave(
    vec2 p,
    vec2 dir,
    float wavelength,
    float amplitude,
    float steepness,
    float phaseOffset,
    float time,
    float atten,
    inout vec3 disp,
    inout vec3 dPdx,
    inout vec3 dPdz
  ) {
    vec2 d = normalize(dir);
    float k = 6.2831853 / wavelength;
    float w = sqrt(9.81 * k) * 0.68;
    float a = amplitude * atten;
    float s = steepness * a;

    // Coastal swells have broader horizontal crest coherence than depth wavelength
    vec2 scaledD = d * vec2(0.52, 1.0);
    float theta = k * dot(scaledD, p) - w * time + phaseOffset;
    float c = cos(theta);
    float sn = sin(theta);

    disp.x -= d.x * s * sn * 0.55;
    disp.y += a * c;
    disp.z -= d.y * s * sn;

    float kx = k * scaledD.x;
    float kz = k * scaledD.y;

    dPdx.x -= d.x * 0.55 * kx * s * c;
    dPdx.y -= kx * a * sn;
    dPdx.z -= d.y * kx * s * c;

    dPdz.x -= d.x * 0.55 * kz * s * c;
    dPdz.y -= kz * a * sn;
    dPdz.z -= d.y * kz * s * c;
  }

  void main() {
    vUv = uv;

    // Perspective-concentrated depth distribution from foreground (z = +2.0) to SkyDome horizon (z = -26.0)
    float depthCurve = pow(uv.y, 1.62);
    float zNear = 2.0;
    float zFar = -26.0;
    float baseZ = mix(zNear, zFar, depthCurve);

    float distFromCam = max(1.0, uCamZ - baseZ);
    float frustumHalfW = distFromCam * uTanHalfFov * uAspect * 1.48;
    float halfW = max(frustumHalfW, uSkyWidth * 0.58);
    float baseX = (uv.x - 0.5) * 2.0 * halfW;

    float parallaxHorizonShift = -uParallax.y * 0.01064 * uSkyHeight;
    float baseY = uHorizonY + parallaxHorizonShift;

    // Natural perspective amplitude decay toward distant horizon so horizon line stays razor-level
    float distScale = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.45);
    float horizonPin = smoothstep(1.0, 0.88, uv.y);
    float nearGuard = smoothstep(0.0, 0.07, uv.y);
    float waveMask = distScale * horizonPin * (0.5 + 0.5 * nearGuard);

    vec2 p = vec2(baseX, baseZ);
    vec3 disp = vec3(0.0);
    vec3 dPdx = vec3(1.0, 0.0, 0.0);
    vec3 dPdz = vec3(0.0, 0.0, 1.0);

    // 8-train coastal Gerstner swell spectrum rolling shoreward (+Z)
    addGerstnerWave(p, vec2( 0.14, 0.99), 9.60, 0.230, 0.62, 0.40, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2(-0.22, 0.97), 6.50, 0.165, 0.58, 1.85, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2( 0.31, 0.95), 4.40, 0.115, 0.54, 3.10, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2(-0.12, 0.99), 3.10, 0.082, 0.50, 4.70, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2( 0.42, 0.91), 2.15, 0.052, 0.46, 2.25, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2(-0.36, 0.93), 1.48, 0.036, 0.44, 5.40, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2( 0.19, 0.98), 0.98, 0.022, 0.40, 0.95, uTime, waveMask, disp, dPdx, dPdz);
    addGerstnerWave(p, vec2(-0.28, 0.96), 0.68, 0.014, 0.36, 3.90, uTime, waveMask, disp, dPdx, dPdz);

    // Subtle 3D interactive ripple beneath pointer
    vec2 ptrCenter = vec2(uPointer.x * 9.0, mix(-6.5, -15.5, clamp(uPointer.y * 0.5 + 0.5, 0.0, 1.0)));
    vec2 toPtr = p - ptrCenter;
    float ptrDist = length(toPtr);
    float ptrEnv = exp(-ptrDist * 0.36) * waveMask;
    float ptrPhase = ptrDist * 4.2 - uTime * 4.6;
    disp.y += sin(ptrPhase) * 0.042 * ptrEnv;
    vec2 ptrDir = toPtr / (ptrDist + 0.001);
    float dPtr = (cos(ptrPhase) * 4.2 - sin(ptrPhase) * 0.36) * 0.042 * ptrEnv;
    dPdx.y += ptrDir.x * dPtr;
    dPdz.y += ptrDir.y * dPtr;

    vec3 localPos = vec3(baseX + disp.x, baseY + disp.y, baseZ + disp.z);
    vec3 localNormal = normalize(cross(dPdz, dPdx));

    float jacobian = dPdx.x * dPdz.z - dPdx.z * dPdz.x;
    vCompression = clamp(1.0 - jacobian, 0.0, 1.0);
    vElevation = disp.y;
    vCrestFactor = smoothstep(0.04, 0.32, disp.y) * horizonPin;

    vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform sampler2D uSkyTexture;
  uniform float uTime;
  uniform vec2 uParallax;
  uniform float uSkyWidth;
  uniform float uSkyHeight;
  uniform float uHorizonY;
  uniform float uReveal;
  uniform vec4 uStarPositions[12];
  uniform vec3 uStarColors[12];

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;
  varying float vCompression;
  varying float vCrestFactor;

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

  // Seascape ridged trochoidal wavelet octave (produces authentic choppy water facets)
  float seaOctave(vec2 uv, float choppy) {
    uv += noise(uv);
    vec2 wv = 1.0 - abs(sin(uv));
    vec2 swv = abs(cos(uv));
    wv = mix(wv, swv, wv);
    return pow(1.0 - pow(wv.x * wv.y, 0.65), choppy);
  }

  // Multi-scale wind-driven capillary & chop heightfield for crisp wet liquid reflections
  float detailWaveHeight(vec2 xz, float t, float camDist) {
    float freq = 0.52;
    float amp = 0.22;
    float choppy = 3.2;
    vec2 p = xz * vec2(0.72, 1.28);
    mat2 octaveM = mat2(1.6, 1.2, -1.2, 1.6);
    float h = 0.0;

    for (int i = 0; i < 5; i++) {
      if (camDist > 20.0 && i >= 3) break;
      float d = seaOctave((p + vec2(0.12, -0.78) * t) * freq, choppy);
      d += seaOctave((p - vec2(0.18, 0.62) * t) * freq, choppy);
      h += d * amp;
      p = octaveM * p;
      freq *= 1.88;
      amp *= 0.24;
      choppy = mix(choppy, 1.15, 0.25);
    }
    return h;
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.07 + vec2(13.7, 7.3);
      a *= 0.5;
    }
    return v;
  }

  // Screen-space normal variance Specular Anti-Aliasing (Kaplanyan / Toksvig)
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

  vec3 ditherIGN(vec2 fragCoord) {
    float n1 = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    float n2 = fract(52.9829189 * fract(dot(fragCoord + vec2(19.0, 47.0), vec2(0.06711056, 0.00583715))));
    return vec3((n1 + n2 - 1.0) / 255.0);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float camDist = length(cameraPosition - vWorldPos);

    // Finite-difference gradient of multi-octave Seascape wavelets, scaled smoothly with distance
    float eps = clamp(0.035 + camDist * 0.004, 0.035, 0.22);
    float hC = detailWaveHeight(vWorldPos.xz, uTime, camDist);
    vec2 detailGrad = vec2(0.0);
    if (vUv.y <= 0.96) {
      float hX = detailWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime, camDist);
      float hZ = detailWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime, camDist);
      detailGrad = vec2(hX - hC, hZ - hC) / eps;
    }

    float detailStrength = mix(0.46, 0.14, smoothstep(8.0, 34.0, camDist)) * smoothstep(1.0, 0.90, vUv.y);
    vec3 N = normalize(vWorldNormal + vec3(-detailGrad.x, 0.0, -detailGrad.y) * detailStrength);

    if (dot(N, V) < 0.025) {
      N = normalize(N + V * (0.035 - dot(N, V)));
    }

    // Roughness-aware Fresnel for wind-rippled sea surface (realistic sheen across both slopes and grazing angles)
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.035 + 0.94 * pow(1.0 - NdotV, 3.8);

    // True 3D reflection ray mapped strictly into the upper SKY region (uv.y >= 0.344) of SkyDome
    vec3 R = reflect(-V, N);
    float reflElev = clamp(max(R.y, 0.002), 0.0, 1.0);
    float skyU = 0.5 + (vWorldPos.x / max(uSkyWidth, 1.0)) * 0.94 + R.x * 0.24 + uParallax.x * 0.016;
    float skyV = 0.344 + pow(reflElev, 0.68) * 0.56;
    vec2 reflUv = clamp(vec2(skyU, skyV), vec2(0.004, 0.344), vec2(0.996, 0.985));
    vec3 skyReflection = texture2D(uSkyTexture, reflUv).rgb;

    // Linear-sRGB deep twilight water body (deep midnight sapphire in troughs -> rich marine teal-indigo)
    vec3 abyssColor = vec3(0.0028, 0.0065, 0.024);
    vec3 shallowSlopeColor = vec3(0.0085, 0.022, 0.056);
    float heightMix = smoothstep(-0.22, 0.28, vElevation + (hC - 0.15) * 0.25);
    vec3 waterBody = mix(abyssColor, shallowSlopeColor, heightMix);

    // Exact 3D sun position locked to SkyDome's horizon sun (image uv = 0.606, 0.354)
    float sunWorldX = ((0.606 - 0.5) / 0.94) * uSkyWidth;
    float sunWorldY = uHorizonY + 0.014 * uSkyHeight;
    vec3 sunWorldPos = vec3(sunWorldX, sunWorldY + 0.95, -26.0);
    vec3 L = normalize(sunWorldPos - vWorldPos);
    vec3 H = normalize(L + V);

    // Linear-sRGB Subsurface Scattering (SSS) through backlit translucent wave crests
    float sunAlign = pow(clamp(dot(normalize(vec2(V.x, V.z)), normalize(vec2(-L.x, -L.z))), 0.0, 1.0), 2.8);
    float backLit = pow(clamp(dot(V, normalize(-L + N * 0.55)), 0.0, 1.0), 2.4);
    float crestThickness = vCrestFactor * (0.45 + 0.55 * vCompression) * (1.0 - NdotV * 0.55);
    vec3 sssCool = vec3(0.012, 0.068, 0.115);
    vec3 sssWarm = vec3(0.68, 0.16, 0.19);
    vec3 sssGlow = mix(sssCool, sssWarm, clamp(sunAlign * 0.85 + 0.2, 0.0, 1.0));
    waterBody += sssGlow * crestThickness * (0.45 + 0.85 * backLit);

    // Combine deep translucent water body + physical sky reflection
    vec3 color = mix(waterBody, skyReflection * 1.05, clamp(fresnel, 0.0, 0.95));

    // Dual-lobe GGX glittering sunset trail & rose-gold sheen across shimmering wavelets
    float NdotL = max(dot(N, L), 0.0);
    float specCrisp = distributionGGX(N, H, 0.048) * fresnel * NdotL * 0.42;
    float specMedium = distributionGGX(N, H, 0.145) * fresnel * max(dot(N, L) + 0.12, 0.0) * 0.22;
    float specBroad = distributionGGX(N, H, 0.32) * fresnel * max(dot(N, L) + 0.25, 0.0) * 0.09;
    color += vec3(1.0, 0.82, 0.60) * min(specCrisp, 3.2);
    color += vec3(0.95, 0.38, 0.32) * min(specMedium, 1.1);
    color += vec3(0.65, 0.22, 0.34) * min(specBroad, 0.45);

    // Interactive memory star shimmering reflection columns across ocean wavelets
    for (int i = 0; i < 12; i++) {
      vec4 starData = uStarPositions[i];
      if (starData.w > 0.001) {
        vec3 toStar = starData.xyz - vWorldPos;
        float starDist = length(toStar);
        vec3 Lstar = toStar / max(starDist, 0.001);
        vec3 Hstar = normalize(Lstar + V);
        float ndotlStar = max(dot(N, Lstar) + 0.06, 0.0);
        float starCrisp = distributionGGX(N, Hstar, 0.085) * fresnel * ndotlStar * 0.24;
        float starSoft = distributionGGX(N, Hstar, 0.24) * fresnel * ndotlStar * 0.14;
        float distAtten = exp(-starDist * 0.065) * starData.w;
        color += uStarColors[i] * min(starCrisp + starSoft, 1.8) * distAtten;
      }
    }

    // Delicate, lacy filigree seafoam streaks ONLY on sharp breaking crests (zero snow-cap blocks)
    float breakingRidge =
      smoothstep(0.36, 0.72, vCompression * 0.82 + (hC - 0.18) * 0.95) *
      vCrestFactor *
      smoothstep(0.92, 0.55, vUv.y);
    if (breakingRidge > 0.005) {
      vec2 foamUv = vWorldPos.xz * vec2(1.4, 2.4) + vec2(0.0, -uTime * 0.75);
      float laceA = fbm(foamUv * 3.2);
      float laceB = fbm(foamUv * 8.5 - vec2(uTime * 0.25, uTime * 0.55));
      float bubbleWeb = smoothstep(0.46, 0.78, laceA * 0.58 + laceB * 0.42);
      float foamMask = breakingRidge * bubbleWeb;

      // Linear-sRGB twilight-lit seafoam (warm rose-cream in sun path, soft lavender-blue in shadow)
      vec3 foamShadow = vec3(0.24, 0.22, 0.36);
      vec3 foamSunlit = vec3(0.88, 0.58, 0.48);
      vec3 foamCol = mix(foamShadow, foamSunlit, clamp(sunAlign * 0.75 + 0.2, 0.0, 1.0));
      color = mix(color, foamCol, clamp(foamMask * 0.58, 0.0, 0.62));
    }

    // Seamless atmospheric horizon mist locking distant 3D ocean to SkyDome horizon at z = -26
    float horizonMist = smoothstep(0.84, 0.996, vUv.y);
    float horizonU = clamp(0.5 + (vWorldPos.x / max(uSkyWidth, 1.0)) * 0.94 + uParallax.x * 0.016, 0.004, 0.996);
    vec3 exactHorizonCol = texture2D(uSkyTexture, vec2(horizonU, 0.343)).rgb;
    color = mix(color, exactHorizonCol, horizonMist * 0.96);
    color = max(color + ditherIGN(gl_FragCoord.xy), vec3(0.0));

    float alpha = smoothstep(1.0, 0.990, vUv.y) * clamp(uReveal, 0.0, 1.0);
    gl_FragColor = vec4(color, alpha);
  }
`;
