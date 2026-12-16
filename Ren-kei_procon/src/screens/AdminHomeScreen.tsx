/**
 * 連の管理ホーム。管理者として所属する連を切り替えつつ、各管理機能へ遷移する。
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { ClipboardList, Bell, Video, ChevronLeft, ChevronRight, Users, Megaphone, CalendarDays, Flag } from 'lucide-react-native';
import { colors, spacing, radius, typography } from '../theme';
import { NarutoLoader } from '../components/motifs';
import { IconTaiko } from '../components/awaIcons';
import ScreenHeader from '../components/ScreenHeader';
import { subscribePendingJoinRequestCount } from '../repositories/joinRequests';
import { subscribeUnreadNotificationCount } from '../repositories/notifications';
import { useAdminRens } from '../hooks/useAdminRens';
import { useAuth } from '../hooks/useAuth';

/** 連の管理者向けのホーム画面。未対応の申請数・未読通知と、各管理画面への入口をまとめる */
export default function AdminHomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'AdminHome'>>();
  const { uid } = useAuth();
  // 自分が管理者を務める連の一覧 / 表示中の連 / 未対応の参加申請の数 / 未読通知の数
  const { adminRens, loading } = useAdminRens();
  const [selectedRenId, setSelectedRenId] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // 未読通知の数をリアルタイム購読する
  useEffect(() => {
    if (!uid) return;
    return subscribeUnreadNotificationCount(uid, setUnreadNotifications, (e) =>
      console.error('未読通知件数の取得に失敗しました', e),
    );
  }, [uid]);

  // 表示する連がまだ決まっていなければ、一覧の先頭の連を選ぶ
  useEffect(() => {
    if (!selectedRenId && adminRens.length > 0) {
      setSelectedRenId(adminRens[0].renId);
    }
  }, [adminRens, selectedRenId]);

  // 表示中の連の、未対応の参加申請の数をリアルタイム購読する
  useEffect(() => {
    if (!selectedRenId) return;
    return subscribePendingJoinRequestCount(selectedRenId, setPendingCount, (e) =>
      console.error('未対応の参加リクエスト件数の取得に失敗しました', e),
    );
  }, [selectedRenId]);

  // 管理している連を読み込んでいる間はくるくるだけを出す
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <NarutoLoader size={26} color={colors.gold} style={{ marginTop: 60, alignSelf: 'center' }} />
      </SafeAreaView>
    );
  }

  // 管理者を務める連がない場合は、その旨と戻るボタンだけを出す
  if (adminRens.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyWrap}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <ChevronLeft color={colors.gold} size={22} />
            <Text style={styles.backBtnText}>戻る</Text>
          </TouchableOpacity>
          <IconTaiko size={36} color={colors.gold} />
          <Text style={styles.emptyText}>管理者として所属している連がありません</Text>
        </View>
      </SafeAreaView>
    );
  }

  // 表示中の連(見つからなければ一覧の先頭)
  const selectedRen = adminRens.find((r) => r.renId === selectedRenId) ?? adminRens[0];
  const renId = selectedRen.renId;

  /** 管理メニューの項目(行き先・名前・ひとこと説明・アイコン・件数バッジ) */
  const menu: { key: string; label: string; note: string; Icon: typeof Video; onPress: () => void; badge?: number }[] = [
    { key: 'join', label: '参加リクエスト', note: '申請を承認・却下する', Icon: ClipboardList, onPress: () => navigation.navigate('ManageJoinRequests', { renId }), badge: pendingCount },
    { key: 'members', label: 'メンバー', note: '役割の変更・除名', Icon: Users, onPress: () => navigation.navigate('MemberManagement', { renId }) },
    { key: 'posts', label: '投稿一覧', note: '演舞を見てアドバイス', Icon: Video, onPress: () => navigation.navigate('ManagePosts', { renId }) },
    { key: 'challenges', label: 'チャレンジ', note: 'お題を出題する', Icon: Flag, onPress: () => navigation.navigate('ManageChallenges', { renId }) },
    { key: 'announcements', label: 'お知らせ', note: 'メンバーへ連絡する', Icon: Megaphone, onPress: () => navigation.navigate('ManageAnnouncements', { renId }) },
    { key: 'activities', label: '活動情報', note: '稽古日程・連の基本情報', Icon: CalendarDays, onPress: () => navigation.navigate('ManageActivities', { renId }) },
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* ヘッダー(共通): 提灯の飾り・戻る・画面名・メニュー */}
      <ScreenHeader
        title="連の管理"
        note="連長・管理者のための稽古場"
        garland
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
      />

      {/* 管理している連が複数あるときだけ、横スクロールで連を切り替えるタブを出す */}
      {adminRens.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcher} contentContainerStyle={styles.switcherContent}>
          {adminRens.map((r) => (
            <TouchableOpacity
              key={r.renId}
              style={[styles.switcherPill, r.renId === selectedRen.renId && styles.switcherPillActive]}
              onPress={() => setSelectedRenId(r.renId)}
              activeOpacity={0.85}
            >
              <Text style={[styles.switcherText, r.renId === selectedRen.renId && styles.switcherTextActive]}>{r.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 表示中の連の名前(太鼓の印と明朝体) */}
        <View style={styles.renNameRow}>
          <IconTaiko size={22} color={colors.gold} />
          <Text style={styles.renName} numberOfLines={2}>{selectedRen.name}</Text>
        </View>

        {/* 対応が必要なこと。未対応の参加リクエストがあるときは茜色の枠で目立たせる */}
        <TouchableOpacity
          style={[styles.actionCard, pendingCount > 0 && styles.actionCardHot]}
          onPress={() => navigation.navigate('ManageJoinRequests', { renId })}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <ClipboardList size={22} color={pendingCount > 0 ? colors.aka : colors.gold} />
          <View style={styles.actionBody}>
            <Text style={styles.actionTitle}>
              {pendingCount > 0 ? `参加リクエストが ${pendingCount} 件届いています` : '未対応の参加リクエストはありません'}
            </Text>
            {pendingCount > 0 ? <Text style={styles.actionNote}>押して申請者を確認する</Text> : null}
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* 未読通知の数。タップで通知一覧へ */}
        <TouchableOpacity style={styles.noticeRow} onPress={() => navigation.navigate('Notifications')} activeOpacity={0.85}>
          <Bell size={18} color={unreadNotifications > 0 ? colors.gold : colors.textSecondary} />
          <Text style={styles.noticeText}>
            {unreadNotifications > 0 ? `未読の通知が ${unreadNotifications} 件あります` : '新しい通知はありません'}
          </Text>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* 管理メニュー: 2列の札(アイコン・名前・ひとこと説明)。参加リクエストは未対応の件数を右上に出す */}
        <Text style={styles.sectionLabel}>管理メニュー</Text>
        <View style={styles.grid}>
          {menu.map(({ key, label, note, Icon, onPress, badge }) => (
            <TouchableOpacity key={key} style={styles.tile} onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={label}>
              <View style={styles.tileHead}>
                <Icon size={22} color={colors.gold} />
                {badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.tileLabel}>{label}</Text>
              <Text style={styles.tileNote}>{note}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // 画面全体の背景
  container: { flex: 1, backgroundColor: colors.indigoDeep },

  // 管理している連が複数あるときに出す、横スクロールの連切り替えタブ
  switcher: { flexGrow: 0, borderBottomWidth: 1, borderColor: colors.indigoLine },
  switcherContent: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  // 丸いピル形のタブ1つ。選択中は金色で塗りつぶす
  switcherPill: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.indigoRaised, marginRight: spacing.sm },
  switcherPillActive: { backgroundColor: colors.gold },
  switcherText: { ...typography.body, color: colors.textSecondary },
  switcherTextActive: { color: colors.textOnGold, fontWeight: '700' },

  // スクロール部分の余白と、表示中の連の名前(大きめの明朝体)
  content: { padding: spacing.lg },
  renNameRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  renName: { ...typography.titleSerif, color: colors.textPrimary, marginLeft: spacing.sm, flex: 1 },

  // 対応が必要なことのカード。未対応があるときは茜色の枠と淡い下地にする
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.indigo,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.indigoLine,
    marginBottom: spacing.sm,
  },
  actionCardHot: { borderColor: colors.aka, backgroundColor: colors.akaSoft },
  actionBody: { flex: 1, marginLeft: spacing.md },
  actionTitle: { ...typography.bodyStrong, color: colors.textPrimary, fontSize: 14 },
  actionNote: { ...typography.body, color: colors.textSecondary, marginTop: 2 },

  // 未読通知の行
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.indigoLine,
    marginBottom: spacing.xl,
  },
  noticeText: { flex: 1, marginLeft: spacing.sm, ...typography.body, color: colors.textSecondary },

  // 管理メニューの見出しと、2列に並べる札
  sectionLabel: { ...typography.sectionLabel, fontSize: 11, color: colors.gold, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: {
    width: '48.5%',
    minHeight: 104,
    backgroundColor: colors.indigo,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.indigoLine,
    borderTopWidth: 2,
    borderTopColor: colors.gold,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  tileHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  tileLabel: { ...typography.headingSerif, color: colors.textPrimary },
  tileNote: { ...typography.caption, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  // 件数バッジ(茜色の丸)
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.aka, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.textOnAka, fontSize: 12, fontWeight: '700' },

  // 管理する連がないときの表示。中央に案内文、左上に戻るボタンを置く
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  backBtn: { flexDirection: 'row', alignItems: 'center', position: 'absolute', top: spacing.xl, left: spacing.lg },
  backBtnText: { ...typography.body, color: colors.gold, fontWeight: '700', marginLeft: 4 },
  emptyText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.md, textAlign: 'center' },
});
