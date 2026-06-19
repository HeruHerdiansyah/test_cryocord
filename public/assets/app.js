const API = '/api';
let leadsPage = 1;
let contractsPage = 1;
const PAGE_LIMIT = 10;
let leadsSortDir = 'DESC';
let contractsSortDir = 'DESC';
let leadsDebounceTimer = null;
let contractsDebounceTimer = null;

function debounceLeads() {
  clearTimeout(leadsDebounceTimer);
  leadsDebounceTimer = setTimeout(() => loadLeads(1), 400);
}

function debounceContracts() {
  clearTimeout(contractsDebounceTimer);
  contractsDebounceTimer = setTimeout(() => loadContracts(1), 400);
}

function toggleLeadsSortDir() {
  leadsSortDir = leadsSortDir === 'DESC' ? 'ASC' : 'DESC';
  document.getElementById('leadsSortDir').textContent = leadsSortDir;
  loadLeads(1);
}

function toggleContractsSortDir() {
  contractsSortDir = contractsSortDir === 'DESC' ? 'ASC' : 'DESC';
  document.getElementById('contractsSortDir').textContent = contractsSortDir;
  loadContracts(1);
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById('tab-' + name).classList.add('active');
}

function showToast(type, title, message) {
  const container = document.getElementById('toastContainer');
  const icons = { success: '\u2713', error: '\u2717', warning: '\u26A0' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || '\u2139'}</span>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      ${message ? `<div class="toast-message">${message}</div>` : ''}
    </div>
    <button class="toast-close" onclick="this.parentElement.classList.add('fade-out'); setTimeout(() => this.parentElement.remove(), 300);">&times;</button>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 300);
  }, 5000);
}

function extractErrorMessage(error) {
  if (typeof error === 'string') return error;
  if (Array.isArray(error)) {
    return error.map(e => {
      if (typeof e === 'object') {
        if (Array.isArray(e.messages)) return e.field ? e.field + ': ' + e.messages.join(', ') : e.messages.join(', ');
        if (e.message) return e.message;
      }
      return e;
    }).join('; ');
  }
  if (error && typeof error === 'object') {
    if (Array.isArray(error.messages)) return error.messages.join(', ');
    if (error.message) {
      if (Array.isArray(error.message)) {
        return error.message.map(e => (typeof e === 'object' && e.messages) ? e.messages.join(', ') : e).join(', ');
      }
      return error.message;
    }
  }
  return 'An unexpected error occurred';
}

function clearFieldErrors() {
  document.querySelectorAll('.form-group input, .form-group select').forEach(el => {
    el.classList.remove('error');
    el.style.borderColor = '';
    el.style.background = '';
  });
  document.querySelectorAll('.form-group .error-msg').forEach(el => el.remove());
}

function parseValidationErrors(errors) {
  const result = [];
  for (const err of errors) {
    if (typeof err === 'object' && err.field && Array.isArray(err.messages)) {
      result.push({ field: err.field, message: err.messages.join('. ') });
    } else if (typeof err === 'object' && 'message' in err) {
      result.push({ field: err.field || null, message: err.message });
    } else if (typeof err === 'string') {
      result.push({ field: null, message: err });
    }
  }
  return result;
}

function toCamelCase(str) {
  return str.replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());
}

function showFieldErrors(errors, formPrefix) {
  if (!Array.isArray(errors)) return;
  const parsed = parseValidationErrors(errors);
  parsed.forEach(err => {
    if (!err.field) return;
    const camelField = toCamelCase(err.field);
    const inputId = formPrefix + camelField.charAt(0).toUpperCase() + camelField.slice(1);
    const input = document.getElementById(inputId) ||
                  document.getElementById(err.field) ||
                  document.querySelector(`[name="${err.field}"]`);
    if (input) {
      input.classList.add('error');
      input.style.borderColor = '#e74c3c';
      input.style.background = '#fff5f5';
      const existingMsg = input.parentElement.querySelector('.error-msg');
      if (existingMsg) existingMsg.remove();
      const msg = document.createElement('div');
      msg.className = 'error-msg';
      msg.textContent = err.message;
      input.parentElement.appendChild(msg);
    }
  });
}

