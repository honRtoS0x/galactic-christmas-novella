// =============================================================================
//  Galactic Christmas Novella — GPU Morphing Stardust Vertex Shader
//
//  ONE THREE.Points draw call, 7 vertex attributes, 5 states:
//    0 Galaxy (position) · 1 Tree (aTreePos) · 2 Photo Hologram (aPhotoPos)
//    3 Cosmic Heart (aHeartPos) · 4 Supernova (procedural, zero extra VRAM)
//
//  Every state is animated on the GPU; morphing uses a staggered wave driven
//  by aRandom.x + height, with curl-noise sand streams and a tangential vortex
//  at mid-flight. State selection is branchless (step-mask weights).
// =============================================================================

uniform float uTime;
uniform float uFlowTime;        // integrated in JS: runs faster while morphing
uniform float uPixelRatio;
uniform float uSize;
uniform float uMaxPointSize;
uniform float uTurbulence;
uniform float uNoiseScale;
uniform float uNoiseSpeed;
uniform float uSpinSpeed;
uniform vec3  uStarCenter;
uniform vec3  uHeartCenter;
uniform vec3  uPhotoCenter;
uniform float uAudioEnergy;     // reserved for AudioEngine

uniform float uStateFrom;
uniform float uStateTo;
uniform float uMorph;           // 0 → 1, tweened by GSAP
uniform float uMorphTurbulence;
uniform float uVortex;
uniform float uPhotoMix;        // global photo weight (point-size tightening)
uniform float uPhotoGain;
uniform float uSculptVariant;   // 0 = Cosmic Heart · 1 = 3D Infinity Lemniscate Ribbon
uniform float uSlot0SculptMode; // 0 = Galaxy · 1 = staged Heart · 2 = staged Infinity

uniform vec3  uMouse3D;
uniform float uMouseStrength;   // > 0 hover scatter · < 0 gravity well
uniform vec3  uViewDir;
uniform float uShockwaveRadius;
uniform float uShockwaveStrength;

// position = aGalaxyPos (shares the mandatory `position` slot)
attribute vec3 aTreePos;
attribute vec3 aHeartPos;
attribute vec3 aPhotoPos;
attribute vec4 aPhotoColor;     // u8 normalized: sRGB rgb + intensity/4
attribute vec4 aBaseColor;      // u8 normalized: sRGB rgb + intensity/4
attribute vec4 aRandom;         // x stagger · y size · z twinkle phase · w cluster type

varying vec3  vColor;
varying vec4  vParams;          // x alpha · y bokeh · z sparkle · w twinkle phase
varying float vTwinkleAmt;

const float PI = 3.14159265;
const float GALAXY_TILT = 0.42;
const vec3  GALAXY_CENTER = vec3(0.0, 0.6, 0.0);
const vec3  NOVA_CENTER = vec3(0.0, 0.3, 0.0);

// -----------------------------------------------------------------------------
//  3D simplex noise with analytic gradient (Gustavson / McEwan, MIT)
// -----------------------------------------------------------------------------
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoiseGrad(vec3 v, out vec3 gradient) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g  = step(x0.yzx, x0.xyz);
  vec3 l  = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j  = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 gx = x_ * ns.x + ns.yyyy;
  vec4 gy = y_ * ns.x + ns.yyyy;
  vec4 h  = 1.0 - abs(gx) - abs(gy);

  vec4 b0 = vec4(gx.xy, gy.xy);
  vec4 b1 = vec4(gx.zw, gy.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m  = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m;
  vec4 m4 = m2 * m2;
  vec4 pdotx = vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3));

  vec4 temp = m2 * m * pdotx;
  gradient  = -8.0 * (temp.x * x0 + temp.y * x1 + temp.z * x2 + temp.w * x3);
  gradient += m4.x * p0 + m4.y * p1 + m4.z * p2 + m4.w * p3;
  gradient *= 105.0;

  return 105.0 * dot(m4, pdotx);
}

vec3 curlNoise(vec3 p) {
  vec3 g1;
  vec3 g2;
  vec3 g3;
  snoiseGrad(p, g1);
  snoiseGrad(p + vec3(31.416, -47.853, 12.793), g2);
  snoiseGrad(p + vec3(-233.145, -113.408, -185.31), g3);
  return vec3(g3.y - g2.z, g1.z - g3.x, g2.x - g1.y);
}

