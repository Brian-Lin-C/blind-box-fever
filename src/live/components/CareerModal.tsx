import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check, Crown } from 'lucide-react';
import { MAIN_QUESTS, getQuestDisplayProgress } from '../quests';
import { formatGold } from '../data';
import type { LiveGameState } from '../types';

export const CareerModal: React.FC<{ state: LiveGameState; onClose: () => void }> = ({ state, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const cur = getQuestDisplayProgress(state);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 14 }} animate={{ scale: 1, y: 0 }}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-[#17122d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-6 py-4">
          <h2 className="text-lg font-black text-white">🗺 主线任务路线</h2>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-rose-500/80">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[72vh] space-y-2 overflow-y-auto p-5">
          {MAIN_QUESTS.map((q, i) => {
            const done = state.questIndex > i;
            const current = state.questIndex === i;
            const rewards = [`¥${formatGold(q.rewardCash)}`];
            if (q.unlockSeries) rewards.push('新货盘');
            if (q.spReward) rewards.push(`小隐藏券×${q.spReward}`);
            if (q.seReward) rewards.push(`大隐藏券×${q.seReward}`);
            return (
              <div
                key={q.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${done ? 'border-emerald-400/30 bg-emerald-500/5' : current ? 'border-amber-300/60 bg-amber-400/10' : 'border-white/5 bg-white/[0.02] opacity-55'}`}
              >
                <div className="flex items-center gap-3">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${done ? 'bg-emerald-500 text-black' : current ? 'bg-amber-400 text-black' : 'bg-white/10 text-white'}`}>
                    {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <div>
                    <div className="text-xs font-black text-white">{q.title} · {q.goalText}</div>
                    {current && <div className="mt-0.5 text-[11px] font-black text-amber-300">当前进度 {cur.current}/{cur.target}</div>}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11px] font-bold text-amber-200/85">
                  {rewards.map((r) => <div key={r}>{r}</div>)}
                </div>
              </div>
            );
          })}
          <div className={`flex items-center gap-3 rounded-2xl border p-4 ${state.questIndex >= MAIN_QUESTS.length ? 'border-amber-300/50 bg-amber-400/10' : 'border-white/5 bg-white/[0.02] opacity-55'}`}>
            <Crown className="h-7 w-7 text-amber-300" />
            <div>
              <div className="text-xs font-black text-amber-200">自由悬赏模式（通关后开启）</div>
              <div className="text-[11px] text-white/65">每次一个简单小悬赏，反复拿奖金和小隐藏券，慢慢集齐全图鉴！</div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
