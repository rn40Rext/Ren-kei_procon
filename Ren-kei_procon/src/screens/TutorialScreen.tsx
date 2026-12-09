/**
 * はじめての阿波踊り(チュートリアル)。spec 002-beginner-tutorial。
 * 踊ったことのない人が、お手本動画とポイントをステップごとに見て、
 * 最後にそのまま AI 採点(自主稽古・演舞解析)へ進めるようにする。
 * ステップの中身と動画は src/features/tutorial/steps.ts で管理する(動画が無いステップは「動画準備中」)。
 * 見終わったかどうかは端末に保存する(バックエンドは使わない)。
 */
import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { colors, radius, spacing, typography } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import RenkeiVideo from '../components/RenkeiVideo';
import { IconGeta, IconUchiwa } from '../components/awaIcons';
import { TUTORIAL_STEPS } from '../features/tutorial/steps';
import { isLast, nextIndex, prevIndex } from '../features/tutorial/stepNav';
import { markTutorialCompleted } from '../features/tutorial/progress';

export default function TutorialScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Tutorial'>>();
  const { width, height } = useWindowDimensions();
  // 今表示しているステップの番号(0始まり)。URLには持たないので、開き直すと1ステップ目から
  const [index, setIndex] = useState(0);
  const total = TUTORIAL_STEPS.length;
  const step = TUTORIAL_STEPS[index];
  const last = isLast(index, total);

  // メニューなどから開き直したときは、いつも1ステップ目から見せる(AC-2)。
  // メニューは開いている画面へ戻る動き(pop)なので、前回の続きのステップが残らないようにする
  useFocusEffect(
    useCallback(() => {
      setIndex(0);
    }, []),
  );

  // 最後のステップまで来たら「見終わった」を端末に記録する(ホームのカードを出さなくなる)
  useEffect(() => {
    if (last) markTutorialCompleted();
  }, [last]);

  // 動画枠の高さ。縦撮りでも横撮りでも収まるよう、画面の大きさに合わせて決める
  const videoH = Math.min(Math.round(width * 0.75), Math.round(height * 0.42), 360);

  return (
    <SafeAreaView style={styles.container}>
      {/* ヘッダー(共通): 提灯の飾り・戻る・画面名と注釈・メニュー */}
      <ScreenHeader
        title="はじめての阿波踊り"
        note="お手本を見て、真似してみよう"
        garland
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
      />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* 何ステップ目かと、ステップの点(今いるところは金) */}
        <View style={styles.progressRow}>
          <Text style={styles.progressText}>
            ステップ {index + 1} / 全 {total}
          </Text>
          <View style={styles.dots}>
            {TUTORIAL_STEPS.map((s, i) => (
              <View key={s.id} style={[styles.dot, i === index && styles.dotActive, i < index && styles.dotDone]} />
            ))}
          </View>
        </View>

        {/* お手本動画。未設定のステップは「動画準備中」の枠を出す(プレイヤーは作らない) */}
        {step.video !== null ? (
          <RenkeiVideo
            key={step.id}
            uri={step.video}
            style={[styles.video, { height: videoH }]}
            contentFit="contain"
            nativeControls
            loop
          />
        ) : (
          <View style={[styles.video, styles.videoPending, { height: videoH }]}>
            <IconUchiwa size={40} color={colors.gold} />
            <Text style={styles.videoPendingText}>お手本動画は準備中です</Text>
          </View>
        )}

        {/* ステップの題名とポイント */}
        <Text style={styles.stepTitle}>{step.title}</Text>
        <View style={styles.points}>
          {step.points.map((p) => (
            <View key={p} style={styles.pointRow}>
              <View style={styles.pointMark} />
              <Text style={styles.pointText}>{p}</Text>
            </View>
          ))}
        </View>

        {/* 最後のステップ: AI採点へ進む大きなボタンと、その次にできること */}
        {last ? (
          <View style={styles.finish}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => navigation.navigate('Scoring', undefined, { pop: true })}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <IconGeta size={18} color={colors.textOnAka} />
              <Text style={styles.ctaText}>　AI採点で踊ってみる</Text>
            </TouchableOpacity>

            <Text style={styles.nextLabel}>次にできること</Text>
            <View style={styles.nextCard}>
              <Text style={styles.nextTitle}>① 演舞を交流広場に投稿する</Text>
              <Text style={styles.nextText}>採点が終わったら、解析結果の画面の「交流広場へ投稿」から、みんなに見てもらえます。</Text>
            </View>
            <View style={styles.nextCard}>
              <Text style={styles.nextTitle}>② 師匠からのチャレンジに挑戦する</Text>
              <Text style={styles.nextText}>ホームの「師匠からのチャレンジ」で、連の師匠が出したお題のお手本に挑戦できます。</Text>
              <TouchableOpacity style={styles.homeBtn} onPress={() => navigation.navigate('Home', undefined, { pop: true })} activeOpacity={0.85}>
                <Text style={styles.homeBtnText}>ホームへ</Text>
                <ChevronRight size={16} color={colors.gold} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* 下部の前へ/次へ。1ステップ目の「前へ」は押せない。最後のステップでは「次へ」を出さない */}
      <View style={styles.navBar}>
        <TouchableOpacity
          style={[styles.navBtn, index === 0 && styles.navBtnDisabled]}
          onPress={() => setIndex(prevIndex(index))}
          disabled={index === 0}
          activeOpacity={0.85}
          accessibilityLabel="前のステップ"
        >
          <ChevronLeft size={18} color={index === 0 ? colors.textMuted : colors.gold} />
          <Text style={[styles.navBtnText, index === 0 && styles.navBtnTextDisabled]}>前へ</Text>
        </TouchableOpacity>
        {last ? (
          <View style={styles.navSpacer} />
        ) : (
          <TouchableOpacity
            style={[styles.navBtn, styles.navBtnNext]}
            onPress={() => setIndex(nextIndex(index, total))}
            activeOpacity={0.85}
            accessibilityLabel="次のステップ"
          >
            <Text style={styles.navBtnNextText}>次へ</Text>
            <ChevronRight size={18} color={colors.textOnGold} />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // 画面全体の背景(深藍)と、スクロール部分の余白
  container: { flex: 1, backgroundColor: colors.indigoDeep },
  body: { padding: spacing.lg, paddingBottom: spacing.xxl },

  // 「ステップ ◯ / 全 ◯」と点
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  progressText: { ...typography.bodyStrong, color: colors.gold },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.indigoRaised },
  dotActive: { backgroundColor: colors.gold, width: 22 },
  dotDone: { backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.gold },

  // お手本動画の枠と、準備中の枠
  video: { width: '100%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.indigo },
  videoPending: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.indigoLine },
  videoPendingText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm },

  // ステップの題名(明朝)とポイントの箇条書き(金の菱形の印)
  stepTitle: { ...typography.titleSerif, color: colors.textPrimary, marginTop: spacing.xl, marginBottom: spacing.md },
  points: { gap: spacing.md },
  pointRow: { flexDirection: 'row', alignItems: 'flex-start' },
  pointMark: { width: 8, height: 8, backgroundColor: colors.gold, transform: [{ rotate: '45deg' }], marginTop: 7, marginRight: spacing.md },
  pointText: { ...typography.body, fontSize: 15, lineHeight: 24, color: colors.textPrimary, flex: 1 },

  // 最後のステップ: 茜色の大きなボタンと「次にできること」のカード
  finish: { marginTop: spacing.xl },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.aka,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
  },
  ctaText: { ...typography.button, fontSize: 16, color: colors.textOnAka },
  nextLabel: { ...typography.sectionLabel, fontSize: 12, color: colors.gold, marginTop: spacing.xl, marginBottom: spacing.sm },
  nextCard: {
    backgroundColor: colors.indigo,
    borderWidth: 1,
    borderColor: colors.indigoLine,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  nextTitle: { ...typography.headingSerif, color: colors.textPrimary },
  nextText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  homeBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: spacing.sm, paddingVertical: spacing.xs },
  homeBtnText: { ...typography.button, color: colors.gold },

  // 画面下に固定した前へ/次へ
  navBar: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.indigoLine,
    backgroundColor: colors.indigoDeep,
  },
  navBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  navBtnDisabled: { borderColor: colors.indigoLine },
  navBtnText: { ...typography.button, fontSize: 14, color: colors.gold, marginLeft: 4 },
  navBtnTextDisabled: { color: colors.textMuted },
  navBtnNext: { backgroundColor: colors.gold },
  navBtnNextText: { ...typography.button, fontSize: 14, color: colors.textOnGold, marginRight: 4 },
  navSpacer: { flex: 1 },
});
