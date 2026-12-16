(() => {
  'use strict';
  const base='/business/model-lab';
  const labels={B:'基础',A:'作业',H:'隐患',F:'保障受损',AH:'作业 × 隐患',AF:'作业 × 受损',HF:'隐患 × 受损',medium:'中风险起点',high:'高风险起点'};
  const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
  const num=n=>n==null?'—':Number(n.toFixed(4));
  function mount({root,api,esc,active,params}) {
    const $=s=>root.querySelector(s);
    const ctx=FireOpsShifts.context(params);
    const back=esc(FireOpsShifts.back(params));
    const scope=['ent-002','ent-005','unknown'].includes(params.scope)?params.scope:'ent-005';
    let result,csv,tab=params.tab==='pdm'?'pdm':'decision',busy=false;
    const table=(titles,rows)=>`<div class="ml-scroll"><table><thead><tr>${titles.map(t=>`<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(String(v??'—'))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    function decision(d){
      return `<section><h2>同样的 60 分钟，哪种安排能查全重点车间？</h2>
      <p>交接占 20 分钟。M0 按四项权重打分，M1 另计有关联的叠加风险。贪心法先选高分车间，枚举法比较所有可行组合的总分。</p>
      ${table(['评分','排程','查全重点车间','漏项场景','覆盖率'],d.metrics.map(m=>[m.model,m.solver==='optimal'?'枚举':'贪心',`${m.hits} / ${m.total}`,m.misses,pct(m.coverage)]))}
      <p>${d.case_count} 个模拟场景中，${d.abstained} 个因供水范围不可靠而不排序。其余以预设重点车间为准，涂装须同时安排 W-16 和 H-09。样本含同一事件的不同时间点，覆盖率不能代表现场准确率。</p></section>
      <section><h2>逐个核对排程</h2>${table(['时点','参考依据','M0 枚举','M1 枚举','M1 漏项'],d.cases.map(c=>[c.at,c.reason,...['M0','M1'].map(m=>c.abstained?'暂不排序':c.plans[m].optimal.task_ids.join(' · ')),c.abstained?'—':c.plans.M1.optimal.missing_tasks.join(' · ')||'无']))}</section>
      <section><h2>试调权重与分级阈值</h2><p>前四项合计为 1。阈值只改变风险等级。修改仅对本次实验生效，导出以最后一次成功复算为准。</p>
      <form><div class="ml-fields">${Object.entries(d.parameters).map(([k,v])=>`<label>${labels[k]}<input name="${k}" type="number" min="0" max="${k.length>2?4:1}" step="any" required value="${v}"></label>`).join('')}</div>
      <button id="ml-run" class="sh-primary">复算决策</button> <button type="button" id="ml-reset">恢复默认参数</button></form>
      <details><summary>敏感性分析 · 每次调整一项 ±0.05</summary><p>其余基础权重按比例调整，跳过无效组合。与上表的 M1 枚举结果比较。</p>${table(['调整项','试验值','排程变化场景','车间等级变化次数','覆盖率'],d.sensitivity.map(s=>[labels[s.parameter],num(s.value),`${s.changed} / ${s.total}`,s.level_changes,pct(s.coverage)]))}</details></section>`;
    }
    function maintenance(p){
      const s=p.reliability;
      const outcomes={tp:'命中',fp:'误报',fn:'漏报',tn:'正常',excluded_active:'已低压'};
      return `<section><h2>供水压力回测 · ${p.window_count} 个窗口</h2><p>用连续 128 分钟读数预测后 ${p.horizon} 分钟。以低于 ${p.threshold} MPa 为实验越界条件。起点已低压的窗口不计新预警。${esc(p.timesfm.reason)}</p>
      ${result.source==='sample' && p.timesfm.status==='replayed'?`<p><a id="ml-p0" href="${esc(routeHash('shifts',{p0:1,scope,...ctx}))}">查看 P-01 05:07 预测对应的检查与维护安排 →</a></p>`:''}
      ${p.models.length?table(['方法','命中','误报','漏报','正常','已低压','误报率','漏报率','平均提前 / 分'],p.models.map(m=>[m.name,m.tp,m.fp,m.fn,m.tn,m.excluded_active,pct(m.false_alarm_rate),pct(m.miss_rate),num(m.lead_minutes)])):'没有完整窗口，请检查时间连续性和读数入库时间。'}
      <p>误报率按实际正常窗口计算，漏报率按实际越界窗口计算。提前量只看命中窗口，从发出预测到首次实际越界。无可用分母时显示 —。</p>
      ${p.models.length?table(['方法','平均绝对误差 / MPa','均方根误差 / MPa','区间覆盖率','平均区间宽度 / MPa'],p.models.map(m=>[m.name,num(m.mae),num(m.rmse),pct(m.picp),num(m.width)])):''}
      <p>基线区间取历史绝对误差的第 80 百分位作为半宽。TimesFM 采用第 10 至 90 分位区间。覆盖率是实际读数落入区间的比例，不是设备故障概率。</p>
      ${p.models.map(m=>`<details><summary>${esc(m.name)} · 逐窗查看首次越界</summary>${table(['设备','预测时点','预测第几分钟','实际第几分钟','判定'],m.windows.map(w=>[w.asset_id,w.cutoff,w.predicted_minute,w.actual_minute,outcomes[w.outcome]]))}</details>`).join('')}</section>
      <section><h2>故障到复测</h2>${table(['故障','复测通过','未关闭','复测失败次数','已关闭平均用时 / 分'],[[s.fault_count,s.closed_count,s.open_count,s.failed_retests,num(s.mean_restore_minutes)]])}<p>${esc(p.reliability.reason)}${esc(p.risk.reason)}</p></section>
      <section><h2>更换设备样本</h2><p>${result.source==='sample'?'内置样本 · 两台设备共用错时脚本':'导入样本'} · ${result.record_count} 条记录 · 指纹 ${result.sha256.slice(0,12)}…</p><p>只接受标记为 synthetic 的 UTF-8 CSV。导入只更新压力和维修分析，不改变班次案例。刷新后恢复内置样本。</p><a id="ml-sample" href="/api${base}/sample.csv" download>下载样本 CSV</a> <label>导入并复算 <input type="file" id="ml-file" accept=".csv"></label></section>`;
    }
    function draw(message=''){
      root.innerHTML=`<div class="ml"><header class="sh-head sh-between"><div><div class="sh-kicker">星澜工厂　/　合成数据实验</div><h1>模型验证</h1></div><div class="sh-actions"><a id="ml-retrieval" href="${esc(routeHash('shifts',{retrieval:1,tab,scope,...ctx}))}">多跳证据对照</a><a href="${esc(routeHash('shifts',{field:1,...ctx}))}">导入现场数据并独立验证</a><button id="ml-export">导出结果 JSON</button><a href="${back}">返回班次计划</a></div></header>
      <div class="ml-nav"><button id="ml-decision" aria-pressed="${tab==='decision'}">班次决策</button><button id="ml-pdm" aria-pressed="${tab==='pdm'}">预测性维护</button></div><div role="status" id="ml-status">${esc(message)}</div>
      ${tab==='decision'?decision(result.decision):maintenance(result.pdm)}</div>`;
      for(const name of ['decision','pdm']) $('#ml-'+name).onclick=()=>{if(!busy && tab!==name){tab=name;history.replaceState(history.state,'',routeHash('shifts',{lab:1,tab,scope,...ctx}));draw();}};
      $('#ml-export').onclick=()=>{
        const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'}));
        a.download=`fireops-lab-${result.sha256.slice(0,12)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      };
      if(tab==='decision'){
        $('.ml form').onsubmit=e=>{e.preventDefault();run(Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)])));};
        $('#ml-reset').onclick=()=>run({});
      }else $('#ml-file').onchange=e=>{if(e.target.files.length)run(result.decision.parameters,e.target.files[0]);};
    }
    async function run(parameters,file){
      if(busy)return;
      busy=true;
      if(result){$('#ml-status').textContent='正在复算…';root.querySelectorAll('.ml input,.ml button').forEach(el=>el.disabled=true);}
      else root.textContent='正在读取模拟数据…';
      try{
        if(file?.size>2000000)throw new Error('文件超过 2 MB。');
        const next=file?new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()):csv;
        const data=await api(base,parameters?{method:'POST',body:JSON.stringify({parameters,csv:next})}:{});
        if(!active())return;
        result=data;csv=next;draw(file?'已导入并复算':parameters?'已复算':'');
      }catch(e){
        if(!active())return;
        const msg='复算失败：'+(typeof e.detail==='string'?e.detail:e.message);
        if(!result)root.innerHTML=`${esc(msg)} <a href="${back}">返回班次计划</a>`;
        else {$('#ml-status').textContent=msg+' 仍显示上次结果。';if($('#ml-file'))$('#ml-file').value='';root.querySelectorAll('.ml input,.ml button').forEach(el=>el.disabled=false);}
      }finally{busy=false;}
    }
    return run();
  }
  window.FireOpsLab={mount};
})();
