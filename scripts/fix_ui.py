from pathlib import Path

# 1. engine: shelf yield 0.03 + helper
e = Path("src/game/engine.ts")
es = e.read_text(encoding="utf-8")
if "val * 0.03" not in es:
    es = es.replace("return acc + val * 0.016;", "return acc + val * 0.03;")
if "toyYieldPerSec" not in es:
    es += """
export function toyYieldPerSec(s: GameState, id: string): number {
  const def = TOY_MAP[id];
  const owned = s.toys[id];
  if (!def || !owned) return 0;
  const val = def.value * (1 + (owned.level - 1) * 0.35);
  return val * 0.03 * (1 + baseUniqueTotal(s) * 0.05) * goldMult(s);
}
"""
e.write_text(es, encoding="utf-8")

d = Path("src/game/data.ts")
ds = d.read_text(encoding="utf-8")
if "if (n < 10)" not in ds:
    ds = ds.replace("  if (n < 1000) return Math.floor(n).toString();", "  if (n < 10) return (Math.round(n * 10) / 10).toString();\n  if (n < 1000) return Math.floor(n).toString();")
d.write_text(ds, encoding="utf-8")

# 2. RibbonBox label fixes
r = Path("src/components/RibbonBox.tsx")
rs = r.read_text(encoding="utf-8")
rs = rs.replace("""            <div
              className="-mt-2 rounded-full px-2 py-0.5 text-[9px] font-black text-white shadow ring-1 ring-white/50"
              style={{ backgroundColor: '#000000aa' }}
            >
              {pull > 20 ? `拉力 ${Math.min(100, Math.round((pull / 48) * 100))}%` : '拉丝带 ↑'}
            </div>""",
"""            <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-black text-amber-200 shadow ring-1 ring-amber-300/40">
              {pull > 20 ? `拉力 ${Math.min(100, Math.round((pull / 48) * 100))}%` : '往上拉丝带拆盒'}
            </div>""")
rs = rs.replace("""            <div className="pointer-events-none absolute inset-x-0 bottom-[13%] z-20 flex justify-center">
              <div className="rounded-lg bg-[#fffdf6]/92 px-2.5 py-0.5 text-center shadow ring-1 ring-amber-700/30">
                <div className="font-display text-xs font-black text-[#4a2c0d]">{title}</div>
                <div className="text-[7px] font-semibold tracking-wider text-[#8a6330]">{subTitle}</div>
              </div>
            </div>""",
"""            <div className="pointer-events-none mt-1 flex justify-center">
              <div className="rounded-lg bg-[#2b1b0d]/88 px-3 py-1 text-center text-amber-100 shadow-md">
                <div className="font-display text-xs font-black">{title} · 盲盒</div>
              </div>
            </div>""")
rs = rs.replace("  subTitle: string;\n", "  subTitle?: string;\n")
r.write_text(rs, encoding="utf-8")

# 3. App fixes
a = Path("src/App.tsx")
s = a.read_text(encoding="utf-8")
if "Wrench," not in s:
    s = s.replace("  Sparkles,\n", "  Sparkles,\n  Wrench,\n")
if "toyYieldPerSec" not in s:
    s = s.replace("  shelfGoldPerSec,\n", "  shelfGoldPerSec,\n  toyYieldPerSec,\n")

s = s.replace("""const UPGRADE_ICONS: Record<UpgradeId, string> = {
  luck: '🍀',
  recycle: '♻️',
  shelf: '🏛️',
  auto: '🤖',
  offline: '🌙',
};""", """const UPGRADE_ICONS: Record<UpgradeId, { txt: string; bg: string }> = {
  luck: { txt: '欧', bg: '#f59e0b' },
  recycle: { txt: '收', bg: '#10b981' },
  shelf: { txt: '展', bg: '#8b5cf6' },
  auto: { txt: '机', bg: '#06b6d4' },
  offline: { txt: '夜', bg: '#6366f1' },
};""")

s = s.replace("  const lastSeSoundAt = useRef(0);", "  const lastSeSoundAt = useRef(0);\n  const chaserTimer = useRef<number | null>(null);\n  const unlockTimer = useRef<number | null>(null);")
s = s.replace("""    setChaserBanner({
      toyId,
      title: extraTitle ?? '👑 大隐藏！！',
      sub: `${toy.name} · 估值 ¥${formatNum(toy.value)} · 声望 +5`,
    });""", """    setChaserBanner({
      toyId,
      title: extraTitle ?? '大隐藏！！',
      sub: `${toy.name} · 估值 ¥${formatNum(toy.value)} · 声望 +5`,
    });
    if (chaserTimer.current) window.clearTimeout(chaserTimer.current);
    chaserTimer.current = window.setTimeout(() => setChaserBanner(null), 2600);""")
