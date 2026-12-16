'use strict';
window.FireOpsRetrieval = (() => {
  const names={lexical:'词法检索',graph:'图谱关联',dynamic:'动态追查',hybrid:'图谱＋追查'};
  const categories={single:'单跳',double:'两跳',triple:'三跳',graph:'条文与表格',negative:'资料不足'};
  const relations={explained_by:'条文说明',explains:'正文',references_clause:'条文引用',references_table:'表格引用',same_table:'同一张表'};
  const reviewNames={supported:'引用路径检查通过',review:'待人工核对',insufficient:'资料不足，已拒答',failed:'检查异常'};
  const reviewColumns={abstentions:'正确拒答',answers:'回答通过',blocked:'拦截',prevented:'拦住误答',new_refusals:'可答题新增拒答',lost_passes:'原先通过却被拒',needs_review:'待核对',supported_answers:'放行后符合标注'};
  const reviewFilters={
    blocked:['已拦截',rows=>rows.some(r=>r.review?.blocked)],
    review:['待人工核对',rows=>rows.some(r=>r.review?.level==='review')]
  };
  const filters={
    different:['方法有差异',rows=>new Set(rows.map(r=>[r.complete,r.mislinked,!!r.error,r.answer?.correct,r.review?.level].join())).size>1],
    missed:['有漏项',rows=>rows.some(r=>r.complete===false)],
    wrong:['有误联',rows=>rows.some(r=>r.mislinked)],
    chain:['有追查路径',rows=>rows.some(r=>r.evidence.some(e=>e.bridge))],
    falseAnswer:['应拒答却作答',rows=>rows.some(r=>r.complete===null && r.answer?.status==='answered')],
    missingCite:['找齐但漏引', (rows,c)=>rows.some(r=>r.complete && r.answer?.status==='answered'
      && c.gold.some(ref=>!r.answer.cited.includes(ref)))]
  };
  const time=value=>Number.isFinite(value)?value.toFixed(1)+' ms':'—';
  const fraction=metric=>metric?.total?`${metric.passed}/${metric.total}`:'—';
  const percent=metric=>metric?.total?(100*metric.passed/metric.total).toFixed(1)+'%':'—';

  async function mount({root,api,esc,active,params={}}) {
    const $=selector=>root.querySelector(selector);
    const ctx={...FireOpsShifts.context(params),...(params.tab==='pdm'?{tab:'pdm'}:{}),...(params.scope?{scope:params.scope}:{})};
    const back=`<a id="rl-back" href="${esc(routeHash('shifts',{lab:1,...ctx}))}">返回模型验证</a>`;
    root.innerHTML=`<p role="status">正在读取本地检索结果…</p>${back}`;
    let report;
    try {
      report=await api('/business/retrieval-lab');
      if(!active())return;
      if(!report?.synthetic || !report.cases?.length || !report.methods?.every(m=>Object.hasOwn(names,m)))throw new Error('未找到可比较的模拟题。');
    } catch(error) {
      if(!active())return;
      root.innerHTML=`<div class="sh-error"><p role="alert">未能读取检索结果。 ${esc(error.message)}</p>
        <button type="button" class="sh-secondary" id="rl-retry">重新读取</button>${back}</div>`;
      $('#rl-retry').onclick=()=>mount({root,api,esc,active,params});
      return;
    }
    const {summary,cases,methods}=report;
    const hasModel=methods.some(m=>summary[m].answers?.total);
    const available={...filters};
    if(!hasModel){delete available.falseAnswer;delete available.missingCite;}
    if(report.review)Object.assign(available,reviewFilters);
    const options=dict=>Object.entries(dict).map(([k,v])=>`<option value="${k}">${esc(Array.isArray(v)?v[0]:v)}</option>`).join('');
    const pick=key=>methods.includes(key)?key:'hybrid';
    let method=pick(params.method),filtered=[],index=0;

    function summaryRow(id) {
      const one=summary[id];
      return `<tr data-method="${id}"><th scope="row">${names[id]}</th>
        <td><span class="rl-rate"><b>${percent(one.complete)}</b> <span>${fraction(one.complete)}</span>
          <meter min="0" max="${one.complete.total||1}" value="${one.complete.passed}" aria-label="${names[id]}找齐题数"></meter></span></td>
        <td>${fraction(one.mislinked)}</td><td>${time(one.p95_ms)}</td>
        ${hasModel?`<td data-label="回答通过">${fraction(one.answers)}</td><td data-label="正确拒答">${fraction(one.abstentions)}</td>
          <td data-label="引用命中率">${percent(one.citation_precision)}</td>`:''}</tr>`;
    }
    function costLine(id) {
      const m=summary[id];
      const cost=m.cost_cny==null?'未计价':Number(m.cost_cny).toLocaleString('zh-CN',{maximumFractionDigits:8})+' 元/题';
      return `<p>${names[id]}　找齐且无指定误联 ${fraction(m.clean_complete)} · 引用命中 ${fraction(m.citation_precision)} ·
        生成 ${esc(m.model_calls)} 题（含复用 ${esc(m.reused_calls)} 题）· 平均 ${esc(m.mean_tokens??'—')} token · 生成 P95 ${time(m.answer_p95_ms)} · ${cost}</p>`;
    }
    function reviewSummary() {
      if(!report.review)return '';
      const cols=Object.entries(reviewColumns);
      const lines=methods.map(id=>{
        const after=report.review.summary[id];
        const cells=cols.map(([key,label])=>{
          const value=key==='abstentions' || key==='answers'
            ?fraction(summary[id][key])+' → '+fraction(after[key]):key==='supported_answers'?fraction(after[key]):esc(after[key]);
          return `<td data-label="${label}" data-metric="${key}">${value}</td>`;
        });
        return `<tr data-method="${id}"><th scope="row">${names[id]}</th>${cells.join('')}</tr>`;
      });
      return `<section><div class="sh-between"><h2>引用检查拦住了多少误答？</h2><span class="rl-note">仅规则检查，不含模型复核</span></div>
        <table id="rl-reviews" aria-label="各方法引用检查前后对比"><thead><tr><th scope="col">检索方法</th>
        ${cols.map(([,label])=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${lines.join('')}</tbody></table>
        <p class="rl-note">正确拒答和拦住误答只统计资料不足的题。可答题新增拒答中，原本通过自动核对的题另列。待核对的回答保留原分，不补写缺失引用。</p>
        <p class="rl-note">最后一列只看通过引用检查的回答，分子为符合题库标注的数量。措辞差异也可能扣分，不能把这个比例当成单条回答的置信度。</p></section>`;
    }
    function reviewDetail(row) {
      const check=row.review;
      if(!check)return '';
      const links=(ids=[])=>ids.map(id=>row.evidence.some(e=>e.id===id)
        ? `<button class="rl-trace" data-seed="${esc(id)}">[${esc(id)}]</button>`:`[${esc(id)}]`).join(' ');
      const changed=check.blocked?'已拦截原回答。':'';
      const title=reviewNames[check.level]||'检查异常';
      const note=check.level==='supported'?'仍需对照原文核对结论。':check.level==='review'?'原回答不可直接作为工单依据。':'';
      return `<div data-review-level="${esc(check.level)}">
        <strong>${esc(title)}</strong>　${changed}${note}
        ${(check.reasons||[]).map(reason=>`<p>${esc(reason)}</p>`).join('')}
        ${check.missing_ids?.length?`<p>未引用的上游资料　${links(check.missing_ids)}</p>`:''}
        ${check.cited_ids?.length?`<p>原回答引用　${links(check.cited_ids)}</p>`:''}
        <p class="rl-note">检查后 · ${check.status==='error'?'异常':check.status==='insufficient_evidence'?'拒答':'保留回答'} · ${check.correct?'符合题库标注':'未通过题库核对'}</p>
        </div>`;
    }
    const stamp=new Date(report.generated_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
    root.innerHTML=`<div class="rl">
      <header class="sh-head sh-between">
        <div><div class="sh-kicker">星澜工厂　/　模型验证</div><h1>多跳证据对照</h1></div>
        <div class="sh-actions">${back}<button id="rl-export" class="sh-secondary">导出全部 JSON</button></div>
      </header>
      <section class="rl-overview"><div class="sh-between"><h2>四种方法能找齐多少证据？</h2><span class="rl-note">全量 · ${cases.length} 道合成题</span></div>
        <table id="rl-metrics" aria-label="全量合成题结果"><thead><tr><th scope="col">检索方法</th><th scope="col">证据找齐</th><th scope="col">误联题数</th><th scope="col">检索 P95</th>
        ${hasModel?'<th scope="col">回答通过</th><th scope="col">正确拒答</th><th scope="col">引用命中率</th>':''}</tr></thead>
        <tbody>${methods.map(summaryRow).join('')}</tbody></table>
        <p class="rl-note">找齐率只统计有答案的题。误联指检出了题库标注的干扰资料，同一题可能既找齐又误联。检索用时不含生成。</p>
        ${hasModel?'<p class="rl-note">回答通过要求命中核对词且引用集合与标注一致，资料不足时须拒答。引用命中率按引用次数计算，不能代替人工判断。</p>':''}
        <details class="rl-note"><summary>${hasModel?'查看答案核对范围与模型用量':'仅评测检索，未核对模型答案'} · 实验信息</summary>
          <p>本地合成题用于比较检索行为，结果不能直接推算现场准确率。P95 表示约 95% 的题在此时间内完成检索。</p>
          ${hasModel?`<p>模型 ${esc(report.model)}。各方法会根据图谱和追查路径调整提示。复用的回答沿用原生成用时与用量。评测使用开发题库，未做独立盲测。</p>${methods.map(costLine).join('')}`:''}
          <p>生成时间（上海） ${esc(stamp)}　·　题库 SHA-256　${esc(report.suite_sha256)}</p></details>
      </section>
      ${reviewSummary()}
      <section class="rl-review">
        <div class="sh-between"><h2>逐题核对</h2>
          <div class="rl-filterbar"><select id="rl-category" aria-label="题型"><option value="">全部题型</option>${options(categories)}</select>
          <select id="rl-filter" aria-label="结果筛选"><option value="">全部结果</option>${options(available)}</select></div>
        </div>
        <div class="rl-picker"><select id="rl-case" aria-label="选择问题"></select>
          <span id="rl-count" class="rl-note" role="status"></span><button class="sh-secondary" id="rl-prev">上一题</button><button class="sh-secondary" id="rl-next">下一题</button></div>
        <div id="rl-case-result"></div>
      </section>
    </div>`;

    const category=$('#rl-category'),filter=$('#rl-filter'),selector=$('#rl-case');
    const panel=$('#rl-case-result');
    if(Object.hasOwn(categories,params.category))category.value=params.category;
    if(Object.hasOwn(available,params.filter))filter.value=params.filter;
    function saveView() {
      const query=new URLSearchParams({retrieval:'1',method,...ctx});
      for(const [key,control] of [['category',category],['filter',filter],['item',selector]])if(control.value)query.set(key,control.value);
      if(active())history.replaceState(history.state,'','#/shifts?'+query);
    }
    function evidence(item,row,test) {
      const trace=(seed,label)=>{
        if(!row.evidence.some(e=>e.id===seed && e!==item))return '';
        return `<button class="rl-trace" data-seed="${esc(seed)}">${esc(label)} · 回看 [${esc(seed)}]</button>`;
      };
      const b=item.bridge;
      const required=test.gold.includes(item.ref),wrong=test.forbidden.includes(item.ref);
      return `<li tabindex="-1" data-fragment="${esc(item.id)}">
        <div class="rl-source"><strong>[${esc(item.id)}] ${esc(item.title)} · ${esc(item.section)}</strong>
          <span class="${wrong?'rl-bad':required?'rl-ok':'rl-note'}">${wrong?'误联':required?'必要证据':'其他片段'}</span></div>
        ${b?trace(b.seed_id,`第 ${b.round} 轮 · ${b.term}`):''}
        ${(item.graph_paths||[]).map(p=>trace(p.seed_id,p.relations.map(k=>relations[k]||k).join(' → '))).join('')}
        <p class="rl-excerpt">${esc(item.text)}</p>
        <small>${esc(item.ref)}</small></li>`;
    }
    function result(test) {
      const row=test.results[method];
      const answer=row.answer;
      const answered=answer?.status==='answered';
      const omitted=answered?test.gold.filter(ref=>!answer.cited.includes(ref)):[];
      const extra=answered?answer.cited.filter(ref=>!test.gold.includes(ref)):[];
      const note=answer?.correct?'自动核对通过':row.error?'评测异常':!test.gold.length?'应拒答却作答':
        !answered?'有答案但模型拒答':omitted.length?'漏引必要证据':extra.length?'引用超出标注范围':'核对词未全部命中';
      const explanation=test.gold.length?`必要证据　${esc(test.gold.join('、'))}`:'资料不足，预期拒答。仅找回零散线索无法证明答案成立。';
      $('#rl-detail').innerHTML=`<div class="rl-note">
        <p>${explanation}</p>
        ${row.missing.length?`<p class="rl-bad">尚缺　${esc(row.missing.join('、'))}</p>`:''}
        ${test.forbidden.length?`<p>应排除　${esc(test.forbidden.join('、'))}</p>`:''}</div>
        ${reviewDetail(row)}
        ${answer?`<details open><summary class="${answer.correct?'rl-ok':'rl-bad'}">${row.review?'模型原回答':'模型回答'} · ${note}</summary>
          <p class="rl-excerpt">${esc(answer.text || (row.error?'未生成有效回答':'资料不足，模型拒答。'))}</p>
          ${omitted.length?`<p class="rl-bad">漏引　${esc(omitted.join('、'))}</p>`:''}
          <p class="rl-note">引用　${esc(answer.cited.join('、')||'无')}　·　核对词　${esc(test.answer_terms.join('、')||'无')}</p></details>`:''}
        ${row.error?`<p class="rl-bad" role="alert">评测异常　${esc(row.error)}</p>`:''}
        <div class="rl-source rl-evidence-head"><h3>检索原文 · ${row.evidence.length} 段</h3><span class="rl-note">${time(row.retrieval_ms)}</span></div>
        ${row.evidence.some(e=>e.bridge||e.graph_paths?.length)?'<p class="rl-note">点关联词可回看上一段。关联路径仅供查证，结论需核对原文。</p>':''}
        <ol id="rl-evidence">${row.evidence.map(e=>evidence(e,row,test)).join('')}</ol>`;
      for(const btn of panel.querySelectorAll('[data-method]'))btn.setAttribute('aria-pressed',String(btn.dataset.method===method));
      saveView();
    }
    function selectCase(next,restore=false) {
      index=next;
      const test=filtered[index];
      selector.selectedIndex=index;
      selector.disabled=!test;
      $('#rl-prev').disabled=index<=0;
      $('#rl-next').disabled=index>=filtered.length-1;
      $('#rl-count').textContent=test?`${index+1} / ${filtered.length}`:'0 题';
      if(!test) {
        panel.innerHTML='<p>没有匹配的问题。<button class="rl-trace" id="rl-clear">清除筛选</button></p>';
        $('#rl-clear').onclick=()=>{filter.value='';category.value='';applyFilter();};
        saveView();return;
      }
      if(!restore && Object.hasOwn(reviewFilters,filter.value)) {
        const matches=id=>available[filter.value][1]([test.results[id]]);
        if(!matches(method))method=methods.find(matches)||method;
      }
      panel.innerHTML=`<h3 id="rl-question">${esc(test.question)}</h3>
        <p class="rl-note">${esc(test.id)}　·　${esc(categories[test.category])}　·　${esc(test.device_model||'通用资料')}</p>
        <div id="rl-methods" role="group" aria-label="切换检索结果">${methods.map(id=>{
          const row=test.results[id];
          const status=row.error?'异常':row.complete==null?'不计找齐率':row.complete?'已找齐':`漏 ${row.missing.length} 项`;
          const verdict=!row.error && row.answer && row.complete===null ? (row.answer.correct?'已拒答':'应拒答却作答') : status;
          const action=row.review?.blocked?' · 已拦截':row.review?.level==='review'?' · 待核对':'';
          return `<button data-method="${id}">${names[id]}<span>${verdict}${row.mislinked?' · 误联':''}${action}</span></button>`;
        }).join('')}</div>
        <div id="rl-detail"></div>`;
      result(test);
    }
    function applyFilter(id) {
      filtered=cases.filter(c=>(!category.value || c.category===category.value) &&
        (!filter.value || available[filter.value][1](methods.map(m=>c.results[m]),c)));
      selector.innerHTML=filtered.map(c=>`<option value="${esc(c.id)}">${esc(c.id)} · ${esc(c.question)}</option>`).join('');
      selectCase(Math.max(0,filtered.findIndex(c=>c.id===id)),!!params.item && params.item===id);
    }
    panel.onclick=event=>{
      const btn=event.target.closest('button');
      if(btn?.dataset.method) {
        method=pick(btn.dataset.method);
        result(filtered[index]);
      } else if(btn?.dataset.seed) {
        const target=[...panel.querySelectorAll('[data-fragment]')].find(n=>n.dataset.fragment===btn.dataset.seed);
        target?.focus({preventScroll:true});target?.scrollIntoView({block:'center'});
      }
    };
    category.onchange=filter.onchange=()=>applyFilter();
    selector.onchange=()=>selectCase(selector.selectedIndex);
    $('#rl-prev').onclick=()=>selectCase(index-1);
    $('#rl-next').onclick=()=>selectCase(index+1);
    $('#rl-export').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));
      a.download='fireops-retrieval-'+report.suite_sha256.slice(0,12)+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    };
    const example=cases.find(c=>c.results[method].evidence.some(e=>e.bridge) && c.results[method].complete && !c.results.lexical.complete);
    applyFilter(params.item||example?.id);
  }
  return {mount};
})();
