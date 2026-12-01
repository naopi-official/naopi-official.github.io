// スプレッドシート「なおぴ公式サイト お知らせ」の Apps Script（拡張機能 → Apps Script に貼る）
// ・setup()    … 「今週の予定」シートを、今週＋来週の14行（日付つき）に作り直し、毎週の切り替えを登録する。最初に1回だけ実行
// ・rollWeek() … 毎週月曜 0時台に自動実行。来週の行を今週へ上げ、来週の行を空にして日付を1週間進める
// サイトは日付を見て表示するので、日本時間の月曜 0:00（日曜 23:59 の次）ちょうどに来週の分へ切り替わる。
// rollWeek はシートの見た目を整えるだけ（遅れて動いてもサイトの表示はずれない）。

const SHEET = '今週の予定';
const TZ = 'Asia/Tokyo';
const DAY = 86400000;
const HEAD = ['日付', '曜日', '時間', '内容', 'ひとこと'];
const NOTES = [
  '日付は自動で入ります。消したり変えたりしないでね',
  '曜日は自動で入ります',
  '例：20:00〜　未定なら空欄でOK（「時間未定」と出ます）',
  '例：VALORANTランク　空欄か「おやすみ」と書くと🌙おやすみ表示になります',
  'カードの下に小さく出る一言（なくてOK）。例：コラボあり！',
];

// 日本時間の今週の月曜（UTCの値で持つ）
function thisMonday_() {
  const now = new Date();
  const [y, m, d, u] = Utilities.formatDate(now, TZ, 'yyyy,M,d,u').split(',').map(Number);
  return Date.UTC(y, m - 1, d - (u - 1));
}
function ymd_(t) { return Utilities.formatDate(new Date(t), 'UTC', 'yyyy/MM/dd'); }
function parse_(s) {
  const m = String(s).match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
}
function writeDates_(sh, monday) {
  const rows = [];
  for (let i = 0; i < 14; i++) rows.push([ymd_(monday + i * DAY)]);
  sh.getRange(2, 1, 14, 1).setNumberFormat('yyyy/mm/dd').setValues(rows);
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET);
  // 前の形式（曜日,時間,内容,ひとこと）で書いてある予定は、今週の行に引き継ぐ
  const old = sh.getRange(1, 1, 8, 4).getDisplayValues();
  const keep = old[0][0] === '曜日' ? old.slice(1).map(r => [r[1], r[2], r[3]]) : null;
  // もう新しい形式なら、書いてある予定（時間・内容・ひとこと 14行）をそのまま残す（もう一度実行しても消えない）
  const keep14 = old[0][0] === '日付' ? sh.getRange(2, 3, 14, 3).getDisplayValues() : null; // 見えている文字のまま（時間が日付に化けないように）

  sh.getRange('A1:Z100').clear().clearNote();
  sh.getRange(1, 1, 1, 5).setValues([HEAD]).setFontWeight('bold').setBackground('#fff2cc');
  HEAD.forEach((_, i) => sh.getRange(1, i + 1).setNote(NOTES[i]));
  writeDates_(sh, thisMonday_());
  const days = [];
  for (let r = 2; r <= 15; r++) days.push([`=CHOOSE(WEEKDAY(A${r},2),"月","火","水","木","金","土","日")`]);
  sh.getRange(2, 2, 14, 1).setFormulas(days);
  sh.getRange(2, 3, 14, 1).setNumberFormat('@'); // 時間の列は文字のまま（21:00 が 1899/12/30 にならないように）
  if (keep) sh.getRange(2, 3, 7, 3).setValues(keep);
  if (keep14) sh.getRange(2, 3, 14, 3).setValues(keep14);
  sh.getRange(2, 1, 14, 2).setFontColor('#8a7a66');
  sh.getRange(9, 1, 7, 5).setBackground('#eaf4fb'); // 来週の行は水色
  sh.getRange('G2').setValue('← 今週（サイトに表示中）').setFontColor('#8a7a66');
  sh.getRange('G9').setValue('← 来週（月曜0:00にサイトが切り替わります）').setFontColor('#8a7a66');
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 95); sh.setColumnWidth(2, 50); sh.setColumnWidth(3, 110);
  sh.setColumnWidth(4, 300); sh.setColumnWidth(5, 300);
  sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => p.remove());
  sh.getRange(2, 1, 14, 2).protect().setDescription('日付と曜日（自動）').setWarningOnly(true);

  // 毎週月曜 0時台に rollWeek を実行（前に登録したものは消してから）
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'rollWeek').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('rollWeek').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(0).inTimezone(TZ).create();
}

