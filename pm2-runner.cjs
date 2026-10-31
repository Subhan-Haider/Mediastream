const { spawn } = require('child_process');
const proc = spawn("npm install serve && ./node_modules/.bin/serve -s dist -p 10080", [], { stdio: 'inherit', shell: true, cwd: __dirname });
proc.on('exit', code => process.exit(code || 0));
process.on('SIGINT', () => proc.kill('SIGINT'));
process.on('SIGTERM', () => proc.kill('SIGTERM'));
