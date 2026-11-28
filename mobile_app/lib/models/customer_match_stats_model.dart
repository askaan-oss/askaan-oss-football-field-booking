class FavoritePitchModel {
  final int id;
  final String name;
  final String type;
  final int matchCount;

  FavoritePitchModel({
    required this.id,
    required this.name,
    required this.type,
    required this.matchCount,
  });

  factory FavoritePitchModel.fromJson(Map<String, dynamic> json) {
    return FavoritePitchModel(
      id: json['id'] is int ? json['id'] : int.tryParse(json['id']?.toString() ?? '0') ?? 0,
      name: json['name']?.toString() ?? '',
      type: json['type']?.toString() ?? '',
      matchCount: json['matchCount'] is int
          ? json['matchCount']
          : int.tryParse(json['matchCount']?.toString() ?? '0') ?? 0,
    );
  }
}

class MatchHistoryItem {
  final int id;
  final int pitchId;
  final String pitchName;
  final String pitchType;
  final String bookingDate;
  final String startTime;
  final String endTime;
  final double durationHours;
  final String status;
  final String paymentStatus;
  final double totalPrice;

  MatchHistoryItem({
    required this.id,
    required this.pitchId,
    required this.pitchName,
    required this.pitchType,
    required this.bookingDate,
    required this.startTime,
    required this.endTime,
    required this.durationHours,
    required this.status,
    required this.paymentStatus,
    required this.totalPrice,
  });

  factory MatchHistoryItem.fromJson(Map<String, dynamic> json) {
    return MatchHistoryItem(
      id: json['id'] is int ? json['id'] : int.tryParse(json['id']?.toString() ?? '0') ?? 0,
      pitchId: json['pitch_id'] is int
          ? json['pitch_id']
          : int.tryParse(json['pitch_id']?.toString() ?? '0') ?? 0,
      pitchName: json['pitch_name']?.toString() ?? 'Sân bóng',
      pitchType: json['pitch_type']?.toString() ?? '',
      bookingDate: json['booking_date']?.toString() ?? '',
      startTime: json['start_time']?.toString() ?? '',
      endTime: json['end_time']?.toString() ?? '',
      durationHours: json['duration_hours'] is num
          ? (json['duration_hours'] as num).toDouble()
          : double.tryParse(json['duration_hours']?.toString() ?? '0') ?? 0.0,
      status: json['status']?.toString() ?? 'completed',
      paymentStatus: json['payment_status']?.toString() ?? 'paid',
      totalPrice: json['total_price'] is num
          ? (json['total_price'] as num).toDouble()
          : double.tryParse(json['total_price']?.toString() ?? '0') ?? 0.0,
    );
  }
}

class CustomerMatchStatsModel {
  final int totalMatches;
  final int matchesThisMonth;
  final double totalHoursPlayed;
  final FavoritePitchModel? favoritePitch;
  final String? lastMatchAt;
  final List<MatchHistoryItem> matches;

  CustomerMatchStatsModel({
    required this.totalMatches,
    required this.matchesThisMonth,
    required this.totalHoursPlayed,
    this.favoritePitch,
    this.lastMatchAt,
    required this.matches,
  });

  factory CustomerMatchStatsModel.fromJson(Map<String, dynamic> json) {
    final summary = json['summary'] is Map<String, dynamic>
        ? json['summary'] as Map<String, dynamic>
        : <String, dynamic>{};
    final rawMatches = json['matches'] is List ? json['matches'] as List : [];

    return CustomerMatchStatsModel(
      totalMatches: summary['totalMatches'] is int
          ? summary['totalMatches']
          : int.tryParse(summary['totalMatches']?.toString() ?? '0') ?? 0,
      matchesThisMonth: summary['matchesThisMonth'] is int
          ? summary['matchesThisMonth']
          : int.tryParse(summary['matchesThisMonth']?.toString() ?? '0') ?? 0,
      totalHoursPlayed: summary['totalHoursPlayed'] is num
          ? (summary['totalHoursPlayed'] as num).toDouble()
          : double.tryParse(summary['totalHoursPlayed']?.toString() ?? '0') ?? 0.0,
      favoritePitch: summary['favoritePitch'] is Map<String, dynamic>
          ? FavoritePitchModel.fromJson(summary['favoritePitch'] as Map<String, dynamic>)
          : null,
      lastMatchAt: summary['lastMatchAt']?.toString(),
      matches: rawMatches
          .whereType<Map<String, dynamic>>()
          .map(MatchHistoryItem.fromJson)
          .toList(),
    );
  }
}

