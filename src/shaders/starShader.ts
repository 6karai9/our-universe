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
  uniform float uVisited;
  uniform float uAppear;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);

    float waveA = sin(uTime * uTwinkleSpeed + uTwinklePhase);
    float waveB = sin(uTime * (uTwinkleSpeed * 1.73) + uTwinklePhase * 2.1);
    float waveC = cos(uTime * (uTwinkleSpeed * 0.61) + uTwinklePhase * 0.9);
    float shimmer = 0.74 + 0.26 * (waveA * 0.48 + waveB * 0.34 + waveC * 0.18);
    float boost = mix(1.0, 1.58, uHover);

    // Tight HDR jewel-like celestial core (triggers selective HDR Bloom > 0.98)
    float core = exp(-r * r * 125.0) * 2.4;
    float innerGlow = exp(-r * 9.5) * 0.78;

    // Crisp 4-point primary diffraction spikes (derivative-filtered)
    float aaFootprint = max(fwidth(p.x), fwidth(p.y));
    float spikeWidth = max(mix(0.011, 0.017, uHover), aaFootprint * 0.85);
    float spikeLen = mix(1.0, 0.74, uHover);
    float hSpike = exp(-abs(p.y) / spikeWidth) * exp(-abs(p.x) * spikeLen * 2.2);
    float vSpike = exp(-abs(p.x) / spikeWidth) * exp(-abs(p.y) * spikeLen * 2.2);

    // Delicate diagonal secondary rays
    vec2 dP = vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071);
    float diagWidth = max(spikeWidth * 0.68, aaFootprint * 0.75);
    float dSpike1 = exp(-abs(dP.y) / diagWidth) * exp(-abs(dP.x) * 4.2);
    float dSpike2 = exp(-abs(dP.x) / diagWidth) * exp(-abs(dP.y) * 4.2);

    // Chromatic Mie-scattering outer aura + subtle hover/visited rings
    float aura = exp(-r * 3.5) * 0.38;
    float pulseRing = exp(-pow((r - (0.32 + 0.03 * sin(uTime * 3.2))) * 18.0, 2.0)) * uHover * 0.55;
    float visitedRing = exp(-pow((r - 0.21) * 24.0, 2.0)) * uVisited * 0.34;

    float spikes = (hSpike + vSpike) * 1.38 + (dSpike1 + dSpike2) * 0.52;
    float appear = clamp(uAppear, 0.0, 1.0);
    float totalIntensity = (core + innerGlow + spikes + aura + pulseRing + visitedRing) * shimmer * boost * appear;

    float edgeMask = smoothstep(1.0, 0.74, r);
    totalIntensity *= edgeMask;

    vec3 pearlWhite = vec3(1.0, 0.97, 0.99);
    vec3 roseLavender = vec3(0.95, 0.72, 0.92);
    vec3 champagneGold = vec3(1.0, 0.84, 0.71);

    vec3 corona = mix(roseLavender, uColor, exp(-r * 2.6));
    vec3 color = mix(corona, pearlWhite, clamp(core * 0.55 + spikes * 0.35, 0.0, 1.0));
    color = mix(color, champagneGold, clamp(visitedRing * 1.4, 0.0, 0.8));

    float alpha = clamp(totalIntensity, 0.0, 1.0);
    gl_FragColor = vec4(color * totalIntensity, alpha);
  }
`;
