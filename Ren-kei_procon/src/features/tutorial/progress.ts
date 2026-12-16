/**
 * チュートリアルの完了状態を端末に覚えておく(端末単位。Firestore には置かない)。
 * Web では AsyncStorage が localStorage を使う。読み書きに失敗してもチュートリアルは動かす。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseTutorialProgress, type TutorialProgress } from "./progressParse";

export { parseTutorialProgress, type TutorialProgress };

/** 保存キー。内容を大きく変えて全員にもう一度見せたいときは版(v1)を上げる */
const STORAGE_KEY = "renkei:tutorial.v1";

/** 保存されている完了状態を読む。読めないときは未完了・未非表示 */
export async function loadTutorialProgress(): Promise<TutorialProgress> {
  try {
    return parseTutorialProgress(await AsyncStorage.getItem(STORAGE_KEY));
  } catch {
    return parseTutorialProgress(null);
  }
}

/** 今の状態を読み、指定した項目だけ true にして保存する。失敗は無視する */
async function setFlag(key: keyof TutorialProgress): Promise<void> {
  try {
    const current = await loadTutorialProgress();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, [key]: true }));
  } catch {
    /* 保存できなくても、その場のチュートリアルは使える */
  }
}

/** チュートリアルを最後まで見たことを記録する */
export function markTutorialCompleted(): Promise<void> {
  return setFlag("completed");
}

/** ホームの「はじめての方へ」カードを閉じたことを記録する */
export function dismissTutorialCard(): Promise<void> {
  return setFlag("dismissed");
}
