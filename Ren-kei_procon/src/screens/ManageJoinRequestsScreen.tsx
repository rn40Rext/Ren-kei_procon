/**
 * 連の参加リクエスト管理（未対応・承認済み・却下のタブ、申請者詳細、承認/却下）。
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ScrollView, ActivityIndicator, Modal } from 'react-native';
import { Alert } from '../utils/alert';
import { X, User as UserIcon, MessageSquare } from 'lucide-react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { colors, spacing, radius, typography } from '../theme';
import { NarutoLoader } from '../components/motifs';
import ScreenHeader from '../components/ScreenHeader';
import VideoThumbnail from '../components/VideoThumbnail';
import UserAvatar from '../components/UserAvatar';
import { subscribeRenJoinRequests, updateJoinRequestStatus } from '../repositories/joinRequests';
import { fetchUserProfile } from '../repositories/users';
import { fetchPostsByUser } from '../repositories/posts';
import { formatAiScoreShort } from '../features/analysis/format';
import type { Post as PostDoc } from '../types/firestore';
import type { JoinRequest, UserProfile } from '../types/firestore';

/** 申請の状態で切り替えるタブ(未対応/承認済み/却下)と、その表示名 */
type Tab = 'pending' | 'approved' | 'rejected';
const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: '未対応' },
  { key: 'approved', label: '承認済み' },
  { key: 'rejected', label: '却下' },
];

