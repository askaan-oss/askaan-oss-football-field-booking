const { Server } = require('socket.io');
const { getCachedConflictPitchIds } = require('./services/pitchLinkService');

let io = null;

// Quản lý In-Memory cho các slot đang được giữ tạm (TTL 5 phút)
// Key: `${pitch_id}_${date}_${start_time}`
// Value: { socket_id, pitch_id, date, start_time, end_time, hold_until, timer }
const heldSlots = new Map();

function normalizeTime(timeStr) {
  if (!timeStr) return '';
  const parts = String(timeStr).trim().split(':');
  const h = parts[0] ? parts[0].padStart(2, '0') : '00';
  const m = parts[1] ? parts[1].padStart(2, '0') : '00';
  const s = parts[2] ? parts[2].padStart(2, '0') : '00';
  return `${h}:${m}:${s}`;
}

function getHeldSlotsForDate(date) {
  const now = Date.now();
  const list = [];
  for (const [key, held] of heldSlots.entries()) {
    if (held.date === date) {
      if (held.hold_until > now) {
        list.push({
          pitch_id: Number(held.pitch_id),
          date: held.date,
          start_time: normalizeTime(held.start_time),
          end_time: normalizeTime(held.end_time),
          hold_until: held.hold_until,
          socket_id: held.socket_id
        });
      } else {
        if (held.timer) clearTimeout(held.timer);
        heldSlots.delete(key);
      }
    }
  }
  return list;
}

function releaseHold(key, reason = 'expired') {
  const held = heldSlots.get(key);
  if (!held) return;
  if (held.timer) clearTimeout(held.timer);
  heldSlots.delete(key);

  if (io) {
    const room = `pitch_channel_${held.date}`;
    const affectedIds = getCachedConflictPitchIds(held.pitch_id);
    for (const pid of affectedIds) {
      io.to(room).emit('slot_unlocked', {
        pitch_id: pid,
        source_pitch_id: held.pitch_id,
        date: held.date,
        booking_date: held.date,
        start_time: held.start_time,
        end_time: held.end_time,
        reason
      });
    }
    console.log(`🔓 [SLOT RELEASED] Sân #${held.pitch_id} (liên kết: [${affectedIds.join(',')}]) (${held.start_time} - ${held.end_time}) ngày ${held.date} [Lý do: ${reason}]`);
  }
}

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: '*', // Cho phép kết nối từ cả Web Client (Vite) và Mobile Client (Flutter)
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']
    },
    pingTimeout: 30000,
    pingInterval: 10000
  });

  io.on('connection', (socket) => {
    console.log(`⚡ [SOCKET.IO] Thiết bị kết nối mới: ${socket.id}`);

    // Client đăng ký lắng nghe biến động slot theo ngày đá
    socket.on('subscribe_date', (date) => {
      if (date) {
        const room = `pitch_channel_${date}`;
        socket.join(room);
        console.log(`   -> Socket ${socket.id} đã vào phòng theo dõi: ${room}`);
      }
    });

    // Client rời theo dõi ngày cũ khi chuyển sang ngày khác
    socket.on('leave_date', (date) => {
      if (date) {
        const room = `pitch_channel_${date}`;
        socket.leave(room);
        console.log(`   -> Socket ${socket.id} rời phòng: ${room}`);
      }
    });

    // Client yêu cầu tạm giữ slot (Hold slot - màu Vàng trong 5 phút)
    socket.on('hold_slot', (data) => {
      if (!data || !data.pitch_id || !data.date || !data.start_time) return;
      const normStart = normalizeTime(data.start_time);
      const normEnd = normalizeTime(data.end_time || data.start_time);
      const key = `${data.pitch_id}_${data.date}_${normStart}`;

      // Kiểm tra xem khoảng thời gian [normStart, normEnd] có bị người khác giữ chỗ trùng (kể cả sân gộp/sân con liên kết — ST-32)
      const conflictIds = getCachedConflictPitchIds(data.pitch_id);
      const hasConflict = Array.from(heldSlots.values()).some(h => {
        return h.socket_id !== socket.id &&
               conflictIds.includes(Number(h.pitch_id)) &&
               h.date === data.date &&
               h.start_time < normEnd &&
               h.end_time > normStart;
      });

      if (hasConflict) {
        socket.emit('hold_failed', {
          message: 'Khung giờ này đang có khách khác giữ chỗ, vui lòng thử lại sau ít phút!',
          key
        });
        return;
      }

      // 1. Tự động giải phóng TẤT CẢ các slot cũ mà chính socket này đang giữ trước đó
      // (Đảm bảo 1 thiết bị chỉ có thể giữ tối đa 1 slot duy nhất trên toàn hệ thống)
      for (const [existingKey, existingHeld] of heldSlots.entries()) {
        if (existingHeld.socket_id === socket.id && existingKey !== key) {
          releaseHold(existingKey, 'replaced_by_new_hold');
        }
      }

      // 1.1 Nếu socket này đang giữ chính slot này nhưng người dùng giảm thời lượng
      // (Ví dụ từ 90p/120p xuống 60p): Phát sóng nhả khóa (slot_unlocked) cho phần giờ dôi dư (kể cả sân liên kết)
      const existingHeld = heldSlots.get(key);
      if (existingHeld && existingHeld.socket_id === socket.id) {
        if (existingHeld.end_time > normEnd) {
          const room = `pitch_channel_${data.date}`;
          for (const pid of conflictIds) {
            io.to(room).emit('slot_unlocked', {
              pitch_id: pid,
              source_pitch_id: Number(data.pitch_id),
              date: data.date,
              booking_date: data.date,
              start_time: normEnd,
              end_time: existingHeld.end_time,
              holder_socket_id: socket.id,
              reason: 'duration_reduced'
            });
          }
          console.log(`🔓 [SLOT UNLOCKED - REDUCED] Nhả ô giờ dôi dư do giảm thời lượng: Sân #${data.pitch_id} (liên kết: [${conflictIds.join(',')}]) (${normEnd} - ${existingHeld.end_time}) ngày ${data.date}`);
        }
      }

      const ttlMs = 5 * 60 * 1000; // 5 phút TTL
      const holdUntil = Date.now() + ttlMs;

      // Xóa timer cũ nếu chính socket này renew hold
      if (heldSlots.has(key) && heldSlots.get(key).timer) {
        clearTimeout(heldSlots.get(key).timer);
      }

      const timer = setTimeout(() => {
        releaseHold(key, 'expired');
      }, ttlMs);

      heldSlots.set(key, {
        socket_id: socket.id,
        pitch_id: Number(data.pitch_id),
        date: data.date,
        start_time: normStart,
        end_time: normEnd,
        hold_until: holdUntil,
        timer
      });

      const room = `pitch_channel_${data.date}`;
      for (const pid of conflictIds) {
        io.to(room).emit('slot_locked', {
          pitch_id: pid,
          source_pitch_id: Number(data.pitch_id),
          date: data.date,
          booking_date: data.date,
          start_time: normStart,
          end_time: normEnd,
          hold_until: holdUntil,
          holder_socket_id: socket.id
        });
      }
      console.log(`🔒 [SLOT LOCKED] Sân #${data.pitch_id} (liên kết: [${conflictIds.join(',')}]) (${normStart} - ${normEnd}) ngày ${data.date} giữ bởi ${socket.id}`);
    });

    // Client chủ động hủy form / nhả slot
    socket.on('release_slot', (data) => {
      if (!data) return;
      if (data.pitch_id && data.date && data.start_time) {
        const normStart = normalizeTime(data.start_time);
        const key = `${data.pitch_id}_${data.date}_${normStart}`;
        const held = heldSlots.get(key);
        if (held && (held.socket_id === socket.id || !held.socket_id)) {
          releaseHold(key, 'user_cancelled');
        }
      }
      // Hỗ trợ nhả toàn bộ slot của socket nếu có cờ release_all
      if (data.release_all) {
        for (const [key, held] of heldSlots.entries()) {
          if (held.socket_id === socket.id) {
            releaseHold(key, 'user_cancelled');
          }
        }
      }
    });

    // Khi client ngắt kết nối: Tự động nhả toàn bộ slot mà socket này đang giữ
    socket.on('disconnect', (reason) => {
      console.log(`⚡ [SOCKET.IO] Thiết bị ngắt kết nối: ${socket.id} (${reason})`);
      for (const [key, held] of heldSlots.entries()) {
        if (held.socket_id === socket.id) {
          releaseHold(key, 'socket_disconnected');
        }
      }
    });
  });

  return io;
}

