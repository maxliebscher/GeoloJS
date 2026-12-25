import assert from 'node:assert/strict';
import { piece } from '../src/piece.js';
import { gravelData } from '../src/gravel.js';

const kinds = ['field', 'boulder', 'slab', 'talus', 'pebble', 'chip', 'menhir', 'capstone'];
const rocks = ['limestone', 'sandstone', 'gohrisch', 'granite'];

function audit(mesh) {
  const { positions, indices } = mesh;
  assert.ok(positions instanceof Float32Array);
  assert.ok(indices instanceof Uint16Array || indices instanceof Uint32Array);
  assert.equal(indices.length % 3, 0);
  const edges = new Map();
  let volume6 = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const ids = [indices[i], indices[i + 1], indices[i + 2]];
    const points = ids.map((id) => {
      assert.ok(id >= 0 && id < positions.length / 3);
      return [positions[id * 3], positions[id * 3 + 1], positions[id * 3 + 2]];
    });
    const [a, b, c] = points;
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    assert.ok(normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2 > 1e-14, 'no degenerate triangles');
    const faceCenter = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    assert.ok(normal[0] * faceCenter[0] + normal[1] * faceCenter[1] + normal[2] * faceCenter[2] > 0, 'triangle normal faces away from the origin');
    volume6 += a[0] * (b[1] * c[2] - b[2] * c[1])
      + a[1] * (b[2] * c[0] - b[0] * c[2])
      + a[2] * (b[0] * c[1] - b[1] * c[0]);
    for (let edge = 0; edge < 3; edge++) {
      const from = ids[edge];
      const to = ids[(edge + 1) % 3];
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      const record = edges.get(key) ?? { count: 0, winding: 0 };
      record.count += 1;
      record.winding += from < to ? 1 : -1;
      edges.set(key, record);
    }
  }
  for (const edge of edges.values()) {
    assert.equal(edge.count, 2, 'closed manifold edge');
    assert.equal(edge.winding, 0, 'opposite winding on shared edge');
  }
  assert.ok(volume6 > 1e-8, 'positive signed volume');
  return volume6 / 6;
}

function auditRefinement(options,near) {
  const mid=piece({...options,lod:'mid'}),far=piece({...options,lod:'far'})
  audit(far)
  audit(mid)
  assert.deepEqual(mid.positions.subarray(0,far.positions.length),far.positions)
  assert.deepEqual(near.positions.subarray(0,mid.positions.length),mid.positions)
  assert.equal(near.positions.length/3,162)
  assert.equal(mid.positions.length/3,57)
  assert.equal(far.positions.length/3,23)
  // Shared-edge bisection must not introduce any isolated per-face spikes.
  for(const [mesh,start] of [[mid,23],[near,57]]) {
    const degree=new Uint16Array(mesh.positions.length/3)
    for(const i of mesh.indices)degree[i]++
    assert.ok(degree.subarray(start).every(n=>n>=4))
  }
}

function support(mesh, direction) {
  const { positions } = mesh;
  let value = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    value = Math.max(value, positions[i] * direction[0] + positions[i + 1] * direction[1] + positions[i + 2] * direction[2]);
  }
  return value;
}

function supportP95(a, b, samples = 4096) {
  const errors = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < samples; i++) {
    const y = 1 - 2 * (i + 0.5) / samples;
    const radial = Math.sqrt(1 - y * y);
    const angle = i * golden;
    const direction = [radial * Math.cos(angle), y, radial * Math.sin(angle)];
    errors.push(Math.abs(support(a, direction) - support(b, direction)));
  }
  errors.sort((x, y) => x - y);
  return errors[Math.floor((errors.length - 1) * 0.95)];
}

function bounds(mesh) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], mesh.positions[i + axis]);
      max[axis] = Math.max(max[axis], mesh.positions[i + axis]);
    }
  }
  return { min, max };
}