/** 申請日時を「2026/10/1」の形にする。日時が無ければ空文字 */
function formatDate(value: JoinRequest['createdAt']): string {
  const v = value as { toDate?: () => Date } | undefined;
  const date = v?.toDate ? v.toDate() : null;
  if (!date) return '';
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

/** 連の管理者が、届いた参加申請を確認して承認・却下する画面 */
export default function ManageJoinRequestsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'ManageJoinRequests'>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ManageJoinRequests'>>();
  // どの連の申請を管理するか(前の画面から受け取る)
  const { renId } = route.params;

  // 表示中のタブ / 申請の一覧 / 申請者の名前(uidごと) / 読み込み中か / 承認・却下の処理中の申請ID
  const [tab, setTab] = useState<Tab>('pending');
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [applicantNames, setApplicantNames] = useState<Record<string, string>>({});
  // 申請者のアイコン画像(uidごと。未設定なら頭文字を出す)
  const [applicantIcons, setApplicantIcons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // 詳細を開いている申請と、その申請者のプロフィール・投稿動画・読み込み中か
  const [detailRequest, setDetailRequest] = useState<JoinRequest | null>(null);
  const [applicant, setApplicant] = useState<UserProfile | null>(null);
  const [applicantPosts, setApplicantPosts] = useState<PostDoc[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // 選んだタブの状態の申請をリアルタイム購読し、まだ読んでいない申請者の名前を取りに行く
  useEffect(() => {
    setLoading(true);
    return subscribeRenJoinRequests(
      renId,
      tab,
      (list) => {
        setRequests(list);
        setLoading(false);
        list.forEach((req) => {
          if (applicantNames[req.userId]) return;
          fetchUserProfile(req.userId)
            .then((profile) => {
              setApplicantNames((prev) => ({
                ...prev,
                [req.userId]: profile?.nickname || profile?.name || '不明なユーザー',
              }));
              const icon = profile?.icon;
              if (icon) setApplicantIcons((prev) => ({ ...prev, [req.userId]: icon }));
            })
            .catch(() => undefined);
        });
      },
      (error) => {
        console.error('参加リクエストの取得に失敗しました', error);
        setLoading(false);
        Alert.alert('エラー', '参加リクエストの取得に失敗しました。時間をおいて再度お試しください');
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renId, tab]);

  /** 申請者のプロフィール・直近の投稿を取得して詳細モーダルを開く */
  const openDetail = async (req: JoinRequest) => {
    setDetailRequest(req);
    setApplicant(null);
    setApplicantPosts([]);
    setLoadingDetail(true);
    try {
      setApplicant(await fetchUserProfile(req.userId));
      setApplicantPosts(await fetchPostsByUser(req.userId, 6));
    } catch (error) {
      console.error('申請者情報の取得に失敗しました', error);
    } finally {
      setLoadingDetail(false);
    }
  };

  /** 申請者の詳細ダイアログを閉じ、読み込んだ情報を消す */
  const closeDetail = () => {
    setDetailRequest(null);
    setApplicant(null);
    setApplicantPosts([]);
  };

  /** 却下は取り消せないので、確認してから実行する */
  const confirmReject = (req: JoinRequest) => {
    const name = applicantNames[req.userId] ?? 'この申請者';
    Alert.alert('申請を却下しますか？', `${name}さんの参加リクエストを却下します。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '却下する', style: 'destructive', onPress: () => handleDecision(req.id, 'reject') },
    ]);
  };

  /** 参加リクエストを承認/却下する(FN-05) */
  const handleDecision = async (requestId: string, action: 'approve' | 'reject') => {
    setProcessingId(requestId);
    try {
      await updateJoinRequestStatus(requestId, action);
      Alert.alert('完了', action === 'approve' ? '参加を承認しました' : '申請を却下しました');
      closeDetail();
    } catch (error: any) {
      if (error?.code === 'functions/failed-precondition') {
        Alert.alert('お知らせ', 'この申請はすでに処理されています');
      } else if (error?.code === 'functions/permission-denied') {
        Alert.alert('エラー', 'この連の管理者のみ操作できます');
      } else {
        Alert.alert('エラー', '処理に失敗しました');
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* ヘッダー(共通): 戻る・画面名・メニュー */}
      <ScreenHeader
        title="参加リクエスト管理"
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
      />

      {/* 未対応・承認済み・却下のタブ */}
      <View style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={[styles.tabItem, tab === t.key && styles.tabItemActive]} onPress={() => setTab(t.key)} activeOpacity={0.85}>
            <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 申請の一覧。読み込み中・0件の場合は案内を出す */}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {loading ? (
          <NarutoLoader size={22} color={colors.gold} style={{ marginTop: 40, alignSelf: 'center' }} />
        ) : requests.length === 0 ? (
          <Text style={styles.emptyText}>該当する申請はありません</Text>
        ) : (
          requests.map((req) => (
            // 申請1件分のカード: アイコン・名前・申請日・メッセージ・詳細へのリンクと、未対応なら下に承認・却下ボタン
            <View key={req.id} style={styles.card}>
              <View style={styles.cardHead}>
                <UserAvatar
                  size={44}
                  name={applicantNames[req.userId] ?? '・'}
                  iconUrl={applicantIcons[req.userId]}
                  charStyle={styles.avatarChar}
                />
                <View style={styles.cardHeadBody}>
                  <Text style={styles.cardName}>{applicantNames[req.userId] ?? '読み込み中…'}</Text>
                  {formatDate(req.createdAt) ? <Text style={styles.cardDate}>申請日 {formatDate(req.createdAt)}</Text> : null}
                </View>
              </View>
              {req.message ? (
                <Text style={styles.cardMessage} numberOfLines={3}>
                  {req.message}
                </Text>
              ) : null}
              <TouchableOpacity onPress={() => openDetail(req)} style={styles.detailLinkBtn} hitSlop={{ top: 6, bottom: 6 }}>
                <Text style={styles.detailLink}>プロフィール・投稿動画を見る ＞</Text>
              </TouchableOpacity>
              {tab === 'pending' && (
                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    disabled={processingId === req.id}
                    onPress={() => confirmReject(req)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.rejectBtnText}>却下</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.approveBtn}
                    disabled={processingId === req.id}
                    onPress={() => handleDecision(req.id, 'approve')}
                    activeOpacity={0.85}
                  >
                    {processingId === req.id ? <ActivityIndicator color={colors.textOnGold} size="small" /> : <Text style={styles.approveBtnText}>承認する</Text>}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* 申請者の詳細ダイアログ: 名前・申請メッセージ・投稿動画と、未対応なら承認・却下ボタン */}
      <Modal visible={!!detailRequest} animationType="slide" transparent onRequestClose={closeDetail}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>申請者の詳細</Text>
              <TouchableOpacity onPress={closeDetail} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X color={colors.textMuted} size={20} />
              </TouchableOpacity>
            </View>

            {loadingDetail ? (
              <NarutoLoader size={22} color={colors.gold} style={{ marginVertical: spacing.xl, alignSelf: 'center' }} />
            ) : (
              <ScrollView style={{ maxHeight: 420 }}>
                <View style={styles.profileRow}>
                  <UserIcon size={17} color={colors.gold} />
                  <Text style={styles.profileName}>{applicant?.nickname || applicant?.name || '不明なユーザー'}</Text>
                </View>
                {detailRequest?.message ? (
                  <View style={styles.messageBox}>
                    <MessageSquare size={14} color={colors.textMuted} />
                    <Text style={styles.messageBoxText}>{detailRequest.message}</Text>
                  </View>
                ) : null}

                {/* 申請者の直近の投稿動画を横に並べ、極め度を左下に重ねる */}
                <Text style={styles.sectionLabel}>投稿動画</Text>
                {applicantPosts.length === 0 ? (
                  <Text style={styles.noPostsText}>投稿された動画はありません</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {applicantPosts.map((p) => (
                      <View key={p.id} style={styles.postThumbWrapper}>
                        <VideoThumbnail uri={p.videoUrl} style={StyleSheet.absoluteFill} />
                        <Text style={styles.postScoreBadge}>{formatAiScoreShort(p.score)}</Text>
                      </View>
                    ))}
                  </ScrollView>
                )}

                {tab === 'pending' && detailRequest && (
                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.approveBtnLarge}
                      disabled={processingId === detailRequest.id}
                      onPress={() => handleDecision(detailRequest.id, 'approve')}
                      activeOpacity={0.85}
                    >
                      {processingId === detailRequest.id ? <ActivityIndicator color={colors.textOnGold} /> : <Text style={styles.approveBtnText}>承認する</Text>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.rejectBtnLarge}
                      disabled={processingId === detailRequest.id}
                      onPress={() => confirmReject(detailRequest)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.rejectBtnText}>却下する</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // 画面全体の背景と、戻るボタン・画面名を並べるヘッダー
  container: { flex: 1, backgroundColor: colors.indigoDeep },

  // 「未対応」「承認済み」等を切り替えるタブ
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.indigoLine },
  tabItem: { flex: 1, paddingVertical: spacing.md, alignItems: 'center' },
  tabItemActive: { borderBottomWidth: 2, borderBottomColor: colors.gold },
  tabLabel: { ...typography.bodyStrong, color: colors.textSecondary, fontSize: 13 },
  tabLabelActive: { color: colors.gold },

  // 申請一覧のスクロール部分と、0件のときの案内文
  list: { flex: 1, padding: spacing.lg },
  emptyText: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xl },
  // 申請1件分のカード。上にアイコン・名前・申請日、下に却下・承認ボタンを横に並べる
  card: {
    backgroundColor: colors.indigo,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.indigoLine,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  cardHeadBody: { flex: 1, marginLeft: spacing.md },
  avatarChar: { ...typography.bodyStrong, color: colors.gold, fontSize: 16 },
  // カードの中の申請者名・申請日・メッセージ・詳細へのリンク
  cardName: { ...typography.bodyStrong, color: colors.textPrimary, fontSize: 15 },
  cardDate: { ...typography.caption, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  cardMessage: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm },
  detailLinkBtn: { alignSelf: 'flex-start', marginTop: spacing.sm },
  detailLink: { ...typography.body, color: colors.gold, fontWeight: '700' },
  // 却下(枠線と朱色の文字)・承認(金色)のボタン。承認を右・広めにする
  cardActions: { flexDirection: 'row', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.indigoLine, gap: spacing.sm },
  approveBtn: { flex: 2, backgroundColor: colors.gold, paddingVertical: spacing.md, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  approveBtnText: { ...typography.button, color: colors.textOnGold, fontSize: 14 },
  rejectBtn: { flex: 1, borderWidth: 1, borderColor: colors.aka, paddingVertical: spacing.md, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  rejectBtnText: { ...typography.button, color: colors.aka, fontSize: 14 },

  // 申請者の詳細(プロフィール・直近の投稿)を見るモーダルの背景・カード
  modalOverlay: { flex: 1, backgroundColor: 'rgba(11,19,43,0.7)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.indigoDeep,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.indigoLine,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  // ダイアログの見出し・申請者名・申請メッセージの枠
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  modalTitle: { ...typography.headingSerif, color: colors.textPrimary },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  profileName: { marginLeft: spacing.sm, ...typography.bodyStrong, color: colors.textPrimary },
  messageBox: { flexDirection: 'row', backgroundColor: colors.indigoRaised, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.lg },
  messageBoxText: { marginLeft: spacing.sm, flex: 1, ...typography.caption, color: colors.textSecondary, lineHeight: 18 },
  // 投稿動画の見出しと、動画の小さなサムネイル(左下に極め度)
  sectionLabel: { ...typography.sectionLabel, color: colors.gold, marginBottom: spacing.sm },
  noPostsText: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.lg },
  postThumbWrapper: { width: 100, height: 100, borderRadius: radius.sm, backgroundColor: '#000', overflow: 'hidden', marginRight: spacing.sm },
  postScoreBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(11,19,43,0.8)',
    color: colors.gold,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  // ダイアログ下部の大きな承認・却下ボタン
  modalActions: { flexDirection: 'row', marginTop: spacing.xl },
  approveBtnLarge: { flex: 1, backgroundColor: colors.gold, paddingVertical: spacing.md, borderRadius: radius.sm, alignItems: 'center', marginRight: spacing.sm },
  rejectBtnLarge: { flex: 1, borderWidth: 1, borderColor: colors.aka, paddingVertical: spacing.md, borderRadius: radius.sm, alignItems: 'center', marginLeft: spacing.sm },
});
