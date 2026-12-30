import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Send,
  Bot,
  Shield,
  Clock,
  CheckCircle2,
  RotateCcw,
  Headphones,
  AlertCircle,
  MessageSquare,
  Sparkles,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { Button, Input, Tag as AntTag, Tooltip, notification, Spin, Empty } from 'antd';
import { chatboxApi, ChatSessionItem, ChatMessageItem, ChatMode } from '@/features/assistant/api/chatbox.api';
import { useChatSocket } from '@/features/assistant/hooks/useChatSocket';
import { useAuthStore } from '@/shared/stores/auth.store';

// Helper phát âm thanh "Ding Dong" kiểu Zalo/Messenger bằng Web Audio API thuần
const playNotificationChime = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  } catch (err) {
    // browser auto-play policy may block if no interaction yet
  }
};

// Format thời gian tương đối
const formatTimeAgo = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

// Format giờ tin nhắn
const formatMessageTime = (dateStr?: string): string => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

// Helper render markdown **text** in đậm
const renderFormattedText = (text: string) => {
  if (!text) return '';
  const cleaned = text.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?b>/gi, '**');
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
};

// Render tag chuyên mục phù hợp tone màu Admin
const CategoryBadge: React.FC<{ category?: string | null }> = ({ category }) => {
  switch (category) {
    case 'booking':
      return <AntTag color="blue" className="!mr-0 font-medium">Lịch đặt</AntTag>;
    case 'payment':
      return <AntTag color="orange" className="!mr-0 font-medium">Thanh toán</AntTag>;
    case 'refund':
      return <AntTag color="magenta" className="!mr-0 font-medium">Hoàn tiền</AntTag>;
    case 'complaint':
      return <AntTag color="red" className="!mr-0 font-medium">Khiếu nại</AntTag>;
    default:
      return <AntTag color="purple" className="!mr-0 font-medium">Tư vấn</AntTag>;
  }
};