function rollWeek() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
  const monday = thisMonday_();
  for (let n = 0; n < 60; n++) {
    const first = parse_(sh.getRange('A2').getDisplayValue());
    if (!(first < monday)) return; // もう今週になっている
    if (first + 7 * DAY >= monday) {
      sh.getRange(2, 3, 7, 3).setValues(sh.getRange(9, 3, 7, 3).getDisplayValues()); // 来週 → 今週（見えている文字のまま）
    } else {
      sh.getRange(2, 3, 7, 3).clearContent(); // 2週以上たっていたら空に
    }
    sh.getRange(9, 3, 7, 3).clearContent();
    writeDates_(sh, first + 7 * DAY);
  }
}

// 「お知らせ」シート：リンク欄（D列）・画像欄（F列）にURLを貼ると、ページ名の「リンクチップ」になり、
// 公開CSVにはページ名しか出ない。リンクが付いている文字は URL そのものに書き換える
// （貼ったとき自動。fixNoticeLinks を実行すると全部の行。setupNotices は見出しの準備と全行の書き換え）
const NOTICE_URL_COLS = [4, 6];
function fixLinks_(sh, row, rows, col) {
  const rng = sh.getRange(row, col, rows, 1);
  const rich = rng.getRichTextValues();
  const text = rng.getDisplayValues();
  let changed = 0;
  const out = text.map(([t], i) => {
    if (/^https?:\/\//i.test(t.trim())) return [t];
    const urls = rich[i][0].getRuns().map(r => r.getLinkUrl()).filter(Boolean);
    const one = rich[i][0].getLinkUrl();
    const list = urls.length ? [...new Set(urls)] : (one ? [one] : []);
    if (list.length) { changed++; return [list.join('\n')]; }
    return [t];
  });
  if (changed) rng.setValues(out);
  return changed;
}
function fixNoticeLinks() {
  const sh = SpreadsheetApp.getActive().getSheetByName('お知らせ');
  if (sh.getLastRow() < 2) return 0;
  let n = 0;
  for (const col of NOTICE_URL_COLS) n += fixLinks_(sh, 2, sh.getLastRow() - 1, col);
  Logger.log('URLに直した数: ' + n);
  return n;
}
function setupNotices() {
  const sh = SpreadsheetApp.getActive().getSheetByName('お知らせ');
  sh.getRange('A1').setValue('公開日').setNote('例：2026/12/03。この日（日本時間の0時）になるまでサイトに出ません。予約投稿に使えます');
  sh.getRange('D1').setNote('関係するページのURL（なくてもOK）。貼ると自動でURLの文字に直ります');
  const f1 = sh.getRange('F1');
  f1.setValue('画像').setNote('「挿入 → 画像 → セル内に画像を挿入」でOK（自動でドライブに保存され、リンクに変わります）。画像のURLやドライブの共有リンクを貼ってもOK。URLならセルの中で改行（Ctrl+Enter）して複数入れられます');
  sh.getRange('A1').copyFormatToRange(sh, 6, 6, 1, 1);
  f1.setFontWeight('bold');
  sh.setColumnWidth(6, 260);
  fixNoticeLinks();
}
function onEdit(e) {
  const r = e && e.range;
  if (!r || r.getSheet().getName() !== 'お知らせ' || r.getLastRow() < 2) return;
  const top = Math.max(r.getRow(), 2);
  for (const col of NOTICE_URL_COLS) {
    if (r.getColumn() <= col && col <= r.getLastColumn()) fixLinks_(r.getSheet(), top, r.getLastRow() - top + 1, col);
  }
}

// 画像欄（F列）に「セル内に画像を挿入」した画像は、公開CSVに出ない。
// ドライブのフォルダに保存して「リンクを知っている全員が閲覧可」にし、セルをその共有リンクに置き換える。
// setupImages() を1回実行すると、変更があるたびに自動で動く（onChangeImages）
const IMAGE_FOLDER = 'なおぴ公式サイト お知らせ画像';
function imageFolder_() {
  const it = DriveApp.getFoldersByName(IMAGE_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(IMAGE_FOLDER);
}
function convertNoticeImages() {
  const sh = SpreadsheetApp.getActive().getSheetByName('お知らせ');
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const vals = sh.getRange(2, 6, last - 1, 1).getValues();
  let n = 0, folder = null;
  vals.forEach(([v], i) => {
    if (!v || typeof v !== 'object' || v.valueType !== SpreadsheetApp.ValueType.IMAGE) return;
    const row = i + 2;
    let blob = null;
    try {
      const res = UrlFetchApp.fetch(v.getContentUrl(), {
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true,
      });
      if (res.getResponseCode() === 200) blob = res.getBlob();
    } catch (err) { Logger.log(row + '行目: ' + err); }
    if (!blob) {
      const src = v.getUrl && v.getUrl();
      if (src && /^https:\/\//i.test(src)) { sh.getRange(row, 6).setValue(src); n++; }
      else Logger.log(row + '行目の画像を読めませんでした');
      return;
    }
    folder = folder || imageFolder_();
    const file = folder.createFile(blob.setName('お知らせ' + row + '行目_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd_HHmmss')));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    sh.getRange(row, 6).setValue('https://drive.google.com/file/d/' + file.getId() + '/view');
    n++;
  });
  Logger.log('ドライブに保存した画像: ' + n);
  return n;
}
function onChangeImages() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return;
  try { convertNoticeImages(); } finally { lock.releaseLock(); }
}
function setupImages() {
  const ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onChangeImages').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onChangeImages').forSpreadsheet(ss).onChange().create();
  ss.getSheetByName('お知らせ').getRange('F1').setNote('「挿入 → 画像 → セル内に画像を挿入」でOK（自動でドライブに保存され、リンクに変わります）。画像のURLやドライブの共有リンクを貼ってもOK。URLならセルの中で改行（Ctrl+Enter）して複数入れられます');
  convertNoticeImages();
}

