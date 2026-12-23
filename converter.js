// Leapmotor dashcam .h264 -> .mp4. Lossless remux (no re-encode), runs fully in the browser.
// The raw files are Annex-B H.264; every frame carries an SEI with a wall-clock timestamp (ns),
// which we use for real timing instead of guessing a frame rate.
(function (root) {
  'use strict';
  const TIMESCALE = 90000;
  const FALLBACK_FPS = 25;
  const LEAP_UUID = [2, 2, 3, 4, 5, 6, 7, 8, 9, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16];

  // Remove emulation-prevention bytes (00 00 03 -> 00 00).
  function rbsp(b) {
    const out = new Uint8Array(b.length);
    let n = 0, zeros = 0;
    for (let i = 0; i < b.length; i++) {
      if (zeros >= 2 && b[i] === 3) { zeros = 0; continue; }
      zeros = b[i] === 0 ? zeros + 1 : 0;
      out[n++] = b[i];
    }
    return out.subarray(0, n);
  }

  function bitReader(b) {
    let pos = 0;
    const bit = () => { const v = (b[pos >> 3] >> (7 - (pos & 7))) & 1; pos++; return v; };
    const bits = (n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + bit(); return v; };
    const ue = () => { let z = 0; while (!bit()) { if (++z > 31) throw new Error('Bad SPS'); } return (2 ** z - 1) + bits(z); };
    const se = () => { const v = ue(); return v & 1 ? (v + 1) / 2 : -v / 2; };
    return { bit, bits, ue, se, pos: () => pos };
  }

  // Reads the SPS up to the cropping fields; also returns where they sit, for cropSPS.
  function readSPS(nal) {
    const data = rbsp(nal.subarray(1));
    const r = bitReader(data);
    const profile = r.bits(8), compat = r.bits(8), level = r.bits(8);
    r.ue();
    let chroma = 1;
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      chroma = r.ue();
      if (chroma === 3) r.bit();
      r.ue(); r.ue(); r.bit();
      if (r.bit()) {
        for (let i = 0; i < (chroma !== 3 ? 8 : 12); i++) {
          if (!r.bit()) continue;
          let last = 8, next = 8;
          for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
            if (next !== 0) next = (last + r.se() + 256) % 256;
            last = next === 0 ? last : next;
          }
        }
      }
    }
    r.ue();
    const poc = r.ue();
    if (poc === 0) r.ue();
    else if (poc === 1) { r.bit(); r.se(); r.se(); const n = r.ue(); for (let i = 0; i < n; i++) r.se(); }
    r.ue(); r.bit();
    const mbW = r.ue() + 1, mbH = r.ue() + 1;
    const frameMbsOnly = r.bit();
    if (!frameMbsOnly) r.bit();
    r.bit();
    const cropAt = r.pos();
    let cl = 0, cr = 0, ct = 0, cb = 0;
    if (r.bit()) { cl = r.ue(); cr = r.ue(); ct = r.ue(); cb = r.ue(); }
    const cropEnd = r.pos();
    const cropX = chroma === 0 || chroma === 3 ? 1 : 2;
    const cropY = (chroma === 1 ? 2 : 1) * (2 - frameMbsOnly);
    const width = mbW * 16 - (cl + cr) * cropX;
    const height = (2 - frameMbsOnly) * mbH * 16 - (ct + cb) * cropY;
    // Corrupt SPS would otherwise silently wrap into the 16-bit MP4 size fields.
    if (!(width > 0 && height > 0 && width <= 8192 && height <= 8192)) throw new Error('Unsupported or damaged video header');
    return { profile, compat, level, width, height, data, cropAt, cropEnd, cropX, cropY, codedW: mbW * 16, codedH: (2 - frameMbsOnly) * mbH * 16 };
  }
  function parseSPS(nal) {
    const { profile, compat, level, width, height } = readSPS(nal);
    return { profile, compat, level, width, height };
  }

  // Same SPS, but with frame cropping set so decoders show only rect {x, y, w, h}. Lossless: the
  // frame data is untouched, the hidden area stays in the file.
  function cropSPS(nal, rect) {
    const s = readSPS(nal);
    const crop = [rect.x / s.cropX, (s.codedW - rect.x - rect.w) / s.cropX, rect.y / s.cropY, (s.codedH - rect.y - rect.h) / s.cropY];
    if (!crop.every((v) => Number.isInteger(v) && v >= 0)) throw new Error('Crop area does not fit this video');
    const out = [];
    const bitAt = (i) => (s.data[i >> 3] >> (7 - (i & 7))) & 1;
    let stop = s.data.length * 8 - 1;
    while (stop > s.cropEnd && !bitAt(stop)) stop--; // rbsp stop bit
    for (let i = 0; i < s.cropAt; i++) out.push(bitAt(i));
    out.push(1);
    for (const v of crop) { const b = (v + 1).toString(2); for (let i = 1; i < b.length; i++) out.push(0); for (const d of b) out.push(+d); }
    for (let i = s.cropEnd; i < stop; i++) out.push(bitAt(i));
    out.push(1);
    while (out.length % 8) out.push(0);
    const bytes = [nal[0]];
    let zeros = 0;
    for (let i = 0; i < out.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = v * 2 + out[i + j];
      if (zeros >= 2 && v <= 3) { bytes.push(3); zeros = 0; } // emulation prevention
      bytes.push(v);
      zeros = v === 0 ? zeros + 1 : 0;
    }
    return Uint8Array.from(bytes);
  }

  // Each camera's 640x480 spot in the 1280x960 recording.
  const QUADRANTS = { front: [0, 0], rear: [640, 0], left: [0, 480], right: [640, 480] };
  // Clip showing one camera. Needs an unpacked clip with Uint8Array NALs: every in-stream SPS is
  // swapped too, since players re-read it at each keyframe.
  function crop(clip, cam) {
    if (clip.region) throw new Error('crop needs an unpacked clip');
    const [x, y] = QUADRANTS[cam];
    const sps = cropSPS(clip.sps, { x, y, w: 640, h: 480 });
    return { ...clip, sps, aus: clip.aus.map((a) => ({ ...a, nals: a.nals.map((n) => ((n[0] & 31) === 7 ? sps : n)) })) };
  }

  // Leapmotor SEI: type 5 (user data unregistered), fixed UUID, then u64 LE timestamp in ns.
  function seiTimeUs(nal) {
    const d = rbsp(nal.subarray(0, Math.min(nal.length, 64)));
    if (d.length < 27 || d[1] !== 5) return null;
    for (let i = 0; i < 16; i++) if (d[3 + i] !== LEAP_UUID[i]) return null;
    const ns = new DataView(d.buffer, d.byteOffset + 19, 8).getBigUint64(0, true);
    return Number(ns / 1000n);
  }

  function splitNals(b) {
    const nals = [];
    let start = -1;
    // Trailing zero bytes belong to the byte stream (padding / next start code), not to the NAL.
    const push = (end) => { while (end > start && b[end - 1] === 0) end--; if (end > start) nals.push(b.subarray(start, end)); };
    for (let i = 0; i + 2 < b.length; i++) {
      if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1) {
        if (start >= 0) push(i);
        start = i + 3;
        i += 2;
      }
    }
    if (start >= 0) push(b.length);
    return nals;
  }

  function accessUnits(nals) {
    const aus = [];
    let cur = null, sps = null, pps = null;
    for (const nal of nals) {
      const t = nal[0] & 31;
      const vcl = t === 1 || t === 5;
      const firstSlice = vcl && (nal[1] & 0x80) !== 0; // first_mb_in_slice == 0
      if (!cur || t === 9 || (cur.vcl && (!vcl || firstSlice))) {
        cur = { nals: [], vcl: false, key: false, ts: null };
        aus.push(cur);
      }
      if (t === 7 && !sps) sps = nal;
      if (t === 8 && !pps) pps = nal;
      if (t === 6 && cur.ts === null) cur.ts = seiTimeUs(nal);
      if (vcl) { cur.vcl = true; if (t === 5) cur.key = true; }
      if (t !== 9) cur.nals.push(nal);
    }
    return { aus: aus.filter((a) => a.vcl), sps, pps };
  }

  function timestamps(aus) {
    const exact = aus.every((a) => a.ts !== null);
    const step = TIMESCALE / FALLBACK_FPS;
    if (!exact) return { pts: aus.map((_, i) => Math.round(i * step)), exact };
    // Frame gaps clamped to [1 tick, 1 s]: keeps time increasing, and a parked car or clock jump
    // between clips shows as a 1 s pause instead of a long freeze.
    let pos = 0;
    const pts = aus.map((a, i) => {
      if (i) pos += Math.min(Math.max(Math.round(((a.ts - aus[i - 1].ts) * TIMESCALE) / 1e6), 1), TIMESCALE);
      return pos;
    });
    return { pts, exact };
  }

  // --- MP4 box writing ---
  function u8(...v) { return Uint8Array.from(v); }
  function u16(v) { return u8(v >> 8, v & 255); }
  function u32(v) { return u8(v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255); }
  function str(s) { return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
  function zeros(n) { return new Uint8Array(n); }
  function cat(parts) {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function box(type, ...parts) { const body = cat(parts); return cat([u32(body.length + 8), str(type), body]); }
  function fullbox(type, version, flags, ...parts) { return box(type, u32((version << 24) | flags), ...parts); }
  const MATRIX = cat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);

  function u64(v) { return cat([u32(Math.floor(v / 2 ** 32)), u32(v >>> 0)]); }
  // A NAL is a Uint8Array, or a Blob (file slice) when the caller wants to keep data out of memory.
  function len(n) { return n.size ?? n.length; }

  function moov(info, sizes, offsets, durations, keys, mp4Time, durMs, durTicks) {
    const { sps, pps, w, h, spsInfo } = info;
    const avcC = box('avcC', u8(1, spsInfo.profile, spsInfo.compat, spsInfo.level, 0xff, 0xe1),
      u16(sps.length), sps, u8(1), u16(pps.length), pps);
    const avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(w), u16(h), u32(0x480000), u32(0x480000),
      u32(0), u16(1), zeros(32), u16(0x18), u16(0xffff), avcC);
    // stts: run-length encode durations
    const runs = [];
    for (const d of durations) {
      if (runs.length && runs[runs.length - 1][1] === d) runs[runs.length - 1][0]++;
      else runs.push([1, d]);
    }
    const stbl = box('stbl',
      fullbox('stsd', 0, 0, u32(1), avc1),
      fullbox('stts', 0, 0, u32(runs.length), ...runs.map(([c, d]) => cat([u32(c), u32(d)]))),
      fullbox('stss', 0, 0, u32(keys.length), ...keys.map((k) => u32(k + 1))),
      fullbox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
      fullbox('stsz', 0, 0, u32(0), u32(sizes.length), ...sizes.map(u32)),
      info.big
        ? fullbox('co64', 0, 0, u32(offsets.length), ...offsets.map(u64))
        : fullbox('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)));
    const minf = box('minf',
      fullbox('vmhd', 0, 1, zeros(8)),
      box('dinf', fullbox('dref', 0, 0, u32(1), fullbox('url ', 0, 1))),
      stbl);
    const mdia = box('mdia',
      fullbox('mdhd', 0, 0, u32(mp4Time), u32(mp4Time), u32(TIMESCALE), u32(durTicks), u16(0x55c4), u16(0)),
      fullbox('hdlr', 0, 0, u32(0), str('vide'), zeros(12), str('VideoHandler'), u8(0)),
      minf);
    const tkhd = fullbox('tkhd', 0, 3, u32(mp4Time), u32(mp4Time), u32(1), u32(0), u32(durMs),
      zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(w * 65536), u32(h * 65536));
    const mvhd = fullbox('mvhd', 0, 0, u32(mp4Time), u32(mp4Time), u32(1000), u32(durMs),
      u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2));
    return box('moov', mvhd, box('trak', tkhd, mdia));
  }

  // Parse one .h264 file (Uint8Array) into frames. NALs are subarrays of `bytes`.
  function parse(bytes) {
    const { aus, sps, pps } = accessUnits(splitNals(bytes));
    if (!aus.length || !sps || !pps) throw new Error('No H.264 video found in this file');
    // The car's per-frame times jitter (33-55 ms, sometimes 130+), but the picture moves evenly
    // (measured: same motion per frame whatever the gap). Using them as-is made playback stutter, so
    // spread the frames evenly between the file's first and last time: same length, smooth motion.
    const n = aus.length;
    if (n > 1 && aus.every((a) => a.ts !== null)) {
      const first = aus[0].ts, step = (aus[n - 1].ts - first) / (n - 1);
      if (step > 0) aus.forEach((a, i) => { a.ts = Math.round(first + i * step); });
    }
    return { aus, sps: sps.slice(), pps: pps.slice() };
  }

  // Mux one or more parsed clips (in play order) into one MP4. Output: { blobParts, info }, a fast-start MP4.
  // opts.anonymous: leave the recording date out of the file.
  function mux(clips, opts = {}) {
    const { sps, pps } = clips[0];
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    for (const c of clips) {
      if (!same(c.sps, sps) || !same(c.pps, pps)) {
        throw new Error('These clips have different video settings and cannot be merged');
      }
    }
    const aus = clips.flatMap((c) => c.aus);
    const spsInfo = parseSPS(sps);
    const { pts, exact } = timestamps(aus);
    const durations = pts.map((p, i) => (i + 1 < pts.length ? pts[i + 1] - p : (pts.length > 1 ? pts[i] - pts[i - 1] : TIMESCALE / FALLBACK_FPS)));
    const durTicks = pts[pts.length - 1] + durations[durations.length - 1];
    if (durTicks > 0xffffffff) throw new Error('Video too long (over 13 hours)');
    const durMs = Math.round((durTicks * 1000) / TIMESCALE);
    const startUs = exact ? aus[0].ts : Date.now() * 1000;
    const mp4Time = opts.anonymous ? 0 : Math.floor(startUs / 1e6) + 2082844800; // seconds since 1904

    // Sample layout in the mdat payload. A packed clip contributes its whole buffer as one part
    // (fast); otherwise each NAL gets a 4-byte length part.
    const sizes = [], rel = [], dataParts = [];
    let payload = 0;
    for (const c of clips) {
      if (c.region) {
        for (const a of c.aus) { sizes.push(a.size); rel.push(payload + a.start); }
        dataParts.push(c.region);
        payload += len(c.region);
      } else {
        for (const a of c.aus) {
          let s = 0;
          for (const n of a.nals) { dataParts.push(u32(len(n)), n); s += 4 + len(n); }
          sizes.push(s); rel.push(payload); payload += s;
        }
      }
    }
    const keys = [];
    aus.forEach((a, i) => { if (a.key) keys.push(i); });
    const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
    // Files over 4 GB need 64-bit chunk offsets (co64) and a 64-bit mdat size. The margin covers moov.
    const big = ftyp.length + 16 + payload + sizes.length * 40 + 1e6 > 0xffffffff;
    const info = { sps, pps, spsInfo, w: spsInfo.width, h: spsInfo.height, big };
    const offsetsFrom = (base) => rel.map((r) => base + r);
    const mdatHead = big ? cat([u32(1), str('mdat'), u64(16 + payload)]) : cat([u32(8 + payload), str('mdat')]);
    // moov size doesn't depend on offset values, so build once to measure, then for real.
    const probe = moov(info, sizes, offsetsFrom(0), durations, keys, mp4Time, durMs, durTicks);
    const head = ftyp.length + probe.length + mdatHead.length;
    const moovBox = moov(info, sizes, offsetsFrom(head), durations, keys, mp4Time, durMs, durTicks);

    return {
      blobParts: [ftyp, moovBox, mdatHead, ...dataParts],
      samples: { offsets: offsetsFrom(head), sizes },
      info: { width: info.w, height: info.h, frames: aus.length, durationSec: durMs / 1000, exactTiming: exact, startUs: exact && !opts.anonymous ? startUs : null },
    };
  }

  // Turns the file's own bytes into MP4 sample data by overwriting each 4-byte start code with the
  // NAL length, so the whole file can go into the MP4 as one piece. Modifies `bytes`.
  // Returns false (bytes untouched) for streams where that doesn't line up, e.g. 3-byte start codes.
  function pack(bytes, clip) {
    const at = (n) => n.byteOffset - bytes.byteOffset;
    for (const a of clip.aus) {
      for (let k = 0; k < a.nals.length; k++) {
        const o = at(a.nals[k]);
        if (o < 4 || bytes[o - 4] !== 0) return false;
        if (k && at(a.nals[k - 1]) + a.nals[k - 1].length + 4 !== o) return false; // padding inside a frame
      }
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (const a of clip.aus) {
      for (const n of a.nals) view.setUint32(at(n) - 4, n.length);
      const first = a.nals[0], last = a.nals[a.nals.length - 1];
      a.start = at(first) - 4;
      a.size = at(last) + last.length - a.start;
      a.nals = null;
    }
    clip.region = bytes;
    return true;
  }

  // Start time in seconds of every frame, on the same timeline as mux.
  function frameTimes(clips) { return timestamps(clips.flatMap((c) => c.aus)).pts.map((p) => p / TIMESCALE); }
  function frameAt(times, sec) { let i = 0; while (i + 1 < times.length && times[i + 1] <= sec + 1e-4) i++; return i; }
  // Where to seek for the previous (dir -1) or next (1) frame: the middle of it, so rounding can't show its neighbour.
  function stepTime(times, sec, dir) {
    const i = Math.min(Math.max(frameAt(times, sec) + dir, 0), times.length - 1);
    return (times[i] + (times[i + 1] ?? times[i] + 1 / FALLBACK_FPS)) / 2;
  }

  // Keeps output time fromSec..toSec of clips (same timeline as mux). A video can only start on a
  // keyframe, so the cut starts at the last keyframe at or before fromSec (at most ~1 s earlier).
  // Returns new clips; the originals are not changed.
  function trim(clips, fromSec, toSec) {
    const all = clips.flatMap((c) => c.aus);
    const { pts } = timestamps(all);
    const at = (i) => pts[i] / TIMESCALE;
    let a = 0, b = all.length;
    for (let i = 0; i < all.length && at(i) <= fromSec; i++) if (all[i].key) a = i;
    for (let i = a + 1; i < all.length; i++) if (at(i) >= toSec) { b = i; break; }
    const out = [];
    let base = 0;
    for (const c of clips) {
      const lo = Math.max(a - base, 0), hi = Math.min(b - base, c.aus.length);
      base += c.aus.length;
      if (lo >= hi) continue;
      let aus = c.aus.slice(lo, hi), region = c.region;
      if (region) { // packed: keep only the bytes of the kept frames
        const s = aus[0].start, last = aus[aus.length - 1];
        region = region.subarray ? region.subarray(s, last.start + last.size) : region.slice(s, last.start + last.size);
        aus = aus.map((x) => ({ ...x, start: x.start - s }));
      }
      out.push({ ...c, aus, region });
    }
    return out;
  }

  function convert(bytes) { const clip = parse(bytes); pack(bytes, clip); return mux([clip]); }

  const api = { convert, parse, pack, mux, trim, frameTimes, frameAt, stepTime, parseSPS, seiTimeUs, cropSPS, crop, QUADRANTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LeapDashcam = api;
})(this);
