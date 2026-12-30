import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  Bot,
  Camera,
  ChevronRight,
  Eye,
  Flame,
  Heart,
  MessageCircle,
  Minimize2,
  Maximize2,
  RefreshCw,
  Send,
  Sparkles,
  X,
  Plus,
  Trash2,
  MoreHorizontal,
  MessageSquare,
  Headphones,
  ShieldAlert,
} from 'lucide-react'
import { Dropdown, Modal, message as antMessage } from 'antd'
import axiosInstance from '@/shared/api/axios'
import { useAuthStore } from '@/shared/stores/auth.store'
import { chatboxApi, ChatSessionItem, ChatMode, HandoffCategory } from '@/features/assistant/api/chatbox.api'
import { useChatSocket } from '@/features/assistant/hooks/useChatSocket'
import { isEnglishLang, localizeChatMessage, localizeChatSessionTitle } from '@/shared/i18n/backend-i18n'
import type { Frame } from '@/shared/types/capture.types'
import './AiFrameAssistant.css'

type AssistantFrame = Frame & {
  width?: number
  height?: number
  usage_count?: number
}

type AssistantPost = {
  id: string
  status?: 'published' | 'hidden'
  cover_image_url?: string
  caption?: string | null
  likes_count?: number
  views_count?: number
  comments_count?: number
  account?: {
    username?: string
    full_name?: string
    customer?: { fullName?: string | null; full_name?: string | null } | null
  } | null
}

type AssistantData = {
  frames: AssistantFrame[]
  posts: AssistantPost[]
  frameError: boolean
  postError: boolean
}

type PostMetric = 'likes_count' | 'views_count' | 'comments_count'

type AssistantMessage = {
  id: string
  role: 'assistant' | 'user' | 'system' | 'admin'
  text: string
  textKey?: string
  frames?: AssistantFrame[]
  posts?: AssistantPost[]
  metric?: PostMetric
  postRankings?: { metric: PostMetric; posts: AssistantPost[] }[]
  note?: string
  metadata?: Record<string, any> | null
}

const QUICK_PROMPTS = [
  { labelKey: 'aiAssistant.quickPrompts.solo4Label', icon: Camera, promptKey: 'aiAssistant.quickPrompts.solo4Prompt' },
  { labelKey: 'aiAssistant.quickPrompts.grid6Label', icon: Sparkles, promptKey: 'aiAssistant.quickPrompts.grid6Prompt' },
  { labelKey: 'aiAssistant.quickPrompts.mostLikedLabel', icon: Heart, promptKey: 'aiAssistant.quickPrompts.mostLikedPrompt' },
  { labelKey: 'aiAssistant.quickPrompts.mostUsedLabel', icon: Flame, promptKey: 'aiAssistant.quickPrompts.mostUsedPrompt' },
]

function normalizeText(value: string) {
  return value
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
}

function makeMessage(message: Omit<AssistantMessage, 'id'>): AssistantMessage {
  return { ...message, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }
}

function getFrameSlots(frame: AssistantFrame) {
  return frame.layout_config?.slots?.length ?? 0
}

function getPostAuthor(post: AssistantPost, fallbackAuthor: string) {
  return post.account?.customer?.fullName
    || post.account?.customer?.full_name
    || post.account?.full_name
    || post.account?.username
    || fallbackAuthor
}

function formatCount(value?: number, language = 'vi') {
  return new Intl.NumberFormat(language.toLowerCase().startsWith('en') ? 'en-US' : 'vi-VN').format(value ?? 0);
}

