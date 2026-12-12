import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

// No URL/container/project override: this runner can only target its own new local project.
if (process.argv.slice(2).join(' ') !== '--confirm-disposable') throw new Error('Use npm run test:db -- --confirm-disposable. No other targets or arguments are accepted.');
if (!process.env.npm_execpath) throw new Error('Run through npm run test:db so the pinned CLI can be invoked without shell interpolation.');
const root = fileURLToPath(new URL('../', import.meta.url));
const project = `jeevalink_m2_test_${randomBytes(6).toString('hex')}`;
const workdir = await mkdtemp(join(tmpdir(), 'jeevalink-m2-'));
const container = `supabase_db_${project}`;
const cliVersion = '3.5.0';
function run(command, args, { input, quiet = false, timeout = 600_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, windowsHide: true, env: { ...process.env, SUPABASE_EXPERIMENTAL_STACK: '', SUPABASE_STACK: '' }, stdio: ['pipe','pipe','pipe'] });
    let stdout='',stderr='';
    const timer=setTimeout(()=>{child.kill();reject(new Error(`${command} timed out; inspect only ${project} before retrying cleanup.`));},timeout);
    child.stdout.on('data',(data)=>{stdout+=data;if(!quiet)process.stdout.write(data);});
    child.stderr.on('data',(data)=>{stderr+=data;if(!quiet)process.stderr.write(data);});
    child.on('error',(error)=>{clearTimeout(timer);reject(error);});
    child.on('close',(code)=>{clearTimeout(timer);code===0?resolve(stdout):reject(new Error(`${command} exited ${code}\n${stderr}`));});
    child.stdin.on('error',()=>{});
    child.stdin.end(input);
  });
}
const cli = (args) => run(process.execPath,[process.env.npm_execpath,'exec','--yes',`--package=supabase@${cliVersion}`,'--','supabase',...args,'--workdir',workdir]);
const sql = (input) => run('docker',['exec','-i',container,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input});
const port = () => new Promise((resolve,reject)=>{const server=createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const value=server.address().port;server.close(()=>resolve(value));});});
const context = JSON.parse(await run('docker',['context','inspect'],{quiet:true}))[0];
const host = (process.env.DOCKER_CONTEXT ? context.Endpoints.docker.Host : process.env.DOCKER_HOST) || context.Endpoints.docker.Host;
if (!/^(npipe:\/\/|unix:\/\/)/.test(host)) throw new Error('Refusing a nonlocal Docker endpoint.');
await mkdir(join(workdir,'supabase'));
await cp(join(root,'supabase','migrations'),join(workdir,'supabase','migrations'),{recursive:true});
await cp(join(root,'supabase','seed.sql'),join(workdir,'supabase','seed.sql'));
const usedPorts=new Set();
while(usedPorts.size<3) usedPorts.add(await port());
const [dbPort,shadowPort,apiPort]=[...usedPorts];
await writeFile(join(workdir,'supabase','config.jsonc'),JSON.stringify({project_id:project,api:{enabled:true,port:apiPort,schemas:['public'],auto_expose_new_tables:false},db:{port:dbPort,shadow_port:shadowPort,major_version:17,migrations:{enabled:true,schema_paths:[]},seed:{enabled:true,sql_paths:['./seed.sql']}}},null,2));
console.log(`Disposable M2 project: ${project}; CLI ${cliVersion}; ${workdir}`);
try {
  await cli(['db','start']);
  await sql('select version();');
  // Two full fresh rebuilds prove ordered migrations + seed replay, not only reseeding.
  for(let pass=1;pass<=2;pass++) {
    console.log(`Fresh local migration replay ${pass}/2`);
    await cli(['db','reset','--local','--yes']);
    await sql(await readFile(join(root,'supabase','tests','001_schema_seed.sql'),'utf8'));
    await sql(await readFile(join(root,'supabase','tests','002_security.sql'),'utf8'));
    await sql(await readFile(join(root,'supabase','seed.sql'),'utf8'));
    await sql("do $$ begin if (select count(*) from private.donors) <> 500 then raise exception 'Reseed count mismatch'; end if; end $$;");
  }
  console.log('PASS: two disposable Supabase migration rebuilds, SQL constraints/security/restoration and repeat seeding.');
} finally {
  // Only this generated project is stopped; no shared app or hosted target is touched.
  await cli(['stop','--no-backup']);
  console.log(`Removed disposable stack ${project}. Temporary source-only workspace retained: ${workdir}`);
}
