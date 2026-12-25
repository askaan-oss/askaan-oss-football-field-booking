const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { broadcastCustomerMembershipUpdated, broadcastMembershipTiersUpdated } = require('../socket');
const {
  getTiersOrdered,
  evaluateCustomerMembership,
  checkAllExpiredMemberships,
  recalculateAllMemberships
} = require('../services/membershipService');

// 1. Đăng nhập dành cho Quản trị & Nhân viên trực sân (bảng users)
async function login(req, res) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'
      });
    }

    const [rows] = await pool.query(
      'SELECT id, username, password, full_name, role, is_active FROM users WHERE username = ?',
      [username.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản không tồn tại trên hệ thống.'
      });
    }

    const user = rows[0];

    if (user.is_active !== 1) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản đang bị khóa. Vui lòng liên hệ chủ sân.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Mật khẩu không chính xác.'
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role
      },
      process.env.JWT_SECRET || 'do_an_tot_nghiep_san_bong_secret_key_2026',
      { expiresIn: '7d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Đăng nhập thành công.',
      data: {
        token: token,
        user: {
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          role: user.role
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi máy chủ khi đăng nhập: ' + error.message
    });
  }
}

// 2. Lấy thông tin cá nhân hiện tại
async function getProfile(req, res) {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    let rows;
    if (userRole === 'customer') {
      // Tự đánh giá hết hạn / giữ hạng / thăng hạng tức thì trước khi trả hồ sơ (ST-31)
      const evalInfo = await evaluateCustomerMembership(userId, { emitSocket: true });
      [rows] = await pool.query(
        `SELECT
          c.id,
          c.phone AS username,
          c.phone,
          c.full_name,
          'customer' AS role,
          COALESCE(c.membership_tier, 'standard') AS membership_tier,
          c.tier_started_at,
          c.tier_expires_at,
          COALESCE(c.reputation_score, 100) AS reputation_score,
          COALESCE(mt.display_name, 'Thành viên Thường') AS tier_display_name,
          COALESCE(mt.discount_percent, 0) AS discount_percent,
          (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = c.id AND b.status IN ('checked_in', 'completed')) AS completed_matches,
          c.is_active,
          c.created_at
        FROM customers c
        LEFT JOIN membership_tiers mt ON mt.tier_key = COALESCE(c.membership_tier, 'standard')
        WHERE c.id = ?`,
        [userId]
      );
      if (rows.length > 0 && evalInfo) {
        rows[0] = {
          ...rows[0],
          ...evalInfo
        };
      }
    } else {
      [rows] = await pool.query(
        'SELECT id, username, full_name, role, is_active, created_at FROM users WHERE id = ?',
        [userId]
      );
    }

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin người dùng.'
      });
    }

    return res.status(200).json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi lấy thông tin người dùng: ' + error.message
    });
  }
}

// 3. Admin tạo tài khoản nhân viên mới
async function createStaff(req, res) {
  try {
    const { username, password, full_name, shift_assigned, role } = req.body;

    if (!username || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ: username, password, full_name.'
      });
    }

    const assignedRole = role === 'admin' ? 'admin' : 'staff';

    const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [username.trim()]);
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tên đăng nhập này đã được sử dụng.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    let shift = assignedRole === 'admin' ? 'Toàn quyền quản trị' : 'Vắng mặt / Nghỉ';
    if (Array.isArray(shift_assigned)) {
      shift = shift_assigned.length > 0 ? shift_assigned.join(', ') : shift;
    } else if (typeof shift_assigned === 'string' && shift_assigned.trim()) {
      shift = shift_assigned.trim();
    }

    const [result] = await pool.query(
      'INSERT INTO users (username, password, full_name, role, shift_assigned, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [username.trim(), hashedPassword, full_name.trim(), assignedRole, shift, 1]
    );

    return res.status(201).json({
      success: true,
      message: assignedRole === 'admin'
        ? `Cấp tài khoản Quản trị viên (Admin) "${full_name.trim()}" thành công!`
        : `Cấp tài khoản Nhân viên "${full_name.trim()}" thành công!`,
      data: {
        id: result.insertId,
        username: username.trim(),
        full_name: full_name.trim(),
        role: assignedRole,
        shift_assigned: shift
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi tạo nhân viên: ' + error.message
    });
  }
}

