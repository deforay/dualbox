// Builds dist/ from src/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { minify } from 'terser';

const read = (path) => readFileSync(path, 'utf8');
const { version } = JSON.parse(read('package.json'));
const notice = `/*! Dualbox ${version} | MIT License | https://github.com/deforay/dualbox | Based on crlcu/multiselect */\n`;
const script = read('src/dualbox.js').replaceAll('__DUALBOX_VERSION__', version);

mkdirSync('dist', { recursive: true });
writeFileSync('dist/dualbox.js', notice + script);
writeFileSync('dist/dualbox.css', notice + read('src/dualbox.css'));
const { code } = await minify(script, { format: { comments: false } });
writeFileSync('dist/dualbox.min.js', `${notice}${code}\n`);
console.log(`Built Dualbox ${version}`);
