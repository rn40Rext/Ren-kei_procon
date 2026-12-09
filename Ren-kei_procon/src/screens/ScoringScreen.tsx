import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, SafeAreaView } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { Footprints, Hand, User } from 'lucide-react-native';
import ScreenHeader from '../components/ScreenHeader';
import { categoryIcon } from '../components/awaIcons';
import { colors, spacing, radius, typography, lexicon } from '../theme';

/** 踊りの型(男踊り/女踊り)と、重点的に採点する部位(足/手/全体) */
type DanceType = "male" | "female";
type ScorePart = "feet" | "hands" | "whole";

/** この画面で使う画面遷移の型 */
type AnalysisScreenNavigationProp =
  NativeStackNavigationProp<RootStackParamList, 'Scoring'>;

/** 踊りの型の選択肢(表示名と短い説明) */
const DANCE_OPTIONS: { key: DanceType; label: string; note: string }[] = [
  { key: 'male', label: '男踊り', note: '腰を落とし地を踏む力強い型' },
  { key: 'female', label: '女踊り', note: '爪先立ちで流れる優美な型' },
];

/** 重点部位の選択肢(表示名・何を見るか・アイコン) */
const PART_OPTIONS: { key: ScorePart; label: string; note: string; Icon: typeof Footprints }[] = [
  { key: 'feet', label: '足捌き', note: '接地・踵の浮き沈み・体重移動', Icon: Footprints },
  { key: 'hands', label: '手・団扇', note: '肘の高さ・指先・返しの角度', Icon: Hand },
  { key: 'whole', label: '全体の調和', note: '上体のぶれ・二拍子との一致', Icon: User },
];

