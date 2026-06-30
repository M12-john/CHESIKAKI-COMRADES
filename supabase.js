// ============================================================
// supabase.js — Chesikaki Comrades
// Shared config, auth, helpers, security guards
// ============================================================

// ─── CONFIG ──────────────────────────────────────────────────
// Replace these with your actual Supabase project values
// Found at: Supabase Dashboard → Project Settings → API
const SUPABASE_URL     = 'https://sxklnngdijfgnjttimov.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4a2xubmdkaWpmZ25qdHRpbW92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIwODI0MzQsImV4cCI6MjA5NzY1ODQzNH0.qvDxtz3JkvAq8e8UKvXTo1mKan_wHXQW2r9mDpOBPbU';

// ─── CLIENT ──────────────────────────────────────────────────
// The Supabase CDN exposes `supabase` globally. We use
// createClient from it so no import/module bundler needed.
const { createClient } = supabase;

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // Persist sessions in localStorage across page refreshes
    persistSession:     true,
    // Auto-refresh JWT tokens before they expire
    autoRefreshToken:   true,
    // Required for magic link / OAuth redirect flows
    detectSessionInUrl: true,
    // Use localStorage (default for browser apps)
    storage:            window.localStorage,
    storageKey:         'cc-auth-token',
    // IMPORTANT: 'pkce' needs a server/bundler (Next.js etc).
    // For plain HTML files always use 'implicit' flow.
    flowType:           'implicit'
  }
});

// ─── SESSION & USER ──────────────────────────────────────────

/**
 * Returns the current Supabase auth session, or null if not logged in.
 */
async function getSession() {
  try {
    const { data: { session }, error } = await sb.auth.getSession();
    if (error) {
      console.warn('[CC] getSession error:', error.message);
      return null;
    }
    return session;
  } catch (err) {
    console.error('[CC] getSession exception:', err);
    return null;
  }
}

/**
 * Returns the full user profile row from public.users for the
 * currently authenticated user, or null if not found / not authed.
 */
