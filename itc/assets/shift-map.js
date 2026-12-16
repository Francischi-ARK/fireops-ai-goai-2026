// Campus coordinates projected by generate_campus_glb.py's oblique orthographic camera.
// Only the three workshops present in the shift snapshot are assessed.
(() => {
  const text = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
  const levels = { high: "高风险", medium: "中风险", low: "低风险", unknown: "待核实" };
  const plots = {
    "ent-005": { x: 105, y: 27, w: 55.5, h: 21.6, link: [105, 37.8] },
    "ent-002": { x: 121, y: 73.5, w: 48.5, h: 23.4, link: [121, 61.8] },
    "ent-001": { x: 57, y: 71.2, w: 54.5, h: 25.2, link: [57, 58.6] }
  };

  // P-01 is a schematic callout. The line encodes service, not a physical pipe route.
  function supplyLink(plot) {
    if (!plot) return "";
    const [x,y] = plot.link;
    return `<g class="fsmap-link" stroke-linejoin="round">
      <path d="M52 51H${x}V${y}" stroke="white" stroke-width="1.9" fill="none"/>
      <path d="M52 51H${x}V${y}" stroke="currentColor" stroke-width="1.05" fill="none"/>
      <circle cx="${x}" cy="${y}" r="1.45" fill="currentColor" stroke="white" stroke-width=".52"/>
    </g>`;
  }

  function render(snapshot, selectedAreaId) {
    const { areas, mode, pump } = snapshot;
    if (mode === "A") return "";
    const displayed = areas.filter(area => Object.hasOwn(plots, area.id));
    const served = displayed.find(area => area.id === pump.area_id);
    const tone = area => mode === "C" && Object.hasOwn(levels, area.level) ? area.level : "neutral";
    const status = ({ abnormal: "测试异常", passed: "复测通过" })[pump.status] || "待核实";
    return `<div class="fsmap" role="group" aria-label="厂区供水关系示意图">
      <div class="fsmap-site">
        <svg viewBox="0 0 190 114" aria-hidden="true">
          ${displayed.map(area => {
            const {x,y,w,h} = plots[area.id];
            return `<rect class="fsmap-roof fsmap-${tone(area)}" x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx=".65" stroke-width="${selectedAreaId===area.id ? 1 : .48}"/>`;
          }).join("")}
          ${supplyLink(served && plots[served.id])}
        </svg>
        ${displayed.map(area => {
          const {x,y} = plots[area.id];
          const risk = levels[tone(area)];
          return `<button type="button" class="fsmap-area fsmap-${tone(area)}" style="left:${x/190*100}%;top:${y/114*100}%"
            data-shift-area="${text(area.id)}" aria-pressed="${selectedAreaId === area.id}">
            <span><span class="fsmap-district">${text(area.label)} · </span>${text(area.name)}</span>
            ${risk ? `<span class="fsmap-level">${risk}</span>` : ""}
          </button>`;
        }).join("")}
        <div class="fsmap-pump"><span>泵房 · ${text(pump.id)}</span><span>${text(status)}</span></div>
      </div>
      <div class="fsmap-key">
        <span class="${served ? 'fsmap-supplied' : ''}">${text(pump.id)} 供水${served ? "至" + text(served.name) : "范围待核实"}</span>
        <span>备用保障${text(pump.backup)}</span>
        <span>本班评估三个车间，泵房位置与连线仅示意供水关系。</span>
      </div>
    </div>`;
  }
  // Never project arbitrary study identifiers onto the demonstration campus.
  function renderStudy(snapshot, selectedAreaId) {
    const {areas, risk, affected_areas} = snapshot;
    if (!areas.length) return '<p>本班没有可展示的区域。</p>';
    const mapped = areas.every(a => Object.hasOwn(plots, a.id));
    const affected = new Set(affected_areas);
    const listed = areas.filter(a => affected.has(a.id));
    const tone = a => Object.hasOwn(levels, a.level) ? a.level : 'unknown';
    const roofs = mapped ? areas.map(a => {
      const {x,y,w,h} = plots[a.id];
      return `<rect class="fsmap-roof fsmap-${tone(a)}" x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}"
        stroke-width="${selectedAreaId === a.id ? 1 : .5}" />`;
    }).join('') : '';
    const buttons = areas.map(a => {
      const value = risk?.[a.id]?.m1;
      const name = a.name || a.id;
      return `<button type="button" class="${mapped ? 'fsmap-area' : 'fsmap-row'} fsmap-${tone(a)}"
        data-shift-area="${text(a.id)}" aria-pressed="${selectedAreaId === a.id}">
        <span>${text(name)}</span>
        <span class="fsmap-level">${levels[tone(a)]} · ${Number.isFinite(value) ? value.toFixed(3) : '—'}</span>
        ${affected.has(a.id) ? '<span class="fsmap-affected">泵异常影响</span>' : ''}
      </button>`;
    }).join('');
    return `<div class="fsmap fsmap-study" role="group" aria-label="本班区域风险分布">
      ${mapped ? `<div class="fsmap-site"><svg viewBox="0 0 190 114" aria-hidden="true">${roofs}</svg>${buttons}</div>`
               : `<div class="fsmap-list">${buttons}</div>`}
      <div class="fsmap-key">
        <span>已确认泵异常影响：${listed.length ? listed.map(a => text(a.name || a.id)).join('、') : '本班暂无匹配区域'}</span>
        ${affected.size > listed.length ? `<span>另有 ${affected.size - listed.length} 个受影响区域未列入本班</span>` : ''}
        <span>${mapped ? '厂区位置仅作示意。' : '本班部分区域无坐标，按清单显示。'}M1 分值用于比较风险，选择区域可查看依据。</span>
      </div>
    </div>`;
  }
  // Apply only known numeric coordinates. Team workspaces block inline style attributes.
  function placeStudy(root) {
    for (const button of root.querySelectorAll('.fsmap-study .fsmap-area')) {
      const plot = plots[button.dataset.shiftArea];
      if (!plot) continue;
      button.style.left = plot.x / 190 * 100 + '%';
      button.style.top = plot.y / 114 * 100 + '%';
    }
  }
  window.FireOpsShiftMap = { render, renderStudy, placeStudy };
})();
