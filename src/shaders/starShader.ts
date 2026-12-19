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

    // Rich asynchronous twinkling so interactive stars sparkle distinctively brighter than background stars
    float waveA = sin(uTime * uTwinkleSpeed + uTwinklePhase);
    float waveB = sin(uTime * (uTwinkleSpeed * 1.73) + uTwinklePhase * 2.1);
    float waveC = cos(uTime * (uTwinkleSpeed * 0.61) + uTwinklePhase * 0.9);
    float shimmer = 0.72 + 0.28 * (waveA * 0.48 + waveB * 0.34 + waveC * 0.18);
    float boost = mix(1.0, 1.55, uHover);

    // Tight jewel-like celestial core (no thick white blob)
    float core = exp(-r * r * 115.0) * 1.5;
    float innerGlow = exp(-r * 9.5) * 0.65;

    // Crisp classic 4-point primary optical diffraction spikes (derivative-filtered against subpixel aliasing)
    float aaFootprint = max(fwidth(p.x), fwidth(p.y));
    float spikeWidth = max(mix(0.012, 0.018, uHover), aaFootprint * 0.85);
    float spikeLen = mix(1.0, 0.75, uHover);
    float hSpike = exp(-abs(p.y) / spikeWidth) * exp(-abs(p.x) * spikeLen * 2.2);
    float vSpike = exp(-abs(p.x) / spikeWidth) * exp(-abs(p.y) * spikeLen * 2.2);

    // Delicate diagonal secondary rays (classic 8-ray sparkle)
    vec2 dP = vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071);
    float diagWidth = max(spikeWidth * 0.68, aaFootprint * 0.75);
    float dSpike1 = exp(-abs(dP.y) / diagWidth) * exp(-abs(dP.x) * 4.2);
    float dSpike2 = exp(-abs(dP.x) / diagWidth) * exp(-abs(dP.y) * 4.2);

    // Soft rose-champagne outer aura + subtle hover pulse ring
    float aura = exp(-r * 3.6) * 0.34;
    float pulseRing = exp(-pow((r - (0.32 + 0.03 * sin(uTime * 3.2))) * 18.0, 2.0)) * uHover * 0.45;

    float spikes = (hSpike + vSpike) * 0.95 + (dSpike1 + dSpike2) * 0.42;
    float totalIntensity = (core + innerGlow + spikes + aura + pulseRing) * shimmer * boost;

    float edgeMask = smoothstep(1.0, 0.74, r);
    totalIntensity *= edgeMask;

    vec3 pearlWhite = vec3(1.0, 0.97, 0.99);
    vec3 color = mix(uColor, pearlWhite, clamp(core * 0.9 + spikes * 0.45, 0.0, 1.0));

    float alpha = clamp(totalIntensity, 0.0, 1.0);
    gl_FragColor = vec4(color * totalIntensity, alpha);
  }
`;
