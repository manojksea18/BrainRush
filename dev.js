// Runs server + web dev in parallel; cross-platform (cmd's `&` is sequential). Ctrl+C stops both.
const { spawn } = require('node:child_process');

for (const dir of ['server', 'web']) {
  spawn(`npm --prefix ${dir} run dev`, { stdio: 'inherit', shell: true });
}
