import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Sparkles, Check } from 'lucide-react';
import {
  DECOR_ITEMS,
  DECOR_MAP,
  DECOR_TABS,
  decoArtUrl,
  totalFame,
  fameShelfBonusPct,
  shopTitleByFame,
  machineCoatingFilter,
  type DecorItem,
  type DecorTabKey,
} from '../game/decor';
import { buyDecor, equipDecor, unequipDecor } from '../game/engine';
import { machineImgUrl, formatNum } from '../game/data';
import type { GameState } from '../game/types';
import { sfx } from '../game/sfx';
import { ShowcaseFrame } from './ShowcaseFrame';

const MiniPedestalPreview: React.FC<{ variant: string }> = ({ variant }) => {
  // 用公仔立绘 + ShowcaseFrame 同逻辑迷你底座预览，直观看到底座样子
  return <ShowcasePedestalThumb variant={variant} />;
};

import { TOY_MAP, toyImgUrl } from '../game/data';

const ShowcasePedestalThumb: React.FC<{ variant: string }> = ({ variant }) => {
  const colorMap: Record<string, string> = {
    pd_wood: '#c69a6b',
    pd_marble: '#e2e8f0',
    pd_blackgold: '#1f2937',
    pd_cake: '#f9a8d4',
    pd_hover: '#22d3ee',
    pd_crystal: '#a78bfa',
  };
  const borderMap: Record<string, string> = {
    pd_blackgold: '2px solid #d4af37',
    pd_hover: 'none',
    pd_crystal: 'none',
  };
  return (
    <div className="flex h-20 w-full flex-col items-center justify-end rounded-xl bg-[#f7efe2] p-1">
      <img src={toyImgUrl('ft_01')} alt="" className={`h-13 w-13 object-contain ${variant === 'pd_hover' ? 'se-float-bob' : ''}`} style={{ height: 52 }} />
      {variant === 'pd_crystal' ? (
        <div className="h-3 w-14 bg-gradient-to-r from-cyan-200 via-violet-300 to-cyan-200" style={{ clipPath: 'polygon(12% 0, 88% 0, 100% 100%, 0 100%)' }} />
      ) : (
        <div className={`h-3 w-14 rounded-[50%] ${variant === 'pd_hover' ? 'shadow-[0_0_10px_#22d3ee]' : 'shadow-sm'}`} style={{ backgroundColor: colorMap[variant] ?? '#c69a6b', border: borderMap[variant] ?? '1px solid #3b2a1e' }} />
      )}
    </div>
  );
};

