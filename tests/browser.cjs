const { chromium } = require('@playwright/test');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({timeout:20000});
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const input = JSON.parse(fs.readFileSync(process.env.JEEVALINK_BROWSER_INPUT, 'utf8'));
const TARGET_URL = input.target;
const screenshots = path.join(input.root, 'test-results/screenshots/integration');
fs.mkdirSync(screenshots, { recursive: true });
(async () => {
  const browser = await chromium.launch({ headless: process.env.JEEVALINK_HEADED !== '1' });
  const staffContext = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
  const donorContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const staff = await staffContext.newPage(), donor = await donorContext.newPage();
  const errors = [], privateLeaks = [], pendingChecks = [];
  for (const page of [staff,donor]) {
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (!r.url().includes('/rest/v1/') || r.url().includes('/facilities?') || !r.ok()) return;
      pendingChecks.push(r.json().then(body => {
        const walk = value => {
          if (Array.isArray(value)) value.forEach(walk);
          else if (value && typeof value === 'object') for (const [key,value2] of Object.entries(value)) {
            if (['lat','lon','restricted','donor_id'].includes(key)) privateLeaks.push(key);
            walk(value2);
          }
        }; walk(body);
      }).catch(()=>{}));
    });
  }
  const metrics = {}; let walkthroughStart;
  const shot = async (page,name) => {
    await page.evaluate(() => window.scrollTo(0,0));
    if (await page.locator('.radius-map').count() && name !== 'map-tile-failure') await page.waitForFunction(() => document.querySelector('.leaflet-tile-loaded') || document.querySelector('.map-failure'), null, {timeout:15000});
    await page.screenshot({ path: path.join(screenshots,name+'.png'), fullPage: true });
  };
  const focus = async page => { await page.bringToFront(); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); };
  const login = async (page,user,view) => {
    await page.bringToFront();
    await page.goto(TARGET_URL+'/?view='+view);
    await page.getByLabel('Email',{exact:true}).fill(input.users[user].email);
    await page.getByLabel('Password',{exact:true}).fill(input.users[user].password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:view==='donor'?'Your volunteer inbox':'Coordinate a request'})).toBeVisible();
  };
  const logout = async page => {
    await page.getByRole('button',{name:'Sign out',exact:true}).click();
    await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();
  };
  const advance = async () => {
    await focus(staff);
    await staff.getByRole('button',{name:'Advance 60 seconds',exact:true}).click();
    await expect(staff.getByRole('button',{name:'Advance 60 seconds',exact:true})).toBeEnabled();
  };
  const count = (page,label) => page.locator('.counts > div').filter({hasText:label}).locator('strong');
  const row = name => staff.getByRole('article',{name,exact:true});
  const waitRadius = radius => expect(staff.getByRole('heading',{name:'Current search: '+radius+' km',exact:true})).toBeVisible();
  const respond = async user => {
    await login(donor,user,'donor');
    await donor.getByRole('button',{name:'Accept request',exact:true}).click();
    await expect(donor.getByRole('button',{name:'Withdraw acceptance',exact:true})).toBeVisible();
    await expect(donor.getByText('Acceptance records willingness to volunteer only.',{exact:false})).toBeVisible();
    await logout(donor);
  };
  const reset = async () => {
    await staff.getByRole('button',{name:'Reset demo',exact:true}).click();
    await expect(staff.getByRole('dialog')).toBeVisible();
    await expect(staff.getByRole('button',{name:'Confirm reset',exact:true})).toBeDisabled();
    await staff.getByLabel('I understand this clears the shared demo.').check();
    await staff.getByRole('button',{name:'Confirm reset',exact:true}).click();
    await expect(staff.getByRole('heading',{name:'Coordinate a request'})).toBeVisible();
    await expect(staff.getByRole('heading',{name:'No requests yet',exact:true})).toBeVisible();
  };
  const layout = async page => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'no horizontal overflow');
    const tiny = await page.locator('button:visible,select:visible,input:not([type=checkbox]):visible,.check-label:visible').evaluateAll(nodes => nodes.filter(n => { const r=n.getBoundingClientRect(); return r.height<43.5 || r.width<43.5; }).map(n=>n.textContent || n.getAttribute('aria-label')));
    assert.deepEqual(tiny,[],'44px controls');
  };
  try {
    await staff.bringToFront();
    await staff.goto(TARGET_URL+'/?view=coordinator');
    await expect(staff.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();
    await staff.getByRole('link',{name:'Skip to content'}).focus();
    await expect(staff.getByRole('link',{name:'Skip to content'})).toBeFocused();
    await staff.keyboard.press('Enter');
    await expect(staff.locator('#main')).toBeFocused();
    await staff.keyboard.press('Tab');
    await expect(staff.getByLabel('Email',{exact:true})).toBeFocused();
    await staff.getByLabel('Email',{exact:true}).fill(input.users.coordinator.email);
    await staff.getByLabel('Password',{exact:true}).fill('incorrect-demo-password');
    await staff.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(staff.getByRole('alert')).toContainText('Sign-in failed');
    await login(staff,'coordinator','coordinator');
    await expect(staff.locator('#configuration')).toHaveCount(0);
    await expect(staff.getByRole('link',{name:'OpenStreetMap',exact:true})).toBeVisible();
    await layout(staff);
    await shot(staff,'coordinator-dashboard');
    console.log('PASS: real sign-in, invalid credentials, keyboard skip navigation, desktop controls and connected banner removal.');

    // R4: a real unchanged polling response must preserve the marker DOM, focus and popup.
    const marker=staff.locator('.anchor-selected');
    await marker.click();await marker.focus();
    const markerNode=await marker.elementHandle();
    await staff.waitForResponse(r=>r.url().includes('/rest/v1/facilities?')&&r.ok());
    await staff.waitForTimeout(500); // Allow the response to commit and Leaflet effects to run.
    assert.ok(await markerNode.evaluate(n=>n.isConnected),'unchanged poll preserves marker DOM');
    await expect(marker).toBeFocused();await expect(staff.locator('.leaflet-popup')).toBeVisible();
    await staff.locator('.leaflet-popup-close-button').click();
    console.log('PASS: R4 real polling preserves popup and marker keyboard focus.');

    // R2: real create commits, its confirmation is lost, and the following read also fails.
    walkthroughStart=Date.now();
    const createBodies=[];
    let loseConfirmation=true, failCreationRefresh=false, createHeaders;
    await staff.route('**/rest/v1/rpc/get_demo_settings',route=>failCreationRefresh?route.abort('failed'):route.continue());
    await staff.route('**/rest/v1/rpc/create_request',async route=>{
      createBodies.push(route.request().postDataJSON());
      createHeaders=await route.request().allHeaders();
      if(loseConfirmation) { loseConfirmation=false; const result=await route.fetch(); assert.ok(result.ok()); failCreationRefresh=true; await route.abort('failed'); }
      else await route.continue();
    });
    await staff.getByRole('button',{name:'Create request',exact:true}).click({clickCount:2});
    await expect(staff.getByRole('heading',{name:'Workspace unavailable'})).toBeVisible();
    await expect(staff.getByLabel('Units needed')).toHaveCount(0);
    failCreationRefresh=false;
    await staff.getByRole('button',{name:'Try again',exact:true}).click();
    await expect(staff.getByLabel('Units needed')).toBeDisabled();
    await expect(staff.getByLabel('Units needed')).toHaveValue('2');
    await staff.getByRole('button',{name:'Retry same request',exact:true}).click();
    await staff.waitForURL('**/?view=request&id=*');
    await waitRadius(3);
    assert.equal(createBodies.length,2,'duplicate submission suppressed');
    assert.deepEqual(createBodies[0],createBodies[1],'unknown-result retry retains exact request payload/key');
    await staff.unroute('**/rest/v1/rpc/create_request');
    await staff.unroute('**/rest/v1/rpc/get_demo_settings');
    const created=await staff.request.post(input.url+'/rest/v1/rpc/get_coordinator_snapshot',{headers:{apikey:createHeaders.apikey,authorization:createHeaders.authorization},data:{}});
    assert.ok(created.ok());assert.equal((await created.json()).length,1,'R2 retry created exactly one real request');
    console.log('PASS: R2 committed create plus failed refresh retains payload/key and creates one request.');
    await expect(count(staff,'Active volunteers')).toHaveText('0 / 2');
    await expect(count(staff,'Simulated units collected')).toHaveText('0 / 2');
    await expect(staff.getByRole('heading',{name:'No responses yet'})).toBeVisible();
    await shot(staff,'initial-search');
    const requestURL=staff.url();
    await advance();await waitRadius(5);
    await expect(row('Demo Donor 001')).toBeVisible();await expect(row('Demo Donor 002')).toBeVisible();
    await expect(row('Demo Donor 003')).toHaveCount(0);
    await shot(staff,'active-search');
    await login(donor,'a','donor');
    await layout(donor);await shot(donor,'donor-inbox');
    await donor.getByRole('button',{name:'Accept request',exact:true}).click();
    await expect(donor.getByRole('button',{name:'Withdraw acceptance',exact:true})).toBeVisible();
    await logout(donor);await respond('b');
    await focus(staff);
    await expect(count(staff,'Active volunteers')).toHaveText('2 / 2',{timeout:12000});
    await expect(staff.locator('.summary-card .badge')).toHaveText('●Volunteers ready');
    await expect(count(staff,'Simulated units collected')).toHaveText('0 / 2');
    await shot(staff,'paused-request');
    await advance();await waitRadius(5);await expect(row('Demo Donor 003')).toHaveCount(0);

    // Failed staff write produces no optimistic medical result.
    await staff.route('**/rest/v1/rpc/screen',route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501',message:'forbidden'})}));
    await row('Demo Donor 001').getByRole('button',{name:'Screening failed',exact:true}).click();
    await expect(staff.getByRole('alert')).toContainText('cannot perform');
    await expect(row('Demo Donor 001')).toContainText('Not recorded');
    await staff.unroute('**/rest/v1/rpc/screen');
    await row('Demo Donor 001').getByRole('button',{name:'Screening failed',exact:true}).click();
    await expect(count(staff,'Active volunteers')).toHaveText('1 / 2');
    await expect(staff.locator('.summary-card .badge')).toContainText('Searching');
    await advance();await waitRadius(10);
    await expect(row('Demo Donor 003')).toBeVisible();
    await respond('c');await focus(staff);
    await expect(count(staff,'Active volunteers')).toHaveText('2 / 2');
    for(const name of ['Demo Donor 002','Demo Donor 003']) {
      await row(name).getByRole('button',{name:'Screening passed',exact:true}).click();
      if(name==='Demo Donor 002') {
        await row(name).getByLabel('Simulated units',{exact:true}).fill('3');
        await row(name).getByRole('button',{name:'Record simulated collection',exact:true}).click();
        await expect(staff.getByRole('alert')).toContainText('exceeds');
        await expect(row(name).getByLabel('Simulated units',{exact:true})).toBeEnabled();
        await row(name).getByLabel('Simulated units',{exact:true}).fill('1');
      }
      await row(name).getByRole('button',{name:'Record simulated collection',exact:true}).click();
      await expect(row(name)).toContainText('Collected units: 1');
    }
    await expect(staff.locator('.summary-card .badge')).toContainText('Fulfilled');
    await expect(count(staff,'Simulated units collected')).toHaveText('2 / 2');
    await expect(staff.locator('.response-card')).toHaveCount(3);
    metrics.walkthrough_ms=Date.now()-walkthroughStart;
    await expect(staff.locator('.badge-collection_recorded')).toHaveCount(2);
    await expect(staff.locator('.badge-screening_failed')).toHaveCount(1);
    await shot(staff,'fulfilled-request');
    console.log('PASS: browser-only 0 -> A/B -> paused -> failed screening -> C -> separate simulated collections -> fulfilled; lost confirmation retry and denied write handled.');

    // Real read-only polling; bring the page to front and measure settings requests.
    let polls=0;
    const onRequest=r=>{if(r.url().includes('/rpc/get_demo_settings'))polls++;};
    staff.on('request',onRequest);await focus(staff);
    await expect.poll(()=>polls,{timeout:12500,intervals:[1000]}).toBeGreaterThanOrEqual(3);
    staff.off('request',onRequest);
    await staff.setViewportSize({width:390,height:844});await layout(staff);await shot(staff,'coordinator-mobile');
    await staff.setViewportSize({width:1440,height:1050});
    await staff.route('https://tile.openstreetmap.org/**',route=>route.abort('failed'));
    await staff.reload();await expect(staff.getByText('Map tiles unavailable.',{exact:false})).toBeVisible();
    await expect(staff.locator('.summary-card .badge')).toContainText('Fulfilled');
    await shot(staff,'map-tile-failure');
    await staff.unroute('https://tile.openstreetmap.org/**');
    console.log('PASS: five-second polling, narrow coordinator layout, touch targets and usable request details after tile failure.');

    // A real reset invalidates a donor tab with old generation; intercept only its reads.
    await login(donor,'a','donor');
    await donor.route('**/rest/v1/rpc/get_demo_settings',route=>route.abort('failed'));
    await focus(staff);const resetStart=Date.now();await reset();metrics.reset_ms ??= Date.now()-resetStart;
    await focus(donor);
    // The read failure must remove protected action data instead of leaving stale controls.
    await expect(donor.getByRole('heading',{name:'Workspace unavailable'})).toBeVisible();
    await donor.unroute('**/rest/v1/rpc/get_demo_settings');
    await donor.getByRole('button',{name:'Try again',exact:true}).click();
    await expect(donor.getByRole('heading',{name:'No alerts yet',exact:true})).toBeVisible();
    await expect(donor.getByLabel('Available to volunteer')).toBeChecked();
    await expect(donor.getByLabel('Opt in to simulated alerts')).toBeChecked();
    await logout(donor);
    await focus(staff);
    await staff.getByRole('button',{name:'Create request',exact:true}).click();
    await staff.waitForURL('**/?view=request&id=*');assert.notEqual(staff.url(),requestURL);
    await waitRadius(3);await expect(count(staff,'Active volunteers')).toHaveText('0 / 2');
    await advance();await waitRadius(5);await expect(staff.locator('.response-card')).toHaveCount(2);

    // Availability, decline and withdrawal use actual donor controls on the reset run.
    await login(donor,'a','donor');
    await donor.getByRole('button',{name:'Decline',exact:true}).click();
    await expect(donor.locator('.donor-alert .badge')).toContainText('Declined');
    await logout(donor);
    await login(donor,'b','donor');
    await donor.getByRole('button',{name:'Accept request',exact:true}).click();
    await donor.getByRole('button',{name:'Withdraw acceptance',exact:true}).click();
    await expect(donor.locator('.donor-alert .badge')).toContainText('Withdrawn');
    // R3: hold the post-write read, then supersede it with a focus refresh.
    const availabilityBodies=[];let holdInbox=false, releaseInbox;
    await donor.route('**/rest/v1/rpc/set_availability',async route=>{availabilityBodies.push(route.request().postDataJSON());await route.continue();});
    await donor.route('**/rest/v1/rpc/get_my_inbox',async route=>{
      if(holdInbox) await new Promise(resolve=>{const previous=releaseInbox;releaseInbox=()=>{previous?.();resolve();};});
      try{await route.continue();}catch{} // Superseded browser reads are intentionally aborted.
    });
    holdInbox=true;
    await donor.getByLabel('Opt in to simulated alerts').click();
    await expect.poll(()=>Boolean(releaseInbox)).toBe(true);
    await expect(donor.getByLabel('Available to volunteer')).toBeDisabled();
    await expect(donor.getByLabel('Opt in to simulated alerts')).toBeDisabled();
    const firstRelease=releaseInbox;
    await donor.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>releaseInbox!==firstRelease).toBe(true);
    await expect(donor.getByLabel('Available to volunteer')).toBeDisabled();
    holdInbox=false;releaseInbox();
    await expect(donor.getByLabel('Opt in to simulated alerts')).not.toBeChecked();
    await donor.getByLabel('Available to volunteer').click();
    await expect(donor.getByLabel('Available to volunteer')).not.toBeChecked();
    await expect(donor.getByLabel('Opt in to simulated alerts')).not.toBeChecked();
    assert.deepEqual(availabilityBodies.map(b=>[b.p_available,b.p_opted_in]),[[true,false],[false,false]]);
    await donor.unroute('**/rest/v1/rpc/get_my_inbox');
    await donor.unroute('**/rest/v1/rpc/set_availability');
    await donor.getByLabel('Opt in to simulated alerts').click();
    await expect(donor.getByLabel('Opt in to simulated alerts')).toBeChecked();
    console.log('PASS: R3 delayed/superseded reads keep controls locked and consecutive changes preserve opt-out.');
    await donor.getByLabel('Available to volunteer').click();
    await expect(donor.getByLabel('Available to volunteer')).toBeChecked();
    await donor.goto(TARGET_URL+'/?view=coordinator');
    await expect(donor.getByRole('heading',{name:'Access denied'})).toBeVisible();
    await donor.goto(TARGET_URL+'/?view=donor');
    await expect(donor.getByRole('heading',{name:'Your volunteer inbox'})).toBeVisible();

    // Capture one stale-generation real API call before reset, then submit it afterwards.
    let captured;
    await donor.route('**/rest/v1/rpc/set_availability',async route=>{
      captured={url:route.request().url(),headers:await route.request().allHeaders(),body:route.request().postDataJSON()};
      await route.abort('failed');
    });
    await donor.getByLabel('Available to volunteer').click();
    await expect(donor.getByRole('alert')).toContainText('could not be confirmed');
    await focus(staff);await reset();
    assert.ok(captured);
    const stale=await donor.request.post(captured.url,{headers:captured.headers,data:captured.body});
    assert.equal((await stale.json()).message,'stale_generation');
    await donor.unroute('**/rest/v1/rpc/set_availability');
    await focus(donor);await expect(donor.getByRole('heading',{name:'No alerts yet',exact:true})).toBeVisible();

    let afterLogout=0;
    const watch=r=>{if(r.url().includes('/rest/v1/'))afterLogout++;};
    await logout(donor);donor.on('request',watch);
    await donor.waitForTimeout(6500);
    assert.equal(afterLogout,0,'logout stops protected polling');
    await expect(donor.locator('.donor-alert')).toHaveCount(0);
    donor.off('request',watch);
    await donor.getByLabel('Email',{exact:true}).fill(input.users.unprovisioned.email);
    await donor.getByLabel('Password',{exact:true}).fill(input.users.unprovisioned.password);
    await donor.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(donor.getByRole('alert')).toContainText('not been provisioned');
    await Promise.all(pendingChecks);
    assert.deepEqual(privateLeaks,[],'no donor coordinates/restriction/raw donor IDs in browser API data');
    assert.deepEqual(errors,[],'no uncaught browser errors');
    console.log('PASS: reset reproduction, availability/decline/withdrawal, stale generation rejected, donor route denial, unprovisioned account, logout polling cleanup and sanitized network data.');
    metrics.walkthrough_and_reset_ms=metrics.walkthrough_ms+metrics.reset_ms;
    fs.writeFileSync(path.join(input.root,'test-results/browser-metrics.json'),JSON.stringify(metrics,null,2));
    console.log('BROWSER METRICS: '+JSON.stringify(metrics));
    assert.ok(metrics.walkthrough_and_reset_ms<300000,'walkthrough plus reset under five minutes');
    console.log('Screenshots: '+screenshots);
  } catch (error) {
    console.log('Browser diagnostic:',JSON.stringify({url:staff.url(),visibility:await staff.evaluate(()=>document.visibilityState),main:await staff.locator('main').innerText().catch(()=>''),errors}));
    await staff.screenshot({path:path.join(screenshots,'diagnostic-failure.png'),fullPage:true,mask:[staff.locator('input')]});
    throw error;
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
