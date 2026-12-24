import React from 'react';

const STAR = (color: string) => (
  <svg width="100%" height="100%" viewBox="0 0 40 40">
    <path d="M20 1 Q22.5 17.5 39 20 Q22.5 22.5 20 39 Q17.5 17.5 20 1 Z" fill={color} />
  </svg>
);

const SP_STARS = [
  { left: '16%', delay: '0s', size: 11 },
  { left: '38%', delay: '1.7s', size: 9 },
  { left: '62%', delay: '0.8s', size: 11 },
  { left: '82%', delay: '2.4s', size: 10 },
];

const SE_STARS = [
  { left: '6%', delay: '0s', size: 16 },
  { left: '15%', delay: '1.4s', size: 12 },
  { left: '25%', delay: '2.2s', size: 14 },
  { left: '34%', delay: '0.7s', size: 13 },
  { left: '46%', delay: '2.9s', size: 17 },
  { left: '57%', delay: '1.1s', size: 12 },
  { left: '67%', delay: '0.4s', size: 15 },
  { left: '77%', delay: '2.0s', size: 14 },
  { left: '88%', delay: '1.3s', size: 16 },
  { left: '94%', delay: '2.7s', size: 11 },
];

/** 隐藏款光效：严格区分大隐藏(SE) > 小隐藏(SP) */
export const HiddenAura: React.FC<{ variant?: 'se' | 'sp'; className?: string }> = ({ variant = 'se', className = '' }) => {
  const isSE = variant === 'se';
  const main = isSE ? '#fde047' : '#f9a8d4';
  const sub = isSE ? '#f59e0b' : '#c084fc';
  const glowBg = isSE
    ? 'radial-gradient(ellipse at center, rgba(253,224,71,0.48) 0%, rgba(251,191,36,0.2) 45%, rgba(251,191,36,0) 72%)'
    : 'radial-gradient(ellipse at center, rgba(244,114,182,0.3) 0%, rgba(192,132,252,0.12) 46%, rgba(192,132,252,0) 70%)';
  const stars = isSE ? SE_STARS : SP_STARS;

  return (
    <div
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        maskImage: 'radial-gradient(ellipse at center, black 42%, rgba(0,0,0,0.55) 62%, transparent 78%)',
        WebkitMaskImage: 'radial-gradient(ellipse at center, black 42%, rgba(0,0,0,0.55) 62%, transparent 78%)',
      }}
    >
      <div className="absolute left-1/2 bottom-[10%] h-10 w-3/5 -translate-x-1/2 rounded-[50%] blur-md" style={{ background: `radial-gradient(ellipse at center, ${main}70 0%, ${sub}26 55%, transparent 80%)` }} />
      <div className="se-halo-breathe absolute left-1/2 top-[46%] h-4/5 w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-[50%]" style={{ background: glowBg }} />

      {/* 外层刻度星环 */}
      <div className="absolute left-1/2 top-[45%] h-[78%] w-[78%] -translate-x-1/2 -translate-y-1/2 opacity-85">
        <svg viewBox="0 0 200 200" className="se-spin-slow h-full w-full">
          <circle cx="100" cy="100" r="90" fill="none" stroke={main} strokeWidth={isSE ? 3 : 2} strokeDasharray="4 5" />
          <circle cx="100" cy="100" r="82" fill="none" stroke={sub} strokeWidth="1.5" strokeDasharray="1 6" />
        </svg>
      </div>

      {/* 大隐藏专属：第二层粗金镶星法阵环 + 十二芒外辐条（小隐藏没有，保证层级差） */}
      {isSE && (
        <div className="absolute left-1/2 top-[45%] h-[92%] w-[92%] -translate-x-1/2 -translate-y-1/2 opacity-80">
          <svg viewBox="0 0 200 200" className="se-spin-rev h-full w-full">
            <circle cx="100" cy="100" r="94" fill="none" stroke="#fde047" strokeWidth="2" strokeDasharray="18 6 3 6" />
            {Array.from({ length: 12 }).map((_, i) => {
              const a = (i * 30 * Math.PI) / 180;
              return (
                <line
                  key={i}
                  x1={100 + Math.cos(a) * 80}
                  y1={100 + Math.sin(a) * 80}
                  x2={100 + Math.cos(a) * 88}
                  y2={100 + Math.sin(a) * 88}
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
      )}

      <div className="absolute left-1/2 top-[45%] h-[58%] w-[58%] -translate-x-1/2 -translate-y-1/2 opacity-75">
        <svg viewBox="0 0 200 200" className="se-spin-rev h-full w-full">
          <circle cx="100" cy="100" r="90" fill="none" stroke={main} strokeWidth="3" strokeDasharray="14 10 3 10" />
        </svg>
      </div>

      {/* 星芒雨 */}
      {stars.map((p, i) => (
        <div key={i} className="star-rain absolute top-0" style={{ left: p.left, width: p.size, height: p.size, animationDelay: p.delay, animationDuration: `${3.1 + (i % 3) * 0.6}s` }}>
          {STAR(main)}
        </div>
      ))}
    </div>
  );
};
