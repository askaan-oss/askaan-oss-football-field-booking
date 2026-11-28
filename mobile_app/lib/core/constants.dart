import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_dotenv/flutter_dotenv.dart';

class ApiConstants {
  static bool _isValidHttpUrl(String? raw) {
    if (raw == null || raw.isEmpty) return false;
    final uri = Uri.tryParse(raw);
    if (uri == null) return false;
    return (uri.scheme == 'http' || uri.scheme == 'https') && uri.host.isNotEmpty;
  }

  static bool get _isPhysicalDevice {
    final raw = dotenv.maybeGet('IS_PHYSICAL_DEVICE')?.trim().toLowerCase();
    return raw == 'true' || raw == '1' || raw == 'yes';
  }

  static String _resolveHostForDevice(String rawUrl) {
    final cleaned = rawUrl.replaceAll(RegExp(r'/+$'), '');
    if (kIsWeb) return cleaned;

    final uri = Uri.tryParse(cleaned);
    if (uri == null) return cleaned;

    final isLoopback = uri.host == 'localhost' || uri.host == '127.0.0.1';
    final lanIp = dotenv.maybeGet('LAN_IP')?.trim();

    if (_isPhysicalDevice) {
      if ((isLoopback || uri.host == '10.0.2.2') &&
          lanIp != null &&
          lanIp.isNotEmpty) {
        return uri.replace(host: lanIp).toString();
      }
      return cleaned;
    }

    // Máy ảo Android Emulator: tự động chuyển localhost / 127.0.0.1 -> 10.0.2.2
    if (Platform.isAndroid && isLoopback) {
      return uri.replace(host: '10.0.2.2').toString();
    }

    return cleaned;
  }

  /// Nguồn duy nhất nối Backend: đọc API_BASE_URL từ assets/env/.env và tự động map host theo thiết bị
  static String get baseUrl {
    final envUrl = dotenv.maybeGet('API_BASE_URL')?.trim();
    if (_isValidHttpUrl(envUrl)) {
      return _resolveHostForDevice(envUrl!);
    }

    final port = dotenv.maybeGet('BACKEND_PORT')?.trim();
    final resolvedPort = (port != null && port.isNotEmpty) ? port : '5000';

    if (!kIsWeb && _isPhysicalDevice) {
      final lanIp = dotenv.maybeGet('LAN_IP')?.trim();
      if (lanIp != null && lanIp.isNotEmpty) {
        return 'http://$lanIp:$resolvedPort/api';
      }
    }

    if (!kIsWeb && Platform.isAndroid) {
      return 'http://10.0.2.2:$resolvedPort/api';
    }
    return 'http://localhost:$resolvedPort/api';
  }

  /// Domain gốc cho ảnh tĩnh (/uploads/...) — tự động cắt /api
  static String get hostUrl {
    return baseUrl.replaceFirst(RegExp(r'/api/?$'), '');
  }

  /// URL kết nối WebSocket (Socket.io) — ưu tiên SOCKET_URL trong .env nếu có, tự động map 10.0.2.2
  static String get socketUrl {
    final envSocketUrl = dotenv.maybeGet('SOCKET_URL')?.trim();
    if (_isValidHttpUrl(envSocketUrl)) {
      return _resolveHostForDevice(envSocketUrl!);
    }
    return hostUrl;
  }

  /// Chuẩn hóa URL hình ảnh từ Backend
  static String formatImageUrl(String? path) {
    if (path == null || path.isEmpty) {
      return 'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?w=600';
    }
    if (path.startsWith('data:image')) {
      return path;
    }
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path
          .replaceFirst('http://localhost:5000', hostUrl)
          .replaceFirst('http://127.0.0.1:5000', hostUrl);
    }
    final cleanPath = path.startsWith('/') ? path : '/$path';
    return '$hostUrl$cleanPath';
  }

  /// Giá trị dự phòng tối thiểu khi mất mạng không gọi được GET /api/payment-settings
  static const String vietQrBankId = 'MB';
  static const String vietQrAccountNo = '0987654321';
  static const String vietQrAccountName = 'SAN BONG DA ASKAAN';
}
