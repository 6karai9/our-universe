export const welcomeSkyVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const welcomeSkyFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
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
    vec2 uv = vUv + uParallax * vec2(0.014, 0.008);

    // True Linear-sRGB twilight sky matching reference deep midnight-navy -> plum -> warm rose-peach horizon
    vec3 zenith = vec3(0.0038, 0.0072, 0.026);
    vec3 midSky = vec3(0.026, 0.016, 0.058);
    vec3 horizonGlow = vec3(0.24, 0.085, 0.145);

    float hGrad = smoothstep(0.96, 0.35, uv.y);
    vec3 col = mix(zenith, midSky, smoothstep(0.0, 0.64, hGrad));
    col = mix(col, horizonGlow, smoothstep(0.46, 1.0, hGrad));

    // Soft atmospheric twilight nebula clouds
    float mist1 = noise(uv * vec2(3.6, 2.4) + vec2(uTime * 0.03, -uTime * 0.018));
    float mist2 = noise(uv * vec2(7.2, 5.0) - vec2(uTime * 0.04, uTime * 0.022));
    float mist = mist1 * 0.65 + mist2 * 0.35;
    col += vec3(0.055, 0.024, 0.075) * (mist - 0.42) * smoothstep(0.95, 0.32, uv.y);

    // Warm rose-champagne radial sunset bloom behind the floating Crystal Heart
    vec2 glowCenter = vec2(0.5, 0.43);
    float dGlow = length((uv - glowCenter) * vec2(1.15, 1.65));
    float pulse = 0.92 + 0.08 * sin(uTime * 1.35);
    col += vec3(0.58, 0.22, 0.18) * exp(-dGlow * 3.1) * pulse;
    col += vec3(0.85, 0.46, 0.32) * exp(-length((uv - vec2(0.5, 0.38)) * vec2(1.9, 3.6)) * 4.2) * 0.55;

    // Subtle distant twilight pinpoint stars in upper sky (derivative-smoothed to prevent subpixel flicker)
    vec2 starGrid = uv * vec2(110.0, 68.0);
    vec2 starCell = floor(starGrid);
    vec2 starLocal = fract(starGrid) - 0.5;
    float starSeed = hash(starCell);
    if (starSeed > 0.986 && uv.y > 0.52) {
      float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + starSeed * 2.0) + starSeed * 40.0);
      float cellFootprint = max(length(fwidth(starGrid)), 0.08);
      float sharpness = min(95.0, 3.2 / (cellFootprint * cellFootprint));
      float starCore = exp(-dot(starLocal, starLocal) * sharpness);
      col += vec3(0.95, 0.82, 0.88) * starCore * twinkle * smoothstep(0.52, 0.78, uv.y) * 0.55;
    }

    // Triangular-PDF Interleaved Gradient Noise dithering against twilight sky banding
    float n1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float n2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(11.0, 29.0), vec2(0.06711056, 0.00583715))));
    col = max(col + vec3((n1 + n2 - 1.0) / 255.0), vec3(0.0));

    gl_FragColor = vec4(col, uOpacity);
  }
