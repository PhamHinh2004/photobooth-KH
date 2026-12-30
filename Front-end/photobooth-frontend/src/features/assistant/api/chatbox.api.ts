import axiosInstance from '../../../shared/api/axios';

export type ChatMode = 'ai' | 'waiting_admin' | 'admin' | 'resolved';

export type HandoffCategory = 'booking' | 'payment' | 'refund' | 'complaint' | 'other';

export type ChatMessageRole = 'user' | 'assistant' | 'system' | 'admin';

export interface ChatMessageItem {
  id: string;
  sessionId: string;
  role: ChatMessageRole;
  senderAccountId?: string | null;
  senderAccount?: {
    id: string;
    username?: string;
    customer?: {
      fullName?: string | null;
      full_name?: string | null;
      image?: string | null;
    } | null;
  } | null;
  content: string;
  metadata?: Record<string, any> | null;
  createdAt: string;
}

export interface ChatSessionItem {
  id: string;
  accountId: string;
  account?: {
    id: string;
    username: string;
    email: string;
    customer?: {
      fullName?: string | null;
      full_name?: string | null;
      phone?: string | null;
      image?: string | null;
    } | null;
  };
  title: string;
  mode: ChatMode;
  handoffCategory?: HandoffCategory | null;
  handoffReason?: string | null;
  handoffRequestedAt?: string | null;
  assignedAdminId?: string | null;
  assignedAdmin?: {
    id: string;
    username: string;
    email: string;
  } | null;
  bookingId?: string | null;
  resolvedAt?: string | null;
  messageCount?: number;
  lastMessageAt?: string | null;
  userLastReadAt?: string | null;
  adminLastReadAt?: string | null;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessageItem[];
  lastMessage?: ChatMessageItem | null;
  hasUnread?: boolean;
}

export interface SendMessagePayload {
  message: string;
  sessionId?: string;
  frameId?: string;
  bookingId?: string;
  memberCount?: number;
  style?: string;
  theme?: string;
  language?: string;
  history?: Array<{ role: ChatMessageRole; content: string }>;
}

export interface SendMessageResponse {
  success: boolean;
  reply: string;
  mode?: ChatMode;
  provider?: string;
  modelUsed?: string;
  sessionId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  isHandoffSuggestion?: boolean;
  isHandoffRequested?: boolean;
  category?: string;
  context?: {
    frameId?: string;
    frameName?: string;
    memberCount?: number;
  };
}

export interface AdminChatSummary {
  waitingCount: number;
  myActiveCount: number;
  resolvedCount: number;
  allActiveCount: number;
}

export interface AdminChatFilter {
  mode?: ChatMode;
  assigned?: 'me' | 'all' | 'unassigned';
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AdminChatListResponse {
  data: ChatSessionItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminSessionDetailResponse {
  session: ChatSessionItem;
  linkedBooking?: any;
}

export const chatboxApi = {
  // User APIs
  getSessions: async (): Promise<ChatSessionItem[]> => {
    const res = await axiosInstance.get<ChatSessionItem[]>('/chatbox/sessions');
    return res.data;
  },

  createSession: async (title?: string, bookingId?: string, language?: string): Promise<ChatSessionItem> => {
    const res = await axiosInstance.post<ChatSessionItem>('/chatbox/sessions', { title, bookingId, language });
    return res.data;
  },

  getSession: async (id: string): Promise<ChatSessionItem> => {
    const res = await axiosInstance.get<ChatSessionItem>(`/chatbox/sessions/${id}`);
    return res.data;
  },

  deleteSession: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await axiosInstance.delete<{ success: boolean; message: string }>(`/chatbox/sessions/${id}`);
    return res.data;
  },

  deleteAllSessions: async (): Promise<{ success: boolean; message: string }> => {
    const res = await axiosInstance.delete<{ success: boolean; message: string }>('/chatbox/sessions');
    return res.data;
  },

  deleteMessage: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await axiosInstance.delete<{ success: boolean; message: string }>(`/chatbox/messages/${id}`);
    return res.data;
  },

  sendMessage: async (payload: SendMessagePayload): Promise<SendMessageResponse> => {
    const res = await axiosInstance.post<SendMessageResponse>('/chatbox/message', payload, {
      timeout: 30000,
    });
    return res.data;
  },

  requestHandoff: async (
    sessionId: string,
    category?: HandoffCategory,
    reason?: string,
    bookingId?: string,
    language?: string,
  ): Promise<{ success: boolean; session: ChatSessionItem }> => {
    const res = await axiosInstance.post(`/chatbox/sessions/${sessionId}/handoff`, {
      category,
      reason,
      bookingId,
      language,
    });
    return res.data;
  },

  cancelHandoff: async (sessionId: string): Promise<{ success: boolean; session: ChatSessionItem }> => {
    const res = await axiosInstance.post(`/chatbox/sessions/${sessionId}/handoff/cancel`);
    return res.data;
  },

  markUserRead: async (sessionId: string): Promise<{ success: boolean }> => {
    const res = await axiosInstance.post(`/chatbox/sessions/${sessionId}/read`);
    return res.data;
  },

  // Admin APIs
  adminGetSummary: async (): Promise<AdminChatSummary> => {
    const res = await axiosInstance.get<AdminChatSummary>('/admin/chat/summary');
    return res.data;
  },

  adminGetSessions: async (filter?: AdminChatFilter): Promise<AdminChatListResponse> => {
    const res = await axiosInstance.get<AdminChatListResponse>('/admin/chat/sessions', {
      params: filter,
    });
    return res.data;
  },

  adminGetSessionDetail: async (id: string): Promise<AdminSessionDetailResponse> => {
    const res = await axiosInstance.get<AdminSessionDetailResponse>(`/admin/chat/sessions/${id}`);
    return res.data;
  },

  adminClaimSession: async (id: string): Promise<{ success: boolean; message: string; session: ChatSessionItem }> => {
    const res = await axiosInstance.post(`/admin/chat/sessions/${id}/claim`);
    return res.data;
  },

  adminReleaseSession: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await axiosInstance.post(`/admin/chat/sessions/${id}/release`);
    return res.data;
  },

  adminResolveSession: async (id: string): Promise<{ success: boolean; message: string; session: ChatSessionItem }> => {
    const res = await axiosInstance.post(`/admin/chat/sessions/${id}/resolve`);
    return res.data;
  },

  adminSendMessage: async (id: string, message: string): Promise<ChatMessageItem> => {
    const res = await axiosInstance.post<ChatMessageItem>(`/admin/chat/sessions/${id}/messages`, { message });
    return res.data;
  },

  adminMarkRead: async (id: string): Promise<{ success: boolean }> => {
    const res = await axiosInstance.post(`/admin/chat/sessions/${id}/read`);
    return res.data;
  },
};
