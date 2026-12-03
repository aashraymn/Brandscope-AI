const express = require('express');
const crypto = require('crypto');
const User = require('../models/User');
const Company = require('../models/Company');
const { detectSegment } = require('../services/segmentDetector');
const { protect } = require('../middleware/auth');
const { issueToken, endSession } = require('../services/sessionTracker');
const {
  createAndSendOtp,
  verifyOtp,
  generateOtp,
  hashOtp,
  sendOtpEmail,
  sendPasswordResetEmail
} = require('../services/otpService');
const { recordFailedLogin, recordLockout } = require('../services/securityEvents');
const router = express.Router();

// ─── Brute-force / dictionary-attack protection for normal user login ──────
// In-memory per-process lockout, keyed by IP + email. Resets on server restart,
// which is an accepted trade-off on a single free-tier instance (see report notes).
const failedAttempts = new Map();
const LOCK_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILURES = 5;

// ─── Pending (unverified) registrations ─────────────────────────────────────
// Held in memory only, keyed by email, until the emailed code is confirmed.
// Nothing is written to the database until then, so a fake/unreachable email
// can never become a real account, and a half-finished signup never leaves an
// orphaned user record behind. Expires with the code (10 min) or on restart —
// an accepted trade-off on a single free-tier instance.
const pendingRegistrations = new Map();
const REG_OTP_EXPIRY_MS = 10 * 60 * 1000;
const REG_MAX_OTP_ATTEMPTS = 5;

function attemptKey(req, email) {
  const fwd = req.headers['x-forwarded-for'];
  const ip = (typeof fwd === 'string' && fwd.split(',')[0].trim()) || req.socket?.remoteAddress || '';
  return `${ip}|${email}`;
}

function isLocked(key) {
  const entry = failedAttempts.get(key);
  if (!entry) return false;
  return entry.count >= MAX_FAILURES && Date.now() - entry.first < LOCK_WINDOW_MS;
}

function recordFailure(key) {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  const fresh = !entry || now - entry.first >= LOCK_WINDOW_MS;
  failedAttempts.set(key, fresh ? { count: 1, first: now } : { count: entry.count + 1, first: entry.first });
}

function clearFailures(key) {
  failedAttempts.delete(key);
}