function flatCapFaces(mesh, y) {
  let count = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ys = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]].map((id) => mesh.positions[id * 3 + 1]);
    if (ys.every((value) => Math.abs(value - y) < 1e-6)) count++;
  }
  return count;
}

for (const rock of rocks) {
  for (const kind of kinds) {
    const mesh = piece({ id: `${rock}-${kind}`, seed: 903, rock, kind, size: [0.6, 0.36, 0.48], lod: 'near' });
    audit(mesh);
    auditRefinement({ id: `${rock}-${kind}`, seed:903, rock, kind, size:[.6,.36,.48] },mesh)
    const { min, max } = bounds(mesh);
    if (['slab', 'capstone', 'menhir'].includes(kind)) {
      assert.ok(flatCapFaces(mesh, min[1]) >= 5, `${kind} has a flat bottom face`);
      assert.ok(flatCapFaces(mesh, max[1]) >= 5, `${kind} has a flat top face`);
    }
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs((max[axis] - min[axis]) - [0.6, 0.36, 0.48][axis]) < 2e-6, 'requested bounds are preserved');
      assert.ok(Math.abs(max[axis] + min[axis]) < 2e-6, 'bounds are centered on the origin');
    }
  }
}

const lods = Object.fromEntries(['far', 'mid', 'near'].map((lod) => [lod, piece({
  id: 'lod-support', seed: 17, rock: 'limestone', kind: 'capstone', size: [0.6, 0.42, 0.54], age: 0.7, weathering: 0.2, lod
})]));
assert.ok(lods.far.indices.length / 3 <= 42);
assert.ok(lods.mid.indices.length / 3 >= 100 && lods.mid.indices.length / 3 <= 120);
assert.ok(lods.near.indices.length / 3 <= 320);
for (const lod of Object.values(lods)) audit(lod);
for (const compare of [['far', 'mid'], ['mid', 'near'], ['far', 'near']]) {
  const error = supportP95(lods[compare[0]], lods[compare[1]]);
  assert.ok(error <= 0.0214, `${compare.join('/')} p95 support error ${error.toFixed(6)} m <= 0.0214 m`);
  console.log(`PASS ${compare.join('/')} p95 contour support error: ${error.toFixed(6)} m`);
}
for (const rock of rocks) {
  const pebbleLods = Object.fromEntries(['far', 'mid', 'near'].map((lod) => [lod, piece({
    id: `rounded-pebble-${rock}`, seed: 42, rock, kind: 'pebble', size: [0.6, 0.36, 0.48], lod
  })]));
  for (const lod of Object.values(pebbleLods)) audit(lod);
  for (const compare of [['far', 'mid'], ['mid', 'near'], ['far', 'near']]) {
    const error = supportP95(pebbleLods[compare[0]], pebbleLods[compare[1]]);
    assert.ok(error <= 0.0214, `pebble/${rock} ${compare.join('/')} p95 support error ${error.toFixed(6)} m <= 0.0214 m`);
    console.log(`PASS pebble/${rock} ${compare.join('/')} p95 contour support error: ${error.toFixed(6)} m`);
  }
}
console.log(`PASS LOD triangles: far=${lods.far.indices.length / 3}, mid=${lods.mid.indices.length / 3}, near=${lods.near.indices.length / 3}`);

const first = piece({ id: 'stable', seed: 11, kind: 'talus', toolMarks: true });
const second = piece({ id: 'stable', seed: 11, kind: 'talus', toolMarks: true });
assert.deepEqual(first.positions, second.positions);
assert.deepEqual(first.indices, second.indices);
const otherId = piece({ id: 'different', seed: 11, kind: 'talus', toolMarks: true });
assert.notDeepEqual(first.positions, otherId.positions, 'id changes the deterministic geological stream');
audit(first);
console.log('PASS deterministic id/seed geometry, tool marks, topology and positive volume across 32 rock/kind variants');

