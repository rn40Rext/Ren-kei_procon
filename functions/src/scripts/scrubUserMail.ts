/**
 * users/{uid} から、保存してはいけない `mail`(メールアドレス)の欄を取り除く。
 *
 * users は、ログインした全員が読める(firestore.rules)ため、メールアドレスを
 * 置いておくと、誰でも全ユーザーのメールアドレスを読めてしまう。
 * メールアドレスは Firebase Authentication 側が正で、そちらに残る(ログインには影響しない)。
 * 将来、メールアドレスが必要になったときは、本人の分はアプリの認証情報
 * (auth.currentUser.email)から、他人の分は Cloud Functions(Admin SDK)から取る。
 *
 *   # 件数の確認だけ(何も書かない。既定)
 *   GCLOUD_PROJECT=ren-kei npm run scrub:user-mail
 *   # 実際に取り除く(本番では、実行前に必ず承認を得る)
 *   GCLOUD_PROJECT=ren-kei npm run scrub:user-mail -- --apply
 *
 * 画面には、メールアドレスそのものも、ユーザーの ID も、表示しない(件数だけ)。
 */
import {getApps, initializeApp} from "firebase-admin/app";
import {FieldValue, getFirestore} from "firebase-admin/firestore";

/** 1回の書き込みの上限(Firestore のバッチは500件まで)に収める */
const BATCH_SIZE = 400;

/**
 * mail の欄を持つユーザーを数え、--apply のときだけ、その欄を取り除く。
 * @return {Promise<void>}
 */
async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();

  const snap = await db.collection("users").get();
  const targets = snap.docs.filter((d) => "mail" in d.data());
  console.log(
    `users: ${snap.size}件 / mail の欄がある: ${targets.length}件`,
  );

  if (!apply) {
    console.log("(確認のみ。取り除くには --apply を付けて実行します)");
    return;
  }

  let removed = 0;
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const d of targets.slice(i, i + BATCH_SIZE)) {
      batch.update(d.ref, {mail: FieldValue.delete()});
    }
    await batch.commit();
    removed += Math.min(BATCH_SIZE, targets.length - i);
  }
  console.log(`取り除きました: ${removed}件`);

  // 取り除けたかを、読み直して確かめる
  const after = await db.collection("users").get();
  const left = after.docs.filter((d) => "mail" in d.data()).length;
  console.log(`確認: mail の欄が残っている: ${left}件`);
  if (left > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
