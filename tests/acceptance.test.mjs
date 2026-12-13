import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// The guarded runner supplies only its newly generated disposable local database.
export async function runAcceptanceChecks({rpc,sql,query,root}) {
  const facility='10000000-0000-4000-8000-000000000001';
  const donors=[1,2,3].map(i=>'20000000-0000-4000-8000-'+String(i).padStart(12,'0'));
  const q=v=>"'"+String(v).replaceAll("'","''")+"'";
  const ok=async(user,fn,args={})=>{const r=await rpc(user,fn,args);assert.ok([200,204].includes(r.status),fn+': '+JSON.stringify(r.data));return r.data;};
  const settings=async()=>(await ok('coordinator','get_demo_settings'))[0];
  let generation=(await settings()).generation;
  const action=(user,fn,args={})=>ok(user,fn,{...args,p_generation:generation});
  const snapshot=async id=>(await ok('coordinator','get_coordinator_snapshot',{p_request_id:id}))[0];
  const offer=async(user,id)=>{const inbox=(await ok(user,'get_my_inbox'))[0];const a=inbox.alerts.find(a=>a.request_id===id);assert.ok(a);return a.alert_id;};
  const tick=async()=>action('coordinator','advance_clock',{p_expected_now:(await settings()).business_now});
  const ids=async id=>query(`select coalesce(jsonb_agg(donor_id order by distance_m,donor_id),'[]'::jsonb) from private.alerts where request_id=${q(id)};`);
  const digest=async()=>query("select to_jsonb(md5((select jsonb_agg(to_jsonb(d) order by id)::text from private.donors d) || (select jsonb_agg(to_jsonb(f) order by id)::text from public.facilities f)));");
  // Scheduler suite restores the seed before this phase; this baseline includes all mappings.
  const baseline=await digest(),waveMs=[],resetMs=[],outcomes=[];
  for(let run=1;run<=10;run++) {
    const started=performance.now(),old=generation;
    generation=await ok('coordinator','reset_demo',{p_expected_generation:old,p_mode:'manual'});
    resetMs.push(performance.now()-started);assert.notEqual(generation,old);
    assert.equal(await digest(),baseline,'all 500 profiles, locations, flags, facilities and mappings restored');
    assert.equal(Date.parse((await settings()).business_now),Date.parse('2026-01-01T00:00:00Z'));
    const id=await action('coordinator','create_request',{p_facility_id:facility,p_blood_group:'O-',p_units:2,p_response_target:2,p_urgency:'urgent',p_create_key:randomUUID()});
    let s=await snapshot(id);assert.equal(s.current_wave,1);assert.equal(s.active_volunteers,0);assert.deepEqual(await ids(id),[]);
    let start=performance.now();await tick();waveMs.push(performance.now()-start);
    assert.deepEqual(await ids(id),donors.slice(0,2),'stable A/B order and no other candidate');
    const a=await offer('a',id),b=await offer('b',id);
    await action('a','respond',{p_alert_id:a,p_action:'accept'});await action('b','respond',{p_alert_id:b,p_action:'accept'});
    s=await snapshot(id);assert.equal(s.status,'paused');assert.equal(s.active_volunteers,2);assert.equal(s.collected_total,0);
    await tick();s=await snapshot(id);assert.equal(s.current_wave,2);assert.equal(s.status,'paused');
    const recovery=run%2?'screening':'withdrawal';
    if(recovery==='screening')await action('coordinator','screen',{p_alert_id:a,p_result:'failed'});
    else await action('a','respond',{p_alert_id:a,p_action:'withdraw'});
    s=await snapshot(id);assert.equal(s.status,'searching');assert.equal(s.active_volunteers,1);
    start=performance.now();await tick();waveMs.push(performance.now()-start);
    assert.deepEqual(await ids(id),donors,'C only added, 497 nonparticipants unalerted');
    const c=await offer('c',id);await action('c','respond',{p_alert_id:c,p_action:'accept'});
    assert.equal((await snapshot(id)).collected_total,0,'acceptance is not collection');
    for(const alert of [b,c]) {await action('coordinator','screen',{p_alert_id:alert,p_result:'passed'});await action('coordinator','record_collection',{p_alert_id:alert,p_units:1});}
    s=await snapshot(id);assert.equal(s.status,'fulfilled');assert.equal(s.collected_total,2);
    const audit=await query(`select jsonb_build_object('waves',(select count(*) from public.waves where request_id=${q(id)}),'collections',(select count(*) from public.audit_events where request_id=${q(id)} and event_type='collection_recorded'));`);
    assert.deepEqual(audit,{waves:3,collections:2});outcomes.push({run,recovery,status:s.status,alerts:3,collected:2});
  }
  const sorted=[...waveMs].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1];
  const report={resets:10,outcomes,wave_operations:waveMs.length,wave_ms:waveMs,p95_ms:p95,reset_ms:resetMs,conditions:'Local HTTP RPC including get_demo_settings + advance_clock; 500 donors; sequential operations, no deliberate lock contention; separate scheduler suite verifies races.'};
  await writeFile(join(root,'test-results/acceptance-metrics.json'),JSON.stringify(report,null,2));
  console.log('ACCEPTANCE METRICS: '+JSON.stringify(report));
  assert.equal(waveMs.length,20);assert.ok(p95<=2000,'p95 of 20 wave operations must be <= 2 seconds');
  console.log('PASS: ten consecutive deterministic full scenarios, both recovery variants, preserved mappings, all 497 nonparticipants unalerted and p95 target.');
}