`;

export const liquidWavesVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uAspect;
  uniform float uTanHalfFov;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;
  varying float vCompression;

  void addSculptedGerstner(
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
    float w = sqrt(9.81 * k) * 0.55;
    float a = amplitude * atten;
    float s = steepness * a;

    vec2 scaledD = d * vec2(0.68, 1.0);
    float theta = k * dot(scaledD, p) - w * time + phaseOffset;
    float c = cos(theta);
    float sn = sin(theta);

    disp.x -= d.x * s * sn * 0.65;
    disp.y += a * c;
    disp.z -= d.y * s * sn;

    float kx = k * scaledD.x;
    float kz = k * scaledD.y;

    dPdx.x -= d.x * 0.65 * kx * s * c;
    dPdx.y -= kx * a * sn;
    dPdx.z -= d.y * kx * s * c;

    dPdz.x -= d.x * 0.65 * kz * s * c;
    dPdz.y -= kz * a * sn;
    dPdz.z -= d.y * kz * s * c;
  }

  void main() {
    vUv = uv;

    // 3D horizontal surface from macro foreground (z = +4.4) to soft twilight horizon (z = -13.5)
    float depthT = pow(uv.y, 1.52);
    float baseZ = mix(4.4, -13.5, depthT);

    float distFromCam = max(1.0, 5.8 - baseZ);
    float halfW = max(distFromCam * uTanHalfFov * uAspect * 1.45, 7.5);
    float baseX = (uv.x - 0.5) * 2.0 * halfW;

    // Gentle valley contour framing the central floating Crystal Heart & CTA prompt
    float flankCurve = smoothstep(0.85, 5.6, abs(baseX)) * smoothstep(0.95, 0.10, uv.y);
    float baseY = -1.02 + flankCurve * 0.44;
    float dFlankDx = sign(baseX) * (smoothstep(0.85, 5.6, abs(baseX) + 0.05) - smoothstep(0.85, 5.6, abs(baseX))) / 0.05
                   * smoothstep(0.95, 0.10, uv.y) * 0.44;

    float distDecay = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.25);
    float horizonFade = smoothstep(1.0, 0.84, uv.y);
    float nearSmooth = smoothstep(0.0, 0.07, uv.y);
    float waveMask = distDecay * horizonFade * (0.55 + 0.45 * nearSmooth);

    vec2 p = vec2(baseX, baseZ);
    vec3 disp = vec3(0.0);
    vec3 dPdx = vec3(1.0, dFlankDx, 0.0);
    vec3 dPdz = vec3(0.0, 0.0, 1.0);

    // Smooth, glossy sculptural Gerstner swells rolling diagonally past the Crystal Heart
    addSculptedGerstner(p, vec2( 0.26, 0.96), 6.40, 0.235, 0.58, 0.30, uTime, waveMask, disp, dPdx, dPdz);
    addSculptedGerstner(p, vec2(-0.34, 0.94), 4.55, 0.165, 0.54, 2.10, uTime, waveMask, disp, dPdx, dPdz);
    addSculptedGerstner(p, vec2( 0.48, 0.88), 3.15, 0.102, 0.48, 3.85, uTime, waveMask, disp, dPdx, dPdz);
    addSculptedGerstner(p, vec2(-0.18, 0.98), 2.15, 0.064, 0.44, 1.15, uTime, waveMask, disp, dPdx, dPdz);
    addSculptedGerstner(p, vec2( 0.38, 0.92), 1.38, 0.034, 0.38, 4.90, uTime, waveMask, disp, dPdx, dPdz);
    addSculptedGerstner(p, vec2(-0.46, 0.89), 0.88, 0.018, 0.34, 2.75, uTime, waveMask, disp, dPdx, dPdz);

    // Interactive 3D liquid ripple following pointer
    vec2 ptrWorld = vec2(uPointer.x * 3.8, mix(1.2, -5.5, clamp(uPointer.y * 0.5 + 0.5, 0.0, 1.0)));
    vec2 toPtr = p - ptrWorld;
    float pDist = length(toPtr);
    float pEnv = exp(-pDist * 0.52) * waveMask;
    float pPhase = pDist * 4.4 - uTime * 4.2;
    disp.y += sin(pPhase) * 0.052 * pEnv;
    vec2 pDir = toPtr / (pDist + 0.001);
    float dPtr = (cos(pPhase) * 4.4 - sin(pPhase) * 0.52) * 0.052 * pEnv;
    dPdx.y += pDir.x * dPtr;
    dPdz.y += pDir.y * dPtr;

    vec3 localPos = vec3(baseX + disp.x, baseY + disp.y, baseZ + disp.z);
    vec3 localNormal = normalize(cross(dPdz, dPdx));

    float jacobian = dPdx.x * dPdz.z - dPdx.z * dPdz.x;
    vCompression = clamp(1.0 - jacobian, 0.0, 1.0);
    vElevation = disp.y;

    vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const liquidWavesFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;
  varying float vCompression;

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

  float silkyOctave(vec2 uv, float choppy) {
    uv += noise(uv);
    vec2 wv = 1.0 - abs(sin(uv));
    vec2 swv = abs(cos(uv));
    wv = mix(wv, swv, wv);
    return pow(1.0 - pow(wv.x * wv.y, 0.65), choppy);
  }

  float liquidRippleHeight(vec2 xz, float t) {
    float freq = 0.62;
    float amp = 0.14;
    float choppy = 2.4;
    vec2 p = xz * vec2(0.75, 1.2);
    mat2 rot = mat2(1.6, 1.2, -1.2, 1.6);
    float h = 0.0;

    for (int i = 0; i < 4; i++) {
      float d = silkyOctave((p + vec2(0.14, -0.68) * t) * freq, choppy);
      d += silkyOctave((p - vec2(0.16, 0.52) * t) * freq, choppy);
      h += d * amp;
      p = rot * p;
      freq *= 1.85;
      amp *= 0.25;
      choppy = mix(choppy, 1.1, 0.3);
    }
    return h;
  }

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
    vec3 V = normalize(cameraPosition - vWorldPos);
    float camDist = length(cameraPosition - vWorldPos);

    float eps = clamp(0.03 + camDist * 0.004, 0.03, 0.16);
    float hC = liquidRippleHeight(vWorldPos.xz, uTime);
    float hX = liquidRippleHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
    float hZ = liquidRippleHeight(vWorldPos.xz + vec2(0.0, eps), uTime);
    vec2 rippleGrad = vec2(hX - hC, hZ - hC) / eps;

    float detailFade = mix(0.38, 0.10, smoothstep(2.5, 16.0, camDist)) * smoothstep(1.0, 0.80, vUv.y);
    vec3 N = normalize(vWorldNormal + vec3(-rippleGrad.x, 0.0, -rippleGrad.y) * detailFade);

    if (dot(N, V) < 0.025) {
      N = normalize(N + V * (0.035 - dot(N, V)));
    }

    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.03 + 0.96 * pow(1.0 - NdotV, 4.0);

    // True Linear-sRGB sky reflection off glossy 3D liquid-crystal surface
    vec3 R = reflect(-V, N);
    float rUp = clamp(max(R.y, 0.0), 0.0, 1.0);
    vec3 reflHorizon = vec3(0.38, 0.13, 0.19);
    vec3 reflMid = vec3(0.048, 0.028, 0.105);
    vec3 reflZenith = vec3(0.005, 0.009, 0.035);
    vec3 skyRefl = mix(reflHorizon, reflMid, smoothstep(0.0, 0.42, rUp));
    skyRefl = mix(skyRefl, reflZenith, smoothstep(0.38, 0.92, rUp));

    // Warm golden-rose sunset path reflected down the central valley
    float centralGlow = exp(-abs(R.x * 1.5 + vWorldPos.x * 0.11) * 2.5) * exp(-rUp * 3.4);
    skyRefl += vec3(0.92, 0.42, 0.28) * centralGlow * 0.85;

    // Deep Linear-sRGB sapphire-amethyst translucent liquid body
    vec3 deepLiquid = vec3(0.0032, 0.0065, 0.026);
    vec3 crestLiquid = vec3(0.018, 0.014, 0.055);
    vec3 body = mix(deepLiquid, crestLiquid, smoothstep(-0.22, 0.26, vElevation));

    // Subsurface rose-champagne glow from the floating Crystal Heart & horizon sun
    vec3 heartPos = vec3(0.0, 0.74, 0.0);
    vec3 toHeart = heartPos - vWorldPos;
    float heartDist = length(toHeart);
    vec3 Lheart = toHeart / max(heartDist, 0.001);
    float heartPulse = 1.0 + 0.08 * sin(uTime * 2.1);

    vec3 Lhorizon = normalize(vec3(0.0, 0.25, -14.0) - vWorldPos);
    float backScatter = pow(clamp(dot(V, normalize(-Lhorizon + N * 0.6)), 0.0, 1.0), 2.2);
    float crestThin = smoothstep(0.03, 0.26, vElevation) * (0.45 + 0.55 * vCompression);
    body += vec3(0.62, 0.15, 0.22) * crestThin * (0.35 + 0.75 * backScatter);
    body += vec3(0.45, 0.14, 0.24) * exp(-heartDist * 0.42) * 0.24 * heartPulse;

    vec3 color = mix(body, skyRefl, clamp(fresnel, 0.0, 0.96));

    // Crisp liquid-crystal specular glints from horizon glow & floating Crystal Heart
    vec3 H1 = normalize(Lhorizon + V);
    float specHorizonCrisp = distributionGGX(N, H1, 0.052) * fresnel * max(dot(N, Lhorizon), 0.0) * 0.38;
    float specHorizonSoft = distributionGGX(N, H1, 0.18) * fresnel * max(dot(N, Lhorizon) + 0.18, 0.0) * 0.18;

    vec3 H2 = normalize(Lheart + V);
    float heartAtten = exp(-heartDist * 0.25) * heartPulse;
    float specHeart = distributionGGX(N, H2, 0.095) * fresnel * max(dot(N, Lheart), 0.0) * heartAtten * 0.38;

    float rimGlow = pow(1.0 - NdotV, 3.8) * (0.35 + 0.65 * vCompression);
    color += vec3(0.58, 0.24, 0.38) * rimGlow * 0.32;
    color += vec3(1.0, 0.78, 0.58) * min(specHorizonCrisp, 2.8);
    color += vec3(0.88, 0.34, 0.32) * min(specHorizonSoft, 0.85);
    color += vec3(0.98, 0.58, 0.68) * min(specHeart, 1.5);

    // Melt distant 3D swells smoothly into the true Linear-sRGB twilight horizon glow
    float distMist = smoothstep(0.76, 0.995, vUv.y);
    vec3 edgeMist = vec3(0.24, 0.085, 0.145);
    vec3 centerMist = vec3(0.72, 0.32, 0.24);
    vec3 mistColor = mix(edgeMist, centerMist, exp(-abs(vWorldPos.x) * 0.16));
    color = mix(color, mistColor, distMist * 0.94);

    float dn1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float dn2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(23.0, 41.0), vec2(0.06711056, 0.00583715))));
    color = max(color + vec3((dn1 + dn2 - 1.0) / 255.0), vec3(0.0));

    float horizonAlpha = smoothstep(1.0, 0.94, vUv.y);
    gl_FragColor = vec4(color, uOpacity * horizonAlpha);
  }
`;
