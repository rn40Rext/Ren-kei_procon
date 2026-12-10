import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage } from '../config/firebaseConfig';
import { DanceStyle, UserProfile } from '../types/firestore';
import { defaultDisplayName } from '../utils/defaultName';

/** users/{uid} とプロフィールアイコンへのアクセスを集約する(docs/design/data-model.md 3.1章)。 */

export interface UserProfileInput {
  nickname: string;
  profile: string;
  danceStyle: DanceStyle;
  icon: string;
}

/**
 * 新規登録時にusers/{uid}を作成する(#39)。
 * roleは必ず'user'で作る。昇格はクライアントからできない(firestore.rulesで保護)。
 *
 * メールアドレス(mail)は、ここに保存しない。users はログインした全員が読めるため、
 * 保存すると全ユーザーのメールアドレスが誰にでも読めてしまう。メールアドレスは
 * Firebase Authentication 側が正で、本人の分は auth.currentUser.email から取れる。
 * 他人の分が必要になったときは、Cloud Functions(Admin SDK)から取ること。
 */
export async function createUserDocument(uid: string, email: string | null): Promise<void> {
  await setDoc(doc(db, 'users', uid), {
    uid,
    // 表示名の初期値。メールアドレスの一部は使わない(投稿・コメントに表示され、学籍番号などが見えてしまう)
    name: defaultDisplayName(uid),
    nickname: '',
    icon: '',
    profile: '',
    danceStyle: null,
    role: 'user',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** ログイン中ユーザーの表示名(users/{uid}のnicknameを優先、無ければ初期値の名前)。投稿・コメントの記名に使う。 */
export async function myDisplayName(): Promise<string> {
  const user = auth.currentUser;
  if (!user) return '踊り子';
  try {
    const profile = await fetchUserProfile(user.uid);
    if (profile) {
      return (
        (profile.nickname && String(profile.nickname).trim()) ||
        (profile.name && String(profile.name).trim()) ||
        defaultDisplayName(user.uid)
      );
    }
  } catch {
    /* ignore */
  }
  return defaultDisplayName(user.uid);
}

/** ユーザープロフィールを1件取得する */
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ uid, ...snap.data() } as UserProfile) : null;
}

/**
 * users/{uid} がまだ無ければ、新規登録時と同じ内容(role:'user')で作成する。
 * #39 より前に登録したアカウントや、登録時に作成だけ失敗したアカウントには
 * ドキュメントが無いことがあるため、プロフィール保存の前に呼ぶ。
 */
export async function ensureUserDocument(uid: string, email: string | null): Promise<void> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) await createUserDocument(uid, email);
}

/**
 * プロフィールを更新する。
 * role/uid/createdAtは送らない(firestore.rulesでも保護されているが、
 * 意図せず差分に含めないようにする)。
 * ドキュメントが無いまま merge で書くと「新規作成」扱いになり、role が無いため
 * firestore.rules に拒否される。そのため先に ensureUserDocument で作っておく。
 */
export async function saveUserProfile(uid: string, input: UserProfileInput): Promise<void> {
  await ensureUserDocument(uid, auth.currentUser?.email ?? null);
  await setDoc(
    doc(db, 'users', uid),
    {
      nickname: input.nickname,
      profile: input.profile,
      danceStyle: input.danceStyle,
      icon: input.icon,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/** プロフィールアイコンをアップロードし、表示用URLを返す(storage.rulesで本人のみ書き込み可)。 */
export async function uploadUserIcon(uid: string, blob: Blob): Promise<string> {
  const iconRef = ref(storage, `users/${uid}/icon/${Date.now()}.jpg`);
  await uploadBytes(iconRef, blob);
  return getDownloadURL(iconRef);
}
