import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:dio/dio.dart';
import '../core/app_colors.dart';
import '../core/api_client.dart';
import '../core/socket_service.dart';
import '../providers/auth_provider.dart';
import 'home_screen.dart';
import 'matchmaking_screen.dart';
import 'my_bookings_screen.dart';
import 'login_screen.dart';
import 'register_screen.dart';
import 'admin_dashboard_screen.dart';
import 'admin_bookings_screen.dart';
import 'staff_notice_screen.dart';
import '../widgets/swiss_app_bar.dart';
import '../widgets/swiss_button.dart';
import '../widgets/swiss_badge.dart';
import '../widgets/customer_match_stats_card.dart';

class MainTabScreen extends StatefulWidget {
  const MainTabScreen({super.key});

  @override
  State<MainTabScreen> createState() => _MainTabScreenState();
}

class _MainTabScreenState extends State<MainTabScreen> {
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    SocketService().initSocket();
    SocketService().on('customer:membership_updated', _handleMembershipUpdated);
  }

  void _handleMembershipUpdated(dynamic data) {
    if (!mounted || data is! Map) return;
    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final currentUser = authProvider.user;
    if (currentUser == null || !currentUser.isCustomer) return;

    final updatedId = int.tryParse(data['customer_id']?.toString() ?? '');
    final newTier = data['membership_tier']?.toString();
    if (updatedId == currentUser.id && newTier != null && newTier.isNotEmpty) {
      authProvider.updateMembershipTierLocally(newTier);
    }
  }

  @override
  void dispose() {
    SocketService().off('customer:membership_updated');
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);
    final user = authProvider.user;

    // Nhân viên lễ tân được phân công làm việc trên Web Staff Dashboard
    if (user?.role == 'staff') {
      return const StaffNoticeScreen();
    }

    final isLoggedIn = authProvider.isAuthenticated;
    final isAdmin = user?.role == 'admin';

    final List<Widget> screens = [
      const HomeScreen(),
      const MatchmakingScreen(),
      if (isAdmin) const AdminDashboardScreen(),
      if (isAdmin)
        const AdminBookingsScreen()
      else
        (isLoggedIn ? const MyBookingsScreen() : const GuestPromptTab(type: 'bookings')),
      isLoggedIn ? const ProfileTab() : const GuestProfileTab(),
    ];

    final activeIndex = _currentIndex >= screens.length ? 0 : _currentIndex;

    return Scaffold(
      body: IndexedStack(
        index: activeIndex,
        children: screens,
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: AppColors.canvas,
          border: Border(top: BorderSide(color: AppColors.border, width: 1.0)),
        ),
        child: BottomNavigationBar(
          currentIndex: activeIndex,
          onTap: (index) {
            setState(() {
              _currentIndex = index;
            });
            // Tự đồng bộ hạng hội viên & hồ sơ mới nhất mỗi khi mở tab Tài khoản
            if (isLoggedIn && index == screens.length - 1) {
              authProvider.refreshProfile();
            }
          },
          backgroundColor: AppColors.canvas,
          selectedItemColor: AppColors.primary,
          unselectedItemColor: AppColors.textSecondary,
          selectedFontSize: 11,
          unselectedFontSize: 11,
          selectedLabelStyle: const TextStyle(fontWeight: FontWeight.w800, letterSpacing: -0.2),
          unselectedLabelStyle: const TextStyle(fontWeight: FontWeight.w600),
          type: BottomNavigationBarType.fixed,
          elevation: 0,
          items: [
            const BottomNavigationBarItem(
              icon: Icon(Icons.sports_soccer, size: 22),
              activeIcon: Icon(Icons.sports_soccer, size: 22),
              label: 'Sân bóng',
            ),
            const BottomNavigationBarItem(
              icon: Icon(Icons.handshake_outlined, size: 22),
              activeIcon: Icon(Icons.handshake, size: 22),
              label: 'Ghép trận',
            ),
            if (isAdmin)
              const BottomNavigationBarItem(
                icon: Icon(Icons.dashboard_outlined, size: 22),
                activeIcon: Icon(Icons.dashboard, size: 22),
                label: 'Quản trị',
              ),
            BottomNavigationBarItem(
              icon: Icon(isAdmin ? Icons.receipt_long_outlined : Icons.confirmation_number_outlined, size: 22),
              activeIcon: Icon(isAdmin ? Icons.receipt_long : Icons.confirmation_number, size: 22),
              label: isAdmin ? 'Quản lý đơn' : 'Vé của tôi',
            ),
            const BottomNavigationBarItem(
              icon: Icon(Icons.person_outline, size: 22),
              activeIcon: Icon(Icons.person, size: 22),
              label: 'Tài khoản',
            ),
          ],
        ),
      ),
    );
  }
}

