import test from "node:test";
import assert from "node:assert/strict";
import { defaultDisplayName, NAME_ADJECTIVES, NAME_NOUNS } from "./defaultName";

const FORMAT = new RegExp(`^(${NAME_ADJECTIVES.join("|")})(${NAME_NOUNS.join("|")})\\d{4}$`);

test("同じユーザーIDからは、いつも同じ名前ができる", () => {
  assert.equal(defaultDisplayName("uid-abc-123"), defaultDisplayName("uid-abc-123"));
});

test("「形容の言葉 + 名詞 + 4桁の数字」の形になる", () => {
  for (const uid of ["a", "b", "0Th6i8tUjHg10rda9WoiqSoiwDX2", "日本語のID", ""]) {
    assert.match(defaultDisplayName(uid), FORMAT);
  }
});

test("メールアドレスらしい文字(@・ドット)を含まない", () => {
  assert.doesNotMatch(defaultDisplayName("someone@example.com"), /[@.]/);
});

test("名前の長さは、表示欄に収まる範囲(最大13文字)", () => {
  const longest = Math.max(...NAME_ADJECTIVES.map((a) => a.length)) + Math.max(...NAME_NOUNS.map((n) => n.length)) + 4;
  assert.ok(longest <= 13, `最大 ${longest} 文字`);
  for (let i = 0; i < 2000; i++) assert.ok(defaultDisplayName(`user-${i}`).length <= 13);
});

test("多数のユーザーIDで、ほとんど重複しない(1000人で重複2件以下)", () => {
  const names = new Set<string>();
  for (let i = 0; i < 1000; i++) names.add(defaultDisplayName(`uid-${i}-${i * 7919}`));
  assert.ok(names.size >= 998, `異なる名前: ${names.size}`);
});

test("頭文字(アバターの丸に出る文字)が、いろいろな文字にばらける", () => {
  const initials = new Set<string>();
  for (let i = 0; i < 500; i++) initials.add(defaultDisplayName(`uid-${i}`).slice(0, 1));
  assert.ok(initials.size >= 8, `頭文字の種類: ${initials.size}`);
});

test("形容・名詞とも、全部の言葉が、どこかで使われる", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 5000; i++) seen.add(defaultDisplayName(`uid-${i}`));
  const all = [...seen].join("\n");
  for (const w of [...NAME_ADJECTIVES, ...NAME_NOUNS]) assert.ok(all.includes(w), `使われていない言葉: ${w}`);
});
