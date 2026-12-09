/**
 * Format an ISO date string like "2026-09-01" as "1 Sep".
 */
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortDate(iso) {
  if (!iso) return '—';
  const raw = String(iso).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day) || day < 1) return raw;
  return `${day} ${SHORT_MONTHS[monthIdx]}`;
}

/**
 * Shared attendance advice formatter used across Student, Faculty, Risk, and Buffer views.
 * Expects semester-planned backend fields: held, attendance_pct, remaining, still_need, buffer, insufficient_data.
 * Only buffer < 0 is treated as unrecoverable.
 */
export function formatAttendanceAdvice(course, targetPct = 75) {
  if (!course || course.insufficient_data || !course.held) {
    return 'Not enough classes yet';
  }
  const remaining = course.remaining ?? 0;
  const buffer = course.buffer;
  const stillNeed = course.still_need ?? 0;
  const pct = course.attendance_pct;

  if (buffer != null && buffer < 0) {
    return `Can't reach ${targetPct}% this semester`;
  }
  if (remaining === 0) {
    return `Target met · 0 classes left`;
  }
  if (buffer === 0) {
    return remaining === 1 ? 'Attend the 1 class left' : `Attend all ${remaining} classes left`;
  }
  if (pct != null && pct < targetPct) {
    return `Attend ${stillNeed} of the ${remaining} classes left`;
  }
  if (buffer != null && buffer > 0) {
    return `Can miss ${buffer} of the ${remaining} classes left`;
  }
  return 'Not enough classes yet';
}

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

const ATTACHMENT_MARKER_RE = /\n*\[Attachment:\s*([^\]]+)\]\(([^)\s]+)\)\s*$/;

/**
 * Extract an optional trailing `[Attachment: name](url)` marker from an assignment description.
 */
export function parseAssignmentAttachment(raw) {
  const str = String(raw || '');
  const match = str.match(ATTACHMENT_MARKER_RE);
  if (!match) return { text: str, attachmentName: '', attachmentUrl: '' };
  return {
    text: str.slice(0, match.index).trimEnd(),
    attachmentName: match[1].trim(),
    attachmentUrl: match[2].trim(),
  };
}

/**
 * Append `[Attachment: name](url)` to an assignment description when an attachment URL is present.
 */
export function buildAssignmentDescription(text, attachmentName, attachmentUrl) {
  const cleanText = String(text || '').trim();
  if (!attachmentUrl) return cleanText;
  const label = String(attachmentName || 'Attachment.pdf').trim();
  const marker = `[Attachment: ${label}](${attachmentUrl})`;
  return cleanText ? `${cleanText}\n\n${marker}` : marker;
}