// 「使い方」シートの今週の予定の書き方（17行目から下）を書き直す
function updateHelp() {
  const sh = SpreadsheetApp.getActive().getSheetByName('使い方');
  const lines = [
    '📅 今週の予定の書き方（「今週の予定」シート）',
    '',
    '① 白い行が「今週」、水色の行が「来週」。日付と曜日は自動で入るので、時間・内容・ひとことだけ書く',
    '② 時間：例）20:00〜　未定なら空欄でOK（「時間未定」と出ます）',
    '③ 内容：例）VALORANTランク　空欄か「おやすみ」で 🌙おやすみ 表示',
    '④ ひとこと：カードの下に小さく出る一言（なくてOK）',
    '',
    '・サイトに出るのは「今週」の分だけ。日曜23:59が過ぎる（月曜0:00）と、自動で「来週」の分に切り替わります',
    '・月曜の0時台に、来週の行が今週の行へ自動で上がり、来週の行は空になります（次の週の予定をそこに書いてね）',
    '・今日のカードには「🌷 TODAY」が出ます',
    '・1週間ぜんぶ空欄だと、サイトの「今週の予定」欄ごと隠れます',
    '・書いてからサイトに出るまで、最大で数分かかります',
    '・日付・曜日の列と1行目（見出し）、シートの名前は変えないでください',
  ];
  sh.getRange('A17:A45').clearContent().setFontWeight('normal');
  sh.getRange(17, 1, lines.length, 1).setValues(lines.map(l => [l]));
  sh.getRange('A17').setFontWeight('bold');
}

