import type { Meeting } from './api/client'
import { localDateTime } from './formatting'
import type { Field } from './ui'

export const text = (data: FormData, name: string) => {
  const value = data.get(name)
  if (typeof value !== 'string') throw new Error(`Het veld ${name} ontbreekt.`)
  return value
}

export function meetingFields(committeeId: number, meeting?: Meeting): Field[] {
  return [
    { name: 'title', label: 'Naam van de vergadering', required: true, value: meeting?.title, wide: true },
    { name: 'scheduledAt', label: 'Datum en tijd (jouw tijdzone)', type: 'datetime-local', required: true, value: meeting ? localDateTime(meeting.scheduledAt) : '' },
    { name: 'location', label: 'Locatie', maxLength: 500, value: meeting?.location },
    { name: 'committeeId', label: 'Commissie', type: 'select', required: true, value: committeeId, options: [{ value: committeeId, label: meeting?.committeeName ?? 'Huidige commissie' }], wide: true },
  ]
}
