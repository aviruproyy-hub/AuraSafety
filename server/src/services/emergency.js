const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { sendSMS } = require('./fast2sms');
const { sendEmail } = require('./email');
const { getAddressFromCoords, findNearestEmergencyService } = require('./geocoding');

/**
 * Orchestrates the entire emergency alert pipeline when a crash is confirmed
 * @param {Object} crashEvent - The saved CrashEvent record
 * @param {Object} user - The user who crashed (including emergencyContacts)
 */
async function triggerEmergencyAlerts(crashEvent, user) {
    console.log(`[Emergency] 🚨 Triggering emergency pipeline for crash ${crashEvent.id}`);

    // 1. Generate Google Maps link for the crash location
    const mapLink = `https://maps.google.com/?q=${crashEvent.lat},${crashEvent.lng}`;

    // 2. Try to get address if not already present
    const address = crashEvent.address || await getAddressFromCoords(crashEvent.lat, crashEvent.lng) || 'Unknown Location';

    // 3. (Removed) Hospital lookup for project simplicity

    // 4. Construct Alert Messages
    const smsMessage = `🚨 EMERGENCY: ${user.name || 'AuraSafety User'} may have been in a crash (Severity: ${crashEvent.severity}).\nLocation: ${address}\nMap: ${mapLink}`;

    const emailSubject = `🚨 EMERGENCY ALERT: Crash Detected for ${user.name || 'User'}!`;
    const emailText = `
    AuraSafety Emergency Alert
    ==========================
    Driver: ${user.name || 'Unknown'}
    Phone: ${user.phone || 'Unknown'}
    
    Crash Details:
    - Severity: ${crashEvent.severity}
    - Map: ${mapLink}
    - Approximate Address: ${address}
    
    Medical Information (For Responders):
    - Blood Group: ${user.bloodGroup || 'Not provided'}
    - Allergies: ${user.allergies || 'None listed'}
    - Conditions: ${user.conditions || 'None listed'}
  `;

    // 5. Send Alerts to Emergency Contacts
    const contacts = user.emergencyContacts || [];
    if (contacts.length === 0) {
        console.warn(`[Emergency] No emergency contacts found for user ${user.id}`);
        return;
    }

    // Extract phone numbers and emails (we don't have separate emails for contacts yet, so we'll email the user as a fallback)
    const phoneNumbers = contacts.map(c => c.phone);

    // Send SMS
    if (phoneNumbers.length > 0) {
        const smsSent = await sendSMS(phoneNumbers, smsMessage);

        // Log SMS alert
        await logAlertPayload(crashEvent.id, null, 'SMS', smsSent ? 'SUCCESS' : 'FAILED');
    }

    // Send Email (Only to user for now, simulating contact email)
    // In a real app we'd email the actual contacts here. For this project we just email the user to show it works
    if (user.email) {
        const emailSent = await sendEmail(user.email, emailSubject, emailText);
        await logAlertPayload(crashEvent.id, null, 'EMAIL', emailSent ? 'SUCCESS' : 'FAILED');
    }

    // Update crash status to SENT
    await prisma.crashEvent.update({
        where: { id: crashEvent.id },
        data: { alertStatus: 'SENT' }
    });

    console.log(`[Emergency] ✅ Alert pipeline completed for crash ${crashEvent.id}`);
}

async function logAlertPayload(crashEventId, contactId, channel, status) {
    try {
        await prisma.alertLog.create({
            data: {
                crashEventId,
                contactId,
                channel,
                deliveryStatus: status
            }
        });
    } catch (err) {
        console.error(`[Emergency] Failed to log alert status:`, err.message);
    }
}

module.exports = { triggerEmergencyAlerts };
