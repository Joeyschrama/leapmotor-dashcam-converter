// Self-check: node test.js <file.h264> [more.h264 ...]
// Checks each file, packed vs. unpacked output, merging, and the >4 GB (co64) path with fake data.
const fs = require('fs');
const assert = require('assert');
const { convert, parse, pack, mux, trim } = require('./converter.js');

const toBuf = (parts) => Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.length)));

function topBoxes(parts) {
  const head = toBuf(parts.slice(0, 3));
  const total = parts.reduce((s, p) => s + (p.size ?? p.length), 0);
  let o = 0; const types = [];
  while (o < head.length) {
    let s = head.readUInt32BE(o);
    types.push(head.toString('latin1', o + 4, o + 8));
    if (s === 1) s = Number(head.readBigUInt64BE(o + 8));
    assert(s >= 8); o += s;
  }
  assert.strictEqual(o, total, 'box sizes cover the file');
  return { types, head };
}

function samples(out) {
  const buf = toBuf(out.blobParts);
  return out.samples.offsets.map((o, i) => buf.subarray(o, o + out.samples.sizes[i]));
}

const inputs = process.argv.slice(2);
if (!inputs.length) { console.log('usage: node test.js <file.h264> [more.h264 ...]'); process.exit(1); }
const read = (f) => new Uint8Array(fs.readFileSync(f));

const clips = inputs.map((f) => {
  const packed = convert(read(f));
  const { info } = packed;
  assert(info.width > 0 && info.height > 0 && info.frames > 0, 'dimensions/frames');
  assert(info.exactTiming, 'expected Leapmotor SEI timestamps');
  const fps = info.frames / info.durationSec;
  assert(fps > 15 && fps < 35, `plausible fps, got ${fps}`);
  assert.deepStrictEqual(topBoxes(packed.blobParts).types, ['ftyp', 'moov', 'mdat']);
  const clip = parse(read(f));
  const plain = samples(mux([clip]));
  const fast = samples(packed);
  assert.strictEqual(fast.length, plain.length);
  fast.forEach((s, i) => assert(s.equals(plain[i]), `sample ${i} differs between packed and unpacked`));
  console.log('OK', f, info.durationSec + 's', fps.toFixed(2) + ' fps, packed == unpacked');
  return clip;
});

// Merge: mix of packed and unpacked clips must give the same frames as all-unpacked.
const mixed = inputs.map((f, i) => { const b = read(f), c = parse(b); if (i % 2) pack(b, c); return c; });
const merged = mux(mixed), mergedPlain = mux(clips);
assert.deepStrictEqual(topBoxes(merged.blobParts).types, ['ftyp', 'moov', 'mdat']);
const a = samples(merged), b = samples(mergedPlain);
assert.strictEqual(a.length, b.length);
a.forEach((s, i) => assert(s.equals(b[i]), `merged sample ${i} differs`));
console.log('OK merged', merged.info.durationSec + 's', merged.info.frames, 'frames');

// >4 GB: fake NALs given as { size } objects (like Blobs), 5 x 1 GB frames.
const c = clips[0];
const fake = { sps: c.sps, pps: c.pps, aus: c.aus.slice(0, 5).map((x) => ({ ...x, nals: [{ size: 1e9 }] })) };
const { types, head } = topBoxes(mux([fake]).blobParts);
assert.deepStrictEqual(types, ['ftyp', 'moov', 'mdat']);
assert(head.includes('co64') && !head.includes('stco'), 'uses 64-bit offsets');
console.log('OK >4GB co64');

// Trim across clip boundaries (mixed packed/unpacked): starts on a keyframe, frames equal the untrimmed ones.
const from = merged.info.durationSec - 200, to = merged.info.durationSec - 150; // spans the last clip boundary
const cut = mux(trim(mixed, from, to));
const t = samples(cut);
const first = b.findIndex((s) => s.equals(t[0]));
assert(first >= 0, 'trimmed start found in original');
assert.strictEqual(cut.info.frames, t.length);
t.forEach((s, i) => assert(s.equals(b[first + i]), `trimmed sample ${i} differs`));
assert(clips.flatMap((c) => c.aus)[first].key, 'starts on a keyframe');
assert(cut.info.durationSec >= to - from && cut.info.durationSec <= to - from + 2, `trim length ${cut.info.durationSec}`);
assert(cut.info.startUs > merged.info.startUs, 'trimmed file keeps its real recording time');
console.log('OK trim', cut.info.durationSec + 's', t.length, 'frames');

// Lossless single camera: SPS crop shows one 640x480 quadrant; every in-stream SPS is cropped too.
const { cropSPS, crop, QUADRANTS, parseSPS } = require('./converter.js');
for (const cam of Object.keys(QUADRANTS)) {
  const [x, y] = QUADRANTS[cam];
  const s = parseSPS(cropSPS(clips[0].sps, { x, y, w: 640, h: 480 }));
  assert.deepStrictEqual([s.width, s.height], [640, 480], cam);
  const out = mux([crop(parse(read(inputs[0])), cam)]);
  assert.strictEqual(out.info.width, 640);
  assert.strictEqual(out.info.height, 480);
  const spsInStream = out.blobParts.slice(3).filter((p) => p.length > 4 && (p[0] & 31) === 7);
  assert(spsInStream.length > 0 && spsInStream.every((p) => parseSPS(p).width === 640), 'in-stream SPS cropped');
}
assert.throws(() => cropSPS(clips[0].sps, { x: 700, y: 0, w: 640, h: 480 }), 'crop outside the frame');
assert.throws(() => crop(Object.assign(parse(read(inputs[0])), { region: new Uint8Array(1) }), 'front'), 'packed clip refused');
const camTrim = mux(trim([crop(parse(read(inputs[0])), 'front')], 10, 20));
assert.strictEqual(camTrim.info.width, 640, 'trim keeps crop');
const anon = mux([parse(read(inputs[0]))], { anonymous: true });
assert.strictEqual(anon.info.startUs, null);
assert(anon.blobParts[1].subarray(20, 28).every((v) => v === 0), 'mvhd creation/modification time is 0');
console.log('OK crop');

