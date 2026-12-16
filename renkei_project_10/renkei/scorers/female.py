"""女踊り特有の採点軸（暫定）。

さゝゆり連の女踊り・男踊りの熟練者映像を同じ方法で測り比べ、
はっきり差が出た点を軸にした（2026-12-13）。閾値は profiles.SASAYURI_FEMALE。
指導者への聞き取りで裏付けたものではないため、すべて暫定値として扱う。

  - 上体の起こし: 女踊りは上体をほぼ垂直に保つ
      上体の傾き 正面 6.7 度 / 横 8.5 度（男踊り 22.9 度 / 17.8 度）
  - 膝の曲げ具合: 女踊りは膝を「軽く」曲げる。深ければ良いわけではない
      膝屈曲角 正面 141.9 度 / 横 141.1 度（男踊り 128.2 度 / 115.9 度）
      男踊りの「腰の低さ」（低いほど高得点）は聞き取りが男踊りのものなので、
      女踊りでは基準に近いほど高得点（両側）にする。
"""
from __future__ import annotations

import numpy as np

from ..features import knee_flexion
from ..landmarks import Lm, PoseSequence
from .base import Part, ScoreResult, Scorer, linear_map, unmeasured


def torso_lean_deg(seq: PoseSequence) -> np.ndarray:
    """上体の傾き[度]の時系列。腰の中点から肩の中点へのベクトルが鉛直からなす角。

    ワールド座標で測るので、正面からの映像でも前傾が分かる
    （画像座標の傾きでは、正面からだと前後の傾きが見えない）。
    前後・左右どちらへの傾きも含めた角度にして、撮影角度に依らない値にする
    （実測: 女踊り 正面 6.7 度 / 横 8.5 度と、視点が変わってもほぼ同じ）。
    y 軸の向きに依らないよう、鉛直成分は絶対値で扱う。
    """
    sh = 0.5 * (seq.joint(Lm.L_SHOULDER) + seq.joint(Lm.R_SHOULDER))
    hp = 0.5 * (seq.joint(Lm.L_HIP) + seq.joint(Lm.R_HIP))
    t = sh - hp
    horizontal = np.hypot(t[:, 0], t[:, 2])
    return np.degrees(np.arctan2(horizontal, np.abs(t[:, 1])))


class TorsoUprightScorer(Scorer):
    """上体の起こし（女踊り）。上体を前に倒さず、まっすぐ保てているか。"""

    axis = "上体の起こし"
    part = Part.UPPER

    def __init__(self, profile=None):
        from ..profiles import SASAYURI_FEMALE
        self.profile = profile or SASAYURI_FEMALE
        self.FULL_MARK_DEG = self.profile.get("torso_lean_full", 8.0)
        self.ZERO_MARK_DEG = self.profile.get("torso_lean_zero", 20.0)

    def score(self, seq: PoseSequence) -> ScoreResult:
        lean = torso_lean_deg(seq)
        med = float(np.nanmedian(lean)) if np.isfinite(lean).any() else float("nan")
        if not np.isfinite(med):
            return unmeasured(self.axis, "肩と腰の位置を検出できませんでした。",
                              {"torso_lean_deg": None}, self.part)

        s = linear_map(med, self.ZERO_MARK_DEG, self.FULL_MARK_DEG)
        if s >= 70:
            msg = "上体がまっすぐ起きています。"
        elif s >= 40:
            msg = ("この連の女踊りに比べると上体が前に傾いています。"
                   "背筋を伸ばしましょう。")
        else:
            msg = ("上体が大きく前に倒れています。"
                   "女踊りは上体を起こし、背筋を伸ばして踊ります。")
        return ScoreResult(self.axis, s, msg,
                           {"torso_lean_deg": round(med, 1),
                            "target_max": self.FULL_MARK_DEG}, self.part)


class KneeBendScorer(Scorer):
    """膝の曲げ具合（女踊り）。基準の角度に近いほど高得点（深すぎても浅すぎても減点）。"""

    axis = "膝の曲げ具合"
    part = Part.LOWER

    def __init__(self, profile=None):
        from ..profiles import SASAYURI_FEMALE
        self.profile = profile or SASAYURI_FEMALE
        self.TARGET = self.profile.get("knee_target", 141.5)
        self.FULL_BAND = self.profile.get("knee_band", 10.0)
        self.ZERO_DEV = self.profile.get("knee_zero_dev", 33.5)

    def score(self, seq: PoseSequence) -> ScoreResult:
        angles = np.nanmean([knee_flexion(seq, "L"), knee_flexion(seq, "R")], axis=0)
        if not np.isfinite(angles).any():
            return unmeasured(self.axis, "膝を検出できませんでした。全身が映っているか確認してください。",
                              {"mean_knee_angle_deg": None}, self.part)
        mean_angle = float(np.nanmean(angles))
        dev = abs(mean_angle - self.TARGET)
        s = linear_map(dev, self.ZERO_DEV, self.FULL_BAND)

        if s >= 70:
            msg = "膝の曲げ具合が基準に近いです。"
        elif mean_angle > self.TARGET:
            msg = ("この連の女踊りに比べると膝が伸びています。"
                   "膝を軽く曲げて踊りましょう。")
        else:
            msg = ("この連の女踊りに比べると腰を落としすぎています。"
                   "膝は軽く曲げる程度にしましょう。")
        return ScoreResult(self.axis, s, msg,
                           {"mean_knee_angle_deg": round(mean_angle, 1),
                            "target": self.TARGET}, self.part)
