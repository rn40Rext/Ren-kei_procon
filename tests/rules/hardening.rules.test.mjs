// セキュリティの洗い出し(2026-12)で閉じた穴の確認。
// 拒否すべきものが拒否され、アプリが実際に使う書き込みは、許可されたままであることを確かめる。
import { test, before, beforeEach, after } from "node:test";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { setupTestEnv } from "./setup.mjs";

let testEnv;
before(async () => {
  testEnv = await setupTestEnv("rules-test-hardening");
});
after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("posts/p1").set({
      userId: "alice", authorName: "アリス", title: "稽古の成果", description: "", tags: [],
      videoUrl: "https://example.com/v.mp4", videoId: "v1", score: 70,
      likeCount: 0, commentCount: 0, createdAt: new Date(),
    });
    await db.doc("challenges/c1").set({ title: "お題", renId: "r1", createdBy: "carol" });
    await db.doc("ren/r1/members/carol").set({ userId: "carol", role: "admin", status: "active", joinedAt: new Date() });
    await db.doc("posts/p1/comments/cm1").set({
      userId: "bob", userName: "ボブ", text: "いいですね", type: "normal", createdAt: new Date(),
    });
  });
});

const as = (uid) => testEnv.authenticatedContext(uid).firestore();

// ---------- コメント ----------

test("コメントは、本人が本文だけ編集できる", async () => {
  await assertSucceeds(as("bob").doc("posts/p1/comments/cm1").update({ text: "直しました", updatedAt: new Date() }));
});

test("コメントのtypeを、あとから師匠の教え(instructor)に書き換えられない(連長のなりすまし防止)", async () => {
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ type: "instructor" }));
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ type: "instructor", renId: "r1" }));
});

test("コメントのrenId・userIdを書き換えられない", async () => {
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ renId: "r1" }));
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ userId: "alice" }));
});

test("他人のコメントは編集できない", async () => {
  await assertFails(as("alice").doc("posts/p1/comments/cm1").update({ text: "乗っ取り" }));
});

test("コメントを空の本文や長すぎる本文に編集できない", async () => {
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ text: "" }));
  await assertFails(as("bob").doc("posts/p1/comments/cm1").update({ text: "あ".repeat(1001) }));
});

test("アプリが送る形のコメント作成は許可される", async () => {
  await assertSucceeds(
    as("dave").collection("posts/p1/comments").add({
      userId: "dave", userName: "デイブ", text: "拍手", type: "normal", createdAt: new Date(),
    })
  );
});

test("連の管理者は、自分の連名義で師匠の教えを作成できる", async () => {
  await assertSucceeds(
    as("carol").collection("posts/p1/comments").add({
      userId: "carol", userName: "カロル", text: "助言", type: "instructor", renId: "r1", createdAt: new Date(),
    })
  );
});

test("決まった項目以外を含むコメントは作成できない", async () => {
  await assertFails(
    as("dave").collection("posts/p1/comments").add({
      userId: "dave", userName: "デイブ", text: "x", type: "normal", createdAt: new Date(), extra: 1,
    })
  );
});

test("存在しない投稿には、コメントもいいねも付けられない(幽霊の親を作らない)", async () => {
  await assertFails(
    as("dave").collection("posts/ghost/comments").add({
      userId: "dave", userName: "デイブ", text: "x", type: "normal", createdAt: new Date(),
    })
  );
  await assertFails(as("dave").doc("posts/ghost/likes/dave").set({ userId: "dave" }));
});

test("実在する投稿へのいいねは、従来どおり付けられる", async () => {
  await assertSucceeds(as("dave").doc("posts/p1/likes/dave").set({ userId: "dave", createdAt: new Date() }));
});

// ---------- 投稿 ----------

test("投稿者は、題名・概要・タグを編集できる", async () => {
  await assertSucceeds(as("alice").doc("posts/p1").update({ title: "新しい題", description: "説明", tags: ["#男踊り"] }));
});

test("投稿者でも、score(極め度)を書き換えられない", async () => {
  await assertFails(as("alice").doc("posts/p1").update({ score: 100 }));
});