// -----------------------------------------------------------------------------
//  Helpers
// -----------------------------------------------------------------------------
vec3 rotateX(vec3 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

vec3 rotateY(vec3 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

vec3 rotateZ(vec3 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

// 1.0 when s == k (states/types are exact small integers), else 0.0 — branchless.
float eqf(float s, float k) {
  return 1.0 - step(0.5, abs(s - k));
}

// -----------------------------------------------------------------------------
//  Animated states
// -----------------------------------------------------------------------------

// 0 — 5-arm logarithmic spiral galaxy: rigid trailing spin + soft disk ripple, tilted.
vec3 galaxyState(vec3 p) {
  float r = length(p.xz);
  float spin = uTime * 0.045 + sin(uTime * 0.21 + r * 0.18) * 0.03;
  vec3 q = rotateY(p, spin);
  q.y += sin(r * 0.6 - uTime * 0.7) * 0.05;
  return rotateX(q, GALAXY_TILT) + GALAXY_CENTER;
}

// 1 — Christmas tree: spiral rotation + swirl/breath, self-spinning star, Keplerian ring.
vec3 treeState(vec3 pos, float isStar, float isRing) {
  float starPulse = 1.0 + 0.035 * sin(uTime * 1.7);
  vec3 starPos = uStarCenter + rotateY((pos - uStarCenter) * starPulse, uTime * 0.45);

  float swirl   = sin(uTime * 0.35 + pos.y * 0.42) * 0.06;
  float breathe = 1.0 + 0.012 * sin(uTime * 0.8 + pos.y * 0.3);
  vec3 bodyPos  = rotateY(vec3(pos.x * breathe, pos.y, pos.z * breathe), uTime * uSpinSpeed + swirl);

  float ringR  = length(pos.xz);
  float omega  = 0.16 * pow(6.0 / max(ringR, 2.0), 1.5);
  vec3 ringPos = rotateY(pos, uTime * omega);

  float isBody = 1.0 - max(isStar, isRing);
  return bodyPos * isBody + starPos * isStar + ringPos * isRing;
}

// 2 — Photo hologram: gentle parallax sway + float; grains stay locked for crisp faces.
vec3 photoState(vec3 p) {
  vec3 local = p - uPhotoCenter;
  local = rotateY(local, sin(uTime * 0.35) * 0.14);
  local.y += sin(uTime * 0.8) * 0.06;
  return uPhotoCenter + local;
}

// 3a — Cosmic heart: lub-dub heartbeat + sway; ring particles orbit on a tilted plane.
vec3 heartState(vec3 p, float isRing) {
  float ph = fract(uTime * 1.1);
  float b1 = (ph - 0.12) * 11.0;
  float b2 = (ph - 0.34) * 11.0;
  float beat = exp(-b1 * b1) + 0.55 * exp(-b2 * b2);

  vec3 local = p - uHeartCenter;
  vec3 body  = rotateY(local * (1.0 + 0.06 * beat), sin(uTime * 0.3) * 0.35);
  vec3 orbit = rotateZ(rotateX(rotateY(local, uTime * 0.22), 0.42), 0.22);
  return uHeartCenter + mix(body, orbit, isRing);
}

// 3b — 3D Parametric Infinity Lemniscate Ribbon ("Vòng vô cực kỷ niệm").
vec3 infinityState(vec3 p, float isRing) {
  vec3 local = p - uHeartCenter;
  float breath = 1.0 + 0.028 * sin(uTime * 0.9 + local.x * 0.22);
  vec3 ribbon = rotateX(
    rotateY(local * breath, sin(uTime * 0.26) * 0.32),
    sin(uTime * 0.19) * 0.14
  );
  vec3 haloOrbit = rotateZ(rotateX(rotateY(local, -uTime * 0.18), 0.36), -0.18);
  return uHeartCenter + mix(ribbon, haloOrbit, isRing);
}

// 4 — Supernova: procedural explosive shell from aTreePos + aRandom (no extra attribute).
vec3 supernovaState(vec3 tree, float isStar) {
  float u1 = fract(aRandom.x * 12.9898 + aRandom.z * 78.233);
  float u2 = fract(aRandom.y * 39.3468 + aRandom.z * 11.135);
  float cz = u1 * 2.0 - 1.0;
  float sz = sqrt(max(0.0, 1.0 - cz * cz));
  float ang = u2 * 6.2831853;
  vec3 rnd = vec3(sz * cos(ang), cz, sz * sin(ang));

  vec3 dir = normalize((tree - NOVA_CENTER) * 0.12 + rnd + vec3(0.0, 1e-4, 0.0));
  float shell = fract(aRandom.z * 91.7 + aRandom.x * 3.1);
  float radius = 5.0 + 12.0 * pow(shell, 0.55);

  // Filamentary shock structure + slow breathing expansion.
  float fil = sin(dir.x * 9.0 + uTime * 0.2) * sin(dir.y * 11.0) * sin(dir.z * 7.0);
  radius *= (1.0 + 0.12 * fil) * (1.0 + 0.04 * sin(uTime * 0.6 + shell * 6.2831853));
  // Apex-star grains collapse into a blazing pulsar remnant.
  radius = mix(radius, 0.35 + shell * 1.1, isStar);

  // Swirl velocity: inner debris orbits faster.
  vec3 p = rotateY(dir * radius, uTime * (2.5 / radius) + radius * 0.08);
  return p + NOVA_CENTER;
}

vec3 pickVec3(vec4 w, float w4, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e) {
  return a * w.x + b * w.y + c * w.z + d * w.w + e * w4;
}

// -----------------------------------------------------------------------------
void main() {
  float cluster    = aRandom.w;
  float isOrnament = eqf(cluster, 3.0);
  float isShell    = eqf(cluster, 4.0);
  float isStar     = eqf(cluster, 5.0);
  float isRing     = eqf(cluster, 6.0);

  // --- Branchless state weights ---
  vec4  wFrom  = vec4(eqf(uStateFrom, 0.0), eqf(uStateFrom, 1.0), eqf(uStateFrom, 2.0), eqf(uStateFrom, 3.0));
  float wFrom4 = eqf(uStateFrom, 4.0);
  vec4  wTo    = vec4(eqf(uStateTo, 0.0), eqf(uStateTo, 1.0), eqf(uStateTo, 2.0), eqf(uStateTo, 3.0));
  float wTo4   = eqf(uStateTo, 4.0);

  float slot0IsGalaxy   = eqf(uSlot0SculptMode, 0.0);
  float slot0IsHeart    = eqf(uSlot0SculptMode, 1.0);
  float slot0IsInfinity = eqf(uSlot0SculptMode, 2.0);
  float isInfinity      = eqf(uSculptVariant, 1.0);

  vec3 sGalaxy = galaxyState(position) * slot0IsGalaxy
               + heartState(position, isRing) * slot0IsHeart
               + infinityState(position, isRing) * slot0IsInfinity;
  vec3 sTree   = treeState(aTreePos, isStar, isRing);
  vec3 sPhoto  = photoState(aPhotoPos);
  vec3 sHeart  = mix(heartState(aHeartPos, isRing), infinityState(aHeartPos, isRing), isInfinity);
  vec3 sNova   = supernovaState(aTreePos, isStar);

  vec3 fromPos = pickVec3(wFrom, wFrom4, sGalaxy, sTree, sPhoto, sHeart, sNova);
  vec3 toPos   = pickVec3(wTo, wTo4, sGalaxy, sTree, sPhoto, sHeart, sNova);

  // --- Staggered wave timing: grains peel off top-first like cosmic wind ---
  float h = clamp((fromPos.y + 8.0) / 18.0, 0.0, 1.0);
  float delay  = mix(aRandom.x * 0.42 + (1.0 - h) * 0.18, aRandom.x * 0.12, wTo4);
  float window = mix(0.4, 0.5, wTo4);
  float localT = smoothstep(delay, delay + window, uMorph);
  float mid    = sin(localT * PI);

  vec3 p = mix(fromPos, toPos, localT);

  // Tangential vortex + vertical lift during flight.
  p = rotateY(p, mid * uVortex * (0.6 + aRandom.x * 1.2));
  p.y += mid * (aRandom.z - 0.5) * 1.6;

  // --- Curl-noise sand physics: idle drift per state + strong mid-morph streams ---
  float treeTurb = mix(0.10, 0.22, isShell);
  treeTurb = mix(treeTurb, 0.035, isOrnament);
  treeTurb = mix(treeTurb, 0.012, isStar);
  treeTurb = mix(treeTurb, 0.16, isRing);
  vec4  idleTurb = vec4(0.09, treeTurb, 0.006, 0.06);
  float turbFrom = dot(wFrom, idleTurb) + wFrom4 * 0.2;
  float turbTo   = dot(wTo, idleTurb) + wTo4 * 0.2;
  float turb = mix(turbFrom, turbTo, localT) * uTurbulence * (1.0 + uAudioEnergy * 1.5)
             + mid * uMorphTurbulence * (0.6 + 0.4 * aRandom.x);

  vec3 flowCoord = p * uNoiseScale
                 + vec3(0.0, uFlowTime * uNoiseSpeed, uFlowTime * uNoiseSpeed * 0.6)
                 + aRandom.z * 0.15;
  p += curlNoise(flowCoord) * turb;

  // --- Mouse force field: hover sand ripple (+) / hold gravity vortex (−) ---
  vec3  toP    = p - uMouse3D;
  float dist   = length(toP);
  vec3  dirM   = toP / max(dist, 1e-3);
  float hover  = max(uMouseStrength, 0.0);
  float grav   = max(-uMouseStrength, 0.0);

  float hoverFall = exp(-dist * dist / 4.5);
  float ripple    = 0.5 + 0.5 * sin(dist * 4.0 - uTime * 7.0);
  p += dirM * hover * hoverFall * (0.55 + 0.45 * ripple) * (0.5 + 0.4 * aRandom.y);

  float pull = grav * exp(-dist * dist / 30.0);
  vec3  tangent = cross(uViewDir, dirM);
  p += (-dirM * min(dist * 0.82, 4.0) + tangent * min(dist, 3.0) * 0.9) * pull;

  // --- Apex Wish Impact Shockwave (golden stardust wave cascading from uStarCenter) ---
  vec3  fromStar = p - uStarCenter;
  float starDist = length(fromStar);
  float shockBand = (starDist - uShockwaveRadius) / 1.85;
  float shockWave = exp(-shockBand * shockBand) * uShockwaveStrength;
  p += (fromStar / max(starDist, 0.25)) * shockWave * 0.68;

  // --- Colour: base ↔ photo crossfade only through the hologram state ---
  vec3 baseLin  = pow(aBaseColor.rgb, vec3(2.2)) * (aBaseColor.a * 4.0);
  vec3 photoLin = pow(aPhotoColor.rgb, vec3(2.2)) * (aPhotoColor.a * 4.0 * uPhotoGain);
  float bright  = max(max(baseLin.r, baseLin.g), baseLin.b);
  float hueSeed = fract(aRandom.z * 7.31);

  vec3 heartLin = mix(vec3(1.0, 0.12, 0.28), vec3(1.0, 0.55, 0.65), hueSeed) * bright * 1.15;
  heartLin = mix(heartLin, baseLin, max(isRing, isOrnament * 0.6));

  vec3 infinityTone = mix(vec3(1.0, 0.78, 0.44), vec3(0.95, 0.58, 0.74), hueSeed);
  infinityTone = mix(infinityTone, vec3(0.56, 0.85, 1.0), step(0.72, hueSeed));
  vec3 infinityLin = mix(infinityTone * bright * 1.18, baseLin, isRing * 0.65);
  infinityLin = mix(infinityLin, vec3(1.0, 0.94, 0.82) * bright * 1.45, isStar);

  vec3 sculptLin = mix(heartLin, infinityLin, isInfinity);
  vec3 slot0Lin  = baseLin * slot0IsGalaxy + heartLin * slot0IsHeart + infinityLin * slot0IsInfinity;

  vec3 novaLin = mix(vec3(1.0, 0.72, 0.42), vec3(0.55, 0.72, 1.0), hueSeed) * bright * 1.3;
  novaLin = mix(novaLin, vec3(1.0, 0.95, 0.9) * bright * 1.6, isStar);

  vec3 colFrom = slot0Lin * wFrom.x + baseLin * wFrom.y + photoLin * wFrom.z + sculptLin * wFrom.w + novaLin * wFrom4;
  vec3 colTo   = slot0Lin * wTo.x   + baseLin * wTo.y   + photoLin * wTo.z   + sculptLin * wTo.w   + novaLin * wTo4;
  vec3 color   = mix(colFrom, colTo, localT);

  float photoLocal = mix(wFrom.z, wTo.z, localT);
  color *= 1.0 + photoLocal * 0.16 * sin(p.y * 14.0 - uTime * 2.4); // hologram scanlines
  color *= 1.0 + wTo4 * mid * 1.3;                                  // supernova ignition flash
  color += vec3(1.0, 0.82, 0.42) * shockWave * 2.25;                // golden wish shockwave glow

  // --- Projection + perspective size attenuation ---
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float depth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;

  float size = uSize * aRandom.y * uPixelRatio / max(depth, 0.1);
  size *= mix(1.0, 0.7, uPhotoMix);                 // tighter grains → crisp faces
  size *= 1.0 + mid * 0.3;                          // sand streams swell in flight
  size *= 1.0 + shockWave * 0.45;                   // wish shockwave shimmer
  size *= 1.0 + uAudioEnergy * 0.4 * max(isOrnament, isStar);

  float minSize = 1.25 * uPixelRatio;
  float clampedSize = max(size, minSize);
  float alpha = clamp((size * size) / (clampedSize * clampedSize), 0.0, 1.0);
  gl_PointSize = min(clampedSize, uMaxPointSize * uPixelRatio);

  float bokeh = smoothstep(14.0, 56.0, gl_PointSize / uPixelRatio);
  alpha *= mix(1.0, 0.32, bokeh);
  alpha *= smoothstep(0.6, 2.5, depth);

  vColor      = color;
  vParams     = vec4(alpha, bokeh, max(isStar, isOrnament) * (1.0 - photoLocal), aRandom.z);
  vTwinkleAmt = 1.0 - 0.85 * photoLocal;
}
