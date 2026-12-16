const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  await page.addInitScript(() => { window.FIREGUARD_API_BASE = ''; });
  page.on('pageerror', error => errors.push(error.message));
  const action = name => page.locator(`[data-action="${name}"]`).first();
  const role = id => page.locator('#demo-actor').selectOption(id);
  const route = async hash => { await page.evaluate(value => { location.hash = value; }, hash); await page.waitForTimeout(150); };
  try {
    const legacy = new URL(process.env.FIREOPS_APP_ROOT || 'http://127.0.0.1:4177/');
    legacy.searchParams.set('legacy', '1');
    legacy.hash = '/home';
    await page.goto(legacy.href);
    await page.waitForLoadState('networkidle');
    await role('control_room_operator');
    await route('#/copilot');
    await page.locator('[data-copilot-action="judge-run"]').click();
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => incidentBackend.signals.length), 1, 'Copilot must bind a shared signal, not an isolated OFFLINE case');
    const signalId = await page.evaluate(() => copilotState.eventId);
    assert.ok(signalId);
    await action('assign-patrol-verification').click();
    await role('fire_patrol');
    await action('report-onsite-confirmed').waitFor();
    assert.equal(await action('report-onsite-confirmed').isEnabled(), true, 'patrol must be able to continue after duty dispatch');
    assert.equal(await page.evaluate(() => selectedSignalEventId), signalId);
    assert.equal(await action('confirm-device-signal').isEnabled(), false, 'patrol must not acquire duty permissions');
    await page.screenshot({ path: '/tmp/fireops-manual-patrol.png' });
    await action('report-onsite-confirmed').click();
    await role('control_room_operator');
    await route('#/copilot');
    await page.locator('[data-copilot-verify="confirmed"]').click();
    await page.locator('[data-copilot-action="dispatch"]').click();
    const incidentId = await page.evaluate(() => copilotState.run.incident_id);
    const dispatched = await page.evaluate(() => incidentBackend.incidents[0]);
    assert.equal(dispatched.id, incidentId);
    assert.equal(dispatched.source_event_id, signalId);
    assert.equal(dispatched.dispatch.status, 'issued', 'manual dispatch must not simulate crew actions');
    await route(`#/incidents?incident_id=${incidentId}`);
    assert.equal(await action('notify-incident-ert').count(), 1, 'dispatching brigade first must not hide ERT notification');
    await action('notify-incident-ert').click();
    await role('workshop_ert');
    assert.equal(await action('ack-incident-ert').isEnabled(), true);
    await action('ack-incident-ert').click();
    await page.screenshot({ path: '/tmp/fireops-manual-ert.png' });
    await role('full_time_fire_brigade');
    await action('station-next-action').waitFor();
    assert.equal(await action('station-next-action').isEnabled(), true, 'brigade must reach its assigned task when switching roles');
    assert.equal(await page.evaluate(() => selectedIncidentId), incidentId, 'string incident IDs must survive route context');
    assert.match(await page.locator('.station-task-list').innerText(), /已下达/, 'newly issued task must have a readable status');
    await page.locator('.station-radio-link').click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('#radio-command-console').count(), 1, 'brigade must retain read-only access to its incident command console');
    assert.equal(await action('start-radio-command').isEnabled(), false, 'brigade must not acquire duty command permissions');
    await page.locator('.app-header [data-top-nav="emergency"]').click();
    await action('station-next-action').waitFor();
    await page.locator('#terminal-crew-select').selectOption('crew-wx-02');
    assert.equal(await page.locator('[data-inbox-select]').count(), 0, 'another brigade must not see the west brigade task');
    await page.locator('#terminal-crew-select').selectOption('crew-wx-01');
    await page.screenshot({ path: '/tmp/fireops-manual-brigade.png' });
    for (const expected of ['issued', 'acknowledged', 'enroute']) {
      assert.equal(await page.evaluate(() => incidentBackend.incidents[0].dispatch.status), expected);
      await action('station-next-action').click();
    }
    await page.locator('#report-situation').fill('明火已扑灭，人员全部撤离，现场继续监护。');
    await page.locator('#report-people').selectOption('no_risk');
    await action('submit-first-report').click();
    await role('control_room_operator');
    await action('start-radio-command').click();
    await action('confirm-radio-facilities').click();
    await action('finish-radio-command').click();
    await action('close-incident').click();
    const result = await page.evaluate(() => ({
      activeTour: judgeTour.active, incidents: incidentBackend.incidents.length,
      incident: incidentBackend.incidents[0], runIncident: copilotState.run.incident_id,
    }));
    assert.equal(result.activeTour, false, 'test must use the ordinary product, not the judge tour');
    assert.equal(result.incidents, 1);
    assert.equal(result.incident.status, 'closed');
    assert.equal(result.runIncident, incidentId);
    await role('full_time_fire_brigade');
    assert.match(await page.locator('.station-task-list').innerText(), /已归档/, 'completed task must have a readable status');
    for (const event of ['incident_created', 'dispatch_issued', 'ert_notified', 'ert_acknowledged', 'acknowledged', 'enroute', 'arrived', 'first_report', 'incident_closed']) {
      assert.equal(result.incident.timeline.filter(item => item.event_type === event).length, 1, `${event} must have exactly one real action record`);
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ signalId, incidentId, status: result.incident.status, events: result.incident.timeline.map(item => item.event_type) }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
