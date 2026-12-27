// =============================================================================
//  Galactic Christmas Novella — Deep-Space Ambient Star Vertex Shader
//  Background stars live "at infinity": constant angular size, no attenuation.
// =============================================================================

uniform float uPixelRatio;
uniform float uSize;

attribute vec3  aColor;
attribute float aSize;
attribute float aRandom;

varying vec3  vColor;
varying float vRandom;
varying float vAlpha;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float size = uSize * aSize * uPixelRatio;
  float minSize = 1.0 * uPixelRatio;
  float clampedSize = max(size, minSize);

  gl_PointSize = clampedSize;
  vAlpha  = clamp((size * size) / (clampedSize * clampedSize), 0.0, 1.0);
  vColor  = aColor;
  vRandom = aRandom;
}
