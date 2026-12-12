(function () {
  'use strict';
  var KEY = 'solo_parent_allowance_checker_v1';
  var IDS = ['incomeYear', 'applicantType', 'numChildren', 'nDep', 'nElderlyDep', 'nSpecificDep', 'salaryRev', 'childSupportAnnual',
    'otherIncome', 'pensionIncome', 'miscJftDeductions', 'childMaxIncome', 'socialInsurance', 'basicDeduction',
    'hasObligor', 'obligorIncome', 'nObligorDep', 'nObligorElderly'];
  var DEFAULTS = { incomeYear: 'R8_2026', applicantType: 'parent', numChildren: '1', nDep: '1', nElderlyDep: '0', nSpecificDep: '0',
    salaryRev: '1800000', childSupportAnnual: '0', otherIncome: '0', pensionIncome: '0', miscJftDeductions: '0', childMaxIncome: '0',
    socialInsurance: '', basicDeduction: '', hasObligor: false, obligorIncome: '0', nObligorDep: '0', nObligorElderly: '0' };
  var $ = function (id) { return document.getElementById(id); };
  var lastText = '';

  function yen(n) { return (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('ja-JP') + '円'; }
  function readForm() {
    var v = {};
    IDS.forEach(function (id) { var e = $(id); v[id] = e.type === 'checkbox' ? e.checked : e.value; });
    return v;
  }
  function writeForm(v) {
    IDS.forEach(function (id) {
      var e = $(id); var val = (v && id in v) ? v[id] : DEFAULTS[id];
      if (e.type === 'checkbox') e.checked = !!val; else e.value = (val === null || val === undefined) ? '' : String(val);
    });
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(readForm())); } catch (e) { /* 保存不可でも動作継続 */ } }
  function load() {
    try { var s = localStorage.getItem(KEY); if (s) { var o = JSON.parse(s); if (o && typeof o === 'object') return o; } } catch (e) { /* ignore */ }
    return null;
  }

  var STATUS = {
    full: ['全部支給の目安', 'ok'], partial: ['一部支給の目安', 'mid'],
    stopped_income: ['所得制限限度額を超過（支給停止の目安）', 'ng'],
    stopped_obligor: ['同居の扶養義務者の所得が限度額以上（支給停止の目安）', 'ng'],
    none: ['対象児童が0人のため、手当・ひとり親控除は0円', 'ng']
  };

  function render() {
    var r = SPCalc.compute(readForm());
    var st = STATUS[r.status];
    var sb = $('statusBox'); sb.className = 'status ' + st[1];
    sb.textContent = st[0] + (r.monthlyTotal > 0 ? '：月額 ' + yen(r.monthlyTotal) + '（年額 ' + yen(r.annualTotal) + '）' : '：月額 0円');
    var rows = [
      ['給与所得', yen(r.salaryIncome)], ['合計所得金額', yen(r.totalIncome)],
      ['養育費の8割算入額', yen(r.childSupport80)], ['手当の算定対象所得', yen(r.jftIncome)],
      ['所得制限限度額（全部支給）', yen(r.limitFull)], ['所得制限限度額（一部支給）', yen(r.limitPartial)],
      ['全部支給まで余裕', yen(r.marginFull)],
      ['扶養義務者の所得制限限度額', yen(r.limitObligor)],
      ['手当月額（第1子分）', yen(r.monthlyBase)], ['手当月額（第2子以降 1人あたり）', yen(r.monthlyAddon)],
      ['手当月額（合計）', yen(r.monthlyTotal)], ['手当年額（合計）', yen(r.annualTotal)],
      ['ひとり親控除の適用', r.hitorioyaEligible ? '該当（所得税35万円・住民税30万円）' : '非該当'],
      ['住民税非課税135万円特例', r.resTaxExempt135 ? '該当' : '非該当'],
      ['所得税の節税額（ひとり親控除）', yen(r.itaxSaving)], ['住民税の節税額（ひとり親控除・非課税特例）', yen(r.rtaxSaving)],
      ['非課税135万円まで余裕（合計所得）', yen(r.margin135)], ['ひとり親控除500万円まで余裕（合計所得）', yen(r.margin500)]
    ];
    var body = $('resBody'); body.innerHTML = '';
    var lines = [];
    rows.forEach(function (x) {
      var tr = document.createElement('tr'); var th = document.createElement('th'); var td = document.createElement('td');
      th.textContent = x[0]; td.textContent = x[1]; tr.appendChild(th); tr.appendChild(td); body.appendChild(tr);
      lines.push(x[0] + '：' + x[1]);
    });
    var warns = [];
    var o = r.input;
    if (o.applicantType === 'parent' && o.hasObligor) warns.push('同居の扶養義務者がいる場合、その所得が限度額（' + yen(r.limitObligor) + '）以上だと支給停止になります。');
    if (o.applicantType === 'parent' && r.childSupport80 > 0) warns.push('養育費の8割（' + yen(r.childSupport80) + '）が手当の所得に加算されています。');
    if (o.applicantType === 'parent') warns.push('申請者本人（父・母）の手当所得の計算では、ひとり親控除は差し引いていません。');
    if (r.totalIncome > 5000000) warns.push('合計所得が500万円を超えるため、ひとり親控除は適用されません。');
    if (o.numChildren === 0) warns.push('対象児童数が0人です。1人以上を入力してください。');
    var wb = $('warnBox'); wb.innerHTML = '';
    warns.forEach(function (w) { var d = document.createElement('div'); d.className = 'warn'; d.textContent = w; wb.appendChild(d); lines.push('※' + w); });
    $('obligorBox').style.opacity = o.hasObligor ? '1' : '.5';
    lastText = '【児童扶養手当・ひとり親控除チェッカー 参考目安（2026年12月時点）】\n' + sb.textContent + '\n' + lines.join('\n') +
      '\n※試算結果は参考目安です。実際の判定は自治体に確認してください。';
  }

  function copy() {
    var msg = $('copyMsg');
    function ok() { msg.textContent = '結果をコピーしました。'; }
    function fallback() {
      try {
        var ta = document.createElement('textarea'); ta.value = lastText; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); var done = document.execCommand('copy'); document.body.removeChild(ta);
        msg.textContent = done ? '結果をコピーしました。' : 'コピーできませんでした。結果を手動で選択してください。';
      } catch (e) { msg.textContent = 'コピーできませんでした。結果を手動で選択してください。'; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastText).then(ok, fallback);
    else fallback();
  }

  function init() {
    writeForm(load());
    IDS.forEach(function (id) { var e = $(id); e.addEventListener('input', function () { save(); render(); }); e.addEventListener('change', function () { save(); render(); }); });
    $('resetBtn').addEventListener('click', function () { writeForm(null); try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } $('copyMsg').textContent = ''; render(); });
    $('copyBtn').addEventListener('click', copy);
    render();
  }
  init();
})();