// Giao diện gợi ý đăng nhập cho Khách Vãng Lai ở Tab Vé Của Tôi
class GuestPromptTab extends StatelessWidget {
  final String type;
  const GuestPromptTab({super.key, required this.type});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: const SwissAppBar(
        title: 'VÉ CỦA TÔI',
        subtitle: 'DIGITAL MATCH PASS SYSTEM',
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 28.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: AppColors.emeraldBg,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: AppColors.primaryLight, width: 1),
                ),
                alignment: Alignment.center,
                child: const Text('⚽', style: TextStyle(fontSize: 32)),
              ),
              const SizedBox(height: 20),
              const Text(
                'BẠN CHƯA ĐĂNG NHẬP',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.pitchBlack,
                  letterSpacing: -0.2,
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Vui lòng đăng nhập để tra cứu danh sách vé điện tử, mã QR check-in và lịch sử các trận đấu đã đặt.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
              ),
              const SizedBox(height: 24),
              SwissButton(
                text: 'ĐĂNG NHẬP NGAY →',
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LoginScreen()),
                  );
                },
                variant: SwissButtonVariant.primary,
                isFullWidth: true,
                height: 44,
              ),
              const SizedBox(height: 12),
              SwissButton(
                text: 'Chưa có tài khoản? Đăng ký ngay',
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const RegisterScreen()),
                  );
                },
                variant: SwissButtonVariant.outline,
                isFullWidth: true,
                height: 40,
                fontSize: 12,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// Giao diện Khách Vãng Lai ở Tab Tài Khoản
