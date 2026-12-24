import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = (sub) => {
  const d = path.join(root, 'public', 'art', sub);
  fs.mkdirSync(d, { recursive: true });
  return d;
};

async function run() {
  const stats = { creatures: 0, packs: 0, misc: 0, bytes: 0 };

  // 1. 幻兽卡面：裁掉底部 64px 平台水印，缩放到宽 512
  const cDir = path.join(root, 'art_raw', 'creatures');
  const cOut = outDir('creatures');
  if (fs.existsSync(cDir)) {
    for (const f of fs.readdirSync(cDir).filter((x) => x.endsWith('.png'))) {
      try {
      const src = path.join(cDir, f);
      const dst = path.join(cOut, f.replace('.png', '.webp'));
      const meta = await sharp(src).metadata();
      const w = meta.width || 1024;
      const h = meta.height || 1536;
      await sharp(src)
        .extract({ left: 0, top: 0, width: w, height: h - 64 })
        .resize({ width: 512 })
        .webp({ quality: 84 })
        .toFile(dst + '.tmp');
      fs.renameSync(dst + '.tmp', dst);
      stats.creatures++;
      stats.bytes += fs.statSync(dst).size;
      } catch (e) { console.warn('Skip creature', f, e.message); }
    }
  }

  // 2. 卡包封面：保留透明通道，底部裁 28px
  const pDir = path.join(root, 'art_raw', 'packs');
  const pOut = outDir('packs');
  if (fs.existsSync(pDir)) {
    for (const f of fs.readdirSync(pDir).filter((x) => x.endsWith('.png'))) {
      try {
      const src = path.join(pDir, f);
      const dst = path.join(pOut, f.replace('.png', '.webp'));
      const meta = await sharp(src).metadata();
      const w = meta.width || 1024;
      const h = meta.height || 1536;
      const cropped = await sharp(src)
        .extract({ left: 0, top: 0, width: w, height: h - 36 })
        .toBuffer();
      await sharp(cropped)
        .composite([
          {
            input: await sharp({
              create: { width: 130, height: 110, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
            })
              .png()
              .toBuffer(),
            left: 0,
            top: h - 36 - 110,
            blend: 'dest-out',
          },
        ])
        .resize({ width: 420 })
        .webp({ quality: 88 })
        .toFile(dst);
      stats.packs++;
      stats.bytes += fs.statSync(dst).size;
      } catch (e) { console.warn('Skip pack', f, e.message); }
    }
  }

  // 3. 卡背与主背景
  const mOut = outDir('misc');
  const miscJobs = [
    { name: 'card_back.png', w: 480, cropBottom: 64, q: 88 },
    { name: 'bg_main.png', w: 1600, cropBottom: 48, q: 78 },
  ];
  for (const j of miscJobs) {
    const src = path.join(root, 'art_raw', 'misc', j.name);
    if (fs.existsSync(src)) {
      const meta = await sharp(src).metadata();
      const dst = path.join(mOut, j.name.replace('.png', '.webp'));
      await sharp(src)
        .extract({ left: 0, top: 0, width: meta.width, height: meta.height - j.cropBottom })
        .resize({ width: j.w })
        .webp({ quality: j.q })
        .toFile(dst);
      stats.misc++;
      stats.bytes += fs.statSync(dst).size;
    }
  }

  console.log(JSON.stringify(stats, null, 2));
  console.log('Total WebP size MB:', (stats.bytes / 1024 / 1024).toFixed(2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
