/**
 * 表示名の初期値が「メールアドレスの@より前」だった人の名前を、新しい初期値の名前に置き換える。
 *
 * 経緯: 以前は、ニックネームを決めていない人の表示名が、メールアドレスの@より前(学籍番号など)
 * だった。投稿・コメントに表示されるため、他人から見えていた。新しい初期値は、
 * ユーザーIDから決まる「形容の言葉+名詞+4桁の数字」(アプリ側 src/utils/defaultName.ts と同じ)。
 *
 * 対象:
 *  - users/{uid}.name        : 値がメールの@より前と同じ人 → 新しい初期値の名前にする
 *  - posts.authorName / comments.userName / challenges.posterName /
 *    invitations.fromUserName・toUserName : 値がその人のメールの@より前と同じ → その人の今の表示名
 *    (nickname があれば nickname、無ければ新しい初期値の名前)にする
 *  メールの@より前は、Firebase Authentication から、メモリ上でだけ照合に使う(保存も表示もしない)。
 *
 *   # 件数の確認だけ(何も書かない。既定)
 *   GCLOUD_PROJECT=ren-kei npm run rename:default-names
 *   # 実際に置き換える(本番では、実行前に必ず承認を得る)
 *   GCLOUD_PROJECT=ren-kei npm run rename:default-names -- --apply
 *
 * 画面には、名前も、ユーザーの ID も、メールアドレスも、表示しない(件数だけ)。
 * 何度実行しても、同じ結果になる(置き換え済みの分は、対象にならない)。
 */
import {getApps, initializeApp} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {
  DocumentReference,
  getFirestore,
} from "firebase-admin/firestore";

/**
 * 言葉の一覧と作り方は、アプリ側 src/utils/defaultName.ts と、完全に同じにする。
 * (functions はアプリのコードを読み込めないため、ここに写している。
 *  アプリ側を変えたら、ここも変える。下の selfCheck が、見本で食い違いを見つける)
 */
const ADJECTIVES = [
  "にぎやか", "ゆかい", "げんき", "きらきら", "ゆらゆら",
  "ひらひら", "ほがらか", "わくわく", "のびのび", "はつらつ",
  "あざやか", "ゆったり", "とびきり", "うきうき", "ぴかぴか",
];
const NOUNS = [
  "ちょうちん", "あみがさ", "うちわ", "げた", "たいこ",
  "しゃみせん", "ふえ", "すだち", "うずしお", "あいぞめ",
  "おどりこ", "ひょっとこ", "ぞめき", "ゆかた", "はっぴ",
];
const DIGIT_RANGE = 10000;

/**
 * 文字列の32bitハッシュ(FNV-1a)。
 * @param {string} text 対象の文字列。
 * @return {number} 32bitの符号なし整数。
 */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * ユーザーIDから、表示名の初期値を作る。
 * @param {string} uid ユーザーID。
 * @return {string} 例: にぎやかちょうちん4827
 */
function defaultDisplayName(uid: string): string {
  const combos = ADJECTIVES.length * NOUNS.length * DIGIT_RANGE;
  const n = hash32(uid) % combos;
  const digits = n % DIGIT_RANGE;
  const rest = Math.floor(n / DIGIT_RANGE);
  const adjective = ADJECTIVES[rest % ADJECTIVES.length];
  const noun = NOUNS[Math.floor(rest / ADJECTIVES.length)];
  return `${adjective}${noun}${String(digits).padStart(4, "0")}`;
}

/**
 * アプリ側(src/utils/defaultName.test.ts と同じ入力)で確認済みの見本と、
 * このファイルの計算が一致するか確かめる。食い違うなら、書き込む前に止める。
 * @return {boolean} 一致すれば true。
 */
function selfCheck(): boolean {
  const expected: Record<string, string> = {
    "user-1": "きらきらたいこ8500",
    "user-3": "ぴかぴかうちわ3738",
    "user-5": "とびきりふえ8024",
  };
  return Object.entries(expected).every(
    ([uid, name]) => defaultDisplayName(uid) === name
  );
}

/** 1回の書き込みの上限(Firestore のバッチは500件まで)に収める */
const BATCH_SIZE = 400;

interface Change {
  ref: DocumentReference;
  field: string;
  value: string;
}

/**
 * 変更を、バッチに分けて書き込む。
 * @param {FirebaseFirestore.Firestore} db Firestore。
 * @param {Change[]} changes 書き込む変更。
 * @return {Promise<void>}
 */
async function applyChanges(
  db: FirebaseFirestore.Firestore,
  changes: Change[]
): Promise<void> {
  for (let i = 0; i < changes.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const c of changes.slice(i, i + BATCH_SIZE)) {
      batch.update(c.ref, {[c.field]: c.value});
    }
    await batch.commit();
  }
}

