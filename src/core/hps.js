export function decodeHps(ab, ac) {
  const v = new DataView(ab), rate = v.getUint32(8), nch = v.getUint32(12);
  const coef = []; for (let c = 0; c < nch; c++) { const k = []; for (let i = 0; i < 16; i++) k.push(v.getInt16(0x10 + 0x38 * c + 0x10 + i * 2)); coef.push(k); }
  const blocks = [], seen = new Set(); let p = 0x80, loopAt = -1;
  while (p !== 0xffffffff && p < ab.byteLength) {
    if (seen.has(p)) { loopAt = p; break; }
    seen.add(p); blocks.push(p); p = v.getUint32(p + 8);
  }
  const nib = b => v.getUint32(b + 4) + 1, count = n => n - 2 * Math.ceil(n / 16);
  let total = 0, loopStart = -1;
  for (const b of blocks) { if (b === loopAt) loopStart = total; total += count(nib(b)); }
  const buf = ac.createBuffer(nch, total, rate), bytes = new Uint8Array(ab);
  for (let c = 0; c < nch; c++) {
    const out = buf.getChannelData(c), k = coef[c]; let o = 0;
    for (const b of blocks) {
      const size = v.getUint32(b), half = size / nch, d = b + 0x20 + half * c, n = nib(b);
      let h1 = v.getInt16(b + 0xC + 8 * c + 2), h2 = v.getInt16(b + 0xC + 8 * c + 4), sc = 1, c1 = 0, c2 = 0;
      for (let i = 0; i < n; i++) {
        if (i % 16 === 0) { const hd = bytes[d + (i >> 1)]; sc = 1 << (hd & 15); c1 = k[(hd >> 4) * 2]; c2 = k[(hd >> 4) * 2 + 1]; i++; continue; }
        let x = (bytes[d + (i >> 1)] >> (i & 1 ? 0 : 4)) & 15; if (x >= 8) x -= 16;
        let s = (x * sc * 2048 + c1 * h1 + c2 * h2 + 1024) >> 11; s = s < -32768 ? -32768 : s > 32767 ? 32767 : s;
        out[o++] = s / 32768; h2 = h1; h1 = s;
      }
    }
  }
  return { buffer: buf, loopStart: loopStart >= 0 ? loopStart / rate : null };
}

export function decodeBrstm(ab, ac) {
  const v = new DataView(ab), bytes = new Uint8Array(ab), head = v.getUint32(0x10), base = head + 8;
  const info = base + v.getUint32(base + 4), chans = base + v.getUint32(base + 0x14);
  const loops = bytes[info + 1], nch = bytes[info + 2], rate = v.getUint16(info + 4), loopStart = v.getUint32(info + 8), total = v.getUint32(info + 0xC);
  const data = v.getUint32(info + 0x10), nblk = v.getUint32(info + 0x14), bsz = v.getUint32(info + 0x18), bsmp = v.getUint32(info + 0x1C), lastPad = v.getUint32(info + 0x28);
  const buf = ac.createBuffer(nch, total, rate);
  for (let c = 0; c < nch; c++) {
    const ci = base + v.getUint32(chans + 4 + c * 8 + 4), ad = base + v.getUint32(ci + 4), k = [];
    for (let i = 0; i < 16; i++) k.push(v.getInt16(ad + i * 2));
    let h1 = v.getInt16(ad + 0x24), h2 = v.getInt16(ad + 0x26), o = 0; const out = buf.getChannelData(c);
    for (let b = 0; b < nblk && o < total; b++) {
      const last = b === nblk - 1, d = data + b * bsz * nch + c * (last ? lastPad : bsz), end = Math.min(total, o + bsmp);
      for (let f = d; o < end; f += 8) {
        const hd = bytes[f], sc = 1 << (hd & 15), c1 = k[(hd >> 4) * 2], c2 = k[(hd >> 4) * 2 + 1];
        for (let i = 0; i < 14 && o < end; i++) {
          let x = (bytes[f + 1 + (i >> 1)] >> (i & 1 ? 0 : 4)) & 15; if (x >= 8) x -= 16;
          let s = (x * sc * 2048 + c1 * h1 + c2 * h2 + 1024) >> 11; s = s < -32768 ? -32768 : s > 32767 ? 32767 : s;
          out[o++] = s / 32768; h2 = h1; h1 = s;
        }
      }
    }
  }
  return { buffer: buf, loopStart: loops ? loopStart / rate : null };
}
