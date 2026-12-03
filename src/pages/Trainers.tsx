import { useCallback, useEffect, useState } from 'react'
import { Pencil, Search, UserRoundCog } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { Pagination } from '../components/Pagination'

type TrainerAssignment = { starts_on: string; ends_on: string | null; batches: { batch_code: string; courses: { title: string } | null } | null }
type Trainer = { id: string; user_id: string; full_name: string; phone: string; employment_status: string; profiles: { email: string } | null; trainer_assignments: TrainerAssignment[] }

export function Trainers() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<Trainer[]>([])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Trainer | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const admin = profile?.role === 'admin'

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('trainers')
      .select('id,user_id,full_name,phone,employment_status,profiles(email),trainer_assignments(starts_on,ends_on,batches(batch_code,courses(title)))')
      .order('full_name')
    if (loadError) setError(loadError.message)
    else { setRows((data || []) as unknown as Trainer[]); setError('') }
  }, [])

  useEffect(() => { void load() }, [load])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setBusy(true); setError(''); setNotice('')
    const { error: saveError } = await supabase.from('trainers').update({
      full_name: editing.full_name.trim(), phone: editing.phone.trim(),
      employment_status: editing.employment_status,
    }).eq('id', editing.id)
    if (saveError) setError(saveError.message)
    else { setEditing(null); setNotice('Trainer profile updated.'); await load() }
    setBusy(false)
  }

  const today = new Date().toISOString().slice(0, 10)
  const activeAssignments = (row: Trainer) => row.trainer_assignments.filter(a => a.starts_on <= today && (!a.ends_on || a.ends_on >= today) && a.batches)
  const visible = rows.filter(row => `${row.full_name} ${row.phone} ${row.profiles?.email || ''} ${activeAssignments(row).map(a => `${a.batches?.courses?.title || ''} ${a.batches?.batch_code || ''}`).join(' ')}`.toLowerCase().includes(query.toLowerCase()))
  const pageSize = 25
  const pageRows = visible.slice(page * pageSize, (page + 1) * pageSize)

  return <>
    <div className="page-heading"><div><div className="eyebrow">INSTITUTE DIRECTORY</div><h1>Trainers</h1><p>Trainer profiles and employment status within your authorized institute scope.</p></div><span className="heading-count"><UserRoundCog size={17}/>{rows.length} trainers</span></div>
    {error && <div role="alert" className="error-banner">{error}</div>}
    {notice && <div role="status" className="success-banner">{notice}</div>}
    <section className="panel directory-panel">
      <div className="directory-toolbar"><div className="section-title"><h2>Trainer records</h2><p>{admin ? 'Administrators can update contact and employment details.' : 'Read-only organization directory.'}</p></div><label className="search-box"><Search size={16}/><input aria-label="Search trainers" value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} placeholder="Search trainers"/></label></div>
      <div className="table-wrap"><table><thead><tr><th>Trainer</th><th>Email</th><th>Mobile</th><th>Courses / batches taught</th><th>Employment</th>{admin && <th>Actions</th>}</tr></thead><tbody>
        {pageRows.map(row => {const assignments=activeAssignments(row);return <tr key={row.id}><td><strong>{row.full_name}</strong></td><td>{row.profiles?.email || '—'}</td><td>{row.phone || '—'}</td><td>{assignments.length?<div className="teaching-list">{assignments.map((a,i)=><span key={`${a.batches?.batch_code}-${i}`}>{a.batches?.courses?.title||'Course'} · {a.batches?.batch_code}</span>)}</div>:'No active assignments'}</td><td><span className={`pill ${row.employment_status}`}>{row.employment_status}</span></td>{admin && <td><button className="outline-button" onClick={() => setEditing(row)}><Pencil size={14}/>Edit</button></td>}</tr>})}
        {!visible.length && <tr><td colSpan={admin ? 6 : 5} className="empty-cell">No trainer records are visible in your access scope.</td></tr>}
      </tbody></table></div><Pagination count={visible.length} page={page} pageSize={pageSize} label="Trainer records" onPageChange={setPage}/>
    </section>
    {editing && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null) }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="trainer-edit-title"><div className="modal-heading"><div><span className="eyebrow">TRAINER PROFILE</span><h2 id="trainer-edit-title">Edit trainer</h2></div><button className="icon-button" onClick={() => setEditing(null)} aria-label="Close">×</button></div><form className="modal-form" onSubmit={event => void save(event)}><label>Full name<input required value={editing.full_name} onChange={event => setEditing({...editing, full_name: event.target.value})}/></label><label>Mobile number<input value={editing.phone} onChange={event => setEditing({...editing, phone: event.target.value})}/></label><label>Employment status<select value={editing.employment_status} onChange={event => setEditing({...editing, employment_status: event.target.value})}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>{error && <p role="alert" className="form-message">{error}</p>}<div className="modal-actions"><button type="button" className="outline-button" onClick={() => setEditing(null)}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div></form></section></div>}
  </>
}
