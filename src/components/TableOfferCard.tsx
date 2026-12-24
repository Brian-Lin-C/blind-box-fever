import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Undo2, ShieldCheck } from 'lucide-react';
import { CHANNEL_INFO, SERIES_LIST, PROMO_MAP, boxImgUrl, formatNum, BALANCE } from '../game/data';
import { refundFeePreview } from '../game/engine';
import type { GameState, OfferBox } from '../game/types';
import { emitFx } from './ParticleLayer';
import { sfx } from '../game/sfx';

const SOURCE_STYLE: Record<string, { bg: string; fg: string; border: string }> = {
  official: { bg: '#dcfce7', fg: '#166534', border: '#16a34a' },
  wholesale: { bg: '#e0f2fe', fg: '#075985', border: '#0284c7' },
  shady: { bg: '#fee2e2', fg: '#991b1b', border: '#ef4444' },
};

const MiniStar: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <svg width="22" height="22" viewBox="0 0 40 40" style={style}>
    <path d="M20 1 Q22.5 17.5 39 20 Q22.5 22.5 20 39 Q17.5 22.5 1 20 Q17.5 17.5 20 1 Z" fill="#fde047" stroke="#ca8a04" strokeWidth="1" />
  </svg>
);

export const TableOfferCard: React.FC<{
  offer: OfferBox;
  gameState: GameState;
  selected: boolean;
  omenEnabled: boolean;
  burstSignal: number;
  onOpen: () => void;
  onRefund: () => void;
  onSelect: () => void;
}> = ({ offer, gameState, selected, omenEnabled, burstSignal, onOpen, onRefund, onSelect }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [localBurst, setLocalBurst] = useState(0);
  const lastSigRef = useRef(burstSignal);

  useEffect(() => {
    if (burstSignal !== lastSigRef.current) {
      lastSigRef.current = burstSignal;
      triggerBurstAnim();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burstSignal]);

  const triggerBurstAnim = () => {
    setLocalBurst((n) => n + 1);
    const r = cardRef.current?.getBoundingClientRect();
    if (r) {
      emitFx({ type: 'starBurst', x: r.left + r.width / 2, y: r.top + r.height * 0.42, color: '#fde047', count: 22 });
    }
  };

  // 点击盒子只选中高亮，不直接开拆；点「拆！」按钮、底部大红按钮或空格才开拆
  const handleCardSelect = () => {
    onSelect();
    sfx.click();
  };

  const chStyle = SOURCE_STYLE[offer.channel] ?? SOURCE_STYLE.official;
  const hasTicket = (gameState.seTickets?.[offer.seriesId] ?? 0) > 0;
  const serNo = SERIES_LIST.findIndex((x) => x.id === offer.seriesId) + 1;
  const isOfficial = offer.channel === 'official';
  const fee = refundFeePreview(gameState, offer.cost, offer.freeUsed);
  const omen = omenEnabled && offer.preRolledSe;
  const suspicious = !isOfficial && offer.suspiciousHint && !offer.preRolledSe;
  const ticketProtected = (gameState.sinceSe >= BALANCE.seSoftStart) || (gameState.sinceSe + 1 >= BALANCE.seHardCap) || offer.preRolledSe === true;
  const ticketActive = hasTicket && !ticketProtected;
  const priceText = ticketActive ? '必中券×' + (gameState.seTickets[offer.seriesId] ?? 0) : (offer.freeUsed ? `免费券×${gameState.freeBoxes[offer.seriesId]}` : `${formatNum(offer.cost)} 金`);

  return (
    <div
      ref={cardRef}
      className={`relative flex w-[144px] shrink-0 flex-col items-center rounded-2xl border-2 bg-[#fffcf4] p-2 shadow-[4px_4px_0_#3b2a1e] transition-all sm:w-[158px] ${
        selected ? 'border-[#e8503a] ring-4 ring-[#ffd84d] -translate-y-1' : 'border-[#3b2a1e] hover:-translate-y-0.5'
      }`}
    >
      {/* 顶部货源标签 + 空格目标标记 */}
      <div className="flex w-full items-center justify-between gap-1">
        <span
          className="rounded-lg border px-2 py-0.5 text-[10px] font-black"
          style={{ backgroundColor: chStyle.bg, color: chStyle.fg, borderColor: chStyle.border }}
        >
          {CHANNEL_INFO[offer.channel].name}
        </span>
        {selected && <span className="rounded bg-[#e8503a] px-1.5 py-0.5 text-[9px] font-black text-white">✓ 已选中</span>}
      </div>

      <div
        title={PROMO_MAP[gameState.promos?.[offer.channel]]?.desc}
        className={`mt-0.5 w-full truncate rounded-md px-1 py-0.5 text-center text-[9px] font-black ${
          offer.channel === 'official' ? 'bg-emerald-100 text-emerald-800' : offer.channel === 'wholesale' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800'
        }`}
      >
        🏷️ {PROMO_MAP[gameState.promos?.[offer.channel]]?.tag ?? '常规批次'}
      </div>
      {/* 盲盒图形（点击选中，不直接拆） */}
      <button
        onClick={handleCardSelect}
        title="点击选中这只盲盒（选中后点下方「拆！」、底部大红按钮或按空格开拆）"
        className="relative mt-0.5 flex h-28 w-full cursor-pointer items-center justify-center overflow-visible"
      >
        {omen && <div className="pointer-events-none absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.95),transparent_68%)] blur-lg animate-pulse" />}
        <div className="pointer-events-none absolute bottom-1 h-5 w-24 rounded-full bg-amber-900/20 blur-sm" />

        {/* 双击光环扩散 */}
        {localBurst > 0 && (
          <motion.div
            key={`ring-${localBurst}`}
            initial={{ scale: 0.3, opacity: 0.95 }}
            animate={{ scale: 2.1, opacity: 0 }}
            transition={{ duration: 0.48, ease: 'easeOut' }}
            className="pointer-events-none absolute h-24 w-24 rounded-full border-4 border-amber-300 shadow-[0_0_22px_rgba(253,224,71,0.9)]"
          />
        )}

        {/* 捕捉感小四芒星闪 */}
        {[
          { l: '-4%', t: '18%', s: 16, d: '0s' },
          { r: '-4%', t: '12%', s: 14, d: '0.6s' },
          { l: '8%', b: '12%', s: 13, d: '1.1s' },
        ].map((p, i) => (
          <div key={i} className="twinkle-star pointer-events-none absolute z-10" style={{ left: p.l, right: p.r, top: p.t, bottom: p.b, animationDelay: p.d }}>
            <MiniStar />
          </div>
        ))}

        <motion.img
          key={`box-${localBurst}`}
          src={boxImgUrl(offer.seriesId)}
          alt={CHANNEL_INFO[offer.channel].name}
          draggable={false}
          animate={
            localBurst === 0
              ? { rotate: 0 }
              : { rotate: [0, -12, 11, -9, 6, 0], scale: [1, 1.07, 1.12, 1.04, 1], y: [0, -6, -12, -4, 0] }
          }
          transition={{ duration: 0.32, ease: 'easeInOut' }}
          style={{ filter: suspicious ? 'hue-rotate(18deg) saturate(0.7) brightness(0.88)' : undefined }}
          className={`relative z-10 h-24 w-auto object-contain drop-shadow-[0_10px_8px_rgba(92,54,16,0.28)] ${localBurst === 0 ? 'box-float' : ''}`}
        />
      </button>

      {/* 固定高度信息区（绝不因文案跳动撑高） */}
      <div className="flex w-full flex-col items-center text-center">
        <div className="text-sm font-black text-[#3b2a1e]">{priceText}</div>
        <div className={`h-4 truncate text-[10px] font-black ${ticketActive ? 'text-amber-700' : hasTicket ? 'text-purple-700' : suspicious ? 'text-[#dc2626]' : 'text-[#7c6450]'}`}>
          {ticketActive
            ? '🎟️ 必中券护航必出隐藏'
            : hasTicket
              ? '🎟️券保护中（保底期不耗券）'
              : suspicious
                ? '封口好像贴歪了…'
                : isOfficial
                  ? '隐藏+20%·0假·返金10%'
                  : offer.channel === 'wholesale'
                    ? '8折·碎片+50%·4%假'
                    : '半价·星章2%·假22%'}
        </div>
      </div>

      {/* 底部固定按钮行 */}
      <div className="mt-1.5 flex w-full items-center gap-1.5">
        <button
          onClick={() => { onSelect(); triggerBurstAnim(); onOpen(); }}
          className="sticker-btn-coral flex-1 rounded-lg py-1 text-xs font-black"
        >
          拆！
        </button>
        {!isOfficial ? (
          <button
            onClick={(e) => { e.stopPropagation(); onRefund(); sfx.click(); }}
            title={`退回这只盒子换一只新的，扣手续费 ${fee} 金（本金未付）`}
            className="sticker-btn flex items-center justify-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-black"
          >
            <Undo2 className="h-3 w-3" /> 退{fee}
          </button>
        ) : (
          <span className="flex items-center gap-0.5 rounded-lg bg-emerald-100 px-1.5 py-1 text-[9px] font-bold text-emerald-700">
            <ShieldCheck className="h-3 w-3" /> 保真
          </span>
        )}
      </div>
    </div>
  );
};
