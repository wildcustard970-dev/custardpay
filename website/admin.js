const adminApi = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return {};
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'The server request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return data;
};

const adminState = {
  placements: [],
  payouts: [],
  inquiries: [],
  toastTimer: null,
};

function showLogin(message = '') {
  document.querySelector('#admin-login').hidden = false;
  document.querySelector('#admin-console').hidden = true;
  document.querySelector('#admin-session-controls').hidden = true;
  const messageElement = document.querySelector('#admin-login-message');
  messageElement.textContent = message;
  messageElement.classList.remove('success');
}

function showConsole() {
  document.querySelector('#admin-login').hidden = true;
  document.querySelector('#admin-console').hidden = false;
  document.querySelector('#admin-session-controls').hidden = false;
  document.querySelector('#admin-login-message').textContent = '';
}

function showToast(message, type = 'success') {
  const toast = document.querySelector('#admin-toast');
  toast.textContent = message;
  toast.classList.toggle('error', type === 'error');
  toast.classList.add('visible');
  clearTimeout(adminState.toastTimer);
  adminState.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

function setActiveView(view) {
  document.querySelectorAll('.admin-tab').forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.admin-view').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== view;
  });
  const titles = {
    overview: 'Operations overview',
    placements: 'Placement reviews',
    payouts: 'Payout requests',
    support: 'Support inbox',
  };
  document.querySelector('.page-heading h1').textContent = titles[view];
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function statusBadge(status) {
  const badge = document.createElement('span');
  badge.className = `status-badge status-${String(status).toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
  badge.textContent = String(status).replace(/-/g, ' ');
  return badge;
}

function addDetail(parent, label, value) {
  const item = document.createElement('span');
  const key = document.createElement('strong');
  key.textContent = `${label}:`;
  item.append(key, document.createTextNode(value || '—'));
  parent.append(item);
}

function actionButton(label, className, action) {
  const button = document.createElement('button');
  button.className = `button ${className}`;
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await action();
      await loadData();
      showToast('Review status updated.');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function addEmptyState(container, message) {
  const empty = document.createElement('p');
  empty.className = 'empty-state';
  empty.textContent = message;
  container.append(empty);
}

function renderPlacements() {
  const list = document.querySelector('#placements-list');
  list.replaceChildren();
  if (!adminState.placements.length) {
    addEmptyState(list, 'No ad placements have been submitted.');
    return;
  }
  adminState.placements.forEach((placement) => {
    const card = document.createElement('article');
    card.className = 'record-card';
    const top = document.createElement('div');
    top.className = 'record-top';
    const title = document.createElement('div');
    const name = document.createElement('h3');
    name.textContent = placement.name;
    const owner = document.createElement('p');
    owner.textContent = placement.email;
    title.append(name, owner);
    top.append(title, statusBadge(placement.status));
    const details = document.createElement('div');
    details.className = 'record-details';
    addDetail(details, 'Format', placement.format);
    addDetail(details, 'Ad unit ID', placement.adUnitId);
    addDetail(details, 'Created', new Date(placement.createdAt).toLocaleString());
    card.append(top, details);
    const actions = document.createElement('div');
    actions.className = 'record-actions';
    if (placement.status !== 'verified') {
      actions.append(actionButton('Approve placement', 'button-approve', () => reviewPlacement(placement.id, 'verified')));
    }
    if (placement.status !== 'rejected') {
      actions.append(actionButton('Reject', 'button-danger', () => reviewPlacement(placement.id, 'rejected')));
    }
    if (actions.childElementCount) card.append(actions);
    list.append(card);
  });
}

function renderPayouts() {
  const list = document.querySelector('#payouts-list');
  list.replaceChildren();
  if (!adminState.payouts.length) {
    addEmptyState(list, 'No payout requests have been submitted.');
    return;
  }
  adminState.payouts.forEach((payout) => {
    const card = document.createElement('article');
    card.className = 'record-card';
    const top = document.createElement('div');
    top.className = 'record-top';
    const title = document.createElement('div');
    const id = document.createElement('h3');
    id.textContent = payout.id;
    const owner = document.createElement('p');
    owner.textContent = payout.email;
    title.append(id, owner);
    top.append(title, statusBadge(payout.status));
    const details = document.createElement('div');
    details.className = 'record-details';
    addDetail(details, 'Amount', new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(payout.amountCents / 100));
    addDetail(details, 'Method', payout.payoutMethod);
    addDetail(details, 'Requested', new Date(payout.createdAt).toLocaleString());
    card.append(top, details);
    if (payout.status === 'pending' || payout.status === 'approved') {
      const actions = document.createElement('div');
      actions.className = 'record-actions';
      if (payout.status === 'pending') {
        actions.append(actionButton('Approve request', 'button-approve', () => reviewPayout(payout.id, 'approved')));
      } else {
        actions.append(actionButton('Mark paid', 'button-approve', () => reviewPayout(payout.id, 'paid')));
      }
      actions.append(actionButton('Reject', 'button-danger', () => reviewPayout(payout.id, 'rejected')));
      card.append(actions);
    }
    list.append(card);
  });
}

function renderInquiries() {
  const list = document.querySelector('#support-list');
  list.replaceChildren();
  if (!adminState.inquiries.length) {
    addEmptyState(list, 'The support inbox is empty.');
    return;
  }
  adminState.inquiries.forEach((inquiry) => {
    const card = document.createElement('article');
    card.className = 'record-card';
    const top = document.createElement('div');
    top.className = 'record-top';
    const title = document.createElement('div');
    const subject = document.createElement('h3');
    subject.textContent = inquiry.subject;
    const owner = document.createElement('p');
    owner.textContent = inquiry.email;
    title.append(subject, owner);
    top.append(title, statusBadge(inquiry.status));
    const details = document.createElement('div');
    details.className = 'record-details';
    addDetail(details, 'Received', new Date(inquiry.createdAt).toLocaleString());
    addDetail(details, 'Reference', inquiry.id);
    const message = document.createElement('p');
    message.className = 'record-message';
    message.textContent = inquiry.message;
    card.append(top, details, message);
    const actions = document.createElement('div');
    actions.className = 'record-actions';
    const nextStatus = inquiry.status === 'resolved' ? 'open' : 'resolved';
    actions.append(actionButton(
      nextStatus === 'resolved' ? 'Mark resolved' : 'Reopen inquiry',
      nextStatus === 'resolved' ? 'button-approve' : 'button-quiet',
      () => reviewInquiry(inquiry.id, nextStatus),
    ));
    card.append(actions);
    list.append(card);
  });
}

function renderOverview() {
  const pendingPlacements = adminState.placements.filter((item) => item.status === 'pending-review').length;
  const pendingPayouts = adminState.payouts.filter((item) => item.status === 'pending').length;
  const openInquiries = adminState.inquiries.filter((item) => item.status === 'open').length;
  document.querySelector('#placement-total').textContent = adminState.placements.length;
  document.querySelector('#placement-pending').textContent = `${pendingPlacements} waiting for review`;
  document.querySelector('#payout-total').textContent = adminState.payouts.length;
  document.querySelector('#payout-pending').textContent = `${pendingPayouts} waiting for review`;
  document.querySelector('#support-total').textContent = adminState.inquiries.length;
  document.querySelector('#support-open').textContent = `${openInquiries} open inquiries`;
  document.querySelector('#attention-placements').textContent = pendingPlacements;
  document.querySelector('#attention-payouts').textContent = pendingPayouts;
  document.querySelector('#attention-support').textContent = openInquiries;
}

async function reviewPlacement(id, status) {
  await adminApi(`/api/admin/placements/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

async function reviewPayout(id, status) {
  await adminApi(`/api/admin/payouts/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

async function reviewInquiry(id, status) {
  await adminApi(`/api/admin/support/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

async function loadData() {
  try {
    const [placements, payouts, support] = await Promise.all([
      adminApi('/api/admin/placements'),
      adminApi('/api/admin/payouts'),
      adminApi('/api/admin/support'),
    ]);
    adminState.placements = placements.placements;
    adminState.payouts = payouts.payouts;
    adminState.inquiries = support.inquiries;
    renderOverview();
    renderPlacements();
    renderPayouts();
    renderInquiries();
  } catch (error) {
    if (error.status === 401) {
      showLogin('Your administrator session expired. Please sign in again.');
      return;
    }
    showToast(error.message, 'error');
  }
}

async function checkSession() {
  try {
    await adminApi('/api/admin/session');
    showConsole();
    await loadData();
  } catch (error) {
    showLogin(error.status === 401 ? '' : error.message);
  }
}

async function signIn(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const button = document.querySelector('#admin-login-button');
  const message = document.querySelector('#admin-login-message');
  button.disabled = true;
  message.textContent = '';
  try {
    await adminApi('/api/admin/session', {
      method: 'POST',
      body: JSON.stringify({
        username: formData.get('username'),
        password: formData.get('password'),
      }),
    });
    form.reset();
    window.location.assign('/admin/manage');
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function signOut() {
  try {
    await adminApi('/api/admin/session', { method: 'DELETE' });
    adminState.placements = [];
    adminState.payouts = [];
    adminState.inquiries = [];
    showLogin('You have signed out.');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

document.querySelector('#admin-login-form').addEventListener('submit', signIn);
document.querySelector('#admin-logout').addEventListener('click', signOut);
document.querySelector('#admin-refresh').addEventListener('click', loadData);
document.querySelector('#admin-password-toggle').addEventListener('click', (event) => {
  const password = document.querySelector('#admin-password');
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  event.currentTarget.textContent = visible ? 'Hide' : 'Show';
  event.currentTarget.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  event.currentTarget.setAttribute('aria-pressed', String(visible));
});
document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => setActiveView(button.dataset.view));
});

checkSession();
