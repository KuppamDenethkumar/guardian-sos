// GUARDIAN SOS v2 — Auth Module

async function handleLogin() {
  const email = document.getElementById('loginEmail')?.value?.trim();
  const pass  = document.getElementById('loginPassword')?.value;
  const errEl = document.getElementById('loginErr');
  const btn   = document.getElementById('loginBtn');
  const txt   = document.getElementById('loginTxt');

  if (!email || !pass) { showErr(errEl,'Enter your email and password'); return; }
  hideErr(errEl);
  txt.textContent = 'Signing in...'; btn.disabled = true;

  try {
    const data = await POST('/auth/login', { email, password: pass });
    setSession(data.token, data.user, data.user.profile);
    showToast('success','Welcome back!', data.user.profile?.full_name || email);
    setTimeout(() => {
      window.location.href = data.user.profile?.role === 'admin' ? '/admin' : '/dashboard';
    }, 600);
  } catch (e) {
    showErr(errEl, e.message || 'Login failed');
    txt.textContent = 'SIGN IN'; btn.disabled = false;
  }
}

async function handleSignup() {
  const name    = document.getElementById('sName')?.value?.trim();
  const email   = document.getElementById('sEmail')?.value?.trim();
  const phone   = document.getElementById('sPhone')?.value?.trim();
  const pass    = document.getElementById('sPass')?.value;
  const confirm = document.getElementById('sConfirm')?.value;
  const errEl   = document.getElementById('signupErr');
  const okEl    = document.getElementById('signupOk');
  const btn     = document.getElementById('signupBtn');
  const txt     = document.getElementById('signupTxt');

  hideErr(errEl); hideErr(okEl);
  if (!name || !email || !pass) { showErr(errEl,'Name, email and password required'); return; }
  if (pass.length < 8)          { showErr(errEl,'Password must be at least 8 characters'); return; }
  if (pass !== confirm)         { showErr(errEl,'Passwords do not match'); return; }

  txt.textContent = 'Creating...'; btn.disabled = true;
  try {
    await POST('/auth/signup', { email, password: pass, full_name: name, phone });
    okEl.textContent = '✅ Account created! You can now sign in.';
    okEl.style.display = 'block';
    txt.textContent = 'CREATE ACCOUNT'; btn.disabled = false;
    setTimeout(() => switchTab('login'), 1500);
  } catch (e) {
    showErr(errEl, e.message || 'Signup failed');
    txt.textContent = 'CREATE ACCOUNT'; btn.disabled = false;
  }
}

function handleLogout() {
  clearSession();
  showToast('info','Signed out','Stay safe!');
  setTimeout(() => window.location.href = '/', 600);
}

function initNavbar() {
  const p = getProfile();
  const u = getUser();
  const av = document.getElementById('navAvatar');
  const nm = document.getElementById('navName');
  if (av) av.textContent = initials(p?.full_name || u?.email || '?');
  if (nm) nm.textContent = p?.full_name || u?.email || 'User';
}

function switchTab(tab) {
  document.querySelectorAll('.auth-tab').forEach((t,i) =>
    t.classList.toggle('active', (tab==='login'&&i===0)||(tab==='signup'&&i===1))
  );
  document.getElementById('loginForm')?.classList.toggle('active', tab==='login');
  document.getElementById('signupForm')?.classList.toggle('active', tab==='signup');
}

function showErr(el, msg) { if (!el) { showToast('error','Error',msg); return; } el.textContent = msg; el.style.display = 'block'; }
function hideErr(el)       { if (el) el.style.display = 'none'; }

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('navAvatar')) {
    if (!requireAuth()) return;
    initNavbar();
  }
});
