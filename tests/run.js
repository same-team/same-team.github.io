// Runs every check at once, each in its own browser, and reports each one whole, in this order,
// with how long it took. Every check runs even when another fails; the run fails if any did.
// Usage: node run.js [check ...]     e.g. node run.js sweep flows     (all of them when none is named)
// Each check opens JOBS windows at a time (3 here, as several checks share the machine).
const { spawn } = require('child_process'), path = require('path');

const checks = { sweep: 'sweep.js', flows: 'flows.js', still: 'still.js', ours: 'ours.js', touch: 'touch.js', offline: 'offline.js', aaa: 'aaa.js', suggest: '../tools/suggest/test.mjs' };
const named = process.argv.slice(2);
const unknown = named.filter(n => !checks[n]);
if (unknown.length) { console.error('No check called ' + unknown.join(', ') + '. The checks: ' + Object.keys(checks).join(', ')); process.exit(2); }
const chosen = named.length ? named : Object.keys(checks);

const start = Date.now();
const runs = chosen.map(name => new Promise(done => {
  const began = Date.now(), out = [];
  const child = spawn(process.execPath, [checks[name]], { cwd: __dirname, env: { JOBS: '3', ...process.env } });
  child.stdout.on('data', d => out.push(d));
  child.stderr.on('data', d => out.push(d));
  child.on('close', code => done({ name, code, seconds: (Date.now() - began) / 1000, text: Buffer.concat(out).toString() }));
}));

(async () => {
  const results = [];
  // Each report is printed as soon as it and every one before it are done.
  for (const run of runs) {
    const r = await run;
    results.push(r);
    process.stdout.write(r.text.endsWith('\n') || !r.text ? r.text : r.text + '\n');
    console.log(`-- ${r.name}: ${r.code === 0 ? 'passed' : 'FAILED'} in ${r.seconds.toFixed(0)}s\n`);
  }
  const failed = results.filter(r => r.code !== 0).map(r => r.name);
  console.log(`${failed.length ? 'FAILED: ' + failed.join(', ') : 'all checks passed'} (${results.length} checks, ${((Date.now() - start) / 1000).toFixed(0)}s)`);
  process.exit(failed.length ? 1 : 0);
})();
