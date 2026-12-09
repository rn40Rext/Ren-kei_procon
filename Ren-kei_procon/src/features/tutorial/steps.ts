/**
 * チュートリアルのステップ定義。**お手本動画の差し替えはこのファイルだけで行う。**
 * 動画は assets/tutorial/ に置き、video に require('../../../assets/tutorial/<ファイル名>.mp4') を書く。
 * video が null のステップは「動画準備中」の枠を出す。
 * 題名・ポイントの文章は暫定(spec 002 の T-1。動画に合わせて差し替える)。
 */

export type TutorialStep = {
  id: string;
  /** ステップの題名(例: 構え) */
  title: string;
  /** 箇条書きのポイント */
  points: string[];
  /** 同梱のお手本動画(require の戻り値)。未設定は null */
  video: number | null;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "about",
    title: "阿波踊りってどんな踊り？",
    points: [
      "「ヤットサー」の掛け声と、二拍子のお囃子に合わせて踊ります",
      "「踊る阿呆に見る阿呆、同じ阿呆なら踊らにゃ損々」。上手さより楽しむことが大切です",
      "まずは基本の構え・手・足を一つずつ覚えましょう",
    ],
    video: null,
  },
  {
    id: "kamae",
    title: "構え",
    points: ["膝を軽く曲げて、腰を落とします", "両手を肩より上に上げます", "背すじは伸ばし、目線は前へ"],
    video: null,
  },
  {
    id: "hands",
    title: "手の動き",
    points: ["手は上げたまま、手首をやわらかく返します", "お囃子の拍に合わせて、左右交互に動かします", "肘が下がらないように意識しましょう"],
    video: null,
  },
  {
    id: "feet",
    title: "足運び",
    points: ["右手と右足、左手と左足を同時に出します", "二拍子で一歩ずつ、すり足ぎみに前へ進みます", "腰の高さを変えずに進むのがコツです"],
    video: null,
  },
  {
    id: "together",
    title: "通して踊ってみよう",
    points: ["構え・手・足を合わせて、お手本と一緒に踊ってみましょう", "うまくできなくても大丈夫。まずは AI 採点で一度踊ってみましょう"],
    video: null,
  },
];
