import Dexie, { type Table } from 'dexie'
import type { sprigStarterGuides } from '../utils/sprigGardenGuidance'
import type { SprigAdvice } from '../utils/sprigModel'

export interface SprigChatTurn {
  id: string
  question: string
  advice?: SprigAdvice
  aiSource?: 'device' | 'private'
  preview?: string
  status: 'working' | 'answered' | 'guides' | 'failed' | 'stopped'
  guides: ReturnType<typeof sprigStarterGuides>
}

export interface SavedSprigChat {
  id: string
  title: string
  savedAt: string
}

interface SprigChatTranscript {
  id: string
  turns: SprigChatTurn[]
}

// Saved chats are scoped to this browser. They are outside the garden backup and restore workflow.
const database = new Dexie('sprig-chats')
database.version(1).stores({ chats: 'id, savedAt', transcripts: 'id' })
const chats: Table<SavedSprigChat, string> = database.table('chats')
const transcripts: Table<SprigChatTranscript, string> = database.table('transcripts')

export function listSprigChats() {
  return chats.orderBy('savedAt').reverse().toArray()
}

export async function readSprigChat(id: string) {
  return (await transcripts.get(id))?.turns
}

export async function saveSprigChat(turns: readonly SprigChatTurn[]) {
  const first = turns[0]
  if (!first || turns.some(turn => turn.status === 'working')) throw new Error('This chat is still in progress.')
  const question = first.question.trim().replace(/\s+/g, ' ')
  const title = question.length > 90 ? `${question.slice(0, 89).trimEnd()}…` : question
  const chat = { id: first.id, title, savedAt: new Date().toISOString() }
  const transcript = { id: first.id, turns: turns.map(({ id, question, advice, aiSource, preview, status, guides }) =>
    ({ id, question, advice, aiSource, preview, status, guides })) }
  await database.transaction('rw', chats, transcripts, async () => {
    await transcripts.put(transcript)
    await chats.put(chat)
  })
}

export async function deleteSprigChat(id: string) {
  await database.transaction('rw', chats, transcripts, async () => {
    await chats.delete(id)
    await transcripts.delete(id)
  })
}
