import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, readFile, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { readdir } from 'node:fs/promises';

// No URL/container/project override: this runner can only target its own new local project.
const acceptanceMode = process.argv.includes('--acceptance');
const uiMode = acceptanceMode || process.argv.includes('--ui');
const schedulerMode = acceptanceMode || process.argv.includes('--scheduler');
const lifecycleMode = schedulerMode || process.argv.includes('--lifecycle');
const authMode = uiMode || lifecycleMode || process.argv.includes('--auth');
if (process.argv.slice(2).filter(a => a !== '--auth' && a !== '--lifecycle' && a !== '--scheduler' && a !== '--ui' && a !== '--acceptance').join(' ') !== '--confirm-disposable') throw new Error('Use npm run test:db -- --confirm-disposable. No other targets or arguments are accepted.');
if (!process.env.npm_execpath) throw new Error('Run through npm run test:db so the pinned CLI can be invoked without shell interpolation.');
const root = fileURLToPath(new URL('../', import.meta.url));
const project = `jeevalink_${acceptanceMode ? 'm7' : uiMode ? 'm6' : schedulerMode ? 'm5' : lifecycleMode ? 'm4' : authMode ? 'm3' : 'm2'}_test_${randomBytes(6).toString('hex')}`;
const scratch = join(root, 'test-results', 'disposable');
await mkdir(scratch, { recursive: true });
const workdir = await mkdtemp(join(scratch, 'jeevalink-m2-'));
const container = `supabase_db_${project}`;
const cliVersion = '3.5.0';
function run(command, args, { input, quiet = false, timeout = 600_000, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, windowsHide: true, env: { ...process.env, SUPABASE_EXPERIMENTAL_STACK: '', SUPABASE_STACK: '', ...env }, stdio: ['pipe','pipe','pipe'] });
    let stdout='',stderr='';
    const timer=setTimeout(()=>{child.kill();reject(new Error(`${command} timed out; inspect only ${project} before retrying cleanup.`));},timeout);
    child.stdout.on('data',(data)=>{stdout+=data;if(!quiet)process.stdout.write(data);});
    child.stderr.on('data',(data)=>{stderr+=data;if(!quiet)process.stderr.write(data);});
    child.on('error',(error)=>{clearTimeout(timer);reject(error);});
    child.on('close',(code)=>{clearTimeout(timer);code===0?resolve(stdout):reject(new Error(`${command} exited ${code}\n${stderr}\n${quiet ? stdout.split(/\r?\n/).filter(line=>/^\s*(ERROR:|SQLSTATE|LINE \d|HINT:|At statement)/.test(line)).join('\n') : ''}`));});
    child.stdin.on('error',()=>{});
    child.stdin.end(input);
  });
}
const cli = (args, options) => run(process.execPath,[process.env.npm_execpath,'exec','--yes',`--package=supabase@${cliVersion}`,'--','supabase',...args,'--workdir',workdir],options);
const sql = (input) => run('docker',['exec','-i',container,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input});
const port = () => new Promise((resolve,reject)=>{const server=createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const value=server.address().port;server.close(()=>resolve(value));});});
const context = JSON.parse(await run('docker',['context','inspect'],{quiet:true}))[0];
const host = (process.env.DOCKER_CONTEXT ? context.Endpoints.docker.Host : process.env.DOCKER_HOST) || context.Endpoints.docker.Host;
if (!/^(npipe:\/\/|unix:\/\/)/.test(host)) throw new Error('Refusing a nonlocal Docker endpoint.');
await mkdir(join(workdir,'supabase'));
await mkdir(join(workdir,'supabase','migrations'));
for (const name of await readdir(join(root,'supabase','migrations'))) {
  if (authMode || name.startsWith('20261205')) await cp(join(root,'supabase','migrations',name),join(workdir,'supabase','migrations',name));
}
await cp(join(root,'supabase','seed.sql'),join(workdir,'supabase','seed.sql'));
const usedPorts=new Set();
while(usedPorts.size<3) usedPorts.add(await port());
const [dbPort,shadowPort,apiPort]=[...usedPorts];
await writeFile(join(workdir,'supabase','config.jsonc'),JSON.stringify({auth:{enabled:true,site_url:'http://127.0.0.1:5173',enable_signup:false,enable_anonymous_sign_ins:false,email:{enabled:true}},studio:{enabled:false},local_smtp:{enabled:false},analytics:{enabled:false},storage:{enabled:false},realtime:{enabled:false},edge_runtime:{enabled:false},project_id:project,api:{enabled:true,port:apiPort,schemas:['public'],auto_expose_new_tables:false},db:{port:dbPort,shadow_port:shadowPort,major_version:17,migrations:{enabled:true,schema_paths:[]},seed:{enabled:true,sql_paths:['./seed.sql']}}},null,2));
console.log(`Disposable ${acceptanceMode ? 'M7' : uiMode ? 'M6' : schedulerMode ? 'M5' : lifecycleMode ? 'M4' : authMode ? 'M3' : 'M2'} project: ${project}; CLI ${cliVersion}; ${workdir}`);
try {
  if (acceptanceMode) await run(process.execPath,[process.env.npm_execpath,'run','seed:check']);
  if (authMode) {
    await cli(['start','--exclude','studio,storage-api,imgproxy,realtime,edge-runtime,logflare,vector,supavisor'],{quiet:true});
    console.log('Local Auth/API stack started (credentials withheld).');
    const status=JSON.parse(await cli(['status','--output','json'],{quiet:true}));
    await sql(await readFile(join(root,'supabase','tests','001_schema_seed.sql'),'utf8'));
    await sql(await readFile(join(root,'supabase','tests','003_read_security.sql'),'utf8'));
    const types=await cli(['gen','types','typescript','--local','--schema','public'],{quiet:true});
    await writeFile(join(root,'src','lib','database.types.ts'),types);
    const { runAuthChecks } = await import('../tests/auth.test.mjs');
    if (lifecycleMode || uiMode) await run(process.execPath,[process.env.npm_execpath,'run','build']);
    const sessions = await runAuthChecks({status,sql,root,workdir,run});
    if (lifecycleMode) {
      const { runLifecycleChecks } = await import('../tests/lifecycle.test.mjs');
      await runLifecycleChecks({...sessions,sql,root});
      console.log('PASS: M4 transactional lifecycle and real-session authorization.');
    }
    console.log('PASS: M3 real Auth/API security checks and M2 constraint regression.');
    if (uiMode) {
      await sql("update private.demo_settings set demo_enabled=true where id=1;");
      const current = await sessions.rpc('coordinator','get_demo_settings');
      const reset = await sessions.rpc('coordinator','reset_demo',{p_expected_generation:current.data[0].generation,p_mode:'manual'});
      if(reset.status!==200) throw new Error('M6 fixture reset failed');
      await sql(await readFile(join(root,'supabase','scheduler.sql'),'utf8'));
      const uiPort = await port();
      const target = 'http://127.0.0.1:'+uiPort;
      const server = spawn(process.execPath,[join(root,'node_modules','vite','bin','vite.js'),'--host','127.0.0.1','--port',String(uiPort),'--strictPort'],{
        cwd:root,windowsHide:true,stdio:'ignore',env:{...process.env,VITE_SUPABASE_URL:status.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY}
      });
      let serverError;
      server.on('error',error=>{serverError=error;});
      const input=join(workdir,'m6-browser-input.local.json');
      try {
        for(let attempt=0;attempt<100;attempt++) {
          if(serverError) throw serverError;
          if(server.exitCode!==null) throw new Error('M6 Vite server exited');
          try { if((await fetch(target)).ok) break; } catch {}
          await new Promise(resolve=>setTimeout(resolve,200));
        }
        await writeFile(input,JSON.stringify({root,target,url:status.API_URL,key:status.PUBLISHABLE_KEY,
          users:Object.fromEntries(Object.entries(sessions.users).map(([name,u])=>[name,{email:u.email,password:u.password}]))}));
        await run(process.execPath,[join(root,'tests','browser.cjs')],{
          env:{JEEVALINK_BROWSER_INPUT:input},timeout:600000
        });
        console.log('PASS: M6 real-session browser walkthrough and focused UI checks.');
      } finally {
        server.kill();
        await unlink(input).catch(()=>{});
      }
    }
    if (schedulerMode) {
      const query = async (input) => JSON.parse((await run('docker',['exec','-i',container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input,quiet:true})).trim());
      const { runSchedulerChecks } = await import('../tests/scheduler.test.mjs');
      await runSchedulerChecks({...sessions,status,sql,query,root,container});
      console.log('PASS: M5 actual Cron execution, scheduler isolation and concurrent API races.');
      if (acceptanceMode) {
        const {runAcceptanceChecks}=await import('../tests/acceptance.test.mjs');
        await runAcceptanceChecks({...sessions,sql,query,root});
        await run(process.execPath,[join(root,'tests','presentation.cjs')]);
      }
    }
  } else {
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
  }
} finally {
  // Only this generated project is stopped; no shared app or hosted target is touched.
  await cli(['stop','--no-backup']);
  console.log(`Removed disposable stack ${project}. Temporary source-only workspace retained: ${workdir}`);
}
