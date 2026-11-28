import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import { connectSocket } from '../socket';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import { useToast } from '../components/toast-context';
import { formatClock, formatDate, timeAgo } from '../utils';

export default function Messages() {
  const { user } = useAuth();
  const { userId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadedId, setLoadedId] = useState(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [fallbackUser, setFallbackUser] = useState(null);
  const endRef = useRef(null);

  const activeId = userId ? Number(userId) : null;

  const loadThreads = useCallback(async () => {
    try {
      const { data } = await api.get('/messages/threads');
      setThreads(data);
      return data;
    } finally {
      setLoadingThreads(false);
    }
  }, []);

  useEffect(() => {
    loadThreads().then((data) => {
      if (!userId && data?.length) {
        navigate(`/messages/${data[0].user_id}`, { replace: true });
      }
    });
  }, [loadThreads, navigate, userId]);

  useEffect(() => {
    if (!activeId) return undefined;
    let active = true;
    api
      .get(`/messages/with/${activeId}`)
      .then(({ data }) => {
        if (active) {
          setMessages(data);
          setThreads((current) => current.map((thread) => (thread.user_id === activeId ? { ...thread, unread: 0 } : thread)));
        }
      })
      .finally(() => {
        if (active) setLoadedId(activeId);
      });
    return () => {
      active = false;
    };
  }, [activeId]);

  const loadingMessages = activeId !== null && loadedId !== activeId;

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return undefined;
    const onMessage = (message) => {
      const relevant = message.sender_id === activeId || message.receiver_id === activeId;
      if (relevant) {
        setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
      }
      loadThreads();
    };
    socket.on('message:new', onMessage);
    return () => socket.off('message:new', onMessage);
  }, [activeId, loadThreads]);

  const activeThread = useMemo(
    () => threads.find((thread) => thread.user_id === activeId) || null,
    [threads, activeId]
  );

  useEffect(() => {
    if (!activeId || activeThread || user.role !== 'patient') return undefined;
    let active = true;
    api
      .get(`/professionals/${activeId}`)
      .then(({ data }) => {
        if (active) {
          setFallbackUser({ id: activeId, name: data.full_name, color: data.avatar_color, role: data.specialty });
        }
      })
      .catch(() => {
        if (active) {
          setFallbackUser({ id: activeId, name: 'New conversation', color: '#5b7cfa', role: '' });
        }
      });
    return () => {
      active = false;
    };
  }, [activeId, activeThread, user.role]);

  const fallback = fallbackUser && fallbackUser.id === activeId ? fallbackUser : null;
  const activeMeta = activeThread
    ? { name: activeThread.name, color: activeThread.avatar_color, role: activeThread.role }
    : fallback || { name: 'New conversation', color: '#5b7cfa', role: '' };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const send = async (event) => {
    event.preventDefault();
    if (!body.trim() || !activeId) return;
    setSending(true);
    try {
      const { data } = await api.post('/messages', { receiver_id: activeId, body: body.trim() });
      setMessages((current) => (current.some((item) => item.id === data.id) ? current : [...current, data]));
      setBody('');
      loadThreads();
    } catch (err) {
      toast(apiError(err, 'Unable to send your message.'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page messages-page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Secure messaging</span>
          <h1>Messages</h1>
          <p>Private conversations between you and your care team.</p>
        </div>
      </section>

      <div className={`messages-layout ${activeId ? 'has-active' : ''}`}>
        <aside className="thread-panel">
          <div className="thread-head">
            <h2>Conversations</h2>
            <span>{threads.length}</span>
          </div>

          {loadingThreads ? (
            <div className="stack">
              <div className="skeleton skeleton-row-item" />
              <div className="skeleton skeleton-row-item" />
              <div className="skeleton skeleton-row-item" />
            </div>
          ) : threads.length === 0 ? (
            <EmptyState icon="chat" title="No conversations" message="Start one from an appointment or a professional's profile." />
          ) : (
            <ul className="thread-list">
              {threads.map((thread) => (
                <li key={thread.user_id}>
                  <button
                    type="button"
                    className={thread.user_id === activeId ? 'thread-item active' : 'thread-item'}
                    onClick={() => navigate(`/messages/${thread.user_id}`)}
                  >
                    <Avatar name={thread.name} color={thread.avatar_color} size={42} />
                    <span className="thread-copy">
                      <span className="thread-top">
                        <strong>{thread.name}</strong>
                        <small>{timeAgo(thread.last_at)}</small>
                      </span>
                      <span className="thread-preview">{thread.last_message}</span>
                    </span>
                    {thread.unread > 0 ? <span className="unread-dot">{thread.unread}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="chat-panel">
          {!activeId ? (
            <EmptyState icon="chat" title="Select a conversation" message="Choose a conversation on the left to read your messages." />
          ) : (
            <>
              <header className="chat-head">
                <button type="button" className="icon-btn chat-back" onClick={() => navigate('/messages')} aria-label="Back to conversations">
                  <Icon name="arrowRight" size={18} />
                </button>
                <Avatar name={activeMeta.name} color={activeMeta.color} size={40} />
                <div className="chat-head-meta">
                  <strong>{activeMeta.name}</strong>
                  <span>{activeMeta.role}</span>
                </div>
                <span className="chat-secure"><Icon name="shield" size={15} /> Encrypted in transit</span>
              </header>

              <div className="chat-body">
                {loadingMessages ? (
                  <div className="stack">
                    <div className="skeleton skeleton-row-item" />
                    <div className="skeleton skeleton-row-item" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-empty">
                    <p>No messages yet. Say hello to start the conversation.</p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const mine = message.sender_id === user.id;
                    const previous = messages[index - 1];
                    const showDate =
                      !previous ||
                      new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
                    return (
                      <div key={message.id}>
                        {showDate ? <div className="chat-date">{formatDate(message.created_at, { weekday: 'long', month: 'short', day: 'numeric' })}</div> : null}
                        <div className={mine ? 'bubble-row mine' : 'bubble-row'}>
                          {!mine ? <Avatar name={message.sender_name || activeMeta.name} color={message.sender_color || activeMeta.color} size={30} /> : null}
                          <div className={mine ? 'bubble bubble-mine' : 'bubble'}>
                            <p>{message.body}</p>
                            <span>{formatClock(message.created_at)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              <form onSubmit={send} className="chat-form">
                <input
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="Write a message..."
                  aria-label="Message"
                />
                <button type="submit" className="btn btn-primary" disabled={sending || !body.trim()}>
                  <Icon name="send" size={17} />
                  <span>Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
