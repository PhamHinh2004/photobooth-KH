import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_SOCKET_ORIGIN } from '@/shared/api/apiConfig';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ChatMessageItem, ChatSessionItem } from '@/features/assistant/api/chatbox.api';

let sharedChatSocket: Socket | null = null;

export const useChatSocket = (sessionId?: string) => {
  const token = useAuthStore((s) => s.token);
  const [isConnected, setIsConnected] = useState(false);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  currentSessionIdRef.current = sessionId;

  useEffect(() => {
    if (!token) {
      if (sharedChatSocket) {
        sharedChatSocket.disconnect();
        sharedChatSocket = null;
      }
      setIsConnected(false);
      return;
    }

    if (!sharedChatSocket || !sharedChatSocket.connected) {
      sharedChatSocket = io(`${API_SOCKET_ORIGIN}/chat`, {
        transports: ['websocket'],
        auth: { token },
      });

      sharedChatSocket.on('connect', () => {
        setIsConnected(true);
        if (currentSessionIdRef.current) {
          sharedChatSocket?.emit('join:session', currentSessionIdRef.current);
        }
      });

      sharedChatSocket.on('disconnect', () => {
        setIsConnected(false);
      });
    } else {
      setIsConnected(sharedChatSocket.connected);
      if (sessionId) {
        sharedChatSocket.emit('join:session', sessionId);
      }
    }

    return () => {
      // Do not destroy the shared connection immediately on unmount, but leave session room
      if (sessionId && sharedChatSocket?.connected) {
        sharedChatSocket.emit('leave:session', sessionId);
      }
    };
  }, [token, sessionId]);

  const joinSession = useCallback((sid: string) => {
    if (sharedChatSocket?.connected && sid) {
      sharedChatSocket.emit('join:session', sid);
    }
  }, []);

  const leaveSession = useCallback((sid: string) => {
    if (sharedChatSocket?.connected && sid) {
      sharedChatSocket.emit('leave:session', sid);
    }
  }, []);

  const onMessage = useCallback((callback: (msg: ChatMessageItem) => void) => {
    if (!sharedChatSocket) return () => {};
    sharedChatSocket.on('chat:message', callback);
    return () => {
      sharedChatSocket?.off('chat:message', callback);
    };
  }, []);

  const onSessionUpdated = useCallback((callback: (session: ChatSessionItem) => void) => {
    if (!sharedChatSocket) return () => {};
    sharedChatSocket.on('chat:session-updated', callback);
    return () => {
      sharedChatSocket?.off('chat:session-updated', callback);
    };
  }, []);

  const onInboxChanged = useCallback((callback: (session: ChatSessionItem) => void) => {
    if (!sharedChatSocket) return () => {};
    sharedChatSocket.on('inbox:changed', callback);
    return () => {
      sharedChatSocket?.off('inbox:changed', callback);
    };
  }, []);

  const onInboxPreview = useCallback((callback: (data: any) => void) => {
    if (!sharedChatSocket) return () => {};
    sharedChatSocket.on('inbox:message_preview', callback);
    return () => {
      sharedChatSocket?.off('inbox:message_preview', callback);
    };
  }, []);

  return {
    socket: sharedChatSocket,
    isConnected,
    joinSession,
    leaveSession,
    onMessage,
    onSessionUpdated,
    onInboxChanged,
    onInboxPreview,
  };
};

