// storage.rules の確認(2026-12)。公開投稿の動画(videos/)の上書き・種類・名前、
// それ以外のパスが、これまでどおりであることを確かめる。
import { test, before, after } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { ref, uploadBytes, deleteObject } from "firebase/storage";
import { setupTestEnv } from "./setup.mjs";

let testEnv;
// 利用者ごとの文脈は、1回だけ作る(同じ利用者で何度も作ると、保存の接続が混ざる)
let aliceCtx, bobCtx, anonCtx;
before(async () => {
  testEnv = await setupTestEnv("rules-test-storage", { storage: true });
  aliceCtx = testEnv.authenticatedContext("alice");
  bobCtx = testEnv.authenticatedContext("bob");
  anonCtx = testEnv.unauthenticatedContext();
});
after(async () => {
  await testEnv.cleanup();
});

const bytes = () => new Uint8Array([0, 1, 2, 3]);
const put = (ctx, path, contentType) =>
  uploadBytes(ref(ctx.storage(), path), bytes(), contentType ? { contentType } : undefined);

const alice = () => aliceCtx;
const bob = () => bobCtx;

test("videos/: ログイン済みなら、動画を新しく作れる(アプリの投稿と同じ形)", async () => {
  await assertSucceeds(put(alice(), "videos/1700000000001.mp4", "video/mp4"));
  await assertSucceeds(put(alice(), "videos/1700000000002.mp4", "video/mp4"));
});

test("videos/: 未ログインは作れない", async () => {
  await assertFails(put(anonCtx, "videos/1700000000003.mp4", "video/mp4"));
});

test("videos/: すでにある動画は、だれも上書きできない(他人も、作った本人も)", async () => {
  await assertSucceeds(put(alice(), "videos/1700000000010.mp4", "video/mp4"));
  await assertFails(put(bob(), "videos/1700000000010.mp4", "video/mp4"));
  await assertFails(put(alice(), "videos/1700000000010.mp4", "video/mp4"));
});

test("videos/: 動画でない種類(HTML・画像・種類なし)は作れない", async () => {
  await assertFails(put(alice(), "videos/1700000000020.mp4", "text/html"));
  await assertFails(put(alice(), "videos/1700000000021.mp4", "image/png"));
  await assertFails(put(alice(), "videos/1700000000022.mp4", "application/octet-stream"));
});

test("videos/: アプリが付ける形(数字.mp4)でない名前は作れない", async () => {
  await assertFails(put(alice(), "videos/evil.html", "video/mp4"));
  await assertFails(put(alice(), "videos/1700000000030.mp4.html", "video/mp4"));
  await assertFails(put(alice(), "videos/abc.mp4", "video/mp4"));
});

test("videos/: 削除はできない", async () => {
  await assertSucceeds(put(alice(), "videos/1700000000040.mp4", "video/mp4"));
  await assertFails(deleteObject(ref(alice().storage(), "videos/1700000000040.mp4")));
});

test("users/{uid}/videos: 本人は(再送の上書きも含めて)書ける。他人は書けない", async () => {
  await assertSucceeds(put(alice(), "users/alice/videos/v1.webm", "video/webm"));
  await assertSucceeds(put(alice(), "users/alice/videos/v1.webm", "video/webm"));
  await assertSucceeds(put(alice(), "users/alice/videos/v1.pose.json", "application/json"));
  await assertFails(put(bob(), "users/alice/videos/v1.webm", "video/webm"));
});

test("users/{uid}/icon: 本人は書ける。他人は書けない", async () => {
  await assertSucceeds(put(alice(), "users/alice/icon/1.jpg", "image/jpeg"));
  await assertFails(put(bob(), "users/alice/icon/2.jpg", "image/jpeg"));
});

test("ren/{renId}/icon と、未知のパスは、書けない", async () => {
  await assertFails(put(alice(), "ren/r1/icon/1.jpg", "image/jpeg"));
  await assertFails(put(alice(), "somewhere/else.txt", "text/plain"));
});
