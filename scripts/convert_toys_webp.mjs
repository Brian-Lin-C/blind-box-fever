import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

async function convertTransparent(src, dst, width) {
  const meta = await sharp(src).metadata();
  const w = meta.width || 1024;
  const h = meta.height || 1024;
  // 精准擦除左下角小水印区域（x:0..108, y:h-46..h），保留主体与底座
  const erasePatch = await sharp({
    create: { width: 120, height: 58, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
  const buf = await sharp(src)
    .composite([{ input: erasePatch, left: 0, top: h - 58, blend: 'dest-out' }])
    .toBuffer();
  const tmp = dst + '.tmp';
  await sharp(buf).resize({ width }).webp({ quality: 88 }).toFile(tmp);
  fs.renameSync(tmp, dst);
}

async function run() {
  const dirs = ['public/art/toys', 'public/art/boxes', 'public/art/misc'];
  dirs.forEach((d) => fs.mkdirSync(path.join(root, d), { recursive: true }));

  const toysDir = path.join(root, 'art_raw/toys');
  let countT = 0;
  if (fs.existsSync(toysDir)) {
    for (const f of fs.readdirSync(toysDir).filter((x) => x.endsWith('.png'))) {
      try {
        await convertTransparent(path.join(toysDir, f), path.join(root, 'public/art/toys', f.replace('.png', '.webp')), 440);
        countT++;
      } catch (e) {
        console.warn('skip toy', f, e.message);
      }
    }
  }

  let countB = 0;
  const boxDir = path.join(root, 'art_raw/boxes');
  for (const f of fs.readdirSync(boxDir).filter((x) => x.endsWith('.png'))) {
    try {
      await convertTransparent(path.join(boxDir, f), path.join(root, 'public/art/boxes', f.replace('.png', '.webp')), 500);
      countB++;
    } catch (e) {
      console.warn('skip box', f, e.message);
    }
  }

  const machSrc = path.join(root, 'art_raw/misc/auto_machine.png');
  let hasM = false;
  if (fs.existsSync(machSrc)) {
    await convertTransparent(machSrc, path.join(root, 'public/art/misc/auto_machine.webp'), 480);
    hasM = true;
  }

  const tableSrc = path.join(root, 'art_raw/misc/toy_table.png');
  let hasTable = false;
  if (fs.existsSync(tableSrc)) {
    const meta = await sharp(tableSrc).metadata();
    await sharp(tableSrc)
      .extract({ left: 0, top: 0, width: meta.width, height: meta.height - 52 })
      .resize({ width: 1920 })
      .webp({ quality: 84 })
      .toFile(path.join(root, 'public/art/misc/toy_table.webp'));
    hasTable = true;
  }

  console.log(JSON.stringify({ toys: countT, boxes: countB, machine: hasM, table: hasTable }));
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
