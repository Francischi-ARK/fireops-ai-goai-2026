// Integrated preview only. The server owns replay facts, constraints and plan versions.
(() => {
  'use strict';
  const base = '/business/shifts';
  const views = { A:'原始台账', B:'关联地图', C:'辅助排序' };
  const scopes = { 'ent-005':'涂装车间', 'ent-002':'总装车间', unknown:'范围待核实', expired:'供水图已过期' };
  const times = ['08:00','09:25','10:00'];
  const workshops = ['ent-001','ent-002','ent-005'];
  const remember = (key,value) => {
    try {
      if (value == null) sessionStorage.removeItem('shift:'+key);
      else sessionStorage.setItem('shift:'+key,JSON.stringify(value));
      return true;
    } catch { return false; }
  };
  const recall = key => {
    try { return JSON.parse(sessionStorage.getItem('shift:'+key)); } catch { return null; }
  };
  const selection = (params) => {
    const {scope,at,mode,area} = params;
    return {scope:Object.hasOwn(scopes,scope)?scope:'ent-005',at:times.includes(at)?at:times[0],
      mode:Object.hasOwn(views,mode)?mode:'C',area:workshops.includes(area)?area:'ent-005'};
  };
  // Whitelist planner fields. Never turn a free-form URL from a query parameter into a link.
  function origin(params) {
    const raw = Object.fromEntries(new URLSearchParams(params.origin||''));
    const state = selection(raw);
    if (!Object.keys(state).every(k=>state[k]===raw[k])) return {};
    if (/^\d+$/.test(raw.shift_version) && /^[a-f0-9]{64}$/.test(raw.shift_snapshot)) {
      state.shift_version=raw.shift_version;
      state.shift_snapshot=raw.shift_snapshot;
    }
    if (/^\d+$/.test(raw.proposal)) state.proposal=raw.proposal;
    return state;
  }
  const context=params=>{const query=new URLSearchParams(origin(params)).toString();return query?{origin:query}:{};};
  const back=params=>routeHash('shifts',origin(params));
  function entry(title,area,from='') {
    const params=Object.fromEntries(new URLSearchParams(location.hash.split('?')[1]));
    const state=selection(params.shift_task && !from ? params : recall('location')||{});
    if (workshops.includes(area)) state.area=area;
    else if (area) title='查看三车间回放（不含当前区域）';
    if (from && state.mode==='A') state.mode='C';
    return `<a class="shift-entry ${from}" href="${routeHash('shifts',selection(state))}"><i data-lucide="map"></i>${title}<i data-lucide="arrow-up-right"></i></a>`;
  }
  const dateLabel = iso => new Date(iso).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const detail = error => ({
    p0_proposal_changed:'联动建议已变更，请返回检查与维护联动重新核对，或取消关联后人工排班。',
    shift_version_conflict:'另一窗口已保存新版本。请核对最新计划，原草稿已保留。',
    shift_snapshot_changed:'本班资料已更新，请重新读取。',
    shift_budget_exceeded:'安排超出本班工时，请减少任务。',
    shift_reason_required:'请填写调整原因。',
    shift_check_conflict:'该项已有巡查记录，请查看已登记内容。',
    csrf_invalid:'本地会话已更新，请刷新页面再试。'
  })[error.detail] || '操作未完成，请检查本地服务后重试。';
  const query = s => new URLSearchParams({scope:s.scope,at:s.at,mode:s.mode});
  let ticket=0;
  // Incident updates rebuild the legacy inspection page, even while someone types.
  let focus=null;
  window.addEventListener('fireguard:route-changing',()=>{
    const field=document.activeElement, holder=field?.closest('#shift-check');
    if(holder?.dataset.draftKey && field.matches('textarea,select')){
      focus={key:holder.dataset.draftKey,tag:field.tagName,start:field.selectionStart,end:field.selectionEnd};
    }else if(!holder || field?.closest('form')) focus=null;
  });

  async function mount(route,api,esc) {
    const token=++ticket;
    const params=Object.fromEntries(new URLSearchParams(location.hash.split('?')[1]));
    const check=route==='inspections' && params.shift_task;
    if(route!=='shifts' && !check) return;
    const root=document.getElementById(check?'shift-check':'shift-planner');
    if (!root) return;
    const active=()=>ticket===token && root.isConnected;
    if(!check && params.research) return FireOpsP14.mount({root,api,esc,active,params});
    if(!check && params.p0) return FireOpsP0.mount({root,api,esc,active,params});
    if(!check && params.resources) return FireOpsResources.mount({root,api,esc,active,params});
    if(!check && params.link) return FireOpsLink.mount({root,api,esc,active,params});
    if(!check && params.evidence) return FireOpsEvidence.mount({root,api,esc,active,params});
    if(!check && params.operational) return FireOpsOperational.mount({root,api,esc,active,params});
    if(!check && params.study) return FireOpsStudy.mount({root,api,esc,active,params});
    if(!check && params.cohort) return FireOpsCohort.mount({root,api,esc,active,params});
    if(!check && params.prospective) return FireOpsProspective.mount({root,api,esc,active,params});
    if(!check && params.field) return FireOpsField.mount({root,api,esc,active,params});
    if(!check && params.outcomes) return FireOpsOutcomes.mount({root,api,esc,active,params});
    if(!check && params.retrieval) return FireOpsRetrieval.mount({root,api,esc,active,params});
    if(!check && params.lab) return FireOpsLab.mount({root,api,esc,active,params});
    if(!check && params.trial) return FireOpsTrial.mount({root,api,esc,active,params});
    const actor=recall('role')||'facility-demo';
    const state=selection(params);
    const reload=()=>mount(route,api,esc);
    const scopeQuery=query(state);
    const source=base+'/snapshot?'+scopeQuery;
    const transfer=!check && params.proposal && params.scope===state.scope && params.at==='08:00' && params.mode==='C';
    const pin = /^\d+$/.test(params.shift_version) && /^[a-f0-9]{64}$/.test(params.shift_snapshot)
      ? {shift_version:params.shift_version,shift_snapshot:params.shift_snapshot} : {};
    const self=routeHash('shifts',{...state,...pin,proposal:transfer?params.proposal:null});
    if(!check) {
      history.replaceState(null,'',self);
      remember('location',state);
    }
    try {
      const result=await api(source,{headers:actorHeaders(actor)});
      if (!active()) return;
      if(transfer){
        try {result.proposal=await api(`${base}/p0-proposal?scope=${state.scope}&version=${encodeURIComponent(params.proposal)}`);}
        catch {result.proposalError=true;}
        if(!active()) return;
      }
      const ctx={actor,api,esc,root,state,active,reload,params,result,source};
      if(check) showCheck(ctx);
      else planner(ctx);
    } catch(error) {
      if (!active()) return;
      console.error('shift view',error);
      root.innerHTML='<div class="sh-error">班次资料暂时无法读取。<button type="button">重试</button></div>';
      root.querySelector('button').onclick=reload;
    }
  }

  function planner(ctx) {
    const {root,state,api,esc,active,reload,result,source}=ctx;
    const {snapshot:s,plans}=result, latest=plans.at(-1), version=latest?.version||0;
    const pin=ctx.params.shift_snapshot;
    const pinned=pin===s.snapshot_id && plans.find(p=>String(p.version)===ctx.params.shift_version);
    const destinations={p0:'检查与维护联动',lab:'模型验证',study:'现场研究',field:'现场数据',outcomes:'执行评价',trial:'对照试验'};
    const find=key=>root.querySelector(key);
    const area=id=>s.areas.find(a=>a.id===id);
    const names=ids=>ids.map(id=>area(id).name).join('、')||'未选车间';
    const task=id=>s.tasks.find(t=>t.id===id);
    const mandatory=s.mandatory.reduce((n,t)=>n+t.minutes,0);
    const key='draft:'+s.snapshot_id;
    const savedDraft=recall(key);
    const draft=savedDraft||{task_ids:latest?.task_ids||[],reason:latest?.reason||'',expected_version:version,p0_version:latest?.p0_source?.version};
    let busy=false, needsRefresh=false;
    const selected=()=>s.tasks.filter(t=>draft.task_ids.includes(t.id));
    const total=()=>mandatory+selected().reduce((n,t)=>n+t.minutes,0);
    const selectionAreas=()=>[...new Set(selected().map(t=>t.area_id))];
    const sameAdvice=()=>!s.recommendation || (s.recommendation.task_ids.length===draft.task_ids.length && s.recommendation.task_ids.every(id=>draft.task_ids.includes(id)));
    const samePlan=()=>latest && draft.p0_version===latest.p0_source?.version && latest.reason===draft.reason.trim() && latest.task_ids.length===draft.task_ids.length && latest.task_ids.every(id=>draft.task_ids.includes(id));
    const changed=()=>draft.expected_version!==version;
    const records=rows=>`<ol class="sh-log" aria-label="按平台可见时间排列">${rows.map(r=>`<li><time>${esc(r.time)}</time><span>${esc(r.type)} <small>${esc(r.id)}</small></span><div>${esc(r.detail)}</div></li>`).join('')}</ol>`;
    const advice=s.mode!=='C'?'':s.recommendation?`
      <aside class="sh-advice"><div class="sh-between"><strong>建议先查${esc(names(s.recommendation.areas))}</strong><button class="sh-text" type="button" id="sh-apply">采用建议</button></div>
        <p>${esc(s.recommendation.reason)}</p>
        <details><summary>为什么这样排</summary>
          <p>交接后，在剩余工时内比较能排齐哪些车间。车间所列任务全部排入，才累计该车间的分值。分值用于模拟排序，不代表事故概率。</p>
          ${['m0','m1'].map(model=>{const c=s.comparison[model];return `<p><b>${model==='m0'?'M0 基础评分':'M1 加入交互影响'}</b><br>逐项择优：${esc(c.greedy.task_ids.join('、'))}（${c.greedy.score.toFixed(3)}）<br>组合择优：${esc(c.optimal.task_ids.join('、'))}（${c.optimal.score.toFixed(3)}）</p>`;}).join('')}
          <p>本次采用 M1 组合：${esc(s.recommendation.task_ids.map(id=>task(id).title).join('、'))}。${s.recommendation.used_minutes} 人分钟，含交接。</p>
          <small>示例规则 ${esc(s.rule_version)} · 由值班人员决定最终安排</small>
        </details></aside>`:
      `<aside class="sh-advice sh-warn"><strong>${s.scope==='expired'?'供水图已过期':'供水范围不明'}，暂缓排序</strong><p>请先核对 P-01 的有效供水图。仍可根据现有作业和隐患记录人工安排。</p></aside>`;
    const options=(entries,current)=>Object.entries(entries).map(([id,name])=>`<option value="${id}" ${id===current?'selected':''}>${name}</option>`).join('');
    const checkHref=(t,v)=>routeHash('inspections',{...state,area:t.area_id,enterprise_id:t.area_id,shift_task:t.id,shift_version:v,shift_snapshot:s.snapshot_id});
    const planBody=(plan,links)=>`<div class="sh-detail"><p>${plan.used_minutes} 人分钟 · 含交接核对 · ${esc(plan.actor)} · ${esc(dateLabel(plan.saved_at))}${plan.overridden?' · 人工改判':''}</p>
      ${plan.p0_source?`<p>检查来源：P-01 · ${esc(plan.p0_source.cutoff)} · 联动第 ${esc(plan.p0_source.version)} 版</p>`:''}
          ${plan.reason?`<p class="sh-reason">选择理由　${esc(plan.reason)}</p>`:''}
      ${plan.task_ids.map(id=>{
        const t=task(id),checked=plan.checks.find(c=>c.task_id===id);
        return `<div class="sh-row"><span><b>${esc(area(t.area_id).name)}</b> · ${esc(t.title)}${checked?`<small>${esc(checked.note)}</small>`:''}</span>
          ${links?`<a href="${esc(checkHref(t,plan.version))}" data-shift-run="${esc(id)}">${checked?(checked.result==='checked'?'查看核查记录':'需要跟进'):'去巡查'} →</a>`:`<a href="${esc(checkHref(t,plan.version))}">${checked?(checked.result==='checked'?'已核查':'需要跟进'):'未登记'} · 查看旧版 →</a>`}</div>`;
      }).join('')}</div>`;
    root.innerHTML=`
      <header class="sh-head sh-between"><div><div class="sh-kicker">星澜工厂　/　日常防控　/　合成回放</div>
        <h1>本班检查计划</h1><p class="sh-muted">1 名巡查员，交接后还剩 ${s.budget-mandatory} 分钟。这班先检查哪些项目？</p></div>
        <div class="sh-actions"><label>P-01 供水范围 <select id="sh-scope">${options(scopes,s.scope)}</select></label>
        <label>回放时点 <select id="sh-time">${options(Object.fromEntries(times.map(t=>[t,t])),s.at)}</select></label></div></header>
      <div class="sh-between sh-toolbar"><nav class="sh-tabs" aria-label="排程方式">${Object.entries(views).map(([id,name])=>`<a href="${esc(routeHash('shifts',{...state,mode:id}))}" data-shift-mode="${id}" ${id===s.mode?'aria-current="page"':''}>${id}　${name}</a>`).join('')}</nav>
        <div class="sh-actions"><a href="#/shifts?research=plan">研究协作</a>${Object.entries(destinations).map(([key,name])=>`<a data-sh-destination="${key}">${name}</a>`).join('')}<a href="#/shifts?link=1">设备与班次联动</a><a href="#/monitoring">报警与空间</a><a id="sh-inspections" href="#/inspections">日常巡查</a></div>
      </div>
      <div class="sh-content">
      <div class="sh-column">
        <section class="sh-box">
          <div class="sh-between"><h2>${s.mode==='A'?'原始台账':s.mode==='B'?'车间与供水关系':'动态风险地图'}</h2><span class="sh-muted">截至 ${s.at} · ${s.records.length} 条记录</span></div>
          ${s.mode==='A'?records(s.records):`<div id="sh-map"></div><div id="sh-area"></div>
            <details class="sh-all"><summary>查看本时点全部台账</summary>${records(s.records)}</details>`}
        </section>
      </div>
      <div class="sh-column">
        <section class="sh-box">
          <div class="sh-between"><h2>检查任务</h2><strong id="sh-time-left" aria-live="polite"></strong></div>
          <div class="sh-meter"><span style="width:${100*mandatory/s.budget}%"></span><i></i></div>
          <div class="sh-between sh-muted"><span>交接 ${mandatory} 分钟　巡查 <span id="sh-used"></span> 分钟</span><span>共 ${s.budget} 人分钟</span></div>
          ${advice}
          ${result.proposalError?'<p class="sh-danger">无法读取该版联动建议，请返回检查与维护联动核对。原计划和草稿已保留。</p>':''}
          ${result.proposal?`<aside class="sh-advice"><strong>P-01 联动第 ${esc(result.proposal.version)} 版 · ${esc(result.proposal.task_ids.join('、'))}</strong><p>仅载入检查项，保留原有文字。地图仍显示 08:00 台账。</p><button type="button" id="sh-load-p0" class="sh-secondary">载入检查项</button></aside>`:''}
          <form id="sh-form">
            <fieldset><legend class="sr-only">班次任务</legend>
            ${s.mandatory.map(t=>`<div class="sh-row"><span><b class="sh-badge">必办</b> ${esc(t.title)}</span><span>${t.minutes} 分钟</span></div>`).join('')}
            ${s.tasks.map(t=>`<label class="sh-row"><span><input type="checkbox" value="${esc(t.id)}" ${draft.task_ids.includes(t.id)?'checked':''}><b>${esc(area(t.area_id).name)}</b> · ${esc(t.title)}</span><span>${t.minutes} 分钟</span></label>`).join('')}
            <div id="sh-p0-source"></div>
            <label class="sh-label" for="sh-why">选择理由 <small></small></label>
            <textarea id="sh-why" maxlength="500" rows="2" placeholder="记录调整原因或交接要点">${esc(draft.reason)}</textarea>
            <div class="sh-between"><span id="sh-count"></span><button class="sh-primary" type="submit">保存本班计划</button></div></fieldset>
            <p id="sh-msg" role="status"></p><div id="sh-conflict"></div>
          </form>
        </section>
        <section class="sh-box" id="sh-versions"><div class="sh-between"><h2>已保存计划</h2><span class="sh-muted">${views[s.mode]} · ${s.at} · ${version ? '第 '+version+' 版':'尚未保存'}</span></div>
          ${latest?planBody(latest,true):'<p class="sh-muted">保存后，可按任务进入对应车间登记巡查结果。</p>'}
          ${latest?.checks.length?'<p class="sh-muted">新版本需要重新登记巡查结果。现有记录保留在原版本中。</p>':''}
          ${plans.slice(0,-1).reverse().map(p=>`<details class="sh-old" ${p===pinned?'open':''}><summary>第 ${p.version} 版　${esc(names(p.areas))}</summary>${planBody(p,false)}</details>`).join('')}
        </section>
      </div></div>
      <div id="sh-orders"></div>
      <section class="sh-box sh-compare"><div class="sh-between"><h2>本时点计划对照</h2>
        <div class="sh-actions"><button type="button" class="sh-secondary" id="sh-compare" aria-expanded="false">比较三组计划</button>
        <a download href="/api${base}/export.csv?scope=${s.scope}&amp;at=${encodeURIComponent(s.at)}">导出全部版本 CSV ↓</a></div></div>
        <div id="sh-results" hidden></div>
      </section>
      <p class="sh-foot">供水范围与时点切换后分别试排。示例工时按一名检查员计算，未连接现场设施。风险等级仅用于本次回放，原车间健康分独立保留。</p>`;
    showOrders(ctx,find('#sh-orders'),result.followups);
    if(pin && (!pinned || pinned!==latest)){
      const message=document.createElement('p');
      message.className='sh-danger';
      message.textContent=pinned?`已展开来源计划第 ${pinned.version} 版。编辑区使用最新版本。`:'原计划资料已变化，请核对当前版本。';
      find('#sh-form').before(message);
    }
    function updateArea() {
      const from={...state}, plan=pinned||latest;
      if(plan) Object.assign(from,{shift_version:plan.version,shift_snapshot:s.snapshot_id});
      if(result.proposal && !draft.p0_version) from.proposal=result.proposal.version;
      const origin=new URLSearchParams(from).toString();
      for(const a of root.querySelectorAll('[data-sh-destination]')){
        const dest=a.dataset.shDestination;
        const extra=dest==='outcomes'||dest==='trial'?state:
          ['p0','lab'].includes(dest)?{scope:s.scope==='expired'?'unknown':s.scope}:{};
        a.href=routeHash('shifts',{[dest]:1,...extra,origin});
      }
      find('#sh-inspections').href=routeHash('inspections',{enterprise_id:state.area});
      if(s.mode==='A') return;
      const a=area(state.area);
      find('#sh-map').innerHTML=FireOpsShiftMap.render(s,a.id);
      find('#sh-area').innerHTML=`<div class="sh-between"><h3>${esc(a.label)} · ${esc(a.name)}</h3>
        <a href="${esc(routeHash('inspections',{enterprise_id:a.id}))}">查看车间平面 →</a></div>
        <p>${esc(a.reason||a.facts.join('，'))}</p>
        ${s.risk?.[a.id]?.m1!=null?`<p class="sh-muted">基础分 ${s.risk[a.id].m0.toFixed(3)}　交互增量 ${(s.risk[a.id].m1-s.risk[a.id].m0).toFixed(3)}　综合分 ${s.risk[a.id].m1.toFixed(3)}</p>`:''}
        <details><summary>关联依据 · ${a.refs.length} 条</summary>${records(s.records.filter(r=>a.refs.includes(r.id)))}</details>`;
      for(const box of root.querySelectorAll('#sh-form input[type=checkbox]')) box.closest('label').classList.toggle('sh-focus',task(box.value).area_id===a.id);
    }
    updateArea();
    function changeState(next) {
      location.hash=routeHash('shifts',{...state,...next});
    }
    find('#sh-scope').onchange=e=>changeState({scope:e.target.value,area:workshops.includes(e.target.value)?e.target.value:state.area});
    find('#sh-time').onchange=e=>changeState({at:e.target.value});
    if (s.mode!=='A') find('#sh-map').onclick=e=>{
      const btn=e.target.closest('[data-shift-area]');
      if(!btn) return;
      state.area=btn.dataset.shiftArea;
      remember('location',state);
      history.replaceState(null,'',routeHash('shifts',{...state,...(pinned?{shift_version:pinned.version,shift_snapshot:pin}:{})}));
      for (const link of root.querySelectorAll('[data-shift-mode]')) link.href=routeHash('shifts',{...state,mode:link.dataset.shiftMode});
      updateArea();
      find('[data-shift-area][aria-pressed=true]').focus({preventScroll:true});
    };
    const form=find('#sh-form'), msg=find('#sh-msg'), field=find('#sh-why');
    const tell=(message,bad=false)=>{
      msg.textContent=message;
      msg.classList.toggle('sh-danger',bad);
    };
    function updateForm() {
      const origin=find('#sh-p0-source');
      origin.innerHTML=draft.p0_version?`<p>检查项来自联动第 ${esc(draft.p0_version)} 版。修改勾选后转为人工安排。 <button type="button" class="sh-text">取消关联</button></p>`:'';
      if(draft.p0_version) origin.querySelector('button').onclick=()=>{delete draft.p0_version;edit();};
      const left=s.budget-total(), diff=!sameAdvice() || !draft.task_ids.length;
      find('#sh-used').textContent=total()-mandatory;
      find('#sh-time-left').textContent=(left<0?'超出 ':'剩余 ')+Math.abs(left)+' 分钟';
      find('#sh-time-left').classList.toggle('sh-danger',left<0);
      find('.sh-meter i').style.width=100*(total()-mandatory)/s.budget+'%';
      find('.sh-meter').classList.toggle('sh-over',left<0);
      const gaps=s.tasks.filter(t=>selectionAreas().includes(t.area_id) && !draft.task_ids.includes(t.id));
      const full=selectionAreas().length-new Set(gaps.map(t=>t.area_id)).size;
      find('#sh-count').textContent=`已选 ${draft.task_ids.length} 项 · 已安排 ${selectionAreas().length} 个车间 · 排齐 ${full} 个`+
        (gaps.length?'。还缺：'+gaps.map(t=>area(t.area_id).name+'的'+t.title).join('、'):'');
      find('.sh-label small').textContent=diff?(draft.task_ids.length?'改判需说明理由':'仅保留必办时请说明理由'):'可选';
      form.querySelector('[type=submit]').disabled=needsRefresh || changed() || left<0 || samePlan();
      form.querySelector('[type=submit]').textContent=samePlan()?'已保存 · 第 '+version+' 版':(version?'保存新版本':'保存本班计划');
      if(left<0) tell('超出本班工时，请减少任务。',true);
    }
    function edit() {
      draft.task_ids=Array.from(form.querySelectorAll('input:checked'),input=>input.value);
      draft.reason=field.value;
      delete draft.request_id;
      const stored=remember(key,samePlan()&&!changed()?null:draft);
      tell(!stored?'暂存失败，离开前请保存。':samePlan()?'与已保存计划一致。':'草稿暂存在本标签页。',!stored);
      updateForm();
    }
    updateForm();
    if (savedDraft && total()<=s.budget) tell('已恢复本标签页草稿。');
    if(changed()){
      const conflict=find('#sh-conflict');
      conflict.innerHTML=`<p>已保存计划已更新至第 ${version} 版，请核对下方内容后再选择。</p>
        <button type="button" class="sh-secondary" data-keep>保留草稿继续编辑</button>
        <button type="button" class="sh-text" data-fetch>改用最新计划</button>`;
      find('[data-keep]').onclick=()=>{ draft.expected_version=version;conflict.replaceChildren();edit(); };
      find('[data-fetch]').onclick=()=>{remember(key,null);reload();};
    }
    form.oninput=e=>{if(e.target.type==='checkbox') delete draft.p0_version;edit();};
    const load=find('#sh-load-p0');
    if(load) load.onclick=()=>{
      if(busy || needsRefresh || changed()) return tell('请先核对最新班次版本。',true);
      if(draft.task_ids.length && !window.confirm('用联动建议替换当前勾选？已保存的计划和文字不变。')) return;
      const ids=new Set(result.proposal.task_ids);
      for(const box of form.querySelectorAll('input[type=checkbox]')) box.checked=ids.has(box.value);
      draft.p0_version=result.proposal.version;
      history.replaceState(null,'',routeHash('shifts',state));
      edit();
    };
    const apply=find('#sh-apply');
    if(apply) apply.onclick=()=>{
      if(busy)return;
      delete draft.p0_version;
      const ids=new Set(s.recommendation.task_ids);
      for(const box of form.querySelectorAll('input')) box.checked=ids.has(box.value);
      edit();
      if(!samePlan()) tell('已选建议任务，请核对后保存。');
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if (busy || needsRefresh || changed() || total()>s.budget || samePlan()) return;
      if((!sameAdvice() || !draft.task_ids.length) && !field.value.trim()){
        tell('请写下调整原因后再保存。',true);field.focus();return;
      }
      const posted={scope:s.scope,at:s.at,mode:s.mode,snapshot_id:s.snapshot_id};
      draft.request_id ||= crypto.randomUUID();
      remember(key,draft);
      busy=true;find('fieldset').disabled=true;
      tell('正在保存…');
      try{
        const plan=await api(base+'/plans',{method:'POST',body:JSON.stringify({...posted,...draft})});
        if (recall(key)?.request_id===draft.request_id) remember(key,null);
        if(!active())return;
        history.replaceState(null,'',routeHash('shifts',state));
        await reload();
        if(root.isConnected && find('#sh-versions')) {
          showToast('已保存第 '+plan.version+' 版。'+(plan.task_ids.length?'可在计划中进入巡查。':'本版仅安排交接核对。'));
          find('#sh-versions').scrollIntoView({block:'nearest'});
        }
      }catch(error){
        if(!active())return;
        busy=false;find('fieldset').disabled=false;
        tell(detail(error),true);
        if(['shift_version_conflict','shift_snapshot_changed'].includes(error.detail)){
          needsRefresh=true;
          const btn=document.createElement('button');btn.type='button';btn.className='sh-secondary';
          btn.textContent='读取最新版本';btn.onclick=reload;
          find('#sh-conflict').replaceChildren(btn);form.querySelector('[type=submit]').disabled=true;
        }
      }
    };
    const compare=find('#sh-compare'), results=find('#sh-results');
    compare.onclick=async()=>{
      results.hidden=!results.hidden;
      compare.setAttribute('aria-expanded',String(!results.hidden));
      compare.textContent=results.hidden?'比较三组计划':'收起对照';
      if(results.hidden)return;
      compare.disabled=true;
      try{
        const data=await api(source+'&include_comparison=true');
        if(!active())return;
        const refKey='ref:'+s.scope+s.at+s.rule_version;
        const refs=recall(refKey)||[];
        results.innerHTML=`<fieldset><legend>模拟复核名单 · 勾选优先车间试算计划覆盖率</legend>
          ${s.areas.map(a=>`<label><input type="checkbox" value="${a.id}" ${refs.includes(a.id)?'checked':''}>${esc(a.name)}</label>`).join('')}</fieldset>
          <div id="sh-scores"></div>
          <p class="sh-muted">取各组本时点最新计划。本次模拟中，优先车间的全部列出任务排齐才计入覆盖。名单仅在当前标签页试算，不随计划导出。计划覆盖不等于完成检查。</p>`;
        function score() {
          const ids=Array.from(results.querySelectorAll('input:checked'),el=>el.value);
          remember(refKey,ids);
          const rates={};
          const cells=Object.entries(views).map(([m,name])=>{
            const p=data.latest[m];
            const count=p?ids.filter(id=>p.complete_areas.includes(id)).length:0;
            const gaps=p?ids.filter(id=>p.areas.includes(id)).flatMap(id=>p.missing_by_area[id]||[]):[];
            if(p && ids.length)rates[m]=count/ids.length;
            return `<div><strong>${m}　${name}</strong>${p?`<p>已安排：${esc(names(p.areas))}</p>
              ${gaps.length?`<p>尚缺：${esc(gaps.join('、'))}</p>`:''}
              <p>覆盖 ${ids.length?count+' / '+ids.length:'暂不计分'} · ${p.used_minutes} 人分钟</p>
              <small>第 ${p.version} 版 · ${p.checks.length} 项已登记</small>`:'<p>本组尚未保存计划</p>'}</div>`;
          }).join('');
          const delta=(a,b)=>!ids.length?'复核名单为空':rates[a]==null||rates[b]==null?'待保存两组计划':Number(((rates[a]-rates[b])*100).toFixed(1))+' 个百分点';
          find('#sh-scores').innerHTML=`<div class="sh-rates">${cells}</div><p>关联展示 B − A　${delta('B','A')}　　 辅助排序 C − B　${delta('C','B')}</p>`;
        }
        results.onchange=score;
        score();
      }catch {results.textContent='暂时无法取得对照记录，请收起后重试。';}
      finally{compare.disabled=false;}
    };
  }
  function showOrders(ctx,panel,rows) {
    if(!rows?.length){panel.hidden=true;return;}
    const {result:{snapshot:s},actor,esc,api,reload,active}=ctx;
    const labels={dispatch:'确认签发',repair:'提交完工记录',reject:'退回返工',pass:'复测通过'};
    const states={pending:'待设施部门签发',approved:'待维保处理',in_progress:'待维保返工',acceptance_pending:'待设施部门复测',done:'复测通过'};
    panel.className='sh-box sh-orders';
    panel.innerHTML=`<div class="sh-between"><h2>巡查整改 · ${rows.filter(r=>r.status!=='done').length} 项待办</h2>
      <label>模拟岗位 <select data-sh-role><option value="facility-demo">设施部门</option><option value="contractor-demo">维保单位</option><option value="observer">只读观察</option></select></label></div>`;
    const role=panel.querySelector('select');role.value=actor;
    role.onchange=()=>{if(remember('role',role.value))reload();else role.value=actor;};
    for(const r of rows){
      const box=document.createElement('article');panel.append(box);
      const key=`order:${r.plan_id}:${r.task_id}:${r.revision}:${actor}`;
      const name=s.areas.find(a=>a.id===r.area_id)?.name||r.area_id;
      box.dataset.orderTask=r.task_id;
      box.innerHTML=`<div class="sh-between"><strong>${esc(name)} · ${esc(r.task_id)} · 第 ${r.version} 版${r.workorder_id?' · 整改单 #'+r.workorder_id:''}</strong><b>${states[r.status]}</b></div>
        <p>${esc(r.note)}</p>
        ${r.history.map(h=>`<p><small>${esc(dateLabel(h.at))}　${esc(h.actor)} · ${labels[h.action]}</small><br>${esc(h.note)}</p>`).join('')}
        ${r.actions.length?`<form><textarea required maxlength="500" rows="2" aria-label="整改或复测记录" placeholder="填写处理依据或复测结果">${esc(recall(key)||'')}</textarea><div class="sh-actions">${r.actions.map(a=>`<button type="submit" data-step="${a}" class="${a==='reject'?'sh-secondary':'sh-primary'}">${labels[a]}</button>`).join('')}</div><p role="status"></p></form>`:''}
        <small>${r.status==='done'?'复测通过后撤销本项的额外影响。':'未验收前，本项计入后续时点的隐患。'}${r.effective_at==='下一班'?'下一班生效，超出本次回放。':`<a href="${esc(routeHash('shifts',{...ctx.state,at:r.effective_at,area:r.area_id}))}">查看 ${r.effective_at} 再评价 →</a>`}</small>`;
      const form=box.querySelector('form');if(!form)continue;
      const note=form.querySelector('textarea'), msg=form.querySelector('[role=status]');
      note.oninput=()=>{msg.textContent=remember(key,note.value)?'':'草稿暂存失败，请先复制记录。';};
      form.onsubmit=async e=>{
        e.preventDefault();if(!e.submitter||!note.value.trim()){msg.textContent='请填写处理记录。';return;}
        const body={scope:s.scope,at:s.at,mode:s.mode,plan_id:r.plan_id,task_id:r.task_id,revision:r.revision,action:e.submitter.dataset.step,note:note.value.trim()};
        for(const el of form.elements)el.disabled=true;
        try{
          await api(base+'/followups',{method:'POST',headers:actorHeaders(actor),body:JSON.stringify(body)});
          remember(key,null);if(active())reload();
        }catch(error){
          if(!active())return;
          msg.textContent=error.detail==='shift_followup_conflict'?'另一窗口已更新工单，请复制本次记录后刷新核对。':detail(error);
          for(const el of form.elements)el.disabled=false;
        }
      };
    }
  }
  function showCheck(ctx) {
    const {root,state,params,result,active,api,esc,reload}=ctx;
    const {snapshot:s,plans}=result;
    const plan=plans.find(row=>String(row.version)===params.shift_version);
    const t=s.tasks.find(item=>item.id===params.shift_task);
    const area=t && s.areas.find(a=>a.id===t.area_id);
    const valid=t && area.id===params.enterprise_id && area.id===state.area && plan?.task_ids.includes(t.id)
      && params.shift_version===String(plan.version) && params.shift_snapshot===s.snapshot_id
      && ['scope','at','mode'].every(k=>params[k]===state[k]);
    root.classList.add('shift','sh-check');
    const from=valid?{...state,shift_version:plan.version,shift_snapshot:s.snapshot_id}:state;
    const back=`<a data-shift-back href="${esc(routeHash('shifts',from))}">← 返回本班计划</a>`;
    if(!valid) {
      root.innerHTML=`<div class="sh-box sh-between"><strong>任务与当前车间或计划版本不符，请返回查看最新计划。</strong>${back}</div>`;
      return;
    }
    const saved=plan.checks.find(c=>c.task_id===t.id), key='check:'+s.snapshot_id+':'+plan.version+':'+t.id;
    root.dataset.draftKey=key;
    const draft=recall(key)||{note:'',result:'checked'};
    const old=plan!==plans.at(-1);
    const savedSame=saved && draft.note.trim()===saved.note && draft.result===saved.result;
    const hasDraft=!!draft.note || draft.result!=='checked';
    root.innerHTML=`<section class="sh-box">
      <div class="sh-between"><h2>班次巡查 · ${esc(area.name)} · ${esc(t.title)}</h2>${back}</div>
      <p class="sh-muted">合成回放　${s.at} · ${views[s.mode]} · 第 ${plan.version} 版　/　${esc(t.id)}　/　预计 ${t.minutes} 分钟　/　P-01 供水范围 · ${scopes[s.scope]}</p>
      ${old?'<p class="sh-danger">这是旧版本，只能查看。请返回最新计划核对任务。</p>':''}
      ${saved?`<p><strong>${saved.result==='checked'?'已核查':'需要跟进'}</strong>　${esc(saved.note)}</p><small>${esc(saved.actor)} · ${esc(dateLabel(saved.saved_at))}</small>`:
        old?'':`<form><label>巡查结果 <select><option value="checked">已核查</option><option value="follow_up">需要跟进</option></select></label>
          <textarea rows="2" aria-label="巡查记录" maxlength="500" required placeholder="填写现场核查情况，保存后可在原计划查看">${esc(draft.note)}</textarea>
          <button class="sh-primary" type="submit">登记巡查结果</button></form>
          <small>选择“需要跟进”后，由设施部门确认签发模拟整改单。</small><p role="status" class="sh-danger"></p>`}
      </section>`;
    if(saved?.result==='follow_up'){
      const panel=document.createElement('div');root.append(panel);
      showOrders(ctx,panel,result.followups.filter(r=>r.snapshot_id===s.snapshot_id && r.version===plan.version && r.task_id===t.id));
    }
    if(old || saved){
      if(savedSame) remember(key,null);
      else if(hasDraft){
        root.querySelector('section').insertAdjacentHTML('beforeend',`
          <aside class="sh-advice sh-warn" data-shift-local>
            <strong>本页另有未提交的草稿 · ${draft.result==='checked'?'已核查':'需要跟进'}</strong>
            <p>已保留原稿，可复制后再核对。草稿不会写入其他版本。</p>
            <textarea aria-label="未提交的巡查记录" readonly>${esc(draft.note)}</textarea>
            <button class="sh-text" type="button">丢弃本页草稿</button>
          </aside>`);
        const local=root.querySelector('[data-shift-local]');
        local.querySelector('button').onclick=()=>{remember(key,null);local.remove();};
      }
      return;
    }
    const form=root.querySelector('form'), select=form.querySelector('select'), note=form.querySelector('textarea');
    select.value=draft.result;
    if(focus?.key===key && document.activeElement===document.body){
      const target=focus.tag==='TEXTAREA'?note:select;
      target.focus({preventScroll:true});
      if(target===note)note.setSelectionRange(focus.start,focus.end);
    }
    focus=null;
    form.oninput=()=>{
      const ok=remember(key,{note:note.value,result:select.value});
      root.querySelector('[role=status]').textContent=ok?'':'本页暂存失败，请在离开前登记。';
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!note.value.trim()) {note.focus();root.querySelector('[role=status]').textContent='请填写核查情况。';return;}
      const body={scope:s.scope,mode:s.mode,at:s.at,snapshot_id:s.snapshot_id,version:plan.version,
        task_id:t.id,result:select.value,note:note.value.trim()};
      for(const el of form.elements) el.disabled=true;
      try {
        await api(base+'/checks',{method:'POST',body:JSON.stringify(body)});
        const current=recall(key);
        if(current?.result===body.result && current.note.trim()===body.note)remember(key,null);
        if(active()) reload();
      }catch(error){
        if(!active())return;
        if(['shift_check_conflict','shift_version_conflict','shift_snapshot_changed'].includes(error.detail)){
          reload();return;
        }
        root.querySelector('[role=status]').textContent=detail(error);
        for(const el of form.elements) el.disabled=false;
      }
    };
  }
  window.FireOpsShifts={mount,entry,context,back};
})();
