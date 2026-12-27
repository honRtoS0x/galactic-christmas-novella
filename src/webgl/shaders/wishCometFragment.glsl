varying float vLife;
varying vec3  vColor;

void main() {
  if (vLife <= 0.001) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(uv, uv);
  if (d2 > 1.0) discard;

  float d = sqrt(d2);
  float core = exp(-d2 * 11.0);
  float halo = exp(-d * 3.8) * 0.65;
  float shape = (core + halo) * (1.0 - smoothstep(0.82, 1.0, d));

  float alpha = clamp(shape * vLife, 0.0, 1.0);
  gl_FragColor = vec4(vColor * (0.85 + 1.15 * vLife), alpha);
}
