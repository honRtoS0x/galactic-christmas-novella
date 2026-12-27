uniform float uPixelRatio;

attribute float aSize;
attribute float aLife;
attribute vec3  aColor;

varying float vLife;
varying vec3  vColor;

void main() {
  vLife = aLife;
  vColor = aColor;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(-mvPosition.z, 0.1);
  float size = aSize * (0.35 + 0.65 * aLife) * uPixelRatio * (46.0 / depth);
  gl_PointSize = clamp(size, 0.0, 96.0 * uPixelRatio);
}
