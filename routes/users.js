const express = require('express');
const router  = express.Router();
const { supabase, requireAuth } = require('../middleware/supabase');

// Profile
router.get('/profile', requireAuth, async (req, res) => {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', req.user.id).single();
  if (error) return res.status(404).json({ error: 'Profile not found' });
  res.json({ profile: data });
});

router.put('/profile', requireAuth, async (req, res) => {
  const fields = ['full_name','phone','address','dob','gender','blood_type'];
  const update = {};
  fields.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });
  update.updated_at = new Date();
  const { data, error } = await supabase.from('profiles').update(update).eq('id', req.user.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ profile: data });
});

// Medical
router.get('/medical', requireAuth, async (req, res) => {
  const { data, error } = await supabase.from('medical_records').select('*').eq('user_id', req.user.id).single();
  if (error) return res.status(404).json({ error: 'No medical record' });
  res.json({ medical: data });
});

router.put('/medical', requireAuth, async (req, res) => {
  const fields = ['allergies','medications','conditions','blood_type','doctor_name','doctor_phone','notes','insurance_info'];
  const update = {};
  fields.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });
  update.updated_at = new Date();
  const { data: existing } = await supabase.from('medical_records').select('id').eq('user_id', req.user.id).single();
  let result;
  if (existing) {
    result = await supabase.from('medical_records').update(update).eq('user_id', req.user.id).select().single();
  } else {
    result = await supabase.from('medical_records').insert({ user_id: req.user.id, ...update }).select().single();
  }
  if (result.error) return res.status(400).json({ error: result.error.message });
  res.json({ medical: result.data });
});

// Contacts
router.get('/contacts', requireAuth, async (req, res) => {
  const { data, error } = await supabase.from('emergency_contacts').select('*').eq('user_id', req.user.id).order('is_primary', { ascending: false });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ contacts: data });
});

router.post('/contacts', requireAuth, async (req, res) => {
  const { name, phone, relationship, is_primary } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'Name and phone required' });
  if (is_primary) await supabase.from('emergency_contacts').update({ is_primary: false }).eq('user_id', req.user.id);
  const { data, error } = await supabase.from('emergency_contacts').insert({ user_id: req.user.id, name, phone, relationship, is_primary: is_primary||false }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json({ contact: data });
});

router.put('/contacts/:id', requireAuth, async (req, res) => {
  const { name, phone, relationship, is_primary } = req.body;
  if (is_primary) await supabase.from('emergency_contacts').update({ is_primary: false }).eq('user_id', req.user.id);
  const { data, error } = await supabase.from('emergency_contacts').update({ name, phone, relationship, is_primary }).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ contact: data });
});

router.delete('/contacts/:id', requireAuth, async (req, res) => {
  const { error } = await supabase.from('emergency_contacts').delete().eq('id', req.params.id).eq('user_id', req.user.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Deleted' });
});

module.exports = router;
