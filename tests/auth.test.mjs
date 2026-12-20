import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

export async function runAuthChecks({status,sql,root,workdir,run}) {
  const url=status.API_URL;
  const key=status.PUBLISHABLE_KEY;
  const secret=status.SECRET_KEY || status.SERVICE_ROLE_KEY;
  assert.ok(url && key?.startsWith('sb_publishable_') && secret, 'Local CLI must provide URL/public/admin keys (values withheld)');
  assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname));
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(url,secret,options);
  const users={};
  for(const name of ['coordinator','other','a','b','c','unprovisioned','unmapped']) {
    const email=`${name}-${randomBytes(5).toString('hex')}@example.test`;
    const password=`M3-${randomBytes(24).toString('base64url')}!`;
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{role:'coordinator'}});
    assert.equal(error,null,`local account creation failed for ${name}`);
    const client=createClient(url,key,options);
    const login=await client.auth.signInWithPassword({email,password});
    assert.equal(login.error,null,`real password login failed for ${name}`);
    users[name]={id:data.user.id,email,password,client,token:login.data.session.access_token};
  }
  assert.equal(new Set(Object.values(users).map(u=>u.token)).size,7,'independent real access tokens');
  const privateValues=[secret,...Object.values(users).flatMap(u=>[u.password,u.token])];
  for (const directory of ['src','dist']) {
    for (const entry of await readdir(join(root,directory),{recursive:true,withFileTypes:true})) {
      if (!entry.isFile()) continue;
      const content=await readFile(join(entry.parentPath,entry.name),'utf8');
      assert.ok(privateValues.every(value=>!content.includes(value)),`No local secret/session credentials in ${directory}/${entry.name}`);
    }
  }
  console.log('PASS: local administrative key, passwords and access tokens absent from frontend source and production bundle.');
  const q=(value)=>`'${value.replaceAll("'","''")}'`;
  let binding=await readFile(join(root,'scripts','bind-demo-users.sql'),'utf8');
  for(const [parameter,name] of Object.entries({coordinator_id:'coordinator',donor_a_id:'a',donor_b_id:'b',donor_c_id:'c'})) binding=binding.replaceAll(`:'${parameter}'`,q(users[name].id));
  await sql(binding); await sql(binding); // Operator mapping is repeatable.
  await sql(`insert into public.profiles values (${q(users.other.id)},'coordinator'),(${q(users.unmapped.id)},'donor');`);
  const r1=randomUUID(),r2=randomUUID(),w1=randomUUID(),w2=randomUUID(),a1=randomUUID(),b1=randomUUID(),c2=randomUUID();
  await sql(`
    insert into public.requests(id,created_by,facility_id,blood_group,units_required,response_target,urgency,status,current_wave,next_wave_at,created_at,expires_at,updated_at,generation,create_key)
    select v.id,v.owner,'10000000-0000-4000-8000-000000000001','O-',2,2,'urgent','searching',2,s.logical_now+interval '60 seconds',s.logical_now,s.logical_now+interval '30 minutes',s.logical_now,s.generation,gen_random_uuid()
    from private.demo_settings s cross join (values (${q(r1)}::uuid,${q(users.coordinator.id)}::uuid),(${q(r2)}::uuid,${q(users.other.id)}::uuid)) v(id,owner);
    insert into public.waves(id,request_id,wave_index,radius_m,sent_at) values (${q(w1)},${q(r1)},2,5000,'2026-01-01'),(${q(w2)},${q(r2)},3,10000,'2026-01-01');
    insert into private.alerts(id,request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at) values
    (${q(a1)},${q(r1)},${q(w1)},'20000000-0000-4000-8000-000000000001',3800,'2026-01-01','2026-01-01T00:03:00Z'),
    (${q(b1)},${q(r1)},${q(w1)},'20000000-0000-4000-8000-000000000002',4400,'2026-01-01','2026-01-01T00:03:00Z'),
    (${q(c2)},${q(r2)},${q(w2)},'20000000-0000-4000-8000-000000000003',7500,'2026-01-01','2026-01-01T00:03:00Z');
    insert into public.audit_events(request_id,actor_kind,event_type,business_at,generation) select id,'system','wave_dispatched',created_at,generation from public.requests;
  `);
  const call=async(name,path,{method='GET',body,headers={}}={})=>{
    const response=await fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:key,...(name?{Authorization:`Bearer ${users[name].token}`} : {}),'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const text=await response.text();
    return {status:response.status,data:text?JSON.parse(text):null};
  };
  const rpc=(name,fn,body={})=>call(name,`rpc/${fn}`,{method:'POST',body});
  const denied=(result,label)=>assert.ok([400,401,403,404].includes(result.status),`${label}: expected denial, got ${result.status}`);
  const safe=(value)=>{ if(Array.isArray(value)) value.forEach(safe); else if(value && typeof value==='object') for(const [k,v] of Object.entries(value)){ assert.ok(!['lat','lon','restricted','donor_id','user_id','distance_m','created_by'].includes(k),`private field ${k}`); safe(v); } };
  for(const name of ['coordinator','other']) {
    const result=await rpc(name,'get_coordinator_snapshot'); assert.equal(result.status,200);assert.equal(result.data.length,1);assert.equal(result.data[0].id,name==='coordinator'?r1:r2);safe(result.data);
    const details=await rpc(name,'get_coordinator_snapshot',{p_request_id:name==='coordinator'?r1:r2});assert.equal(details.status,200);safe(details.data);assert.equal(details.data[0].activity.length,1);
  }
  for(const [name,alert] of [['a',a1],['b',b1],['c',c2]]) {
    const result=await rpc(name,'get_my_inbox');assert.equal(result.status,200);assert.deepEqual(result.data[0].alerts.map(a=>a.alert_id),[alert]);safe(result.data);
    const profiles=await call(name,'profiles?select=*');assert.equal(profiles.status,200);assert.deepEqual(profiles.data,[{user_id:users[name].id,role:'donor'}]);
    assert.deepEqual((await call(name,'requests?select=*')).data,[]);
    assert.deepEqual((await call(name,'waves?select=*')).data,[]);
    denied(await call(name,'audit_events?select=*'),'raw donor audit read');
    denied(await rpc(name,'get_coordinator_snapshot'),'donor snapshot');
  }
  assert.deepEqual((await call('coordinator','requests?select=id')).data,[{id:r1}]);
  assert.deepEqual((await call('coordinator',`requests?select=id&id=eq.${r2}`)).data,[]);
  assert.deepEqual((await call('coordinator','waves?select=id')).data,[{id:w1}]);
  denied(await call('coordinator','audit_events?select=id'),'raw coordinator audit read');
  // R1: use the actual processor to create a restriction event, then probe direct reads.
  await sql("begin; select private.acquire_demo_lock(); update private.donors set restricted=true where id='20000000-0000-4000-8000-000000000001'; select private.process_due('2026-01-01T00:00:00Z'); commit;");
  await sql(`do $$ begin if not exists(select 1 from public.audit_events where request_id=${q(r1)} and details->>'reason'='restricted') then raise exception 'Restriction event missing'; end if; end $$;`);
  for(const name of [null,'coordinator','other','a','unprovisioned']) {
    for(const columns of ['*','details','actor_user_id']) denied(await call(name,`audit_events?select=${columns}&request_id=eq.${r1}`),'private audit details denied');
  }
  const restrictedSnapshot=await rpc('coordinator','get_coordinator_snapshot',{p_request_id:r1});
  assert.equal(restrictedSnapshot.status,200);safe(restrictedSnapshot.data);
  assert.ok(restrictedSnapshot.data[0].activity.length>1,'sanitized activity remains readable');
  assert.ok(restrictedSnapshot.data[0].activity.every(e=>Object.keys(e).sort().join(',')==='actor_kind,business_at,event_type,id'));
  assert.ok(!JSON.stringify(restrictedSnapshot.data).includes('restricted'));
  console.log('PASS: R1 actual restriction event is private; sanitized owner activity remains available.');
  denied(await rpc('coordinator','get_coordinator_snapshot',{p_request_id:r2}),'other owner request');
  denied(await rpc('coordinator','get_coordinator_snapshot',{p_request_id:randomUUID()}),'unknown request');
  denied(await rpc('coordinator','get_my_inbox'),'coordinator inbox');
  denied(await rpc('a','get_my_inbox',{donor_id:'20000000-0000-4000-8000-000000000002'}),'inbox impersonation argument');
  for(const name of [null,'a','coordinator','unprovisioned']) {
    for(const table of ['donors','alerts','demo_settings']) {
      denied(await call(name,`${table}?select=*`),'raw private table');
      const privateSchema = await call(name,`${table}?select=*`,{headers:{'Accept-Profile':'private'}});
      assert.equal(privateSchema.status,406,'private schema must not be exposed');
      assert.equal(privateSchema.data.code,'PGRST106');
    }
    for(const fn of ['acquire_demo_lock','restore_seed_fixtures','has_role']) denied(await rpc(name,fn),'private helper');
    denied(await call(name,'profiles',{method:'POST',body:{user_id:users.unprovisioned.id,role:'coordinator'}}),'self provisioning');
    denied(await call(name,`profiles?user_id=eq.${users.a.id}`,{method:'PATCH',body:{role:'coordinator'}}),'role update');
    denied(await call(name,'requests',{method:'POST',body:{}}),'raw request write');
  }
  for(const fn of ['get_demo_settings','get_my_inbox','get_coordinator_snapshot']) {
    denied(await rpc(null,fn),'anonymous RPC');denied(await rpc('unprovisioned',fn),'unprovisioned RPC');
  }
  for(const table of ['profiles','facilities','requests','waves','audit_events']) denied(await call(null,`${table}?select=*`),'anonymous read');
  denied(await rpc('unmapped','get_my_inbox'),'unmapped donor');
  const metadata=await users.a.client.auth.updateUser({data:{role:'coordinator'}});assert.equal(metadata.error,null);
  denied(await rpc('a','get_coordinator_snapshot'),'editable metadata does not grant role');
  assert.equal((await rpc('a','get_my_inbox')).status,200);
  const settings=await rpc('a','get_demo_settings');assert.equal(settings.status,200);assert.equal(settings.data[0].stalled,null);assert.equal(settings.data[0].mode,'manual');safe(settings.data);
  assert.equal((await call('a','facilities?select=id,label,lat,lon,source')).data.length,3); // Public fictional anchors only.
  assert.deepEqual((await call('unprovisioned','facilities?select=*')).data,[]);
  const publicClient=createClient(url,key,options);
  assert.ok((await publicClient.auth.signUp({email:`blocked-${randomUUID()}@example.test`,password:randomBytes(24).toString('hex')})).error,'public signup must be disabled');
  assert.ok((await publicClient.auth.signInWithPassword({email:users.a.email,password:'incorrect-demo-password'})).error,'invalid credentials must fail');
  const refreshed=await users.b.client.auth.refreshSession();assert.equal(refreshed.error,null);assert.ok(refreshed.data.session.access_token);
  assert.equal((await users.b.client.auth.signOut({scope:'local'})).error,null);assert.equal((await users.b.client.auth.getSession()).data.session,null);
  console.log('PASS: independent real sessions, owner/inbox isolation, anonymous/guessed-ID/helper denial, metadata/role escalation denial, signup disabled, refresh and sign-out.');
  return {users,rpc,call};
}
