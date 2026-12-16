import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useVideoPlayer, VideoView, VideoContentFit, VideoSource } from 'expo-video';

/**
 * expo-av の <Video> 置き換え。
 * expo-av は SDK 54 で非推奨・SDK 57 で除外されたため、expo-video に移行している。
 * useVideoPlayer はフックなので、リスト内で使う場合はこのコンポーネント単位でマウントする。
 */
export default function RenkeiVideo({
  uri,
  style,
  contentFit = 'cover',
  autoPlay = false,
  loop = false,
  muted = true,
  nativeControls = false,
}: {
  /** 動画のURL。アプリに同梱した動画なら require() の戻り値(数値)も渡せる */
  uri: VideoSource;
  style?: StyleProp<ViewStyle>;
  contentFit?: VideoContentFit;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  nativeControls?: boolean;
}) {
  // 動画プレイヤーを作り、ループ・消音の初期設定を行う
  const player = useVideoPlayer(uri, (p) => {
    p.loop = loop;
    p.muted = muted;
  });

  // 自動再生は、画面に動画が置かれた後で始める。
  // Web版の expo-video は、プレイヤーを作った直後(まだ <video> が無いとき)に play() しても何も起きないため
  useEffect(() => {
    if (autoPlay) player.play();
  }, [player, autoPlay]);

  return (
    <VideoView
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls={nativeControls}
      // iPhone の Safari で、全画面に切り替わらず画面の中で再生する
      playsInline
    />
  );
}
