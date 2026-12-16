# データモデル設計（Firestore パス確定案）

> 出典: [仕様書 9章 データ設計](../spec/09-data-design.md) / [付録C](../spec/92-appendix-c-next-documents.md)「Firestore collection/document path の確定版」「Cloud Storage path 命名規則」
> 仕様書の論理 Entity を、実装で使う物理パスとフィールド名に確定させる文書です。

## 1. 命名規約

| 対象 | 規約 | 例 |
| --- | --- | --- |
| コレクション名 | 英語・複数形・lowerCamelCase | `users`, `videos`, `joinRequests` |
| ドキュメント ID | 自動 ID。ただし所有者が一意に定まるものは自然キー | `users/{uid}`, `renStyleProfiles/{renId}` |
| フィールド名 | lowerCamelCase | `createdAt`, `totalScore` |
| 日時 | Firestore `Timestamp`（`serverTimestamp()` で書き込む） | `createdAt` |
| 列挙値 | 小文字スネーク | `pending`, `ren_admin`, `analysis_completed` |

> ⚠️ 現行実装は `Users`（大文字始まり）と `videos`（小文字）が混在しています。本設計では **すべて小文字始まりの複数形** に統一します。移行手順は 6 章。

## 2. コレクション一覧（物理パス）

| # | パス | 論理 Entity | ドキュメント ID | 現行実装 |
| --- | --- | --- | --- | --- |
| 1 | `users/{uid}` | Users | Firebase Auth uid | ⚠️ `Users/{uid}` として存在（`userName` のみ） |
| 2 | `videos/{videoId}` | Videos | 自動 ID | ✅ 練習セッション終了時に作成（`repositories/videos.ts`） |
| 3 | `posts/{postId}` | Posts | 自動 ID | ❌ 未実装 |
| 4 | `posts/{postId}/comments/{commentId}` | Comments | 自動 ID | ⚠️ `videos/{id}/comments` として存在 |
| 5 | `posts/{postId}/likes/{uid}` | Likes | いいねしたユーザーの uid | ❌ 未実装（`videos.likes` の数値のみ） |
| 6 | `analysisResults/{analysisId}` | AnalysisResults | `{uid}_{clientRequestId}`（冪等性のため） | ✅ 実装済み（FN-01） |
| 7 | `users/{uid}/growthRecords/{recordId}` | GrowthRecords | analysisId と同じ | ✅ 実装済み（FN-01） |
| 8 | `ren/{renId}` | Ren | 自動 ID | ❌ 未実装 |
| 9 | `ren/{renId}/members/{uid}` | RenMembers | メンバーの uid | ❌ 未実装 |
| 10 | `ren/{renId}/announcements/{announcementId}` | Announcements | 自動 ID | ❌ 未実装 |
| 11 | `ren/{renId}/activities/{activityId}` | RenActivities | 自動 ID | ❌ 未実装 |
| 12 | `joinRequests/{requestId}` | JoinRequests | 自動 ID | ❌ 未実装 |
| 13 | `users/{uid}/notifications/{notificationId}` | Notifications | 自動 ID(トリガ起点のものはmessageId/invitationId等を流用) | ✅ 実装済み。type一覧・生成元は3.15章「通知の種類」を参照。一覧UI・既読管理: `NotificationsScreen`（#44） |
| 14 | `renStyleReferences/{referenceId}` | RenStyleReferences | 自動 ID | ✅ 実装済み（FN-08） |
| 15 | `renStyleProfiles/{renId}` | RenStyleProfiles | renId | ✅ 実装済み（FN-07） |
| 16 | `styleAnalysisResults/{styleAnalysisId}` | StyleAnalysisResults | 自動 ID | ✅ 実装済み（FN-02） |
| 17 | `analysisRules/{ruleId}` | 判定ルール定義（仕様書 7.9） | ルール ID | ✅ 実装済み（読み取り: `repositories/analysisRules.ts` / 投入: `functions npm run seed:rules`） |
| — | `chats/{chatId}/messages/{messageId}` | **仕様書に無い独自実装** | 自動 ID | ⚠️ 実装済み（扱いは 7 章） |
| — | `challenges/{challengeId}` | **仕様書に無い独自実装**（師匠からのチャレンジ） | 自動 ID | ✅ 実装済み（フィールド・権限は [challenges.md](challenges.md)） |

