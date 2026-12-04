import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { deleteSprigChat, listSprigChats, readSprigChat } from '../../services/sprigChats'
import type { SavedSprigChat, SprigChatTurn } from '../../services/sprigChats'
import SprigChatTranscript from './SprigChatTranscript'

const dateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' })

export default function SprigSavedChats({ onClose }: { onClose: () => void }) {
  const [chats, setChats] = useState<SavedSprigChat[]>()
  const [selected, setSelected] = useState<SavedSprigChat>()
  const [loaded, setLoaded] = useState<{ id: string; turns?: SprigChatTurn[]; error?: string }>()
  const [listError, setListError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(false)

  useEffect(() => {
    const subscription = liveQuery(listSprigChats).subscribe({
      next: setChats,
      error: () => setListError(true),
    })
    return () => subscription.unsubscribe()
  }, [])

  const selectedId = selected?.id
  useEffect(() => {
    if (!selectedId) return
    const subscription = liveQuery(() => readSprigChat(selectedId)).subscribe({
      next: turns => setLoaded({ id: selectedId, turns }),
      error: () => setLoaded({ id: selectedId, error: 'Sprig couldn’t open this chat.' }),
    })
    return () => subscription.unsubscribe()
  }, [selectedId])

  async function remove(chat: SavedSprigChat) {
    if (deleting || !window.confirm('Delete this saved chat and any photos in it?')) return
    setDeleting(true)
    setDeleteError(false)
    try {
      await deleteSprigChat(chat.id)
      setSelected(undefined)
      setLoaded(undefined)
    } catch {
      setDeleteError(true)
    } finally {
      setDeleting(false)
    }
  }

  if (selected) {
    const conversation = loaded?.id === selected.id ? loaded : undefined
    return <section className="ask-sprig-panel ask-sprig-chat" aria-labelledby="sprig-saved-chat-title">
      <div className="ask-sprig-chat-actions">
        <button type="button" className="secondary-button" onClick={() => {
          setSelected(undefined); setLoaded(undefined)
        }} disabled={deleting}>Back to saved chats</button>
        {conversation?.turns && <button type="button" className="text-button" onClick={() => void remove(selected)}
          disabled={deleting}>Delete saved chat</button>}
      </div>
      <h2 id="sprig-saved-chat-title">{selected.title}</h2>
      <p>Saved {dateFormat.format(new Date(selected.savedAt))}</p>
      {deleteError && <p role="alert">Sprig couldn’t delete this chat. Try again.</p>}
      {!conversation ? <p role="status">Opening chat…</p> : conversation.error ? <p role="alert">{conversation.error}</p>
        : conversation.turns ? <SprigChatTranscript turns={conversation.turns} /> : <p>This saved chat is no longer available.</p>}
    </section>
  }

  return <section className="ask-sprig-panel ask-sprig-chat" aria-labelledby="sprig-saved-chats-title">
    <div className="ask-sprig-chat-heading">
      <h2 id="sprig-saved-chats-title">Saved chats</h2>
      <button type="button" className="secondary-button" onClick={onClose}>Back to chat</button>
    </div>
    <p>Saved chats are kept in this browser, separate from garden backups.</p>
    {listError ? <p role="alert">Sprig couldn’t load your saved chats.</p> : !chats ? <p role="status">Loading saved chats…</p>
      : chats.length ? <ul className="ask-sprig-saved-list">{chats.map(chat => <li key={chat.id}>
        <button type="button" className="text-button" onClick={() => { setSelected(chat); setDeleteError(false) }}>{chat.title}</button>
        <time dateTime={chat.savedAt}>{dateFormat.format(new Date(chat.savedAt))}</time>
      </li>)}</ul> : <p>Use Save chat in a conversation to keep it here.</p>}
  </section>
}
