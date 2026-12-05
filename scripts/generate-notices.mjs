import fs from 'node:fs';
import path from 'node:path';
const project = process.cwd();
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const direct = new Set(Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }));
const packages = [];
for (const location of Object.keys(lock.packages)) {
  if (!location || !fs.existsSync(path.join(location, 'package.json'))) continue;
  const info = JSON.parse(fs.readFileSync(path.join(location, 'package.json'), 'utf8'));
  let licenseLocation = location;
  let files = fs.readdirSync(location).filter(file => /^(licen[sc]e|notice|copying|thirdpartynotice)/i.test(file) && fs.statSync(path.join(location, file)).isFile());
  if (!files.length && info.name.startsWith('@rolldown/binding-')) {
    const parent = JSON.parse(fs.readFileSync('node_modules/rolldown/package.json', 'utf8'));
    if (parent.version !== info.version || info.license !== parent.license) throw new Error('Native binding/parent license mismatch');
    licenseLocation = 'node_modules/rolldown';
    files = ['LICENSE'];
  }
  if (!files.length) throw new Error(`Missing license text for installed package ${info.name}`);
  packages.push({ ...info, location, licenseLocation, files });
}
packages.sort((a, b) => a.name.localeCompare(b.name));
const lines = ['# Third-party notices', '', 'Generated for JeevaLink M1 on 5 December 2026 from the exact installed npm packages and their shipped license/notice files. Root versions are pinned in package.json; the dependency tree is pinned in package-lock.json. No license-checking package was installed.', '', 'React, Supabase JS and Leaflet are the approved runtime packages (React DOM renders React). Supabase JS and Leaflet are installed for the approved stack but not initialized or bundled into the M1 shell. TypeScript and Vite/plugin/types are development tooling.', '', '## Direct dependencies', '', '| Package | Version | License declared in installed manifest | Purpose |', '| --- | --- | --- | --- |'];
for (const item of packages.filter(item => direct.has(item.name))) lines.push(`| ${item.name} | ${item.version} | ${item.license} | ${manifest.dependencies[item.name] ? 'Runtime dependency' : 'Development dependency'} |`);
lines.push('', 'License/notice texts supplied by installed packages (including MIT, BSD, Apache-2.0, ISC, MPL-2.0 and 0BSD) are reproduced below, including notices shipped inside build-tool distributions. These licenses permit reuse subject to their terms; preserve notices when distributing dependencies/build artifacts. Hosted service and map tile terms are separate. No third-party map tiles or data are fetched in M1: the map-like illustration is original project SVG.', '', 'The following inventory covers installed packages on this Windows environment. Platform-specific optional packages that are not installed are not redistributed here. If rebuilding on another platform or changing the lockfile, refresh notices from that installation. The evidence log records actual installation/verification commands.', '', '## Installed package license texts', '');
for (const item of packages) {
  lines.push(`### ${item.name}@${item.version}`, '', `Declared license: ${item.license}. Source: \`${item.location}\`.`, '');
  if (item.licenseLocation !== item.location) lines.push('This native build-tool binding declares MIT but ships no standalone license text. Its manifest points to the same repository/package as rolldown; the matching-version rolldown LICENSE is reproduced here as the corresponding project notice.', '');
  for (const file of item.files) lines.push(`#### ${file}`, '', '````text', fs.readFileSync(path.join(item.licenseLocation, file), 'utf8').trimEnd(), '````', '');
}
fs.writeFileSync(path.join(project, 'THIRD_PARTY_NOTICES.md'), lines.join('\n') + '\n');
console.log(`PASS: verified manifest licenses and retained shipped license texts for ${direct.size} direct / ${packages.length} installed packages.`);
console.log('Declared licenses: ' + [...new Set(packages.map(item => item.license))].sort().join(', '));
for (const item of packages.filter(item => direct.has(item.name))) console.log(`${item.name}@${item.version}: ${item.license}; ${item.files.join(', ')}`);