import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Sparkles, Lock, ChevronDown, ChevronUp, Swords } from 'lucide-react';
import { TALENT_NODES, BRANCH_INFO, BALANCE } from '../game/data';
import { previewPrestigeStars, doPrestige, buyTalent, canBuyTalent, talentLv } from '../game/engine';
import type { GameState } from '../game/types';
import { sfx } from '../game/sfx';

export const PrestigeModal: React.FC<{
  gameState: GameState;
  onChange: (s: GameState) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({ gameState, onChange, onClose, onNotify }) => {
  const [showChallenge, setShowChallenge] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const preview = previewPrestigeStars(gameState);
  const canChallenge = gameState.shopLevel >= BALANCE.unlockLevels.prestige;

  const branches: ('speed' | 'luck' | 'shop' | 'risk')[] = ['speed', 'luck', 'shop', 'risk'];
  const totalLv = TALENT_NODES.reduce((a, n) => a + talentLv(gameState, n.id), 0);
  const maxTotalLv = TALENT_NODES.reduce((a, n) => a + n.maxLv, 0);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#1e1610]/80 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="sticker-panel flex max-h-[94vh] w-full max-w-6xl flex-col overflow-y-auto rounded-2xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#3b2a1e]/15 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-black text-[#3b2a1e]">
              <Sparkles className="h-5 w-5 text-[#e8503a]" /> 声望天赋树 · 星章加点
            </h2>
            <p className="text-xs font-semibold text-[#7d6650]">不拆店就能点满：店长每升 1 级 +3 星章 · 集齐系列送 +20 星章 · 尾货也会掉星章</p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="rounded-xl border-2 border-[#3b2a1e] bg-[#ffd84d] px-3 py-1.5 text-sm font-black text-[#3b2a1e]">
              可用星章：{gameState.prestige}
            </span>
            <span className="rounded-lg bg-[#f3e5cd] px-2 py-1 text-xs font-bold text-[#6b5543]">天赋进度 {totalLv}/{maxTotalLv}</span>
            <button onClick={onClose} title="关闭天赋树" className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl p-0">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 四流派天赋树（主界面） */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          {branches.map((br) => {
            const info = BRANCH_INFO[br];
            const nodes = TALENT_NODES.filter((n) => n.branch === br).sort((a, b) => a.tier - b.tier);
            return (
              <div key={br} className="rounded-2xl border-2 border-[#3b2a1e] bg-[#f4ecdf] p-3">
                <div className="mb-2.5 text-center text-sm font-black" style={{ color: info.color }}>{info.name}</div>
                <div className="space-y-2.5">
                  {nodes.map((n) => {
                    const lv = talentLv(gameState, n.id);
                    const maxed = lv >= n.maxLv;
                    const reqOk = !n.reqId || talentLv(gameState, n.reqId) > 0;
                    const can = canBuyTalent(gameState, n.id);
                    return (
                      <div key={n.id} className="relative flex flex-col items-center">
                        {n.tier > 0 && <div className="absolute -top-2.5 h-2.5 w-0.5 bg-[#3b2a1e]/40" />}
                        <button
                          disabled={!can}
                          onClick={() => { onChange(buyTalent(gameState, n.id)); sfx.upgrade(); }}
                          className={`w-full rounded-xl border-2 p-2.5 text-left transition ${
                            maxed
                              ? 'border-[#3b2a1e] bg-[#d9f5e4]'
                              : can
                                ? 'border-[#3b2a1e] bg-[#fffdf8] shadow-[3px_3px_0_#e8503a] hover:-translate-y-0.5'
                                : 'border-[#3b2a1e]/25 bg-white/60 opacity-70'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-black text-[#3b2a1e]">
                            <span>{n.name}</span>
                            <span className="font-mono text-[10px]">{maxed ? '已满 ✓' : `${lv}/${n.maxLv} · ${n.cost}星`}</span>
                          </div>
                          <p className="mt-1 text-[11px] font-semibold leading-snug text-[#6d543b]">{n.desc}</p>
                          {!reqOk && (
                            <div className="mt-1 flex items-center gap-1 text-[10px] font-black text-[#e8503a]">
                              <Lock className="h-3 w-3" /> 需先点亮上层前置节点
                            </div>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* 可选硬核挑战周目：默认折叠，绝不强制拆店 */}
        <div className="mt-4 rounded-2xl border-2 border-dashed border-[#8c7259] bg-[#f8f1e5] p-3">
          <button
            onClick={() => { setShowChallenge(!showChallenge); setConfirming(false); sfx.click(); }}
            className="flex w-full items-center justify-between text-left text-xs font-black text-[#5c4632]"
          >
            <span className="flex items-center gap-1.5"><Swords className="h-4 w-4 text-[#8c5a2b]" /> 硬核玩家自选：挑战周目（可选重开玩法 · 大多数玩家不用点）</span>
            {showChallenge ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showChallenge && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-3.5">
              <div className="max-w-xl text-xs font-semibold leading-relaxed text-[#5c4632]">
                <p className="font-black text-[#3b2a1e]">喜欢从零开始滚雪球、挑战更快通关的玩家可以自选开启：</p>
                <p className="mt-1"><b className="text-emerald-700">保留不动：</b>已点亮图鉴、全部星章天赋、<b>碎片升星等级（满星卡不没收）</b>、全部碎片、大隐藏必中券、邪神黑历史。</p>
                <p className="mt-0.5"><b className="text-rose-700">重新挑战：</b>店长等级回到 Lv.1、本轮现金与设备升级清零（下轮升级照拿星章），<b className="text-purple-700">不额外赠送星章</b>（防止保留升星碎片后反复重开刷星）；重开后正常升级和收集照常拿星章。</p>
              </div>
              {canChallenge ? (
                confirming ? (
                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => {
                        const ns = doPrestige(gameState);
                        onChange(ns);
                        setConfirming(false);
                        onClose();
                        sfx.seFanfare();
                        onNotify('挑战周目开启！图鉴、天赋、满星升星、品级记录与碎片全部保留；重开后正常升级和收集照常拿星章。');
                      }}
                      className="sticker-btn-coral rounded-xl px-4 py-2.5 text-xs font-black"
                    >
                      确认开启挑战周目
                    </button>
                    <button onClick={() => setConfirming(false)} className="sticker-btn rounded-xl py-1 text-xs font-black">取消</button>
                  </div>
                ) : (
                  <button onClick={() => setConfirming(true)} className="sticker-btn rounded-xl px-4 py-2.5 text-xs font-black">开启挑战周目…</button>
                )
              ) : (
                <div className="rounded-xl bg-[#f4ecdf] px-3 py-2 text-xs font-bold text-[#7d6650]">店长 Lv.{BALANCE.unlockLevels.prestige} 后开放自选挑战（当前 Lv.{gameState.shopLevel}）</div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
