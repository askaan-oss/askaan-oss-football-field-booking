import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import 'package:dio/dio.dart';

import '../core/app_colors.dart';
import '../core/api_client.dart';
import '../core/api_endpoints.dart';
import '../core/socket_service.dart';
import '../models/pitch_model.dart';
import '../providers/auth_provider.dart';
import '../providers/booking_provider.dart';
import 'my_bookings_screen.dart';
import 'matchmaking_screen.dart';
import '../widgets/swiss_app_bar.dart';
import '../widgets/swiss_button.dart';
import '../widgets/swiss_badge.dart';

class BookingScreen extends StatefulWidget {
  final PitchModel pitch;

  const BookingScreen({super.key, required this.pitch});

  @override
  State<BookingScreen> createState() => _BookingScreenState();
}

class _BookingScreenState extends State<BookingScreen>
    with WidgetsBindingObserver {
  DateTime _selectedDate = DateTime.now();
  int _selectedDuration = 60; // 60, 90, 120 phút
  String? _selectedStartTime; // Ví dụ: "19:00:00"
  final _noteController = TextEditingController();
  int _lastSlotTapTime = 0; // Chống nhấp liên tục dồn dập (Debounce)

  bool _isLoadingSlots = false;
  List<dynamic> _availableSlots = [];
  List<dynamic> _timeRules = [];
  String? _slotError;

  // Dịch vụ tiện ích đính kèm (Phase 16)
  List<dynamic> _services = [];
  final Map<int, int> _selectedServices = {}; // serviceId -> qty
  String _selectedServiceCategory = 'all';

  final Dio _dio = ApiClient().dio;
  final NumberFormat _currencyFormat = NumberFormat.currency(
    locale: 'vi_VN',
    symbol: 'đ',
  );

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _fetchSlotsForDate();
    _fetchServices();

    // Khởi tạo Socket.io và subscribe vào kênh ngày đang chọn
    final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
    SocketService().initSocket();
    SocketService().subscribeDate(dateStr);

    // Lắng nghe biến động slot tức thời từ Web/Server
    SocketService().on('booking_created', _onRealtimeSlotChanged);
    SocketService().on('booking_cancelled', _onRealtimeSlotChanged);
    SocketService().on('pitch_status_changed', _onRealtimeSlotChanged);
    SocketService().on('operating_hours:updated', _onRealtimeSlotChanged);
    SocketService().on('slot_locked', _onRealtimeSlotLocked);
    SocketService().on('slot_unlocked', _onRealtimeSlotUnlocked);
    SocketService().on('hold_failed', _onRealtimeHoldFailed);
  }

  void _onRealtimeSlotChanged(dynamic data) {
    if (mounted) {
      debugPrint('📡 [FLUTTER REAL-TIME] Biến động slot: $data');
      _fetchSlotsForDate();
    }
  }

  void _onRealtimeHoldFailed(dynamic data) {
    if (!mounted) return;
    final msg = (data is Map ? data['message']?.toString() : null) ??
        'Khung giờ này đang có khách khác giữ chỗ, vui lòng chọn khung giờ khác!';
    setState(() {
      _selectedStartTime = null;
    });
    _fetchSlotsForDate();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: AppColors.warning,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _onRealtimeSlotLocked(dynamic data) {
    if (mounted && data is Map) {
      final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
      final evDate = data['date']?.toString() ?? data['booking_date']?.toString();
      if (evDate != null && evDate.isNotEmpty && evDate != dateStr) return;

      final pid = data['pitch_id']?.toString();
      if (pid == widget.pitch.id.toString()) {
        final startT = data['start_time']?.toString() ?? '';
        final endT = data['end_time']?.toString() ?? startT;
        final holderId = data['holder_socket_id']?.toString();
        final isMineBySocket = holderId != null && holderId == SocketService().socketId;
        final mySelectedEnd = _selectedStartTime != null
            ? _calculateEndTime(_selectedStartTime!, _selectedDuration)
            : '';

        setState(() {
          for (var s in _availableSlots) {
            final sStart = s['start_time']?.toString() ?? '';
            final sEnd = s['end_time']?.toString() ?? '';
            // Khóa tất cả các slot 30p nằm trong khoảng [startT, endT)
            if (sStart.compareTo(endT) < 0 && sEnd.compareTo(startT) > 0) {
              s['is_locked'] = true;
              s['hold_until'] = data['hold_until'];
              final isMyHold = isMineBySocket ||
                  (_selectedStartTime != null &&
                      sStart.compareTo(_selectedStartTime!) >= 0 &&
                      sEnd.compareTo(mySelectedEnd) <= 0);
              if (!isMyHold) {
                s['is_available'] = false;
              }
            }
          }
        });
      }
    }
  }

  void _onRealtimeSlotUnlocked(dynamic data) {
    if (mounted && data is Map) {
      final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
      final evDate = data['date']?.toString() ?? data['booking_date']?.toString();
      if (evDate != null && evDate.isNotEmpty && evDate != dateStr) return;

      final pid = data['pitch_id']?.toString();
      if (pid == widget.pitch.id.toString()) {
        final startT = data['start_time']?.toString() ?? '';
        final endT = data['end_time']?.toString() ?? startT;
        setState(() {
          for (var s in _availableSlots) {
            final sStart = s['start_time']?.toString() ?? '';
            final sEnd = s['end_time']?.toString() ?? '';
            // Mở khóa tất cả các slot nằm trong khoảng [startT, endT)
            if (sStart.compareTo(endT) < 0 && sEnd.compareTo(startT) > 0) {
              s['is_locked'] = false;
              s['hold_until'] = null;
              s['is_available'] =
                  (s['is_booked'] != true && s['is_past'] != true);
            }
          }
        });
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Snapshot Sync: Tự động kéo lại ma trận slot khi mở lại app từ background
    if (state == AppLifecycleState.resumed) {
      debugPrint('📱 [BOOKING RESUMED] Kéo lại Snapshot lịch slot mới nhất...');
      SocketService().reconnectIfNeeded();
      final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
      SocketService().subscribeDate(dateStr);
      _fetchSlotsForDate();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
    if (_selectedStartTime != null) {
      SocketService().releaseSlot({
        'pitch_id': widget.pitch.id,
        'date': dateStr,
        'start_time': _selectedStartTime,
      });
    }
    SocketService().leaveDate(dateStr);
    SocketService().off('booking_created', _onRealtimeSlotChanged);
    SocketService().off('booking_cancelled', _onRealtimeSlotChanged);
    SocketService().off('pitch_status_changed', _onRealtimeSlotChanged);
    SocketService().off('operating_hours:updated', _onRealtimeSlotChanged);
    SocketService().off('slot_locked', _onRealtimeSlotLocked);
    SocketService().off('slot_unlocked', _onRealtimeSlotUnlocked);
    SocketService().off('hold_failed', _onRealtimeHoldFailed);
    _noteController.dispose();
    super.dispose();
  }

  // Tải danh sách khung giờ từ máy chủ
  Future<void> _fetchSlotsForDate() async {
    setState(() {
      _isLoadingSlots = true;
      _slotError = null;
      _selectedStartTime = null;
    });

    final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);

    try {
      final res = await _dio.get(
        '${ApiEndpoints.checkAvailability}?date=$dateStr',
      );
      if (res.data['success'] == true) {
        final List pitchesData = res.data['data'] ?? [];
        _timeRules = res.data['rules'] ?? [];

        // Tìm sân tương ứng linh hoạt (khớp pitch_id hoặc id hoặc tên sân)
        dynamic currentPitch;
        for (var p in pitchesData) {
          final pid = p['pitch_id'] ?? p['id'];
          if (pid.toString() == widget.pitch.id.toString()) {
            currentPitch = p;
            break;
          }
        }

        // Fallback theo tên sân nếu ID có sai lệch
        if (currentPitch == null) {
          for (var p in pitchesData) {
            final pName = (p['pitch_name'] ?? p['name'] ?? '')
                .toString()
                .toLowerCase()
                .trim();
            if (pName == widget.pitch.name.toLowerCase().trim()) {
              currentPitch = p;
              break;
            }
          }
        }

        // Fallback lấy sân đầu tiên nếu vẫn null
        if (currentPitch == null && pitchesData.isNotEmpty) {
          currentPitch = pitchesData.first;
        }

        if (currentPitch != null) {
          setState(() {
            _availableSlots = currentPitch['slots'] ?? [];
          });
        }
      }
    } on DioException catch (e) {
      setState(() {
        _slotError = e.error?.toString() ?? 'Lỗi tải lịch khung giờ.';
      });
    } catch (e) {
      setState(() {
        _slotError = 'Lỗi không xác định: $e';
      });
    } finally {
      setState(() {
        _isLoadingSlots = false;
      });
    }
  }

  // Tải danh mục dịch vụ tiện ích đang mở bán (Phase 16)
  Future<void> _fetchServices() async {
    try {
      final res = await _dio.get(ApiEndpoints.services);
      if (res.data['success'] == true && mounted) {
        setState(() {
          _services = (res.data['data'] as List? ?? [])
              .where((s) => s['is_active'] == 1 || s['is_active'] == '1')
              .toList();
        });
      }
    } catch (e) {
      debugPrint('Lỗi tải danh mục dịch vụ: $e');
    }
  }

  int _calculateTotalServicesCost() {
    int total = 0;
    for (var s in _services) {
      final id = s['id'] is int
          ? s['id']
          : int.tryParse(s['id']?.toString() ?? '0') ?? 0;
      final qty = _selectedServices[id] ?? 0;
      if (qty > 0) {
        // Dùng num thay vì int.tryParse nếu 'price' có thể chứa số thập phân từ API
        final num price = s['price'] is num
            ? s['price']
            : num.tryParse(s['price']?.toString() ?? '0') ?? 0;

        // Ép kiểu toàn bộ kết quả phép nhân sang int một cách tường minh
        total += (price * qty).toInt();
      }
    }
    return total;
  }

  // Định dạng ngày tiếng Việt an toàn 100% không lo lỗi LocaleData
  String _formatVietnameseDate(DateTime date) {
    const weekdays = [
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
      'Chủ Nhật',
    ];
    final weekdayName = weekdays[date.weekday - 1];
    final d = date.day.toString().padLeft(2, '0');
    final m = date.month.toString().padLeft(2, '0');
    final y = date.year;
    return '$weekdayName, $d/$m/$y';
  }

  // Tính giờ kết thúc dựa trên giờ bắt đầu và thời lượng
  String _calculateEndTime(String start, int durationMinutes) {
    final parts = start.split(':');
    int h = int.parse(parts[0]);
    int m = int.parse(parts[1]);

    int totalMinutes = h * 60 + m + durationMinutes;
    int endH = (totalMinutes ~/ 60) % 24;
    int endM = totalMinutes % 60;

    return '${endH.toString().padLeft(2, '0')}:${endM.toString().padLeft(2, '0')}:00';
  }

  // Hàm bổ trợ: Chuyển chuỗi "HH:mm" thành số phút trong ngày
  int _timeToMinutes(String timeStr) {
    final parts = timeStr.split(':');
    final h = int.parse(parts[0]);
    final m = int.parse(parts[1]);
    return h * 60 + m;
  }

  // Hàm bổ trợ: Định dạng số phút thành chuỗi "HH:mm:ss"
  String _minutesToTimeString(int minutes) {
    final h = (minutes ~/ 60).toString().padLeft(2, '0');
    final m = (minutes % 60).toString().padLeft(2, '0');
    return '$h:$m:00';
  }

  // Chuẩn hóa chuỗi thời gian về định dạng "HH:mm:ss"
  String _normalizeTime(dynamic t) {
    if (t == null) return '00:00:00';
    String s = t.toString().trim();
    if (s.length == 5) s = '$s:00';
    return s;
  }

  // Danh sách quy định 4 ca chuẩn dự phòng
  List<Map<String, dynamic>> _getDefaultRules() {
    return [
      {
        'shift_name': 'Ca Sáng',
        'start_time': '05:00:00',
        'end_time': '11:00:00',
        'price_multiplier': 1.0,
        'weekend_multiplier': 1.5,
      },
      {
        'shift_name': 'Ca Chiều',
        'start_time': '14:00:00',
        'end_time': '18:00:00',
        'price_multiplier': 1.5,
        'weekend_multiplier': 2.0,
      },
      {
        'shift_name': 'Ca Tối (Giờ Vàng)',
        'start_time': '18:00:00',
        'end_time': '22:00:00',
        'price_multiplier': 2.2,
        'weekend_multiplier': 2.7,
      },
      {
        'shift_name': 'Ca Đêm Muộn',
        'start_time': '22:00:00',
        'end_time': '23:00:00',
        'price_multiplier': 1.5,
        'weekend_multiplier': 1.7,
      },
    ];
  }

  // Tính giá tạm tính chuẩn theo từng block 30 phút (hỗ trợ cộng dồn giá khi vắt từ cuối ca này sang đầu ca khác)
  double _calculateEstimatedPrice() {
    if (_selectedStartTime == null) return 0.0;

    final isWeekend =
        _selectedDate.weekday == DateTime.saturday ||
        _selectedDate.weekday == DateTime.sunday;
    final startMin = _timeToMinutes(_selectedStartTime!);
    final endMin = startMin + _selectedDuration;

    final basePricePerHour = widget.pitch.priceDefault;
    final pricePer30Min = basePricePerHour / 2.0;

    final rulesToUse = _timeRules.isNotEmpty ? _timeRules : _getDefaultRules();

    double totalPrice = 0.0;
    int cur = startMin;

    while (cur < endMin) {
      final curTimeFormatted = _minutesToTimeString(cur);

      // Tìm rule khớp với mốc 30 phút hiện tại (curTimeFormatted >= start_time && curTimeFormatted < end_time)
      dynamic matchedRule;
      for (var r in rulesToUse) {
        final rStart = _normalizeTime(r['start_time']);
        final rEnd = _normalizeTime(r['end_time']);
        if (curTimeFormatted.compareTo(rStart) >= 0 &&
            curTimeFormatted.compareTo(rEnd) < 0) {
          matchedRule = r;
          break;
        }
      }

      double multiplier = 1.0;
      if (matchedRule != null) {
        if (isWeekend && matchedRule['weekend_multiplier'] != null) {
          multiplier =
              double.tryParse(matchedRule['weekend_multiplier'].toString()) ??
              1.0;
        } else if (matchedRule['price_multiplier'] != null) {
          multiplier =
              double.tryParse(matchedRule['price_multiplier'].toString()) ??
              1.0;
        }
      }

      totalPrice += pricePer30Min * multiplier;
      cur += 30;
    }

    return totalPrice;
  }

  // Lấy tên các ca thực tế được áp dụng trong khung giờ đã chọn
  String _getAppliedShiftsText() {
    if (_selectedStartTime == null) return '';

    final startMin = _timeToMinutes(_selectedStartTime!);
    final endMin = startMin + _selectedDuration;
    final rulesToUse = _timeRules.isNotEmpty ? _timeRules : _getDefaultRules();

    final List<String> shiftsUsed = [];
    int cur = startMin;

    while (cur < endMin) {
      final curTimeFormatted = _minutesToTimeString(cur);
      for (var r in rulesToUse) {
        final rStart = _normalizeTime(r['start_time']);
        final rEnd = _normalizeTime(r['end_time']);
        if (curTimeFormatted.compareTo(rStart) >= 0 &&
            curTimeFormatted.compareTo(rEnd) < 0) {
          final shiftName = r['shift_name']?.toString() ?? '';
          if (shiftName.isNotEmpty && !shiftsUsed.contains(shiftName)) {
            shiftsUsed.add(shiftName);
          }
          break;
        }
      }
      cur += 30;
    }

    return shiftsUsed.join(' + ');
  }

  // Dùng chung cho cả dải 14 ngày và DatePicker khi bấm icon lịch
  void _changeSelectedDate(DateTime date) {
    final isSameDay =
        _selectedDate.year == date.year &&
        _selectedDate.month == date.month &&
        _selectedDate.day == date.day;
    if (isSameDay) return;

    final oldDateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
    final newDateStr = DateFormat('yyyy-MM-dd').format(date);

    if (_selectedStartTime != null) {
      SocketService().releaseSlot({
        'pitch_id': widget.pitch.id,
        'date': oldDateStr,
        'start_time': _selectedStartTime,
      });
    }

    SocketService().leaveDate(oldDateStr);
    SocketService().subscribeDate(newDateStr);

    setState(() {
      _selectedDate = date;
      _selectedStartTime = null;
    });
    _fetchSlotsForDate();
  }

  Future<void> _openDatePicker() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final initial = _selectedDate.isBefore(today) ? today : _selectedDate;

    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: today,
      lastDate: today.add(const Duration(days: 90)),
      helpText: 'CHỌN NGÀY ĐÁ BÓNG',
      cancelText: 'Hủy',
      confirmText: 'Chọn ngày',
      builder: (ctx, child) {
        return Theme(
          data: Theme.of(ctx).copyWith(
            colorScheme: const ColorScheme.light(
              primary: AppColors.primary,
              onPrimary: Colors.white,
              surface: Colors.white,
              onSurface: AppColors.textPrimary,
            ),
          ),
          child: child!,
        );
      },
    );

    if (picked != null && mounted) {
      _changeSelectedDate(picked);
    }
  }

  // Thanh cuộn chọn ngày nhanh 14 ngày tới (Độ cao tối ưu 84px, khắc phục triệt để RenderFlex Overflow Bottom)
  Widget _buildHorizontalDateStrip() {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);

    return SizedBox(
      height: 84,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        itemCount: 14,
        padding: const EdgeInsets.symmetric(vertical: 2),
        itemBuilder: (ctx, idx) {
          final date = today.add(Duration(days: idx));
          final isSelected =
              _selectedDate.year == date.year &&
              _selectedDate.month == date.month &&
              _selectedDate.day == date.day;

          String dayLabel;
          if (idx == 0) {
            dayLabel = 'Hôm nay';
          } else if (idx == 1) {
            dayLabel = 'Ngày mai';
          } else {
            const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
            dayLabel = days[date.weekday - 1];
          }

          final dayNumber = date.day.toString().padLeft(2, '0');
          final monthNumber = date.month.toString().padLeft(2, '0');

          return Container(
            margin: const EdgeInsets.only(right: 8),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => _changeSelectedDate(date),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 150),
                width: 64,
                padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
                decoration: BoxDecoration(
                  color: isSelected ? AppColors.primary : AppColors.surface,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(
                    color: isSelected ? AppColors.primaryDark : AppColors.border,
                    width: 1.0,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      dayLabel,
                      maxLines: 1,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: isSelected
                            ? FontWeight.bold
                            : FontWeight.w600,
                        color: isSelected
                            ? Colors.white
                            : AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      dayNumber,
                      maxLines: 1,
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: isSelected
                            ? Colors.white
                            : AppColors.textPrimary,
                        height: 1.15,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Th$monthNumber',
                      maxLines: 1,
                      style: TextStyle(
                        fontSize: 10,
                        color: isSelected
                            ? Colors.white70
                            : AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  // Gửi yêu cầu đặt sân
  void _handleSubmitBooking() async {
    if (_selectedStartTime == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Vui lòng chọn khung giờ bắt đầu đá bóng!'),
          backgroundColor: AppColors.warning,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
    final endTime = _calculateEndTime(_selectedStartTime!, _selectedDuration);

    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final user = authProvider.user;

    final servicesPayload = _selectedServices.entries
        .where((e) => e.value > 0)
        .map((e) => {'service_id': e.key, 'quantity': e.value})
        .toList();

    final bookingProvider = Provider.of<BookingProvider>(
      context,
      listen: false,
    );
    final result = await bookingProvider.createBooking(
      pitchId: widget.pitch.id,
      bookingDate: dateStr,
      startTime: _selectedStartTime!,
      endTime: endTime,
      customerName: user?.fullName,
      customerPhone: user?.phone,
      note: _noteController.text,
      services: servicesPayload,
    );

    if (!mounted) return;

    if (result['success'] == true) {
      final bookingId =
          result['data']?['booking_id'] ?? result['data']?['id'] ?? '';
      showDialog(
        context: context,
        barrierDismissible: false,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          title: const Row(
            children: [
              Icon(
                Icons.check_circle_outline,
                color: AppColors.success,
                size: 28,
              ),
              SizedBox(width: 10),
              Text(
                'Đặt sân thành công!',
                style: TextStyle(color: AppColors.textPrimary, fontSize: 18),
              ),
            ],
          ),
          content: Text(
            'Đơn đặt sân #$bookingId của bạn đã được ghi nhận. Bạn có thể mở mã QR vé để check-in tại quầy!',
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 14,
            ),
          ),
          actions: [
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
              ),
              onPressed: () {
                Navigator.of(ctx).pop();
                Navigator.of(context).pushReplacement(
                  MaterialPageRoute(builder: (_) => const MyBookingsScreen()),
                );
              },
              child: const Text(
                'Xem Vé Điện Tử QR',
                style: TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        ),
      );
    } else {
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          title: const Row(
            children: [
              Icon(Icons.error_outline, color: AppColors.danger),
              SizedBox(width: 8),
              Text(
                'Đặt sân thất bại',
                style: TextStyle(color: AppColors.textPrimary, fontSize: 18),
              ),
            ],
          ),
          content: Text(
            result['message'],
            style: const TextStyle(color: AppColors.textSecondary),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text(
                'Đã hiểu',
                style: TextStyle(color: AppColors.primary),
              ),
            ),
          ],
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);
    final currentUser = authProvider.user;
    final estimatedPrice = _calculateEstimatedPrice();
    final discountPercent = (currentUser != null && currentUser.isCustomer)
        ? currentUser.safeDiscountPercent
        : 0.0;
    final discountAmount = (estimatedPrice > 0 && discountPercent > 0)
        ? (estimatedPrice * discountPercent / 100.0).roundToDouble()
        : 0.0;
    final discountedPitchPrice = (estimatedPrice - discountAmount).clamp(0.0, double.infinity);
    final servicesCost = _calculateTotalServicesCost();
    final totalPayment = discountedPitchPrice + servicesCost;
    final isWeekend =
        _selectedDate.weekday == DateTime.saturday ||
        _selectedDate.weekday == DateTime.sunday;

    // Nhóm các slot động theo ca trả về từ Backend (tự hỗ trợ mọi giờ mở/đóng cửa & không nghỉ trưa — ST-39)
    final Map<String, List<dynamic>> groupedSlots = {};
    for (var slot in _availableSlots) {
      final rawShift = slot['shift']?.toString().trim() ?? '';
      final groupKey = rawShift.isNotEmpty ? rawShift : 'Khung Giờ Hoạt Động';
      groupedSlots.putIfAbsent(groupKey, () => []).add(slot);
    }

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: SwissAppBar(
        title: 'ĐẶT SÂN: ${widget.pitch.name.toUpperCase()}',
        subtitle: 'CHỌN KHUNG GIỜ & DỊCH VỤ ĐÍNH KÈM',
        showBack: true,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. Chọn ngày đá bóng
            const Text(
              '1. Chọn ngày đá bóng',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 10),

            // Thanh cuộn chọn nhanh 14 ngày tới (Hiển thị rõ ràng 100%)
            _buildHorizontalDateStrip(),
            const SizedBox(height: 10),

            // Card chi tiết ngày đang chọn (Bấm vào icon lịch hoặc thẻ ngày để mở DatePicker)
            Material(
              color: AppColors.canvas,
              borderRadius: BorderRadius.circular(4),
              child: InkWell(
                onTap: _openDatePicker,
                borderRadius: BorderRadius.circular(4),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(4),
                    border: Border.all(color: AppColors.border, width: 1.0),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(7),
                        decoration: BoxDecoration(
                          color: AppColors.emeraldBg,
                          borderRadius: BorderRadius.circular(4),
                          border: Border.all(color: AppColors.primary.withValues(alpha: 0.35)),
                        ),
                        child: const Icon(
                          Icons.calendar_month,
                          color: AppColors.primary,
                          size: 18,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Ngày đang chọn (bấm để mở lịch):',
                              style: TextStyle(
                                color: AppColors.textMuted,
                                fontSize: 11,
                              ),
                            ),
                            Text(
                              _formatVietnameseDate(_selectedDate),
                              style: const TextStyle(
                                color: AppColors.textPrimary,
                                fontSize: 14,
                                fontWeight: FontWeight.bold,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      if (isWeekend) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.warning.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: AppColors.warning),
                          ),
                          child: const Text(
                            'Cuối tuần',
                            style: TextStyle(
                              color: AppColors.warning,
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 20),

            // 2. Chọn thời lượng đá
            const Text(
              '2. Chọn thời lượng trận đấu',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [60, 90, 120].map((dur) {
                final isSelected = _selectedDuration == dur;
                return Expanded(
                  child: Container(
                    margin: const EdgeInsets.only(right: 8),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(10),
                      onTap: () {
                        final oldDuration = _selectedDuration;
                        if (_selectedStartTime != null && dur > oldDuration) {
                          final oldEnd = _calculateEndTime(
                            _selectedStartTime!,
                            oldDuration,
                          );
                          final newEnd = _calculateEndTime(
                            _selectedStartTime!,
                            dur,
                          );
                          final hasOverlap = _availableSlots.any((s) {
                            final sStart = s['start_time']?.toString() ?? '';
                            final sEnd = s['end_time']?.toString() ?? '';
                            if (sStart.compareTo(oldEnd) >= 0 &&
                                sEnd.compareTo(newEnd) <= 0) {
                              return s['is_booked'] == true ||
                                  s['is_past'] == true ||
                                  s['is_locked'] == true;
                            }
                            return false;
                          });
                          if (hasOverlap) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  'Không thể chọn $dur phút vì khung giờ kế tiếp đang có người giữ chỗ hoặc đã kín!',
                                ),
                                backgroundColor: AppColors.warning,
                                behavior: SnackBarBehavior.floating,
                              ),
                            );
                            return;
                          }
                        }

                        setState(() {
                          _selectedDuration = dur;

                          // Nếu giảm thời lượng và đang có slot được chọn, lập tức nhả các slot dôi dư trên local
                          if (_selectedStartTime != null && dur < oldDuration) {
                            final newEnd = _calculateEndTime(
                              _selectedStartTime!,
                              dur,
                            );
                            final oldEnd = _calculateEndTime(
                              _selectedStartTime!,
                              oldDuration,
                            );
                            for (var s in _availableSlots) {
                              final sStart = s['start_time']?.toString() ?? '';
                              final sEnd = s['end_time']?.toString() ?? '';
                              if (sStart.compareTo(newEnd) >= 0 &&
                                  sEnd.compareTo(oldEnd) <= 0) {
                                s['is_locked'] = false;
                                s['is_available'] =
                                    (s['is_booked'] != true &&
                                    s['is_past'] != true);
                              }
                            }
                          }
                        });

                        if (_selectedStartTime != null) {
                          final dateStr = DateFormat('yyyy-MM-dd')
                              .format(_selectedDate);
                          final endTime = _calculateEndTime(
                            _selectedStartTime!,
                            dur,
                          );
                          SocketService().holdSlot({
                            'pitch_id': widget.pitch.id,
                            'date': dateStr,
                            'start_time': _selectedStartTime,
                            'end_time': endTime,
                          });
                        }
                      },
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        decoration: BoxDecoration(
                          color: isSelected
                              ? AppColors.primary
                              : AppColors.surface,
                          borderRadius: BorderRadius.circular(4),
                          border: Border.all(
                            color: isSelected
                                ? AppColors.primaryDark
                                : AppColors.border,
                            width: 1.0,
                          ),
                        ),
                        child: Column(
                          children: [
                            Text(
                              '$dur phút',
                              style: TextStyle(
                                color: isSelected
                                    ? Colors.white
                                    : AppColors.textSecondary,
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                              ),
                            ),
                            Text(
                              '(${dur / 60} tiếng)',
                              style: TextStyle(
                                color: isSelected
                                    ? Colors.white70
                                    : AppColors.textMuted,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 20),

            // 3. Khung giờ đá
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Expanded(
                  child: Text(
                    '3. Chọn khung giờ bắt đầu đá',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  _selectedStartTime != null
                      ? 'Đá đến: ${_calculateEndTime(_selectedStartTime!, _selectedDuration).substring(0, 5)}'
                      : 'Chưa chọn',
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.primaryLight,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Chú thích màu sắc
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  _buildLegend(AppColors.primary, 'Có thể đặt'),
                  _buildLegend(const Color(0xFFF59E0B), 'Đang giữ'),
                  _buildLegend(AppColors.danger, 'Đã có người đặt'),
                  _buildLegend(AppColors.textMuted, 'Đã qua'),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Hiển thị danh sách khung giờ phân theo từng Ca
            if (_isLoadingSlots)
              const Center(
                child: Padding(
                  padding: EdgeInsets.all(32.0),
                  child: Column(
                    children: [
                      CircularProgressIndicator(color: AppColors.primary),
                      SizedBox(height: 12),
                      Text(
                        'Đang tải lịch sân...',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else if (_slotError != null)
              Center(
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.cloud_off,
                        color: AppColors.danger,
                        size: 36,
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _slotError!,
                        style: const TextStyle(color: AppColors.danger),
                      ),
                      const SizedBox(height: 10),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                        ),
                        onPressed: _fetchSlotsForDate,
                        child: const Text(
                          'Tải lại',
                          style: TextStyle(color: Colors.white),
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else ...[
              // Lặp qua từng ca trong ngày
              ...groupedSlots.entries.map((entry) {
                final shiftTitle = entry.key;
                final slots = entry.value;

                if (slots.isEmpty) return const SizedBox.shrink();

                final availableCount = slots
                    .where((s) => s['is_available'] == true)
                    .length;

                return Container(
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: AppColors.canvas,
                    borderRadius: BorderRadius.circular(4),
                    border: Border.all(color: AppColors.border, width: 1.0),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Header của ca
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: const BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.vertical(
                            top: Radius.circular(3),
                          ),
                          border: Border(bottom: BorderSide(color: AppColors.border, width: 1.0)),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                shiftTitle.toUpperCase(),
                                style: const TextStyle(
                                  color: AppColors.pitchBlack,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12,
                                  letterSpacing: 0.3,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            const SizedBox(width: 8),
                            SwissBadge(
                              label: availableCount > 0
                                  ? '$availableCount TRỐNG'
                                  : 'HẾT SLOT',
                              variant: availableCount > 0
                                  ? SwissBadgeVariant.success
                                  : SwissBadgeVariant.neutral,
                            ),
                          ],
                        ),
                      ),

                      // Danh sách nút giờ trong ca
                      Padding(
                        padding: const EdgeInsets.all(12.0),
                        child: Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: slots.map((slot) {
                            final isAvail = slot['is_available'] == true;
                            final isBooked = slot['is_booked'] == true;
                            final isLocked = slot['is_locked'] == true;
                            final isPast = slot['is_past'] == true;
                            final timeText = slot['start_time']
                                .toString()
                                .substring(0, 5);
                            final selectedEndTime = _selectedStartTime != null
                                ? _calculateEndTime(
                                    _selectedStartTime!,
                                    _selectedDuration,
                                  )
                                : null;
                            final isSelected =
                                _selectedStartTime != null &&
                                slot['start_time'].toString().compareTo(
                                      _selectedStartTime!,
                                    ) >=
                                    0 &&
                                slot['end_time'].toString().compareTo(
                                      selectedEndTime!,
                                    ) <=
                                    0;

                            Color bgColor = AppColors.background;
                            Color textColor = AppColors.textSecondary;
                            Border border = Border.all(
                              color: AppColors.surfaceLight,
                            );

                            if (isBooked) {
                              bgColor = AppColors.danger.withValues(
                                alpha: 0.12,
                              );
                              textColor = AppColors.danger;
                              border = Border.all(
                                color: AppColors.danger.withValues(alpha: 0.3),
                              );
                            } else if (isPast) {
                              bgColor = AppColors.surfaceLight.withValues(
                                alpha: 0.3,
                              );
                              textColor = AppColors.textMuted;
                              border = Border.all(color: Colors.transparent);
                            } else if (isSelected) {
                              // Tất cả các slot trong khoảng thời lượng được chọn -> Màu Xanh chính (Primary)
                              bgColor = AppColors.primary;
                              textColor = Colors.white;
                              border = Border.all(
                                color: AppColors.primaryLight,
                                width: 2,
                              );
                            } else if (isLocked) {
                              // Slot đang có khách khác giữ chỗ -> Bôi vàng rõ & không chọn được
                              bgColor = const Color(0xFFFEF08A);
                              textColor = const Color(0xFF854D0E);
                              border = Border.all(
                                color: const Color(0xFFEAB308),
                                width: 1.5,
                              );
                            } else if (isAvail) {
                              bgColor = AppColors.primary.withValues(
                                alpha: 0.15,
                              );
                              textColor = AppColors.primaryLight;
                              border = Border.all(
                                color: AppColors.primary.withValues(alpha: 0.4),
                              );
                            }

                            return InkWell(
                              borderRadius: BorderRadius.circular(10),
                              onTap: ((isAvail && !isLocked) || isSelected)
                                  ? () {
                                      // Chống nhấp liên tục dồn dập (Debounce 200ms)
                                      final nowMs =
                                          DateTime.now().millisecondsSinceEpoch;
                                      if (nowMs - _lastSlotTapTime < 200)
                                        return;
                                      _lastSlotTapTime = nowMs;

                                      final dateStr = DateFormat('yyyy-MM-dd')
                                          .format(_selectedDate);

                                      // 1. Bấm lại vào bất kỳ slot nào đang chọn -> HỦY CHỌN (Chỉ nhả các slot thuộc khoảng của chính mình)
                                      if (isSelected) {
                                        final oldStartTime = _selectedStartTime;
                                        final oldEndTime = oldStartTime != null
                                            ? _calculateEndTime(
                                                oldStartTime,
                                                _selectedDuration,
                                              )
                                            : null;
                                        setState(() {
                                          _selectedStartTime = null;
                                          if (oldStartTime != null &&
                                              oldEndTime != null) {
                                            for (var s in _availableSlots) {
                                              final sStart =
                                                  s['start_time']?.toString() ??
                                                  '';
                                              final sEnd =
                                                  s['end_time']?.toString() ??
                                                  '';
                                              if (sStart.compareTo(
                                                        oldStartTime,
                                                      ) >=
                                                      0 &&
                                                  sEnd.compareTo(oldEndTime) <=
                                                      0) {
                                                s['is_locked'] = false;
                                                s['is_available'] =
                                                    (s['is_booked'] != true &&
                                                    s['is_past'] != true);
                                              }
                                            }
                                          }
                                        });

                                        if (oldStartTime != null) {
                                          SocketService().releaseSlot({
                                            'pitch_id': widget.pitch.id,
                                            'date': dateStr,
                                            'start_time': oldStartTime,
                                            'release_all': true,
                                          });
                                        }
                                        return;
                                      }

                                      // 2. Chọn một slot mới:
                                      // Kiểm tra xem tất cả các block 30p trong khoảng thời lượng đã chọn có đủ trống liên tục không (chặn cả ô đang bị người khác giữ chỗ)
                                      final newEndTime = _calculateEndTime(
                                        slot['start_time'],
                                        _selectedDuration,
                                      );
                                      final curOwnEnd =
                                          _selectedStartTime != null
                                          ? _calculateEndTime(
                                              _selectedStartTime!,
                                              _selectedDuration,
                                            )
                                          : null;
                                      bool canBookAll = true;
                                      for (var s in _availableSlots) {
                                        final sStart =
                                            s['start_time']?.toString() ?? '';
                                        final sEnd =
                                            s['end_time']?.toString() ?? '';
                                        if (sStart.compareTo(
                                                  slot['start_time'].toString(),
                                                ) >=
                                                0 &&
                                            sEnd.compareTo(newEndTime) <= 0) {
                                          final isMyOldBlock =
                                              _selectedStartTime != null &&
                                              curOwnEnd != null &&
                                              sStart.compareTo(
                                                    _selectedStartTime!,
                                                  ) >=
                                                  0 &&
                                              sEnd.compareTo(curOwnEnd) <= 0;
                                          if (s['is_booked'] == true ||
                                              s['is_past'] == true ||
                                              (s['is_locked'] == true &&
                                                  !isMyOldBlock)) {
                                            canBookAll = false;
                                            break;
                                          }
                                        }
                                      }

                                      if (!canBookAll) {
                                        ScaffoldMessenger.of(
                                          context,
                                        ).showSnackBar(
                                          SnackBar(
                                            content: Text(
                                              'Khung giờ bắt đầu lúc $timeText không đủ $_selectedDuration phút trống liên tục (đã kín hoặc đang có người giữ chỗ)!',
                                            ),
                                            backgroundColor: AppColors.warning,
                                            behavior: SnackBarBehavior.floating,
                                          ),
                                        );
                                        return;
                                      }

                                      final oldStartTime = _selectedStartTime;
                                      final oldEndTime = oldStartTime != null
                                          ? _calculateEndTime(
                                              oldStartTime,
                                              _selectedDuration,
                                            )
                                          : null;
                                      setState(() {
                                        _selectedStartTime = slot['start_time'];
                                        // Chỉ nhả các slot cũ của chính mình, giữ nguyên ô vàng của người khác
                                        if (oldStartTime != null &&
                                            oldEndTime != null &&
                                            oldStartTime !=
                                                slot['start_time']) {
                                          for (var s in _availableSlots) {
                                            final sStart =
                                                s['start_time']?.toString() ??
                                                '';
                                            final sEnd =
                                                s['end_time']?.toString() ?? '';
                                            if (sStart.compareTo(
                                                      oldStartTime,
                                                    ) >=
                                                    0 &&
                                                sEnd.compareTo(oldEndTime) <=
                                                    0) {
                                              s['is_locked'] = false;
                                              s['is_available'] =
                                                  (s['is_booked'] != true &&
                                                  s['is_past'] != true);
                                            }
                                          }
                                        }
                                      });

                                      if (oldStartTime != null &&
                                          oldStartTime != slot['start_time']) {
                                        SocketService().releaseSlot({
                                          'pitch_id': widget.pitch.id,
                                          'date': dateStr,
                                          'start_time': oldStartTime,
                                        });
                                      }

                                      // Phát tín hiệu tạm giữ chỗ (màu vàng) cho toàn bộ khoảng thời lượng đã chọn
                                      SocketService().holdSlot({
                                        'pitch_id': widget.pitch.id,
                                        'date': dateStr,
                                        'start_time': slot['start_time'],
                                        'end_time': newEndTime,
                                      });
                                    }
                                  : null,
                              child: Container(
                                width: 72,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: bgColor,
                                  borderRadius: BorderRadius.circular(10),
                                  border: border,
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  timeText,
                                  style: TextStyle(
                                    color: textColor,
                                    fontWeight: isSelected
                                        ? FontWeight.bold
                                        : FontWeight.w600,
                                    fontSize: 14,
                                    decoration: isBooked
                                        ? TextDecoration.lineThrough
                                        : null,
                                  ),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ),
                    ],
                  ),
                );
              }),
            ],
            const SizedBox(height: 10),

            // 4. Ghi chú
            const Text(
              '4. Ghi chú thêm (Không bắt buộc)',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _noteController,
              style: const TextStyle(color: AppColors.textPrimary),
              decoration: InputDecoration(
                hintText: 'Ví dụ: Đặt bóng số 5, mượn áo pitch chia đội...',
                hintStyle: const TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13,
                ),
                filled: true,
                fillColor: AppColors.surface,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
              ),
            ),
            const SizedBox(height: 20),

            // 5. Tiện ích & Dịch vụ đi kèm (Phase 16)
            if (_services.isNotEmpty) ...[
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    '5. Tiện ích & Dịch vụ (Tùy chọn)',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  if (servicesCost > 0)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppColors.primary),
                      ),
                      child: Text(
                        '+${_currencyFormat.format(servicesCost)}',
                        style: const TextStyle(
                          color: AppColors.primary,
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),

              // Filter Category Chips
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children:
                      [
                        {'id': 'all', 'label': 'Tất cả'},
                        {'id': 'rental', 'label': '🎽 Dụng cụ'},
                        {'id': 'fnb', 'label': '🥤 Nước & Ăn'},
                        {'id': 'medical', 'label': '🩹 Y tế'},
                        {'id': 'event', 'label': '🏆 Trọng tài'},
                      ].map((cat) {
                        final isSel = _selectedServiceCategory == cat['id'];
                        return Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: Text(cat['label']!),
                            selected: isSel,
                            onSelected: (val) {
                              if (val)
                                setState(
                                  () => _selectedServiceCategory = cat['id']!,
                                );
                            },
                            selectedColor: AppColors.primary,
                            backgroundColor: AppColors.surface,
                            labelStyle: TextStyle(
                              color: isSel
                                  ? Colors.white
                                  : AppColors.textSecondary,
                              fontSize: 12,
                              fontWeight: isSel
                                  ? FontWeight.bold
                                  : FontWeight.normal,
                            ),
                          ),
                        );
                      }).toList(),
                ),
              ),
              const SizedBox(height: 8),

              // Danh sách dịch vụ
              ..._services
                  .where((s) {
                    if (_selectedServiceCategory == 'all') return true;
                    if (_selectedServiceCategory == 'fnb') {
                      return s['category'] == 'fnb' ||
                          s['category'] == 'drink' ||
                          s['category'] == 'snack';
                    }
                    return s['category'] == _selectedServiceCategory;
                  })
                  .map((item) {
                    final id = item['id'] is int
                        ? item['id'] as int
                        : int.tryParse(item['id']?.toString() ?? '0') ?? 0;
                    final qty = _selectedServices[id] ?? 0;
                    final price = item['price'] is int
                        ? item['price'] as int
                        : int.tryParse(item['price']?.toString() ?? '0') ?? 0;
                    final isSelected = qty > 0;

                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: isSelected
                            ? AppColors.primary.withValues(alpha: 0.1)
                            : AppColors.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: isSelected
                              ? AppColors.primary
                              : AppColors.surfaceLight,
                          width: isSelected ? 1.5 : 1,
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item['name']?.toString() ?? '',
                                  style: TextStyle(
                                    color: isSelected
                                        ? AppColors.primaryLight
                                        : AppColors.textPrimary,
                                    fontWeight: FontWeight.bold,
                                    fontSize: 13,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${_currencyFormat.format(price)} / ${item['unit'] ?? 'món'}',
                                  style: const TextStyle(
                                    color: AppColors.textMuted,
                                    fontSize: 11,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (isSelected) ...[
                            IconButton(
                              icon: const Icon(
                                Icons.remove_circle_outline,
                                color: AppColors.danger,
                                size: 22,
                              ),
                              onPressed: () {
                                setState(() {
                                  if (qty > 1) {
                                    _selectedServices[id] = qty - 1;
                                  } else {
                                    _selectedServices.remove(id);
                                  }
                                });
                              },
                              visualDensity: VisualDensity.compact,
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(),
                            ),
                            Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                              ),
                              child: Text(
                                '$qty',
                                style: const TextStyle(
                                  color: AppColors.textPrimary,
                                  fontWeight: FontWeight.bold,
                                  fontSize: 14,
                                ),
                              ),
                            ),
                            IconButton(
                              icon: const Icon(
                                Icons.add_circle,
                                color: AppColors.primary,
                                size: 22,
                              ),
                              onPressed: () {
                                setState(() {
                                  _selectedServices[id] = qty + 1;
                                });
                              },
                              visualDensity: VisualDensity.compact,
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(),
                            ),
                          ] else ...[
                            TextButton(
                              onPressed: () {
                                setState(() {
                                  _selectedServices[id] = 1;
                                });
                              },
                              style: TextButton.styleFrom(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 4,
                                ),
                                minimumSize: Size.zero,
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                backgroundColor: AppColors.primary.withValues(
                                  alpha: 0.15,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                              child: const Text(
                                '+ Thêm',
                                style: TextStyle(
                                  color: AppColors.primary,
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    );
                  }),
            ],
            const SizedBox(height: 30),
          ],
        ),
      ),
      bottomNavigationBar: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.surface,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.4),
              blurRadius: 10,
              offset: const Offset(0, -3),
            ),
          ],
        ),
        child: SafeArea(
          child: Row(
            children: [
              // Cột hiển thị giá tạm tính
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Text(
                          'Tổng thanh toán:',
                          style: TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                        if (_selectedStartTime != null &&
                            _getAppliedShiftsText().isNotEmpty) ...[
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              '(${_getAppliedShiftsText()})',
                              style: const TextStyle(
                                color: AppColors.primary,
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ],
                    ),
                    Text(
                      _selectedStartTime != null
                          ? _currencyFormat.format(totalPayment)
                          : 'Chưa chọn giờ',
                      style: const TextStyle(
                        color: AppColors.primaryLight,
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    if (_selectedStartTime != null && discountAmount > 0)
                      Text(
                        'Ưu đãi hội viên (-${discountPercent % 1 == 0 ? discountPercent.toInt() : discountPercent.toStringAsFixed(1)}%): -${_currencyFormat.format(discountAmount)}',
                        style: const TextStyle(
                          color: Color(0xFFB45309),
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    if (_selectedStartTime != null && servicesCost > 0)
                      Text(
                        'Sân: ${_currencyFormat.format(discountedPitchPrice)} + DV: ${_currencyFormat.format(servicesCost)}',
                        style: const TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 10,
                        ),
                      ),
                  ],
                ),
              ),

              // Nút xác nhận đặt sân Thụy Sĩ phẳng
              SwissButton(
                text: 'XÁC NHẬN ĐẶT SÂN →',
                onPressed: _selectedStartTime != null
                    ? _handleSubmitBooking
                    : null,
                variant: SwissButtonVariant.primary,
                height: 44,
                fontSize: 13,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildLegend(Color color, String text) {
    return Row(
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(2),
          ),
        ),
        const SizedBox(width: 5),
        Text(
          text,
          style: const TextStyle(
            color: AppColors.textSecondary,
            fontSize: 11,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}
