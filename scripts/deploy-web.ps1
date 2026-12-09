<#
.SYNOPSIS
  Web版を書き出して、本番サーバー(https://ren-kei.app)に公開する。

.DESCRIPTION
  1. 公開してよい状態か確かめる(main ブランチ・未コミットなし・origin/main と同じ)
  2. expo export で Web版を書き出す(Ren-kei_procon\dist)
  3. 確認のあと、サーバーへコピーし、権限を直し、公開できたか確かめる

  サーバーの IP アドレスは、リポジトリに書かず、環境変数で渡す。
  必要な環境変数:
    REN_KEI_SERVER    サーバーの IP アドレス(必須)
  あれば使う環境変数:
    REN_KEI_SSH_USER  既定 ubuntu
    REN_KEI_SSH_KEY   既定 ~\.ssh\ren-kei-sakura
    REN_KEI_DOMAIN    既定 ren-kei.app(公開できたかの確認に使う)

  使い方は docs/design/web-hosting.md を参照。

.PARAMETER SkipBuild
  書き出しを省き、いまある dist をそのまま公開する。

.PARAMETER Prune
  公開後、30日以上前から更新されていない古いファイルを、サーバーから消す。

.PARAMETER DryRun
  確認と書き出しまでで止める(サーバーには接続しない)。

.PARAMETER Force
  main ブランチ・未コミット・origin/main との差の確認を省く(通常は使わない)。

.PARAMETER PrintRemoteScript
  サーバーで実行するスクリプトを表示して終了する(確認・試験用)。
#>
[CmdletBinding()]
param(
  [switch]$SkipBuild,
  [switch]$Prune,
  [switch]$DryRun,
  [switch]$Force,
  [switch]$PrintRemoteScript
)

$ErrorActionPreference = 'Stop'

# サーバーで実行するスクリプト。ASCII文字だけにする(ssh経由で文字化けさせないため)。
# 引数: 1=受け取り用の一時フォルダー 2=公開フォルダー 3=古いファイルを消すか(0/1) 4=公開確認をするか(0/1) 5=ドメイン
$remoteScript = @'
set -eu
STAGE="$1"; WWW="$2"; PRUNE="$3"; VERIFY="$4"; DOMAIN="$5"

[ -d "$STAGE" ] || { echo "ERROR: upload folder not found: $STAGE"; exit 1; }
[ -f "$STAGE/index.html" ] || { echo "ERROR: index.html is missing in the upload"; exit 1; }
mkdir -p "$WWW"

# Make the upload readable first (scp from Windows can create drwx------ folders)
chmod -R a+rX "$STAGE"

# 1) Copy everything except index.html. File names contain hashes, so old files
#    can stay for browsers that still hold the old index.html.
( cd "$STAGE" && tar cf - --exclude=./index.html . ) | ( cd "$WWW" && tar xmf - --no-same-owner --no-same-permissions )

# 2) Replace index.html last, in one atomic rename.
cp "$STAGE/index.html" "$WWW/index.html.new"
chmod 644 "$WWW/index.html.new"
mv -f "$WWW/index.html.new" "$WWW/index.html"

# 3) nginx must be able to read everything (otherwise: 403 / white screen)
chmod -R a+rX "$WWW"
rm -rf "$STAGE"

if [ "$PRUNE" = "1" ]; then
  find "$WWW" -mindepth 1 -type f -mtime +30 ! -name index.html -delete
  find "$WWW" -mindepth 1 -type d -empty -delete
  echo "pruned files older than 30 days"
fi

if [ "$VERIFY" = "1" ]; then
  JS=$(grep -o '/_expo/static/js/web/[^"]*\.js' "$WWW/index.html" | head -1 || true)
  [ -n "$JS" ] || { echo "ERROR: no JavaScript bundle found in index.html"; exit 1; }
  RESULT=$(curl -s -o /dev/null -w "%{http_code} %{content_type}" "https://$DOMAIN$JS" || true)
  echo "VERIFY: https://$DOMAIN$JS -> $RESULT"
  case "$RESULT" in
    "200 application/javascript"*|"200 text/javascript"*) echo "VERIFY OK" ;;
    *) echo "ERROR: the bundle is not served as JavaScript"; exit 1 ;;
  esac
fi
echo "DEPLOY DONE"
'@
# 改行を LF にそろえる(Windowsの改行のままだとサーバーで動かない)
$remoteScript = ($remoteScript -replace "`r`n", "`n").TrimEnd() + "`n"

if ($PrintRemoteScript) {
  [Console]::Out.Write($remoteScript)
  return
}

function Fail([string]$message) {
  Write-Host "中止: $message" -ForegroundColor Red
  exit 1
}

# 外部コマンド(npx・git・scp・ssh)は、案内を標準エラーに出すだけでも、
# PowerShell が「エラー」として止めてしまうことがある。成否は終了コードで判断するので、
# 実行中だけ止まらない設定にする。
function Invoke-Native([scriptblock]$Block) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { & $Block } finally { $ErrorActionPreference = $previous }
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$appDir = Join-Path $repoRoot 'Ren-kei_procon'
$distDir = Join-Path $appDir 'dist'

