# Web版の公開（ホスティング）

Ren-Kei の Web 版を `https://ren-kei.app` で公開する仕組みと、更新の手順です。
**パスワード・IP アドレス・秘密鍵・アクセストークンは、このリポジトリに書きません**（チームのパスワード管理ソフトで保管します）。

## 1. 構成

| 項目 | 内容 |
| --- | --- |
| 公開先 | さくらのクラウド（さくらインターネット）の単一サーバー。Ubuntu Server 24.04.2 LTS |
| 利用期限 | **2027年3月末まで**（先生を通じて借りているサーバー。期限後は移行が必要） |
| ドメイン | `ren-kei.app`（A レコードのみ。サーバーは IPv6 無効のため AAAA は作らない） |
| Web サーバー | nginx。`/var/www/ren-kei` を配信し、見つからない URL は `index.html` に返す（画面ごとに URL が変わる SPA のため）。圧縮・キャッシュの設定は「5. nginx の設定」を参照 |
| HTTPS | Let's Encrypt（certbot）。自動更新 |
| アプリのデータ | これまでどおり Firebase（Firestore・Storage・Authentication・Cloud Functions）。サーバーには**静的ファイルだけ**を置く |
| 書き出し | `expo export --platform web`（`Ren-kei_procon/dist`。`.gitignore` 済み）。Firebase の設定はコード内にあり、本番用の環境変数は不要 |

`.app` ドメインは HTTPS 必須のため、スマホのカメラ（`getUserMedia`）も本番でそのまま使えます。

## 2. 更新の手順（公開）

**main の merge だけでは、公開は更新されません。** 公開したいときに、次を実行します。

1. 公開したい変更が、すべて `main` に merge 済みで、ローカルの `main` が最新であること
2. 環境変数 `REN_KEI_SERVER` に、サーバーの IP アドレスを設定する（リポジトリには書かない）
   ```powershell
   $env:REN_KEI_SERVER = "（サーバーのIPアドレス）"
   ```
3. スクリプトを実行する
   ```powershell
   .\scripts\deploy-web.ps1
   ```

スクリプトは、次を順に行います。

1. 公開してよい状態かの確認（`main` ブランチ・未コミットなし・`origin/main` と同じ）。満たさないと止まる
2. Web 版の書き出し（約1分）
3. 公開の確認（`y` と答えたときだけ進む）
4. サーバーへのコピー（鍵のパスフレーズを2回聞かれる）→ 権限の修正 → 公開できたかの確認

| オプション | 意味 |
| --- | --- |
| `-DryRun` | 確認と書き出しまで。サーバーには接続しない |
| `-SkipBuild` | 書き出しを省き、いまある `dist` を公開する |
| `-Prune` | 公開後、30日以上更新のない古いファイルをサーバーから消す |
| `-Force` | `main` などの確認を省く（通常は使わない） |

環境変数（任意）: `REN_KEI_SSH_USER`（既定 `ubuntu`）、`REN_KEI_SSH_KEY`（既定 `~\.ssh\ren-kei-sakura`）、`REN_KEI_DOMAIN`（既定 `ren-kei.app`）。

### 更新の方式
- 画像・JavaScript などの**ファイル名にはハッシュが付く**ため、新しいファイルを先にコピーし、**`index.html` を最後に1回の置き換えで差し替える**。公開の途中で、画面が壊れた状態にならない。
- 古いファイルは、古い `index.html` を持つブラウザのために、しばらく残す（`-Prune` で消せる）。

## 3. Firebase のデプロイとの関係

| 変更の種類 | 反映の方法 |
| --- | --- |
| 画面・アプリ | 上の手順（`deploy-web.ps1`） |
| Cloud Functions | `firebase deploy --only functions:<関数名>`（本番なので、内容を確認してから） |
| Security Rules | `firebase deploy --only firestore:rules,storage`（同上） |

画面が新しい Functions を前提にする変更は、**Functions を先にデプロイ**してから画面を公開する（逆だと、一時的にエラーになる）。

## 4. つまずきやすい点

- **白い画面で、ブラウザの Console に `Unexpected token '<'` と出る**: サーバー上のファイルの権限が厳しく、nginx が読めずに 403（HTML）を返している。Windows の `scp -r` で、フォルダーが `drwx------` になることが原因。`deploy-web.ps1` は、コピーのたびに `chmod -R a+rX /var/www/ren-kei` を実行して防いでいる。手動でコピーしたときは、同じ行を実行する。
- **学校のネットワークでブロックされる**: 新しく取得したドメインは、学校のフィルターに止められることがある（403 と「利用規定に違反するページ」の画面）。サーバーの問題ではない。確認はモバイル通信などで行う。学校の回線で使うには、先生（ネットワークの管理者）に許可を依頼する。
- **公開しても古い画面が出る**: 通常は、`index.html` を `no-cache` にしてあるため、次の読み込みで新しくなる。それでも古いときは `Ctrl + Shift + R`（強制再読み込み）で新しくなる。
- **`/_expo/` や `/assets/` で 404 が出る**: ファイルが無いとき、`index.html` ではなく 404 を返す設定のため。`dist` に、そのファイルが含まれているか、コピーが途中で止まっていないかを確認する（「5. nginx の設定」を参照）。
- **サーバー上のファイルを直接編集しない**: 公開フォルダーは、書き出した結果を置く場所。編集は、常にリポジトリで行う（次の公開で上書きされる）。

