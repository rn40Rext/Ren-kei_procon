/**
 * Rule Engine(状態機械)。仕様書 7.5 / docs/design/ai-basic-motion.md 5章。
 *
 *   NOT_READY ──指標あり──▶ READY ──条件成立──▶ HOLDING ──hold 経過──▶ SUCCESS(発火) ─▶ READY
 *       ▲                     │  ▲                 │
 *       └── 指標が null ───────┘  └── 条件を外れた ──┘
 *                              └── missAfterMs 経過 ──▶ MISS(発火) ─▶ READY
 *
 * 単一フレームで成功判定しない。座標の揺れで GOOD/MISS が反転しないよう
 *  - 連続成立時間(holdDurationMs)
 *  - ヒステリシス(解除は releaseMarginRatio だけ広い範囲で判定)
 * を持つ。純粋な TypeScript で、フィクスチャ JSON を流してユニットテストできる。
 */
import {
  Grade,
  MetricValues,
  RuleCondition,
  RuleDefinition,
  RuleEvent,
  RuleSnapshot,
  RuleState,
  SIDED_METRICS,
  ScorePart,
  Side,
} from "./types";

const DEFAULT_RELEASE_MARGIN = 0.1;
const DEFAULT_MISS_AFTER_MS = 4000;

/** 指標値のキー。左右のある指標は側を付ける。 */
export function metricKey(metric: string, side?: Side): string {
  return side && SIDED_METRICS.has(metric) ? `${metric}:${side}` : metric;
}

/** ルール本体の条件(metric/minValue等)と、追加のconditions配列を1つにまとめる */
function allConditions(def: RuleDefinition): RuleCondition[] {
  const own: RuleCondition = {
    metric: def.metric,
    minValue: def.minValue,
    maxValue: def.maxValue,
    idealMinValue: def.idealMinValue,
    idealMaxValue: def.idealMaxValue,
  };
  return [own, ...(def.conditions ?? [])];
}

/** 値が条件の範囲内か。marginを渡すとその分だけ範囲を広げて判定する(ヒステリシス用) */
function inRange(c: RuleCondition, value: number, margin: number): boolean {
  // min 側は margin 分だけ低く、max 側は margin 分だけ高く取って解除を渋らせる
  const min = c.minValue !== undefined ? c.minValue - Math.abs(c.minValue) * margin : -Infinity;
  const max = c.maxValue !== undefined ? c.maxValue + Math.abs(c.maxValue) * margin : Infinity;
  return value >= min && value <= max;
}

/** 値が理想範囲(GREAT判定)に入っているか */
function inIdeal(c: RuleCondition, value: number): boolean {
  if (c.idealMinValue === undefined && c.idealMaxValue === undefined) {
    // 理想範囲の指定が無い条件は GREAT 判定に影響させない
    return true;
  }
  return value >= (c.idealMinValue ?? -Infinity) && value <= (c.idealMaxValue ?? Infinity);
}

/** 条件にどれだけ近いか(0〜1)。UI のゲージ用。成立していれば 1。 */
function closenessOf(c: RuleCondition, value: number): number {
  if (c.minValue !== undefined && value < c.minValue) {
    const span = Math.max(Math.abs(c.minValue), 0.1);
    return Math.max(0, 1 - (c.minValue - value) / span);
  }
  if (c.maxValue !== undefined && value > c.maxValue) {
    const span = Math.max(Math.abs(c.maxValue) * 0.3, 0.1);
    return Math.max(0, 1 - (value - c.maxValue) / span);
  }
  return 1;
}

/** 1ルール(1部位)分の状態機械。毎フレームevaluate()を呼んで判定イベントを得る */
export class RuleEvaluator {
  private state: RuleState = "NOT_READY";
  private holdStartMs: number | null = null;
  private readyStartMs: number | null = null;
  private cooldownUntilMs = -Infinity;
  private lastValue: number | null = null;
  private readonly conditions: RuleCondition[];
  private readonly margin: number;
  private readonly hold: number;
  private readonly cooldown: number;
  private readonly missAfter: number;

