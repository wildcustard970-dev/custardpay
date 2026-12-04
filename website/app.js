const TOKEN_KEY = 'publisher-pay-auth-token';
const API_BASE = '/api';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  authMode: 'login',
  earnings: null,
  placements: [],
  payouts: [],
  profile: {},
  chatMessages: [],
  toastTimer: null,
};

const pages = {
  overview: 'Overview',
  placements: 'Ad units',
  payouts: 'Payouts',
  account: 'Account',
  profile: 'Manage your account',
  security: 'Security',
  help: 'Help center',
};

const money = (cents) => new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
}).format((Number(cents) || 0) / 100);

function showToast(message, type = 'success') {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.toggle('error', type === 'error');
  toast.classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function goToPage(page) {
  if (!pages[page]) return;
  if (!state.user && page !== 'account') {
    showAuthGate();
    return;
  }
  document.querySelectorAll('.page-section').forEach((section) => {
    section.classList.toggle('active', section.id === `page-${page}`);
  });
  document.querySelectorAll('[data-page]').forEach((button) => {
    button.classList.toggle('active', button.dataset.page === page && button.classList.contains('nav-link'));
  });
  document.querySelector('#current-section').textContent = pages[page];
  if (page === 'placements') renderPlacements();
  if (page === 'payouts') renderPayouts();
  if (page === 'account') renderAccount();
  if (page === 'profile') loadProfile();
  if (page === 'security') renderSecurity();
  if (page === 'help') {
    loadSupportInquiries();
    checkChatStatus();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateAccountIdentity(user) {
  const displayName = user.fullName || user.email.split('@')[0];
  const initial = displayName.slice(0, 1).toUpperCase() || 'P';
  document.querySelector('#profile-name').textContent = displayName;
  document.querySelector('#profile-email').textContent = user.email;
  document.querySelector('#avatar-initials').textContent = initial;
  document.querySelector('.top-avatar').textContent = initial;
  document.querySelector('#account-menu-name').textContent = displayName;
  document.querySelector('#account-menu-email').textContent = user.email;
  document.querySelector('#account-menu-avatar').textContent = user.avatarDataUrl ? '' : initial;
  document.querySelector('#account-menu-avatar').style.backgroundImage = user.avatarDataUrl
    ? `url("${user.avatarDataUrl}")`
    : '';
  document.querySelector('#account-menu-avatar').classList.toggle('has-photo', Boolean(user.avatarDataUrl));
  setPresence(true);
}

function setPresence(isOnline) {
  document.querySelectorAll('.presence-state').forEach((indicator) => {
    indicator.classList.toggle('is-online', isOnline);
    indicator.classList.toggle('is-offline', !isOnline);
    indicator.querySelector('span').textContent = isOnline ? 'Online' : 'Offline';
  });
}

function setSignedIn(user, token) {
  state.user = user;
  state.profile = user;
  state.token = token;
  localStorage.setItem(TOKEN_KEY, token);
  document.documentElement.classList.remove('auth-required');
  updateAccountIdentity(user);
  renderAccount();
  refreshDashboard();
}

function setSignedOut() {
  state.user = null;
  state.token = '';
  state.earnings = null;
  state.placements = [];
  state.payouts = [];
  state.profile = {};
  state.chatMessages = [];
  localStorage.removeItem(TOKEN_KEY);
  document.querySelector('#profile-name').textContent = 'Your account';
  document.querySelector('#profile-email').textContent = 'Sign in to get started';
  document.querySelector('#avatar-initials').textContent = 'C';
  document.querySelector('.top-avatar').textContent = 'C';
  document.querySelector('#account-menu-name').textContent = 'Your account';
  document.querySelector('#account-menu-email').textContent = 'Sign in to get started';
  document.querySelector('#account-menu-avatar').textContent = 'C';
  document.querySelector('#account-menu-avatar').style.backgroundImage = '';
  document.querySelector('#account-menu-avatar').classList.remove('has-photo');
  setPresence(false);
  showAuthGate();
  renderDashboard();
  renderAccount();
}

function showAuthGate() {
  document.documentElement.classList.add('auth-required');
  document.querySelectorAll('.page-section').forEach((section) => {
    section.classList.toggle('active', section.id === 'page-account');
  });
  document.querySelector('#current-section').textContent = 'Account';
  renderAccount();
}

async function refreshDashboard() {
  if (!state.token) {
    renderDashboard();
    return;
  }
  try {
    const [earnings, placements, payouts] = await Promise.all([
      api('/earnings'),
      api('/placements'),
      api('/payouts'),
    ]);
    state.earnings = earnings;
    state.placements = placements.placements;
    state.payouts = payouts.payouts;
    renderDashboard();
    loadAnnouncements();
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      setSignedOut();
      showToast(error.message, 'error');
    } else {
      showToast(error.message, 'error');
    }
  }
}

async function loadAnnouncements() {
  const section = document.querySelector('#public-announcements');
  const list = document.querySelector('#public-announcement-list');
  try {
    const data = await api('/announcements');
    list.replaceChildren();
    data.announcements.forEach((announcement) => {
      const article = document.createElement('article');
      article.className = 'site-announcement';
      const title = document.createElement('h3');
      title.textContent = announcement.title;
      const message = document.createElement('p');
      message.textContent = announcement.message;
      article.append(title, message);
      list.append(article);
    });
    section.hidden = data.announcements.length === 0;
  } catch (error) {
    section.hidden = true;
    showToast(`Publisher updates could not be loaded: ${error.message}`, 'error');
  }
}

function renderDashboard() {
  const earnings = state.earnings || { availableCents: 0, grossCents: 0, verifiedImpressions: 0 };
  document.querySelector('#hero-earnings').textContent = money(earnings.grossCents);
  document.querySelector('#metric-balance').textContent = money(earnings.availableCents);
  document.querySelector('#metric-gross').textContent = money(earnings.grossCents);
  document.querySelector('#metric-impressions').textContent = Number(earnings.verifiedImpressions || 0).toLocaleString('en-US');
  document.querySelector('#payout-balance').textContent = money(earnings.availableCents);
  document.querySelector('#request-payout-button').disabled = !state.user || earnings.availableCents < 2500;
  document.querySelector('#request-payout-button').title = !state.user
    ? 'Sign in to request payout review'
    : earnings.availableCents < 2500
      ? 'Available balance must reach $25.00'
      : '';
  renderPlacements();
  renderPayouts();
}

function statusClass(status) {
  if (status === 'verified') return 'status-verified';
  if (status === 'rejected') return 'status-rejected';
  return '';
}

function renderPlacements() {
  const rows = document.querySelector('#placement-rows');
  const count = document.querySelector('#placement-count');
  count.textContent = `${state.placements.length} ${state.placements.length === 1 ? 'unit' : 'units'}`;
  if (!state.user) {
    rows.innerHTML = '<tr><td class="empty-cell" colspan="4">Sign in to view and manage your ad units.</td></tr>';
    return;
  }
  if (!state.placements.length) {
    rows.innerHTML = '<tr><td class="empty-cell" colspan="4">No ad units yet. Add a placement to get started.</td></tr>';
    return;
  }
  rows.replaceChildren(...state.placements.map((placement) => {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.innerHTML = `<span class="placement-cell"><span class="unit-icon" aria-hidden="true">▦</span><span><span class="placement-name"></span><span class="placement-id"></span></span></span>`;
    cell.querySelector('.placement-name').textContent = placement.name;
    cell.querySelector('.placement-id').textContent = placement.id;
    const format = document.createElement('td');
    format.textContent = placement.format;
    const adUnit = document.createElement('td');
    adUnit.textContent = placement.adUnitId || 'Not connected';
    const status = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `status-pill ${statusClass(placement.status)}`;
    badge.textContent = placement.status.replace('-', ' ');
    status.append(badge);
    row.append(cell, format, adUnit, status);
    return row;
  }));
}

function renderPayouts() {
  const rows = document.querySelector('#payout-rows');
  if (!state.user) {
    rows.innerHTML = '<tr><td class="empty-cell" colspan="5">Sign in to view your payout history.</td></tr>';
    return;
  }
  if (!state.payouts.length) {
    rows.innerHTML = '<tr><td class="empty-cell" colspan="5">No payout requests yet.</td></tr>';
    return;
  }
  rows.replaceChildren(...state.payouts.map((payout) => {
    const row = document.createElement('tr');
    const id = document.createElement('td');
    id.textContent = payout.id.slice(0, 16);
    const date = document.createElement('td');
    date.textContent = new Date(payout.createdAt).toLocaleDateString();
    const method = document.createElement('td');
    method.textContent = payout.payoutMethod === 'manual' ? 'Manual review' : payout.payoutMethod;
    const amount = document.createElement('td');
    amount.textContent = money(payout.amountCents);
    const status = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `status-pill ${statusClass(payout.status)}`;
    badge.textContent = payout.status.replace('-', ' ');
    status.append(badge);
    row.append(id, date, method, amount, status);
    return row;
  }));
}

function renderAccount() {
  const form = document.querySelector('#account-form');
  const signedIn = document.querySelector('#signed-in-panel');
  form.hidden = Boolean(state.user);
  signedIn.hidden = !state.user;
  document.querySelector('.auth-switch').hidden = Boolean(state.user);
  if (state.user) {
    document.querySelector('#signed-in-email').textContent = state.user.email;
  }
}

function renderProfilePhoto() {
  const image = document.querySelector('#profile-avatar-image');
  const fallback = document.querySelector('#profile-avatar-fallback');
  const hasPhoto = Boolean(state.profile.avatarDataUrl);
  image.hidden = !hasPhoto;
  fallback.hidden = hasPhoto;
  if (hasPhoto) image.src = state.profile.avatarDataUrl;
  document.querySelector('#remove-profile-photo').hidden = !hasPhoto;
}

async function loadProfile() {
  try {
    const data = await api('/profile');
    state.user = data.user;
    state.profile = data.user;
    updateAccountIdentity(data.user);
    document.querySelector('#profile-full-name').value = data.user.fullName;
    document.querySelector('#profile-phone').value = data.user.phone;
    document.querySelector('#profile-region').value = data.user.region;
    document.querySelector('#profile-website').value = data.user.website;
    document.querySelector('#profile-bio').value = data.user.bio;
    document.querySelector('#profile-photo').value = '';
    renderProfilePhoto();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const button = document.querySelector('#profile-save-button');
  button.disabled = true;
  try {
    const data = await api('/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: formData.get('fullName'),
        phone: formData.get('phone'),
        region: formData.get('region'),
        website: formData.get('website'),
        bio: formData.get('bio'),
        avatarDataUrl: state.profile.avatarDataUrl || '',
      }),
    });
    state.user = data.user;
    state.profile = data.user;
    updateAccountIdentity(data.user);
    renderProfilePhoto();
    showToast('Your profile has been saved.');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function renderSecurity() {
  if (!state.user) return;
  document.querySelector('#security-email').textContent = state.user.email;
  document.querySelector('#security-created').textContent = state.user.createdAt
    ? new Date(state.user.createdAt).toLocaleDateString()
    : 'Not available';
}

async function changePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const newPassword = formData.get('newPassword');
  if (newPassword !== formData.get('confirmNewPassword')) {
    showToast('The new passwords do not match.', 'error');
    document.querySelector('#confirm-new-password').focus();
    return;
  }
  const button = document.querySelector('#password-change-button');
  button.disabled = true;
  try {
    await api('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: formData.get('currentPassword'),
        newPassword,
      }),
    });
    form.reset();
    showToast('Your password has been updated.');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function renderSupportInquiries(inquiries) {
  const list = document.querySelector('#support-history-list');
  list.replaceChildren();
  if (!inquiries.length) {
    const empty = document.createElement('p');
    empty.className = 'field-hint';
    empty.textContent = 'No inquiries yet.';
    list.append(empty);
    return;
  }
  inquiries.forEach((inquiry) => {
    const item = document.createElement('article');
    item.className = 'support-history-item';
    const heading = document.createElement('div');
    const subject = document.createElement('strong');
    subject.textContent = inquiry.subject;
    const status = document.createElement('span');
    status.className = 'status-pill';
    status.textContent = inquiry.status;
    heading.append(subject, status);
    const message = document.createElement('p');
    message.textContent = inquiry.message;
    const date = document.createElement('small');
    date.textContent = new Date(inquiry.createdAt).toLocaleString();
    item.append(heading, message, date);
    list.append(item);
  });
}

