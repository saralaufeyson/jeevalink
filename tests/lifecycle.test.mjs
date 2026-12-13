import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function runLifecycleChecks({rpc,users,sql,root}) {
  const facility='10000000-0000-4000-8000-000000000001';
  const q=v=>"'"+String(v).replaceAll("'","''")+"'";
  const ok=async(user,fn,args={})=>{
    const response=await rpc(user,fn,args);
    assert.ok([200,204].includes(response.status),fn+': '+JSON.stringify(response.data));
    return response.data;
  };
  const fails=async(user,fn,args,reason)=>{
    const response=await rpc(user,fn,args);
    assert.ok(response.status>=400 && response.status<500,fn+' should reject');
    if(reason) assert.match(response.data.message,new RegExp(reason),fn);
    return response;
  };
  const check=async(expression,label)=>sql(`do $$ begin if (${expression}) is distinct from true then raise exception 'FAIL: ${label}'; end if; end $$;`);
  const settings=async()=> (await ok('coordinator','get_demo_settings'))[0];
  let generation=(await settings()).generation;
  const action=(user,fn,args={})=>ok(user,fn,{...args,p_generation:generation});
  const reject=(user,fn,args={},reason)=>fails(user,fn,{...args,p_generation:generation},reason);
  const reset=async(mode='manual')=>{
    const old=generation;
    generation=await ok('coordinator','reset_demo',{p_expected_generation:generation,p_mode:mode});
    assert.notEqual(generation,old);
    const state=await settings();assert.equal(state.mode,mode);assert.equal(state.last_successful_execution_at,null);
    if(mode==='manual') assert.equal(Date.parse(state.business_now),Date.parse('2026-01-01T00:00:00Z'));
    return old;
  };
  const tick=async()=>{
    const before=await settings();
    const time=await action('coordinator','advance_clock',{p_expected_now:before.business_now});
    assert.equal(Date.parse(time)-Date.parse(before.business_now),60000);
    return time;
  };
  const create=async(overrides={},key=randomUUID(),user='coordinator')=>action(user,'create_request',{
    p_facility_id:facility,p_blood_group:'O-',p_units:2,p_response_target:2,p_urgency:'urgent',p_create_key:key,...overrides});
  const snapshot=async(id,user='coordinator')=>(await ok(user,'get_coordinator_snapshot',{p_request_id:id}))[0];
  const inbox=async(user)=>(await ok(user,'get_my_inbox'))[0].alerts;
  const alert=async(user,id)=>{const a=(await inbox(user)).find(a=>a.request_id===id);assert.ok(a,user+' offer exists');return a.alert_id;};
  const respond=(user,id,kind='accept')=>action(user,'respond',{p_alert_id:id,p_action:kind});
  const screen=(id,result='passed')=>action('coordinator','screen',{p_alert_id:id,p_result:result});
  const collect=(id,units=1)=>action('coordinator','record_collection',{p_alert_id:id,p_units:units});
  const request=(id,kind)=>action('coordinator','request_action',{p_request_id:id,p_action:kind});
  await fails('coordinator','reset_demo',{p_expected_generation:generation,p_mode:'manual'},'demo_disabled');
  await sql('update private.demo_settings set demo_enabled=true where id=1;');
  await reset();
  await sql(await readFile(join(root,'supabase/tests/004_matching_security.sql'),'utf8'));

  // Both approved complete walkthroughs, with exact retries and immutable screening.
  for(const recovery of ['screening','withdrawal']) {
    await reset();
    const key=randomUUID(),id=await create({},key);
    assert.equal(await create({},key),id);
    await reject('coordinator','create_request',{p_facility_id:facility,p_blood_group:'O-',p_units:3,p_response_target:2,p_urgency:'urgent',p_create_key:key},'conflicting_retry');
    let s=await snapshot(id);assert.equal(s.current_wave,1);assert.equal(s.pending_offers,0);assert.equal(s.waves.length,1);
    const before=await settings();
    // Concurrent duplicate clock submissions are the required CAS check, not M5 race suite.
    const clicks=await Promise.all([rpc('coordinator','advance_clock',{p_expected_now:before.business_now,p_generation:generation}),rpc('coordinator','advance_clock',{p_expected_now:before.business_now,p_generation:generation})]);
    assert.equal(clicks.filter(c=>c.status===200).length,1);assert.equal(clicks.filter(c=>c.data?.message==='stale_clock').length,1);
    assert.equal(Date.parse((await settings()).business_now)-Date.parse(before.business_now),60000);
    s=await snapshot(id);assert.equal(s.current_wave,2);assert.deepEqual(s.responses.map(a=>a.alias).sort(),['Demo Donor 001','Demo Donor 002']);
    const a=await alert('a',id),b=await alert('b',id);
    assert.equal((await inbox('c')).length,0);
    await respond('a',a);await respond('a',a);await respond('b',b);
    s=await snapshot(id);assert.equal(s.status,'paused');assert.equal(s.active_volunteers,2);assert.equal(s.collected_total,0);assert.equal(s.next_wave_at,null);
    await tick();s=await snapshot(id);assert.equal(s.current_wave,2);assert.equal(s.status,'paused');
    if(recovery==='screening') { await screen(a,'failed');await screen(a,'failed');await reject('coordinator','screen',{p_alert_id:a,p_result:'passed'},'invalid_state'); }
    else { await screen(a);await respond('a',a,'withdraw');await respond('a',a,'withdraw'); }
    s=await snapshot(id);assert.equal(s.status,'searching');assert.equal(s.current_wave,2);assert.equal(s.active_volunteers,1);assert.equal(Date.parse(s.next_wave_at)-Date.parse((await settings()).business_now),60000);
    await tick();
    const c=await alert('c',id);await respond('c',c);
    s=await snapshot(id);assert.equal(s.current_wave,3);assert.equal(s.responses.length,3);assert.equal(s.status,'paused');assert.equal(s.collected_total,0);
    await reject('coordinator','record_collection',{p_alert_id:b,p_units:1},'invalid_state');
    await screen(b);await collect(b);await collect(b);
    await reject('coordinator','record_collection',{p_alert_id:b,p_units:2},'conflicting_retry');
    await reject('b','respond',{p_alert_id:b,p_action:'withdraw'},'invalid_state');
    await screen(c);
    await reject('coordinator','record_collection',{p_alert_id:c,p_units:2},'invalid_units');
    await collect(c);await collect(c);
    s=await snapshot(id);assert.equal(s.status,'fulfilled');assert.equal(s.collected_total,2);
    await reject('coordinator','request_action',{p_request_id:id,p_action:'reopen'},'invalid_state');
    await reject('coordinator','request_action',{p_request_id:id,p_action:'cancel'},'invalid_state');
    await check(`(select count(*)=3 and count(distinct donor_id)=3 from private.alerts where request_id=${q(id)})`,'one alert per A B C');
    await check(`(select count(*)=2 from public.audit_events where request_id=${q(id)} and event_type='collection_recorded')`,'collection retries create no activity duplicates');
    console.log('PASS: complete manual '+recovery+' recovery, CAS advance, pause, C-only expansion, screening/collection and retries.');
  }
  // Reset keeps all mappings and canonical fixture data; stale clients cannot write.
  const stale=await reset();
  await check(`(select count(*)=500 from private.donors) and (select count(*)=3 from public.facilities) and (select count(*)=3 from private.donors where user_id in (${q(users.a.id)},${q(users.b.id)},${q(users.c.id)}))`,'reset preserves fixtures and account mappings');
  await fails('coordinator','create_request',{p_facility_id:facility,p_blood_group:'O-',p_units:2,p_response_target:2,p_urgency:'urgent',p_create_key:randomUUID(),p_generation:stale},'stale_generation');
  await fails('coordinator','reset_demo',{p_expected_generation:stale,p_mode:'manual'},'stale_generation');
  await reject('coordinator','process_due_now',{},'invalid_mode');

  // Target is independent of units. A late extra acceptance while paused is valid.
  let id=await create({p_response_target:1,p_units:3});await tick();
  let a=await alert('a',id),b=await alert('b',id);
  await respond('a',a);await respond('b',b);
  assert.equal((await snapshot(id)).active_volunteers,2);
  await screen(a);await collect(a);
  assert.equal((await snapshot(id)).status,'paused');
  await screen(b);await collect(b);
  assert.equal((await snapshot(id)).status,'searching');assert.equal((await snapshot(id)).collected_total,2);
  await request(id,'cancel');await request(id,'cancel');
  assert.equal((await snapshot(id)).collected_total,2);
  await tick();assert.equal((await snapshot(id)).current_wave,2);
  await reject('coordinator','record_collection',{p_alert_id:b,p_units:2},'conflicting_retry');

  // Decline is final; offer expiry at equality wins over acceptance.
  await reset();id=await create();await tick();a=await alert('a',id);b=await alert('b',id);
  await respond('a',a,'decline');await respond('a',a,'decline');
  await reject('a','respond',{p_alert_id:a,p_action:'accept'},'expired_or_invalid_state');
  await tick();await tick();await tick(); // T+240: original B offer deadline.
  assert.equal((await settings()).business_now,'2026-01-01T00:04:00+00:00');
  assert.equal((await inbox('b'))[0].response,'expired');
  await reject('b','respond',{p_alert_id:b,p_action:'accept'},'expired_or_invalid_state');
  await tick();assert.equal((await snapshot(id)).status,'exhausted');
  const beforeEmptyReopen=(await snapshot(id)).activity;
  await request(id,'reopen');assert.equal((await snapshot(id)).status,'exhausted');
  await request(id,'reopen');assert.deepEqual((await snapshot(id)).activity,beforeEmptyReopen);
  await sql("update private.donors set available=true where alias='Demo Donor 016';");
  await request(id,'reopen');assert.equal((await snapshot(id)).status,'searching');
  const count=(await snapshot(id)).responses.length;await request(id,'reopen');assert.equal((await snapshot(id)).responses.length,count);
  assert.equal(count,4);
  console.log('PASS: independent response target, extra acceptance, partial collection/cancellation, decline, exact offer expiry and explicit exhausted reopen.');

  // Default commitment TTL: ten minutes, equality releases both reservations.
  await reset();id=await create();await tick();a=await alert('a',id);b=await alert('b',id);
  await respond('a',a);await respond('b',b);
  for(let i=0;i<9;i++) await tick(); // T+600, still valid until +660.
  assert.equal((await snapshot(id)).status,'paused');
  await tick();assert.equal((await snapshot(id)).active_volunteers,0);assert.equal((await snapshot(id)).status,'searching');assert.equal((await snapshot(id)).current_wave,2);
  await reject('coordinator','screen',{p_alert_id:a,p_result:'passed'},'invalid_state');
  await tick();assert.equal((await snapshot(id)).current_wave,3);assert.equal((await snapshot(id)).responses.length,3);

  // Request expiry wins at the same boundary as dispatch; no third wave.
  await reset();id=await create();
  await sql(`update public.requests set expires_at=created_at+interval '60 seconds' where id=${q(id)};`);
  await tick();assert.equal((await snapshot(id)).status,'expired');assert.equal((await snapshot(id)).current_wave,1);
  await reject('coordinator','request_action',{p_request_id:id,p_action:'reopen'},'invalid_state');
  // Partial units remain after expiry; active uncollected commitments expire.
  await reset();id=await create();await tick();a=await alert('a',id);b=await alert('b',id);
  await respond('a',a);await respond('b',b);await screen(a);await collect(a);
  await sql(`update public.requests set expires_at=(select logical_now+interval '60 seconds' from private.demo_settings) where id=${q(id)};`);
  await tick();assert.equal((await snapshot(id)).status,'expired');assert.equal((await snapshot(id)).collected_total,1);
  assert.equal((await inbox('b'))[0].response,'expired');
  await reject('coordinator','screen',{p_alert_id:b,p_result:'passed'},'invalid_state');
  console.log('PASS: default commitment expiry, recovery, request deadline priority and partial collection retention.');

  // Availability/opt-out closes offers, withdraws commitments, never resurrects them.
  await reset();id=await create();await tick();a=await alert('a',id);b=await alert('b',id);
  await respond('a',a);await respond('b',b);
  await action('a','set_availability',{p_available:false,p_opted_in:true});
  assert.equal((await snapshot(id)).status,'searching');assert.equal((await inbox('a'))[0].response,'withdrawn');
  await action('a','set_availability',{p_available:true,p_opted_in:true});
  assert.equal((await inbox('a'))[0].response,'withdrawn');
  await action('b','set_availability',{p_available:true,p_opted_in:false});
  assert.equal((await inbox('b'))[0].response,'withdrawn');
  await tick();const c=await alert('c',id);
  await action('c','set_availability',{p_available:false,p_opted_in:true});
  assert.equal((await inbox('c'))[0].response,'closed');assert.equal((await snapshot(id)).status,'exhausted');
  await action('c','set_availability',{p_available:true,p_opted_in:true});await request(id,'reopen');
  assert.equal((await snapshot(id)).responses.length,3);assert.equal((await snapshot(id)).status,'exhausted');
  await reject('c','respond',{p_alert_id:c,p_action:'accept'},'expired_or_invalid_state');

  // One commitment across requests; no raw donor allowlist or separate reservation store.
  await reset();const first=await create(),second=await create({},randomUUID(),'other');await tick();
  a=await alert('a',first);const otherA=await alert('a',second);await respond('a',a);
  assert.equal((await inbox('a')).find(x=>x.alert_id===otherA).response,'closed');
  await reject('a','respond',{p_alert_id:otherA,p_action:'accept'},'already_committed');
  await check(`not exists(select 1 from private.match_candidates(${q(second)},10000) where donor_id='20000000-0000-4000-8000-000000000001')`,'production matcher excludes reserved donor');
  // An operator restriction is settled before a user mutation, releasing the reservation.
  await sql("update private.donors set restricted=true where alias='Demo Donor 001';");
  await action('b','set_availability',{p_available:true,p_opted_in:true});
  assert.equal((await inbox('a')).find(x=>x.alert_id===a).response,'withdrawn');
  console.log('PASS: availability/opt-out, nonresurrection, cross-request reservation and operator restriction settlement.');

  // Authorization checked at every public mutation, with independent tokens.
  const staffCalls=[
    ['create_request',{p_facility_id:facility,p_blood_group:'O-',p_units:2,p_response_target:2,p_urgency:'urgent',p_create_key:randomUUID()}],
    ['screen',{p_alert_id:a,p_result:'passed'}],['record_collection',{p_alert_id:a,p_units:1}],
    ['request_action',{p_request_id:first,p_action:'cancel'}],
    ['advance_clock',{p_expected_now:(await settings()).business_now}],['process_due_now',{}],
  ];
  for(const [fn,args] of staffCalls) for(const user of [null,'a','unprovisioned']) await reject(user,fn,args);
  for(const user of [null,'a','unprovisioned']) await fails(user,'reset_demo',{p_expected_generation:generation,p_mode:'manual'});
  for(const [fn,args] of [['respond',{p_alert_id:a,p_action:'accept'}],['set_availability',{p_available:true,p_opted_in:true}]])
    for(const user of [null,'coordinator','unprovisioned','unmapped']) await reject(user,fn,args);
  await reject('b','respond',{p_alert_id:a,p_action:'accept'},'forbidden');
  for(const fn of ['screen','record_collection']) await reject('other',fn,{p_alert_id:a,...(fn==='screen'?{p_result:'passed'}:{p_units:1})},'forbidden');
  await reject('other','request_action',{p_request_id:first,p_action:'cancel'},'forbidden');
  await reject('coordinator','request_action',{p_request_id:randomUUID(),p_action:'cancel'},'forbidden');
  await reject('a','respond',{p_alert_id:randomUUID(),p_action:'accept'},'forbidden');
  await reject('coordinator','create_request',{p_facility_id:facility,p_blood_group:'O-',p_units:0,p_response_target:2,p_urgency:'urgent',p_create_key:randomUUID()},'invalid_input');
  for(const fn of ['process_due','dispatch','match_candidates','begin_mutation','close_request','recompute','log_event','distance_m']) await fails('coordinator',fn,{});
  // All generations are checked, including donor availability and stored-result retries.
  for(const [fn,args] of staffCalls) await fails('coordinator',fn,{...args,p_generation:stale},'stale_generation');
  await fails('a','respond',{p_alert_id:a,p_action:'accept',p_generation:stale},'stale_generation');
  await fails('a','set_availability',{p_available:true,p_opted_in:true,p_generation:stale},'stale_generation');
  console.log('PASS: every mutation role boundary, ownership, guessed IDs, private helpers and stale generations.');

  // Chronological boundaries within one fixed minute; only isolated setup changes durations.
  await reset();id=await create();
  await sql(`update public.requests set wave_spacing_seconds=10,next_wave_at=created_at+interval '10 seconds',offer_ttl_seconds=15 where id=${q(id)};`);
  await tick();
  await check(`(select array_agg(extract(epoch from w.sent_at-r.created_at)::integer order by wave_index)=array[0,10,20] from public.waves w join public.requests r on r.id=w.request_id where r.id=${q(id)})`,'chronological manual wave boundaries');
  assert.equal((await snapshot(id)).status,'exhausted');
  // Live fallback has no Cron: late processing advances only one wave, never bursts.
  await reset('live');id=await create();
  await sql(`update public.requests set created_at=created_at-interval '5 minutes',next_wave_at=created_at-interval '5 minutes' where id=${q(id)};`);
  await action('coordinator','process_due_now');assert.equal((await snapshot(id)).current_wave,2);
  await action('coordinator','process_due_now');assert.equal((await snapshot(id)).current_wave,2);
  await reject('coordinator','advance_clock',{p_expected_now:(await settings()).business_now},'invalid_mode');
  await reset();
  await check("(select count(*)=500 from private.donors) and (select count(*)=0 from public.requests) and (select count(*)=1 from public.audit_events where event_type='demo_reset')",'final reset clean domain and one summary');
  console.log('PASS: chronological manual clock, live manual fallback without burst, deterministic final reset.');
}