// 4. Khách hàng đăng ký tài khoản mới (bảng customers)
async function customerRegister(req, res) {
  try {
    const { phone, password, full_name } = req.body;

    if (!phone || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng điền đầy đủ: số điện thoại, mật khẩu và họ tên.'
      });
    }

    const [existing] = await pool.query('SELECT id FROM customers WHERE phone = ?', [phone.trim()]);
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại này đã được đăng ký tài khoản.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      'INSERT INTO customers (phone, password, full_name, is_active) VALUES (?, ?, ?, 1)',
      [phone.trim(), hashedPassword, full_name.trim()]
    );

    const token = jwt.sign(
      {
        id: result.insertId,
        phone: phone.trim(),
        role: 'customer'
      },
      process.env.JWT_SECRET || 'do_an_tot_nghiep_san_bong_secret_key_2026',
      { expiresIn: '30d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Đăng ký tài khoản thành công!',
      data: {
        token: token,
        customer: {
          id: result.insertId,
          phone: phone.trim(),
          full_name: full_name.trim(),
          role: 'customer',
          membership_tier: 'standard'
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi máy chủ khi đăng ký: ' + error.message
    });
  }
}

// 5. Đăng nhập ứng dụng (Universal Login: hỗ trợ cả khách hàng bảng customers và nhân viên/admin bảng users)
async function customerLogin(req, res) {
  try {
    const { phone, username, password } = req.body;
    const accountInput = (phone || username || '').trim();

    if (!accountInput || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số điện thoại hoặc tên đăng nhập và mật khẩu.'
      });
    }

    // 1. Tìm trong bảng customers trước
    const [custRows] = await pool.query(
      `SELECT
        c.id,
        c.phone,
        c.password,
        c.full_name,
        COALESCE(c.membership_tier, 'standard') AS membership_tier,
        COALESCE(c.reputation_score, 100) AS reputation_score,
        COALESCE(mt.display_name, 'Thành viên Thường') AS tier_display_name,
        COALESCE(mt.discount_percent, 0) AS discount_percent,
        (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = c.id AND b.status IN ('checked_in', 'completed')) AS completed_matches,
        c.is_active
      FROM customers c
      LEFT JOIN membership_tiers mt ON mt.tier_key = COALESCE(c.membership_tier, 'standard')
      WHERE c.phone = ?`,
      [accountInput]
    );

    if (custRows.length > 0) {
      const customer = custRows[0];

      if (customer.is_active !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Tài khoản khách hàng đang bị khóa.'
        });
      }

      const isMatch = await bcrypt.compare(password, customer.password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Mật khẩu không chính xác.'
        });
      }

      const token = jwt.sign(
        {
          id: customer.id,
          phone: customer.phone,
          role: 'customer'
        },
        process.env.JWT_SECRET || 'do_an_tot_nghiep_san_bong_secret_key_2026',
        { expiresIn: '30d' }
      );

      // Tự đánh giá hết hạn / thăng hạng khi khách đăng nhập (ST-31)
      const evalInfo = await evaluateCustomerMembership(customer.id, { emitSocket: false });
      const mergedCustomer = {
        id: customer.id,
        phone: customer.phone,
        username: customer.phone,
        full_name: customer.full_name,
        role: 'customer',
        membership_tier: evalInfo?.membership_tier || customer.membership_tier || 'standard',
        reputation_score: Number(customer.reputation_score ?? 100),
        tier_display_name: evalInfo?.tier_display_name || customer.tier_display_name || 'Thành viên Thường',
        discount_percent: Number(evalInfo?.discount_percent ?? customer.discount_percent ?? 0),
        completed_matches: Number(evalInfo?.completed_matches ?? customer.completed_matches ?? 0),
        tier_started_at: evalInfo?.tier_started_at || null,
        tier_expires_at: evalInfo?.tier_expires_at || null,
        days_remaining: evalInfo?.days_remaining ?? null,
        cycle_spent: Number(evalInfo?.cycle_spent || 0),
        retain_spend: Number(evalInfo?.retain_spend || 0),
        retain_progress: Number(evalInfo?.retain_progress ?? 1),
        is_retained: evalInfo?.is_retained ?? true,
        next_tier: evalInfo?.next_tier || null
      };

      return res.status(200).json({
        success: true,
        message: 'Đăng nhập thành công.',
        data: {
          token: token,
          role: 'customer',
          customer: mergedCustomer,
          user: mergedCustomer
        }
      });
    }

    // 2. Nếu không có trong customers, tìm tiếp trong bảng users (admin / staff)
    const [userRows] = await pool.query(
      'SELECT id, username, password, full_name, role, is_active FROM users WHERE username = ?',
      [accountInput]
    );

    if (userRows.length > 0) {
      const u = userRows[0];

      if (u.is_active !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Tài khoản đang bị khóa. Vui lòng liên hệ quản lý.'
        });
      }

      const isMatch = await bcrypt.compare(password, u.password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Mật khẩu không chính xác.'
        });
      }

      const token = jwt.sign(
        {
          id: u.id,
          username: u.username,
          role: u.role
        },
        process.env.JWT_SECRET || 'do_an_tot_nghiep_san_bong_secret_key_2026',
        { expiresIn: '30d' }
      );

      return res.status(200).json({
        success: true,
        message: 'Đăng nhập thành công.',
        data: {
          token: token,
          role: u.role,
          user: {
            id: u.id,
            username: u.username,
            full_name: u.full_name,
            role: u.role
          },
          customer: {
            id: u.id,
            phone: u.username,
            username: u.username,
            full_name: u.full_name,
            role: u.role
          }
        }
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Tài khoản không tồn tại trên hệ thống.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi đăng nhập: ' + error.message
    });
  }
}

