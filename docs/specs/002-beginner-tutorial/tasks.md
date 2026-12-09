# 002-beginner-tutorial — tasks（実装計画）

> フェーズ [3]。[requirements.md](requirements.md)・[design.md](design.md) を実装する計画。
> **承認状態: 未承認**
>
> **エージェント向け:** superpowers:executing-plans（または subagent-driven-development）でタスク順に進める。各ステップは `- [ ]` で進捗を付ける。

**ゴール:** 踊ったことのない人が、お手本動画つきのステップ式チュートリアルを見て、そのまま AI 採点（`Scoring`）へ進めるようにする。

**構成:** 純粋関数（ステップ移動・保存値の解釈）を `src/features/tutorial/` に置いてユニットテストし、画面 `TutorialScreen` はそれを並べるだけにする。完了状態は AsyncStorage（Web では localStorage）に端末単位で保存する。動画は `steps.ts` に `require()` で登録し、未登録は「動画準備中」枠。

**技術:** Expo SDK 57 / React Native 0.86 / TypeScript / expo-video / AsyncStorage / `node --test`（tsx）

## 全体の制約

- **バックエンドを変更しない**（Firestore・Storage・Rules・Functions・インデックス）。AC-9
- 画面からは `useNavigation<NativeStackNavigationProp<RootStackParamList, '...'>>()` を使う。`any` 禁止
- 色は `src/theme` の値だけを使う（藍・茜・金）。見出しは明朝（`typography.headingSerif` / `titleSerif`）
- 保存キー: `renkei:tutorial.v1`（既存の `renkei:startDelaySec` と同じ書式）
- UI の文言は日本語。コメントも日本語
- コミット前に `npx tsc --noEmit` と `npm test`（`Ren-kei_procon/` で実行）

## 想定外の入力で気をつける点（Review Focus）

1. 保存値が壊れている・古い形式（`"true"`、JSON でない文字列、欠けたキー） → 未完了・未非表示として扱い、落ちない（T1 のテストで固定）
2. AsyncStorage が例外を投げる（Web のプライベートモード等） → 読み出しは既定値、保存失敗は無視してチュートリアルは動く（T1 の `load`/`save` は try/catch）
3. ステップが 1 つしか無い／0 個 → 1 つなら最初のステップがそのまま最後（前へ・次へは出さず完了扱い）。0 個は `TUTORIAL_STEPS` のテストで禁止（T1）
4. Web で `/tutorial` を直接開いた・再読み込みした → 1 ステップ目から表示（ステップ番号は URL に持たない）（T3）
5. 動画が `null` のステップ → 「動画準備中」の枠を出し、`RenkeiVideo` を作らない（T2）

---

### T1: ステップ定義・ステップ移動・保存（純粋ロジック）

**Files:**
- 新規: `Ren-kei_procon/src/features/tutorial/steps.ts`
- 新規: `Ren-kei_procon/src/features/tutorial/stepNav.ts`
- 新規: `Ren-kei_procon/src/features/tutorial/progress.ts`
- 新規: `Ren-kei_procon/src/features/tutorial/tutorial.test.ts`
- 新規: `Ren-kei_procon/assets/tutorial/README.md`（動画の置き方: mp4・H.264・720p 程度・1 本 5MB 以下（暫定）、`steps.ts` の `video` に `require('../../../assets/tutorial/<file>.mp4')` を書く）

**Interfaces（後のタスクが使う）:**
- `type TutorialStep = { id: string; title: string; points: string[]; video: number | null }`
- `const TUTORIAL_STEPS: TutorialStep[]`（design.md 4 章の暫定 5 ステップ。`video` はすべて `null`）
- `nextIndex(i: number, total: number): number` / `prevIndex(i: number): number` / `isLast(i: number, total: number): boolean`
- `type TutorialProgress = { completed: boolean; dismissed: boolean }`
- `parseTutorialProgress(raw: string | null): TutorialProgress`（純粋）
- `loadTutorialProgress(): Promise<TutorialProgress>` / `markTutorialCompleted(): Promise<void>` / `dismissTutorialCard(): Promise<void>`（AsyncStorage。`progress.ts` 内）

