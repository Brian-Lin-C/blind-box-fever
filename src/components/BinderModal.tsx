import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, ZoomIn, Lock, Heart, Ticket, Star } from 'lucide-react';
import { ToyCard } from './ToyCard';
import {
  SERIES_LIST,
  SERIES_MAP,
  SERIES_STYLE,
  RARITY_INFO,
  TOY_MAP,
  ALL_TOYS,
  bootlegImgUrl,
  BOOTLEGS,
  formatNum,
  QUALITY_LIST,
  QUALITY_INFO,
  toyImgUrl,
  seriesUnlockLv,
} from '../game/data';
import {
  isToyDiscovered,
  claimMilestone,
  isMilestoneClaimed,
  upgradeToyStar,
  toyShardInfo,
  starLvOf,
  toggleLock,
  setShelfToggle,
  toggleBootShowcase,
  talentLv,
} from '../game/engine';
import type { GameState, SeriesId } from '../game/types';
import { sfx } from '../game/sfx';

export const BinderModal: React.FC<{
  gameState: GameState;
  onChange: (s: GameState) => void;
  onClose: () => void;
  onInspect: (toyId: string) => void;
  onNotify: (msg: string) => void;
}> = ({ gameState, onChange, onClose, onInspect, onNotify }) => {
  const [tab, setTab] = useState<'dex' | 'bootleg'>('dex');
  const [sid, setSid] = useState<SeriesId>('forest');
  const [selId, setSelId] = useState<string>('ft_01');

  const ser = SERIES_MAP[sid];
  const orderedToys = ALL_TOYS.filter((t) => t.series === sid); // 已按编号 01..15 排好
  const sps = orderedToys.filter((t) => t.rarity === 'SP');
  const seToy = orderedToys.find((t) => t.rarity === 'SE');
  const sel = TOY_MAP[selId] ?? orderedToys[0];
  const hasDex = isToyDiscovered(gameState, sel.id);
  const curQ = gameState.bestQuality[sel.id];
  const curStar = starLvOf(gameState, sel.id);
  const selShard = toyShardInfo(gameState, sel.id);
  const wishUnlocked = talentLv(gameState, 'wishPool') > 0;
  const spsLit = sps.filter((sp) => isToyDiscovered(gameState, sp.id)).length;
  const hasTicket = (gameState.seTickets?.[sid] ?? 0) > 0;
  const ticketClaimedForever = (gameState.seTicketClaimed ?? []).includes(sid);

  const switchSeries = (next: SeriesId) => {
    setSid(next);
    setSelId(SERIES_MAP[next].toys[0].id);
    sfx.click();
  };

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#1e1610]/78 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="sticker-panel relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-y-auto rounded-2xl p-4 sm:p-5"
      >
        {/* 顶部 */}
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5 rounded-xl border-2 border-[#3b2a1e] bg-[#f4ecdf] p-1">
              <button onClick={() => setTab('dex')} className={`rounded-lg px-3 py-1 text-xs font-black ${tab === 'dex' ? 'bg-[#3b2a1e] text-white' : 'text-[#3b2a1e]'}`}>
                潮玩图鉴
              </button>
              <button onClick={() => setTab('bootleg')} className={`rounded-lg px-3 py-1 text-xs font-black ${tab === 'bootleg' ? 'bg-[#e8503a] text-white' : 'text-[#e8503a]'}`}>
                山寨黑历史
              </button>
            </div>
            <span title="通用碎片：公仔专属碎片不够升星时自动补差额" className="rounded-lg border-2 border-[#3b2a1e] bg-[#dff2fc] px-2.5 py-1 text-xs font-black">通用碎片 {formatNum(gameState.shards)}</span>
            <span className="hidden text-xs font-semibold text-[#7d6650] md:inline">卡下 xxx/xxx = 该公仔专属碎片 / 下一星所需 · 满星后重复自动折现金</span>
          </div>
          {/* 只保留一个 ×，不要文字 */}
          <button onClick={onClose} title="关闭图鉴" className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl p-0">
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab === 'bootleg' ? (
          <div className="overflow-y-auto rounded-2xl border-2 border-[#3b2a1e] bg-[#fff3f0] p-4">
            <p className="mb-3 text-xs font-bold text-[#9f1239]">被奸商坑过的“珍贵罪证”合集（共 {BOOTLEGS.length} 款，每个系列对应一种盗版邪神）！不占正常图鉴，摆进「猎奇展示角」可收围观费。</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {BOOTLEGS.map((b) => {
                const cnt = gameState.bootlegs[b.id] ?? 0;
                const has = cnt > 0;
                const disp = gameState.bootShowcaseIds.includes(b.id);
                return (
                  <div key={b.id} className="flex flex-col items-center rounded-2xl border-2 border-[#3b2a1e] bg-white p-3">
                    <div className="w-full max-w-[160px]">
                      <ToyCard
                        imageOverride={bootlegImgUrl(b.id)}
                        titleOverride={has ? b.name : '神秘邪神'}
                        codeOverride="假"
                        badgeOverride={{ label: '盗版邪神', bg: '#bef264', color: '#1e293b' }}
                        silhouette={!has}
                        onClick={() => { sfx.click(); onInspect(b.id); }}
                      />
                    </div>
                    <div className="mt-2 text-center text-[11px] font-bold text-[#7d6650]">{has ? `${b.title} · 已抽 ${cnt} 次` : '尚未开到这款盗版'}</div>
                    {has && (
                      <button
                        onClick={() => {
                          const next = toggleBootShowcase(gameState, b.id);
                          if (next === gameState) onNotify('猎奇展位最多摆 2 只，请先撤下一只');
                          else onChange(next);
                        }}
                        className={`mt-2 w-full rounded-lg py-1.5 text-xs font-black ${disp ? 'sticker-btn' : 'sticker-btn-mint'}`}
                      >
                        {disp ? '从猎奇角撤下' : '摆进猎奇展示角'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* 6 系列 Tab（带编号与规格标签） */}
            <div className="mb-3 grid shrink-0 grid-cols-3 gap-2 sm:grid-cols-6">
              {SERIES_LIST.map((s, idx) => {
                const active = s.id === sid;
                const st = SERIES_STYLE[s.id as SeriesId];
                const litAll = s.toys.filter((t) => isToyDiscovered(gameState, t.id)).length;
                return (
                  <button
                    key={s.id}
                    onClick={() => switchSeries(s.id as SeriesId)}
                    className={`rounded-xl border-2 px-2 py-1.5 text-left transition ${active ? 'border-[#e8503a] bg-white shadow-[3px_3px_0_#3b2a1e] ring-2 ring-amber-300' : 'border-[#3b2a1e]/30 bg-[#f4ecdf] hover:bg-white'}`}
                  >
                    <div className="flex items-center justify-between text-xs font-black text-[#3b2a1e]">
                      <span>{st.badge} {s.name.slice(0, 4)}</span>
                      <span className="font-mono text-[10px] text-[#8c7259]">#{idx + 1}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] font-bold text-[#7d6650]">
                      <span className="truncate">{s.specLabel}</span>
                      <span className="ml-1 font-black text-[#3b2a1e]">{litAll}/15</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid flex-1 grid-cols-1 items-start gap-4 md:grid-cols-12 md:gap-5">
              {/* 左：15 格全部一页排开（12 基础 + 2 SP + 1 SE） */}
              <div className="rounded-xl border-2 border-[#3b2a1e] p-3 md:col-span-7" style={{ background: SERIES_STYLE[sid].panelBg }}>
                <div className="mb-2 flex items-center justify-between text-xs font-black">
                  <span>{SERIES_STYLE[sid].badge} {ser.name} · 全套 15 款（编号 01～15）</span>
                  <span className="font-bold text-[#6b5543]">规格：{ser.specLabel} · Lv.{seriesUnlockLv(sid)} 可抽</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {orderedToys.map((t) => {
                    const has = isToyDiscovered(gameState, t.id);
                    const isSel = selId === t.id;
                    const shInfo = toyShardInfo(gameState, t.id);
                    return (
                      <div key={t.id} className={`rounded-xl p-0.5 transition ${isSel ? 'ring-3 ring-[#e8503a] bg-white/80' : ''}`}>
                        <ToyCard
                          toy={t}
                          qualityIndex={has ? (gameState.bestQuality[t.id] ?? 2) : undefined}
                          starLv={has ? starLvOf(gameState, t.id) : undefined}
                          shardOwn={has ? shInfo.own : 0}
                          shardNeed={shInfo.need}
                          silhouette={!has}
                          onClick={() => { setSelId(t.id); sfx.click(); onInspect(t.id); }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 右：详情与规则 */}
              <div className="space-y-3 rounded-xl border-2 border-[#3b2a1e] bg-[#f4ecdf] p-4 md:col-span-5">
                <div onClick={() => onInspect(sel.id)} className="group relative flex cursor-zoom-in flex-col items-center rounded-2xl bg-white/85 p-3 transition hover:bg-white">
                  <img
                    src={toyImgUrl(sel.id)}
                    alt={sel.name}
                    className="h-40 w-auto object-contain drop-shadow-[0_14px_10px_rgba(59,42,30,0.2)]"
                    style={{ filter: hasDex ? undefined : 'brightness(0) opacity(0.2)' }}
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1 rounded-lg border-2 border-[#3b2a1e] bg-[#fffcf6] px-2 py-0.5 text-[10px] font-black">
                    <ZoomIn className="h-3 w-3" /> 放大
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded border border-[#3b2a1e] px-1.5 py-0.5 text-[10px] font-black text-black" style={{ backgroundColor: RARITY_INFO[sel.rarity].color }}>
                      {RARITY_INFO[sel.rarity].label}
                    </span>
                    <span className="font-mono text-xs font-black text-[#7d6650]">#{sel.indexNo}</span>
                  </div>
                  <h3 className="mt-1 text-lg font-black text-[#3b2a1e]">{hasDex ? sel.name : '未收录'}</h3>
                  {hasDex && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-bold text-[#3b2a1e]">
                      <span>历史最佳品级：</span>
                      <span className="rounded px-1.5 py-0.5" style={{ backgroundColor: QUALITY_INFO[QUALITY_LIST[curQ ?? 2]].bg, color: QUALITY_INFO[QUALITY_LIST[curQ ?? 2]].color }}>
                        {QUALITY_INFO[QUALITY_LIST[curQ ?? 2]].label}
                      </span>
                    </div>
                  )}
                </div>

                {hasDex && (
                  <div className="space-y-2">
                    {/* 专属碎片进度卡：xxx/xxx 直观展示 */}
                    <div className="rounded-xl border-2 border-[#3b2a1e] bg-white p-2.5">
                      <div className="flex items-center justify-between text-xs font-black">
                        <span className="text-[#5c4632]">专属碎片（重复款转化）</span>
                        <span data-binder-shard-count={sel.id} className={`font-mono text-sm font-black ${selShard.canUpgrade ? 'text-emerald-600' : 'text-purple-700'}`}>
                          {selShard.maxStar ? '满星 MAX' : `${selShard.own}/${selShard.need}`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#ece4f7]">
                        <div
                          className={`h-full transition-all ${selShard.maxStar || selShard.canUpgrade ? 'bg-gradient-to-r from-amber-400 to-emerald-400' : 'bg-purple-500'}`}
                          style={{ width: `${selShard.maxStar ? 100 : Math.min(100, (selShard.own / Math.max(1, selShard.need)) * 100)}%` }}
                        />
                      </div>
                      <div className="mt-1.5 text-[10px] font-bold text-[#7d6650]">
                        {selShard.maxStar
                          ? '已满 5 星：再抽到这款重复公仔自动按盒价折算现金回收'
                          : `通用碎片余额 ${formatNum(selShard.universal)}（专属不够升星时自动补差）`}
                      </div>
                    </div>

                    {curStar >= 5 ? (
                      <div className="rounded-xl bg-gradient-to-r from-amber-200 to-yellow-300 py-2 text-center text-xs font-black text-amber-900">👑 满星 5 星毕业（金耀卡面已解锁）</div>
                    ) : (
                      <button
                        onClick={() => {
                          const next = upgradeToyStar(gameState, sel.id);
                          if (next === gameState) onNotify(`碎片不足：专属 ${selShard.own}/${selShard.need}，通用 ${formatNum(selShard.universal)}`);
                          else { onChange(next); sfx.upgrade(); onNotify(`升星成功！「${sel.name}」升至 ${curStar + 1} 星，展柜产金提升`); }
                        }}
                        className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black ${selShard.canUpgrade ? 'sticker-btn-coral' : 'sticker-btn'}`}
                      >
                        <Star className="h-3.5 w-3.5 text-amber-200" /> 碎片升星 ★{curStar}→★{curStar + 1}（{selShard.own}/{selShard.need}）
                      </button>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const next = setShelfToggle(gameState, sel.id);
                          if (next === gameState) onNotify('墙上 C 位满啦！去陈列室撤下一只就能换');
                          else onChange(next);
                        }}
                        className="sticker-btn-mint flex-1 rounded-xl py-2 text-xs font-black"
                      >
                        {gameState.shelfIds.includes(sel.id) ? '撤下墙上 C 位' : '放上墙上 C 位'}
                      </button>
                      <button onClick={() => onChange(toggleLock(gameState, sel.id))} className={`sticker-btn flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-black ${gameState.lockedIds.includes(sel.id) ? 'bg-[#ffd84d]' : ''}`} title="锁定标记">
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {wishUnlocked && (sel.rarity === 'N' || sel.rarity === 'R' || sel.rarity === 'SR') && (
                      <button
                        onClick={() => { onChange({ ...gameState, wishTargetId: gameState.wishTargetId === sel.id ? null : sel.id }); sfx.click(); }}
                        className={`flex w-full items-center justify-center gap-1 rounded-xl border-2 border-[#3b2a1e] py-2 text-xs font-black ${gameState.wishTargetId === sel.id ? 'bg-[#e8503a] text-white' : 'bg-white text-[#3b2a1e]'}`}
                      >
                        <Heart className="h-3.5 w-3.5" /> {gameState.wishTargetId === sel.id ? '已设许愿（点击取消）' : '设为许愿目标'}
                      </button>
                    )}
                  </div>
                )}

                {/* 方案 C 卡片：双小隐藏集齐送大隐藏必中券 */}
                <div className="rounded-xl border-2 border-pink-500 bg-[#fff0f8] p-3">
                  <div className="flex items-center justify-between text-xs font-black text-pink-800">
                    <span className="flex items-center gap-1"><Ticket className="h-3.5 w-3.5" /> 集齐本系列 2 只小隐藏</span>
                    <span>{spsLit}/2</span>
                  </div>
                  <p className="mt-1 text-[10px] font-semibold leading-snug text-pink-900/80">
                    图鉴点亮两只小隐藏（#{sps[0]?.indexNo}、#{sps[1]?.indexNo}）后，终身自动送 1 张「大隐藏必中券」；出小隐藏不清零大隐藏保底！
                  </p>
                  <div className="mt-1.5 text-[11px] font-black">
                    {hasTicket ? (
                      <span className="rounded bg-[#ffd84d] px-2 py-0.5 text-[#7c2d12]">持有必中券 ×{gameState.seTickets[sid]}（低垫刀拆盒自动用；进软保底或金光必出盒自动保留）</span>
                    ) : ticketClaimedForever ? (
                      <span className="text-[#7d6650]">终身必中券奖励已领取过（券库存 0）</span>
                    ) : (
                      <span className="text-pink-700">再点亮 {2 - spsLit} 只小隐藏即可领必中券</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border-2 border-[#3b2a1e] bg-[#fff3d1] p-3">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>集齐 12 基础款（#01～#12）</span>
                    <span className="font-mono">{ser.toys.filter((t) => t.rarity !== 'SE' && t.rarity !== 'SP' && isToyDiscovered(gameState, t.id)).length}/12</span>
                  </div>
                  <button
                    disabled={isMilestoneClaimed(gameState, sid) || ser.toys.filter((t) => t.rarity !== 'SE' && t.rarity !== 'SP' && isToyDiscovered(gameState, t.id)).length < 12}
                    onClick={() => { onChange(claimMilestone(gameState, sid)); sfx.upgrade(); onNotify('基础 12 款集齐大奖已入账！'); }}
                    className={`mt-2 w-full rounded-lg py-1.5 text-xs font-black ${ser.toys.filter((t) => t.rarity !== 'SE' && t.rarity !== 'SP' && isToyDiscovered(gameState, t.id)).length >= 12 && !isMilestoneClaimed(gameState, sid) ? 'sticker-btn-coral' : 'sticker-btn'}`}
                  >
                    {isMilestoneClaimed(gameState, sid) ? '已领取 ✓' : '领 10星章 + 5免费盒'}
                  </button>
                </div>
                <span className="hidden">{seToy?.name}</span>
              </div>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
};
