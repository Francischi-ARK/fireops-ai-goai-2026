(() => {
  'use strict';

  const base='/business/p15/results';
  const kinds={note:'研究说明',pressure:'低压预测',shift:'班次排程',workbook:'业务表'};
  const approaches={extend:'深化原方案',challenge:'提出反例',replace:'改用其他方法'};
  const labels={submit:'提交',score:'同卷复算',approve:'通过复核',return:'退回补充',rollback:'切换采用版',withdraw:'撤回采用'};
  const questions=[
    ['baseline','原方案打算怎么做',400],['method','你的做法和判断依据',800],
    ['finding','发现了什么，建议怎么改',800],['limitation','还有哪些限制或反例',400]
  ];
  const examples={
    P:['两班按相同人分钟比较优先区覆盖。','保留相同必办项，查一项遗漏是否影响整区。','只查一项不代表该区都查到，须逐项核对。','两班只验证流程，不能估计全年效果。'],
    E:['按单位成本选择维修或更换。','先看同一设备两次复测是否可比，再列修换成本。','工况不同时不能仅凭两次读数判断改善。','缺少同工况复测时，先请工程人员复核。'],
    R:['用截止前 128 分钟压力判断随后一小时是否出现低压。','对照短时波动与持续低压，分别核对漏报。','短时事件的漏报可能被总体命中率掩盖。','合成窗口只用于演练，尚不能证明现场精度。'],
    S:['在相同人分钟下优先查高风险区域。','手排列出人员到岗时间与资质约束。','总工时够用时也可能因窗口重叠无法排完。','还需核实真实班表和行走时间。'],
    C:['按 V3.1 对照 SDG 8、9、12 八项子目标。','以一次维修为例，分别核对必办项执行、功能复测和备件净领用。','模拟工单只有候选方案，缺实际执行和复测，不能确认安全改善或功能恢复。','八项逐项记录缺口。情景估算与现场实测分列，不能从采购额推断减排。']
  };
  const sample={
    note:['按单价比较修理和更换。','加入交期和停工时间，试算两种交付条件。','交期延长时，采购价格低的方案未必总成本低。','只有演练假设，还缺同一设备的配对报价。'],
    pressure:['按既有规则预警。','用历史窗口的中位数趋势作对照。','比较误报和漏报，单看误报可能漏掉更多异常。','合成窗口只检验流程，尚未用现场数据验证。'],
    shift:['按原有计划选排。','扣除必做项后，先安排耗时短的任务。','比较相同资源下的查全率，并核对未排到的任务。','两个合成班次只有一个独立事件。']
  };
  const options=items=>Object.entries(items).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
  const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'});
  const percent=n=>n==null?'缺少分母':(100*n).toFixed(1)+'%';

  function metrics(score,esc){
    const [b,c]=score.methods, pressure=Object.hasOwn(b.common,'fp');
    const lines=pressure
      ? [['误报次数',b.common.fp,c.common.fp],['漏报次数',b.common.fn,c.common.fn],
         ['持续低压漏报',b.common.sustained_fn,c.common.sustained_fn]]
      : [['共同平均查全率',percent(b.common.mean),percent(c.common.mean)],
         ['不可行班次（全部）',b.infeasible,c.infeasible]];
    lines.push(['拒判（各自统计）',b.abstained,c.abstained]);
    return `<div class="r15-score">
      <strong>同卷复算 · 共同可评 ${score.common} / ${score.total}</strong>
      <div class="p14-scroll" tabindex="0" role="region" aria-label="同卷复算结果">
        <table><thead><tr><th>指标</th><th>基线 ${esc(b.version)}</th><th>候选 ${esc(c.version)}</th></tr></thead>
        <tbody>${lines.map(row=>`<tr>${row.map(text=>`<td>${text}</td>`).join('')}</tr>`).join('')}</tbody></table>
      </div>
      <p>${pressure?`共同窗口有 ${b.common.positive} 个阳性、${b.common.negative} 个阴性。另查全部可评窗口，新增持续漏报 ${c.lost_sustained} 次、持续低压拒判 ${c.refused_sustained} 次。`:
        `独立事件 ${score.independent_events??'未知'} 个。${c.uncertainty.interval?'查全率差的 95% 区间为 '+c.uncertainty.interval.map(v=>v.toFixed(2)).join(' 至 ')+' 个百分点。':esc(c.uncertainty.unavailable||'无法估计区间')}`}</p>
      ${score.common?'':'<p class="p14-warn">缺少共同样本，不能通过复核。请退回补充。</p>'}
      <small>复算摘要 <samp>${esc(score.sha256)}</samp></small></div>`;
  }

  function show(info,esc){
    return `<strong>${approaches[info.approach]} · ${kinds[info.kind]}${info.sample?' · 内置演练':''}</strong>
      <dl>${questions.map(([k,label])=>`<dt>${label}</dt><dd>${esc(info[k])}</dd>`).join('')}
        <dt>证据代号</dt><dd>${esc(info.evidence)}</dd>
        ${info.quality?`<dt>验收回执</dt><dd><samp>${esc(info.quality)}</samp></dd>`:''}
        ${info.answer_sha256?`<dt>方法及提交编号</dt><dd>${esc(info.method_version)} · ${esc(info.submission_id)} · ${info.count} 条</dd>
          <dt>试卷摘要</dt><dd><samp>${esc(info.task_sha256)}</samp></dd>
          <dt>答卷摘要</dt><dd><samp>${esc(info.answer_sha256)}</samp></dd>`:''}</dl>`;
  }

  function editor(field,receipts,esc,previous){
    return `<form id="r15-edit" class="p14-panel">
      <div class="p14-row p14-toolbar"><h3>提交新版本</h3>
        ${field?'':`<div class="p14-row">${['note','pressure','shift'].map(k=>
          `<button id="r15-try-${k}" type="button">${k==='note'?'无代码':kinds[k]}示例</button>`).join('')}</div>`}
      </div>
      ${previous?`<div class="p14-row"><button id="r15-revise" type="button">沿用第 ${previous.revision} 版说明</button><small>请重新填写证据代号。答卷和验收回执须重新选择。</small></div>`:''}
      <p class="p14-muted">表格、访谈和方案都可交研究说明。原件放在授权目录，只写脱敏摘要和证据代号。</p>
      <div class="p14-grid">
        <label>研究路径<select name="approach">${options(approaches)}</select></label>
        <label>成果类型<select name="kind">${options({note:'研究说明（无需代码）',pressure:'低压预测答卷',shift:'班次排程答卷'})}</select></label>
        <label>证据代号<input name="evidence" maxlength="64" placeholder="例如 DOC-01" required></label>
      </div>
      ${field?`<label>已验收的现场批次<select name="quality" required><option value="">选择有效回执</option>${receipts.map(r=>
        `<option value="${esc(r.digest)}">${esc(kinds[r.kind])} · ${esc(r.key)} · ${esc(r.digest.slice(0,12))}</option>`).join('')}</select></label>
        <p>${receipts.length?'算法须使用同一批的回执。':'尚无可用回执。'}<a href="#/shifts?research=quality&source=field">查看数据验收</a></p>`:''}
      <div class="r15-questions">${questions.map(([key,title,len])=>`<label>${title}<textarea name="${key}" maxlength="${len}" required></textarea></label>`).join('')}</div>
      <div id="r15-answer" hidden><label>匿名答卷 JSON<input name="answer" type="file" accept=".json"></label>
        <small>只交匿名预测或选排结果。平台保存答卷供指定复核人复算，不接收代码或底稿。</small></div>
      <p id="r15-sample" hidden>本次使用内置合成答卷。要上传自己的答卷，请重新选择成果类型。</p>
      <div><button class="primary" id="r15-submit" type="submit" ${field&&!receipts.length?'disabled':''}>提交复核</button></div>
    </form>`;
  }

  function review(state,info,score){
    const needScore=info&&info.kind!=='note'&&!score;
    const targets=state.approved.filter(n=>n!==state.active);
    if(!info&&!state.active&&!targets.length)return '';
    return `<section class="p14-panel">
      <h3>${info?'复核第 '+state.pending+' 版':'管理已通过的版本'}</h3>
      ${needScore?`<form id="r15-score-form">
        ${info.sample?'<p>系统将用内置的合成底稿复算。</p>':`<div class="p14-grid">
          <label>${info.kind==='pressure'?'P13 离线报告':'P10 完整归档'}<input type="file" name="reference" required accept=".json"></label>
          <label>主持底稿 host.json<input type="file" name="host" required accept=".json"></label></div>
          <small>两份文件只用于本次复算，合计不超过 48 MB。复核前请核对试卷及答卷摘要。</small>`}
        <div><button id="r15-score" class="primary" type="submit">复算已提交答卷</button></div></form>`:''}
      <form id="r15-decision">
        <label>复核意见或变更原因<textarea id="r15-reason" name="reason" required maxlength="400"></textarea></label>
        <div class="p14-row">
        ${info?`<button id="r15-approve" value="approve" type="submit" class="primary" ${needScore||(score&&!score.common)?'disabled':''}>通过并采用研究版</button>
          <button id="r15-return" value="return" type="submit">退回补充</button>`:`
          ${targets.length?`<label>已通过的提交<select id="r15-target">${targets.map(n=>`<option value="${n}">第 ${n} 版</option>`).join('')}</select></label>
            <button type="submit" id="r15-rollback" value="rollback">切换到所选版本</button>`:''}
          ${state.active?'<button type="submit" id="r15-withdraw" value="withdraw">撤回采用</button>':''}`}
        </div>
      </form>
    </section>`;
  }

  // Preserve JSON number tokens for P13 hash comparisons, including 1.0 vs 1.
  async function payload(data,files){
    if(!files.length)return JSON.stringify(data);
    if(files.reduce((n,f)=>n+f.files[0].size,0)>48000000)throw {detail:'原件合计超过 48 MB。'};
    const parts=await Promise.all(files.map(async f=>{
      const txt=new TextDecoder('utf-8',{fatal:true}).decode(await f.files[0].arrayBuffer());
      JSON.parse(txt);
      return JSON.stringify(f.name)+':'+txt;
    }));
    return JSON.stringify(data).slice(0,-1)+','+parts.join(',')+'}';
  }

  async function mount({api,root,source,esc,active,params}){
    const field=source==='field',url=code=>base+(code?'/'+encodeURIComponent(code):'')+'?source='+source;
    const q=s=>root.querySelector(s),tasks=code=>esc(routeHash('shifts',{research:'tasks',source,task:code}));
    let serial=0, dirty=false, busy=false;
    const wanted=params.task||params.code;
    root.innerHTML=`<section class="p14-panel">
      <div class="p14-row p14-toolbar"><h2>研究成果</h2>
        <div class="p14-row"><button id="r15-refresh">刷新</button><button id="r15-export" disabled>导出复核记录</button></div>
      </div>
      <p>先说清要解决的问题。你可以保留原方法、用反例质疑它，或重新设计。通过复核只更新组内研究版本，平台模型保持不变。</p>
      <label id="r15-choice">已认领的任务<select id="r15-task"></select></label>
      <p id="r15-task-note"></p>
    </section><div id="r15-body"></div>
    <p id="r15-error" role="alert"></p><p id="r15-state" role="status"></p>`;
    const select=q('#r15-task'),body=q('#r15-body'),alert=q('#r15-error'),status=q('#r15-state');
    const download=q('#r15-export');
    const warn=(e)=>{alert.textContent=typeof e.detail==='string'?e.detail:'未完成。请核对 UTF-8 JSON 文件和服务连接。';};
    function lock(value){
      busy=value;select.disabled=value;q('#r15-refresh').disabled=value;
      download.disabled=value||!download.onclick;
      const panel=q('#r15-controls');
      if(panel)panel.disabled=value;
    }
    function allowDiscard(){return !dirty||window.confirm('将清空尚未提交的内容，继续吗？');}
    async function load(code,msg=''){
      const token=++serial;
      lock(true);alert.textContent='';status.textContent='正在读取…';
      download.onclick=null;
      try{
        const board=await api(url());
        if(!active()||token!==serial)return;
        const list=board.tasks,task=list.find(t=>t.code===code)||(!code&&(list.find(t=>t.pending&&t.reviewer===board.me)||
          list.find(t=>t.assignee===board.me)||list[0]));
        let state,receipts=[];
        if(task){
          state=await api(url(task.code));
          if(field&&!state.pending&&board.me===task.assignee){
            receipts=(await api('/business/p15/quality?source=field')).receipts.filter(r=>r.valid);
          }
        }
        if(!active()||token!==serial)return;
        dirty=false;status.textContent=msg;
        const note=q('#r15-task-note');
        q('#r15-choice').hidden=!list.length;
        select.innerHTML=(!task?'<option value="">选择任务</option>':'')+list.map(t=>
          `<option value="${esc(t.code)}">${esc(t.code)} · ${t.pending?'待复核':t.active?'已有通过记录':'待提交'} · ${esc(t.goal.split('\n')[0])}</option>`).join('');
        select.value=task?.code||'';
        select.onchange=()=>{
          if(!allowDiscard())select.value=task?.code||'';
          else load(select.value);
        };
        if(!task){
          note.innerHTML=`${code?'该任务尚未认领，请先确认负责人和复核人。':'目前还没有人认领任务。'} <a href="${tasks(code)}">前往研究任务</a>`;
          body.replaceChildren();return;
        }
        note.innerHTML=`${esc(task.goal)}<br>提交人 ${esc(task.assignee)} · 复核人 ${esc(task.reviewer)}${board.preview?'（单人模拟）':''} · <a href="${tasks(task.code)}">查看任务</a>`;
        render(task,board,state,receipts);
      }catch(e){
        if(active()&&token===serial){
          status.textContent='';warn(e);
          if(body.dataset.task)select.value=body.dataset.task;
        }
      }finally{if(active()&&token===serial)lock(false);}
    }
    function render(task,board,state,receipts){
      const {history,revision,pending,active:adopted}=state;
      const previous=history.findLast(h=>h.submission),latest=pending||adopted||previous?.revision;
      const info=latest&&history[latest-1].submission,score=latest&&history[latest]?.score;
      const assigned=board.me===task.assignee,reviewer=board.me===task.reviewer;
      body.dataset.task=task.code;
      body.innerHTML=`<div id="r15-tip" data-revision="${revision}" class="p14-row">
        <strong>${pending?'第 '+pending+' 版待复核':revision?'复核已结束':'尚未提交'}</strong>
        ${adopted?`<span class="p14-badge">${state.active_valid?'采用第 '+adopted+' 版':'第 '+adopted+' 版依据已失效'}</span>`:'<small>尚未采用任何研究版</small>'}
        <small>记录 ${revision} 条 · 版本号按提交时的记录编号排列</small>
      </div>
      ${state.active_valid===false?'<p class="p14-warn">已采用版仅保留历史记录。请停止引用，核对授权与批次后重新提交。</p>':''}
      ${history.at(-1)?.reason?`<p>最近一次${labels[history.at(-1).action]} · ${esc(history.at(-1).reason)}</p>`:''}
      ${info?`<section id="r15-summary" class="p14-panel">
        <h3>${pending?'待复核':adopted?(state.active_valid?'已通过':'依据已失效，仅供追溯'):'最近提交'} · 第 ${latest} 版</h3>
        ${show(info,esc)}${score?metrics(score,esc):''}</section>`:''}
      <fieldset id="r15-controls">
        ${reviewer?review(state,pending&&info,score):pending?'<p>等待指定复核人处理本版。需要修改时，请联系复核人退回。</p>':''}
        ${assigned&&!pending?editor(field,receipts,esc,previous):''}
      </fieldset>
      ${revision?`<section class="p14-panel"><h3>版本记录</h3>
        ${[...history].reverse().map(h=>`<details><summary>${h.revision} · ${labels[h.action]}第 ${h.version} 版 · ${esc(h.actor)} · ${date(h.at)}</summary>
          ${h.submission?show(h.submission,esc):h.score?metrics(h.score,esc):`<p>${esc(h.reason)}</p>`}</details>`).join('')}</section>`:''}`;
      download.textContent=state.active_valid===false?'导出失效记录':'导出复核记录';
      if(revision)download.onclick=async()=>{
        if(busy)return;
        lock(true);alert.textContent='';status.textContent='正在核对记录与验收依据…';
        try{
          // Revoking a receipt does not change the research revision.
          const fresh=await api(url(task.code),{cache:'no-store'});
          if(!active())return;
          if(fresh.code!==task.code||fresh.source!==source||fresh.revision!==revision||
              fresh.active!==adopted||fresh.pending!==pending||fresh.active_valid!==state.active_valid){
            const reason=fresh.revision===revision&&fresh.active_valid===false?'依据已失效':'记录已更新';
            q('#r15-tip').textContent=reason+'，请刷新后核对。';
            q('#r15-summary h3').textContent='旧记录，仅供追溯 · 第 '+latest+' 版';
            download.onclick=null;
            alert.textContent=reason+'，未导出。请先保存草稿，刷新后再核对。';
            alert.scrollIntoView({block:'nearest'});
            return;
          }
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([JSON.stringify(fresh,null,2)],{type:'application/json'}));
          link.download=`研究复核-${source}-${task.code}-${revision}${fresh.active_valid===false?'-已失效':''}.json`;
          link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
        }catch{
          if(active()){
            alert.textContent='无法核对最新记录，未导出。请检查登录和连接后重试。';
            alert.scrollIntoView({block:'nearest'});
          }
        }finally{
          if(active()){status.textContent='';lock(false);}
        }
      };
      const controls=q('#r15-controls');
      controls.oninput=()=>{dirty=true;};
      async function send(data,files=[]){
        if(busy)return;
        lock(true);status.textContent='正在核对…';alert.textContent='';
        try{
          const raw=await payload({...data,revision},files);
          if(!active())return;
          const saved=await api(url(task.code),{method:'POST',body:raw});
          if(!active())return;
          dirty=false;
          await load(task.code,`${labels[data.action]}已记录 · 编号 ${saved.revision}。`);
        }catch(e){
          if(active()){warn(e);status.textContent='';alert.scrollIntoView({block:'nearest'});lock(false);}
        }
      }
      const edit=q('#r15-edit'),decision=q('#r15-decision'),scoring=q('#r15-score-form');
      if(edit){
        const f=edit.elements;
        let sampleKind=false;
        function pick(k,example){
          sampleKind=example&&k!=='note';
          f.kind.value=k;f.answer.value='';f.answer.required=k!=='note'&&!example;
          q('#r15-answer').hidden=!f.answer.required;q('#r15-sample').hidden=!sampleKind;
        }
        f.kind.onchange=()=>pick(f.kind.value,false);
        if(previous)q('#r15-revise').onclick=()=>{
          if(!allowDiscard())return;
          const row=previous.submission;
          edit.reset();pick(row.kind,false);dirty=true;f.approach.value=row.approach;
          for(const [key] of questions)f.namedItem(key).value=row[key];
          f.evidence.focus();
        };
        if(!field)for(const [k,values] of Object.entries(sample)){
          q('#r15-try-'+k).onclick=()=>{
            if(!allowDiscard())return;
            pick(k,true);dirty=true;f.approach.value=k==='note'?'challenge':'replace';
            f.evidence.value='DEMO-'+k;
            const text=k==='note'&&/^[PERSC]0[1-3]$/.test(task.code)?examples[task.code[0]]:values;
            questions.forEach(([name],i)=>{f.namedItem(name).value=text[i];});
          };
        }
        edit.onsubmit=e=>{
          e.preventDefault();
          const fields=Object.fromEntries(new FormData(edit));
          delete fields.answer;
          send({...fields,action:'submit',sample:sampleKind},f.answer.required?[f.answer]:[]);
        };
      }
      if(scoring)scoring.onsubmit=e=>{
        e.preventDefault();send({action:'score'},[...scoring.querySelectorAll('input[type=file]')]);
      };
      if(decision)decision.onsubmit=e=>{
        e.preventDefault();
        const action=e.submitter?.value;
        if(!action)return;
        if(edit&&questions.some(([name])=>edit.elements.namedItem(name).value)&&!allowDiscard())return;
        send({action,reason:q('#r15-reason').value,...(action==='rollback'?{target:Number(q('#r15-target').value)}:{})});
      };
    }
    q('#r15-refresh').onclick=()=>{if(allowDiscard())load(select.value||wanted);};
    await load(wanted);
  }
  window.FireOpsP15Results={mount};
})();
