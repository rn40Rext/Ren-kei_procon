/**
 * 練習セッションの集計(docs/design/ai-basic-motion.md 2章の [7])。
 *
 * クライアントはスコアを確定しない。ルール別の成功回数・保持率・実測値を
 * 集めて FN-01 finalizeBasicAnalysis へ送り、totalScore はサーバが算出する
 * (仕様書 10.3 / 3.2、#20)。ここで作る payload は
 * functions/src/analysis/finalizeBasicAnalysis.ts の Request と同形。
 */
import { RhythmEstimate } from "./rhythm";
import { RuleEvaluator, goodRangeOf } from "./ruleEngine";
import { DanceType, MetricValues, RuleEvent, ScorePart } from "./types";
import { GameScoreState } from "./gameScore";

export type { ScorePart };

/**
 * 維持率型の項目(保持時間の割合で採点する。functions/src/analysis/score.ts の holdScore)。
 * 女踊りの HIP_LOW_F などは scoreAs でこの ID になる。
 */
export const HOLD_RULE_IDS: ReadonlySet<string> = new Set(["HIP_LOW", "BASE_POSTURE"]);

export type RuleMetricSummary = {
  attempts: number;
  greatCount: number;
  goodCount: number;
  missCount: number;
  /** 条件を満たしていた時間の割合(HIP_LOW 等の維持系) */
  holdRatio?: number;
  /** 判定に使った値の平均 */
  meanValue?: number;
};

export type FinalizeRequest = {
  videoId: string;
  clientRequestId: string;
  analysisVersion: string;
  danceType: DanceType;
  scorePart: ScorePart;
  events: { ruleId: string; grade: RuleEvent["grade"]; timestampMs: number; value: number }[];
  metrics: Record<string, RuleMetricSummary>;
  rhythm?: { userBpm: number; baseBpm: number };
  gameScore: number;
  maxCombo?: number;
  durationMs: number;
};

/** FN-01 の events 上限(docs/design/api-functions.md)。超えた分は間引く */
export const MAX_EVENTS = 5000;

type HoldTracker = { inRange: number; total: number; sum: number; n: number };

/** 判定イベント・保持率・リズムを集計し、FN-01へ送るpayloadを組み立てる */
export class SessionAggregator {
  private events: RuleEvent[] = [];
  private hold = new Map<string, HoldTracker>();
  private startMs: number | null = null;
  private lastMs: number | null = null;
  private lastRhythm: RhythmEstimate | null = null;
  private rhythmSamples: { bpm: number; score: number }[] = [];

  constructor(private readonly analysisVersion: string) {}

  /** 集計状態を初期化する */
  reset(): void {
    this.events = [];
    this.hold.clear();
    this.startMs = null;
    this.lastMs = null;
    this.lastRhythm = null;
    this.rhythmSamples = [];
  }

  /** 判定イベント(GREAT/GOOD/MISS)を1件記録する */
  addEvent(e: RuleEvent): void {
    this.events.push(e);
  }

  /**
   * 維持系ルールの保持率を積算する。毎フレーム呼ぶ。
   * @param key ルール ID
   * @param value 実測値(null なら対象外)
   * @param inRange 条件を満たしているか
   */
  trackHold(key: string, value: number | null, inRange: boolean, timestampMs: number): void {
    if (this.startMs === null) this.startMs = timestampMs;
    const dt = this.lastMs === null ? 0 : Math.max(0, timestampMs - this.lastMs);
    if (value === null) return;
    const t = this.hold.get(key) ?? { inRange: 0, total: 0, sum: 0, n: 0 };
    t.total += dt;
    if (inRange) t.inRange += dt;
    t.sum += value;
    t.n += 1;
    this.hold.set(key, t);
  }

  /** フレーム時刻の更新。trackHold を呼んだ後に呼ぶ。 */
  endFrame(timestampMs: number): void {
    if (this.startMs === null) this.startMs = timestampMs;
    this.lastMs = timestampMs;
  }