class GuestProfileTab extends StatelessWidget {
  const GuestProfileTab({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: const SwissAppBar(
        title: 'TÀI KHOẢN',
        subtitle: 'TRUNG TÂM HỘI VIÊN & HỖ TRỢ',
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          children: [
            const SizedBox(height: 16),
            Center(
              child: Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: AppColors.border, width: 1),
                ),
                alignment: Alignment.center,
                child: const Icon(Icons.person_outline, size: 36, color: AppColors.textSecondary),
              ),
            ),
            const SizedBox(height: 14),
            const Text(
              'KHÁCH VÃNG LAI',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.pitchBlack,
                letterSpacing: -0.2,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Chưa kích hoạt phiên đăng nhập',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
            ),
            const SizedBox(height: 24),

            SwissButton(
              text: 'ĐĂNG NHẬP / ĐĂNG KÝ HỘI VIÊN →',
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const LoginScreen()),
                );
              },
              variant: SwissButtonVariant.primary,
              isFullWidth: true,
              height: 44,
            ),
            const SizedBox(height: 28),

            // Thông tin hỗ trợ
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.canvas,
                borderRadius: BorderRadius.circular(4),
                border: Border.all(color: AppColors.border, width: 1),
              ),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'HỖ TRỢ TRỰC TUYẾN 24/7',
                    style: TextStyle(
                      color: AppColors.pitchBlack,
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                      letterSpacing: 0.3,
                    ),
                  ),
                  SizedBox(height: 12),
                  Row(
                    children: [
                      Icon(Icons.phone, color: AppColors.primary, size: 16),
                      SizedBox(width: 10),
                      Text('Hotline: 0987 654 321', style: TextStyle(color: AppColors.textSecondary, fontSize: 13, fontWeight: FontWeight.w600)),
                    ],
                  ),
                  SizedBox(height: 8),
                  Row(
                    children: [
                      Icon(Icons.location_on_outlined, color: AppColors.primary, size: 16),
                      SizedBox(width: 10),
                      Text('Hệ thống sân bóng đá tiêu chuẩn FIFA', style: TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// Giao diện Hồ sơ khi đã đăng nhập
class ProfileTab extends StatelessWidget {
  const ProfileTab({super.key});

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);
    final user = authProvider.user;
    final isAdmin = user?.role == 'admin';

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: const SwissAppBar(
        title: 'HỒ SƠ TÀI KHOẢN',
        subtitle: 'THÔNG TIN HỘI VIÊN & PHÂN QUYỀN',
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () => authProvider.refreshProfile(),
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20.0),
          child: Column(
            children: [
              const SizedBox(height: 10),
              Center(
                child: Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: AppColors.emeraldBg,
                    borderRadius: BorderRadius.circular(4),
                    border: Border.all(color: AppColors.primary, width: 1.5),
                  ),
                  alignment: Alignment.center,
                  child: const Text('👤', style: TextStyle(fontSize: 32)),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                user?.fullName ?? 'Hội viên Sân Bóng Xanh',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.pitchBlack,
                  letterSpacing: -0.3,
                ),
              ),
              const SizedBox(height: 6),
              SwissBadge(
                label: user?.role == 'admin'
                    ? 'QUẢN TRỊ VIÊN / CHỦ SÂN'
                    : user?.role == 'staff'
                        ? 'NHÂN VIÊN TRỰC BAN'
                        : (user?.membershipTierLabel ?? 'THÀNH VIÊN THƯỜNG'),
                variant: user?.role == 'admin'
                    ? SwissBadgeVariant.danger
                    : user?.role == 'staff'
                        ? SwissBadgeVariant.info
                        : (user?.normalizedMembershipTier == 'vip' || user?.normalizedMembershipTier == 'gold')
                            ? SwissBadgeVariant.warning
                            : user?.normalizedMembershipTier == 'silver'
                                ? SwissBadgeVariant.neutral
                                : SwissBadgeVariant.success,
              ),
              const SizedBox(height: 20),

            // Banner mở Dashboard Quản Trị dành riêng cho Chủ sân
            if (isAdmin) ...[
              Container(
                width: double.infinity,
                margin: const EdgeInsets.only(bottom: 16),
                decoration: BoxDecoration(
                  color: const Color(0xFF0A3D24),
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: AppColors.primaryDark, width: 1),
                ),
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(4),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const AdminDashboardScreen()),
                      );
                    },
                    child: Padding(
                      padding: const EdgeInsets.all(14.0),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: AppColors.primary,
                              borderRadius: BorderRadius.circular(4),
                            ),
                            child: const Icon(Icons.admin_panel_settings, color: Colors.white, size: 22),
                          ),
                          const SizedBox(width: 12),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'BẢNG ĐIỀU HÀNH CHỦ SÂN',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w800,
                                    fontSize: 13,
                                    letterSpacing: 0.3,
                                  ),
                                ),
                                SizedBox(height: 2),
                                Text(
                                  'Xem doanh thu, duyệt đơn & bảo trì sân',
                                  style: TextStyle(color: Color(0xFFA7F3D0), fontSize: 11),
                                ),
                              ],
                            ),
                          ),
                          const Icon(Icons.arrow_forward_ios, color: Colors.white70, size: 14),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],

            // Thống kê số trận khách hàng đã đá (Phase 22)
            if (!isAdmin && user?.role == 'customer')
              CustomerMatchStatsCard(customerId: user?.id),

            _buildProfileItem(Icons.phone_android, 'Số điện thoại', user?.phone ?? 'Chưa cập nhật'),
            _buildProfileItem(Icons.badge_outlined, 'Tên đăng nhập', user?.username ?? 'Chưa cập nhật'),
            if (user?.email != null) _buildProfileItem(Icons.email_outlined, 'Email liên hệ', user!.email!),
            const SizedBox(height: 20),

            // Nút Đổi mật khẩu
            SwissButton(
              text: '🔒 ĐỔI MẬT KHẨU TÀI KHOẢN',
              onPressed: () => _showChangePasswordDialog(context),
              variant: SwissButtonVariant.outline,
              isFullWidth: true,
              height: 44,
            ),
            const SizedBox(height: 10),

            // Nút Đăng xuất
            SwissButton(
              text: 'ĐĂNG XUẤT TÀI KHOẢN',
              onPressed: () async {
                final confirm = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    backgroundColor: AppColors.canvas,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(4),
                      side: const BorderSide(color: AppColors.border, width: 1),
                    ),
                    title: const Text(
                      'Đăng xuất',
                      style: TextStyle(color: AppColors.pitchBlack, fontWeight: FontWeight.w800),
                    ),
                    content: const Text(
                      'Bạn có chắc chắn muốn đăng xuất tài khoản?',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                    actions: [
                      SwissButton(
                        text: 'Hủy',
                        onPressed: () => Navigator.of(ctx).pop(false),
                        variant: SwissButtonVariant.outline,
                        height: 36,
                      ),
                      const SizedBox(width: 8),
                      SwissButton(
                        text: 'Đăng xuất',
                        onPressed: () => Navigator.of(ctx).pop(true),
                        variant: SwissButtonVariant.danger,
                        height: 36,
                      ),
                    ],
                  ),
                );

                if (confirm == true && context.mounted) {
                  await authProvider.logout();
                }
              },
              variant: SwissButtonVariant.danger,
              isFullWidth: true,
              height: 44,
            ),
          ],
        ),
        ),
      ),
    );
  }

  Widget _buildProfileItem(IconData icon, String title, String value) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.canvas,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Row(
        children: [
          Icon(icon, color: AppColors.primary, size: 18),
          const SizedBox(width: 12),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title.toUpperCase(),
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.3,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: const TextStyle(
                  color: AppColors.pitchBlack,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _showChangePasswordDialog(BuildContext context) {
    final oldPasswordController = TextEditingController();
    final newPasswordController = TextEditingController();
    final confirmPasswordController = TextEditingController();
    bool obscureOld = true;
    bool obscureNew = true;
    bool obscureConfirm = true;
    bool isLoading = false;
    String? errorMessage;

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setState) {
          return AlertDialog(
            backgroundColor: AppColors.surface,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: const Row(
              children: [
                Icon(Icons.lock_reset, color: AppColors.primary),
                SizedBox(width: 10),
                Text('Đổi mật khẩu', style: TextStyle(color: AppColors.textPrimary, fontSize: 18, fontWeight: FontWeight.bold)),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (errorMessage != null)
                    Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.danger.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: AppColors.danger),
                      ),
                      child: Text(
                        errorMessage!,
                        style: const TextStyle(color: AppColors.danger, fontSize: 13),
                      ),
                    ),
                  TextField(
                    controller: oldPasswordController,
                    obscureText: obscureOld,
                    style: const TextStyle(color: AppColors.textPrimary),
                    decoration: InputDecoration(
                      labelText: 'Mật khẩu hiện tại',
                      labelStyle: const TextStyle(color: AppColors.textSecondary),
                      prefixIcon: const Icon(Icons.lock_outline, color: AppColors.primaryLight),
                      suffixIcon: IconButton(
                        icon: Icon(obscureOld ? Icons.visibility_off : Icons.visibility, color: AppColors.textMuted),
                        onPressed: () => setState(() => obscureOld = !obscureOld),
                      ),
                      filled: true,
                      fillColor: AppColors.background,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: newPasswordController,
                    obscureText: obscureNew,
                    style: const TextStyle(color: AppColors.textPrimary),
                    decoration: InputDecoration(
                      labelText: 'Mật khẩu mới (tối thiểu 6 ký tự)',
                      labelStyle: const TextStyle(color: AppColors.textSecondary),
                      prefixIcon: const Icon(Icons.vpn_key_outlined, color: AppColors.primaryLight),
                      suffixIcon: IconButton(
                        icon: Icon(obscureNew ? Icons.visibility_off : Icons.visibility, color: AppColors.textMuted),
                        onPressed: () => setState(() => obscureNew = !obscureNew),
                      ),
                      filled: true,
                      fillColor: AppColors.background,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: confirmPasswordController,
                    obscureText: obscureConfirm,
                    style: const TextStyle(color: AppColors.textPrimary),
                    decoration: InputDecoration(
                      labelText: 'Nhập lại mật khẩu mới',
                      labelStyle: const TextStyle(color: AppColors.textSecondary),
                      prefixIcon: const Icon(Icons.check_circle_outline, color: AppColors.primaryLight),
                      suffixIcon: IconButton(
                        icon: Icon(obscureConfirm ? Icons.visibility_off : Icons.visibility, color: AppColors.textMuted),
                        onPressed: () => setState(() => obscureConfirm = !obscureConfirm),
                      ),
                      filled: true,
                      fillColor: AppColors.background,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: isLoading ? null : () => Navigator.of(ctx).pop(),
                child: const Text('Hủy', style: TextStyle(color: AppColors.textSecondary)),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                ),
                onPressed: isLoading
                    ? null
                    : () async {
                        final oldPass = oldPasswordController.text.trim();
                        final newPass = newPasswordController.text.trim();
                        final confirmPass = confirmPasswordController.text.trim();

                        if (oldPass.isEmpty || newPass.isEmpty || confirmPass.isEmpty) {
                          setState(() => errorMessage = 'Vui lòng nhập đầy đủ các trường thông tin');
                          return;
                        }
                        if (newPass.length < 6) {
                          setState(() => errorMessage = 'Mật khẩu mới phải có tối thiểu 6 ký tự');
                          return;
                        }
                        if (newPass != confirmPass) {
                          setState(() => errorMessage = 'Mật khẩu xác nhận không khớp');
                          return;
                        }

                        setState(() {
                          isLoading = true;
                          errorMessage = null;
                        });

                        try {
                          final res = await ApiClient().dio.post(
                            '/auth/change-password',
                            data: {
                              'old_password': oldPass,
                              'new_password': newPass,
                            },
                          );

                          if (ctx.mounted) {
                            Navigator.of(ctx).pop();
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(res.data['message'] ?? 'Đổi mật khẩu thành công!'),
                                backgroundColor: AppColors.success,
                              ),
                            );
                          }
                        } on DioException catch (e) {
                          setState(() {
                            isLoading = false;
                            errorMessage = e.response?.data?['message'] ?? 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ!';
                          });
                        } catch (e) {
                          setState(() {
                            isLoading = false;
                            errorMessage = 'Đã có lỗi xảy ra. Vui lòng thử lại sau!';
                          });
                        }
                      },
                child: isLoading
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('CẬP NHẬT'),
              ),
            ],
          );
        },
      ),
    );
  }
}
