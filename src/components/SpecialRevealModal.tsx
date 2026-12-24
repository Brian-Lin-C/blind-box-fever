import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Sparkles, Crown, Skull, Flame, ZoomIn, Check, Ticket } from 'lucide-react';
import { SERIES_MAP, RARITY_INFO, BOOTLEG_MAP, toyImgUrl, bootlegImgUrl, formatNum, QUALITY_INFO } from '../game/data';
import type { DrawResult } from '../game/types';
import { emitFx } from './ParticleLayer';
import { HiddenAura } from './HiddenAura';
import { sfx } from '../game/sfx';

export interface SpecialRevealData {
  result: DrawResult;
  isOmen?: boolean;
  pityBefore?: number;
  seriesChannelName?: string;
}

const STAR_SVG = (
  <svg width="26" height="26" viewBox="0 0 40 40">
    <path d="M20 1 Q22.5 17.5 39 20 Q22.5 22.5 20 39 Q17.5 22.5 1 20 Q17.5 17.5 20 1 Z" fill="#fde047" stroke="#b45309" strokeWidth="1.5" />
  </svg>
);

export const SpecialRevealModal: React.FC<{
  data: SpecialRevealData;
  suspended?: boolean;
  onClose: () => void;
  onInspect: (toyId: string) => void;
  onPutBootOnShelf?: (bootId: string) => void;
  onNotify: (msg: string) => void;
}> = ({ data, suspended = false, onClose, onInspect, onPutBootOnShelf, onNotify }) => {
  const r = data.result;
  const isSE = r.toy?.rarity === 'SE';
  const isSP = !!r.isSmallHidden || (!isSE && !r.isFake && r.toy?.rarity === 'SP');
  const isSR5 = !isSE && !isSP && !r.isFake && r.toy?.rarity === 'SR' && r.qualityIndex === 4; // 5星极品品相典藏：与SE同级最高规格
  const isTop = isSE || isSR5 || isSP;
  const isViral = !!r.isViralFake;
  const openedAtRef = useRef(Date.now());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    // 打开瞬间的视听强反馈
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    if (isTop) {
      sfx.seFanfare();
      emitFx({ type: 'confetti', count: isSP ? 80 : 200 });
      emitFx({ type: 'starBurst', x: cx, y: cy, color: '#fde047', count: isSP ? 28 : 70 });
    } else if (isViral) {
      sfx.seFanfare();
      emitFx({ type: 'confetti', count: 90 });
      emitFx({ type: 'coins', x: cx, y: cy, count: 30 });
    } else {
      sfx.pop();
      emitFx({ type: 'burst', x: cx, y: cy, color: '#84cc16', count: 36 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;

  // 阻断式：弹窗未关闭前吞掉所有空格；打开后前 380ms 忽略按键防止连点误关；e.repeat 永不关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Escape' && e.code !== 'Enter') return;
      if (suspendedRef.current) return; // 上层大图鉴赏打开时让上层自己处理 Esc/按键
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (Date.now() - openedAtRef.current < 380) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const seTitle = isSP ? '小隐藏降临·星梦成真！' : isSR5 ? '极品典藏 · 天选双满！' : data.isOmen
    ? '金光兑现！大隐藏！'
    : (data.pityBefore ?? 0) >= 55
      ? '绝地翻盘·欧皇附体！'
      : '欧皇附体！！';

  const fakeTitle = isViral ? '黑红也是红·邪神爆款！' : '踩雷了！买到假货！';
  const fakeSub = isViral
    ? `全网疯抢这款奇葩丑东西，奸商看了都流泪！`
    : `奸商含泪血赚，${data.seriesChannelName ?? '路边尾货'}的一课！`;

  const bgStyle = isSE
    ? 'bg-[radial-gradient(circle_at_50%_40%,#7c4a03_0%,#3b2306_45%,#170f06_85%)]'
    : isSR5
      ? 'bg-[radial-gradient(circle_at_50%_40%,#5b2490_0%,#341054_48%,#170726_88%)]'
      : isSP
        ? 'bg-[radial-gradient(circle_at_50%_40%,#9d174d_0%,#500724_50%,#1f0513_90%)]'
        : isViral
          ? 'bg-[radial-gradient(circle_at_50%_40%,#3f6212_0%,#1a2e05_50%,#0c1204_88%)]'
        : 'bg-[radial-gradient(circle_at_50%_40%,#3b2d4a_0%,#241b30_50%,#110d17_88%)]';

  const seColor = isTop || isViral ? '#ffd84d' : '#bef264';

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-0 z-[118] flex flex-col items-center justify-between overflow-hidden px-4 py-5 ${bgStyle}`}
      onClick={(e) => {
        // 点击空白背景也可在保护期后关闭（避免误触主界面按钮）
        if (e.target === e.currentTarget && Date.now() - openedAtRef.current > 380) onClose();
      }}
    >
      {/* 背景旋转放射光 */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[600px] w-[1120px] -translate-x-1/2 -translate-y-1/2 opacity-75">
        <div className={`h-full w-full rounded-[50%] ${isTop || isViral ? 'se-rays-disc' : 'se-rays-toxic'} ${isTop || isViral ? 'se-spin-slow' : 'se-spin-rev'}`} />
      </div>
      <div className={`pointer-events-none absolute left-1/2 top-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${isSE ? 'bg-amber-400/25' : isViral ? 'bg-lime-400/20' : 'bg-fuchsia-500/15'} se-halo-breathe`} />

      {/* 顶部标签 */}
      <div className="relative z-10 flex w-full max-w-5xl items-center justify-between">
        <span className={`rounded-xl border-2 px-3 py-1 text-xs font-black ${isTop ? 'border-amber-300 bg-amber-400/20 text-amber-200' : 'border-lime-400 bg-lime-400/15 text-lime-200'}`}>
          {isSE ? '✨ 特殊发现 · 大隐藏款降临' : isSP ? '🌸 特殊发现 · 小隐藏 SP 降临' : isSR5 ? '🌟 顶级品相 · 极品典藏款' : isViral ? '🔥 特殊发现 · 奇葩爆款诞生' : '⚠️ 特殊发现 · 奸商盗版踩雷'}
        </span>
        <span className="text-xs font-bold text-white/60">关闭前暂停连拆 · 点击「继续」或按空格</span>
      </div>

      {/* 中央主舞台 */}
      <div className="relative z-20 flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.5, y: -20, rotate: isSE ? -4 : -8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, y: 0, rotate: isSE || isViral ? 0 : [-4, 4, -3, 3, 0] }}
          transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.06 }}
          className={`inline-flex items-center gap-2.5 rounded-3xl border-4 px-8 py-2.5 text-3xl font-black tracking-wider shadow-[0_10px_35px_rgba(0,0,0,0.45)] sm:text-4xl ${
            isTop || isViral ? (isSP ? 'border-[#831843] bg-gradient-to-r from-pink-200 via-rose-200 to-purple-200 text-[#831843]' : isSR5 ? 'border-[#2e1065] bg-gradient-to-r from-amber-200 via-yellow-300 to-purple-200 text-[#3b0764]' : 'border-[#3b2a1e] bg-[#ffd84d] text-[#3b2a1e]') : 'border-[#111] bg-[#bef264] text-[#111]'
          }`}
          style={{ boxShadow: `0 0 45px ${seColor}55, 6px 6px 0 #000` }}
        >
          {isSE ? <Crown className="h-8 w-8 text-[#b45309]" /> : isSP ? <Sparkles className="h-8 w-8 text-pink-600" /> : isSR5 ? <Sparkles className="h-8 w-8 text-purple-700" /> : isViral ? <Flame className="h-8 w-8 text-orange-600" /> : <Skull className="h-8 w-8" />}
          {isTop ? seTitle : fakeTitle}
        </motion.div>

        {/* 公仔展示台（带旋转光环、轨道星芒、全息流光） */}
        <div className="relative mt-2 flex h-[290px] w-[320px] items-center justify-center sm:h-[340px] sm:w-[400px]">
          <div className={`pointer-events-none absolute inset-0 z-0 ${isSP ? 'scale-[1.15]' : 'scale-[1.9]'}`}><HiddenAura variant={isSP ? 'sp' : 'se'} /></div>

          {/* 公仔立绘（原生 1024px 超清素材） */}
          <motion.div
            initial={{ scale: 0.3, opacity: 0, y: 30 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 230, damping: 15, delay: 0.16 }}
            className={`relative z-10 flex h-full w-full items-center justify-center ${isTop ? 'se-float-bob' : ''} ${isSP ? 'scale-90' : ''}`}
          >
            <img
              src={r.toy ? toyImgUrl(r.toy.id) : bootlegImgUrl(r.bootlegId ?? 'boot_1')}
              alt="special"
              draggable={false}
              className="h-full w-full object-contain"
              style={{
                filter: isTop
                  ? 'saturate(1.15) drop-shadow(0 0 28px rgba(253,224,71,0.75)) drop-shadow(0 24px 20px rgba(0,0,0,0.6))'
                  : isViral
                    ? 'drop-shadow(0 0 22px rgba(132,204,22,0.65)) drop-shadow(0 20px 18px rgba(0,0,0,0.55))'
                    : 'saturate(0.85) drop-shadow(0 20px 18px rgba(0,0,0,0.6))',
                animation: !isSE && !isViral ? 'floatBob 4s ease-in-out infinite' : undefined,
              }}
            />
            
          </motion.div>
        </div>

        {/* 标题与收益 */}
        <div className="mt-1 rounded-full bg-black/40 px-3 py-0.5 text-xs font-black tracking-widest text-amber-100">
          {isSE && r.toy ? `${SERIES_MAP[r.seriesId].name} · 大隐藏 SECRET` : isSP && r.toy ? `${SERIES_MAP[r.seriesId].name} · 小隐藏 SP` : isSR5 ? `${SERIES_MAP[r.seriesId].name} · 典藏 SR × 5星极品` : BOOTLEG_MAP[r.bootlegId ?? 'boot_1']?.title}
        </div>
        <h2 className="mt-1 text-2xl font-black text-[#fffcf3] sm:text-3xl" style={{ textShadow: '0 4px 18px rgba(0,0,0,0.6)' }}>
          {isSE && r.toy ? r.toy.name : BOOTLEG_MAP[r.bootlegId ?? 'boot_1']?.name}
        </h2>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          <div className={`rounded-2xl border-2 px-4 py-2 text-sm font-black shadow-lg ${r.cashDelta >= 0 ? 'border-[#3b2a1e] bg-emerald-300 text-emerald-950' : 'border-black bg-[#fb7185] text-[#3b0a0a]'}`}>
            {r.cashDelta >= 0 ? `现金入账 +${formatNum(r.cashDelta)} 金` : `倒贴智商税 -${formatNum(Math.abs(r.cashDelta))} 金`}
          </div>
          {isSE && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-500/20 px-4 py-2 text-sm font-black text-amber-100">
              最高极品品级 · 大隐藏免疫瑕疵
            </div>
          )}
          {isSP && (
            <div className="rounded-2xl border-2 border-pink-300 bg-pink-500/25 px-4 py-2 text-sm font-black text-pink-100">小隐藏精品/极品品级 · 大隐藏垫刀不清零</div>
          )}
          {isSR5 && (
            <div className="rounded-2xl border-2 border-purple-300 bg-purple-500/25 px-4 py-2 text-sm font-black text-purple-100">
              极品品相 + SR典藏 · 双满神抽！
            </div>
          )}
          {!isSE && isViral && (
            <div className="rounded-2xl border-2 border-lime-300 bg-lime-400/20 px-4 py-2 text-xs font-black text-lime-100">4倍暴利回收！</div>
          )}
          <div className="rounded-2xl border-2 border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white/90">
            {r.isFake ? `通用碎片 +${r.shardGain}` : r.shardGain > 0 ? `专属碎片 +${r.shardGain}` : '满星重复自动折算现金已入账'}
          </div>
        </div>
        {isTop && (
          <p className="mt-2.5 text-xs font-bold text-amber-100/85">
            {isSP ? `小隐藏概率独立抽取，这只美物已经把图鉴往全齐推进了一大步！` : isSR5 ? `随机品相精准爆出极品品级，还恰好是典藏款，这运气没谁了！` : (data.pityBefore ?? 0) > 0 ? `连垫 ${data.pityBefore} 盒后一发入魂，把之前垫的全赚回来了！` : `一发入魂！刚开就直接爆出大隐藏！`}
          </p>
        )}
        {!isSE && !isViral && (
          <p className="mt-2.5 text-xs font-bold text-lime-100/80">别灰心：假货也算「黑历史图鉴」，还能摆进「猎奇展示角」收围观费（+5金/秒）！</p>
        )}
      </div>

      {(r.ticketUsed || r.spAwardedTicket) && (
        <div className="relative z-10 flex items-center gap-2 rounded-2xl border-2 border-amber-200 bg-[#ffd84d] px-5 py-2 text-sm font-black text-[#7c2d12] shadow-xl animate-bounce">
          <Ticket className="h-5 w-5" />
          {r.spAwardedTicket ? `小隐藏已集齐！自动获赠【${SERIES_MAP[r.seriesId].name}大隐藏必中券】×1（已存卡包，下盒自动用）` : '大隐藏必中券已生效！已自动净化瑕疵与掉包，直出正品大隐藏'}
        </div>
      )}

      {/* 底部固定操作区 */}
      <div className="relative z-10 flex flex-col items-center gap-2.5 pb-1">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onInspect(r.toy ? r.toy.id : r.bootlegId ?? 'boot_1')}
            className="sticker-btn flex items-center gap-1.5 rounded-xl px-4 py-3 text-xs font-black"
          >
            <ZoomIn className="h-4 w-4" /> 超清鉴赏
          </button>
          {!isTop && onPutBootOnShelf && (
            <button
              onClick={() => {
                onPutBootOnShelf(r.bootlegId ?? 'boot_1');
                onNotify('已放进「猎奇展示角」围观位！');
              }}
              className="sticker-btn-mint rounded-xl px-4 py-3 text-xs font-black"
            >
              摆上猎奇角赚围观费
            </button>
          )}
          <button
            onClick={onClose}
            className={`flex items-center gap-2 rounded-2xl border-2 px-9 py-3.5 text-lg font-black shadow-[0_6px_0_#000] active:translate-y-1 active:shadow-none ${isTop || isViral ? 'border-[#3b2a1e] bg-[#ffd84d] text-[#3b2a1e]' : 'border-black bg-[#bef264] text-[#111]'}`}
          >
            <Check className="h-5 w-5" /> {isTop ? '收下欧气 · 继续拆盒' : isViral ? '收下横财 · 继续拆盒' : '认栽重来 · 继续拆盒'}
          </button>
        </div>
        <span className="hidden text-xs text-white/50"><Sparkles className="inline h-3 w-3" /> {RARITY_INFO.SE.label} {QUALITY_INFO.Q5.label}</span>
      </div>
    </motion.div>,
    document.body,
  );
};