  /** リズム推定結果を1件記録する(中央値を最終BPMとして使う) */
  addRhythm(est: RhythmEstimate): void {
    this.lastRhythm = est;
    if (est.userBpm !== null && est.score !== null) {
      this.rhythmSamples.push({ bpm: est.userBpm, score: est.score });
    }
  }

  /**
   * 維持率型の項目(HOLD_RULE_IDS)の保持時間を、評価中のルール定義の最低基準で集計する。
   * 毎フレーム trackHold の代わりに呼ぶ(endFrame の前)。
   * 判定基準をルール定義から取るので、男踊り / 女踊り・Firestore の上書きにそのまま従う。
   * 評価していないルールは集計しない(「手だけ」を選んだのに腰の点が付かないように)。
   */
  trackHolds(evaluators: readonly RuleEvaluator[], values: MetricValues, timestampMs: number): void {
    for (const ev of evaluators) {
      if (!HOLD_RULE_IDS.has(ev.ruleId)) continue;
      const r = goodRangeOf(ev.def, values, ev.side);
      this.trackHold(ev.ruleId, r.value, r.inRange, timestampMs);
    }
  }

  get durationMs(): number {
    if (this.startMs === null || this.lastMs === null) return 0;
    return this.lastMs - this.startMs;
  }

  get eventCount(): number {
    return this.events.length;
  }

  /** FN-01 へ送る payload を組み立てる。 */
  build(input: {
    videoId: string;
    clientRequestId: string;
    danceType: DanceType;
    scorePart: ScorePart;
    game: GameScoreState;
  }): FinalizeRequest {
    const metrics: Record<string, RuleMetricSummary> = {};
    for (const e of this.events) {
      const m = metrics[e.ruleId] ?? { attempts: 0, greatCount: 0, goodCount: 0, missCount: 0 };
      m.attempts += 1;
      if (e.grade === "GREAT") m.greatCount += 1;
      else if (e.grade === "GOOD") m.goodCount += 1;
      else m.missCount += 1;
      metrics[e.ruleId] = m;
    }
    for (const [key, t] of this.hold) {
      const m = metrics[key] ?? { attempts: 0, greatCount: 0, goodCount: 0, missCount: 0 };
      if (t.total > 0) m.holdRatio = t.inRange / t.total;
      if (t.n > 0) m.meanValue = t.sum / t.n;
      metrics[key] = m;
    }

    // 上限を超えたら等間隔に間引く(先頭・末尾は残す)
    let events = this.events;
    if (events.length > MAX_EVENTS) {
      const step = events.length / MAX_EVENTS;
      events = Array.from({ length: MAX_EVENTS }, (_, i) => this.events[Math.min(this.events.length - 1, Math.floor(i * step))]);
    }

    let rhythm: FinalizeRequest["rhythm"];
    if (this.rhythmSamples.length > 0) {
      // 推定 BPM の中央値を採る(1 回の外れ値で結果が動かないように)
      const sorted = this.rhythmSamples.map((s) => s.bpm).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      rhythm = { userBpm: median, baseBpm: this.lastRhythm?.baseBpm ?? 0 };
    }

    return {
      videoId: input.videoId,
      clientRequestId: input.clientRequestId,
      analysisVersion: this.analysisVersion,
      danceType: input.danceType,
      scorePart: input.scorePart,
      events: events.map((e) => ({
        ruleId: e.ruleId,
        grade: e.grade,
        timestampMs: Math.round(e.timestampMs),
        value: Number.isFinite(e.value) ? Number(e.value.toFixed(4)) : 0,
      })),
      metrics,
      ...(rhythm ? { rhythm } : {}),
      gameScore: input.game.score,
      maxCombo: input.game.maxCombo,
      durationMs: Math.round(this.durationMs),
    };
  }
}