// 6. Lấy danh sách toàn bộ nhân viên (role = 'staff')
async function getAllStaff(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, full_name, role, shift_assigned, is_active, created_at FROM users WHERE role IN ("admin", "staff") ORDER BY FIELD(role, "admin", "staff"), id DESC'
    );
    return res.status(200).json({
      success: true,
      total: rows.length,
      data: rows
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi lấy danh sách nhân viên: ' + error.message
    });
  }
}

// 7. Xóa tài khoản nhân viên / quản trị phụ (Chặn tự xóa mình & chặn xóa admin gốc)
async function deleteStaff(req, res) {
  try {
    const staffId = Number(req.params.id);

    if (req.user && Number(req.user.id) === staffId) {
      return res.status(400).json({
        success: false,
        message: 'Bạn không thể tự xóa tài khoản đang đăng nhập!'
      });
    }

    const [existing] = await pool.query(
      'SELECT id, username, full_name, role FROM users WHERE id = ? AND role IN ("admin", "staff")',
      [staffId]
    );
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tài khoản không tồn tại hoặc không thể xóa.'
      });
    }

    if (existing[0].username === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Không thể xóa tài khoản Quản trị viên gốc (admin)!'
      });
    }

    await pool.query('DELETE FROM users WHERE id = ?', [staffId]);

    return res.status(200).json({
      success: true,
      message: `Đã xóa tài khoản "${existing[0].full_name}" thành công!`
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi xóa nhân viên: ' + error.message
    });
  }
}

// 8. Xếp ca trực ban cho nhân viên (Hỗ trợ 1 nhân viên trực nhiều ca)
async function updateStaffShift(req, res) {
  try {
    const staffId = req.params.id;
    const { shift_assigned } = req.body;

    let shift = 'Vắng mặt / Nghỉ';
    if (Array.isArray(shift_assigned)) {
      shift = shift_assigned.length > 0 ? shift_assigned.join(', ') : 'Vắng mặt / Nghỉ';
    } else if (typeof shift_assigned === 'string' && shift_assigned.trim()) {
      shift = shift_assigned.trim();
    }

    await pool.query('UPDATE users SET shift_assigned = ? WHERE id = ? AND role = "staff"', [shift, staffId]);

    return res.status(200).json({
      success: true,
      message: 'Đã cập nhật ca trực thành công!',
      data: { shift_assigned: shift }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi xếp ca: ' + error.message
    });
  }
}

