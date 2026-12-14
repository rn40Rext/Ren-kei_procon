import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..", "..");

/**
 * firestore.rules を読み込み、テスト環境を初期化する。
 * projectIdはテストファイルごとに別プロジェクトにしてデータを分離する。
 * storage: true のときだけ storage.rules も読み込む。Storage のエミュレータは、
 * ルールが1組しかなく、複数のテストが並んで読み込み・片付けをすると、互いに邪魔するため、
 * Storage を使うテストファイル(storage.rules.test.mjs)だけが指定する。
 */
export async function setupTestEnv(projectId, { storage = false } = {}) {
  const rules = readFileSync(join(repoRoot, "firestore.rules"), "utf8");
  const config = { projectId, firestore: { rules } };
  if (storage) {
    config.storage = { rules: readFileSync(join(repoRoot, "storage.rules"), "utf8") };
  }
  return initializeTestEnvironment(config);
}