function getIO() {
  if (!io) {
    throw new Error('Socket.io chưa được khởi tạo!');
  }
  return io;
}

// 1. Phát sóng khi có đơn đặt sân mới thành công (Đổi slot sang màu ĐỎ)
function broadcastBookingCreated(data) {
  if (!io) return;
  const date = data.date || data.booking_date;
  const room = `pitch_channel_${date}`;
  const payload = {
    ...data,
    date,
    booking_date: date,
    booking_id: data.booking_id || data.id
  };

  // Dọn dẹp trạng thái hold nếu có
  const key = `${payload.pitch_id}_${date}_${payload.start_time}`;
  if (heldSlots.has(key)) {
    const held = heldSlots.get(key);
    if (held.timer) clearTimeout(held.timer);
    heldSlots.delete(key);
  }

  io.to(room).emit('booking_created', payload);
  console.log(`📡 [BROADCAST] booking_created tới ${room}: Sân #${payload.pitch_id} (${payload.start_time} - ${payload.end_time})`);
}

// 2. Phát sóng khi hủy đơn đặt sân (Đổi slot về màu XANH)
function broadcastBookingCancelled(data) {
  if (!io) return;
  const date = data.date || data.booking_date;
  const room = `pitch_channel_${date}`;
  const payload = {
    ...data,
    date,
    booking_date: date,
    booking_id: data.booking_id || data.id
  };
  io.to(room).emit('booking_cancelled', payload);
  console.log(`📡 [BROADCAST] booking_cancelled tới ${room}: Sân #${payload.pitch_id} (${payload.start_time} - ${payload.end_time})`);
}