for (const rock of rocks) for (const kind of kinds) {
  const options = { rock, kind, id: 'hero', seed: 42, size: [1.73, .8, 1.02], segments: 16 }
  const tiers = ['near', 'mid', 'far'].map(lod => piece({ ...options, lod }))
  const near = new Set()
  for (const [j, mesh] of tiers.entries()) {
    audit(mesh)
    assert.equal(mesh.indices.length / 3, 12 * (options.segments / 2 ** j) ** 2)
    const { min, max } = bounds(mesh)
    for (let k=0;k<3;k++) {
      assert.equal(min[k],Math.fround(-options.size[k]/2))
      assert.equal(max[k],Math.fround(options.size[k]/2))
    }
    for (let i=0;i<mesh.positions.length;i+=3) {
      const key = mesh.positions.subarray(i,i+3).join(',')
      if (!j) near.add(key)
      else assert.ok(near.has(key), 'every coarse point survives refinement')
    }
  }
  const repeat = piece(options)
  assert.deepEqual(tiers[0],repeat)
  assert.notEqual(tiers[0].indices.buffer,repeat.indices.buffer)
}
assert.throws(()=>piece({segments:12}),RangeError)
assert.throws(()=>piece({segments:72}),RangeError)
assert.throws(()=>piece({size:[1e100,.6,.8]}),RangeError)
assert.throws(()=>piece({seed:NaN}),/seed/)
assert.notDeepEqual(piece({segments:24,kind:'menhir'}).positions,piece({segments:24,kind:'menhir',toolMarks:true}).positions)
console.log('PASS joint-plane fragments retain shared vertices, bounds, tooling and closed topology across all levels')

const freshSandstone=piece({id:'fresh-fracture',seed:71,rock:'sandstone',kind:'boulder',size:[1.73,.8,1.02],weathering:0});
const freshGohrisch=piece({id:'fresh-fracture',seed:71,rock:'gohrisch',kind:'boulder',size:[1.73,.8,1.02],weathering:0});
assert.deepEqual(freshGohrisch,freshSandstone,'fresh Gohrisch fractures retain sandstone joint geometry');
const wornGohrisch=piece({id:'worn-ledges',seed:71,rock:'gohrisch',kind:'boulder',size:[1.73,.8,1.02],weathering:.9});
const wornSandstone=piece({id:'worn-ledges',seed:71,rock:'sandstone',kind:'boulder',size:[1.73,.8,1.02],weathering:.9});
const wornFragment=piece({id:'worn-ledges',seed:71,rock:'gohrisch',kind:'boulder',size:[1.73,.8,1.02],weathering:.9,segments:24});
const freshFragment=piece({id:'fresh-fracture',seed:71,rock:'gohrisch',kind:'boulder',size:[1.73,.8,1.02],weathering:0,segments:24});
const freshSandstoneFragment=piece({id:'fresh-fracture',seed:71,rock:'sandstone',kind:'boulder',size:[1.73,.8,1.02],weathering:0,segments:24});
assert.notDeepEqual(wornGohrisch.positions,wornSandstone.positions,'weathered large blocks gain Gohrisch-specific stratified relief');
assert.deepEqual(freshFragment,freshSandstoneFragment,'fresh Gohrisch fracture surfaces stay crisp');
audit(wornGohrisch);
audit(wornFragment);
const gohrischGravel=gravelData([{material:'gohrisch',diameter:.045}],{seed:9,resolution:24,tile:1});
assert.ok(gohrischGravel.albedo instanceof Uint8Array);
assert.ok(gohrischGravel.normals instanceof Uint8Array);
assert.equal(gohrischGravel.rock,'gohrisch');
assert.deepEqual(gohrischGravel,gravelData([{material:'gohrisch',diameter:.045}],{seed:9,resolution:24,tile:1}));
console.log('PASS Gohrisch fresh joints, weathered ledges, closed fragments and aggregate gravel');

