const express = require('express');
const router  = express.Router();
const { supabase, supabaseAnon, requireAuth } = require('../middleware/supabase');

router.post('/signup', async (req, res) => {
  const { email, password, full_name, phone } = req.body;
  if (!email || !password || !full_name)
    return res.status(400).json({ error: 'Name, email and password required' });
  try {
    const { data, error } = await supabase.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name }
    });
    if (error) return res.status(400).json({ error: error.message });
    await supabase.from('profiles').insert({ id: data.user.id, full_name, phone: phone||null, role: 'user' });
    await supabase.from('medical_records').insert({ user_id: data.user.id });
    res.status(201).json({ message: 'Account created' });
  } catch { res.status(500).json({ error: 'Signup failed' }); }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Credentials required' });
  try {
    const { data, error } = await supabaseAnon.auth.signInWithPassword({ email, password });
    if (error) return res.status(401).json({ error: 'Invalid credentials' });
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
    res.json({ token: data.session.access_token, user: { ...data.user, profile } });
  } catch { res.status(500).json({ error: 'Login failed' }); }
});

router.get('/me', requireAuth, async (req, res) => {
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', req.user.id).single();
  res.json({ user: { ...req.user, profile } });
});

module.exports = router;