// 画像の自動変換に必要な権限（ドライブ・画像の読み込み）を確認画面で求めてから、setupImages を実行する
// （一度確認画面を閉じると自動では出なくなるため。実行ログの「権限を付与するにはここをクリック」から許可）
function allowImages() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, [
    'https://www.googleapis.com/auth/script.external_request',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/script.scriptapp',
    'https://www.googleapis.com/auth/spreadsheets',
  ]);
  setupImages();
}

// 「使い方」シートを全部書き直す（お知らせ＋今週の予定）
function updateHelpAll() {
  const sh = SpreadsheetApp.getActive().getSheetByName('使い方');
  const lines = [
    '🌷 お知らせの書き方（このシートはサイトには出ません）',
    '',
    '① 「お知らせ」シートの、いちばん下の空いている行に書く（行を消したり並べ替えたりしない）',
    '② 公開日：2026/12/03 の形で。この日（日本時間の0時）になるまでサイトに出ません（予約投稿に使えます）',
    '③ タイトル：一言で（例：誕生日配信やります）',
    '④ 本文：くわしい内容。セルの中で改行（Ctrl+Enter）もOK（なくてもOK）',
    '⑤ リンク：関係するページのURL（なくてもOK）。貼ると自動でURLの文字に直ります',
    '⑥ 表示：チェックを付けるとサイトに出る',
    '⑦ 画像：「挿入 → 画像 → セル内に画像を挿入」で入れる（なくてもOK）。自動でドライブに保存され、リンクに変わります',
    '　　※「セルの上に画像を挿入」だとサイトに出ません。そのときは、そのセルを選んでから画像の ⋮ →「選択したセルに画像を置く」',
    '　　※画像のURLやGoogleドライブの共有リンク（「リンクを知っている全員」に共有）を貼ってもOK',
    '',
    '・トップには日付とタイトルだけが新しい順に5件まで並び、押すと本文・画像・リンクつきのページが開きます',
    '・消したいときは、行を消さずにチェックを外すだけでOK（行が灰色になります）',
    '・書いてからサイトに出るまで、最大5分ほどかかります',
    '・チェックを外した行も、公開データからは読めます。まだ秘密の情報や個人情報は書かないでください',
    '・「お知らせ」シートの1行目（見出し）と、シートの名前・順番は変えないでください',
    '',
    '公式サイト：https://naopi-official.github.io/',
    '',
    '📅 今週の予定の書き方（「今週の予定」シート）',
    '',
    '① 白い行が「今週」、水色の行が「来週」。日付と曜日は自動で入るので、時間・内容・ひとことだけ書く',
    '② 時間：例）20:00〜　未定なら空欄でOK（「時間未定」と出ます）',
    '③ 内容：例）VALORANTランク　空欄か「おやすみ」で 🌙おやすみ 表示',
    '④ ひとこと：カードの下に小さく出る一言（なくてOK）',
    '',
    '・サイトに出るのは「今週」の分だけ。日曜23:59が過ぎる（月曜0:00）と、自動で「来週」の分に切り替わります',
    '・月曜の0時台に、来週の行が今週の行へ自動で上がり、来週の行は空になります（次の週の予定をそこに書いてね）',
    '・今日のカードには「🌷 TODAY」が出ます',
    '・1週間ぜんぶ空欄だと、サイトの「今週の予定」欄ごと隠れます',
    '・書いてからサイトに出るまで、最大で数分かかります',
    '・日付・曜日の列と1行目（見出し）、シートの名前は変えないでください',
  ];
  sh.getRange('A1:A60').clearContent().setFontWeight('normal');
  sh.getRange(1, 1, lines.length, 1).setValues(lines.map(l => [l]));
  lines.forEach((l, i) => { if (/^(🌷|📅)/.test(l)) sh.getRange(i + 1, 1).setFontWeight('bold'); });
}
