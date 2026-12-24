import React from 'react';
import { motion } from 'framer-motion';
import { TOY_MAP, RARITY_INFO, SERIES_STYLE, toyImgUrl, QUALITY_LIST, QUALITY_INFO } from '../game/data';
import type { ToyDef, SeriesId } from '../game/types';
import { HiddenAura } from './HiddenAura';

const PASTEL_BG: Record<SeriesId, string> = {
  forest: '#e3f5ea',
  ocean: '#dff2fc',
  sweet: '#fce4f1',
  magma: '#f5eae5',
  astral: '#efe6fd',
  cyber: '#e0f8fd',
};

interface ToyCardProps {
  toy?: ToyDef;
  level?: number;
  qualityIndex?: number; // 0..4 抽卡品相星（1~5星）
  starLv?: number; // 碎片升星星阶（>1 显示升星徽章）
  imageOverride?: string;
  titleOverride?: string;
  codeOverride?: string;
  badgeOverride?: { label: string; bg: string; color: string };
  isNew?: boolean;
  faceDown?: boolean;
  boxArt?: string;
  footerText?: string | null;
  valueText?: string | null;
  shardOwn?: number; // 该公仔专属碎片当前数量（图鉴卡下显示 xxx/xxx）
  shardNeed?: number; // 下一星所需专属碎片
  silhouette?: boolean;
  onClick?: () => void;
  className?: string;
}

