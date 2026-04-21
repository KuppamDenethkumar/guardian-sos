// GUARDIAN SOS v2 — Admin Module

let allUsers   = [];
let allAlerts  = [];
let editUserId = null;
let liveMap    = null;
let mapMarkers = [];
let mapTimer   = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;
  if (!requireAdmin()) return;
  await Promise.all([loadStats(), loadUsers(), loadAllAlerts()]);
});

// ── PANEL NAV ─────────────────────────────────────────────────
function showP(name, el) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.s-link').forEach(l => l.classList.remove('active'));
  document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`panel-${name}`)?.classList.add('active');
  if (el) el.classList.add('active');

  if (name === 'map') {
    setTimeout(() => initMap(), 100); // defer until panel visible
  }
}

// ── STATS ─────────────────────────────────────────────────────
async function loadStats() {
  try {
    const d = await GET('/admin/stats');
    document.getElementById('sTUsers').textContent = d.total_users;
    document.getElementById('sActive').textContent = d.active_alerts;
    document.getElementById('sToday').textContent  = d.today_alerts;
    document.getElementById('sTotal').textContent  = d.total_alerts;
    renderTypeChart(d.emergency_type_breakdown || {}, d.total_alerts);
  } catch(e) { showToast('error','Stats Error', e.message); }
}

function renderTypeChart(types, total) {
  const c = document.getElementById('typeChart');
  const entries = Object.entries(types).sort((a,b) => b[1]-a[1]);
  if (!entries.length) { c.innerHTML = '<div class="empty"><div class="empty-title">No alerts yet</div></div>'; return; }
  const max = entries[0][1];
  c.innerHTML = entries.map(([type, count]) => `
    <div class="bar-row">
      <div class="bar-label">
        <span>${eIcon(type)} ${capitalize(type)}</span>
        <span style="color:var(--text-3)">${count} alert${count>1?'s':''}</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${(count/max)*100}%"></div></div>
    </div>
  `).join('');
}

// ── LIVE MAP ──────────────────────────────────────────────────
function initMap() {
  if (liveMap) { liveMap.invalidateSize(); loadLiveLocations(); return; }

  liveMap = L.map('liveMap', { zoomControl: true }).setView([20.5937, 78.9629], 5);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap © CartoDB',
    subdomains: 'abcd', maxZoom: 19
  }).addTo(liveMap);

  loadLiveLocations();

  // Auto-refresh every 30 seconds
  clearInterval(mapTimer);
  mapTimer = setInterval(loadLiveLocations, 30000);
}

