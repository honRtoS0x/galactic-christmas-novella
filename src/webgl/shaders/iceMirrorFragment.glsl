// =============================================================================
//  Galactic Christmas Novella — Cosmic Ice Mirror Plane Fragment Shader
//  Ultra-light simulated frosted ice reflection at y = -7.2 (no Reflector pass).
//  Combines soft vertical mirror shimmer, rotating reflected tree light pools,
//  concentric icy ripples, and smooth radial fade to zero.
// =============================================================================

uniform float uTime;
uniform float uOpacity;
uniform float uRadius;

varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 local = vWorldPos.xz;
  float r = length(local);
  float normR = r / max(uRadius, 1.0);
  if (normR >= 1.0) discard;

  float angle = atan(local.y, local.x);

  // Subtle frost grain + gentle concentric icy ripples
  float frost = valueNoise(local * 0.95 + vec2(uTime * 0.04, -uTime * 0.03)) * 0.65
              + valueNoise(local * 2.4 - vec2(uTime * 0.07, uTime * 0.05)) * 0.35;
  float ripple = 0.5 + 0.5 * sin(r * 2.15 - uTime * 0.85 + frost * 2.6);

  // Simulated soft vertical mirror shimmer reflecting the tree's warm core & spiral ribbons
  float coreGlow = exp(-r * r * 0.095);
  float spiralPhase = angle * 2.0 - r * 0.58 - uTime * 0.16;
  float goldArc = pow(0.5 + 0.5 * sin(spiralPhase), 2.4) * exp(-abs(r - 3.6) * 0.45);
  float tealArc = pow(0.5 + 0.5 * sin(spiralPhase + 3.14159), 2.4) * exp(-abs(r - 4.4) * 0.42);
  float ringBand = exp(-pow((r - 7.8) / 1.9, 2.0)) * (0.45 + 0.55 * ripple);

  // Subtle view-angle Fresnel sheen so low grazing angles catch more icy mirror light
  vec3 viewVec = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(viewVec.y), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.6);

  // Compose delicate linear HDR frosted-ice reflection (stays translucent, never white-out)
  vec3 iceBase   = vec3(0.015, 0.035, 0.075) * (0.55 + 0.45 * frost);
  vec3 warmCore  = vec3(0.24, 0.17, 0.075) * coreGlow * (0.72 + 0.28 * ripple);
  vec3 goldRefl  = vec3(0.22, 0.15, 0.06) * goldArc * (0.65 + 0.35 * frost);
  vec3 tealRefl  = vec3(0.03, 0.17, 0.16) * tealArc * (0.65 + 0.35 * frost);
  vec3 frostRim  = vec3(0.12, 0.20, 0.34) * ringBand * 0.32;

  vec3 color = iceBase + warmCore + goldRefl + tealRefl + frostRim;
  color *= 0.72 + 0.55 * fresnel;

  // Fine specular ice sparkles
  float glint = pow(valueNoise(local * 5.2 + vec2(uTime * 0.12, -uTime * 0.09)), 8.0);
  color += vec3(0.45, 0.55, 0.7) * glint * (0.25 + 0.55 * coreGlow);

  // Smooth radial edge fade so the mirror dissolves seamlessly into deep space
  float radialFade = (1.0 - smoothstep(0.15, 1.0, normR));
  radialFade *= radialFade;

  float alpha = clamp(radialFade * uOpacity * (0.34 + 0.42 * coreGlow + 0.28 * fresnel), 0.0, 0.72);
  gl_FragColor = vec4(color, alpha);
}
