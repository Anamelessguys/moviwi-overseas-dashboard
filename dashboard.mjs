const day = 86_400_000;
const repository = 'Anamelessguys/moviwi-overseas-board';
const categories = { sales: '销售节点', tvc: 'TVC', work: '重大事项', calendar: '营销日历' };
const badgeStyles = { 已确认: 'confirmed', 已完成: 'confirmed', 建议排期: 'planned', 待确认: 'pending', 进行中: 'working' };
const byId = id => document.getElementById(id);

let viewKey = takeViewKey();
let board;
let publicCalendar = [];
let calendarExpanded = false;
let timelineFilter = 'core';
let workFilter = 'all';

function takeViewKey() {
  const access = new URLSearchParams(location.hash.slice(1));
  if (access.has('view')) history.replaceState(null, '', location.pathname + location.search);
  return access.get('view');
}

function element(tag, style, text) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (text) node.textContent = text;
  return node;
}

function externalLink(label, url, style) {
  const link = element('a', style, label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function github(path = '') {
  const url = new URL('https://github.com/login');
  url.searchParams.set('return_to', `/${repository}${path}`);
  return url.href;
}

function filePath(path) {
  return '/blob/main/' + path.split('/').map(encodeURIComponent).join('/');
}

function dateNumber(value) {
  return Date.parse(`${value}T00:00:00Z`);
}

function shortDate(value) {
  return value.slice(5).replace('-', '.');
}

function dateText({ start, end }, showYear = false) {
  if (!start) return '日期待定';
  const withYear = showYear || (end && end !== '持续' && start.slice(0, 4) !== end.slice(0, 4));
  const first = withYear ? start.replaceAll('-', '.') : shortDate(start);
  if (end === '持续') return `${first} 起`;
  if (!end || start === end) return first;
  const last = start.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : end.replaceAll('-', '.');
  return `${first}–${last}`;
}

function priceText(entry) {
  return entry.price ? `USD ${entry.price}` : '售价待确认';
}

function badge({ status, category }) {
  const label = category === 'sales' && status === '已确认' ? '日期已确认' : status;
  return element('span', `badge ${badgeStyles[status] ?? ''}`, label);
}

function detailButton(entry, style, label = entry.title) {
  const button = element('button', style, label);
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => showDetail(entry));
  return button;
}

function empty(container, message) {
  container.replaceChildren(element('p', 'empty', message));
}

function showDetail(entry) {
  byId('dialog-title').textContent = entry.title;
  byId('dialog-category').textContent = categories[entry.category];

  const date = element('div', 'dialog-date', dateText(entry, true));
  if (entry.status) date.append(badge(entry));
  const content = [date];
  if (entry.category === 'sales') content.push(element('p', 'dialog-note', priceText(entry)));
  if (entry.owner) content.push(element('p', 'dialog-note', entry.owner));
  if (entry.notes) content.push(element('p', 'dialog-note', entry.notes));
  const links = element('div', 'dialog-links');
  for (const reference of entry.references ?? []) {
    if (reference.path && board?.materials.some(file => file.path === reference.path)) {
      links.append(externalLink(reference.name + ' ↗', github(filePath(reference.path))));
    } else if (typeof reference.url === 'string' && reference.url.startsWith('https://')) {
      links.append(externalLink(reference.name + ' ↗', reference.url));
    }
  }
  if (entry.source) links.append(externalLink('查看日期来源 ↗', entry.source));
  if (board && entry.number) links.append(externalLink('查看与修改条目 ↗', github(`/issues/${entry.number}`)));
  if (links.childElementCount) content.push(links);
  byId('dialog-content').replaceChildren(...content);
  byId('detail-dialog').showModal();
}

function renderSales() {
  const list = byId('sales-list');
  const entries = board.entries.filter(entry => entry.category === 'sales');
  if (!entries.length) return empty(list, '暂无销售节点。');
  list.replaceChildren(...entries.map(entry => {
    const card = element('article', 'launch-card');
    const top = element('div', 'launch-top');
    const button = detailButton(entry, 'circle-button', '↗');
    button.setAttribute('aria-label', `查看${entry.title}详情`);
    top.append(element('h3', '', entry.title), button);
    const date = element('p', 'launch-date', dateText(entry));
    const bottom = element('div', 'launch-bottom');
    bottom.append(element('span', 'price', priceText(entry)), badge(entry));
    card.append(top, element('span', 'year', entry.start && `${entry.start.slice(0, 4)} 年`), date, bottom);
    return card;
  }));
}

function renderTimeline() {
  const target = byId('timeline-chart');
  const anchor = board.entries.find(entry => entry.category === 'sales' && entry.start)
    ?? board.entries.find(entry => entry.category !== 'calendar' && entry.start);
  if (!anchor) return empty(target, '确定首发日期后，相关节点将在此显示。');

  const firstSale = dateNumber(anchor.start);
  const cutoff = firstSale + 32 * day;
  const dated = board.entries.filter(entry => {
    const start = dateNumber(entry.start);
    return start >= firstSale - 35 * day && start <= cutoff;
  });
  const selected = timelineFilter === 'core'
    ? dated.filter(entry => entry.category === 'sales' || entry.category === 'tvc') : dated;
  if (!selected.length) return empty(target, '此范围暂无已填写日期的节点。');

  const startOfAxis = Math.min(...dated.map(entry => dateNumber(entry.start))) - day;
  const endOfAxis = Math.max(...dated.map(entry => Math.min(dateNumber(entry.end) || dateNumber(entry.start), cutoff))) + 2 * day;
  const axisLength = endOfAxis - startOfAxis;
  const axis = element('div', 'timeline-axis');
  const ticks = element('div', 'axis-ticks');
  for (let index = 0; index <= 4; index++) {
    const tick = new Date(startOfAxis + (axisLength * index / 4)).toISOString().slice(0, 10);
    ticks.append(element('span', '', shortDate(tick)));
  }
  axis.append(element('span'), ticks);

  const rows = selected.map(entry => {
    const row = detailButton(entry, 'timeline-row', '');
    const label = element('span', 'row-label');
    label.append(element('span', 'row-title', entry.title), element('span', 'row-date', dateText(entry)));
    const track = element('span', 'track');
    track.setAttribute('aria-hidden', 'true');
    const start = dateNumber(entry.start);
    const end = Math.min(dateNumber(entry.end), cutoff);
    const range = end > start;
    const mark = element('span', `mark category-${entry.category}${range ? '' : ' dot'}`);
    mark.style.left = `${(start - startOfAxis) / axisLength * 100}%`;
    if (range) mark.style.width = `${(end + day - start) / axisLength * 100}%`;
    track.append(mark);
    row.append(label, track);
    return row;
  });
  const legend = element('div', 'legend');
  for (const category of new Set(selected.map(entry => entry.category))) {
    legend.append(element('span', `category-${category}`, categories[category]));
  }
  target.replaceChildren(axis, ...rows, legend);
}

function todayInUS() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}`;
}

function renderCalendar() {
  const all = board ? board.entries.filter(entry => entry.category === 'calendar') : publicCalendar;
  const list = byId('calendar-list');
  const more = byId('calendar-more');
  const years = all.map(item => item.start?.slice(0, 4)).filter(Boolean);
  byId('calendar-period').textContent = years.length ? [...new Set([years[0], years.at(-1)])].join('–') : '';
  if (!all.length) {
    more.hidden = true;
    return empty(list, '暂无营销日历条目。');
  }

  const today = todayInUS();
  const upcoming = all.filter(entry => (entry.end && entry.end !== '持续' ? entry.end : entry.start) >= today);
  const visible = calendarExpanded ? all : (upcoming.length ? upcoming : all).slice(0, 4);
  const items = element('ol', 'calendar-items');
  for (const entry of visible) {
    const item = element('li');
    const button = detailButton(entry, 'calendar-row', '');
    const date = element('span', 'calendar-date', entry.start ? shortDate(entry.start) : '待定');
    if (entry.start) date.append(element('small', '', entry.start.slice(0, 4)));
    const body = element('span');
    body.append(element('span', 'calendar-title', entry.title));
    if (entry.end && entry.end !== '持续' && entry.end !== entry.start) {
      body.append(element('span', 'calendar-note', `至 ${shortDate(entry.end)}`));
    }
    const arrow = element('span', 'calendar-arrow', '›');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(date, body, arrow);
    item.append(button);
    items.append(item);
  }
  list.replaceChildren(items);
  more.hidden = visible.length === all.length && !calendarExpanded;
  more.textContent = calendarExpanded ? '收起，查看近期节点' : `查看全部 ${all.length} 个节点 ›`;
  more.setAttribute('aria-expanded', String(calendarExpanded));
}

function renderTvc() {
  const target = byId('tvc-list');
  const entries = board.entries.filter(entry => entry.category === 'tvc');
  if (!entries.length) return empty(target, '暂无 TVC 节点。');
  target.replaceChildren(...entries.map(entry => {
    const card = element('article', 'task-card surface');
    const top = element('div', 'task-card-top');
    top.append(element('span', 'task-date', dateText(entry, true)), badge(entry));
    const heading = element('h3');
    heading.append(detailButton(entry, 'entry-button'));
    card.append(top, heading);
    if (entry.owner) card.append(element('p', 'task-owner', entry.owner));
    if (entry.notes) card.append(element('p', '', entry.notes));
    return card;
  }));
}

function renderWork() {
  const list = byId('work-list');
  const entries = board.entries.filter(entry => entry.category === 'work' && (workFilter !== 'pending' || entry.status === '待确认'));
  if (!entries.length) return empty(list, '此状态暂无事项。');
  list.replaceChildren(...entries.map(entry => {
    const item = element('div', 'work-row');
    const heading = element('h3');
    heading.append(detailButton(entry, 'entry-button'));
    item.append(heading, element('span', 'work-date', dateText(entry)), element('span', 'work-owner', entry.owner || '—'), badge(entry));
    return item;
  }));
}

function formatSize(bytes) {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

function renderFiles() {
  const target = byId('materials-list');
  byId('upload-link').href = github('/upload/main/materials');
  if (!board.materials.length) return empty(target, '暂无资料。');
  target.replaceChildren(...board.materials.map(file => {
    const name = file.path.slice('materials/'.length);
    const extension = name.includes('.') ? name.split('.').at(-1).slice(0, 5).toUpperCase() : '文件';
    const row = element('div', 'file-row');
    row.append(
      element('span', 'file-type', extension),
      externalLink(name + ' ↗', github(filePath(file.path)), 'file-name'),
      element('span', 'file-size', formatSize(file.bytes)),
    );
    return row;
  }));
}

function render() {
  for (const node of document.querySelectorAll('[data-team]')) node.hidden = !board;
  byId('access').hidden = Boolean(board);
  byId('planning-grid').classList.toggle('is-public', !board);
  byId('view-label').classList.toggle('is-team', Boolean(board));
  byId('view-label').textContent = board ? '团队看板' : '公开日历';
  renderCalendar();
  if (board) {
    renderSales();
    renderTimeline();
    renderTvc();
    renderWork();
    renderFiles();
  }
}

function wireFilter(id, update) {
  const group = byId(id);
  group.addEventListener('click', event => {
    const picked = event.target.closest('[data-filter]');
    if (!picked || picked.getAttribute('aria-pressed') === 'true') return;
    for (const button of group.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === picked));
    update(picked.dataset.filter);
  });
}

function base64url(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

async function getJson(path) {
  const result = await fetch(path, { cache: 'no-store' });
  if (!result.ok) throw new Error(`HTTP ${result.status}`);
  return result.json();
}

function notice(text) {
  byId('notice').hidden = !text;
  byId('notice').textContent = text;
}

async function refreshTeam() {
  const currentKey = viewKey;
  if (!/^[A-Za-z\d_-]{43}$/.test(currentKey ?? '')) throw new Error('Invalid view link.');
  const [key, envelope] = await Promise.all([
    crypto.subtle.importKey('raw', base64url(currentKey), 'AES-GCM', false, ['decrypt']),
    getJson('./board.enc.json'),
  ]);
  if (envelope.version !== 1) throw new Error('Unsupported data format.');
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64url(envelope.iv) }, key, base64url(envelope.data));
  const next = JSON.parse(new TextDecoder().decode(bytes));
  if (next.version !== 1 || !Array.isArray(next.entries) || !Array.isArray(next.materials)) throw new Error('Invalid snapshot.');
  if (currentKey !== viewKey) return;
  board = next;
  notice('');
  render();
}

async function openTeamLink() {
  const currentKey = viewKey;
  notice('正在载入团队看板…');
  try {
    await refreshTeam();
  } catch {
    if (currentKey === viewKey) notice('暂时无法载入团队看板。请从私有仓库重新打开团队链接。');
  }
}

function showMaintenance() {
  byId('dialog-category').textContent = 'Moviwi';
  byId('dialog-title').textContent = '维护入口';
  const refresh = element('button', 'primary-button', '刷新数据');
  refresh.type = 'button';
  const state = element('p', 'dialog-note', '新增或修改条目、上传资料后，等 GitHub 部署完成即可刷新。');
  state.setAttribute('role', 'status');
  refresh.addEventListener('click', async () => {
    refresh.disabled = true;
    state.textContent = '正在刷新…';
    try {
      await refreshTeam();
      state.textContent = '已载入当前发布的数据。';
    } catch {
      state.textContent = '暂时无法刷新，当前看板仍保留已载入的内容。';
    } finally {
      refresh.disabled = false;
    }
  });
  const links = element('div', 'dialog-links');
  links.append(
    externalLink('新增条目 ↗', github('/issues/new?template=board-item.yml')),
    externalLink('管理条目 ↗', github('/issues')),
    externalLink('上传资料 ↗', github('/upload/main/materials')),
    externalLink('本地上传说明 ↗', github('/blob/main/MAINTENANCE.md')),
  );
  byId('dialog-content').replaceChildren(state, links, element('div', 'dialog-links'));
  byId('dialog-content').lastElementChild.append(refresh);
  byId('detail-dialog').showModal();
}

byId('dialog-close').addEventListener('click', () => byId('detail-dialog').close());
byId('maintenance').addEventListener('click', showMaintenance);
byId('calendar-more').addEventListener('click', () => {
  calendarExpanded = !calendarExpanded;
  renderCalendar();
  if (!calendarExpanded) byId('calendar').scrollIntoView({ block: 'start' });
});
wireFilter('timeline-filter', filter => { timelineFilter = filter; renderTimeline(); });
wireFilter('work-filter', filter => { workFilter = filter; renderWork(); });
window.addEventListener('hashchange', () => {
  const next = takeViewKey();
  if (next === null) return;
  viewKey = next;
  board = undefined;
  render();
  openTeamLink();
});

if (viewKey) notice('正在载入团队看板…');
try {
  publicCalendar = (await getJson('./calendar.json')).map(entry => ({ ...entry, category: 'calendar' }));
} catch {
  if (!viewKey) notice('营销日历暂时无法载入，请刷新页面。');
}
render();
if (viewKey !== null) await openTeamLink();
