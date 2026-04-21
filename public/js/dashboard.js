// GUARDIAN SOS v2 — Dashboard Module

let selectedType  = 'general';
let cdTimer       = null;
let cdVal         = 5;
let activeAlertId = null;
let locWatcher    = null;
let userLoc       = { lat: null, lng: null, address: null };

const E_LABELS = {
  general:'General Emergency', fire:'Fire', accident:'Road Accident',
  medical:'Medical Emergency', police:'Police Help', flood:'Flood',
  earthquake:'Earthquake', assault:'Assault'
};

document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;
  initNavbar();
  startLocationWatch();
  await Promise.all([loadUserInfo(), checkActiveAlerts()]);
});

// ── LOCATION ──────────────────────────────────────────────────
function startLocationWatch() {
  const locEl = document.getElementById('locStatus');
  const pilEl = document.getElementById('locPill');

  if (!navigator.geolocation) {
    if (locEl) locEl.textContent = 'Location unavailable';
    return;
  }

  navigator.geolocation.getCurrentPosition(onLoc, onLocErr, { enableHighAccuracy: true, timeout: 10000 });

  // Watch for live position updates during active alert
  locWatcher = navigator.geolocation.watchPosition(pos => {
    onLoc(pos);
    // Push updated location to server if there's an active alert
    if (activeAlertId) {
      PUT(`/alerts/${activeAlertId}/location`, {
        latitude:  pos.coords.latitude,
        longitude: pos.coords.longitude,
        address:   userLoc.address
      }).catch(() => {});
    }
  }, onLocErr, { enableHighAccuracy: true });
}

function onLoc(pos) {
  userLoc.lat = pos.coords.latitude;
  userLoc.lng = pos.coords.longitude;

  const locEl = document.getElementById('locStatus');
  const pilEl = document.getElementById('locPill');
  const stEl  = document.getElementById('statusTxt');

  if (locEl) { locEl.textContent = 'Location ✓'; locEl.style.color = 'var(--green)'; }
  if (stEl)  stEl.textContent = 'System Ready';

  const short = `${userLoc.lat.toFixed(4)}, ${userLoc.lng.toFixed(4)}`;
  if (pilEl) pilEl.textContent = short;

  reverseGeocode(userLoc.lat, userLoc.lng);
}

function onLocErr() {
  const locEl = document.getElementById('locStatus');
  if (locEl) locEl.textContent = 'Location denied';
  const pilEl = document.getElementById('locPill');
  if (pilEl) pilEl.textContent = 'Unavailable';
}

