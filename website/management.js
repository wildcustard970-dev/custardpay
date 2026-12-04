const managementApi = async (path, options = {}) => {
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
    if (response.status === 401) window.location.assign('/admin');
    throw error;
  }
  return data;
};

const managementState = {
  users: [],
  announcements: [],
  editingAnnouncementId: '',
  toastTimer: null,
};

function showManagementToast(message, type = 'success') {
  const toast = document.querySelector('#management-toast');
  toast.textContent = message;
  toast.classList.toggle('error', type === 'error');
  toast.classList.add('visible');
  clearTimeout(managementState.toastTimer);
  managementState.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

function showManagementTab(tabName) {
  document.querySelectorAll('[data-manage-tab]').forEach((tab) => {
    const active = tab.dataset.manageTab === tabName;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-manage-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.managePanel !== tabName;
  });
}

function createStatusBadge(status) {
  const badge = document.createElement('span');
  badge.className = `status-badge status-${String(status).toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
  badge.textContent = String(status).replace(/-/g, ' ');
  return badge;
}

function addManagementDetail(container, label, value) {
  const row = document.createElement('div');
  row.className = 'user-detail-row';
  const key = document.createElement('strong');
  key.textContent = label;
  const content = document.createElement('span');
  content.textContent = value || 'Not provided';
  row.append(key, content);
  container.append(row);
}

function addWebsiteDetail(container, website) {
  const row = document.createElement('div');
  row.className = 'user-detail-row';
  const key = document.createElement('strong');
  key.textContent = 'Website';
  row.append(key);
  if (website) {
    try {
      const url = new URL(website);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported protocol.');
      const link = document.createElement('a');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = url.href;
      row.append(link);
    } catch {
      const value = document.createElement('span');
      value.textContent = website;
      row.append(value);
    }
  } else {
    const value = document.createElement('span');
    value.textContent = 'Not provided';
    row.append(value);
  }
  container.append(row);
}

async function loadUserDetails(userId, panel, button) {
  if (panel.dataset.loaded === 'true') {
    panel.hidden = !panel.hidden;
    button.textContent = panel.hidden ? 'View details' : 'Hide details';
    return;
  }
  button.disabled = true;
  try {
    const { user } = await managementApi(`/api/admin/users/${encodeURIComponent(userId)}`);
    const details = document.createElement('div');
    details.className = 'user-details';
    addManagementDetail(details, 'Full name', user.fullName);
    addManagementDetail(details, 'Email', user.email);
    addManagementDetail(details, 'Phone', user.phone);
    addManagementDetail(details, 'Region', user.region);
    addWebsiteDetail(details, user.website);
    addManagementDetail(details, 'Bio', user.bio);
    addManagementDetail(details, 'Created', new Date(user.createdAt).toLocaleString());
    panel.replaceChildren(details);
    panel.dataset.loaded = 'true';
    panel.hidden = false;
    button.textContent = 'Hide details';
  } catch (error) {
    showManagementToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function updateUserStatus(user, nextStatus, button) {
  const action = nextStatus === 'suspended' ? 'suspend' : 'reactivate';
  if (!window.confirm(`${action === 'suspend' ? 'Suspend' : 'Reactivate'} ${user.email}?`)) return;
  button.disabled = true;
  try {
    await managementApi(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadUsers();
    showManagementToast(nextStatus === 'suspended' ? 'Account suspended.' : 'Account reactivated.');
  } catch (error) {
    showManagementToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function renderUsers() {
  const list = document.querySelector('#users-list');
  list.replaceChildren();
  document.querySelector('#users-meta').textContent = `${managementState.users.length} account${managementState.users.length === 1 ? '' : 's'} shown (maximum 100).`;
  if (!managementState.users.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No publisher accounts match this search.';
    list.append(empty);
    return;
  }

  managementState.users.forEach((user) => {
    const card = document.createElement('article');
    card.className = 'record-card';
    const top = document.createElement('div');
    top.className = 'record-top';
    const title = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = user.fullName || user.email;
    const email = document.createElement('p');
    email.textContent = user.fullName ? user.email : `Account ID ${user.id}`;
    title.append(heading, email);
    top.append(title, createStatusBadge(user.status));
    const detailsLine = document.createElement('div');
    detailsLine.className = 'record-details';
    const created = document.createElement('span');
    const label = document.createElement('strong');
    label.textContent = 'Joined:';
    created.append(label, document.createTextNode(new Date(user.createdAt).toLocaleString()));
    detailsLine.append(created);
    const details = document.createElement('div');
    details.className = 'user-details-container';
    details.hidden = true;
    const actions = document.createElement('div');
    actions.className = 'record-actions';
    const detailsButton = document.createElement('button');
    detailsButton.className = 'button button-quiet';
    detailsButton.type = 'button';
    detailsButton.textContent = 'View details';
    detailsButton.addEventListener('click', () => loadUserDetails(user.id, details, detailsButton));
    const statusButton = document.createElement('button');
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    statusButton.className = `button ${nextStatus === 'suspended' ? 'button-danger' : 'button-approve'}`;
    statusButton.type = 'button';
    statusButton.textContent = nextStatus === 'suspended' ? 'Suspend account' : 'Reactivate account';
    statusButton.addEventListener('click', () => updateUserStatus(user, nextStatus, statusButton));
    actions.append(detailsButton, statusButton);
    card.append(top, detailsLine, actions, details);
    list.append(card);
  });
}

async function loadUsers() {
  const search = document.querySelector('#user-search').value.trim();
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  const data = await managementApi(`/api/admin/users${query}`);
  managementState.users = data.users;
  renderUsers();
}

function renderAnnouncements() {
  const list = document.querySelector('#announcements-list');
  list.replaceChildren();
  if (!managementState.announcements.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No announcements yet. New announcements start as drafts.';
    list.append(empty);
    return;
  }
  managementState.announcements.forEach((announcement) => {
    const card = document.createElement('article');
    card.className = 'record-card';
    const top = document.createElement('div');
    top.className = 'record-top';
    const heading = document.createElement('h3');
    heading.textContent = announcement.title;
    top.append(heading, createStatusBadge(announcement.status));
    const message = document.createElement('p');
    message.className = 'record-message';
    message.textContent = announcement.message;
    const date = document.createElement('div');
    date.className = 'record-details';
    const updated = document.createElement('span');
    const updatedLabel = document.createElement('strong');
    updatedLabel.textContent = 'Updated:';
    updated.append(updatedLabel, document.createTextNode(new Date(announcement.updatedAt).toLocaleString()));
    date.append(updated);
    const actions = document.createElement('div');
    actions.className = 'record-actions';
    const edit = document.createElement('button');
    edit.className = 'button button-quiet';
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => beginAnnouncementEdit(announcement));
    const publish = document.createElement('button');
    publish.className = `button ${announcement.status === 'published' ? 'button-quiet' : 'button-approve'}`;
    publish.type = 'button';
    publish.textContent = announcement.status === 'published' ? 'Unpublish' : 'Publish';
    publish.addEventListener('click', () => setAnnouncementStatus(
      announcement,
      announcement.status === 'published' ? 'draft' : 'published',
      publish,
    ));
    const remove = document.createElement('button');
    remove.className = 'button button-danger';
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => deleteAnnouncement(announcement, remove));
    actions.append(edit, publish, remove);
    card.append(top, message, date, actions);
    list.append(card);
  });
}

async function loadAnnouncements() {
  const data = await managementApi('/api/admin/announcements');
  managementState.announcements = data.announcements;
  renderAnnouncements();
}

async function refreshManagement() {
  try {
    await Promise.all([loadUsers(), loadAnnouncements()]);
  } catch (error) {
    if (error.status === 401) {
      window.location.assign('/admin');
      return;
    }
    showManagementToast(error.message, 'error');
  }
}

function resetAnnouncementForm() {
  managementState.editingAnnouncementId = '';
  document.querySelector('#announcement-form').reset();
  document.querySelector('#announcement-form-title').textContent = 'Create an announcement';
  document.querySelector('#announcement-save').textContent = 'Save draft';
  document.querySelector('#announcement-cancel').hidden = true;
}

function beginAnnouncementEdit(announcement) {
  managementState.editingAnnouncementId = announcement.id;
  document.querySelector('#announcement-title').value = announcement.title;
  document.querySelector('#announcement-message').value = announcement.message;
  document.querySelector('#announcement-form-title').textContent = 'Edit announcement';
  document.querySelector('#announcement-save').textContent = 'Save changes';
  document.querySelector('#announcement-cancel').hidden = false;
  document.querySelector('#announcement-title').focus();
  showManagementTab('announcements');
}

async function saveAnnouncement(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const button = document.querySelector('#announcement-save');
  button.disabled = true;
  try {
    const payload = JSON.stringify({
      title: formData.get('title'),
      message: formData.get('message'),
    });
    if (managementState.editingAnnouncementId) {
      await managementApi(`/api/admin/announcements/${encodeURIComponent(managementState.editingAnnouncementId)}`, {
        method: 'PUT',
        body: payload,
      });
    } else {
      await managementApi('/api/admin/announcements', { method: 'POST', body: payload });
    }
    resetAnnouncementForm();
    await loadAnnouncements();
    showManagementToast('Announcement saved as a draft.');
  } catch (error) {
    showManagementToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function setAnnouncementStatus(announcement, status, button) {
  button.disabled = true;
  try {
    await managementApi(`/api/admin/announcements/${encodeURIComponent(announcement.id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadAnnouncements();
    showManagementToast(status === 'published' ? 'Announcement published.' : 'Announcement unpublished.');
  } catch (error) {
    showManagementToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function deleteAnnouncement(announcement, button) {
  if (!window.confirm(`Delete the announcement "${announcement.title}"?`)) return;
  button.disabled = true;
  try {
    await managementApi(`/api/admin/announcements/${encodeURIComponent(announcement.id)}`, { method: 'DELETE' });
    await loadAnnouncements();
    showManagementToast('Announcement deleted.');
  } catch (error) {
    showManagementToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function signOutManagement() {
  try {
    await managementApi('/api/admin/session', { method: 'DELETE' });
    window.location.assign('/admin');
  } catch (error) {
    showManagementToast(error.message, 'error');
  }
}

document.querySelectorAll('[data-manage-tab]').forEach((tab) => {
  tab.addEventListener('click', () => showManagementTab(tab.dataset.manageTab));
});
document.querySelector('#user-search-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await loadUsers();
  } catch (error) {
    showManagementToast(error.message, 'error');
  }
});
document.querySelector('#clear-user-search').addEventListener('click', async () => {
  document.querySelector('#user-search').value = '';
  try {
    await loadUsers();
  } catch (error) {
    showManagementToast(error.message, 'error');
  }
});
document.querySelector('#announcement-form').addEventListener('submit', saveAnnouncement);
document.querySelector('#announcement-cancel').addEventListener('click', resetAnnouncementForm);
document.querySelector('#management-refresh').addEventListener('click', refreshManagement);
document.querySelector('#management-logout').addEventListener('click', signOutManagement);

managementApi('/api/admin/session')
  .then(refreshManagement)
  .catch((error) => {
    if (error.status === 401) window.location.assign('/admin');
    else showManagementToast(error.message, 'error');
  });
