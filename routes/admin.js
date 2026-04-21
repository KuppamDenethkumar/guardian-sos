const express = require('express');
const router  = express.Router();
const { supabase, requireAdmin } = require('../middleware/supabase');

// GET /api/admin/stats
router.get('/stats', requireAdmin, async (req, res) => {
  const [users, active, total, today] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('sos_alerts').select('*', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('sos_alerts').select('*', { count: 'exact', head: true }),
    supabase.from('sos_alerts').select('*', { count: 'exact', head: true })
      .gte('created_at', new Date(new Date().setHours(0,0,0,0)).toISOString())
  ]);
  const { data: types } = await supabase.from('sos_alerts').select('emergency_type').limit(500);
  const breakdown = {};
  types?.forEach(a => { breakdown[a.emergency_type] = (breakdown[a.emergency_type] || 0) + 1; });
  res.json({ total_users: users.count||0, active_alerts: active.count||0, total_alerts: total.count||0, today_alerts: today.count||0, emergency_type_breakdown: breakdown });
});

// GET /api/admin/live-locations — active alerts with GPS coords for map
router.get('/live-locations', requireAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .select('id, emergency_type, latitude, longitude, address, status, created_at, location_updated_at, profiles!sos_alerts_user_id_fkey(full_name, phone, blood_type)')
    .eq('status', 'active')
    .not('latitude', 'is', null)
    .order('created_at', { ascending: false });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ locations: data });
});

// GET /api/admin/users
router.get('/users', requireAdmin, async (req, res) => {
  const { page=1, limit=50, search='' } = req.query;
  const from = (page-1)*limit;
  let query = supabase.from('profiles').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, from+limit-1);
  if (search) query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`);
  const { data, error, count } = await query;
  if (error) return res.status(400).json({ error: error.message });
  res.json({ users: data, total: count });
});

// GET /api/admin/users/:id
router.get('/users/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const [profile, medical, contacts, alerts, notifs] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).single(),
    supabase.from('medical_records').select('*').eq('user_id', id).single(),
    supabase.from('emergency_contacts').select('*').eq('user_id', id),
    supabase.from('sos_alerts').select('*, alert_notifications(*)').eq('user_id', id).order('created_at', { ascending: false }).limit(10),
    supabase.from('alert_notifications').select('*').limit(20)
  ]);
  res.json({ profile: profile.data, medical: medical.data, contacts: contacts.data, recent_alerts: alerts.data });
});

// PUT /api/admin/users/:id
router.put('/users/:id', requireAdmin, async (req, res) => {
  const { full_name, phone, address, role, blood_type, dob, gender } = req.body;
  const { data, error } = await supabase.from('profiles')
    .update({ full_name, phone, address, role, blood_type, dob, gender, updated_at: new Date() })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ profile: data });
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', requireAdmin, async (req, res) => {
  const { error } = await supabase.auth.admin.deleteUser(req.params.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Deleted' });
});

// GET /api/admin/alerts
router.get('/alerts', requireAdmin, async (req, res) => {
  const { page=1, limit=100, status } = req.query;
  const from = (page-1)*limit;
  let query = supabase
    .from('sos_alerts')
    .select('*, profiles!sos_alerts_user_id_fkey(full_name, phone), alert_notifications(*)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from+limit-1);
  if (status && status !== 'all') query = query.eq('status', status);
  const { data, error, count } = await query;
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alerts: data, total: count });
});

// PUT /api/admin/alerts/:id/status
router.put('/alerts/:id/status', requireAdmin, async (req, res) => {
  const { status } = req.body;
  const { data, error } = await supabase.from('sos_alerts')
    .update({ status, resolved_at: status !== 'active' ? new Date() : null })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

module.exports = router;
