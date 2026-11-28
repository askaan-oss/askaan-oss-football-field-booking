const pool = require('../config/db');

/**
 * GET /api/customers/:id/match-stats
 * Thống kê số trận khách hàng đã đá (chỉ tính đơn có status IN ('checked_in', 'completed')).
 * Hỗ trợ :id = 'me' hoặc ID số; query ?period=all|month|year
 */
async function getCustomerMatchStats(req, res) {
  try {
    const rawId = req.params.id;
    const period = ['month', 'year', 'all'].includes(req.query.period)
      ? req.query.period
      : 'all';

    let targetCustomerId;
    if (rawId === 'me') {
      targetCustomerId = Number(req.user.id);
    } else {
      targetCustomerId = Number(rawId);
    }

    if (!Number.isInteger(targetCustomerId) || targetCustomerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID khách hàng không hợp lệ.'
      });
    }

    // Bảo vệ quyền truy cập: khách hàng chỉ được xem thống kê của chính mình
    if (
      req.user.role === 'customer' &&
      Number(req.user.id) !== targetCustomerId
    ) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền xem thống kê của khách hàng khác.'
      });
    }

    // Điều kiện lọc khoảng thời gian
    let periodCondition = '';
    if (period === 'month') {
      periodCondition =
        ' AND YEAR(b.booking_date) = YEAR(CURDATE()) AND MONTH(b.booking_date) = MONTH(CURDATE())';
    } else if (period === 'year') {
      periodCondition = ' AND YEAR(b.booking_date) = YEAR(CURDATE())';
    }

    // 1. Lấy danh sách các trận đã đá trong khoảng thời gian yêu cầu
    const [matches] = await pool.query(
      `SELECT
        b.id,
        b.pitch_id,
        p.name AS pitch_name,
        p.type AS pitch_type,
        p.avatar_url AS pitch_avatar,
        DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
        TIME_FORMAT(b.start_time, '%H:%i:%s') AS start_time,
        TIME_FORMAT(b.end_time, '%H:%i:%s') AS end_time,
        ROUND(GREATEST(TIMESTAMPDIFF(MINUTE, b.start_time, b.end_time), 0) / 60, 2) AS duration_hours,
        b.status,
        b.payment_status,
        (b.total_price + COALESCE((SELECT SUM(bs.quantity * bs.unit_price) FROM booking_services bs WHERE bs.booking_id = b.id), 0)) AS total_price
      FROM bookings b
      JOIN pitches p ON b.pitch_id = p.id
      WHERE b.customer_id = ?
        AND b.status IN ('checked_in', 'completed')
        ${periodCondition}
      ORDER BY b.booking_date DESC, b.start_time DESC, b.id DESC`,
      [targetCustomerId]
    );

    // 2. Tính tổng số trận trong tháng hiện tại (luôn dựa trên tháng hiện tại)
    const [monthCountRows] = await pool.query(
      `SELECT COUNT(*) AS matches_this_month
       FROM bookings b
       WHERE b.customer_id = ?
         AND b.status IN ('checked_in', 'completed')
         AND YEAR(b.booking_date) = YEAR(CURDATE())
         AND MONTH(b.booking_date) = MONTH(CURDATE())`,
      [targetCustomerId]
    );

    const matchesThisMonth = Number(monthCountRows[0]?.matches_this_month || 0);
    const totalMatches = matches.length;

    // 3. Tính tổng giờ đá và sân hay đá nhất từ danh sách trận đã lọc
    let totalMinutes = 0;
    const pitchMap = new Map();

    for (const m of matches) {
      const hours = Number(m.duration_hours || 0);
      totalMinutes += Math.round(hours * 60);

      const pitchKey = m.pitch_id;
      const existing = pitchMap.get(pitchKey);
      if (existing) {
        existing.matchCount += 1;
      } else {
        pitchMap.set(pitchKey, {
          id: m.pitch_id,
          name: m.pitch_name,
          type: m.pitch_type,
          matchCount: 1
        });
      }
    }

    const totalHoursPlayed = Number((totalMinutes / 60).toFixed(1));

    let favoritePitch = null;
    for (const item of pitchMap.values()) {
      if (!favoritePitch || item.matchCount > favoritePitch.matchCount) {
        favoritePitch = item;
      }
    }

    const lastMatchAt =
      matches.length > 0
        ? `${matches[0].booking_date} ${matches[0].start_time}`
        : null;

    return res.status(200).json({
      success: true,
      data: {
        customer_id: targetCustomerId,
        period,
        summary: {
          totalMatches,
          matchesThisMonth,
          totalHoursPlayed,
          favoritePitch,
          lastMatchAt
        },
        matches: matches.map((m) => ({
          ...m,
          duration_hours: Number(m.duration_hours || 0),
          total_price: Number(m.total_price || 0)
        }))
      }
    });
  } catch (error) {
    console.error('Lỗi khi lấy thống kê trận đấu khách hàng:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi hệ thống khi tổng hợp thống kê trận đấu: ' + error.message
    });
  }
}

module.exports = {
  getCustomerMatchStats
};

