import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'constants.dart';

class SocketService {
  static final SocketService _instance = SocketService._internal();
  factory SocketService() => _instance;
  SocketService._internal();

  IO.Socket? _socket;
  bool _isConnected = false;
  String? _currentSubscribedDate;
  Map<String, dynamic>? _pendingHold;

  bool get isConnected => _isConnected;
  String? get currentSubscribedDate => _currentSubscribedDate;
  String? get socketId => _socket?.id;

  /// Khởi tạo kết nối Socket.io tới máy chủ Backend
  void initSocket() {
    if (_socket != null) {
      if (!_socket!.connected) {
        _socket!.connect();
      }
      return;
    }

    final serverUrl = ApiConstants.hostUrl;
    debugPrint('⚡ [FLUTTER SOCKET.IO] Đang kết nối tới: $serverUrl');

    _socket = IO.io(
      serverUrl,
      IO.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .enableAutoConnect()
          .enableReconnection()
          .setReconnectionAttempts(10)
          .setReconnectionDelay(2000)
          .build(),
    );

    _socket!.onConnect((_) {
      _isConnected = true;
      debugPrint('⚡ [FLUTTER SOCKET.IO] Kết nối thành công! Socket ID: ${_socket?.id}');
      // Phục hồi lại phòng subscription nếu trước đó đã có ngày
      if (_currentSubscribedDate != null) {
        subscribeDate(_currentSubscribedDate!);
      }
      if (_pendingHold != null) {
        final pending = _pendingHold!;
        _pendingHold = null;
        _socket!.emit('hold_slot', pending);
      }
    });

    _socket!.onDisconnect((reason) {
      _isConnected = false;
      debugPrint('⚡ [FLUTTER SOCKET.IO] Mất kết nối: $reason');
    });

    _socket!.onConnectError((data) {
      debugPrint('⚠️ [FLUTTER SOCKET.IO] Lỗi kết nối: $data');
    });
  }

  /// Tự động kết nối lại khi thiết bị mở lại từ chế độ sleep/background
  void reconnectIfNeeded() {
    if (_socket == null) {
      initSocket();
    } else if (!_socket!.connected) {
      debugPrint('⚡ [FLUTTER SOCKET.IO] Tái kết nối sau khi Resume App...');
      _socket!.connect();
    }
  }

  /// Đăng ký theo dõi biến động slot theo ngày đá
  void subscribeDate(String date) {
    _currentSubscribedDate = date;
    if (_socket != null && _socket!.connected) {
      _socket!.emit('subscribe_date', date);
      debugPrint('📡 [FLUTTER SOCKET.IO] Đã subscribe_date: $date');
    }
  }

  /// Hủy theo dõi ngày cũ
  void leaveDate(String date) {
    if (_currentSubscribedDate == date) {
      _currentSubscribedDate = null;
    }
    if (_socket != null && _socket!.connected) {
      _socket!.emit('leave_date', date);
      debugPrint('📡 [FLUTTER SOCKET.IO] Rời phòng theo dõi ngày: $date');
    }
  }

  /// Tạm giữ slot (Vàng - 5 phút TTL)
  void holdSlot(Map<String, dynamic> data) {
    if (_socket != null && _socket!.connected) {
      _pendingHold = null;
      _socket!.emit('hold_slot', data);
    } else {
      _pendingHold = data;
      reconnectIfNeeded();
    }
  }

  /// Hủy giữ slot (Nhả về Xanh)
  void releaseSlot(Map<String, dynamic> data) {
    _pendingHold = null;
    if (_socket != null && _socket!.connected) {
      _socket!.emit('release_slot', data);
    }
  }

  /// Đăng ký lắng nghe sự kiện
  void on(String event, Function(dynamic data) handler) {
    _socket?.on(event, handler);
  }

  /// Hủy lắng nghe sự kiện
  void off(String event, [Function(dynamic data)? handler]) {
    if (handler != null) {
      _socket?.off(event, handler);
    } else {
      _socket?.off(event);
    }
  }

  /// Ngắt kết nối socket khi đăng xuất hoặc đóng app
  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
    _isConnected = false;
    _currentSubscribedDate = null;
    _pendingHold = null;
  }
}