const PreviewThumb: React.FC<{ item: DecorItem }> = ({ item }) => {
  if (item.artKey && item.slot !== 'prop') {
    return (
      <div className="h-28 w-full overflow-hidden rounded-lg border-4 border-[#8c6239] bg-white p-0.5 shadow-inner">
        <img src={decoArtUrl(item.artKey)} alt={item.name} className="h-full w-full object-cover" />
      </div>
    );
  }
  if (item.slot === 'prop' && item.artKey) {
    return (
      <div className="flex h-28 w-full items-center justify-center rounded-xl bg-[#f7efe2]">
        <img src={decoArtUrl(item.artKey)} alt={item.name} className="h-24 w-24 object-contain drop-shadow-md" />
      </div>
    );
  }
  if (item.slot === 'pedestal') return <MiniPedestalPreview variant={item.cssVariant ?? 'pd_wood'} />;
  if (item.slot === 'coating') {
    const fakeState = { decorEquipped: { coating: item.id } } as unknown as GameState;
    return (
      <div className="flex h-28 w-full items-center justify-center rounded-xl bg-[#f7efe2]">
        <img src={machineImgUrl()} alt={item.name} className="h-24 object-contain" style={{ filter: machineCoatingFilter(fakeState) }} />
      </div>
    );
  }
  if (item.slot === 'showcase') {
    const styles: Record<string, string> = {
      sc_wood: 'bg-gradient-to-b from-[#cfa06b] to-[#9d6f3e] border-[#5b3d24]',
      sc_acrylic: 'bg-white/40 border-sky-300',
      sc_container: 'bg-[#2f5454] border-[#1d3838]',
      sc_lightwood: 'bg-[#5a3822] border-[#3b2416] ring-2 ring-amber-200/60',
      sc_sakura: 'bg-[#ffe4ef] border-pink-400',
      sc_neon: 'bg-[#17112e] border-cyan-300 shadow-[0_0_12px_#22d3ee]',
    };
    return (
      <div className="flex h-28 w-full flex-col items-center justify-center rounded-xl bg-[#f7efe2] p-2">
        <div className={`flex h-20 w-full flex-col justify-between rounded-lg border-4 p-1.5 ${styles[item.cssVariant ?? 'sc_wood']}`}>
          <div className="flex justify-around">
            <img src={toyImgUrl('ft_01')} alt="" className="h-7 object-contain" />
            <img src={toyImgUrl('ft_02')} alt="" className="h-7 object-contain" />
            <img src={toyImgUrl('ft_03')} alt="" className="h-7 object-contain" />
          </div>
          <div className="h-1 rounded bg-black/20" />
          <div className="flex justify-around">
            <img src={toyImgUrl('ft_04')} alt="" className="h-7 object-contain" />
            <img src={toyImgUrl('ft_05')} alt="" className="h-7 object-contain" />
            <img src={toyImgUrl('ft_06')} alt="" className="h-7 object-contain" />
          </div>
        </div>
      </div>
    );
  }
  if (item.slot === 'ceiling') {
    if (item.id === 'ceil_lights') {
      return (
        <div className="flex h-28 w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-[#3b2a1e] p-4">
          {['#f43f5e', '#fbbf24', '#34d399', '#38bdf8', '#c084fc', '#fb7185', '#fde047', '#4ade80'].map((c, i) => (
            <span key={i} className="h-3 w-3 rounded-full animate-pulse" style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}`, animationDelay: `${i * 0.2}s` }} />
          ))}
        </div>
      );
    }
    return (
      <div className="flex h-28 w-full items-center justify-center rounded-xl bg-[#170f2e]">
        <span className="rounded border-2 border-fuchsia-400 px-3 py-1 text-sm font-black tracking-widest text-cyan-300 shadow-[0_0_14px_#22d3ee]">
          潮玩上头中
        </span>
      </div>
    );
  }
  if (item.slot === 'tablecloth') {
    return (
      <div className="flex h-28 w-full items-center justify-center rounded-xl bg-[#e6d2b5] p-3">
        <div className={`h-16 w-32 rounded-2xl border-2 ${item.id === 'tc_green' ? 'border-amber-300 bg-emerald-800' : item.id === 'tc_red' ? 'border-amber-300 bg-rose-900' : 'border-[#c69a6b] bg-[#e6d2b5]'}`} />
      </div>
    );
  }
  // cardSkin
  const csStyle =
    item.id === 'cs_gold'
      ? 'border-amber-400 ring-2 ring-amber-200 bg-gradient-to-b from-amber-50 to-white'
      : item.id === 'cs_neon'
        ? 'border-cyan-300 ring-2 ring-fuchsia-400/60 bg-[#1d1533] text-white'
        : 'border-[#3b2a1e] bg-[#fffcf6]';
  return (
    <div className="flex h-28 w-full items-center justify-center rounded-xl bg-[#f7efe2] p-2">
      <div className={`w-20 rounded-xl border-2 p-1.5 text-center text-[9px] font-black shadow ${csStyle}`}>
        <div className="h-3 rounded bg-amber-200/80 mb-1" />
        <img src={toyImgUrl('ft_01')} alt="" className="mx-auto h-12 object-contain" />
        <div className="mt-1">四叶草小龙</div>
      </div>
    </div>
  );
};

export const DecorModal: React.FC<{
  gameState: GameState;
  onChange: (s: GameState) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({ gameState, onChange, onClose, onNotify }) => {
  const [tab, setTab] = useState<DecorTabKey>('shelf');
  const fame = totalFame(gameState);
  const bonusPct = fameShelfBonusPct(gameState);
  const title = shopTitleByFame(gameState);
  const owned = gameState.decorOwned ?? [];
  const eq = gameState.decorEquipped ?? {};

  const items = DECOR_ITEMS.filter((i) => i.tab === tab);

  // 按槽位分组小节（例如 橱窗与底座 页签里分「橱窗外观」和「公仔底座」）
  const groups = Array.from(new Set(items.map((i) => i.slot)));

  const groupTitle = (slot: string) => {
    const map: Record<string, string> = {
      showcase: '橱窗外观（更换墙上两层展柜的整体造型）',
      pedestal: '公仔底座（统一垫在墙上公仔脚下 · 不自动分级）',
      wallArt: '墙面海报（可挂左墙或右墙，画框装饰）',
      ceiling: '顶部灯饰（同槽二选一）',
      prop: '小摆件（放在左右墙面小搁板上，自由搭配）',
      tablecloth: '桌面桌垫（垫在桌面三盒下方）',
      coating: '自动开盒机涂装（整台机器换色）',
      cardSkin: '公仔卡框材质（图鉴与展示卡片外框）',
    };
    return map[slot] ?? slot;
  };

  const handleBuy = (item: DecorItem) => {
    const next = buyDecor(gameState, item.id);
    if (next === gameState) {
      onNotify('现金不足，等展柜攒一攒再来买吧');
      return;
    }
    onChange(next);
    sfx.upgrade();
    onNotify(`购入「${item.name}」并已自动装扮！人气永久累计中`);
  };

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#1e1610]/78 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="sticker-panel flex max-h-[94vh] w-full max-w-6xl flex-col overflow-y-auto rounded-2xl p-5"
      >
        {/* 顶栏 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#3b2a1e]/15 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-black text-[#3b2a1e]">
              🛋️ 装修工坊 · 潮玩馆 DECO
            </h2>
            <p className="text-xs font-semibold text-[#7d6650]">用金币装扮店铺，不动盲盒包装辨识度，也绝不影响开盒爆率 · 买断永久拥有，换装免费</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border-2 border-[#3b2a1e] bg-[#fff3cf] px-3 py-1.5 text-xs font-black">
              现金 <b className="text-emerald-700">{formatNum(gameState.gold)}</b> 金
            </span>
            <span className="rounded-xl border-2 border-[#3b2a1e] bg-[#ffe4f0] px-3 py-1.5 text-xs font-black text-pink-900" title="每 50 人气 +5% 货架挂机收金，上限 +60%。只要购买就永久累计，换装不掉人气">
              <Sparkles className="mr-1 inline h-3.5 w-3.5 text-pink-500" />
              人气 {fame}（收租 +{bonusPct}%）
            </span>
            <span className="rounded-xl border-2 border-[#3b2a1e] bg-white px-3 py-1.5 text-xs font-black" style={{ color: title.color }}>
              {title.title}
            </span>
            <button onClick={onClose} title="关闭装修工坊" className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl p-0">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 页签 */}
        <div className="mt-3 grid shrink-0 grid-cols-5 gap-2">
          {DECOR_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => { setTab(t.key); sfx.click(); }}
              className={`rounded-xl py-2 text-xs font-black transition ${tab === t.key ? 'sticker-btn-coral' : 'sticker-btn'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 商品列表 */}
        <div className="mt-3 space-y-5">
          {groups.map((slot) => (
            <div key={slot}>
              <div className="mb-2 text-xs font-black text-[#5c4632]">{groupTitle(slot)}</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {items.filter((i) => i.slot === slot).map((item) => {
                  const isOwned = owned.includes(item.id);
                  const canAfford = gameState.gold >= item.cost;
                  // 判断穿戴状态
                  const singleKey =
                    item.slot === 'showcase' ? 'showcase' :
                    item.slot === 'pedestal' ? 'pedestal' :
                    item.slot === 'ceiling' ? 'ceiling' :
                    item.slot === 'coating' ? 'coating' :
                    item.slot === 'tablecloth' ? 'tablecloth' :
                    item.slot === 'cardSkin' ? 'cardSkin' : '';
                  const isEquippedSingle = !!singleKey && eq[singleKey] === item.id;
                  const onWallL = eq.wallArtL === item.id || eq.propL === item.id;
                  const onWallR = eq.wallArtR === item.id || eq.propR === item.id;

                  return (
                    <div key={item.id} data-decor-id={item.id} className={`flex flex-col rounded-2xl border-2 bg-white p-2.5 ${isEquippedSingle || onWallL || onWallR ? 'border-[#e8503a] ring-2 ring-amber-200' : 'border-[#3b2a1e]'}`}>
                      <PreviewThumb item={item} />
                      <div className="mt-2 flex items-start justify-between gap-1">
                        <span className="text-xs font-black leading-tight text-[#3b2a1e]">{item.name}</span>
                        {item.fame > 0 && <span className="shrink-0 rounded bg-pink-100 px-1.5 py-0.5 text-[9px] font-black text-pink-700">+{item.fame}人气</span>}
                      </div>
                      <p className="mt-1 flex-1 text-[10px] font-semibold leading-snug text-[#7d6650]">{item.desc}</p>

                      {!isOwned ? (
                        <button
                          disabled={!canAfford}
                          onClick={() => handleBuy(item)}
                          className={`mt-2.5 w-full rounded-xl py-1.5 text-xs font-black ${canAfford ? 'sticker-btn-coral' : 'sticker-btn'}`}
                        >
                          购买装扮 · {formatNum(item.cost)}金
                        </button>
                      ) : item.slot === 'wallArt' ? (
                        <div className="mt-2.5 flex flex-col gap-1">
                          <div className="flex gap-1.5">
                            <button onClick={() => { onChange(equipDecor(gameState, item.id, 'wallArtL')); sfx.click(); }} className={`flex-1 rounded-lg py-1 text-[11px] font-black ${onWallL && eq.wallArtL === item.id ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                              {eq.wallArtL === item.id ? '✓ 左墙中' : '挂左墙'}
                            </button>
                            <button onClick={() => { onChange(equipDecor(gameState, item.id, 'wallArtR')); sfx.click(); }} className={`flex-1 rounded-lg py-1 text-[11px] font-black ${onWallR && eq.wallArtR === item.id ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                              {eq.wallArtR === item.id ? '✓ 右墙中' : '挂右墙'}
                            </button>
                          </div>
                          {(eq.wallArtL === item.id || eq.wallArtR === item.id) && (
                            <button onClick={() => { onChange(unequipDecor(gameState, eq.wallArtL === item.id ? 'wallArtL' : 'wallArtR')); sfx.click(); }} className="text-[10px] font-bold text-rose-600">从墙上撤下</button>
                          )}
                        </div>
                      ) : item.slot === 'prop' ? (
                        <div className="mt-2.5 flex flex-col gap-1">
                          <div className="flex gap-1.5">
                            <button onClick={() => { onChange(equipDecor(gameState, item.id, 'propL')); sfx.click(); }} className={`flex-1 rounded-lg py-1 text-[11px] font-black ${eq.propL === item.id ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                              {eq.propL === item.id ? '✓ 左侧' : '放左侧'}
                            </button>
                            <button onClick={() => { onChange(equipDecor(gameState, item.id, 'propR')); sfx.click(); }} className={`flex-1 rounded-lg py-1 text-[11px] font-black ${eq.propR === item.id ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                              {eq.propR === item.id ? '✓ 右侧' : '放右侧'}
                            </button>
                          </div>
                          {(eq.propL === item.id || eq.propR === item.id) && (
                            <button onClick={() => { onChange(unequipDecor(gameState, eq.propL === item.id ? 'propL' : 'propR')); sfx.click(); }} className="text-[10px] font-bold text-rose-600">收起摆件</button>
                          )}
                        </div>
                      ) : (
                        <div className="mt-2.5 flex gap-1.5">
                          <button
                            onClick={() => { onChange(equipDecor(gameState, item.id)); sfx.click(); }}
                            className={`flex flex-1 items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-black ${isEquippedSingle ? 'sticker-btn-mint' : 'sticker-btn'}`}
                          >
                            {isEquippedSingle ? <><Check className="h-3 w-3" /> 穿戴中</> : '立即装扮'}
                          </button>
                          {(item.slot === 'ceiling' || item.slot === 'tablecloth') && isEquippedSingle && (
                            <button onClick={() => { onChange(unequipDecor(gameState, item.slot)); sfx.click(); }} className="sticker-btn rounded-xl px-2 py-1.5 text-[10px] font-black">卸下</button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 rounded-xl bg-[#f4ecdf] px-3 py-2 text-[11px] font-semibold text-[#6b5543]">
          规则说明：每 50 点人气永久提升 5% 展柜挂机收金（上限 +60%）。人气只来自你拥有哪些装修（换装不掉人气），与摆不摆出来无关；盲盒包装、公仔立绘和爆率保持原样。
        </p>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