// ==============================================================================
// 9. BỘ API QUÊN MẬT KHẨU & ĐẶT LẠI MẬT KHẨU BẰNG MÃ XÁC THỰC OTP (PHASE 13)
// ==============================================================================

// Bộ nhớ đệm lưu trữ mã OTP tạm thời: phone -> { otp, expiresAt, verified, customerId }
const otpStore = new Map();

// Tự động dọn dẹp mã OTP đã hết hạn định kỳ mỗi 10 phút
setInterval(() => {
  const now = Date.now();
  for (const [phone, record] of otpStore.entries()) {
    if (record.expiresAt < now) {
      otpStore.delete(phone);
    }
  }
}, 10 * 60 * 1000);

// 9.1 Gửi mã OTP Quên Mật Khẩu
async function sendForgotPasswordOtp(req, res) {
  try {
    const { phone } = req.body;

    if (!phone || !phone.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp số điện thoại để nhận mã xác thực OTP.'
      });
    }

    const normalizedPhone = phone.trim();

    // 1. Kiểm tra trong bảng customers
    const [customers] = await pool.query(
      'SELECT id, phone, full_name, is_active FROM customers WHERE phone = ?',
      [normalizedPhone]
    );

    if (customers.length === 0) {
      // Kiểm tra xem đây có phải tài khoản nội bộ users hay không
      const [internalUsers] = await pool.query(
        'SELECT id, username, role FROM users WHERE username = ?',
        [normalizedPhone]
      );

      if (internalUsers.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Tài khoản Quản trị / Nhân viên không hỗ trợ tự cấp lại mật khẩu qua OTP. Vui lòng liên hệ Quản trị viên tối cao.'
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Số điện thoại này chưa được đăng ký tài khoản trên hệ thống.'
      });
    }

    const customer = customers[0];

    if (customer.is_active !== 1) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản khách hàng này đang bị tạm khóa. Vui lòng liên hệ Lễ tân sân bóng.'
      });
    }

    // Sinh mã ngẫu nhiên 6 chữ số
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresInSeconds = 300; // 5 phút

    // Lưu vào bộ nhớ tạm
    otpStore.set(normalizedPhone, {
      otp,
      expiresAt: Date.now() + expiresInSeconds * 1000,
      verified: false,
      customerId: customer.id
    });

    // In log nổi bật trên Console Backend phục vụ quan sát & demo
    console.log('\n======================================================');
    console.log('[OTP SERVICE] YÊU CẦU CẤP LẠI MẬT KHẨU!');
    console.log(`-> Khách hàng: ${customer.full_name}`);
    console.log(`-> Số điện thoại: ${normalizedPhone}`);
    console.log(`-> MÃ OTP XÁC NHẬN: [ ${otp} ] (Hiệu lực 5 phút)`);
    console.log('======================================================\n');

    return res.status(200).json({
      success: true,
      message: 'Mã xác thực OTP đã được gửi thành công.',
      data: {
        phone: normalizedPhone,
        mock_otp: otp,
        expires_in_seconds: expiresInSeconds,
        customer_name: customer.full_name
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi gửi mã OTP: ' + error.message
    });
  }
}

// 9.2 Kiểm tra tính hợp lệ của mã OTP
async function verifyForgotPasswordOtp(req, res) {
  try {
    const { phone, otp } = req.body;

    if (!phone || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ số điện thoại và mã OTP.'
      });
    }

    const normalizedPhone = phone.trim();
    const record = otpStore.get(normalizedPhone);

    if (!record || record.expiresAt < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không tồn tại hoặc đã hết hạn (quá 5 phút). Vui lòng bấm gửi lại mã mới.'
      });
    }

    if (record.otp !== otp.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Mã xác thực OTP không chính xác. Vui lòng kiểm tra lại.'
      });
    }

    // Đánh dấu mã OTP đã được xác minh thành công
    record.verified = true;

    return res.status(200).json({
      success: true,
      message: 'Xác thực mã OTP thành công! Bạn có thể đặt mật khẩu mới.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi xác minh mã OTP: ' + error.message
    });
  }
}