async function loadSupportInquiries() {
  try {
    const data = await api('/support');
    renderSupportInquiries(data.inquiries);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function checkChatStatus() {
  const status = document.querySelector('#chat-connection-status');
  try {
    const data = await api('/chat/status');
    status.textContent = data.configured ? 'Web search ready' : 'Server API key required';
    status.classList.toggle('chat-needs-setup', !data.configured);
    status.closest('small').classList.toggle('chat-needs-setup', !data.configured);
  } catch (error) {
    status.textContent = 'Assistant unavailable';
    status.classList.add('chat-needs-setup');
    status.closest('small').classList.add('chat-needs-setup');
    showToast(error.message, 'error');
  }
}

async function submitSupportInquiry(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const button = document.querySelector('#support-submit-button');
  button.disabled = true;
  try {
    const data = await api('/support', {
      method: 'POST',
      body: JSON.stringify({
        subject: formData.get('subject'),
        message: formData.get('message'),
      }),
    });
    form.reset();
    await loadSupportInquiries();
    showToast(`Inquiry sent. Reference: ${data.inquiry.id.slice(-8)}.`);
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function renderChatMessages() {
  const container = document.querySelector('#chat-messages');
  container.replaceChildren();
  state.chatMessages.forEach((message) => {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${message.role === 'assistant' ? 'assistant-bubble' : 'user-bubble'}`;
    const text = document.createElement('p');
    text.textContent = message.content;
    bubble.append(text);
    if (message.role === 'assistant' && message.citations && message.citations.length) {
      const sources = document.createElement('div');
      sources.className = 'chat-citations';
      const label = document.createElement('strong');
      label.textContent = 'Sources';
      sources.append(label);
      message.citations.forEach((citation) => {
        const link = document.createElement('a');
        link.href = citation.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = citation.title;
        sources.append(link);
      });
      bubble.append(sources);
    }
    container.append(bubble);
  });
  container.scrollTop = container.scrollHeight;
}

async function sendChatMessage(event) {
  event.preventDefault();
  const input = document.querySelector('#chat-input');
  const content = input.value.trim();
  if (!content) return;
  state.chatMessages.push({ role: 'user', content });
  input.value = '';
  renderChatMessages();
  const button = document.querySelector('#chat-send-button');
  button.disabled = true;
  try {
    const data = await api('/chat', {
      method: 'POST',
      body: JSON.stringify({ messages: state.chatMessages.slice(-12).map(({ role, content: text }) => ({ role, content: text })) }),
    });
    state.chatMessages.push({ role: 'assistant', content: data.reply, citations: data.citations });
    renderChatMessages();
  } catch (error) {
    state.chatMessages.push({
      role: 'assistant',
      content: error.message,
      citations: [],
    });
    renderChatMessages();
  } finally {
    button.disabled = false;
    input.focus();
  }
}

function setAuthMode(mode) {
  state.authMode = mode;
  const registering = mode === 'register';
  document.querySelector('#login-mode').classList.toggle('active', !registering);
  document.querySelector('#login-mode').setAttribute('aria-selected', String(!registering));
  document.querySelector('#register-mode').classList.toggle('active', registering);
  document.querySelector('#register-mode').setAttribute('aria-selected', String(registering));
  document.querySelector('#account-form-title').textContent = registering ? 'Create your account' : 'Welcome back';
  document.querySelector('#account-form-description').textContent = registering
    ? 'Set up your secure Custardpay account.'
    : 'Sign in to continue to your publisher workspace.';
  document.querySelector('#auth-submit').textContent = registering ? 'Create account' : 'Sign in';
  document.querySelector('#password').autocomplete = registering ? 'new-password' : 'current-password';
  document.querySelector('#confirm-field').hidden = !registering;
  document.querySelector('#confirm-password').required = registering;
  document.querySelector('#password-hint').hidden = !registering;
  document.querySelector('#auth-terms').hidden = !registering;
  document.querySelector('#license-accepted').required = registering;
  document.querySelector('#privacy-acknowledged').required = registering;
  document.querySelector('#password').value = '';
  document.querySelector('#confirm-password').value = '';
  document.querySelector('#license-accepted').checked = false;
  document.querySelector('#privacy-acknowledged').checked = false;
  document.querySelector('#password').type = 'password';
  document.querySelector('#password-toggle').textContent = 'Show';
  document.querySelector('#password-toggle').setAttribute('aria-label', 'Show password');
}

async function authenticate(mode) {
  const form = document.querySelector('#account-form');
  if (!form.reportValidity()) return;
  const formData = new FormData(form);
  if (mode === 'register' && formData.get('password') !== formData.get('confirmPassword')) {
    showToast('The passwords do not match.', 'error');
    document.querySelector('#confirm-password').focus();
    return;
  }
  const submitButton = document.querySelector('#auth-submit');
  submitButton.disabled = true;
  form.setAttribute('aria-busy', 'true');
  try {
    const data = await api(`/auth/${mode}`, {
      method: 'POST',
      body: JSON.stringify({
        email: formData.get('email'),
        password: formData.get('password'),
        ...(mode === 'register' ? {
          licenseAccepted: formData.get('licenseAccepted') === 'on',
          privacyAcknowledged: formData.get('privacyAcknowledged') === 'on',
        } : {}),
      }),
    });
    setSignedIn(data.user, data.token);
    form.reset();
    showToast(mode === 'register' ? 'Your account is ready.' : 'Welcome back.');
    goToPage('overview');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    submitButton.disabled = false;
    form.removeAttribute('aria-busy');
  }
}

async function createPlacement(event) {
  event.preventDefault();
  if (!state.user) {
    document.querySelector('#placement-dialog').close();
    goToPage('account');
    showToast('Sign in before adding an ad unit.', 'error');
    return;
  }
  const form = event.currentTarget;
  const formData = new FormData(form);
  try {
    await api('/placements', {
      method: 'POST',
      body: JSON.stringify({
        name: formData.get('name'),
        format: formData.get('format'),
        adUnitId: formData.get('adUnitId'),
      }),
    });
    form.reset();
    document.querySelector('#placement-dialog').close();
    await refreshDashboard();
    goToPage('placements');
    showToast('Ad unit added and sent for review.');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function requestPayout() {
  if (!state.user) {
    goToPage('account');
    showToast('Sign in to request payout review.', 'error');
    return;
  }
  try {
    await api('/payouts', { method: 'POST', body: '{}' });
    await refreshDashboard();
    showToast('Payout request submitted for manual review.');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function init() {
  const now = new Date();
  document.querySelector('#today-label').textContent = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).toUpperCase();

  const hero = document.querySelector('.welcome-banner');
  const supportsPointerTilt = window.matchMedia('(pointer: fine)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (supportsPointerTilt) {
    hero.addEventListener('pointermove', (event) => {
      const bounds = hero.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      hero.style.setProperty('--tilt-x', `${x * 12}deg`);
      hero.style.setProperty('--tilt-y', `${-y * 9}deg`);
    });
    hero.addEventListener('pointerleave', () => {
      hero.style.setProperty('--tilt-x', '0deg');
      hero.style.setProperty('--tilt-y', '0deg');
    });
  }

  document.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.closest('.account-menu')) {
        document.querySelector('#account-menu').hidden = true;
        document.querySelector('#account-menu-button').setAttribute('aria-expanded', 'false');
      }
      goToPage(button.dataset.page);
    });
  });
  const accountMenuButton = document.querySelector('#account-menu-button');
  const accountMenu = document.querySelector('#account-menu');
  accountMenuButton.addEventListener('click', (event) => {
    event.stopPropagation();
    const opening = accountMenu.hidden;
    accountMenu.hidden = !opening;
    accountMenuButton.setAttribute('aria-expanded', String(opening));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.account-menu-wrap')) {
      accountMenu.hidden = true;
      accountMenuButton.setAttribute('aria-expanded', 'false');
    }
  });
  document.querySelector('#account-sign-out-button').addEventListener('click', () => {
    accountMenu.hidden = true;
    accountMenuButton.setAttribute('aria-expanded', 'false');
    setSignedOut();
    showToast('You have signed out.');
  });
  document.querySelector('#account-form').addEventListener('submit', (event) => {
    event.preventDefault();
    authenticate(state.authMode);
  });
  document.querySelector('#profile-form').addEventListener('submit', saveProfile);
  document.querySelector('#profile-photo').addEventListener('change', (event) => {
    const file = event.currentTarget.files[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      event.currentTarget.value = '';
      showToast('Profile photo must be 512 KB or smaller.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result !== 'string') {
        showToast('The selected photo could not be read.', 'error');
        return;
      }
      state.profile.avatarDataUrl = reader.result;
      renderProfilePhoto();
    });
    reader.addEventListener('error', () => showToast('The selected photo could not be read.', 'error'));
    reader.readAsDataURL(file);
  });
  document.querySelector('#remove-profile-photo').addEventListener('click', () => {
    state.profile.avatarDataUrl = '';
    document.querySelector('#profile-photo').value = '';
    renderProfilePhoto();
  });
  document.querySelector('#password-change-form').addEventListener('submit', changePassword);
  document.querySelector('#support-form').addEventListener('submit', submitSupportInquiry);
  document.querySelector('#chat-form').addEventListener('submit', sendChatMessage);
  document.querySelector('#login-mode').addEventListener('click', () => setAuthMode('login'));
  document.querySelector('#register-mode').addEventListener('click', () => setAuthMode('register'));
  document.querySelector('#password-toggle').addEventListener('click', (event) => {
    const password = document.querySelector('#password');
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    event.currentTarget.textContent = visible ? 'Hide' : 'Show';
    event.currentTarget.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  });
  document.querySelector('#sign-out-button').addEventListener('click', () => {
    setSignedOut();
    showToast('You have signed out.');
  });
  document.querySelector('#new-placement-button').addEventListener('click', () => {
    if (!state.user) {
      goToPage('account');
      showToast('Sign in before adding an ad unit.', 'error');
      return;
    }
    document.querySelector('#placement-dialog').showModal();
  });
  document.querySelector('#cancel-placement').addEventListener('click', () => {
    document.querySelector('#placement-dialog').close();
  });
  document.querySelector('#placement-form').addEventListener('submit', createPlacement);
  document.querySelector('#request-payout-button').addEventListener('click', requestPayout);

  setAuthMode('login');
  renderAccount();
  renderDashboard();
  if (!state.token) {
    showAuthGate();
    return;
  }
  try {
    const data = await api('/me');
    state.user = data.user;
    state.profile = data.user;
    document.documentElement.classList.remove('auth-required');
    updateAccountIdentity(data.user);
    renderAccount();
    goToPage('overview');
    await refreshDashboard();
  } catch (error) {
    setSignedOut();
    if (error.status === 403) showToast(error.message, 'error');
  }
}

init();
