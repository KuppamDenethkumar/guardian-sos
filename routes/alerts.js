const express = require('express');
const router  = express.Router();
const https   = require('https');
const { supabase, requireAuth } = require('../middleware/supabase');

// ── Fast2SMS — Free Indian SMS Service ───────────────────────
async function sendSMSIndia(toPhone, message) {
  const apiKey = process.env.FAST2SMS_API_KEY;

  if (!apiKey) {
    console.log('📝 SMS LOGGED — Fast2SMS key not set. To:', toPhone);
    return { success: false, reason: 'FAST2SMS_API_KEY not configured' };
  }

  // Clean phone — keep only 10 digits for India
  let phone = toPhone.replace(/\s+/g,'').replace(/-/g,'');
  phone = phone.replace(/^\+91/,'').replace(/^91/,'').replace(/^0/,'');

  if (phone.length !== 10) {
    console.log('⚠️ Invalid phone number:', toPhone);
    return { success: false, reason: 'Must be 10-digit Indian number' };
  }

  return new Promise((resolve) => {
    const postData = JSON.stringify({
      route:   'q',
      message: message,
      numbers: phone,
      flash:   0
    });

    const options = {
      hostname: 'www.fast2sms.com',
      path:     '/dev/bulkV2',
      method:   'POST',
      headers: {
        'authorization':  apiKey,
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.return === true) {
            console.log('✅ SMS sent to', phone);
            resolve({ success: true });
          } else {
            console.error('❌ Fast2SMS error:', json.message);
            resolve({ success: false, reason: json.message });
          }
        } catch (e) {
          console.error('❌ Parse error:', e.message);
          resolve({ success: false, reason: 'Parse error' });
        }
      });
    });

    req.on('error', (e) => {
      console.error('❌ Request error:', e.message);
      resolve({ success: false, reason: e.message });
    });

    req.write(postData);
    req.end();
  });
}

// ── Build SMS Message ─────────────────────────────────────────
function buildSMS(name, type, location, lat, lng, phone, blood) {
  const map = (lat && lng)
    ? `Map: https://maps.google.com/?q=${lat},${lng}`
    : null;

  return [
    `GUARDIAN EMERGENCY ALERT`,
    `${name} needs urgent help!`,
    `Emergency: ${type.toUpperCase()}`,
    `Location: ${location || 'Unknown'}`,
    map,
    blood ? `Blood Type: ${blood}` : null,
    phone ? `Their phone: ${phone}` : null,
    `Sent via GUARDIAN SOS App`
  ].filter(Boolean).join('\n');
}

// ── POST /api/alerts/sos ──────────────────────────────────────
router.post('/sos', requireAuth, async (req, res) => {
  const { emergency_type, latitude, longitude, address, message } = req.body;
  if (!emergency_type) return res.status(400).json({ error: 'Emergency type required' });

  try {
    // 1. Save alert to database
    const { data: alert, error: aErr } = await supabase
      .from('sos_alerts')
      .insert({
        user_id: req.user.id,
        emergency_type,
        latitude:  latitude  || null,
        longitude: longitude || null,
        address:   address   || null,
        message:   message   || null,
        status:    'active'
      })
      .select().single();

    if (aErr) return res.status(400).json({ error: aErr.message });

    console.log(`🚨 SOS Alert saved: ${alert.id} — ${emergency_type}`);

    // 2. Get user profile and contacts
    const [pRes, cRes] = await Promise.all([
      supabase.from('profiles')
        .select('full_name, phone, blood_type')
        .eq('id', req.user.id).single(),
      supabase.from('emergency_contacts')
        .select('*')
        .eq('user_id', req.user.id)
    ]);

    const profile  = pRes.data  || {};
    const contacts = cRes.data  || [];

    console.log(`👤 User: ${profile.full_name} | Contacts: ${contacts.length}`);

    // 3. Build SMS text
    const locText = address
      || (latitude ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` : 'Not available');

    const smsText = buildSMS(
      profile.full_name || 'Someone',
      emergency_type,
      locText,
      latitude,
      longitude,
      profile.phone,
      profile.blood_type
    );

    // 4. Send SMS to every contact
    const results = [];
    for (const contact of contacts) {
      console.log(`📱 Sending to: ${contact.name} — ${contact.phone}`);

      const smsResult = await sendSMSIndia(contact.phone, smsText);

      // Save notification log to database
      await supabase.from('alert_notifications').insert({
        alert_id:      alert.id,
        contact_id:    contact.id,
        contact_name:  contact.name,
        contact_phone: contact.phone,
        method:        'sms',
        status:        smsResult.success ? 'sent' : 'logged',
        error_msg:     smsResult.success ? null : smsResult.reason
      });

      results.push({
        name:     contact.name,
        phone:    contact.phone,
        relation: contact.relationship,
        sms_sent: smsResult.success,
        reason:   smsResult.reason || null
      });
    }

    const sentCount = results.filter(r => r.sms_sent).length;
    console.log(`✅ Done — Sent: ${sentCount}/${contacts.length}`);

    res.status(201).json({
      alert,
      notifications:     results,
      contacts_notified: contacts.length,
      sms_sent:          sentCount,
      twilio_enabled:    sentCount > 0,
      message:           'SOS alert triggered successfully'
    });

  } catch (err) {
    console.error('SOS error:', err);
    res.status(500).json({ error: 'Failed to trigger SOS' });
  }
});

// ── PUT /api/alerts/:id/location ──────────────────────────────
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

// ── PUT /api/alerts/:id/resolve ───────────────────────────────
router.put('/:id/resolve', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .update({ status: 'resolved', resolved_at: new Date() })
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

// ── PUT /api/alerts/:id/cancel ────────────────────────────────
router.put('/:id/cancel', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('sos_alerts')
    .update({ status: 'cancelled', resolved_at: new Date() })
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json({ alert: data });
});

// ── GET /api/alerts/history ───────────────────────────────────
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

// ── GET /api/alerts/active ────────────────────────────────────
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