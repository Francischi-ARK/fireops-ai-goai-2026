(() => {
  'use strict';
  const base = '/business/p0';
  const scopes = {'ent-005':'涂装车间', 'ent-002':'总装车间', unknown:'供水范围待核实'};
  const actions = {confirm:'确认异常', dismiss:'排除异常', repair:'登记维修完成', pass:'复测通过', fail:'复测未通过', reset:'重新演练', configure:'调整资源'};
  const states = {
    pending:['待现场核实','预测只提示核实。根据模拟现场检查结果登记，确认异常后再调整受影响车间的风险。','confirm','dismiss'],
    confirmed:['异常已确认','请记录维修结果。维修完成后仍需复测。','repair'],
    repaired:['维修完成，待复测','复测通过前，保留供水异常对风险的影响。','pass','fail'],
    failed:['复测未通过','供水异常仍在影响风险。再次维修后，请重新复测。','repair'],
    passed:['复测通过','已解除本次供水异常的影响，其他风险仍按原条件评估。'],
    dismissed:['已排除异常','本次预测信号已核实，不追加供水异常风险。']
  };
  const levels = {high:'高', medium:'中', low:'低', unknown:'待核实'};
  function mount({root,api,esc,active,params}) {
    let result, busy = false;
    const $ = selector => root.querySelector(selector);
    const param=params.scope, ctx=FireOpsShifts.context(params);
    const back=esc(FireOpsShifts.back(params));
    const start = Object.hasOwn(scopes,param) ? param : 'ent-005';
    function plan(d) {
      const rows = ids => ids.map(id=>d.tasks.find(t=>t.id===id)).filter(Boolean).map(t=>
        `<li class="sh-between"><span>${esc(t.name)}${t.required?' <b>必做</b>':''}</span><small>${esc(t.minutes)} 分钟${t.cost?' · ¥'+esc(t.cost):''}</small></li>`).join('');
      const group = (title,ids) => `<h3>${title}</h3><ul>${rows(ids)||'<li class="sh-muted">无</li>'}</ul>`;
      const gaps=d.high_risk_gaps;
      const canTransfer=result.status==='confirmed' && d.feasible && gaps?.length===0 && d.inspection.minutes>20 && d.inspection.minutes<=60;
      return `<div class="p0-risk">${d.areas.map(a=>`<div data-p0-area="${esc(a.id)}" data-level="${esc(a.level)}"><span>${esc(a.name)}</span><strong>${a.score==null?'—':Number(a.score).toFixed(3)}</strong>${esc(levels[a.level]||a.level)}</div>`).join('')}</div>
        <small>相对风险分用于比较车间，不代表事故概率。</small>
        <p class="p0-summary ${d.feasible && !gaps?.length?'':'p0-alert'}">${gaps?.length?'<strong data-p0-gap>高风险检查未排齐，请先协调资源</strong><br>':''}${d.feasible?`建议合计 ${d.inspection.minutes+d.maintenance.minutes} / ${result.minutes} 分钟，费用 ¥${d.maintenance.cost} / ¥${result.budget}`:'暂不生成可执行组合'}${d.reason?`<br>${esc(d.reason)}`:''}</p>
        ${d.feasible?group('本班检查',d.inspection.task_ids)+group('维护安排',d.maintenance.task_ids):group('需人工协调的必做项',d.tasks.filter(t=>t.required).map(t=>t.id))}
        ${d.deferred.length && d.feasible?group('本班未排入',d.deferred):''}
        ${canTransfer?`<div class="sh-actions"><a id="p0-transfer" href="${esc(routeHash('shifts',{scope:result.scope,area:result.scope,at:'08:00',mode:'C',proposal:result.version}))}">到 08:00 班次核对检查项 →</a></div><small>只带入检查项，维护安排留在本次演练。核对后手动保存。</small>`:result.status==='confirmed' && d.feasible && !gaps?.length?'<p>本班计划含交接共 60 分钟。请将巡查安排调整到 1–40 分钟再转入。</p>':''}`;
    }
    function draw(message) {
      const {status,scope,signal:s,decision:d,version,minutes,budget,history:log} = result;
      const [title,hint,...choices] = states[status];
      root.innerHTML = `<div class="p0"><header class="sh-head sh-between"><div><div class="sh-kicker">星澜工厂　/　合成数据演练</div><h1>检查与维护联合决策</h1></div>
        <div class="sh-actions"><a href="${esc(routeHash('shifts',{lab:1,tab:'pdm',scope,...ctx}))}">模型验证</a><a href="${back}">返回班次计划</a></div></header>
        <div class="sh-between sh-toolbar"><label>模拟供水范围 <select id="p0-scope">${Object.entries(scopes).map(([id,name])=>`<option value="${id}" ${scope===id?'selected':''}>${name}</option>`).join('')}</select></label>
        <span class="sh-muted">${window.FireOpsPublicDemo?"固定资源回放":"各场景独立保存"} · 不派发工单，不控制设备</span></div>
        <div class="p0-columns"><div class="sh-column"><section class="sh-box">
        <div class="sh-between"><h2>${esc(s.asset)} 供水压力</h2><strong data-p0-status="${status}">${title}</strong></div>
        <p class="sh-muted">${esc(s.model)} 预测回放 · ${esc(s.cutoff.slice(0,16).replace('T',' '))} 起 ${esc(s.horizon)} 分钟</p>
        <div class="p0-signal"><div>预测中位数最低值<strong>${s.median==null?'—':Number(s.median).toFixed(3)} MPa</strong></div><div>实验阈值<strong>${esc(s.threshold)} MPa</strong></div></div>
        <p>${hint}</p>${choices.length?`<label for="p0-note">现场记录</label><textarea rows="2" maxlength="200" id="p0-note" placeholder="填写本次核实、维修或复测依据"></textarea>
        <div class="sh-row">${choices.map((a,i)=>`<button class="${i?'sh-secondary':'sh-primary'}" data-p0-action="${a}">${actions[a]}</button>`).join('')}</div>`:''}</section>
        <section class="sh-box"><h2>本班可用资源</h2><p class="sh-muted">检查和维护共用工时。${window.FireOpsPublicDemo?"回放使用以下工时和预算。":"每次按输入的剩余资源重算，不自动扣减。"}</p><form id="p0-resources"><label>总工时（分钟）<input type="number" id="p0-minutes" required min="0" max="1440" value="${minutes}"></label><label>维护预算（元）<input type="number" id="p0-budget" required min="0" max="1000000" value="${budget}"></label>
        <button class="sh-secondary" data-p0-action="configure">保存并重算</button></form></section>
        <div id="p0-message" role="status">${esc(message)}</div></div>
        <section class="sh-box"><div class="sh-between"><h2>风险与任务建议</h2><small>版本 ${version}</small></div>${plan(d)}</section></div>
        <section class="sh-box p0-log"><div class="sh-between"><h2>演练记录</h2><div class="sh-actions"><a href="/api${base}/export.json?scope=${scope}" download>导出记录 JSON</a><button class="sh-text" data-p0-action="reset">重新演练</button></div></div>
        <ol>${log.map(h=>`<li><small>版本 ${esc(h.version)} · ${esc(h.actor)}</small><b>${esc(actions[h.action]||h.action)}</b><span>${esc(h.note)}</span></li>`).join('')||'<li>暂无记录</li>'}</ol></section></div>`;
      $('#p0-scope').onchange = e => run(e.target.value);
      if (window.FireOpsPublicDemo) {
        root.querySelectorAll('#p0-resources input').forEach(input => input.readOnly = true);
        return;
      }
      $('#p0-resources').onsubmit = e => {e.preventDefault();run(scope,'configure');};
      root.querySelectorAll('[data-p0-action]:not([data-p0-action="configure"])').forEach(button=>{
        button.onclick = () => {
          const action = button.dataset.p0Action;
          if(action==='reset') {
            if(window.confirm('将当前场景恢复为待核实，重新演练？')) run(scope,action);
            return;
          }
          if (String(minutes)!==$('#p0-minutes').value || String(budget)!==$('#p0-budget').value) {
            $('#p0-message').textContent='资源已修改，请先保存并重算，再登记现场记录。';
            $('#p0-minutes').focus();
            return;
          }
          const field = $('#p0-note');
          if(!field.value.trim()){field.setCustomValidity('请填写现场记录');field.reportValidity();field.oninput=()=>field.setCustomValidity('');return;}
          run(scope,action,field.value.trim());
        };
      });
    }
    async function run(scope,action,note='') {
      if(busy) return;
      busy=true;
      if(!result) root.textContent='正在读取演练记录…';
      const controls = root.querySelectorAll('.p0 :is(select,button,input,textarea)');
      controls.forEach(el=>el.disabled=true);
      try {
        const configure = action==='configure';
        const next=action?await api(base,{method:'POST',body:JSON.stringify({scope,version:result.version,action,note,
          minutes:configure?Number($('#p0-minutes').value):result.minutes,budget:configure?Number($('#p0-budget').value):result.budget})})
          :await api(`${base}?scope=${scope}`);
        if(!active()) return;
        const draft = configure ? $('#p0-note')?.value : '';
        result=next;
        history.replaceState(history.state,'',routeHash('shifts',{p0:1,scope,...ctx}));
        draw(action?'已保存并重新计算。':'');
        if(draft && $('#p0-note')) $('#p0-note').value=draft;
      } catch(e) {
        if(!active())return;
        if(!$('#p0-message')) {root.innerHTML=`演练加载失败，请刷新重试。 <a href="${back}">返回班次计划</a>`;return;}
        controls.forEach(el=>el.disabled=false);
        $('#p0-scope').value=result.scope;
        $('#p0-message').textContent=e.detail==='p0_reset_required'?'模型或预测样本已变化，请重新演练。':e.detail==='p0_version_conflict'?'其他窗口已更新记录，请复制未保存内容，刷新后核对。':'操作未完成，请核对输入或刷新后重试。';
      } finally {busy=false;}
    }
    return run(start);
  }
  window.FireOpsP0={mount};
})();
