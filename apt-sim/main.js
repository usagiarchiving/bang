import { S, on, emit } from './store.js?v=a0b4faed7dd8';
import * as ws from './net/ws.js?v=a0b4faed7dd8';
import * as A from './actions.js?v=a0b4faed7dd8';
import { h, render, icon, coinIcon, logoIcon } from './ui/dom.js?v=a0b4faed7dd8';
import { toast, closeAllModals, confirmDialog } from './ui/widgets.js?v=a0b4faed7dd8';
import { num } from './ui/format.js?v=a0b4faed7dd8';
import { go, setNavigator, checkLeaveGuard, clearLeaveGuard } from './router.js?v=a0b4faed7dd8';
import { installDragScroll } from './ui/dragscroll.js?v=a0b4faed7dd8';
import { installSound } from './ui/sound.js?v=a0b4faed7dd8';
import { installGardenChime } from './views/garden.js?v=a0b4faed7dd8';
import { buildNav } from './ui/sitemap.js?v=a0b4faed7dd8';
import { maintenanceBar } from './ui/maintenance.js?v=a0b4faed7dd8';
import { updateBar, installUpdateCheck, updateOnNavigate } from './ui/update.js?v=a0b4faed7dd8';

import authView from './views/auth.js?v=a0b4faed7dd8';
import onboardingView from './views/onboarding.js?v=a0b4faed7dd8';
import homeView from './views/home.js?v=a0b4faed7dd8';
import apartmentView from './views/apartment.js?v=a0b4faed7dd8';
import joinView from './views/join.js?v=a0b4faed7dd8';
import roomView from './views/room.js?v=a0b4faed7dd8';
import rosterView from './views/roster.js?v=a0b4faed7dd8';
import charEditView from './views/charedit.js?v=a0b4faed7dd8';
import shopView, { bagView } from './views/shop.js?v=a0b4faed7dd8';
import newsView from './views/news.js?v=a0b4faed7dd8';
import settingsView from './views/settings.js?v=a0b4faed7dd8';
import interiorView from './views/interior.js?v=a0b4faed7dd8';
import costumesView from './views/costumes.js?v=a0b4faed7dd8';
import designsView from './views/designs.js?v=a0b4faed7dd8';
import shareView from './views/share.js?v=a0b4faed7dd8';
import favsView from './views/favs.js?v=a0b4faed7dd8';
import statsView from './views/stats.js?v=a0b4faed7dd8';
import mailView from './views/mail.js?v=a0b4faed7dd8';
import adminView from './views/admin.js?v=a0b4faed7dd8';
import plazaView from './views/plaza.js?v=a0b4faed7dd8';
import plazasView from './views/plazas.js?v=a0b4faed7dd8';
import staysView from './views/stays.js?v=a0b4faed7dd8';
import stayView from './views/stay.js?v=a0b4faed7dd8';
import achievementsView from './views/achievements.js?v=a0b4faed7dd8';
import gardenView from './views/garden.js?v=a0b4faed7dd8';
import townView from './views/town.js?v=a0b4faed7dd8';
import annexView from './views/annex.js?v=a0b4faed7dd8';
import menuView from './views/menu.js?v=a0b4faed7dd8';
import cardsView from './views/cards.js?v=a0b4faed7dd8';
import { installDraftKeeper } from './ui/drafts.js?v=a0b4faed7dd8';
import hoodView from './views/hood.js?v=a0b4faed7dd8';

