// Reuse the platform's synthetic datasets without navigating away from unsaved work.
window.FireOpsITCJudge = (() => {
  'use strict';
  const shiftRoute = '#/shifts?scope=ent-005&at=08%3A00&mode=C&area=ent-005';
  const board = tab => '#/shifts?research=' + tab + '&source=synthetic';
  const stages = ['感知', '评价', '决策', '执行', '验证'];
  const steps = [
    [0, '动态地图', '主动风险防控', '这班先查哪个车间？',
      '把动火作业、未关隐患与试泵异常放到同一张供水图上。选中车间，可核对 08:00 前已知的记录。', shiftRoute, mapView],
    [1, '预测性维护', '消防功能保障', '压力可能偏低，能直接报故障吗？',
      '回放 P-01 的预测，先看人工核实前能得到哪些信息。这里另用一组压力样本，与班次案例分开。', '#/shifts?p0=1&scope=ent-005', pressureView],
    [1, '多跳证据', '消防专业技术辅助', '临修退回的零件去了哪里？',
      '登记册只有工单号。用工单号找收件号，再查归档，逐段核实引用。', '#/shifts?retrieval=1&method=hybrid&item=mh-051', evidenceView],
    [2, '排程对照', '数据分析与管理决策', '剩下的 40 分钟，能把重点区域查全吗？',
      '同一个车间的规定检查要全部排入才计为查全。固定工时，分别比较评分方法和选择任务的方法。', '#/shifts?lab=1&tab=decision', decisionView],
    [3, '人工交接', '智能应急响应', '谁确认，谁执行，谁核验？',
      '切换到独立的电池车间演练。按时间线查看人工确认、调派、班组首报和归档，平台只回放记录。', '#/incidents', responseView],
    [4, '数据验收', '研究验证', '哪些压力窗口可以参加复算？',
      '预先固定预测时点，再检查后续观测。缺测和晚到的记录要单列，不能算作正常。', board('quality'), qualityView],
    [4, '同卷复算', '预测性维护', '误报少了，漏报会增加吗？',
      '把基线和候选方法放在相同的窗口复算。两类错误分开列，复算结果不会自动替换现行模型。', board('models'), compareView],
    [4, '研究成果', '研究协作', '队员怎样提交和复核新方法？',
      '表格、研究说明、反例和匿名答卷都可以提交。复核通过后保留研究版本，产品发布另行审核。', board('results'), resultsView],
    [4, 'SDG 证据', '现场验证计划', '哪些结论还需要现场证据？',
      '对照联合国 SDG 8、9、12，逐项说明工程指标的范围。现场数据尚未到位，不能宣称安全改善或资源节约。', board('plan'), sdgView],
  ];

  const esc = value => escapeHtml(value);
  const row = (key, value) => `<div class="ij-row"><b>${esc(key)}</b><span>${esc(value)}</span></div>`;
  const paper = (title, body) => `<section class="ij-paper"><h2>${esc(title)}</h2>${body}</section>`;
  const split = (left, right) => `<div class="ij-split">${left}${right}</div>`;
  async function get(endpoint) {
    const path = '/api/business/' + endpoint;
    if (window.FireOpsPublicDemo) return window.FireOpsPublicDemo.read(path);
    const response = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('sample unavailable');
    return response.json();
  }

  async function mapView(root) {
    const {snapshot} = await get('shifts/snapshot?scope=ent-005&at=08%3A00&mode=C');
    function paint(id) {
      const area = snapshot.areas.find(a => a.id === id);
      const records = snapshot.records.filter(r => area.refs.includes(r.id));
      root.innerHTML = split(FireOpsShiftMap.render(snapshot, id), paper(area.name + ' · 关联记录',
        records.map(r => row(r.time + '  ' + r.id, r.detail)).join('') + `<p>${esc(area.reason)}</p>`));
      root.querySelectorAll('[data-shift-area]').forEach(button => {
        button.onclick = () => {
          paint(button.dataset.shiftArea);
          root.querySelector('[data-shift-area][aria-pressed=true]').focus({preventScroll:true});
        };
      });
    }
    paint('ent-005');
  }

  const table = (columns, rows) => `<div class="ij-scroll" tabindex="0"><table>
    <thead><tr>${columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const note = text => `<p>${esc(text)}</p>`;
  const metric = (title, value) => `<div class="ij-metric"><span>${esc(title)}</span><strong>${esc(value)}</strong></div>`;
  const requireDemo = condition => { if (!condition) throw new Error('invalid synthetic example'); };

  async function pressureView(root) {
    const {signal:s} = await get('p0?scope=ent-005');
    requireDemo(s.synthetic && s.asset === 'P-01' && Number.isFinite(s.median) && Number.isFinite(s.threshold));
    root.innerHTML = split(
      paper(s.asset + ' · ' + s.model + ' 预测回放',
        `<div class="ij-metrics">${metric('预测中位数最低值', s.median.toFixed(3)+' MPa')}
          ${metric('本次实验阈值', s.threshold+' MPa')}</div>` +
        row('预测时点',s.cutoff.slice(0,16).replace('T',' ')) + row('预测范围','随后 '+s.horizon+' 分钟') +
        note(s.alert ? '中位数低于实验阈值，系统提示现场核实。' : '本次回放未触发实验阈值。')),
      paper('从信号到复测', row('预警','只提示核实，保留原区域评分。') +
        row('现场确认','确认异常后，按供水范围复算风险，核对检修与检查工时。') +
        row('维修完成','等待复测。未通过时保留异常影响，并记录返工。') +
        row('复测通过','解除本次异常的影响，留存证据。') +
        note('合成信号用于智能监测与预警。它无法证明故障或估计剩余寿命。')));
  }

  async function evidenceView(root) {
    const data = await get('retrieval-lab');
    requireDemo(data.synthetic);
    const test = data.cases.find(c=>c.id==='mh-051');
    const result = test.results.hybrid;
    const matches = test.gold.map(ref=>result.evidence.find(e=>e.ref===ref));
    requireDemo(result.complete && matches.length === 3 && matches.every(Boolean));
    const stats = data.summary.hybrid;
    root.innerHTML = split(paper(test.question,matches.map((m,i)=>row(
      (i+1)+'　'+(m.bridge?.term || '登记册'),m.text)).join('') +
      note('引用原文　'+matches.map(e=>e.ref).join('  /  '))),
      paper('混合检索 · 全部合成题',
        row('找齐证据',stats.complete.passed+' / '+stats.complete.total+' 道可答题') +
        row('找齐且无误联',stats.clean_complete.passed+' / '+stats.clean_complete.total+' 道可答题') +
        row('误联',stats.mislinked.passed+' / '+stats.mislinked.total+' 道题') +
        note('可能找齐必要证据，同时带入无关材料。统计只衡量检索结果，答复还要核对原文。')));
  }

  async function decisionView(root) {
    const data = await get('model-lab');
    requireDemo(data.source === 'sample' && data.sources.every(source=>source==='synthetic'));
    const d = data.decision;
    const example = d.cases.find(c=>c.id==='permit');
    const plan = example.plans.M1.optimal;
    const required = ['W-16','H-09'];
    requireDemo(required.every(id => plan.task_ids.includes(id)));
    root.innerHTML = split(
      paper('同一批模拟场景 · 查全重点车间',
        table(['评分','排程','查全 / 可评','漏项场景'],d.metrics.map(m=>[
          m.model,m.solver==='optimal'?'枚举':'贪心',m.hits+' / '+m.total,m.misses])) +
        note('共 '+d.case_count+' 个场景，其中 '+d.abstained+' 个因供水范围不可靠暂停排序。同一事件有多个时点，不能据此估计现场准确率。')),
      paper(example.at+' · '+example.reference_name,
        row('交接核对','20 分钟') + row('建议检查',plan.task_ids.join('、')) +
        row('工时合计',plan.used_minutes+' 人分钟，含交接') +
        note('M0 比较四项基础因素，M1 加入相互影响。取消一项，试看涂装车间是否仍能查全。') +
        '<div class="ij-trial">' + required.map(id =>
          `<label><input type="checkbox" checked value="${id}">${id}</label>`).join('') +
        '<output aria-live="polite"></output></div>'));
    const trial = root.querySelector('.ij-trial');
    function updateCoverage() {
      const missing = [...trial.querySelectorAll('input:not(:checked)')].map(el=>el.value);
      trial.querySelector('output').textContent = missing.length ? '未查全，缺 '+missing.join('、') : '两项均已排入';
    }
    trial.onchange = updateCoverage;
    updateCoverage();
  }

  function responseView(root) {
    const {incident} = buildJudgeSample(5);
    const stamp = time => time.slice(11,16);
    root.innerHTML = split(paper(incident.enterprise_name + ' · 合成处置时间线',
      incident.timeline.map(e=>row(stamp(e.occurred_at),incidentEventLabel(e.event_type)+' · '+e.note)).join('')),
      paper('人工确认贯穿处置过程', row('值班员','核实信号，确认火情并决定是否派单。') +
        row('处置班组','签收任务，反馈到场状态和人员情况。') +
        row('值班员','核验现场反馈，完成归档。') +
        note('本页读取固定演练记录，不发工单、不控制设备。原页显示该演示环境当前的事件队列。')));
  }

  async function qualityView(root) {
    const data = await get('p15/quality/sample');
    requireDemo(data.source==='synthetic');
    root.innerHTML = split(paper('低压随访 · P15 验收样例',
      `<div class="ij-metrics">${metric('可用 / 总窗口', data.usable+' / '+data.total)}
        ${metric('数据可用率',data.score==null?'待核':data.score+'%')}</div>` +
      data.checks.map(note).join('') + note('可用率只反映数据完整性和可评条件。模型准确率、现场成效均待验证。')),
      paper('排除或待核 · '+(data.total-data.usable)+' 窗',
        Object.entries(data.exclusions).map(([reason,count])=>row(count+' 窗',reason)).join('') +
        note('本次只查看样例，未签发现场验收回执。')));
  }

  async function compareView(root) {
    const data = await get('p14/models/sample?kind=pressure');
    requireDemo(data.source==='synthetic' && data.kind==='pressure' && !data.auto_upgrade);
    const baseline = data.methods.find(m=>m.baseline).common;
    const median = data.methods.find(m=>m.version==='median-v1').common;
    const summary = `中位数趋势版与基线相比，误报从 ${baseline.fp} 次变为 ${median.fp} 次，漏报从 ${baseline.fn} 次变为 ${median.fn} 次。`;
    root.innerHTML = paper('低压预测 · 共同可评 '+data.common+' / '+data.total+' 窗',
      table(['方法版本','误报 / 阴性','漏报 / 阳性','持续低压漏报','拒判（各自统计）'],
        data.methods.map(m=>[m.version+(m.baseline?'（基线）':''), m.common.fp+' / '+m.common.negative,
          m.common.fn+' / '+m.common.positive,m.common.sustained_fn,m.abstained])) +
      note(summary+' 样本来自合成回放。要判断是否采用，还需独立的现场留出数据。'));
  }

  async function resultsView(root) {
    const data = await get('p15/results?source=synthetic');
    requireDemo(data.source==='synthetic');
    const tasks = data.tasks;
    root.innerHTML = split(paper('P15 · 合成区研究成果',
      tasks.length ? table(['任务代号','记录版本','待复核','已采用'],tasks.map(t=>[t.code,t.revision,t.pending??'—',t.active??'—'])) :
        row('待认领','当前合成区没有已认领任务。先在研究任务中确定经办人和复核人。') +
        row('研究说明','写清原方案、新方法、发现和局限。只附脱敏证据代号。') +
        row('匿名答卷','低压预测逐窗提交，资源排程逐班提交。复核人持底稿独立复算。')),
      paper('哪些成果可以引用？',row('提交','深化原方案、提出反例或更换方法。原件留在授权目录。') +
        row('复核','复核人与经办人分开。对比同卷结果，记录拒判、缺失及退回原因。') +
        row('现场批次','核对有效验收回执和用途。依据失效，暂停引用并复查已编入报告的内容。') +
        row('采用与回退','按版本采用、撤回或切回旧版。研究复核独立于软件发布。')));
  }

  async function sdgView(root) {
    const plan = await get('p15/plan');
    requireDemo(plan.sdg?.length===8);
    root.innerHTML = paper('联合国 SDG · 八项子目标与项目证据',
      table(['子目标','研究方向','拟查工程指标','结论边界'],plan.sdg.map(t=>[t.target,t.name,t.measure,t.limit])) +
      note('用同一案例的计划、执行、复查和复测记录交叉核验。以上项目指标仅用于工程研究，与联合国全球指标分别列示。'));
  }

  function open() {
    if (document.getElementById('itc-judge')) return;
    const panel = document.createElement('dialog');
    panel.id = 'itc-judge';
    panel.setAttribute('aria-labelledby', 'ij-title');
    panel.innerHTML = `<header class="ij-head"><img src="assets/fireops-logo.png" alt="" width="32" height="32">
      <strong>FireOps AI</strong><span>ITC 2027 · 评委模式</span><div class="ij-space"></div>
      <button type="button" id="ij-play" aria-pressed="false">自动播放</button>
      <button type="button" id="ij-classic">经典演示</button><button type="button" id="ij-close">退出</button></header>
      <div class="ij-body"><div class="ij-frame"><nav class="ij-progress" aria-label="管理阶段">
        ${stages.map((stage,i)=>`<button type="button" data-stage="${i}">${stage}</button>`).join('')}</nav>
        <div aria-live="polite"><div class="ij-context"></div><h1 id="ij-title"></h1><p class="ij-explain"></p></div>
        <div id="ij-content"></div></div></div>
      <footer class="ij-controls"><span class="ij-counter"></span>
        <select aria-label="选择演示步骤">${steps.map((s,i)=>`<option value="${i}">${i+1}　${s[1]}</option>`).join('')}</select>
        <a id="ij-link" target="_blank" rel="noopener">原页 ↗</a><div class="ij-space"></div>
        <span class="ij-status">合成演练 · 尚无现场验证结果</span>
        <button type="button" id="ij-prev">上一步</button>
        <button type="button" id="ij-next" class="ij-primary">下一步</button></footer>`;
    document.body.append(panel);
    const q = selector => panel.querySelector(selector);
    let index = 0;
    let playing = false;
    let timer;
    function autoplay(on) {
      clearTimeout(timer);
      playing = on && panel.open && !document.hidden && panel.dataset.state === 'ready' && index < steps.length-1;
      q('#ij-play').setAttribute('aria-pressed',String(playing));
      q('#ij-play').textContent = playing ? '暂停播放' : '自动播放';
      if (playing) timer = setTimeout(() => show(index+1, true), 12000);
    }
    function pause() { autoplay(false); }
    async function show(i, automatic = false) {
      if (i < 0 || i >= steps.length) return;
      if (!automatic) pause();
      index = i;
      q('#ij-play').disabled = true;
      const [stage, label, scope, title, copy, link, render] = steps[i];
      panel.dataset.step = String(i);
      q('select').value = String(i);
      q('.ij-counter').textContent = `${i+1} / ${steps.length}`;
      q('.ij-context').textContent = scope + '　/　' + label + '　·　合成演练';
      q('h1').textContent = title;
      q('.ij-explain').textContent = copy;
      q('#ij-prev').disabled = i === 0;
      q('#ij-next').textContent = i === steps.length - 1 ? '从头看' : '下一步';
      q('#ij-link').href = location.pathname + link;
      panel.querySelectorAll('[data-stage]').forEach((button,n) => {
        if (n === stage) button.setAttribute('aria-current','step');
        else button.removeAttribute('aria-current');
      });
      const root = document.createElement('div');
      q('#ij-content').replaceChildren(root);
      q('.ij-body').scrollTop = 0;
      panel.dataset.state = 'loading';
      root.textContent = '正在读取合成案例…';
      try {
        await render(root);
        if (!root.isConnected) return;
        panel.dataset.state = 'ready';
        q('#ij-play').disabled = index === steps.length-1;
        autoplay(playing);
      } catch {
        if (!root.isConnected) return;
        pause();
        panel.dataset.state = 'error';
        root.innerHTML = '<p class="ij-error" role="alert">演示资料暂不可用，请重试或切换步骤。</p><button type="button">重试</button>';
        root.querySelector('button').onclick = () => show(i);
      }
    }
    q('select').onchange = event => show(Number(event.target.value));
    q('select').onpointerdown = pause;
    q('#ij-content').addEventListener('click', pause, true);
    q('#ij-play').onclick = () => autoplay(!playing);
    q('#ij-link').onclick = pause;
    document.addEventListener('visibilitychange', pause);
    panel.querySelectorAll('[data-stage]').forEach((button,n) => {
      button.onclick = () => show(steps.findIndex(step => step[0] === n));
    });
    q('#ij-prev').onclick = () => show(index-1);
    q('#ij-next').onclick = () => show((index+1)%steps.length);
    q('#ij-close').onclick = () => panel.close();
    q('#ij-classic').onclick = () => panel.close('classic');
    panel.onkeydown = event => {
      if (event.target.matches('select, input, .ij-scroll')) return;
      if (event.key === 'ArrowLeft') show(index-1);
      if (event.key === 'ArrowRight') show(index+1);
    };
    panel.onclose = () => {
      pause();
      document.removeEventListener('visibilitychange', pause);
      panel.remove();
      const url = new URL(location.href);
      if (url.searchParams.get('judge') === 'itc') {
        url.searchParams.delete('judge');
        history.replaceState(history.state,'',url);
      }
      if (panel.returnValue === 'classic') startJudgeTour();
    };
    panel.showModal();
    show(0);
  }
  return {open};
})();
