// Cutline hero: "The loaded bar". Raw WebGL2, no imports, no assets.
// World: 1 unit = one plate radius. The bar lies along +X (sleeve tip towards the viewer), the floor is y = 0, the bar axis is y = 1.
const IDS = ['train', 'food', 'steps', 'sleep', 'weigh'];
const HEX = ['#ec5f3c', '#e8a92c', '#2fb277', '#8f6ee6', '#3a97e4'];
const HALF = .135, SLOT = HALF * 2 + .006, END = 1.80, FOV = Math.tan(10.5 * Math.PI / 180), YAW = .74, PITCH = .135, WALL = 3.4;

// ---------------------------------------------------------------- light: a few moods for each look, chosen by the hour
// [hour, wall top, wall middle, floor, uplight gel, key light, edge light]
const MOOD = {
  light: [
    [7.5, '#fde4e2', '#f0738f', '#ffb79f', '#ffc24d', [1.04, .95, .87], [1, .62, .52]],
    [10.25, '#dcebff', '#5596f4', '#b0d2ff', '#ffb866', [1.03, 1, .95], [.8, .85, 1]],
    [13, '#d3f4f5', '#1fb9d2', '#93e2e2', '#fff08a', [1.03, 1.02, .98], [.62, 1, .95]],
    [16, '#f1e4ff', '#a978f2', '#dcc2ff', '#ffd955', [1.05, .98, .92], [1, .7, .9]],
    [18.5, '#ffe4cc', '#ff7d4d', '#ffb98f', '#ff3f7a', [1.06, .92, .78], [1, .5, .45]],
    [20.25, '#ffe1f1', '#ee62ae', '#ffb4d9', '#5fd0ff', [1.03, .95, .95], [1, .6, .9]],
    [22, '#dfe3ff', '#7384f2', '#b3baff', '#62f0dc', [.97, .98, 1.04], [.6, .72, 1]],
  ],
  dark: [
    [7.5, '#10283a', '#186b7c', '#123c4c', '#ff9560', [1.05, .94, .84], [1, .58, .4]],
    [13, '#07272f', '#0a6c69', '#0a4446', '#ffcf5c', [1.02, 1, .95], [.5, 1, .85]],
    [16, '#0b1a42', '#2458cc', '#142b6c', '#ffb44a', [1.04, .97, .9], [.5, .75, 1]],
    [18.5, '#26102f', '#a3215c', '#451239', '#ff7434', [1.06, .9, .8], [1, .42, .3]],
    [20.25, '#180f3c', '#6b2ab6', '#2b1657', '#ff62bd', [1.02, .94, .96], [1, .45, .8]],
    [22, '#0f1340', '#3a34bd', '#1a1a5a', '#22cdf0', [.96, .97, 1.05], [.3, .78, 1]],
  ],
};
const WARM = { light: ['#fff0d2', '#ffb43c', '#ffd592', '#fff3b0'], dark: ['#2c0a1e', '#a8410f', '#5c1e0d', '#ffc64a'] };
const PAGE = { light: '#f4f5f7', dark: '#0c1016' };
const lin = (h, k) => { const v = parseInt(h.slice(1 + k * 2, 3 + k * 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
for (const k in MOOD) MOOD[k] = MOOD[k].map(m => { const o = new Float32Array(19); o[18] = m[0]; for (let c = 0; c < 3; c++) { for (let j = 0; j < 4; j++) o[j * 3 + c] = lin(m[j + 1], c); o[12 + c] = m[5][c]; o[15 + c] = m[6][c]; } return o; });
for (const k in WARM) WARM[k] = Float32Array.from({ length: 12 }, (_, i) => lin(WARM[k][i / 3 | 0], i % 3)); for (const k in PAGE) PAGE[k] = Float32Array.from({ length: 3 }, (_, i) => lin(PAGE[k], i));
const WIN_KEY = [1.08, 1, .90], WIN_RIM = [1, .62, .25], WIN_HIT = [1, .6, .2];

// ---------------------------------------------------------------- shaders
const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec3 uCam; uniform vec4 uD[5]; uniform vec4 uC[5]; uniform vec3 uL[8];
uniform vec4 uS; // sleeve tip x, bar height, all-done warmth, dark look
uniform vec4 uW; // wall centre x, slat pitch, days lit, light level
#define TOP uL[0]
#define MID uL[1]
#define FLR uL[2]
#define GEL uL[3]
#define KEY uL[4]
#define RIM uL[5]
#define PAGE uL[6]
#define HIT uL[7]
#define H ${HALF.toFixed(4)}
#define WZ ${WALL.toFixed(3)}
const vec3 LD = vec3(.5587, .6796, .4754);
float sat(float x){ return clamp(x, 0., 1.); }
float bx(vec2 p, vec2 b, float s){ vec2 d = smoothstep(b + s, b - s, abs(p)); return d.x * d.y; }
vec3 safe(vec3 d){ if (abs(d.x) < 2e-3) d.x = d.x < 0. ? -2e-3 : 2e-3; return d; }
// the lamps and the room, as seen in a reflection. r = softness
vec3 env(vec3 d, float r){
  float dk = uS.w, s = .03 + r;
  vec3 wall = mix(MID, TOP, smoothstep(0., .75, d.y)) * mix(.50, .5, dk);
  vec3 c = mix(FLR * mix(.42, .40, dk), wall, smoothstep(-.10 - r * .6, .08 + r * .6, d.y));
  c *= mix(1., .16, smoothstep(.05, .75, d.z + d.x * .2) * smoothstep(-.35, .1, d.y));                     // dark side of the room, behind the camera
  if (d.y > .02) c += KEY * 5.2 * bx(d.xz / d.y - vec2(.55, .35), vec2(1.05, .5), s * 1.5);     // big overhead box
  float w = dot(d, vec3(-.7071, 0., .7071)); if (w > .02) c += KEY * 3.4 * smoothstep(-.10, .06, d.y) * bx(vec2(dot(d, vec3(.7071, 0., .7071)), d.y - .30 * w) / w, vec2(.16, .85), s);
  w = dot(d, vec3(.80, 0., -.60)); if (w > .02) { vec2 q = vec2(dot(d, vec3(.60, 0., .80)), d.y) / w; q.x += q.y * .42 + .10; c += mix(KEY, vec3(1), .3) * (5.2 + 2.4 * q.y) * (bx(q - vec2(-.06, .1), vec2(.075, .8), s * .8) + .75 * bx(q - vec2(.085, .1), vec2(.028, .8), s * .8)); }
  w = dot(d, vec3(-.65, 0., -.76)); if (w > .02) c += (RIM + GEL * .3) * 2.6 * smoothstep(-.06, .10, d.y) * bx(vec2(dot(d, vec3(-.76, 0., .65)), d.y - .25 * w) / w, vec2(.30, .8), s * 1.6);
  return c;
}
vec3 ghost(int j){ return mix(mix(vec3(.93), uC[j].rgb, .30), MID * .35 + uC[j].rgb * .12, uS.w); }
// plates met along a ray, far ones first, with an edge that softens with distance
vec4 plates(vec3 p, vec3 d, int self, float w0, float w1){
  vec4 c = vec4(0.); d = safe(d); float s = d.x < 0. ? H : -H;
  for (int k = 0; k < 5; k++) { int j = d.x < 0. ? k : 4 - k; if (j == self) continue; vec4 D = uD[j];
    float a = max((D.x + s - p.x) / d.x, 0.), b = (D.x - s - p.x) / d.x; if (b <= 0.) continue;
    float w = w0 + w1 * a, m = smoothstep(1. + w, 1. - w, min(length(p.yz + a * d.yz - D.yz), length(p.yz + b * d.yz - D.yz)));
    float f = smoothstep(D.w + w + .01, D.w - w - .01, p.y + a * d.y);
    c = mix(c, vec4(mix(ghost(j) * .7, uC[j].rgb * .8, f), 1.), m * mix(.55, 1., f)); }
  return c;
}
// key light that survives the plates; coloured, because light through a plate picks up its colour
vec3 shadow(vec3 p, vec3 d, int self, float w0, float w1){
  vec3 c = vec3(1.); d = safe(d); float s = d.x < 0. ? H : -H;
  for (int j = 0; j < 5; j++) { if (j == self) continue; vec4 D = uD[j];
    float a = max((D.x + s - p.x) / d.x, 0.), b = (D.x - s - p.x) / d.x; if (b <= 0.) continue;
    float w = w0 + w1 * a, m = smoothstep(1. + w, 1. - w, min(length(p.yz + a * d.yz - D.yz), length(p.yz + b * d.yz - D.yz)));
    float f = smoothstep(D.w + w + .02, D.w - w - .02, p.y + a * d.y);
    c *= mix(vec3(1.), mix(mix(vec3(.72), uC[j].rgb, .25), uC[j].rgb * .22, f), m); }
  return c;
}
// the bar itself met along a ray
float rod(vec3 p, vec3 d, float w0, float w1){
  vec2 q = p.yz - vec2(uS.y, 0.); float l = max(length(d.yz), 1e-3); vec2 u = d.yz / l; float b = -dot(q, u); if (b <= 0.) return 0.;
  float t = b / l, x = p.x + t * d.x, r = x < uS.x - ${END.toFixed(2)} ? .085 : .112, w = w0 + w1 * t;
  return smoothstep(r + w, max(r - w, 0.), abs(q.x * u.y - q.y * u.x)) * smoothstep(uS.x + w + .01, uS.x - w - .01, x);
}
// painted set without its slats: wall above, floor below, one soft sweep between them
vec3 room(vec3 o, vec3 d, out vec3 h, out float up){
  float t = d.z < -1e-3 ? (-WZ - o.z) / d.z : 1e4; h = o + d * t; up = h.y;
  if (h.y < 0.) { t = -o.y / min(d.y, -1e-4); h = o + d * t; }
  float x = h.x - uW.x;
  vec3 base = mix(MID, FLR, .55);
  vec3 wall = mix(base, mix(MID, TOP, smoothstep(mix(.9, .55, uS.w), mix(3.9, 3.8, uS.w), up + x * .10)), smoothstep(0., 1.1, up));
  vec3 flo = mix(base, FLR, smoothstep(-WZ, -.4, h.z));
  return up < 0. ? flo : wall;
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 show(vec3 c, float k){
  c *= uW.w; vec3 e = max(c - k, 0.); c = min(c, k) + (1. - k) * (1. - exp(-e / (1. - k)));
  c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  return c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 17.) - 1.) / 255.;
}`;
const VERT = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP; uniform mat4 uMo; uniform float uMir;
centroid out vec3 vP; centroid out vec3 vN; centroid out vec3 vL;
void main(){ vec4 p = uMo * vec4(aP, 1.); vP = p.xyz; vN = mat3(uMo) * aN; vL = aP; p.y *= uMir; gl_Position = uVP * p; }`;
const PLATE = COMMON + `
centroid in vec3 vP; centroid in vec3 vN; centroid in vec3 vL; uniform mat4 uMo; uniform float uMir; uniform int uSelf; uniform vec4 uA; // neighbour behind, neighbour in front, name row, wave
uniform sampler2D uTx; uniform float uFl; out vec4 o;
float txt(float u, float v, float lod, float g){ vec2 t = textureLod(uTx, vec2(u, (uA.z + clamp(v, .02, .98)) / 5.), lod).rg; return v < 0. || v > 1. ? 0. : mix(t.r, t.g, g); }
void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN), ax = uMo[0].xyz; vec3 alb = uC[uSelf].rgb; float dk = uS.w;
  float r = length(vL.yz), ang = atan(-vL.z, vL.y); vec2 cs = vL.yz / max(r, 1e-4);
  vec3 rad = mat3(uMo) * vec3(0., cs), cir = mat3(uMo) * vec3(0., cs.y, -cs.x);
  float nx = dot(N, ax), face = smoothstep(.8, .95, nx), tread = smoothstep(.985, .999, r) * smoothstep(.3, .1, abs(nx));
  // raised lettering, on the face and moulded round the tread
  float out1 = step(.95, r), q0 = mod(ang + mix(1.5708, 0., out1), 3.14159) - 1.5708, u = q0 * .4774648 + .5, v = mix(1. - (r - .655) / .2, (vL.x + H) / (2. * H) * 1.16 - .08, out1);
  float fp = sqrt(length(dFdx(vP)) * length(dFdy(vP))), lod = max(log2(fp * 560.), 0.), on = max(face * step(r, .95), tread) * step(abs(q0), 1.04);
  float T = txt(u, v, lod, out1) * on, e = 1.6 * exp2(lod), du = (txt(u + e / 1024., v, lod + .6, out1) - txt(u - e / 1024., v, lod + .6, out1)), dv = (txt(u, v + e / 128., lod + .6, out1) - txt(u, v - e / 128., lod + .6, out1));
  vec3 G = N; N = normalize(N - (cir * du - mix(rad, ax, out1) * dv) * mix(.30, .16, out1) * on + rad * face * .20 * (r - .5));
  // how much of this plate is earned
  float lev = uD[uSelf].w, y = vP.y + uA.w * .035 * sin(vP.z * 7. + uA.w * 9.), fw = max(fwidth(vP.y), 1e-4), full = smoothstep(lev + fw, lev - fw, y), line = exp(-abs(y - lev) * 26.) * step(.03, lev) * step(lev, 1.99);
  float nv = max(dot(N, V), 0.), F = .052 + .40 * pow(1. - nv, 5.);
  vec3 P = vP + G * .012, R = reflect(-V, N); float bev = smoothstep(.25, .6, abs(nx)) * smoothstep(.98, .8, abs(nx)) * step(.9, r);
  // occlusion: floor, the gap to a neighbour, the root of the sleeve, the dished web
  float ao = mix(.45, 1., smoothstep(-.1, .55, vP.y - .25 * N.y)), gap = nx > 0. ? uA.y : uA.x;
  ao *= 1. - .92 * gap * smoothstep(.12, .8, abs(nx)); ao *= mix(1., mix(.45, 1., smoothstep(.10, .34, r)), step(.12, r) * face);
  ao *= 1. - .35 * smoothstep(.10, .0, abs(r - .31)) * face - .3 * smoothstep(.04, .0, abs(r - .895)) * face;
  vec3 sh = shadow(P, LD, uSelf, .02, .15) * (1. - .8 * rod(P, LD, .015, .06) * step(0., nx));
  float nl = max(dot(N, LD), 0.);
  vec3 amb = mix(FLR, mix(MID, vec3(dot(MID, vec3(.33))), .5) * .7 + TOP * .5, N.y * .5 + .5);
  vec3 dif = KEY * (nl * 1.10 * sh) + amb * mix(.36, .46, dk) * ao + KEY * (.14 * nv * ao) + RIM * .55 * pow(sat(dot(N, vec3(-.72, .25, -.65))), 1.5) * ao;
  vec4 rp = plates(P, R, uSelf, .03, .10); float rb = rod(P, R, .01, .03) * step(.115, r);
  vec3 e0 = env(R, .012 + .05 * (1. - face) + min(.9 * length(fwidth(G)), .5)); e0 = mix(e0, vec3(.75) * KEY, rb * .8); e0 = mix(e0, rp.rgb * mix(.9, .7, dk), rp.a);
  // solid urethane
  vec3 ink = mix(alb * 1.0, vec3(.98, .97, .95), T * .95); float steel = smoothstep(.268, .262, r);
  e0 *= mix(1., ao * ao, smoothstep(.2, -.5, N.y)); vec3 sol = ink * dif + T * .10 * KEY * ao + uFl * (alb * .40 + vec3(.24) * (pow(1. - nv, 2.) + bev)) * ao + e0 * F * mix(.4, 1., ao);
  float fan = pow(abs(cos(ang * 1. + .55 + dot(V, cir) * 2.)), 9.) + .5 * pow(abs(sin(ang * 1. + .2)), 22.);
  vec3 st = env(R, .30) * .22 + vec3(.11, .115, .13) * (KEY + amb) + KEY * fan * .55 * mix(vec3(.5), vec3(1.), sh); st = mix(st, rp.rgb, rp.a * .45); sol = mix(sol, st * mix(.35, 1., ao), steel);
  // frosted ghost: light from the set and whatever stands behind it, blurred by the material
  vec3 rd = normalize(-V - N * .18), hp; float up; vec3 back = room(vP, rd, hp, up);
  vec4 pb = plates(vP, rd, uSelf, .035, .16); float rr = rod(vP, rd, .02, .10);
  back = mix(back, back * .55 + .25 * KEY, rr * .75); back = mix(back, pb.rgb, pb.a * .85);
  vec3 tint = mix(vec3(1.), alb / max(max(alb.r, alb.g), alb.b), mix(.62, .60, dk));
  float edge = pow(1. - nv, 2.5), lip = smoothstep(.90, .93, r) * face;
  vec3 frost = mix(tint * .86, alb * .30 + .008, dk);
  vec3 gl = mix(back * mix(vec3(1), tint, mix(.6, .85, dk)) * mix(1., .85, dk), frost * (KEY * (.38 + .55 * nl * dot(sh, vec3(.33))) * mix(1., .9, dk) + amb * .35 * ao), mix(.27, .50, dk));
  gl += KEY * bev * mix(.34, .22, dk) * mix(.4, 1., ao) +  tint * (lip * .10 + edge * .22 + tread * .05) * mix(.55, .55, dk) + env(R, .42) * (mix(.03, .012, dk) + .4 * pow(1. - nv, 4.)) * mix(.5, .55, dk);
  gl = mix(gl, mix(tint * tint, tint, dk) * gl, (lip * .55 + edge * .7 + tread * .30) * (1. - dk));                  // colour gathers where the glass is thick
  gl = mix(gl, mix(alb * .34, alb * .95 + .07, dk), T * mix(.92, .70, dk)); gl *= mix(.72, 1., ao);
  gl = mix(gl, gl * .82 + .10 * env(R, .4), steel * .7); gl = mix(gl, gl * (.72 + .5 * fan), steel);
  vec3 c = mix(gl, sol, full); c = mix(c, mix(alb * 1.5 + .25, vec3(1.), .35), line * mix(.75, .85, dk) * (1. - steel));
  o = vec4(show(c, .72), 1.); if (uMir < 0.) o = vec4(o.rgb, 1.) * exp(-vP.y * 1.25);
}`;
const METAL = COMMON + `
centroid in vec3 vP; centroid in vec3 vN; centroid in vec3 vL; uniform mat4 uMo; uniform float uMir; uniform float uKind; out vec4 o;
void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN), ax = uMo[0].xyz; float r = length(vL.yz), x = vL.x, rough = .035, k = 1.; vec3 tint = vec3(.86, .875, .90);
  vec2 cs = vL.yz / max(r, 1e-4); vec3 cir = mat3(uMo) * vec3(0., -cs.y, cs.x);
  if (uKind < .5) {
    if (x < -.34 && r > .05) { // knurl: two crossed threads, faded out where they would alias
      float a = atan(vL.z, vL.y) * 7., b = x * 52., f = 1. - smoothstep(.8, 2.2, fwidth(b) + 7. * fwidth(vP.y) / .085);
      f *= smoothstep(-.34, -.40, x); float p = a + b, q = a - b;
      N = normalize(N + f * .19 * (cir * (sin(p) + sin(q)) + ax * (sin(p) - sin(q)))); k = 1. - f * .55 * smoothstep(.55, .0, min(abs(sin(p * .5)), abs(sin(q * .5)))); rough = .16; }
    else if (x > .02 && x < ${(END - .1).toFixed(2)} && r > .1) { float b = abs(fract(x * 5.5) - .5) / 5.5; k = 1. - .5 * smoothstep(.012, .004, b); }
    if (x > ${(END - .012).toFixed(3)} ) { rough = .16; tint *= r < .070 ? .55 : 1.; }
  } else { tint = mix(vec3(.95, .80, .52), vec3(1.0, .70, .28), uS.z); rough = .07; if (r > .245) { float a = atan(vL.z, vL.y) * 26., f = 1. - smoothstep(.9, 2.2, 26. * fwidth(vP.y) / .26); N = normalize(N + cir * f * .35 * sin(a)); } }
  vec3 R = reflect(-V, N), P = vP + N * .01; float nv = max(dot(N, V), 0.), flat1 = smoothstep(.96, .995, dot(N, ax)) * step(uKind, .5), fa = atan(vL.z, vL.y);
  k *= mix(1., .16 + .5 * pow(abs(cos(fa + .6)), 7.) + .3 * pow(abs(sin(fa + .25)), 20.), flat1);
  vec4 rp = plates(P, R, -1, .02, .10); vec3 sh = shadow(P, LD, -1, .03, .15);
  vec3 e = env(R, rough + min(.35 * length(fwidth(normalize(vN))), .4)); e = mix(e, rp.rgb * .8, rp.a * .74); e += KEY * 1.6 * pow(max(dot(N, normalize(V + LD)), 0.), 260.) * sh;
  float ao = 1.; for (int j = 0; j < 5; j++) ao *= 1. - .55 * uC[j].a * smoothstep(.16, 0., abs(vP.x - uD[j].x) - H) * step(uD[j].x, vP.x) * step(abs(uD[j].y - uS.y), .2);
  vec3 c = e * mix(tint, vec3(1.), pow(1. - nv, 5.)) * k * ao * .92 + KEY * .10 * max(dot(N, LD), 0.) * sh * ao;
  o = vec4(show(c, .72), 1.); if (uMir < 0.) o = vec4(o.rgb, 1.) * exp(-vP.y * 1.25);
}`;
const BACKV = `#version 300 es
precision highp float; uniform vec3 uRay[3]; out vec3 vR; out vec2 vU;
void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vU = p; vR = uRay[0] + uRay[1] * p.x + uRay[2] * p.y; gl_Position = vec4(p, 1., 1.); }`;
const BACK = COMMON + `
in vec3 vR; in vec2 vU; uniform sampler2D uRe; uniform vec4 uRs; uniform vec4 uG; out vec4 o; // 1/width, 1/height, css height, reflection px; days done, days in the plan, css width, chase
void main(){
  vec3 d = normalize(vR), h; float up; vec3 c = room(uCam, d, h, up); float dk = uS.w, x = h.x - uW.x;
  float a = x / uW.y + 24.5, fa = max(fwidth(a), 1e-3), css = (1. - vU.y) * .5 * uRs.z;
  float id = floor(a), f = fract(a) * 2. - 1., aa = 1. - smoothstep(.25, .7, fa), lit = clamp((uW.z - id) / 6., 0., 1.);
  float calm = mix(.35, 1., smoothstep(2.9, 1.0, up));                                   // quieter behind the words
  if (up >= 0.) {
    float rise = smoothstep(.05, .8, up), g0 = f * smoothstep(1., 1. - min(3. * fa, .6), abs(f)), sl = -g0 * .95 - .55 * g0 * g0 * g0 * g0 + .11;
    c *= 1. + sl * aa * rise * calm * mix(.13, .34, dk);
    float g = exp(-up * mix(2.1, 1.9, dk)) * lit;
    c = mix(c, GEL, min(g * (1. - .55 * f * f * aa * rise) * mix(.80, .80, dk), 1.));
    c += HIT * exp(-up * .75) * (1. + sl * aa * .8);
  } else {
    float near = h.z + WZ, on = clamp((uW.z + .5 - a + near * 0.9131 / uW.y) / 6., 0., 1.);
    c = mix(c, GEL, exp(-near * 1.7) * on * mix(.80, .80, dk));
    c += KEY * mix(.10, .035, dk) * exp(-dot(h.xz - vec2(uW.x + ${(WALL * Math.tan(YAW)).toFixed(3)}, .6), h.xz - vec2(uW.x + ${(WALL * Math.tan(YAW)).toFixed(3)}, .6)) * .10);
    vec3 sh = shadow(vec3(h.x, .002, h.z), LD, -1, .05, .22); sh = mix(vec3(1.), sh, mix(.72, .80, dk));
    float ao = 1.; vec3 pool = vec3(0.);
    for (int j = 0; j < 5; j++) { vec4 D = uD[j]; float u = max(abs(h.x - D.x) - H * .8, 0.), v = abs(h.z - D.z), g = 1. - sqrt(max(1. - v * v, 0.)) + max(D.y - 1., 0.);
      float q = u / .13 + g * 5.; ao *= 1. - .80 * uC[j].a * smoothstep(1.15, .55, v) / (1. + q * q); pool += uC[j].rgb * step(2.5, D.w) * exp(-(h.x - D.x) * (h.x - D.x) * 1.3 - h.z * h.z * .42); }
    c = c * sh * ao + HIT * exp(-near * .25) * ao; c = mix(c, c * .55 + pool * mix(.55, .40, dk), min(dot(pool, vec3(.5)), 1.) * mix(.42, .60, dk));
    vec2 uv = gl_FragCoord.xy * uRs.xy; vec4 m = vec4(0.);
    float s = uRs.y * uRs.w; for (int i = 0; i < 6; i++) { float k = float(i) - 2.5; m += textureLod(uRe, uv + vec2((i & 1) == 0 ? .6 : -.6, k) * s * .85, .7); }
    m /= 6.; vec3 ml = pow(max(m.rgb / max(m.a, 1e-3), 0.), vec3(2.2)); float fr = .42 + .5 * pow(1. - max(-d.y, 0.), 6.);
    c = mix(c, ml, min(m.a * fr * mix(.72, .95, dk), 1.));
  }
  float fade = smoothstep(uRs.z - 108., uRs.z - 14., css);
  c = show(c, .90); vec3 pg = mix(12.92 * PAGE, 1.055 * pow(PAGE, vec3(1. / 2.4)) - .055, step(.0031308, PAGE)); c = mix(c, pg, fade);
  // the plan, one lamp a day in weeks of seven
  float ly = css - (uRs.z - 82.), n = uG.y; if (abs(ly) < 26. && n > 0.) {
    float wk = ceil(n / 7.), gap = 6., full = uG.z - 48., pit = (full - (wk - 1.) * gap) / n, px = gl_FragCoord.x * uRs.x * uG.z - 24., wd = 7. * pit + gap, w = clamp(floor(px / wd), 0., wk - 1.), i = clamp(floor((px - w * wd) / pit), 0., 6.), id = w * 7. + i;
    float now = step(abs(id + 1. - uG.x), .5), on = step(id + .5, uG.x), here = step(id + .5, n), run = uG.w < 0. ? 0. : exp(-pow((id / n - uG.w) * 7., 2.));
    vec2 q = vec2(px - w * wd - (i + .5) * pit, ly); vec2 hs = vec2(pit * .5 - 1.3, 2. + now * 1.6 + run * 2.2); float e = length(max(abs(q) - hs + 1.5, 0.)) - 1.5, a = here * smoothstep(.45, -.45, e);
    vec3 lamp = mix(MID, GEL, dk); lamp /= max(max(lamp.r, lamp.g), lamp.b); vec3 li = 1.055 * pow(max(mix(lamp * mix(.62, 1., dk), vec3(1.), dk * (now * .55 + run * .5)), 1e-4), vec3(1. / 2.4)) - .055;
    float lt = clamp(uG.x * pit + floor(max(uG.x - 1., 0.) / 7.) * gap - px + 4., 0., 8.) / 8. * smoothstep(-8., 4., px); vec2 g = vec2(max(abs(q.x) - pit * .5, 0.), ly);
    c = mix(c, li, (exp(-abs(ly) * .20) * lt * mix(.16, .26, dk) + here * (now + run) * exp(-dot(g, g) * .02) * .30) * (1. - a));
    c = mix(c, mix(mix(c, mix(vec3(.08, .13, .17), vec3(1.), dk), mix(.17, .20, dk)), li, max(on, run)), a);
  }
  o = vec4(c, 1.);
}`;
const DUSTV = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec4 uQ[4]; uniform vec2 uPx; out float vA; out float vS;
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
void main(){
  int g = gl_VertexID / 90; float n = float(gl_VertexID), t = uQ[g].x, a = h1(n) * 6.28318, k = h1(n + 7.3), z = h1(n + 3.1); vA = 0.; vS = z;
  if (t < 0. || t > 1.15) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  float big = step(.86, h1(n + 1.7)), go = 1. - exp(-t * (6. + 3. * k)), r0 = mix(.98, .20, step(.72, h1(n + 2.9))), far = go * (.10 + 1.05 * k * k * k);
  vec3 p = vec3(uQ[g].y + (z - .30) * .95 * go * (.3 + k), 1. + cos(a) * (r0 + far), sin(a) * (r0 + far));
  p.y = max(p.y + .25 * t - 1.9 * t * t * (.35 + .65 * z), .02); gl_Position = uVP * vec4(p, 1.);
  gl_PointSize = max(uPx.x * mix(.016 + .032 * z * z, .10 + .30 * go, big) * (1. - .4 * t), 1.5); vA = uQ[g].w * mix(.95, .10, big) * smoothstep(0., .03, t) * pow(1. - t / 1.15, 1.2);
}`;
const DUST = `#version 300 es
precision highp float; in float vA; in float vS; uniform vec4 uTi; out vec4 o;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; float a = vA * pow(1. - r, 1.6) * (1. - .25 * sin(p.x * 5. + vS * 40.) * sin(p.y * 4. + vS * 17.)); o = vec4(uTi.rgb * (1. - .10 * p.y) * a, a); }`;

// ---------------------------------------------------------------- turned shapes
// profile points are [x, radius, corner rounding]; the outline runs front face -> outside -> back
function lathe(pts, seg, steps = 5) {
  const L = []; const put = (x, r, dx, dr) => { const l = Math.hypot(dx, dr) || 1; L.push(x, r, dr / l, -dx / l); };
  for (let i = 0; i < pts.length; i++) {
    const [x, r, c = 0] = pts[i], a = pts[i - 1], b = pts[i + 1];
    if (!a) { put(x, r, b[0] - x, b[1] - r); continue; } if (!b) { put(x, r, x - a[0], r - a[1]); continue; }
    const la = Math.hypot(x - a[0], r - a[1]), lb = Math.hypot(b[0] - x, b[1] - r), t = Math.min(c, la * .49, lb * .49), ux = (x - a[0]) / la, ur = (r - a[1]) / la, vx = (b[0] - x) / lb, vr = (b[1] - r) / lb;
    for (let k = 0; k <= steps; k++) { const s = k / steps, q = 1 - s; put(x - ux * t * q * q + vx * t * s * s, r - ur * t * q * q + vr * t * s * s, ux * q + vx * s, ur * q + vr * s); }
  }
  const n = L.length / 4, V = new Float32Array(n * (seg + 1) * 6), I = new Uint16Array((n - 1) * seg * 6); let o = 0, e = 0;
  for (let j = 0; j < n; j++) for (let s = 0; s <= seg; s++) { const a = (s % seg) / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = j * 4; V[o++] = L[q]; V[o++] = L[q + 1] * c; V[o++] = L[q + 1] * d; V[o++] = L[q + 2]; V[o++] = L[q + 3] * c; V[o++] = L[q + 3] * d; }
  for (let j = 0; j < n - 1; j++) for (let s = 0; s < seg; s++) { const a = j * (seg + 1) + s, b = a + seg + 1; I[e++] = a; I[e++] = b; I[e++] = a + 1; I[e++] = a + 1; I[e++] = b; I[e++] = b + 1; }
  return { V, I };
}
const h = HALF, SHAPES = {
  plate: (lo) => lathe([[-h * .8, .118], [h * .84, .118, .012], [h * .84, .262, .014], [h * .50, .274, .012], [h * .46, .36, .03], [h * .62, .615, .03], [h * .84, .650, .025], [h * .84, .872, .022], [h, .908, .024], [h, 1, .045], [-h, 1, .045], [-h, .905, .014], [-h * .84, .875, .012], [-h * .84, .645, .015], [-h * .5, .60, .03], [-h * .5, .274, .012], [-h * .8, .262, .014], [-h * .8, .118]], lo ? 56 : 128, lo ? 1 : 3),
  bar: (lo) => lathe([[END - .03, 0], [END - .03, .068, .006], [END, .076, .008], [END, .112, .022], [.0, .112, .012], [.0, .205, .020], [-.105, .205, .025], [-.115, .135, .02], [-.27, .120, .03], [-.29, .085, .01], [-9, .085]], lo ? 24 : 80, lo ? 1 : 4),
  collar: () => lathe([[-.14, .114], [.14, .114, .008], [.14, .185, .022], [.085, .190, .012], [.075, .262, .03], [-.085, .262, .03], [-.095, .235, .012], [-.14, .235, .02], [-.14, .114]], 96, 5),
  lever: () => lathe([[.27, 0], [.27, .050, .045], [.12, .036, .05], [-.05, .036, .03], [-.05, 0]], 28, 6),
};

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t), t * t * (3 - 2 * t)), out3 = t => 1 - (1 - clamp(t)) ** 3;

export function create(canvas, { dark = false, date = new Date(), reduce = false } = {}) {
  const opt = { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance' };
  let gl = null; try { gl = canvas.getContext('webgl2', opt); } catch { } if (!gl) return null;

  // ---- everything a frame needs, allocated once
  const P = IDS.map((id, i) => ({ i, v: 0, done: false, x: 9, y: 1, z: 0, roll: 0, yaw: 0, fill: -.02, wave: 0, mode: 0, t0: 0, a: .2, x0: 0, f0: 0, w0: 0, hop: 0, fl: 0, hold: 0, out: 0, hit: false, slot: 0, rest: 0 }));
  const seq = []; // plates on the sleeve, inside first
  const LEAN = [-.075, .06, -.05, .085, -.06], TURN = [.10, -.07, .05, -.10, .08];
  const uG = new Float32Array(4), uD = new Float32Array(20), uC = new Float32Array(20), uL = new Float32Array(24), goal = new Float32Array(24), uS = new Float32Array(4), uW = new Float32Array(4), uQ = new Float32Array(16).fill(-1), vp = new Float32Array(16), mo = new Float32Array(16), ray = new Float32Array(9), cam = new Float32Array(3), camM = new Float32Array(3), rs = new Float32Array(4), uA = new Float32Array(4), ti = new Float32Array(4), order = new Int32Array([0, 1, 2, 3, 4]), rank = new Int32Array(5);
  const COL = new Float32Array(15); HEX.forEach((c, i) => { for (let k = 0; k < 3; k++) COL[i * 3 + k] = lin(c, k); });
  let W = 0, H = 0, dpr = 1, cap = 2, first = true, now = 0, last = 0, wake = 0, raf = 0, paused = false, lost = false, dead = false, slow = 0, ema = 16, draws = 0, tris = 0;
  let day = 1, days = 42, dayS = 0, tx = 0, px = 95, light = 0, win = 0, tiltX = 0, tiltY = 0, tx1 = 0, ty1 = 0, spinA = 0, spinV = 0, barX = 0, shock = -9, shockK = 0, puff = 0, lock = 0, lockT = -9, chase = -9, stale = false, intro = -9, moodK = 1, hitI = 0, adapt = true, was = 0, wasCap = 3;
  let R = null; // GPU objects

  // ---------------------------------------------------------------- GPU
  function program(vs, fs) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); gl.deleteShader(h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, k); } return { p, u };
  }
  function mesh({ V, I }) {
    const a = gl.createVertexArray(), b = gl.createBuffer(), e = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); gl.bindVertexArray(null); return { a, b, e, n: I.length };
  }
  function names() { // the word on each plate, one row each, one third of a turn wide
    const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 640); g.textBaseline = 'alphabetic'; g.textAlign = 'center';
    IDS.forEach((id, i) => {
      const w = id.toUpperCase(), y = i * 128 + 98; g.fillStyle = '#ff0'; g.font = '900 92px -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
      let full = 0; for (const ch of w) full += g.measureText(ch).width * 1.12 + 12; let x = 512 - full / 2;
      for (const ch of w) { const m = g.measureText(ch).width * 1.12 + 12; g.save(); g.translate(x + m / 2, y); g.scale(1.12, 1); g.fillText(ch, 0, 0); g.restore(); x += m; }
      g.fillStyle = '#f00'; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.fillRect(512 + s * (full / 2 + 60 + k * 26) - 6, y - 66, 12, 66);
    });
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  function build() {
    R = { plate: program(VERT, PLATE), metal: program(VERT, METAL), back: program(BACKV, BACK), dust: program(DUSTV, DUST), m: {}, lo: {}, tx: names(), re: gl.createTexture(), fb: gl.createFramebuffer(), rb: gl.createRenderbuffer(), none: gl.createVertexArray(), rw: 0, rh: 0 };
    for (const k in SHAPES) { R.m[k] = mesh(SHAPES[k]()); R.lo[k] = k === 'plate' || k === 'bar' ? mesh(SHAPES[k](1)) : R.m[k]; } gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); W = 0; resize(true);
  }
  function mirrorSize() {
    const w = Math.max(2, canvas.width >> 2), h = Math.max(2, canvas.height >> 2); if (R.rw === w && R.rh === h) return; R.rw = w; R.rh = h;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.re); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, R.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.re, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, R.rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------------------------------------------------------------- mood
  function mood() {
    const t = dark ? MOOD.dark : MOOD.light, n = t.length, hr = date.getHours() + date.getMinutes() / 60; let a = t[n - 1], b = t[0], ha = a[18] - 24, hb = b[18];
    for (let i = 0; i < n; i++) if (hr >= t[i][18]) { a = t[i]; ha = a[18]; b = t[(i + 1) % n]; hb = b[18] + (i + 1 === n ? 24 : 0); }
    const k = ease(((hr - ha) / (hb - ha) - .3) / .7), wm = dark ? WARM.dark : WARM.light, pg = dark ? PAGE.dark : PAGE.light;
    for (let i = 0; i < 18; i++) goal[i] = mix(a[i], b[i], k);
    for (let i = 0; i < 12; i++) goal[i] = mix(goal[i], wm[i], win * .97);
    for (let c = 0; c < 3; c++) { goal[12 + c] *= mix(1, WIN_KEY[c], win); goal[15 + c] = mix(goal[15 + c], WIN_RIM[c], win * .8); goal[18 + c] = pg[c]; }
  }

  // ---------------------------------------------------------------- choreography
  let N = 5; // plates in play: a target that is not tracked has no plate
  const waiting = () => N - seq.length;
  function layout() { // where everything belongs for the current state
    seq.forEach((i, k) => { P[i].slot = HALF + .003 + k * SLOT; }); const n = waiting(), gap = n > 4 ? .60 : n > 3 ? .66 : n > 2 ? .74 : .82; let k = 0;
    for (const p of P) if (!p.done && !p.off) { p.slot = END + HALF + .05 + k * gap; k++; }
  }
  const CX = [.62, 1.30, 1.66, 1.98, 2.30, 2.66], CS = [98, 96, 93.5, 90, 87, 84]; // look-at point and scale by plates still waiting
  function seat(p, delay, from) { p.mode = 1; p.t0 = now + delay; p.x0 = from ?? p.x; p.f0 = p.fill; p.w0 = p.yaw; p.hit = false; p.hop = from == null && P.some(q => !q.done && q.x < p.x) ? 1 : 0; p.a = from != null ? .01 : p.hop ? .42 : .20; }
  function impact(k) { shock = now; shockK = k; const o = puff++ % 4 * 4; uQ[o] = 0; uQ[o + 1] = seq.length ? P[seq[seq.length - 1]].slot + HALF : 0; uQ[o + 3] = k; }
  function set(s) {
    if (dead) return; s = s || {}; day = s.day ?? day; days = s.days || days; const T = s.targets || []; let n = 0;
    for (const p of P) { const off = T.length > 0 && !T.some(q => q && q.id === IDS[p.i]); if (off) { p.x = p.slot = 60; p.y = -50; p.mode = 0; } else if (p.off) { p.x = 6; p.y = 1; } p.off = off; } N = P.filter(p => !p.off).length;
    for (const p of P) {
      const t = T.find(q => q && q.id === IDS[p.i]) || {}, d = !!t.done, v = clamp(+t.v || 0); p.v = v; p.lv = d ? 1.03 : v <= 0 ? -.02 : clamp(v * .84, .07, .84);
      if (d && !p.done) { p.done = true; seq.push(p.i); p.fresh = 1; lock = 0; } else if (!d && p.done) { p.done = false; seq.splice(seq.indexOf(p.i), 1); p.mode = 0; lock = 0; }
    }
    layout();
    for (const p of P) if (p.fresh) { p.fresh = 0; if (first) { p.fill = 1.03; p.yaw = 0; p.w0 = 0; seat(p, .30 + n * .15, p.slot + 4.6); p.x = p.slot + 4.6; } else seat(p, n * .22); n++; }
    if (n && !first) for (const p of P) if (!p.done) { p.hold = now + n * .22 + .18 + (P.some(q => q.hop && q.t0 >= now) ? .42 : 0); p.out = p.x + (P.some(q => q.hop && q.t0 >= now && q.x > p.x) ? .66 : 0); }
    if (first) { let k = 0; for (const p of P) if (!p.done && !p.off) { p.x = p.slot + 2.6 + k * .5; p.fill = -.02; p.mode = 2; p.t0 = now + .25 + k * .07; k++; } tx = CX[waiting()] + .5; px = CS[waiting()] * 1.06; intro = now; dayS = 0; first = false; }
    if (reduce) jump(); poke();
  }
  function jump() {
    for (const p of P) { if (p.off) continue; p.mode = 0; p.x = p.slot; p.y = 1; p.z = 0; p.fill = p.lv; p.wave = 0; p.yaw = p.done ? 0 : 1; p.roll = 0; } light = 1; barX = 0; uS[1] = 1; tx = CX[waiting()]; px = CS[waiting()]; dayS = day * 42 / days; lock = seq.length === N ? 1 : 0; win = lock; lockT = -9; shock = -9; chase = -9; intro = -99; for (let i = 0; i < 16; i += 4) uQ[i] = -1;
  }
  let DT = 0; const f = k => 1 - Math.exp(-DT * k);
  function step(dt) {
    now += dt; DT = dt; const n = waiting(); let settled = seq.length === N;
    for (let i = 0; i < 5; i++) {
      if (P[i].off) continue; const p = P[i], tl = now - p.t0; p.fl *= Math.exp(-dt * 5);
      if (p.mode === 1 && tl >= 0) { // lift, line up with the sleeve, run on, clank, settle
        const B = .36, a = p.a, xl = p.hop ? END + HALF + .22 : p.x0 + (p.a > .1 ? .10 : 0), e = ease(tl / a), q = clamp((tl - a) / B), g = q ** 1.9, t = tl - a - B;
        p.fill = mix(p.f0, 1.03, ease(tl / Math.max(a, .2))); p.wave = Math.sin(clamp(tl / .4) * Math.PI) * .8; p.yaw = p.w0 * (1 - e);
        p.x = mix(mix(p.x0, xl, e), p.slot, g); const arc = p.hop ? Math.sin(Math.min(tl / (a + .12), 1) * Math.PI) : 0; p.y = 1 + .05 * e * (1 - g) + arc * .42; p.z = arc * 1.5; p.roll = -2.3 * (1 - g) * (p.a > .1 ? e : 1);
        if (t >= 0) { if (!p.hit) { p.hit = true; p.fl = 1; hitI = p.i; impact(a > .1 ? 1 : .6); } const d = Math.exp(-t * 8.5); p.x = p.slot + .055 * d * Math.abs(Math.sin(t * 19)); p.roll = .16 * Math.exp(-t * 6) * Math.sin(t * 15); p.y = 1; p.z = 0; if (t > .7) { p.mode = 0; p.roll = 0; } } else settled = false;
      } else if (p.mode === 2) { const e = out3(tl / .75); if (tl > 0) { p.x = mix(p.slot + 2.6 + p.i * .3, p.slot, e); p.roll = (1 - e) * -1.5; p.yaw = e; p.fill = mix(-.02, p.lv, ease((tl - .3) / .8)); if (tl > 1.15) p.mode = 0; } settled = false; }
      else if (p.mode === 0) { const d = p.lv - p.fill; p.x += ((now < p.hold ? p.out : p.slot) - p.x) * f(now < p.hold ? 11 : 8); p.y += (1 - p.y) * f(9); p.z += (0 - p.z) * f(9); p.fill += d * f(5.5); p.wave += (clamp(Math.abs(d) * 6) - p.wave) * f(7); p.yaw += ((p.done ? 0 : 1) - p.yaw) * f(8); p.roll += (0 - p.roll) * f(8); }
      else settled = false;
    }
    const s = now - shock, j = s > 0 && s < 1.2 ? shockK * Math.exp(-s * 9) : 0; uS[1] = 1 + .020 * j * Math.abs(Math.sin(s * 24)); barX = -1.6 * (1 - out3((now - intro) / .7)) - .022 * j * Math.cos(s * 30);
    if (settled && lock === 0) { lock = 1; lockT = now + .10; }
    if (lock === 1 && lockT > 0 && now - lockT > .52) { lock = 2; lockT = -9; shock = now; shockK = .45; chase = now; }
    win += ((lock === 2 || (lock === 1 && lockT < 0) ? 1 : 0) - win) * f(lock ? 5 : 6);
    light += (1 - light) * f(3.4); tx += (CX[n] - tx) * f(3.6); px += (CS[n] - px) * f(3.6); dayS += (day * 42 / days - dayS) * f(2.6); tiltX += (tx1 - tiltX) * f(9); tiltY += (ty1 - tiltY) * f(9);
    spinV += (-Math.sin(spinA * 2) * 12 - spinV * 2.6) * dt; spinA += spinV * dt;
    for (let i = 0; i < 16; i += 4) if (uQ[i] >= 0) { uQ[i] += dt; if (uQ[i] > 1.2) uQ[i] = -1; }
  }

  // ---------------------------------------------------------------- drawing
  function view() {
    const idle = Math.sin(now * .55) * ease((12 - (now - wake)) / 4) * ease((now - intro - 1) / 2) * (reduce ? 0 : 1), s = now - shock, j = s > 0 && s < 1 ? shockK * Math.exp(-s * 8) : 0;
    const a = YAW + tiltX * .26 + idle * .018 + .10 * (1 - light), b = clamp(PITCH - tiltY * .07 + j * .004 * Math.sin(s * 42), .05, .3), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
    const fit = Math.min(W / 393, H / 500 * 1.035), sc = px * fit, D = H / 2 / (sc * FOV), cx = sa * cb, cy = sb, cz = ca * cb, ux = -sb * sa, uy = cb, uz = -sb * ca;
    cam[0] = tx + cx * D; cam[1] = 1 + cy * D; cam[2] = cz * D; camM[0] = cam[0]; camM[1] = -cam[1]; camM[2] = cam[2];
    const F = 1 / FOV, fx = F * H / W, at = Math.max(H * .582, H - 211), sh = 1 - 2 * at / H + j * .003 * Math.cos(s * 37), n = D * .35, fr = D + 14, A = (fr + n) / (fr - n), B = -2 * fr * n / (fr - n), re = ca * cam[0] - sa * cam[2], ue = ux * cam[0] + uy * cam[1] + uz * cam[2], ce = cx * cam[0] + cy * cam[1] + cz * cam[2];
    vp[0] = ca * fx; vp[4] = 0; vp[8] = -sa * fx; vp[12] = -re * fx; vp[1] = F * ux - sh * cx; vp[5] = F * uy - sh * cy; vp[9] = F * uz - sh * cz; vp[13] = -F * ue + sh * ce; vp[3] = -cx; vp[7] = -cy; vp[11] = -cz; vp[15] = ce; vp[2] = A * vp[3]; vp[6] = A * vp[7]; vp[10] = A * vp[11]; vp[14] = A * ce + B;
    ray[0] = -cx - ux * sh / F; ray[1] = -cy - uy * sh / F; ray[2] = -cz - uz * sh / F; ray[3] = ca / fx; ray[4] = 0; ray[5] = -sa / fx; ray[6] = ux / F; ray[7] = uy / F; ray[8] = uz / F;
    uW[0] = tx - WALL * Math.tan(YAW); uW[1] = 7.4 / 42 * 95 / px * (W / 393 / fit); uW[2] = dayS > 41.5 ? 99 : Math.round(dayS); uW[3] = mix(.35, 1, light); uS[0] = END + barX; uS[2] = win; uS[3] = dark ? 1 : 0;
    for (let c = 0; c < 3; c++) ti[c] = mix(1, Math.sqrt(COL[hitI * 3 + c]), dark ? .35 : .75); uG[0] = days ? Math.round(dayS * days / 42) : 0; uG[1] = days; uG[2] = W; uG[3] = !reduce && now - chase < 1.5 ? (now - chase) / .95 : -1; rs[0] = 1 / canvas.width; rs[1] = 1 / canvas.height; rs[2] = H; rs[3] = canvas.height / Math.max(R.rh, 1);
  }
  function model(x, y, z, roll, yaw, lean) { // turn about the bar, then lean and twist where it stands
    const cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw), cl = Math.cos(lean), sl = Math.sin(lean);
    // Ry(yaw) * Rz(lean) * Rx(roll)
    mo[0] = cy * cl; mo[1] = sl; mo[2] = -sy * cl; mo[3] = 0; const a = -cy * sl, b = cl, c = sy * sl, d = sy, e = 0, f = cy;
    mo[4] = a * cr + d * sr; mo[5] = b * cr + e * sr; mo[6] = c * cr + f * sr; mo[7] = 0; mo[8] = -a * sr + d * cr; mo[9] = -b * sr + e * cr; mo[10] = -c * sr + f * cr; mo[11] = 0; mo[12] = x; mo[13] = y; mo[14] = z; mo[15] = 1;
  }
  function shared(g, m) { const u = g.u; gl.useProgram(g.p); if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp); if (u.uCam) gl.uniform3fv(u.uCam, m < 0 ? camM : cam); if (u.uD) gl.uniform4fv(u.uD, uD); if (u.uC) gl.uniform4fv(u.uC, uC); if (u.uL) gl.uniform3fv(u.uL, uL); if (u.uS) gl.uniform4fv(u.uS, uS); if (u.uW) gl.uniform4fv(u.uW, uW); if (u.uMir) gl.uniform1f(u.uMir, m); }
  function tri(m) { gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); draws++; tris += m.n / 3; }
  function things(m) {
    const M = m < 0 ? R.lo : R.m; let g = R.plate; shared(g, m); gl.uniform1i(g.u.uTx, 0);
    for (let k = 4; k >= 0; k--) { // nearest first
      const i = order[k], p = P[i]; if (p.off) continue; const fw = k < 4 ? P[order[k + 1]].x - p.x : 9, bk = k > 0 ? p.x - P[order[k - 1]].x : 9; model(p.x, p.y, p.z, p.roll + (p.done ? spinA : 0) + TURN[i] * p.yaw, LEAN[i] * p.yaw * 1.4, p.yaw * -.035);
      uA[0] = 1 - clamp((bk - SLOT) / .12); uA[1] = 1 - clamp((fw - SLOT) / .12); uA[2] = i; uA[3] = p.wave; gl.uniformMatrix4fv(g.u.uMo, false, mo); gl.uniform4fv(g.u.uA, uA); gl.uniform1i(g.u.uSelf, k); gl.uniform1f(g.u.uFl, p.fl); tri(M.plate);
    }
    g = R.metal; shared(g, m); model(barX, uS[1], 0, spinA, 0, 0); gl.uniformMatrix4fv(g.u.uMo, false, mo); gl.uniform1f(g.u.uKind, 0); tri(M.bar);
    if (lock) {
      const t = lockT > 0 ? now - lockT : 9, q = clamp(t / .40), e = q * q * (3 - 2 * q), x = mix(END + 3.4, N * SLOT + .118, e), a = (1 - e) * -5; model(x + barX, uS[1], 0, a, 0, 0); gl.uniformMatrix4fv(g.u.uMo, false, mo); gl.uniform1f(g.u.uKind, 1); tri(R.m.collar);
      const c = ease((t - .40) / .12), th = a + .35, up = mix(1.25, .12, c), ox = x + barX, r = .262, cu = Math.cos(up), su = Math.sin(up), ct = Math.cos(th), st = Math.sin(th); // the lever folds down when it locks
      mo[0] = cu; mo[1] = su * ct; mo[2] = su * st; mo[4] = -su; mo[5] = cu * ct; mo[6] = cu * st; mo[8] = 0; mo[9] = -st; mo[10] = ct; mo[12] = ox - .06; mo[13] = uS[1] + r * ct; mo[14] = r * st; gl.uniformMatrix4fv(g.u.uMo, false, mo); tri(R.m.lever);
    }
  }
  function draw() {
    if (!R || lost || !W) return; mood(); for (let i = 0; i < 24; i++) uL[i] += (goal[i] - uL[i]) * moodK; moodK = reduce ? 1 : f(9);
    { const q = now - shock, a = q >= 0 && q < 1.5 ? shockK * Math.exp(-q * 4.2) * (dark ? .30 : .22) : 0; for (let c = 0; c < 3; c++) uL[21 + c] = goal[21 + c] = a * (lock === 2 ? WIN_HIT[c] : COL[hitI * 3 + c]); } draws = tris = 0; mirrorSize(); view();
    for (let i = 1; i < 5; i++) for (let k = i; k > 0 && P[order[k]].x < P[order[k - 1]].x; k--) { const t = order[k]; order[k] = order[k - 1]; order[k - 1] = t; }
    for (let k = 0; k < 5; k++) { const i = order[k], p = P[i], q = k * 4; uD[q] = p.x; uD[q + 1] = p.y; uD[q + 2] = p.z; uD[q + 3] = p.fill < 0 ? -1 : p.fill > 1.02 ? 3 : p.y - 1 + p.fill * 2; for (let c = 0; c < 3; c++) uC[q + c] = COL[i * 3 + c]; uC[q + 3] = clamp(.55 + p.fill * .45, .5, 1); }
    // the mirrored set first, small, for the floor
    mirrorSize(); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb); gl.viewport(0, 0, R.rw, R.rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.frontFace(gl.CW); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, R.rw, Math.ceil(R.rh * .5)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tx); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); things(-1); gl.disable(gl.SCISSOR_TEST); gl.frontFace(gl.CCW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.re); gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT); things(1);
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false); shared(R.back, 1); gl.uniform3fv(R.back.u.uRay, ray); gl.uniform1i(R.back.u.uRe, 1); gl.uniform4fv(R.back.u.uRs, rs); gl.uniform4fv(R.back.u.uG, uG); gl.bindVertexArray(R.none); gl.drawArrays(gl.TRIANGLES, 0, 3); draws++; tris++;
    if (uQ[0] >= 0 || uQ[4] >= 0 || uQ[8] >= 0 || uQ[12] >= 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const u = R.dust.u; gl.useProgram(R.dust.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4fv(u.uQ, uQ); gl.uniform2f(u.uPx, px * W / 393 * dpr, 0); gl.uniform4fv(u.uTi, ti); gl.drawArrays(gl.POINTS, 0, 360); draws++; }
    gl.depthMask(true); gl.depthFunc(gl.LESS); gl.bindVertexArray(null);
  }
  function resize(force) {
    if (dead) return; if (paused && force !== true) { stale = true; return; } if (!canvas.clientWidth && W) return; const w = canvas.clientWidth || 393, h = canvas.clientHeight || 500, d = Math.min(window.devicePixelRatio || 1, cap, 3); if (force !== true && w === W && h === H && d === dpr) return; W = w; H = h; dpr = d; const cw = Math.round(w * d), ch = Math.round(h * d); if (canvas.width !== cw) canvas.width = cw; if (canvas.height !== ch) canvas.height = ch; if (!first) { if (R && !lost) draw(); if (reduce || !raf) poke(); }
  }
  function frame(t) {
    raf = 0; if (paused || lost || dead) return; const ms = t - last; last = t;
    if (ms > 0 && ms < 250) { ema += (ms - ema) * .08; slow = ms > 21 ? slow + 1 : Math.max(0, slow - .5); if (adapt && slow > 40 && now - intro > 1) { slow = 0; if (was && ema > was * .85) { cap = wasCap; adapt = false; resize(true); } else if (dpr > 1.25) { was = ema; wasCap = dpr; cap = dpr > 2 ? 2 : dpr > 1.5 ? 1.5 : 1.25; resize(true); } } }
    step(Math.min(Math.max(ms, 0), 50) / 1000 || .016); draw(); if (now - wake < 12) raf = requestAnimationFrame(frame);
  }
  function poke() { wake = now; if (paused || lost || dead) return; if (reduce) { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!paused && !lost && !dead) { jump(); draw(); } }); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const onLost = e => { e.preventDefault(); lost = true; stop(); }, onBack = () => { lost = false; try { build(); if (!first) poke(); } catch (e) { console.error(e); } };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  try { build(); } catch (e) { console.error('scene', e.message); return null; }
  mood(); uL.set(goal);

  return {
    set, resize: () => resize(),
    light(o = {}) { if (o.dark != null) dark = !!o.dark; if (o.date) date = o.date; poke(); },
    tilt(x, y) { if (reduce) return; tx1 = clamp(x || 0, -1, 1); ty1 = clamp(y || 0, -1, 1); if (Math.abs(tx1 - tiltX) + Math.abs(ty1 - tiltY) > .012) poke(); },
    spin(dx) { if (reduce) return; spinV = clamp(spinV + (dx || 0) * .05, -9, 9); poke(); },
    pause() { paused = true; stop(); }, resume() { paused = false; if (stale) { stale = false; resize(); } if (!first) poke(); },
    destroy() { dead = true; stop(); canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack); if (R && !lost) { for (const k of ['plate', 'metal', 'back', 'dust']) gl.deleteProgram(R[k].p); for (const L of [R.m, R.lo]) for (const k in L) { gl.deleteVertexArray(L[k].a); gl.deleteBuffer(L[k].b); gl.deleteBuffer(L[k].e); } gl.deleteTexture(R.tx); gl.deleteTexture(R.re); gl.deleteFramebuffer(R.fb); gl.deleteRenderbuffer(R.rb); gl.getExtension('WEBGL_lose_context')?.loseContext(); } R = null; canvas.width = canvas.height = 1; },
    stats: () => ({ draws, tris, dpr, ms: Math.round(ema * 10) / 10 }),
  };
}
