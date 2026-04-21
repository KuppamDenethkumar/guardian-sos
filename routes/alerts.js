const express = require('express');
const router  = express.Router();
const { supabase, requireAuth } = require('../middleware/supabase');

// ── Twilio Setup (optional) ───────────────────────────────────
let twilioClient = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  try {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    console.log('✅ Twilio SMS enabled');
  } catch { console.log('⚠️  Twilio not available'); }
}

async function sendSMS(to, body) {
  if (!twilioClient || !process.env.TWILIO_PHONE_NUMBER) return { success: false, reason: 'Twilio not configured' };
  try {
    await twilioClient.messages.create({ body, from: process.env.TWILIO_PHONE_NUMBER, to });
    return { success: true };
  } catch (e) {
    console.error('SMS failed:', e.message);
    return { success: false, reason: e.message };
  }
}

// POST /api/alerts/sos — trigger SOS alert + notify contacts
router.post('/sos', requireAuth, async (req, res) => {
  const { emergency_type, latitude, longitude, address, message } = req.body;
  if (!emergency_type) return res.status(400).json({ error: 'Emergency type required' });

  try {
    // 1. Create the alert
    const { data: alert, error: alertErr } = await supabase
      .from('sos_alerts')
      .insert({ user_id: req.user.id, emergency_type, latitude, longitude, address, message, status: 'active' })
      .select().single();
    if (alertErr) return res.status(400).json({ error: alertErr.message });

    // 2. Fetch user profile + contacts
    const [{ data: profile }, { data: contacts }] = await Promise.all([
      supabase.from('profiles').select('full_name, phone, blood_type').eq('id', req.user.id).single(),
      supabase.from('emergency_contacts').select('*').eq('user_id', req.user.id)
    ]);

    const locationText = address || (latitude ? `Lat: ${latitude.toFixed(5)}, Lng: ${longitude.toFixed(5)}` : 'Location unavailable');
    const mapsLink = latitude ? `https://maps.google.com/?q=${latitude},${longitude}` : '';

    // 3. Notify each emergency contact
    const notificationResults = [];
    for (const contact of (contacts || [])) {
      const smsBody = [
        `🚨 GUARDIAN EMERGENCY ALERT`,
        `${profile?.full_name || 'Someone'} needs urgent help!`,
        `Emergency: ${emergency_type.toUpperCase()}`,
        `📍 Location: ${locationText}`,
        mapsLink ? `🗺️ Map: ${mapsLink}` : '',
        profile?.blood_type ? `🩸 Blood Type: ${profile.blood_type}` : '',
        profile?.phone ? `📞 Their phone: ${profile.phone}` : '',
        `⚡ Sent via GUARDIAN SOS`
      ].filter(Boolean).join('\n');

      const smsResult = await sendSMS(contact.phone, smsBody);

      // Store notification in DB
      await supabase.from('alert_notifications').insert({
        alert_id:      alert.id,
        contact_id:    contact.id,
        contact_name:  contact.name,
        contact_phone: contact.phone,
        method:        'sms',
        status:        smsResult.success ? 'sent' : 'logged',
        error_msg:     smsResult.success ? null : smsResult.reason
      });

      notificationResults.push({
        name:     contact.name,
        phone:    contact.phone,
        relation: contact.relationship,
        sms_sent: smsResult.success
      });
    }

    res.status(201).json({
      alert,
      notifications: notificationResults,
      contacts_notified: contacts?.length || 0,
      twilio_enabled: !!twilioClient,
      message: 'SOS alert triggered successfully'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to trigger SOS' });
  }
});

// PUT /api/alerts/:id/location — update live location during active SOS
router.put('/:id/location', requireAuth, async (req, res) => {
  const { latitude, longitude, address } = req.body;
  const { data, error } = await supabase
    .from('sos_alerts')
    .update({ latitude, longitude, address, location_updated_at: new Date() })
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .eq('status', 'active')
    .select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

// PUT /api/alerts/:id/resolve
router.put('/:id/resolve', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .update({ status: 'resolved', resolved_at: new Date() })
    .eq('id', req.params.id).eq('user_id', req.user.id)
    .select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

// PUT /api/alerts/:id/cancel
router.put('/:id/cancel', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .update({ status: 'cancelled', resolved_at: new Date() })
    .eq('id', req.params.id).eq('user_id', req.user.id)
    .select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

// GET /api/alerts/history
router.get('/history', requireAuth, async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const from = (page - 1) * limit;
  const { data, error, count } = await supabase
    .from('sos_alerts')
    .select('*, alert_notifications(count)', { count: 'exact' })
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .range(from, from + limit - 1);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alerts: data, total: count, page, limit });
});

// GET /api/alerts/active
router.get('/active', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .select('*')
    .eq('user_id', req.user.id)
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alerts: data });
});

module.exports = router;