async function api(method, path, body, successMessage, formPrefix) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  try {
    const res = await fetch(API + path, opts);
    const json = await res.json();
    showResponse(json);
    if (!res.ok) {
      const validationErrors = json.errors;
      if (Array.isArray(validationErrors) && validationErrors.length > 0) {
        showFieldErrors(validationErrors, formPrefix || '');
      } else {
        const errorMsg = json.message || 'An unexpected error occurred';
        showToast('error', `Error ${res.status}`, errorMsg);
      }
      throw new Error(json.message || 'Request failed');
    }
    if (successMessage) showToast('success', 'Success', successMessage);
    return json.data;
  } catch (err) {
    if (err.message && !err.message.includes('fetch')) {
      throw err;
    }
    showToast('error', 'Network Error', 'Could not connect to the server');
    throw err;
  }
}

function showResponse(data) {
  const el = document.getElementById('response');
  el.style.display = 'block';
  el.textContent = JSON.stringify(data, null, 2);
}

async function createLead() {
  clearFieldErrors();
  try {
    await api('POST', '/leads', {
      name: document.getElementById('leadName').value,
      email: document.getElementById('leadEmail').value,
      phone: document.getElementById('leadPhone').value,
      source: document.getElementById('leadSource').value,
      assigned_to: document.getElementById('leadAssignedTo').value,
    }, 'Lead created successfully', 'lead');
    document.getElementById('leadName').value = '';
    document.getElementById('leadEmail').value = '';
    document.getElementById('leadPhone').value = '';
    document.getElementById('leadSource').value = '';
    document.getElementById('leadAssignedTo').value = '';
    loadLeads();
  } catch (err) {}
}

function renderPagination(containerId, meta, loadFn) {
  const container = document.getElementById(containerId);
  if (!meta || meta.totalPages <= 1) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `
    <button ${meta.page <= 1 ? 'disabled' : ''} onclick="${loadFn}(${meta.page - 1})">Previous</button>
    <span class="page-info">Page ${meta.page} of ${meta.totalPages} (${meta.total} total)</span>
    <button ${meta.page >= meta.totalPages ? 'disabled' : ''} onclick="${loadFn}(${meta.page + 1})">Next</button>
  `;
}

async function loadLeads(page) {
  if (page) leadsPage = page;
  const sortBy = document.getElementById('leadsSortBy')?.value || 'created_at';
  const search = document.getElementById('leadsSearch')?.value?.trim() || '';
  const params = new URLSearchParams({ page: leadsPage, limit: PAGE_LIMIT, sortBy, sortDir: leadsSortDir });
  if (search) params.set('search', search);
  try {
    const result = await api('GET', `/leads?${params.toString()}`);
    const leads = Array.isArray(result) ? result : [];
    const tbody = document.getElementById('leadsTable');
    tbody.innerHTML = leads.map(l => `
      <tr>
        <td>${l.name}</td>
        <td>${l.email}</td>
        <td><span class="badge badge-${l.stage === 'NEW' ? 'new' : 'signed'}">${l.stage}</span></td>
        <td class="actions">
          <button onclick="advanceStage('${l.id}', '${l.stage}')">Advance</button>
          <button class="secondary" onclick="createContractForLead('${l.id}', '${l.name}')">Create Contract</button>
        </td>
      </tr>
    `).join('');
    document.getElementById('leadCount').textContent = leads.length;

    const fullResponse = document.getElementById('response').textContent;
    try {
      const parsed = JSON.parse(fullResponse);
      if (parsed.meta) renderPagination('leadsPagination', parsed.meta, 'loadLeads');
    } catch (e) {}
  } catch (err) {}
}

async function advanceStage(id, current) {
  const stages = ['NEW', 'CONTACTED', 'QUALIFIED', 'NEGOTIATION', 'CONTRACT_CREATED', 'SIGNED', 'INVOICED', 'PAID'];
  const idx = stages.indexOf(current);
  if (idx < stages.length - 1) {
    try {
      await api('PATCH', '/leads/' + id + '/stage', { stage: stages[idx + 1] }, `Stage advanced to ${stages[idx + 1]}`);
      loadLeads();
    } catch (err) {}
  }
}