# --- 設定(環境変数) ---
$server = $env:REN_KEI_SERVER
$sshUser = if ($env:REN_KEI_SSH_USER) { $env:REN_KEI_SSH_USER } else { 'ubuntu' }
$sshKey = if ($env:REN_KEI_SSH_KEY) { $env:REN_KEI_SSH_KEY } else { Join-Path $env:USERPROFILE '.ssh\ren-kei-sakura' }
$domain = if ($env:REN_KEI_DOMAIN) { $env:REN_KEI_DOMAIN } else { 'ren-kei.app' }
$webRoot = '/var/www/ren-kei'

if (-not $DryRun) {
  if (-not $server) { Fail '環境変数 REN_KEI_SERVER(サーバーのIPアドレス)が設定されていません。' }
  if ($server -notmatch '^[A-Za-z0-9.\-]+$') { Fail 'REN_KEI_SERVER の形式が正しくありません。' }
  if ($sshUser -notmatch '^[a-z_][a-z0-9_\-]*$') { Fail 'REN_KEI_SSH_USER の形式が正しくありません。' }
  if ($domain -notmatch '^[A-Za-z0-9.\-]+$') { Fail 'REN_KEI_DOMAIN の形式が正しくありません。' }
  if (-not (Test-Path $sshKey)) { Fail "SSH鍵が見つかりません: $sshKey" }
  foreach ($cmd in @('ssh', 'scp')) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { Fail "$cmd コマンドが見つかりません。" }
  }
}

# --- 1. 公開してよい状態か確かめる ---
Write-Host '== 1/4 公開してよい状態か確認' -ForegroundColor Cyan
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail 'git コマンドが見つかりません。' }
Invoke-Native { git -C $repoRoot fetch -q origin }
if ($LASTEXITCODE -ne 0) { Fail 'git fetch に失敗しました(ネットワークを確認してください)。' }
$branch = (git -C $repoRoot rev-parse --abbrev-ref HEAD).Trim()
$commit = (git -C $repoRoot rev-parse --short HEAD).Trim()
if (-not $Force) {
  if ($branch -ne 'main') { Fail "main ブランチではありません(いま: $branch)。公開は main から行ってください。" }
  if (git -C $repoRoot status --porcelain) { Fail '未コミットの変更があります。コミットするか、元に戻してください。' }
  $counts = (git -C $repoRoot rev-list --left-right --count origin/main...HEAD).Trim() -split '\s+'
  if ([int]$counts[0] -gt 0) { Fail "origin/main より古い状態です(未取得のコミット $($counts[0]) 件)。git pull してください。" }
  if ([int]$counts[1] -gt 0) { Fail "origin/main に載っていないコミットが $($counts[1]) 件あります。PR を merge してから公開してください。" }
}
Write-Host "  ブランチ: $branch / コミット: $commit"

# --- 2. 書き出し ---
if ($SkipBuild) {
  Write-Host '== 2/4 書き出し(省略: 既存の dist を使う)' -ForegroundColor Cyan
} else {
  Write-Host '== 2/4 Web版を書き出し(約1分)' -ForegroundColor Cyan
  Push-Location $appDir
  try {
    Invoke-Native { npx expo export --platform web --clear }
    if ($LASTEXITCODE -ne 0) { Fail 'expo export に失敗しました。' }
  } finally {
    Pop-Location
  }
}
if (-not (Test-Path (Join-Path $distDir 'index.html'))) { Fail "dist\index.html がありません: $distDir" }
if (-not (Test-Path (Join-Path $distDir '_expo'))) { Fail 'dist\_expo がありません(書き出しが不完全です)。' }
$distSize = [math]::Round(((Get-ChildItem $distDir -Recurse -File | Measure-Object Length -Sum).Sum) / 1MB, 1)
Write-Host "  dist: $distSize MB"

if ($DryRun) {
  Write-Host '== DryRun: ここで止めます(サーバーには接続していません)。' -ForegroundColor Yellow
  return
}

# --- 3. 確認 ---
Write-Host '== 3/4 公開の確認' -ForegroundColor Cyan
Write-Host "  公開先 : https://$domain (サーバーの $webRoot)"
Write-Host "  内容   : コミット $commit の書き出し($distSize MB)"
if ($Prune) { Write-Host '  古いファイル(30日以上更新なし)も消します。' }
$answer = Read-Host '  本番に公開します。よろしいですか? (y/N)'
if ($answer -ne 'y') { Fail '公開を取りやめました。' }

# --- 4. 公開 ---
Write-Host '== 4/4 公開(鍵のパスフレーズを2回聞かれます)' -ForegroundColor Cyan
$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$stage = "/tmp/ren-kei-deploy-$stamp"
$target = "${sshUser}@${server}"

Invoke-Native { scp -i $sshKey -r $distDir "${target}:$stage" }
if ($LASTEXITCODE -ne 0) { Fail 'scp(アップロード)に失敗しました。' }

$b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($remoteScript))
$pruneFlag = if ($Prune) { '1' } else { '0' }
$remoteCommand = "echo $b64 | base64 -d | bash -s -- '$stage' '$webRoot' '$pruneFlag' '1' '$domain'"
Invoke-Native { ssh -i $sshKey $target $remoteCommand }
if ($LASTEXITCODE -ne 0) { Fail 'サーバー側の処理に失敗しました。上の表示を確認してください。' }

Write-Host ''
Write-Host "公開しました: https://$domain (コミット $commit)" -ForegroundColor Green
Write-Host '  ブラウザでは Ctrl+Shift+R(強制再読み込み)で新しい版が表示されます。'
Write-Host '  学校の回線ではブロックされることがあります。確認はモバイル通信などで行ってください。'