async function loadLiveLocations() {
  try {
    const { locations } = await GET('/admin/live-locations');

    // Clear old markers
    mapMarkers.forEach(m => liveMap.removeLayer(m));
    mapMarkers = [];

    const countEl = document.getElementById('mapAlertCount');
    if (countEl) countEl.textContent = locations.length;

    if (!locations.length) return;

    const bounds = [];

    locations.forEach(loc => {
      if (!loc.latitude || !loc.longitude) return;

      const p = loc.profiles || {};
      const updated = loc.location_updated_at || loc.created_at;

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="
            width:36px;height:36px;
            background:radial-gradient(circle,#ff4d5a,#b52733);
            border:3px solid rgba(240,58,71,.6);
            border-radius:50%;
            display:flex;align-items:center;justify-content:center;
            font-size:1rem;
            box-shadow:0 0 20px rgba(240,58,71,.6);
            animation:sosBreath 2s ease-in-out infinite;
          ">${eIcon(loc.emergency_type)}</div>
          <div style="
            width:0;height:0;
            border-left:8px solid transparent;
            border-right:8px solid transparent;
            border-top:10px solid #b52733;
            margin:-2px auto 0;
            width:fit-content;
          "></div>`,
        iconSize: [36, 50],
        iconAnchor: [18, 50]
      });

      const marker = L.marker([loc.latitude, loc.longitude], { icon })
        .addTo(liveMap)
        .bindPopup(`
          <div style="min-width:200px">
            <div style="font-weight:700;font-size:1rem;margin-bottom:8px">
              ${eIcon(loc.emergency_type)} ${capitalize(loc.emergency_type)} Emergency
            </div>
            <div style="font-size:0.85rem;line-height:1.8">
              <div><strong>👤 Name:</strong> ${p.full_name || '—'}</div>
              <div><strong>📱 Phone:</strong> ${p.phone || '—'}</div>
              ${p.blood_type ? `<div><strong>🩸 Blood:</strong> ${p.blood_type}</div>` : ''}
              <div><strong>📍 Coords:</strong> ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}</div>
              ${loc.address ? `<div><strong>🏠 Address:</strong> ${loc.address}</div>` : ''}
              <div><strong>⏱ Updated:</strong> ${timeAgo(updated)}</div>
            </div>
            <div style="margin-top:10px;display:flex;gap:6px">
              <a href="https://maps.google.com/?q=${loc.latitude},${loc.longitude}" target="_blank"
                style="background:var(--cyan-dim);color:var(--cyan);border:1px solid var(--cyan-dk);padding:5px 10px;border-radius:6px;font-size:0.75rem;text-decoration:none">
                🗺️ Google Maps
              </a>
              <button onclick="resolveFromMap('${loc.id}')"
                style="background:var(--green-dim);color:var(--green);border:1px solid var(--green-dk);padding:5px 10px;border-radius:6px;font-size:0.75rem;cursor:pointer">
                ✓ Resolve
              </button>
            </div>
          </div>
        `);

      mapMarkers.push(marker);
      bounds.push([loc.latitude, loc.longitude]);
    });

    if (bounds.length) liveMap.fitBounds(bounds, { padding: [50, 50] });

  } catch(e) { showToast('error','Map Error', e.message); }
}

async function refreshMap() {
  await loadLiveLocations();
  showToast('info','Map Refreshed','Live locations updated');
}

async function resolveFromMap(alertId) {
  try {
    await PUT(`/admin/alerts/${alertId}/status`, { status: 'resolved' });
    showToast('success','Resolved','Alert marked as resolved');
    loadLiveLocations();
    loadStats();
  } catch(e) { showToast('error','Error', e.message); }
}

// ── USERS ─────────────────────────────────────────────────────
async function loadUsers() {
  try {
    const { users } = await GET('/admin/users?limit=100');
    allUsers = users || [];
    renderUsers(allUsers);
  } catch(e) {
    document.getElementById('uBody').innerHTML =
      `<tr><td colspan="6" class="text-c" style="padding:30px;color:var(--text-3)">Failed to load</td></tr>`;
  }
}

