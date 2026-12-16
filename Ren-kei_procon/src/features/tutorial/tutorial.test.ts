import assert from "node:assert/strict";
import { test } from "node:test";
import { isLast, nextIndex, prevIndex } from "./stepNav";
import { parseTutorialProgress } from "./progressParse";
import { TUTORIAL_STEPS } from "./steps";

test("次へは末尾で止まり、前へは先頭で止まる", () => {
  assert.equal(nextIndex(0, 5), 1);
  assert.equal(nextIndex(4, 5), 4);
  assert.equal(prevIndex(0), 0);
  assert.equal(prevIndex(3), 2);
});

test("最後のステップか判定する(1ステップだけなら最初が最後)", () => {
  assert.equal(isLast(4, 5), true);
  assert.equal(isLast(3, 5), false);
  assert.equal(isLast(0, 1), true);
});

test("保存値を解釈する。壊れた値・空は未完了・未非表示", () => {
  assert.deepEqual(parseTutorialProgress(null), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress("true"), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress("{oops"), { completed: false, dismissed: false });
  assert.deepEqual(parseTutorialProgress('{"completed":true}'), { completed: true, dismissed: false });
  assert.deepEqual(parseTutorialProgress('{"completed":1,"dismissed":true}'), { completed: false, dismissed: true });
});

test("ステップ定義は1つ以上あり、idが重複せず、ポイントが空でない", () => {
  assert.ok(TUTORIAL_STEPS.length >= 1);
  assert.equal(new Set(TUTORIAL_STEPS.map((s) => s.id)).size, TUTORIAL_STEPS.length);
  for (const s of TUTORIAL_STEPS) assert.ok(s.title && s.points.length > 0);
});
