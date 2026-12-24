import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Trophy, Star } from 'lucide-react';
import { SERIES_LIST, SERIES_STYLE, ALL_TOYS, TOY_MAP, toyImgUrl, boxImgUrl, bootlegImgUrl, BOOTLEGS, formatNum } from '../game/data';
import { shelfGps, wallCapacity, setShelfToggle, toggleBootShowcase, isToyDiscovered, isSeriesSetCompleted, starLvOf } from '../game/engine';
import type { GameState, SeriesId } from '../game/types';
import { sfx } from '../game/sfx';
import { HiddenAura } from './HiddenAura';

export const ShowcaseModal: React.FC<{
  gameState: GameState;
  onChange: (s: GameState) => void;
  onClose: () => void;
  onInspect: (id: string) => void;
  onNotify: (msg: string) => void;
}> = ({ gameState, onChange, onClose, onInspect, onNotify }) => {
  const wallIds = gameState.shelfIds;
  const capW = wallCapacity(gameState);
  const completedSets = SERIES_LIST.filter((s) => isSeriesSetCompleted(gameState, s.id as SeriesId)).length;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#1e1610]/78 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="sticker-panel flex max-h-[93vh] w-full max-w-6xl flex-col overflow-y-auto rounded-2xl p-5"
      >
        {/* 顶部 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#3b2a1e]/15 pb-3">
          <div>
            <h2 className="text-xl font-black text-[#3b2a1e]">陈列室 · 收藏展柜与墙上 C 位</h2>
            <p className="text-xs font-semibold text-[#7d6650]">
              挂机总产出 <b className="text-emerald-700">+{formatNum(shelfGps(gameState))} 金/秒</b>
              {completedSets > 0 && <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[11px] font-black text-amber-900">已点亮 {completedSets} 套系列加成（+{completedSets * 15}% 全店产金）</span>}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-1.5 rounded-lg border-2 border-[#3b2a1e] bg-white px-2.5 py-1.5 text-xs font-bold text-[#3b2a1e]" title="默认关闭：新公仔都自动进下方大展柜，墙上 C 位由你自己挑喜欢的放">
              <input
                type="checkbox"
                checked={gameState.autoFillEmpty}
                onChange={(e) => onChange({ ...gameState, autoFillEmpty: e.target.checked })}
              />
              新公仔自动补墙上空位
            </label>
            <button onClick={onClose} className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl p-0" title="关闭">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 1. 墙上 C 位橱窗（独立，不影响展柜） */}
        <div className="mt-4 rounded-xl border-2 border-[#3b2a1e] bg-[#fff6db] p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-black">
            <span>🌟 墙上 C 位橱窗（只放你最喜欢的公仔，额外重点展示）</span>
            <span className="text-xs font-bold text-[#6b5543]">{wallIds.length}/{capW} 格</span>
          </div>
          <p className="mb-2.5 text-[11px] font-semibold text-[#7c6450]">点公仔下方「上墙」即可摆到这里；上墙后它<b>依然留在下方展柜里</b>，点「撤下墙」只是从墙上拿下来，绝不会弄丢展柜收藏。</p>
          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 md:grid-cols-8">
            {Array.from({ length: capW }).map((_, i) => {
              const tid = wallIds[i];
              if (!tid || !TOY_MAP[tid]) {
                return <div key={i} className="flex h-28 items-center justify-center rounded-xl border-2 border-dashed border-[#3b2a1e]/25 bg-white/50 text-xs font-bold text-[#8a735d]">空 C 位</div>;
              }
              const t = TOY_MAP[tid];
              const st = SERIES_STYLE[t.series];
              return (
                <div key={tid} className="flex flex-col items-center rounded-xl border-2 bg-white p-1.5 shadow-sm" style={{ borderColor: st.border }}>
                  <img src={toyImgUrl(tid)} alt={t.name} onClick={() => onInspect(tid)} className="h-14 w-full cursor-zoom-in object-contain" draggable={false} />
                  <span className="w-full truncate text-center text-[10px] font-black text-[#3b2a1e]">{st.badge}{t.name}</span>
                  <button
                    onClick={() => { onChange(setShelfToggle(gameState, tid)); sfx.click(); }}
                    className="mt-1 w-full rounded bg-[#f3e5cd] py-0.5 text-[9px] font-black text-[#5b4332] hover:bg-[#e8503a] hover:text-white"
                  >
                    撤下墙
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. 大玻璃展柜：六系列固定分区（全部 15 格含剪影，抽齐自动点亮系列加成） */}
        <div className="mt-4 rounded-xl border-2 border-[#3b2a1e] bg-[#fffaf0] p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-sm font-black">🖼️ 大玻璃展柜 · 系列套装收藏墙</span>
              <span className="ml-2 text-xs font-semibold text-[#7d6650]">抽到的公仔全部自动陈列在这里 · 集齐一套 15 款自动点亮系列陈列加成</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {SERIES_LIST.map((ser) => {
              const sid = ser.id as SeriesId;
              const st = SERIES_STYLE[sid];
              const list = ALL_TOYS.filter((t) => t.series === sid);
              const ownedCount = list.filter((t) => (gameState.toys[t.id]?.copies ?? 0) > 0).length;
              const litCount = list.filter((t) => isToyDiscovered(gameState, t.id)).length;
              const completed = isSeriesSetCompleted(gameState, sid);
              return (
                <div key={sid} className="relative overflow-hidden rounded-xl border-2 p-3" style={{ background: st.panelBg, borderColor: st.border }}>
                  <img src={boxImgUrl(sid)} alt="" className="pointer-events-none absolute -right-3 -top-3 h-28 w-28 object-contain opacity-10" draggable={false} />
                  <div className="relative z-10 mb-2 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#3b2a1e]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md border text-sm" style={{ backgroundColor: st.bg, borderColor: st.border }}>{st.badge}</span>
                      <span>{ser.name}专区</span>
                      <span className="text-[10px] font-bold text-[#7d6650]">图鉴 {litCount}/15 · 实物 {ownedCount}/15</span>
                    </div>
                    {completed ? (
                      <span className="flex items-center gap-1 rounded-lg border border-amber-700 bg-[#ffd84d] px-2 py-0.5 text-[10px] font-black text-[#7c2d12] shadow-sm">
                        <Trophy className="h-3 w-3" /> 系列加成已点亮 +15%
                      </span>
                    ) : (
                      <span className="rounded-lg bg-white/75 px-2 py-0.5 text-[10px] font-bold text-[#7d6650]">陈列加成进度 {ownedCount}/15</span>
                    )}
                  </div>

                  <div className="relative z-10 grid grid-cols-5 gap-1.5">
                    {list.map((t) => {
                      const owned = (gameState.toys[t.id]?.copies ?? 0) > 0;
                      const lit = isToyDiscovered(gameState, t.id);
                      const onWall = gameState.shelfIds.includes(t.id);
                      const qi = gameState.bestQuality[t.id];
                      const stLv = starLvOf(gameState, t.id);
                      const isHiddenR = t.rarity === 'SP' || t.rarity === 'SE';
                      return (
                        <div
                          key={t.id}
                          className={`flex flex-col items-center rounded-lg border-2 p-1 ${isHiddenR && owned ? 'bg-gradient-to-b from-amber-50 to-white' : 'bg-white/90'}`}
                          style={{ borderColor: isHiddenR ? (t.rarity === 'SE' ? '#d99a16' : '#db2777') : st.border, boxShadow: owned && t.rarity === 'SE' ? '0 0 8px rgba(251,191,36,0.6)' : undefined }}
                        >
                          <div className="flex w-full items-center justify-between text-[8px] font-black text-[#8c7259]">
                            <span>#{t.indexNo}</span>
                            {owned && t.rarity === 'SE' && <span title="大隐藏专属光效">👑</span>}{stLv > 1 && owned && <span className="text-amber-600">★{stLv}</span>}
                          </div>
                          <div className={`relative flex h-12 w-full items-center justify-center overflow-visible rounded ${owned && t.rarity === 'SE' ? 'bg-amber-100/60' : owned && t.rarity === 'SP' ? 'bg-pink-100/50' : ''}`}>
                            {owned && (t.rarity === 'SE' || t.rarity === 'SP') && <HiddenAura variant={t.rarity === 'SE' ? 'se' : 'sp'} />}
                            <img
                              src={toyImgUrl(t.id)}
                              alt={t.name}
                              onClick={() => onInspect(t.id)}
                              className={`relative z-10 h-12 w-full cursor-zoom-in object-contain ${owned ? '' : lit ? 'opacity-45 grayscale' : 'brightness-0 opacity-15'}`}
                              style={{ filter: owned && t.rarity === 'SE' ? 'drop-shadow(0 0 6px rgba(251,191,36,0.85))' : undefined }}
                              title={lit ? `${t.name}（点击查看大图）` : '未收录：抽到此款自动陈列点亮'}
                              draggable={false}
                            />
                          </div>
                          <span className="w-full truncate text-center text-[9px] font-black text-[#3b2a1e]">{lit ? t.name : '？？？'}</span>
                          <div className="mt-0.5 flex w-full items-center justify-between text-[8px] font-bold text-[#7c6450]">
                            {qi !== undefined && owned ? <span>{['残次','普通','良品','精品','极品'][qi]}</span> : <span>{t.rarity === 'SE' ? '大隐藏' : t.rarity === 'SP' ? '小隐藏' : t.rarity === 'SR' ? '典藏' : t.rarity === 'R' ? '珠光' : '常规'}</span>}
                          </div>
                          {owned ? (
                            <button
                              onClick={() => {
                                const next = setShelfToggle(gameState, t.id);
                                if (next === gameState) { onNotify('墙上 C 位满啦，先撤下墙上的一只再换'); return; }
                                onChange(next);
                                sfx.click();
                              }}
                              className={`mt-1 w-full rounded py-0.5 text-[9px] font-black ${onWall ? 'bg-[#ffd84d] text-[#7c2d12]' : 'bg-[#2cb67d] text-white hover:bg-emerald-600'}`}
                            >
                              {onWall ? '✓在墙·点撤下' : '上墙 ☆'}
                            </button>
                          ) : (
                            <div className="mt-1 flex h-4.5 w-full items-center justify-center text-[9px] font-bold text-[#b39b7d]">未收录</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. 邪神猎奇展位 */}
        <div className="mt-4 rounded-xl border-2 border-dashed border-[#e8503a] bg-[#fff0f0] p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs font-black text-[#b91c1c]">
            <span>😈 奇葩猎奇展示角（摆盗版邪神收门票，每只 +5 金/秒，桌面右侧展台同步展示，最多摆 2 只）</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {BOOTLEGS.map((b) => {
              const cnt = gameState.bootlegs[b.id] ?? 0;
              const disp = gameState.bootShowcaseIds.includes(b.id);
              return (
                <div key={b.id} className={`flex flex-col items-center rounded-xl border-2 p-2 ${disp ? 'border-[#e8503a] bg-[#ffe0e0]' : 'border-[#3b2a1e]/30 bg-white'}`}>
                  <img src={bootlegImgUrl(b.id)} alt={b.name} onClick={() => onInspect(b.id)} className={`h-14 w-full cursor-zoom-in object-contain ${cnt > 0 ? '' : 'brightness-0 opacity-20'}`} />
                  <span className="w-full truncate text-center text-[10px] font-black text-[#3b2a1e]">{cnt > 0 ? b.name : '未见过'}</span>
                  <button
                    disabled={cnt === 0}
                    onClick={() => {
                      const next = toggleBootShowcase(gameState, b.id);
                      if (next === gameState && !disp) onNotify('猎奇展示角最多 2 只');
                      else onChange(next);
                    }}
                    className={`mt-1 w-full rounded py-0.5 text-[10px] font-black ${cnt === 0 ? 'bg-gray-100 text-gray-400' : disp ? 'sticker-btn' : 'sticker-btn-mint'}`}
                  >
                    {disp ? '撤下猎奇位' : '摆上猎奇位'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <Star className="hidden" />
      </motion.div>
    </motion.div>,
    document.body,
  );
};
