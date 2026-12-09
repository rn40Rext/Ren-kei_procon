# 画面設計とナビゲーション

> 出典: [仕様書 5章 画面設計（一般ユーザー）](../spec/05-screens-user.md) / [6章 画面設計（連管理者）](../spec/06-screens-ren-admin.md)
> 付録C「画面ごとの項目ID・入力制約・イベント・API呼出表」に対応する文書です。

## 1. 画面 ID と実装ファイルの対応

### 一般ユーザー（U-01〜U-10）

| 画面 ID | 画面名 | 実装ファイル | 実装状況 | 呼び出す API / データ |
| --- | --- | --- | --- | --- |
| U-01 | ホーム / 認証 | [LoginScreen.tsx](../../Ren-kei_procon/src/screens/LoginScreen.tsx)<br>[HomeScreen.tsx](../../Ren-kei_procon/src/screens/HomeScreen.tsx) | ✅ 実装済み。「通知への導線」は [NotificationsScreen.tsx](../../Ren-kei_procon/src/screens/NotificationsScreen.tsx)（ベルアイコン + 未読バッジ、#44。画面IDは未採番） | Firebase Auth, `repositories/notifications.ts` |
| U-02 | 踊り解析 | [ScoringScreen.tsx](../../Ren-kei_procon/src/screens/ScoringScreen.tsx)<br>[CameraScreen.tsx](../../Ren-kei_procon/src/screens/CameraScreen.tsx)<br>[PoseCameraView.web.tsx](../../Ren-kei_procon/src/components/PoseCameraView.web.tsx) | ✅ 実装済み（#13〜#19。**Web 版のみ**リアルタイム判定。ネイティブは案内表示） | MediaPipe Tasks（WASM）, Rule Engine, `analysisRules`, Storage, FN-01 |
| U-03 | 解析結果 | [ResultScreen.tsx](../../Ren-kei_procon/src/screens/ResultScreen.tsx) | ✅ 実装済み（#20） | `analysisResults` 購読 → `StyleResult` / `Community`（`shareVideoId`） |
| U-04 | コミュニティ | [CommunityScreen.tsx](../../Ren-kei_procon/src/screens/CommunityScreen.tsx) | ✅ 実装済み | `posts` 購読 |
| U-05 | 投稿詳細 | 同上（`VideoDetailScreen` として内包） | ✅ 実装済み | `comments`, `likes` |
| U-06 | 投稿作成 | 同上（モーダル） | 🔶 直接書き込み | FN-03 へ移行 |
| U-07 | 連への参加リクエスト | **未作成**（[RequestScreen.tsx](../../Ren-kei_procon/src/screens/RequestScreen.tsx) は空） | ❌ | `ren` 検索, FN-04 |
| U-08 | マイ連 | [GroupScreen.tsx](../../Ren-kei_procon/src/screens/GroupScreen.tsx) | ✅ 実装済み（#28） | `ren`, `members`(collectionGroup), `announcements`, `activities` |
| U-09 | マイページ | [MypageScreen.tsx](../../Ren-kei_procon/src/screens/MypageScreen.tsx) | 🔶 部分実装 | `users/{uid}` |
| U-10 | 成長の記録 | [GrowthChartScreen.tsx](../../Ren-kei_procon/src/screens/GrowthChartScreen.tsx) | ✅ 実装済み（#37）。総合スコアの推移＋項目別（手の高さ・腰・停止・リズム）の推移、`analysisVersion` 変化点の表示、0〜1件時の空状態に対応。グラフは専用ライブラリを使わず `react-native-svg` で自前実装（N-7で決定）。画面表示名は「成長曲線」から「成長の記録」に変更（2026-10-01、折れ線グラフ表示の実態に合わせた） | `analysisResults`（`userId`+`createdAt`、複合インデックス要） |

### 連管理者（R-01〜R-08）

