const crypto = require('crypto');

const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 10;
const MAX_VERIFY_ATTEMPTS = 5;
const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';

function generateOtp() {
  // Random 6-digit code, always zero-padded (e.g. "004821").
  const n = crypto.randomInt(0, 10 ** OTP_LENGTH);
  return String(n).padStart(OTP_LENGTH, '0');
}

function hashOtp(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/**
 * Sends the OTP email via Brevo's HTTPS API (not SMTP). Render's free tier blocks
 * outbound SMTP ports entirely, so a traditional mail library (e.g. nodemailer over
 * Gmail SMTP) can never connect from there — an HTTPS API call is unaffected by that
 * restriction, since it's just an ordinary web request like any other.
 */
async function sendOtpEmail(toEmail, code) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.EMAIL_USER;
  if (!apiKey || !senderEmail) {
    throw new Error('BREVO_API_KEY or EMAIL_USER is not set. Cannot send OTP emails.');
  }

  const res = await fetch(BREVO_SEND_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify({
      sender: { name: 'BrandScope AI', email: senderEmail },
      to: [{ email: toEmail }],
      subject: 'Your BrandScope AI login code',
      htmlContent: `<p>Your login code is <strong style="font-size:20px;letter-spacing:4px;">${code}</strong></p>
                    <p>It expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request this, you can ignore this email.</p>`
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo send failed (${res.status}): ${body.slice(0, 300)}`);
  }
}

/**
 * Generates an OTP, saves its hash + expiry + a fresh attempt counter onto the user
 * document, and emails the plain code to the user. Throws if email sending fails,
 * so the caller can tell the client login could not proceed.
 */
async function createAndSendOtp(user) {
  const code = generateOtp();
  user.otpCode = hashOtp(code);
  user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  user.otpAttempts = 0;
  await user.save();

  await sendOtpEmail(user.email, code);
}

/**
 * Verifies a submitted code against the stored hash, enforcing expiry and a
 * limited number of attempts (to stop guessing the 6-digit code). On success,
 * clears the OTP fields so the code cannot be reused.
 */
async function verifyOtp(user, submittedCode) {
  if (!user.otpCode || !user.otpExpiresAt) {
    return { ok: false, reason: 'No pending login code. Please log in again.' };
  }
  if (Date.now() > new Date(user.otpExpiresAt).getTime()) {
    user.otpCode = undefined;
    user.otpExpiresAt = undefined;
    user.otpAttempts = 0;
    await user.save();
    return { ok: false, reason: 'Code expired. Please log in again.' };
  }
  if ((user.otpAttempts || 0) >= MAX_VERIFY_ATTEMPTS) {
    user.otpCode = undefined;
    user.otpExpiresAt = undefined;
    user.otpAttempts = 0;
    await user.save();
    return { ok: false, reason: 'Too many incorrect attempts. Please log in again.' };
  }

  const submitted = String(submittedCode || '').trim();
  const matches = submitted.length === OTP_LENGTH && hashOtp(submitted) === user.otpCode;

  if (!matches) {
    user.otpAttempts = (user.otpAttempts || 0) + 1;
    await user.save();
    return { ok: false, reason: 'Incorrect code.' };
  }

  user.otpCode = undefined;
  user.otpExpiresAt = undefined;
  user.otpAttempts = 0;
  await user.save();
  return { ok: true };
}
/**
 * Sends a secure password-reset link through the existing Brevo API.
 */
async function sendPasswordResetEmail(toEmail, resetUrl) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.EMAIL_USER;

  if (!apiKey || !senderEmail) {
    throw new Error('Brevo email configuration is missing.');
  }

  const res = await fetch(BREVO_SEND_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify({
      sender: {
        name: 'BrandScope AI',
        email: senderEmail
      },
      to: [{ email: toEmail }],
      subject: 'Reset your BrandScope AI password',
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto; padding: 30px;">
          <h2 style="color: #222;">Reset your password</h2>

          <p>We received a request to reset your BrandScope AI password.</p>

          <p>Click the button below to create a new password.</p>

          <a href="${resetUrl}"
             style="display: inline-block; background: #e87561; color: white;
                    padding: 13px 24px; text-decoration: none;
                    border-radius: 8px; font-weight: bold;">
            Reset Password
          </a>

          <p style="margin-top: 25px; color: #666;">
            This link expires in 15 minutes and can only be used once.
          </p>

          <p style="color: #888; font-size: 12px;">
            If you did not request a password reset, you can safely ignore this email.
          </p>

          <p>Team BrandScope AI</p>
        </div>
      `,
      textContent: `Reset your BrandScope AI password using this link: ${resetUrl}. This link expires in 15 minutes.`
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo password reset email failed (${res.status}): ${body.slice(0, 300)}`);
  }
}
module.exports = {
  createAndSendOtp,
  verifyOtp,
  generateOtp,
  hashOtp,
  sendOtpEmail,
  sendPasswordResetEmail
};