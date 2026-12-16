(() => {
  'use strict';
  const names={pressure:'低压随访',shift:'班次评审',workbook:'业务五表'};
  const units={pressure:'窗',shift:'班',workbook:'行'};
  const actions={accept:'通过',return:'退回补充',revoke:'撤销通过'};
  const clock=t=>new Date(t).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'});
  const status=r=>r.stale?'版本已变':r.valid?'验收通过':r.decision==='accept'?'演练通过':
    actions[r.decision]||(!r.report.can_review?'需补资料':'待复核');
  const exportRow=r=>{
    const a=document.createElement('a');
    a.download=`数据验收-${r.source}-${r.digest.slice(0,10)}.json`;
    a.href=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };

  async function mount({root,api,esc,active,source}){
    const endpoint='/business/p15/quality',url=(path='')=>endpoint+path+'?source='+source;
    const field=source==='field';
    const q=selector=>root.querySelector(selector);
    const post=(path,data)=>api(path,{method:'POST',...(data?{body:JSON.stringify(data)}:{})});
    let board=await api(url()),chosen=null,busy=false;
    if(!active())return;
    root.innerHTML=`<section class="p14-panel">
      <div class="p14-row p14-toolbar"><h2>数据验收</h2>
        <div class="p14-row">${field?'':'<button id="q15-demo" class="primary">打开两班演练</button><button id="q15-pressure">查看低压样例</button>'}
          <button id="q15-refresh">刷新</button></div>
      </div>
      <p>${field?'先选已保存的资料，按场所和批号核对授权与份数。生成回执后，由另一位设施成员查验凭证。':
        '合成演练仅用于熟悉流程。低压样例只读，两班演练会保存一份可复核的合成回执。'}</p>
      <div class="p14-row"><a href="#/shifts?research=collection&amp;source=${source}">数据采集</a>
        <a href="#/shifts?operational=1">五表对账</a><a href="#/shifts?cohort=1">试点清单</a>
        <a href="#/shifts?research=results&amp;source=${source}">研究成果</a>
      </div>
      <div id="q15-pick"></div>
      <p id="q15-status" role="status"></p>
    </section>
    <section class="p14-panel" id="q15-history">
      <div class="p14-row p14-toolbar"><h2>验收记录</h2><small id="q15-count"></small></div>
      <div id="q15-records"></div>
      <div id="q15-detail"></div>
    </section>`;
    const message=(text,error=false)=>{
      q('#q15-status').classList.toggle('p14-warn',error);
      q('#q15-status').textContent=text;
    };
    const label=(kind,site,batch)=>`${names[kind]} · ${esc(site||'无场所')} / ${esc(batch||'').slice(0,12)}`;
    function pick(){
      const inputs=board.candidates;
      const current=q('#q15-file')?.value;
      q('#q15-pick').innerHTML=inputs.length?
        `<div class="p14-row"><label>待检查的已存版本<select id="q15-file">
          ${inputs.map(r=>`<option value="${esc(r.key)}" ${r.key===current?'selected':''}>${label(r.kind,r.site_id,r.batch_id)} · ${clock(r.saved_at)}</option>`).join('')}
        </select></label><button id="q15-check" class="primary">检查并生成回执</button></div>
        <p id="q15-batch" class="p14-muted"></p>`:
        '<p class="p14-muted">还没有可验资料。可以保存本人的五表对账、班次版本，或完成低压试点随访。</p>';
      if(!inputs.length)return;
      const input=()=>inputs.find(r=>r.key===q('#q15-file').value);
      const describe=()=>{
        const r=input();
        q('#q15-batch').textContent=`场所 ${r.site_id||'待补'} · 采集批号 ${r.batch_id}。`+
          (r.kind==='workbook'?'仅保存人可发起检查，团队可见汇总回执。':
            r.kind==='pressure'?'按该批号登记压力历史和压力随访，单位为窗。':'按该批号登记原始计划和独立评审，单位为班。');
      };
      describe();
      q('#q15-file').onchange=describe;
      q('#q15-check').onclick=()=>run(()=>check(input()),'检查完成，已定位到对应回执。');
    }

    const list=items=>items.length?`<ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
    function summarize(r,kind){
      const tally=Object.entries(r.exclusions).map(([name,n])=>`${name} · ${n} ${units[kind]}`);
      return `<div class="p14-kpis">
        <span>可用率<strong>${r.score==null?'待核':r.score+'%'}</strong></span>
        <span>可用 / 总${units[kind]}数<strong>${r.usable} / ${r.total}</strong></span>
        ${r.groups==null?'':`<span>独立${kind==='shift'?'事件':'设备'}<strong>${r.groups}</strong></span>`}
        <span>排除或待核<strong>${r.total-r.usable} ${units[kind]}</strong></span>
      </div>
      <p class="p14-muted">可用率按本批可用数量除以总数计算。模型准确率与现场成效需另行验证。</p>
      ${r.blockers.length?`<div class="p14-warn"><strong>先补齐以下资料</strong>${list(r.blockers)}</div>`:''}
      ${tally.length?`<div><strong>排除或待核原因</strong>${list(tally)}</div>`:''}
      <div><strong>核对结果与使用范围</strong>${list([...r.checks,...r.notes])}</div>`;
    }
    function detail(item){
      const panel=q('#q15-detail');
      if(!item){
        panel.innerHTML='<p class="p14-muted">还没有回执。检查完成后，这里会列出可用数量、待补资料和复核记录。</p>';
        return;
      }
      const r=item.report,decision=item.decision;
      const peer=board.preview||board.me!==item.actor;
      const choices=decision==='accept'?['revoke']:decision==='pending'&&peer&&!item.stale?
        [...(r.can_review?['accept']:[]),'return']:[];
      const tip=item.stale?'原件或采集登记已变化，旧回执失效。请按最新版本重新检查。':
        item.valid?'本批可用于关联现场研究成果。引用前，系统会再次核对授权与版本。':
        decision==='pending'&&!peer?'请另一位设施成员复核该回执。':
        decision==='pending'&&r.can_review?'请核对资料来源、分组与缺项，再决定是否通过。':
        decision==='accept'?'合成演练通过，不能用于现场研究成果。':'请核对资料后重新检查。';
      panel.innerHTML=`<div class="p14-row p14-toolbar"><strong>${names[item.kind]} · ${status(item)}</strong>
        <button id="q15-export">导出汇总回执</button></div>
        <p class="${item.stale?'p14-warn':'p14-muted'}">${tip}</p>
        <p>${esc(r.site_id||'无场所')} · 采集批号 ${esc(r.batch_id)}<br>
          ${esc(item.actor)} 于 ${clock(item.saved_at)} 提交</p>
        ${summarize(r,item.kind)}
        ${field?`<div><strong>采集登记版本</strong>${list(Object.entries(r.expected).map(([k,v])=>
          `${k} · 须核 ${v} ${units[item.kind]} · ${r.authorization[k]?'第 '+r.authorization[k]+' 版':'未登记'}`))}</div>`:''}
        <label>回执指纹 · 用于关联研究成果<input id="q15-digest" value="${esc(item.digest)}" readonly></label>
        ${item.reviews.length?`<div><strong>复核记录</strong>${list(item.reviews.map(e=>
          `${clock(e.saved_at)} · ${e.actor} · ${actions[e.decision]} · ${e.reason}`))}</div>`:''}
        ${choices.length?`<div class="p14-row">
          ${choices.map(k=>`<button data-q15="${k}" class="${k==='accept'?'primary':''}">${actions[k]}</button>`).join('')}
          ${board.preview?'<small>本机预览可由同一账号演练复核</small>':''}</div>
          <div id="q15-confirm"></div>`:''}`;
      q('#q15-export').onclick=()=>download(item);
      q('#q15-digest').onclick=e=>e.target.select();
      panel.querySelectorAll('[data-q15]').forEach(b=>b.onclick=()=>{
        const decision=b.dataset.q15;
        const reasons={accept:{'EVIDENCE-OK':'已核对原件与授权','DEMO-OK':'已核对演练结果'},
          return:{'MISSING':'资料缺失','SCOPE':'范围或分组不符','GRANT':'待核授权','VERSION':'版本或份数有误'},
          revoke:{'REVOKED':'授权已撤回','CORRECTION':'来源或结论需更正'}}[decision];
        q('#q15-confirm').innerHTML=`<div class="p14-row"><label>复核依据<select id="q15-reason">
          ${Object.entries(reasons).filter(([k])=>decision!=='accept'||k===(field?'EVIDENCE-OK':'DEMO-OK'))
            .map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}
          </select></label><button id="q15-send" class="primary">确认${actions[decision]}</button>
          <button id="q15-cancel">取消</button></div>
          ${decision==='revoke'?'<p class="p14-warn">撤销后，依赖该回执的研究成果将失去可用资格。</p>':''}`;
        q('#q15-cancel').onclick=()=>{q('#q15-confirm').replaceChildren();};
        q('#q15-send').onclick=()=>run(()=>post(url('/review'),{digest:item.digest,
          decision,reason:q('#q15-reason').value}),'复核记录已保存。');
      });
    }
    function draw(){
      pick();
      const rows=board.receipts;
      chosen=rows.find(r=>r.digest===chosen)?.digest||rows[0]?.digest;
      q('#q15-count').textContent=`共 ${rows.length} 份 · ${field?'有效 '+rows.filter(r=>r.valid).length:'仅合成演练'}`;
      q('#q15-records').innerHTML=rows.length?`<label>查看历史回执<select id="q15-saved">
        ${rows.map(r=>`<option value="${esc(r.digest)}" ${r.digest===chosen?'selected':''}>${status(r)} · ${label(r.kind,r.report.site_id,r.report.batch_id)} · ${r.digest.slice(0,8)} · ${clock(r.saved_at)}</option>`).join('')}
      </select></label>`:'';
      const show=()=>detail(rows.find(r=>r.digest===chosen));
      show();
      if(rows.length)q('#q15-saved').onchange=e=>{chosen=e.target.value;message('');show();};
    }
    async function download(item){
      if(busy)return;
      busy=true;
      message('导出前正在核对回执…');
      try{
        const fresh=await api(url());
        if(!active()||chosen!==item.digest)return;
        if(fresh.source!==source||fresh.me!==board.me)throw Error('会话已变');
        const latest=fresh.receipts.find(r=>r.source===source&&r.digest===item.digest);
        if(!latest||item.decision!==latest.decision||item.stale!==latest.stale||
            item.valid!==latest.valid||item.reviews.length!==latest.reviews.length){
          board=fresh;
          draw();
          message('回执已变化，已刷新，未导出。请先核对最新状态。',true);
          return;
        }
        exportRow(latest);
        message('已导出核对时的汇总状态，引用前请重新核对有效性。');
      }catch{
        if(active())message('无法核对最新回执，未导出。请刷新后重试。',true);
      }finally{busy=false;}
    }
    const check=({key,kind})=>post(url('/check'),{kind,key});
    async function run(task,done){
      if(busy)return;
      busy=true;
      message('正在核对…');
      root.setAttribute('aria-busy','true');
      try{
        const item=await task();
        if(!active())return;
        if(item?.schema){
          q('#q15-detail').innerHTML=`<strong>低压随访 · 合成只读样例</strong>${summarize(item,'pressure')}`;
          if(q('#q15-saved'))q('#q15-saved').selectedIndex=-1;
        }else{
          board=await api(url());
          if(!active())return;
          if(item)chosen=item.digest;
          draw();
        }
        message(done);
      }catch(error){
        if(active())message(typeof error.detail==='string'?error.detail:'操作未完成，请刷新核对当前记录。',true);
      }finally{
        busy=false;
        root.removeAttribute('aria-busy');
      }
    }
    if(!field){
      q('#q15-demo').onclick=()=>run(async()=>{
        const sample=await post('/business/study/p10/sample');
        if(active())return check({kind:'shift',key:sample.id});
      },'合成两班已检查，重复打开沿用原回执。');
      q('#q15-pressure').onclick=()=>run(()=>api(endpoint+'/sample'),'低压样例仅供查看，未写入回执。');
    }
    q('#q15-refresh').onclick=()=>run(()=>null,'已刷新。');
    draw();
  }
  window.FireOpsP15Quality={mount};
})();
