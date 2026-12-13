/**
 * フィクスチャ JSON を Rule Engine 全体に流す統合テスト(仕様書 15.1)。
 * 姿勢系列 → 前処理 → 指標 → 状態機械 → イベント、の縦の導線を実機なしで確認する。
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PoseSmoother } from "../pose/preprocess";
import { DEFAULT_RULE_SET, frameRules } from "./definitions";
import { MetricsTracker } from "./metrics";
import { createEvaluators, requiresLowerBody } from "./ruleEngine";
import { SessionAggregator } from "./session";
import { applyGrade, initialGameScore } from "./gameScore";
import { DanceType, RuleEvent, ScorePart } from "./types";
import { loadFixture } from "./__fixtures__/load";
import { Pose, synthesize } from "./__fixtures__/synth";
import { PoseFrame } from "../pose/types";

function run(frames: PoseFrame[], scorePart: ScorePart = "whole", danceType: DanceType = "male") {
  const smoother = new PoseSmoother();
  const evaluators = createEvaluators(frameRules(DEFAULT_RULE_SET), danceType, scorePart);
  const session = new SessionAggregator(DEFAULT_RULE_SET.version);
  let game = initialGameScore();
  const events: RuleEvent[] = [];
  const tracker = new MetricsTracker();
  for (const raw of frames) {
    const f = smoother.apply(raw);
    const values = tracker.update(f);
    for (const ev of evaluators) {
      const e = ev.evaluate(values, f.timestampMs);
      if (e) {
        events.push(e);
        session.addEvent(e);
        game = applyGrade(game, e.grade);
      }
    }
    session.trackHolds(evaluators, values, f.timestampMs);
    session.endFrame(f.timestampMs);
  }
  return { events, session, game };
}

const byRule = (events: RuleEvent[], ruleId: string) => events.filter((e) => e.ruleId === ruleId);

test("基本の構え: 手・腰・姿勢のルールが成功し、MISS は出ない", () => {
  const { events, game } = run(loadFixture("basic_form"));
  for (const id of ["HAND_ABOVE_HEAD", "HAND_KEEP", "HIP_LOW", "HAND_POSITION", "BASE_POSTURE"]) {
    const ok = byRule(events, id).filter((e) => e.grade !== "MISS");
    assert.ok(ok.length > 0, `${id} が成功していない`);
  }
  assert.equal(events.filter((e) => e.grade === "MISS").length, 0);
  assert.ok(game.score > 0);
  // 手の高さ 0.15 は理想範囲(0.12)なので GREAT
  assert.equal(byRule(events, "HAND_ABOVE_HEAD")[0].grade, "GREAT");
});

test("棒立ち・手下げ: 成功は出ず(静止を「手を止めた」と誤判定しない)、時間経過で MISS と改善メッセージが出る", () => {
  const { events } = run(loadFixture("standing")); // 5 秒
  assert.equal(events.filter((e) => e.grade !== "MISS").length, 0, JSON.stringify(events.filter((e) => e.grade !== "MISS").map((e) => e.ruleId)));
  const misses = events.filter((e) => e.grade === "MISS");
  assert.ok(misses.some((e) => e.ruleId === "HAND_ABOVE_HEAD" && e.message === "手を上げよう。頭の上まで"));
  assert.ok(misses.some((e) => e.ruleId === "HIP_LOW"));
});

test("手だけ上げている: 手のルールは成功、腰のルールは成功しない", () => {
  const { events, session } = run(loadFixture("hands_up_only"));
  assert.ok(byRule(events, "HAND_ABOVE_HEAD").some((e) => e.grade !== "MISS"));
  assert.equal(byRule(events, "HIP_LOW").filter((e) => e.grade !== "MISS").length, 0);
  const payload = session.build({ videoId: "v", clientRequestId: "c", danceType: "male", scorePart: "whole", game: initialGameScore() });
  assert.ok((payload.metrics.HIP_LOW?.holdRatio ?? 1) < 0.01, "腰の保持率はほぼ 0");
});

test("鏡像でも同じルールが同じ回数成功する(左右一貫性)", () => {
  const a = run(loadFixture("basic_form")).events.filter((e) => e.grade !== "MISS");
  const b = run(loadFixture("basic_form_mirror")).events.filter((e) => e.grade !== "MISS");
  const count = (evs: RuleEvent[]) => {
    const m = new Map<string, number>();
    for (const e of evs) m.set(e.ruleId, (m.get(e.ruleId) ?? 0) + 1);
    return [...m.entries()].sort();
  };
  assert.deepEqual(count(a), count(b));
});

test("足首が見えていなくても、脚を使わないルールは判定できる(上半身だけの構図)", () => {
  const { events } = run(loadFixture("ankles_hidden"));
  // 胴体長からスケールを推定するので手のルールは動く
  assert.ok(byRule(events, "HAND_ABOVE_HEAD").some((e) => e.grade !== "MISS"), "手の高さが判定されない");
  // 脚が見えないルールは成立しない(誤加点しない)
  for (const id of ["HIP_LOW", "BASE_POSTURE"]) {
    assert.equal(byRule(events, id).filter((e) => e.grade !== "MISS").length, 0, `${id} が誤って成功している`);
  }
});

test("「手だけ」を選ぶと脚のルールは評価器すら作らない", () => {
  const ids = (part: ScorePart) =>
    createEvaluators(frameRules(DEFAULT_RULE_SET), "male", part).map((e) => e.ruleId);
  const hands = new Set(ids("hands"));
  assert.ok(hands.has("HAND_ABOVE_HEAD"));
  assert.ok(!hands.has("HIP_LOW"), "手だけなのに腰のルールが動いている");
  assert.ok(!hands.has("BASE_POSTURE"));
  const feet = new Set(ids("feet"));
  assert.ok(feet.has("HIP_LOW"));
  assert.ok(!feet.has("HAND_ABOVE_HEAD"), "足だけなのに手のルールが動いている");
  assert.ok(new Set(ids("whole")).has("BASE_POSTURE"));
});

test("「手だけ」は上半身だけの構図で最後まで判定できる", () => {
  const { events, session } = run(loadFixture("upper_body_only"), "hands");
  assert.ok(byRule(events, "HAND_ABOVE_HEAD").some((e) => e.grade !== "MISS"));
  assert.ok(byRule(events, "HAND_KEEP").some((e) => e.grade !== "MISS"));
  assert.equal(events.filter((e) => e.grade === "MISS").length, 0, "正しい構えなのに MISS が出ている");
  const payload = session.build({
    videoId: "v", clientRequestId: "c", danceType: "male", scorePart: "hands", game: initialGameScore(),
  });
  assert.equal(payload.metrics.HIP_LOW, undefined, "評価していない腰のルールが集計に入っている");
});

test("全身が映っていても「手だけ」なら腰のスコアは集計に入らない", () => {
  // 全身が映っていると腰の値は計算できてしまうので、評価対象で絞らないと
  // 「手だけ」を選んだのに腰の点が付く(実機で見つかった不具合)
  const { session, events } = run(loadFixture("basic_form"), "hands");
  const payload = session.build({
    videoId: "v", clientRequestId: "c", danceType: "male", scorePart: "hands", game: initialGameScore(),
  });
  assert.equal(payload.metrics.HIP_LOW, undefined, "腰の保持率が混ざっている");
  assert.equal(payload.metrics.BASE_POSTURE, undefined, "基本姿勢が混ざっている");
  assert.equal(byRule(events, "HIP_LOW").length, 0);
  assert.ok(byRule(events, "HAND_ABOVE_HEAD").length > 0, "手のルールは動いている");
});

test("requiresLowerBody: 手だけなら脚は不要、足だけ・全体なら必要", () => {
  const defs = frameRules(DEFAULT_RULE_SET);
  assert.equal(requiresLowerBody(defs, "hands"), false);
  assert.equal(requiresLowerBody(defs, "feet"), true);
  assert.equal(requiresLowerBody(defs, "whole"), true);
});

test("閾値付近で揺れる手でも GOOD/MISS が連続反転しない", () => {
  const { events } = run(loadFixture("hand_chatter"));
  const hand = byRule(events, "HAND_ABOVE_HEAD");
  // 5 秒間・cooldown 1.5 秒・左右 2 評価器 → 成功は最大 8 回。反転していれば激減するか MISS が混ざる
  const successes = hand.filter((e) => e.grade !== "MISS").length;
  assert.ok(successes >= 4 && successes <= 8, `successes=${successes}`);
  assert.equal(hand.filter((e) => e.grade === "MISS").length, 0);
});

test("セッション集計: ルール別の回数・保持率・durationMs が payload に入る", () => {
  const { session, game } = run(loadFixture("basic_form"));
  const payload = session.build({ videoId: "vid", clientRequestId: "req-1", danceType: "male", scorePart: "whole", game });
  assert.equal(payload.analysisVersion, DEFAULT_RULE_SET.version);
  assert.ok(payload.metrics.HAND_ABOVE_HEAD.greatCount + payload.metrics.HAND_ABOVE_HEAD.goodCount > 0);
  assert.ok(payload.metrics.HIP_LOW.holdRatio! > 0.9, `holdRatio ${payload.metrics.HIP_LOW.holdRatio}`);
  assert.ok(payload.durationMs >= 2900 && payload.durationMs <= 3000, `duration ${payload.durationMs}`);
  assert.equal(payload.gameScore, game.score);
  assert.ok(!("totalScore" in payload), "クライアントは totalScore を送らない");
});

// ---- 女踊り(TBD-03。defaultRules.json の danceType: 'female' のルール) ----
// さゝゆり連の女踊り熟練者・正面の実測(中央値)に近い構え: 手は頭上高く・頭の上でまとめる、
// 腰は男踊りほど落とさない(膝を軽く曲げる)、上体はまっすぐ
const FEMALE_FORM: Pose = { handHeight: 0.25, handOffset: 0.08, hipHeight: 0.555, kneeAngle: 145, torsoTilt: 3 };
const femaleFrames = () => synthesize(FEMALE_FORM, { frames: 90, noise: 0.004, seed: 21 });
const holdRatio = (session: SessionAggregator, danceType: DanceType, id: string) =>
  session.build({ videoId: "v", clientRequestId: "c", danceType, scorePart: "whole", game: initialGameScore() })
    .metrics[id]?.holdRatio;

test("女踊り: 男踊りだけのルール(手を止める)は評価せず、各項目の評価器は男女で重複しない", () => {
  const ids = (d: DanceType) => createEvaluators(frameRules(DEFAULT_RULE_SET), d, "whole").map((e) => `${e.ruleId}:${e.side ?? "-"}`);
  const female = ids("female");
  assert.ok(!female.some((x) => x.startsWith("HAND_STOP")), "女踊りで手を止めるが動いている");
  assert.equal(new Set(female).size, female.length, "女踊りで同じ項目の評価器が二重にある(男踊りのルールが混ざっている)");
  const male = ids("male");
  assert.equal(new Set(male).size, male.length);
  for (const id of ["HAND_ABOVE_HEAD", "HAND_KEEP", "HAND_POSITION", "HIP_LOW", "BASE_POSTURE"]) {
    assert.ok(female.some((x) => x.startsWith(`${id}:`)), `女踊りに ${id} が無い`);
  }
});

test("女踊りの構え: 女踊りのルールで全項目が成功し、イベントは採点上の ID(HIP_LOW 等)で出る", () => {
  const { events, session } = run(femaleFrames(), "whole", "female");
  for (const id of ["HAND_ABOVE_HEAD", "HAND_KEEP", "HAND_POSITION", "HIP_LOW", "BASE_POSTURE"]) {
    assert.ok(byRule(events, id).some((e) => e.grade !== "MISS"), `${id} が成功していない`);
  }
  assert.equal(events.filter((e) => e.grade === "MISS").length, 0);
  assert.ok(!events.some((e) => e.ruleId.endsWith("_F")), "定義の ID(_F)がそのまま集計に出ている");
  assert.ok((holdRatio(session, "female", "HIP_LOW") ?? 0) > 0.8);
  assert.ok((holdRatio(session, "female", "BASE_POSTURE") ?? 0) > 0.8);
});

test("男踊りの構えを女踊りで採点すると、腰と手の高さは女踊りの基準に届かない", () => {
  // BASIC_FORM: 腰 0.46(深く落とす)・手 0.15(女踊りの基準 0.19 より低い)
  const { events, session } = run(loadFixture("basic_form"), "whole", "female");
  assert.equal(byRule(events, "HAND_ABOVE_HEAD").filter((e) => e.grade !== "MISS").length, 0);
  assert.ok((holdRatio(session, "female", "HIP_LOW") ?? 1) < 0.2, "腰を落としすぎでも女踊りの腰の項目が満たされている");
});

test("女踊りの構えを男踊りで採点すると、腰の低さは男踊りの基準に届かない", () => {
  const { session } = run(femaleFrames(), "whole", "male");
  assert.ok((holdRatio(session, "male", "HIP_LOW") ?? 1) < 0.2);
});