async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`);
    const d = await r.json();
    userLoc.address = d.display_name?.split(',').slice(0,3).join(', ');
    const pilEl = document.getElementById('locPill');
    if (pilEl && userLoc.address) pilEl.textContent = userLoc.address.substring(0,30)+'...';
  } catch { /* silent */ }
}

// ── USER INFO ─────────────────────────────────────────────────
async function loadUserInfo() {
  try {
    const [pd, cd] = await Promise.all([GET('/users/profile'), GET('/users/contacts')]);
    const p = pd.profile;
    const contacts = cd.contacts || [];

    const cpEl = document.getElementById('contactPill');
    const bpEl = document.getElementById('bloodPill');
    if (cpEl) cpEl.textContent = contacts.length;
    if (bpEl) bpEl.textContent = p.blood_type || 'Unknown';
  } catch { /* silent */ }
}

// ── TYPE SELECTION ────────────────────────────────────────────
function pickType(btn, type) {
  document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('sel'));
  btn.classList.add('sel');
  selectedType = type;
}

// ── COUNTDOWN ─────────────────────────────────────────────────
function startSOS() {
  if (cdTimer) return;
  cdVal = 5;
  const cd  = document.getElementById('countdown');
  const num = document.getElementById('cdNum');
  cd.classList.add('show');
  num.textContent = cdVal;

  if (navigator.vibrate) navigator.vibrate([200,100,200,100,200]);

  cdTimer = setInterval(() => {
    cdVal--;
    num.textContent = cdVal;
    if (navigator.vibrate) navigator.vibrate(150);
    if (cdVal <= 0) {
      clearInterval(cdTimer); cdTimer = null;
      cd.classList.remove('show');
      sendSOS();
    }
  }, 1000);
}

function cancelCountdown() {
  if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
  document.getElementById('countdown')?.classList.remove('show');
  showToast('info','Cancelled','SOS countdown stopped');
  if (navigator.vibrate) navigator.vibrate([100,50,100]);
}

// ── SEND SOS ──────────────────────────────────────────────────
async function sendSOS() {
  showToast('warning','Sending SOS...', E_LABELS[selectedType]);

  try {
    const data = await POST('/alerts/sos', {
      emergency_type: selectedType,
      latitude:  userLoc.lat,
      longitude: userLoc.lng,
      address:   userLoc.address,
      message:   `Guardian SOS — ${E_LABELS[selectedType]}`
    });

    activeAlertId = data.alert?.id;

    // Vibrate SOS pattern
    if (navigator.vibrate) navigator.vibrate([500,200,500,200,500,200,500]);

    // Show notification modal
    showNotifModal(data);

    // Show active banner
    showActiveBanner(data.alert);

  } catch (err) {
    showToast('error','SOS Failed', err.message || 'Check your connection and try again');
  }
}

// ── NOTIFICATION MODAL ────────────────────────────────────────
function showNotifModal(data) {
  const list = document.getElementById('notifList');
  const notifications = data.notifications || [];

  if (!notifications.length) {
    list.innerHTML = `
      <div style="text-align:center;padding:16px 0;color:var(--text-2)">
        <div style="font-size:1.5rem;margin-bottom:8px">📵</div>
        <div style="font-size:0.88rem">No emergency contacts added yet.</div>
        <a href="/profile#contacts" style="color:var(--cyan);font-size:0.85rem">Add contacts →</a>
      </div>`;
  } else {
    const smsSent    = notifications.filter(n => n.sms_sent).length;
    const smsLogged  = notifications.filter(n => !n.sms_sent).length;

    list.innerHTML = `
      <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--r-md);padding:12px 16px;margin-bottom:14px;font-size:0.82rem;color:var(--text-2)">
        ${data.twilio_enabled
          ? `✅ SMS notifications sent to ${smsSent} contact(s)`
          : `⚠️ SMS not configured — contacts logged (${notifications.length} total). <a href="#" style="color:var(--cyan)">Enable Twilio</a>`
        }
      </div>
      ${notifications.map(n => `
        <div class="notif-contact">
          <div>
            <div style="font-weight:700;font-size:0.92rem">${n.name}</div>
            <div style="font-size:0.78rem;color:var(--text-3)">${n.phone}${n.relation ? ` · ${capitalize(n.relation)}` : ''}</div>
          </div>
          <div class="${n.sms_sent ? 'notif-status-sent' : 'notif-status-log'}">
            ${n.sms_sent ? '📱 SMS Sent' : '📝 Logged'}
          </div>
        </div>
      `).join('')}
    `;
  }

  document.getElementById('notifModal')?.classList.add('open');
}

function closeNotifModal() {
  document.getElementById('notifModal')?.classList.remove('open');
}

// ── ACTIVE BANNER ─────────────────────────────────────────────
function showActiveBanner(alert) {
  const banner = document.getElementById('activeBanner');
  const sub    = document.getElementById('bannerSub');
  if (!banner) return;
  banner.classList.remove('hidden');
  if (sub) sub.textContent = `${E_LABELS[alert?.emergency_type]||'Emergency'} · ${timeAgo(alert?.created_at)}`;
}

async function checkActiveAlerts() {
  try {
    const data = await GET('/alerts/active');
    if (data.alerts?.length > 0) {
      activeAlertId = data.alerts[0].id;
      showActiveBanner(data.alerts[0]);
    }
  } catch { /* silent */ }
}

async function resolveActiveAlert() {
  if (!activeAlertId) return;
  try {
    await PUT(`/alerts/${activeAlertId}/resolve`);
    document.getElementById('activeBanner')?.classList.add('hidden');
    activeAlertId = null;
    showToast('success','Alert Resolved',"Glad you're safe!");
    if (navigator.vibrate) navigator.vibrate([200,100,200]);
  } catch (e) {
    showToast('error','Error', e.message);
  }
}
