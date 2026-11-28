export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} [c]));
export const button = (label, action, value = '', secondary = false) => `<button type="button" class="${secondary?'secondary':''}" data-action="${esc(action)}" data-value="${esc(value)}">${esc(label)}</button>`;
export const select = (label, name, options, current) => `<label>${esc(label)}<select name="${name}">${options.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
export const field = (label, name, value = '', type = 'text', attrs = 'required') => `<label>${esc(label)}<input type="${type}" name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const check = (label, name, value = 'yes', checked = false, required = false) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked?'checked':''} ${required?'required':''}>${esc(label)}</label>`;
export const panel = (heading, body) => `<section class="panel"><h2>${esc(heading)}</h2>${body}</section>`;
export const badge = s => `<span class="badge ${['Draft','Review','Cancelled'].includes(s)?'amber':''}">${esc(s)}</span>`;
export const metric = (label, value) => `<div class="metric"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
export const empty = text => `<p class="empty">${esc(text)}</p>`;
export const row = (a, b) => `<div class="row"><div>${a}</div><div class="actions">${b}</div></div>`;