### サブコレクションにする / しないの判断

| 判断 | 対象 | 理由 |
| --- | --- | --- |
| サブコレクションにする | `comments`, `likes`, `growthRecords`, `notifications`, `members`, `announcements`, `activities` | 常に親（投稿・ユーザー・連）を起点に読み、横断検索が不要 |
| トップレベルにする | `videos`, `posts`, `analysisResults`, `joinRequests`, `styleAnalysisResults` | ユーザー横断のタイムライン表示や、連管理者による横断参照が必要 |

`joinRequests` をトップレベルに置く理由: 申請者本人（`userId` で絞る）と対象連の管理者（`renId` で絞る）の**両方**から検索する必要があるため。

## 3. フィールド定義

### 3.1 `users/{uid}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `uid` | string | ✓ | Auth uid（ドキュメント ID と同一。冗長だがクエリ結果で扱いやすい） |
| `name` | string | ✓ | 表示名の初期値。登録時に、ユーザーIDから決まる「形容の言葉+阿波踊りにちなんだ名詞+4桁の数字」(例: `にぎやかちょうちん4827`)を保存する。メールアドレスの一部は使わない(投稿・コメントに表示されるため)。言葉の一覧は `src/utils/defaultName.ts` |
| `nickname` | string | — | 表示名。UI 上は `nickname ?? name` を表示 |
| ~~`mail`~~ | — | — | **2026-12 に廃止。保存しない。** `users` はログインした全員が読めるため、保存すると全ユーザーのメールアドレスが誰にでも読めてしまう。メールアドレスは Firebase Authentication 側が正（本人の分は `auth.currentUser.email`、他人の分が必要なときは Cloud Functions の Admin SDK から取る）。既存の欄は `functions` の `npm run scrub:user-mail` で取り除く |
| `icon` | string | — | Storage パスまたは URL |
| `profile` | string | — | 自己紹介 |
| `danceStyle` | `'male' \| 'female' \| null` | — | 男踊り / 女踊り。現行 `ScoringScreen` の `DanceType` と揃える |
| `role` | `'user' \| 'ren_admin' \| 'service_admin'` | ✓ | **クライアントから更新禁止**（Rules で保護） |
| `createdAt` | Timestamp | ✓ | |
| `updatedAt` | Timestamp | ✓ | |

> `ren`（所属連）フィールドは **持たせません**。所属は `ren/{renId}/members/{uid}` を正とします（仕様書 TBD-11 への回答）。1 ユーザーが複数連に所属する将来要件にも耐えます。

### 3.2 `videos/{videoId}`

練習動画そのもの。デフォルト非公開。

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | 所有者 uid |
| `storagePath` | string | ✓ | Storage パス（下記 5 章の規約） |
| `downloadUrl` | string | — | 公開後のみ設定。非公開動画は都度署名 URL を取得 |
| `durationMs` | number | — | 長さ |
| `danceType` | `'male' \| 'female'` | — | 撮影時の選択 |
| `scorePart` | `'feet' \| 'hands' \| 'whole'` | — | 撮影時の選択 |
| `visibility` | `'private' \| 'public'` | ✓ | 既定 `private`（仕様書 14.3） |
| `analysisStatus` | `'uploaded' \| 'analyzing' \| 'completed' \| 'failed'` | ✓ | 既定 `uploaded` |
| `latestAnalysisId` | string | — | 最新の `analysisResults` ドキュメント ID |
| `poseSeriesPath` | string | — | 姿勢系列 JSON の Storage パス。スタイル診断（FN-02）が読む |
| `createdAt` | Timestamp | ✓ | |

