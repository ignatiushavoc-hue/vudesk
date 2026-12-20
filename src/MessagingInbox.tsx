import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Ban, Check, ChevronDown, Flag, MessageCircle, Pencil, Reply, Search, Send, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'
import { signProfileAvatars } from './lib/profileMedia'

type Conversation = {
  id: string
  participant_one: string
  participant_two: string
  last_message_at: string | null
}
type Profile = { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null }
type Message = { id: string; conversation_id: string; sender_id: string; body: string; read_at: string | null; created_at: string; edited_at: string | null; reply_to_message_id: string | null }
type ReportTarget = { type: 'message'; message: Message } | { type: 'user'; userId: string }

const compareMessages = (a: Message, b: Message) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
const reportReasonLabels: Record<string, string> = {
  spam: 'Spam',
  scam_or_fraud: 'Scam or fraud',
  impersonation: 'Impersonation',
  stolen_or_infringing_work: 'Stolen or infringing work',
  harassment_or_abuse: 'Harassment or abuse',
  misleading_listing: 'Misleading listing',
  prohibited_content: 'Prohibited content',
  other: 'Other',
}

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
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false)
  const [latestMessages, setLatestMessages] = useState<Record<string, Message>>({})
  const [unreadConversationIds, setUnreadConversationIds] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialConversationId) return initialConversationId
    try {
      return window.localStorage.getItem(`vudesk:last-conversation:${userId}`)
    } catch {
      return null
    }
  })
  const [draft, setDraft] = useState('')
  const [replyingTo, setReplyingTo] = useState<Message | null>(null)
  const [messagePendingDelete, setMessagePendingDelete] = useState<Message | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [mobileActionMessageId, setMobileActionMessageId] = useState<string | null>(null)
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [reportReason, setReportReason] = useState('harassment_or_abuse')
  const [reportReasonOpen, setReportReasonOpen] = useState(false)
  const [reportDetails, setReportDetails] = useState('')
  const [submittingReport, setSubmittingReport] = useState(false)
  const [isOtherBlocked, setIsOtherBlocked] = useState(false)
  const [isBlockedPair, setIsBlockedPair] = useState(false)
  const [canSendMessages, setCanSendMessages] = useState(true)
  const [checkingSendPermission, setCheckingSendPermission] = useState(false)
  const [sendPermissionCheckFailed, setSendPermissionCheckFailed] = useState(false)
  const [blockBusy, setBlockBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!mobileActionMessageId) return
    const closeMenuOnOutsideClick = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && !target.closest('.message-touch-menu')) {
        setMobileActionMessageId(null)
      }
    }
    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
  }, [mobileActionMessageId])
  const [swipeReplyId, setSwipeReplyId] = useState<string | null>(null)
  const [swipeTargetMessageId, setSwipeTargetMessageId] = useState<string | null>(null)
  const [swipeOffset, setSwipeOffset] = useState(0)
  const touchHoldTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const messagesThreadRef = useRef<HTMLElement | null>(null)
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
  const inboxLoadRequestRef = useRef(0)
  const messageLoadRequestRef = useRef(0)
  const olderHistoryScrollRef = useRef<{ height: number; top: number } | null>(null)
  const [busy, setBusy] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!error && !notice) return
    const timeout = window.setTimeout(() => {
      setError('')
      setNotice('')
    }, 4000)
    return () => window.clearTimeout(timeout)
  }, [error, notice])

  useEffect(() => {
    if (!reportTarget && !messagePendingDelete) return
    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
    }
  }, [reportTarget, messagePendingDelete])

  useEffect(() => {
    document.documentElement.classList.add('messages-page-active')
    document.body.classList.add('messages-page-active')
    return () => {
      document.documentElement.classList.remove('messages-page-active')
      document.body.classList.remove('messages-page-active')
    }
  }, [])

  const selected = conversations.find(item => item.id === selectedId) ?? null
  const otherId = selected ? (selected.participant_one === userId ? selected.participant_two : selected.participant_one) : null
  const other = profiles.find(profile => profile.id === otherId)
  const orderedConversations = useMemo(() => conversations, [conversations])
  const [conversationQuery, setConversationQuery] = useState('')
  const visibleConversations = useMemo(() => {
    const query = conversationQuery.trim().toLocaleLowerCase()
    if (!query) return orderedConversations
    return orderedConversations.filter(conversation => {
      const personId = conversation.participant_one === userId ? conversation.participant_two : conversation.participant_one
      const person = profiles.find(profile => profile.id === personId)
      const latest = latestMessages[conversation.id]
      return [person?.display_name, person?.imvu_username, latest?.body].some(value => value?.toLocaleLowerCase().includes(query))
    })
  }, [conversationQuery, latestMessages, orderedConversations, profiles, userId])
  const conversationIdsKey = conversations.map(item => item.id).join('|')

  useEffect(() => {
    try {
      const storageKey = `vudesk:last-conversation:${userId}`
      if (selectedId) window.localStorage.setItem(storageKey, selectedId)
      else window.localStorage.removeItem(storageKey)
    } catch {
      // Messaging still works when browser storage is unavailable.
    }
  }, [selectedId, userId])

  useEffect(() => {
    setIsOtherBlocked(false)
    setIsBlockedPair(false)
    if (!supabase || !otherId || !selectedId) {
      setCanSendMessages(true)
      setCheckingSendPermission(false)
      setSendPermissionCheckFailed(false)
      return
    }
    let alive = true
    setCanSendMessages(false)
    setCheckingSendPermission(true)
    setSendPermissionCheckFailed(false)
    void Promise.all([
      supabase.from('user_blocks').select('blocked_id')
        .eq('blocker_id', userId).eq('blocked_id', otherId).maybeSingle(),
      supabase.rpc('vudesk_users_blocked', { p_user_one: userId, p_user_two: otherId }),
      supabase.rpc('vudesk_can_send_message', { p_conversation_id: selectedId }),
    ]).then(([ownBlock, pairBlock, sendPermission]) => {
      if (!alive) return
      setIsOtherBlocked(Boolean(ownBlock.data))
      setIsBlockedPair(Boolean(pairBlock.data))
      setCanSendMessages(!sendPermission.error && Boolean(sendPermission.data))
      setSendPermissionCheckFailed(Boolean(sendPermission.error))
      setCheckingSendPermission(false)
    }).catch(() => {
      if (!alive) return
      setCanSendMessages(false)
      setCheckingSendPermission(false)
      setSendPermissionCheckFailed(true)
      setError('Could not verify messaging permissions. Refresh and try again.')
    })
    return () => { alive = false }
  }, [userId, otherId, selectedId])

  function openReport(target: ReportTarget) {
    setReportTarget(target)
    setReportReason('harassment_or_abuse')
    setReportReasonOpen(false)
    setReportDetails('')
    setMobileActionMessageId(null)
    setError('')
    setNotice('')
  }

  async function submitReport(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || !reportTarget || submittingReport) return
    setSubmittingReport(true)
    setError('')
    const payload = reportTarget.type === 'message'
      ? { reporter_id: userId, target_type: 'message', target_id: reportTarget.message.id, reason: reportReason, details: reportDetails.trim() || null }
      : { reporter_id: userId, target_type: 'user', target_id: reportTarget.userId, reason: reportReason, details: reportDetails.trim() || null }
    const { error: reportError } = await supabase.from('reports').insert(payload)
    if (reportError) {
      setError(reportError.message.includes('already reported') ? 'You have already reported this recently.' : reportError.message.includes('Report limit') ? 'You have reached the report limit. Try again later.' : 'Your report could not be submitted. Please try again.')
    } else {
      setReportTarget(null)
      setReportDetails('')
      setNotice('Report submitted. It has been saved for moderation review.')
    }
    setSubmittingReport(false)
  }

  async function toggleBlockOther() {
    if (!supabase || !otherId || blockBusy) return
    setBlockBusy(true)
    setError('')
    const result = isOtherBlocked
      ? await supabase.from('user_blocks').delete().eq('blocker_id', userId).eq('blocked_id', otherId)
      : await supabase.from('user_blocks').insert({ blocker_id: userId, blocked_id: otherId })
    if (result.error) {
      setError('This account could not be updated. Please try again.')
    } else {
      setIsOtherBlocked(!isOtherBlocked)
      const [{ data: pairBlocked }, { data: sendPermission, error: permissionError }] = await Promise.all([
        supabase.rpc('vudesk_users_blocked', { p_user_one: userId, p_user_two: otherId }),
        supabase.rpc('vudesk_can_send_message', { p_conversation_id: selectedId }),
      ])
      setIsBlockedPair(Boolean(pairBlocked))
      setCanSendMessages(!permissionError && Boolean(sendPermission))
      setSendPermissionCheckFailed(Boolean(permissionError))
      setNotice(isOtherBlocked ? 'This account has been unblocked.' : 'This account has been blocked. You can unblock them from this conversation.')
      if (!isOtherBlocked) broadcastTyping(false)
    }
    setBlockBusy(false)
  }

  function broadcastTyping(isTyping: boolean) {
    if (isBlockedPair || !canSendMessages) return
    const payload = { userId, isTyping }
    void channelRef.current?.send({ type: 'broadcast', event: 'typing', payload })
    if (selectedId) void typingChannelsRef.current[selectedId]?.send({ type: 'broadcast', event: 'typing', payload })
  }

  async function loadInbox() {
    const requestId = ++inboxLoadRequestRef.current
    const client = supabase
    if (!client) { setError('Messaging is unavailable.'); setBusy(false); return }
    const { data, error: loadError } = await client.from('conversations')
      .select('id,participant_one,participant_two,last_message_at,conversation_messages(id,conversation_id,sender_id,body,read_at,created_at,edited_at,reply_to_message_id)')
      .or(`participant_one.eq.${userId},participant_two.eq.${userId}`)
      .order('last_message_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false, referencedTable: 'conversation_messages' })
      .limit(1, { referencedTable: 'conversation_messages' })
    if (requestId !== inboxLoadRequestRef.current) return
    if (loadError) { setError('Your inbox could not be loaded.'); setBusy(false); return }
    const rows = (data ?? []) as (Conversation & { conversation_messages?: Message[] })[]
    setConversations(rows.map(row => ({ id: row.id, participant_one: row.participant_one, participant_two: row.participant_two, last_message_at: row.last_message_at })))
    const conversationIds = rows.map(row => row.id)
    const ids = [...new Set(rows.flatMap(row => [row.participant_one, row.participant_two]))]
    const [unreadResult, profileResult] = await Promise.all([
      conversationIds.length
        ? client.from('conversation_messages').select('conversation_id')
            .in('conversation_id', conversationIds).neq('sender_id', userId).is('read_at', null)
        : Promise.resolve({ data: [], error: null } as any),
      ids.length
        ? client.from('profiles').select('id,display_name,imvu_username,avatar_url').in('id', ids)
        : Promise.resolve({ data: [], error: null } as any),
    ])
    if (requestId !== inboxLoadRequestRef.current) return
    const latest: Record<string, Message> = {}
    rows.forEach(row => {
      const message = row.conversation_messages?.[0]
      if (message) latest[row.id] = message
    })
    setLatestMessages(latest)
    const unreadRows = (unreadResult.data ?? []) as { conversation_id: string }[]
    setUnreadConversationIds([...new Set(unreadRows.map((row: { conversation_id: string }) => row.conversation_id))])
    const signedProfiles = await signProfileAvatars((profileResult.data ?? []) as Profile[])
    if (requestId !== inboxLoadRequestRef.current) return
    setProfiles(signedProfiles)
    setSelectedId(current => current && rows.some(row => row.id === current) ? current : (initialConversationId && rows.some(row => row.id === initialConversationId) ? initialConversationId : null))
    setBusy(false)
  }

  async function loadMessages(conversationId: string) {
    const requestId = ++messageLoadRequestRef.current
    if (!supabase) return
    const { data, error: messageError } = await supabase.from('conversation_messages')
      .select('id,conversation_id,sender_id,body,read_at,created_at,edited_at,reply_to_message_id')
      .eq('conversation_id', conversationId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200)
    if (requestId !== messageLoadRequestRef.current) return
    if (messageError) { setError('Messages could not be loaded.'); return }
    const rows = ((data ?? []) as Message[]).reverse()
    setHasOlderMessages((data ?? []).length === 200)
    setMessages(current => {
      const older = current.filter(message => message.conversation_id === conversationId && rows[0] && (message.created_at < rows[0].created_at || (message.created_at === rows[0].created_at && message.id < rows[0].id)))
      const merged = new Map([...older, ...rows].map(message => [message.id, message]))
      return [...merged.values()].sort(compareMessages)
    })
    const unreadIds = rows.filter(message => message.sender_id !== userId && !message.read_at).map(message => message.id)
    if (unreadIds.length) {
      const readAt = new Date().toISOString()
      await supabase.from('conversation_messages').update({ read_at: readAt }).in('id', unreadIds)
      if (requestId !== messageLoadRequestRef.current) return
      setMessages(current => current.map(message => unreadIds.includes(message.id) ? { ...message, read_at: readAt } : message))
      setUnreadConversationIds(current => current.filter(id => id !== conversationId))
    }
  }

  async function loadOlderMessages() {
    if (!supabase || !selectedId || loadingOlderMessages || !hasOlderMessages) return
    const current = messages.filter(message => message.conversation_id === selectedId)
    const oldest = current[0]
    if (!oldest) return
    const history = historyRef.current
    if (history) olderHistoryScrollRef.current = { height: history.scrollHeight, top: history.scrollTop }
    setLoadingOlderMessages(true)
    const requestId = ++messageLoadRequestRef.current
    const { data, error: olderError } = await supabase.from('conversation_messages')
      .select('id,conversation_id,sender_id,body,read_at,created_at,edited_at,reply_to_message_id')
      .eq('conversation_id', selectedId)
      .or(`created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(200)
    if (requestId !== messageLoadRequestRef.current) { setLoadingOlderMessages(false); return }
    if (olderError) {
      setError('Older messages could not be loaded.')
      setLoadingOlderMessages(false)
      olderHistoryScrollRef.current = null
      return
    }
    const olderRows = ((data ?? []) as Message[]).reverse()
    setHasOlderMessages((data ?? []).length === 200)
    setMessages(currentRows => {
      const merged = new Map([...olderRows, ...currentRows].map(message => [message.id, message]))
      return [...merged.values()].sort(compareMessages)
    })
    setLoadingOlderMessages(false)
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
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') refreshInbox() }
    const interval = window.setInterval(refreshWhenVisible, 30000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      alive = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages', filter: `conversation_id=eq.${selectedId}` }, () => { void loadMessages(selectedId) })
      .subscribe()
    channelRef.current = channel
    const refreshMessagesWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadMessages(selectedId)
    }
    const interval = window.setInterval(refreshMessagesWhenVisible, 5000)
    document.addEventListener('visibilitychange', refreshMessagesWhenVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshMessagesWhenVisible)
      if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
      if (typingReceiveTimer.current) window.clearTimeout(typingReceiveTimer.current)
      channelRef.current = null
      if (channel) void supabase?.removeChannel(channel)
    }
  }, [selectedId, userId])
  useEffect(() => {
    if (initialConversationId && conversations.some(item => item.id === initialConversationId)) setSelectedId(initialConversationId)
  }, [initialConversationId, conversations])

  useLayoutEffect(() => {
    const pending = olderHistoryScrollRef.current
    const history = historyRef.current
    if (!pending || !history) return
    history.scrollTop = pending.top + (history.scrollHeight - pending.height)
    olderHistoryScrollRef.current = null
  }, [messages])

  useLayoutEffect(() => {
    const history = historyRef.current
    const conversationChanged = previousSelectedIdRef.current !== selectedId
    previousSelectedIdRef.current = selectedId
    if (history && (conversationChanged || historyAtBottomRef.current || history.dataset.initialPositioned !== 'true')) {
      history.scrollTop = history.scrollHeight
      history.dataset.initialPositioned = 'true'
      historyAtBottomRef.current = true
    }
  }, [messages, selectedId, selected?.id])

  async function deleteMessage(message: Message) {
    if (!supabase || message.sender_id !== userId) return
    setMessagePendingDelete(message)
  }

  async function confirmDeleteMessage() {
    const message = messagePendingDelete
    if (!supabase || !message || message.sender_id !== userId) return
    setMessagePendingDelete(null)
    setError('')
    const { error: deleteError } = await supabase.from('conversation_messages').delete().eq('id', message.id)
    if (deleteError) {
      setError('This message could not be deleted. Please try again.')
      return
    }
    setMessages(current => current.filter(item => item.id !== message.id && item.reply_to_message_id !== message.id))
    if (replyingTo?.id === message.id) setReplyingTo(null)
    await loadMessages(message.conversation_id)
    await loadInbox()
  }

  function startEditingMessage(message: Message) {
    if (message.sender_id !== userId) return
    setEditingMessageId(message.id)
    setEditDraft(message.body)
    setMobileActionMessageId(null)
    setError('')
  }

  function cancelEditingMessage() {
    setEditingMessageId(null)
    setEditDraft('')
    setSavingEdit(false)
  }

  async function saveEditedMessage(message: Message) {
    const body = editDraft.trim()
    if (!supabase || message.sender_id !== userId || !body || body.length > 5000 || savingEdit) return
    if (body === message.body) { cancelEditingMessage(); return }
    setSavingEdit(true)
    setError('')
    const { data, error: updateError } = await supabase.from('conversation_messages')
      .update({ body })
      .eq('id', message.id)
      .eq('sender_id', userId)
      .select('id,conversation_id,sender_id,body,read_at,created_at,edited_at,reply_to_message_id')
      .maybeSingle()
    if (updateError || !data) {
      setError(updateError?.message || 'The database did not return the updated message. Check the message permissions and try again.')
      setSavingEdit(false)
      return
    }
    setMessages(current => current.map(item => item.id === message.id ? data as Message : item))
    cancelEditingMessage()
    await loadInbox()
  }

  function jumpToMessage(messageId: string) {
    const target = messageRefs.current[messageId]
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.classList.add('message-bubble-highlight')
    window.setTimeout(() => target.classList.remove('message-bubble-highlight'), 1100)
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!supabase || !selectedId || !body || sending) return

    const conversationId = selectedId
    const replyToMessageId = replyingTo?.id ?? null
    const optimisticId = crypto.randomUUID()
    const optimisticMessage: Message = {
      id: optimisticId,
      conversation_id: conversationId,
      sender_id: userId,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
      edited_at: null,
      reply_to_message_id: replyToMessageId,
    }

    setSending(true)
    setError('')
    setSendPermissionCheckFailed(false)
    setMessages(current => [...current, optimisticMessage].sort(compareMessages))
    setDraft('')
    setReplyingTo(null)
    if (composerRef.current) composerRef.current.style.height = '42px'
    if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
    broadcastTyping(false)

    // The INSERT policy performs the authoritative block/account/participant check.
    // Avoid a separate permission RPC before every message.
    const { data, error: sendError } = await supabase.from('conversation_messages').insert({
      id: optimisticId,
      conversation_id: conversationId,
      sender_id: userId,
      body,
      reply_to_message_id: replyToMessageId,
    }).select('id,conversation_id,sender_id,body,read_at,created_at,edited_at,reply_to_message_id').single()

    if (sendError || !data) {
      setMessages(current => current.filter(message => message.id !== optimisticId))
      setDraft(body)
      setReplyingTo(replyToMessageId ? messages.find(message => message.id === replyToMessageId) ?? null : null)
      setError(sendError?.code === '42501'
        ? 'Messaging is unavailable because this conversation is blocked or no longer available.'
        : 'Your message could not be sent. Please try again.')
      if (sendError?.code === '42501') {
        const { data: blockedNow } = await supabase.rpc('vudesk_users_blocked', { p_user_one: userId, p_user_two: otherId })
        setIsBlockedPair(Boolean(blockedNow))
        setCanSendMessages(false)
      }
    } else {
      const sentMessage = data as Message
      setMessages(current => current.map(message => message.id === optimisticId ? sentMessage : message)
        .sort(compareMessages))
      void loadInbox()
    }
    setSending(false)
  }

  return <section className="messages-page">
    <header className="messages-page-heading">
      <div><span>YOUR WORKSPACE</span><h1>Messages</h1><p>Conversations about your projects and applications.</p></div>
      <div className="messages-page-count"><strong>{conversations.length}</strong><span>{conversations.length === 1 ? 'conversation' : 'conversations'}</span></div>
    </header>
    <div className="messages-layout">
      <aside className={selectedId ? 'messages-sidebar has-selection' : 'messages-sidebar'}>
        <div className="messages-sidebar-title">Messages <span>{conversations.length}</span></div>
        <label className="messages-search"><Search size={16}/><input type="search" value={conversationQuery} onChange={event => setConversationQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations"/></label>
        {busy ? <p className="messages-empty">Loading conversations…</p> : orderedConversations.length === 0 ? <div className="messages-empty"><MessageCircle size={22}/><strong>Start a conversation</strong><span>Open an application and choose Message applicant or Message poster. Your conversation will appear here.</span></div> : visibleConversations.length === 0 ? <div className="messages-empty"><Search size={20}/><strong>No matching conversations</strong><span>Try another name or search term.</span></div> :
          visibleConversations.map(conversation => {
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
      <section ref={messagesThreadRef} className={selectedId ? 'messages-thread selected' : 'messages-thread'}>
        {(error || notice) && <div className="messages-inline-feedback" aria-live="polite">{error && <p className="messages-inline-error" role="alert">{error}</p>}{notice && <p className="messages-inline-notice" role="status">{notice}</p>}</div>}
        {selected ? <>
          <header className="messages-thread-header"><button className="messages-back" onClick={() => setSelectedId(null)} aria-label="Back to inbox"><ArrowLeft size={18}/></button>{other?.avatar_url ? <img src={other.avatar_url} alt=""/> : <span className="message-avatar">{(other?.display_name || 'U').slice(0,1).toUpperCase()}</span>}<div className="messages-thread-person"><strong>{other?.display_name || (!canSendMessages && !isBlockedPair && !checkingSendPermission ? 'Account unavailable' : 'VUDesk member')}</strong><small>{other?.imvu_username ? '@' + other.imvu_username : !canSendMessages && !isBlockedPair && !checkingSendPermission ? 'This account is hidden or deleted' : '@username'}</small>{otherIsTyping && <small className="messages-typing-indicator">Typing…</small>}</div>{(other || canSendMessages || isBlockedPair) && <div className="messages-thread-actions"><button type="button" aria-label="Report user" title="Report user" onClick={() => otherId && openReport({ type:'user', userId:otherId })}><Flag size={14}/>Report</button><button type="button" aria-label={isOtherBlocked ? 'Unblock user' : 'Block user'} title={isOtherBlocked ? 'Unblock user' : 'Block user'} className={isOtherBlocked ? 'is-blocked' : ''} onClick={() => void toggleBlockOther()} disabled={blockBusy}><Ban size={14}/>{blockBusy ? 'Please wait…' : isOtherBlocked ? 'Unblock' : 'Block'}</button></div>}</header>
          <div className="messages-history" ref={historyRef} onScroll={event => {
            const element = event.currentTarget
            historyAtBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80
          }}>{hasOlderMessages && <button type="button" className="outline-button messages-load-older" onClick={() => void loadOlderMessages()} disabled={loadingOlderMessages}>{loadingOlderMessages ? 'Loading older messages…' : 'Load older messages'}</button>}{messages.length ? messages.map((message, messageIndex) => {
            const previousMessage = messages[messageIndex - 1]
            const nextMessage = messages[messageIndex + 1]
            const sameSenderAsPrevious = previousMessage?.sender_id === message.sender_id
            const sameSenderAsNext = nextMessage?.sender_id === message.sender_id
            const parent = message.reply_to_message_id ? messages.find(item => item.id === message.reply_to_message_id) : null
            return <div key={message.id} ref={node => { messageRefs.current[message.id] = node }} className={`message-bubble${message.sender_id === userId ? ' mine' : ''}${sameSenderAsPrevious ? ' group-continuation' : ' group-start'}${sameSenderAsNext ? ' group-continues' : ' group-end'}${mobileActionMessageId === message.id ? ' has-touch-menu' : ''}${swipeReplyId === message.id ? ' swipe-reply-triggered' : ''}`} style={{ '--swipe-offset': swipeTargetMessageId === message.id ? `${swipeOffset}px` : '0px', '--swipe-progress': swipeTargetMessageId === message.id ? Math.min(1, swipeOffset / 76) : 0 } as React.CSSProperties}
              onContextMenu={event => { event.preventDefault(); setMobileActionMessageId(current => current === message.id ? null : message.id) }}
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
              {parent && <button type="button" className="message-reply-preview" onClick={() => jumpToMessage(parent.id)}><strong>{parent.sender_id === userId ? 'You' : other?.display_name || 'Member'}</strong><span>{parent.body}</span></button>}
              {editingMessageId === message.id ? <div className="message-edit-form"><textarea value={editDraft} maxLength={5000} autoFocus aria-label="Edit message" onChange={event => setEditDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); cancelEditingMessage() } else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void saveEditedMessage(message) } }}/><div><span>Enter to save · Shift+Enter for a new line</span><button type="button" onClick={cancelEditingMessage} disabled={savingEdit}>Cancel</button><button type="button" className="save" onClick={() => void saveEditedMessage(message)} disabled={!editDraft.trim() || savingEdit}>{savingEdit ? 'Saving…' : 'Save'}</button></div></div> : message.body && <p>{message.body.split(/(\s+)/).map((part, index) => part.startsWith('https://') || part.startsWith('http://') ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part)}</p>}
              <div className="message-bubble-footer"><small>{new Date(message.created_at).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })}{message.edited_at && <span className="message-edited-label"> · Edited</span>}</small><div className="message-actions"><button type="button" aria-label="Reply to message" title="Reply" onClick={() => setReplyingTo(message)}><Reply size={14}/></button>{message.sender_id === userId && <><button type="button" aria-label="Edit message" title="Edit message" onClick={() => startEditingMessage(message)}><Pencil size={14}/></button><button type="button" aria-label="Delete message" title="Delete message" onClick={() => void deleteMessage(message)}><Trash2 size={14}/></button></>}</div></div>
              {mobileActionMessageId === message.id && <div className="message-touch-menu" role="menu" aria-label="Message actions">
                <button type="button" role="menuitem" onClick={() => { setReplyingTo(message); setMobileActionMessageId(null) }}><Reply size={14}/>Reply</button>
                {message.sender_id === userId ? <><button type="button" role="menuitem" onClick={() => startEditingMessage(message)}><Pencil size={14}/>Edit</button><button type="button" role="menuitem" className="delete" onClick={() => { setMobileActionMessageId(null); void deleteMessage(message) }}><Trash2 size={14}/>Delete</button></> : <button type="button" role="menuitem" className="report" onClick={() => openReport({ type:'message', message })}><Flag size={14}/>Report</button>}
              </div>}
            </div>
          }) : <div className="messages-empty">Start the conversation.</div>}</div>
          {isBlockedPair && <div className="messages-blocked-notice">Messaging is unavailable because one of you has blocked the other.</div>}{!isBlockedPair && !checkingSendPermission && !canSendMessages && <div className="messages-blocked-notice">{sendPermissionCheckFailed ? 'Could not verify messaging permissions. Refresh to try again.' : 'Messaging is unavailable because this account is hidden or deleted.'}</div>}<form className="messages-composer" onSubmit={sendMessage}>{replyingTo && <div className="messages-replying-to"><div><strong>Replying to {replyingTo.sender_id === userId ? 'yourself' : other?.display_name || 'member'}</strong><span>{replyingTo.body}</span></div><button type="button" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}><X size={16}/></button></div>}<div className="messages-composer-field"><textarea ref={composerRef} value={draft} disabled={isBlockedPair || checkingSendPermission || !canSendMessages} onChange={event => {
            const value = event.target.value
            setDraft(value)
            event.currentTarget.style.height = '42px'
            event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 140)}px`
            broadcastTyping(Boolean(value.trim()))
            if (typingSendTimer.current) window.clearTimeout(typingSendTimer.current)
            if (value.trim()) typingSendTimer.current = window.setTimeout(() => {
              broadcastTyping(false)
            }, 1300)
          }} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder="Write a message…" maxLength={5000} rows={1} aria-label="Write a message"/><button className="post-button messages-send-button" type="submit" aria-label="Send message" title="Send message" disabled={!draft.trim() || sending || isBlockedPair || checkingSendPermission || !canSendMessages}><Send size={17}/></button></div></form>
        </> : <div className="messages-thread-empty"><MessageCircle size={28}/><strong>Select a conversation</strong><span>Your messages will appear here.</span></div>}
    {reportTarget && <div className="message-delete-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !submittingReport) setReportTarget(null) }}>
      <form className="message-delete-dialog message-report-dialog" role="dialog" aria-modal="true" aria-labelledby="message-report-title" onSubmit={submitReport}>
        <div className="message-delete-icon"><Flag size={19}/></div>
        <h2 id="message-report-title">{reportTarget.type === 'message' ? 'Report message' : 'Report account'}</h2>
        <p>{reportTarget.type === 'message' ? 'Tell us why this message should be reviewed. The message will be included with your report.' : 'Tell us why this account should be reviewed.'}</p>
        {reportTarget.type === 'message' && <blockquote className="message-report-quote">{reportTarget.message.body}</blockquote>}
        <label className="message-report-label" id="message-report-reason-label">Reason</label>
        <div className="message-report-select">
          <button type="button" id="message-report-reason" className="message-report-select-trigger" aria-labelledby="message-report-reason-label" aria-haspopup="listbox" aria-expanded={reportReasonOpen} onClick={() => setReportReasonOpen(open => !open)}>
            <span>{reportReasonLabels[reportReason] ?? 'Select a reason'}</span>
            <ChevronDown size={16} className={reportReasonOpen ? 'is-open' : ''}/>
          </button>
          {reportReasonOpen && <div className="message-report-select-options" role="listbox" aria-labelledby="message-report-reason-label">
            {[
              ['spam','Spam'],['scam_or_fraud','Scam or fraud'],['impersonation','Impersonation'],['stolen_or_infringing_work','Stolen or infringing work'],['harassment_or_abuse','Harassment or abuse'],['misleading_listing','Misleading listing'],['prohibited_content','Prohibited content'],['other','Other'],
            ].map(([value,label]) => <button type="button" role="option" aria-selected={reportReason === value} className={reportReason === value ? 'selected' : ''} key={value} onClick={() => { setReportReason(value); setReportReasonOpen(false) }}><span>{label}</span>{reportReason === value && <Check size={15}/>}</button>)}
          </div>}
        </div>
        <label className="message-report-label" htmlFor="message-report-details">Additional details <span>Optional</span></label>
        <textarea id="message-report-details" value={reportDetails} onChange={event => setReportDetails(event.target.value)} maxLength={2000} rows={3} placeholder="Add context that may help us review this report."/>
        <div className="message-delete-actions"><button type="button" className="message-delete-cancel" onClick={() => setReportTarget(null)} disabled={submittingReport}>Cancel</button><button type="submit" className="message-delete-confirm" disabled={submittingReport}>{submittingReport ? 'Submitting…' : 'Submit report'}</button></div>
      </form>
    </div>}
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
    </div>
  </section>
}
