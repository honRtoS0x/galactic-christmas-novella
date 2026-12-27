// =============================================================================
//  Galactic Christmas Novella — Shooting Star Streak Fragment Shader
//  uv.x = 1.0 at bright meteor head, uv.x = 0.0 at fading tail
//  uv.y = 0.5 along centerline
// =============================================================================

uniform float uAlpha;
uniform vec3  uHeadColor;
uniform vec3  uTailColor;

varying vec2 vUv;

void main() {
  float along = vUv.x;
  float across = abs(vUv.y - 0.5) * 2.0;

  // Tapered width: sharper at tail, slightly fuller at glowing head
  float widthProfile = mix(0.28, 1.0, pow(along, 0.7));
  float core = exp(-pow(across / max(widthProfile, 0.05), 2.0) * 8.5);
  float tailFade = pow(along, 2.2) * (1.0 - smoothstep(0.94, 1.0, along));
  float headHotspot = exp(-pow((along - 0.92) * 14.0, 2.0)) * exp(-across * across * 6.0);

  vec3 color = mix(uTailColor, uHeadColor, pow(along, 1.4));
  color += vec3(1.0, 0.98, 0.92) * headHotspot * 2.2;

  float alpha = clamp((core * tailFade + headHotspot * 0.9) * uAlpha, 0.0, 1.0);
  if (alpha < 0.002) discard;

  gl_FragColor = vec4(color * (1.2 + headHotspot * 1.4), alpha);
}
