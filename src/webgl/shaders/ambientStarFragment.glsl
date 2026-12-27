// =============================================================================
//  Galactic Christmas Novella — Deep-Space Ambient Star Fragment Shader
// =============================================================================

uniform float uTime;

varying vec3  vColor;
varying float vRandom;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(uv, uv);
  if (d2 > 1.0) discard;

  float shape = exp(-d2 * 9.0) + exp(-sqrt(d2) * 5.0) * 0.25;
  shape *= 1.0 - smoothstep(0.8, 1.0, sqrt(d2));

  float phase = vRandom * 6.2831853;
  float speed = 0.35 + fract(vRandom * 23.71) * 1.9;
  float twinkle = 0.6 + 0.4 * sin(uTime * speed + phase);

  gl_FragColor = vec4(vColor * twinkle, clamp(shape * vAlpha, 0.0, 1.0));
}