/** U-02の前段。踊りの型(男踊り/女踊り)と重点部位を選び、CameraScreenへ渡す */
export default function AnalysisScreen() {
  // 選んだ踊りの型と重点部位(未選択なら null)
  const [danceType, setDanceType] = useState<DanceType | null>(null);
  const [scorePart, setScorePart] = useState<ScorePart | null>(null);

  const navigation = useNavigation<AnalysisScreenNavigationProp>();
  // 師匠からのチャレンジの「自分の演舞で挑戦する」から来たときのお題(撮影・解析結果まで引き継ぐ)
  const route = useRoute<RouteProp<RootStackParamList, 'Scoring'>>();
  const challengeId = route.params?.challengeId;
  const challengeTitle = route.params?.challengeTitle;
  // 両方選んだら撮影へ進める
  const ready = danceType !== null && scorePart !== null;

  return (
    <SafeAreaView style={styles.container}>
      {/* ヘッダー(共通): 画面名と注釈・メニュー */}
      <ScreenHeader title="自主稽古・演舞解析" note={`踊りを撮って、${lexicon.aiAdvice}を受ける`} garland />

      {/* 踊り方が分からない人向けに、チュートリアルへの案内を出す */}
      <TouchableOpacity style={styles.tutorialLink} onPress={() => navigation.navigate('Tutorial')} activeOpacity={0.85}>
        <Text style={styles.tutorialLinkText}>はじめての方は　踊り方をお手本で見る ›</Text>
      </TouchableOpacity>

      {/* チャレンジへの挑戦として採点するときは、どのお題かを出しておく */}
      {challengeId ? (
        <View style={styles.challengeBanner}>
          <Text style={styles.challengeBannerLabel}>チャレンジに挑戦中</Text>
          <Text style={styles.challengeBannerTitle} numberOfLines={2}>「{challengeTitle ?? 'お題'}」</Text>
          <Text style={styles.challengeBannerNote}>採点した演舞は、このお題の「挑戦した人の演舞」に投稿できます</Text>
        </View>
      ) : null}

      {/* 進み具合: ①踊りの型 → ②見てほしい所 → ③撮影。選び終わった段は金色になる */}
      <View style={styles.stepper}>
        {[
          { n: 1, label: '踊りの型', done: danceType !== null },
          { n: 2, label: '見てほしい所', done: scorePart !== null },
          { n: 3, label: '撮影', done: false },
        ].map((st, i) => (
          <React.Fragment key={st.n}>
            {i > 0 ? <View style={[styles.stepLine, st.done || (i === 2 && ready) ? styles.stepLineOn : null]} /> : null}
            <View style={styles.stepItem}>
              <View style={[styles.stepNum, st.done && styles.stepNumDone, i === 2 && ready && styles.stepNumNext]}>
                <Text style={[styles.stepNumText, (st.done || (i === 2 && ready)) && styles.stepNumTextOn]}>{st.n}</Text>
              </View>
              <Text style={[styles.stepLabel, st.done && styles.stepLabelDone]}>{st.label}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ① 踊りの型: 男踊り・女踊りを大きな札で横に並べる */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionNum}>一</Text>
          <Text style={styles.sectionTitle}>踊りの型を選ぶ</Text>
        </View>
        <View style={styles.danceRow}>
          {DANCE_OPTIONS.map((d) => {
            const active = danceType === d.key;
            const DanceIcon = categoryIcon(d.key === 'male' ? '男踊り' : '女踊り');
            return (
              <TouchableOpacity
                key={d.key}
                onPress={() => setDanceType(d.key)}
                style={[styles.danceTile, active && styles.tileActive]}
                activeOpacity={0.85}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                {active ? <View style={styles.checkMark}><Text style={styles.checkMarkText}>✓</Text></View> : null}
                <DanceIcon size={44} color={active ? colors.gold : colors.textSecondary} />
                <Text style={[styles.danceLabel, active && styles.labelActive]}>{d.label}</Text>
                <Text style={styles.tileNote}>{d.note}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ② 見てほしい所: 足・手・全体を3つの札で横に並べる */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionNum}>二</Text>
          <Text style={styles.sectionTitle}>重点的に見てほしい所</Text>
        </View>
        <View style={styles.partRow}>
          {PART_OPTIONS.map(({ key, label, note, Icon }) => {
            const active = scorePart === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setScorePart(key)}
                style={[styles.partTile, active && styles.tileActive]}
                activeOpacity={0.85}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                {active ? <View style={styles.checkMark}><Text style={styles.checkMarkText}>✓</Text></View> : null}
                <Icon size={28} color={active ? colors.gold : colors.textSecondary} />
                <Text style={[styles.partLabel, active && styles.labelActive]}>{label}</Text>
                <Text style={styles.partNote}>{note}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* ③ 画面下に固定した撮影ボタン。型と重点を両方選ぶまで押せない。選んだ値を撮影画面に渡す */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          disabled={!ready}
          style={[styles.nextButton, !ready && styles.nextButtonDisabled]}
          onPress={() => {
            if (danceType === null || scorePart === null) return;
            navigation.navigate('Camera', { danceType, scorePart, challengeId, challengeTitle });
          }}
          activeOpacity={0.85}
        >
          <Text style={[styles.nextButtonText, !ready && styles.nextButtonTextDisabled]}>
            {ready ? '演舞を撮影する' : danceType === null ? '① 踊りの型を選んでください' : '② 見てほしい所を選んでください'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // 画面全体の背景と、アイコン・画面名・説明を並べるヘッダー
  container: { flex: 1, backgroundColor: colors.indigoDeep },
  // チャレンジに挑戦中であることを示す帯(朱色の枠)
  // チュートリアルへの案内の帯(薄い金色の背景。リクエスト画面の「連を探す」帯と同じ見た目)
  tutorialLink: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.goldSoft,
    borderBottomWidth: 1,
    borderColor: colors.indigoLine,
  },
  tutorialLinkText: { ...typography.body, color: colors.gold, fontWeight: '700', textAlign: 'center' },
  challengeBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.aka,
    backgroundColor: colors.akaSoft,
  },
  challengeBannerLabel: { ...typography.sectionLabel, color: colors.aka },
  challengeBannerTitle: { ...typography.bodyStrong, color: colors.textPrimary, marginTop: 4 },
  challengeBannerNote: { ...typography.caption, fontSize: 12, color: colors.textSecondary, marginTop: 4 },

  // 進み具合(①〜③の丸と線)
  stepper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  stepItem: { alignItems: 'center', width: 84 },
  stepNum: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  stepNumDone: { backgroundColor: colors.gold, borderColor: colors.gold },
  stepNumNext: { backgroundColor: colors.aka, borderColor: colors.aka },
  stepNumText: { ...typography.bodyStrong, color: colors.textMuted },
  stepNumTextOn: { color: colors.indigoDeep },
  stepLabel: { ...typography.caption, fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  stepLabelDone: { color: colors.gold, fontWeight: '700' },
  stepLine: { height: 2, flex: 1, maxWidth: 48, backgroundColor: colors.indigoRaised, marginTop: 14 },
  stepLineOn: { backgroundColor: colors.gold },

  // スクロール部分の余白と、セクション見出し(漢数字の札 + 明朝の見出し)
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.md },
  sectionNum: {
    ...typography.headingSerif,
    color: colors.textOnAka,
    backgroundColor: colors.aka,
    width: 28,
    height: 28,
    lineHeight: 28,
    textAlign: 'center',
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginRight: spacing.sm,
  },
  sectionTitle: { ...typography.titleSerif, fontSize: 18, color: colors.textPrimary },

  // 選択の札(踊りの型は2枚、見てほしい所は3枚を横に並べる)。選ぶと金の枠と右上の✓
  danceRow: { flexDirection: 'row', gap: spacing.md },
  danceTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.indigoLine,
    backgroundColor: colors.indigo,
  },
  partRow: { flexDirection: 'row', gap: spacing.sm },
  partTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.indigoLine,
    backgroundColor: colors.indigo,
  },
  tileActive: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  danceLabel: { ...typography.titleSerif, color: colors.textPrimary, marginTop: spacing.sm },
  partLabel: { ...typography.headingSerif, color: colors.textPrimary, marginTop: spacing.sm },
  labelActive: { color: colors.gold },
  tileNote: { ...typography.caption, fontSize: 12, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },
  partNote: { ...typography.caption, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },
  checkMark: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  checkMarkText: { color: colors.indigoDeep, fontSize: 13, fontWeight: '700' },

  // 画面下に固定した「演舞を撮影する」ボタン(茜色)。両方選ぶまでは沈んだ色で押せない
  bottomBar: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.indigoLine, backgroundColor: colors.indigoDeep },
  nextButton: { backgroundColor: colors.aka, paddingVertical: spacing.lg, borderRadius: radius.md, alignItems: 'center' },
  nextButtonDisabled: { backgroundColor: colors.indigoRaised },
  nextButtonText: { ...typography.button, color: colors.textOnAka, fontSize: 16 },
  nextButtonTextDisabled: { color: colors.textSecondary, fontSize: 14 },
});