router.post('/register', async (req, res) => {
  try {
    const companyName = req.body?.companyName;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    const customerSegment = req.body?.customerSegment;

    if (!companyName || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide all required fields' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    const detectedSegment = customerSegment || detectSegment(companyName, '').toLowerCase();

    // Nothing is written to the database yet — the account is only created once
    // the emailed code is verified, in /register/verify-otp below.
    const code = generateOtp();
    pendingRegistrations.set(email, {
      companyName,
      password,
      customerSegment: detectedSegment,
      otpHash: hashOtp(code),
      otpExpiresAt: Date.now() + REG_OTP_EXPIRY_MS,
      otpAttempts: 0
    });

    try {
      await sendOtpEmail(email, code);
    } catch (sendError) {
      pendingRegistrations.delete(email);
      console.error('[auth/register] Could not send OTP:', sendError.message);
      return res.status(500).json({ success: false, message: 'Could not send verification code. Please try again shortly.' });
    }

    res.json({
      success: true,
      otpRequired: true,
      email,
      message: 'A verification code has been sent to your email.'
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const fieldMessages = {
        password: 'Password must be at least 6 characters long',
        email: 'Please enter a valid email address',
        companyName: 'Please enter a valid company name',
        customerSegment: 'Please select a valid customer segment'
      };
      const firstField = Object.keys(error.errors)[0];
      return res.status(400).json({
        success: false,
        message: fieldMessages[firstField] || 'Please check your details and try again'
      });
    }
    console.error('[auth/register]', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ─── Step 2 of registration: verify the emailed code, then actually create the
// account. Mirrors /login/verify-otp, but creates User + Company instead of
// just issuing a token to an already-existing one. ──────────────────────────
router.post('/register/verify-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Please provide email and code' });
    }

    const pending = pendingRegistrations.get(email);
    if (!pending) {
      return res.status(400).json({ success: false, message: 'No pending registration found. Please sign up again.' });
    }

    if (Date.now() > pending.otpExpiresAt) {
      pendingRegistrations.delete(email);
      return res.status(400).json({ success: false, message: 'Code expired. Please sign up again.' });
    }

    if (pending.otpAttempts >= REG_MAX_OTP_ATTEMPTS) {
      pendingRegistrations.delete(email);
      return res.status(400).json({ success: false, message: 'Too many incorrect attempts. Please sign up again.' });
    }

    const matches = code.length === 6 && hashOtp(code) === pending.otpHash;
    if (!matches) {
      pending.otpAttempts += 1;
      return res.status(401).json({ success: false, message: 'Incorrect code.' });
    }

    pendingRegistrations.delete(email);

    const user = await User.create({
      companyName: pending.companyName,
      email,
      password: pending.password,
      customerSegment: pending.customerSegment
    });

    await Company.create({
      userId: user._id,
      companyName: pending.companyName,
      industry: pending.customerSegment,
      detectedSegment: pending.customerSegment
    });

    const token = await issueToken(user, req, 'register');

    res.status(201).json({
      success: true,
      token,
      user: {
        _id: user._id,
        companyName: user.companyName,
        email: user.email,
        customerSegment: user.customerSegment
      }
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const fieldMessages = {
        password: 'Password must be at least 6 characters long',
        email: 'Please enter a valid email address',
        companyName: 'Please enter a valid company name',
        customerSegment: 'Please select a valid customer segment'
      };
      const firstField = Object.keys(error.errors)[0];
      return res.status(400).json({
        success: false,
        message: fieldMessages[firstField] || 'Please check your details and try again'
      });
    }
    console.error('[auth/register/verify-otp]', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ─── Step 1: verify password, then email an OTP instead of logging in directly ──
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const key = attemptKey(req, email);
    if (isLocked(key)) {
      recordLockout({ email, req, role: 'user' });
      return res.status(429).json({ success: false, message: 'Too many failed attempts. Try again in 15 minutes.' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      recordFailure(key);
      recordFailedLogin({ email, req, role: 'user', details: 'No account with this email' });
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      recordFailure(key);
      recordFailedLogin({ email, req, role: 'user', details: 'Incorrect password' });
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // The shared admin account signs in through the separate admin portal only.
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Admin accounts must sign in at /admin/login' });
    }

    clearFailures(key);

    try {
      await createAndSendOtp(user);
    } catch (otpError) {
      console.error('[auth/login] Could not send OTP:', otpError.message);
      return res.status(500).json({ success: false, message: 'Could not send login code. Please try again shortly.' });
    }

    // No token yet — the client must now call /login/verify-otp with the emailed code.
    res.json({
      success: true,
      otpRequired: true,
      email: user.email,
      message: 'A login code has been sent to your email.'
    });
  } catch (error) {
    console.error('[auth/login]', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ─── Step 2: verify the emailed OTP, then actually issue the JWT ────────────
router.post('/login/verify-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Please provide email and code' });
    }

    const user = await User.findOne({ email }).select('+otpCode +otpExpiresAt +otpAttempts');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid request' });
    }

    const result = await verifyOtp(user, code);
    if (!result.ok) {
      return res.status(401).json({ success: false, message: result.reason });
    }

    const token = await issueToken(user, req, 'login');

    res.json({
      success: true,
      token,
      user: {
        _id: user._id,
        companyName: user.companyName,
        email: user.email,
        customerSegment: user.customerSegment
      }
    });
  } catch (error) {
    console.error('[auth/login/verify-otp]', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});
// ─── Forgot Password ────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  const message =
    'If an account exists with this email, a password reset link will be sent.';

  try {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(200).json({ success: true, message });
    }

    const user = await User.findOne({ email });

    // Admin accounts use the separate admin portal.
    if (!user || user.role === 'admin') {
      return res.status(200).json({ success: true, message });
    }

    // Generate a cryptographically secure token.
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Store only the SHA-256 hash.
    user.passwordResetToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    user.passwordResetExpires =
      new Date(Date.now() + 15 * 60 * 1000);

    await user.save();

    const frontendUrl = (
      process.env.FRONTEND_URL || 'https://brandscopeai.co.in'
    ).replace(/\/+$/, '');

    const resetUrl =
      `${frontendUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

    await sendPasswordResetEmail(user.email, resetUrl);

    console.log('[auth/forgot-password] Reset email sent');

  } catch (error) {
    console.error('[auth/forgot-password]', error.message);
  }

  return res.status(200).json({ success: true, message });
});


// ─── Reset Password ─────────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body?.token || '');
    const newPassword = req.body?.newPassword;

    if (!token || typeof newPassword !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid reset request.'
      });
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Password must be between 6 and 128 characters.'
      });
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() }
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user || user.role === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Reset link is invalid or expired. Please request a new one.'
      });
    }

    // The existing User pre-save hook automatically hashes this password
    // using bcrypt with 12 salt rounds.
    user.password = newPassword;

    // Clear token so it cannot be reused.
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;

    await user.save();

    console.log('[auth/reset-password] Password successfully updated');

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully. Please log in again.'
    });

  } catch (error) {
    console.error('[auth/reset-password]', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to reset password. Please try again.'
    });
  }
});
router.get('/me', protect, async (req, res) => {
  const company = await Company.findOne({ userId: req.user._id });
  res.json({
    success: true,
    user: {
      _id: req.user._id,
      companyName: req.user.companyName,
      email: req.user.email,
      customerSegment: req.user.customerSegment
    },
    company
  });
});

// Records a logout event for the current session (if the token carries a session id).
router.post('/logout', protect, async (req, res) => {
  try {
    await endSession(req.sessionId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Logout could not be recorded' });
  }
});

module.exports = router;