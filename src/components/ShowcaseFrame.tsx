import React from 'react';
import { TOY_MAP, toyImgUrl } from '../game/data';
import type { GameState } from '../game/types';

const PedestalBase: React.FC<{ variant: string }> = ({ variant }) => {
  switch (variant) {
    case 'pd_marble':
      return <div className="h-2 w-4/5 rounded-[50%] border border-gray-300 bg-[radial-gradient(ellipse_at_top,#ffffff_0%,#d8dee9_80%)] shadow-sm" />;
    case 'pd_blackgold':
      return <div className="h-2.5 w-4/5 rounded-[50%] border border-[#d4af37] bg-[radial-gradient(ellipse_at_top,#3f3f46_0%,#111111_85%)] shadow-[0_2px_4px_rgba(0,0,0,0.4)]" />;
    case 'pd_cake':
      return (
        <div className="flex flex-col items-center">
          <div className="h-2.5 w-5/6 rounded-full bg-[#fbcfe8] border-t-2 border-white shadow-sm" />
          <div className="-mt-1 h-1.5 w-4/5 rounded-full bg-[#f9a8d4]" />
        </div>
      );
    case 'pd_hover':
      return <div className="mt-1 h-2 w-4/5 rounded-[50%] bg-cyan-300/80 shadow-[0_0_12px_3px_rgba(34,211,238,0.85)] ring-1 ring-cyan-100" />;
    case 'pd_crystal':
      return (
        <div
          className="h-3 w-4/5 bg-[linear-gradient(90deg,#a5f3fc_0%,#c4b5fd_50%,#a5f3fc_100%)] shadow-[0_0_8px_rgba(165,243,252,0.7)]"
          style={{ clipPath: 'polygon(12% 0, 88% 0, 100% 100%, 0 100%)' }}
        />
      );
    case 'pd_wood':
    default:
      return <div className="h-1.5 w-4/5 rounded-[50%] bg-[#c69a6b] shadow-sm" />;
  }
};

const SakuraBranch: React.FC<{ flip?: boolean }> = ({ flip }) => (
  <svg viewBox="0 0 80 60" className={`pointer-events-none absolute -top-3 h-11 w-14 ${flip ? 'right-0 scale-x-[-1]' : 'left-0'}`}>
    <path d="M4 40 Q26 26 68 10" stroke="#7c4a2d" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M28 28 Q34 16 44 14" stroke="#7c4a2d" strokeWidth="2" fill="none" />
    {[[20, 28], [38, 19], [54, 13], [64, 8], [34, 12], [12, 35]].map(([cx, cy], i) => (
      <g key={i} transform={`translate(${cx},${cy})`}>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="0" cy="-3.5" rx="2.5" ry="3.5" transform={`rotate(${a})`} fill="#f9a8d4" stroke="#ec4899" strokeWidth="0.4" />
        ))}
        <circle r="1.5" fill="#fde047" />
      </g>
    ))}
  </svg>
);

