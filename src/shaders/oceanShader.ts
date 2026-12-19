export const oceanVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uQuality;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vRipple;

  // Gerstner-inspired directional wave
  vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * uTime);
    float a = steepness / k;

    tangent += vec3(
      -d.x * d.x * (steepness * sin(f)),
      d.x * (steepness * cos(f)),
      -d.x * d.y * (steepness * sin(f))
    );
    binormal += vec3(
      -d.x * d.y * (steepness * sin(f)),
      d.y * (steepness * cos(f)),
      -d.y * d.y * (steepness * sin(f))
    );

    return vec3(
      d.x * (a * cos(f)),
      a * sin(f),
      d.y * (a * cos(f))
    );
  }

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 offset = vec3(0.0);

    // Rolling swells coming toward the viewer (+Z)
    offset += gerstnerWave(pos.xz, vec2(0.08, 1.0), 0.16, 7.5, 0.72, tangent, binormal);
    offset += gerstnerWave(pos.xz, vec2(-0.22, 0.95), 0.13, 5.1, 0.85, tangent, binormal);
    offset += gerstnerWave(pos.xz, vec2(0.32, 0.88), 0.10, 3.4, 0.95, tangent, binormal);
    offset += gerstnerWave(pos.xz, vec2(-0.45, 0.72), 0.07, 2.2, 1.10, tangent, binormal);

    if (uQuality > 0.5) {
      offset += gerstnerWave(pos.xz, vec2(0.6, 0.45), 0.05, 1.45, 1.25, tangent, binormal);
      offset += gerstnerWave(pos.xz, vec2(-0.7, 0.3), 0.035, 0.95, 1.40, tangent, binormal);
    }

    // Subtle pointer interaction ripple on the water surface
    vec2 pointerWorld = vec2(uPointer.x * 10.0, -uPointer.y * 6.0 + 2.0);
    float distToPointer = length(pos.xz - pointerWorld);
    float ripple = sin(distToPointer * 3.2 - uTime * 3.5) * exp(-distToPointer * 0.35) * 0.055;
    offset.y += ripple;
    vRipple = abs(ripple) * 14.0;

    pos += offset;
    vCrest = clamp(offset.y * 2.2 + (1.0 - tangent.y) * 0.65, 0.0, 1.5);

    vec3 norm = normalize(cross(binormal, tangent));
    vNormal = normalize(normalMatrix * norm);

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCameraPos;
  uniform vec2 uPointer;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vRipple;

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
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.1;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Micro-ripples perturb normal for realistic glitter
    vec2 microUv1 = vWorldPos.xz * 1.4 + vec2(uTime * 0.18, uTime * 0.25);
    vec2 microUv2 = vWorldPos.xz * 2.9 - vec2(uTime * 0.22, -uTime * 0.14);
    float n1 = noise(microUv1);
    float n2 = noise(microUv2);
    vec3 perturb = vec3((n1 - 0.5) * 0.22, 0.0, (n2 - 0.5) * 0.22);

    vec3 N = normalize(vNormal + perturb);
    vec3 V = normalize(uCameraPos - vWorldPos);

    // Palette
    vec3 midnightBlue = vec3(0.055, 0.095, 0.220);  // #101A38
    vec3 deepNavy = vec3(0.090, 0.149, 0.302);      // #17264D
    vec3 violet = vec3(0.463, 0.392, 0.624);        // #76649F
    vec3 softPink = vec3(0.945, 0.714, 0.816);      // #F1B6D0
    vec3 champagne = vec3(1.000, 0.839, 0.710);     // #FFD6B5
    vec3 pearlWhite = vec3(1.000, 0.961, 0.973);    // #FFF5F8

    // Fresnel sky reflection
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    vec3 reflDir = reflect(-V, N);
    vec3 skyReflection = mix(deepNavy, violet * 0.85, clamp(reflDir.y * 1.5 + 0.3, 0.0, 1.0));
    skyReflection = mix(skyReflection, softPink * 0.9, smoothstep(0.0, 0.35, 1.0 - abs(reflDir.y)) * 0.55);

    // Sun / starlight path on water (aligned with horizon sun at x ~ 1.8, z ~ -25)
    vec3 sunDir = normalize(vec3(0.14 + uPointer.x * 0.05, 0.15, -1.0));
    vec3 H = normalize(sunDir + V);
    float sunSpec = pow(max(dot(N, H), 0.0), 120.0);
    float sunBroad = pow(max(dot(N, H), 0.0), 12.0);

    // Deep water + subsurface crest glow
    vec3 waterBase = mix(midnightBlue, deepNavy, smoothstep(-10.0, 8.0, vWorldPos.z));
    waterBase = mix(waterBase, violet * 0.65, smoothstep(0.35, 1.0, vCrest) * 0.45);

    vec3 color = mix(waterBase, skyReflection, clamp(fresnel * 0.88, 0.08, 0.92));
    color += mix(softPink, champagne, 0.65) * sunBroad * 0.45;
    color += pearlWhite * sunSpec * 1.65;

    // Subtle twinkling star reflections across the surface
    float glitter = pow(noise(vWorldPos.xz * 7.5 + vec2(uTime * 0.5, -uTime * 0.4)), 14.0);
    color += pearlWhite * glitter * (0.45 + vRipple * 0.5);

    // Lacy sea foam on breaking wave crests & near shoreline (foreground z > 3.5)
    float foamPattern = fbm(vWorldPos.xz * vec2(1.8, 2.4) + vec2(0.0, uTime * 0.35));
    float crestFoam = smoothstep(0.55, 1.05, vCrest) * smoothstep(0.38, 0.72, foamPattern);

    // Shoreline surf zone
    float shoreZone = smoothstep(2.6, 7.6, vWorldPos.z);
    float shoreWaves = sin(vWorldPos.z * 2.1 - uTime * 1.3 + foamPattern * 2.5);
    float shoreFoam = shoreZone * smoothstep(0.25, 0.88, shoreWaves * 0.5 + 0.5) * smoothstep(0.32, 0.68, foamPattern);

    float totalFoam = clamp(crestFoam * 0.78 + shoreFoam * 0.88, 0.0, 1.0);
    vec3 foamColor = mix(softPink * 0.9, pearlWhite, 0.78);
    color = mix(color, foamColor, totalFoam * 0.85);

    // Horizon atmospheric blend so water meets sky seamlessly
    float horizonFog = smoothstep(-6.0, -24.0, vWorldPos.z);
    vec3 horizonMist = mix(violet * 0.75, champagne * 0.85, exp(-abs(vWorldPos.x - 2.0) * 0.12));
    color = mix(color, horizonMist, horizonFog * 0.82);

    gl_FragColor = vec4(color, 1.0);
  }
`;