async function getUser() {
  try {
    const session = await getSession();
    if (!session?.user?.id) return null;

    const { data, error } = await sb
      .from('users')
      .select('*')
      .eq('id', session.user.id)
      .single();

    if (error) {
      console.warn('[CC] getUser error:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.error('[CC] getUser exception:', err);
    return null;
  }
}

// ─── AUTH GUARDS ─────────────────────────────────────────────

/**
 * Redirects to login if no active session.
 * Returns the session if authenticated.
 */
async function requireAuth(redirectTo = 'login.html') {
  const session = await getSession();
  if (!session) {
    window.location.href = redirectTo;
    return null;
  }
  return session;
}

/**
 * Requires the user to be an admin.
 * Redirects to dashboard if not admin.
 */
async function requireAdmin(redirectTo = 'dashboard.html') {
  const user = await getUser();
  if (!user || user.role !== 'admin') {
    window.location.href = redirectTo;
    return null;
  }
  if (user.status !== 'active') {
    await sb.auth.signOut();
    window.location.href = 'login.html';
    return null;
  }
  return user;
}

/**
 * Requires the user to have one of the given roles.
 * Redirects to the specified page if the role doesn't match.
 *
 * Usage: const user = await requireRole(['admin','treasurer']);
 */
async function requireRole(roles = [], redirectTo = 'dashboard.html') {
  const user = await getUser();
  if (!user || !roles.includes(user.role)) {
    window.location.href = redirectTo;
    return null;
  }
  if (user.status !== 'active') {
    await sb.auth.signOut();
    window.location.href = 'login.html';
    return null;
  }
  return user;
}

/**
 * Signs the current user out and redirects to login.
 */
async function signOut() {
  try {
    await sb.auth.signOut();
  } catch (err) {
    console.warn('[CC] signOut error:', err);
  } finally {
    // Always redirect, even if signOut call fails
    window.location.href = 'login.html';
  }
}

// ─── SECURITY HELPERS ────────────────────────────────────────

/**
 * Check if currently logged-in user is admin or treasurer.
 * Used for conditional UI rendering (hide/show admin controls).
 */
async function isAdminOrTreasurer() {
  const user = await getUser();
  return user && ['admin', 'treasurer'].includes(user.role) && user.status === 'active';
}

/**
 * Sanitise a string for safe innerHTML insertion.
 * Prevents XSS when rendering user-supplied text in the DOM.
 */
function sanitise(str) {
  if (str === null || str === undefined) return '';
  const el = document.createElement('div');
  el.textContent = String(str);
  return el.innerHTML;
}

/**
 * Validate a Kenyan phone number (07XX or 01XX format).
 * Returns true if valid.
 */
function isValidKEPhone(phone) {
  return /^(07|01)\d{8}$/.test(String(phone).trim());
}

/**
 * Format a Kenyan phone to the 254XXXXXXXXX format for M-Pesa.
 */
function toMpesaPhone(phone) {
  return String(phone).trim().replace(/^\+/, '').replace(/^0/, '254');
}

/**
 * Check session validity and warn if token is about to expire.
 * Call on page load for long-lived admin pages.
 */
async function checkSessionHealth() {
  const session = await getSession();
  if (!session) return false;

  const expiresAt = session.expires_at; // Unix timestamp
  const nowSecs   = Math.floor(Date.now() / 1000);
  const minsLeft  = Math.floor((expiresAt - nowSecs) / 60);

  if (minsLeft < 5) {
    // Token will expire soon — attempt a refresh
    const { error } = await sb.auth.refreshSession();
    if (error) {
      showToast('Your session has expired. Please log in again.', 'warning');
      setTimeout(() => signOut(), 2000);
      return false;
    }
  }
  return true;
}

// ─── TOAST NOTIFICATIONS ─────────────────────────────────────

/**
 * Show a toast notification at the bottom of the screen.
 * @param {string}  message  — text to display
 * @param {string}  type     — 'success' | 'error' | 'warning' | 'info'
 * @param {number}  duration — milliseconds before auto-dismiss (default 3500)
 */
function showToast(message, type = 'info', duration = 3500) {
  // Remove any existing toast first
  const existing = document.getElementById('cc-toast');
  if (existing) existing.remove();

  const colors = {
    success: '#16A34A',
    error:   '#DC2626',
    warning: '#D97706',
    info:    '#2563EB'
  };

  const icons = {
    success: 'fa-circle-check',
    error:   'fa-circle-xmark',
    warning: 'fa-triangle-exclamation',
    info:    'fa-circle-info'
  };

  // Inject keyframe animation once
  if (!document.getElementById('cc-toast-style')) {
    const style = document.createElement('style');
    style.id = 'cc-toast-style';
    style.textContent = `
      @keyframes ccSlideUp {
        from { opacity: 0; transform: translateX(-50%) translateY(16px); }
        to   { opacity: 1; transform: translateX(-50%) translateY(0);    }
      }
      @keyframes ccFadeOut {
        from { opacity: 1; }
        to   { opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  }

  const toast = document.createElement('div');
  toast.id = 'cc-toast';
  toast.style.cssText = `
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: ${colors[type] || colors.info};
    color: #fff;
    padding: 11px 20px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    font-family: 'Inter', sans-serif;
    box-shadow: 0 6px 24px rgba(0,0,0,0.18);
    z-index: 99999;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 92vw;
    text-align: left;
    animation: ccSlideUp 0.28s ease forwards;
    cursor: pointer;
    user-select: none;
  `;
  toast.innerHTML = `
    <i class="fa-solid ${icons[type] || icons.info}" style="font-size:15px;flex-shrink:0;"></i>
    <span>${sanitise(message)}</span>
  `;
  toast.onclick = () => toast.remove();

  document.body.appendChild(toast);

  // Auto-dismiss
  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.animation = 'ccFadeOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }
  }, duration);
}

// ─── FORMAT HELPERS ──────────────────────────────────────────

/**
 * Format a number as Kenyan shillings.
 * formatKES(1500) → "KES 1,500"
 */
function formatKES(amount) {
  const n = Number(amount);
  if (isNaN(n)) return 'KES 0';
  return 'KES ' + n.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/**
 * Format a date string as "12 Jun 2025".
 */
function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-KE', {
      day: 'numeric', month: 'short', year: 'numeric'
    });
  } catch {
    return '—';
  }
}

/**
 * Format a date string as "12 Jun 2025, 14:30".
 */
function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleString('en-KE', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

/**
 * Returns a human-readable "time ago" string.
 * timeAgo('2025-01-01T10:00:00Z') → "3h ago"
 */
function timeAgo(dateStr) {
  if (!dateStr) return '—';
  try {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 10)    return 'Just now';
    if (diff < 60)    return `${diff}s ago`;
    if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return formatDate(dateStr);
  } catch {
    return '—';
  }
}

/**
 * Truncate a string to a max length and append ellipsis.
 */
function truncate(str, max = 80) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max).trim() + '…' : str;
}

// ─── BUTTON LOADING STATE ────────────────────────────────────

/**
 * Toggle a button between its normal and loading states.
 *
 * Usage:
 *   setLoading(btn, true, 'Saving...');
 *   // ... do async work ...
 *   setLoading(btn, false);
 */
function setLoading(btn, loading, loadingText = 'Loading...') {
  if (!btn) return;
  if (loading) {
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `
      <span style="display:inline-block;width:15px;height:15px;border:2px solid rgba(255,255,255,0.4);
        border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite;
        vertical-align:middle;margin-right:6px;"></span>
      ${sanitise(loadingText)}
    `;
    // Inject spin keyframe if not present
    if (!document.getElementById('cc-spin-style')) {
      const s = document.createElement('style');
      s.id = 'cc-spin-style';
      s.textContent = '@keyframes spin { to { transform: rotate(360deg); } }';
      document.head.appendChild(s);
    }
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalHtml || loadingText;
  }
}

// ─── NOTIFICATION HELPERS ────────────────────────────────────

/**
 * Insert a notification row for a single user.
 * Used by admin pages when triggering events.
 */
async function notifyUser(userId, message, type = 'system') {
  try {
    await sb.from('notifications').insert({
      user_id: userId,
      message,
      type,
      status: 'unread'
    });
  } catch (err) {
    console.warn('[CC] notifyUser error:', err);
  }
}

/**
 * Insert notifications for ALL active members at once.
 * Used when publishing announcements, opening elections, etc.
 */
async function notifyAllMembers(message, type = 'system') {
  try {
    const { data: members } = await sb
      .from('users')
      .select('id')
      .eq('status', 'active');

    if (!members || members.length === 0) return;

    await sb.from('notifications').insert(
      members.map(m => ({
        user_id: m.id,
        message,
        type,
        status: 'unread'
      }))
    );
  } catch (err) {
    console.warn('[CC] notifyAllMembers error:', err);
  }
}

// ─── SETTINGS HELPER ─────────────────────────────────────────

/**
 * Load the group settings row (singleton table).
 * Returns the settings object or null.
 */
async function getSettings() {
  try {
    const { data, error } = await sb.from('settings').select('*').single();
    if (error) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Upsert (update or insert) settings fields.
 * Handles both the case where a row already exists and when it doesn't.
 */
async function upsertSettings(patch) {
  try {
    const { data: existing } = await sb.from('settings').select('id').single();
    if (existing?.id) {
      const { error } = await sb.from('settings').update(patch).eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await sb.from('settings').insert(patch);
      if (error) throw error;
    }
  } catch (err) {
    console.error('[CC] upsertSettings error:', err);
    throw err;
  }
}

// ─── DOM HELPERS ─────────────────────────────────────────────

/**
 * Show an element by ID (sets display to the given value).
 */
function show(id, display = 'block') {
  const el = document.getElementById(id);
  if (el) el.style.display = display;
}

/**
 * Hide an element by ID.
 */
function hide(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

/**
 * Set text content of an element by ID safely (no XSS risk).
 */
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text ?? '—';
}

/**
 * Set innerHTML of an element by ID.
 * Only use this with already-sanitised or fully trusted HTML.
 */
function setHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

// ─── ERROR HANDLING ──────────────────────────────────────────

/**
 * Handle Supabase errors gracefully.
 * Returns a human-readable message string.
 */
function handleSbError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  const msg = error.message || error.details || fallback;
  // Map common Supabase / Postgres error codes to friendly messages
  const errorMap = {
    '23505': 'This record already exists (duplicate).',
    '23503': 'Related record not found.',
    '42501': 'You do not have permission to perform this action.',
    'PGRST116': 'Record not found.',
    'invalid_credentials': 'Invalid email or password.',
    'email_already_exists': 'This email address is already registered.',
    'user_not_found': 'No account found with this email.',
    'weak_password': 'Password is too weak. Use at least 8 characters.',
    'over_request_rate_limit': 'Too many requests. Please wait a moment.',
  };
  return errorMap[error.code] || errorMap[msg] || msg;
}

// ─── SIDEBAR POPULATION HELPER ───────────────────────────────

/**
 * Populate the sidebar user info block.
 * Call after loading currentUser on any protected page.
 */
function populateSidebar(user) {
  if (!user) return;
  const name     = user.full_name || 'Member';
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const role     = user.role || 'member';

  setText('sidebarName', name);
  setText('sidebarRole', role);

  const avatarEl = document.getElementById('sidebarAvatar');
  if (avatarEl) {
    if (user.avatar_url) {
      avatarEl.innerHTML = `<img src="${user.avatar_url}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" alt="${sanitise(name)}" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }
}

// ─── INIT GUARD (call at top of every protected page) ────────

/**
 * Standard page initialisation guard.
 * Checks auth, loads user, populates sidebar, returns user.
 * Optionally pass requiredRoles to restrict page access.
 *
 * Usage:
 *   const user = await initPage();           // any logged-in member
 *   const user = await initPage(['admin']);  // admin only
 */
async function initPage(requiredRoles = null) {
  // 1. Check session
  const session = await requireAuth();
  if (!session) return null;

  // 2. Load user profile
  const user = await getUser();
  if (!user) {
    showToast('Profile not found. Please contact your administrator.', 'error');
    setTimeout(signOut, 2000);
    return null;
  }

  // 3. Check account status
  if (user.status === 'suspended') {
    showToast('Your account has been suspended. Contact your administrator.', 'error');
    setTimeout(signOut, 2500);
    return null;
  }
  if (user.status === 'pending') {
    showToast('Your account is awaiting admin approval.', 'warning');
    setTimeout(signOut, 2500);
    return null;
  }

  // 4. Check role restriction (if any)
  if (requiredRoles && !requiredRoles.includes(user.role)) {
    showToast('You do not have permission to access this page.', 'error');
    setTimeout(() => { window.location.href = 'dashboard.html'; }, 1500);
    return null;
  }

  // 5. Populate sidebar
  populateSidebar(user);

  return user;
}