// 9.3 Đặt lại mật khẩu mới
async function resetForgotPassword(req, res) {
  try {
    const { phone, otp, new_password } = req.body;

    if (!phone || !otp || !new_password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng điền đầy đủ số điện thoại, mã OTP và mật khẩu mới.'
      });
    }

    if (new_password.trim().length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có tối thiểu 6 ký tự.'
      });
    }

    const normalizedPhone = phone.trim();
    const record = otpStore.get(normalizedPhone);

    if (!record || record.expiresAt < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Phiên xác thực đã hết hạn. Vui lòng thực hiện lại từ đầu.'
      });
    }

    if (record.otp !== otp.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không khớp.'
      });
    }

    // Băm mật khẩu mới bằng bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(new_password.trim(), salt);

    // Cập nhật vào CSDL
    await pool.query(
      'UPDATE customers SET password = ? WHERE id = ?',
      [hashedPassword, record.customerId]
    );

    // Xóa mã OTP khỏi bộ nhớ sau khi hoàn thành
    otpStore.delete(normalizedPhone);

    return res.status(200).json({
      success: true,
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi đặt lại mật khẩu: ' + error.message
    });
  }
}

// 9.4 Nhân viên / Admin cấp lại mật khẩu mặc định cho khách hàng tại quầy
async function staffResetCustomerPassword(req, res) {
  try {
    const { phone, customer_id, default_password } = req.body;

    let targetCustomer = null;
    if (customer_id) {
      const [rows] = await pool.query('SELECT id, phone, full_name FROM customers WHERE id = ?', [customer_id]);
      if (rows.length > 0) targetCustomer = rows[0];
    } else if (phone) {
      const [rows] = await pool.query('SELECT id, phone, full_name FROM customers WHERE phone = ?', [phone.trim()]);
      if (rows.length > 0) targetCustomer = rows[0];
    }

    if (!targetCustomer) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin khách hàng.'
      });
    }

    const newPass = default_password && default_password.trim() ? default_password.trim() : '123456';
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPass, salt);

    await pool.query('UPDATE customers SET password = ? WHERE id = ?', [hashedPassword, targetCustomer.id]);

    return res.status(200).json({
      success: true,
      message: `Đã đặt lại mật khẩu của khách hàng "${targetCustomer.full_name}" (${targetCustomer.phone}) về mặc định: "${newPass}".`,
      data: {
        customer_id: targetCustomer.id,
        phone: targetCustomer.phone,
        default_password: newPass
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi đặt lại mật khẩu: ' + error.message
    });
  }
}

// 10. Đổi mật khẩu chủ động trong phiên đăng nhập (Dành cho cả Customer, Staff, Admin)
async function changePassword(req, res) {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;
    const { old_password, new_password } = req.body;

    if (!old_password || !new_password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.'
      });
    }

    if (new_password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có tối thiểu 6 ký tự.'
      });
    }

    const tableName = userRole === 'customer' ? 'customers' : 'users';

    const [rows] = await pool.query(
      `SELECT id, password FROM ${tableName} WHERE id = ?`,
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài khoản người dùng.'
      });
    }

    const currentHash = rows[0].password;
    const isMatch = await bcrypt.compare(old_password, currentHash);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu hiện tại không chính xác.'
      });
    }

    const isSame = await bcrypt.compare(new_password, currentHash);
    if (isSame) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(new_password, salt);

    await pool.query(
      `UPDATE ${tableName} SET password = ? WHERE id = ?`,
      [newHash, userId]
    );

    return res.status(200).json({
      success: true,
      message: 'Đổi mật khẩu thành công! Mật khẩu mới đã được cập nhật an toàn.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi máy chủ khi đổi mật khẩu: ' + error.message
    });
  }
}

