# チュートリアルのお手本動画

ここに、チュートリアル(`TutorialScreen`)で流すお手本動画を置きます。

## 置き方

1. 動画をこのフォルダに置く(例: `02-kamae.mp4`)
2. `src/features/tutorial/steps.ts` の該当ステップの `video` を
   `require('../../../assets/tutorial/02-kamae.mp4')` に書き換える
3. `video: null` のままのステップは「動画準備中」の枠が出る

## 動画の目安(暫定)

- 形式: mp4(H.264)
- 大きさ: 720p 程度、**1 本 5MB 以下**(アプリに同梱するため、重いと初回表示が遅くなる)
- 長さ: 1 ステップ 10〜30 秒程度
- 縦撮り・横撮りどちらでもよい(全体が見えるように表示する)

詳細は [docs/specs/002-beginner-tutorial/design.md](../../../docs/specs/002-beginner-tutorial/design.md) を参照。
