import { useState } from 'react'
import type { PageProps } from './App'
import { request, overdue, statusLabel } from './api/client'
import type { Action, Committee, Member, Meeting } from './api/client'
import { Editor, Empty, ErrorAlert, Heading } from './ui'
import type { Field } from './ui'
import { dateLabel, meetingTime } from './formatting'
import { meetingFields, text } from './forms'
import { useOperation } from './hooks'

export function ActionTable({ actions, today, onEdit }: { actions: Action[]; today: string; onEdit?: (action: Action) => void }) {
  return actions.length ? <div className="table-wrap"><table>
    <thead><tr><th>Actie / vergadering</th><th>Toegewezen aan</th><th>Uiterste datum</th><th>Status</th>{onEdit && <th><span className="sr-only">Bewerken</span></th>}</tr></thead>
    <tbody>{actions.map((action) => <tr key={action.id}>
      <td><div className="action-title">{action.title}</div><a className="muted" href={`#/meetings/${action.meetingId}`}>{action.committeeName} / {action.meetingTitle}</a>
        {action.description && <div className="muted">{action.description}</div>}</td>
      <td>{action.assigneeName}</td>
      <td>{dateLabel(action.dueDate)}{overdue(action, today) && <div><span className="badge overdue">Te laat</span></div>}</td>
      <td><span className={`badge ${action.status === 'Done' ? 'done' : ''}`}>{statusLabel(action.status)}</span></td>
      {onEdit && <td><button onClick={() => onEdit(action)} aria-label={`Bewerk actie: ${action.title}`}>Bewerken</button></td>}
    </tr>)}</tbody>
  </table></div> : <Empty title="Nog niks te zien">Acties die bij dit overzicht passen, verschijnen hier.</Empty>
}

