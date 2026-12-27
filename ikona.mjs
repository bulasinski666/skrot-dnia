// Rysuje icon.png (512x512) bez dodatkowych bibliotek.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const N = 512, R = [200, 16, 46], W = [255, 255, 255], px = Buffer.alloc(N * (N * 3 + 1));
const shapes = [[0, 0, 512, 512, 0, R], [307, 179, 109, 237, 26, [245, 184, 194]], [102, 109, 276, 307, 26, W], [141, 154, 198, 45, 10, R], [141, 237, 90, 83, 10, R], [256, 237, 83, 20, 8, R], [256, 279, 83, 20, 8, R], [256, 320, 83, 20, 8, R], [141, 352, 198, 20, 8, R]];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let c = R;
  for (const [a, b, w, h, q, col] of shapes) {
    const d = Math.hypot(Math.max(a + q - x, x - (a + w - q), 0), Math.max(b + q - y, y - (b + h - q), 0)) - q, k = Math.min(1, Math.max(0, 0.5 - d));
    c = c.map((v, i) => v + (col[i] - v) * k);
  }
  c.forEach((v, i) => { px[y * (N * 3 + 1) + 1 + x * 3 + i] = Math.round(v); });
}
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head[8] = 8; head[9] = 2;
writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