// 2.1 Phát sóng khi gia hạn trận đấu thành công (Tô màu ĐỎ cho các slot vừa gia hạn thêm)
function broadcastBookingExtended(data) {
  if (!io) return;
  const date = data.date || data.booking_date;
  const room = `pitch_channel_${date}`;
  const payload = {
    ...data,
    date,
    booking_date: date
  };

  // Bắn sự kiện booking_extended cho các Client nghe riêng
  io.to(room).emit('booking_extended', payload);

  // Đồng thời bắn booking_created cho khoảng thời gian gia hạn [old_end_time, new_end_time]
  // để toàn bộ Web và App tự động tô màu ĐỎ cho các ô mới mà không cần F5
  io.to(room).emit('booking_created', {
    ...payload,
    start_time: data.old_end_time,
    end_time: data.new_end_time
  });

  console.log(`📡 [BROADCAST] booking_extended tới ${room}: Sân #${payload.pitch_id} (${payload.old_end_time} -> ${payload.new_end_time})`);
}

// 3. Phát sóng khi nhân viên quét mã QR Check-in thành công
function broadcastCheckInSuccess(data) {
  if (!io) return;
  const date = data.date || data.booking_date;
  const payload = {
    ...data,
    date,
    booking_date: date,
    booking_id: data.booking_id || data.id
  };
  io.emit('check_in_success', payload);
  console.log(`📡 [BROADCAST] check_in_success: Đơn #${payload.booking_id}`);
}

// 4. Phát sóng khi Admin bật/tắt bảo trì sân
function broadcastPitchStatusChanged(pitchIdOrObj, status) {
  if (!io) return;
  const payload = (typeof pitchIdOrObj === 'object' && pitchIdOrObj !== null)
    ? pitchIdOrObj
    : { pitch_id: pitchIdOrObj, status };
  io.emit('pitch_status_changed', payload);
  console.log(`📡 [BROADCAST] pitch_status_changed: Sân #${payload.pitch_id} -> ${payload.status}`);
}

module.exports = {
  initSocket,
  getIO,
  getHeldSlotsForDate,
  releaseHold,
  broadcastBookingCreated,
  broadcastBookingCancelled,
  broadcastBookingExtended,
  broadcastBookingRescheduled,
  broadcastCheckInSuccess,
  broadcastPitchStatusChanged,
  broadcastMatchmakingCreated,
  broadcastMatchmakingUpdated,
  broadcastCustomerMembershipUpdated,
  broadcastMembershipTiersUpdated,
  broadcastEventsUpdated,
  broadcastOperatingHoursUpdated,
  broadcastNotificationCreated
};

function broadcastNotificationCreated(notification) {
  if (!io || !notification) return;
  io.emit('notification:new', notification);
  console.log(`🔔 [BROADCAST] notification:new -> ${notification.recipient_type} (${notification.phone_number || 'all_staff'}): ${notification.title}`);
}

function broadcastOperatingHoursUpdated(payload = {}) {
  if (!io) return;
  io.emit('operating_hours:updated', { ...payload, timestamp: Date.now() });
  console.log(`📡 [BROADCAST] operating_hours:updated (${payload.open_time} -> ${payload.close_time})`);
}

function broadcastEventsUpdated(payload = {}) {
  if (!io) return;
  io.emit('events:updated', { ...payload, timestamp: Date.now() });
  console.log(`📡 [BROADCAST] events:updated (${payload.action || 'refresh'})`);
}

function broadcastBookingRescheduled(payload) {
  if (!io) return;
  io.emit('booking:rescheduled', payload);
  console.log(`📡 [BROADCAST] booking:rescheduled: Đơn #${payload.booking_id} (${payload.old_pitch_name} ${payload.old_start_time}-${payload.old_end_time} -> ${payload.new_pitch_name} ${payload.new_start_time}-${payload.new_end_time})`);
}

function broadcastMatchmakingCreated(post) {
  if (!io) return;
  io.emit('matchmaking:created', post);
  console.log(`📡 [BROADCAST] matchmaking:created: Kèo #${post.id} - ${post.title || post.pitch_name}`);
}

function broadcastMatchmakingUpdated(post) {
  if (!io) return;
  io.emit('matchmaking:updated', post);
  console.log(`📡 [BROADCAST] matchmaking:updated: Kèo #${post.id} - status: ${post.status}`);
}

function broadcastCustomerMembershipUpdated(payload) {
  if (!io) return;
  io.emit('customer:membership_updated', payload);
  console.log(`📡 [BROADCAST] customer:membership_updated: Customer #${payload.customer_id} -> ${payload.membership_tier}`);
}

function broadcastMembershipTiersUpdated(tiers) {
  if (!io) return;
  io.emit('membership:tiers_updated', { tiers });
  console.log(`📡 [BROADCAST] membership:tiers_updated: ${Array.isArray(tiers) ? tiers.length : 0} bậc`);
}
