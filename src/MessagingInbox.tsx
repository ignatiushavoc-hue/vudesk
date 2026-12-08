import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ImagePlus, MessageCircle, Reply, Send, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type Conversation = {
  id: string
  participant_one: string
  participant_two: string
  last_message_at: string | null
}
type Profile = { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null }
type Message = { id: string; conversation_id: string; sender_id: string; body: string; read_at: string | null; created_at: string; reply_to_message_id: string | null }
type MessageAttachment = { id: string; message_id: string; storage_path: string; file_name: string; content_type: string; file_size: number; signed_url: string }

function formatInboxTime(timestamp: string) {
  const date = new Date(timestamp)
  const now = new Date()
  const elapsed = Math.max(0, now.getTime() - date.getTime())
  const minutes = Math.floor(elapsed / 60000)
  const hours = Math.floor(elapsed / 3600000)
  const days = Math.floor(elapsed / 86400000)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const calendarDaysAgo = Math.floor((startOfToday - startOfDate) / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (hours < 24 && calendarDaysAgo === 0) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  if (calendarDaysAgo === 1) return 'Yesterday'
  if (days < 7) return `${Math.max(2, calendarDaysAgo)} days ago`
  if (days < 28) {
    const weeks = Math.floor(days / 7)
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`
  }
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}
export default function MessagingInbox({ userId, initialConversationId, onConversationOpened }: {
  userId: string
  initialConversationId?: string | null
  onConversationOpened?: () => void
}) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [messageAttachments, setMessageAttachments] = useState<Record<string, MessageAttachment[]>>({})
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [uploadingImages, setUploadingImages] = useState(false)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const [latestMessages, setLatestMessages] = useState<Record<string, Message>>({})
  const [unreadConversationIds, setUnreadConversationIds] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null)
  const [draft, setDraft] = useState('')
  const [replyingTo, setReplyingTo] = useState<Message | null>(null)
  const [messagePendingDelete, setMessagePendingDelete] = useState<Message | null>(null)
  const [mobileActionMessageId, setMobileActionMessageId] = useState<string | null>(null)
  const [swipeReplyId, setSwipeReplyId] = useState<string | null>(null)
  const [swipeTargetMessageId, setSwipeTargetMessageId] = useState<string | null>(null)
  const [swipeOffset, setSwipeOffset] = useState(0)
  const touchHoldTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const historyRef = useRef<HTMLDivElement | null>(null)
  const historyAtBottomRef = useRef(true)
  const previousSelectedIdRef = useRef<string | null>(null)
  const channelRef = useRef<any>(null)
  const typingSendTimer = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const typingReceiveTimer = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const [otherIsTyping, setOtherIsTyping] = useState(false)
  const [typingConversations, setTypingConversations] = useState<Record<string, boolean>>({})
  const typingChannelsRef = useRef<Record<string, any>>({})
  const typingTimersRef = useRef<Record<string, ReturnType<typeof window.setTimeout>>>({})
  const [busy, setBusy] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const selected = conversations.find(item => item.id === selectedId) ?? null
  const otherId = selected ? (selected.participant_one === userId ? selected.participant_two : selected.participant_one) : null
  const other = profiles.find(profile => profile.id === otherId)
  const orderedConversations = useMemo(() => conversations, [conversations])
  const conversationIdsKey = conversations.map(item => item.id).join('|')

  function broadcastTyping(isTyping: boolean) {
    const payload = { userId, isTyping }
    void channelRef.current?.send({ type: 'broadcast', event: 'typing', payload })
    if (selectedId) void typingChannelsRef.current[selectedId]?.send({ type: 'broadcast', event: 'typing', payload })
  }

  async function loadInbox() {
    const client = supabase
    if (!client) { setError('Messaging is unavailable.'); setBusy(false); return }
    const { data, error: loadError } = await client.from('conversations')
      .select('id,participant_one,participant_two,last_message_at')
      .or(`participant_one.eq.${userId},participant_two.eq.${userId}`)
      .order('last_message_at', { ascending: false, nullsFirst: false })
    if (loadError) { setError('Your inbox could not be loaded.'); setBusy(false); return }
    const rows = (data ?? []) as Conversation[]
    setConversations(rows)
    const conversationIds = rows.map(row => row.id)
    if (conversationIds.length) {
      const [latestResults, unreadResult] = await Promise.all([
        Promise.all(conversationIds.map(id => client.from('conversation_messages')
          .select('id,conversation_id,sender_id,body,read_at,created_at,reply_to_message_id')
          .eq('conversation_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle())),
        client.from('conversation_messages').select('conversation_id')
          .in('conversation_id', conversationIds).neq('sender_id', userId).is('read_at', null),
      ])
      const latest: Record<string, Message> = {}
      latestResults.forEach(result => {
        if (result.data) latest[result.data.conversation_id] = result.data as Message
      })
      setLatestMessages(latest)
      setUnreadConversationIds([...new Set((unreadResult.data ?? []).map(row => row.conversation_id as string))])
    } else {
      setLatestMessages({})
      setUnreadConversationIds([])
    }
    const ids = [...new Set(rows.flatMap(row => [row.participant_one, row.participant_two]))]
    if (ids.length) {
      const { data: profileRows } = await client.from('profiles')
        .select('id,display_name,imvu_username,avatar_url').in('id', ids)
      setProfiles((profileRows ?? []) as Profile[])
    } else setProfiles([])
    setSelectedId(current => current && rows.some(row => row.id === current) ? current : (initialConversationId && rows.some(row => row.id === initialConversationId) ? initialConversationId : null))
    setBusy(false)
  }

  async function loadMessages(conversationId: string) {
    if (!supabase) return
    const { data, error: messageError } = await supabase.from('conversation_messages')
      .select('id,conversation_id,sender_id,body,read_at,created_at,reply_to_message_id')
      .eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(200)
    if (messageError) { setError('Messages could not be loaded.'); return }
    const rows = ((data ?? []) as Message[]).reverse()
    setMessages(rows)
    if (rows.length) {
      const { data: attachmentRows } = await supabase.from('conversation_message_attachments')
        .select('id,message_id,storage_path,file_name,content_type,file_size')
        .in('message_id', rows.map(message => message.id))
      const attachmentList = attachmentRows ?? []
      const grouped: Record<string, MessageAttachment[]> = {}
      if (attachmentList.length) {
        const { data: signedRows } = await supabase.storage.from('message-media')
          .createSignedUrls(attachmentList.map(item => item.storage_path), 3600)
        const signedByPath = new Map((signedRows ?? []).filter(item => item.signedUrl).map(item => [item.path, item.signedUrl]))
        for (const attachment of attachmentList) {
          const signedUrl = signedByPath.get(attachment.storage_path)
          if (!signedUrl) continue
          const item = { ...attachment, signed_url: signedUrl } as MessageAttachment
          grouped[item.message_id] = [...(grouped[item.message_id] ?? []), item]
        }
      }
      setMessageAttachments(grouped)
    } else setMessageAttachments({})
    const unreadIds = rows.filter(message => message.sender_id !== userId && !message.read_at).map(message => message.id)
    if (unreadIds.length) {
      const readAt = new Date().toISOString()
      await supabase.from('conversation_messages').update({ read_at: readAt }).in('id', unreadIds)
      setMessages(current => current.map(message => unreadIds.includes(message.id) ? { ...message, read_at: readAt } : message))
      void loadInbox()
    }
  }

  useEffect(() => { void loadInbox() }, [userId])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    const refreshInbox = () => { if (alive) void loadInbox() }
    const channel = supabase
      .channel(`inbox-unread-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages' }, refreshInbox)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_messages' }, refreshInbox)
      .subscribe()
    const interval = window.setInterval(refreshInbox, 5000)
    return () => {
      alive = false
      window.clearInterval(interval)
      void supabase?.removeChannel(channel)
    }
  }, [userId])
  useEffect(() => {
    const ids = conversationIdsKey ? conversationIdsKey.split('|') : []
    const channels: any[] = []
    let alive = true
    ids.forEach(conversationId => {
      const channel = supabase?.channel(`inbox-typing-${conversationId}`)
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (!alive || payload?.userId === userId) return
          const isTyping = Boolean(payload?.isTyping)
          setTypingConversations(current => ({ ...current, [conversationId]: isTyping }))
          if (typingTimersRef.current[conversationId]) window.clearTimeout(typingTimersRef.current[conversationId])
          if (isTyping) {
            typingTimersRef.current[conversationId] = window.setTimeout(() => {
              setTypingConversations(current => ({ ...current, [conversationId]: false }))
            }, 2200)
          }
        })
        .subscribe()
      if (channel) {
        typingChannelsRef.current[conversationId] = channel
        channels.push(channel)
      }
    })
    return () => {
      alive = false
      channels.forEach(channel => { void supabase?.removeChannel(channel) })
      ids.forEach(conversationId => {
        if (typingTimersRef.current[conversationId]) window.clearTimeout(typingTimersRef.current[conversationId])
        delete typingTimersRef.current[conversationId]
        delete typingChannelsRef.current[conversationId]
      })
    }
  }, [conversationIdsKey, userId])
  useEffect(() => {
    if (!selectedId) { setMessages([]); return }
    void loadMessages(selectedId)
    setOtherIsTyping(false)
    const channel = supabase?.channel(`messages-${selectedId}`)
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.userId === userId) return
        setOtherIsTyping(Boolean(payload?.isTyping))
        if (typingReceiveTimer.current) window.clearTimeout(typingReceiveTimer.current)
        if (payload?.isTyping) typingReceiveTimer.current = window.setTimeout(() => setOtherIsTyping(false), 2200)
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages', filter: `conversation_id=eq.${selectedId}` }, () => { void loadMessages(selectedId); void loadInbox() })
      .subscribe()
    channelRef.current = channel
    const interval = window.setInterval(() => { void loadMessages(selectedId); void loadInbox() }, 3000)
    return () => {
      window.clearInterval(interval)
      if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
      if (typingReceiveTimer.current) window.clearTimeout(typingReceiveTimer.current)
      channelRef.current = null
      if (channel) void supabase?.removeChannel(channel)
    }
  }, [selectedId, userId])
  useEffect(() => {
    if (initialConversationId && conversations.some(item => item.id === initialConversationId)) setSelectedId(initialConversationId)
  }, [initialConversationId, conversations])

  useEffect(() => {
    const history = historyRef.current
    const conversationChanged = previousSelectedIdRef.current !== selectedId
    previousSelectedIdRef.current = selectedId
    if (history && (conversationChanged || historyAtBottomRef.current)) {
      history.scrollTop = history.scrollHeight
      historyAtBottomRef.current = true
    }
  }, [messages, selectedId])

  async function deleteMessage(message: Message) {
    if (!supabase || message.sender_id !== userId) return
    setMessagePendingDelete(message)
  }

  async function confirmDeleteMessage() {
    const message = messagePendingDelete
    if (!supabase || !message || message.sender_id !== userId) return
    setMessagePendingDelete(null)
    setError('')
    const { data: relatedMessages } = await supabase.from('conversation_messages').select('id').or(`id.eq.${message.id},reply_to_message_id.eq.${message.id}`)
    const relatedIds = (relatedMessages ?? []).map(row => row.id as string)
    const { data: attachmentRows } = relatedIds.length
      ? await supabase.from('conversation_message_attachments').select('storage_path').in('message_id', relatedIds)
      : { data: [] as { storage_path: string }[] }
    const { error: deleteError } = await supabase.from('conversation_messages').delete().eq('id', message.id)
    if (deleteError) {
      setError('This message could not be deleted. Please try again.')
      return
    }
    const pathsToRemove = (attachmentRows ?? []).map(row => row.storage_path)
    if (pathsToRemove.length) await supabase.storage.from('message-media').remove(pathsToRemove)
    setMessageAttachments(current => { const next = { ...current }; relatedIds.forEach(id => delete next[id]); return next })
    setMessages(current => current.filter(item => item.id !== message.id && item.reply_to_message_id !== message.id))
    if (replyingTo?.id === message.id) setReplyingTo(null)
    await loadMessages(message.conversation_id)
    await loadInbox()
  }

  function jumpToMessage(messageId: string) {
    const target = messageRefs.current[messageId]
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.classList.add('message-bubble-highlight')
    window.setTimeout(() => target.classList.remove('message-bubble-highlight'), 1100)
  }

  function addImageFiles(files: FileList | null) {
    if (!files) return
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
    const incoming = Array.from(files)
    const invalid = incoming.find(file => !allowed.has(file.type) || file.size > 10 * 1024 * 1024)
    if (invalid) { setError('Choose JPG, PNG, WebP or GIF images up to 10 MB each.'); return }
    if (imageFiles.length + incoming.length > 5) { setError('You can attach up to 5 images to one message.'); return }
    setError('')
    setImageFiles(current => [...current, ...incoming])
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!supabase || !selectedId || (!body && !imageFiles.length) || sending) return
    setSending(true); setUploadingImages(Boolean(imageFiles.length)); setError('')
    const messageId = crypto.randomUUID()
    let sentMessage: Message | null = null

    if (imageFiles.length) {
      const uploadedPaths: string[] = []
      const attachmentRows: Array<{ storage_path:string; file_name:string; content_type:string; file_size:number }> = []
      let uploadFailed = false
      for (const [index, file] of imageFiles.entries()) {
        const storagePath = `${selectedId}/${messageId}/${crypto.randomUUID()}-${index}`
        const { error: uploadError } = await supabase.storage.from('message-media').upload(storagePath, file, {
          contentType: file.type, cacheControl: '3600', upsert: false,
        })
        if (uploadError) { console.error('VUDesk image upload failed:', uploadError); setError(`Image upload failed: ${uploadError.message}`); uploadFailed = true; break }
        uploadedPaths.push(storagePath)
        attachmentRows.push({
          storage_path: storagePath, file_name: file.name.slice(0, 255),
          content_type: file.type, file_size: file.size,
        })
      }

      if (!uploadFailed) {
        const { data, error: sendError } = await supabase.rpc('send_message_with_attachments', {
          p_message_id: messageId,
          p_conversation_id: selectedId,
          p_body: body,
          p_reply_to_message_id: replyingTo?.id ?? null,
          p_attachments: attachmentRows,
        })
        if (sendError || !data) { console.error('VUDesk image message RPC failed:', sendError); setError(sendError?.message ? `Image message could not be saved: ${sendError.message}` : 'Image message could not be saved.'); uploadFailed = true }
        else sentMessage = data as Message
      }

      if (uploadFailed) {
        if (uploadedPaths.length) await supabase.storage.from('message-media').remove(uploadedPaths)
        if (!error) setError('The images could not be sent. Please try again.')
      }
    } else {
      const { data, error: sendError } = await supabase.from('conversation_messages').insert({
        id: messageId, conversation_id: selectedId, sender_id: userId, body,
        reply_to_message_id: replyingTo?.id ?? null,
      }).select('id,conversation_id,sender_id,body,read_at,created_at,reply_to_message_id').single()
      if (sendError || !data) setError('Your message could not be sent. Please try again.')
      else sentMessage = data as Message
    }

    if (sentMessage) {
      setMessages(current => [...current.filter(message => message.id !== sentMessage!.id), sentMessage!].sort((a,b) => a.created_at.localeCompare(b.created_at)))
      setDraft('')
      setImageFiles([])
      setReplyingTo(null)
      if (composerRef.current) composerRef.current.style.height = '42px'
      if (imageInputRef.current) imageInputRef.current.value = ''
      if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
      broadcastTyping(false)
      await loadMessages(selectedId)
      await loadInbox()
    }
    setSending(false); setUploadingImages(false)
  }

  return <section className="messages-page">
    {error && <p className="form-error">{error}</p>}
    <div className="messages-layout">
      <aside className={selectedId ? 'messages-sidebar has-selection' : 'messages-sidebar'}>
        <div className="messages-sidebar-title">Messages <span>{conversations.length}</span></div>
        {busy ? <p className="messages-empty">Loading conversations…</p> : orderedConversations.length === 0 ? <div className="messages-empty"><MessageCircle size={22}/><strong>Start a conversation</strong><span>Open an application and choose Message applicant or Message poster. Your conversation will appear here.</span></div> :
          orderedConversations.map(conversation => {
            const personId = conversation.participant_one === userId ? conversation.participant_two : conversation.participant_one
            const person = profiles.find(profile => profile.id === personId)
            const active = conversation.id === selectedId
            const latest = latestMessages[conversation.id]
            const unread = unreadConversationIds.includes(conversation.id)
            return <button key={conversation.id} className={`message-conversation${active ? ' active' : ''}${unread ? ' unread' : ''}`} onClick={() => { setSelectedId(conversation.id); onConversationOpened?.() }}>
              {person?.avatar_url ? <img src={person.avatar_url} alt=""/> : <span className="message-avatar">{(person?.display_name || 'U').slice(0,1).toUpperCase()}</span>}
              <span className="message-conversation-copy"><span className="message-conversation-top"><strong>{person?.display_name || 'VUDesk member'}</strong><small className="message-conversation-time">{typingConversations[conversation.id] ? '' : latest ? formatInboxTime(latest.created_at) : ''}</small></span><small className={`message-conversation-preview${typingConversations[conversation.id] ? ' is-typing' : ''}`}>{typingConversations[conversation.id] ? 'Typing…' : latest ? `${latest.sender_id === userId ? 'You: ' : ''}${latest.body || 'Image'}` : `@${person?.imvu_username || 'username'}`}</small></span>
            </button>
          })}
      </aside>
      <section className={selectedId ? 'messages-thread selected' : 'messages-thread'}>
        {selected ? <>
          <header className="messages-thread-header"><button className="messages-back" onClick={() => setSelectedId(null)} aria-label="Back to inbox"><ArrowLeft size={18}/></button>{other?.avatar_url ? <img src={other.avatar_url} alt=""/> : <span className="message-avatar">{(other?.display_name || 'U').slice(0,1).toUpperCase()}</span>}<div><strong>{other?.display_name || 'VUDesk member'}</strong><small>@{other?.imvu_username || 'username'}</small>{otherIsTyping && <small className="messages-typing-indicator">Typing…</small>}</div></header>
          <div className="messages-history" ref={historyRef} onScroll={event => {
            const element = event.currentTarget
            historyAtBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80
          }}>{messages.length ? messages.map(message => {
            const parent = message.reply_to_message_id ? messages.find(item => item.id === message.reply_to_message_id) : null
            return <div key={message.id} ref={node => { messageRefs.current[message.id] = node }} className={`message-bubble${message.sender_id === userId ? ' mine' : ''}${mobileActionMessageId === message.id ? ' has-touch-menu' : ''}${swipeReplyId === message.id ? ' swipe-reply-triggered' : ''}`} style={{ '--swipe-offset': swipeTargetMessageId === message.id ? `${swipeOffset}px` : '0px', '--swipe-progress': swipeTargetMessageId === message.id ? Math.min(1, swipeOffset / 76) : 0 } as React.CSSProperties}
              onContextMenu={event => { if (window.matchMedia('(max-width: 760px)').matches) event.preventDefault() }}
              onTouchStart={event => {
                const touch = event.touches[0]
                touchStartRef.current = { x: touch.clientX, y: touch.clientY }
                setSwipeTargetMessageId(message.id)
                if (touchHoldTimerRef.current) window.clearTimeout(touchHoldTimerRef.current)
                touchHoldTimerRef.current = window.setTimeout(() => {
                  setMobileActionMessageId(message.id)
                  setSwipeOffset(0)
                  touchStartRef.current = null
                }, 520)
              }}
              onTouchMove={event => {
                if (!touchStartRef.current) return
                const touch = event.touches[0]
                const dx = touch.clientX - touchStartRef.current.x
                const dy = touch.clientY - touchStartRef.current.y
                if (Math.abs(dx) > 9 || Math.abs(dy) > 9) {
                  if (touchHoldTimerRef.current) window.clearTimeout(touchHoldTimerRef.current)
                  touchHoldTimerRef.current = null
                }
                if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.15) setSwipeOffset(Math.min(76, dx))
                else if (Math.abs(dy) > Math.abs(dx)) setSwipeOffset(0)
              }}
              onTouchEnd={event => {
                if (touchHoldTimerRef.current) window.clearTimeout(touchHoldTimerRef.current)
                touchHoldTimerRef.current = null
                if (!touchStartRef.current) { touchStartRef.current = null; return }
                const touch = event.changedTouches[0]
                const dx = touch.clientX - touchStartRef.current.x
                const dy = touch.clientY - touchStartRef.current.y
                if (dx > 64 && Math.abs(dx) > Math.abs(dy) * 1.35) {
                  setReplyingTo(message)
                  setSwipeReplyId(message.id)
                  window.setTimeout(() => setSwipeReplyId(current => current === message.id ? null : current), 260)
                }
                touchStartRef.current = null
                setSwipeOffset(0)
                setSwipeTargetMessageId(null)
              }}
              onTouchCancel={() => {
                if (touchHoldTimerRef.current) window.clearTimeout(touchHoldTimerRef.current)
                touchHoldTimerRef.current = null
                touchStartRef.current = null
                setSwipeOffset(0)
                setSwipeTargetMessageId(null)
              }}>
              <span className="message-swipe-reply-indicator" aria-hidden="true"><Reply size={17}/></span>
              {parent && <button type="button" className="message-reply-preview" onClick={() => jumpToMessage(parent.id)}><strong>{parent.sender_id === userId ? 'You' : other?.display_name || 'Member'}</strong><span>{parent.body || 'Image attachment'}</span></button>}
              {message.body && <p>{message.body}</p>}
              {(messageAttachments[message.id] ?? []).length > 0 && <div className="message-image-grid">{messageAttachments[message.id].map(attachment => <a key={attachment.id} href={attachment.signed_url} target="_blank" rel="noreferrer" aria-label={`Open ${attachment.file_name}`}><img src={attachment.signed_url} alt={attachment.file_name} loading="lazy"/></a>)}</div>}
              <div className="message-bubble-footer"><small>{new Date(message.created_at).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })}</small><div className="message-actions"><button type="button" aria-label="Reply to message" title="Reply" onClick={() => setReplyingTo(message)}><Reply size={14}/></button>{message.sender_id === userId && <button type="button" aria-label="Delete message" title="Delete message" onClick={() => void deleteMessage(message)}><Trash2 size={14}/></button>}</div></div>
              {mobileActionMessageId === message.id && <div className="message-touch-menu"><button type="button" onClick={() => { setReplyingTo(message); setMobileActionMessageId(null) }}><Reply size={15}/>Reply</button>{message.sender_id === userId && <button type="button" className="delete" onClick={() => { setMobileActionMessageId(null); void deleteMessage(message) }}><Trash2 size={15}/>Delete</button>}</div>}
            </div>
          }) : <div className="messages-empty">Start the conversation.</div>}</div>
          <form className="messages-composer" onSubmit={sendMessage}>{replyingTo && <div className="messages-replying-to"><div><strong>Replying to {replyingTo.sender_id === userId ? 'yourself' : other?.display_name || 'member'}</strong><span>{replyingTo.body || 'Image attachment'}</span></div><button type="button" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}><X size={16}/></button></div>}{imageFiles.length > 0 && <div className="messages-image-queue">{imageFiles.map((file, index) => <div key={`${file.name}-${file.size}-${index}`}><span>{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setImageFiles(current => current.filter((_, itemIndex) => itemIndex !== index))}><X size={14}/></button></div>)}</div>}<div className="messages-composer-field"><input ref={imageInputRef} className="messages-image-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={event => { addImageFiles(event.currentTarget.files); event.currentTarget.value = '' }}/><button type="button" className="messages-attach-button" aria-label="Attach images" title="Attach images" onClick={() => imageInputRef.current?.click()} disabled={sending}><ImagePlus size={18}/></button><textarea ref={composerRef} value={draft} onChange={event => {
            const value = event.target.value
            setDraft(value)
            event.currentTarget.style.height = '42px'
            event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 140)}px`
            broadcastTyping(Boolean(value.trim()))
            if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
            if (value.trim()) typingSendTimer.current = window.setTimeout(() => {
              broadcastTyping(false)
            }, 1300)
          }} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder="Write a message…" maxLength={5000} rows={1} aria-label="Write a message"/><button className="post-button messages-send-button" type="submit" aria-label="Send message" title="Send message" disabled={(!draft.trim() && !imageFiles.length) || sending}>{uploadingImages ? <span className="messages-upload-spinner" aria-label="Uploading images"/> : <Send size={17}/>}</button></div></form>
        </> : <div className="messages-thread-empty"><MessageCircle size={28}/><strong>Select a conversation</strong><span>Your messages will appear here.</span></div>}
      </section>
    </div>
    {messagePendingDelete && <div className="message-delete-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setMessagePendingDelete(null) }}>
      <section className="message-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="message-delete-title" aria-describedby="message-delete-description">
        <div className="message-delete-icon"><Trash2 size={19}/></div>
        <h2 id="message-delete-title">Delete message?</h2>
        <p id="message-delete-description">This message will be permanently removed from the conversation. This can’t be undone.</p>
        <div className="message-delete-actions">
          <button type="button" className="message-delete-cancel" onClick={() => setMessagePendingDelete(null)}>Cancel</button>
          <button type="button" className="message-delete-confirm" onClick={() => void confirmDeleteMessage()}>Delete</button>
        </div>
      </section>
    </div>}
  </section>
}
