import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check, Palette, Sparkles, Layers, Trophy, Bell } from 'lucide-react';
import {
  ROOM_DECOR_CATS, ROOM_DECOR_ITEMS, BONUS_PER_ITEM_PCT,
  isRoomDecorOwned, roomDecorBonusPct, ownedPaidDecorCount,
  type RoomDecorCat, type RoomDecorItem,
} from '../inc/roomDecor';
import { fmtCN } from '../inc/data';
import type { IncState } from '../inc/types';

const CAT_SHORT: Record<RoomDecorCat, string> = { wall: '背景', mat: '桌垫', rack: '展架', bell: '按铃' };

const DecorPreview: React.FC<{ item: RoomDecorItem }> = ({ item }) => {
  if (item.cat === 'wall' && item.wall) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-xl border-2 border-[#3b2a1e]" style={{ background: item.wall.swatch }}>
        <svg viewBox="0 0 160 84" className="h-full w-full">
          {/* 后墙小窗户与海报 */}
          <rect x="14" y="12" width="30" height="24" rx="4" fill="#fffdf8" stroke="#3b2a1e" strokeWidth="2.5" />
          <line x1="29" y1="12" x2="29" y2="36" stroke="#3b2a1e" strokeWidth="2" />
          <line x1="14" y1="24" x2="44" y2="24" stroke="#3b2a1e" strokeWidth="2" />
          <rect x="56" y="10" width="34" height="28" rx="3" fill="#fff4cc" stroke="#3b2a1e" strokeWidth="2.5" />
          <circle cx="73" cy="22" r="7" fill="#ff9ebb" stroke="#3b2a1e" strokeWidth="2" />
          {/* LIVE 灯牌 */}
          <rect x="108" y="14" width="36" height="18" rx="5" fill="#e8503a" stroke="#3b2a1e" strokeWidth="2.5" />
          <text x="126" y="26.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#ffffff">LIVE</text>
          {/* 桌面 */}
          <rect x="0" y="54" width="160" height="30" fill="#e8c99b" stroke="#3b2a1e" strokeWidth="2.5" />
          {/* 两个小公仔 */}
          <circle cx="62" cy="47" r="9" fill="#ffd6e5" stroke="#3b2a1e" strokeWidth="2.5" />
          <circle cx="92" cy="47" r="9" fill="#c7f2da" stroke="#3b2a1e" strokeWidth="2.5" />
          {/* 小铃 */}
          <path d="M120 53 C120 42, 138 42, 138 53 Z" fill="#e2e8f0" stroke="#3b2a1e" strokeWidth="2.2" />
        </svg>
      </div>
    );
  }
  if (item.cat === 'mat' && item.mat) {
    const m = item.mat;
    return (
      <div className="relative h-full w-full rounded-xl p-2.5" style={{ backgroundImage: m.bgImage, backgroundSize: m.bgSize, border: '2.5px solid #3b2a1e', boxShadow: m.glowShadow }}>
        <div className="relative flex h-full w-full items-center justify-center rounded-md" style={{ background: '#fffdf8', border: `2px solid ${m.innerBorder}` }}>
          <span className="absolute -left-1 -top-1 h-2.5 w-6 -rotate-45 rounded-[1px]" style={{ background: m.tape }} />
          <span className="absolute -right-1 -top-1 h-2.5 w-6 rotate-45 rounded-[1px]" style={{ background: m.tape }} />
          <div className="grid grid-cols-4 gap-1.5">
            {['#ffd6e5', '#c7f2da', '#ffecb5', '#cce9ff'].map((c) => (
              <span key={c} className="h-4 w-4 rounded-[3px] border border-[#3b2a1e]" style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (item.cat === 'rack' && item.rack) {
    const r = item.rack;
    return (
      <div className="flex h-full w-full flex-col rounded-xl p-1.5" style={{ border: `2.5px solid ${r.border}`, background: r.bg, boxShadow: r.glowShadow }}>
        <div className="mx-auto mb-1 w-3/4 rounded border border-[#3b2a1e]/40 text-center text-[8px] font-black leading-tight" style={{ background: r.badgeBg, color: r.badgeText }}>
          ✨ 镜头展示架
        </div>
        <div className="flex flex-1 flex-col justify-around rounded-md p-1" style={{ background: r.innerBg }}>
          {[0, 1, 2].map((row) => (
            <div key={row} className="relative flex items-end justify-around pb-1">
              {[0, 1, 2].map((c) => (
                <span key={c} className="h-3 w-3 rounded-full border border-[#3b2a1e]/60" style={{ background: ['#ffd6e5', '#ffecb5', '#e5d8ff'][(row + c) % 3] }} />
              ))}
              <div className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full" style={{ background: r.barColor, borderTop: `1px solid ${r.border}` }} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  const b = item.bell!;
  const gid = `bell-prev-${item.id}`;
  return (
    <div className="flex h-full w-full items-center justify-center rounded-xl border-2 border-[#3b2a1e] bg-[#fff8ea]">
      <svg viewBox="0 0 80 64" className="h-[86%] drop-shadow-[2px_3px_0_rgba(59,42,30,0.25)]">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={b.d1} />
            <stop offset="50%" stopColor={b.d2} />
            <stop offset="100%" stopColor={b.d3} />
          </linearGradient>
        </defs>
        <ellipse cx="40" cy="54" rx="34" ry="8" fill={b.baseOuter} />
        <ellipse cx="40" cy="51" rx="31" ry="6.5" fill={b.baseInner} />
        <path d="M13 49 C13 23, 67 23, 67 49 Z" fill={`url(#${gid})`} stroke={b.stroke} strokeWidth="2.5" />
        <path d="M22 44 C23 32, 32 28, 38 29" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
        <rect x="36" y="14" width="8" height="9" rx="2" fill={b.stem} />
        <ellipse cx="40" cy="14" rx="10" ry="5" fill={b.btn} stroke="#3b2a1e" strokeWidth="2" />
      </svg>
    </div>
  );
};

export const RoomDecorModal: React.FC<{
  state: IncState;
  onClose: () => void;
  onBuy: (id: string) => void;
  onEquip: (id: string) => void;
}> = ({ state, onClose, onBuy, onEquip }) => {
  const [cat, setCat] = useState<RoomDecorCat>('wall');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const eq = state.decorEquipped || {};
  const bonusPct = roomDecorBonusPct(state);
  const paidOwned = ownedPaidDecorCount(state);
  const paidTotal = ROOM_DECOR_ITEMS.filter((i) => i.cost > 0).length;
  const catMeta = ROOM_DECOR_CATS.find((c) => c.key === cat)!;
  const list = ROOM_DECOR_ITEMS.filter((i) => i.cat === cat);
  const equippedId = eq[cat];

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-room-decor-modal="true"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-2.5 backdrop-blur-[2px] sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#3b2a1e] bg-[#fcf8f0] text-[#3b2a1e] shadow-[7px_7px_0_#3b2a1e]"
      >
        {/* 标题栏 */}
        <div className="flex items-center justify-between border-b-[3px] border-[#3b2a1e] bg-[#fff4cc] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="sticker-tag flex h-9 w-9 items-center justify-center rounded-xl bg-[#ffd84d]">
              <Palette className="h-5 w-5 text-[#3b2a1e]" />
            </span>
            <div>
              <h3 className="text-base font-black leading-tight sm:text-lg">直播间装修工坊</h3>
              <p className="text-[10px] font-bold text-[#7d6b58] sm:text-xs">买了立刻换上，桌面实时变美！</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="关闭装修" className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 收益总览 */}
        <div className="border-b-2 border-[#e5d6bd] bg-[#fffdf8] px-3.5 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="sticker-tag rounded-lg bg-[#bfead7] px-2.5 py-0.5 text-xs font-black text-[#143f2e]">
              装修收益加成：+{bonusPct}%
            </span>
            <span className="sticker-tag rounded-lg bg-[#ffd84d] px-2.5 py-0.5 text-xs font-black">💰 小金库 ¥{fmtCN(state.cash)}</span>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-[10px] font-bold text-[#6b5135] sm:text-[11px]">
            已购 {paidOwned}/{paidTotal} 件付费装修 · 每件永久 +{BONUS_PER_ITEM_PCT}%（只算拥有，换装不掉收益）
          </p>
        </div>

        {/* 分类页签 */}
        <div className="grid grid-cols-4 gap-1.5 px-3 pt-2.5 sm:gap-2 sm:px-5 sm:pt-3">
          {ROOM_DECOR_CATS.map((c) => {
            const active = c.key === cat;
            const Icon = c.key === 'wall' ? Sparkles : c.key === 'mat' ? Layers : c.key === 'rack' ? Trophy : Bell;
            return (
              <button
                key={c.key}
                data-decor-tab={c.key}
                onClick={() => setCat(c.key)}
                className={`flex items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-black transition sm:gap-1.5 sm:text-sm ${active ? 'sticker-btn-coral' : 'sticker-btn'}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="sm:hidden">{CAT_SHORT[c.key]}</span>
                <span className="hidden sm:inline">{c.label}</span>
              </button>
            );
          })}
        </div>
        <p className="px-4 pt-2 text-[11px] font-bold text-[#7d6b58] sm:px-5">{catMeta.hint}</p>

        {/* 商品网格 */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
            {list.map((d) => {
              const owned = isRoomDecorOwned(state, d.id);
              const wearing = equippedId === d.id || (d.cost === 0 && !equippedId);
              const isWearing = owned && wearing;
              const afford = state.cash >= d.cost;
              return (
                <div
                  key={d.id}
                  data-decor-card={d.id}
                  className={`flex flex-col rounded-2xl border-2 p-2.5 transition sm:p-3 ${isWearing ? 'border-[#2cb67d] bg-[#eafaf1]' : 'border-[#3b2a1e] bg-[#fffcf6]'}`}
                >
                  <div className="h-24 sm:h-28">
                    <DecorPreview item={d} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <h4 className="truncate text-xs font-black sm:text-sm" title={d.name}>{d.name}</h4>
                    {isWearing && <span className="shrink-0 rounded bg-[#2cb67d] px-1.5 py-0.5 text-[9px] font-black text-white">穿戴中</span>}
                  </div>
                  <p className="mt-0.5 line-clamp-2 min-h-[28px] text-[10px] font-bold leading-snug text-[#7d6b58] sm:text-[11px]">{d.desc}</p>
                  <div className={`mt-1 text-[10px] font-black ${d.cost > 0 ? 'text-[#1d8a5b]' : 'text-[#8c7a63]'}`}>
                    {d.cost > 0 ? (owned ? `✓ 已贡献全店收益 +${BONUS_PER_ITEM_PCT}%` : `全店收益 +${BONUS_PER_ITEM_PCT}%（买断永久）`) : '默认基础款'}
                  </div>
                  <button
                    data-decor-buy={!owned && d.cost > 0 ? d.id : undefined}
                    data-decor-equip={owned && !isWearing ? d.id : undefined}
                    disabled={isWearing || (!owned && !afford)}
                    onClick={() => { if (owned) onEquip(d.id); else onBuy(d.id); }}
                    className={`mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-black transition ${
                      isWearing ? 'sticker-btn-mint' : owned ? 'sticker-btn-cream' : afford ? 'sticker-btn-coral' : 'sticker-btn'
                    }`}
                  >
                    {isWearing ? <><Check className="h-3.5 w-3.5" /> 已换上</> : owned ? '换上这套' : `购买 ¥${fmtCN(d.cost)}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