s = s.replace("setTimeout(() => setUnlockBanner(null), 4200);", "if (unlockTimer.current) window.clearTimeout(unlockTimer.current);\n      unlockTimer.current = window.setTimeout(() => setUnlockBanner(null), 4200);")
s = s.replace("title: hasSe.length > 1 ? `👑 连出 ${hasSe.length} 只大隐藏！！` : undefined", "title: hasSe.length > 1 ? `连出 ${hasSe.length} 只大隐藏！！` : undefined")
s = s.replace("triggerChaser(pick.id, '🎰 福袋爆出大隐藏！！');", "triggerChaser(pick.id, '福袋爆出大隐藏！！');")
s = s.replace("🎉 解锁新盲盒：", "新系列解锁：")

old_tabs = """            <button
              onClick={() => {
                setLeftTab('boxes');
                sfx.click();
              }}
              className={`rounded-lg py-1.5 text-xs font-black transition ${leftTab === 'boxes' ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black' : 'text-amber-100/60'}`}
            >
              🎁 选盲盒
            </button>
            <button
              onClick={() => {
                setLeftTab('upgrade');
                sfx.click();
              }}
              className={`rounded-lg py-1.5 text-xs font-black transition ${leftTab === 'upgrade' ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black' : 'text-amber-100/60'}`}
            >
              🔧 流水线强化
            </button>"""
new_tabs = """            <button
              onClick={() => {
                setLeftTab('boxes');
                sfx.click();
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-black transition ${leftTab === 'boxes' ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black' : 'text-amber-100/60'}`}
            >
              <Gift className="h-3.5 w-3.5" /> 选盲盒
            </button>
            <button
              onClick={() => {
                setLeftTab('upgrade');
                sfx.click();
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-black transition ${leftTab === 'upgrade' ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black' : 'text-amber-100/60'}`}
            >
              <Wrench className="h-3.5 w-3.5" /> 流水线强化
            </button>"""
s = s.replace(old_tabs, new_tabs)
s = s.replace("<span>{UPGRADE_ICONS[u.id]} {u.name}</span>", '<span className="flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-black text-white" style={{ backgroundColor: UPGRADE_ICONS[u.id].bg }}>{UPGRADE_ICONS[u.id].txt}</span>{u.name}</span>')

s = s.replace("const perSec = (t.value * (1 + (lv - 1) * 0.35)) * 0.016 * (1 + baseUniqueTotal(gameState) * 0.05);",
              "const perSec = toyYieldPerSec(gameState, tid);\n                void lv;")
s = s.replace("🧸 展示架 · 摆在架上的公仔持续产金币", "展示架 · 摆在架上的公仔持续产金币")

s = s.replace('<div className="relative z-20 mx-auto mb-16 flex min-h-[6.5rem] items-end justify-center gap-4 sm:gap-7">',
              '<div className="relative z-20 mx-auto mb-3 flex h-28 shrink-0 items-end justify-center gap-4 sm:gap-7">')
s = s.replace("""          <div className="absolute bottom-5 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center">
            <div className="mb-1.5 text-[10px] font-bold text-[#4a2f12]/75 drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
              {combo > 1 ? `🔥 连拆 x${combo} · ` : ''}拉丝带 / 点按钮 / 按住空格 都能拆
            </div>""",
"""          <div className="relative z-40 flex shrink-0 flex-col items-center">
            <div className="mb-1 text-[10px] font-bold text-[#4a2f12]/80">
              {combo > 1 ? `连拆连击 x${combo} · ` : ''}拉丝带 / 点按钮 / 按住空格 都能拆
            </div>""")
s = s.replace("rounded-2xl py-3.5 text-lg font-black tracking-wider", "h-14 w-72 rounded-2xl text-lg font-black tracking-wider")
s = s.replace('<aside className="flex flex-col gap-3 lg:max-h-full lg:overflow-y-auto">', '<aside className="flex flex-col gap-3 lg:max-h-full lg:overflow-y-auto [&>*]:shrink-0">')
s = s.replace('className="pointer-events-none fixed inset-x-0 top-4 z-[97] flex flex-col items-center gap-2"', 'className="pointer-events-none fixed inset-x-0 top-4 z-[80] flex flex-col items-center gap-2"')
a.write_text(s, encoding="utf-8")

b = Path("src/components/BinderModal.tsx")
bs = b.read_text(encoding="utf-8")
bs = bs.replace('<div className="space-y-3.5 rounded-xl bg-[#1b130d]/95', '<div className="space-y-3.5 rounded-xl bg-[#1b130d]/95 [&>*]:shrink-0')
bs = bs.replace("👑 大隐藏款（SE）", "★ 大隐藏款（SE）")
b.write_text(bs, encoding="utf-8")
print("UI fixes applied OK")