| 画面 ID | 画面名 | 実装ファイル | 実装状況 | 呼び出す API |
| --- | --- | --- | --- | --- |
| R-01 | 管理ホーム | [AdminHomeScreen.tsx](../../Ren-kei_procon/src/screens/AdminHomeScreen.tsx) | ✅ 実装済み（#29。通知一覧への導線と未読件数表示を#44で追加） | `joinRequests`, `repositories/notifications.ts` |
| R-02 | 投稿一覧 | [ManagePostsScreen.tsx](../../Ren-kei_procon/src/screens/ManagePostsScreen.tsx) | ✅ 実装済み（#30。N-3=案Bで全公開投稿+自連ハイライト） | `posts` |
| R-03 | 投稿詳細 | 同上（画面内モーダル） | 🔶 部分実装（#30。項目別スコアは`analysisResults`未実装のため総合スコアのみ） | `posts` |
| R-04 | アドバイス送信 | [AdviceComposeScreen.tsx](../../Ren-kei_procon/src/screens/AdviceComposeScreen.tsx) | ✅ 実装済み（#31） | `comments`（`type: 'instructor'`） |
| R-05 | 参加リクエスト管理 | [ManageJoinRequestsScreen.tsx](../../Ren-kei_procon/src/screens/ManageJoinRequestsScreen.tsx) | ✅ 実装済み（#32） | FN-05 |
| R-06 | メンバー管理 | [MemberManagementScreen.tsx](../../Ren-kei_procon/src/screens/MemberManagementScreen.tsx) | ✅ 実装済み（#33） | `ren/{renId}/members`, FN-05.5 |
| R-07 | お知らせ管理 | [ManageAnnouncementsScreen.tsx](../../Ren-kei_procon/src/screens/ManageAnnouncementsScreen.tsx) | ✅ 実装済み（#34） | FN-06 |
| R-08 | 活動情報管理 | [ManageActivitiesScreen.tsx](../../Ren-kei_procon/src/screens/ManageActivitiesScreen.tsx) | ✅ 実装済み（#34。連基本情報編集を含む） | `ren/{renId}/activities`, `ren` |

### 仕様書 8 章に対応する画面（画面 ID なし）

