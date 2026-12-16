/* No backend, accounts or live inference on Pages. Each view gets its own copy. */
(() => {
  'use strict';
  window.FIREGUARD_API_BASE = '';
  window.FIREOPS_INTEGRATED_PREVIEW = true;
  document.body.classList.add('integrated-preview');
  const snapshots = new URL('snapshots.json', document.currentScript.src);
  snapshots.search = new URL(document.currentScript.src).search;
  const error = () => Object.assign(new Error('当前演示仅提供固定的合成案例。'), {
    detail:'本页仅回放合成样例。写入、上传与现场验证须在独立工作区进行。'
  });
  let loading;
  async function read(path, options={}) {
    if (!path.startsWith('/api/business/') || (options.method || 'GET') !== 'GET') throw error();
    loading ||= fetch(snapshots, {credentials:'omit'}).then(r => {
      if (!r.ok) throw error();
      return r.json();
    }).catch(e => { loading=null; throw e; });
    const data = await loading;
    if (!Object.hasOwn(data,path)) throw error();
    return structuredClone(data[path]);
  }
  window.FireOpsPublicDemo = Object.freeze({read});
  const api = (path,options) => read('/api'+path, options);
  window.addEventListener('fireguard:route-rendered', event => {
    const route=event.detail.root;
    if(route==='workorder-source'){location.replace('#/station');return;}
    if (route==='knowledge' || route==='forecast') {
      location.replace(route==='knowledge'?'#/shifts?retrieval=1':'#/shifts?lab=1&tab=pdm');
      return;
    }
    const params = new URLSearchParams(location.hash.split('?')[1]);
    if (route==='shifts' && ['study','operational','resources','field','link','outcomes','trial','cohort','prospective','evidence'].some(k=>params.has(k))) {
      location.replace('#/shifts?research='+(params.has('outcomes')?'impact':'plan'));
      return;
    }
    const shortcuts=document.querySelectorAll('.pages-bar a[href^="#"]');
    for(const item of shortcuts) {
      const dest=new URLSearchParams(item.hash.split('?')[1]);
      const match=route==='shifts' && (dest.size ? [...dest].every(([k,v])=>k==='research' ? params.has(k) : params.get(k)===v)
          : !['research','p0','retrieval','lab'].some(k=>params.has(k)));
      if(match)item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    FireOpsShifts.mount(route, api, escapeHtml);
  });
  window.addEventListener('submit', e=>{
    if (!e.target.closest('#shift-planner')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showToast(error().detail);
  },true);
})();