function renderUsers(users) {
  const tb = document.getElementById('uBody');
  if (!users.length) {
    tb.innerHTML = `<tr><td colspan="6"><div class="empty" style="padding:30px 0"><div class="empty-title">No users found</div></div></td></tr>`;
    return;
  }
  tb.innerHTML = users.map(u => `
    <tr>
      <td>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--purple),#5c35cc);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.82rem;flex-shrink:0">${initials(u.full_name)}</div>
          <div>
            <div style="font-weight:600;font-size:0.9rem">${u.full_name||'—'}</div>
            <div style="font-size:0.72rem;color:var(--text-3)">${fmtDateShort(u.created_at)}</div>
          </div>
        </div>
      </td>
      <td style="font-size:0.85rem">${u.phone||'—'}</td>
      <td><span class="badge badge-${u.role}">${u.role}</span></td>
      <td>${u.blood_type?`<span style="color:var(--red);font-size:0.85rem">🩸 ${u.blood_type}</span>`:'—'}</td>
      <td style="font-size:0.85rem">${u.sos_alerts?.[0]?.count||0}</td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-sm" onclick="openUModal('${u.id}')">View</button>
          <button class="btn btn-danger btn-sm" onclick="deleteU('${u.id}','${esc(u.full_name)}')">✕</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function searchU(q) {
  renderUsers(allUsers.filter(u =>
    (u.full_name||'').toLowerCase().includes(q.toLowerCase()) || (u.phone||'').includes(q)
  ));
}

// ── USER MODAL ────────────────────────────────────────────────
async function openUModal(id) {
  editUserId = id;
  document.getElementById('uModal')?.classList.add('open');
  document.getElementById('uModalBody').innerHTML = `<div class="flex-center" style="padding:40px"><div class="spinner"></div></div>`;

  try {
    const d = await GET(`/admin/users/${id}`);
    const p = d.profile || {};
    const m = d.medical  || {};
    const contacts = d.contacts || [];
    const alerts   = d.recent_alerts || [];

    document.getElementById('uModalTitle').textContent = `User: ${p.full_name||'—'}`;

    document.getElementById('uModalBody').innerHTML = `
      <div style="margin-bottom:16px">
        <div class="form-row">
          <div class="form-group"><label class="form-label">Full Name</label><input type="text" class="form-input" id="eN"  value="${esc(p.full_name||'')}"></div>
          <div class="form-group"><label class="form-label">Phone</label><input type="tel" class="form-input" id="eP" value="${esc(p.phone||'')}"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Role</label>
            <select class="form-select" id="eR">
              <option value="user"  ${p.role==='user' ?'selected':''}>User</option>
              <option value="admin" ${p.role==='admin'?'selected':''}>Admin</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Blood Type</label>
            <select class="form-select" id="eBT">
              <option value="">Unknown</option>
              ${['A+','A-','B+','B-','O+','O-','AB+','AB-'].map(t=>`<option value="${t}" ${p.blood_type===t?'selected':''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
        <div class="u-block">
          <h4>Medical Info</h4>
          ${m.allergies?.length   ? `<div class="u-row"><span class="u-lbl">Allergies</span><span>${m.allergies.join(', ')}</span></div>` : ''}
          ${m.conditions?.length  ? `<div class="u-row"><span class="u-lbl">Conditions</span><span>${m.conditions.join(', ')}</span></div>` : ''}
          ${m.medications?.length ? `<div class="u-row"><span class="u-lbl">Medications</span><span>${m.medications.join(', ')}</span></div>` : ''}
          ${m.doctor_name         ? `<div class="u-row"><span class="u-lbl">Doctor</span><span>${m.doctor_name}</span></div>` : ''}
          ${!m.allergies?.length && !m.conditions?.length ? '<div class="text-muted" style="font-size:0.82rem">No medical info</div>' : ''}
        </div>
        <div class="u-block">
          <h4>Emergency Contacts (${contacts.length})</h4>
          ${contacts.map(c=>`<div class="u-row"><span>${c.name}${c.is_primary?' ⭐':''}</span><span style="color:var(--text-3)">${c.phone}</span></div>`).join('')||'<div class="text-muted" style="font-size:0.82rem">No contacts</div>'}
        </div>
      </div>

      ${alerts.length ? `
        <div class="u-block">
          <h4>Recent Alerts</h4>
          ${alerts.map(a=>`
            <div class="u-row">
              <span>${eIcon(a.emergency_type)} ${capitalize(a.emergency_type)}</span>
              <div style="display:flex;gap:8px;align-items:center">
                <span class="badge badge-${a.status}" style="font-size:.62rem">${a.status}</span>
                <span style="font-size:0.75rem;color:var(--text-3)">${timeAgo(a.created_at)}</span>
              </div>
            </div>`).join('')}
        </div>` : ''}
    `;
  } catch(e) {
    document.getElementById('uModalBody').innerHTML = `<div class="text-c text-muted" style="padding:30px">Failed: ${e.message}</div>`;
  }
}

function closeUModal() { document.getElementById('uModal')?.classList.remove('open'); editUserId=null; }

async function saveUEdit() {
  if (!editUserId) return;
  const body = {
    full_name:  document.getElementById('eN')?.value?.trim(),
    phone:      document.getElementById('eP')?.value?.trim(),
    role:       document.getElementById('eR')?.value,
    blood_type: document.getElementById('eBT')?.value || null
  };
  try {
    await PUT(`/admin/users/${editUserId}`, body);
    showToast('success','Updated',`${body.full_name} updated`);
    closeUModal(); loadUsers(); loadStats();
  } catch(e) { showToast('error','Error', e.message); }
}

async function deleteU(id, name) {
  if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
  try {
    await DELETE(`/admin/users/${id}`);
    showToast('success','Deleted',`${name} removed`);
    loadUsers(); loadStats();
  } catch(e) { showToast('error','Error', e.message); }
}

// ── ALL ALERTS ────────────────────────────────────────────────
async function loadAllAlerts() {
  try {
    const { alerts } = await GET('/admin/alerts?limit=100');
    allAlerts = alerts || [];
    renderAlertTable(allAlerts);
  } catch(e) {
    document.getElementById('aBody').innerHTML =
      `<tr><td colspan="7" class="text-c" style="padding:30px;color:var(--text-3)">Failed to load</td></tr>`;
  }
}

function renderAlertTable(list) {
  const tb = document.getElementById('aBody');
  if (!list.length) {
    tb.innerHTML = `<tr><td colspan="7"><div class="empty" style="padding:30px 0"><div class="empty-title">No alerts</div></div></td></tr>`;
    return;
  }
  tb.innerHTML = list.map(a => {
    const p = a.profiles || {};
    const notifCount = a.alert_notifications?.length || 0;
    return `
      <tr>
        <td><span style="font-size:1.1rem">${eIcon(a.emergency_type)}</span> ${capitalize(a.emergency_type)}</td>
        <td>
          <div style="font-weight:600;font-size:0.88rem">${p.full_name||'—'}</div>
          <div style="font-size:0.75rem;color:var(--text-3)">${p.phone||'—'}</div>
        </td>
        <td style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.82rem">
          ${a.address ? a.address.substring(0,30)+'...' : (a.latitude ? `${a.latitude?.toFixed(3)}, ${a.longitude?.toFixed(3)}` : '—')}
          ${a.latitude ? `<br><a href="https://maps.google.com/?q=${a.latitude},${a.longitude}" target="_blank" style="font-size:0.72rem;color:var(--cyan)">🗺️ Map</a>` : ''}
        </td>
        <td><span class="badge badge-${a.status}"><span class="dot ${a.status==='active'?'pulse':''}"></span>${capitalize(a.status)}</span></td>
        <td style="font-size:0.82rem">${notifCount > 0 ? `📱 ${notifCount}` : '—'}</td>
        <td style="font-size:0.8rem;color:var(--text-3)">${timeAgo(a.created_at)}</td>
        <td>
          <div style="display:flex;gap:6px">
            ${a.status==='active'
              ? `<button class="btn btn-success btn-sm" onclick="updateAS('${a.id}','resolved')">Resolve</button>
                 <button class="btn btn-danger btn-sm"  onclick="updateAS('${a.id}','cancelled')">Cancel</button>`
              : '—'
            }
          </div>
        </td>
      </tr>`;
  }).join('');
}

function filterAA(f, btn) {
  document.querySelectorAll('#panel-alerts .fchip').forEach(b => {
    b.style.borderColor=''; b.style.color=''; b.style.background='';
  });
  btn.style.borderColor='var(--cyan)'; btn.style.color='var(--cyan)'; btn.style.background='var(--cyan-dim)';
  renderAlertTable(f==='all' ? allAlerts : allAlerts.filter(a=>a.status===f));
}

async function updateAS(id, status) {
  try {
    await PUT(`/admin/alerts/${id}/status`, { status });
    showToast('success','Updated',`Alert ${status}`);
    await Promise.all([loadAllAlerts(), loadStats(), loadLiveLocations()]);
  } catch(e) { showToast('error','Error', e.message); }
}
