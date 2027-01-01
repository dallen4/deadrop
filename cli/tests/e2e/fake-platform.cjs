// Stands in for every platform CLI: records what it was handed, so the specs
// can assert on argv, stdin and any secret file. Linked under each CLI's name.
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const secretFile = args.find((arg) => arg.includes('deadrop-push-'));

fs.appendFileSync(
  process.env.FAKE_LOG,
  JSON.stringify({
    cmd: path.basename(process.argv[1]),
    args,
    stdin: fs.readFileSync(0, 'utf-8'),
    ...(secretFile && {
      path: secretFile,
      file: fs.readFileSync(secretFile, 'utf-8'),
      mode: (fs.statSync(secretFile).mode & 0o777).toString(8),
    }),
  }) + '\n',
);

if (process.env.FAKE_HANG) setInterval(() => {}, 1000);
else if (args.includes(process.env.FAKE_FAIL_ON)) process.exitCode = 9;