const ROUTES = [
  { path: '/login', view: authView, public: true, bare: true },
  { path: '/onboarding', view: onboardingView, bare: true },
  { path: '/home', view: homeView, tab: 'home' },
  { path: '/apt', view: apartmentView, tab: 'apt' },
  { path: '/apt/join', view: joinView, tab: 'apt' },
  { path: '/apt/join/:mode', view: joinView, tab: 'apt' },
  { path: '/room/:aptId/:room', view: roomView, tab: 'apt' },
  { path: '/room/:aptId/:room/:action', view: roomView, tab: 'apt' },
  { path: '/annex/:aptId', view: annexView, tab: 'apt' },
  { path: '/annex/:aptId/:facility', view: annexView, tab: 'apt' },
  { path: '/chars', view: rosterView, tab: 'chars' },
  { path: '/chars/new', view: charEditView, tab: 'chars' },
  { path: '/chars/:id', view: charEditView, tab: 'chars' },
  { path: '/costumes', view: costumesView, tab: 'chars' },
  { path: '/costumes/:id', view: costumesView, tab: 'chars' },
  { path: '/designs', view: designsView, tab: 'home' },
  { path: '/designs/:id', view: designsView, tab: 'home' },
  { path: '/share/:code', view: shareView, tab: 'home' },
  { path: '/favs', view: favsView, tab: 'chars' },
  { path: '/cards', view: cardsView, tab: 'chars' },
  { path: '/cards/:charId', view: cardsView, tab: 'chars' },
  { path: '/interior', view: interiorView, tab: 'home' },
  { path: '/interior/:tab', view: interiorView, tab: 'home' },
  { path: '/interior/:tab/:sub', view: interiorView, tab: 'home' },
  { path: '/stats', view: statsView, tab: 'home' },
  { path: '/plaza', view: plazasView, tab: 'home' },
  { path: '/plaza/:place', view: plazaView, tab: 'home' },
  { path: '/stays', view: staysView, tab: 'home' },
  { path: '/stay/:code', view: stayView, tab: 'home' },
  { path: '/achievements', view: achievementsView, tab: 'home' },
  { path: '/achievements/:tab', view: achievementsView, tab: 'home' },
  { path: '/garden', view: gardenView, tab: 'home' },
  { path: '/town', view: townView, tab: 'home' },
  { path: '/hood', view: hoodView, tab: 'home' },
  { path: '/hood/:tab', view: hoodView, tab: 'home' },
  { path: '/hood/:tab/:id', view: hoodView, tab: 'home' },
  { path: '/mail', view: mailView, tab: 'mail' },
  { path: '/mail/:tab', view: mailView, tab: 'mail' },
  { path: '/admin', view: adminView, tab: 'settings' },
  { path: '/admin/:tab', view: adminView, tab: 'settings' },
  { path: '/shop', view: shopView, tab: 'shop' },
  { path: '/shop/:tab', view: shopView, tab: 'shop' },
  { path: '/bag', view: bagView, tab: 'shop' },
  { path: '/news', view: newsView, tab: 'news' },
  { path: '/news/:tab', view: newsView, tab: 'news' },
  { path: '/settings', view: settingsView, tab: 'settings' },
  { path: '/menu', view: menuView, tab: 'menu' },
];

const app = document.getElementById('app');

