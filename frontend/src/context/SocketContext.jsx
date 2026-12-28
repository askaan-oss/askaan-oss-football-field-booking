import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

const getSocketUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL;
  }
  if (import.meta.env.VITE_API_BASE_URL) {
    // Tự động bóc tách gốc domain từ API Base URL (bỏ /api ở cuối)
    return import.meta.env.VITE_API_BASE_URL.replace(/\/api\/?$/, '');
  }
  if (import.meta.env.PROD && typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:5000';
};

const SOCKET_URL = getSocketUrl();

export function SocketProvider({ children }) {
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef(null);
  const pendingHoldRef = useRef(null);

  useEffect(() => {
    // Khởi tạo kết nối Socket.io Client
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('⚡ [SOCKET.IO] Đã kết nối WebSocket tới Server:', socket.id);
      setIsConnected(true);
      if (pendingHoldRef.current) {
        const pending = pendingHoldRef.current;
        pendingHoldRef.current = null;
        socket.emit('hold_slot', pending);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('⚡ [SOCKET.IO] Mất kết nối WebSocket:', reason);
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.warn('⚠️ [SOCKET.IO] Lỗi kết nối WebSocket:', error.message);
    });

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, []);

  // Đăng ký theo dõi slot theo ngày
  const subscribeDate = (date) => {
    if (socketRef.current && socketRef.current.connected && date) {
      socketRef.current.emit('subscribe_date', date);
      console.log('📡 [SOCKET.IO] Đã subscribe theo dõi ngày:', date);
    }
  };

  // Hủy theo dõi ngày
  const leaveDate = (date) => {
    if (socketRef.current && socketRef.current.connected && date) {
      socketRef.current.emit('leave_date', date);
      console.log('📡 [SOCKET.IO] Rời theo dõi ngày:', date);
    }
  };

  // Tạm giữ slot (Vàng - 5 phút TTL)
  const holdSlot = (data) => {
    if (socketRef.current && socketRef.current.connected) {
      pendingHoldRef.current = null;
      socketRef.current.emit('hold_slot', data);
    } else {
      pendingHoldRef.current = data;
    }
  };

  // Hủy giữ slot (Nhả về Xanh)
  const releaseSlot = (data) => {
    pendingHoldRef.current = null;
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('release_slot', data);
    }
  };

  // Lắng nghe sự kiện
  const on = (event, callback) => {
    if (socketRef.current) {
      socketRef.current.on(event, callback);
    }
  };

  // Hủy lắng nghe sự kiện
  const off = (event, callback) => {
    if (socketRef.current) {
      socketRef.current.off(event, callback);
    }
  };

  return (
    <SocketContext.Provider
      value={{
        socket: socketRef.current,
        isConnected,
        subscribeDate,
        leaveDate,
        holdSlot,
        releaseSlot,
        on,
        off
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket phải được sử dụng bên trong SocketProvider');
  }
  return context;
}
