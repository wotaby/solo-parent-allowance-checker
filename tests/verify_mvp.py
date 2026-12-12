"""verify_mvp.py: 設計書 T01〜T06 + 境界値 + 乱択1,500件で ref_calc.py(Python) と calc.js(JS) を照合。FAIL=0 なら exit 0。"""
import json, os, random, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ref_calc

HERE = os.path.dirname(os.path.abspath(__file__))
base = dict(incomeYear="R8_2026", applicantType="parent", numChildren=1, nDep=1, nElderlyDep=0, nSpecificDep=0,
            salaryRev=1800000, childSupportAnnual=0, otherIncome=0, pensionIncome=0, miscJftDeductions=0,
            hasObligor=False, obligorIncome=0, nObligorDep=0, nObligorElderly=0, childMaxIncome=0)

def mk(**kw):
    d = dict(base); d.update(kw); return d

# 設計書 §7 の期待値（設計書記載値のみ。ここに無い値は検証していない）
T = [
    ("T01", mk(), dict(totalIncome=1060000, jftIncome=880000, status="full", monthlyTotal=48050, annualTotal=576600, resTaxExempt135=True, rtaxSaving=42000)),
    ("T02", mk(numChildren=2, nDep=2, childSupportAnnual=600000), dict(childSupport80=480000, jftIncome=1360000, status="full", monthlyTotal=59400, annualTotal=712800)),
    ("T03", mk(numChildren=2, nDep=2, salaryRev=2500000, childSupportAnnual=360000), dict(jftIncome=1778000, status="partial", monthlyBase=39380, monthlyAddon=10000, monthlyTotal=49380, annualTotal=592560, itaxSaving=13783, rtaxSaving=30000)),
    ("T04", mk(salaryRev=1200000, hasObligor=True, obligorIncome=2800000, nObligorDep=1), dict(limitObligor=2740000, status="stopped_obligor", monthlyTotal=0)),
    ("T05", mk(salaryRev=6800000), dict(totalIncome=5020000, hitorioyaEligible=False, monthlyTotal=0, itaxSaving=0, rtaxSaving=0)),
    ("T06a", mk(salaryRev=0), dict(status="full", monthlyTotal=48050, resTaxExempt135=True)),
    ("T06b", mk(salaryRev=0, numChildren=0), dict(status="none", monthlyTotal=0, annualTotal=0, hitorioyaEligible=False, itaxSaving=0, rtaxSaving=0)),
]

cases = [c for _, c, _ in T]
labels = [n for n, _, _ in T]

# 境界値
for rev in (0, 740000, 740001, 1900000, 2200000, 2200001, 2090000, 2091000, 2092000, 3600000, 3600001, 6600000, 6600001, 8500000, 8500001, 10000000, 6780000, 6779999, 6780001):
    for y in ("R8_2026", "R7_2025"):
        cases.append(mk(salaryRev=rev, incomeYear=y)); labels.append("bnd-salary")
# 一部支給の上下限境界（nDep=1: full 1,070,000 / partial 2,460,000 を otherIncome で調整）
for nd in (0, 1, 2, 3):
    lf = 690000 + 380000 * nd; lp = 2080000 + 380000 * nd
    for target in (lf - 1, lf, lf + 1, lf + 5, lp - 1, lp, lp + 1):
        # salaryRev=0, otherIncome=target+180000 → jft = other - 80000 - 0 ... (sp10 = min(1e5, 0+pension))
        for nc in (1, 2, 3):
            cases.append(mk(salaryRev=0, otherIncome=target + 80000, numChildren=nc, nDep=nd)); labels.append("bnd-limit")
# 養育費の四捨五入境界（x*0.8 の .5）
for cs in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 99999, 100001):
    cases.append(mk(childSupportAnnual=cs)); labels.append("bnd-childsupport")
