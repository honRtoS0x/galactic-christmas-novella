// =============================================================================
//  Galactic Christmas Novella — Single-Pass Cinematic Finish Shader
//  Runs in linear HDR before OutputPass:
//    1. Dynamic radial Chromatic Aberration (spikes on Supernova / Wish impact)
//    2. Warm radial cinematic vignette
//    3. Subtle organic film grain (uTime)
// =============================================================================

uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uAberration;
uniform float uVignetteStrength;
uniform float uGrainIntensity;

varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 centered = vUv - 0.5;
  float dist = length(centered);
  vec2 dir = dist > 1e-4 ? centered / dist : vec2(0.0);

  // --- 1. Radial Chromatic Aberration (grows toward screen edges) ---
  float caOffset = uAberration * (0.35 + dist * 1.45);
  vec2 uvR = clamp(vUv + dir * caOffset, 0.001, 0.999);
  vec2 uvB = clamp(vUv - dir * caOffset, 0.001, 0.999);

  float r = texture2D(tDiffuse, uvR).r;
  vec4  c = texture2D(tDiffuse, vUv);
  float b = texture2D(tDiffuse, uvB).b;
  vec3 color = vec3(r, c.g, b);

  // --- 2. Warm radial cinematic vignette ---
  float vig = smoothstep(0.32, 0.96, dist);
  vec3 warmShadow = vec3(0.11, 0.075, 0.06);
  color = mix(color, color * warmShadow, vig * uVignetteStrength);

  // --- 3. Subtle organic film grain (linear-safe amplitude) ---
  vec2 grainSeed = floor(gl_FragCoord.xy) + fract(uTime * 37.13) * 256.0;
  float grain = (hash12(grainSeed) - 0.5) * 2.0;
  // Slightly less grain in pure black shadows so deep space stays velvety.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += grain * uGrainIntensity * (0.35 + 0.65 * clamp(luma, 0.0, 1.0));

  gl_FragColor = vec4(max(color, 0.0), c.a);
}
