# 002-beginner-tutorial — design

> フェーズ [2]。[requirements.md](requirements.md) とあわせて承認を得る。
> **承認状態: 未承認**

## 1. 方式の選択

| 案 | 概要 | 利点 | 懸念 |
| --- | --- | --- | --- |
| A | 専用のチュートリアル画面を新設し、ホームのカード・メニュー・`Scoring` から開く | 「踊りを知る → 採点 → 投稿・チャレンジ」の流れをそのまま画面にできる。既存画面への影響が小さい | 画面が 1 つ増える |
| B | `Camera` 画面の採点前にお手本動画を挟む | 画面が増えない | `CameraScreen` がさらに肥大化する。「まず踊りを知る」入口にならない |
| C | ホーム上の吹き出し型ガイド（コーチマーク） | 操作の場所が分かる | 踊り方を教えられず、目的に合わない |

**採用: 案 A**（2026-12-08、ユーザー決定）。

## 2. 参照する横断設計

| 領域 | 参照先 | この spec での差分 |
| --- | --- | --- |
| 画面とナビゲーション | [../../design/screens.md](../../design/screens.md) | 画面 ID なしの新規画面 `Tutorial` を追記 |
| データモデル | [../../design/data-model.md](../../design/data-model.md) | 差分なし（端末の AsyncStorage のみ使う） |
| 配色・書体 | `Ren-kei_procon/src/theme/` | 差分なし。既存の藍・朱・金と明朝見出しを使い、阿波踊りらしさを保つ |

## 3. 変更するファイル

| 種別 | パス | 内容 |
| --- | --- | --- |
| 新規 | `Ren-kei_procon/src/features/tutorial/steps.ts` | ステップ定義（題名・ポイント・動画）。**動画差し替えはこのファイルだけ** |
| 新規 | `Ren-kei_procon/src/features/tutorial/progress.ts` | 完了／非表示の保存・読み出し（AsyncStorage） |
| 新規 | `Ren-kei_procon/src/features/tutorial/stepNav.ts` | ステップ移動の純粋関数（前へ・次へ・最後か） |
| 新規 | `Ren-kei_procon/src/features/tutorial/*.test.ts` | 上 2 つのユニットテスト |
| 新規 | `Ren-kei_procon/src/screens/TutorialScreen.tsx` | チュートリアル画面 |
| 新規 | `Ren-kei_procon/assets/tutorial/` | お手本動画の置き場（当面は空。`README.md` で置き方を説明） |
| 変更 | `Ren-kei_procon/src/navigation/AppNavigator.tsx` | `RootStackParamList` に `Tutorial: undefined`、`Stack.Screen` 登録 |
| 変更 | `Ren-kei_procon/src/navigation/linking.ts` | `Tutorial: "tutorial"` |
| 変更 | `Ren-kei_procon/src/screens/HomeScreen.tsx` | 「はじめての方へ」カード（未完了かつ未非表示のとき） |
| 変更 | `Ren-kei_procon/src/components/AppMenu.tsx` | メニューに「はじめての阿波踊り」を追加 |
| 変更 | `Ren-kei_procon/src/screens/ScoringScreen.tsx` | 「踊り方をお手本で見る」導線を追加 |
| 変更 | `Ren-kei_procon/src/components/RenkeiVideo.tsx` | `uri: string` を `expo-video` の `VideoSource` も受けるよう広げる（同梱動画 `require()` を渡すため）。既存の呼び出しはそのまま動く |
| 変更 | `docs/design/screens.md`・`docs/specs/README.md`・`docs/status/ui-changes-for-manual.md` | 新規画面と UI 変更の記録 |

## 4. 型・インターフェース

```ts
// features/tutorial/steps.ts
export type TutorialStep = {
  id: string;
  title: string;        // 例: 「構え」
  points: string[];     // 箇条書きのポイント
  video: number | null; // require('../../../assets/tutorial/01-kamae.mp4')。未設定は null →「動画準備中」
};
export const TUTORIAL_STEPS: TutorialStep[];

// features/tutorial/progress.ts（端末単位。キーは版付きで、内容を大きく変えたら版を上げて再表示できる）
export type TutorialProgress = { completed: boolean; dismissed: boolean };
export function loadTutorialProgress(): Promise<TutorialProgress>;
export function markTutorialCompleted(): Promise<void>;
export function dismissTutorialCard(): Promise<void>;

// features/tutorial/stepNav.ts
export function nextIndex(i: number, total: number): number; // 末尾で止まる
export function prevIndex(i: number): number;                // 先頭で止まる
export function isLast(i: number, total: number): boolean;
```

**暫定のステップ案（T-1。文章は動画に合わせて差し替える前提）**

1. 阿波踊りってどんな踊り？ — 二拍子のリズム、「踊る阿呆に見る阿呆」
2. 構え — 腰を落とす、手を上げる（既存の構えシルエットと同じ考え方）
3. 手の動き — 手を上げたまま、拍に合わせて返す
4. 足運び — 右手・右足を同時に出す、二拍子で前へ
5. 通して踊ってみよう — 最後のステップ。「AI採点で踊ってみる」ボタンと「次にできること」

**最後のステップの「次にできること」**: ①撮った演舞は解析結果の画面から交流広場へ投稿できる ②ホームの「師匠からのチャレンジ」でお手本に挑戦できる（ホームへのボタン付き）。

## 5. データ変更

**なし。** Firestore・Storage・Security Rules・Cloud Functions・インデックスは変更しない。端末の AsyncStorage（Web では localStorage）にのみ `renkei.tutorial.v1` を保存する。

## 6. テスト方針

| 対象 | 方法 |
| --- | --- |
| `stepNav.ts`（AC-3） | ユニットテスト（`node --test`） |
| `progress.ts`（AC-5, AC-7） | ユニットテスト。AsyncStorage はテスト内で差し替える |
| 画面・導線（AC-1〜AC-8） | Expo Web で実機確認（PC ブラウザ。可能ならスマホも） |
| AC-9 / AC-10 | `git diff main --stat`、`npx tsc --noEmit`、`npm test` |

## 7. リスク

| リスク | 影響 | 対処 |
| --- | --- | --- |
| 同梱動画でアプリ／Web バンドルが重くなる | 初回表示が遅い | 1 本 5MB 以下・H.264 の mp4・720p 程度に圧縮する（暫定の目安）。`assets/tutorial/README.md` に書く |
| Web で `require()` した mp4 の扱い | 再生できない | 実装時に Expo SDK 57 の `expo-video` / アセットの扱いを公式ドキュメントで確認し、動画 1 本で実機確認する |
| 端末を変えるとカードが再表示される | 軽微 | × で消せる。仕様として許容（requirements 8 章） |
| 仕様書に無い画面の追加 | 文書との不一致 | `screens.md` の「画面 ID なし」欄に記録。v0.4 で採番するか要判断 |

## 8. 既知の不具合への対処

触る範囲に該当なし。

## 9. この spec で決めた事項

| ID | 決定内容 | 理由 | 記録先 |
| --- | --- | --- | --- |
| — | チュートリアルは専用画面（案 A）、完了は端末単位で保存、バックエンド変更なし | ユーザー決定（2026-12-08） | この文書と `docs/design/screens.md` |

## 10. 実装者の判断に任せること（私の判断として提案済み）

- カードの見た目・文言、画面の細かなレイアウト（既存の `ScreenHeader`・`motifs` を使い、阿波踊りらしさを保つ）
- 完了とみなす時点は「最後のステップに到達したとき」
