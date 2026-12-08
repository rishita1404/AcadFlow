/**
 * Return YYYY-MM-DD in the user's local timezone (avoids UTC off-by-one from toISOString()).
 */
export function getLocalDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format an attendance percentage for display across AcadFlow.
 *
 * Rules:
 * - 1 decimal place (e.g. 78.5%)
 * - "No data" when value is null, undefined, or NaN
 * - Never defaults to 100% or any hardcoded number
 */
export function formatPct(value, includeSymbol = true) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'No data';
  }
  const num = Number(value);
  const formatted = num.toFixed(1);
  return includeSymbol ? `${formatted}%` : formatted;
}

/**
 * Invalidate all attendance-related queries across student, faculty, mentor, coordinator, and notifications.
 */
export function invalidateAttendanceQueries(queryClient) {
  if (!queryClient) return;
  const keys = [
    ['student-dashboard'],
    ['course-detail'],
    ['course-attendance-history'],
    ['course-attendance-buffer'],
    ['attendance-buffer'],
    ['course-student-risk'],
    ['faculty-course'],
    ['faculty-course-roster'],
    ['faculty-courses'],
    ['faculty-at-risk'],
    ['mentor-mentees'],
    ['mentee-detail'],
    ['mentee-courses'],
    ['coordinator-summary-overview'],
    ['coordinator-students-list'],
    ['coordinator-student-profile'],
    ['coordinator-courses'],
    ['notifications-unread-count'],
    ['notifications'],
    ['my-notifications'],
  ];
  keys.forEach(key => {
    queryClient.invalidateQueries({ queryKey: key });
  });
}

function parseUtcDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  if (!str) return null;
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(str);
  const normalized = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) && !hasTz
    ? `${str.replace(' ', 'T')}Z`
    : str;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Format a submission timestamp in Asia/Kolkata, e.g. "24 Nov 2026, 5:46 PM IST".
 * Returns "Time not recorded" when missing or invalid.
 */
export function formatSubmittedAt(value) {
  const date = parseUtcDate(value);
  if (!date) return 'Time not recorded';

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date);

  const get = (type) => parts.find(p => p.type === type)?.value || '';
  const day = get('day');
  const month = get('month');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  const dayPeriod = get('dayPeriod').toUpperCase();

  return `${day} ${month} ${year}, ${hour}:${minute} ${dayPeriod} IST`;
}

/**
 * Compute a short relative time hint from a real timestamp (e.g. "5 min ago").
 * Returns null if missing or invalid.
 */
export function formatRelativeTime(value, nowMs = Date.now()) {
  const date = parseUtcDate(value);
  if (!date) return null;
  const diffSec = Math.max(0, Math.floor((nowMs - date.getTime()) / 1000));
  if (diffSec < 60) return 'less than a min ago';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
}