> 旧 `score` フィールドは持ちません。スコアは `analysisResults.totalScore` を正とします（仕様書 9.2 の「将来は AnalysisResults.totalScore を正とする」を採用）。

> #### 実装（2026-09-13、U-02 の保存処理）
>
> `Ren-kei_procon/src/repositories/videos.ts`。練習終了時に `createPracticeVideo()` が `visibility: 'private'` / `analysisStatus: 'uploaded'` / `danceType` / `scorePart` で作成し、動画を `users/{uid}/videos/{videoId}.webm`（Web の `MediaRecorder`）、姿勢系列を `users/{uid}/videos/{videoId}.pose.json` に置いて `storagePath` / `poseSeriesPath` / `durationMs` を更新する。`analysisStatus` / `latestAnalysisId` は FN-01（Admin SDK）だけが書く。`storagePath` は録画に失敗した環境では無いことがあるため **必須ではない**（表の ✓ は目標）。`downloadUrl` は未使用。
>
> **TBD-07（常時保存 vs 任意保存）→ 暫定決定: 常時保存。** 動画が無いと AI②（姿勢系列は別途あるが）と投稿・成長記録の見返しができないため。任意保存にする場合は `CameraScreen` の終了時に選択肢を足す。削除時は `onVideoDeleted` トリガが動画と姿勢系列の両方を消す。

### 3.3 `posts/{postId}`

