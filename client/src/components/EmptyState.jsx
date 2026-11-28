import Icon from './Icon';

export default function EmptyState({ icon = 'heart', title, message, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <h4>{title}</h4>
      {message ? <p>{message}</p> : null}
      {action || null}
    </div>
  );
}