- [ ] **Step 1: 失敗するテストを書く**（`tutorial.test.ts`。`progress.ts` から AsyncStorage を使わない `parseTutorialProgress` だけを import する。AsyncStorage を import するとテストが node で動かないため、`parseTutorialProgress` は `progressParse.ts` に分けてもよい）

```ts
test('次へは末尾で止まり、前へは先頭で止まる', () => {
  assert.equal(nextIndex(0, 5), 1);
  assert.equal(nextIndex(4, 5), 4);
  assert.equal(prevIndex(0), 0);
  assert.equal(prevIndex(3), 2);
});
test('最後のステップか判定する(1ステップだけなら最初が最後)', () => {
  assert.equal(isLast(4, 5), true);
  assert.equal(isLast(3, 5), false);
  assert.equal(isLast(0, 1), true);
});
test('保存値を解釈する。壊れた値・空は未完了・未非表示', () => {
  assert.deepEqual(parseTutorialProgress(null), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress('true'), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress('{oops'), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress('{"completed":true}'), { completed: true, dismissed: false });
  assert.deepEqual(parseTutorialProgress('{"completed":1,"dismissed":true}'), { completed: false, dismissed: true });
});
test('ステップ定義は1つ以上あり、idが重複せず、ポイントが空でない', () => {
  assert.ok(TUTORIAL_STEPS.length >= 1);
  assert.equal(new Set(TUTORIAL_STEPS.map((s) => s.id)).size, TUTORIAL_STEPS.length);
  for (const s of TUTORIAL_STEPS) assert.ok(s.title && s.points.length > 0);
});
```

- [ ] **Step 2: 失敗を確認する** — `npm test` → `tutorial.test.ts` が import エラーで FAIL
- [ ] **Step 3: 実装する** — 上の Interfaces どおり。`parseTutorialProgress` は JSON として読み、各キーが真偽値の `true` のときだけ `true`。`markTutorialCompleted` / `dismissTutorialCard` は現在値を読んでから該当キーだけ `true` にして保存。読み書きの失敗は握りつぶす（`startDelaySetting.ts` と同じ）
- [ ] **Step 4: 通ることを確認する** — `npm test` → 全件 PASS（既存 68 件 + 新規 4 件）、`npx tsc --noEmit` → 出力なし
- [ ] **Step 5: コミット** — `feat(tutorial): ステップ定義・ステップ移動・完了状態の保存を追加`

### T2: チュートリアル画面と画面登録

**Files:**
- 変更: `Ren-kei_procon/src/components/RenkeiVideo.tsx`（`uri: string` → `source: VideoSource`。`expo-video` の `VideoSource` を使い、既存の呼び出しは `source={uri}` に書き換える。全呼び出し箇所を `grep -rn "<RenkeiVideo" src` で洗い出す）
- 新規: `Ren-kei_procon/src/screens/TutorialScreen.tsx`
- 変更: `Ren-kei_procon/src/navigation/AppNavigator.tsx`（`Tutorial: undefined` と `Stack.Screen`）
- 変更: `Ren-kei_procon/src/navigation/linking.ts`（`Tutorial: "tutorial"`）

**Interfaces:**
- 使う: T1 のすべて
- 作る: 画面名 `'Tutorial'`（パラメータなし）

画面の中身（design.md 4 章）:
- `ScreenHeader`（題名「はじめての阿波踊り」、注釈「お手本を見て、真似してみよう」、`onBack` あり）
- 「ステップ ◯ / 全 ◯」と、ステップごとの小さな点（現在位置が金）
- 動画枠: `video` があれば `RenkeiVideo`（`nativeControls`・`contentFit="contain"`・`loop`）。`null` なら藍の枠に金の `IconUchiwa` と「動画準備中」
- 題名（明朝）とポイントの箇条書き
- 下部に「‹ 前へ」（1 ステップ目は無効表示）と「次へ ›」
- 最後のステップでは「次へ」の代わりに茜色の大きなボタン「AI採点で踊ってみる」→ `navigation.navigate('Scoring')`。その下に「次にできること」: ①撮った演舞は解析結果の画面から交流広場へ投稿できる ②ホームの「師匠からのチャレンジ」でお手本に挑戦できる（「ホームへ」ボタン → `navigation.navigate('Home')`）
- 最後のステップを表示したときに `markTutorialCompleted()` を 1 回呼ぶ（`useEffect`、`isLast` が真になったとき）

