'use strict';
window.FireOpsP14Impact=(()=>{
  const base='/business/p14/impact';
  const label=i=>i?'第 '+i+' 期':'实施前';
  const amount=n=>n==null?'—':(n/100).toFixed(2);
  const pct=v=>v==null?'—':Number(v.toFixed(2))+'%';
  const change=v=>v==null?'—':(v>0?'+':'')+Number(v.toFixed(2));
  const date=v=>new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  const stamp=v=>date(v).split(' ').map(s=>`<time>${s}</time>`).join(' ');
  const states={pending:'尚未到期',missing:'待补录',recorded:'已登记'};
  const fields=[['checked','复查次数'],['repeated','发现复发的次数'],['work_minutes','投入工时（人分钟）'],['cost_fen','实际支出（分）']];
  const table=(name,cols,rows)=>`<div class="p14-scroll" tabindex="0" role="region" aria-label="${name}"><table>
    <thead><tr>${cols.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const textError=e=>typeof e.detail==='string'?e.detail:'请核对字段和来源，保存结果不确定时先刷新核对。';
  function save(data){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download='P14-impact-'+data.reference.source+'-'+data.sha256.slice(0,12)+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  async function mount({root,api,esc,active,source,params}){
    const q=s=>root.querySelector(s), text=v=>esc(String(v??'—'));
    root.innerHTML=`<section class="p14-panel">
      <h2>执行后的变化</h2>
      <p>选择有实际巡查记录的班次。按相同计划范围，对照实施前 30 天与班次结束后连续的 30 天时段。</p>
      <div class="p14-row">
        <label>实际执行计划<select id="follow-plan"></select></label>
        ${source==='synthetic'?'<button id="follow-demo" class="primary">打开 90 天演练</button>':''}
        <button id="follow-refresh">刷新计划</button>
        <a href="#/shifts?study=1">前往现场研究</a>
      </div>
      <p id="follow-status" role="status"></p>
    </section><div id="follow-details" class="p14-body"></div>`;
    const select=q('#follow-plan'),status=q('#follow-status'),body=q('#follow-details');
    const controls=[select,q('#follow-demo'),q('#follow-refresh')].filter(Boolean);
    const query='?source='+source;
    const path=()=>base+'/'+select.value;
    function lock(locked){for(const b of controls)b.disabled=locked;}
    function render(data){
      window.history.replaceState(null,'',routeHash('shifts',{research:'impact',source,id:data.reference.id,case:data.reference.index}));
      const {reference:r,periods,summary:s,revision,history}=data;
      const periodsTable=table('分期对比',['时段','复发 / 复查','复发占比','比实施前（百分点）','工时（人分钟）','实际支出（元）','需核对'],
        periods.map(p=>[
          `<strong>${label(p.period)}</strong><br>${stamp(p.start)}<br>至 ${stamp(p.end)}`,
          text(p.repeated)+' / '+text(p.checked),pct(p.rate),change(p.delta_pp),text(p.work_minutes),amount(p.cost_fen),
          [...p.alerts,...p.gaps].join('、')||states[p.status]
        ]));
      const historyTable=table('登记明细',['版次','时段','复发 / 复查','人分钟','支出（元）','凭证','更正原因','记录时间','登记人','原班次版本'],
        history.map((rec,i)=>{
          const p=rec.data;
          return [i+1,label(p.period),text(p.repeated)+' / '+text(p.checked),text(p.work_minutes),amount(p.cost_fen),
            text(p.evidence),text(p.reason),stamp(rec.at),text(rec.actor),
            `<a href="#/shifts?study=1&audit=1&id=${encodeURIComponent(rec.snapshot)}">${text(rec.digest.slice(0,10))}</a>`];
        }));
      const available=periods.filter(p=>p.status!=='pending');
      const last=available.at(-1);
      if(source==='synthetic'&&last?.status==='recorded'&&last.period<120)
        available.push({period:last.period+1,status:'missing'});
      const first=available.find(p=>p.status==='missing')||last;
      body.innerHTML=`<section class="p14-panel">
        <div class="p14-row"><h2>${text(r.case_id)} · ${text(r.plan_id)} 第 ${r.version} 版</h2>
        <a href="#/shifts?study=1&audit=1&id=${encodeURIComponent(r.id)}&case=${r.index}">核对班次原件</a>
        <button id="follow-export">导出随访 JSON</button></div>
        <p>按时巡查 ${r.on_time} / ${r.planned} 项，累计已查 ${r.checked} 项。计划查全率 ${pct(r.planned_coverage==null?null:r.planned_coverage*100)}，按时查全率 ${pct(r.checked_coverage==null?null:r.checked_coverage*100)}。${r.comparable?'':'原计划违反资源约束，查全率不可比。'}</p>
        <p class="p14-muted">巡查记录截至 ${date(r.as_of)}，发现 ${r.issues} 项，待处理 ${r.pending} 项，失访 ${r.lost} 项。使用北京时间。</p>
        <div class="p14-kpis">
          <div><strong>${s.recorded}</strong>已登记时段（含基线）</div><div><strong>${s.missing}</strong>待补时段</div>
          <div><strong>${s.paired}</strong>复发占比可比较的时段</div><div><strong>${s.alerts}</strong>指标上升的时段</div>
        </div>
        <div id="follow-rows" data-revision="${revision}">${periodsTable}</div>
        <p class="p14-muted">${source==='synthetic'?'模拟时段可跨越当前日期。':''}只比较同一计划范围，复查量和工况也会改变占比。指标上升需核实，不能据此判定模型成效或节省金额。</p>
      </section><section class="p14-panel"><h2>登记或更正时段</h2>
        <p>每次复查最多记一次复发。未知留空，已确认没有才填 0。凭证填脱敏编号，金额按分录入。</p>
        ${available.length?`<form id="follow-form" class="p14-body"><div class="p14-grid">
        <label>时段<select name="period">${available.map(p=>`<option value="${p.period}" ${p===first?'selected':''}>${label(p.period)} · ${states[p.status]}</option>`).join('')}</select></label>
        <label>凭证编号<input name="evidence" maxlength="64" required></label>
        ${fields.map(([name,title])=>`<label>${title}<input name="${name}" inputmode="numeric" pattern="[0-9]{1,11}" maxlength="11"></label>`).join('')}
        </div><p id="follow-window" class="p14-muted"></p>
        <label id="follow-reason">更正原因<input name="reason" maxlength="180"></label>
        <button id="follow-submit" class="primary">登记本期</button><p id="follow-msg" role="status"></p>
        </form>`:'<p>尚无已结束的时段。</p>'}
      </section><section class="p14-panel"><details><summary>查看 ${revision} 版凭证与更正记录</summary>
      <p class="p14-muted">随访摘要 ${text(data.sha256)}</p>${history.length?historyTable:'暂无记录'}</details></section>`;
      q('#follow-export').onclick=()=>save(data);
      const form=q('#follow-form');
      if(!form)return;
      const input=k=>form.elements.namedItem(k);
      const period=input('period'),message=q('#follow-msg');
      function load(){
        const i=Number(period.value),p=periods[i],edit=p?.status==='recorded';
        for(const key of ['evidence',...fields.map(([k])=>k)])input(key).value=p?.[key]??'';
        input('reason').value='';
        input('reason').required=edit;
        q('#follow-reason').style.display=edit?'':'none';
        q('#follow-submit').textContent=edit?'追加更正记录':'登记本期';
        message.textContent='';
        const start=p?.start||last.end;
        const end=p?.end||new Date(Date.parse(start)+30*86400000);
        q('#follow-window').textContent='统计范围 '+date(start)+' 至 '+date(end)+'，不含结束时点。';
      }
      load();
      period.onchange=load;
      form.onsubmit=async e=>{
        e.preventDefault();
        const row={period:Number(period.value),evidence:input('evidence').value.trim()};
        for(const [k] of fields)row[k]=input(k).value===''?null:Number(input(k).value);
        if(input('reason').required)row.reason=input('reason').value.trim();
        lock(true);
        for(const el of form.elements)el.disabled=true;
        message.textContent='正在保存…';
        try{
          const updated=await api(path(),{method:'POST',body:JSON.stringify({source,digest:r.digest,revision,data:row})});
          if(!active())return;
          status.textContent='';
          render(updated);
          q('#follow-msg').textContent=label(row.period)+'已保存，当前第 '+updated.revision+' 版。';
        }catch(err){
          if(active())message.textContent=textError(err)+(err.status===409?' 当前输入已保留，请复制后刷新。':'');
        }finally{
          lock(false);
          for(const el of form.elements)el.disabled=false;
        }
      };
    }
    async function refresh(key,demo=false){
      lock(true);
      status.textContent='正在核对原计划…';
      body.replaceChildren();
      try{
        if(demo){
          const result=await api('/business/study/p10/sample',{method:'POST'});
          key=result.id+'/0';
        }
        const options=await api(base+query);
        if(!active())return;
        select.innerHTML=options.length?options.map(o=>`<option value="${text(o.id+'/'+o.index)}">${text(o.site_id)} · ${text(o.case_id)} · ${text(o.plan_id)} · ${date(o.cutoff)} · ${o.id.slice(0,8)}</option>`).join(''):'<option value="">暂无已执行计划</option>';
        if(!options.length){status.textContent='请先在现场研究登记实际巡查记录。';return;}
        if(options.some(o=>o.id+'/'+o.index===key))select.value=key;
        else if(demo||key){
          select.selectedIndex=-1;
          status.textContent='该计划已更新或无权访问，请在列表中选择最新版本。';return;
        }
        let data=await api(path()+query);
        if(!active())return;
        if(demo&&!data.revision)
          data=await api(path(),{method:'POST',body:JSON.stringify({source,digest:data.reference.digest,revision:0,sample:true})});
        if(!active())return;
        status.textContent=demo?'已打开原模拟班次，已登记的资料不会被覆盖。':'';
        render(data);
      }catch(e){if(active())status.textContent=textError(e);}
      finally{lock(false);}
    }
    select.onchange=()=>refresh(select.value);
    q('#follow-refresh').onclick=()=>refresh(select.value);
    if(q('#follow-demo'))q('#follow-demo').onclick=()=>refresh('',true);
    await refresh(params.id?params.id+'/'+(params.case||0):'');
  }
  return {mount};
})();
