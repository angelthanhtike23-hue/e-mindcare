const labels = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  completed: 'Completed',
  cancelled: 'Cancelled',
  active: 'Active',
  suspended: 'Suspended',
  verified: 'Verified',
  low: 'Low',
  moderate: 'Moderate',
  high: 'High'
};

export default function StatusBadge({ status }) {
  const value = String(status || '').toLowerCase();
  return <span className={`badge badge-${value}`}>{labels[value] || status}</span>;
}
