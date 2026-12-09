/**
 * チュートリアルのステップ移動(純粋関数)。
 * 画面側は「今何番目か」だけを持ち、端で止める判断はここに任せる。
 */

/** 次のステップの番号。最後のステップでは動かない */
export function nextIndex(i: number, total: number): number {
  return Math.min(i + 1, Math.max(total - 1, 0));
}

/** 前のステップの番号。最初のステップでは動かない */
export function prevIndex(i: number): number {
  return Math.max(i - 1, 0);
}

/** 最後のステップか(1ステップだけなら最初のステップが最後) */
export function isLast(i: number, total: number): boolean {
  return i >= total - 1;
}
