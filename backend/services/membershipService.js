/**
 * Membership Service — Động cơ Hội Viên 4 Bậc theo Tổng Chi Tiêu (VNĐ),
 * Thời Hạn Hiệu Lực (duration_days) & Chỉ Tiêu Giữ Hạng (retain_spend) (ST-31).
 */

const pool = require('../config/db');
const { broadcastCustomerMembershipUpdated } = require('../socket');

const TIER_ORDER = ['standard', 'silver', 'gold', 'vip'];

async function getTiersOrdered(connection = pool) {
  const [rows] = await connection.query(
    'SELECT tier_key, display_name, min_matches, min_spend, retain_spend, duration_days, discount_percent, sort_order, updated_at FROM membership_tiers ORDER BY sort_order ASC'
  );
  return rows.map(r => ({
    tier_key: r.tier_key,
    display_name: r.display_name,
    min_matches: Number(r.min_matches || 0),
    min_spend: Number(r.min_spend || 0),
    retain_spend: Number(r.retain_spend || 0),
    duration_days: Number(r.duration_days || 0),
    discount_percent: Number(r.discount_percent || 0),
    sort_order: Number(r.sort_order || 0),
    updated_at: r.updated_at
  }));
}

/**
 * Tính tổng chi tiêu thực tế (Tiền thuê sân + Tiền dịch vụ đi kèm)
 * của khách hàng trong khoảng thời gian [fromDate, toDate].
 * Chỉ tính các đơn hợp lệ (không bị hủy, đã check-in / hoàn thành hoặc đã thanh toán 100%).
 */
async function getCustomerSpentInWindow(customerId, fromDate = null, toDate = null, connection = pool) {
  let query = `
    SELECT COALESCE(SUM(
      b.total_price + COALESCE((SELECT SUM(bs.quantity * bs.unit_price) FROM booking_services bs WHERE bs.booking_id = b.id), 0)
    ), 0) AS total_spent
    FROM bookings b
    WHERE b.customer_id = ?
      AND b.status != 'cancelled'
      AND (b.status IN ('checked_in', 'completed') OR b.payment_status = 'paid')
  `;
  const params = [customerId];

  if (fromDate) {
    query += ' AND b.created_at >= ?';
    params.push(fromDate);
  }
  if (toDate) {
    query += ' AND b.created_at <= ?';
    params.push(toDate);
  }

  const [rows] = await connection.query(query, params);
  return Number(rows[0]?.total_spent || 0);
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + Math.max(1, Number(days || 90)));
  return d;
}

/**
 * Đánh giá & cập nhật tự động hạng hội viên cho 1 khách hàng:
 * 1. Nếu hạng hiện tại > standard và đã quá hạn (NOW > tier_expires_at):
 *    - Tính chi tiêu trong chu kỳ [tier_started_at, tier_expires_at].
 *    - Nếu đạt retain_spend -> Gia hạn thêm 1 chu kỳ mới.
 *    - Nếu chưa đạt -> Hạ 1 bậc liền kề (VIP -> Vàng -> Bạc -> Thường) và mở chu kỳ mới.
 * 2. Kiểm tra thăng hạng tức thì trong chu kỳ hiện tại:
 *    - Nếu chi tiêu đạt min_spend của bậc cao hơn -> Thăng hạng ngay + mở chu kỳ mới.
 * 3. Trả về snapshot chi tiết (ngày hết hạn, số ngày còn lại, tiến độ giữ hạng, tiến độ lên hạng).
 */
