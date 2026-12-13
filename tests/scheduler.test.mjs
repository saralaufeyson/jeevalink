import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';

// Only called by the guarded, newly created disposable local stack runner.
export async function runSchedulerChecks({rpc,users,status,sql,query,root,container}) {
  assert.match(container,/^supabase_db_jeevalink_m[57]_test_[0-9a-f]{12}$/);
  const q=v=>"'"+String(v).replaceAll("'","''")+"'";
  const facility='10000000-0000-4000-8000-000000000001';
  const donor=i=>'20000000-0000-4000-8000-'+String(i).padStart(12,'0');
  const pass=(r,label)=>{assert.ok([200,204].includes(r.status),label+': '+JSON.stringify(r.data));return r.data;};
  const ok=async(user,fn,args={})=>pass(await rpc(user,fn,args),fn);
  const settings=async()=>(await ok('coordinator','get_demo_settings'))[0];
  let generation=(await settings()).generation;
  const raw=(user,fn,args={})=>rpc(user,fn,{...args,p_generation:generation});
  const action=async(user,fn,args={})=>pass(await raw(user,fn,args),fn);
  const reset=async(mode='manual')=>{
    generation=await ok('coordinator','reset_demo',{p_expected_generation:generation,p_mode:mode});
    assert.equal((await settings()).last_successful_execution_at,null);
  };
  const create=(overrides={},owner='coordinator')=>action(owner,'create_request',{
    p_facility_id:facility,p_blood_group:'O-',p_units:2,p_response_target:2,
    p_urgency:'urgent',p_create_key:randomUUID(),...overrides});
  const advance=async()=>action('coordinator','advance_clock',{p_expected_now:(await settings()).business_now});
  const snapshot=async(id)=>(await ok('coordinator','get_coordinator_snapshot',{p_request_id:id}))[0];
  const offer=async(user,id)=>{
    const a=(await ok(user,'get_my_inbox'))[0].alerts.find(a=>a.request_id===id);
    assert.ok(a,'Expected own offer for '+user);return a.alert_id;
  };
  const check=async(expression,label)=>assert.equal(await query('select to_json(('+expression+'));'),true,label);
  const setup=await readFile(join(root,'supabase/scheduler.sql'),'utf8');
  await sql(setup);
  const job=await query("select to_json(jobid) from cron.job where jobname='jeevalink-live-tick';");
  await sql(setup);
  assert.equal(await query("select to_json(jobid) from cron.job where jobname='jeevalink-live-tick';"),job);
  await check("(select count(*)=1 and bool_and(schedule='* * * * *' and command='select private.tick_live();' and username='postgres' and active) from cron.job where jobname='jeevalink-live-tick')",'one idempotent active job');
  await sql('select cron.alter_job('+job+',active:=false);');
  await check("not exists(select 1 from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'private.tick_live()','EXECUTE') or has_schema_privilege(r,'cron','USAGE'))",'scheduler and Cron operator-only');
  for(const user of [null,'a','coordinator','unprovisioned']) assert.ok((await rpc(user,'tick_live')).status>=400);
  console.log('PASS: identical named job ID after repeated setup; private scheduler and Cron access denied.');

  // Hold the production lock, start real HTTP requests, and prove they overlap as
  // PostgreSQL advisory-lock waiters before releasing. No sequential race imitation.
  async function race(label,calls) {
    const child=spawn('docker',['exec','-i',container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],
      {windowsHide:true,stdio:['pipe','pipe','pipe']});
    let output='',error='';
    const closed=new Promise((resolve,reject)=>{
      child.on('error',reject);
      child.on('close',code=>code===0?resolve():reject(new Error('Race barrier failed: '+error)));
    });
    child.stdout.on('data',d=>output+=d);
    child.stderr.on('data',d=>error+=d);
    child.stdin.on('error',()=>{});
    let pending=[];
    try {
      child.stdin.write("begin; select private.acquire_demo_lock(); select 'M5_LOCK_READY';\n");
      const started=Date.now();
      while(!output.includes('M5_LOCK_READY')) {
        if(Date.now()-started>5000) throw Error('Race lock did not become ready');
        await sleep(20);
      }
      pending=calls.map(call=>call());
      const all=Promise.allSettled(pending); // Attach handlers before any assertion can fail.
      const deadline=Date.now()+2200;
      let waiting=0;
      while(waiting<calls.length && Date.now()<deadline) {
        waiting=await query("select to_json(count(*)) from pg_locks where locktype='advisory' and classid=1246055499 and objid=1 and not granted;");
        if(waiting<calls.length) await sleep(20);
      }
      child.stdin.end('commit;\n');
      await closed;
      const results=await all;
      assert.equal(waiting,calls.length,label+': all API transactions must overlap');
      for(const r of results) if(r.status==='rejected') throw r.reason;
      console.log('Observed '+waiting+' overlapping database transactions: '+label);
      return results.map(r=>r.value);
    } finally {
      if(!child.stdin.writableEnded) child.stdin.end('rollback;\n');
      await Promise.allSettled([closed,...pending]);
    }
  }

  // Seven extra real Auth accounts map to existing fictional profiles only here.
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(status.API_URL,status.SECRET_KEY||status.SERVICE_ROLE_KEY,options);
  const names=['a','b','c'];
  for(let i=4;i<=10;i++) {
    const name='x'+i,email=name+'-'+randomBytes(5).toString('hex')+'@example.test',password=randomBytes(24).toString('base64url')+'!';
    const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
    assert.equal(created.error,null,'temporary donor account creation');
    const client=createClient(status.API_URL,status.PUBLISHABLE_KEY,options);
    const login=await client.auth.signInWithPassword({email,password});
    assert.equal(login.error,null,'temporary donor real login');
    users[name]={id:created.data.user.id,token:login.data.session.access_token};
    names.push(name);
    await sql('insert into public.profiles(user_id,role) values ('+q(users[name].id)+",'donor'); update private.donors set user_id="+q(users[name].id)+' where id='+q(donor(i))+';');
  }
  assert.equal(new Set(names.map(n=>users[n].token)).size,10);
  await reset();
  await sql("update private.donors d set blood_group='O-',available=true,opted_in=true,restricted=false,lat=f.lat,lon=f.lon from public.facilities f where f.id="+q(facility)+' and d.id in ('+names.map((_,i)=>q(donor(i+1))).join(',')+');');
  let id=await create();
  const offers=await Promise.all(names.map(n=>offer(n,id)));
  const responses=await race('ten independent valid donor acceptances',names.map((n,i)=>()=>raw(n,'respond',{p_alert_id:offers[i],p_action:'accept'})));
  responses.forEach(r=>assert.equal(pass(r,'concurrent acceptance'),'accepted'));
  let s=await snapshot(id);
  assert.equal(s.status,'paused');assert.equal(s.active_volunteers,10);assert.equal(s.collected_total,0);
  await check('(select count(*)=10 and count(distinct donor_id)=10 from private.alerts where response=\'accepted\' and collected_units=0)','ten distinct reservations');
  await check("(select count(*)=10 from public.audit_events where event_type='donor_response' and details->>'status'='accepted')",'one acceptance audit per donor');
  console.log('PASS: ten acceptances preserve counts/reservations with zero collection.');

  await reset();
  const first=await create(),second=await create({},'other');await advance();
  const a1=await offer('a',first),a2=await offer('a',second);
  const reservations=await race('same donor accepts two requests',[
    ()=>raw('a','respond',{p_alert_id:a1,p_action:'accept'}),
    ()=>raw('a','respond',{p_alert_id:a2,p_action:'accept'})]);
  assert.equal(reservations.filter(r=>r.status===200 && r.data==='accepted').length,1);
  assert.equal(reservations.filter(r=>r.status>=400 && r.data.message==='already_committed').length,1);
  await check("(select count(*)=1 from private.alerts where response='accepted') and (select count(*)=1 from private.alerts where donor_id="+q(donor(1))+" and response='closed' and closed_reason='reserved_elsewhere')",'one global reservation and loser closed');

  await reset();id=await create();
  let now=(await settings()).business_now;
  const cancelled=await race('cancellation versus dispatch',[
    ()=>raw('coordinator','advance_clock',{p_expected_now:now}),
    ()=>raw('coordinator','request_action',{p_request_id:id,p_action:'cancel'})]);
  cancelled.forEach(r=>pass(r,'cancel/dispatch'));
  s=await snapshot(id);assert.equal(s.status,'cancelled');assert.equal(s.active_volunteers,0);assert.equal(s.pending_offers,0);
  const cancelledWaves=s.waves.length;
  await advance();assert.equal((await snapshot(id)).waves.length,cancelledWaves);
  await check("not exists(select 1 from public.audit_events e join private.alerts a on a.request_id=e.request_id where e.event_type='request_status_changed' and e.details->>'status'='cancelled' and a.sent_at>e.business_at)",'no alerts after cancellation');

  await reset();id=await create();now=(await settings()).business_now;
  const availability=await race('availability change versus dispatch',[
    ()=>raw('coordinator','advance_clock',{p_expected_now:now}),
    ()=>raw('a','set_availability',{p_available:false,p_opted_in:true})]);
  availability.forEach(r=>pass(r,'availability/dispatch'));
  s=await snapshot(id);assert.equal(s.current_wave,2);assert.equal(s.pending_offers,1);
  await check("not exists(select 1 from private.alerts where donor_id="+q(donor(1))+" and response in ('pending','accepted'))",'unavailable A never retains an actionable alert');
  await check("(select count(*)=1 from private.alerts where donor_id="+q(donor(2))+" and response='pending')",'B offer retained');

  await reset();id=await create();await advance();
  const staleOffer=await offer('a',id),oldGeneration=generation;
  const resetRace=await race('reset versus stale acceptance',[
    ()=>rpc('coordinator','reset_demo',{p_expected_generation:oldGeneration,p_mode:'manual'}),
    ()=>rpc('a','respond',{p_generation:oldGeneration,p_alert_id:staleOffer,p_action:'accept'})]);
  generation=pass(resetRace[0],'reset');
  assert.notEqual(generation,oldGeneration);
  assert.ok(resetRace[1].status===200 || (resetRace[1].status>=400 && resetRace[1].data.message==='stale_generation'));
  const staleRetry=await rpc('a','respond',{p_generation:oldGeneration,p_alert_id:staleOffer,p_action:'accept'});
  assert.equal(staleRetry.data.message,'stale_generation');
  await check('(select count(*)=0 from public.requests) and (select count(*)=0 from private.alerts) and (select count(*)=500 from private.donors) and (select count(*)=10 from private.donors where user_id is not null)','reset removes committed race writes and preserves mappings');
  console.log('PASS: cross-request reservation, cancellation, availability and reset/generation races.');

  // Controlled delayed execution (job disabled) is separate from the unattended proof.
  await reset('live');id=await create();
  await sql('update public.requests set created_at=created_at-interval \'5 minutes\',next_wave_at=created_at-interval \'5 minutes\' where id='+q(id)+';');
  assert.equal((await settings()).stalled,true);
  // Inject a failure after processing but before recording success; both must roll back.
  await sql(`begin;
    create function pg_temp.reject_heartbeat() returns trigger language plpgsql as $$ begin raise check_violation using message='M5 injected heartbeat failure'; end $$;
    create trigger m5_reject_heartbeat before update of last_successful_execution_at on private.demo_settings for each row execute function pg_temp.reject_heartbeat();
    do $$ begin
      begin perform private.tick_live(); raise exception 'Expected injected failure'; exception when check_violation then null; end;
      if (select current_wave from public.requests where id=${q(id)})<>1 or (select last_successful_execution_at from private.demo_settings where id=1) is not null then raise exception 'Tick did not roll back atomically'; end if;
    end $$;
    rollback;`);
  await sql('select private.tick_live();');
  s=await snapshot(id);assert.equal(s.current_wave,2);assert.equal(s.responses.length,2);
  await check('(select r.next_wave_at=w.sent_at+interval \'60 seconds\' from public.requests r join public.waves w on w.request_id=r.id and w.wave_index=2 where r.id='+q(id)+')','delayed next deadline relative to processing time');
  await sql('select private.tick_live();');
  assert.equal((await snapshot(id)).current_wave,2);
  assert.equal((await settings()).stalled,false);
  await sql("update private.demo_settings set last_successful_execution_at=clock_timestamp()-interval '121 seconds' where id=1;");
  assert.equal((await settings()).stalled,true);
  // One DO statement fixes statement_timestamp for an exact two-minute boundary.
  await sql(`begin; do $$ begin
    perform set_config('request.jwt.claim.sub',${q(users.coordinator.id)},true);
    update private.demo_settings set last_successful_execution_at=statement_timestamp()-interval '120 seconds' where id=1;
    if (select stalled from public.get_demo_settings()) is distinct from false then raise exception 'Exactly two minutes is not stalled'; end if;
    end $$; rollback;`);
  await sql("update private.demo_settings set last_successful_execution_at=clock_timestamp() where id=1;");
  assert.equal((await settings()).stalled,false);

  // Expired commitments recover through the scheduler entry point itself.
  await reset('live');
  await sql("update private.donors d set lat=f.lat,lon=f.lon from public.facilities f where f.id="+q(facility)+' and d.id in ('+q(donor(1))+','+q(donor(2))+');');
  id=await create();
  await action('a','respond',{p_alert_id:await offer('a',id),p_action:'accept'});
  await action('b','respond',{p_alert_id:await offer('b',id),p_action:'accept'});
  assert.equal((await snapshot(id)).status,'paused');
  await sql("update private.alerts set sent_at=sent_at-interval '11 minutes',responded_at=responded_at-interval '11 minutes',commitment_expires_at=clock_timestamp()-interval '1 second' where request_id="+q(id)+'; select private.tick_live();');
  s=await snapshot(id);assert.equal(s.status,'searching');assert.equal(s.active_volunteers,0);assert.equal(s.current_wave,1);
  await check("(select count(*)=2 from private.alerts where response='expired')",'expired commitments released before recovery');
  console.log('PASS: delayed tick has no catch-up burst; failure rollback/retry, commitment expiry and stalled health.');

  // Actual Cron first runs in manual mode. Compare all domain rows and clock state.
  await reset();await create();
  const fingerprint=()=>query(`select jsonb_build_object('settings',(select to_jsonb(s) from private.demo_settings s where id=1),
    'requests',(select jsonb_agg(to_jsonb(r) order by id) from public.requests r),
    'waves',(select jsonb_agg(to_jsonb(w) order by id) from public.waves w),
    'alerts',(select jsonb_agg(to_jsonb(a) order by id) from private.alerts a),
    'audit',(select jsonb_agg(to_jsonb(e) order by id) from public.audit_events e));`);
  const before=await fingerprint();
  const runs=()=>query('select to_json(coalesce(max(runid),0)) from cron.job_run_details where jobid='+job+" and status='succeeded';");
  const previousRun=await runs();
  await sql('select cron.alter_job('+job+',active:=true);');
  async function waitFor(label,predicate,timeout=100000) {
    const started=Date.now();let report=0;
    while(Date.now()-started<timeout) {
      if(await predicate()) return;
      if(Date.now()-report>20000) { console.log('Waiting for actual Cron: '+label);report=Date.now(); }
      await sleep(3000);
    }
    const details=await query('select coalesce(jsonb_agg(jsonb_build_object(\'status\',status,\'message\',return_message)),\'[]\'::jsonb) from cron.job_run_details where jobid='+job+';');
    throw Error('Timed out waiting for '+label+': '+JSON.stringify(details));
  }
  await waitFor('manual-mode skipped run',async()=>await runs()>previousRun);
  assert.deepEqual(await fingerprint(),before);
  assert.equal((await settings()).stalled,null);
  console.log('PASS: actual scheduled invocation left manual clock, heartbeat and all domain rows unchanged.');

  // Prepare terminal examples with genuine API operations, then stop ALL mutation calls.
  await sql('select cron.alter_job('+job+',active:=false);');
  await reset('live');
  const terminalCancelled=await create();
  await action('coordinator','request_action',{p_request_id:terminalCancelled,p_action:'cancel'});
  await sql("update private.donors set available=false where blood_group='AB+'; update private.donors d set blood_group='AB+',available=true,opted_in=true,restricted=false,lat=f.lat,lon=f.lon from public.facilities f where f.id="+q(facility)+' and d.id='+q(donor(4))+';');
  const terminalFulfilled=await create({p_blood_group:'AB+',p_units:1,p_response_target:1});
  const fulfilledOffer=await offer('x4',terminalFulfilled);
  await action('x4','respond',{p_alert_id:fulfilledOffer,p_action:'accept'});
  await action('coordinator','screen',{p_alert_id:fulfilledOffer,p_result:'passed'});
  await action('coordinator','record_collection',{p_alert_id:fulfilledOffer,p_units:1});
  assert.equal((await snapshot(terminalFulfilled)).status,'fulfilled');
  const terminalExpired=await create();
  id=await create(); // Default O-/F1, 60-second spacing, no changed matching predicates.
  await sql('update public.requests set created_at=created_at-interval \'1 hour\',expires_at=created_at-interval \'1 second\' where id='+q(terminalExpired)+';');
  const startedRun=await runs();
  assert.equal((await snapshot(id)).current_wave,1);assert.equal((await snapshot(id)).responses.length,0);
  await sql('select cron.alter_job('+job+',active:=true);');
  // From here to proof assertions: read-only SQL/API only; no browser or process/tick calls.
  await waitFor('unattended 5 km wave',async()=>(await snapshot(id)).current_wave===2,160000);
  assert.deepEqual((await snapshot(id)).responses.map(a=>a.alias).sort(),['Demo Donor 001','Demo Donor 002']);
  console.log('Observed actual scheduled 5 km wave: A/B only.');
  await waitFor('unattended 10 km wave',async()=>(await snapshot(id)).current_wave===3,160000);
  s=await snapshot(id);
  assert.deepEqual(s.waves.map(w=>w.radius_m),[3000,5000,10000]);
  assert.deepEqual(s.responses.map(a=>a.alias).sort(),['Demo Donor 001','Demo Donor 002','Demo Donor 003']);
  await check('(select count(*)=3 and count(distinct donor_id)=3 from private.alerts where request_id='+q(id)+')','no duplicate scheduled alerts');
  await check(`not exists(select 1 from public.waves w where w.request_id=${q(id)} and w.wave_index>1 and not exists(
    select 1 from cron.job_run_details j where j.jobid=${job} and j.runid>${startedRun} and j.status='succeeded' and w.sent_at between j.start_time and j.end_time))`,'every expansion belongs to a successful real Cron execution');
  await check('(select count(*)=3 from public.waves where request_id in ('+[terminalCancelled,terminalFulfilled,terminalExpired].map(q).join(',')+'))','terminal requests retained initial wave only');
  await check('(select count(*)=1 from private.alerts where request_id in ('+[terminalCancelled,terminalFulfilled,terminalExpired].map(q).join(',')+'))','terminal requests received no new alerts');
  assert.equal((await snapshot(terminalExpired)).status,'expired');
  await check(`(select last_successful_execution_at between j.start_time and j.end_time from private.demo_settings s cross join lateral (
    select start_time,end_time from cron.job_run_details where jobid=${job} and status='succeeded' order by runid desc limit 1) j where s.id=1)`,'heartbeat corresponds to latest successful Cron run');
  assert.equal((await settings()).stalled,false);
  const evidence=await query(`select jsonb_build_object('waves',(select jsonb_agg(jsonb_build_object('radius_m',radius_m,'sent_at',sent_at) order by wave_index) from public.waves where request_id=${q(id)}),
    'runs',(select jsonb_agg(jsonb_build_object('runid',runid,'status',status,'start',start_time,'end',end_time) order by runid) from cron.job_run_details where jobid=${job} and runid>${startedRun}),
    'last_successful_execution_at',(select last_successful_execution_at from private.demo_settings where id=1));`);
  console.log('CRON EVIDENCE (no credentials): '+JSON.stringify(evidence));
  console.log('PASS: unattended 3 -> 5 -> 10 km; terminal requests unchanged; successful execution and health agree.');
  await sql('select cron.alter_job('+job+',active:=false);');
  await reset();
}
