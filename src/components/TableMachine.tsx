import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Power, Wrench } from 'lucide-react';
import { machineImgUrl, SERIES_MAP } from '../game/data';
import { emitFx } from './ParticleLayer';
import type { SeriesId } from '../game/types';

export const TableMachine: React.FC<{
  bayIndex: 1 | 2;
  unlocked: boolean;
  enabled: boolean;
  onToggle: () => void;
  sid: SeriesId;
  unlockedSids: SeriesId[];
  onSelectSeries: (sid: SeriesId) => void;
  speedLabel: string;
  kick: number;
  lastItemImg?: string;
  onGoUpgrade: () => void;
  compact?: boolean;
  coatingFilter?: string;
}> = ({ bayIndex, unlocked, enabled, onToggle, sid, unlockedSids, onSelectSeries, speedLabel, kick, lastItemImg, onGoUpgrade, compact = false, coatingFilter }) => {
  const boxRef = useRef<HTMLDivElement>(null);

  // 每次自动机出货：星粒子从机器口喷出
  useEffect(() => {
    if (!unlocked || kick <= 0) return;
    const r = boxRef.current?.getBoundingClientRect();
    if (r) {
      emitFx({ type: 'starBurst', x: r.left + r.width * 0.72, y: r.top + r.height * 0.62, color: '#fde047', count: 12 });
    }
  }, [kick, unlocked]);

  return (
    <div className={`relative flex shrink-0 flex-col items-center ${compact ? 'w-[96px]' : 'w-[132px] sm:w-[144px]'}`} style={{ height: compact ? 192 : 228 }}>
      {/* 桌面接触阴影 */}
      <div className="pointer-events-none absolute bottom-10 h-4 w-28 rounded-full bg-black/20 blur-sm" />

      {unlocked ? (
        <>
          {/* 机器模型本体 */}
          <motion.div
            key={`kick-${kick}`}
            animate={
              enabled && kick > 0
                ? { rotate: [0, -5, 5, -3, 3, 0], scale: [1, 1.06, 0.98, 1.03, 1], y: [0, -7, 0, -3, 0] }
                : {}
            }
            transition={{ duration: 0.32, ease: 'easeInOut' }}
            onClick={onToggle}
            title={enabled ? '自动开盒机运转中！点击暂停/查看' : '自动机已暂停，点击开启运转'}
            className={`relative z-10 flex w-full cursor-pointer items-end justify-center ${compact ? 'h-28' : 'h-40'}`}
          >
            {enabled && (
              <div className="pointer-events-none absolute inset-1 rounded-full bg-amber-300/25 blur-xl" />
            )}
            <img
              src={machineImgUrl()}
              alt="自动开盒机"
              draggable={false}
              style={{
                filter: coatingFilter
                  ? enabled
                    ? coatingFilter
                    : `${coatingFilter} brightness(0.88)`
                  : undefined,
              }}
              className={`${compact ? 'h-28' : 'h-40'} w-full object-contain drop-shadow-[0_10px_10px_rgba(40,25,10,0.3)] ${coatingFilter ? '' : bayIndex === 2 ? 'hue-rotate-[18deg]' : ''} ${enabled || coatingFilter ? (enabled ? '' : 'opacity-85') : 'grayscale opacity-75'}`}
            />
            {enabled && kick > 0 && (
              <div key={`flash-${kick}`} className="machine-flash-anim pointer-events-none absolute inset-0 rounded-full bg-amber-200/50 blur-md" />
            )}

            {/* 出货口弹出的迷你公仔 */}
            {enabled && kick > 0 && lastItemImg && (
              <motion.img
                key={`toy-${kick}`}
                src={lastItemImg}
                alt=""
                initial={{ opacity: 0, x: 10, y: 16, scale: 0.3 }}
                animate={{ opacity: [0, 1, 1, 0], x: 34, y: -18, scale: [0.4, 0.85, 0.9, 0.7] }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
                className="pointer-events-none absolute bottom-1 right-0 z-20 h-11 w-11 object-contain drop-shadow"
              />
            )}
          </motion.div>

          {/* 控制贴纸条 */}
          <div className="relative z-10 mt-0.5 w-full rounded-xl border-2 border-[#3b2a1e] bg-[#fffcf3] p-1.5 shadow-[2px_2px_0_#3b2a1e]">
            <button
              onClick={onToggle}
              className={`flex w-full items-center justify-center gap-1 rounded-md py-0.5 text-[10px] font-black text-white ${enabled ? 'bg-emerald-500' : 'bg-gray-400'}`}
            >
              <Power className="h-3 w-3" /> {enabled ? `${bayIndex}号机运转` : `${bayIndex}号机暂停`}
            </button>
            <div className="mt-1 flex items-center justify-between gap-1">
              <select
                value={sid}
                onChange={(e) => onSelectSeries(e.target.value as SeriesId)}
                className="w-[66px] rounded border border-[#3b2a1e]/30 bg-white px-0.5 text-[9px] font-bold outline-none"
              >
                {unlockedSids.map((u) => (
                  <option key={u} value={u}>{SERIES_MAP[u].name.slice(0, 4)}</option>
                ))}
              </select>
              <span className="text-[9px] font-bold text-[#7c6450]">{speedLabel}</span>
            </div>
          </div>
        </>
      ) : (
        <button
          onClick={onGoUpgrade}
          className="relative z-10 flex h-full w-full flex-col items-center justify-end pb-1 text-center"
          title="去强化设备页解锁自动开盒机"
        >
          <div className="flex h-32 w-full items-center justify-center h-40 rounded-2xl border-2 border-dashed border-[#3b2a1e]/30 bg-[#fffcf3]/35 p-2">
            <img src={machineImgUrl()} alt="" draggable={false} className="h-24 w-auto object-contain opacity-35 grayscale" />
          </div>
          <div className="mt-1 w-full rounded-xl border-2 border-[#3b2a1e] bg-[#fff3cf] px-2 py-1.5 text-[10px] font-black text-[#5b4332] shadow-[2px_2px_0_#3b2a1e] hover:bg-[#ffd84d]">
            <Wrench className="mx-auto mb-0.5 h-3 w-3" />
            {bayIndex === 2 ? '2号机位·天赋解锁' : '解锁自动开盒机'}
          </div>
        </button>
      )}
    </div>
  );
};
