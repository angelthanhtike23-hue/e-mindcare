import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import { useToast } from '../components/toast-context';
import { formatDate, splitParagraphs } from '../utils';

const baseCategories = ['All', 'Anxiety', 'Depression', 'Wellbeing', 'Support', 'Work & Stress', 'Crisis'];
const coverColors = ['#5b7cfa', '#7c5cff', '#12b886', '#f59f00', '#e64980', '#4c6ef5', '#fa5252'];

const emptyForm = {
  title: '',
  category: 'Wellbeing',
  summary: '',
  content: '',
  read_minutes: 5,
  cover_color: '#5b7cfa'
};

export default function Resources() {
  const { user } = useAuth();
  const toast = useToast();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [active, setActive] = useState(null);
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canManage = user.role === 'admin' || user.role === 'professional';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (category !== 'All') params.category = category;
      if (query.trim()) params.q = query.trim();
      const { data } = await api.get('/resources', { params });
      setResources(data);
    } finally {
      setLoading(false);
    }
  }, [category, query]);

  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set(baseCategories);
    resources.forEach((resource) => set.add(resource.category));
    return Array.from(set);
  }, [resources]);

  const openCreate = () => {
    setForm(emptyForm);
    setError('');
    setEditor({ mode: 'create' });
  };

  const openEdit = (resource) => {
    setActive(null);
    setForm({
      title: resource.title,
      category: resource.category,
      summary: resource.summary,
      content: resource.content,
      read_minutes: resource.read_minutes,
      cover_color: resource.cover_color || '#5b7cfa'
    });
    setError('');
    setEditor({ mode: 'edit', id: resource.id });
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editor.mode === 'create') {
        await api.post('/resources', form);
        toast('Resource published.', 'success');
      } else {
        await api.put(`/resources/${editor.id}`, form);
        toast('Resource updated.', 'success');
      }
      setEditor(null);
      await load();
    } catch (err) {
      setError(apiError(err, 'Unable to save this resource.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (resource) => {
    if (!window.confirm(`Delete "${resource.title}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/resources/${resource.id}`);
      toast('Resource deleted.', 'success');
      setActive(null);
      await load();
    } catch (err) {
      toast(apiError(err, 'Unable to delete this resource.'), 'error');
    }
  };

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <div className="page">
      <section className="page-head">
        <div>
          <span className="eyebrow">Library</span>
          <h1>Resource library</h1>
          <p>Evidence-informed reading on anxiety, low mood, sleep, burnout and everyday wellbeing.</p>
        </div>
        {canManage ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={17} /> New resource
          </button>
        ) : null}
      </section>

      <div className="library-toolbar">
        <div className="search-box">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search resources"
            aria-label="Search resources"
          />
        </div>
        <div className="category-chips">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={category === item ? 'chip active' : 'chip'}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card-grid">
          <div className="skeleton skeleton-tall" />
          <div className="skeleton skeleton-tall" />
          <div className="skeleton skeleton-tall" />
        </div>
      ) : resources.length === 0 ? (
        <EmptyState
          icon="book"
          title="No resources found"
          message={query ? 'Try a different search term or category.' : 'New resources will appear here.'}
          action={canManage ? <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>Create the first resource</button> : null}
        />
      ) : (
        <div className="card-grid">
          {resources.map((resource) => (
            <article key={resource.id} className="resource-card">
              <span className="resource-bar" style={{ background: resource.cover_color || '#5b7cfa' }} />
              <div className="resource-body">
                <span className="resource-category">{resource.category}</span>
                <h3>{resource.title}</h3>
                <p>{resource.summary}</p>
                <div className="resource-meta">
                  <span><Icon name="clock" size={15} /> {resource.read_minutes} min read</span>
                  <span>{resource.author_name ? `By ${resource.author_name}` : 'eMindCare team'}</span>
                </div>
                <div className="resource-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActive(resource)}>
                    Read article <Icon name="arrowRight" size={15} />
                  </button>
                  {canManage ? (
                    <button type="button" className="icon-btn" onClick={() => openEdit(resource)} title="Edit resource">
                      <Icon name="edit" size={17} />
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(active)}
        title={active?.title || ''}
        onClose={() => setActive(null)}
        wide
        footer={
          active ? (
            <>
              {canManage ? (
                <button type="button" className="btn btn-ghost" onClick={() => openEdit(active)}>
                  <Icon name="edit" size={16} /> Edit
                </button>
              ) : null}
              {user.role === 'admin' ? (
                <button type="button" className="btn btn-danger-ghost" onClick={() => remove(active)}>
                  <Icon name="trash" size={16} /> Delete
                </button>
              ) : null}
              <button type="button" className="btn btn-primary" onClick={() => setActive(null)}>Close</button>
            </>
          ) : null
        }
      >
        {active ? (
          <article className="article">
            <div className="article-banner" style={{ background: active.cover_color || '#5b7cfa' }}>
              <span>{active.category}</span>
              <h2>{active.title}</h2>
            </div>
            <div className="article-meta">
              <span>{formatDate(active.created_at)}</span>
              <span>·</span>
              <span>{active.read_minutes} min read</span>
              {active.author_name ? <><span>·</span><span>By {active.author_name}</span></> : null}
            </div>
            <div className="article-content">
              {splitParagraphs(active.content).map((paragraph) => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)}
            </div>
          </article>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editor)}
        title={editor?.mode === 'edit' ? 'Edit resource' : 'New resource'}
        onClose={() => (busy ? null : setEditor(null))}
        wide
      >
        <form onSubmit={save} className="form">
          {error ? <div className="alert alert-error">{error}</div> : null}
          <div className="form-grid">
            <label className="field">
              <span>Title</span>
              <input value={form.title} onChange={update('title')} required />
            </label>
            <label className="field">
              <span>Category</span>
              <input value={form.category} onChange={update('category')} list="resource-categories" required />
              <datalist id="resource-categories">
                {categories.filter((item) => item !== 'All').map((item) => <option key={item} value={item} />)}
              </datalist>
            </label>
          </div>
          <label className="field">
            <span>Summary</span>
            <input value={form.summary} onChange={update('summary')} maxLength={300} required />
          </label>
          <label className="field">
            <span>Content</span>
            <textarea rows={10} value={form.content} onChange={update('content')} required placeholder="Write the article. Separate paragraphs with a blank line." />
          </label>
          <div className="form-grid">
            <label className="field">
              <span>Read time (minutes)</span>
              <input type="number" min={1} max={60} value={form.read_minutes} onChange={update('read_minutes')} />
            </label>
            <div className="field">
              <span>Cover colour</span>
              <div className="color-row">
                {coverColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={form.cover_color === color ? 'color-dot active' : 'color-dot'}
                    style={{ background: color }}
                    onClick={() => setForm((current) => ({ ...current, cover_color: color }))}
                    aria-label={`Use colour ${color}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setEditor(null)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving...' : editor?.mode === 'edit' ? 'Save changes' : 'Publish resource'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