- [ ] **Step 1: `RenkeiVideo` の引数を `source` に変え、全呼び出し箇所を直す** — `npx tsc --noEmit` → 出力なし
- [ ] **Step 2: `TutorialScreen` を作り、`AppNavigator`・`linking` に登録する** — `npx tsc --noEmit` → 出力なし
- [ ] **Step 3: Web で確認する** — `npx expo start --web` で `http://localhost:8081/tutorial` を開き、前へ／次へ・「動画準備中」・最後のボタン 2 つが動くこと
- [ ] **Step 4: コミット** — `feat(tutorial): チュートリアル画面を追加`

### T3: 入口（ホームのカード・メニュー・自主稽古）と記録

**Files:**
- 変更: `Ren-kei_procon/src/screens/HomeScreen.tsx`（「演舞を投稿する」バーの直下、スクロールの先頭に「はじめての方へ」カード。`loadTutorialProgress()` を画面表示時（`useFocusEffect`）に読み、`!completed && !dismissed` のときだけ表示。カード: 金の枠・`IconUchiwa`・見出し「はじめての方へ」・本文「阿波踊りの基本を、お手本動画で5ステップで覚えよう」・ボタン「チュートリアルを見る」→ `Tutorial`、右上の × → `dismissTutorialCard()` してカードを消す）
- 変更: `Ren-kei_procon/src/components/AppMenu.tsx`（`NavKey` に `'Tutorial'`、`LINKS` の末尾に `{ key: 'Tutorial', label: 'はじめての阿波踊り', note: 'お手本動画で基本を覚える', Icon: IconUchiwa }`）
- 変更: `Ren-kei_procon/src/screens/ScoringScreen.tsx`（ヘッダー直下に「はじめての方は　踊り方をお手本で見る ›」の帯 → `Tutorial`。`RequestScreen` の「連を探す」帯と同じ見た目）
- 変更: `docs/design/screens.md`（「仕様書 8 章に対応する画面」の表の下に「仕様書に無い画面」として `TutorialScreen` を追記。spec 002 へリンク）
- 変更: `docs/specs/README.md`（一覧に 002 を追加）
- 変更: `docs/status/ui-changes-for-manual.md`（HomeScreen・AppMenu・ScoringScreen・新規 TutorialScreen の行）

- [ ] **Step 1: 3 か所の入口を実装する** — `npx tsc --noEmit` → 出力なし、`npm test` → 全件 PASS
- [ ] **Step 2: Web で確認する（AC-1・2・5〜8）** — 初回はカードが出る → カードから開ける → 最後まで進めてホームに戻るとカードが消える → 再読み込みしても消えたまま。開発者ツールで `localStorage.removeItem('renkei:tutorial.v1')` するとカードが戻る。× でもカードが消える。メニュー・自主稽古からも開ける。`/tutorial` で再読み込みしても 1 ステップ目が出る
- [ ] **Step 3: バックエンド無変更の確認（AC-9）** — `git diff main --stat -- . ':!Ren-kei_procon' ':!docs'` → 出力なし
- [ ] **Step 4: 文書を更新してコミット** — リンク確認（`.claude/rules/docs.md` のスクリプト）→ `OK`。`feat(tutorial): ホーム・メニュー・自主稽古からチュートリアルへの入口を追加`

## 受け入れ基準とタスクの対応

| 受け入れ基準 | カバーするタスク |
| --- | --- |
| AC-1 カードの表示 | T3 |
| AC-2 3 か所の入口 | T3（画面は T2） |
| AC-3 ステップ表示と前へ／次へ | T1（テスト）, T2 |
| AC-4 動画未設定でも落ちない | T2 |
| AC-5 最後のステップで完了保存・ボタン表示 | T1（保存）, T2 |
| AC-6 「AI採点で踊ってみる」→ Scoring | T2 |
| AC-7 完了・× の後はカード非表示 | T1, T3 |
| AC-8 Web の URL・戻る | T2（linking）, T3（確認） |
| AC-9 バックエンド無変更 | T3 |
| AC-10 typecheck・test | 各タスク |