| 画面 | 実装ファイル | 扱い |
| --- | --- | --- |
| 動きの類似度（連スタイル類似度ランキング） | [StyleResultScreen.tsx](../../Ren-kei_procon/src/screens/StyleResultScreen.tsx) | 仕様書 8.2 の「上位連を UI に表示し、連詳細・参加リクエストへ接続する」に対応。**U-xx の画面 ID は割り当てられていない**（5 章の画面一覧に無いため）。イシュー [#25](../../../issues/25) の実装。**検証（仕様書 8.6）が通るまでフラグで非公開**（`src/features/style/featureFlags.ts`）。v0.4 で画面 ID を採番するか要判断 |

### 仕様書に無い画面

| 画面 | 実装ファイル | 扱い |
| --- | --- | --- |
| はじめての阿波踊り（チュートリアル） | [TutorialScreen.tsx](../../Ren-kei_procon/src/screens/TutorialScreen.tsx) | 製品仕様書 v0.3 に定義の無い画面。[spec 002-beginner-tutorial](../specs/002-beginner-tutorial/requirements.md) で追加（2026-12-09）。ホームの「はじめての方へ」カード・右上メニュー・自主稽古の画面から開く。完了状態は端末の AsyncStorage（`renkei:tutorial.v1`）に保存し、バックエンドは使わない。**v0.4 で画面 ID を採番するか要判断** |

### 仕様書に無い実装

| 画面 | 実装ファイル | 扱い |
| --- | --- | --- |
| ユーザープロフィール | [UserProfileScreen.tsx](../../Ren-kei_procon/src/screens/UserProfileScreen.tsx) | U-05 からの導線として妥当。仕様書 v0.4 で正式化を検討 |
| 1 対 1 チャット | [ChatScreen.tsx](../../Ren-kei_procon/src/screens/ChatScreen.tsx) | 仕様書外。プロトタイプ限定（[data-model.md 7章](data-model.md#7-仕様書に無い実装の扱いchats)） |
| 設定 | [SettingScreen.tsx](../../Ren-kei_procon/src/screens/SettingScreen.tsx) | スタブ。U-09 の一部として実装 |
| お問い合わせ | [ContactInfoScreen.tsx](../../Ren-kei_procon/src/screens/ContactInfoScreen.tsx) | スタブ。U-09 の一部として実装 |
| 自分の動画一覧 | [VideoListScreen.tsx](../../Ren-kei_procon/src/screens/VideoListScreen.tsx) | ✅ 実装済み（#38）。U-09 の「保存動画」に相当。新しい順の一覧、解析状況・公開範囲・スコアの表示、U-03への遷移、未投稿の解析済み動画をコミュニティへ投稿、削除（Storage側はonVideoDeletedトリガが追従）。投稿済み動画は削除不可（gap-analysis.md 7章参照） | `videos`（`userId`+`createdAt`、複合インデックス要）, `analysisResults`, `posts` |
| 師匠からのチャレンジ（詳細） | [ChallengeDetailScreen.tsx](../../Ren-kei_procon/src/screens/ChallengeDetailScreen.tsx) | 仕様書外。`challengeId` のお題を表示（[challenges.md](challenges.md)）。「自分の演舞で挑戦する」（AI 採点へ）と「AI採点なしで挑戦する」（挑戦の投稿へ）の 2 つで挑戦できる |
| 挑戦の投稿（チャレンジへの挑戦） | [ChallengeEntryScreen.tsx](../../Ren-kei_procon/src/screens/ChallengeEntryScreen.tsx) | 仕様書外。チャレンジ詳細の「AI採点なしで挑戦する」から遷移。AI 採点はせず、撮影（Web はアプリ内録画）またはライブラリから選んだ動画を、そのお題への挑戦として投稿する。タグは付けない（[challenges.md](challenges.md) 7 章） |
| チャレンジの出題（連の管理者向け） | [ManageChallengesScreen.tsx](../../Ren-kei_procon/src/screens/ManageChallengesScreen.tsx) | 仕様書外。管理ホームから遷移。出題フォームと出題済み一覧（[challenges.md](challenges.md)） |
| 通知一覧 | [NotificationsScreen.tsx](../../Ren-kei_procon/src/screens/NotificationsScreen.tsx) | U-01/R-01 の「通知への導線」（仕様書 5.2/6.2）の遷移先。仕様書は一覧画面そのものにU-xxを割り当てていないため、独立画面として実装（#44） |

## 2. ナビゲーション定義の現状と問題

`AppNavigator.tsx` に登録されている画面と、コード中で `navigate()` されている画面が一致していません。

### 登録済み（ログイン後）

`Home` / `Community` / `Scoring` / `Mypage` / `VideoList` / `Group` / `ContactInfo` / `Setting` / `Camera` / `Result` / `Request` / `UserProfile` / `Chat` / `StyleResult` / 管理者系（`AdminHome` 〜 `AdviceCompose`）

### 未登録なのに `navigate()` されている

✅ **解消済み（[#51](../../../issues/51)）。** `Camera` / `Result` / `Request` / `UserProfile` / `Chat` は登録され、`RootStackParamList` に型もある。2026-09-13 に `Camera` へ `baseBpm?`、`Result` へ `{ analysisId, videoId }`、`Community` へ `{ shareVideoId? } | undefined` のパラメータを追加した。残る `useNavigation<any>()` は `CommunityScreen.tsx` のみ（[docs/rules/coding.md](../rules/coding.md) 違反として TODO コメントあり）。

## 3. あるべきナビゲーション構成

```
RootNavigator
├── (未認証) AuthStack
│   └── Login                     U-01
└── (認証済み) MainStack
    ├── Home                      U-01（ログイン後）
    ├── PracticeStack             練習フロー（モーダル表示推奨）
    │   ├── Scoring               U-02 前段（種類・部位の選択）
    │   ├── Camera                U-02 本体
    │   └── Result                U-03
    ├── Community                 U-04
    │   ├── PostDetail            U-05
    │   ├── PostCreate            U-06
    │   └── UserProfile           （仕様書外）
    ├── RenSearch                 U-07
    ├── MyRen                     U-08
    ├── Mypage                    U-09
    │   ├── VideoList
    │   ├── Setting
    │   └── ContactInfo
    ├── GrowthChart               U-10
    ├── Chat                      （仕様書外・プロトタイプ限定）
    └── (role: ren_admin のみ) AdminStack
        ├── AdminHome             R-01
        ├── AdminPostList         R-02
        ├── AdminPostDetail       R-03
        ├── AdminAdviceCompose    R-04
        ├── AdminJoinRequests     R-05
        ├── AdminMembers          R-06
        ├── AdminAnnouncements    R-07
        └── AdminActivities       R-08
```

### 型定義

```ts
export type RootStackParamList = {
  // 認証
  Login: undefined;

  // 一般
  Home: undefined;
  Scoring: undefined;
  Camera: { danceType: DanceType; scorePart: ScorePart; baseBpm?: number };
  Result: { analysisId: string; videoId: string };
  Community: { shareVideoId?: string } | undefined;
  PostDetail: { postId: string };
  PostCreate: { videoId?: string };
  UserProfile: { userId: string; userName: string };
  RenSearch: undefined;
  RenDetail: { renId: string };
  MyRen: { renId?: string };
  Mypage: undefined;
  VideoList: undefined;
  GrowthChart: undefined;
  Setting: undefined;
  ContactInfo: undefined;
  Chat: { chatId: string; recipientName: string; initialMessage?: string };

  // 連管理者
  AdminHome: undefined;
  AdminPostList: { renId: string };
  AdminPostDetail: { renId: string; postId: string };
  AdminAdviceCompose: { renId: string; postId: string };
  AdminJoinRequests: { renId: string };
  AdminMembers: { renId: string };
  AdminAnnouncements: { renId: string };
  AdminActivities: { renId: string };
};
```

**方針**: `useNavigation<any>()` をやめ、`NativeStackNavigationProp<RootStackParamList, '画面名'>` を使います。現在 `any` で型検査を回避しているために、上記のような未登録画面への遷移がコンパイル時に検出できていません。

### 連管理者画面の出し方

`ren/{renId}/members/{uid}.role == 'admin'` である連が 1 つ以上あるユーザーにのみ `AdminStack` を表示します。`users.role` だけで判定しないのは、複数連の管理者になり得るためです（[security-rules.md 2章](security-rules.md#2-権限判定の基本原則)）。

```ts
const { adminRenIds } = useAdminRens();   // members を横断検索して取得
// adminRenIds.length > 0 のときのみ管理タブ / 導線を表示
```

## 4. 画面遷移の要点（仕様書 5.3）

| 遷移 | 条件 |
| --- | --- |
| U-02 → U-03 | 練習終了・FN-01 による解析確定後 |
| U-03 → U-06 | 解析済み動画をコミュニティへ投稿する場合 |
| U-04 → U-05 | タイムラインの投稿をタップ |
| U-07 → U-08 | 参加申請が承認され `members` へ登録された後 |
| U-09 → U-10 | 成長の記録への導線 |
| R-03 → R-04 | 投稿詳細からアドバイス送信へ |
| R-05 → 通知 | 承認・却下時に申請者へ通知 |

## 5. 共通 UI

### BottomNav（[BottomNav.tsx](../../Ren-kei_procon/src/components/BottomNav.tsx)）

現在 4 タブ（ホーム / 解析 / 広場 / マイページ）。仕様書の 10 画面を踏まえ、以下を検討します。

| 現状 | 課題 | 対応案 |
| --- | --- | --- |
| `position: 'absolute'` で各画面が個別に配置 | 画面ごとに `paddingBottom` を調整する必要があり、抜けが発生しやすい | React Navigation の Bottom Tab Navigator へ移行し、タブとスタックを分離する |
| 「連」への導線が無い | U-07 / U-08 に到達しにくい | タブを 5 つにする（ホーム / 解析 / 広場 / 連 / マイページ） |
| `route.name` でアクティブ判定 | 子画面（U-05 等）でハイライトが消える | タブナビゲータに任せる |

### 色定義の重複

`COLORS` 定数が `HomeScreen.tsx`（阿波踊りの伝統色: 藍・朱・金茶）、`MypageScreen.tsx`、`LoginScreen.tsx` にそれぞれ別定義されています。`src/theme/colors.ts` へ集約します。

```ts
// src/theme/colors.ts
export const COLORS = {
  indigo: '#001E43',       // 藍色
  indigoLight: '#1E3A8A',
  vermilion: '#E60012',    // 朱色
  gold: '#D4AF37',         // 金茶
  primary: '#2563EB',
  textMain: '#1E293B',
  textMuted: '#64748B',
  border: '#E2E8F0',
  bg: '#F8FAFC',
  white: '#FFFFFF',
  danger: '#EF4444',
} as const;
```

## 6. 入力制約

| 画面 | 項目 | 制約 |
| --- | --- | --- |
| U-01 | メールアドレス | 形式検証。Auth のエラーコードで分岐（実装済み） |
| U-01 | パスワード | 6 文字以上（実装済み） |
| U-06 | タイトル | 必須、1〜100 文字 |
| U-06 | 説明 | 0〜1000 文字 |
| U-06 | タグ | 既定リストからの複数選択 |
| U-06 | 動画 | 200MB 以下、`video/*` |
| U-07 | 申請メッセージ | 0〜500 文字 |
| U-09 | ニックネーム | 1〜20 文字（現在は空文字チェックのみ） |
| R-04 | アドバイス | 1〜1000 文字 |
| R-07 | お知らせ | タイトル 1〜100 / 本文 1〜2000 文字 |
