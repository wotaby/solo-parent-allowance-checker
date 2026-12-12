/* solo-parent-allowance-checker calc.js
 * 純粋関数のみ（DOM/通信なし）。すべて整数演算で1円・10円単位まで Python ref_calc.py と一致させる。
 * 参考目安（2026年12月時点）。法令値は設計書 §6 に従う。
 */
(function (root) {
  'use strict';

  var C = {
    CHILD_BASE_FULL: 48050, CHILD_ADD_FULL: 11350,
    CHILD_BASE_MAX_PARTIAL: 48040, CHILD_BASE_MIN: 11340,
    CHILD_ADD_MAX_PARTIAL: 11340, CHILD_ADD_MIN: 5680,
    COEF_BASE_NUM: 264029, COEF_ADD_NUM: 40719, COEF_DEN: 10000000,
    LIMIT_FULL_BASE: 690000, LIMIT_PARTIAL_BASE: 2080000, LIMIT_OBLIGOR_BASE: 2360000,
    LIMIT_PER_DEP: 380000, ELDERLY_ADD: 100000, SPECIFIC_ADD: 150000, OBLIGOR_ELDERLY_ADD: 60000,
    HITORIOYA_INCOME_TAX: 350000, HITORIOYA_RES_TAX: 300000, HITORIOYA_INCOME_MAX: 5000000,
    RES_EXEMPT_MAX: 1350000, RES_BASIC: 430000, RES_PER_CAPITA: 5000,
    SOCIAL_INS_RATE_PM: 144 // 14.4% = 144/1000
  };

  function idiv(a, b) { return (a - (a % b)) / b; } // 非負整数の切捨て除算
  function toInt(v, def) {
    var n = Number(v);
    if (v === '' || v === null || v === undefined || !isFinite(n)) return def;
    n = Math.floor(n);
    return n < 0 ? 0 : n;
  }
  function round10Frac(num, den) { // round10(num/den) = floor((num/den + 5)/10)*10  （num>=0）
    return idiv(num + 5 * den, 10 * den) * 10;
  }

  function salaryDeduction(rev, year) {
    var minDed = year === 'R7_2025' ? 650000 : 740000;
    var t1 = year === 'R7_2025' ? 1900000 : 2200000;
    if (rev <= t1) return Math.min(rev, minDed);
    if (rev <= 3600000) return idiv(rev * 30, 100) + 80000;
    if (rev <= 6600000) return idiv(rev * 20, 100) + 440000;
    if (rev <= 8500000) return idiv(rev * 10, 100) + 1100000;
    return 1950000;
  }

  function basicDeduction(totalIncome, year) { // 暫定値（R8:104万は設計書明記。他は要確認）
    if (year === 'R7_2025') {
      if (totalIncome <= 1320000) return 950000;
      if (totalIncome <= 3360000) return 880000;
      if (totalIncome <= 4890000) return 680000;
      if (totalIncome <= 6550000) return 630000;
      return 580000;
    }
    if (totalIncome <= 4890000) return 1040000;
    if (totalIncome <= 6550000) return 630000;
    return 580000;
  }

  function incomeTax(taxable) { // 復興特別所得税2.1%込み・1円未満切捨て
    var b = idiv(taxable, 1000) * 1000;
    var t;
    if (b <= 0) return 0;
    if (b <= 1950000) t = idiv(b * 5, 100);
    else if (b <= 3300000) t = idiv(b * 10, 100) - 97500;
    else if (b <= 6950000) t = idiv(b * 20, 100) - 427500;
    else if (b <= 9000000) t = idiv(b * 23, 100) - 636000;
    else if (b <= 18000000) t = idiv(b * 33, 100) - 1536000;
    else if (b <= 40000000) t = idiv(b * 40, 100) - 2796000;
    else t = idiv(b * 45, 100) - 4796000;
    return idiv(t * 1021, 1000);
  }

  function resTax(taxable) { // 所得割10% + 均等割5,000円（試算用の簡易式）
    var b = idiv(taxable, 1000) * 1000;
    return idiv(b * 10, 100) + C.RES_PER_CAPITA;
  }

  function normalize(inp) {
    inp = inp || {};
    var o = {
      incomeYear: inp.incomeYear === 'R7_2025' ? 'R7_2025' : 'R8_2026',
      applicantType: inp.applicantType === 'carer' ? 'carer' : 'parent',
      numChildren: toInt(inp.numChildren, 0),
      nDep: toInt(inp.nDep, 0),
      nElderlyDep: toInt(inp.nElderlyDep, 0),
      nSpecificDep: toInt(inp.nSpecificDep, 0),
      salaryRev: toInt(inp.salaryRev, 0),
      childSupportAnnual: toInt(inp.childSupportAnnual, 0),
      otherIncome: toInt(inp.otherIncome, 0),
      pensionIncome: toInt(inp.pensionIncome, 0),
      miscJftDeductions: toInt(inp.miscJftDeductions, 0),
      hasObligor: !!inp.hasObligor,
      obligorIncome: toInt(inp.obligorIncome, 0),
      nObligorDep: toInt(inp.nObligorDep, 0),
      nObligorElderly: toInt(inp.nObligorElderly, 0),
      childMaxIncome: toInt(inp.childMaxIncome, 0),
      socialInsurance: toInt(inp.socialInsurance, null),   // null = 自動
      basicDeduction: toInt(inp.basicDeduction, null)       // null = 自動
    };
    return o;
  }

  function compute(inp) {
    var o = normalize(inp);
    var r = { input: o };
    var salaryDed = salaryDeduction(o.salaryRev, o.incomeYear);
    r.salaryIncome = o.salaryRev - salaryDed;
    r.totalIncome = Math.max(0, r.salaryIncome + o.otherIncome + o.pensionIncome);
    r.childSupport80 = o.applicantType === 'parent' ? idiv(o.childSupportAnnual * 8 + 5, 10) : 0;
    var sp10 = Math.min(100000, r.salaryIncome + o.pensionIncome);
    var carerDed = (o.applicantType === 'carer' && r.totalIncome <= C.HITORIOYA_INCOME_MAX && o.numChildren > 0) ? C.HITORIOYA_INCOME_TAX : 0;
    r.jftIncome = Math.max(0, r.totalIncome + r.childSupport80 - Math.max(0, sp10) - 80000 - o.miscJftDeductions - carerDed);

    var addon = C.ELDERLY_ADD * o.nElderlyDep + C.SPECIFIC_ADD * o.nSpecificDep;
    r.limitFull = C.LIMIT_FULL_BASE + C.LIMIT_PER_DEP * o.nDep + addon;
    r.limitPartial = C.LIMIT_PARTIAL_BASE + C.LIMIT_PER_DEP * o.nDep + addon;
    r.limitObligor = C.LIMIT_OBLIGOR_BASE + C.LIMIT_PER_DEP * o.nObligorDep +
      C.OBLIGOR_ELDERLY_ADD * Math.max(0, o.nObligorElderly - ((o.nObligorElderly === o.nObligorDep && o.nObligorDep > 0) ? 1 : 0));
    // 養育者(carer)本人の所得制限（設計書 limitObligor 式を扶養人数・老人扶養で適用）
    r.limitCarer = C.LIMIT_OBLIGOR_BASE + C.LIMIT_PER_DEP * o.nDep +
      C.OBLIGOR_ELDERLY_ADD * Math.max(0, o.nElderlyDep - ((o.nElderlyDep === o.nDep && o.nDep > 0) ? 1 : 0));

    r.monthlyBase = 0; r.monthlyAddon = 0; r.monthlyTotal = 0; r.annualTotal = 0;
    if (o.numChildren <= 0) {
      r.status = 'none';
    } else if (o.applicantType === 'parent' && o.hasObligor && o.obligorIncome >= r.limitObligor) {
      r.status = 'stopped_obligor';
    } else if (o.applicantType === 'carer') {
      if (r.jftIncome >= r.limitCarer) r.status = 'stopped_income';
      else { r.status = 'full'; }
    } else if (r.jftIncome <= r.limitFull) {
      r.status = 'full';
    } else if (r.jftIncome <= r.limitPartial) {
      r.status = 'partial';
    } else {
      r.status = 'stopped_income';
    }
    if (r.status === 'full') {
      r.monthlyBase = C.CHILD_BASE_FULL;
      r.monthlyAddon = C.CHILD_ADD_FULL;
    } else if (r.status === 'partial') {
      var ex = r.jftIncome - r.limitFull;
      r.monthlyBase = Math.max(C.CHILD_BASE_MIN, Math.min(C.CHILD_BASE_MAX_PARTIAL, C.CHILD_BASE_MAX_PARTIAL - round10Frac(ex * C.COEF_BASE_NUM, C.COEF_DEN)));
      r.monthlyAddon = Math.max(C.CHILD_ADD_MIN, Math.min(C.CHILD_ADD_MAX_PARTIAL, C.CHILD_ADD_MAX_PARTIAL - round10Frac(ex * C.COEF_ADD_NUM, C.COEF_DEN)));
    }
    if (r.status === 'full' || r.status === 'partial') {
      r.monthlyTotal = r.monthlyBase + r.monthlyAddon * Math.max(0, o.numChildren - 1);
      r.annualTotal = r.monthlyTotal * 12;
    } else { r.monthlyBase = 0; r.monthlyAddon = 0; }

    // ひとり親控除・住民税非課税135万円
    r.childLimit = o.incomeYear === 'R8_2026' ? 620000 : 580000;
    r.hitorioyaEligible = o.numChildren > 0 && o.childMaxIncome <= r.childLimit && r.totalIncome <= C.HITORIOYA_INCOME_MAX;
    r.resTaxExempt135 = r.hitorioyaEligible && r.totalIncome <= C.RES_EXEMPT_MAX;
    r.socialInsurance = o.socialInsurance === null ? idiv(o.salaryRev * C.SOCIAL_INS_RATE_PM + 500, 1000) : o.socialInsurance;
    var basic = o.basicDeduction === null ? basicDeduction(r.totalIncome, o.incomeYear) : o.basicDeduction;
    r.basicDeduction = basic;
    var itBase = r.totalIncome - r.socialInsurance - basic;
    r.itaxWithout = incomeTax(Math.max(0, itBase));
    r.itaxWith = r.hitorioyaEligible ? incomeTax(Math.max(0, itBase - C.HITORIOYA_INCOME_TAX)) : r.itaxWithout;
    r.itaxSaving = r.itaxWithout - r.itaxWith;
    var rtBase = r.totalIncome - r.socialInsurance - C.RES_BASIC;
    r.rtaxWithout = resTax(Math.max(0, rtBase));
    if (r.resTaxExempt135) r.rtaxWith = 0;
    else if (r.hitorioyaEligible) r.rtaxWith = resTax(Math.max(0, rtBase - C.HITORIOYA_RES_TAX));
    else r.rtaxWith = r.rtaxWithout;
    r.rtaxSaving = r.rtaxWithout - r.rtaxWith;
    r.margin135 = C.RES_EXEMPT_MAX - r.totalIncome;       // 負なら超過
    r.margin500 = C.HITORIOYA_INCOME_MAX - r.totalIncome; // 負なら超過
    r.marginFull = r.limitFull - r.jftIncome;
    r.marginPartial = r.limitPartial - r.jftIncome;
    return r;
  }

  var KEYS = ['salaryIncome', 'totalIncome', 'childSupport80', 'jftIncome', 'limitFull', 'limitPartial', 'limitObligor', 'limitCarer',
    'status', 'monthlyBase', 'monthlyAddon', 'monthlyTotal', 'annualTotal', 'childLimit', 'hitorioyaEligible', 'resTaxExempt135',
    'socialInsurance', 'basicDeduction', 'itaxWithout', 'itaxWith', 'itaxSaving', 'rtaxWithout', 'rtaxWith', 'rtaxSaving',
    'margin135', 'margin500', 'marginFull', 'marginPartial'];

  var api = { compute: compute, normalize: normalize, KEYS: KEYS, C: C, salaryDeduction: salaryDeduction };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SPCalc = api;
})(typeof window !== 'undefined' ? window : this);
