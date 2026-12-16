(() => {
  'use strict';
  const base='/business/p14/models';
  const percent=n=>n==null?'—':(100*n).toFixed(1)+'%';
  const delta=n=>n==null?'—':(n>0?'+':'')+Number(n.toFixed(2));
  const labels={normal:'未低压',short:'短时',sustained:'持续',unresolved:'窗末待定',active:'起点已低压',
    followup_incomplete:'随访不全',history_rejected:'历史不合格',shift_budget_exceeded:'超工时',
    shift_cost_exceeded:'超费用',shift_qualification_required:'缺资质',shift_staff_shortage:'缺人',
    shift_window_conflict:'时窗冲突'};
  function table(title,head,body){
    return `<div class="p14-scroll" role="region" aria-label="${title}" tabindex="0"><table><thead><tr>
      ${head.map(col=>`<th scope="col">${col}</th>`).join('')}</tr></thead>
      <tbody>${body.map(row=>`<tr>${row.map((v,i)=>i?`<td>${v}</td>`:`<th scope="row">${v}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function render(result,esc){
    const pressure=result.kind==='pressure';
    const version=v=>esc(v.version)+(v.baseline?'（基线）':'');
    const group=g=>esc(labels[g]||g);
    const stats=pressure?['版本','各自可评窗','各自误报 / 漏报','共同窗误报率','共同窗漏报率','误报变化','漏报变化','新增持续漏报','持续拒判','可评窗拒判']:
      ['版本','各自可评班次','各自查全率','共同查全率','变化 / 百分点','改善 / 退步','拒判','不可行','方案变化'];
    const values=result.methods.map(v=>pressure?
      [version(v),v.all.scored,`${v.all.fp} / ${v.all.fn}`,percent(v.common.false_alarm_rate),percent(v.common.miss_rate),
       delta(v.delta_fp),delta(v.delta_fn),v.lost_sustained,v.refused_sustained,v.abstained]:
      [version(v),v.all.scored,percent(v.all.mean),percent(v.common.mean),delta(v.delta_pp),
       `${v.gained} / ${v.lost}`,v.abstained,v.infeasible,v.changed]);
    const baseStats=result.methods[0].common;
    const note=pressure?`共同窗口中，误报率按 ${baseStats.negative} 个阴性窗计算，漏报率按 ${baseStats.positive} 个阳性窗计算。新增持续漏报和持续拒判逐个版本核对全部可评窗。`:
      `只有同一区域全部任务排完才计入查全率。共同班次来自 ${result.independent_events??'未知数量的'} 个事件。拒判和不可行按全部班次统计。`;
    const exclusions=Object.entries(result.exclusions).map(([g,n])=>group(g)+' '+n).join('，');
    const diff=result.rows.filter(r=>!r.common||(pressure?r.values.some(v=>v!==r.values[0]):r.changed.some(Boolean)));
    const show=v=>pressure?(v==null?'—':v?'预警':'未报'):(v.reason?group(v.reason):percent(v.coverage));
    const rowValues=diff.slice(0,100).map(r=>[esc(r.key.slice(0,12)),pressure?group(r.group):group(r.reason||'有评审'),
      r.common?'是':'否',...r.values.map((v,i)=>show(v)+(r.changed?.[i]?' · 已改':''))]);
    const uncertainty=pressure?'':result.methods.slice(1).map(v=>{
      const u=v.uncertainty;
      const msg=u.interval?u.interval.map(delta).join(' 至 ')+' 个百分点':esc(u.unavailable);
      return `<p>${version(v)} 的 95% 区间　${msg}</p>`;
    }).join('');
    return `<section class="p14-panel">
      <div class="p14-row"><h2>${pressure?'低压预测':'资源约束排班'} · ${result.source==='synthetic'?'合成演练':'现场申报'}</h2>
        <button id="m14-save">导出比较 JSON</button></div>
      <div class="p14-kpis">${[['原始总数',result.total],['有参考结果',result.eligible],
        ['全版本共同可评',result.common],['候选版本',result.methods.length-1]].map(([k,n])=>`<div>${k} <strong>${n}</strong></div>`).join('')}</div>
      <p>${result.common?'仅在共同样本上计算候选版本与基线的差值。':'没有全版本共同可评的样本，不能比较优劣。'}${note}</p>
      ${exclusions?`<p class="p14-muted">不计入参考结果的记录　${exclusions}</p>`:''}
      ${table('版本对比',stats,values)}
      <p class="p14-muted">— 表示缺少分母。若拒判或不可行增多，请同时查阅各版本原始表现。只做事后复核，未更换现行模型。</p>
      ${uncertainty}
      <details id="m14-diff"><summary>差异和未纳入记录（${diff.length}）</summary>
      ${rowValues.length?table('差异和未纳入记录',['试卷代号前 12 位','分组','共同可评',...result.methods.map(version)],rowValues):'<p>没有发现差异。</p>'}
      ${diff.length>100?'<p>仅显示前 100 条，完整明细见导出。</p>':''}</details>
      <p class="p14-muted">复核摘要　<samp>${esc(result.sha256)}</samp></p></section>`;
  }

  function mount({root,api,esc,active,source}){
    root.innerHTML=`<section class="p14-panel"><h2>同卷比较模型版本</h2>
      <p>同一轮试卷可收 1 至 6 份原始 JSON 答卷。主持人核实首次交卷、身份与版本，再用底稿复算。原件不入库。</p>
      <div class="p14-row"><label>研究方向<select id="m14-kind"><option value="pressure">低压预测</option><option value="shift">资源约束排班</option></select></label>
      ${source==='synthetic'?'<button id="m14-example" type="button">用合成样例演练</button>':''}</div>
      <form id="m14-files"><div class="p14-grid">
      <label><span id="m14-reference"></span><input type="file" name="reference" accept=".json" required></label>
      <label>主持底稿 host.json<input type="file" name="host" accept=".json" required></label>
      <label>同卷答卷（可多选）<input type="file" name="answers" accept=".json" required multiple></label></div>
      <p id="m14-hint" class="p14-muted"></p>
      <button id="m14-run" class="primary">复算所选文件</button></form>
      <p role="status"></p></section><div id="m14-report"></div>`;
    const find=s=>root.querySelector(s);
    const form=find('form'),kind=find('#m14-kind'),out=find('#m14-report'),status=find('[role=status]');
    let serial=0;
    function clear(){
      ++serial;out.replaceChildren();status.textContent='';
    }
    function reset(){
      clear();form.reset();
      const pressure=kind.value==='pressure';
      find('#m14-reference').textContent=pressure?'P13 离线报告 report.json':'P10 完整归档 archive.json';
      find('#m14-hint').textContent=(pressure?'回放报告请使用 P13 离线复算版。':'先确认批次仍有效。已停用的旧卷不能计分。')+
        ' 保留原始文件，不要上传评分结果或成员代码。文件合计不超过 48 MB。';
    }
    kind.onchange=reset;
    form.onchange=clear;
    reset();
    async function run(example){
      clear();
      const ticket=serial, type=kind.value;
      const valid=()=>ticket===serial&&active();
      status.textContent='核对底稿和全部答卷…';
      let result;
      try{
        if(example){
          form.reset();
          result=await api(base+'/sample?kind='+type);
        }else{
          const [ref,host,answers]=['reference','host','answers'].map(name=>form.elements[name].files);
          if(ref[0].name.startsWith('已停用-'))throw {detail:'已停用的归档不能复算，请选择最新批次。'};
          if(answers.length>6)throw {detail:'一次最多比较 6 份同卷答卷。'};
          if([ref[0],host[0],...answers].reduce((s,f)=>s+f.size,0)>48000000)throw {detail:'复核文件合计超过 48 MB。'};
          // Preserve P13 number tokens like 1.0 and let the server check duplicate fields.
          const data=await Promise.all([ref[0],host[0],...answers].map(async f=>{
            const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
            JSON.parse(text); return text;
          }));
          if(!valid())return;
          const [a,b,...subs]=data;
          const body=`{"reference":${a},"host":${b},"submissions":[${subs.join(',')}]}`;
          result=await api(base+'/compare?kind='+type+'&source='+source,{method:'POST',body});
        }
        if(!valid())return;
        if(result.kind!==type||result.source!==source)throw {detail:'资料来源或研究方向已改变，请重新复算。'};
        out.innerHTML=render(result,esc);
        status.textContent=example?'合成样例已完成。不代表现场效果。':'已复算，请保留输入原件与复核摘要。';
        find('#m14-save').onclick=()=>{
          if(!valid())return;
          const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)+'\n'],{type:'application/json'}));
          const link=document.createElement('a');
          link.href=url;link.download='p14-'+type+'-'+result.sha256.slice(0,12)+'.json';
          link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
        };
      }catch(e){
        if(valid())status.textContent=typeof e.detail==='string'?e.detail:'复算未完成，请检查本地服务和 UTF-8 JSON 原件。';
      }
    }
    if(find('#m14-example'))find('#m14-example').onclick=()=>run(true);
    form.onsubmit=e=>{e.preventDefault();run(false);};
  }
  window.FireOpsP14Models={mount};
})();
