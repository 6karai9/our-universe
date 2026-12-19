export const memoryStarVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const memoryStarFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uTwinkleSpeed;
  uniform float uTwinklePhase;
  uniform float uHover;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);

    // Asynchronous multi-harmonic random shimmering so each interactive star sparkles uniquely
    float waveA = sin(uTime * uTwinkleSpeed + uTwinklePhase);
    float waveB = sin(uTime * (uTwinkleSpeed * 1.618) + uTwinklePhase * 2.3);
    float waveC = cos(uTime * (uTwinkleSpeed * 0.53) + uTwinklePhase * 0.7);
    float shimmer = 0.78 + 0.22 * (waveA * 0.5 + waveB * 0.35 + waveC * 0.15);
    float boost = mix(1.0, 1.52, uHover);

    // Intense pearl-white celestial core
    float core = exp(-r * r * 38.0) * 1.55;
    float innerGlow = exp(-r * 6.2) * 0.78;

    // Classic 4-point primary optical diffraction spikes
    float spikeWidth = mix(0.022, 0.032, uHover);
    float spikeLen = mix(1.15, 0.85, uHover);
    float hSpike = exp(-abs(p.y) / spikeWidth) * exp(-abs(p.x) * spikeLen * 2.4);
    float vSpike = exp(-abs(p.x) / spikeWidth) * exp(-abs(p.y) * spikeLen * 2.4);

    // Subtle 4-point diagonal secondary rays (classic 8-ray sparkle)
    vec2 dP = vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071);
    float dSpike1 = exp(-abs(dP.y) / (spikeWidth * 0.75)) * exp(-abs(dP.x) * 4.4);
    float dSpike2 = exp(-abs(dP.x) / (spikeWidth * 0.75)) * exp(-abs(dP.y) * 4.4);

    // Soft outer celestial aura + gentle hover pulse ring
    float aura = exp(-r * 3.0) * 0.34;
    float pulseRing = exp(-pow((r - (0.36 + 0.04 * sin(uTime * 3.2))) * 16.0, 2.0)) * uHover * 0.45;

    float spikes = (hSpike + vSpike) * 0.92 + (dSpike1 + dSpike2) * 0.38;
    float totalIntensity = (core + innerGlow + spikes + aura + pulseRing) * shimmer * boost;

    // Edge fade so quad edges never clip
    float edgeMask = smoothstep(1.0, 0.78, r);
    totalIntensity *= edgeMask;

    vec3 pearlWhite = vec3(1.0, 0.97, 0.99);
    vec3 color = mix(uColor, pearlWhite, clamp(core + spikes * 0.65, 0.0, 1.0));

    float alpha = clamp(totalIntensity, 0.0, 1.0);
    gl_FragColor = vec4(color * totalIntensity, alpha);
  }
`;