export function Dashboard({ data, today }: PageProps) {
  const [committee, setCommittee] = useState('')
  const [assignee, setAssignee] = useState('')
  const [status, setStatus] = useState('outstanding')
  const outstanding = data.actions.filter((action) => action.status !== 'Done')
  const late = outstanding.filter((action) => overdue(action, today))
  const dueToday = outstanding.filter((action) => action.dueDate === today)
  const actions = data.actions.filter((action) =>
    (!committee || action.committeeId === Number(committee)) &&
    (!assignee || action.assigneeId === Number(assignee)) &&
    (status === 'all' || (status === 'outstanding' ? action.status !== 'Done' :
      status === 'overdue' ? overdue(action, today) : action.status === status)))
  return <>
    <Heading eyebrow="Effies doorpakken" title="Actie-overzicht" description="In één oogopslag zien wat er nog moet gebeuren, bij alle commissies.">
      <a href="#/committees" className="button-link">Commissies bekijken</a>
    </Heading>
    <div className="stats">
      <div className="stat"><small>OPEN ACTIES</small><strong>{outstanding.length}</strong><small>Openstaand of bezig</small></div>
      <div className="stat attention"><small>TE LAAT</small><strong>{late.length}</strong><small>Tijd voor een opvolgactie</small></div>
      <div className="stat"><small>UITERSTE DATUM VANDAAG</small><strong>{dueToday.length}</strong><small>{dateLabel(today)}</small></div>
    </div>
    <section className="card">
      <div className="card-header"><h2>Acties in beeld</h2><span className="badge">{actions.length} acties</span></div>
      <div className="filters">
        <label>Commissie<select value={committee} onChange={(e) => setCommittee(e.target.value)}><option value="">Alle commissies</option>
          {data.committees.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Verantwoordelijke<select value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">Alle leden</option>
          {data.members.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="outstanding">Openstaand</option><option value="overdue">Te laat</option>
          <option value="Open">Openstaand</option><option value="InProgress">Bezig</option><option value="Done">Afgerond</option><option value="all">Alle statussen</option>
        </select></label>
        <button onClick={() => { setCommittee(''); setAssignee(''); setStatus('outstanding') }}>Opnieuw instellen</button>
      </div>
      <ActionTable actions={actions} today={today} />
    </section>
    <div className="notice">Acties maak en bewerk je bij de vergadering zelf. Open hierboven een vergadering of kijk effe bij je commissies.</div>
  </>
}

const committeeFields = (committee?: Committee): Field[] => [
  { name: 'name', label: 'Naam van de commissie', required: true, value: committee?.name, wide: true },
  { name: 'description', label: 'Onderwerp / omschrijving', type: 'textarea', value: committee?.description, wide: true },
]

export function Committees({ data, refresh }: PageProps) {
  const [editing, setEditing] = useState<Committee | 'new' | null>(null)
  return <>
    <Heading eyebrow="Samen aan de slag" title="Commissies" description="Geef elk onderwerp een plek en iedere vergadering een doel.">
      <button className="primary" onClick={() => setEditing('new')}>+ Nieuwe commissie</button>
    </Heading>
    {data.committees.length ? <div className="cards-grid">{data.committees.map((committee) =>
      <article className="card" key={committee.id}>
        <div className="eyebrow">Commissie</div><h2>{committee.name}</h2>
        <p className="muted">{committee.description || 'Nog geen omschrijving.'}</p>
        <small>{committee.memberIds.length} leden / {data.meetings.filter((meeting) => meeting.committeeId === committee.id).length} vergaderingen</small>
        <div className="row"><a href={`#/committees/${committee.id}`}>Commissie openen &rarr;</a>
          <button onClick={() => setEditing(committee)} aria-label={`Bewerk commissie: ${committee.name}`}>Bewerken</button></div>
      </article>)}</div> :
      <section className="card"><Empty title="Begin met een commissie">Maak eerst een commissie aan. Voeg daarna leden toe en plan een vergadering.</Empty></section>}
    {editing && <Editor title={editing === 'new' ? 'Nieuwe commissie' : 'Commissie bewerken'}
      fields={committeeFields(editing === 'new' ? undefined : editing)} onClose={() => setEditing(null)}
      onSave={async (form) => {
        await request(editing === 'new' ? '/committees' : `/committees/${editing.id}`, editing === 'new' ? 'POST' : 'PUT',
          { name: text(form, 'name'), description: text(form, 'description') })
        refresh()
      }} />}
  </>
}

export function Members({ data, refresh }: PageProps) {
  const [editing, setEditing] = useState<Member | 'new' | null>(null)
  const { error, busy, run } = useOperation()
  return <>
    <Heading eyebrow="Wie doet er mee?" title="Leden" description="Beheer wie meedoet en wie de acties oppakt.">
      <button className="primary" onClick={() => setEditing('new')}>+ Nieuw lid</button>
    </Heading>
    <ErrorAlert message={error} />
    <section className="card">{data.members.length ? data.members.map((member) => <div className="list-row" key={member.id}>
      <div><h3>{member.name}</h3><small>{data.committees.filter((item) => item.memberIds.includes(member.id)).map((item) => item.name).join(', ') || 'Nog niet bij een commissie ingedeeld'}</small></div>
      <div className="row"><button onClick={() => setEditing(member)}>Bewerken</button>
        <button className="danger" disabled={busy} onClick={() => {
          if (window.confirm(`${member.name} verwijderen? Dat kan alleen als dit lid niet in een commissie zit en geen acties heeft.`))
            void run(async () => { await request(`/members/${member.id}`, 'DELETE'); refresh() })
        }}>Verwijderen</button></div>
    </div>) : <Empty title="Maak kennis met je leden">Voeg hier mensen toe en kies ze daarna uit bij de commissie.</Empty>}</section>
    {editing && <Editor title={editing === 'new' ? 'Nieuw lid' : 'Lid bewerken'}
      fields={[{ name: 'name', label: 'Weergavenaam', required: true, value: editing === 'new' ? '' : editing.name, wide: true }]}
      onClose={() => setEditing(null)} onSave={async (form) => {
        await request(editing === 'new' ? '/members' : `/members/${editing.id}`, editing === 'new' ? 'POST' : 'PUT', { name: text(form, 'name') })
        refresh()
      }} />}
  </>
}

export function CommitteePage({ data, refresh, id }: PageProps & { id: number }) {
  const committee = data.committees.find((item) => item.id === id)
  const [editor, setEditor] = useState<'meeting' | 'member' | null>(null)
  const [selectedMember, setSelectedMember] = useState('')
  const { busy, error, run } = useOperation()
  if (!committee) return <Empty title="Commissie niet gevonden"><a href="#/committees">Terug naar de commissies</a></Empty>
  const meetings = data.meetings.filter((item) => item.committeeId === id)
  const members = data.members.filter((member) => committee.memberIds.includes(member.id))
  const available = data.members.filter((member) => !committee.memberIds.includes(member.id))
  return <>
    <div className="breadcrumbs"><a href="#/committees">Commissies</a><span>/</span><span>{committee.name}</span></div>
    <Heading eyebrow="Commissiewerkplek" title={committee.name} description={committee.description}>
      <button className="primary" onClick={() => setEditor('meeting')}>+ Vergadering plannen</button>
    </Heading>
    <ErrorAlert message={error} />
    <div className="split"><section className="card">
      <div className="card-header"><h2>Vergaderingen</h2><span className="badge">{meetings.length}</span></div>
      {meetings.length ? meetings.map((meeting) => <div className="list-row" key={meeting.id}>
        <div><h3><a href={`#/meetings/${meeting.id}`}>{meeting.title}</a></h3>
          <small>{meetingTime(meeting.scheduledAt)}{meeting.location && ` / ${meeting.location}`}</small></div>
        <a href={`#/meetings/${meeting.id}`}>Openen &rarr;</a>
      </div>) : <Empty title="Tijd voor een goed gesprek">Plan de eerste vergadering en maak alvast een agenda.</Empty>}
    </section><section className="card">
      <h2>Commissieleden</h2>
      {members.length ? members.map((member) => <div className="list-row" key={member.id}><span>{member.name}</span>
        <button className="quiet" disabled={busy} aria-label={`${member.name} uit de commissie verwijderen`} onClick={() => {
          if (window.confirm(`${member.name} uit deze commissie halen? Dat kan niet zolang er acties aan dit lid zijn toegewezen.`))
            void run(async () => { await request(`/committees/${id}/members/${member.id}`, 'DELETE'); refresh() })
        }}>Verwijderen</button></div>) : <p className="muted">Nog geen leden. Voeg leden toe voordat je acties toewijst.</p>}
      <form className="fields" onSubmit={(event) => {
        event.preventDefault()
        void run(async () => { await request(`/committees/${id}/members/${Number(selectedMember)}`, 'PUT'); setSelectedMember(''); refresh() })
      }}>
        <label>Bestaand lid toevoegen<select required value={selectedMember} onChange={(e) => setSelectedMember(e.target.value)}>
          <option value="">Kies een lid</option>{available.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
        </select></label><button disabled={busy || !selectedMember}>Aan commissie toevoegen</button>
        <button type="button" className="quiet" onClick={() => setEditor('member')}>+ Nieuw lid aanmaken</button>
      </form>
    </section></div>
    {editor === 'meeting' && <Editor title="Vergadering plannen" fields={meetingFields(id)} onClose={() => setEditor(null)}
      onSave={async (form) => {
        const meeting = await request<Meeting>('/meetings', 'POST', { committeeId: id, title: text(form, 'title'),
          scheduledAt: new Date(text(form, 'scheduledAt')).toISOString(), location: text(form, 'location') })
        refresh()
        window.location.hash = `/meetings/${meeting.id}`
      }} />}
    {editor === 'member' && <Editor title="Nieuw lid aanmaken"
      fields={[{ name: 'name', label: 'Weergavenaam', required: true, wide: true }]}
      note="Kies het nieuwe lid na het aanmaken in de lijst met bestaande leden om die aan de commissie toe te voegen."
      onClose={() => setEditor(null)} onSave={async (form) => {
        await request<Member>('/members', 'POST', { name: text(form, 'name') })
        refresh()
      }} />}
  </>
}
