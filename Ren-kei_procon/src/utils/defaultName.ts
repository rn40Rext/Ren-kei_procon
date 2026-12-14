/**
 * ニックネームを決めていない人の、表示名の初期値を作る。
 * 以前は、メールアドレスの「@」より前の部分を使っていた。投稿・コメントに表示されるため、
 * 学籍番号などが、そのまま他人に見えてしまう。そこで、阿波踊り・徳島にちなんだ言葉と
 * 4桁の数字を組み合わせた名前にする(例: にぎやかちょうちん4827)。
 *
 * ユーザーIDから決まった名前を計算する。見た目はランダムだが、同じ人は、いつも同じ名前になる
 * (毎回ランダムに作ると、同じ人が、投稿のたびに別の名前になってしまう)。
 * 保存してあるかどうかにも左右されない(未保存のときも、同じ名前を出せる)。
 */

/** 形容の言葉。数・順番を変えると、既存のユーザーの名前が変わる。足すときは末尾に足す */
export const NAME_ADJECTIVES = [
  "にぎやか", "ゆかい", "げんき", "きらきら", "ゆらゆら",
  "ひらひら", "ほがらか", "わくわく", "のびのび", "はつらつ",
  "あざやか", "ゆったり", "とびきり", "うきうき", "ぴかぴか",
] as const;

/** 名詞(阿波踊り・徳島にちなんだ言葉)。足すときは末尾に足す */
export const NAME_NOUNS = [
  "ちょうちん", "あみがさ", "うちわ", "げた", "たいこ",
  "しゃみせん", "ふえ", "すだち", "うずしお", "あいぞめ",
  "おどりこ", "ひょっとこ", "ぞめき", "ゆかた", "はっぴ",
] as const;

/** 数字の桁数と、その範囲(4桁: 0000〜9999) */
const DIGITS = 4;
const DIGIT_RANGE = 10 ** DIGITS;

/** 文字列の32bitハッシュ(FNV-1a)。同じ入力からは、いつも同じ値になる */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** ユーザーIDから、表示名の初期値を作る(例: にぎやかちょうちん4827) */
export function defaultDisplayName(uid: string): string {
  const combos = NAME_ADJECTIVES.length * NAME_NOUNS.length * DIGIT_RANGE;
  const n = hash32(uid) % combos;
  const digits = n % DIGIT_RANGE;
  const rest = Math.floor(n / DIGIT_RANGE);
  const adjective = NAME_ADJECTIVES[rest % NAME_ADJECTIVES.length];
  const noun = NAME_NOUNS[Math.floor(rest / NAME_ADJECTIVES.length)];
  return `${adjective}${noun}${String(digits).padStart(DIGITS, "0")}`;
}
