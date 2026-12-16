/**
 * チュートリアルの完了状態(端末に保存した文字列)を解釈する純粋関数。
 * AsyncStorage を import しないので、node のユニットテストから直接呼べる。
 */

/** 見終わったか(completed)、ホームのカードを × で閉じたか(dismissed) */
export type TutorialProgress = { completed: boolean; dismissed: boolean };

/** 保存値を読む。無い・壊れている・古い形式のときは、どちらも false として扱う */
export function parseTutorialProgress(raw: string | null): TutorialProgress {
  const empty: TutorialProgress = { completed: false, dismissed: false };
  if (raw === null) return empty;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return empty;
    const o = v as Record<string, unknown>;
    return { completed: o.completed === true, dismissed: o.dismissed === true };
  } catch {
    return empty;
  }
}
