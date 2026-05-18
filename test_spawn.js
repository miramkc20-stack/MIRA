const { spawnSync } = require('child_process');
const result = spawnSync('python', ['backend/ml/predict.py', '--help'], {
  cwd: __dirname,
  encoding: 'utf8',
  timeout: 60000,
  shell: true
});
console.log('STATUS:', result.status);
console.log('STDOUT:', result.stdout);
console.log('STDERR:', result.stderr);
console.log('ERROR:', result.error);
