import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { PageProps } from './App'
import { download, errorMessage, request, statusLabel } from './api/client'
import type { Action, ActionInput, AgendaItem, MeetingDetail, Status } from './api/client'
import { ActionTable } from './pages'
import { meetingTime } from './formatting'
import { meetingFields, text } from './forms'
import { useOperation } from './hooks'
import { Editor, Empty, ErrorAlert, Heading } from './ui'
import type { Field } from './ui'

type Editing = { kind: 'meeting' } | { kind: 'summary' } | { kind: 'agenda'; item?: AgendaItem } | { kind: 'action'; item?: Action }

export function MeetingPage({ data, today, refresh, id, version }: PageProps & { id: number; version: number }) {
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState<Editing | null>(null)
  const { busy, error, run } = useOperation()
  useEffect(() => {
    let active = true
    request<MeetingDetail>(`/meetings/${id}`)
      .then((value) => { if (active) { setMeeting(value); setLoadError('') } })
      .catch((error: unknown) => { if (active) setLoadError(errorMessage(error)) })
    return () => { active = false }
  }, [id, version, retry])
  if (!meeting) return <><ErrorAlert message={loadError} />{loadError ?
    <button onClick={() => setRetry((v) => v + 1)}>Vergadering opnieuw laden</button> : <div className="busy" role="status">Vergadering wordt geladen...</div>}</>
  const committee = data.committees.find((item) => item.id === meeting.committeeId)
  const members = data.members.filter((member) => committee?.memberIds.includes(member.id))
  const actions = data.actions.filter((action) => action.meetingId === id)
  const move = (itemId: number, direction: number) => {
    const ids = meeting.agenda.map((item) => item.id)
    const index = ids.indexOf(itemId)
    const next = index + direction
    if (index < 0 || next < 0 || next >= ids.length) return
    ;[ids[index], ids[next]] = [ids[next], ids[index]]
    void run(async () => { await request(`/meetings/${id}/agenda/order`, 'PUT', { itemIds: ids }); refresh() })
  }
  let fields: Field[] = []
  if (editing?.kind === 'meeting') fields = meetingFields(meeting.committeeId, meeting)
  if (editing?.kind === 'summary') fields = [
    { name: 'summary', label: 'Verslag van de vergadering', type: 'textarea', value: meeting.summary, maxLength: 50000, wide: true },
  ]
  if (editing?.kind === 'agenda') fields = [
    { name: 'title', label: 'Titel van agendapunt', required: true, value: editing.item?.title, wide: true },
    { name: 'description', label: 'Omschrijving / voorbereidingsnotities', type: 'textarea', value: editing.item?.description, wide: true },
  ]
  if (editing?.kind === 'action') fields = [
    { name: 'title', label: 'Naam van de actie', required: true, value: editing.item?.title, wide: true },
    { name: 'description', label: 'Toelichting', type: 'textarea', value: editing.item?.description, wide: true },
    { name: 'assigneeId', label: 'Verantwoordelijke', type: 'select', required: true, value: editing.item?.assigneeId,
      options: members.map((member) => ({ value: member.id, label: member.name })) },
    { name: 'dueDate', label: 'Uiterste datum', type: 'date', required: true, value: editing.item?.dueDate },
    { name: 'status', label: 'Status', type: 'select', required: true, value: editing.item?.status ?? 'Open',
      options: (['Open', 'InProgress', 'Done'] satisfies Status[]).map((value) => ({ value, label: statusLabel(value) })) },
  ]
  async function save(form: FormData) {
    if (!editing || !meeting) return
    if (editing.kind === 'meeting') await request(`/meetings/${id}`, 'PUT', {
      committeeId: meeting.committeeId, title: text(form, 'title'), scheduledAt: new Date(text(form, 'scheduledAt')).toISOString(),
      location: text(form, 'location'),
    })
    if (editing.kind === 'summary') await request(`/meetings/${id}/summary`, 'PUT', { summary: text(form, 'summary') })
    if (editing.kind === 'agenda') await request(editing.item ? `/agenda/${editing.item.id}` : `/meetings/${id}/agenda`,
      editing.item ? 'PUT' : 'POST', { title: text(form, 'title'), description: text(form, 'description') })
    if (editing.kind === 'action') {
      const status = text(form, 'status')
      if (status !== 'Open' && status !== 'InProgress' && status !== 'Done') throw new Error('Kies een geldige actiestatus.')
      const body: ActionInput = { meetingId: id, title: text(form, 'title'), description: text(form, 'description'),
        assigneeId: Number(text(form, 'assigneeId')), dueDate: text(form, 'dueDate'), status }
      await request(editing.item ? `/actions/${editing.item.id}` : '/actions', editing.item ? 'PUT' : 'POST', body)
    }
    refresh()
  }
  return <>
    <div className="breadcrumbs"><a href="#/committees">Commissies</a><span>/</span>
      <a href={`#/committees/${meeting.committeeId}`}>{meeting.committeeName}</a><span>/</span><span>Vergadering</span></div>
    <Heading eyebrow={meeting.committeeName} title={meeting.title}
      description={`${meetingTime(meeting.scheduledAt)}${meeting.location ? ` / ${meeting.location}` : ''}`}>
      <button onClick={() => setEditing({ kind: 'meeting' })}>Vergadering bewerken</button>
    </Heading>
    <ErrorAlert message={loadError || error} />
    {loadError && <button onClick={() => setRetry((v) => v + 1)}>Vergadering opnieuw verversen</button>}
    <div className="split"><section className="card">
      <div className="card-header"><h2>Agenda</h2><button className="primary" onClick={() => setEditing({ kind: 'agenda' })}>+ Agendapunt toevoegen</button></div>
      {meeting.agenda.length ? meeting.agenda.map((item, index) => <article className="agenda" key={item.id}>
        <div className="agenda-top"><span className="agenda-number">{index + 1}</span><div className="agenda-copy">
          <h3>{item.title}</h3>{item.description && <p className="muted">{item.description}</p>}
          {item.documents.map((doc) => <div className="document" key={doc.id}>
            <span>{doc.fileName}<br /><small>{doc.size < 1024 ? `${doc.size} B` : `${(doc.size / 1024).toFixed(1)} KB`}</small></span>
            <div className="row">            <button disabled={busy} onClick={() => void run(() => download(doc.id, doc.fileName))}>Downloaden</button>
            <button className="danger" disabled={busy} aria-label={`Verwijder document ${doc.fileName}`} onClick={() => {
              if (window.confirm(`"${doc.fileName}" voorgoed verwijderen?`))
                  void run(async () => { await request(`/documents/${doc.id}`, 'DELETE'); refresh() })
              }}>Verwijderen</button></div>
          </div>)}
          <Upload agendaId={item.id} refresh={refresh} />
        </div></div>
        <div className="toolbar">
          <button disabled={busy || index === 0} onClick={() => move(item.id, -1)} aria-label={`Verplaats ${item.title} omhoog`}>Omhoog</button>
          <button disabled={busy || index === meeting.agenda.length - 1} onClick={() => move(item.id, 1)} aria-label={`Verplaats ${item.title} omlaag`}>Omlaag</button>
          <button onClick={() => setEditing({ kind: 'agenda', item })}>Bewerken</button>
          <button className="danger" disabled={busy} onClick={() => {
            if (window.confirm(`Agendapunt "${item.title}" verwijderen? Haal eerst de documenten weg.`))
              void run(async () => { await request(`/agenda/${item.id}`, 'DELETE'); refresh() })
          }}>Agendapunt verwijderen</button>
        </div>
      </article>) : <Empty title="Agenda maken">Voeg bespreekpunten toe en hang documenten erbij ter voorbereiding.</Empty>}
    </section><section className="card">
      <div className="card-header"><h2>Vergaderverslag</h2><button onClick={() => setEditing({ kind: 'summary' })}>Bewerken</button></div>
      {meeting.summary ? <p className="summary">{meeting.summary}</p> :
        <Empty title="Leg vast wat ertoe doet">Schrijf na afloop de belangrijkste bespreekpunten, besluiten en uitkomsten op.</Empty>}
      <div className="notice">Het verslag schrijf je zelf. Vervolgacties zet je hieronder op de lijst.</div>
    </section></div>
    <section className="card">
      <div className="card-header"><h2>Vervolgacties</h2>
        <button className="primary" disabled={!members.length} onClick={() => setEditing({ kind: 'action' })}>+ Nieuwe actie</button></div>
      {!members.length && <div className="notice">Voeg eerst <a href={`#/committees/${meeting.committeeId}`}>commissieleden</a> toe voordat je een actie toewijst.</div>}
      <ActionTable actions={actions} today={today} onEdit={(item) => setEditing({ kind: 'action', item })} />
    </section>
    {editing && <Editor title={editing.kind === 'meeting' ? 'Vergadering bewerken' : editing.kind === 'summary' ? 'Verslag bewerken' :
      editing.kind === 'agenda' ? editing.item ? 'Agendapunt bewerken' : 'Agendapunt toevoegen' : editing.item ? 'Actie bewerken' : 'Nieuwe actie'}
      fields={fields} onSave={save} onClose={() => setEditing(null)} />}
  </>
}

function Upload({ agendaId, refresh }: { agendaId: number; refresh: () => void }) {
  const { busy, error, run } = useOperation()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    void run(async () => {
      const file = body.get('file')
      if (!(file instanceof File) || !file.size) throw new Error('Kies een document dat niet leeg is.')
      if (file.size > 20 * 1024 * 1024) throw new Error('Documenten mogen maximaal 20 MB groot zijn.')
      await request(`/agenda/${agendaId}/documents`, 'POST', body)
      form.reset()
      refresh()
    })
  }
  return <form className="upload" onSubmit={submit}>
    <ErrorAlert message={error} />
    <label>Voorbereidingsdocument<input type="file" name="file" accept=".pdf,.docx,.xlsx,.pptx,.txt" required disabled={busy} /></label>
    <div className="row"><button disabled={busy}>{busy ? 'Wordt geüpload...' : 'Document uploaden'}</button>
      <small>PDF, DOCX, XLSX, PPTX, TXT / max. 20 MB</small></div>
  </form>
}
