import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash, randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'sunshine-release-'));
const output = path.join(root, '.local', 'releases');
const jar = process.platform === 'win32' ? 'jar.exe' : 'jar';
const date = new Date().toISOString().replace(/[-:.]/g, '');
const name = 'sunshine-gaokao-' + date + '-' + randomUUID().slice(0, 8) + '.zip';
const archive = path.join(output, name);
const manifest = [];
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function include(relative, target) {
  const source = path.join(root, relative);
  if (!fs.lstatSync(source).isFile()) throw Error('Expected regular build artifact: ' + relative);
  const dest = path.join(staging, target);
  fs.mkdirSync(path.dirname(dest), {recursive: true});
  fs.copyFileSync(source, dest);
  manifest.push(digest(dest) + '  ' + target);
}
try {
  include('backend/target/gaokao-server.jar', 'server.jar');
  const entries = execFileSync(jar, ['--list', '--file', path.join(staging, 'server.jar')], {encoding:'utf8', maxBuffer:16*1024*1024});
  if (!entries.includes('cn/liaoning/gaokao/config/PublicSite.class') || !entries.includes('org/apache/catalina/startup/Tomcat.class'))
    throw Error('Build the current executable backend JAR before packaging');
  for (const name of ['index.html', 'favicon.svg', 'campus-media.json']) include('frontend/dist/' + name, 'web/' + name);
  const publicFolders = {assets:/\.(js|css)$/, campus:/\.(webp|png|jpg|jpeg)$/i, fonts:/\.(ttf|woff2?)$|^OFL\.txt$/i};
  for (const [folder, allowed] of Object.entries(publicFolders)) {
    const dir = path.join(root, 'frontend/dist', folder);
    for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
      if (!item.isFile() || !allowed.test(item.name)) throw Error('Review unexpected public asset: ' + folder + '/' + item.name);
      include('frontend/dist/' + folder + '/' + item.name, 'web/' + folder + '/' + item.name);
    }
  }
  for (const item of ['Caddyfile','sunshine-gaokao.service','site.env.example','backup.sh'])
    include('deploy/linux/' + item, 'deploy/' + item);
  include('docs/服务器发布.md', 'DEPLOY.md');
  include('scripts/verify-release.mjs', 'verify-release.mjs');
  include('docs/五类首发验收.md', '五类首发验收.md');
  include('scripts/check-first-release.mjs', 'check-first-release.mjs');
  fs.writeFileSync(path.join(staging, 'SHA256SUMS'), manifest.sort().join('\n') + '\n');
  fs.mkdirSync(output,{recursive:true});
  execFileSync(jar, ['--create','--file',archive + '.partial','--no-manifest','-C',staging,'.']);
  fs.renameSync(archive + '.partial', archive);
  fs.writeFileSync(archive + '.sha256', digest(archive) + '  ' + name + '\n', {flag:'wx'});
  console.log(archive);
} finally {
  fs.rmSync(staging,{recursive:true, force:true});
  fs.rmSync(archive + '.partial',{force:true});
}
