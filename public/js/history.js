// GUARDIAN SOS v2 — History Module

let allAlerts   = [];
let curFilter   = 'all';

document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;
  initNavbar();
  await loadHistory();
});

async function loadHistory() {
  try {
    const { alerts, total } = await GET('/alerts/history?page=1&limit=50');
    allAlerts = alerts || [];
    renderStats();
    renderAlerts(allAlerts);
  } catch(e) {
    showToast('error','Error', e.message);
    document.getElementById('alertsList').innerHTML = `<div class="empty"><div class="empty-ico">⚠️</div><div class="empty-title">Failed to load</div></div>`;
  }
}

function renderStats() {
  const counts = { active:0, resolved:0, cancelled:0 };
  allAlerts.forEach(a => { if(counts[a.status]!==undefined) counts[a.status]++; });
  document.getElementById('stTotal').textContent     = allAlerts.length;
  document.getElementById('stActive').textContent    = counts.active;
  document.getElementById('stResolved').textContent  = counts.resolved;
  document.getElementById('stCancelled').textContent = counts.cancelled;
}

function renderAlerts(list) {
  const c = document.getElementById('alertsList');
  if (!list.length) {
    c.innerHTML = `<div class="empty"><div class="empty-ico">📋</div><div class="empty-title">No alerts found</div><div class="empty-sub">Your SOS history will appear here</div></div>`;
    return;
  }
  c.innerHTML = list.map(a => {
    const notifCount = a.alert_notifications?.[0]?.count || 0;
    return `
    <div class="alert-row">
      <div class="alert-type-ico">${eIcon(a.emergency_type)}</div>
      <div class="alert-info">
        <div class="alert-name">${a.emergency_type} Emergency</div>
        <div class="alert-meta">
          <span>📅 ${fmtDate(a.created_at)}</span>
          ${a.address ? `<span>📍 ${a.address.substring(0,30)}...</span>` : ''}
          ${notifCount > 0 ? `<span>📱 ${notifCount} notified</span>` : ''}
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0">
        <span class="badge badge-${a.status}"><span class="dot ${a.status==='active'?'pulse':''}"></span>${capitalize(a.status)}</span>
        ${a.status==='active' ? `<button class="btn btn-success btn-sm" onclick="resolveAlert('${a.id}')">Safe</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

function filterH(f, btn) {
  curFilter = f;
  document.querySelectorAll('.fchip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderAlerts(f === 'all' ? allAlerts : allAlerts.filter(a => a.status === f));
}

async function resolveAlert(id) {
  try {
    await PUT(`/alerts/${id}/resolve`);
    showToast('success','Resolved','Alert marked safe');
    await loadHistory();
  } catch(e) { showToast('error','Error', e.message); }
}