async function evaluateCustomerMembership(customerId, { emitSocket = true } = {}) {
  if (!customerId) return null;

  const tiers = await getTiersOrdered();
  if (tiers.length === 0) return null;

  const tierMap = new Map(tiers.map(t => [t.tier_key, t]));
  const [custRows] = await pool.query(
    `SELECT
      id,
      COALESCE(membership_tier, 'standard') AS membership_tier,
      tier_started_at,
      tier_expires_at,
      (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = customers.id AND b.status IN ('checked_in', 'completed')) AS completed_matches
     FROM customers
     WHERE id = ?`,
    [customerId]
  );
  if (custRows.length === 0) return null;

  const cust = custRows[0];
  let currentKey = tierMap.has(cust.membership_tier) ? cust.membership_tier : 'standard';
  let startedAt = cust.tier_started_at ? new Date(cust.tier_started_at) : null;
  let expiresAt = cust.tier_expires_at ? new Date(cust.tier_expires_at) : null;
  const now = new Date();
  let tierChanged = false;

  // Đảm bảo khách hạng > standard luôn có chu kỳ hợp lệ
  if (currentKey !== 'standard' && (!startedAt || !expiresAt)) {
    const tInfo = tierMap.get(currentKey);
    startedAt = now;
    expiresAt = addDays(now, tInfo.duration_days || 90);
    await pool.query(
      'UPDATE customers SET tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
      [startedAt, expiresAt, customerId]
    );
  }

  // BƯỚC 1: Kiểm tra hết hạn chu kỳ (khi NOW > tier_expires_at)
  if (currentKey !== 'standard' && expiresAt && now > expiresAt) {
    const currentTier = tierMap.get(currentKey);
    const expiredCycleSpent = await getCustomerSpentInWindow(customerId, startedAt, expiresAt);

    if (expiredCycleSpent >= currentTier.retain_spend) {
      // Thanh tiến độ giữ hạng ĐẦY 100% -> Gia hạn tiếp hạng hiện tại thêm 1 chu kỳ mới
      startedAt = now;
      expiresAt = addDays(now, currentTier.duration_days || 90);
      await pool.query(
        'UPDATE customers SET tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
        [startedAt, expiresAt, customerId]
      );
    } else {
      // Chưa đạt chỉ tiêu giữ hạng -> Hạ 1 bậc liền kề (VIP -> Vàng -> Bạc -> Thường)
      const currentIdx = TIER_ORDER.indexOf(currentKey);
      const downgradedKey = currentIdx > 0 ? TIER_ORDER[currentIdx - 1] : 'standard';
      currentKey = downgradedKey;
      tierChanged = true;

      if (downgradedKey === 'standard') {
        startedAt = null;
        expiresAt = null;
      } else {
        const downTier = tierMap.get(downgradedKey);
        startedAt = now;
        expiresAt = addDays(now, downTier.duration_days || 90);
      }

      await pool.query(
        'UPDATE customers SET membership_tier = ?, tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
        [currentKey, startedAt, expiresAt, customerId]
      );
    }
  }

  // BƯỚC 2: Tính chi tiêu trong chu kỳ hiện tại để kiểm tra thăng hạng tức thì
  // Với 'standard' (chưa có chu kỳ cố định), tính chi tiêu trong 90 ngày gần nhất (hoặc duration_days của silver)
  const silverDuration = tierMap.get('silver')?.duration_days || 90;
  const windowStart = currentKey === 'standard'
    ? new Date(now.getTime() - silverDuration * 24 * 60 * 60 * 1000)
    : startedAt;

  let cycleSpent = await getCustomerSpentInWindow(customerId, windowStart, null);

  // Tìm hạng cao nhất mà cycleSpent đạt được
  const currentIdx = TIER_ORDER.indexOf(currentKey);
  let targetKey = currentKey;
  for (let i = TIER_ORDER.length - 1; i > currentIdx; i--) {
    const candidate = tierMap.get(TIER_ORDER[i]);
    if (candidate && candidate.min_spend > 0 && cycleSpent >= candidate.min_spend) {
      targetKey = candidate.tier_key;
      break;
    }
  }

  if (targetKey !== currentKey) {
    const newTier = tierMap.get(targetKey);
    currentKey = targetKey;
    startedAt = now;
    expiresAt = addDays(now, newTier.duration_days || 90);
    tierChanged = true;

    await pool.query(
      'UPDATE customers SET membership_tier = ?, tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
      [currentKey, startedAt, expiresAt, customerId]
    );
    // Chu kỳ mới vừa bắt đầu -> cycle_spent của chu kỳ giữ hạng mới = 0
    cycleSpent = 0;
  }

  if (tierChanged && emitSocket) {
    broadcastCustomerMembershipUpdated({
      customer_id: Number(customerId),
      membership_tier: currentKey,
      tier_started_at: startedAt ? startedAt.toISOString() : null,
      tier_expires_at: expiresAt ? expiresAt.toISOString() : null
    });
  }

  const finalTier = tierMap.get(currentKey) || tiers[0];
  const finalIdx = TIER_ORDER.indexOf(currentKey);
  const nextTier = finalIdx < TIER_ORDER.length - 1 ? tierMap.get(TIER_ORDER[finalIdx + 1]) : null;

  const daysRemaining = expiresAt
    ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : null;

  const retainSpend = Number(finalTier.retain_spend || 0);
  const retainProgress = retainSpend > 0
    ? Math.min(1, Number((cycleSpent / retainSpend).toFixed(4)))
    : 1;
  const isRetained = currentKey === 'standard' || retainSpend <= 0 || cycleSpent >= retainSpend;

  return {
    membership_tier: currentKey,
    tier_display_name: finalTier.display_name,
    discount_percent: Number(finalTier.discount_percent || 0),
    tier_started_at: startedAt ? startedAt.toISOString() : null,
    tier_expires_at: expiresAt ? expiresAt.toISOString() : null,
    days_remaining: daysRemaining,
    cycle_spent: cycleSpent,
    retain_spend: retainSpend,
    retain_progress: retainProgress,
    is_retained: isRetained,
    duration_days: Number(finalTier.duration_days || 0),
    completed_matches: Number(cust.completed_matches || 0),
    next_tier: nextTier
      ? {
          tier_key: nextTier.tier_key,
          display_name: nextTier.display_name,
          min_spend: Number(nextTier.min_spend || 0),
          discount_percent: Number(nextTier.discount_percent || 0)
        }
      : null,
    tier_changed: tierChanged
  };
}