# 扶養義務者境界
for nobd, nobe in ((0, 0), (1, 0), (1, 1), (2, 1), (2, 2), (3, 1), (3, 3)):
    lim = 2360000 + 380000 * nobd + 60000 * max(0, nobe - (1 if (nobe == nobd and nobd > 0) else 0))
    for inc in (lim - 1, lim, lim + 1):
        cases.append(mk(hasObligor=True, obligorIncome=inc, nObligorDep=nobd, nObligorElderly=nobe)); labels.append("bnd-obligor")
# ひとり親控除 500万 / 135万 / 子の所得 62万・58万
for oi in (1349999, 1350000, 1350001, 4999999, 5000000, 5000001):
    cases.append(mk(salaryRev=0, otherIncome=oi)); labels.append("bnd-hitorioya")
for cm in (579999, 580000, 580001, 619999, 620000, 620001):
    for y in ("R8_2026", "R7_2025"):
        cases.append(mk(childMaxIncome=cm, incomeYear=y)); labels.append("bnd-childincome")
# 養育者
for rev in (0, 1800000, 2500000, 4000000):
    cases.append(mk(applicantType="carer", salaryRev=rev, nDep=1, nElderlyDep=0)); labels.append("carer")
# 乱択
rnd = random.Random(20261210)
for _ in range(1500):
    nd = rnd.randint(0, 5)
    cases.append(dict(
        incomeYear=rnd.choice(["R8_2026", "R7_2025"]), applicantType=rnd.choice(["parent", "parent", "parent", "carer"]),
        numChildren=rnd.randint(0, 5), nDep=nd, nElderlyDep=rnd.randint(0, 2), nSpecificDep=rnd.randint(0, 2),
        salaryRev=rnd.choice([0, rnd.randint(0, 3000000), rnd.randint(0, 10000000)]),
        childSupportAnnual=rnd.choice([0, rnd.randint(0, 1200000)]),
        otherIncome=rnd.choice([0, rnd.randint(0, 3000000)]), pensionIncome=rnd.choice([0, rnd.randint(0, 800000)]),
        miscJftDeductions=rnd.choice([0, rnd.randint(0, 300000)]),
        hasObligor=rnd.random() < 0.3, obligorIncome=rnd.randint(0, 6000000),
        nObligorDep=rnd.randint(0, 4), nObligorElderly=rnd.randint(0, 4),
        childMaxIncome=rnd.choice([0, rnd.randint(0, 900000)]),
        socialInsurance=rnd.choice([None, None, rnd.randint(0, 1500000)]),
        basicDeduction=rnd.choice([None, None, rnd.randint(0, 1200000)]),
    ))
    labels.append("random")

with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
    json.dump(cases, f); path = f.name
try:
    out = subprocess.run(["node", os.path.join(HERE, "run_cases.js"), path], capture_output=True, text=True, check=True).stdout
finally:
    os.unlink(path)
js = json.loads(out)
fail = 0
for i, (c, jr) in enumerate(zip(cases, js)):
    pr = ref_calc.compute(c)
    for k in jr:
        if pr[k] != jr[k]:
            fail += 1
            print("MISMATCH", labels[i], k, "py=", pr[k], "js=", jr[k], json.dumps(c, ensure_ascii=False))
            break
    # NaN/負値の健全性
    for k, v in jr.items():
        if isinstance(v, float) or (isinstance(v, int) and not isinstance(v, bool) and v != v):
            fail += 1; print("NONINT", labels[i], k, v)
# 設計書期待値
for (name, c, exp), jr in zip(T, js):
    for k, v in exp.items():
        if jr[k] != v:
            fail += 1; print("EXPECT-FAIL", name, k, "expected", v, "got", jr[k])
print("cases=%d (T=%d boundary=%d random=1500) FAIL=%d" % (len(cases), len(T), len(cases) - len(T) - 1500, fail))
print("ALL PASS" if fail == 0 else "FAILED")
sys.exit(0 if fail == 0 else 1)