  constructor(
    readonly def: RuleDefinition,
    readonly side?: Side
  ) {
    this.conditions = allConditions(def);
    this.margin = def.releaseMarginRatio ?? DEFAULT_RELEASE_MARGIN;
    this.hold = def.holdDurationMs ?? 0;
    this.cooldown = def.cooldownMs ?? Math.max(this.hold, 1000);
    this.missAfter = def.missAfterMs ?? DEFAULT_MISS_AFTER_MS;
  }

  /**
   * 採点・表示で使うルール ID。scoreAs があればそちら(女踊り用の HIP_LOW_F を
   * HIP_LOW として集計する等)。発火イベント・ゲージ・集計はすべてこの ID を使う。
   */
  get ruleId(): string {
    return this.def.scoreAs ?? this.def.ruleId;
  }

  get currentState(): RuleState {
    return this.state;
  }

  /** 状態機械を初期状態に戻す(セッション開始時に呼ぶ) */
  reset(): void {
    this.state = "NOT_READY";
    this.holdStartMs = null;
    this.readyStartMs = null;
    this.cooldownUntilMs = -Infinity;
    this.lastValue = null;
  }

  /** 条件で使う指標値を取り出す。1 つでも null なら null(検出不能)。 */
  private read(values: MetricValues): number[] | null {
    const out: number[] = [];
    for (const c of this.conditions) {
      const v = values[metricKey(c.metric, this.side)];
      if (v === null || v === undefined || !Number.isFinite(v)) return null;
      out.push(v);
    }
    return out;
  }

  /**
   * 毎フレーム呼ぶ。発火があれば RuleEvent を返す。
   * values は metrics.ts が作った 1 フレーム分の指標。
   */
  evaluate(values: MetricValues, timestampMs: number): RuleEvent | null {
    const vs = this.read(values);
    if (vs === null) {
      // 全身が映っていない等 → NOT_READY。誤加点しない
      this.state = "NOT_READY";
      this.holdStartMs = null;
      this.readyStartMs = null;
      this.lastValue = null;
      return null;
    }
    const primary = vs[0];
    this.lastValue = primary;

    const ok = this.conditions.every((c, i) => inRange(c, vs[i], 0));
    const ideal = ok && this.conditions.every((c, i) => inIdeal(c, vs[i]));

    switch (this.state) {
      case "NOT_READY":
      case "SUCCESS":
      case "MISS":
        this.state = "READY";
        this.readyStartMs = timestampMs;
        this.enterHoldingIfOk(ok, timestampMs);
        return null;

      case "READY": {
        if (this.enterHoldingIfOk(ok, timestampMs)) return null;
        // 条件未成立が続いたら MISS を発火して改善メッセージを出す
        if (this.missAfter > 0 && this.readyStartMs !== null && timestampMs - this.readyStartMs >= this.missAfter) {
          this.readyStartMs = timestampMs;
          this.state = "MISS";
          return {
            ruleId: this.ruleId,
            grade: "MISS",
            timestampMs,
            value: primary,
            side: this.side,
            message: this.def.improveMessage,
          };
        }
        return null;
      }

      case "HOLDING": {
        // ヒステリシス: 解除は少し広い範囲で判定し、チャタリングを防ぐ
        const stillOk = this.conditions.every((c, i) => inRange(c, vs[i], this.margin));
        if (!stillOk) {
          this.state = "READY";
          this.holdStartMs = null;
          this.readyStartMs = timestampMs;
          return null;
        }
        const held = timestampMs - (this.holdStartMs ?? timestampMs);
        if (held >= this.hold) {
          this.state = "SUCCESS";
          this.holdStartMs = null;
          this.cooldownUntilMs = timestampMs + this.cooldown;
          const grade: Grade = ideal ? "GREAT" : "GOOD";
          return {
            ruleId: this.ruleId,
            grade,
            timestampMs,
            value: primary,
            side: this.side,
            message: this.def.goodMessage,
          };
        }
        return null;
      }
    }
  }