// 14. Quản lý tài khoản Khách hàng (Dành riêng cho Admin: Danh sách, Khóa/Mở, Loại hội viên, Xóa)
async function getAllCustomers(req, res) {
  try {
    // Quét nhẹ các khách đã quá hạn chu kỳ trước khi hiển thị cho Admin
    await checkAllExpiredMemberships();

    const [rows] = await pool.query(`
      SELECT
        c.id,
        c.phone,
        c.full_name,
        c.is_active,
        COALESCE(c.membership_tier, 'standard') AS membership_tier,
        c.tier_started_at,
        c.tier_expires_at,
        COALESCE(mt.retain_spend, 0) AS retain_spend,
        COALESCE(mt.discount_percent, 0) AS discount_percent,
        c.created_at,
        COUNT(DISTINCT b.id) AS booking_count,
        COUNT(DISTINCT CASE WHEN b.status IN ('checked_in', 'completed') THEN b.id END) AS completed_matches,
        COALESCE(SUM(CASE WHEN b.status != 'cancelled' AND b.payment_status = 'paid' THEN (
          b.total_price + COALESCE((SELECT SUM(bs.quantity * bs.unit_price) FROM booking_services bs WHERE bs.booking_id = b.id), 0)
        ) ELSE 0 END), 0) AS total_spent,
        COALESCE(SUM(CASE
          WHEN b.status != 'cancelled'
            AND b.payment_status = 'paid'
            AND (c.tier_started_at IS NULL OR b.created_at >= c.tier_started_at)
          THEN (
            b.total_price + COALESCE((SELECT SUM(bs.quantity * bs.unit_price) FROM booking_services bs WHERE bs.booking_id = b.id), 0)
          )
          ELSE 0
        END), 0) AS cycle_spent
      FROM customers c
      LEFT JOIN membership_tiers mt ON mt.tier_key = COALESCE(c.membership_tier, 'standard')
      LEFT JOIN bookings b ON b.customer_id = c.id
      GROUP BY c.id, c.phone, c.full_name, c.is_active, c.membership_tier, c.tier_started_at, c.tier_expires_at, mt.retain_spend, mt.discount_percent, c.created_at
      ORDER BY c.id DESC
    `);

    const now = new Date();
    const enriched = rows.map(r => {
      const expiresAt = r.tier_expires_at ? new Date(r.tier_expires_at) : null;
      const daysRemaining = expiresAt
        ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
        : null;
      return {
        ...r,
        cycle_spent: Number(r.cycle_spent || 0),
        retain_spend: Number(r.retain_spend || 0),
        discount_percent: Number(r.discount_percent || 0),
        days_remaining: daysRemaining
      };
    });

    return res.status(200).json({
      success: true,
      total: enriched.length,
      data: enriched
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi lấy danh sách khách hàng: ' + error.message
    });
  }
}

