// GUARDIAN SOS v2 — Frontend Config
// ⚠️  Replace these with your actual Supabase values
const SUPABASE_URL  = 'https://uftjhediwtwkexuwgnjj.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmdGpoZWRpd3R3a2V4dXdnbmpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3MTYwNTgsImV4cCI6MjA5MjI5MjA1OH0.Ik5s6asSf-TgcfQR01vxSdLR1tkLGNydwWClE29jAbQ';
const API_BASE      = '/api';

// Token helpers
const TOKEN_KEY   = 'guardian_token';
const USER_KEY    = 'guardian_user';
const PROFILE_KEY = 'guardian_profile';
function getToken()   { return localStorage.getItem(TOKEN_KEY); }
function getUser()    { return JSON.parse(localStorage.getItem(USER_KEY)||'null'); }
function getProfile() { return JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}'); }
function setSession(token, user, profile) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
function clearSession() { [TOKEN_KEY,USER_KEY,PROFILE_KEY].forEach(k=>localStorage.removeItem(k)); }

// API fetch helper
async function api(method, path, body=null) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body && method !== 'GET') opts.body = JSON.stringify(body);
  const res  = await fetch(API_BASE + path, opts);
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
const GET    = p     => api('GET',    p);
const POST   = (p,b) => api('POST',   p, b);
const PUT    = (p,b) => api('PUT',    p, b);
const DELETE = p     => api('DELETE', p);

// Toast
function showToast(type, title, msg, ms=4000) {
  const icons = { success:'✅', error:'🚨', info:'ℹ️', warning:'⚠️' };
  const c = document.getElementById('toastContainer'); if(!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="toast-ico">${icons[type]||'ℹ️'}</span><div class="toast-body"><div class="toast-title">${title}</div>${msg?`<div class="toast-msg">${msg}</div>`:''}</div>`;
  c.appendChild(t);
  setTimeout(()=>{ t.style.animation='toastOut .3s ease forwards'; setTimeout(()=>t.remove(),300); }, ms);
}

// Emergency icons
const E_ICONS = { general:'⚠️', fire:'🔥', accident:'🚗', medical:'🏥', police:'🚔', flood:'🌊', earthquake:'🏚️', assault:'🆘' };
function eIcon(type) { return E_ICONS[type]||'⚠️'; }

// Formatters
function fmtDate(iso) {
  if(!iso) return '—';
  return new Date(iso).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function fmtDateShort(iso) {
  if(!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
}
function timeAgo(iso) {
  if(!iso) return '—';
  const d=Date.now()-new Date(iso);
  const m=Math.floor(d/60000);
  if(m<1) return 'Just now';
  if(m<60) return `${m}m ago`;
  const h=Math.floor(m/60);
  if(h<24) return `${h}h ago`;
  return `${Math.floor(h/24)}d ago`;
}
function initials(n) { return (n||'?').split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2); }
function capitalize(s) { return s?s.charAt(0).toUpperCase()+s.slice(1):''; }
function esc(s) { return (s||'').replace(/'/g,"\\'"); }

// Auth guards
function requireAuth() { if(!getToken()){window.location.href='/';return false;} return true; }
function requireAdmin() { const p=getProfile(); if(p?.role!=='admin'){window.location.href='/dashboard';return false;} return true; }

// @keyframes for toast out (injected once)
if(!document.getElementById('_g_css')) {
  const s=document.createElement('style');
  s.id='_g_css';
  s.textContent=`@keyframes toastOut{to{transform:translateY(-20px);opacity:0}}`;
  document.head.appendChild(s);
}
