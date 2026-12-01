/**
 * QueueLess SMS Gateway Service
 * 
 * Supports:
 * 1. Fast2SMS (Indian Mobile SMS Gateway) - If FAST2SMS_API_KEY is configured in .env
 * 2. Twilio (Global SMS Gateway) - If TWILIO_ACCOUNT_SID & TWILIO_AUTH_TOKEN are configured
 * 3. Fallback Simulated Mode - Logs to console and returns confirmation payload with WhatsApp & SMS URIs
 */

async function sendSmsNotification({ phone, message }) {
  if (!phone) {
    return { sent: false, error: 'Recipient phone number is required.' };
  }

  const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
  if (cleanPhone.length !== 10) {
    return { sent: false, error: 'Valid 10-digit phone number is required.' };
  }

  // 1. Try Fast2SMS (Indian Gateway) if configured
  if (process.env.FAST2SMS_API_KEY) {
    try {
      console.log(`[SMS Gateway] Attempting real SMS delivery via Fast2SMS to +91 ${cleanPhone}...`);
      const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          'authorization': process.env.FAST2SMS_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          route: 'q',
          message,
          language: 'english',
          flash: 0,
          numbers: cleanPhone
        })
      });

      const data = await response.json();
      if (data.return) {
        console.log(`[SMS Gateway] Fast2SMS delivered successfully to +91 ${cleanPhone}. Request ID:`, data.request_id);
        return {
          sent: true,
          gateway: 'fast2sms',
          recipient: cleanPhone,
          message,
          timestamp: new Date().toISOString(),
          details: data
        };
      } else {
        console.warn(`[SMS Gateway] Fast2SMS returned error:`, data.message);
      }
    } catch (err) {
      console.error(`[SMS Gateway] Fast2SMS call failed:`, err.message);
    }
  }

  // 2. Try Twilio if configured
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
    try {
      console.log(`[SMS Gateway] Attempting real SMS delivery via Twilio to +91 ${cleanPhone}...`);
      const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const params = new URLSearchParams({
        To: `+91${cleanPhone}`,
        From: process.env.TWILIO_PHONE_NUMBER,
        Body: message
      });

      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });

      const data = await response.json();
      if (response.ok && data.sid) {
        console.log(`[SMS Gateway] Twilio delivered successfully to +91 ${cleanPhone}. SID:`, data.sid);
        return {
          sent: true,
          gateway: 'twilio',
          recipient: cleanPhone,
          message,
          timestamp: new Date().toISOString(),
          details: data
        };
      } else {
        console.warn(`[SMS Gateway] Twilio error:`, data.message || data);
      }
    } catch (err) {
      console.error(`[SMS Gateway] Twilio call failed:`, err.message);
    }
  }

  // 3. Fallback: Simulated Delivery (Local development / Viva demo)
  console.log(`[SMS Gateway Simulated] Delivery to +91 ${cleanPhone}: "${message}"`);
  console.log(`[SMS Gateway Info] Note: Real cellular SMS to physical handsets requires FAST2SMS_API_KEY in .env. Click 'Open on WhatsApp' or 'Send SMS App' in browser for direct mobile transmission.`);

  return {
    sent: true,
    gateway: 'simulated',
    recipient: cleanPhone,
    message,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  sendSmsNotification
};
