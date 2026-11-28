class ApiEndpoints {
  // Xác thực & Tài khoản
  static const String customerLogin = '/auth/customer/login';
  static const String customerRegister = '/auth/customer/register';
  static const String authProfile = '/auth/me';
  static const String sendForgotPasswordOtp = '/auth/forgot-password/send-otp';
  static const String verifyForgotPasswordOtp = '/auth/forgot-password/verify-otp';
  static const String resetForgotPassword = '/auth/forgot-password/reset';

  // Sân bóng
  static const String pitches = '/pitches';
  static String pitchDetail(int id) => '/pitches/$id';
  static const String timeSlots = '/pitches/time-slots';
  static const String timeRules = '/pitches/time-rules';
  static String pitchReviews(int pitchId) => '/pitches/$pitchId/reviews';

  // Đặt sân & Lịch sân
  static const String checkAvailability = '/bookings/check-availability';
  static const String createOnlineBooking = '/bookings/online';
  static const String myBookings = '/bookings/my';
  static String bookingDetail(int id) => '/bookings/$id';
  static String cancelBooking(int id) => '/bookings/$id/cancel';

  // Dịch vụ quầy nước
  static const String services = '/services';
  static const String orderService = '/services/order';
  static String bookingServices(int bookingId) => '/services/order/$bookingId';

  // Sàn ghép trận & Tìm bạn đá bóng (Phase 17)
  static const String matchmaking = '/matchmaking';
  static String closeMatchmaking(int id) => '/matchmaking/$id/close';
  static String deleteMatchmaking(int id) => '/matchmaking/$id';

  // Cấu hình thanh toán & Mã QR (Phase 21B)
  static const String paymentSettings = '/payment-settings';

  // Thống kê số trận khách hàng đã đá (Phase 22)
  static String customerMatchStats(dynamic customerId) =>
      '/customers/$customerId/match-stats';

  // Tuyến đường Quản trị viên & Chủ sân (Admin Mobile Dashboard)
  static const String allBookings = '/bookings';
  static String updateBookingStatus(int id) => '/bookings/$id/status';
  static String checkinBooking(int id) => '/bookings/$id/checkin';
  static const String pitchesAll = '/pitches?all=true';
  static String updatePitchStatus(int id) => '/pitches/$id/status';
  static const String staffList = '/auth/staff';
}