コミュニティへ公開した投稿。

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | 投稿者 uid |
| `videoId` | string | — | 公開対象の `videos` ドキュメント ID。U-03 から投稿したときのみ（ギャラリーから直接選んだ動画には無い） |
| `authorName` | string | ✓ | 表示用の非正規化コピー（一覧の N+1 読み取りを避ける） |
| `title` | string | ✓ | |
| `description` | string | — | |
| `tags` | string[] | — | 現行実装の `TAG_OPTIONS`（`#男踊り` 等）を踏襲 |
| `videoUrl` | string | ✓ | 表示用 URL の非正規化コピー |
| `score` | number | — | AI 採点（`analysisResults.totalScore`）の非正規化コピー。**現行実装のフィールド名は `score`**（設計上の `totalScore` に揃える改名は未実施）。`videoId` 無しの投稿には存在せず、UI は「未採点」と表示する。以前の乱数モックは廃止（[#58](../../../issues/58)） |
| `likeCount` | number | ✓ | 既定 0。`likes` サブコレクションから Functions で同期 |
| `commentCount` | number | ✓ | 既定 0。同上 |
| `createdAt` | Timestamp | ✓ | |
| `updatedAt` | Timestamp | ✓ | |

**非正規化の方針**: 一覧表示に必要な `authorName` / `videoUrl` / `totalScore` は `posts` にコピーします。正データは `users` / `videos` / `analysisResults` 側で、同期は Cloud Functions のトリガで行います。

### 3.4 `posts/{postId}/comments/{commentId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | コメント投稿者 uid。**権限判定はこの値で行う**（仕様書 10.3） |
| `userName` | string | ✓ | 表示用コピー |
| `type` | `'normal' \| 'instructor'` | ✓ | 仕様書 9.2 準拠。UI の「門下生の声 / 師匠の教え」に対応 |
| `renId` | string | — | `instructor` の場合、どの連の管理者としての発言か |
| `text` | string | ✓ | 本文 |
| `createdAt` | Timestamp | ✓ | |
| `updatedAt` | Timestamp | — | |

> **#31時点の実装確認**: 実装は既に `type: 'instructor' | 'normal'` を使っており、本章が指摘していた `'advice'/'comment'` からの読み替えは不要だった(この一文自体が実態と乖離していたため削除する)。

### 3.5 `posts/{postId}/likes/{uid}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | ドキュメント ID と同一 |
| `createdAt` | Timestamp | ✓ | |

ドキュメント ID を uid にすることで、**1 ユーザー 1 いいねを Rules だけで保証**できます（現行の `increment(1)` は無制限に加算できてしまう）。

### 3.6 `analysisResults/{analysisId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `videoId` | string | ✓ | |
| `userId` | string | ✓ | |
| `totalScore` | number | ✓ | 0〜100 |
| `gameScore` | number | ✓ | 練習中の累積ポイント（絶対評価ではない） |
| `handHeightScore` | number | — | 項目別 0〜100 |
| `hipHeightScore` | number | — | 項目別 0〜100 |
| `stopScore` | number | — | 項目別 0〜100 |
| `rhythmScore` | number | — | 項目別 0〜100 |
| `greatCount` / `goodCount` / `missCount` | number | ✓ | イベント回数 |
| `maxCombo` | number | — | |
| `handPositionScore` / `basePostureScore` | number | — | RULE-05 / RULE-06 の項目別。**総合には含めない**（TBD-05 で重みが決まるまで） |
| `clientRequestId` | string | ✓ | 冪等性キー。ドキュメント ID は `{uid}_{clientRequestId}` |
| `rawMetrics` | map | — | 判定根拠の数値（再検証・チューニング用）。`metrics`（ルール別の回数・保持率・平均値）/ `rhythm` / `eventCount` / `danceType` / `scorePart` / `durationMs` |
| `feedback` | `{ type: 'good' \| 'improve', ruleId: string, message: string }[]` | ✓ | ルール根拠から生成 |
| `analysisVersion` | string | ✓ | ルールセットのバージョン。過去スコア比較の意味を追跡 |
| `createdAt` | Timestamp | ✓ | |

**書き込みは Cloud Functions（system）のみ。** クライアントからの直接書き込みは Rules で禁止します。

### 3.7 `users/{uid}/growthRecords/{recordId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `analysisId` | string | ✓ | 由来する `analysisResults` |
| `score` | number | ✓ | 比較用総合点（= `totalScore`） |
| `analysisVersion` | string | ✓ | 版が違う点数を同一グラフに引くときの注記に使う |
| `date` | Timestamp | ✓ | 記録日時 |

### 3.8 `ren/{renId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `name` | string | ✓ | 連名 |
| `description` | string | — | 紹介 |
| `location` | string | — | 主な活動地域 |
| `iconUrl` | string | — | |
| `beginnerFriendly` | boolean | — | 初心者歓迎フラグ。連検索の絞り込みに使う |
| `memberCount` | number | ✓ | 非正規化。Functions で同期 |
| `createdBy` | string | ✓ | 作成した管理者 uid |
| `createdAt` / `updatedAt` | Timestamp | ✓ | |

### 3.9 `ren/{renId}/members/{uid}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | ドキュメント ID と同一 |
| `role` | `'member' \| 'admin'` | ✓ | **この値が連管理者権限の唯一の根拠**（仕様書 6 章の注記） |
| `status` | `'active' \| 'left'` | ✓ | |
| `joinedAt` | Timestamp | ✓ | |

> `users.role == 'ren_admin'` だけでは他の連を操作できません。必ず `ren/{renId}/members/{uid}.role == 'admin'` を検証します。

### 3.10 `joinRequests/{requestId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | 申請者 |
| `renId` | string | ✓ | 対象連 |
| `message` | string | — | 任意メッセージ |
| `status` | `'pending' \| 'approved' \| 'rejected' \| 'cancelled'` | ✓ | |
| `handledBy` | string | — | 承認 / 却下した管理者 uid |
| `createdAt` / `updatedAt` | Timestamp | ✓ | |

同一ユーザー・同一連で `pending` を重複させないため、`{renId}_{userId}` を ID にする案もありますが、却下後の再申請を新規ドキュメントで扱う仕様書 9.4 の方針と衝突するため、**自動 ID + Functions 側の重複チェック**（`JOIN_REQUEST_ALREADY_PENDING`）とします。

### 3.11 `renStyleReferences/{referenceId}`

連の参照動画とその Embedding。**書き込みは連管理者と Functions のみ**（Embedding は元動画の代替的な個人情報になり得るため。仕様書 14.3）。

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `renId` | string | ✓ | 対象の連 |
| `userId` | string \| null | ✓ | 熟練者本人の uid。不明なら null |
| `videoId` | string | ✓ | 参照動画 |
| `poseSeriesPath` | string | ✓ | 姿勢系列 JSON の Storage パス（5 章） |
| `embeddingVersion` | string | ✓ | 例 `style-baseline-v1`。**版が違う Embedding を比較しない** |
| `embeddingRef` | `{ kind: 'inline', vector: number[] }` | ✓ | Embedding 本体。次元が大きくなったら `kind: 'storage'` を追加する |
| `approved` | boolean | ✓ | 代表計算に採用してよいか。既定 false |
| `consent` | `{ obtained: boolean, scope: string, obtainedAt: Timestamp }` | ✓ | 提供者の同意と利用範囲。`obtained == false` は代表計算に使わない |
| `createdAt` / `updatedAt` | Timestamp | ✓ | |

### 3.12 `renStyleProfiles/{renId}`

連の代表 Embedding。**クライアントからは write 不可**（FN-07 のみが書く）。

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `renId` | string | ✓ | ドキュメント ID と同一 |
| `embeddingVersion` | string | ✓ | |
| `embeddingRef` | `{ kind: 'inline', vector: number[] }` | ✓ | L2 正規化済みの代表ベクトル |
| `sampleCount` | number | ✓ | 採用した参照の件数。少ない連は UI で注記する |
| `updatedAt` | Timestamp | ✓ | |

承認済み参照が 0 件になったときは、**このドキュメントを削除**します（古い代表が残り続けるほうが危険なため）。

### 3.13 `styleAnalysisResults/{styleAnalysisId}`

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `userId` | string | ✓ | 診断したユーザー |
| `videoId` | string | ✓ | 対象動画 |
| `modelVersion` | string | ✓ | 使用した Embedding 版 |
| `status` | `'processing' \| 'completed' \| 'failed'` | ✓ | クライアントは `onSnapshot` で完了を待つ |
| `results` | `{ renId, renName, similarity, sampleCount }[]` | ✓ | 上位 N 件。`similarity` は**生のコサイン類似度**（表示値への変換はクライアント側） |
| `errorCode` | string \| null | ✓ | `failed` のときのコード（仕様書 13章） |
| `createdAt` | Timestamp | ✓ | |
| `completedAt` | Timestamp \| null | ✓ | |

### 3.14 `analysisRules/{ruleId}`

仕様書 7.9 のフィールドに、Rule Engine の実装で必要になった拡張を加えたもの（型は `Ren-kei_procon/src/features/rules/types.ts` の `RuleDefinition`、既定値は同 `defaultRules.json`）。**クライアントは read 専用**。運用では Firebase コンソールで値を変え、アプリ再起動（セッション開始）で反映される。

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `ruleId` / `name` / `metric` | string | 仕様書 7.9 どおり |
| `minValue` / `maxValue` / `idealMinValue` / `idealMaxValue` | number? | GOOD ライン / GREAT ライン |
| `conditions` | `{ metric, minValue?, maxValue?, idealMinValue?, idealMaxValue? }[]` | 複合条件（RULE-03 の膝、RULE-05 の「手が頭より上」） |
| `holdDurationMs` / `cooldownMs` / `missAfterMs` / `releaseMarginRatio` | number? | 連続成立時間 / 再発火までの待ち / MISS を出すまでの未成立時間 / ヒステリシス |
| `side` | `'left' \| 'right' \| 'both'`? | 左右別に判定する指標 |
| `danceType` | `'male' \| 'female' \| 'all'`? | 男踊り / 女踊りの出し分け（TBD-03）。v2 から既定ルールは `male` / `female` に分かれている |
| `scoreAs` | string? | 採点・表示で使うルール ID（省略時は `ruleId`）。女踊りの `HIP_LOW_F` を `HIP_LOW` として集計する等（[ai-basic-motion.md 6章](ai-basic-motion.md)） |
| `improveMessage` / `goodMessage` | string? | 改善メッセージ / 達成メッセージ |
| `enabled` / `version` | boolean / string | 仕様書 7.9 どおり |
| `rhythm` | map | `RHYTHM` ドキュメントのみ。`baseBpm` / `toleranceRatio` / `windowMs` / `minWindowMs` / `bpmMin` / `bpmMax` |

### 3.15 その他

`announcements` / `activities` / `notifications` のフィールドは仕様書 9.3 の定義をそのまま採用します。パスのみ本書 2 章で確定しています。

#### 通知の種類（`notifications.type`）

仕様書9.3は`type`を「comment/join_result/announcement等」とだけ定義しており、具体的な追加分はチームの合意事項として本書に記録します（2026-09-26、[#114](../../../../issues/114)で追加。functions/src/lib/notifications.ts の `NotificationType` と Ren-kei_procon/src/types/firestore.ts を一致させること）。

| type | 発生条件 | 通知先 | referenceId | 生成元 |
| --- | --- | --- | --- | --- |
| `comment` | 投稿に指導者コメント(`type:'instructor'`)が付いた | 投稿者本人 | postId | `onCommentWrite`トリガ |
| `join_result` | 参加リクエストが承認/却下された | 申請者本人 | joinRequestId | `updateJoinRequestStatus` |
| `announcement` | 連管理者がお知らせを作成した | その連のアクティブなメンバー全員(投稿者を除く) | announcementId | `createAnnouncement` |
| `join_request` | 連への参加リクエストが送られた | その連のアクティブな管理者全員 | joinRequestId | `submitJoinRequest` |
| `member_removed` | メンバーが除名された | 除名された本人 | renId | `removeMember` |
| `role_changed` | メンバーの役職(member⇄admin)が変わった | 役職が変わった本人 | renId | `updateMemberRole` |
| `member_joined` | 参加リクエストが承認され新メンバーが加入した | その連のアクティブなメンバー全員(新メンバー本人・承認した管理者を除く) | renId | `updateJoinRequestStatus`(承認時) |
| `invitation_received` | 連へのお誘い(`invitations`)が作られた(2026-10-08 追加。それまでは、お誘いを受け取った側に通知が作られていなかった) | お誘いの宛先(`toUserId`) | invitationId | `onInvitationWrite`トリガ(作成時) |
| `invitation_result` | 連へのお誘い(`invitations`)に応答(承諾/辞退)があった | お誘いの送信者(`fromUserId`) | invitationId | `onInvitationWrite`トリガ |
| `chat_message` | 1対1チャットにメッセージが届いた | チャット相手(`chatId`を`_`で分割し送信者以外の uid) | chatId | `onChatMessageWrite`トリガ |

`invitations`・`chats`はクライアントが直接Firestoreへ書き込む経路(#108のprototype実装、Cloud Functions化されていない)のため、他の`ren/`配下と異なりFirestoreトリガー(`onDocumentWritten`/`onDocumentCreated`)で通知を作る。通知ドキュメントIDは、対応するinvitationId/messageIdをそのまま使い、トリガーのat-least-once配信で複数回実行されても冪等になるようにしている(`onCommentWrite`と同じ方針)。

共通のFirestore書き込みは`functions/src/lib/notifications.ts`の`notifyUser()`に集約している。今後typeを追加する場合は、このヘルパーを呼ぶ形で実装し、クライアント側は`Ren-kei_procon/src/types/firestore.ts`の`NotificationType`と`NotificationsScreen.tsx`の`TYPE_ICON`・`onPressNotification`(遷移先)を忘れずに更新すること。

#### プッシュ通知（NOTI-03, [#45](../../../../issues/45)）: 今回は導入しない

**決定（2026-09-18）: プッシュ通知（FCM等）は導入せず、アプリ内通知（[#43](../../../../issues/43) [#44](../../../../issues/44)、`users/{uid}/notifications`）のみとする。** デバイストークンの保存スキーマ（issue が挙げていた `users/{uid}/devices/{token}`）は作らない。

理由:

1. **2026-09-15 にネイティブアプリを作らずWeb版に一本化する決定をした**（[ai-basic-motion.md 3章](ai-basic-motion.md)）ため、issue #45 が前提にしていた「iOS は Apple Developer Program が必要」というネイティブ push の懸念はそもそも無くなった。代わりに **Web Push 固有の制約**が問題になる
2. **iOS Safari は「ホーム画面に追加」でPWA化しない限りWeb Pushを一切受信できない**（通常のブラウザタブでは技術的に不可能）。一方、カメラ（`getUserMedia`）がiOSのPWA standaloneモードで不安定になる既知の不具合があるため、U-02（踊り解析）の信頼性を優先して「ホーム画面に追加はしない」運用を推奨している。**両立しない**
3. Android（Chrome）は通常のタブのままでも動くが、iOSと体験が非対称になる
4. #44 で実装済みのアプリ内通知（ベルアイコン・未読バッジ・一覧画面）で、アプリを開いたときに新着が分かるという最低限の要件は満たしている
5. issue #45 自身も「プロトタイプ/コンテスト段階ではアプリ内通知のみで十分な場合がある。不要と判断したらその旨を明記してクローズしてよい」としている

**再検討する条件**: 実機配布やAndroid限定運用など、上記2の制約が変わる状況になった場合。

## 4. 必要な複合インデックス

`firestore.indexes.json` は現在空です。以下を追加します。

| コレクション | フィールド | 用途 |
| --- | --- | --- |
| `posts` | `createdAt` desc | タイムライン（単一フィールドなので自動インデックスで可） |
| `posts` | `tags` array-contains + `createdAt` desc | タグ絞り込み一覧 |
| `videos` | `userId` asc + `createdAt` desc | 自分の練習動画一覧（U-09 / VideoList） |
| `videos` | `userId` asc + `analysisStatus` asc | 解析待ち動画の抽出 |
| `joinRequests` | `renId` asc + `status` asc + `createdAt` desc | R-05 参加リクエスト管理 |
| `joinRequests` | `userId` asc + `createdAt` desc | 自分の申請履歴 |
| `analysisResults` | `userId` asc + `createdAt` desc | 履歴一覧 |
| `styleAnalysisResults` | `userId` asc + `createdAt` desc | スタイル診断履歴（**定義済み**） |
| `renStyleReferences` | `renId` asc + `approved` asc | 代表 Embedding の再計算（FN-07。**定義済み**） |

## 5. Cloud Storage パス命名規則

| 用途 | パス | 公開範囲 |
| --- | --- | --- |
| 練習動画 | `users/{uid}/videos/{videoId}.mp4` | 所有者のみ（既定） |
| 公開投稿動画 | 同上（パスは変えず、Rules と `videos.visibility` で制御） | `visibility == 'public'` のとき閲覧可 |
| ユーザーアイコン | `users/{uid}/icon/{fileName}` | 認証ユーザーは read 可 |
| 連アイコン | `ren/{renId}/icon/{fileName}` | 認証ユーザーは read 可 |
| 連スタイル参照動画 | `ren/{renId}/styleReferences/{referenceId}.mp4` | 連管理者と system のみ |
| 姿勢系列（ユーザー動画） | `users/{uid}/videos/{videoId}.pose.json` | 所有者と system |
| 姿勢系列（連の参照動画） | `ren/{renId}/styleReferences/{referenceId}.pose.json` | 連管理者と system のみ |
| チャレンジのお手本動画 | `users/{uid}/challengeVideos/{fileName}` | 認証ユーザーは read 可。書き込みは本人のみ（[challenges.md](challenges.md)） |

**方針**:
- パスに `uid` を含めることで、Storage Rules で所有者判定ができます。
- 現行実装の `videos/{Date.now()}.mp4` は所有者情報を含まず Rules で保護できないため、上記へ移行します。
- 公開時にパスを移動させず、`videos.visibility` を参照して Rules で判定します（オブジェクトのコピーコストを避ける）。
- 推測可能な URL の常時公開を避けるため、非公開動画は `getDownloadURL` を保存せず、都度取得します（仕様書 14.2）。

## 6. 現行実装からの移行

### 6.1 対応表

| 現行 | 移行先 | 変換 |
| --- | --- | --- |
| `Users/{uid}.userName` | `users/{uid}.nickname` | コレクション名を小文字化、フィールド改名 |
| `videos/{id}.title` / `.tags` / `.authorName` / `.likes` / `.commentsCount` | `posts/{postId}` | 投稿情報として切り出す |
| `videos/{id}.videoUrl` | `videos/{videoId}.storagePath` + `posts.videoUrl` | 実体と表示用を分離 |
| `videos/{id}.score`（`Math.random()` 由来） | `analysisResults.totalScore` | **モック値は移行せず破棄する** |
| `videos/{id}/comments/*` | `posts/{postId}/comments/*` | `type` を `advice→instructor` / `comment→normal` に変換 |
| `videos/{id}.likes`（数値） | `posts/{postId}/likes/{uid}` | 数値からドキュメント集合へ。既存の合計値は `likeCount` の初期値として残す |

### 6.2 移行手順

1. 新コレクションへの書き込みを実装（読み取りは旧コレクションを併用）
2. 移行スクリプト（Admin SDK）で既存ドキュメントを変換コピー
3. 読み取りを新コレクションへ切り替え
4. 旧コレクションを read-only にして一定期間観測
5. 旧コレクション削除

### 6.3 `Users` → `users`（N-6・#39 で決定）

`Users/{uid}` に保護対象の実データは存在しない（プロトタイプ段階のテストデータのみ、チームで確認済み）ため、**移行スクリプトは作成せず、`Users` コレクションを破棄して `users` を新規に作り直す**方針とした（`videos`/`posts` 分離時の #57 と同じ判断）。`role` フィールドが無いドキュメントを変換で救う価値も無いため、この判断が最も単純で安全。

> プロトタイプ段階でデータ量が少ないうちは、**既存データを破棄して作り直す**判断も妥当です。`score` はモック値であり保存価値がないため、チームで確認のうえ全削除を選ぶことを推奨します。

## 7. 仕様書に無い実装の扱い（chats）

現行実装には仕様書に存在しない 1 対 1 チャット（`chats/{chatId}/messages`、`chatId` は 2 者の uid をソート連結）があります。

| 論点 | 判断 |
| --- | --- |
| 仕様書との関係 | 未記載。仕様書は連への勧誘を `joinRequests` と `notifications` で実現する想定 |
| セキュリティ | 現在 Rules 未定義。参加者以外が読めてしまう設計になり得る |
| 当面の扱い | **プロトタイプ限定機能**として残す。`chats/{chatId}.participants: string[]` を追加し、Rules で参加者のみに限定する |
| 将来 | 仕様書 v0.4 で「連勧誘 DM」として正式に要件化するか、`joinRequests` + 通知に統合するかを決める（未決定事項として [status/roadmap.md](../status/roadmap.md) に記載） |