/**
 * 全ユーザーの、メールの@より前を、Authentication から集める(メモリ上だけ)。
 * @param {string[]} uids 対象のユーザーID。
 * @return {Promise<Map<string, string>>} uid → メールの@より前。
 */
async function loadEmailPrefixes(
  uids: string[]
): Promise<Map<string, string>> {
  const prefixes = new Map<string, string>();
  for (let i = 0; i < uids.length; i += 100) {
    const res = await getAuth().getUsers(
      uids.slice(i, i + 100).map((uid) => ({uid}))
    );
    for (const u of res.users) {
      const prefix = u.email?.split("@")[0];
      if (prefix) prefixes.set(u.uid, prefix);
    }
  }
  return prefixes;
}

/**
 * 置き換えの対象を数え、--apply のときだけ書き込む。
 * @return {Promise<void>}
 */
async function main(): Promise<void> {
  if (!selfCheck()) {
    console.error("中止: 名前の作り方が、アプリ側と食い違っています。");
    process.exit(1);
  }
  const apply = process.argv.includes("--apply");
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();

  const usersSnap = await db.collection("users").get();
  const prefixes = await loadEmailPrefixes(usersSnap.docs.map((d) => d.id));

  // uid → その人の今の表示名(置き換え後)。メールの@より前と同じ名前の人だけ入れる
  const nowName = new Map<string, string>();
  const changes: Change[] = [];
  let userTargets = 0;
  for (const d of usersSnap.docs) {
    const prefix = prefixes.get(d.id);
    const data = d.data();
    if (!prefix || data.name !== prefix) continue;
    const next = defaultDisplayName(d.id);
    const nickname = typeof data.nickname === "string" ?
      data.nickname.trim() : "";
    nowName.set(d.id, nickname || next);
    changes.push({ref: d.ref, field: "name", value: next});
    userTargets++;
  }

  // 名前のコピーを持つ書類。{見る欄, その人のID欄} の組ごとに調べる
  const spots: Array<{label: string; docs: FirebaseFirestore.Query;
    nameField: string; uidField: string}> = [
      {label: "posts.authorName", docs: db.collection("posts"),
        nameField: "authorName", uidField: "userId"},
      {label: "comments.userName", docs: db.collectionGroup("comments"),
        nameField: "userName", uidField: "userId"},
      {label: "challenges.posterName", docs: db.collection("challenges"),
        nameField: "posterName", uidField: "createdBy"},
      {label: "invitations.fromUserName", docs: db.collection("invitations"),
        nameField: "fromUserName", uidField: "fromUserId"},
      {label: "invitations.toUserName", docs: db.collection("invitations"),
        nameField: "toUserName", uidField: "toUserId"},
    ];

  console.log(`users: ${usersSnap.size}件 / 名前がメールの@より前と同じ: ` +
    `${userTargets}件`);
  for (const s of spots) {
    const snap = await s.docs.get();
    let count = 0;
    for (const d of snap.docs) {
      const data = d.data();
      const uid = data[s.uidField];
      const prefix = typeof uid === "string" ? prefixes.get(uid) : undefined;
      if (!prefix || data[s.nameField] !== prefix) continue;
      // 名前の置き換え先: 今の表示名。users 側が対象外(すでに別の名前)の人は、
      // nickname か users.name を、そのまま使う
      let next = nowName.get(uid as string);
      if (!next) {
        const u = usersSnap.docs.find((x) => x.id === uid)?.data();
        const nick = typeof u?.nickname === "string" ? u.nickname.trim() : "";
        const nm = typeof u?.name === "string" ? u.name.trim() : "";
        next = nick || nm || defaultDisplayName(uid as string);
      }
      changes.push({ref: d.ref, field: s.nameField, value: next});
      count++;
    }
    console.log(`${s.label}: ${snap.size}件中、メールの@より前と同じ: ` +
      `${count}件`);
  }

  console.log(`置き換える欄の合計: ${changes.length}件`);
  if (!apply) {
    console.log("(確認のみ。置き換えるには --apply を付けて実行します)");
    return;
  }

  await applyChanges(db, changes);
  console.log(`置き換えました: ${changes.length}件`);

  // 置き換えられたかを、読み直して確かめる(users の分)
  const after = await db.collection("users").get();
  const left = after.docs.filter(
    (d) => prefixes.get(d.id) && d.data().name === prefixes.get(d.id)
  ).length;
  console.log(`確認: メールの@より前のままの users.name: ${left}件`);
  if (left > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