## 5. nginx の設定

サーバーを作り直すときのために、設定の内容を残します（秘密は含みません）。設定ファイルは、サーバーの次の2か所にあります。

| ファイル | 役割 |
| --- | --- |
| `/etc/nginx/sites-available/ren-kei.app`（`sites-enabled` に同名のリンク） | サイトの設定。HTTPS の部分は certbot が書き込んだもので、`# managed by Certbot` の行は触らない |
| `/etc/nginx/conf.d/ren-kei-gzip.conf` | 圧縮の設定（Ubuntu の初期設定では、HTML 以外が圧縮されないため） |

### 圧縮（`conf.d/ren-kei-gzip.conf`）

```nginx
gzip_vary on;
gzip_comp_level 6;
gzip_min_length 1024;
gzip_types text/plain text/css text/xml application/json application/javascript text/javascript application/xml image/svg+xml;
```

画像・音声・動画は、すでに圧縮されているため、対象にしない。本体の JavaScript（約4.17MB）が、約1/3〜1/4になる（2026-12 に設定。実測はサーバーで `curl -H "Accept-Encoding: gzip"` で確認した）。

### サイトの設定（`sites-available/ren-kei.app` の 443 番のサーバーの中）

```nginx
root /var/www/ren-kei;
index index.html;

# アプリのURL(/mypage など)を直接開いても、index.html を返す
location / {
    try_files $uri $uri/ /index.html;
}

# ファイル名にハッシュが付く本体・画像・音声は、1年間キャッシュさせる。
# ファイルが無いときは index.html ではなく 404 を返す
location /_expo/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}

# index.html は毎回更新を確認させる（公開を更新したとき、すぐ新しい版になる）
location = /index.html {
    add_header Cache-Control "no-cache";
}
```

- `/_expo/` と `/assets/` は、書き出しのたびに**ファイル名のハッシュが変わる**ので、長期間のキャッシュで問題ない（内容が変われば、別の名前になる）。
- この2つのフォルダーでファイルが見つからないときに 404 を返すのは、**`index.html`（HTML）が JavaScript として読まれて `Unexpected token '<'` になり、原因が分かりにくくなるのを防ぐため**。
- `index.html` を `no-cache` にしているので、公開を更新したあと、ブラウザは次の読み込みで新しい版を取りにいく。

### 設定を変えるときの手順
1. 変更前に、バックアップを取る（`sudo cp ren-kei.app ren-kei.app.bak`）
2. 変更したら、`sudo nginx -t` で検査し、通ったときだけ `sudo systemctl reload nginx` で反映する
3. 戻すときは、バックアップを戻して、同じく検査してから反映する

## 6. サーバーの安全対策（実施済み）

- SSH は**鍵のみ**（パスワードでのログインは無効、root での直接ログインも禁止）。設定は `/etc/ssh/sshd_config.d/00-ren-kei.conf`
- ファイアウォール（ufw）は **22・80・443 番のみ**許可
- OS のセキュリティ更新は自動（`unattended-upgrades`）。カーネル更新のあとは、ログイン時の `System restart required` の案内に従って再起動する
- fail2ban が有効（SSH を5回失敗すると10分間拒否）
- nginx は `server_tokens off`（バージョンを外に見せない）

サーバーに入る人は、**各自が自分の鍵を作り、公開鍵（`.pub`）だけを管理者に渡す**。管理者がサーバーの `~/.ssh/authorized_keys` に1行ずつ追加する。外す人は、その1行を消すだけでよい。パスワードの共有はしない。

## 7. 運用の記録（要記入）

| 項目 | 内容 |
| --- | --- |
| ドメインの管理者（登録アカウント） | 要記入（人が抜けても引き継げるよう、共有できるメールアドレスで登録する） |
| ドメインの更新日 | 要記入（自動更新を有効にし、支払い方法の期限も確認する） |
| サーバーの期限 | 2027年3月末 |
| サーバーの管理者 | 要記入 |

## 8. 今後の課題

- Firebase Authentication の「承認済みドメイン」への `ren-kei.app` の追加（いまのメール・パスワード方式では必須ではないが、Google ログインやメールのリンクなどを足すときに必要になる。あわせて、Google Cloud の API キーに、使えるドメインの制限がかかっていないかも確認する）
- スマホ実機での通しの確認（カメラ・採点・録画・音楽・投稿。特に iPhone の Safari）
- サーバーの期限（2027年3月末）以降の移行先の検討
