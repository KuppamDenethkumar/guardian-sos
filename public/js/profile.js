// GUARDIAN SOS v2 — Profile Module

let tags = { allergies: [], medications: [], conditions: [] };
let editContactId = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;
  initNavbar();
  await loadAll();
  const hash = window.location.hash.replace('#','');
  if (['personal','medical','contacts'].includes(hash)) showTab(hash);
});

async function loadAll() {
  await Promise.all([loadPersonal(), loadMedical(), loadContacts()]);
}

// ── TABS ──────────────────────────────────────────────────────
function showTab(name) {
  const names = ['personal','medical','contacts'];
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((b,i) => b.classList.toggle('active', names[i]===name));
  document.getElementById(`tab-${name}`)?.classList.add('active');
}

// ── PERSONAL ──────────────────────────────────────────────────
async function loadPersonal() {
  try {
    const { profile: p } = await GET('/users/profile');
    const u = getUser();

    document.getElementById('heroAv').textContent    = initials(p.full_name);
    document.getElementById('navAvatar').textContent = initials(p.full_name);
    document.getElementById('heroName').textContent  = p.full_name || '—';
    document.getElementById('heroEmail').textContent = u?.email || '—';
    document.getElementById('heroBadges').innerHTML  = `
      <span class="badge badge-${p.role}">${p.role==='admin'?'🔐 Admin':'👤 User'}</span>
      ${p.blood_type ? `<span class="badge" style="background:var(--red-dim);color:var(--red);border:1px solid var(--red-dk)">🩸 ${p.blood_type}</span>` : ''}
    `;

    setValue('pName',  p.full_name  || '');
    setValue('pPhone', p.phone      || '');
    setValue('pDob',   p.dob        || '');
    setValue('pAddr',  p.address    || '');
    setSelect('pGender', p.gender);
    setSelect('pBlood',  p.blood_type);
  } catch(e) { showToast('error','Load Error', e.message); }
}

async function savePersonal() {
  const body = {
    full_name:  val('pName'),
    phone:      val('pPhone'),
    dob:        val('pDob')   || null,
    address:    val('pAddr'),
    gender:     val('pGender')|| null,
    blood_type: val('pBlood') || null
  };
  if (!body.full_name) { showToast('error','Validation','Full name is required'); return; }
  try {
    await PUT('/users/profile', body);
    const p = getProfile();
    setSession(getToken(), getUser(), { ...p, ...body });
    showToast('success','Saved','Personal info updated');
    loadPersonal();
  } catch(e) { showToast('error','Save Failed', e.message); }
}

// ── MEDICAL ───────────────────────────────────────────────────
async function loadMedical() {
  try {
    const { medical: m } = await GET('/users/medical');
    tags.allergies   = m.allergies   || [];
    tags.medications = m.medications || [];
    tags.conditions  = m.conditions  || [];
    ['allergies','medications','conditions'].forEach(f => renderTags(f));
    setSelect('mBlood',    m.blood_type);
    setValue('mDoc',       m.doctor_name   || '');
    setValue('mDocPhone',  m.doctor_phone  || '');
    setValue('mInsur',     m.insurance_info|| '');
    setValue('mNotes',     m.notes         || '');
  } catch { /* first time - no record yet */ }
}

async function saveMedical() {
  const body = {
    blood_type:     val('mBlood')    || null,
    doctor_name:    val('mDoc')      || null,
    doctor_phone:   val('mDocPhone') || null,
    insurance_info: val('mInsur')    || null,
    notes:          val('mNotes')    || null,
    allergies:      tags.allergies,
    medications:    tags.medications,
    conditions:     tags.conditions
  };
  try {
    await PUT('/users/medical', body);
    showToast('success','Saved','Medical records updated');
  } catch(e) { showToast('error','Save Failed', e.message); }
}

