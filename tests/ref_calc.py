"""ref_calc.py: calc.js の独立再実装（Decimal / ROUND_HALF_UP / floor）。参考目安（2026年12月時点）。"""
from decimal import Decimal as D, ROUND_HALF_UP, ROUND_FLOOR


def rhu(x, q="1"):
    return int(D(x).quantize(D(q), rounding=ROUND_HALF_UP))


def fl(x):
    return int(D(x).to_integral_value(rounding=ROUND_FLOOR))


def ni(v, default=0):
    if v is None or v == "":
        return default
    return max(0, int(v))


def salary_ded(rev, year):
    mn = 650000 if year == "R7_2025" else 740000
    t1 = 1900000 if year == "R7_2025" else 2200000
    if rev <= t1:
        return min(rev, mn)
    if rev <= 3600000:
        return fl(D(rev) * D("0.30")) + 80000
    if rev <= 6600000:
        return fl(D(rev) * D("0.20")) + 440000
    if rev <= 8500000:
        return fl(D(rev) * D("0.10")) + 1100000
    return 1950000


def basic_ded(total, year):
    if year == "R7_2025":
        for lim, v in ((1320000, 950000), (3360000, 880000), (4890000, 680000), (6550000, 630000)):
            if total <= lim:
                return v
        return 580000
    if total <= 4890000:
        return 1040000
    if total <= 6550000:
        return 630000
    return 580000


def itax(taxable):
    b = (taxable // 1000) * 1000
    if b <= 0:
        return 0
    for lim, rate, ded in ((1950000, "0.05", 0), (3300000, "0.10", 97500), (6950000, "0.20", 427500),
                           (9000000, "0.23", 636000), (18000000, "0.33", 1536000), (40000000, "0.40", 2796000)):
        if b <= lim:
            t = fl(D(b) * D(rate)) - ded
            break
    else:
        t = fl(D(b) * D("0.45")) - 4796000
    return fl(D(t) * D("1.021"))


def rtax(taxable):
    b = (taxable // 1000) * 1000
    return fl(D(b) * D("0.10")) + 5000


def round10(x):
    return rhu(D(x) / D(10)) * 10


def compute(inp):
    year = "R7_2025" if inp.get("incomeYear") == "R7_2025" else "R8_2026"
    ap = "carer" if inp.get("applicantType") == "carer" else "parent"
    nc = ni(inp.get("numChildren")); ndep = ni(inp.get("nDep"))
    nel = ni(inp.get("nElderlyDep")); nsp = ni(inp.get("nSpecificDep"))
    rev = ni(inp.get("salaryRev")); cs = ni(inp.get("childSupportAnnual"))
    oth = ni(inp.get("otherIncome")); pen = ni(inp.get("pensionIncome")); misc = ni(inp.get("miscJftDeductions"))
    hasob = bool(inp.get("hasObligor")); obinc = ni(inp.get("obligorIncome"))
    nobd = ni(inp.get("nObligorDep")); nobe = ni(inp.get("nObligorElderly")); cmax = ni(inp.get("childMaxIncome"))
    si_o = None if inp.get("socialInsurance") in (None, "") else ni(inp.get("socialInsurance"))
    bd_o = None if inp.get("basicDeduction") in (None, "") else ni(inp.get("basicDeduction"))

    r = {}
    r["salaryIncome"] = rev - salary_ded(rev, year)
    r["totalIncome"] = max(0, r["salaryIncome"] + oth + pen)
    r["childSupport80"] = rhu(D(cs) * D("0.8")) if ap == "parent" else 0
    sp10 = min(100000, r["salaryIncome"] + pen)
    cded = 350000 if (ap == "carer" and r["totalIncome"] <= 5000000 and nc > 0) else 0
    r["jftIncome"] = max(0, r["totalIncome"] + r["childSupport80"] - sp10 - 80000 - misc - cded)
    add = 100000 * nel + 150000 * nsp
    r["limitFull"] = 690000 + 380000 * ndep + add
    r["limitPartial"] = 2080000 + 380000 * ndep + add
    r["limitObligor"] = 2360000 + 380000 * nobd + 60000 * max(0, nobe - (1 if (nobe == nobd and nobd > 0) else 0))
    r["limitCarer"] = 2360000 + 380000 * ndep + 60000 * max(0, nel - (1 if (nel == ndep and ndep > 0) else 0))
    j = r["jftIncome"]
    if nc <= 0:
        st = "none"
    elif ap == "parent" and hasob and obinc >= r["limitObligor"]:
        st = "stopped_obligor"
    elif ap == "carer":
        st = "stopped_income" if j >= r["limitCarer"] else "full"
    elif j <= r["limitFull"]:
        st = "full"
    elif j <= r["limitPartial"]:
        st = "partial"
    else:
        st = "stopped_income"
    r["status"] = st
    mb = ma = 0
    if st == "full":
        mb, ma = 48050, 11350
    elif st == "partial":
        ex = D(j - r["limitFull"])
        mb = max(11340, min(48040, 48040 - round10(ex * D("0.0264029"))))
        ma = max(5680, min(11340, 11340 - round10(ex * D("0.0040719"))))
    if st in ("full", "partial"):
        mt = mb + ma * max(0, nc - 1)
    else:
        mb = ma = mt = 0
    r["monthlyBase"], r["monthlyAddon"], r["monthlyTotal"], r["annualTotal"] = mb, ma, mt, mt * 12
    r["childLimit"] = 620000 if year == "R8_2026" else 580000
    r["hitorioyaEligible"] = nc > 0 and cmax <= r["childLimit"] and r["totalIncome"] <= 5000000
    r["resTaxExempt135"] = r["hitorioyaEligible"] and r["totalIncome"] <= 1350000
    r["socialInsurance"] = rhu(D(rev) * D("0.144")) if si_o is None else si_o
    basic = basic_ded(r["totalIncome"], year) if bd_o is None else bd_o
    r["basicDeduction"] = basic
    itb = r["totalIncome"] - r["socialInsurance"] - basic
    r["itaxWithout"] = itax(max(0, itb))
    r["itaxWith"] = itax(max(0, itb - 350000)) if r["hitorioyaEligible"] else r["itaxWithout"]
    r["itaxSaving"] = r["itaxWithout"] - r["itaxWith"]
    rtb = r["totalIncome"] - r["socialInsurance"] - 430000
    r["rtaxWithout"] = rtax(max(0, rtb))
    if r["resTaxExempt135"]:
        r["rtaxWith"] = 0
    elif r["hitorioyaEligible"]:
        r["rtaxWith"] = rtax(max(0, rtb - 300000))
    else:
        r["rtaxWith"] = r["rtaxWithout"]
    r["rtaxSaving"] = r["rtaxWithout"] - r["rtaxWith"]
    r["margin135"] = 1350000 - r["totalIncome"]
    r["margin500"] = 5000000 - r["totalIncome"]
    r["marginFull"] = r["limitFull"] - j
    r["marginPartial"] = r["limitPartial"] - j
    return r