function renderInlineText(text: string) {
  const cleaned = text.replace(/<br\s*\/?>/gi, ' ').replace(/<\/?b>/gi, '**');
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function FormattedAiBubble({ text }: { text: string }) {
  const { t } = useTranslation()
  const rawLines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let currentList: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (currentList.length > 0) {
      blocks.push(
        <ul className="ai-bubble-list" key={`${keyPrefix}-list-${blocks.length}`}>
          {currentList.map((item, i) => (
            <li key={i} className="ai-bubble-list-item">
              <span className="ai-bullet-dot">•</span>
              <span>{renderInlineText(item)}</span>
            </li>
          ))}
        </ul>
      );
      currentList = [];
    }
  };

  rawLines.forEach((rawLine, lineIdx) => {
    let line = rawLine.trim();

    // Bỏ qua dòng phân cách bảng markdown |---|---|
    if (/^\|[\s\-:|]+\|$/.test(line)) {
      return;
    }

    // Xử lý dòng bảng thô (| Slot | Pose | ... |)
    if (line.startsWith('|') && line.endsWith('|')) {
      flushList(`line-${lineIdx}`);
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);

      // Bỏ qua header bảng
      if (cells.some((c) => /slot|pose|h\u01b0\u1edbng d\u1eabn|th\u1eddi gian|guide|duration|time/i.test(c))) {
        return;
      }

      if (cells.length >= 2) {
        const titleCell = cells[0];
        const detailCell = cells.slice(1).join(' · ');
        blocks.push(
          <div className="ai-shot-card" key={`table-row-${lineIdx}`}>
            <div className="ai-shot-title">
              📸 {renderInlineText(titleCell)}
            </div>
            <div className="ai-shot-desc">
              {renderInlineText(detailCell)}
            </div>
          </div>
        );
        return;
      }
    }

    if (!line) {
      flushList(`line-${lineIdx}`);
      return;
    }

    // Tiêu đề (### hoặc ##)
    if (line.startsWith('###') || line.startsWith('##') || line.startsWith('#')) {
      flushList(`line-${lineIdx}`);
      const cleanHeading = line.replace(/^#+\s*/, '');
      blocks.push(
        <h4 className="ai-heading-block" key={`h-${lineIdx}`}>
          <Sparkles size={13} className="ai-heading-icon" />
          <span>{renderInlineText(cleanHeading)}</span>
        </h4>
      );
      return;
    }

    // Thẻ Shot
    if (/^(?:📸\s*)?Shot\s*\d+/i.test(line) || /^[1-8]️⃣/i.test(line)) {
      flushList(`line-${lineIdx}`);
      blocks.push(
        <div className="ai-shot-card" key={`shot-${lineIdx}`}>
          <div className="ai-shot-title">
            <span>{renderInlineText(line)}</span>
          </div>
        </div>
      );
      return;
    }

    // Mẹo / Tip callout
    if (/^(?:💡|\*|\-)?\s*(?:m\u1eb9o|tip|l\u01b0u \u00fd|note):/i.test(line)) {
      flushList(`line-${lineIdx}`);
      blocks.push(
        <div className="ai-tip-box" key={`tip-${lineIdx}`}>
          <span className="ai-tip-badge">{t('aiAssistant.tipBadge')}</span>
          <span>{renderInlineText(line.replace(/^(?:💡|\*|\-)?\s*(?:m\u1eb9o|tip|l\u01b0u \u00fd|note):\s*/i, ''))}</span>
        </div>
      );
      return;
    }

    // Gạch đầu dòng: - hoặc • hoặc *
    if (/^[-*•]\s+/.test(line)) {
      const cleanItem = line.replace(/^[-*•]\s+/, '');
      currentList.push(cleanItem);
      return;
    }

    // Đoạn văn thông thường
    flushList(`line-${lineIdx}`);
    blocks.push(
      <p className="ai-bubble-paragraph" key={`p-${lineIdx}`}>
        {renderInlineText(line)}
      </p>
    );
  });

  flushList('end');

  return <div className="ai-formatted-text">{blocks}</div>;
}

