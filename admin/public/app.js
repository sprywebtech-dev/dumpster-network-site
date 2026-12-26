const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

const LABELS = { haul: 'Haul Rate', daily: 'Daily Rental', tonnage: 'Tonnage Fee' };
const DUMPSTERS = [[10, 'First box on the page: 10 yard dumpster'], [20, 'Second box: 20 yard dumpster'], [30, 'Third box: 30 yard dumpster']];
const fieldName = (field) => {
  const [kind, size] = field.split('_');
  if (LABELS[kind]) return `${size} yard ${LABELS[kind]}`;
  if (kind === 'junk') return `Junk removal, ${size}/10 truck`;
  return size === 'commercial' ? 'Commercial waste, monthly rate' : 'Residential garbage, rate';
};
const tidy = (value) => value.replace(/\s+/g, ' ').trim() || 'Call';

let sites = [];
let prices = {};
let site, city;

async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  } catch {
    throw new Error('No connection. Nothing was saved. Please check your internet and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== 'login') {
    $('login-error').textContent = 'You were signed out. Please sign in again.';
    showLogin();
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function showLogin() {
  $('app').hidden = true;
  $('login').hidden = false;
  $('password').focus();
  showSecurityCheck();
}

// Cloudflare Turnstile. Each pass works for one try only, so it starts over after every sign-in attempt.
let widget;
let securityOn = false;
async function showSecurityCheck() {
  try {
    if (widget !== undefined) return window.turnstile.reset(widget);
    if (securityOn) return;
    const { sitekey } = await (await fetch('/api/security-check')).json();
    if (!sitekey || securityOn) return;
    securityOn = true;
    await new Promise((resolve, reject) => {
      document.head.append(make('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', onload: resolve, onerror: reject }));
    });
    widget = window.turnstile.render('#security-check', { sitekey, action: 'login', size: $('security-check').clientWidth < 300 ? 'compact' : 'flexible', theme: 'light', 'error-callback': securityFailed });
  } catch {
    securityFailed();
  }
}
function securityFailed() {
  $('login-error').textContent = 'The security check could not load. Please refresh the page, or turn off your ad blocker for this page.';
}

async function start() {
  const response = await fetch('/api/prices');
  if (response.status === 401) return showLogin();
  const data = await response.json();
  if (!response.ok) { showLogin(); $('login-error').textContent = data.error; return; }
  ({ sites, prices } = data);
  $('login').hidden = true;
  $('app').hidden = false;
  $('site').replaceChildren(...sites.map((s) => make('option', { value: s.key, textContent: s.name })));
  const [siteKey, slug] = location.hash.slice(1).split('/');
  openSite(sites.find((s) => s.key === siteKey) ?? sites[0], slug);
}

const pageUrl = (c) => `${site.url}/service-city/${c.slug}/`;

function openSite(next, slug) {
  site = next;
  $('site').value = site.key;
  $('cities').replaceChildren(...site.cities.map((c) => {
    const button = make('button', { type: 'button', textContent: c.label });
    button.dataset.slug = c.slug;
    button.onclick = () => guard(() => openCity(c));
    const link = make('a', { className: 'view', href: pageUrl(c), target: '_blank', rel: 'noopener', textContent: 'View page ↗' });
    link.setAttribute('aria-label', `View the ${c.label} page (opens in a new tab)`);
    return make('li', {}, button, link);
  }));
  $('city-select').replaceChildren(...site.cities.map((c) => make('option', { value: c.slug, textContent: c.label })));
  openCity(site.cities.find((c) => c.slug === slug) ?? site.cities[0]);
}

function openCity(next) {
  city = next;
  history.replaceState(null, '', `#${site.key}/${city.slug}`);
  $('city-select').value = city.slug;
  for (const button of $('cities').querySelectorAll('button')) button.toggleAttribute('aria-current', button.dataset.slug === city.slug);
  $('page-title').textContent = city.label;
  $('page-site').textContent = `${site.name} (${site.domain})`;
  $('page-link').href = pageUrl(city);

  const group = (title, ...content) => make('section', { className: 'group' }, make('h2', { textContent: title }), ...content);
  const input = (field, label, tag = 'input') => {
    const box = make(tag, { id: field, name: field, maxLength: 300, placeholder: 'Call', value: current(site.key, city.slug, field) });
    return make('div', {}, make('label', { htmlFor: field, textContent: label }), box);
  };
  $('fields').replaceChildren(
    group('Dumpster Rental', ...DUMPSTERS.flatMap(([size, title]) => [
      make('h3', { textContent: title }),
      make('div', { className: 'row' }, ...Object.entries(LABELS).map(([kind, label]) => input(`${kind}_${size}`, label, 'textarea'))),
    ])),
    group('Junk Removal (starting at)', make('div', { className: 'row row--junk' }, ...Array.from({ length: 10 }, (_, i) => input(`junk_${i + 1}`, `${i + 1}/10 truck`)))),
    ...(site.waste ? [group('Waste Collection', make('div', { className: 'row' }, input('waste_commercial', 'Commercial, monthly rate'), input('waste_residential', 'Residential, rate')))] : []),
  );
  buildCopyLists();
  update('');
}

const current = (siteKey, slug, field) => prices[siteKey]?.[slug]?.[field] ?? 'Call';
const boxes = () => [...$('fields').querySelectorAll('input, textarea')];
const changedBoxes = () => boxes().filter((box) => tidy(box.value) !== current(site.key, city.slug, box.name));

function buildCopyLists() {
  $('copy').open = false;
  const same = (label) => label.toLowerCase().replace(/[^a-z]/g, '');
  const elsewhere = sites.filter((s) => s !== site).flatMap((s) => s.cities.filter((c) => same(c.label) === same(city.label)).map((c) => [s, c, s.name]));
  const here = site.cities.filter((c) => c !== city).map((c) => [site, c, c.label]);
  const list = (title, items) => {
    const checks = items.map(([s, c, label]) => {
      const box = make('input', { type: 'checkbox', onchange: () => update() });
      box.dataset.site = s.key;
      box.dataset.city = c.slug;
      return make('label', {}, box, label);
    });
    const all = make('button', { type: 'button', textContent: 'Select all' });
    all.onclick = () => {
      const inputs = checks.map((label) => label.firstChild);
      const on = !inputs.every((box) => box.checked);
      inputs.forEach((box) => (box.checked = on));
      all.textContent = on ? 'Clear all' : 'Select all';
      update();
    };
    return make('fieldset', {}, make('legend', {}, title, all), make('div', { className: 'checks' }, ...checks));
  };
  $('copy-lists').replaceChildren(
    ...(elsewhere.length ? [list(`${city.label} on your other websites`, elsewhere)] : []),
    list(`Other cities on ${site.name}`, here),
  );
}
const copyTargets = () => [...$('copy-lists').querySelectorAll('input:checked')].map((box) => ({ site: box.dataset.site, city: box.dataset.city }));

function update(message) {
  const changed = changedBoxes();
  for (const box of boxes()) box.classList.toggle('is-changed', changed.includes(box));
  $('save').disabled = $('discard').disabled = !changed.length;
  const targets = copyTargets().length;
  $('status').className = '';
  $('status').textContent = changed.length
    ? `${changed.length} price${changed.length > 1 ? 's' : ''} changed, not saved yet${targets ? ` (will also go on ${targets} other page${targets > 1 ? 's' : ''})` : ''}.`
    : message || 'No changes to save.';
}

/** Asks before leaving a page with unsaved prices. */
function guard(next, back = () => {}) {
  if (!changedBoxes().length) return next();
  const dialog = $('unsaved');
  dialog.returnValue = 'stay';
  dialog.onclose = () => (dialog.returnValue === 'discard' ? next() : back());
  dialog.showModal();
}
for (const button of $('unsaved').querySelectorAll('button')) button.onclick = () => $('unsaved').close(button.value);

const remember = (saved) => { for (const { site: s, city: c, field, value } of saved) ((prices[s] ??= {})[c] ??= {})[field] = value; };

$('editor').onsubmit = async (event) => {
  event.preventDefault();
  const changed = changedBoxes();
  if (!changed.length) return;
  const targets = [{ site: site.key, city: city.slug }, ...copyTargets()];
  const changes = targets.flatMap((target) =>
    changed
      .filter((box) => !box.name.startsWith('waste_') || sites.find((s) => s.key === target.site).waste)
      .map((box) => ({ ...target, field: box.name, value: tidy(box.value) })));
  $('save').disabled = true;
  $('status').textContent = 'Saving…';
  try {
    remember((await api('prices', { changes })).saved);
    for (const box of boxes()) box.value = current(site.key, city.slug, box.name);
    buildCopyLists();
    update(`Saved. The new prices are on the website now${targets.length > 1 ? ` (${targets.length} pages)` : ''}.`);
    $('status').className = 'good';
  } catch (error) {
    update();
    $('status').className = 'error';
    $('status').textContent = error.message;
  }
};
$('fields').oninput = () => update();
$('discard').onclick = () => { for (const box of boxes()) box.value = current(site.key, city.slug, box.name); update('Put back to the saved prices.'); };
$('site').onchange = () => { const next = sites.find((s) => s.key === $('site').value); guard(() => openSite(next), () => ($('site').value = site.key)); };
$('city-select').onchange = () => { const next = site.cities.find((c) => c.slug === $('city-select').value); guard(() => openCity(next), () => ($('city-select').value = city.slug)); };
window.addEventListener('beforeunload', (event) => { if (!$('app').hidden && city && changedBoxes().length) event.preventDefault(); });

$('login-form').onsubmit = async (event) => {
  event.preventDefault();
  $('login-error').textContent = '';
  const turnstile = widget === undefined ? undefined : window.turnstile.getResponse(widget);
  if (securityOn && !turnstile) {
    if (widget === undefined) securityFailed();
    else $('login-error').textContent = 'Please finish the security check first.';
    return;
  }
  try {
    await api('login', { password: $('password').value, turnstile });
    $('password').value = '';
    await start();
  } catch (error) {
    $('login-error').textContent = error.message;
    if (widget !== undefined) window.turnstile.reset(widget);
  }
};
$('logout').onclick = () => guard(async () => { await api('logout', {}); city = undefined; $('login-error').textContent = ''; showLogin(); });

function show(view) {
  for (const name of ['prices', 'changes']) {
    $(`${name}-view`).hidden = name !== view;
    $(`show-${name}`).toggleAttribute('aria-current', name === view);
  }
}
$('show-prices').onclick = () => { show('prices'); openCity(city); };
$('show-changes').onclick = () => guard(async () => { openCity(city); show('changes'); await loadChanges(); });

async function loadChanges() {
  $('changes-error').textContent = '';
  try {
    const { changes } = await api('changes');
    $('changes').replaceChildren(...changes.map((change) => {
      const s = sites.find((x) => x.key === change.site);
      const undo = make('button', { type: 'button', textContent: 'Put back', disabled: current(change.site, change.city, change.field) !== change.new_value });
      undo.onclick = async () => {
        undo.disabled = true;
        try {
          remember((await api('prices', { changes: [{ site: change.site, city: change.city, field: change.field, value: change.old_value }] })).saved);
          await loadChanges();
        } catch (error) { $('changes-error').textContent = error.message; }
      };
      const cells = [new Date(change.changed_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), s?.name ?? change.site, s?.cities.find((c) => c.slug === change.city)?.label ?? change.city, fieldName(change.field), change.old_value, change.new_value];
      return make('tr', {}, ...cells.map((text) => make('td', { textContent: text })), make('td', {}, undo));
    }));
    if (!changes.length) $('changes').replaceChildren(make('tr', {}, make('td', { colSpan: 7, textContent: 'No prices have been changed yet.' })));
  } catch (error) { $('changes-error').textContent = error.message; }
}

start();
