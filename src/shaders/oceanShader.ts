export const oceanVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;
  varying float vWaveOffset;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Pin the top edge (horizon line at uv.y = 1.0) so it meets the sky seamlessly
    float horizonPin = smoothstep(0.98, 0.65, uv.y);
    float shoreFade = smoothstep(0.0, 0.25, uv.y);
    float mask = horizonPin * (0.35 + 0.65 * shoreFade);

    float w1 = sin(pos.x * 1.1 + pos.y * 2.8 - uTime * 1.55) * 0.065;
    float w2 = cos(pos.x * 2.1 - pos.y * 3.4 + uTime * 1.25) * 0.038;
    float w3 = sin(pos.y * 6.5 - uTime * 2.1) * 0.025;

    float offset = (w1 + w2 + w3) * mask;
    pos.z += offset;
    vWaveOffset = offset;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform vec2 uParallax;

  varying vec2 vUv;
  varying float vWaveOffset;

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
    // Map vUv.y [0..1] onto the ocean region [0.0..0.415] of universe-plate.webp
    float plateY = mix(0.0, 0.412, vUv.y);
    float plateX = (vUv.x - 0.5) * 0.94 + 0.5 + uParallax.x * 0.022;
    vec2 baseUv = vec2(plateX, plateY);

    // Pin flow right at horizon so horizon line never wobbles
    float horizonMask = smoothstep(0.99, 0.72, vUv.y);
    float shoreZone = smoothstep(0.45, 0.04, vUv.y);

    // Dual-phase rolling surf & foam flow animation
    float n1 = noise(vec2(vUv.x * 12.0, vUv.y * 18.0 - uTime * 0.42));
    float n2 = noise(vec2(vUv.x * 24.0 - uTime * 0.18, vUv.y * 28.0 - uTime * 0.55));
    vec2 flow = vec2(
      sin(vUv.y * 28.0 - uTime * 1.4 + n1 * 3.0) * 0.0038,
      (cos(vUv.x * 18.0 + uTime * 1.1 + n2 * 2.5) * 0.0028 - sin(uTime * 0.9 + vUv.y * 14.0) * 0.0022)
    ) * horizonMask;

    // Subtle pointer ripple on water
    vec2 ptrUv = vec2(uPointer.x * 0.35 + 0.5, clamp(uPointer.y * 0.5 + 0.5, 0.0, 1.0));
    float pDist = length(vUv - ptrUv);
    vec2 ptrWarp = normalize(vUv - ptrUv + 0.0001) * sin(pDist * 30.0 - uTime * 4.0) * exp(-pDist * 7.5) * 0.0028 * horizonMask;

    vec2 sampleUv = clamp(baseUv + flow + ptrWarp, 0.002, 0.998);
    vec3 col = texture2D(uTexture, sampleUv).rgb;

    // Animated sparkling specular glints along the sun path & wet sand reflections
    float sunBeam = exp(-abs(vUv.x - 0.605) * 6.5);
    float glitterNoise = noise(vec2(vUv.x * 46.0 + uTime * 0.65, vUv.y * 65.0 - uTime * 0.9));
    float glitter = pow(glitterNoise, 9.0) * (0.4 + sunBeam * 1.4) * horizonMask;
    col += vec3(1.0, 0.88, 0.78) * glitter * 0.72;

    // Subtle foam crest shimmer in surf zone
    float foamBreath = smoothstep(0.55, 0.95, col.r * 0.4 + col.b * 0.6) * (0.5 + 0.5 * sin(uTime * 1.8 + n1 * 5.0));
    col += vec3(0.98, 0.85, 0.92) * foamBreath * (1.0 - shoreZone) * 0.08 * horizonMask;

    // Smooth alpha feather right at top edge so horizon joins SkyDome invisibly
    float alpha = smoothstep(1.0, 0.94, vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;
