import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

for (const directory of ['.', 'scripts', 'src', 'tests']) {
  for (const file of readdirSync(directory)) {
    if (/\.[cm]?js$/.test(file)) {
      execFileSync(process.execPath, ['--check', directory + '/' + file], {stdio:'inherit'});
    }
  }
}
