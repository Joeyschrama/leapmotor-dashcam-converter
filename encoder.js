// Edit mode: re-encodes the video in the browser (WebCodecs) to keep only some cameras and black out
// the speed, date and VIN the car burns into the image. The layout helpers also run in Node (test.js).
(function (root) {
  'use strict';
  const L = typeof module !== 'undefined' && module.exports ? require('./converter.js') : root.LeapDashcam;
  const ORDER = ['front', 'rear', 'left', 'right'];

  // On-screen text in the 1280x960 recording (measured on a Leapmotor B05, with a few px margin;
  // the speed box leaves room for three digits).
  const OVERLAYS = {
    speed: { cam: 'front', x: 38, y: 30, w: 162, h: 40 },
    date: { cam: 'rear', x: 1014, y: 30, w: 258, h: 36 },
    vin: { cam: 'right', x: 964, y: 895, w: 308, h: 36 },
  };

  // 1 camera: 640x480. 2: side by side. 3 or 4: the recorded 2x2 grid (a left-out camera stays black).
  function layout(cams) {
    const kept = ORDER.filter((c) => cams.includes(c));
    const grid = kept.length > 2;
    const tiles = kept.map((cam, i) => {
      const [sx, sy] = L.QUADRANTS[cam];
      return { cam, sx, sy, dx: grid ? sx : i * 640, dy: grid ? sy : 0 };
    });
    return { width: kept.length > 1 ? 1280 : 640, height: grid ? 960 : 480, tiles };
  }

  // Black boxes in output pixels; an overlay whose camera isn't in the output gets none.
  function masks(lay, hide) {
    const out = [];
    for (const key of Object.keys(OVERLAYS)) {
      const o = OVERLAYS[key], t = lay.tiles.find((x) => x.cam === o.cam);
      if (hide[key] && t) out.push({ x: o.x - t.sx + t.dx, y: o.y - t.sy + t.dy, w: o.w, h: o.h });
    }
    return out;
  }

  // Copies one 640x480 camera. Clips and shifts the whole frame instead of giving drawImage a source
  // rectangle: WebKit ignores that rectangle for a VideoFrame, so the hidden text ended up beside its box.
  function drawPart(ctx, frame, sx, sy, dx, dy) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, 640, 480);
    ctx.clip();
    ctx.drawImage(frame, dx - sx, dy - sy);
    ctx.restore();
  }

  // Draws one recorded frame (VideoFrame or <video>) in the output layout, with the black boxes on top.
  function drawFrame(ctx, lay, boxes, frame) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, lay.width, lay.height);
    for (const t of lay.tiles) drawPart(ctx, frame, t.sx, t.sy, t.dx, t.dy);
    for (const m of boxes) ctx.fillRect(m.x, m.y, m.w, m.h);
  }

  function outputs({ cams, separate }) {
    if (!separate) return [{ cams, suffix: '' }];
    return ORDER.filter((c) => cams.includes(c)).map((c) => ({ cams: [c], suffix: ' ' + c }));
  }

  // The encoder's frames have no car timestamps: give them the source frame times (null = unknown).
  function retime(clip, ts) {
    if (clip.aus.length !== ts.length) throw new Error(`Re-encoding gave ${clip.aus.length} frames instead of ${ts.length}`);
    clip.aus.forEach((a, i) => { a.ts = ts[i]; });
    return clip;
  }

  // --- Browser only: WebCodecs ---
  const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']; // High, Main, Baseline; level 4.0 fits 1280x960
  async function encoderConfig(width, height, bitrate) {
    for (const codec of CODECS) {
      const cfg = { codec, width, height, bitrate, framerate: 25, avc: { format: 'annexb' } };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { /* try the next */ }
    }
    return null;
  }
  async function supported() {
    if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') return false;
    return !!(await encoderConfig(1280, 960, 8e6));
  }

  const codecOf = (sps) => 'avc1.' + [1, 2, 3].map((i) => sps[i].toString(16).padStart(2, '0')).join('');
  const annexB = (nals) => {
    const out = new Uint8Array(nals.reduce((s, n) => s + 4 + n.length, 0));
    let o = 0;
    for (const n of nals) { out.set([0, 0, 0, 1], o); out.set(n, o + 4); o += 4 + n.length; }
    return out;
  };
  const concat = (parts) => {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };
  const aborted = () => new DOMException('Cancelled', 'AbortError');

  // clips: parsed, unpacked (Uint8Array NALs), possibly trimmed. One decode pass feeds one encoder
  // per output. Resolves to [{ blobParts, info, suffix }]. opts.maxBps caps the bitrate (for all four
  // cameras; fewer cameras get their share) to make a smaller file.
  async function encode(clips, opts, onProgress = () => {}, signal = null) {
    let aus = clips.flatMap((c) => c.aus);
    aus = aus.slice(Math.max(aus.findIndex((a) => a.key), 0)); // decoding must start on a keyframe
    if (!aus.length) throw new Error('No frames to encode');
    const srcTs = aus.map((a) => a.ts);
    const bytes = aus.reduce((s, a) => s + a.nals.reduce((t, n) => t + n.length, 0), 0);
    const durSec = L.mux([{ ...clips[0], aus }]).info.durationSec;
    const bitsPerPixel = Math.min((bytes * 8) / durSec, opts.maxBps || Infinity) / (1280 * 960); // per second, so the output looks like the source

    // The feed loop sleeps until a codec takes work off its queue (event-driven: timers are throttled
    // in background tabs, which would make a long export crawl when the user switches tabs).
    let wake = null;
    const nudge = () => { if (wake) { const w = wake; wake = null; w(); } };
    let failed = null;
    const fail = (e) => { failed = failed || e; nudge(); };
    const outs = [];
    for (const o of outputs(opts)) {
      const lay = layout(o.cams);
      const cfg = await encoderConfig(lay.width, lay.height, Math.round(bitsPerPixel * lay.width * lay.height));
      if (!cfg) throw new Error('This browser can’t encode H.264 video');
      const canvas = new OffscreenCanvas(lay.width, lay.height);
      const out = { ...o, lay, boxes: masks(lay, opts.hide || {}), ctx: canvas.getContext('2d'), canvas, chunks: [], last: -1 };
      out.enc = new VideoEncoder({
        output: (chunk) => {
          if (chunk.timestamp <= out.last) fail(new Error('Encoder reordered frames')); // mux can't store B-frames
          out.last = chunk.timestamp;
          const b = new Uint8Array(chunk.byteLength);
          chunk.copyTo(b);
          out.chunks.push(b);
        },
        error: fail,
      });
      out.enc.configure(cfg);
      out.enc.addEventListener('dequeue', nudge);
      outs.push(out);
    }
    let done = 0;
    const dec = new VideoDecoder({
      output: (frame) => {
        try {
          const i = frame.timestamp;
          for (const o of outs) {
            drawFrame(o.ctx, o.lay, o.boxes, frame);
            const vf = new VideoFrame(o.canvas, { timestamp: i * 40000, duration: 40000 });
            o.enc.encode(vf, { keyFrame: i % 25 === 0 });
            vf.close();
          }
          onProgress(++done / aus.length);
        } catch (e) { fail(e); } finally { frame.close(); }
      },
      error: fail,
    });
    dec.configure({ codec: codecOf(clips[0].sps) });
    dec.addEventListener('dequeue', nudge);
    if (signal) signal.addEventListener('abort', nudge);
    const busy = () => dec.decodeQueueSize > 8 || outs.some((o) => o.enc.encodeQueueSize > 8);
    try {
      for (let i = 0; i < aus.length; i++) {
        while (busy() && !failed && !(signal && signal.aborted)) await new Promise((r) => { wake = r; setTimeout(nudge, 100); }); // timer: fallback only
        if (signal && signal.aborted) throw aborted();
        if (failed) throw failed;
        dec.decode(new EncodedVideoChunk({ type: aus[i].key ? 'key' : 'delta', timestamp: i, data: annexB(aus[i].nals) }));
      }
      await dec.flush();
      await Promise.all(outs.map((o) => o.enc.flush()));
      if (failed) throw failed;
      if (signal && signal.aborted) throw aborted();
    } finally {
      for (const c of [dec, ...outs.map((o) => o.enc)]) if (c.state !== 'closed') c.close();
    }
    return outs.map((o) => {
      const clip = retime(L.parse(concat(o.chunks)), srcTs);
      return { ...L.mux([clip], { anonymous: !!(opts.hide && opts.hide.date) }), suffix: o.suffix };
    });
  }

  // First picture of a recording as a small JPEG data: URL, for the list. Front camera only, or the whole
  // picture if it isn't the known 2x2 layout. head: the start of the file, unpacked. Null if it can't be decoded.
  async function thumbnail(head) {
    if (typeof VideoDecoder === 'undefined') return null;
    let dec = null;
    try {
      const clip = L.parse(head), au = clip.aus.find((a) => a.key);
      const canvas = document.createElement('canvas');
      canvas.width = 208; canvas.height = 156;
      let url = null;
      dec = new VideoDecoder({
        output: (frame) => {
          const quad = frame.displayWidth === 1280 && frame.displayHeight === 960;
          // Twice the size shows only the front camera; a source rectangle doesn't work in WebKit (see drawPart).
          canvas.getContext('2d').drawImage(frame, 0, 0, quad ? 416 : 208, quad ? 312 : 156);
          frame.close();
          url = canvas.toDataURL('image/jpeg', 0.75);
        },
        error: () => {},
      });
      dec.configure({ codec: codecOf(clip.sps) });
      dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: annexB(au.nals) }));
      await Promise.race([dec.flush(), new Promise((r) => setTimeout(r, 3000))]);
      return url;
    } catch (e) { return null; } finally { if (dec && dec.state !== 'closed') dec.close(); }
  }

  const api = { OVERLAYS, layout, masks, drawFrame, outputs, retime, supported, encode, thumbnail };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LeapEncoder = api;
})(this);
