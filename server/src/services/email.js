const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * Send an emergency email alert
 * @param {string|string[]} to - Email address(es) to send to
 * @param {string} subject - Email subject
 * @param {string} text - Plain text email content
 * @param {string} html - HTML email content
 */
async function sendEmail(to, subject, text, html) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.warn('[Nodemailer] Missing Email credentials. Email not sent.');
        return false;
    }

    try {
        const info = await transporter.sendMail({
            from: `"AuraSafety Alert" <${process.env.EMAIL_USER}>`,
            to: Array.isArray(to) ? to.join(', ') : to,
            subject: subject,
            text: text,
            html: html
        });

        console.log('[Nodemailer] Email sent successfully:', info.messageId);
        return true;
    } catch (error) {
        console.error('[Nodemailer] Failed to send email:', error.message);
        return false;
    }
}

module.exports = { sendEmail };