async function toggleCustomerStatus(req, res) {
  try {
    const customerId = Number(req.params.id);
    const [rows] = await pool.query('SELECT id, full_name, is_active FROM customers WHERE id = ?', [customerId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Khách hàng không tồn tại.' });
    }

    const currentActive = Number(rows[0].is_active) === 1 ? 1 : 0;
    const nextActive = currentActive === 1 ? 0 : 1;

    await pool.query('UPDATE customers SET is_active = ? WHERE id = ?', [nextActive, customerId]);

    return res.status(200).json({
      success: true,
      message: nextActive === 1
        ? `Đã mở khóa tài khoản "${rows[0].full_name}" thành công!`
        : `Đã khóa tài khoản "${rows[0].full_name}" thành công!`,
      data: { id: customerId, is_active: nextActive }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi cập nhật trạng thái khách hàng: ' + error.message
    });
  }
}

async function updateCustomerMembership(req, res) {
  try {
    const customerId = Number(req.params.id);
    const { membership_tier } = req.body;
    const allowedTiers = ['standard', 'silver', 'gold', 'vip'];
    const tier = allowedTiers.includes(membership_tier) ? membership_tier : null;

    if (!tier) {
      return res.status(400).json({
        success: false,
        message: 'Loại hội viên không hợp lệ. Chỉ chấp nhận: standard, silver, gold, vip.'
      });
    }

    const [rows] = await pool.query('SELECT id, full_name FROM customers WHERE id = ?', [customerId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Khách hàng không tồn tại.' });
    }

    let startedAt = null;
    let expiresAt = null;
    if (tier !== 'standard') {
      const [tRows] = await pool.query('SELECT duration_days FROM membership_tiers WHERE tier_key = ? LIMIT 1', [tier]);
      const days = Math.max(1, Number(tRows[0]?.duration_days || 90));
      startedAt = new Date();
      expiresAt = new Date(startedAt.getTime() + days * 24 * 60 * 60 * 1000);
    }

    await pool.query(
      'UPDATE customers SET membership_tier = ?, tier_started_at = ?, tier_expires_at = ? WHERE id = ?',
      [tier, startedAt, expiresAt, customerId]
    );
    broadcastCustomerMembershipUpdated({
      customer_id: customerId,
      membership_tier: tier,
      tier_started_at: startedAt ? startedAt.toISOString() : null,
      tier_expires_at: expiresAt ? expiresAt.toISOString() : null
    });

    return res.status(200).json({
      success: true,
      message: `Đã cập nhật loại hội viên cho "${rows[0].full_name}" thành công!`,
      data: {
        id: customerId,
        membership_tier: tier,
        tier_started_at: startedAt ? startedAt.toISOString() : null,
        tier_expires_at: expiresAt ? expiresAt.toISOString() : null
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi cập nhật loại hội viên: ' + error.message
    });
  }
}

async function deleteCustomer(req, res) {
  const conn = await pool.getConnection();
  try {
    const customerId = Number(req.params.id);
    const [rows] = await conn.query('SELECT id, full_name FROM customers WHERE id = ?', [customerId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Khách hàng không tồn tại.' });
    }

    await conn.beginTransaction();
    // Gỡ liên kết khóa ngoại an toàn (giữ lại lịch sử doanh thu đơn đặt sân)
    await conn.query('UPDATE bookings SET customer_id = NULL WHERE customer_id = ?', [customerId]);
    try {
      await conn.query('UPDATE match_posts SET customer_id = NULL WHERE customer_id = ?', [customerId]);
    } catch (_) {}
    await conn.query('DELETE FROM customers WHERE id = ?', [customerId]);
    await conn.commit();

    return res.status(200).json({
      success: true,
      message: `Đã xóa tài khoản khách hàng "${rows[0].full_name}" thành công!`
    });
  } catch (error) {
    await conn.rollback();
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi xóa khách hàng: ' + error.message
    });
  } finally {
    conn.release();
  }
}

// 15. Cấu hình Quy Tắc Hội Viên 4 Bậc (ST-31: Chi tiêu lên hạng, Chỉ tiêu giữ hạng, Thời hạn & % Giảm giá)
async function getMembershipTiers(req, res) {
  try {
    const formatted = await getTiersOrdered();
    return res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi tải cấu hình hạng hội viên: ' + error.message
    });
  }
}

