// GLSL of the particle stage. Every particle knows its place in all the forms (random walk,
// portrait, cloud, streams, tangle, pipeline, race, road, account chart, Monte Carlo fan, career bars,
// terrain and portrait again) and the uniforms say how far it is between them.
// Positions are mixed in CSS pixels, so each form can keep its own camera.

const COMMON = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uTime;
/** Portrait image box: center and size. */
uniform vec4 uPort;
uniform float uDevelop;
uniform float uDissolve;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float smooth01(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

vec2 portraitPx(vec2 uv) { return uPort.xy + (uv - 0.5) * uPort.zw; }
/** 0 leaves first: from the back of the head to the face, grain by grain. */
float leaveOrder(vec2 uv) {
  float side = 1.0 - clamp((uv.x - 0.2) / 0.72, 0.0, 1.0);
  float wisp = vnoise(vec2(uv.x * 5.0, uv.y * 13.0 + uv.x * 6.0)) - 0.5;
  float grain = hash(floor(uv * vec2(430.0, 343.0)) + 7.0);
  return clamp(side * 0.6 + wisp * 0.24 + grain * grain * 0.3 + 0.08, 0.0, 1.0);
}
float gone(vec2 uv) { return smoothstep(0.0, 0.035, uDissolve * 1.25 - leaveOrder(uv)); }
/** How much of the photo is there: 1 photo, 0 only particles. */
float photoMask(vec2 uv) {
  float sweep = uv.x * 0.78 + vnoise(uv * 14.0) * 0.12;
  float shown = smoothstep(0.0, 0.14, uDevelop * 1.1 - sweep);
  return shown * (1.0 - gone(uv));
}
vec4 toClip(vec2 px) { return vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0); }
`;

export const PHOTO_VERT = /* glsl */ `${COMMON}
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = toClip(portraitPx(vUv));
}`;

export const PHOTO_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uPhoto;
uniform vec2 uFoot;
in vec2 vUv;
out vec4 color;
void main() {
  vec4 photo = texture(uPhoto, vUv);
  float mask = photoMask(vUv);
  // The crop at the bottom of the shirt melts into the page
  float foot = 1.0 - smoothstep(uFoot.x, uFoot.y, vUv.y);
  // Burning edge while the photo appears or leaves
  float front = mask * (1.0 - mask) * 4.0 * (1.0 - step(0.001, uDissolve));
  vec3 ember = mix(vec3(0.95, 0.66, 0.36), vec3(0.3, 0.72, 0.9), smoothstep(0.45, 0.62, vUv.x));
  vec3 rgb = photo.rgb * mask + ember * front * 0.5 * photo.a * (0.25 + dot(photo.rgb, vec3(0.6)));
  color = vec4(rgb, photo.a * mask) * foot;
}`;

/** Camera of the road and of the terrain. View: pixels per unit at distance 1, and the vanishing point. */
const DRIVE = /* glsl */ `
uniform vec3 uCamPos;
uniform mat3 uCamRot;
uniform vec3 uView;
uniform float uTruckZ;
uniform float uCarZ;

vec3 toView(vec3 world) { return uCamRot * (world - uCamPos); }
/** Depth from 0.3 to 200 m, for the bodies that hide the road. */
float depthOf(float z) { return 1.003 - 0.6009 / z; }
`;

export const SOLID_VERT = /* glsl */ `${COMMON}${DRIVE}
/** x, y, z and 1 for the car. */
layout(location = 0) in vec4 aBody;
out float vCar;
void main() {
  vCar = aBody.w;
  vec3 v = toView(aBody.xyz + vec3(0.0, 0.0, mix(uTruckZ, uCarZ, aBody.w)));
  vec2 origin = uView.yz / uRes * 2.0 - 1.0;
  gl_Position = vec4(origin.x * v.z + 2.0 * uView.x * v.x / uRes.x, -origin.y * v.z + 2.0 * uView.x * v.y / uRes.y, 1.003 * v.z - 0.6009, v.z);
}`;

export const SOLID_FRAG = /* glsl */ `#version 300 es
precision mediump float;
in float vCar;
/** Truck and car. */
uniform vec2 uBody;
out vec4 color;
void main() {
  float a = mix(uBody.x, uBody.y, vCar);
  if (a < 0.02) discard;
  color = vec4(vec3(0.016, 0.027, 0.043) * a, a);
}`;