  /** 条件成立かつ cooldown 明けなら HOLDING に入る。入ったら true。 */
  private enterHoldingIfOk(ok: boolean, timestampMs: number): boolean {
    if (ok && timestampMs >= this.cooldownUntilMs) {
      this.state = "HOLDING";
      this.holdStartMs = timestampMs;
      this.readyStartMs = null;
      return true;
    }
    return false;
  }

  /** HOLDING の進捗 0〜1。UI の項目ゲージに使う。 */
  progress(timestampMs: number): number {
    if (this.state !== "HOLDING" || this.holdStartMs === null) return 0;
    const need = Math.max(this.hold, 1);
    return Math.max(0, Math.min(1, (timestampMs - this.holdStartMs) / need));
  }

  /** UIのゲージ表示用スナップショットを作る */
  snapshot(timestampMs: number): RuleSnapshot {
    let closeness = 0;
    if (this.lastValue !== null) {
      closeness = closenessOf(this.conditions[0], this.lastValue);
    }
    return {
      ruleId: this.ruleId,
      side: this.side,
      state: this.state,
      progress: this.progress(timestampMs),
      closeness,
      value: this.lastValue,
    };
  }
}

/**
 * そのフレームの指標値がルールの最低基準(GOOD ライン)をすべて満たすか。
 * 維持率型の項目(HIP_LOW / BASE_POSTURE)の保持時間の集計に使う。
 * 閾値はルール定義から取るので、男踊り・女踊りや Firestore の上書きにそのまま従う。
 * 指標が 1 つでも欠けていれば value: null / inRange: false。
 */
export function goodRangeOf(
  def: RuleDefinition,
  values: MetricValues,
  side?: Side
): { value: number | null; inRange: boolean } {
  const conds = allConditions(def);
  const vs: number[] = [];
  for (const c of conds) {
    const v = values[metricKey(c.metric, side)];
    if (v === null || v === undefined || !Number.isFinite(v)) return { value: null, inRange: false };
    vs.push(v);
  }
  return { value: vs[0], inRange: conds.every((c, i) => inRange(c, vs[i], 0)) };
}

/** ルールがその踊りの種類に適用されるか。danceType 未指定・'all'・未選択なら適用(TBD-03) */
export function appliesToDance(def: RuleDefinition, danceType?: "male" | "female"): boolean {
  return !(def.danceType && def.danceType !== "all" && danceType && def.danceType !== danceType);
}

/**
 * ルール定義の集合から評価器を作る。
 *  - enabled: false は評価しない(#21)
 *  - danceType が指定され、かつ一致しないルールは評価しない(TBD-03)
 *  - scorePart が指定され、かつ対象外のルールは評価しない
 *    (「手だけ」で脚のルールを回すと、脚が映っていない構図で永久に NOT_READY になる)
 *  - side: 'both' のルールは左右 2 つの評価器に展開する(#15)
 */
export function createEvaluators(
  defs: RuleDefinition[],
  danceType?: "male" | "female",
  scorePart?: ScorePart
): RuleEvaluator[] {
  const out: RuleEvaluator[] = [];
  for (const def of defs) {
    if (!def.enabled) continue;
    if (!appliesToDance(def, danceType)) continue;
    if (def.scoreParts && scorePart && !def.scoreParts.includes(scorePart)) continue;
    if (def.side === "both") {
      out.push(new RuleEvaluator(def, "left"), new RuleEvaluator(def, "right"));
    } else if (def.side === "left" || def.side === "right") {
      out.push(new RuleEvaluator(def, def.side));
    } else {
      out.push(new RuleEvaluator(def));
    }
  }
  return out;
}

/**
 * 選んだ部位のルールを評価するのに脚(膝・足首)が映っている必要があるか。
 * UI の構図ガイド(「全身」か「上半身」か)に使う。
 */
export function requiresLowerBody(
  defs: RuleDefinition[],
  scorePart?: ScorePart,
  danceType?: "male" | "female"
): boolean {
  return defs.some(
    (def) =>
      def.enabled &&
      def.needsLowerBody === true &&
      appliesToDance(def, danceType) &&
      !(def.scoreParts && scorePart && !def.scoreParts.includes(scorePart))
  );
}
