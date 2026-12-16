const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [], downloads = [], steps = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.addInitScript(() => { window.FIREGUARD_API_BASE = ''; });
  try {
    const legacy = new URL(process.env.FIREOPS_APP_ROOT || 'http://127.0.0.1:4177/');
    legacy.searchParams.set('legacy', '1');
    legacy.hash = '/home';
    await page.goto(legacy.href);
    await page.waitForLoadState('networkidle');
    const guards = await page.evaluate(() => {
      setActiveRole('control_room_operator');
      initializeLocalIncidentDemo();
      const id = selectedSignalEventId;
      const reject = fn => { try { fn(); return false; } catch { return true; } };
      const beforeFeedback = reject(() => applyLocalIncidentAction(`/signals/${id}/verification`, { result: 'confirmed' }));
      applyLocalIncidentAction(`/signals/${id}/patrol-assignment`, {});
      const wrongRole = reject(() => applyLocalIncidentAction(`/signals/${id}/onsite-feedback`, { result: 'confirmed' }));
      setActiveRole('fire_patrol');
      applyLocalIncidentAction(`/signals/${id}/onsite-feedback`, { result: 'confirmed' });
      setActiveRole('control_room_operator');
      const { incident } = applyLocalIncidentAction(`/signals/${id}/verification`, { result: 'confirmed' });
      applyLocalIncidentAction(`/signals/${id}/verification`, { result: 'confirmed' });
      const beforeReport = reject(() => applyLocalIncidentAction(`/incidents/${incident.id}/close`, {}));
      applyLocalIncidentAction(`/incidents/${incident.id}/dispatch`, { station_id: 'crew-wx-01' });
      setActiveRole('full_time_fire_brigade');
      const skipArrival = reject(() => applyLocalIncidentAction(`/dispatches/${incident.dispatch.id}/transition`, { action: 'arrive' }));
      const prematureReport = reject(() => applyLocalIncidentAction(`/dispatches/${incident.dispatch.id}/report`, { situation: '测试', people_status: 'no_risk' }));
      return { beforeFeedback, wrongRole, beforeReport, skipArrival, prematureReport, created: incident.timeline.filter(x => x.event_type === 'incident_created').length };
    });
    assert.deepEqual(guards, { beforeFeedback: true, wrongRole: true, beforeReport: true, skipArrival: true, prematureReport: true, created: 1 });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { monitoringState.events.forEach(event => { event.status = 'closed'; }); monitoringState.tab = 'history'; });
    const original = await page.evaluate(() => JSON.stringify({ incidentBackend, dynamicIssues, role: activeRoleId, hash: location.hash }));
    const tour = page.locator('#judge-tour');
    await page.getByRole('button', { name: '评委模式', exact: true }).click();
    await tour.getByRole('button', { name: '暂停', exact: true }).click();
    assert.equal(await tour.getByRole('button', { name: '下一步', exact: true }).isEnabled(), false, 'unfinished step must not allow skipping business actions');
    const initialIndex = await tour.getAttribute('data-step-index');
    await page.waitForTimeout(1600);
    assert.equal(await tour.getAttribute('data-step-index'), initialIndex, 'pause must stop progression');
    await tour.getByRole('button', { name: '继续', exact: true }).click();
    const started = Date.now();
    let pausedForm = false, pausedResult = false;
    const captures = new Set();
    while (!(await page.locator('#judge-tour-summary').isVisible())) {
      const state = await page.evaluate(() => ({
        index: judgeTour.index, phase: document.querySelector('#judge-tour').dataset.actionPhase,
        note: judgeTour.actionPhase, dispatch: incidentBackend.incidents[0]?.dispatch?.status,
        closed: incidentBackend.incidents[0]?.status, dialog: document.querySelector('#inspect-capture-dialog').open,
        form: document.querySelector('#inspect-voice-text')?.value || '',
      }));
      assert.notEqual(state.phase, 'blocked', `tour blocked: ${JSON.stringify(state)}`);
      if (!steps.some(s => s.index === state.index)) {
        steps.push({ ...state, at: Math.round((Date.now() - started) / 100) / 10 });
        if (state.index === 4) assert.notEqual(state.dispatch, 'arrived', 'dispatch must not manufacture arrival');
        if (state.index === 5) assert.equal(state.dispatch, 'issued', 'crew must sign in and travel through actual buttons');
      }
      if ([1, 6, 10].includes(state.index) && state.phase === 'complete' && !captures.has(state.index)) {
        captures.add(state.index);
        await page.screenshot({ path: `/tmp/fireops-tour-step-${state.index}.png` });
      }
      if (state.index === 8 && state.phase === 'complete' && !pausedResult) {
        await tour.getByRole('button', { name: '暂停', exact: true }).click();
        await page.waitForTimeout(2100);
        assert.equal(await tour.getAttribute('data-step-index'), '8', 'result hold must also pause');
        pausedResult = true;
        await tour.getByRole('button', { name: '继续', exact: true }).click();
      }
      if (state.dialog && state.form.length > 3 && !pausedForm) {
        await tour.getByRole('button', { name: '暂停', exact: true }).click();
        const text = await page.locator('#inspect-voice-text').inputValue();
        await page.waitForTimeout(1600);
        assert.equal(await page.locator('#inspect-capture-dialog').isVisible(), true, 'pause must not close a working form');
        assert.equal(await page.locator('#inspect-voice-text').inputValue(), text, 'pause must retain typed text');
        await page.screenshot({ path: '/tmp/fireops-tour-form-paused.png' });
        pausedForm = true;
        await tour.getByRole('button', { name: '继续', exact: true }).click();
      }
      assert.ok(Date.now() - started < 180000, 'continuous tour must finish without long dead time');
      await page.waitForTimeout(80);
    }
    const result = await page.evaluate(() => ({
      timeline: incidentBackend.incidents[0]?.timeline.map(x => x.event_type),
      status: incidentBackend.incidents[0]?.status,
      findings: dynamicIssues.map(x => x.status),
      completed: judgeTour.completedSteps,
      workorders: incidentBackend.inbox.filter(x => x.workorder_id).map(x => ({ kind: x.kind, status: x.status, evidence: Boolean(x.completion_evidence?.url), acceptance: x.acceptance_log?.length || 0 })),
      dialogs: document.querySelectorAll('dialog[open]').length,
    }));
    for (const event of ['incident_created', 'dispatch_issued', 'acknowledged', 'enroute', 'arrived', 'first_report', 'incident_closed']) {
      assert.equal(result.timeline.filter(x => x === event).length, 1, `${event} must occur once, not be seeded or repeated`);
    }
    assert.equal(result.status, 'closed');
    assert.equal(result.dialogs, 1, 'only the summary should remain open');
    assert.ok(result.workorders.some(x => x.kind === 'maintenance' && x.status === 'done' && x.acceptance === 1));
    assert.ok(result.workorders.some(x => x.kind === 'rectification' && x.status === 'done' && x.evidence));
    assert.equal(result.findings[0], '已闭环');
    assert.equal(pausedResult, true);
    assert.equal(pausedForm, true);
    assert.equal(result.completed.length, 15, 'all three chains must execute, not just the fire chapter');
    assert.ok(downloads.length >= 2, 'battle review and weekly report downloads must be demonstrated');
    assert.deepEqual(errors, []);
    assert.ok((Date.now() - started) / 1000 - 3.7 < 100, 'all 15 steps must complete in under 100 seconds, excluding deliberate test pauses');
    console.log(JSON.stringify({ seconds: (Date.now() - started) / 1000 - 3.7, steps, result, downloads }, null, 2));
    await page.screenshot({ path: '/tmp/fireops-continuous-tour-result.png' });
    await page.getByRole('button', { name: '退出评委模式', exact: true }).click();
    assert.equal(await tour.isVisible(), false);
    assert.equal(await page.evaluate(() => JSON.stringify({ incidentBackend, dynamicIssues, role: activeRoleId, hash: location.hash })), original, 'exit must restore the original workspace');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
