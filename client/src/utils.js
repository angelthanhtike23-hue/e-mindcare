export const formatDate = (value, options) => {
  if (!value) return '—';
  const text = String(value);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00`) : new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  return parsed.toLocaleDateString(undefined, options || { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

export const formatTime = (value) => {
  if (!value) return '—';
  const [hours, minutes = '00'] = String(value).split(':');
  const hour = Number(hours);
  if (Number.isNaN(hour)) return String(value);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const display = hour % 12 || 12;
  return `${display}:${minutes.slice(0, 2)} ${suffix}`;
};

export const formatClock = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

export const todayISO = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export const timeAgo = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value, { month: 'short', day: 'numeric' });
};

export const parseAvailability = (value) => {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const availabilitySlots = (professional, dateString) => {
  if (!dateString) return [];
  const day = new Date(`${dateString}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
  const entry = parseAvailability(professional?.availability).find(
    (item) => String(item?.day || '').toLowerCase() === day.toLowerCase()
  );
  return Array.isArray(entry?.slots) ? entry.slots : [];
};

export const splitParagraphs = (text) =>
  String(text || '')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

export const roleLabel = (role) => {
  if (role === 'professional') return 'Professional';
  if (role === 'admin') return 'Administrator';
  return 'Patient';
};

export const getDayName = (dateString) => {
  if (!dateString) return '';
  return new Date(`${dateString}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
};
