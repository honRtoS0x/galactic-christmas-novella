// =============================================================================
//  Galactic Christmas Novella — Stardust Fragment Shader
//  Soft circular sand-grains (bright core + exponential falloff), bokeh orbs
//  for close grains, per-particle twinkle (muted in Photo Hologram mode).
//  Output is linear HDR; tone mapping + sRGB happen in the OutputPass.
// =============================================================================

uniform float uTime;

varying vec3  vColor;
varying vec4  vParams;     // x alpha · y bokeh · z sparkle · w twinkle phase
varying float vTwinkleAmt;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(uv, uv);
  if (d2 > 1.0) discard;
  float d = sqrt(d2);

  float core  = exp(-d2 * 14.0);
  float glow  = exp(-d * 4.2) * 0.55;
  float grain = core + glow;

  float disc = 1.0 - smoothstep(0.78, 1.0, d);
  float rim  = smoothstep(0.55, 0.93, d) * disc;
  float orb  = disc * 0.45 + rim * 0.35 + core * 0.2;

  float shape = mix(grain, orb, vParams.y);
  shape *= 1.0 - smoothstep(0.86, 1.0, d);

  float phase = vParams.w * 6.2831853;
  float speed = 0.8 + fract(vParams.w * 17.13) * 2.6;
  float twinkle = 1.0 + vTwinkleAmt * 0.28 * (sin(uTime * speed + phase) - 1.0);

  float glint = pow(max(0.0, sin(uTime * speed * 0.55 + phase * 3.0)), 24.0);
  twinkle += glint * vTwinkleAmt * (0.45 + 1.25 * vParams.z);

  float alpha = clamp(shape * vParams.x, 0.0, 1.0);
  gl_FragColor = vec4(vColor * twinkle, alpha);
}