test("投稿者でも、videoUrl・videoId・authorNameを書き換えられない", async () => {
  await assertFails(as("alice").doc("posts/p1").update({ videoUrl: "https://evil.example/x.mp4" }));
  await assertFails(as("alice").doc("posts/p1").update({ videoId: "other" }));
  await assertFails(as("alice").doc("posts/p1").update({ authorName: "管理花子" }));
});

test("題名を空や長すぎる値に編集できない", async () => {
  await assertFails(as("alice").doc("posts/p1").update({ title: "" }));
  await assertFails(as("alice").doc("posts/p1").update({ title: "あ".repeat(101) }));
});

test("挑戦の印(challengeId)は、実在するお題に、1回だけ付けられる", async () => {
  await assertSucceeds(as("alice").doc("posts/p1").update({ challengeId: "c1" }));
});

test("存在しないお題の印(challengeId)は付けられない", async () => {
  await assertFails(as("alice").doc("posts/p1").update({ challengeId: "no-such-challenge" }));
});

test("すでに付いている挑戦の印を、別のお題へ付け替えられない", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("challenges/c2").set({ title: "別のお題", renId: "r1", createdBy: "carol" });
    await ctx.firestore().doc("posts/p1").update({ challengeId: "c1" });
  });
  await assertFails(as("alice").doc("posts/p1").update({ challengeId: "c2" }));
});

test("他人の投稿には、題名の編集も挑戦の印も付けられない", async () => {
  await assertFails(as("bob").doc("posts/p1").update({ title: "乗っ取り" }));
  await assertFails(as("bob").doc("posts/p1").update({ challengeId: "c1" }));
});

// ---------- users(メールアドレスの保存を禁止) ----------

const baseUser = (uid) => ({
  uid, name: uid, nickname: "", icon: "", profile: "", danceStyle: null,
  role: "user", createdAt: new Date(), updatedAt: new Date(),
});

test("決まった項目だけのusers作成は許可される", async () => {
  await assertSucceeds(as("erin").doc("users/erin").set(baseUser("erin")));
});

test("usersにメールアドレス(mail)を保存できない(作成)", async () => {
  await assertFails(as("erin").doc("users/erin").set({ ...baseUser("erin"), mail: "erin@example.com" }));
});

test("usersにメールアドレス(mail)を保存できない(更新)", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("users/erin").set(baseUser("erin"));
  });
  await assertFails(as("erin").doc("users/erin").set({ mail: "erin@example.com" }, { merge: true }));
});

test("usersに、決まった項目以外を保存できない", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("users/erin").set(baseUser("erin"));
  });
  await assertFails(as("erin").doc("users/erin").set({ phone: "090" }, { merge: true }));
});

test("プロフィールの保存(アプリが使う形)は許可される", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("users/erin").set(baseUser("erin"));
  });
  await assertSucceeds(
    as("erin").doc("users/erin").set(
      { nickname: "エリン", profile: "よろしく", danceStyle: "male", icon: "", updatedAt: new Date() },
      { merge: true }
    )
  );
});

// ---------- チャット ----------

const chatId = "dave_erin";

test("アプリが送る形のチャット送信は許可される", async () => {
  await assertSucceeds(as("dave").collection(`chats/${chatId}/messages`).add({ text: "こんにちは", senderId: "dave", createdAt: new Date() }));
});

test("空のメッセージ・長すぎるメッセージは送れない", async () => {
  await assertFails(as("dave").collection(`chats/${chatId}/messages`).add({ text: "", senderId: "dave", createdAt: new Date() }));
  await assertFails(as("dave").collection(`chats/${chatId}/messages`).add({ text: "あ".repeat(1001), senderId: "dave", createdAt: new Date() }));
});

test("決まった項目以外を含むメッセージは送れない", async () => {
  await assertFails(as("dave").collection(`chats/${chatId}/messages`).add({ text: "x", senderId: "dave", createdAt: new Date(), extra: 1 }));
});
