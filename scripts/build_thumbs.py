# -*- coding: utf-8 -*-
"""生成网页小图标性能优化素材（不改变玩法与原图大图）：
1) 包装盒 box_*.webp 与机器图 auto_machine.webp：原地缩至最大 320px（界面显示≤120px，2x 视网膜仍清晰），体积省约 90%；
2) 公仔 toys/、怪款 memes/、瑕疵款 boots/ 原图保持不动（大图详情 InspectModal 继续用原图），
   额外生成 public/art/thumbs/<id>.webp（最大 256×256）供垫纸/展示架/图鉴格子等小图标使用，体积与解码内存省约 2/3。
新增美术素材后重跑：python scripts/build_thumbs.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'public' / 'art'
THUMBS = ART / 'thumbs'
THUMBS.mkdir(parents=True, exist_ok=True)

def resize_webp_in_place(p: Path, max_px: int, quality: int) -> tuple[int, int]:
    old_sz = p.stat().st_size
    with Image.open(p) as im:
        im = im.convert('RGBA')
        im.thumbnail((max_px, max_px), Image.LANCZOS)
        im.save(p, format='WEBP', quality=quality, method=4)
    return old_sz, p.stat().st_size

def make_thumb(src: Path, dst: Path, max_px: int = 256, quality: int = 80) -> tuple[int, int]:
    with Image.open(src) as im:
        im = im.convert('RGBA')
        im.thumbnail((max_px, max_px), Image.LANCZOS)
        im.save(dst, format='WEBP', quality=quality, method=4)
    return src.stat().st_size, dst.stat().st_size

def main():
    box_old = box_new = 0
    for p in sorted((ART / 'boxes').glob('*.webp')):
        a, b = resize_webp_in_place(p, 320, 82)
        box_old += a; box_new += b
    print(f'包装盒图: {box_old/1024:.0f}KB -> {box_new/1024:.0f}KB (省 {(1-box_new/box_old)*100:.1f}%)')

    m_old, m_new = resize_webp_in_place(ART / 'misc' / 'auto_machine.webp', 320, 82)
    print(f'机器图: {m_old/1024:.0f}KB -> {m_new/1024:.0f}KB')

    stems = {}
    collisions = []
    old_sum = new_sum = 0
    count = 0
    for sub in ['toys', 'memes', 'boots']:
        for p in sorted((ART / sub).glob('*.webp')):
            stem = p.stem
            if stem in stems:
                collisions.append((stem, stems[stem], str(p)))
            stems[stem] = sub
            a, b = make_thumb(p, THUMBS / f'{stem}.webp', 256, 80)
            old_sum += a; new_sum += b; count += 1
    print(f'小图标缩略图: 生成 {count} 张, 冲突 {len(collisions)} 个')
    print(f'小图标源集: {old_sum/1024/1024:.2f}MB -> 缩略图 {new_sum/1024/1024:.2f}MB (省 {(1-new_sum/old_sum)*100:.1f}%)')
    if collisions:
        raise RuntimeError(f'文件名冲突: {collisions}')

if __name__ == '__main__':
    main()