/** 墙上两层展示柜：支持 6 种橱窗外观与 6 种统一穿戴底座（不自动分级，全由玩家穿戴决定） */
export const ShowcaseFrame: React.FC<{
  gameState: GameState;
  onInspect: (tid: string) => void;
}> = ({ gameState, onInspect }) => {
  const sc = gameState.decorEquipped?.showcase || 'sc_wood';
  const pd = gameState.decorEquipped?.pedestal || 'pd_wood';
  const wallIds = gameState.shelfIds;
  const topCount = Math.ceil(wallIds.length / 2);
  const topIds = wallIds.slice(0, topCount);
  const botIds = wallIds.slice(topCount);

  const isContainer = sc === 'sc_container';
  const isAcrylic = sc === 'sc_acrylic';
  const isLightWood = sc === 'sc_lightwood';
  const isSakura = sc === 'sc_sakura';
  const isNeon = sc === 'sc_neon';

  const boardClass = isAcrylic
    ? 'bg-white/45 border border-sky-200'
    : isContainer
      ? 'bg-[#2c4a4a] border border-[#1b3333]'
      : isLightWood
        ? 'bg-[#5e3a20] border border-[#3d2412]'
        : isSakura
          ? 'bg-[#f8bbd0]/80 border border-[#f472b6]/50'
          : isNeon
            ? 'bg-cyan-300/80 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
            : 'bg-gradient-to-b from-[#cfa06b] to-[#9d6f3e] border border-[#8c5e32]/50';

  const renderFigs = (ids: string[]) => (
    <div className={`flex items-end justify-center ${sc === 'sc_wood' ? 'w-[70%]' : 'w-[68%]'}`}>
      {ids.map((tid, i) => {
        const t = TOY_MAP[tid];
        if (!t) return null;
        return (
          <button
            key={`${tid}-${i}`}
            data-shelf-piece="1"
            onClick={() => onInspect(tid)}
            title={`${t.name} · 点击放大欣赏`}
            className="pointer-events-auto relative flex h-15 flex-1 cursor-zoom-in flex-col items-center justify-end transition-transform hover:-translate-y-1"
            style={{ height: 60 }}
          >
            <img
              src={toyImgUrl(tid)}
              alt={t.name}
              draggable={false}
              className={`max-h-12 sm:max-h-13 h-12 w-auto max-w-full object-contain ${pd === 'pd_hover' ? 'se-float-bob' : ''}`}
              style={{
                filter:
                  pd !== 'pd_hover' && pd !== 'pd_wood' && pd !== 'pd_cake'
                    ? 'drop-shadow(0 4px 3px rgba(0,0,0,0.35))'
                    : t.rarity === 'SE'
                      ? 'drop-shadow(0 0 8px rgba(253,224,71,0.85))'
                      : t.rarity === 'SP'
                        ? 'drop-shadow(0 0 7px rgba(244,114,182,0.8))'
                        : 'drop-shadow(0 4px 3px rgba(59,42,30,0.28))',
              }}
            />
            <PedestalBase variant={pd} />
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[67.2%] z-10 flex flex-col items-center" style={{ top: '7%' }}>
      <div className="relative mt-auto flex w-full flex-col items-center pb-0.5">
        {/* 各橱窗外框（统一限制在左右 12% 走廊以内，绝不碰侧墙海报与霓虹灯牌） */}
        {isAcrylic && (
          <div data-shelf-skin="1" className="pointer-events-none absolute left-[12%] right-[12%] -top-3 bottom-0 rounded-xl border-2 border-sky-200/80 bg-white/10 shadow-inner">
            <div className="absolute inset-0 rounded-xl bg-[linear-gradient(115deg,transparent_32%,rgba(255,255,255,0.24)_43%,transparent_52%)]" />
            <div className="absolute right-2 top-2 flex gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-300 ring-1 ring-slate-500" />
              <span className="h-2 w-2 rounded-full bg-slate-300 ring-1 ring-slate-500" />
            </div>
          </div>
        )}
        {isContainer && (
          <div
            data-shelf-skin="1"
            className="pointer-events-none absolute left-[12%] right-[12%] -top-4 bottom-0 rounded-md border-4 border-[#2b4747] shadow-[0_6px_14px_rgba(0,0,0,0.3)]"
            style={{ backgroundImage: `linear-gradient(rgba(30,52,52,0.14), rgba(30,52,52,0.14)), url(${import.meta.env.BASE_URL}art/deco/tex_container.webp)`, backgroundSize: 'cover' }}
          >
            <div className="absolute left-1.5 bottom-1.5 h-3 w-3 bg-slate-400 border border-slate-600" />
            <div className="absolute right-1.5 bottom-1.5 h-3 w-3 bg-slate-400 border border-slate-600" />
            <div className="absolute -top-3 left-4 rounded bg-[#bef264] px-2 py-0.5 text-[9px] font-black text-[#1a2e05] shadow-sm ring-2 ring-[#2b4747]">
              CARGO-BOX
            </div>
          </div>
        )}
        {isLightWood && (
          <div data-shelf-skin="1" className="pointer-events-none absolute left-[12%] right-[12%] -top-4 bottom-0 rounded-xl border-[5px] border-[#5a3822] bg-[#3b2416]/10 shadow-[0_8px_16px_rgba(59,24,6,0.28)]">
            {/* 顶部一整根连续 LED 暖光灯带（非一格一个圆斑） */}
            <div className="mx-auto mt-0.5 h-1.5 w-11/12 rounded-full bg-amber-100 shadow-[0_0_16px_4px_rgba(253,224,71,0.65)]" />
          </div>
        )}
        {isSakura && (
          <div data-shelf-skin="1" className="pointer-events-none absolute left-[12%] right-[12%] -top-3 bottom-0 rounded-2xl border-4 border-[#f7b6cf] bg-[#fff1f7]/45 shadow-[0_6px_14px_rgba(244,114,182,0.2)]">
            <SakuraBranch />
            <SakuraBranch flip />
          </div>
        )}
        {isNeon && (
          <div data-shelf-skin="1" className="pointer-events-none absolute left-[12%] right-[12%] -top-3 bottom-0 rounded-xl border-2 border-cyan-300 bg-[#17112e]/38 shadow-[0_0_18px_rgba(34,211,238,0.55),inset_0_0_14px_rgba(232,121,249,0.35)]">
            <div className="absolute inset-x-0 top-1.5 mx-auto h-0.5 w-10/12 bg-fuchsia-400 shadow-[0_0_8px_#e879f9]" />
          </div>
        )}

        {/* 上排公仔 */}
        <div className="relative z-10 flex w-full justify-center" data-shelf-row="top">{renderFigs(topIds)}</div>
        {/* 隔板 */}
        <div data-shelf-board="1" className={`relative z-10 h-2 w-[73%] rounded-sm shadow-[0_3px_4px_rgba(59,42,30,0.25)] ${boardClass}`} />
        {/* 下排公仔 */}
        <div className="relative z-10 mt-1 flex w-full justify-center" data-shelf-row="bot">{renderFigs(botIds)}</div>
      </div>
    </div>
  );
};
