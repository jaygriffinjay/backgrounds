// The picture, drawn on the graphics card. Thousands of points hop at once, and every landing adds to a pixel's
// four counters (how many points landed, then the red, green and blue they brought). The counters are whole numbers
// added with atomics, so the order the points land in never changes the picture. This is the same drawing as
// attractor.ts, run in parallel.

export const SHADER = /* wgsl */ `
struct Params {
  a: f32, b: f32, c: f32, d: f32,
  family: u32, symmetry: u32, colorMode: u32, plot: u32,
  width: u32, height: u32, count: u32, hops: u32,
  cosT: f32, sinT: f32, centerU: f32, centerV: f32,
  scale: f32, radiusRef: f32, speedRef: f32, keep: f32,
  exposure: f32, invGamma: f32, seed: u32, tick: u32,
  cy: f32, sy: f32, cp: f32, sp: f32,
  dt: f32, cx3: f32, cy3: f32, cz3: f32,
  life: u32, extent: f32, dim3: u32, spread: f32,
  startX: f32, startY: f32, startZ: f32, seedAngle: f32,
}

struct Particle { x: f32, y: f32, z: f32, color: f32, age: u32, p0: u32, p1: u32, p2: u32 }

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(2) var<storage, read_write> accum: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read> lut: array<vec4<f32>>;
// [0] the busiest pixel, [1] the total of all pixels (in steps of 1024), [2] how many pixels have any light
@group(0) @binding(4) var<storage, read_write> stats: array<atomic<u32>, 4>;

fn pcg(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}

fn rand01(v: u32) -> f32 {
  return f32(pcg(v)) / 4294967296.0;
}

fn mira(x: f32) -> f32 {
  return P.a * x + 2.0 * (1.0 - P.a) * x * x / (1.0 + x * x);
}

// the current of a flow field: four waves, each pushing along its own direction turned by the "curl" number
fn flowVelocity(p: vec2<f32>) -> vec2<f32> {
  var v = vec2<f32>(0.0);
  for (var i = 0u; i < 4u; i = i + 1u) {
    let fi = f32(i);
    let angle = P.seedAngle + fi * 2.399963;
    let k = P.a * (1.0 + P.c * 0.35 * fi);
    let m = cos(k * dot(vec2<f32>(cos(angle), sin(angle)), p) + fi * 1.7 + P.d * (1.0 + 0.37 * fi));
    v = v + m * vec2<f32>(cos(angle + P.b), sin(angle + P.b));
  }
  return v * 0.5;
}

// one step of a map or flow (a field is stepped in hop, since it starts points over)
fn stepF(p: vec3<f32>) -> vec3<f32> {
  let x = p.x;
  let y = p.y;
  let z = p.z;
  switch (P.family) {
    case 0u: { return vec3<f32>(sin(P.a * y) + P.c * cos(P.a * x), sin(P.b * x) + P.d * cos(P.b * y), 0.0); }
    case 1u: { return vec3<f32>(sin(P.a * y) - cos(P.b * x), sin(P.c * x) - cos(P.d * y), 0.0); }
    case 2u: { return vec3<f32>(P.d * sin(P.a * x) - sin(P.b * y), P.c * cos(P.a * x) + cos(P.b * y), 0.0); }
    case 3u: {
      let nx = y + P.b * (1.0 - P.c * y * y) * y + mira(x);
      return vec3<f32>(nx, -x + mira(nx), 0.0);
    }
    case 4u: {
      let t = P.b - P.c / (1.0 + P.d * (x * x + y * y));
      return vec3<f32>(1.0 + P.a * (x * cos(t) - y * sin(t)), P.a * (x * sin(t) + y * cos(t)), 0.0);
    }
    case 5u: { return vec3<f32>(y - sign(x) * sqrt(abs(P.b * x - P.c)), P.a - x, 0.0); }
    case 6u: { return p + P.dt * vec3<f32>(P.a * (y - x), x * (P.b - z) - y, x * y - P.c * z); }
    case 7u: { return p + P.dt * vec3<f32>(-y - z, x + P.a * y, P.b + z * (x - P.c)); }
    case 8u: {
      return p + P.dt * vec3<f32>(
        (z - P.b) * x - P.d * y,
        P.d * x + (z - P.b) * y,
        P.c + P.a * z - z * z * z / 3.0 - (x * x + y * y) * (1.0 + 0.25 * z) + 0.1 * z * x * x * x);
    }
    case 9u: { return p + P.dt * vec3<f32>(sin(y) - P.a * x, sin(z) - P.a * y, sin(x) - P.a * z); }
    default: {
      return p + P.dt * vec3<f32>(-P.a * x - 4.0 * y - 4.0 * z - y * y, -P.a * y - 4.0 * z - 4.0 * x - z * z, -P.a * z - 4.0 * x - 4.0 * y - x * x);
    }
  }
}

// where a 3D shape is seen from: its middle at the center, turned by the camera, as (across, up)
fn project(p: vec3<f32>) -> vec2<f32> {
  if (P.dim3 == 0u) { return p.xy; }
  let q = p - vec3<f32>(P.cx3, P.cy3, P.cz3);
  return vec2<f32>(q.x * P.cy - q.y * P.sy, (q.x * P.sy + q.y * P.cy) * P.sp + q.z * P.cp);
}

// gives every point a starting place from the seed
@compute @workgroup_size(64)
fn init(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.count) { return; }
  let h = P.seed * 2654435761u + i * 40503u;
  let r = vec3<f32>(rand01(h) * 2.0 - 1.0, rand01(h ^ 0x9e3779b9u) * 2.0 - 1.0, rand01(h ^ 0x85ebca6bu) * 2.0 - 1.0);
  if (P.family == 11u) {
    // a field point starts anywhere, part-way through its life, so they don't all start over together
    particles[i] = Particle(r.x * P.extent, r.y * P.extent, 0.0, 0.5, pcg(h ^ 0xc2b2ae35u) % P.life, 0u, 0u, 0u);
    return;
  }
  var z = 0.0;
  if (P.dim3 != 0u) { z = P.startZ + r.z * P.spread; }
  particles[i] = Particle(P.startX + r.x * P.spread, P.startY + r.y * P.spread, z, 0.5, 0u, 0u, 0u, 0u);
}

// every point hops P.hops times, adding light to the pixel under each landing (and each mirrored copy)
@compute @workgroup_size(64)
fn hop(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.count) { return; }
  var pt = particles[i];
  var pos = vec3<f32>(pt.x, pt.y, pt.z);
  var color = pt.color;
  var age = pt.age;
  var uv = project(pos);
  let halfW = f32(P.width) * 0.5;
  let halfH = f32(P.height) * 0.5;
  for (var h = 0u; h < P.hops; h = h + 1u) {
    var jumped = false;
    if (P.family == 11u) {
      age = age + 1u;
      var n = pos + P.dt * vec3<f32>(flowVelocity(pos.xy), 0.0);
      if (age > P.life || abs(n.x) > P.extent || abs(n.y) > P.extent) {
        let hh = (P.seed * 2654435761u) ^ (P.tick * 374761393u) ^ (i * 668265263u) ^ (h * 2246822519u);
        n = vec3<f32>((rand01(hh) * 2.0 - 1.0) * P.extent, (rand01(hh ^ 0x9e3779b9u) * 2.0 - 1.0) * P.extent, 0.0);
        age = 0u;
        jumped = true;
      }
      pos = n;
    } else {
      pos = stepF(pos);
      // a point that flies off (or turns to NaN) starts over
      if (!(abs(pos.x) < 10000.0 && abs(pos.y) < 10000.0 && abs(pos.z) < 10000.0)) {
        pos = vec3<f32>(P.startX, P.startY, P.startZ);
        jumped = true;
      }
    }
    let next = project(pos);
    var delta = next - uv;
    if (jumped) { delta = vec2<f32>(0.0); }
    uv = next;
    if (P.plot == 0u) { continue; }

    var t: f32;
    if (P.colorMode == 0u) {
      t = atan2(uv.y, uv.x) / 6.2831853 + 0.5;
    } else if (P.colorMode == 1u) {
      t = min(1.0, length(uv) / P.radiusRef);
    } else if (P.colorMode == 2u) {
      t = min(1.0, length(delta) / (P.speedRef * 1.5));
    } else {
      t = atan2(delta.y, delta.x) / 6.2831853 + 0.5;
    }
    color = color * 0.92 + t * 0.08;
    let c = lut[min(255u, u32(clamp(color, 0.0, 1.0) * 256.0))].xyz;
    let cr = u32(c.x * 255.0);
    let cg = u32(c.y * 255.0);
    let cb = u32(c.z * 255.0);

    for (var k = 0u; k < P.symmetry; k = k + 1u) {
      let angle = 6.2831853 * f32(k) / f32(P.symmetry);
      let ck = cos(angle);
      let sk = sin(angle);
      let rx = uv.x * ck - uv.y * sk;
      let ry = uv.x * sk + uv.y * ck;
      let px = i32(floor(halfW + (rx * P.cosT - ry * P.sinT - P.centerU) * P.scale));
      let py = i32(floor(halfH + (rx * P.sinT + ry * P.cosT - P.centerV) * P.scale));
      if (px < 0 || py < 0 || px >= i32(P.width) || py >= i32(P.height)) { continue; }
      let at = (u32(py) * P.width + u32(px)) * 4u;
      atomicAdd(&accum[at], 1u);
      atomicAdd(&accum[at + 1u], cr);
      atomicAdd(&accum[at + 2u], cg);
      atomicAdd(&accum[at + 3u], cb);
    }
  }
  particles[i] = Particle(pos.x, pos.y, pos.z, color, age, 0u, 0u, 0u);
}

// the work is spread over a grid of groups; this is the index of this thread across all of them
fn flatIndex(wid: vec3<u32>, nwg: vec3<u32>, li: u32) -> u32 {
  return (wid.y * nwg.x + wid.x) * 256u + li;
}

// fades the light already collected, so a moving picture leaves trails instead of smearing; keep = 0 clears it
@compute @workgroup_size(256)
fn decay(@builtin(workgroup_id) wid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let i = flatIndex(wid, nwg, li);
  if (i >= P.width * P.height * 4u) { return; }
  atomicStore(&accum[i], u32(f32(atomicLoad(&accum[i])) * P.keep));
}

var<workgroup> groupMax: atomic<u32>;
var<workgroup> groupSum: atomic<u32>;
var<workgroup> groupLit: atomic<u32>;

// measures the light: the busiest pixel, the total, and how many pixels are lit. The drawing scales brightness by these
@compute @workgroup_size(256)
fn findMax(@builtin(workgroup_id) wid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) {
    atomicStore(&groupMax, 0u);
    atomicStore(&groupSum, 0u);
    atomicStore(&groupLit, 0u);
  }
  workgroupBarrier();
  let i = flatIndex(wid, nwg, li);
  if (i < P.width * P.height) {
    let d = atomicLoad(&accum[i * 4u]);
    if (d > 0u) {
      atomicMax(&groupMax, d);
      atomicAdd(&groupSum, d);
      atomicAdd(&groupLit, 1u);
    }
  }
  workgroupBarrier();
  if (li == 0u) {
    atomicMax(&stats[0], atomicLoad(&groupMax));
    atomicAdd(&stats[1], atomicLoad(&groupSum) >> 10u);
    atomicAdd(&stats[2], atomicLoad(&groupLit));
  }
}

@vertex
fn vs(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
  let p = vec2<f32>(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);
}

// light to color: a log curve so faint trails and bright cores both show, colored by the average of what landed
@fragment
fn fs(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> {
  let at = (u32(pos.y) * P.width + u32(pos.x)) * 4u;
  let d = f32(atomicLoad(&accum[at]));
  if (d == 0.0) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }
  // brightness is scaled against a typical busy pixel, not the single busiest one, so a hot spot doesn't dim everything else
  let busiest = max(f32(atomicLoad(&stats[0])), 1.0);
  let mean = f32(atomicLoad(&stats[1])) * 1024.0 / max(f32(atomicLoad(&stats[2])), 1.0);
  let m = clamp(mean * 24.0, 1.0, busiest);
  let knee = P.exposure * 20.0 / m;
  let glow = pow(min(1.0, log(1.0 + d * knee) / log(1.0 + m * knee)), P.invGamma);
  let core = pow(glow, 4.0) * 0.25;
  let sum = vec3<f32>(f32(atomicLoad(&accum[at + 1u])), f32(atomicLoad(&accum[at + 2u])), f32(atomicLoad(&accum[at + 3u])));
  return vec4<f32>(min(vec3<f32>(1.0), sum / (255.0 * d) * glow + vec3<f32>(core)), 1.0);
}
`;
