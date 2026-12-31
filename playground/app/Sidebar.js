import { useEffect, useRef, useState } from 'react';
import { askConfirm } from './Problem';
import {
  Monitor, Check, ChevronRight, Ellipsis, FileCode2, FileText, FileUp, Folder, FolderPlus,
  Palette, PanelLeft, Plus, Morph, FolderOpen, Search, SquarePen, Trash2, X, Pin, PinOff, History, BookOpen,
} from './Icons';
import { soundEnabled, setSoundEnabled } from './Sound';

const colors = { Blue: '#4775da', Plum: '#9966bd', Rose: '#cd5177', Amber: '#c48316', Green: '#36865e', Teal: '#24868c' };
const themes = ['System', 'Paper', 'Sage', 'Mist', 'Night'];
export const label = (d) => d.title.trim() || d.content.content?.[0]?.content?.[0]?.text?.trim().slice(0, 50) || 'Untitled';

function SoundSwitch() {
  const [on, setOn] = useState(soundEnabled());
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Interface sounds"
      onClick={() => { const next = !on; setOn(next); setSoundEnabled(next); }}>
      <span>Interface sounds</span><span>{on ? 'On' : 'Off'}</span>
    </button>
  );
}

function Icon({ name, children, ...props }) {
  return <button type="button" className="icon" aria-label={name} data-tip={name} {...props}>{children}</button>;
}

function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const trigger = document.activeElement;
    el.showModal();
    el.querySelector('input')?.select();
    return () => {
      if (el.open) el.close();
      // Unmounting an open dialog can drop focus to <body>; hand it back.
      if (trigger?.isConnected && document.activeElement === document.body) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog className="organize" aria-label={title} ref={ref} onCancel={close}
      onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div>
        <header><h2>{title}</h2><Icon name="Close" onClick={close}><X /></Icon></header>
        {children}
      </div>
    </dialog>
  );
}