/**
 * Quét toàn bộ khách hàng đã đến hạn để tự động gia hạn hoặc hạ 1 bậc.
 */
async function checkAllExpiredMemberships() {
  try {
    const [expiredRows] = await pool.query(
      "SELECT id FROM customers WHERE membership_tier IN ('silver', 'gold', 'vip') AND tier_expires_at IS NOT NULL AND tier_expires_at < NOW()"
    );
    let processed = 0;
    for (const row of expiredRows) {
      await evaluateCustomerMembership(row.id, { emitSocket: true });
      processed++;
    }
    if (processed > 0) {
      console.log(`🔄 [MEMBERSHIP] Đã tự động xét duyệt hết hạn chu kỳ cho ${processed} khách hàng.`);
    }
    return processed;
  } catch (err) {
    console.warn('⚠️ [MEMBERSHIP] Lỗi quét hết hạn hội viên:', err.message);
    return 0;
  }
}

/**
 * Admin bấm nút đồng bộ toàn bộ khách hàng theo bảng cấu hình min_spend & duration_days mới nhất.
 * Tính tổng chi tiêu thực tế (tiền sân + dịch vụ) trong chu kỳ duration_days gần nhất (tính theo booking_date)
 * và gán lại đúng bậc hội viên tương ứng (hỗ trợ cả thăng hạng lẫn điều chỉnh xuống đúng bậc).
 */
async function recalculateAllMemberships() {
  const tiers = await getTiersOrdered();
  if (tiers.length === 0) {
    return { total_checked: 0, changed_count: 0 };
  }

  const tierMap = new Map(tiers.map(t => [t.tier_key, t]));
  const maxDurationDays = Math.max(
    90,
    ...tiers.map(t => Number(t.duration_days || 0))
  );

  const [customers] = await pool.query(
    "SELECT id, COALESCE(membership_tier, 'standard') AS membership_tier, tier_started_at, tier_expires_at FROM customers"
  );

  const now = new Date();
  const windowStartDate = new Date(now.getTime() - maxDurationDays * 24 * 60 * 60 * 1000);
  const yyyy = windowStartDate.getFullYear();
  const mm = String(windowStartDate.getMonth() + 1).padStart(2, '0');
  const dd = String(windowStartDate.getDate()).padStart(2, '0');
  const windowStartStr = `${yyyy}-${mm}-${dd}`;

  let changedCount = 0;

  for (const c of customers) {
    const [spendRows] = await pool.query(
      `SELECT COALESCE(SUM(
        b.total_price + COALESCE((SELECT SUM(bs.quantity * bs.unit_price) FROM booking_services bs WHERE bs.booking_id = b.id), 0)
      ), 0) AS total_spent
       FROM bookings b
       WHERE b.customer_id = ?
         AND b.status != 'cancelled'
         AND (b.status IN ('checked_in', 'completed') OR b.payment_status = 'paid')
         AND b.booking_date >= ?`,
      [c.id, windowStartStr]
    );

    const totalSpent = Number(spendRows[0]?.total_spent || 0);

    // Xác định đúng bậc cao nhất mà khách đạt được theo cấu hình min_spend hiện tại
    let targetKey = 'standard';
    for (let i = TIER_ORDER.length - 1; i >= 1; i--) {
      const candidate = tierMap.get(TIER_ORDER[i]);
      if (candidate && candidate.min_spend > 0 && totalSpent >= candidate.min_spend) {
        targetKey = candidate.tier_key;
        break;
      }
    }

    const currentKey = tierMap.has(c.membership_tier) ? c.membership_tier : 'standard';
    if (targetKey !== currentKey) {
      let newStart = null;
      let newExpire = null;
      if (targetKey !== 'standard') {
        const targetTier = tierMap.get(targetKey);
        newStart = now;
        newExpire = addDays(now, targetTier.duration_days || 90);
      }

      await pool.query(
        'UPDATE customers SET membership_tier = ?, tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
        [targetKey, newStart, newExpire, c.id]
      );

      broadcastCustomerMembershipUpdated({
        customer_id: Number(c.id),
        membership_tier: targetKey,
        tier_started_at: newStart ? newStart.toISOString() : null,
        tier_expires_at: newExpire ? newExpire.toISOString() : null
      });

      changedCount++;
    }
  }

  return { total_checked: customers.length, changed_count: changedCount };
}

module.exports = {
  TIER_ORDER,
  getTiersOrdered,
  getCustomerSpentInWindow,
  evaluateCustomerMembership,
  checkAllExpiredMemberships,
  recalculateAllMemberships
};
