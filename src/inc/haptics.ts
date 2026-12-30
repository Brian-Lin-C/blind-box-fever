import type { IncState } from './types';

/**
 * 触发手机轻震动反馈（仅在设置开启触感且浏览器支持 Vibration API 时执行）。
 * 仅在玩家手动操作（手动拆袋/手动碰对/手动拍铃/手动购买）中调用，挂机自动机不触发。
 * iOS Safari、桌面 Chrome 等不支持震动 API 的环境安全静默跳过。
 */
export function haptic(s: Pick<IncState, 'settings'>, pattern: number | number[]): void {
  try {
    if (s.settings.hapticsOn === false) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    navigator.vibrate(pattern);
  } catch {
    // 忽略浏览器策略拒绝等异常，不影响游戏逻辑
  }
}