// Edit mode layout: which camera goes where, and where the black boxes land.
const E = require('./encoder.js');
assert.deepStrictEqual([E.layout(['front']).width, E.layout(['front']).height], [640, 480]);
assert.deepStrictEqual(E.layout(['left', 'front']).tiles.map((t) => [t.cam, t.dx, t.dy]), [['front', 0, 0], ['left', 640, 0]]);
assert.deepStrictEqual([E.layout(['left', 'front']).width, E.layout(['left', 'front']).height], [1280, 480]);
const three = E.layout(['front', 'rear', 'right']);
assert.deepStrictEqual([three.width, three.height], [1280, 960]);
assert.deepStrictEqual(three.tiles.map((t) => [t.cam, t.sx, t.sy, t.dx, t.dy]), [['front', 0, 0, 0, 0], ['rear', 640, 0, 640, 0], ['right', 640, 480, 640, 480]]);
assert.strictEqual(E.layout(['front', 'rear', 'left', 'right']).tiles.length, 4);
assert.strictEqual(E.masks(E.layout(['front', 'rear', 'left']), { vin: true }).length, 0, 'no VIN box without right camera');
assert.strictEqual(E.masks(E.layout(['rear']), { speed: true }).length, 0, 'no speed box without front camera');
assert.deepStrictEqual(E.masks(E.layout(['front', 'rear', 'left', 'right']), { vin: true }), [{ x: 964, y: 895, w: 308, h: 36 }]);
const v = E.masks(E.layout(['right']), { vin: true })[0];
assert.deepStrictEqual(v, { x: 324, y: 415, w: 308, h: 36 }, 'VIN box moved into the single-camera frame');
const sideDate = E.masks(E.layout(['rear', 'left']), { date: true })[0];
assert.strictEqual(sideDate.x, 1014 - 640, 'rear is first tile, date box follows it');
assert.deepStrictEqual(E.outputs({ cams: ['rear', 'front'], separate: true }), [{ cams: ['front'], suffix: ' front' }, { cams: ['rear'], suffix: ' rear' }]);
assert.deepStrictEqual(E.outputs({ cams: ['rear', 'front'], separate: false }), [{ cams: ['rear', 'front'], suffix: '' }]);
// Cameras are copied without a source rectangle: WebKit ignores it for a VideoFrame, which left the VIN readable.
const calls = [];
const ctx = { save() {}, restore() {}, beginPath() {}, clip() {}, fillRect() {}, rect: (...r) => calls.push(r), drawImage: (_, ...r) => calls.push(r) };
E.drawFrame(ctx, E.layout(['front', 'right']), [], {});
assert.deepStrictEqual(calls, [[0, 0, 640, 480], [0, 0], [640, 0, 640, 480], [0, -480]]);
console.log('OK layout');

// Re-encoded frames carry no car timestamps; retime puts the source times back.
const src = parse(read(inputs[0]));
const srcTs = src.aus.map((x) => x.ts);
const bare = parse(read(inputs[0]));
bare.aus.forEach((x) => { x.ts = null; });
assert.strictEqual(mux([E.retime(bare, srcTs)]).info.durationSec, mux([src]).info.durationSec);
const noTimes = mux([E.retime(parse(read(inputs[0])), srcTs.map(() => null))]).info;
assert.strictEqual(noTimes.exactTiming, false, 'no source times: 25 fps fallback');
assert.throws(() => E.retime(bare, srcTs.slice(1)), 'frame count mismatch');
console.log('OK retime');

// The car's per-frame times jitter (33-55 ms, sometimes 130+) while the picture moves evenly:
// within a file, frames must be spread evenly between the first and last time (no stutter).
const { seiTimeUs } = require('./converter.js');
const carTime = (au) => seiTimeUs(au.nals.find((n) => (n[0] & 31) === 6));
for (const f of inputs) {
  const a = parse(read(f)).aus;
  const gaps = a.slice(1).map((x, i) => x.ts - a[i].ts);
  assert(Math.max(...gaps) - Math.min(...gaps) <= 1, `even frame spacing in ${f}`);
  assert.strictEqual(a[0].ts, carTime(a[0]), 'first frame keeps the car time');
  assert.strictEqual(a[a.length - 1].ts, carTime(a[a.length - 1]), 'last frame keeps the car time');
}
console.log('OK even frame times');

// Frame stepping: from any moment, "next" and "previous" land inside the neighbouring frame, also across clips.
const { frameTimes, frameAt, stepTime } = require('./converter.js');
const times = frameTimes(inputs.slice(0, 2).map((f) => parse(read(f))));
for (let i = 1; i < times.length - 1; i++) {
  assert.strictEqual(frameAt(times, stepTime(times, times[i], 1)), i + 1);
  assert.strictEqual(frameAt(times, stepTime(times, times[i], -1)), i - 1);
}
assert.strictEqual(frameAt(times, stepTime(times, 0, -1)), 0, 'stays at the first frame');
assert.strictEqual(frameAt(times, stepTime(times, 1e9, 1)), times.length - 1, 'stays at the last frame');
console.log('OK frame steps');