export default function Sidebar({ files: disk, openDisk, docs, visible, toggle, select, create, newChild, importFile, remove, removeMany, theme, setTheme }) {
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [picked, setPicked] = useState([]);
  const [menu, setMenu] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [pins, setPins] = useState(() => { try { return JSON.parse(localStorage.getItem('slop.pins')) || []; } catch { return []; } });
  const togglePin = (id) => setPins((p) => {
    const next = p.includes(id) ? p.filter((x) => x !== id) : [id, ...p];
    try { localStorage.setItem('slop.pins', JSON.stringify(next)); } catch {}
    return next;
  });
  const anchor = useRef(null);
  const order = [];
  const togglePick = (id) => { anchor.current = id; setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]); };
  function range(id) {
    const a = order.indexOf(anchor.current), b = order.indexOf(id);
    if (a < 0 || b < 0) return togglePick(id);
    const [from, to] = a < b ? [a, b] : [b, a];
    setPicked((p) => [...new Set([...p, ...order.slice(from, to + 1)])]);
  }
  useEffect(() => {
    if (!menu) return;
    const off = () => setMenu(null);
    const esc = (e) => { if (e.key === 'Escape') off(); };
    window.addEventListener('pointerdown', off); window.addEventListener('keydown', esc); window.addEventListener('blur', off);
    return () => { window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', esc); window.removeEventListener('blur', off); };
  }, [menu]);
  async function trash(ids) {
    if (!ids.length) return;
    if (await removeMany(ids) !== false) setPicked([]);
  }
  const [folded, setFolded] = useState(() => {
    try { return JSON.parse(localStorage.getItem('slop.folded')) || {}; } catch { return {}; }
  });
  function fold(id, value) {
    const next = { ...folded, [id]: value };
    setFolded(next);
    try { localStorage.setItem('slop.folded', JSON.stringify(next)); } catch {}
  }
  const [collapsed, setCollapsed] = useState([]);
  const [error, setError] = useState('');
  const [library, setLibrary] = useState({ groups: [], files: {} });
  const { groups, files } = library;
  const current = docs[0];

  useEffect(() => {
    function load() {
      try {
        const data = JSON.parse(localStorage.getItem('slop.library'));
        if (Array.isArray(data?.groups) && data.files) setLibrary(data);
      } catch {
        setError('Couldn’t load groups. Reload Proofline and try again.');
      }
    }
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  function store(next) {
    try {
      localStorage.setItem('slop.library', JSON.stringify(next));
      setLibrary(next);
      setModal(null);
      setError('');
    } catch {
      setError('Couldn’t save groups. Check local storage.');
    }
  }

  function move(id, group) {
    setCollapsed(collapsed.filter((g) => g !== group));
    store({ groups, files: { ...files, [id]: group } });
  }

  function saveGroup(e) {
    e.preventDefault();
    const group = { id: modal.id || crypto.randomUUID(), name: modal.name.trim(), color: modal.color };
    if (!group.name) return;
    const updated = modal.id ? groups.map((g) => g.id === group.id ? group : g) : [...groups, group];
    store({ groups: updated, files: modal.file ? { ...files, [modal.file]: group.id } : files });
  }

  async function removeGroup() {
    if (!await askConfirm({ title: 'Remove this group?', message: 'Its drafts will stay in your library.', danger: true, confirmLabel: 'Remove' })) return;
    store({
      groups: groups.filter((g) => g.id !== modal.id),
      files: Object.fromEntries(Object.entries(files).filter(([, id]) => id !== modal.id)),
    });
  }

  const newGroup = (file) => setModal({ type: 'group', file, name: '', color: 'Blue' });
  const close = () => setModal(null);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const children = new Map();
  for (const d of docs) {
    if (!byId.has(d.parentId) || d.parentId === d.id) continue;
    if (!children.has(d.parentId)) children.set(d.parentId, []);
    children.get(d.parentId).push(d);
  }
  const filtered = docs.filter((d) => query.trim()
    ? label(d).toLowerCase().includes(query.trim().toLowerCase()) : !byId.has(d.parentId));
  const pinned = pins.map((id) => filtered.find((d) => d.id === id)).filter(Boolean);
  function row(d) {
    const nested = children.get(d.id) || [];
    order.push(d.id);
    const expanded = !query && !d.tex && !(folded[d.id] ?? !nested.length);
    return (
      <div className="tree-node" key={d.id}>
        <div className="file-row page-row" onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, doc: d }); }} data-id={d.id} data-current={current.id === d.id} data-picked={picked.includes(d.id)}>
          <button type="button" className="fold" data-tip={expanded ? 'Collapse' : 'Expand'}
            aria-label={'Subpages of ' + label(d)} aria-expanded={expanded} onClick={() => fold(d.id, expanded)}>
            {d.tex ? <FileCode2 /> : <FileText />}<ChevronRight className="chevron" />
          </button>
          <button className="page-title" onClick={(e) => {
            if (e.shiftKey && anchor.current) range(d.id);
            else if (e.ctrlKey || e.metaKey || picked.length) togglePick(d.id); else { anchor.current = d.id; select(d); }
          }}
            aria-current={current.id === d.id ? 'page' : undefined} data-tip={label(d)}>
            <span>{label(d)}</span>
          </button>
          <Icon name={'Delete ' + label(d)} onClick={() => trash([d.id])}><Trash2 /></Icon>
          <Icon name={'Options for ' + label(d)} onClick={() => setModal({ type: 'move', doc: d })}><Ellipsis /></Icon>
          {!d.tex && <Icon name={'Add subpage to ' + label(d)} onClick={() => {
            fold(d.id, false); newChild(d);
          }}><Plus /></Icon>}
        </div>
        {expanded && (
          <div className="subtree">
            {nested.length ? nested.sort((a,b) => a.created - b.created).map(row) :
              <button className="empty-tree" onClick={() => newChild(d)}>No pages inside</button>}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {visible && <button className="shade" aria-label="Dismiss sidebar" onClick={toggle} tabIndex={-1} />}
      <aside className="library" aria-label="Drafts" data-open={visible} inert={!visible} onKeyDown={(e) => {
        if (modal || e.target.closest('input, textarea')) return;
        if (e.key === 'Escape') { if (picked.length) setPicked([]); else toggle(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setPicked([...order]); }
        const id = e.target.closest('[data-id]')?.dataset.id;
        if (e.key === 'Delete' && (picked.length || id)) { e.preventDefault(); trash(picked.length ? picked : [id]); }
      }}>
        <header>
          <h1><span>Proof</span>line</h1>
          <Icon name="Close sidebar" onClick={toggle}><PanelLeft /></Icon>
        </header>
        <nav>
          <div className="new-draft" data-open={newOpen}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setNewOpen(false); }}
            onKeyDown={(e) => { if (e.key === 'Escape' && newOpen) { e.stopPropagation(); setNewOpen(false); } }}>
            <button aria-expanded={newOpen} aria-haspopup="menu" onClick={() => setNewOpen((o) => !o)}><SquarePen />New draft<span className="glyph chev"><Morph state={newOpen ? 'chevUp' : 'chevDown'} /></span></button>
            {newOpen && (
              <div className="new-choices" role="menu">
                <button role="menuitem" autoFocus onClick={() => { setNewOpen(false); setQuery(''); create(false); }}><SquarePen />Text<small>Write freely</small></button>
                <button role="menuitem" onClick={() => { setNewOpen(false); setQuery(''); create(true); }}><FileCode2 />LaTeX<small>Papers &amp; math</small></button>
              </div>
            )}
          </div>
          {disk.available && <button onClick={openDisk} data-tip="Open and save in place (Ctrl+O)"><FolderOpen />Open file</button>}
          <button onClick={() => { setQuery(''); importFile(); }} data-tip="Import .txt, .md or .tex"><FileUp />Import file</button>
          <label className="search"><Search /><input type="search" aria-label="Search drafts"
            placeholder="Search drafts" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        </nav>
        <div className="files">
          {!!picked.length && (
            <div className="bulk" role="status">
              <span>{picked.length} selected</span>
              {picked.length < docs.length && <button type="button" onClick={() => setPicked([...order])}>All</button>}
              <button type="button" className="danger" onClick={() => trash(picked)}><Trash2 />Delete</button>
              <button type="button" onClick={() => setPicked([])}>Clear</button>
            </div>
          )}
          {!!pinned.length && (
            <>
              <div className="group-head"><h2><Pin className="pin-ico" />Pinned</h2></div>
              {pinned.map(row)}
            </>
          )}
          <div className="group-head">
            <h2>Groups</h2>
            <Icon name="New group" onClick={() => newGroup()}><FolderPlus /></Icon>
          </div>
          {!groups.length && <button className="add-group" onClick={() => newGroup()}><Folder />Create group</button>}
          {groups.map((g) => {
            const entries = filtered.filter((d) => files[d.id] === g.id && !pinned.some((p) => p.id === d.id));
            if (query && !entries.length) return null;
            const expanded = !!query || !collapsed.includes(g.id);
            return (
              <div key={g.id}>
                <div className="file-row">
                  <button aria-expanded={expanded} onClick={() => setCollapsed(expanded
                    ? [...collapsed, g.id] : collapsed.filter((id) => id !== g.id))}>
                    <Folder color={colors[g.color]} fill={colors[g.color]} fillOpacity=".22" />
                    <span>{g.name}</span><ChevronRight className="chevron" />
                  </button>
                  <Icon name={'Edit ' + g.name} onClick={() => setModal({ type: 'group', ...g })}><Ellipsis /></Icon>
                </div>
                {expanded && <div className="group-files">
                  {entries.map(row)}
                  {!entries.length && !byId.has(current.parentId) && <button className="add-group" onClick={() => move(current.id, g.id)}>Add current draft</button>}
                </div>}
              </div>
            );
          })}
          <div className="group-head"><h2>{groups.length ? 'Ungrouped' : 'Drafts'}</h2></div>
          {filtered.filter((d) => !groups.some((g) => g.id === files[d.id]) && !pinned.some((p) => p.id === d.id)).map(row)}
          {!filtered.length && !query && <div className="empty-note"><b>Nothing here yet</b>Start with New draft above.</div>}
          {!filtered.length && !!query && <div className="empty-note"><b>No matches</b>Nothing is called “{query.trim()}”.</div>}
        </div>
        {error && !modal && <p role="alert">{error}</p>}
        {disk.available && <button className="folder" onClick={disk.show} aria-label="Home folder"
          data-tip={disk.home || 'Choose home folder'}><Folder /><span>{disk.home?.split(/[\\/]/).pop() || 'Set home folder'}</span></button>}
        <button className="appearance"  onClick={() => setModal({ type: 'theme' })}>
          <Palette />Appearance<span>{theme}</span>
        </button>
        <button className="appearance about" onClick={() => setModal({ type: 'about' })}>
          <BookOpen />About<span>IEXDevs</span>
        </button>
      </aside>
      {menu && (
        <div className="ctx" role="menu" style={{ left: Math.min(menu.x, innerWidth - 190), top: Math.min(menu.y, innerHeight - 150) }}
          onPointerDown={(e) => e.stopPropagation()}>
          <button role="menuitem" onClick={() => { select(menu.doc); setMenu(null); }}><FileText />Open</button>
          <button role="menuitem" onClick={() => { togglePin(menu.doc.id); setMenu(null); }}>{pins.includes(menu.doc.id) ? <PinOff /> : <Pin />}{pins.includes(menu.doc.id) ? 'Unpin' : 'Pin to top'}</button>
          <button role="menuitem" onClick={() => { togglePick(menu.doc.id); setMenu(null); }}><Check />{picked.includes(menu.doc.id) ? 'Deselect' : 'Select'}</button>
          <button role="menuitem" onClick={() => { setModal({ type: 'move', doc: menu.doc }); setMenu(null); }}><Ellipsis />Options…</button>
          <button role="menuitem" className="danger" onClick={() => { const ids = picked.includes(menu.doc.id) ? picked : [menu.doc.id]; setMenu(null); trash(ids); }}>
            <Trash2 />{picked.includes(menu.doc.id) && picked.length > 1 ? `Delete ${picked.length} drafts` : 'Delete'}</button>
        </div>
      )}
      {modal?.type === 'group' && (
        <Dialog title={modal.id ? 'Edit group' : 'New group'} close={close}>
          <form onSubmit={saveGroup}>
            <input aria-label="Group name" placeholder="Group name" required maxLength={60}
              value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} />
            <div className="swatches">
              {Object.entries(colors).map(([name, color]) => (
                <Icon key={name} name={name} aria-pressed={modal.color === name}
                  style={{ '--swatch': color }} onClick={() => setModal({ ...modal, color: name })}>
                  {modal.color === name && <Check />}
                </Icon>
              ))}
            </div>
            <footer>
              {modal.id && <button type="button" className="danger" onClick={removeGroup}>Remove group</button>}
              <button type="submit" disabled={!modal.name.trim()}>{modal.id ? 'Save' : 'Create group'}</button>
            </footer>
          </form>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
      {modal?.type === 'move' && (
        <Dialog title={byId.has(modal.doc.parentId) ? 'Subpage' : 'Move to group'} close={close}>
          {!modal.doc.tex && <button onClick={() => { close(); fold(modal.doc.id, false); newChild(modal.doc); }}><Plus />Add subpage</button>}
          {byId.has(modal.doc.parentId) ? (
            <button onClick={() => select(byId.get(modal.doc.parentId))}><FileText />Open parent page</button>
          ) : <>
          {[{ id: '', name: 'Ungrouped' }, ...groups].map((g) => (
            <button key={g.id} onClick={() => move(modal.doc.id, g.id)}>
              <Folder color={colors[g.color]} /><span>{g.name}</span>{(files[modal.doc.id] || '') === g.id && <Check />}
            </button>
          ))}
          <button onClick={() => newGroup(modal.doc.id)}><FolderPlus />New group</button>
          </>}
          <button className="danger" onClick={() => { close(); trash([modal.doc.id]); }}><Trash2 />Delete draft</button>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
      {modal?.type === 'theme' && (
        <Dialog title="Appearance" close={close}>
          {themes.map((name) => (
            <button key={name} onClick={() => { setTheme(name); close(); }}>
              {name==='System' ? <Monitor/> : <i className="sample" data-theme={name} />}<span>{name}</span>{theme === name && <Check />}
            </button>
          ))}
          <SoundSwitch />
        </Dialog>
      )}
      {modal?.type === 'about' && (
        <Dialog title="About Proofline" close={close}>
          <div className="about-copy">
            <p><strong>Proofline</strong> is a local-first writing app by{' '}
              <a href="https://iexdevs.com" target="_blank" rel="noreferrer">IEXDevs</a>.</p>
            <p>It began with the Slop Sans code and font by{' '}
              <a href="https://github.com/context-dot-dev/slopsans" target="_blank" rel="noreferrer">Context.dev</a>.
              We kept what worked and improved the editor, autofill, proofreader, LaTeX tools and desktop app.
              Thank you to the original authors.</p>
            <p>Spelling, grammar and plain-language checks run on your device. The optional sentence rewriter
              downloads a small model once and then runs entirely in your browser. No account, and your text
              is never uploaded. Its <a href="/MODEL-CREDITS.txt" target="_blank" rel="noreferrer">model credits</a> are listed separately.</p>
            <p>Everything you write stays on your device.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
