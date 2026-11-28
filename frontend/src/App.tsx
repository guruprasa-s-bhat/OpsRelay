import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, BookOpen, CheckCircle2, ClipboardList, LayoutDashboard, LogOut, Monitor, Plus, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';

type User = { id: string; name: string; email: string; role: string };
type Handover = { id: string; title: string; shift_name: string; summary: string; pending_items: string; next_actions: string; status: string; created_by_name?: string; created_at: string };
type Incident = { id: string; title: string; description: string; severity: string; status: string; service_name: string; assignee_name?: string; created_at: string };
type SystemItem = { id: string; name: string; system_type: string; environment: string; status: string; description: string };
const API = '/api';
function App() {
  const [token, setToken] = useState(localStorage.getItem('opsrelay_token') || '');
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState('Dashboard');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState({ openIncidents: 0, pendingHandovers: 0, systemsNeedingAttention: 0, recentIncidents: [] as Incident[] });
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [runbooks, setRunbooks] = useState<any[]>([]);
  const [modal, setModal] = useState('');
  const [loginEmail, setLoginEmail] = useState('admin@opsrelay.local');
  const [loginPassword, setLoginPassword] = useState('Admin123!');

  async function api(path: string, options: RequestInit = {}) {
    const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Request failed');
    return data;
  }
  async function loadAll() {
    if (!token) return;
    setBusy(true); setError('');
    try {
      const [me, dash, hs, ins, sys, books] = await Promise.all([
        api('/auth/me'), api('/dashboard'), api('/handovers'), api('/incidents'), api('/systems'), api('/runbooks')
      ]);
      setUser(me.user); setDashboard(dash); setHandovers(hs); setIncidents(ins); setSystems(sys); setRunbooks(books);
    } catch (e: any) {
      setError(e.message);
      if (e.message.toLowerCase().includes('sign in') || e.message.toLowerCase().includes('session')) logout();
    } finally { setBusy(false); }
  }
  useEffect(() => { if (token) loadAll(); }, [token]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: loginEmail, password: loginPassword }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Login failed');
      localStorage.setItem('opsrelay_token', data.token); setToken(data.token); setUser(data.user);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  function logout() { localStorage.removeItem('opsrelay_token'); setToken(''); setUser(null); }
  async function submitForm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget); const values = Object.fromEntries(form.entries());
    try {
      if (modal === 'handover') await api('/handovers', { method: 'POST', body: JSON.stringify(values) });
      if (modal === 'incident') await api('/incidents', { method: 'POST', body: JSON.stringify(values) });
      if (modal === 'runbook') await api('/runbooks', { method: 'POST', body: JSON.stringify(values) });
      setModal(''); await loadAll();
    } catch (e: any) { setError(e.message); }
  }
  async function acknowledge(id: string) { try { await api(`/handovers/${id}/acknowledge`, { method: 'POST' }); await loadAll(); } catch (e: any) { setError(e.message); } }
  async function updateIncident(id: string, status: string) { try { await api(`/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await loadAll(); } catch (e: any) { setError(e.message); } }
  async function updateSystem(id: string, status: string) { try { await api(`/systems/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note: 'Updated from OpsRelay system status page.' }) }); await loadAll(); } catch (e: any) { setError(e.message); } }

  if (!token) return <main className="login-shell"><div className="login-card"><div className="brand-mark"><Activity size={25}/></div><p className="eyebrow">IT OPERATIONS CONTINUITY</p><h1>Welcome to OpsRelay</h1><p className="muted">Keep every shift connected. Keep every operation moving.</p><form onSubmit={login} className="stack"><label>Email address<input type="email" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} required /></label><label>Password<input type="password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} required /></label>{error && <p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form><div className="demo-note"><ShieldCheck size={16}/> Demo admin account is prefilled. Change demo passwords before deployment.</div></div></main>;

  const nav = [
    { name: 'Dashboard', icon: LayoutDashboard }, { name: 'Handovers', icon: ClipboardList },
    { name: 'Incidents', icon: AlertTriangle }, { name: 'Systems', icon: Monitor }, { name: 'Runbooks', icon: BookOpen }
  ];
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Activity size={22}/></div><div><b>OpsRelay</b><small>OPERATIONS CONTINUITY</small></div></div><div className="workspace-label">WORKSPACE</div><nav>{nav.map(n=><button key={n.name} className={page===n.name?'nav-item active':'nav-item'} onClick={()=>setPage(n.name)}><n.icon size={18}/>{n.name}</button>)}</nav><div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{user?.name?.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div><b>{user?.name}</b><small>{user?.role}</small></div></div><button className="nav-item" onClick={logout}><LogOut size={17}/>Sign out</button></div></aside>
    <main className="main"><header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="slash">/</span><b>{page}</b></div><div className="top-actions"><span className="live-dot"/> Operational workspace <button className="icon-button" onClick={loadAll} title="Refresh"><RefreshCw size={17}/></button></div></header>
      <div className="content"><div className="page-heading"><div><p className="eyebrow">OPERATIONS OVERVIEW</p><h1>{page}</h1><p className="muted">{page==='Dashboard'?'A clear view of what is happening across your operations.':`Manage ${page.toLowerCase()} and keep operational knowledge in one place.`}</p></div><div className="heading-actions">{page==='Handovers'&&<button className="primary" onClick={()=>setModal('handover')}><Plus size={17}/> New handover</button>}{page==='Incidents'&&<button className="primary" onClick={()=>setModal('incident')}><Plus size={17}/> Report incident</button>}{page==='Runbooks'&&['ADMIN','MANAGER'].includes(user?.role||'')&&<button className="primary" onClick={()=>setModal('runbook')}><Plus size={17}/> New runbook</button>}</div></div>
      {error && <div className="alert"><AlertTriangle size={17}/>{error}<button onClick={()=>setError('')}><X size={15}/></button></div>}
      {busy&&<div className="muted">Refreshing workspace…</div>}
      {page==='Dashboard'&&<><div className="stat-grid"><Stat icon={<AlertTriangle/>} label="Open incidents" value={dashboard.openIncidents} tone="orange"/><Stat icon={<ClipboardList/>} label="Pending handovers" value={dashboard.pendingHandovers} tone="blue"/><Stat icon={<Monitor/>} label="Systems needing attention" value={dashboard.systemsNeedingAttention} tone="purple"/><Stat icon={<Users/>} label="Your access level" value={user?.role||'—'} tone="green" compact/></div><div className="panel"><div className="panel-head"><div><h2>Recent incidents</h2><p>Latest operational events requiring attention</p></div><button className="text-button" onClick={()=>setPage('Incidents')}>View all</button></div><IncidentTable rows={dashboard.recentIncidents} onUpdate={updateIncident}/></div><div className="two-col"><div className="panel"><div className="panel-head"><div><h2>Handover queue</h2><p>Waiting for incoming shift acknowledgement</p></div><button className="text-button" onClick={()=>setPage('Handovers')}>View all</button></div>{handovers.filter(h=>h.status==='PENDING').slice(0,3).map(h=><div className="mini-row" key={h.id}><div className="mini-icon"><ClipboardList size={17}/></div><div className="grow"><b>{h.title}</b><small>{h.shift_name} · {h.created_by_name||'Operations team'}</small></div><span className="pill warning">Pending</span></div>)}{!handovers.some(h=>h.status==='PENDING')&&<Empty text="No pending handovers"/>}</div><div className="panel"><div className="panel-head"><div><h2>System health</h2><p>Current registered service status</p></div><button className="text-button" onClick={()=>setPage('Systems')}>View all</button></div>{systems.slice(0,4).map(s=><div className="mini-row" key={s.id}><div className="status-dot" data-status={s.status}/><div className="grow"><b>{s.name}</b><small>{s.environment}</small></div><span className={`pill ${s.status==='OPERATIONAL'?'success':'warning'}`}>{s.status}</span></div>)}</div></div></>}
      {page==='Handovers'&&<div className="panel"><div className="panel-head"><div><h2>Shift handovers</h2><p>Operational context passed between shifts</p></div><span className="count">{handovers.length} records</span></div>{handovers.length===0?<Empty text="No handovers created yet"/>:<div className="cards">{handovers.map(h=><article className="record-card" key={h.id}><div className="record-top"><span className="pill neutral">{h.shift_name}</span><span className={`pill ${h.status==='ACKNOWLEDGED'?'success':'warning'}`}>{h.status}</span></div><h3>{h.title}</h3><p>{h.summary}</p><div className="record-details"><div><small>PENDING ITEMS</small><p>{h.pending_items||'None recorded'}</p></div><div><small>NEXT ACTIONS</small><p>{h.next_actions||'None recorded'}</p></div></div><div className="record-foot"><span>Created by {h.created_by_name||'Operations team'}</span>{h.status==='PENDING'&&<button className="secondary small" onClick={()=>acknowledge(h.id)}><CheckCircle2 size={15}/> Acknowledge</button>}</div></article>)}</div>}</div>}
      {page==='Incidents'&&<div className="panel"><div className="panel-head"><div><h2>Incident register</h2><p>Track operational disruptions and investigations</p></div><span className="count">{incidents.length} records</span></div><IncidentTable rows={incidents} onUpdate={updateIncident}/></div>}
      {page==='Systems'&&<div className="panel"><div className="panel-head"><div><h2>Registered systems</h2><p>Manually maintained operational status</p></div><span className="count">{systems.length} systems</span></div><div className="table-wrap"><table><thead><tr><th>SYSTEM</th><th>TYPE</th><th>ENVIRONMENT</th><th>STATUS</th><th>UPDATE STATUS</th></tr></thead><tbody>{systems.map(s=><tr key={s.id}><td><b>{s.name}</b><small className="cell-sub">{s.description}</small></td><td>{s.system_type}</td><td>{s.environment}</td><td><span className={`pill ${s.status==='OPERATIONAL'?'success':'warning'}`}>{s.status}</span></td><td>{['ADMIN','MANAGER'].includes(user?.role||'')?<select value={s.status} onChange={e=>updateSystem(s.id,e.target.value)}>{['OPERATIONAL','DEGRADED','OUTAGE','MAINTENANCE'].map(v=><option key={v}>{v}</option>)}</select>:'—'}</td></tr>)}</tbody></table></div></div>}
      {page==='Runbooks'&&<div className="runbook-grid">{runbooks.map(r=><article className="panel runbook" key={r.id}><div className="runbook-icon"><BookOpen/></div><span className="pill neutral">{r.category}</span><h3>{r.title}</h3><p>{r.content}</p><small>Owner: {r.owner_name||user?.name}</small></article>)}{!runbooks.length&&<div className="panel"><Empty text="No runbooks available"/></div>}</div>}
      <footer>OpsRelay <span>·</span> IT Operations Handover & Continuity Platform</footer>
      </div>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal('')}}><form className="modal" onSubmit={submitForm}><div className="modal-head"><div><p className="eyebrow">NEW RECORD</p><h2>{modal==='handover'?'Create handover':modal==='incident'?'Report an incident':'Create runbook'}</h2></div><button type="button" className="icon-button" onClick={()=>setModal('')}><X/></button></div>
      <label>Title<input name="title" required maxLength={180}/></label>
      {modal==='handover'&&<><label>Shift<select name="shift_name"><option>Day Shift</option><option>Evening Shift</option><option>Night Shift</option></select></label><label>Handover summary<textarea name="summary" required rows={3}/></label><label>Pending items<textarea name="pending_items" rows={2}/></label><label>Next actions<textarea name="next_actions" rows={2}/></label></>}
      {modal==='incident'&&<><label>Service / system<input name="service_name" placeholder="e.g. Payments API"/></label><label>Severity<select name="severity"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label><label>Description<textarea name="description" required rows={4}/></label></>}
      {modal==='runbook'&&<><label>Category<input name="category" defaultValue="General"/></label><label>Procedure / instructions<textarea name="content" required rows={7}/></label></>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save record</button></div>
    </form></div>}
  </div>;
}
function Stat({icon,label,value,tone,compact=false}:{icon:React.ReactNode,label:string,value:any,tone:string,compact?:boolean}){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><p>{label}</p><strong className={compact?'role-value':''}>{value}</strong></div>}
function Empty({text}:{text:string}){return <div className="empty"><div className="empty-icon"><ClipboardList/></div><b>{text}</b></div>}
function IncidentTable({rows,onUpdate}:{rows:Incident[],onUpdate:(id:string,status:string)=>void}){return <div className="table-wrap"><table><thead><tr><th>INCIDENT</th><th>SERVICE</th><th>SEVERITY</th><th>STATUS</th><th>ASSIGNEE</th><th>UPDATE</th></tr></thead><tbody>{rows.map(i=><tr key={i.id}><td><b>{i.title}</b><small className="cell-sub">{new Date(i.created_at).toLocaleString()}</small></td><td>{i.service_name}</td><td><span className={`pill ${i.severity==='CRITICAL'||i.severity==='HIGH'?'danger':'neutral'}`}>{i.severity}</span></td><td><span className={`pill ${i.status==='RESOLVED'?'success':'warning'}`}>{i.status}</span></td><td>{i.assignee_name||'Unassigned'}</td><td><select value={i.status} onChange={e=>onUpdate(i.id,e.target.value)}>{['OPEN','INVESTIGATING','RESOLVED'].map(v=><option key={v}>{v}</option>)}</select></td></tr>)}</tbody></table>{!rows.length&&<Empty text="No incidents recorded"/>}</div>}
export default App;
