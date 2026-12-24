import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, ZoomIn, ZoomOut, Star, Minimize2 } from 'lucide-react';
import {
  SERIES_LIST,
  RARITY_INFO,
  TOY_MAP,
  BOOTLEG_MAP,
  toyImgUrl,
  bootlegImgUrl,
  formatNum,
  QUALITY_LIST,
  QUALITY_INFO,
} from '../game/data';
import { upgradeToyStar, toyShardInfo, starLvOf, setShelfToggle, toggleBootShowcase } from '../game/engine';
import type { GameState } from '../game/types';
import { sfx } from '../game/sfx';
import { HiddenAura } from './HiddenAura';

export const FigureShowcaseModal: React.FC<{
  toyId: string;
  gameState: GameState;
  onChange: (s: GameState) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({ toyId, gameState, onChange, onClose, onNotify }) => {
  const [scale, setScale] = useState(1);

  const isBoot = toyId.startsWith('boot_');
  const isSE = !isBoot && TOY_MAP[toyId]?.rarity === 'SE';
  const isSP = !isBoot && TOY_MAP[toyId]?.rarity === 'SP';
  const boot = isBoot ? BOOTLEG_MAP[toyId] : undefined;
  const toy = !isBoot ? TOY_MAP[toyId] : undefined;
  const name = boot ? boot.name : toy ? toy.name : '公仔';
  const imgUrl = boot ? bootlegImgUrl(boot.id) : toyImgUrl(toy!.id);
  const code = boot ? 'FAKE' : toy!.indexNo;
  const ownedCount = boot ? (gameState.bootlegs[boot.id] ?? 0) : (gameState.toys[toy!.id]?.copies ?? 0);
  const hasDex = boot ? ownedCount > 0 : (gameState.unlockedDex?.[toy!.id] || ownedCount > 0);
  const hasItem = ownedCount > 0;
  const curQ = gameState.bestQuality[isBoot ? '' : toyId];
  const curStar = starLvOf(gameState, toyId);
  const seriesLabel = boot ? '奸商山寨系列' : SERIES_LIST.find((s) => s.id === toy!.series)?.name + '系列';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetView = () => setScale(1);

  const rBadge = boot
    ? { label: '盗版邪神', bg: '#bef264', color: '#1e293b' }
    : { label: RARITY_INFO[toy!.rarity].label, bg: RARITY_INFO[toy!.rarity].color, color: '#111' };
  const qInfo = !boot && curQ !== undefined ? QUALITY_INFO[QUALITY_LIST[curQ]] : null;
  const onAny = !boot && (gameState.shelfIds.includes(toyId) || gameState.bigCaseIds.includes(toyId));
  const bootOnShow = boot && gameState.bootShowcaseIds.includes(boot.id);
  const starMultBonus = Math.round((curStar - 1) * 12);
  const shardInfo = !isBoot ? toyShardInfo(gameState, toyId) : null;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1e1610]/85 backdrop-blur-md"
      onClick={onClose}
    >
      {/* 固定不随滚轮缩放变形的椭圆背景柔光（绝不上下裁切） */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[50%]"
        style={{
          width: 640,
          height: 470,
          background: isSE && hasDex
            ? 'radial-gradient(ellipse at center, rgba(255,214,80,0.32) 0%, rgba(255,190,50,0.14) 45%, rgba(255,180,30,0) 70%)'
            : 'radial-gradient(ellipse at center, rgba(255,230,185,0.22) 0%, rgba(255,230,185,0) 68%)',
        }}
      />

      <motion.div
        initial={{ scale: 0.94, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 25 }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 px-4 md:grid-cols-12"
      >
        <div className="relative flex flex-col items-center justify-center md:col-span-8">
          <div
            onWheel={(e) => setScale((s) => Math.max(0.5, Math.min(2.6, s - e.deltaY * 0.0015)))}
            onDoubleClick={resetView}
            className="relative flex h-[52vh] max-h-[520px] w-full items-center justify-center"
          >
            <div className="pointer-events-none absolute bottom-6 h-5 w-56 rounded-full bg-black/45 blur-md" />

            {/* 立绘本体：只缩放，不做平面旋转；特效底衬放在缩放层外或独立椭圆层 */}
            {(isSE || isSP) && hasDex && (
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[430px] w-[430px] -translate-x-1/2 -translate-y-1/2 opacity-95">
                <HiddenAura variant={isSP ? 'sp' : 'se'} />
              </div>
            )}

            <img
              src={imgUrl}
              alt={name}
              draggable={false}
              style={{
                transform: `scale(${scale})`,
                filter: hasDex
                  ? (isSE || isSP)
                    ? (isSP ? 'saturate(1.1) drop-shadow(0 0 24px rgba(244,114,182,0.6)) drop-shadow(0 24px 26px rgba(0,0,0,0.5))' : 'saturate(1.1) drop-shadow(0 0 26px rgba(253,224,71,0.55)) drop-shadow(0 24px 26px rgba(0,0,0,0.5))')
                    : 'drop-shadow(0 22px 24px rgba(0,0,0,0.5))'
                  : 'brightness(0) opacity(0.35) drop-shadow(0 22px 24px rgba(0,0,0,0.5))',
              }}
              className={`relative z-10 max-h-[46vh] max-w-full select-none object-contain md:max-h-[470px] transition-transform duration-75 ${(isSE || isSP) && hasDex ? 'se-float-bob' : ''}`}
            />
          </div>
          <p className="mt-2 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-amber-50">滚轮缩放欣赏细节 · 双击复原</p>
        </div>

        <div className="sticker-panel rounded-2xl p-5 md:col-span-4">
          <div className="flex items-center justify-between">
            <span className="rounded-lg border-2 border-[#3b2a1e] px-2 py-0.5 text-xs font-black shadow-[2px_2px_0_#3b2a1e]" style={{ backgroundColor: rBadge.bg, color: rBadge.color }}>
              {rBadge.label}
            </span>
            <span className="font-mono text-lg font-black text-[#7d6650]">No.{code}</span>
          </div>
          <h3 className="mt-3 text-2xl font-black tracking-wide text-[#3b2a1e]">{hasDex ? name : '神秘未收录款'}</h3>
          <p className="mt-0.5 text-xs font-bold text-[#7d6650]">{seriesLabel}</p>

          {hasDex ? (
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#f3ead9] p-2.5">
                <div className="text-[#7d6650]">{boot ? '盗版性质' : '抽卡最佳品相'}</div>
                <div className="mt-0.5 text-sm font-black text-[#3b2a1e]">{boot ? '山寨假货' : qInfo ? qInfo.label : '良品品相'}</div>
              </div>
              <div className="rounded-xl bg-[#f3ead9] p-2.5">
                <div className="text-[#7d6650]">升星等级（顶部星数）</div>
                <div className="mt-0.5 text-sm font-black text-[#d97706]">{'★'.repeat(curStar)} <span className="text-xs text-[#7c6450]">{curStar}/5星</span></div>
              </div>
              <div className="rounded-xl bg-[#f3ead9] p-2.5">
                <div className="text-[#7d6650]">当前持有实物</div>
                <div className="mt-0.5 text-base font-black tabular text-[#3b2a1e]">{ownedCount} 只</div>
              </div>
              <div className="rounded-xl bg-[#f3ead9] p-2.5">
                <div className="text-[#7d6650]">挂机产金加成</div>
                <div className="mt-0.5 text-xs font-black text-emerald-700">
                  {boot ? '+5 金/秒围观' : `品质×${[0.6, 0.85, 1, 1.2, 1.5][curQ ?? 2]} · 星+${starMultBonus}%`}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-[#f3ead9] p-3 text-xs font-semibold leading-relaxed text-[#6d563f]">
              {boot ? '还没被这款邪神坑过。去桌面尾货/批发格买盲盒有机会见识它的庐山真面目！' : '还没抽到过这只公仔，去拆对应盲盒把它带回家吧！'}
            </p>
          )}

          {hasDex && (
            <div className="mt-4 space-y-2">
              {!boot && shardInfo && curStar < 5 && (
                <div className="rounded-xl border-2 border-[#3b2a1e] bg-white p-2.5">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-[#5c4632]">专属碎片</span>
                    <span className={`font-mono ${shardInfo.canUpgrade ? 'text-emerald-600' : 'text-purple-700'}`}>{shardInfo.own}/{shardInfo.need}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#ece4f7]">
                    <div className={`h-full ${shardInfo.canUpgrade ? 'bg-emerald-400' : 'bg-purple-500'}`} style={{ width: `${Math.min(100, (shardInfo.own / Math.max(1, shardInfo.need)) * 100)}%` }} />
                  </div>
                  <div className="mt-1 text-[10px] font-semibold text-[#7d6650]">通用碎片 {formatNum(shardInfo.universal)} 可自动补差</div>
                  <button
                    onClick={() => {
                      const next = upgradeToyStar(gameState, toyId);
                      if (next === gameState) onNotify(`碎片不足：专属 ${shardInfo.own}/${shardInfo.need}，通用 ${formatNum(shardInfo.universal)}`);
                      else { onChange(next); sfx.upgrade(); onNotify(`升星成功！「${name}」升到 ${curStar + 1} 星，展柜产金再提升`); }
                    }}
                    className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black ${shardInfo.canUpgrade ? 'sticker-btn-coral' : 'sticker-btn'}`}
                  >
                    <Star className="h-3.5 w-3.5 text-amber-200" /> 碎片升星 ★{curStar}→★{curStar + 1}（{shardInfo.own}/{shardInfo.need}）
                  </button>
                </div>
              )}
              {!boot && curStar >= 5 && (
                <div className="rounded-xl bg-amber-100 py-2 text-center text-xs font-black text-amber-800">已满星 ★★★★★ 典藏毕业！</div>
              )}
              {boot ? (
                <button
                  onClick={() => {
                    const next = toggleBootShowcase(gameState, boot.id);
                    if (next === gameState) onNotify('猎奇展位最多摆 2 只，请先撤下');
                    else onChange(next);
                  }}
                  className={`w-full rounded-xl py-2 text-xs font-black ${bootOnShow ? 'sticker-btn' : 'sticker-btn-mint'}`}
                >
                  {bootOnShow ? '从猎奇展示角撤下' : '摆进猎奇展示角（+5金/s围观费）'}
                </button>
              ) : (
                <button
                  onClick={() => {
                    if (!hasItem) { onNotify('本轮库存里没有这只公仔实物，先抽一只吧'); return; }
                    const next = setShelfToggle(gameState, toyId);
                    if (next === gameState) onNotify('展架满啦，先去陈列室撤下或换位置');
                    else onChange(next);
                  }}
                  className={`w-full rounded-xl py-2 text-xs font-black ${onAny ? 'sticker-btn' : 'sticker-btn-mint'}`}
                >
                  {onAny ? '从展架撤下' : '摆上展架'}
                </button>
              )}
            </div>
          )}
        </div>
      </motion.div>

      {/* 底部工具栏：只保留缩放与关闭，位置上移不贴屏幕底边 */}
      <div
        className="fixed bottom-28 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border-2 border-[#3b2a1e] bg-[#fcf8f0] p-2.5 shadow-[4px_4px_0_#3b2a1e]"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={() => setScale((s) => Math.max(0.5, Math.round((s - 0.2) * 100) / 100))} className="sticker-btn rounded-xl px-3.5 py-2" title="缩小">
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-14 text-center font-mono text-xs font-black tabular text-[#3b2a1e]">{Math.round(scale * 100)}%</span>
        <button onClick={() => setScale((s) => Math.min(2.6, Math.round((s + 0.2) * 100) / 100))} className="sticker-btn rounded-xl px-3.5 py-2" title="放大">
          <ZoomIn className="h-4 w-4" />
        </button>
        <button onClick={resetView} className="sticker-btn rounded-xl px-3 py-2 text-xs font-black" title="复原比例">
          <Minimize2 className="mr-1 inline h-3.5 w-3.5" />复原
        </button>
        <button onClick={onClose} className="sticker-btn-coral flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-black">
          <X className="h-4 w-4" /> 关闭
        </button>
      </div>
    </motion.div>,
    document.body,
  );
};