// ── TAGS ──────────────────────────────────────────────────────
function addTag(e, field) {
  if (e.key !== 'Enter' && e.key !== ',') return;
  e.preventDefault();
  const v = e.target.value.trim().replace(/,/g,'');
  if (!v || tags[field].includes(v)) { e.target.value=''; return; }
  tags[field].push(v);
  e.target.value = '';
  renderTags(field);
}
function removeTag(field, i) { tags[field].splice(i,1); renderTags(field); }
function renderTags(field) {
  const boxId = { allergies:'allerBox', medications:'medBox', conditions:'condBox' };
  const inId  = { allergies:'allerIn',  medications:'medIn',  conditions:'condIn'  };
  const box   = document.getElementById(boxId[field]); if(!box) return;
  const inp   = document.getElementById(inId[field]);
  box.querySelectorAll('.tag').forEach(t => t.remove());
  tags[field].forEach((t,i) => {
    const el = document.createElement('span');
    el.className = 'tag';
    el.innerHTML = `${t}<span class="tag-x" onclick="removeTag('${field}',${i})">×</span>`;
    box.insertBefore(el, inp);
  });
}

// ── CONTACTS ──────────────────────────────────────────────────
async function loadContacts() {
  const list = document.getElementById('contactsList'); if(!list) return;
  try {
    const { contacts } = await GET('/users/contacts');
    if (!contacts.length) {
      list.innerHTML = `<div class="empty"><div class="empty-ico">📵</div><div class="empty-title">No contacts added</div><div class="empty-sub">Contacts are notified when you send SOS</div></div>`;
      return;
    }
    list.innerHTML = contacts.map(c => `
      <div class="contact-card">
        <div class="contact-av">${initials(c.name)}</div>
        <div class="contact-info">
          <div class="contact-name">${c.name}${c.is_primary?' <span class="badge badge-active" style="font-size:.6rem;padding:2px 6px">PRIMARY</span>':''}</div>
          <div class="contact-meta">${c.phone}${c.relationship ? ' · '+capitalize(c.relationship) : ''}</div>
        </div>
        <div class="contact-actions">
          <button class="btn btn-ghost btn-sm" onclick="openContactModal('${c.id}','${esc(c.name)}','${esc(c.phone)}','${c.relationship||''}',${c.is_primary})">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="delContact('${c.id}')">✕</button>
        </div>
      </div>
    `).join('');
  } catch(e) { showToast('error','Error', e.message); }
}

function openContactModal(id, name, phone, rel, primary) {
  editContactId = id || null;
  document.getElementById('cModalTitle').textContent = id ? 'Edit Contact' : 'Add Emergency Contact';
  setValue('cEditId', id||'');
  setValue('cName',   name||'');
  setValue('cPhone',  phone||'');
  document.getElementById('cPrimary').checked = primary||false;
  setSelect('cRel', rel);
  document.getElementById('contactModal')?.classList.add('open');
}
function closeContactModal() { document.getElementById('contactModal')?.classList.remove('open'); editContactId=null; }

async function saveContact() {
  const body = {
    name:         val('cName'),
    phone:        val('cPhone'),
    relationship: val('cRel') || null,
    is_primary:   document.getElementById('cPrimary')?.checked
  };
  if (!body.name || !body.phone) { showToast('error','Validation','Name and phone required'); return; }
  try {
    if (editContactId) {
      await PUT(`/users/contacts/${editContactId}`, body);
      showToast('success','Updated',`${body.name} updated`);
    } else {
      await POST('/users/contacts', body);
      showToast('success','Added',`${body.name} added as emergency contact`);
    }
    closeContactModal(); loadContacts();
  } catch(e) { showToast('error','Error', e.message); }
}

async function delContact(id) {
  if (!confirm('Remove this contact?')) return;
  try { await DELETE(`/users/contacts/${id}`); showToast('success','Removed','Contact deleted'); loadContacts(); }
  catch(e) { showToast('error','Error', e.message); }
}

// ── Helpers ───────────────────────────────────────────────────
function val(id)        { return document.getElementById(id)?.value?.trim()||''; }
function setValue(id,v) { const el=document.getElementById(id); if(el) el.value=v; }
function setSelect(id,v){ const el=document.getElementById(id); if(el&&v) el.value=v; }