export const ToyCard: React.FC<ToyCardProps> = ({
  toy,
  qualityIndex,
  starLv,
  imageOverride,
  titleOverride,
  codeOverride,
  badgeOverride,
  isNew = false,
  faceDown = false,
  boxArt,
  footerText = null,
  valueText = null,
  shardOwn,
  shardNeed,
  silhouette = false,
  onClick,
  className = '',
}) => {
  if (faceDown) {
    return (
      <motion.div
        onClick={onClick}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.97 }}
        className={`relative cursor-pointer select-none aspect-[63/86] w-full rounded-xl bg-[#f7efe2] border-2 border-[#3b2a1e] p-2 shadow-[3px_3px_0_#3b2a1e] ${className}`}
      >
        <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#3b2a1e]/35">
          <img src={boxArt} alt="" className="w-3/4 drop-shadow" draggable={false} />
          <span className="mt-1 rounded bg-[#e8503a] px-2 py-0.5 text-xs font-black text-white">点开看看</span>
        </div>
      </motion.div>
    );
  }

  const full = toy ? TOY_MAP[toy.id] : null;
  const name = titleOverride ?? toy?.name ?? '';
  const img = imageOverride ?? (toy ? toyImgUrl(toy.id) : '');
  const serId: SeriesId = full?.series ?? 'forest';
  const sStyle = SERIES_STYLE[serId];
  const isHidden = !imageOverride && (toy?.rarity === 'SE' || toy?.rarity === 'SP');
  const curStar = starLv ?? 1;
  const isMaxStar = !silhouette && !imageOverride && curStar >= 5;
  const frameColor = imageOverride
    ? '#3b2a1e'
    : toy?.rarity === 'SE'
      ? '#d99a16'
      : isMaxStar
        ? '#d97706'
      : toy?.rarity === 'SP'
        ? '#db2777'
        : sStyle.border;

  const badge = badgeOverride
    ? badgeOverride
    : toy
      ? { label: RARITY_INFO[toy.rarity].label, bg: RARITY_INFO[toy.rarity].color, color: toy.rarity === 'SP' ? '#831843' : '#111' }
      : { label: '常规', bg: '#e2e8f0', color: '#111' };
  const code = codeOverride ?? full?.indexNo ?? '';
  const qIdx = qualityIndex;
  const qInfo = qIdx !== undefined ? QUALITY_INFO[QUALITY_LIST[qIdx]] : null;

  return (
    <motion.div
      onClick={onClick}
      whileHover={onClick ? { y: -3 } : undefined}
      className={`relative select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {isNew && (
        <div className="absolute -right-2 -top-2.5 z-30 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#3b2a1e] bg-[#e8503a] text-[10px] font-black text-white shadow-[2px_2px_0_#3b2a1e] rotate-12">
          NEW
        </div>
      )}

      <div
        className={`toy-card-frame flex flex-col overflow-hidden rounded-xl border-2 shadow-[3px_3px_0_#3b2a1e] ${toy?.rarity === 'SE' && !imageOverride ? 'ring-2 ring-amber-300/70' : ''} ${isMaxStar ? 'ring-2 ring-amber-400' : ''}`}
        style={{ borderColor: frameColor, backgroundColor: '#fffcf6' }}
      >
        {/* 第 1 行（卡片最顶部）：一排升星等级星（1~5星，碎片升星提升） */}
        <div
          className="flex h-5 shrink-0 items-center justify-between gap-1 border-b border-[#3b2a1e]/15 px-1.5"
          style={{ background: isMaxStar ? 'linear-gradient(90deg, #fef08a, #fbbf24, #fde047)' : '#fbf6ec' }}
          title={`收藏升星等级：${curStar}/5 星（在图鉴或详情里用碎片升星）`}
        >
          <span className="whitespace-nowrap text-[7px] font-black text-[#8c6b32]">{isMaxStar ? '满星' : '升星'}</span>
          <div className="flex items-center gap-0.5">
            {[0, 1, 2, 3, 4].map((s) => (
              <span
                key={s}
                className={`text-[12px] leading-none ${isMaxStar ? 'animate-pulse' : ''}`}
                style={{ color: silhouette ? '#d8cdb8' : s < curStar ? (isMaxStar ? '#b45309' : '#f59e0b') : '#ddd3c2', textShadow: !silhouette && s < curStar ? '0 1px 0 rgba(255,255,255,0.8)' : 'none' }}
              >
                ★
              </span>
            ))}
          </div>
          <span className="w-3 whitespace-nowrap text-right text-[8px] font-black text-[#8c6b32]">{silhouette ? '' : `${curStar}`}</span>
        </div>

        {/* 第 2 行：品质稀有度 + 连续编号（从1开始） */}
        <div className="flex h-6 shrink-0 items-center justify-between gap-1 bg-[#fffcf6] px-1.5">
          <span className="rounded px-1 text-[9px] font-black leading-4" style={{ backgroundColor: badge.bg, color: badge.color }}>
            {badge.label}
          </span>
          {code && <span className="font-mono text-[11px] font-black text-[#7d6650]">#{code}</span>}
        </div>

        {/* 立绘正方形展示区 */}
        <div className="relative aspect-square w-full overflow-hidden" style={{ background: silhouette ? '#ece4d6' : isMaxStar && !isHidden ? 'linear-gradient(160deg, #fffbeb 0%, #fde68a 100%)' : PASTEL_BG[serId] }}>
          {isHidden && !silhouette && <HiddenAura variant={toy!.rarity === 'SE' ? 'se' : 'sp'} />}

          <img
            src={img}
            alt={name}
            draggable={false}
            className={`absolute inset-0 z-10 h-full w-full object-contain p-1 ${isHidden && !silhouette ? 'se-float-bob' : ''}`}
            style={{
              filter: silhouette
                ? 'brightness(0) opacity(0.15)'
                : isHidden
                  ? 'saturate(1.12) drop-shadow(0 6px 8px rgba(120,60,0,0.3))'
                  : 'drop-shadow(0 6px 6px rgba(59,42,30,0.18))',
            }}
          />

          {!silhouette && toy?.rarity === 'SR' && !imageOverride && (
            <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(120deg,transparent_30%,rgba(255,255,255,0.32)_48%,transparent_66%)]" />
          )}

          {isMaxStar && (
            <>
              <div className="holo-foil pointer-events-none absolute inset-0 z-10 opacity-90" />
              <div className="absolute bottom-1.5 right-1.5 z-20 rounded-md border border-[#92400e] bg-gradient-to-r from-amber-300 to-yellow-200 px-1.5 py-0.5 text-[9px] font-black text-amber-950 shadow-md">
                👑 满星
              </div>
            </>
          )}
        </div>

        {/* 名字栏 */}
        <div className="border-t-2 bg-[#fffcf6]/95 px-1 py-1 text-center" style={{ borderColor: frameColor }}>
          <div className="flex items-center justify-center gap-0.5 truncate text-xs font-black text-[#3b2a1e]">
            {!imageOverride && <span className="text-[10px]">{sStyle.badge}</span>}
            <span className="truncate">{silhouette ? '？？？' : name}</span>
          </div>
        </div>

        {/* 专属碎片进度行：严格 xxx/xxx（可升星时高亮） */}
        {shardOwn !== undefined && shardNeed !== undefined && (
          <div
            data-shard-bar={toy?.id}
            title={silhouette ? '点亮图鉴后，抽到重复款自动转化为它的专属碎片' : isMaxStar ? '已满星！再抽到重复款自动折算现金回收' : `专属碎片 ${shardOwn}/${shardNeed}（升星不足时自动用通用碎片补差）`}
            className={`relative flex h-5 shrink-0 items-center justify-center overflow-hidden border-t border-[#3b2a1e]/10 px-1 font-mono text-[10px] font-black ${
              isMaxStar
                ? 'bg-gradient-to-r from-amber-200 to-yellow-200 text-amber-900'
                : !silhouette && shardOwn >= shardNeed
                  ? 'bg-emerald-100 text-emerald-800'
                  : silhouette
                    ? 'bg-[#f1ebe0] text-[#b5a892]'
                    : 'bg-[#f7f1ff] text-purple-800'
            }`}
          >
            <span className="relative z-10">{isMaxStar ? '★ 满星' : `${shardOwn}/${shardNeed}`}</span>
            {!isMaxStar && !silhouette && shardNeed > 0 && (
              <span
                className={`absolute bottom-0 left-0 h-[2px] transition-all ${shardOwn >= shardNeed ? 'bg-emerald-500' : 'bg-purple-400'}`}
                style={{ width: `${Math.min(100, Math.round((shardOwn / shardNeed) * 100))}%` }}
              />
            )}
          </div>
        )}
      </div>

      {(valueText !== null || footerText !== null) && (
        <div className="mt-1 text-center">
          {valueText !== null && <div className={"text-sm font-black tabular " + (valueText.trim().startsWith("-") ? "text-[#ff7a66]" : "text-emerald-400")}>{valueText}</div>}
          {footerText !== null && <div className="mt-0.5 inline-block rounded bg-[#fffcf6]/90 px-1.5 py-0.5 text-[10px] font-bold text-[#3b2a1e]">{footerText}</div>}
        </div>
      )}
    </motion.div>
  );
};
