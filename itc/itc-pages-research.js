/* GitHub Pages only. Keep the local research desk and its write paths separate. */
(() => {
  'use strict';
  const tabs = {plan:'研究方向', quality:'数据验收', models:'模型对比', results:'研究成果', impact:'效果跟踪'};
  const source = 'synthetic';
  const snapshots = new Set([
    '/business/p15/plan', '/business/p15/quality?source=synthetic', '/business/p15/quality/sample',
    '/business/p15/results?source=synthetic', '/business/p15/results/R01?source=synthetic',
    '/business/p14/models/sample?kind=pressure', '/business/p14/models/sample?kind=shift',
    '/business/p14/impact?source=synthetic'
  ]);
  const followup = /^\/business\/p14\/impact\/[a-f0-9-]+\/\d+\?source=synthetic$/;
  function readOnly(api) {
    return async (path, options={}) => {
      if ((options.method || 'GET') !== 'GET' || options.body != null ||
          (!snapshots.has(path) && !followup.test(path))) {
        throw new Error('只允许查看公开合成样例。');
      }
      return api(path);
    };
  }

  async function plan({root, api, esc}) {
    const {tracks, sdg} = await api('/business/p15/plan');
    root.innerHTML = `<section class="p14-panel">
      <h2>五个研究方向</h2>
      <dl class="itc-tracks" id="g15-profile">${tracks.map(t => `<div class="g15-track">
        <dt>${esc(t.id === 'C' ? '联合国 SDG 研究' : t.name)}</dt><dd>${esc(t.question)}</dd>
      </div>`).join('')}</dl>
    </section>
    <section class="p14-panel" id="g15-sdg">
      <h2>联合国可持续发展目标（SDG）</h2>
      <p>SDG 8 关注工作环境，SDG 9 关注工业设施与技术创新，SDG 12 关注资源与废弃物管理。项目指标只用于评估试点，不能替代联合国官方指标。</p>
      <div class="p14-scroll" tabindex="0" role="region" aria-label="SDG 子目标与项目证据">
        <table><thead><tr><th scope="col">子目标</th><th scope="col">研究主题</th>
        <th scope="col">拟跟踪的指标</th><th scope="col">证据边界</th></tr></thead>
        <tbody>${sdg.map(s => `<tr><td>${esc(s.target)}</td><td>${esc(s.name)}</td>
          <td>${esc(s.measure)}</td><td>${esc(s.limit)}</td></tr>`).join('')}</tbody></table>
      </div>
    </section>`;
  }

  async function quality(ctx) {
    const {root, active} = ctx;
    await window.FireOpsP15Quality.mount(ctx);
    if (!active()) return;
    const q = s => root.querySelector(s);
    q('#q15-demo').remove();
    q('#q15-pick').remove();
    q('a[href*="research=collection"]').parentElement.remove();
    q('.p14-panel > p').textContent = '低压样例按窗口核对数据可用性，两班回执按班次检查评审资料。两组样例的分母不同。';
    const saved = q('#q15-saved');
    const shift = q('#q15-refresh');
    const pressure = q('#q15-pressure');
    // Switch the existing receipt view locally. Never create or review a receipt.
    q('#q15-records').remove();
    q('#q15-count').remove();
    shift.textContent = '查看两班回执';
    shift.disabled = !saved;
    const hideReview = () => {
      q('[data-q15]')?.parentElement.remove();
      q('#q15-confirm')?.remove();
    };
    hideReview();
    shift.onclick = () => {
      if (!saved || root.hasAttribute('aria-busy')) return;
      saved.selectedIndex = 0;
      saved.dispatchEvent(new Event('change'));
      hideReview();
    };
    await pressure.onclick();
  }

  async function models(ctx) {
    const {root, params} = ctx;
    window.FireOpsP14Models.mount(ctx);
    const kind = root.querySelector('#m14-kind');
    const sample = root.querySelector('#m14-example');
    root.querySelector('.p14-panel > p').textContent =
      '在同一批样本上比较基线和候选版本。可切换研究方向，查看各版差异和未纳入的记录。';
    root.querySelector('#m14-files').remove();
    kind.value = params.kind === 'shift' ? 'shift' : 'pressure';
    kind.onchange = () => sample.click();
    await sample.onclick();
  }

  async function results(ctx) {
    const {root, active} = ctx;
    await window.FireOpsP15Results.mount(ctx);
    if (!active()) return;
    const q = s => root.querySelector(s);
    const label = q('#r15-task').selectedOptions[0]?.textContent;
    q('#r15-choice').remove();
    q('#r15-controls')?.remove();
    // The export handler still toggles this button when checking the revision.
    q('#r15-refresh').hidden = true;
    q('#r15-refresh').onclick = null;
    q('.p14-panel > p').textContent = '研究者可以提出反例或替代方法。复核通过后仅更新研究版本，平台模型保持不变。';
    q('#r15-task-note').textContent = q('#r15-summary') ? label : '';
  }

  async function impact(ctx) {
    const {root, active} = ctx;
    await window.FireOpsP14Impact.mount(ctx);
    if (!active()) return;
    const q = s => root.querySelector(s);
    q('#follow-demo').remove();
    q('#follow-refresh').remove();
    q('.p14-row > a').remove();
    const select = q('#follow-plan');
    const change = select.onchange;
    const trim = () => {
      q('#follow-form')?.closest('section').remove();
      q('#follow-details .p14-row > a')?.remove();
      root.querySelectorAll('#follow-details td a').forEach(a => a.replaceWith(a.textContent));
    };
    trim();
    select.onchange = async () => {
      await change();
      if (active()) trim();
    };
  }

  const views = {plan, quality, models, results, impact};
  async function mount(ctx) {
    const {root, api, esc, active, params={}} = ctx;
    const tab = Object.hasOwn(tabs, params.research) ? params.research : 'plan';
    root.innerHTML = `<div class="p14 itc-public-research">
      <header class="p14-header"><div><a href="#/shifts">返回班次计划</a><h1>研究验证</h1></div>
        <span class="p14-badge">P15 · 合成样例 · 只读</span></header>
      <nav class="p14-tabs" aria-label="研究验证">${Object.entries(tabs).map(([key,label]) =>
        `<a href="#/shifts?research=${key}&amp;source=synthetic" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`
      ).join('')}</nav>
      <p class="p14-muted">以下仅演示验证流程，现场数据和实际效果尚未验证。</p>
      <div id="p14-${tab}" class="p14-body">正在读取样例…</div></div>`;
    const body = root.querySelector('.p14-body');
    const current = () => active() && root.contains(body);
    // Prepare the original renderers off-screen so no edit controls appear while loading.
    const host = document.createElement('div');
    host.className = 'p14-body';
    try {
      await views[tab]({root:host, api:readOnly(api), esc, active:current, source,
        params:{task:'R01', kind:params.kind, id:params.id, case:params.case}});
      if (current()) body.replaceChildren(host);
    } catch {
      if (!current()) return;
      body.innerHTML = '<p role="alert">暂时无法读取合成样例。</p><button type="button">重试</button>';
      body.querySelector('button').onclick = () => mount(ctx);
    }
  }
  window.FireOpsPublicResearch = window.FireOpsP14 = Object.freeze({mount});
})();