async function createContractForLead(leadId, customerName) {
  const title = prompt('Contract title:', 'Service Package A');
  const amount = prompt('Amount:', '50000');
  if (title && amount) {
    try {
      await api('POST', '/contracts', {
        lead_id: leadId,
        customer_name: customerName,
        contract_title: title,
        amount: parseFloat(amount),
        currency: 'MYR',
      }, 'Contract created successfully');
      loadContracts();
      loadLeads();
    } catch (err) {}
  }
}

async function loadContracts(page) {
  if (page) contractsPage = page;
  const sortBy = document.getElementById('contractsSortBy')?.value || 'created_at';
  const search = document.getElementById('contractsSearch')?.value?.trim() || '';
  const params = new URLSearchParams({ page: contractsPage, limit: PAGE_LIMIT, sortBy, sortDir: contractsSortDir });
  if (search) params.set('search', search);
  try {
    const result = await api('GET', `/contracts?${params.toString()}`);
    const arr = Array.isArray(result) ? result : [];
    const tbody = document.getElementById('contractsTable');
    tbody.innerHTML = arr.map(c => `
      <tr>
        <td>${c.contract_title}</td>
        <td>${c.customer_name}</td>
        <td>${c.currency} ${parseFloat(c.amount).toLocaleString()}</td>
        <td><span class="badge badge-${c.status.toLowerCase()}">${c.status}</span></td>
        <td>${c.erpnext_invoice_id || '<span class="badge badge-pending">PENDING</span>'}</td>
        <td><span class="badge badge-${c.payment_status === 'PAID' ? 'paid' : 'draft'}">${c.payment_status}</span></td>
        <td class="actions">
          <button onclick="signContractById('${c.id}')">Sign</button>
        </td>
      </tr>
    `).join('');
    document.getElementById('contractCount').textContent = arr.length;
    document.getElementById('signedCount').textContent = arr.filter(c => c.signature_status === 'SIGNED').length;
    document.getElementById('invoicedCount').textContent = arr.filter(c => c.invoice_status === 'CREATED').length;

    const fullResponse = document.getElementById('response').textContent;
    try {
      const parsed = JSON.parse(fullResponse);
      if (parsed.meta) renderPagination('contractsPagination', parsed.meta, 'loadContracts');
    } catch (e) {}
  } catch (err) {}
}

function showFieldError(fieldId, message) {
  const input = document.getElementById(fieldId);
  if (!input) return;
  input.classList.add('error');
  input.style.borderColor = '#e74c3c';
  input.style.background = '#fff5f5';
  const existingMsg = input.parentElement.querySelector('.error-msg');
  if (existingMsg) existingMsg.remove();
  const msg = document.createElement('div');
  msg.className = 'error-msg';
  msg.textContent = message;
  input.parentElement.appendChild(msg);
}

function validateContractId() {
  const id = document.getElementById('actionContractId').value.trim();
  if (!id) {
    showFieldError('actionContractId', 'Contract ID is required');
    return false;
  }
  return true;
}

async function signContract() {
  clearFieldErrors();
  if (!validateContractId()) return;
  const id = document.getElementById('actionContractId').value;
  await signContractById(id);
}

async function signContractById(id) {
  try {
    await api('POST', '/contracts/' + id + '/sign', {}, 'Contract signed successfully');
    loadContracts();
    loadLeads();
  } catch (err) {}
}

async function getContractStatus() {
  clearFieldErrors();
  if (!validateContractId()) return;
  const id = document.getElementById('actionContractId').value;
  try {
    await api('GET', '/contracts/' + id);
  } catch (err) {}
}

async function sendPaymentWebhook() {
  clearFieldErrors();
  if (!validateContractId()) return;
  const id = document.getElementById('actionContractId').value;
  try {
    await api('POST', '/webhooks/payment', {
      contract_id: id,
      payment_status: 'PAID',
      amount: 50000,
      currency: 'MYR',
      provider_event_id: crypto.randomUUID(),
    }, 'Payment webhook sent successfully');
    loadContracts();
    loadLeads();
  } catch (err) {}
}

loadLeads();
loadContracts();