async function updateMembershipTiers(req, res) {
  const conn = await pool.getConnection();
  try {
    const { tiers } = req.body;
    const expectedOrder = ['standard', 'silver', 'gold', 'vip'];
    if (!Array.isArray(tiers) || tiers.length !== 4) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ cấu hình cho cả 4 bậc hội viên (standard, silver, gold, vip).'
      });
    }

    const tierMap = new Map();
    for (const item of tiers) {
      const key = String(item?.tier_key || '').trim().toLowerCase();
      if (!expectedOrder.includes(key)) {
        return res.status(400).json({ success: false, message: `Mã hạng không hợp lệ: ${key}` });
      }
      const displayName = String(item?.display_name || '').trim();
      if (!displayName) {
        return res.status(400).json({ success: false, message: `Tên hiển thị của hạng ${key} không được để trống.` });
      }
      const minMatches = key === 'standard' ? 0 : Math.max(0, Math.floor(Number(item?.min_matches || 0)));
      const minSpend = key === 'standard' ? 0 : Math.round(Number(item?.min_spend));
      const retainSpend = key === 'standard' ? 0 : Math.round(Number(item?.retain_spend));
      const durationDays = key === 'standard' ? 0 : Math.floor(Number(item?.duration_days));
      const discountPercent = Number(item?.discount_percent);

      if (!Number.isFinite(minSpend) || minSpend < 0) {
        return res.status(400).json({ success: false, message: `Chi tiêu lên hạng của "${displayName}" phải >= 0.` });
      }
      if (!Number.isFinite(retainSpend) || retainSpend < 0) {
        return res.status(400).json({ success: false, message: `Chỉ tiêu giữ hạng của "${displayName}" phải >= 0.` });
      }
      if (key !== 'standard' && (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650)) {
        return res.status(400).json({ success: false, message: `Thời hạn hạng của "${displayName}" phải từ 1 đến 3650 ngày.` });
      }
      if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
        return res.status(400).json({ success: false, message: `% Giảm giá của hạng "${displayName}" phải nằm trong khoảng 0% - 100%.` });
      }

      tierMap.set(key, {
        tier_key: key,
        display_name: displayName,
        min_matches: minMatches,
        min_spend: minSpend,
        retain_spend: retainSpend,
        duration_days: durationDays,
        discount_percent: Number(discountPercent.toFixed(2)),
        sort_order: expectedOrder.indexOf(key) + 1
      });
    }

    const ordered = expectedOrder.map(k => tierMap.get(k));
    if (ordered.some(x => !x)) {
      return res.status(400).json({ success: false, message: 'Thiếu một trong 4 hạng bắt buộc (standard, silver, gold, vip).' });
    }

    // Kiểm tra thứ tự chi tiêu lên hạng tăng dần giữa các bậc
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].min_spend <= ordered[i - 1].min_spend) {
        return res.status(400).json({
          success: false,
          message: `Chi tiêu lên hạng của "${ordered[i].display_name}" (${ordered[i].min_spend.toLocaleString('vi-VN')}đ) phải lớn hơn "${ordered[i - 1].display_name}" (${ordered[i - 1].min_spend.toLocaleString('vi-VN')}đ).`
        });
      }
    }

    await conn.beginTransaction();
    for (const t of ordered) {
      await conn.query(
        `INSERT INTO membership_tiers (tier_key, display_name, min_matches, min_spend, retain_spend, duration_days, discount_percent, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           display_name = VALUES(display_name),
           min_matches = VALUES(min_matches),
           min_spend = VALUES(min_spend),
           retain_spend = VALUES(retain_spend),
           duration_days = VALUES(duration_days),
           discount_percent = VALUES(discount_percent),
           sort_order = VALUES(sort_order)`,
        [t.tier_key, t.display_name, t.min_matches, t.min_spend, t.retain_spend, t.duration_days, t.discount_percent, t.sort_order]
      );
    }
    await conn.commit();

    broadcastMembershipTiersUpdated(ordered);

    return res.status(200).json({
      success: true,
      message: 'Đã lưu cấu hình quy tắc Hội viên 4 bậc (Chi tiêu & Chu kỳ giữ hạng) thành công!',
      data: ordered
    });
  } catch (error) {
    await conn.rollback();
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi lưu cấu hình hạng hội viên: ' + error.message
    });
  } finally {
    conn.release();
  }
}

async function recalculateCustomerMemberships(req, res) {
  try {
    const result = await recalculateAllMemberships();
    return res.status(200).json({
      success: true,
      message: result.changed_count > 0
        ? `Đã xét duyệt & cập nhật hạng cho ${result.changed_count}/${result.total_checked} khách hàng theo chi tiêu và hạn mức!`
        : `Đã kiểm tra ${result.total_checked} khách hàng — tất cả đều đúng hạng & thời hạn hiện hành.`,
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi đồng bộ hạng khách hàng: ' + error.message
    });
  }
}

module.exports = {
  login,
  getProfile,
  createStaff,
  customerRegister,
  customerLogin,
  getAllStaff,
  deleteStaff,
  updateStaffShift,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
  resetForgotPassword,
  staffResetCustomerPassword,
  changePassword,
  getAllCustomers,
  toggleCustomerStatus,
  updateCustomerMembership,
  deleteCustomer,
  getMembershipTiers,
  updateMembershipTiers,
  recalculateCustomerMemberships
};