import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:intl/intl.dart';
import '../core/api_client.dart';
import '../core/api_endpoints.dart';
import '../core/app_colors.dart';
import '../models/customer_match_stats_model.dart';
import 'swiss_badge.dart';
import 'swiss_button.dart';

class CustomerMatchStatsCard extends StatefulWidget {
  final int? customerId;
  final bool previewMode;
  final VoidCallback? onBookNow;

  const CustomerMatchStatsCard({
    super.key,
    this.customerId,
    this.previewMode = false,
    this.onBookNow,
  });

  @override
  State<CustomerMatchStatsCard> createState() => CustomerMatchStatsCardState();
}

class CustomerMatchStatsCardState extends State<CustomerMatchStatsCard>
    with WidgetsBindingObserver {
  final Dio _dio = ApiClient().dio;
  final NumberFormat _currencyFormat =
      NumberFormat.currency(locale: 'vi_VN', symbol: 'đ');

  String _period = 'all'; // 'all' | 'month' | 'year'
  bool _isLoading = true;
  String? _errorMessage;
  CustomerMatchStatsModel? _stats;
  bool _showHistory = true;

  static final CustomerMatchStatsModel _mockPreviewStats =
      CustomerMatchStatsModel(
    totalMatches: 14,
    matchesThisMonth: 4,
    totalHoursPlayed: 18.5,
    favoritePitch: FavoritePitchModel(
      id: 4,
      name: 'Sân 5 A',
      type: 'Sân 5',
      matchCount: 8,
    ),
    lastMatchAt: '2026-11-25 19:00:00',
    matches: [
      MatchHistoryItem(
        id: 108,
        pitchId: 4,
        pitchName: 'Sân 5 A',
        pitchType: 'Sân 5',
        bookingDate: '2026-11-25',
        startTime: '19:00:00',
        endTime: '20:30:00',
        durationHours: 1.5,
        status: 'completed',
        paymentStatus: 'paid',
        totalPrice: 270000,
      ),
      MatchHistoryItem(
        id: 102,
        pitchId: 6,
        pitchName: 'Sân 7 A',
        pitchType: 'Sân 7',
        bookingDate: '2026-11-18',
        startTime: '17:30:00',
        endTime: '19:00:00',
        durationHours: 1.5,
        status: 'completed',
        paymentStatus: 'paid',
        totalPrice: 420000,
      ),
    ],
  );

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    fetchMatchStats();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Đồng bộ lại số liệu thống kê khi app quay lại từ background/sleep
    if (state == AppLifecycleState.resumed && mounted) {
      fetchMatchStats();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> fetchMatchStats() async {
    if (widget.previewMode) {
      setState(() {
        _stats = _mockPreviewStats;
        _isLoading = false;
        _errorMessage = null;
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final targetId = widget.customerId ?? 'me';
      final response = await _dio.get(
        ApiEndpoints.customerMatchStats(targetId),
        queryParameters: {'period': _period},
      );

      if (!mounted) return;

      if (response.data != null &&
          response.data['success'] == true &&
          response.data['data'] is Map<String, dynamic>) {
        setState(() {
          _stats = CustomerMatchStatsModel.fromJson(
            response.data['data'] as Map<String, dynamic>,
          );
          _isLoading = false;
        });
      } else {
        setState(() {
          _errorMessage = response.data?['message']?.toString() ??
              'Không thể tải thống kê trận đấu.';
          _isLoading = false;
        });
      }
    } on DioException catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = e.response?.data?['message']?.toString() ??
            'Lỗi kết nối khi tải thống kê số trận.';
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Đã xảy ra lỗi: $e';
        _isLoading = false;
      });
    }
  }

  String _formatDate(String dateStr) {
    final parts = dateStr.split('-');
    if (parts.length != 3) return dateStr;
    return '${parts[2]}/${parts[1]}/${parts[0]}';
  }

  String _formatTime(String timeStr) {
    if (timeStr.length < 5) return timeStr;
    return timeStr.substring(0, 5);
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 18),
      decoration: BoxDecoration(
        color: AppColors.canvas,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header UI 3.0 Swiss Architectural
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: const BoxDecoration(
              color: AppColors.surface,
              border: Border(bottom: BorderSide(color: AppColors.border)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    SwissBadge(
                      label: widget.previewMode
                          ? '● ACTIVITY STATS • PREVIEW'
                          : '● PLAYER ACTIVITY STATS',
                      variant: SwissBadgeVariant.success,
                    ),
                    InkWell(
                      onTap: fetchMatchStats,
                      child: const Padding(
                        padding: EdgeInsets.all(2),
                        child: Icon(
                          Icons.refresh,
                          size: 16,
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                const Text(
                  'THỐNG KÊ SỐ TRẬN ĐÃ ĐÁ',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                    color: AppColors.pitchBlack,
                    letterSpacing: -0.2,
                  ),
                ),
                const SizedBox(height: 10),
                // Bộ lọc khoảng thời gian
                Row(
                  children: [
                    _buildPeriodChip('all', 'Tất cả'),
                    const SizedBox(width: 6),
                    _buildPeriodChip('month', 'Tháng này'),
                    const SizedBox(width: 6),
                    _buildPeriodChip('year', 'Năm nay'),
                  ],
                ),
              ],
            ),
          ),

          // Loading skeleton
          if (_isLoading)
            Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(child: _buildSkeletonBox(height: 68)),
                      const SizedBox(width: 8),
                      Expanded(child: _buildSkeletonBox(height: 68)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: _buildSkeletonBox(height: 68)),
                      const SizedBox(width: 8),
                      Expanded(child: _buildSkeletonBox(height: 68)),
                    ],
                  ),
                ],
              ),
            )
          // Error state
          else if (_errorMessage != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '⚠️ $_errorMessage',
                    style: const TextStyle(
                      color: AppColors.danger,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 10),
                  SwissButton(
                    text: 'THỬ LẠI',
                    onPressed: fetchMatchStats,
                    variant: SwissButtonVariant.outline,
                    height: 36,
                    fontSize: 12,
                  ),
                ],
              ),
            )
          // Loaded data
          else ...[
            // 2x2 Swiss KPI Grid
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: _buildKpiCell(
                          label: 'TỔNG TRẬN ĐÃ ĐÁ',
                          value: '${_stats?.totalMatches ?? 0}',
                          unit: 'trận',
                          accentColor: AppColors.primary,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _buildKpiCell(
                          label: 'TRẬN THÁNG NÀY',
                          value: '${_stats?.matchesThisMonth ?? 0}',
                          unit: 'trận',
                          accentColor: AppColors.info,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: _buildKpiCell(
                          label: 'TỔNG GIỜ RA SÂN',
                          value: '${_stats?.totalHoursPlayed ?? 0}',
                          unit: 'giờ',
                          accentColor: AppColors.pitchBlack,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _buildFavoritePitchCell(_stats?.favoritePitch),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            const Divider(height: 1, color: AppColors.border),

            // Empty state (0 trận)
            if ((_stats?.matches ?? []).isEmpty)
              Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  children: [
                    const Icon(
                      Icons.sports_soccer_outlined,
                      size: 36,
                      color: AppColors.textMuted,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Chưa có trận đấu hoàn tất',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: AppColors.pitchBlack,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Các đơn đặt sân đã check-in hoặc hoàn tất sẽ được ghi nhận tại đây.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    if (widget.onBookNow != null) ...[
                      const SizedBox(height: 12),
                      SwissButton(
                        text: '⚽ ĐẶT SÂN NGAY',
                        onPressed: widget.onBookNow,
                        variant: SwissButtonVariant.primary,
                        height: 38,
                        fontSize: 12,
                      ),
                    ],
                  ],
                ),
              )
            else ...[
              // Thanh tiêu đề lịch sử trận đấu
              InkWell(
                onTap: () => setState(() => _showHistory = !_showHistory),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 10,
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'LỊCH SỬ TRẬN ĐÃ HOÀN TẤT (${_stats!.matches.length})',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                          letterSpacing: 0.3,
                        ),
                      ),
                      Icon(
                        _showHistory
                            ? Icons.keyboard_arrow_up
                            : Icons.keyboard_arrow_down,
                        size: 18,
                        color: AppColors.textSecondary,
                      ),
                    ],
                  ),
                ),
              ),

              if (_showHistory)
                ..._stats!.matches.take(5).map((m) {
                  final isCheckedIn = m.status == 'checked_in';
                  return Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    decoration: const BoxDecoration(
                      border: Border(top: BorderSide(color: AppColors.subtle)),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.subtle,
                            borderRadius: BorderRadius.circular(2),
                          ),
                          child: Text(
                            '#${m.id}',
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${m.pitchName} (${m.pitchType})',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.pitchBlack,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${_formatDate(m.bookingDate)} • ${_formatTime(m.startTime)} - ${_formatTime(m.endTime)} (${m.durationHours}h)',
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            SwissBadge(
                              label: isCheckedIn ? 'ĐANG ĐÁ' : 'HOÀN TẤT',
                              variant: isCheckedIn
                                  ? SwissBadgeVariant.info
                                  : SwissBadgeVariant.success,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              _currencyFormat.format(m.totalPrice),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: AppColors.pitchBlack,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                }),
            ],
          ],
        ],
      ),
    );
  }

  Widget _buildPeriodChip(String key, String label) {
    final isSelected = _period == key;
    return GestureDetector(
      onTap: () {
        if (_period != key) {
          setState(() => _period = key);
          fetchMatchStats();
        }
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primary : AppColors.canvas,
          borderRadius: BorderRadius.circular(2),
          border: Border.all(
            color: isSelected ? AppColors.primary : AppColors.border,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            color: isSelected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildKpiCell({
    required String label,
    required String value,
    required String unit,
    required Color accentColor,
  }) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: AppColors.textSecondary,
              letterSpacing: 0.3,
            ),
          ),
          const SizedBox(height: 4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                value,
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w900,
                  color: accentColor,
                ),
              ),
              const SizedBox(width: 4),
              Text(
                unit,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildFavoritePitchCell(FavoritePitchModel? fav) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'SÂN HAY ĐÁ NHẤT',
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: AppColors.warning,
              letterSpacing: 0.3,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            fav != null ? fav.name : 'Chưa có',
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: AppColors.pitchBlack,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          const SizedBox(height: 2),
          Text(
            fav != null ? '${fav.matchCount} lần ra sân' : 'Chưa phát sinh',
            style: const TextStyle(
              fontSize: 10,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSkeletonBox({double height = 68}) {
    return Container(
      height: height,
      decoration: BoxDecoration(
        color: AppColors.subtle,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: AppColors.border),
      ),
    );
  }
}

