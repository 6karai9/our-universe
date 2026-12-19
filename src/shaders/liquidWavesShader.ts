export const liquidWavesVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Keep twilight sky and central horizon rock-solid while foreground & flank crests breathe in 3D
    float leftFlank = smoothstep(0.36, 0.05, uv.x) * smoothstep(0.60, 0.30, uv.y);
    float rightFlank = smoothstep(0.64, 0.95, uv.x) * smoothstep(0.76, 0.35, uv.y);
    float baseWaves = smoothstep(0.46, 0.04, uv.y);
    float waveZone = clamp(max(baseWaves, max(leftFlank, rightFlank)), 0.0, 1.0);

    float swell1 = sin(pos.x * 2.4 + uTime * 0.72) * cos(pos.y * 2.8 - uTime * 0.48);
    float swell2 = sin(pos.x * 4.2 - uTime * 0.88 + pos.y * 3.2);
    pos.z += waveZone * 0.18 + (swell1 * 0.08 + swell2 * 0.035) * waveZone;
    pos.y += swell1 * 0.014 * waveZone;

    // Subtle pointer ripple
    vec2 pDelta = uv - (uPointer * 0.35 + 0.5);
    float pDist = length(pDelta);
    pos.z += sin(pDist * 18.0 - uTime * 3.0) * exp(-pDist * 5.0) * 0.075 * waveZone;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const liquidWavesFragmentShader = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec2 uPointer;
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

  vec3 ditherIGN(vec2 fragCoord) {
    float n1 = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    float n2 = fract(52.9829189 * fract(dot(fragCoord + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
    return vec3((n1 + n2 - 1.0) / 255.0);
  }

  void main() {
    vec2 uv = (vUv - 0.5) * 0.97 + 0.5 + uParallax * vec2(0.014, 0.009);

    float leftFlank = smoothstep(0.36, 0.05, vUv.x) * smoothstep(0.60, 0.30, vUv.y);
    float rightFlank = smoothstep(0.64, 0.95, vUv.x) * smoothstep(0.76, 0.35, vUv.y);
    float baseWaves = smoothstep(0.46, 0.04, vUv.y);
    float edgeFade = smoothstep(0.0, 0.02, vUv.x) * smoothstep(1.0, 0.98, vUv.x)
                   * smoothstep(0.0, 0.02, vUv.y) * smoothstep(1.0, 0.98, vUv.y);
    float waveMask = clamp(max(baseWaves, max(leftFlank, rightFlank)), 0.0, 1.0) * edgeFade;

    float flowA = noise(vUv * vec2(5.5, 4.0) + vec2(uTime * 0.16, -uTime * 0.11));
    float flowB = noise(vUv * vec2(11.0, 8.5) - vec2(uTime * 0.22, uTime * 0.14));
    vec2 flowOffset = vec2(
      sin(vUv.y * 16.0 + uTime * 1.1 + flowA * 3.5) * 0.0038,
      cos(vUv.x * 12.0 - uTime * 0.9 + flowB * 3.2) * 0.0028
    ) * waveMask;

    // Gentle sky mist drift in upper region
    float skyMask = smoothstep(0.64, 0.95, vUv.y);
    flowOffset += vec2(sin(uTime * 0.22 + vUv.y * 3.0) * 0.0014, 0.0) * skyMask;

    // Pointer ripple UV warp
    vec2 pointerUv = uPointer * 0.35 + 0.5;
    vec2 toPointer = vUv - pointerUv;
    float pDist = length(toPointer);
    vec2 rippleOffset = normalize(toPointer + 0.0001)
      * sin(pDist * 26.0 - uTime * 3.6) * exp(-pDist * 6.5) * 0.0032 * waveMask;

    vec2 sampleUv = clamp(uv + flowOffset + rippleOffset, 0.002, 0.998);
    vec3 col = texture2D(uTexture, sampleUv).rgb;

    // Silky micro-smoothing of central twilight mist behind heart & CTA
    float centerMist = exp(-pow((uv.x - 0.5) / 0.115, 2.0) - pow((uv.y - 0.485) / 0.165, 2.0));
    if (centerMist > 0.01) {
      vec3 s1 = texture2D(uTexture, clamp(sampleUv + vec2(0.007, 0.005), 0.002, 0.998)).rgb;
      vec3 s2 = texture2D(uTexture, clamp(sampleUv + vec2(-0.007, -0.005), 0.002, 0.998)).rgb;
      vec3 s3 = texture2D(uTexture, clamp(sampleUv + vec2(-0.007, 0.005), 0.002, 0.998)).rgb;
      vec3 s4 = texture2D(uTexture, clamp(sampleUv + vec2(0.007, -0.005), 0.002, 0.998)).rgb;
      vec3 smoothCol = (col + s1 + s2 + s3 + s4) * 0.2;
      col = mix(col, smoothCol, centerMist * 0.85);
    }

    // Exposure & luminous highlight lift matching NeutralToneMapping
    col *= 1.06;
    float hi = smoothstep(0.38, 0.88, dot(col, vec3(0.2126, 0.7152, 0.0722)));
    col += col * hi * 0.16;

    // Living golden-peach shimmer along central water reflection & wave crests
    float shimmer = pow(noise(vUv * vec2(14.0, 22.0) + vec2(uTime * 0.32, -uTime * 0.20)), 6.0);
    float centerBeam = exp(-length((vUv - vec2(0.51, 0.22)) * vec2(3.8, 4.5))) * waveMask;
    col += vec3(1.0, 0.84, 0.70) * shimmer * centerBeam * 0.36;

    // Soft breathing warm rose-apricot glow behind the Crystal Heart
    float heartGlow = exp(-length((vUv - vec2(0.50, 0.59)) * vec2(1.4, 2.0)) * 3.2);
    col += vec3(1.0, 0.78, 0.68) * heartGlow * (0.045 + 0.025 * sin(uTime * 1.4));

    col = max(col + ditherIGN(gl_FragCoord.xy), vec3(0.0));
    gl_FragColor = vec4(col, uOpacity);
  }
`;