function match(path) {
  const parts = path.split('?')[0].split('/').filter(Boolean);
  for (const r of ROUTES) {
    const rp = r.path.split('/').filter(Boolean);
    if (rp.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < rp.length; i++) {
      if (rp[i].startsWith(':')) params[rp[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (rp[i] !== parts[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

let shell = null;

function buildShell() {
  const coinsEl = h('b', null, '0');
  const coinLink = h('a', { class: 'coins-pill', href: '#/shop', title: '보유 코인' }, coinIcon(18), coinsEl);
  const connDot = h('span', { class: 'conn-dot', title: '서버 연결 상태' });
  const banner = h('div', { class: 'conn-banner', hidden: true }, h('span', { class: 'spinner' }), '서버와 연결이 끊어졌습니다. 다시 연결하는 중…');
  const nav = buildNav();
  const menuLink = h('a', { class: 'btn btn-ghost btn-icon topbar-menu', href: '#/menu', title: '전체 메뉴', 'aria-label': '전체 메뉴' }, icon('menu', 20));
  const settingsLink = h('a', { class: 'btn btn-ghost btn-icon topbar-settings', href: '#/settings', title: '설정', 'aria-label': '설정' }, icon('settings', 20));
  const bagLink = h('a', { class: 'btn btn-ghost btn-icon topbar-bag', href: '#/bag', title: '보관함', 'aria-label': '보관함' }, icon('backpack', 20));
  const mailBadge = h('span', { class: 'topbar-badge', hidden: true });
  const mailLink = h('a', { class: 'btn btn-ghost btn-icon topbar-mail', href: '#/mail', title: '우편함', 'aria-label': '우편함' }, icon('mail', 20), mailBadge);
  const view = h('main', { class: 'view', id: 'view' });
  const maint = maintenanceBar();
  const upd = updateBar();
  const maintTimer = setInterval(maint.draw, 30_000);
  const el = h('div', { class: 'shell' },
    h('header', { class: 'topbar' },
      h('a', { class: 'brand', href: '#/home' }, logoIcon(28),
        h('span', { class: 'brand-text' }, h('span', { class: 'brand-name' }, '아파트 시뮬레이터'), h('span', { class: 'brand-sub' }, 'ONLINE'))),
      h('div', { class: 'topbar-right' }, connDot, coinLink, bagLink, mailLink, settingsLink, menuLink)),
    nav.el, banner, h('div', { class: 'shell-bars' }, upd.el, maint.el), view);

  const offs = [
    on('me', () => { coinsEl.textContent = num(S.me?.coins); }),
    on('maintenance', maint.draw),
    on('update', upd.draw),
    on('mail', () => {
      const n = S.mailUnread || 0;
      const { notice = 0, letters = 0 } = S.mailUnreadBy || {};
      mailBadge.hidden = !n;
      mailBadge.textContent = n > 9 ? '9+' : String(n);
      mailBadge.classList.toggle('is-letters', !notice && letters > 0);
      mailLink.href = !notice && letters > 0 ? '#/mail/letters' : '#/mail';
      const parts = [notice && `운영 우편 ${notice}통`, letters && `회원 우편 ${letters}통`].filter(Boolean);
      mailLink.title = parts.length ? `우편함 · ${parts.join(' · ')}` : '우편함';
      mailLink.setAttribute('aria-label', parts.length ? `우편함 · 안 읽은 ${parts.join(' · ')}` : '우편함');
    }),
    on('conn', () => {
      connDot.className = `conn-dot is-${S.conn}`;
      connDot.title = { open: '연결됨', connecting: '연결 중…', closed: '연결 끊김', idle: '오프라인' }[S.conn] || '';
      banner.hidden = !S.booted || S.conn === 'open';
    }),
  ];
  coinsEl.textContent = num(S.me?.coins);
  maint.draw();
  upd.draw();
  emit('conn', 'mail');
  return {
    el, view, settingsLink,
    setTab(id, path) {
      nav.setActive(id, path);
      settingsLink.classList.toggle('is-active', id === 'settings');
      menuLink.classList.toggle('is-active', id === 'settings' || id === 'menu');
      mailLink.classList.toggle('is-active', id === 'mail');
      bagLink.classList.toggle('is-active', path === '/bag');
      if (path === '/bag') bagLink.setAttribute('aria-current', 'page'); else bagLink.removeAttribute('aria-current');
    },
    destroy() { offs.forEach(f => f()); nav.destroy(); clearInterval(maintTimer); },
  };
}

let cleanup = null;
let splashTimer = null;
let activeHash = '';
let confirmingLeave = false;

async function confirmLeave(msg, onConfirm) {
  if (confirmingLeave) return;
  confirmingLeave = true;
  try {
    toast('저장하지 않은 작업 내용이 있어요!', 'error', 2800);
    const ok = await confirmDialog(msg, {
      title: '저장하지 않고 나갈까요?',
      ok: '나가기',
      cancel: '계속 작업하기',
      danger: true,
    });
    if (ok) {
      clearLeaveGuard();
      onConfirm();
    }
  } finally {
    confirmingLeave = false;
  }
}

function showSplash() {
  if (shell) { shell.destroy(); shell = null; }
  const slow = h('p', { class: 'splash-slow', hidden: true }, '서버 연결이 늦어지고 있습니다. 잠시만 기다려 주세요…',
    h('br'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => { clearLeaveGuard(); A.logout(); go('/login'); } }, '로그인 화면으로'));
  render(app, h('div', { class: 'splash' },
    h('div', { class: 'splash-logo' }, logoIcon(56)),
    h('p', { class: 'splash-title' }, '아파트 시뮬레이터'),
    h('span', { class: 'spinner spinner-lg' }),
    slow));
  clearTimeout(splashTimer);
  splashTimer = setTimeout(() => { slow.hidden = false; }, 6000);
}

function navigate() {
  const path = location.hash.slice(1) || (S.token ? '/home' : '/login');
  const m = match(path) || match(S.token ? '/home' : '/login');
  const { route, params } = m;

  if (!route.public && !S.token) {
    if (location.hash.length > 2) A.rememberNext(path);
    clearLeaveGuard();
    return go('/login', true);
  }
  if (route.public && S.token) {
    clearLeaveGuard();
    return go('/home', true);
  }
  if (!route.public && !S.booted) { clearLeaveGuard(); cleanup?.(); cleanup = null; showSplash(); return; }

  const curHash = location.hash || `#${path}`;
  if (activeHash && curHash !== activeHash) {
    const msg = checkLeaveGuard();
    if (msg) {
      const targetHash = curHash;
      history.pushState(null, '', activeHash);
      confirmLeave(msg, () => { location.hash = targetHash; });
      return;
    }
    if (updateOnNavigate()) return;
  }

  clearTimeout(splashTimer);
  clearLeaveGuard();
  closeAllModals();

  cleanup?.();
  cleanup = null;
  activeHash = curHash;
  let container;
  if (route.bare) {
    if (shell) { shell.destroy(); shell = null; }
    container = h('div', { class: 'bare' });
    render(app, container);
  } else {
    if (!shell || !app.contains(shell.el)) { shell = buildShell(); render(app, shell.el); }
    shell.setTab(route.tab, route.path);
    container = shell.view;
    container.replaceChildren();
  }
  window.scrollTo(0, 0);
  try {
    cleanup = route.view.mount(container, params) || null;
  } catch (e) {
    console.error(e);
    render(container, h('div', { class: 'page' }, h('p', { class: 'error-text' }, `화면을 그리는 중 문제가 생겼습니다: ${e.message}`)));
  }
}

A.loadCachedMeta();
A.installPushHandlers();
ws.setHelloExtra(A.helloExtra);
installDragScroll();
installSound();
installGardenChime();
installDraftKeeper();

ws.on('state', (s) => { S.conn = s; emit('conn'); });
installUpdateCheck((fn) => ws.on('ready', fn));

ws.on('ready', async (m) => {
  try {
    S.serverOffset = m.serverTime - Date.now();
    await A.ensureMeta(m.metaVersion, m.meta);
    await A.bootstrap(m.userId, A.takeBoot(m));
    const first = !S.booted;
    S.booted = true;
    emit('booted', 'conn');
    if (first) navigate();
    else emit('resync');
    if (first && S.me?.pwTemp) askTempPassword();
  } catch (e) {
    toast(e.message, 'error');
  }
});

async function askTempPassword() {
  const ok = await confirmDialog('운영자가 보낸 임시 비밀번호로 로그인했습니다. 지금 새 비밀번호로 바꿀까요?', { title: '임시 비밀번호', ok: '바꾸러 가기', cancel: '나중에' });
  if (ok) go('/settings');
}

ws.on('auth-failed', (m) => {
  const wasIn = !!S.token;
  const suspended = m?.code === 4004 ? (S.suspendedMessage || '이용이 일시 정지된 계정입니다.') : '';
  A.saveToken(null);
  A.resetState();
  clearLeaveGuard();
  if (suspended) toast(suspended, 'error', 10000);
  else if (wasIn) toast('로그인이 만료되었습니다. 다시 로그인해 주세요.', 'error', 4000);
  go('/login', true);
});

ws.on('maintenance-kick', () => {
  const wasIn = !!S.token;
  A.saveToken(null);
  A.resetState();
  clearLeaveGuard();
  if (wasIn) toast('서버 점검이 시작되어 로그아웃되었습니다. 점검이 끝나면 다시 로그인해 주세요.', 'info', 8000);
  go('/login', true);
});

ws.on('server-error', (m) => toast(m.error || '서버 오류가 발생했습니다.', 'error'));

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a) return;
  const href = a.getAttribute('href');
  const cur = location.hash || (S.token ? '#/home' : '#/login');
  if (!href || href === cur) return;
  const msg = checkLeaveGuard();
  if (!msg) return;
  e.preventDefault();
  e.stopPropagation();
  confirmLeave(msg, () => { location.hash = href; });
}, true);

window.addEventListener('beforeunload', (e) => {
  if (checkLeaveGuard()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

setNavigator(navigate);
window.addEventListener('hashchange', navigate);

const saved = A.savedToken();
if (saved) { S.token = saved; ws.connect(saved); }
navigate();

