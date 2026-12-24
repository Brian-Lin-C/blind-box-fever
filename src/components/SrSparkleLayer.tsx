import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { TOY_MAP, RARITY_INFO, toyImgUrl } from '../game/data';
import type { DrawResult } from '../game/types';

export interface SrSparkItem {
  key: number;
  r: DrawResult;
}

/**
 * SR 典藏「小闪时刻」轻量演出层：
 * - 非阻断：整层 pointer-events-none，绝不挡鼠标连点或空格
 * - 自动约 1.6 秒消失（生命周期由父组件控制）
 * - 最多同屏 2 张并排，位置固定在桌面偏上方，不压主按钮
 */
export const SrSparkleLayer: React.FC<{ items: SrSparkItem[] }> = ({ items }) => {
  return (
    <div className="pointer-events-none fixed left-1/2 top-[18%] z-[75] flex -translate-x-1/2 items-start gap-4">
      <AnimatePresence>
        {items.slice(-2).map(({ key, r }) => {
          const t = r.toy ? TOY_MAP[r.toy.id] ?? r.toy : undefined;
          const sid = r.seriesId;
          const borderCol = sid === 'ocean' ? '#38bdf8' : sid === 'magma' ? '#f97316' : sid === 'astral' ? '#c084fc' : '#22c55e';
          return (
            <motion.div
              key={key}
              initial={{ scale: 0.35, y: 40, rotate: -10, opacity: 0 }}
              animate={{ scale: [0.35, 1.12, 1], y: [40, -6, 0], rotate: [-10, 4, -2], opacity: 1 }}
              exit={{ scale: 0.65, y: -45, opacity: 0, filter: 'brightness(1.8)' }}
              transition={{ duration: 0.42, ease: 'easeOut' }}
              className="relative w-36 overflow-hidden rounded-2xl border-2 bg-[#fffcf6] shadow-[0_0_35px_rgba(216,180,254,0.85),0_8px_0_#3b2a1e]"
              style={{ borderColor: '#d8b4fe', boxShadow: `0 0 32px ${borderCol}99, 5px 5px 0 #3b2a1e` }}
            >
              {/* 紫金流光扫过 */}
              <div className="holo-foil pointer-events-none absolute inset-0 z-20" />
              <div className="flex items-center justify-between border-b-2 border-[#3b2a1e] bg-gradient-to-r from-amber-300 via-fuchsia-300 to-sky-300 px-2 py-1 text-[10px] font-black text-[#3b2a1e]">
                <span className="flex items-center gap-0.5"><Sparkles className="h-3 w-3" /> 小闪时刻</span>
                <span>SR 典藏</span>
              </div>
              <div className="relative flex h-32 items-center justify-center overflow-hidden" style={{ backgroundColor: sid === 'magma' ? '#f7e8e1' : sid === 'ocean' ? '#dff2fc' : sid === 'astral' ? '#efe6fd' : '#e3f5ea' }}>
                <div className="se-rays-disc se-spin-slow pointer-events-none absolute h-36 w-36 opacity-60" />
                <img src={t ? toyImgUrl(t.id) : ''} alt={t?.name ?? ''} className="se-float-bob relative z-10 h-28 w-28 object-contain drop-shadow-md" draggable={false} />
              </div>
              <div className="border-t-2 border-[#3b2a1e] bg-[#fffcf6] px-1.5 py-1 text-center">
                <div className="truncate text-xs font-black text-[#3b2a1e]">{t?.name}</div>
                <div className="text-[10px] font-black text-[#b45309]">
                  {(r.qualityIndex ?? 2) + 1}星品相 · {r.cashDelta >= 0 ? '+' : ''}{r.cashDelta}金
                </div>
              </div>
              <span className="hidden">{RARITY_INFO.SR.label}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
