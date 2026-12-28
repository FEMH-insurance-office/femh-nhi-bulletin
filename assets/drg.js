// DRG 查詢。1,068 筆全部在瀏覽器比對，跟給付規則查詢同一個做法。
// 網址就是狀態：?q= 關鍵字、?mdc=、?pm=、?sort=、?p=（權重適用期間），貼給同事會回到同一個畫面。
(function () {
  'use strict';

  var PAGE = 100;
  var data = null, view = [], shown = 0, terms = [];
  var F = {};                         // 欄位名 → 陣列位置

  function $(id) { return document.getElementById(id); }
  var dq = $('dq'), body = $('dbody'), count = $('dcount');
  var more = $('dmore'), empty = $('dempty');
  var selMdc = $('dmdc'), selPm = $('dpm'), selSort = $('dsort'), selPer = $('dper');

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function num(n) {
    return (n === null || n === undefined || n === '') ? '—' : Number(n).toLocaleString('en-US');
  }

  // 全形英數、全形空白一律轉半形再比；「DRG00101」「drg 00101」都當 00101
  function norm(s) {
    return String(s || '').replace(/[！-～]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
    }).replace(/　/g, ' ').toLowerCase();
  }

  function parseTerms(q) {
    return norm(q).replace(/\bdrg\s*(?=[0-9a-z])/g, '').split(/\s+/).filter(Boolean);
  }

  // 把命中的字標出來。先跳脫再標，標記用的 <mark> 不會被當成資料
  function hl(s) {
    if (!terms.length || !s) { return esc(s); }
    var low = norm(s), marks = [];
    terms.forEach(function (t) {
      var i = low.indexOf(t);
      while (i >= 0) { marks.push([i, i + t.length]); i = low.indexOf(t, i + t.length); }
    });
    if (!marks.length) { return esc(s); }
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    marks.forEach(function (m) {
      if (m[0] < pos) { return; }
      out += esc(s.slice(pos, m[0])) + '<mark>' + esc(s.slice(m[0], m[1])) + '</mark>';
      pos = m[1];
    });
    return out + esc(s.slice(pos));
  }

  function params() { return new URLSearchParams(location.search); }

  function mdcLabel(m) {
    if (m === 'PRE') { return 'PRE'; }
    if (m === 'UN') { return '不相關'; }
    return 'MDC' + m;
  }

  function mdcTitle(m) {
    var x = data.mdcs[m];
    return x ? (x.zh + (x.en ? ' ' + x.en : '')) : '';
  }

  // 字依序出現就算（「剖腹產」→「剖腹生產」）。只在完全比對查不到時才用
  function subseq(hay, t) {
    var k = 0;
    for (var i = 0; i < hay.length && k < t.length; i++) { if (hay[i] === t[k]) { k++; } }
    return k === t.length;
  }

  function match(loose) {
    var it = data.items, mdc = selMdc.value, pm = selPm.value, out = [];
    for (var i = 0; i < it.length; i++) {
      var r = it[i];
      if (mdc && r[F.mdc] !== mdc) { continue; }
      if (pm && r[F.pm] !== pm) { continue; }
      if (terms.length) {
        var ok = true;
        for (var j = 0; j < terms.length && ok; j++) {
          var t = terms[j];
          if (norm(r[F.code]).indexOf(t) >= 0 || norm(r[F.en]).indexOf(t) >= 0) { continue; }
          var zh = norm(r[F.zh]);
          ok = loose ? subseq(zh, t) : zh.indexOf(t) >= 0;
        }
        if (!ok) { continue; }
      }
      out.push(r);
    }
    return out;
  }

  var loose = false;
  function compute() {
    var sort = selSort.value;
    terms = parseTerms(dq.value);
    view = match(false);
    // 只有中文詞（2 字以上）才放寬，英文或代碼打錯放寬了只會撈出一堆雜訊
    loose = !view.length && terms.length > 0 &&
      terms.every(function (t) { return /[\u4e00-\u9fff]/.test(t) && t.length >= 2; });
    if (loose) { view = match(true); }
    // 打的是代碼開頭（00101、N0）就把代碼相符的排最前面
    var codeFirst = terms.length === 1 && /^[0-9a-z]+$/.test(terms[0]);
    if (sort === 'code') {
      view.sort(function (a, b) { return a[F.code] < b[F.code] ? -1 : a[F.code] > b[F.code] ? 1 : 0; });
    } else if (sort === 'rw-desc' || sort === 'rw-asc') {
      var s = sort === 'rw-desc' ? -1 : 1;
      view.sort(function (a, b) { return s * ((a[F.rw] || 0) - (b[F.rw] || 0)); });
    } else if (codeFirst) {
      var t = terms[0];
      view = view.filter(function (r) { return norm(r[F.code]).indexOf(t) === 0; })
        .concat(view.filter(function (r) { return norm(r[F.code]).indexOf(t) !== 0; }));
    }
    body.innerHTML = '';
    shown = 0;
    draw();
    var n = data.items.length;
    count.textContent = (view.length === n)
      ? '共 ' + num(n) + ' 項 DRG'
      : (loose ? '沒有完全相符的名稱，以下 ' + num(view.length) + ' 項是字序相近的結果（共 ' + num(n) + ' 項）'
               : '符合 ' + num(view.length) + ' 項（共 ' + num(n) + ' 項）');
    empty.hidden = view.length > 0;
  }

  function rwCell(r) {
    var rw = r[F.rw];
    var h = rw ? Number(rw).toFixed(4) : '<span class="muted">核實申報</span>';
    if (r[F.few]) { h += ' <i class="drgflag" title="個案數<20，暫以核實申報">＊</i>'; }
    if (r[F.logic]) { h += ' <i class="drgflag" title="違反單向邏輯已校正之權重">●</i>'; }
    return h;
  }

  function draw() {
    var h = '';
    var end = Math.min(shown + PAGE, view.length);
    for (var i = shown; i < end; i++) {
      var r = view[i];
      var zh = r[F.zh];
      h += '<tr>' +
        '<td><code>' + hl(r[F.code]) + '</code></td>' +
        '<td class="drgname">' +
          (zh ? '<b>' + hl(zh) + '</b>' : '<span class="muted">（原表無中文名稱）</span>') +
          '<span class="en">' + hl(r[F.en]) + '</span></td>' +
        '<td title="' + esc(mdcTitle(r[F.mdc])) + '">' + esc(mdcLabel(r[F.mdc])) + '</td>' +
        '<td>' + (r[F.pm] === 'P' ? '外科' : r[F.pm] === 'M' ? '內科' : '') + '</td>' +
        '<td class="n">' + rwCell(r) + '</td>' +
        '<td class="n">' + (r[F.rw] ? num(r[F.alos]) : '—') + '</td>' +
        '<td class="n">' + (r[F.rw] ? num(r[F.lo]) : '—') + '</td>' +
        '<td class="n">' + (r[F.rw] ? num(r[F.hi]) : '—') + '</td>' +
        '</tr>';
    }
    body.insertAdjacentHTML('beforeend', h);
    shown = end;
    more.hidden = shown >= view.length;
    if (!more.hidden) { more.textContent = '載入更多（還有 ' + num(view.length - shown) + ' 項）'; }
  }

  // 今天（台灣時間）適用的那一期：起日已到的最後一期。1/1 一到自己換，不必重新佈署
  function currentPeriod() {
    var today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    var now = data.periods[0].from;
    data.periods.forEach(function (p) { if (p.from <= today) { now = p.from; } });
    return now;
  }

  // 把選到那一期的權重接到每一項後面
  function usePeriod() {
    var p = data.periods.filter(function (x) { return x.from === selPer.value; })[0];
    data.items = data.base.map(function (r, i) { return r.concat(p.w[i]); });
  }

  function fromUrl() {
    var p = params();
    var per = p.get('p');
    selPer.value = data.periods.some(function (x) { return x.from === per; }) ? per : currentPeriod();
    usePeriod();
    dq.value = p.get('q') || '';
    selMdc.value = p.get('mdc') || '';
    selPm.value = p.get('pm') || '';
    selSort.value = p.get('sort') || '';
    compute();
  }

  function toUrl() {
    var p = new URLSearchParams();
    if (dq.value.trim()) { p.set('q', dq.value.trim()); }
    if (selMdc.value) { p.set('mdc', selMdc.value); }
    if (selPm.value) { p.set('pm', selPm.value); }
    if (selSort.value) { p.set('sort', selSort.value); }
    if (selPer.value !== currentPeriod()) { p.set('p', selPer.value); }
    var s = p.toString();
    history.pushState(null, '', location.pathname + (s ? '?' + s : ''));
  }

  $('dbar').addEventListener('submit', function (e) {
    e.preventDefault();
    if (dq.value.trim() && window.nhiTrack) { window.nhiTrack('drg', dq.value.trim()); }
    toUrl();
    compute();
  });
  // 打字就即時篩，不必按搜尋（1,068 筆掃一遍不到 1 毫秒）；網址等按搜尋才改
  dq.addEventListener('input', function () { if (data) { compute(); } });
  [selMdc, selPm, selSort].forEach(function (s) {
    s.addEventListener('change', function () { toUrl(); compute(); });
  });
  selPer.addEventListener('change', function () { usePeriod(); toUrl(); compute(); });
  more.addEventListener('click', draw);
  window.addEventListener('popstate', function () { if (data) { fromUrl(); } });

  (function () {
    var q0 = (params().get('q') || '').trim();
    if (q0 && window.nhiTrackOnce) { window.nhiTrackOnce('drg', q0); }
  })();

  // 檔名改過：舊版程式還在瀏覽器快取裡時讀不到新格式，會顯示載入失敗，不會顯示錯的權重
  fetch('../data/drg-weights.json')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      data = d;
      d.base = d.items;
      d.fields.forEach(function (f, i) { F[f] = i; });
      fromUrl();
    })
    .catch(function () { count.textContent = '資料載入失敗，請重新整理。'; });
})();