export default function AiFrameAssistant() {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const [isOpen, setIsOpen] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [sessions, setSessions] = useState<ChatSessionItem[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [currentMode, setCurrentMode] = useState<ChatMode>('ai')
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false)
  const [data, setData] = useState<AssistantData>({ frames: [], posts: [], frameError: false, postError: false })
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    makeMessage({
      role: 'assistant',
      textKey: 'aiAssistant.welcomeFull',
      text: t('aiAssistant.welcomeFull'),
    }),
  ])
  const didLoad = useRef(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Realtime Socket
  const { onMessage, onSessionUpdated } = useChatSocket(currentSessionId || undefined)

  useEffect(() => {
    const unsubMsg = onMessage((msg) => {
      if (msg.sessionId === currentSessionId) {
        setMessages((prev) => {
          // 1. Đã có tin nhắn này theo id từ database
          if (prev.some((m) => m.id === msg.id)) return prev;

          // 2. Nếu là tin nhắn của User gửi từ client này (đang mang id tạm thời)
          if (msg.role === 'user') {
            const tempIdx = prev.findIndex(
              (m) => m.role === 'user' && m.text === msg.content && m.id.startsWith('client-user-')
            );
            if (tempIdx !== -1) {
              const next = [...prev];
              next[tempIdx] = {
                id: msg.id,
                role: msg.role,
                text: msg.content,
                metadata: msg.metadata,
              };
              return next;
            }
          }

          // 3. Nếu là tin nhắn của Assistant có cùng nội dung đã hiển thị
          if (msg.role === 'assistant') {
            if (prev.some((m) => m.role === 'assistant' && (m.id === msg.id || m.text === msg.content))) {
              return prev;
            }
          }

          return [
            ...prev,
            {
              id: msg.id,
              role: msg.role,
              text: msg.content,
              metadata: msg.metadata,
            },
          ];
        });
      }
    });

    const unsubSessionUpdated = onSessionUpdated((s) => {
      if (s.id === currentSessionId) {
        setCurrentMode(s.mode);
      }
    });

    return () => {
      unsubMsg();
      unsubSessionUpdated();
    };
  }, [currentSessionId, onMessage, onSessionUpdated]);

  async function handleRequestHandoff(category?: HandoffCategory, reason?: string) {
    let sid = currentSessionId;
    if (!sid) {
      if (isAuthenticated) {
        try {
          const newSession = await chatboxApi.createSession(
            t('aiAssistant.handoffSessionTitle'),
            undefined,
            isEn ? 'en' : 'vi',
          );
          setSessions((prev) => [newSession, ...prev]);
          setCurrentSessionId(newSession.id);
          sid = newSession.id;
        } catch (e) {
          antMessage.error(t('aiAssistant.createSessionError'));
          return;
        }
      } else {
        antMessage.warning(t('aiAssistant.loginToContactAdmin'));
        navigate('/login');
        return;
      }
    }

    try {
      setIsLoading(true);
      await chatboxApi.requestHandoff(
        sid,
        category || 'other',
        reason || t('aiAssistant.handoffDefaultReason'),
        undefined,
        isEn ? 'en' : 'vi',
      );
      setCurrentMode('waiting_admin');
      antMessage.success(t('aiAssistant.handoffSuccess'));
    } catch (e) {
      antMessage.error(t('aiAssistant.handoffError'));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCancelHandoff() {
    if (!currentSessionId) return;
    try {
      setIsLoading(true);
      await chatboxApi.cancelHandoff(currentSessionId);
      setCurrentMode('ai');
      antMessage.info(t('aiAssistant.cancelHandoffInfo'));
    } catch (e) {
      antMessage.error(t('aiAssistant.cancelHandoffError'));
    } finally {
      setIsLoading(false);
    }
  }

  async function loadSessions() {
    if (!isAuthenticated) return
    try {
      const sessionList = await chatboxApi.getSessions()
      setSessions(sessionList)
      if (sessionList.length > 0 && !currentSessionId) {
        await selectSession(sessionList[0].id)
      }
    } catch (e) {
      console.error('Lỗi tải danh sách phiên chat:', e)
    }
  }

  async function selectSession(sessionId: string) {
    setCurrentSessionId(sessionId)
    setIsLoading(true)
    try {
      const sessionData = await chatboxApi.getSession(sessionId)
      if (sessionData) {
        setCurrentMode(sessionData.mode || 'ai')
      }
      if (sessionData && sessionData.messages && sessionData.messages.length > 0) {
        const loaded: AssistantMessage[] = sessionData.messages.map((m) => ({
          id: m.id,
          role: m.role,
          text: m.content,
          ...(m.metadata || {}),
        }))
        setMessages(loaded)
      } else {
        setMessages([
          makeMessage({
            role: 'assistant',
            textKey: 'aiAssistant.welcomeShort',
            text: t('aiAssistant.welcomeShort'),
          }),
        ])
      }
    } catch (e) {
      console.error('Lỗi khi mở phiên chat:', e)
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCreateNewSession() {
    if (isAuthenticated) {
      try {
        const newSession = await chatboxApi.createSession(
          t('aiAssistant.newSessionTitle'),
          undefined,
          isEn ? 'en' : 'vi',
        )
        setSessions((prev) => [newSession, ...prev])
        setCurrentSessionId(newSession.id)
      } catch (e) {
        console.error('Lỗi tạo phiên mới:', e)
      }
    } else {
      setCurrentSessionId(null)
    }
    setMessages([
      makeMessage({
        role: 'assistant',
        textKey: 'aiAssistant.welcomeFull',
        text: t('aiAssistant.welcomeFull'),
      }),
    ])
  }

  function closeHistoryOnMobile() {
    if (window.matchMedia('(max-width: 560px)').matches) {
      setIsExpanded(false)
    }
  }

  async function handleDeleteSingleSession(e: React.MouseEvent, sessionId: string) {
    e.stopPropagation()
    try {
      await chatboxApi.deleteSession(sessionId)
      const remaining = sessions.filter((s) => s.id !== sessionId)
      setSessions(remaining)
      antMessage.success(t('aiAssistant.sessionDeleted'))
      if (currentSessionId === sessionId) {
        if (remaining.length > 0) {
          void selectSession(remaining[0].id)
        } else {
          void handleCreateNewSession()
        }
      }
    } catch (e) {
      antMessage.error(t('aiAssistant.sessionDeleteError'))
    }
  }

  async function handleDeleteAllSessions() {
    try {
      await chatboxApi.deleteAllSessions()
      setSessions([])
      setCurrentSessionId(null)
      setIsClearAllModalOpen(false)
      setMessages([
        makeMessage({
          role: 'assistant',
          textKey: 'aiAssistant.historyClearedGreeting',
          text: t('aiAssistant.historyClearedGreeting'),
        }),
      ])
      antMessage.success(t('aiAssistant.allHistoryDeleted'))
    } catch (e) {
      antMessage.error(t('aiAssistant.allHistoryDeleteError'))
    }
  }

  async function handleDeleteSingleMessage(msgId: string) {
    try {
      if (isAuthenticated) {
        await chatboxApi.deleteMessage(msgId)
      }
      setMessages((prev) => prev.filter((m) => m.id !== msgId))
      antMessage.success(t('aiAssistant.messageDeleted'))
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== msgId))
      antMessage.success(t('aiAssistant.messageDeleted'))
    }
  }

  async function loadReferenceData() {
    setIsRefreshing(true)
    const [framesResult, postsResult] = await Promise.allSettled([
      axiosInstance.get<AssistantFrame[]>('/frames?sortBy=usage_count&sortOrder=desc'),
      axiosInstance.get<{ data?: AssistantPost[] }>('/posts?page=1&limit=100'),
    ])

    const nextData: AssistantData = {
      frames: framesResult.status === 'fulfilled' && Array.isArray(framesResult.value.data)
        ? framesResult.value.data
        : [],
      posts: postsResult.status === 'fulfilled' && Array.isArray(postsResult.value.data?.data)
        ? postsResult.value.data.data.filter((post) => post.status !== 'hidden')
        : [],
      frameError: framesResult.status === 'rejected',
      postError: postsResult.status === 'rejected',
    }

    setData(nextData)
    didLoad.current = true
    setIsRefreshing(false)
    return nextData
  }

  useEffect(() => {
    if (isOpen && !didLoad.current) void loadReferenceData()
    if (isOpen && isAuthenticated) void loadSessions()
  }, [isOpen, isAuthenticated])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, isLoading])

  function createPostAnswer(query: string, referenceData: AssistantData): AssistantMessage | null {
    const normalized = normalizeText(query)
    const isPostQuestion = /bai viet|bai dang|post|feed|luot tim|thich|like|luot xem|view|comment|binh luan/.test(normalized)
    if (!isPostQuestion) return null

    const requestedMetrics: PostMetric[] = []
    if (/luot tim|thich|like/.test(normalized)) requestedMetrics.push('likes_count')
    if (/luot xem|view/.test(normalized)) requestedMetrics.push('views_count')
    if (/comment|binh luan/.test(normalized)) requestedMetrics.push('comments_count')
    if (requestedMetrics.length === 0) requestedMetrics.push('likes_count')
    const rankings = requestedMetrics.map((metric) => ({
      metric,
      posts: [...referenceData.posts]
        .sort((first, second) => (second[metric] ?? 0) - (first[metric] ?? 0))
        .slice(0, 3),
    }))

    if (referenceData.postError) {
      return makeMessage({ role: 'assistant', text: t('aiAssistant.postLoadError') })
    }
    if (!rankings.some((ranking) => ranking.posts.length > 0)) {
      return makeMessage({ role: 'assistant', text: t('aiAssistant.postEmpty') })
    }

    return makeMessage({
      role: 'assistant',
      text: t('aiAssistant.postRankingIntro', { count: referenceData.posts.length }),
      ...(rankings.length === 1 ? { posts: rankings[0].posts, metric: rankings[0].metric } : { postRankings: rankings }),
      note: t('aiAssistant.postRankingNote'),
    })
  }

  async function handleSend(rawText = input) {
    const query = rawText.trim()
    if (!query || isLoading) return

    const clientTempId = `client-user-${Date.now()}-${Math.random().toString(36).slice(2)}`
    setInput('')
    setMessages((current) => [...current, { id: clientTempId, role: 'user', text: query }])
    setIsLoading(true)

    try {
      // 1. Kiểm tra nếu câu hỏi thuần về tìm bài viết/bài đăng cộng đồng (local feed ranking)
      const isPostQuery = /bai viet|bai dang|luot tim|luot xem|binh luan|post|feed|like|view|comment/.test(normalizeText(query))
      if (isPostQuery) {
        const referenceData = didLoad.current ? data : await loadReferenceData()
        const postAnswer = createPostAnswer(query, referenceData)
        if (postAnswer) {
          setMessages((current) => [...current, postAnswer])
          setIsLoading(false)
          return
        }
      }

      // 2. Gửi câu hỏi đến Backend AI Model (Gemini / Groq / Fallback Engine)
      const isEnglish = isEn
      const chatHistory = [
        ...(isEnglish ? [{ role: 'system' as const, content: 'Please respond in English.' }] : []),
        ...messages.slice(-6).map((m) => ({
          role: m.role,
          content: m.textKey ? t(m.textKey) : m.text,
        })),
      ]

      const response = await chatboxApi.sendMessage({
        message: query,
        sessionId: currentSessionId || undefined,
        language: isEnglish ? 'en' : 'vi',
        history: chatHistory,
      })

      if (response && response.reply) {
        if (response.sessionId) {
          if (response.sessionId !== currentSessionId) {
            setCurrentSessionId(response.sessionId)
          }
          void loadSessions()
        }
        if (response.mode) {
          setCurrentMode(response.mode)
        }

        // Cập nhật id thật cho tin nhắn user tạm thời nếu có
        if (response.userMessageId) {
          setMessages((current) =>
            current.map((m) =>
              m.id === clientTempId ? { ...m, id: response.userMessageId! } : m
            )
          )
        }

        const providerLabel = response.modelUsed ? ` · ${response.modelUsed}` : ''
        const assistantId = response.assistantMessageId || `assistant-${Date.now()}`

        // Thêm tin nhắn Assistant hoặc cập nhật nếu socket đã thêm trước
        setMessages((current) => {
          const alreadyExists = current.some(
            (m) =>
              m.id === assistantId ||
              (m.role === 'assistant' && m.text === response.reply)
          )

          if (alreadyExists) {
            return current.map((m) =>
              m.id === assistantId || (m.role === 'assistant' && m.text === response.reply)
                ? {
                    ...m,
                    id: assistantId,
                    note: response.provider ? t('aiAssistant.processedByAi', { provider: response.provider, model: providerLabel }) : m.note,
                    metadata: response.isHandoffSuggestion
                      ? { type: 'handoff_suggestion', category: response.category, status: 'pending' }
                      : m.metadata,
                  }
                : m
            )
          }

          return [
            ...current,
            {
              id: assistantId,
              role: 'assistant',
              text: response.reply,
              metadata: response.isHandoffSuggestion
                ? { type: 'handoff_suggestion', category: response.category, status: 'pending' }
                : undefined,
              note: response.provider ? t('aiAssistant.processedByAi', { provider: response.provider, model: providerLabel }) : undefined,
            },
          ]
        })
      } else {
        throw new Error(t('aiAssistant.emptyReplyError'))
      }
    } catch (error: any) {
      console.error('Lỗi gọi AI Chatbox:', error)
      const errorMsg = error?.code === 'ECONNABORTED'
        ? t('aiAssistant.timeoutError')
        : t('aiAssistant.connectionError')
      setMessages((current) => [
        ...current,
        makeMessage({
          role: 'assistant',
          text: errorMsg,
          note: t('aiAssistant.connectionErrorNote'),
        }),
      ])
    } finally {
      setIsLoading(false)
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void handleSend()
  }

  function startCapture(frame: AssistantFrame) {
    navigate('/capture', { state: { initialFrameId: frame.id, initialFrame: frame } })
    setIsOpen(false)
  }

  return (
    <div className="ai-assistant-root">
      {isOpen && (
        <section className={`ai-assistant-panel${isExpanded ? ' ai-assistant-panel--expanded' : ''}`} aria-label={t('aiAssistant.panelAria')}>
          <header className="ai-assistant-header">
            <div className="ai-assistant-brandmark"><Bot size={21} strokeWidth={2.2} /><span className="ai-assistant-online-dot" /></div>
            <div className="ai-assistant-heading">
              <div className="ai-assistant-title-row"><strong>KH AI Studio</strong></div>
              <span className="ai-assistant-presence">{t('aiAssistant.presence')}</span>
            </div>
            <div className="ai-assistant-header-actions">
              <button
                type="button"
                onClick={() => void handleRequestHandoff('other', t('aiAssistant.handoffButtonReason'))}
                title={t('aiAssistant.contactAdminTitle')}
                aria-label={t('aiAssistant.contactAdminAria')}
                className={`ai-assistant-icon-button ${currentMode !== 'ai' ? '!text-amber-500' : ''}`}
              >
                <Headphones size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCreateNewSession()
                  closeHistoryOnMobile()
                }}
                title={t('aiAssistant.newChatTitle')}
                aria-label={t('aiAssistant.newChatTitle')}
                className="ai-assistant-icon-button"
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((value) => !value)}
                title={isExpanded ? t('aiAssistant.backToChatTitle') : t('aiAssistant.openHistoryTitle')}
                aria-label={isExpanded ? t('aiAssistant.backToChatTitle') : t('aiAssistant.openHistoryTitle')}
                aria-expanded={isExpanded}
                className="ai-assistant-icon-button ai-assistant-expand"
              >
                <span className="ai-assistant-expand-desktop-icon">
                  {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </span>
                <span className="ai-assistant-expand-mobile-icon">
                  {isExpanded ? <ChevronRight size={16} /> : <MessageSquare size={16} />}
                </span>
                <span className="ai-assistant-expand-label">{isExpanded ? t('aiAssistant.expandLabelChat') : t('aiAssistant.expandLabelHistory')}</span>
              </button>
              <button type="button" onClick={() => setIsOpen(false)} title={t('aiAssistant.closeChatTitle')} aria-label={t('aiAssistant.closeChatTitle')} className="ai-assistant-icon-button"><X size={19} /></button>
            </div>
          </header>

          <div className="ai-assistant-body">
            {/* Sidebar danh sách đoạn hội thoại bên trái (khi mở rộng) */}
            {isExpanded && (
              <aside className="ai-assistant-sidebar">
                <div className="ai-assistant-sidebar-header">
                  <button
                    type="button"
                    className="ai-assistant-new-chat-btn"
                    onClick={() => {
                      void handleCreateNewSession()
                      closeHistoryOnMobile()
                    }}
                  >
                    <Plus size={14} /> {t('aiAssistant.newChatBtn')}
                  </button>
                </div>

                <div className="ai-assistant-sidebar-list">
                  {isAuthenticated ? (
                    sessions.length > 0 ? (
                      sessions.map((s) => (
                        <div
                          key={s.id}
                          className={`ai-assistant-session-item${s.id === currentSessionId ? ' ai-assistant-session-item--active' : ''}`}
                          onClick={() => {
                            void selectSession(s.id)
                            closeHistoryOnMobile()
                          }}
                        >
                          <div className="ai-assistant-session-info">
                            <MessageSquare size={13} className="shrink-0 text-slate-400 mt-0.5" />
                            <div className="flex flex-col min-w-0 flex-1">
                              <span
                                className="ai-assistant-session-title truncate"
                                title={localizeChatSessionTitle(s.title, isEn)}
                              >
                                {s.title ? localizeChatSessionTitle(s.title, isEn) : t('aiAssistant.untitledSession')}
                              </span>
                              <div className="flex items-center gap-1 mt-0.5">
                                {s.mode === 'admin' && (
                                  <span className="text-[9px] px-1 py-0.2 bg-emerald-100 text-emerald-700 rounded font-medium">
                                    {t('aiAssistant.modeAdmin')}
                                  </span>
                                )}
                                {s.mode === 'waiting_admin' && (
                                  <span className="text-[9px] px-1 py-0.2 bg-amber-100 text-amber-700 rounded font-medium">
                                    {t('aiAssistant.modeWaitingAdmin')}
                                  </span>
                                )}
                                {s.mode === 'resolved' && (
                                  <span className="text-[9px] px-1 py-0.2 bg-blue-100 text-blue-700 rounded font-medium">
                                    {t('aiAssistant.modeResolved')}
                                  </span>
                                )}
                                {s.mode === 'ai' && (
                                  <span className="text-[9px] px-1 py-0.2 bg-purple-100 text-purple-700 rounded font-medium">
                                    {t('aiAssistant.modeAi')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="ai-assistant-session-actions">
                            <button
                              type="button"
                              className="ai-assistant-session-delete-btn"
                              title={t('aiAssistant.deleteSessionTitle')}
                              onClick={(e) => void handleDeleteSingleSession(e, s.id)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">
                        {t('aiAssistant.emptyHistory')}
                      </div>
                    )
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-500">
                      <p className="mb-2">{t('aiAssistant.loginToSync')}</p>
                      <button
                        type="button"
                        className="rounded bg-sky-600 px-2 py-1 text-xs text-white cursor-pointer"
                        onClick={() => navigate('/login')}
                      >
                        {t('aiAssistant.loginNow')}
                      </button>
                    </div>
                  )}
                </div>

                {isAuthenticated && sessions.length > 0 && (
                  <div className="ai-assistant-sidebar-footer">
                    <button
                      type="button"
                      className="ai-assistant-clear-all-btn"
                      onClick={() => setIsClearAllModalOpen(true)}
                    >
                      <Trash2 size={13} /> {t('aiAssistant.clearAllHistoryBtn')}
                    </button>
                  </div>
                )}
              </aside>
            )}

            {/* Khung chat chính bên phải */}
            <main className="ai-assistant-main">
              <div className="ai-assistant-context">
                <Sparkles size={14} />
                <span>{t('aiAssistant.contextBarTitle')}</span>
                <button type="button" onClick={() => void loadReferenceData()} disabled={isRefreshing} aria-label={t('aiAssistant.refreshDataTitle')} title={t('aiAssistant.refreshDataTitle')}>
                  <RefreshCw size={13} className={isRefreshing ? 'ai-assistant-spin' : ''} />
                </button>
              </div>

              <div className="ai-assistant-messages" ref={scrollRef} aria-live="polite">
                {messages.map((message) => {
                  const displayText = message.textKey
                    ? t(message.textKey)
                    : localizeChatMessage(message.text, isEn)

                  if (message.role === 'system') {
                    return (
                      <div key={message.id} className="text-center my-2.5">
                        <span className="inline-block px-3 py-1 bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400 text-[11px] rounded-full shadow-xs">
                          {displayText}
                        </span>
                      </div>
                    )
                  }

                  if (message.role === 'admin') {
                    return (
                      <div key={message.id} className="ai-assistant-message ai-assistant-message--assistant">
                        <div className="ai-assistant-avatar !bg-indigo-600 text-white">
                          <Headphones size={15} />
                        </div>
                        <div className="ai-assistant-message-content">
                          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mb-0.5 block">
                            {t('aiAssistant.adminSupportLabel')}
                          </span>
                          <div className="ai-assistant-bubble !bg-indigo-50 dark:!bg-indigo-950/40 !border-indigo-200 dark:!border-indigo-800/60 !text-indigo-950 dark:!text-indigo-100">
                            {displayText}
                          </div>
                        </div>
                      </div>
                    )
                  }

                  const isHandoffSuggestion = message.metadata?.type === 'handoff_suggestion' && message.metadata?.status === 'pending'

                  return (
                    <div key={message.id} className={`ai-assistant-message ai-assistant-message--${message.role}`}>
                      {message.role === 'assistant' && <div className="ai-assistant-avatar"><Sparkles size={15} fill="currentColor" /></div>}
                      <div className="ai-assistant-message-content">
                        <div className="ai-assistant-bubble">
                          {message.role === 'assistant' ? (
                            <FormattedAiBubble text={displayText} />
                          ) : (
                            displayText
                          )}

                          {isHandoffSuggestion && (
                            <div className="mt-2.5 pt-2 border-t border-purple-200 dark:border-purple-800/50 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRequestHandoff(message.metadata?.category, message.metadata?.reason)}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1 shadow-sm transition-colors cursor-pointer"
                              >
                                <Headphones size={13} /> {t('aiAssistant.chatWithAdminBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCancelHandoff()}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-neutral-700 hover:bg-slate-300 text-slate-700 dark:text-neutral-200 text-xs font-medium transition-colors cursor-pointer"
                              >
                                {t('aiAssistant.continueWithAiBtn')}
                              </button>
                            </div>
                          )}
                        </div>
                      {message.frames && (
                        <div className="ai-assistant-result-list">
                          {message.frames.map((frame, index) => (
                            <article className="ai-assistant-frame-card" key={frame.id}>
                              <img src={frame.thumbnail_url || frame.image_url} alt={frame.name} />
                              <div className="ai-assistant-card-copy">
                                <div className="ai-assistant-card-title"><span className="ai-assistant-rank">{index === 0 ? t('aiAssistant.recommendedBadge') : `#${index + 1}`}</span><strong>{frame.name}</strong></div>
                                <span>{t('aiAssistant.slotsCount', { count: getFrameSlots(frame) })} · {frame.width && frame.height ? `${frame.width} × ${frame.height} px` : frame.aspect_ratio || t('aiAssistant.sizeNotUpdated')}</span>
                                <span className="ai-assistant-card-meta"><span className="ai-assistant-stars">★</span> {(frame.rating ?? 0).toFixed(1)} <span>·</span> {t('aiAssistant.ratingsCount', { count: formatCount(frame.rating_count, i18n.language) })}{frame.usage_count ? ` · ${t('aiAssistant.usageCount', { count: formatCount(frame.usage_count, i18n.language) })}` : ''}</span>
                              </div>
                              <button type="button" className="ai-assistant-card-action" onClick={() => startCapture(frame)} aria-label={t('aiAssistant.selectFrameAria', { name: frame.name })} title={t('aiAssistant.selectFrameTitle')}><ChevronRight size={18} /></button>
                            </article>
                          ))}
                          {message.note && <p className="ai-assistant-data-note">{message.note}</p>}
                        </div>
                      )}
                      {message.posts && message.metric && (
                        <div className="ai-assistant-result-list">
                          {message.posts.map((post, index) => {
                            const metric = message.metric ?? 'likes_count'
                            const MetricIcon = metric === 'views_count' ? Eye : metric === 'comments_count' ? MessageCircle : Heart
                            return (
                              <button type="button" className="ai-assistant-post-card" key={post.id} onClick={() => navigate(`/reviews/${post.id}`)}>
                                <img src={post.cover_image_url || 'https://placehold.co/80x80/e9eef0/445?text=KH'} alt={t('aiAssistant.postImageAlt')} />
                                <span className="ai-assistant-post-copy"><strong><span className="ai-assistant-rank">#{index + 1}</span> {getPostAuthor(post, t('aiAssistant.defaultAuthor'))}</strong><span>{post.caption || t('aiAssistant.defaultPostCaption')}</span><span className="ai-assistant-post-metric"><MetricIcon size={13} /> {formatCount(post[metric], i18n.language)} {metric === 'views_count' ? t('aiAssistant.metrics.views') : metric === 'comments_count' ? t('aiAssistant.metrics.comments') : t('aiAssistant.metrics.likes')}</span></span>
                                <ChevronRight size={17} className="ai-assistant-post-arrow" />
                              </button>
                            )
                          })}
                          {message.note && <p className="ai-assistant-data-note">{message.note}</p>}
                        </div>
                      )}
                      {message.postRankings && (
                        <div className="ai-assistant-result-list">
                          {message.postRankings.map(({ metric, posts }) => {
                            const MetricIcon = metric === 'views_count' ? Eye : metric === 'comments_count' ? MessageCircle : Heart
                            const metricLabel = metric === 'views_count' ? t('aiAssistant.metricHeadings.views') : metric === 'comments_count' ? t('aiAssistant.metricHeadings.comments') : t('aiAssistant.metricHeadings.likes')
                            return (
                              <section className="ai-assistant-ranking-group" key={metric}>
                                <h4><MetricIcon size={13} /> {metricLabel}</h4>
                                {posts.map((post, index) => (
                                  <button type="button" className="ai-assistant-post-card" key={post.id} onClick={() => navigate(`/reviews/${post.id}`)}>
                                    <img src={post.cover_image_url || 'https://placehold.co/80x80/e9eef0/445?text=KH'} alt={t('aiAssistant.postImageAlt')} />
                                    <span className="ai-assistant-post-copy"><strong><span className="ai-assistant-rank">#{index + 1}</span> {getPostAuthor(post, t('aiAssistant.defaultAuthor'))}</strong><span>{post.caption || t('aiAssistant.defaultPostCaption')}</span><span className="ai-assistant-post-metric"><MetricIcon size={13} /> {formatCount(post[metric], i18n.language)} {metric === 'views_count' ? t('aiAssistant.metrics.views') : metric === 'comments_count' ? t('aiAssistant.metrics.comments') : t('aiAssistant.metrics.likes')}</span></span>
                                    <ChevronRight size={17} className="ai-assistant-post-arrow" />
                                  </button>
                                ))}
                              </section>
                            )
                          })}
                          {message.note && <p className="ai-assistant-data-note">{message.note}</p>}
                        </div>
                      )}
                    </div>

                    {/* Di chuột tới 3 chấm và bấm xóa tin nhắn */}
                    <div className="ai-assistant-message-actions">
                      <Dropdown
                        menu={{
                          items: [
                            {
                              key: 'delete-msg',
                              danger: true,
                              icon: <Trash2 size={13} />,
                              label: t('aiAssistant.deleteMessageMenu'),
                              onClick: () => void handleDeleteSingleMessage(message.id),
                            },
                          ],
                        }}
                        trigger={['click']}
                        placement={message.role === 'user' ? 'bottomLeft' : 'bottomRight'}
                      >
                        <button
                          type="button"
                          className="ai-assistant-dot-btn"
                          title={t('aiAssistant.messageOptionsTitle')}
                          aria-label={t('aiAssistant.messageOptionsTitle')}
                        >
                          <MoreHorizontal size={13} />
                        </button>
                      </Dropdown>
                    </div>
                  </div>
                )
              })}
              {isLoading && (
                  <div className="ai-assistant-thinking">
                    <span />
                    <span />
                    <span />
                    <small>{t('aiAssistant.thinking')}</small>
                  </div>
                )}
              </div>

              {messages.length <= 2 && (
                <div className="ai-assistant-prompts" aria-label={t('aiAssistant.quickPromptsAria')}>
                  {QUICK_PROMPTS.map(({ labelKey, icon: Icon, promptKey }) => (
                    <button type="button" key={labelKey} onClick={() => void handleSend(t(promptKey))}><Icon size={13} />{t(labelKey)}</button>
                  ))}
                </div>
              )}

              {/* Banner trạng thái kết nối Admin */}
              {currentMode === 'waiting_admin' && (
                <div className="mx-3 my-1.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300 shadow-xs">
                  <div className="flex items-center gap-1.5 font-medium">
                    <Headphones size={14} className="animate-pulse text-amber-600" />
                    <span>{t('aiAssistant.waitingAdminBanner')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCancelHandoff()}
                    className="text-xs text-amber-700 dark:text-amber-400 underline hover:text-amber-900 cursor-pointer"
                  >
                    {t('aiAssistant.continueWithAiBtn')}
                  </button>
                </div>
              )}

              {currentMode === 'admin' && (
                <div className="mx-3 my-1.5 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-medium shadow-xs">
                  <div className="flex items-center gap-1.5 font-medium">
                    <ShieldAlert size={14} className="text-emerald-600" />
                    <span>{t('aiAssistant.adminActiveBanner')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCancelHandoff()}
                    className="text-xs text-emerald-700 dark:text-emerald-400 underline hover:text-emerald-900 font-medium cursor-pointer"
                  >
                    {t('aiAssistant.continueWithAiBtn')}
                  </button>
                </div>
              )}

              {currentMode === 'resolved' && (
                <div className="mx-3 my-1.5 p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 flex items-center justify-between text-xs text-blue-800 dark:text-blue-300 shadow-xs">
                  <div className="flex items-center gap-1.5 font-medium">
                    <Sparkles size={14} className="text-blue-600" />
                    <span>{t('aiAssistant.resolvedBanner')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateNewSession()}
                    className="text-xs text-blue-700 dark:text-blue-400 underline hover:text-blue-900 font-medium cursor-pointer"
                  >
                    {t('aiAssistant.newChatShort')}
                  </button>
                </div>
              )}

              <form className="ai-assistant-composer" onSubmit={handleSubmit}>
                <input value={input} onChange={(event) => setInput(event.target.value)} placeholder={t('aiAssistant.inputPlaceholder')} aria-label={t('aiAssistant.inputAria')} />
                <button type="submit" disabled={!input.trim() || isLoading} aria-label={t('aiAssistant.sendAria')} title={t('aiAssistant.sendTitle')}><Send size={17} /></button>
              </form>
              <footer className="ai-assistant-footer"><span><span className="ai-assistant-footer-dot" /> {t('aiAssistant.footerConnected')}</span><span>KH AI · FE Preview</span></footer>
            </main>
          </div>

          {/* Modal xác nhận xóa toàn bộ */}
          <Modal
            title={t('aiAssistant.clearAllModalTitle')}
            open={isClearAllModalOpen}
            onOk={() => void handleDeleteAllSessions()}
            onCancel={() => setIsClearAllModalOpen(false)}
            okText={t('aiAssistant.clearAllModalOk')}
            cancelText={t('aiAssistant.clearAllModalCancel')}
            okButtonProps={{ danger: true }}
            centered
          >
            <p className="text-sm text-slate-600">
              {t('aiAssistant.clearAllModalDesc')}
            </p>
          </Modal>
        </section>
      )}

      <button type="button" className={`ai-assistant-launcher${isOpen ? ' ai-assistant-launcher--hidden' : ''}`} onClick={() => setIsOpen(true)} aria-label={t('aiAssistant.launcherAria')} title={t('aiAssistant.launcherTitle')}>
        <span className="ai-assistant-launcher-icon"><Bot size={23} /></span>
        <span className="ai-assistant-launcher-label">{t('aiAssistant.launcherLabel')}</span>
        <Sparkles size={15} className="ai-assistant-launcher-sparkle" />
      </button>
    </div>
  )
}