export const AdminChatPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSessionId = searchParams.get('sessionId');
  const currentUser = useAuthStore((s) => s.user);

  // States
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [activeTab, setActiveTab] = useState<'waiting' | 'my' | 'resolved' | 'all'>('waiting');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [loadingList, setLoadingList] = useState<boolean>(false);

  // Active Session State
  const [activeSessionId, setActiveSessionId] = useState<string | null>(requestedSessionId || null);
  const [activeSession, setActiveSession] = useState<ChatSessionItem | null>(null);
  const [linkedBooking, setLinkedBooking] = useState<any | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(false);

  // Input message state
  const [inputMessage, setInputMessage] = useState<string>('');
  const [sendingMessage, setSendingMessage] = useState<boolean>(false);
  const [showRightSidebar, setShowRightSidebar] = useState<boolean>(true);

  // Summary counts
  const [summary, setSummary] = useState<{
    waitingCount: number;
    myActiveCount: number;
    resolvedCount: number;
    allActiveCount: number;
  }>({
    waitingCount: 0,
    myActiveCount: 0,
    resolvedCount: 0,
    allActiveCount: 0,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Refs để chống Stale Closure trong các callback Socket
  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const activeSessionRef = useRef<ChatSessionItem | null>(activeSession);
  activeSessionRef.current = activeSession;
  const activeTabRef = useRef<'waiting' | 'my' | 'resolved' | 'all'>(activeTab);
  activeTabRef.current = activeTab;

  // Socket
  const { onMessage, onSessionUpdated, onInboxChanged, joinSession, leaveSession } = useChatSocket(
    activeSessionId || undefined,
  );

  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    scrollToBottom(false);
  }, [messages]);

  const fetchSummary = async () => {
    try {
      const data = await chatboxApi.adminGetSummary();
      setSummary(data);
    } catch (err) {
      console.error('Error fetching summary', err);
    }
  };

  const fetchSessions = async (
    keepSelection = true,
    tabOverride?: 'waiting' | 'my' | 'resolved' | 'all',
  ) => {
    setLoadingList(true);
    try {
      const currentTab = tabOverride ?? activeTabRef.current;
      let mode: ChatMode | undefined = undefined;
      let assigned: 'me' | 'all' | 'unassigned' | undefined = undefined;

      if (currentTab === 'waiting') {
        mode = 'waiting_admin';
      } else if (currentTab === 'my') {
        mode = 'admin';
        assigned = 'me';
      } else if (currentTab === 'resolved') {
        mode = 'resolved';
      }

      const res = await chatboxApi.adminGetSessions({
        mode,
        assigned,
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        search: searchKeyword.trim() || undefined,
        limit: 50,
      });

      setSessions(res.data);

      if (!keepSelection || !activeSessionId) {
        if (requestedSessionId && res.data.some((s) => s.id === requestedSessionId)) {
          setActiveSessionId(requestedSessionId);
        } else if (res.data.length > 0) {
          setActiveSessionId(res.data[0].id);
        } else {
          setActiveSessionId(null);
          setActiveSession(null);
          setMessages([]);
          setLinkedBooking(null);
        }
      } else if (res.data.length > 0 && !res.data.some((s) => s.id === activeSessionId)) {
        // Nếu session đang chọn trước đó không thuộc tab này, chọn item đầu tiên của tab
        setActiveSessionId(res.data[0].id);
      } else if (res.data.length === 0) {
        setActiveSessionId(null);
        setActiveSession(null);
        setMessages([]);
        setLinkedBooking(null);
      }
    } catch (err) {
      console.error('Error loading sessions', err);
      setSessions([]);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchSessions(false, activeTab);
  }, [activeTab, selectedCategory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSessions(true);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchKeyword]);

  const loadSessionDetail = async (sid: string) => {
    setLoadingMessages(true);
    try {
      const res = await chatboxApi.adminGetSessionDetail(sid);
      setActiveSession(res.session);
      setLinkedBooking(res.linkedBooking || null);
      setMessages(res.session.messages || []);

      // Chỉ tham gia room socket realtime nếu session đang ở trạng thái cần admin (waiting_admin hoặc admin)
      if (res.session.mode === 'waiting_admin' || res.session.mode === 'admin') {
        joinSession(sid);
      } else {
        leaveSession(sid);
      }

      setSearchParams({ sessionId: sid }, { replace: true });

      setSessions((prev) =>
        prev.map((s) => (s.id === sid ? { ...s, hasUnread: false } : s)),
      );
    } catch (err: any) {
      console.error('Failed to load session detail', err);
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (activeSessionId) {
      loadSessionDetail(activeSessionId);
    } else {
      setActiveSession(null);
      setMessages([]);
      setLinkedBooking(null);
    }
  }, [activeSessionId]);

  useEffect(() => {
    const unsubMsg = onMessage((msg: ChatMessageItem) => {
      // Chỉ nhận tin nhắn nếu cuộc trò chuyện đang được chọn mở trên màn hình
      if (activeSessionIdRef.current && msg.sessionId === activeSessionIdRef.current) {
        // Nếu phiên chat này đã về AI mode, không stream tin nhắn riêng giữa User và AI
        if (activeSessionRef.current?.mode === 'ai' && msg.role !== 'admin' && msg.role !== 'system') {
          return;
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        chatboxApi.adminMarkRead(msg.sessionId).catch(() => {});
      } else {
        // Chỉ cập nhật unread vào danh sách cho tin hỗ trợ
        if (msg.role === 'admin' || msg.role === 'system') {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === msg.sessionId ? { ...s, lastMessage: msg, hasUnread: true, lastMessageAt: msg.createdAt } : s,
            ),
          );
        }
      }
    });

    const unsubSessionUpdated = onSessionUpdated((updatedSession: ChatSessionItem) => {
      // Khi session chuyển sang chế độ AI (User bấm "Tiếp tục với AI"):
      if (activeSessionIdRef.current && updatedSession.id === activeSessionIdRef.current && updatedSession.mode === 'ai') {
        leaveSession(updatedSession.id);

        // Đóng ngay khung chat trên màn hình làm việc của Admin
        setActiveSessionId(null);
        setActiveSession(null);
        setMessages([]);
        setLinkedBooking(null);
        setSearchParams({}, { replace: true });

        notification.info({
          key: `handoff-ended-${updatedSession.id}`,
          message: 'Cuộc trò chuyện đã kết thúc',
          description: `Khách hàng (${updatedSession.account?.username || 'Khách'}) đã chuyển sang tiếp tục trò chuyện cùng Trợ lý AI. Phiên hỗ trợ đã hoàn tất.`,
          placement: 'bottomRight',
          duration: 5,
        });
      } else if (activeSessionIdRef.current && updatedSession.id === activeSessionIdRef.current) {
        setActiveSession((prev) => (prev ? { ...prev, ...updatedSession } : updatedSession));
      }

      setSessions((prev) =>
        prev.map((s) => (s.id === updatedSession.id ? { ...s, ...updatedSession } : s)),
      );
      fetchSummary();
      fetchSessions(true);
    });

    const unsubInboxChanged = onInboxChanged((session: ChatSessionItem) => {
      fetchSummary();
      fetchSessions(true);

      if (session.mode === 'waiting_admin') {
        playNotificationChime();
        // Dùng key cố định theo session.id để Ant Design không bao giờ bị popup trùng lặp
        notification.info({
          key: `waiting-admin-${session.id}`,
          message: '🎧 Có khách hàng cần hỗ trợ!',
          description: `${session.account?.username || 'Khách'} đang chờ tư vấn [${session.handoffReason || session.title}]`,
          placement: 'bottomRight',
          duration: 6,
          btn: (
            <Button
              type="primary"
              size="small"
              className="!bg-red-500"
              onClick={() => {
                setActiveSessionId(session.id);
                notification.destroy(`waiting-admin-${session.id}`);
              }}
            >
              Xem ngay
            </Button>
          ),
        });
      }
    });

    return () => {
      unsubMsg();
      unsubSessionUpdated();
      unsubInboxChanged();
    };
  }, [onMessage, onSessionUpdated, onInboxChanged]);

  const handleClaim = async () => {
    if (!activeSessionId) return;
    try {
      const res = await chatboxApi.adminClaimSession(activeSessionId);
      setActiveSession(res.session);
      fetchSummary();
      fetchSessions(true);
      notification.success({ message: 'Đã nhận cuộc trò chuyện thành công!' });
    } catch (err: any) {
      notification.error({
        message: 'Không thể nhận cuộc trò chuyện',
        description: err?.response?.data?.message || 'Có thể đã có Admin khác nhận trước.',
      });
      fetchSessions(true);
    }
  };

  const handleRelease = async () => {
    if (!activeSessionId) return;
    try {
      await chatboxApi.adminReleaseSession(activeSessionId);
      fetchSummary();
      fetchSessions(true);
      notification.info({ message: 'Đã chuyển cuộc trò chuyện về lại hàng chờ.' });
    } catch (err: any) {
      notification.error({ message: 'Lỗi khi trả lại hàng chờ' });
    }
  };

  const handleResolve = async () => {
    if (!activeSessionId) return;
    try {
      const sid = activeSessionId;
      const res = await chatboxApi.adminResolveSession(sid);
      leaveSession(sid);

      // Đóng ngay cuộc trò chuyện trên màn hình nếu đang ở tab Hàng chờ hoặc Của tôi
      if (activeTab === 'waiting' || activeTab === 'my') {
        setActiveSessionId(null);
        setActiveSession(null);
        setMessages([]);
        setLinkedBooking(null);
        setSearchParams({}, { replace: true });
      } else if (res.session) {
        const session = res.session;
        setActiveSession((prev) => (prev ? { ...prev, ...session, mode: 'resolved' } : session));
      }

      fetchSummary();
      fetchSessions(true);
      notification.success({ message: 'Đã hoàn tất cuộc tư vấn và lưu vào lịch sử.' });
    } catch (err: any) {
      notification.error({ message: 'Lỗi khi kết thúc tư vấn' });
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeSessionId || !inputMessage.trim() || sendingMessage) return;

    const text = inputMessage.trim();
    setInputMessage('');
    setSendingMessage(true);

    try {
      const savedMsg = await chatboxApi.adminSendMessage(activeSessionId, text);
      setMessages((prev) => {
        if (prev.some((m) => m.id === savedMsg.id)) return prev;
        return [...prev, savedMsg];
      });
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, lastMessage: savedMsg, lastMessageAt: savedMsg.createdAt } : s)),
      );
    } catch (err: any) {
      notification.error({ message: 'Không thể gửi tin nhắn' });
      setInputMessage(text);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const isWaitingMode = activeSession?.mode === 'waiting_admin';
  const isClaimedByOther = activeSession?.mode === 'admin' && activeSession.assignedAdminId !== currentUser?.id;

  return (
    <div className="h-full w-full flex bg-white text-gray-800 overflow-hidden font-sans border-t border-gray-100">
      {/* =========================================================================
          CỘT 1: DANH SÁCH CUỘC TRÒ CHUYỆN (ZALO INBOX SIDEBAR - 340px)
         ========================================================================= */}
      <div className="w-[340px] flex-shrink-0 flex flex-col bg-white border-r border-gray-200">
        {/* Header tìm kiếm & thống kê */}
        <div className="p-3.5 border-b border-gray-100 space-y-3 bg-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                <Headphones className="w-4 h-4" />
              </div>
              <h1 className="font-bold text-base text-gray-900 tracking-tight">Hỗ trợ khách hàng</h1>
            </div>
            <Tooltip title="Làm mới danh sách">
              <Button
                type="text"
                size="small"
                icon={<RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loadingList ? 'animate-spin' : ''}`} />}
                onClick={() => {
                  fetchSummary();
                  fetchSessions(true);
                }}
              />
            </Tooltip>
          </div>

          {/* Ô tìm kiếm */}
          <div className="relative">
            <Input
              prefix={<Search className="w-4 h-4 text-gray-400 mr-1" />}
              placeholder="Tìm theo tên khách, email, nội dung..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              allowClear
              className="rounded-lg bg-gray-50 border-gray-200 py-1.5 text-sm"
            />
          </div>

          {/* Tabs phân loại chính (đồng bộ màu sắc Admin) */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-gray-100 rounded-lg text-xs font-medium">
            <button
              onClick={() => {
                setActiveTab('waiting');
                activeTabRef.current = 'waiting';
              }}
              className={`py-1.5 rounded-md flex items-center justify-center gap-1 transition-all ${
                activeTab === 'waiting'
                  ? 'bg-white text-red-600 shadow-xs font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Hàng chờ</span>
              {summary.waitingCount > 0 && (
                <span className="px-1.5 py-0.2 bg-red-500 text-white rounded-full text-[10px] font-bold animate-pulse">
                  {summary.waitingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                setActiveTab('my');
                activeTabRef.current = 'my';
              }}
              className={`py-1.5 rounded-md flex items-center justify-center gap-1 transition-all ${
                activeTab === 'my'
                  ? 'bg-white text-emerald-600 shadow-xs font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Đang xử lý</span>
              {summary.myActiveCount > 0 && (
                <span className="px-1.5 py-0.2 bg-emerald-600 text-white rounded-full text-[10px] font-bold">
                  {summary.myActiveCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                setActiveTab('resolved');
                activeTabRef.current = 'resolved';
              }}
              className={`py-1.5 rounded-md flex items-center justify-center gap-1 transition-all ${
                activeTab === 'resolved'
                  ? 'bg-white text-blue-600 shadow-xs font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Đã xong</span>
              {summary.resolvedCount > 0 && (
                <span className="px-1.5 py-0.2 bg-blue-100 text-blue-700 rounded-full text-[10px] font-bold">
                  {summary.resolvedCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                setActiveTab('all');
                activeTabRef.current = 'all';
              }}
              className={`py-1.5 rounded-md flex items-center justify-center transition-all ${
                activeTab === 'all'
                  ? 'bg-white text-gray-900 shadow-xs font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Tất cả ({summary.allActiveCount})</span>
            </button>
          </div>

          {/* Chips lọc theo Category */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none text-[11px]">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'booking', label: 'Đặt lịch' },
              { id: 'payment', label: 'Thanh toán' },
              { id: 'refund', label: 'Hoàn tiền' },
              { id: 'complaint', label: 'Khiếu nại' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded-full whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-red-500 text-white font-medium'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Danh sách hội thoại cuộn */}
        <div className="flex-1 overflow-y-auto divide-y divide-gray-100 bg-white">
          {loadingList ? (
            <div className="py-12 flex justify-center items-center">
              <Spin tip="Đang tải danh sách..." />
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <span className="text-gray-400 text-xs">
                    {activeTab === 'waiting'
                      ? 'Không có khách nào đang chờ'
                      : activeTab === 'my'
                      ? 'Bạn chưa có cuộc trò chuyện nào đang xử lý'
                      : activeTab === 'resolved'
                      ? 'Chưa có cuộc trò chuyện nào đã hoàn tất'
                      : 'Chưa có cuộc trò chuyện nào'}
                  </span>
                }
              />
            </div>
          ) : (
            sessions.map((item) => {
              const isSelected = item.id === activeSessionId;
              const customerName =
                item.account?.customer?.fullName ||
                item.account?.customer?.full_name ||
                item.account?.username ||
                'Khách hàng';
              const avatar = item.account?.customer?.image;

              return (
                <div
                  key={item.id}
                  onClick={() => setActiveSessionId(item.id)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors relative ${
                    isSelected
                      ? 'bg-red-50/70 border-l-4 border-red-500'
                      : 'hover:bg-gray-50'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={customerName}
                        className="w-11 h-11 rounded-full object-cover ring-1 ring-gray-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-sm shadow-xs">
                        {customerName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    {item.mode === 'waiting_admin' && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-red-500 ring-2 ring-white animate-pulse" />
                    )}
                    {item.mode === 'admin' && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                    {item.mode === 'resolved' && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-blue-500 ring-2 ring-white" />
                    )}
                    {item.mode === 'ai' && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-purple-500 ring-2 ring-white" />
                    )}
                  </div>

                  {/* Thông tin tin nhắn */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <h4 className="font-semibold text-sm truncate text-gray-900">
                        {customerName}
                      </h4>
                      <span className="text-[11px] text-gray-400 flex-shrink-0">
                        {formatTimeAgo(item.lastMessageAt || item.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                      <CategoryBadge category={item.handoffCategory} />
                      {item.mode === 'waiting_admin' && (
                        <AntTag color="error" className="!mr-0 font-medium text-[10px]">
                          Đang chờ
                        </AntTag>
                      )}
                      {item.mode === 'admin' && (
                        <AntTag color="success" className="!mr-0 font-medium text-[10px]">
                          Đang xử lý
                        </AntTag>
                      )}
                      {item.mode === 'resolved' && (
                        <AntTag color="blue" className="!mr-0 font-medium text-[10px]">
                          Đã xong
                        </AntTag>
                      )}
                      {item.mode === 'ai' && (
                        <AntTag color="purple" className="!mr-0 font-medium text-[10px]">
                          Chat AI
                        </AntTag>
                      )}
                      {item.bookingId && (
                        <span className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded font-mono">
                          #Booking
                        </span>
                      )}
                    </div>

                    <p className={`text-xs truncate ${item.hasUnread ? 'font-bold text-gray-900' : 'text-gray-500'}`}>
                      {item.lastMessage ? item.lastMessage.content : item.handoffReason || item.title}
                    </p>
                  </div>

                  {/* Chấm chưa đọc */}
                  {item.hasUnread && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-red-500 shadow-xs" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* =========================================================================
          CỘT 2: CỬA SỔ TRÒ CHUYỆN CHÍNH (ZALO CHAT VIEW)
         ========================================================================= */}
      <div className="flex-1 flex flex-col bg-gray-50/70 relative">
        {activeSession ? (
          <>
            {/* Thanh Header cửa sổ chat */}
            <div className="h-16 px-6 bg-white border-b border-gray-200 flex items-center justify-between gap-4 flex-shrink-0 shadow-xs z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-sm">
                  {(
                    activeSession.account?.customer?.fullName ||
                    activeSession.account?.username ||
                    'K'
                  ).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-base truncate text-gray-900">
                      {activeSession.account?.customer?.fullName ||
                        activeSession.account?.username ||
                        'Khách hàng'}
                    </h2>
                    <CategoryBadge category={activeSession.handoffCategory} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    {activeSession.mode === 'waiting_admin' && (
                      <span className="text-red-500 font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Đang chờ Admin tiếp nhận
                      </span>
                    )}
                    {activeSession.mode === 'admin' && (
                      <span className="text-emerald-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {activeSession.assignedAdmin
                          ? `Đang hỗ trợ bởi ${activeSession.assignedAdmin.username}`
                          : 'Đang hỗ trợ'}
                      </span>
                    )}
                    {activeSession.mode === 'resolved' && (
                      <span className="text-blue-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {activeSession.assignedAdmin
                          ? `Đã hoàn tất hỗ trợ bởi ${activeSession.assignedAdmin.username}`
                          : 'Đã hoàn tất tư vấn'}
                        {activeSession.resolvedAt && (
                          <span className="text-gray-400 font-normal">
                            ({new Date(activeSession.resolvedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}{' '}
                            {new Date(activeSession.resolvedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })})
                          </span>
                        )}
                      </span>
                    )}
                    {activeSession.mode === 'ai' && (
                      <span className="text-purple-600 flex items-center gap-1">
                        <Bot className="w-3 h-3" /> Chế độ Trợ lý AI
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Các nút hành động nhanh cho Admin */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {activeSession.mode === 'waiting_admin' && (
                  <Button
                    type="primary"
                    className="!bg-red-500 hover:!bg-red-600 !font-semibold flex items-center gap-1.5 shadow-sm"
                    onClick={handleClaim}
                  >
                    <Headphones className="w-4 h-4" />
                    <span>Nhận cuộc trò chuyện</span>
                  </Button>
                )}

                {activeSession.mode === 'admin' && (
                  <>
                    <Button
                      danger
                      onClick={handleResolve}
                      className="flex items-center gap-1 font-medium"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Kết thúc tư vấn</span>
                    </Button>
                    <Button
                      onClick={handleRelease}
                      className="flex items-center gap-1"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Trả lại hàng chờ</span>
                    </Button>
                  </>
                )}

                {activeSession.mode === 'resolved' && (
                  <AntTag color="blue" className="!mr-0 px-2.5 py-1 text-xs font-medium">
                    ✓ Đã lưu lịch sử hỗ trợ
                  </AntTag>
                )}

                {activeSession.mode === 'ai' && (
                  <AntTag color="purple" className="!mr-0 px-2.5 py-1 text-xs font-medium flex items-center gap-1">
                    <Bot className="w-3.5 h-3.5" />
                    <span>Khách đang chat với AI (Chỉ xem)</span>
                  </AntTag>
                )}

                <Tooltip title={showRightSidebar ? 'Ẩn hồ sơ khách' : 'Hiện hồ sơ khách'}>
                  <Button
                    type="text"
                    icon={showRightSidebar ? <PanelRightClose className="w-4 h-4 text-gray-500" /> : <PanelRightOpen className="w-4 h-4 text-gray-500" />}
                    onClick={() => setShowRightSidebar(!showRightSidebar)}
                  />
                </Tooltip>
              </div>
            </div>

            {/* Vùng hiển thị tin nhắn (Message Timeline) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {loadingMessages ? (
                <div className="h-full flex items-center justify-center">
                  <Spin tip="Đang nạp tin nhắn..." />
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                  Chưa có tin nhắn trong cuộc hội thoại này
                </div>
              ) : (
                messages.map((msg, index) => {
                  const role = String(msg.role || '').toLowerCase();
                  const isAssistant =
                    role === 'assistant' ||
                    role === 'bot' ||
                    role === 'ai' ||
                    msg.content?.includes('KH Booth AI Stylist') ||
                    msg.content?.includes('AI Stylist') ||
                    (!msg.senderAccountId && (msg.metadata?.provider || msg.metadata?.modelUsed));
                  const isSystem = role === 'system';
                  const isAdmin = role === 'admin';

                  // 1. Tin nhắn hệ thống (System event) -> căn giữa mềm mại
                  if (isSystem) {
                    return (
                      <div key={msg.id || index} className="flex justify-center my-3">
                        <div className="px-3.5 py-1.5 rounded-full bg-gray-200/70 text-gray-600 text-xs flex items-center gap-1.5 shadow-2xs">
                          <Shield className="w-3.5 h-3.5 text-red-500" />
                          <span>{msg.content}</span>
                          <span className="text-[10px] text-gray-400 ml-1">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  // 2. Tin nhắn Admin (Bên phải - Đỏ / Hồng thương hiệu Photobooth)
                  if (isAdmin) {
                    const senderName = msg.senderAccount?.username || 'Bạn (Admin)';
                    return (
                      <div key={msg.id || index} className="flex justify-end gap-2.5 items-end">
                        <div className="flex flex-col items-end max-w-[70%]">
                          <span className="text-[11px] text-gray-400 mb-1 mr-1">
                            {senderName} • {formatMessageTime(msg.createdAt)}
                          </span>
                          <div className="p-3.5 rounded-2xl rounded-tr-xs bg-red-500 text-white shadow-xs text-sm whitespace-pre-wrap leading-relaxed">
                            {renderFormattedText(msg.content)}
                          </div>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-bold mb-1 shadow-xs flex-shrink-0">
                          AD
                        </div>
                      </div>
                    );
                  }

                  // 3. Tin nhắn Trợ lý AI (Bên trái - Tím bot)
                  if (isAssistant) {
                    const isSuggestion = msg.metadata?.type === 'handoff_suggestion';
                    return (
                      <div key={msg.id || index} className="flex justify-start gap-2.5 items-start">
                        <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center text-xs mt-1 shadow-xs flex-shrink-0">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div className="flex flex-col items-start max-w-[70%]">
                          <div className="flex items-center gap-1.5 mb-1 ml-1">
                            <span className="text-xs font-semibold text-purple-600 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-purple-500" />
                              KH Booth AI Stylist
                            </span>
                            <span className="text-[10px] text-gray-400">
                              {formatMessageTime(msg.createdAt)}
                            </span>
                          </div>
                          <div className="p-3.5 rounded-2xl rounded-tl-xs bg-purple-50 border border-purple-200 text-purple-950 text-sm whitespace-pre-wrap leading-relaxed shadow-xs">
                            {renderFormattedText(msg.content)}
                            {isSuggestion && (
                              <div className="mt-2.5 pt-2.5 border-t border-purple-200 flex items-center gap-2 text-xs text-purple-700 font-medium">
                                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                                <span>Đã gửi thẻ gợi ý kết nối Admin cho khách</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // 4. Tin nhắn Khách hàng (Bên trái - Nền trắng bóng đổ nhẹ)
                  const customerName =
                    activeSession.account?.customer?.fullName ||
                    activeSession.account?.username ||
                    'Khách hàng';

                  return (
                    <div key={msg.id || index} className="flex justify-start gap-2.5 items-start">
                      <div className="w-8 h-8 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center text-xs font-bold mt-1 flex-shrink-0">
                        {customerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col items-start max-w-[70%]">
                        <div className="flex items-center gap-1.5 mb-1 ml-1">
                          <span className="text-xs font-semibold text-gray-700">
                            {customerName}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                        <div className="p-3.5 rounded-2xl rounded-tl-xs bg-white border border-gray-200 text-gray-900 text-sm whitespace-pre-wrap leading-relaxed shadow-xs">
                          {renderFormattedText(msg.content)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Khung Soạn thảo tin nhắn (Zalo Bottom Input Bar) */}
            <div className="p-4 bg-white border-t border-gray-200 flex-shrink-0">
              {isWaitingMode ? (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-amber-800 text-xs">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600" />
                    <span>
                      Cuộc trò chuyện đang ở hàng chờ. Hãy bấm <b>"Nhận cuộc trò chuyện"</b> để bắt đầu trả lời khách hàng.
                    </span>
                  </div>
                  <Button
                    type="primary"
                    size="small"
                    className="!bg-red-500 hover:!bg-red-600 font-semibold flex-shrink-0 shadow-xs"
                    onClick={handleClaim}
                  >
                    ⚡ Nhận ngay
                  </Button>
                </div>
              ) : isClaimedByOther ? (
                <div className="p-3 bg-gray-100 rounded-xl text-center text-gray-500 text-xs">
                  Cuộc trò chuyện này đang được xử lý bởi{' '}
                  <b>{activeSession.assignedAdmin?.username || 'Admin khác'}</b>. Bạn đang ở chế độ xem.
                </div>
              ) : activeSession.mode === 'ai' ? (
                <div className="p-3.5 bg-purple-50/80 border border-purple-200/80 rounded-xl flex items-center gap-3">
                  <Bot className="w-5 h-5 flex-shrink-0 text-purple-600" />
                  <div>
                    <p className="font-semibold text-purple-950 text-xs">
                      Khách hàng đang tương tác cùng Trợ lý AI Photobooth
                    </p>
                    <p className="text-[11px] text-purple-700 mt-0.5">
                      Đang ở chế độ xem nhật ký hội thoại (Chỉ xem). Admin không thể gửi tin nhắn nếu khách hàng chưa yêu cầu gặp Admin.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="space-y-2">
                  {activeSession.mode === 'resolved' && (
                    <div className="text-[11px] text-blue-600 bg-blue-50/70 border border-blue-200/60 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        Cuộc tư vấn này đã hoàn tất và được lưu trữ trong mục <b>"Đã xong"</b>. Bạn vẫn có thể gửi thêm tin nhắn hỗ trợ nếu cần.
                      </span>
                    </div>
                  )}
                  <div className="relative">
                    <textarea
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Nhập tin nhắn phản hồi cho khách hàng... (Nhấn Enter để gửi, Shift+Enter xuống dòng)"
                      rows={2}
                      className="w-full resize-none p-3.5 pr-12 rounded-xl bg-gray-50 border border-gray-200 focus:border-red-400 focus:bg-white text-sm outline-none transition-all placeholder:text-gray-400 text-gray-800 shadow-2xs"
                    />
                    <button
                      type="submit"
                      disabled={!inputMessage.trim() || sendingMessage}
                      className="absolute right-3.5 bottom-3.5 p-2 rounded-lg bg-red-500 text-white disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-red-600 transition-colors shadow-xs"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-gray-400">
            <MessageSquare className="w-16 h-16 text-gray-300 mb-3" />
            <h3 className="text-base font-bold text-gray-700">
              Chưa chọn cuộc trò chuyện
            </h3>
            <p className="text-xs max-w-sm text-gray-500 mt-1">
              Hãy chọn một khách hàng trong hàng chờ hoặc danh sách bên trái để xem nội dung và bắt đầu hỗ trợ.
            </p>
          </div>
        )}
      </div>

      {/* =========================================================================
          CỘT 3: BẢNG HỒ SƠ KHÁCH HÀNG & THÔNG TIN BOOKING (300px)
         ========================================================================= */}
      {showRightSidebar && activeSession && (
        <div className="w-[300px] flex-shrink-0 bg-white border-l border-gray-200 flex flex-col overflow-y-auto">
          {/* Header thông tin khách */}
          <div className="p-5 border-b border-gray-100 text-center bg-gray-50/50">
            <div className="w-16 h-16 rounded-full mx-auto mb-2 bg-red-100 text-red-600 flex items-center justify-center font-bold text-xl shadow-xs">
              {(
                activeSession.account?.customer?.fullName ||
                activeSession.account?.username ||
                'K'
              ).charAt(0).toUpperCase()}
            </div>
            <h3 className="font-bold text-base text-gray-900">
              {activeSession.account?.customer?.fullName ||
                activeSession.account?.customer?.full_name ||
                activeSession.account?.username}
            </h3>
            <span className="text-xs text-gray-500">
              @{activeSession.account?.username}
            </span>
          </div>

          <div className="p-5 space-y-5 text-xs">
            {/* Chi tiết liên hệ */}
            <div>
              <h4 className="font-bold uppercase tracking-wider text-[11px] text-gray-400 mb-2.5">
                Thông tin liên hệ
              </h4>
              <div className="space-y-2.5 text-gray-700">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span className="truncate">{activeSession.account?.email || 'Chưa cập nhật'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span>{activeSession.account?.customer?.phone || 'Chưa có số điện thoại'}</span>
                </div>
              </div>
            </div>

            {/* Chi tiết yêu cầu hỗ trợ */}
            <div>
              <h4 className="font-bold uppercase tracking-wider text-[11px] text-gray-400 mb-2.5">
                Chủ đề hỗ trợ
              </h4>
              <div className="p-3 bg-gray-50 rounded-xl space-y-2 border border-gray-100">
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Phân loại:</span>
                  <CategoryBadge category={activeSession.handoffCategory} />
                </div>
                <div>
                  <span className="text-gray-500 block mb-0.5">Lý do / Mô tả:</span>
                  <p className="font-semibold text-gray-800">
                    {activeSession.handoffReason || activeSession.title}
                  </p>
                </div>
                {activeSession.handoffRequestedAt && (
                  <div className="text-[11px] text-gray-400 pt-1.5 border-t border-gray-200">
                    Chờ từ: {new Date(activeSession.handoffRequestedAt).toLocaleTimeString('vi-VN')}
                  </div>
                )}
              </div>
            </div>

            {/* Đơn đặt lịch liên quan nếu có */}
            {linkedBooking ? (
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[11px] text-gray-400 mb-2.5 flex items-center justify-between">
                  <span>Đơn booking liên quan</span>
                  <AntTag color="cyan">#{linkedBooking.id?.slice(0, 8)}</AntTag>
                </h4>
                <div className="p-3.5 bg-gray-50 rounded-xl space-y-2.5 border border-gray-100">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Sự kiện:</span>
                    <span className="font-semibold text-gray-800">
                      {linkedBooking.event_type}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Trạng thái:</span>
                    <AntTag color={linkedBooking.status === 'confirmed' ? 'green' : 'orange'}>
                      {linkedBooking.status}
                    </AntTag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Tổng tiền:</span>
                    <span className="font-bold text-red-600">
                      {Number(linkedBooking.total_amount || 0).toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 text-gray-600">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-gray-400" />
                    <span className="truncate">{linkedBooking.address}</span>
                  </div>
                </div>
              </div>
            ) : activeSession.bookingId ? (
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[11px] text-gray-400 mb-2">
                  Mã Booking liên quan
                </h4>
                <div className="p-2.5 bg-gray-100 rounded-lg text-gray-700 font-mono text-xs">
                  {activeSession.bookingId}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminChatPage;
