const axios = require('axios');

/**
 * Send an SMS via Fast2SMS API
 * @param {string|string[]} numbers - Phone number(s) to send to (comma separated string or array)
 * @param {string} message - The message content
 */
async function sendSMS(numbers, message) {
    if (!process.env.FAST2SMS_API_KEY) {
        console.warn('[Fast2SMS] Missing API Key. SMS not sent.');
        return false;
    }

    // Ensure numbers is a comma-separated string
    const numbersStr = Array.isArray(numbers) ? numbers.join(',') : numbers;

    try {
        const response = await axios.post(
            'https://www.fast2sms.com/dev/bulkV2',
            {
                route: 'q',
                message: message,
                language: 'english',
                flash: 0,
                numbers: numbersStr
            },
            {
                headers: {
                    'authorization': process.env.FAST2SMS_API_KEY,
                    'Content-Type': 'application/json'
                }
            }
        );

        console.log('[Fast2SMS] SMS sent successfully to:', numbersStr);
        return true;
    } catch (error) {
        console.error('[Fast2SMS] Failed to send SMS:', error.response?.data || error.message);
        return false;
    }
}

module.exports = { sendSMS };