export const POINT_VERT = /* glsl */ `${COMMON}${DRIVE}
layout(location = 0) in vec2 aUv;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec4 aSeed;
/** Filament (0..101, 34 per stream), place across its bundle (-1..1), place along it, Monte Carlo path. */
layout(location = 3) in vec4 aStream;
/** Place on a vehicle and its kind; kind 0: road. */
layout(location = 4) in vec4 aProp;
/** Place on the terrain and its light. */
layout(location = 5) in vec4 aLand;

uniform float uDpr;
uniform float uAlpha;
uniform float uStars;
uniform float uScale;
/** Scroll, in screens. */
uniform float uTravel;

/* Opening */
/** Wake of the pointer over the portrait: position and strength. */
uniform vec3 uWake[6];
uniform float uGrow;
uniform float uIntro;
uniform vec3 uJoin;
/** Shared trunk: y at the left, y at the node, x where it starts to rise, x where it settles. */
uniform vec4 uTrunk;
uniform float uNodeX;
/** Where each stream enters and the x where it joins the trunk. */
uniform vec3 uEntry[3];
uniform vec3 uTint[3];

/* Projects */
/** Center and half size of the drawing area. */
uniform vec4 uSlot;
uniform float uTangle;
uniform float uPipe;
uniform float uRace;
/** Weeks run so far. */
uniform float uWeeks;
uniform float uTunnel;
uniform float uUnroll;
/** Metres driven. */
uniform float uDriven;
/** How much of the truck the model misses. */
uniform float uGhost;
/** 1 with the camera inside the car. */
uniform float uInside;
/** Area without text, where the road is at full light: it comes in from .x to .y or from .z to .w. */
uniform vec4 uVeil;

/* FTMO account */
uniform float uAccount;
/** Chart: left, right, y of the profit target and y of the maximum loss. */
uniform vec4 uPlot;
/** Initial balance (0 at the maximum loss, 1 at the target), 1 if there is a target, 1 if there are trades. */
uniform vec3 uLevel;
/** Balance along the chart, in the same scale. */
uniform sampler2D uCurve;

/* Monte Carlo */
uniform float uFan;
/** One row per path; w: 1 if it fails. Two simulations and the way from one to the other. */
uniform sampler2D uPathsA;
uniform sampler2D uPathsB;
uniform float uBend;
/** Center, scale; yaw and pitch. */
uniform vec3 uFanCam;
uniform vec2 uFanRot;

/* Path */
const int BARS = 16;
uniform float uPath;
/** Where each bar starts and ends so far, y and whole length. */
uniform vec4 uBar[BARS];
/** Tone (0 technology, 1 markets), light, kind (0 done, 1 only the year is known, 2 to come, 3 current)
    and share of the particles up to this bar. */
uniform vec4 uLook[BARS];
/** Line that sweeps the axis: x, top, bottom and light. */
uniform vec4 uLine;
/** Radius of the bars. */
uniform float uThick;

/* Skills */
uniform float uLand;
/** Top of each peak (x, z), how much it is the current one, and stream whose tint it takes (3: none). */
uniform vec4 uPeak[4];

/* Contact */
uniform float uHome;

out vec4 vColor;

const float PI = 3.14159265;
const vec3 COOL = vec3(0.5, 0.78, 1.0);
const vec3 GOLD = vec3(0.97, 0.76, 0.36);
const vec3 RED = vec3(0.97, 0.42, 0.42);

/** A particle in one form. z: depth buffer, -1 in front of everything. */
struct Dot { vec2 px; float a; vec3 rgb; float size; float z; };

Dot blend(Dot a, Dot b, float t) {
  return Dot(mix(a.px, b.px, t), mix(a.a, b.a, t), mix(a.rgb, b.rgb, t), mix(a.size, b.size, t), mix(a.z, b.z, t));
}

/* Opening ------------------------------------------------------------------ */
const float WALKS = 46.0;

float brown(float x, float row) {
  float sum = 0.0, amp = 1.0;
  for (int i = 0; i < 6; i++) {
    sum += amp * (vnoise(vec2(x, row * 3.7 + float(i) * 11.0)) - 0.5);
    x *= 2.03;
    amp *= 0.68;
  }
  return sum;
}
float trunkY(float x) {
  return mix(uTrunk.x, uTrunk.y, smoothstep(uTrunk.z, uTrunk.w, x)) + sin(x * 7.0 + uTime * 0.22) * 0.012;
}
/** Center of a stream at x, in screen fractions. */
float streamY(int id, float x) {
  float y = trunkY(x);
  if (id > 0) {
    vec3 e = uEntry[id];
    float left = 1.0 - clamp((x - e.x) / (e.z - e.x), 0.0, 1.0);
    y += (e.y - trunkY(e.x)) * left * left * (1.0 + 0.6 * (1.0 - left));
  }
  return y;
}

/** Point of the background, which moves a little with the scroll. */
vec2 sky() {
  vec2 drift = vec2(sin(uTime * 0.11 + aSeed.w * 40.0), cos(uTime * 0.09 + aSeed.w * 70.0)) * 16.0;
  float close = 0.06 + 0.5 * pow(aSeed.z, 6.0);
  return uRes * (vec2(aSeed.x, fract(aSeed.y - uTravel * close)) * 1.16 - 0.08) + drift;
}
Dot star(float bright) {
  float lum = max(aColor.r, max(aColor.g, aColor.b));
  return Dot(sky(), (0.035 + 0.8 * bright) * uStars, mix(aColor / max(lum, 0.001), vec3(1.0), 0.35), 1.0 + 1.7 * bright, -1.0);
}

/** Grain of the portrait, visible where there is no photo. A few catch the light as the pointer goes
    by (uneven, so it has no outline), and some at the back of the head always leave with the wind. */
Dot grain() {
  vec2 px = portraitPx(aUv);
  float lum = max(aColor.r, max(aColor.g, aColor.b));
  float mask = photoMask(aUv);
  float glint = 0.0;
  float reach = uPort.w * (0.05 + 0.05 * vnoise(px * 0.03 + uTime * 0.25));
  for (int i = 0; i < 6; i++) {
    vec2 d = (px - uWake[i].xy) / reach;
    glint = max(glint, uWake[i].z * exp(-0.5 * dot(d, d)));
  }
  glint *= step(0.45, aSeed.x) * (0.55 + 0.45 * sin(uTime * (1.2 + 2.6 * aSeed.y) + aSeed.w * 40.0)) * mask * uDevelop;
  px += (aSeed.yz - 0.5) * 9.0 * glint;
  float stray = step(aSeed.w, 0.16) * smoothstep(0.52, 0.66, aUv.x) * uDevelop;
  float life = fract(uTime * (0.05 + 0.05 * aSeed.y) + aSeed.x);
  px += stray * vec2(life * (70.0 + 240.0 * aSeed.y), (aSeed.z - 0.62) * 120.0 * life + sin(life * 5.0 + aSeed.x * 40.0) * 9.0 * life);
  float a = (1.0 - mask) * 0.62 + glint * (0.6 + 0.9 * aSeed.z) * mix(1.7, 0.6, smoothstep(0.35, 0.9, lum)) + stray * sin(life * PI) * 0.85;
  return Dot(px, a, mix(aColor, mix(aColor / max(lum, 0.001), vec3(1.0), 0.2), 0.6 * glint), 1.3 + 0.5 * glint, -1.0);
}

Dot opening(float along, float bright) {
  vec2 uv = aUv;
  float lum = max(aColor.r, max(aColor.g, aColor.b));

  // 1) Random walks that open from one point, as in a simulation
  float row = floor((uv.y * 0.75 + aSeed.y * 0.25) * WALKS);
  float wx = clamp((uv.x - 0.2) * 1.4 * 0.72 + aSeed.x * 0.28, 0.0, 1.0);
  float open = sqrt(wx);
  vec2 walk = uRes * vec2(wx * 1.08 - 0.04, 0.52 + (hash(vec2(row, 3.0)) - 0.5) * 0.62 * wx + brown(wx * 3.6, row) * 0.46 * open);

  // 2) Portrait
  Dot face = grain();

  // 3) Cloud
  Dot cloud = star(bright);

  // 4) Stream towards the point where the three meet
  int id = int(aStream.x / 34.0);
  vec3 entry = uEntry[id];
  float sx = mix(entry.x, uNodeX, along);
  float unit = min(uRes.x, uRes.y * 1.4);
  float joined = id == 0 ? smoothstep(uEntry[1].x, uEntry[1].z, sx) : smoothstep(entry.x, entry.z, sx);
  float settle = 1.0 - smoothstep(uNodeX - 0.13, uNodeX, sx);
  vec2 here = vec2(sx, streamY(id, sx)) * uRes;
  vec2 next = vec2(sx + 0.004, streamY(id, sx + 0.004)) * uRes;
  vec2 dir = normalize(next - here);
  vec2 normal = vec2(-dir.y, dir.x);
  float turn = float(id) * 2.0944 + sx * 17.0 - uTime * 0.12;
  float spread = mix(0.056, 0.0115, joined) * (0.35 + 0.65 * settle);
  float ripple = 1.0 + 0.45 * sin(sx * 13.0 + aStream.y * 6.0 + uTime * 0.35) * (1.0 - 0.6 * joined);
  vec2 stream = here + normal * unit * (cos(turn) * 0.03 * joined * settle + aStream.y * spread * ripple);
  float near = mix(aStream.y * 0.4, sin(turn), joined * settle);

  // How far this particle is between forms
  float order = leaveOrder(uv);
  float tFace = smooth01((uIntro * 1.6 - (uv.x * 0.45 + aSeed.w * 0.15)) / 1.0);
  float tCloud = clamp((uDissolve * 1.7 - order * 1.36) / 0.45, 0.0, 1.0);
  float tStream = smooth01((uJoin[id] * 1.55 - along) / 0.55);

  vec2 px = mix(walk, face.px, tFace);
  // The wind takes them slowly at first, in wisps, and then spreads them
  float wind = tCloud * tCloud * (1.0 - tCloud) * 6.75;
  vec2 gust = vec2(0.34 + 0.3 * aSeed.y, (vnoise(vec2(uv.y * 6.0, uv.x * 3.0 + uTime * 0.12)) - 0.6) * 0.95) * uPort.w;
  px = mix(px, cloud.px, smooth01(tCloud * tCloud)) + gust * wind * (0.35 + 0.65 * aSeed.z);
  px = mix(px, stream, tStream);
  px += normal * sin(tStream * PI) * (aSeed.y - 0.5) * 120.0;

  // Look of each form
  float drawn = smoothstep(0.0, 0.05, uGrow * 1.08 - wx);
  float aWalk = drawn * (0.16 + 0.6 * step(0.6, hash(vec2(row, 9.0)))) * (0.4 + 0.6 * aSeed.z);
  float aStreamA = (0.22 + 0.55 * bright + 0.16 * near) * smoothstep(0.0, 0.05, along) * mix(1.05, 1.25, joined);

  vec3 streamTint = mix(uTint[id], aColor / max(lum, 0.001), 0.22);
  vec3 rgb = mix(mix(vec3(0.75, 0.87, 1.0), COOL, aSeed.x), face.rgb, tFace);
  rgb = mix(rgb, cloud.rgb, tCloud);
  rgb = mix(rgb, streamTint, tStream);

  float alpha = mix(mix(mix(aWalk, face.a, tFace), cloud.a, tCloud), aStreamA, tStream);
  // Lit while they travel
  alpha += (0.5 * (1.0 - tCloud) * smoothstep(0.0, 0.04, tCloud) + 0.12 * sin(tStream * PI)) * (0.4 + 0.6 * aSeed.x);

  float size = mix(mix(1.25, face.size, tFace), cloud.size, tCloud);
  size = mix(size, 1.15 + 0.35 * near + 0.7 * bright, tStream);
  return Dot(px, alpha, rgb, size, -1.0);
}

/* Projects: master's thesis ------------------------------------------------- */
/** Models run ad hoc: every cable goes its own way. */
Dot tangle(float along, float bright) {
  float cable = floor(aStream.x / 8.5);
  float h1 = hash(vec2(cable, 1.7)), h2 = hash(vec2(cable, 5.3)), h3 = hash(vec2(cable, 9.1));
  float u = along;
  float own = (hash(vec2(aStream.x, 2.2)) - 0.5);
  float x = (u * 2.0 - 1.0) * (0.62 + 0.36 * h1) + 0.3 * sin(u * (7.0 + 9.0 * h2) + h3 * 6.3 + uTime * 0.1);
  float y = (h2 * 1.5 - 0.75) * 0.8 + (vnoise(vec2(u * 3.2 + h1 * 20.0, cable + uTime * 0.05)) - 0.5) * 1.5 + 0.26 * cos(u * (9.0 + 9.0 * h1) + h2 * 6.3);
  vec2 loose = vec2(vnoise(vec2(u * 5.0, aStream.x)), vnoise(vec2(u * 5.0 + 40.0, aStream.x))) - 0.5;
  vec2 px = uSlot.xy + vec2(x, y * 0.86) * uSlot.zw + (own * 26.0 + loose * 34.0);
  float ends = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
  // Dead ends: some runs stop half way
  float cut = 1.0 - step(0.62 + 0.38 * h3, u) * 0.85;
  vec3 tint = mix(uTint[int(mod(cable, 3.0))], vec3(0.8, 0.84, 0.9), 0.35);
  return Dot(px, (0.34 + 0.6 * bright) * ends * cut, tint, 1.15 + 0.8 * bright, -1.0);
}

float beadAt(float x) {
  float sum = 0.0;
  for (int i = 0; i < 5; i++) {
    float d = x - (float(i) * 0.5 - 1.0) * 0.8333;
    sum += exp(-d * d * 60.0);
  }
  return sum;
}
/** The same particles cover more pixels in a larger drawing. */
float fill() { return clamp(uSlot.z / 240.0, 1.0, 1.8); }
/** One pipeline for every model, with a bead per stage of the platform. */
Dot pipe(float along, float bright) {
  float ringed = step(aSeed.w, 0.42);
  float u = mix(along, (floor(along * 74.0) + 0.5) / 74.0, ringed);
  float angle = mix(aStream.x / 102.0, aSeed.x, ringed) * 2.0 * PI + uTime * 0.12;
  float x = u * 2.0 - 1.0;
  float bead = beadAt(x);
  float radius = (0.075 + 0.2 * bead) * uSlot.z * 0.85;
  float front = sin(angle);
  vec2 px = uSlot.xy + vec2(x * 0.94 * uSlot.z + front * radius * 0.26, cos(angle) * radius);
  float pulse = exp(-pow((x - (fract(uTime * 0.16) * 2.6 - 1.3)) * 7.0, 2.0));
  vec3 rgb = mix(mix(COOL, vec3(0.85, 0.93, 1.0), bead * 0.4), GOLD, pulse);
  return Dot(px, (0.24 + 0.45 * bright) * fill() * (0.5 + 0.5 * front) + pulse * 0.26 * (0.5 + 0.5 * front), rgb, 1.05 + 0.5 * bright + 0.3 * pulse, -1.0);
}

/** Both runs at the same scale: 4 months, 3 weeks. */
Dot race(float along, float bright) {
  float second = step(hash(vec2(aStream.x, 4.4)), 0.2);
  float total = mix(17.4, 3.0, second);
  float done = min(uWeeks, total);
  float full = 1.88 * uSlot.z;
  float len = max(done / 17.4, 0.004) * full;
  float x = along * len;
  float angle = aStream.x * 2.39996 + uTime * 0.5;
  float front = sin(angle);
  float radius = min(26.0, uSlot.w * 0.12) * (1.0 + 0.16 * sin(x * 0.045 - uTime * 2.0 * (1.0 - step(total, uWeeks))));
  // Rounded ends
  float tip = min(x, len - x);
  radius *= sqrt(clamp(tip / 16.0, 0.0, 1.0));
  vec2 px = vec2(uSlot.x - full * 0.5 + x, uSlot.y + mix(-0.3, 0.34, second) * uSlot.w + cos(angle) * radius);
  float finished = smoothstep(total - 0.5, total, uWeeks);
  float head = exp(-(len - x) / 26.0) * (1.0 - finished);
  // The same light whatever the length
  float density = mix(0.95, 0.4, second) * clamp(300.0 / (len + 60.0), 0.44, 1.0);
  vec3 rgb = mix(mix(COOL, GOLD, second), vec3(1.0), head * 0.8);
  return Dot(px, density * fill() * (1.0 + 0.35 * finished) * (0.2 + 0.5 * bright) * (0.5 + 0.5 * front) + head * 0.35, rgb, 1.1 + 0.4 * bright + head, -1.0);
}

/* Projects: bachelor's thesis ------------------------------------------------ */
const float SHEET = 16.0;
/** Middle of the road, seen from the lane of the car. */
const float MIDDLE = -1.8;

Dot drive(float bright) {
  float kind = aProp.w;
  // The road is the pipeline cut open: lines along it, and across an arc that flattens
  float loop_ = mix(27.0, 126.0, step(0.42, aSeed.x));
  float along = aStream.z * loop_;
  float across, lit;
  vec3 rgb = COOL;
  if (aSeed.y < 0.13) {
    along = floor(along / 9.0) * 9.0 + aSeed.w * 3.4;
    across = (aSeed.z - 0.5) * 0.16;
    lit = 0.95;
    rgb = vec3(1.0);
  } else if (aSeed.y < 0.34) {
    across = (aSeed.w < 0.5 ? -3.75 : 3.75) + (aSeed.z - 0.5) * 0.14;
    lit = 0.62;
    rgb = vec3(0.86, 0.94, 1.0);
  } else {
    across = (aStream.x / 101.0 - 0.5) * SHEET + (aSeed.z - 0.5) * 0.03;
    lit = 0.32 + 0.4 * bright;
  }
  float curl = 1.0 - uUnroll;
  vec2 cross_ = vec2(across, 0.0);
  if (curl > 0.004) {
    float r = SHEET / (2.0 * PI) / curl;
    cross_ = vec2(sin(across / r) * r, r * (1.0 - cos(across / r)));
  }
  vec3 road = vec3(cross_.x + MIDDLE * uUnroll, cross_.y, mod(along - uDriven, loop_) - 17.0);
  vec3 world = road;
  float a = lit;
  float size = 1.25;

  if (kind > 0.5) {
    bool truck = kind < 3.5;
    float isRed = step(2.5, kind) * step(kind, 3.5) + step(5.5, kind);
    bool isLine = abs(kind - 1.0) < 0.5 || abs(kind - 4.0) < 0.5;
    vec3 body = aProp.xyz + vec3(0.0, 0.0, truck ? uTruckZ : uCarZ);
    float arrive = smooth01((uUnroll * 1.5 - aSeed.z * 0.5) / 1.0);
    float ab = isRed > 0.5 ? 0.85 : isLine ? 0.68 : 0.3 + 0.4 * bright;
    vec3 cb = isRed > 0.5 ? RED : isLine ? vec3(0.72, 0.88, 1.0) : COOL;
    if (truck) {
      // Missed by the model: it comes apart like the portrait, except for a faint outline
      float stay = step(aSeed.z, 0.16) * (isLine ? 1.0 : 0.0);
      float g = smooth01((uGhost * 1.7 - (0.7 - body.y * 0.12 + aSeed.y * 0.3)) / 0.7);
      vec3 blow = vec3((aSeed.x - 0.5) * 4.0, 1.2 + aSeed.w * 3.5, 3.0 + aSeed.z * 9.0);
      body += blow * g * g * (1.0 - stay);
      ab = mix(ab + 0.35 * sin(g * PI), stay * 0.3, g);
      cb = mix(cb, RED, sin(g * PI) * 0.8 + 0.5 * g);
    } else {
      ab *= (1.0 - uInside) * (isRed > 0.5 ? 1.0 : 0.85);
    }
    world = mix(road, body, arrive);
    a = mix(a, ab, arrive);
    rgb = mix(rgb, cb, arrive);
    size = mix(size, isRed > 0.5 ? 1.7 : 1.15, arrive);
  }

  vec3 v = toView(world);
  float z = max(v.z, 0.31);
  vec2 px = uView.yz + vec2(v.x, -v.y) * uView.x / z;
  float seen = smoothstep(0.35, 1.6, v.z) * exp(-max(v.z - 6.0, 0.0) / 42.0);
  size *= clamp(11.0 / z, 0.75, 2.6);
  return Dot(px, a * seen, rgb, size, depthOf(z) - 0.0012);
}

/* Track record ---------------------------------------------------------------- */
float balanceAt(float u) {
  int last = textureSize(uCurve, 0).x - 1;
  float col = u * float(last);
  int c0 = min(int(col), last - 1);
  return mix(texelFetch(uCurve, ivec2(c0, 0), 0).r, texelFetch(uCurve, ivec2(c0 + 1, 0), 0).r, col - float(c0));
}
/** The road becomes the chart of the account: its edges are the limits; its dashes, the initial
    balance; and the vehicles, the balance curve. */
Dot account(float bright) {
  float u = aStream.z, y;
  float blur = aSeed.x + aSeed.w + fract(aSeed.x * 7.0 + aSeed.w * 3.0) - 1.5;
  vec2 off = vec2(0.0);
  vec3 rgb = COOL;
  float a, size = 1.1 + 0.5 * bright;
  if (aProp.w > 0.5 && uLevel.z > 0.5) {
    y = balanceAt(u);
    if (aSeed.z < 0.45) {
      // Shade between the curve and the initial balance
      y = mix(uLevel.x, y, aSeed.y);
      a = 0.2 * aSeed.y + 0.25 * bright;
    } else {
      off.y = blur * 5.0;
      a = 0.6 * exp(-blur * blur * 3.0);
      rgb = mix(COOL, vec3(1.0), 0.35);
    }
  } else if (aProp.w > 0.5 && aSeed.z < 0.3) {
    // No trades yet: only the starting point
    float r = aSeed.x * aSeed.x;
    float turn = aSeed.w * 2.0 * PI + uTime * 0.3 * (1.0 - r);
    u = 0.0;
    y = uLevel.x;
    off = vec2(cos(turn), sin(turn)) * r * 34.0;
    a = 0.75 * (1.0 - r) * (0.75 + 0.25 * sin(uTime * 1.6));
    rgb = mix(vec3(1.0), COOL, r);
  } else if (aProp.w < 0.5 && aSeed.y < 0.13) {
    u = (floor(u * 60.0) + aSeed.w * 0.45) / 60.0;
    y = uLevel.x;
    off.y = blur * 1.2;
    a = 0.4;
    rgb = vec3(0.85, 0.92, 1.0);
  } else if (aProp.w < 0.5 && aSeed.y < 0.34) {
    bool loss = aSeed.w < 0.5;
    y = loss ? 0.0 : 1.0;
    off.y = blur * 2.4;
    a = (0.5 + 0.5 * bright) * (loss ? 1.0 : uLevel.y);
    rgb = loss ? RED : COOL;
  } else {
    // Room between the limits
    u = fract(u + uTime * 0.004);
    y = (aStream.x + 0.5) / 102.0;
    float far = y > uLevel.x ? (y - uLevel.x) / (1.0 - uLevel.x) : (uLevel.x - y) / uLevel.x;
    a = (0.09 + 0.26 * far * far) * (0.5 + bright) * (y > uLevel.x ? uLevel.y : 1.0);
    rgb = mix(COOL, RED, step(y, uLevel.x) * min(1.0, far * 1.6));
    size = 1.0;
  }
  a *= smoothstep(0.0, 0.01, u) * 0.7 + 0.3;
  vec2 px = vec2(mix(uPlot.x, uPlot.y, u), mix(uPlot.w, uPlot.z, y)) + off;
  return Dot(px, a, rgb, size, -1.0);
}

vec4 pathAt(sampler2D paths, float along) {
  ivec2 last = textureSize(paths, 0) - 1;
  float col = along * float(last.x);
  int c0 = min(int(col), last.x - 1);
  int row = int(aStream.w + 0.5);
  return mix(texelFetch(paths, ivec2(c0, row), 0), texelFetch(paths, ivec2(c0 + 1, row), 0), col - float(c0));
}
Dot fan(float along, float bright) {
  // Some wait at the end, where the outcome is
  float landed = step(aSeed.w, 0.05);
  float u = mix(along, 1.0, landed);
  vec4 f = mix(pathAt(uPathsA, u), pathAt(uPathsB, u), uBend);
  float cy = cos(uFanRot.x), sy = sin(uFanRot.x), cp = cos(uFanRot.y), sp = sin(uFanRot.y);
  vec2 r = vec2(f.x * cy - f.z * sy, f.x * sy + f.z * cy);
  float fz = f.y * sp + r.y * cp;
  vec2 px = uFanCam.xy + vec2(r.x, f.y * cp - r.y * sp) * uFanCam.z * 4.2 / (4.2 - fz * 0.65);
  px += landed * vec2(aSeed.x - 0.5, aSeed.y - 0.5) * 5.0;
  float a = (0.17 + 0.6 * bright) * (0.3 + 0.7 * u) * smoothstep(0.0, 0.04, u) * (0.75 + 0.25 * fz);
  return Dot(px, mix(a, 0.55, landed), mix(COOL, RED, f.w), 1.05 + 0.8 * bright, -1.0);
}

/* Path --------------------------------------------------------------------------- */
/** Every stage is a tube of its real length. Until its year comes, its particles wait in the line. */
Dot career(float along, float bright) {
  if (aSeed.w > 0.93) return star(bright);
  float pick = fract(aSeed.x * 61.7 + aSeed.y * 17.3);
  int k = 0;
  while (k < BARS && pick >= uLook[k].w) k++;
  float y = mix(uLine.y, uLine.z, fract(aStream.z + uTime * 0.02 * (aSeed.y - 0.5)));
  Dot line = Dot(vec2(uLine.x + (aSeed.x + aSeed.w - 1.0) * 4.0, y), uLine.w * (0.4 + bright), vec3(0.85, 0.93, 1.0), 1.1 + 0.8 * bright, -1.0);
  if (k == BARS) return line;

  vec4 bar = uBar[k], look = uLook[k];
  float len = bar.y - bar.x;
  if (len < 0.5) return line;
  float x, a, size;
  vec2 off;
  if (look.z > 0.5 && look.z < 2.5) {
    // Without exact dates: a row of dots
    float cell = 12.0;
    x = (floor(along * len / cell) + 0.5) * cell + (aSeed.y - 0.5) * 3.0;
    off = vec2(0.0, (aStream.y * 0.5 + aSeed.x - 0.5) * 2.4);
    a = step(x, len) * (look.z > 1.5 ? 0.9 - 0.7 * x / len : 0.8) * 0.26;
    size = 1.25;
  } else {
    x = along * len;
    float angle = aStream.x * 2.39996 + uTime * 0.4;
    float front = 0.5 + 0.5 * sin(angle);
    float r = uThick * (1.0 + 0.16 * sin(x * 0.045 - uTime * 1.5 + float(k) * 2.0));
    r *= sqrt(clamp(min(x, len - x) / uThick, 0.0, 1.0));
    off = vec2(0.0, cos(angle) * r);
    a = (0.24 + 0.55 * bright) * (0.35 + 0.65 * front);
    size = 1.1 + 0.4 * bright;
    if (look.z > 2.5 && aSeed.z < 0.05) {
      // The current one goes on
      float life = fract(uTime * (0.1 + 0.1 * aSeed.x) + aSeed.y);
      x = len + life * 46.0;
      off.y = (aSeed.w - 0.45) * 26.0 * life;
      a = 0.8 * (1.0 - life);
    }
  }
  vec3 rgb = mix(COOL, GOLD, abs(look.x - 0.5) < 0.1 ? smoothstep(0.1, 0.9, x / max(len, 1.0)) : look.x);
  Dot tube = Dot(vec2(bar.x + x, bar.z) + off, a * look.y, rgb, size, -1.0);
  return blend(line, tube, smooth01(len / min(60.0, bar.w * 0.8) * 1.4 - aSeed.y * 0.4));
}

/* Skills -------------------------------------------------------------------------- */
Dot land(float bright) {
  if (aSeed.w > 0.95) return star(bright);
  vec3 v = toView(aLand.xyz);
  float z = max(v.z, 0.31);
  vec2 px = uView.yz + vec2(v.x, -v.y) * uView.x / z;
  vec3 rgb = vec3(0.46, 0.62, 0.8);
  float near = 0.0, total = 0.001;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = aLand.xz - uPeak[i].xy;
    float w = exp(-dot(d, d) * 0.1);
    sum += w * (uPeak[i].w > 2.5 ? vec3(0.78, 0.8, 0.98) : uTint[int(uPeak[i].w)]);
    total += w;
    near += w * uPeak[i].z;
  }
  rgb = mix(rgb, sum / total, smoothstep(0.05, 0.5, total));
  // Light that climbs the current peak
  float climb = exp(-pow((aLand.y - fract(uTime * 0.14) * 7.5) * 1.6, 2.0)) * near;
  float edge = 1.0 - smoothstep(9.0, 13.5, length(aLand.xz - vec2(0.0, 2.0)));
  float seen = smoothstep(0.35, 1.6, v.z) * exp(-max(v.z - 9.0, 0.0) / 17.0) * edge;
  float a = aLand.w * (0.95 + 0.6 * bright + 0.75 * near + 0.9 * climb) * seen;
  rgb = mix(rgb, vec3(1.0), 0.35 * climb + 0.15 * step(0.9, aLand.w));
  return Dot(px, a, rgb, clamp(11.0 / z, 0.8, 1.9) * (1.2 + 0.25 * near + 0.4 * bright), depthOf(z) - 0.0012);
}

void main() {
  float bright = pow(aSeed.z, 10.0);
  float along = fract(aStream.z + uTime * (0.012 + 0.016 * aSeed.z));
  vec2 stir = vec2(aSeed.x, aSeed.y) - 0.5;

  Dot p = Dot(vec2(-99.0), 0.0, vec3(0.0), 1.0, -1.0);
  if (uTangle < 1.0) p = opening(along, bright);
  if (uTangle > 0.0 && uPipe < 1.0) {
    float t = smooth01((uTangle * 1.5 - (1.0 - along) * 0.5) / 1.0);
    p = blend(p, tangle(along, bright), t);
    p.px += stir * sin(t * PI) * 60.0;
  }
  if (uPipe > 0.0 && uRace < 1.0) {
    float t = smooth01((uPipe * 1.5 - along * 0.5) / 1.0);
    p = blend(p, pipe(along, bright), t);
  }
  if (uRace > 0.0 && uTunnel < 1.0 && uAccount < 1.0 && uPath < 1.0) {
    float t = smooth01((uRace * 1.35 - aSeed.y * 0.35) / 1.0);
    p = blend(p, race(along, bright), t);
  }
  if (uTunnel > 0.0 && uAccount < 1.0 && uPath < 1.0) {
    Dot d = drive(bright);
    float veil = max(smooth01((d.px.x - uVeil.x) / (uVeil.y - uVeil.x)), smooth01((d.px.y - uVeil.z) / (uVeil.w - uVeil.z)));
    d.a *= mix(0.16, 1.0, veil);
    float t = smooth01((uTunnel * 1.5 - aSeed.y * 0.5) / 1.0);
    p = blend(p, d, t * t);
  }
  if (uAccount > 0.0 && uFan < 1.0 && uPath < 1.0) {
    float t = smooth01((uAccount * 1.6 - aStream.z * 0.45 - aSeed.y * 0.15) / 1.0);
    p = blend(p, account(bright), t);
  }
  if (uFan > 0.0 && uPath < 1.0) {
    float t = smooth01((uFan * 1.5 - (1.0 - along) * 0.5) / 1.0);
    p = blend(p, fan(along, bright), t);
  }
  if (uPath > 0.0 && uLand < 1.0) {
    float t = smooth01((uPath * 1.5 - aSeed.y * 0.5) / 1.0);
    p = blend(p, career(along, bright), t);
  }
  if (uLand > 0.0 && uHome < 1.0) {
    Dot d = land(bright);
    float veil = max(smooth01((d.px.x - uVeil.x) / (uVeil.y - uVeil.x)), smooth01((d.px.y - uVeil.z) / (uVeil.w - uVeil.z)));
    d.a *= mix(0.2, 1.0, veil);
    float t = smooth01((uLand * 1.5 - aSeed.y * 0.5) / 1.0);
    p = blend(p, d, t);
    p.px += stir * sin(t * PI) * 90.0;
  }
  if (uHome > 0.0) {
    // The face comes first and the back of the head, last
    float t = smooth01((uHome * 1.55 - (1.0 - leaveOrder(aUv)) * 0.55) / 1.0);
    p = blend(p, grain(), t);
    p.px += stir * sin(t * PI) * 70.0;
  }

  vColor = vec4(p.rgb, p.a * uAlpha);
  gl_Position = toClip(p.px);
  gl_Position.z = p.z;
  gl_PointSize = max(1.0, p.size * uDpr * uScale);
}`;

export const POINT_FRAG = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = vColor.a * (1.0 - smoothstep(0.32, 0.54, d));
  // Additive: light over the page, without covering what is behind
  color = vec4(vColor.rgb * a, a * 0.25);
}`;
