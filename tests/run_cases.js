// usage: node run_cases.js cases.json  -> prints JSON array of results (KEYS only)
const fs = require('fs');
const path = require('path');
const calc = require(path.join(__dirname, '..', 'calc.js'));
const cases = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = cases.map(c => {
  const r = calc.compute(c);
  const o = {};
  calc.KEYS.forEach(k => { o[k] = r[k]; });
  return o;
});
process.stdout.write(JSON.stringify(out));
