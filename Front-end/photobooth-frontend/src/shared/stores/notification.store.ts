import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { notificationApi } from '@/shared/api/notification.api';
import { API_SOCKET_ORIGIN } from '@/shared/api/apiConfig';
import type { NotificationItem } from '@/shared/types/notification.types';

let notificationSocket: Socket | null = null;

export interface AdminRealtimeAlert {
  id: string;
  type: string;
  booking_id?: string;
  event_type?: string;
  contact_name?: string;
  start_at?: string;
  end_at?: string;
  frames_count?: number;
  message?: string;
  receivedAt: string;
}

interface NotificationState {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  page: number;
  hasMore: boolean;
  total: number;
  isConnected: boolean;
  latestAdminAlert: AdminRealtimeAlert | null;

  fetchNotifications: (page?: number, append?: boolean) => Promise<void>;
  fetchUnreadCount: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  dismissAdminAlert: () => void;
  connectSocket: (token?: string) => void;
  disconnectSocket: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  loading: false,
  page: 1,
  hasMore: true,
  total: 0,
  isConnected: false,
  latestAdminAlert: null,

  fetchNotifications: async (page = 1, append = false) => {
    try {
      set({ loading: true });
      const res = await notificationApi.getNotifications(page, 15);
      set({
        notifications: append ? [...get().notifications, ...res.data] : res.data,
        total: res.total,
        page: res.page,
        hasMore: res.page < res.totalPages,
        unreadCount: res.unreadCount,
        loading: false,
      });
    } catch (error) {
      console.error('Failed to fetch notifications', error);
      set({ loading: false });
    }
  },

  fetchUnreadCount: async () => {
    try {
      const res = await notificationApi.getUnreadCount();
      set({ unreadCount: res.count });
    } catch (error) {
      console.error('Failed to fetch unread count', error);
    }
  },

  markAsRead: async (id: string) => {
    // Optimistic update
    const current = get().notifications;
    const target = current.find((n) => n.id === id);
    if (target && !target.is_read) {
      set({
        notifications: current.map((n) =>
          n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n,
        ),
        unreadCount: Math.max(0, get().unreadCount - 1),
      });
    }

    try {
      await notificationApi.markAsRead(id);
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  },

  markAllAsRead: async () => {
    // Optimistic update
    set({
      notifications: get().notifications.map((n) => ({
        ...n,
        is_read: true,
        read_at: new Date().toISOString(),
      })),
      unreadCount: 0,
    });

    try {
      await notificationApi.markAllAsRead();
    } catch (error) {
      console.error('Failed to mark all notifications as read', error);
    }
  },

  deleteNotification: async (id: string) => {
    const current = get().notifications;
    const target = current.find((n) => n.id === id);
    const wasUnread = target && !target.is_read;

    set({
      notifications: current.filter((n) => n.id !== id),
      total: Math.max(0, get().total - 1),
      unreadCount: wasUnread ? Math.max(0, get().unreadCount - 1) : get().unreadCount,
    });

    try {
      await notificationApi.deleteNotification(id);
    } catch (error) {
      console.error('Failed to delete notification', error);
    }
  },

  dismissAdminAlert: () => set({ latestAdminAlert: null }),

  connectSocket: (token?: string) => {
    if (!token) return;

    if (notificationSocket) {
      notificationSocket.disconnect();
      notificationSocket = null;
    }

    const socketUrl = `${API_SOCKET_ORIGIN}/notifications`;
    notificationSocket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      auth: { token },
      query: { token },
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    notificationSocket.on('connect_error', (err) => {
      console.warn('[Notification Socket] connect error:', err?.message);
    });

    notificationSocket.on('connect', () => {
      set({ isConnected: true });
    });

    notificationSocket.on('disconnect', () => {
      set({ isConnected: false });
    });

    // Nhận thông báo realtime mới
    notificationSocket.on('notification:new', (newNotification: NotificationItem) => {
      set((state) => {
        // Tránh trùng ID
        const exists = state.notifications.some((n) => n.id === newNotification.id);
        const updatedList = exists
          ? state.notifications.map((n) => (n.id === newNotification.id ? newNotification : n))
          : [newNotification, ...state.notifications];

        return {
          notifications: updatedList,
          unreadCount: state.unreadCount + 1,
          total: state.total + 1,
        };
      });
    });

    // Nhận cảnh báo realtime dành riêng cho admin_room (đơn mới, hủy lịch, nhắc trước 15p...)
    notificationSocket.on('admin:new_booking', (payload: any) => {
      set({
        latestAdminAlert: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: payload?.type || 'BOOKING_ALERT',
          booking_id: payload?.booking_id,
          event_type: payload?.event_type,
          contact_name: payload?.contact_name,
          start_at: payload?.start_at,
          end_at: payload?.end_at,
          frames_count: payload?.frames_count,
          message: payload?.message,
          receivedAt: new Date().toISOString(),
        },
      });
    });

    // Đồng bộ khi tab khác ấn "Đánh dấu tất cả đã đọc"
    notificationSocket.on('notification:read_all', () => {
      set((state) => ({
        notifications: state.notifications.map((n) => ({
          ...n,
          is_read: true,
          read_at: new Date().toISOString(),
        })),
        unreadCount: 0,
      }));
    });

    // Đồng bộ khi 1 thông báo được đọc
    notificationSocket.on('notification:read', ({ id }: { id: string }) => {
      set((state) => {
        const target = state.notifications.find((n) => n.id === id);
        const wasUnread = target && !target.is_read;

        return {
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n,
          ),
          unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
        };
      });
    });
  },

  disconnectSocket: () => {
    if (notificationSocket) {
      notificationSocket.disconnect();
      notificationSocket = null;
      set({ isConnected: false });
    }
  },
}));
