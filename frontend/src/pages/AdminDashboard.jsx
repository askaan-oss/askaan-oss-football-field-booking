import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import Navbar from '../components/Navbar';
import WeekStrip from '../components/WeekStrip';
import ExtendBookingModal from '../components/ExtendBookingModal';
import RescheduleBookingModal from '../components/RescheduleBookingModal';
import AdminRevenueDetailPanel from '../components/AdminRevenueDetailPanel';
import AdminEventsPanel from '../components/AdminEventsPanel';
import StaffResetPasswordModal from '../components/StaffResetPasswordModal';
import axiosClient from '../api/axiosClient';
import { useConfirm } from '../context/ConfirmContext';
import { useSocket } from '../context/SocketContext';

function AdminDashboard() {
  const navigate = useNavigate();
  const { confirm, showAlert } = useConfirm();
  const [activeTab, setActiveTab] = useState('overview'); // overview | pitches | timerules | staff | services

  const [stats, setStats] = useState({ totalBookings: 0, totalRevenue: 0, pendingCount: 0 });
  const [pitches, setPitches] = useState([]);
  const [services, setServices] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [timeRules, setTimeRules] = useState([]);
  const [recentBookings, setRecentBookings] = useState([]);
  const [allBookings, setAllBookings] = useState([]);
  const getLocalDateStr = (d = new Date()) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const [selectedDate, setSelectedDate] = useState(getLocalDateStr());
  const [filterByDate, setFilterByDate] = useState(false);

  // BỘ LỌC DOANH THU THEO THỜI GIAN (QUICK REVENUE CARDS): 'today' | 'day' | 'month' | 'year' | 'all'
  const [revenueFilterMode, setRevenueFilterMode] = useState('today');
  const [revCustomDate, setRevCustomDate] = useState(getLocalDateStr());
  const [revSelectedMonth, setRevSelectedMonth] = useState(new Date().getMonth() + 1);
  const [revSelectedYear, setRevSelectedYear] = useState(new Date().getFullYear());

  // Bộ lọc và tìm kiếm thao tác đơn nhanh cho Admin
  const [bookingFilterStatus, setBookingFilterStatus] = useState('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [detailModal, setDetailModal] = useState({
    isOpen: false,
    bookingId: null,
    bookingData: null,
    servicesOrder: [],
    totalServiceAmount: 0
  });

  // Modal gia hạn trận đấu (Phase 14)
  const [extendModal, setExtendModal] = useState({
    isOpen: false,
    booking: null
  });

  // Modal chuyển đổi giờ / sân đã đặt kèm ưu đãi & thông báo (ST-34)
  const [rescheduleModal, setRescheduleModal] = useState({
    isOpen: false,
    booking: null
  });

  // Modal Admin cấp lại mật khẩu cho khách hàng
  const [resetCustomerPwdModal, setResetCustomerPwdModal] = useState({
    isOpen: false,
    customer: null
  });

  // State chỉnh sửa hệ số khung giờ (Tên ca, Khung giờ, Ngày thường & Cuối tuần T7/CN)
  const [editingRule, setEditingRule] = useState(null);
  const [ruleForm, setRuleForm] = useState({
    shift_name: '',
    start_time: '05:00',
    end_time: '11:00',
    price_multiplier: 1.0,
    weekend_multiplier: 1.0,
    note: ''
  });

  const ruleTimeOptions = React.useMemo(() => {
    const list = [];
    for (let m = 0; m <= 23 * 60 + 30; m += 30) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      list.push(`${hh}:${mm}`);
    }
    return list;
  }, []);

  // State thêm / sửa sân (hỗ trợ chọn file từ máy tính + 4 thông số kỹ thuật ST-25 + Sân Gộp ST-32)
  const [editingPitch, setEditingPitch] = useState(null);
  const [pitchForm, setPitchForm] = useState({
    name: '',
    type: 'Sân 5',
    price_default: 250000,
    spec_size: '',
    spec_grass: '',
    spec_lighting: '',
    spec_netting: '',
    is_composite: false,
    linked_pitch_ids: []
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  // Địa chỉ cụm sân, Link Google Maps (ST-25) & Giờ hoạt động (ST-39)
  const [venueForm, setVenueForm] = useState({
    venue_name: 'Uniland Sport Park',
    address: '',
    google_maps_url: ''
  });
  const [venueSaving, setVenueSaving] = useState(false);
  const [operatingHoursForm, setOperatingHoursForm] = useState({ open_time: '05:00', close_time: '23:00' });
  const [operatingHoursSaving, setOperatingHoursSaving] = useState(false);

  const halfHourOptions = React.useMemo(() => {
    const list = [];
    for (let m = 0; m <= 24 * 60; m += 30) {
      const h = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      list.push(`${h}:${mm}`);
    }
    return list;
  }, []);

  const fetchVenueInfo = async () => {
    try {
      const res = await axiosClient.get('/pitches/venue-info');
      if (res.data?.success && res.data.data) {
        setVenueForm({
          venue_name: res.data.data.venue_name || 'Uniland Sport Park',
          address: res.data.data.address || '',
          google_maps_url: res.data.data.google_maps_url || ''
        });
        setOperatingHoursForm({
          open_time: res.data.data.open_time || '05:00',
          close_time: res.data.data.close_time || '23:00'
        });
      }
    } catch (err) {
      console.error('Lỗi tải địa chỉ cụm sân:', err);
    }
  };

  const handleSaveOperatingHours = async (e) => {
    e.preventDefault();
    try {
      setOperatingHoursSaving(true);
      const res = await axiosClient.put('/pitches/operating-hours', operatingHoursForm);
      if (res.data?.success) {
        await showAlert({ title: 'Đã lưu giờ hoạt động', message: res.data.message, type: 'success' });
      }
    } catch (err) {
      await showAlert({
        title: 'Không thể lưu giờ hoạt động',
        message: err.response?.data?.message || 'Lỗi khi cập nhật giờ hoạt động.',
        type: 'danger'
      });
    } finally {
      setOperatingHoursSaving(false);
    }
  };

  const handleSaveVenueInfo = async (e) => {
    e.preventDefault();
    try {
      setVenueSaving(true);
      const res = await axiosClient.put('/pitches/venue-info', venueForm);
      if (res.data?.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi lưu địa chỉ',
        message: err.response?.data?.message || 'Không thể lưu địa chỉ sân.',
        type: 'danger'
      });
    } finally {
      setVenueSaving(false);
    }
  };

  // State quản lý đánh giá & góp ý (Review Management)
  const [reviewsList, setReviewsList] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewFilterPitch, setReviewFilterPitch] = useState('all');

  // State Modal quản lý ảnh mô tả (Pitch Gallery)
  const [galleryModal, setGalleryModal] = useState({
    isOpen: false,
    pitch: null,
    images: [],
    loading: false
  });
  const [galleryForm, setGalleryForm] = useState({
    caption: '',
    imageFile: null,
    imagePreview: null,
    imageUrl: '',
    uploadMethod: 'file'
  });
  const [galleryUploading, setGalleryUploading] = useState(false);

  // Danh mục 4 ca trực ban chính
  const shiftDefinitions = [
    { id: 'sang', label: 'Ca Sáng', time: '05:00 - 11:00', fullName: 'Ca Sáng (05:00 - 11:00)' },
    { id: 'chieu', label: 'Ca Chiều', time: '14:00 - 18:00', fullName: 'Ca Chiều (14:00 - 18:00)' },
    { id: 'toi', label: 'Ca Tối - Giờ Vàng', time: '18:00 - 22:00', fullName: 'Ca Tối - Giờ Vàng (18:00 - 22:00)' },
    { id: 'dem', label: 'Ca Đêm Muộn', time: '22:00 - 23:00', fullName: 'Ca Đêm Muộn (22:00 - 23:00)' }
  ];

  const [staffForm, setStaffForm] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'staff',
    selectedShifts: ['Ca Sáng (05:00 - 11:00)']
  });

  // Quản lý tài khoản khách hàng (ST-18: Khóa/Mở, Xóa, Loại hội viên)
  const [customersList, setCustomersList] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerFilterStatus, setCustomerFilterStatus] = useState('all');
  const [customerFilterTier, setCustomerFilterTier] = useState('all');

  // Cấu hình quy tắc Hội viên 4 bậc (ST-31: Chi tiêu lên hạng, Chỉ tiêu giữ hạng, Thời hạn & % giảm giá)
  const [membershipTiers, setMembershipTiers] = useState([
    { tier_key: 'standard', display_name: 'Thành viên Thường', min_matches: 0, min_spend: 0, retain_spend: 0, duration_days: 0, discount_percent: 0, sort_order: 1 },
    { tier_key: 'silver', display_name: 'Hội viên Bạc', min_matches: 5, min_spend: 1500000, retain_spend: 1000000, duration_days: 90, discount_percent: 5, sort_order: 2 },
    { tier_key: 'gold', display_name: 'Hội viên Vàng', min_matches: 15, min_spend: 4000000, retain_spend: 2500000, duration_days: 90, discount_percent: 10, sort_order: 3 },
    { tier_key: 'vip', display_name: 'Hội viên VIP', min_matches: 30, min_spend: 8000000, retain_spend: 5000000, duration_days: 90, discount_percent: 15, sort_order: 4 }
  ]);
  const [tiersSaving, setTiersSaving] = useState(false);
  const [tiersRecalculating, setTiersRecalculating] = useState(false);

  const fetchMembershipTiers = async () => {
    try {
      const res = await axiosClient.get('/auth/membership-tiers');
      if (res.data?.success && Array.isArray(res.data.data) && res.data.data.length === 4) {
        setMembershipTiers(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi tải cấu hình hạng hội viên:', err);
    }
  };

  const handleTierFieldChange = (tierKey, field, value) => {
    setMembershipTiers(prev =>
      prev.map(t => (t.tier_key === tierKey ? { ...t, [field]: value } : t))
    );
  };

  const handleSaveMembershipTiers = async () => {
    try {
      setTiersSaving(true);
      const res = await axiosClient.put('/auth/membership-tiers', { tiers: membershipTiers });
      if (res.data?.success) {
        if (Array.isArray(res.data.data)) setMembershipTiers(res.data.data);
        // Tự động đồng bộ lại hạng toàn bộ khách hàng ngay sau khi lưu cấu hình mới
        let syncNote = '';
        try {
          const syncRes = await axiosClient.post('/auth/membership-tiers/recalculate');
          if (syncRes.data?.message) {
            syncNote = `\n${syncRes.data.message}`;
          }
          await fetchCustomers();
        } catch (syncErr) {
          console.warn('Không thể tự đồng bộ hạng sau khi lưu:', syncErr);
        }
        await showAlert({
          title: 'Đã lưu & đồng bộ hạng',
          message: `${res.data.message}${syncNote}`,
          type: 'success'
        });
      }
    } catch (err) {
      await showAlert({
        title: 'Cấu hình chưa hợp lệ',
        message: err.response?.data?.message || 'Không thể lưu cấu hình hạng hội viên.',
        type: 'danger'
      });
    } finally {
      setTiersSaving(false);
    }
  };

  const handleRecalculateMemberships = async () => {
    const ok = await confirm({
      title: 'Đồng bộ hạng hội viên khách hàng',
      message: 'Hệ thống sẽ lưu cấu hình hạn mức đang nhập (nếu có thay đổi), tính lại tổng chi tiêu thực tế (tiền sân + dịch vụ) của toàn bộ khách hàng và cập nhật đúng bậc hội viên tương ứng. Tiếp tục?',
      type: 'info',
      confirmText: 'Lưu & Đồng bộ ngay'
    });
    if (!ok) return;

    try {
      setTiersRecalculating(true);
      // Lưu trước cấu hình đang nhập trên form để tránh lệch với DB
      const saveRes = await axiosClient.put('/auth/membership-tiers', { tiers: membershipTiers });
      if (saveRes.data?.success && Array.isArray(saveRes.data.data)) {
        setMembershipTiers(saveRes.data.data);
      }

      const res = await axiosClient.post('/auth/membership-tiers/recalculate');
      if (res.data?.success) {
        await showAlert({ title: 'Hoàn tất đồng bộ', message: res.data.message, type: 'success' });
        await fetchCustomers();
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi đồng bộ hạng',
        message: err.response?.data?.message || 'Không thể đồng bộ hạng khách hàng.',
        type: 'danger'
      });
    } finally {
      setTiersRecalculating(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      setCustomersLoading(true);
      const res = await axiosClient.get('/auth/customers');
      if (res.data && res.data.success) {
        setCustomersList(res.data.data || []);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách khách hàng:', err);
    } finally {
      setCustomersLoading(false);
    }
  };

  const handleToggleCustomerStatus = async (customer) => {
    const isCurrentlyActive = Number(customer.is_active) === 1;
    const ok = await confirm({
      title: isCurrentlyActive ? 'Khóa tài khoản khách hàng' : 'Mở khóa tài khoản khách hàng',
      message: isCurrentlyActive
        ? `Bạn có chắc muốn KHÓA tài khoản "${customer.full_name}" (${customer.phone})? Khách sẽ không thể đăng nhập cho đến khi được mở khóa.`
        : `Mở khóa lại tài khoản "${customer.full_name}" (${customer.phone}) để khách đăng nhập bình thường?`,
      type: isCurrentlyActive ? 'warning' : 'success',
      confirmText: isCurrentlyActive ? 'Khóa tài khoản' : 'Mở khóa'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.patch(`/auth/customers/${customer.id}/toggle-status`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchCustomers();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Không thể cập nhật trạng thái khách hàng.',
        type: 'danger'
      });
    }
  };

  const handleUpdateCustomerMembership = async (customerId, newTier) => {
    try {
      const res = await axiosClient.patch(`/auth/customers/${customerId}/membership`, {
        membership_tier: newTier
      });
      if (res.data.success) {
        setCustomersList(prev =>
          prev.map(c => (c.id === customerId ? { ...c, membership_tier: newTier } : c))
        );
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi cập nhật hội viên',
        message: err.response?.data?.message || 'Không thể đổi loại hội viên.',
        type: 'danger'
      });
    }
  };

  const handleDeleteCustomer = async (customer) => {
    const ok = await confirm({
      title: 'Xóa tài khoản khách hàng',
      message: `Bạn có chắc chắn muốn XÓA vĩnh viễn tài khoản "${customer.full_name}" (${customer.phone})?\n(Lịch sử doanh thu các đơn đặt sân cũ vẫn được giữ nguyên an toàn.)`,
      type: 'danger',
      confirmText: 'Xóa vĩnh viễn'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/auth/customers/${customer.id}`);
      if (res.data.success) {
        await showAlert({ title: 'Đã xóa', message: res.data.message, type: 'success' });
        fetchCustomers();
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi xóa tài khoản',
        message: err.response?.data?.message || 'Không thể xóa tài khoản khách hàng.',
        type: 'danger'
      });
    }
  };

  const [serviceForm, setServiceForm] = useState({
    name: '',
    category: 'fnb',
    price: 15000,
    unit: 'chai'
  });

  // State quản lý & lọc dịch vụ đa danh mục (Phase 15)
  const [serviceFilterCategory, setServiceFilterCategory] = useState('all');
  const [editingService, setEditingService] = useState(null);
  const [editServiceForm, setEditServiceForm] = useState({
    name: '',
    category: 'fnb',
    price: 15000,
    unit: 'chai',
    is_active: 1
  });

  const { socket, isConnected, on, off } = useSocket();

  useEffect(() => {
    fetchDashboardData();

    // Lắng nghe cập nhật biến động Real-time cho Admin Dashboard
    const handleRealtimeUpdate = (data) => {
      console.log('📡 [ADMIN REAL-TIME] Cập nhật số liệu:', data);
      fetchDashboardData();
    };

    on('booking_created', handleRealtimeUpdate);
    on('booking_cancelled', handleRealtimeUpdate);
    on('check_in_success', handleRealtimeUpdate);
    on('pitch_status_changed', handleRealtimeUpdate);

    return () => {
      off('booking_created', handleRealtimeUpdate);
      off('booking_cancelled', handleRealtimeUpdate);
      off('check_in_success', handleRealtimeUpdate);
      off('pitch_status_changed', handleRealtimeUpdate);
    };
  }, [isConnected]);

  const fetchDashboardData = async () => {
    try {
      const [resBookings, resPitches, resServices, resStaff, resRules] = await Promise.all([
        axiosClient.get('/bookings'),
        axiosClient.get('/pitches?all=true'),
        axiosClient.get('/services?all=true'),
        axiosClient.get('/auth/staff'),
        axiosClient.get('/pitches/time-rules')
      ]);

      if (resBookings.data.success) {
        const list = resBookings.data.data;
        const total = list.length;
        const pending = list.filter(b => b.status === 'pending').length;
        const revenue = list
          .filter(b => b.status !== 'cancelled')
          .reduce((sum, b) => sum + Number(b.total_price), 0);

        setStats({ totalBookings: total, totalRevenue: revenue, pendingCount: pending });
        setAllBookings(list);
        setRecentBookings(list.slice(0, 8));
      }

      if (resPitches.data.success) setPitches(resPitches.data.data);
      if (resServices.data.success) setServices(resServices.data.data);
      if (resStaff.data.success) setStaffList(resStaff.data.data);
      if (resRules.data.success) setTimeRules(resRules.data.data);

      // Tải danh sách đánh giá
      fetchReviews();
    } catch (err) {
      console.error('Lỗi tải dữ liệu admin:', err);
    }
  };

  // TÍNH TOÁN DOANH THU & CHỈ SỐ THEO BỘ LỌC (HÔM NAY / THEO NGÀY / THEO THÁNG / THEO NĂM / TẤT CẢ)
  const filteredRevenueStats = React.useMemo(() => {
    const todayStr = getLocalDateStr();
    const monthPrefix = `${revSelectedYear}-${String(revSelectedMonth).padStart(2, '0')}`;
    const yearPrefix = `${revSelectedYear}-`;

    let rev = 0;
    let count = 0;
    let validCount = 0;
    let completed = 0;

    for (const b of allBookings) {
      const bDate = (b.booking_date || '').split('T')[0];
      const status = (b.status || '').toLowerCase();
      const price = Number(b.total_price) || 0;

      let match = false;
      if (revenueFilterMode === 'today') {
        match = (bDate === todayStr);
      } else if (revenueFilterMode === 'day') {
        match = (bDate === revCustomDate);
      } else if (revenueFilterMode === 'month') {
        match = bDate.startsWith(monthPrefix);
      } else if (revenueFilterMode === 'year') {
        match = bDate.startsWith(yearPrefix);
      } else if (revenueFilterMode === 'all') {
        match = true;
      }

      if (match) {
        count++;
        if (status === 'completed') {
          completed++;
        }
        if (status !== 'cancelled') {
          validCount++;
          rev += price;
        }
      }
    }

    const avg = validCount > 0 ? Math.round(rev / validCount) : 0;
    return { revenue: rev, count, validCount, completed, avg };
  }, [allBookings, revenueFilterMode, revCustomDate, revSelectedMonth, revSelectedYear]);

  // TÍNH TOÁN TỶ LỆ LẤP ĐẦY SÂN (OCCUPANCY RATE) ĐỘNG THEO CẤU HÌNH CA TRONG CSDL (timeRules)
  const occupancyStats = React.useMemo(() => {
    const todayStr = getLocalDateStr();
    const monthPrefix = `${revSelectedYear}-${String(revSelectedMonth).padStart(2, '0')}`;
    const yearPrefix = `${revSelectedYear}-`;

    const targetBookings = allBookings.filter(b => {
      if ((b.status || '').toLowerCase() === 'cancelled') return false;
      const bDate = (b.booking_date || '').split('T')[0];
      if (revenueFilterMode === 'today') return bDate === todayStr;
      if (revenueFilterMode === 'day') return bDate === revCustomDate;
      if (revenueFilterMode === 'month') return bDate.startsWith(monthPrefix);
      if (revenueFilterMode === 'year') return bDate.startsWith(yearPrefix);
      return true;
    });

    const palette = [
      { color: '#059669', badgeBg: '#ecfdf5', badgeText: '#064e3b' },
      { color: '#0284c7', badgeBg: '#f0f9ff', badgeText: '#0369a1' },
      { color: '#d97706', badgeBg: '#fffbeb', badgeText: '#b45309' },
      { color: '#6366f1', badgeBg: '#f5f3ff', badgeText: '#4338ca' },
      { color: '#0d9488', badgeBg: '#f0fdfa', badgeText: '#115e59' }
    ];

    const maxMultiplier = timeRules.length > 0
      ? Math.max(...timeRules.map(r => Number(r.price_multiplier || 0)))
      : 0;

    const shifts = timeRules.length > 0
      ? timeRules.map((r, idx) => {
          const start = String(r.start_time || '05:00').slice(0, 5);
          const end = String(r.end_time || '11:00').slice(0, 5);
          const [sH, sM] = start.split(':').map(Number);
          const [eH, eM] = end.split(':').map(Number);
          const totalHoursPerPitch = Math.max(0.5, ((eH * 60 + eM) - (sH * 60 + sM)) / 60);
          const isGold = Number(r.price_multiplier || 0) === maxMultiplier && maxMultiplier > 1;
          const theme = isGold ? palette[2] : palette[idx % palette.length];
          return {
            id: `rule-${r.id}`,
            name: `${r.shift_name} (${start} - ${end})`,
            start,
            end,
            totalHoursPerPitch,
            isGold,
            ...theme
          };
        })
      : [
          { id: 'morning', name: 'Ca Sáng (05:00 - 11:00)', start: '05:00', end: '11:00', totalHoursPerPitch: 6, isGold: false, ...palette[0] },
          { id: 'afternoon', name: 'Ca Chiều (14:00 - 18:00)', start: '14:00', end: '18:00', totalHoursPerPitch: 4, isGold: false, ...palette[1] },
          { id: 'evening', name: 'Ca Tối — Giờ Vàng (18:00 - 22:00)', start: '18:00', end: '22:00', totalHoursPerPitch: 4, isGold: true, ...palette[2] },
          { id: 'night', name: 'Ca Đêm Muộn (22:00 - 23:00)', start: '22:00', end: '23:00', totalHoursPerPitch: 1, isGold: false, ...palette[3] }
        ];

    const pitchCount = pitches.length || 1;
    let daysCount = 1;
    if (revenueFilterMode === 'month') {
      daysCount = new Date(revSelectedYear, revSelectedMonth, 0).getDate();
    } else if (revenueFilterMode === 'year') {
      const isLeap = (revSelectedYear % 4 === 0 && revSelectedYear % 100 !== 0) || (revSelectedYear % 400 === 0);
      daysCount = isLeap ? 366 : 365;
    } else if (revenueFilterMode === 'all') {
      daysCount = Math.max(1, new Set(targetBookings.map(b => (b.booking_date || '').split('T')[0])).size);
    }

    return shifts.map(sh => {
      let bookedMinutes = 0;
      let revenue = 0;
      let count = 0;

      for (const b of targetBookings) {
        const bStart = (b.start_time || '').slice(0, 5);
        const bEnd = (b.end_time || '').slice(0, 5);

        if (bStart < sh.end && bEnd > sh.start) {
          const [sH, sM] = bStart.split(':').map(Number);
          const [eH, eM] = bEnd.split(':').map(Number);
          const [shSH, shSM] = sh.start.split(':').map(Number);
          const [shEH, shEM] = sh.end.split(':').map(Number);

          const bookingTotalMin = Math.max(1, (eH * 60 + eM) - (sH * 60 + sM));
          const startMin = Math.max(sH * 60 + sM, shSH * 60 + shSM);
          const endMin = Math.min(eH * 60 + eM, shEH * 60 + shEM);
          if (endMin > startMin) {
            const overlapMin = endMin - startMin;
            count++;
            bookedMinutes += overlapMin;
            revenue += Math.round((Number(b.total_price) || 0) * (overlapMin / bookingTotalMin));
          }
        }
      }

      const totalCapacityMinutes = sh.totalHoursPerPitch * 60 * pitchCount * daysCount;
      const rate = totalCapacityMinutes > 0 ? Math.min(100, Math.round((bookedMinutes / totalCapacityMinutes) * 100)) : 0;

      return {
        ...sh,
        rate,
        revenue,
        count,
        bookedHours: (bookedMinutes / 60).toFixed(1)
      };
    });
  }, [allBookings, pitches, timeRules, revenueFilterMode, revCustomDate, revSelectedMonth, revSelectedYear]);

  const getRevFilterLabel = () => {
    switch (revenueFilterMode) {
      case 'today':
        return `Hôm nay (${new Date().toLocaleDateString('vi-VN')})`;
      case 'day':
        return `Ngày ${new Date(revCustomDate + 'T00:00:00').toLocaleDateString('vi-VN')}`;
      case 'month':
        return `Tháng ${String(revSelectedMonth).padStart(2, '0')}/${revSelectedYear}`;
      case 'year':
        return `Năm ${revSelectedYear}`;
      case 'all':
      default:
        return 'Toàn bộ thời gian';
    }
  };

  // Tải danh sách toàn bộ đánh giá của các sân
  const fetchReviews = async () => {
    try {
      setReviewsLoading(true);
      const res = await axiosClient.get('/pitches/reviews');
      if (res.data.success) {
        setReviewsList(res.data.data || []);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách đánh giá:', err);
    } finally {
      setReviewsLoading(false);
    }
  };

  // Xóa đánh giá của khách hàng (Admin)
  const handleDeleteReview = async (reviewId, customerName) => {
    const ok = await confirm({
      title: 'Xóa đánh giá & góp ý',
      message: `Bạn có chắc muốn xóa nhận xét của khách "${customerName}" không? Hành động này không thể hoàn tác.`,
      type: 'danger',
      confirmText: 'Xóa vĩnh viễn'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/pitches/reviews/${reviewId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: 'Đã xóa đánh giá thành công!', type: 'success' });
        fetchReviews();
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi xóa đánh giá.',
        type: 'danger'
      });
    }
  };

  // Mở modal quản lý ảnh mô tả của sân (Pitch Gallery)
  const handleOpenGalleryModal = async (pitch) => {
    setGalleryModal({
      isOpen: true,
      pitch,
      images: [],
      loading: true
    });
    setGalleryForm({
      caption: '',
      imageFile: null,
      imagePreview: null,
      imageUrl: '',
      uploadMethod: 'file'
    });

    try {
      const res = await axiosClient.get(`/pitches/${pitch.id}`);
      if (res.data.success) {
        setGalleryModal(prev => ({
          ...prev,
          images: res.data.data.images || [],
          loading: false
        }));
      }
    } catch (err) {
      console.error('Lỗi tải ảnh gallery:', err);
      setGalleryModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleCloseGalleryModal = () => {
    setGalleryModal({
      isOpen: false,
      pitch: null,
      images: [],
      loading: false
    });
    setGalleryForm({
      caption: '',
      imageFile: null,
      imagePreview: null,
      imageUrl: '',
      uploadMethod: 'file'
    });
  };

  const handleGalleryFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setGalleryForm(prev => ({
        ...prev,
        imageFile: file,
        imagePreview: URL.createObjectURL(file)
      }));
    }
  };

  const handleAddPitchImage = async (e) => {
    e.preventDefault();
    if (!galleryModal.pitch) return;

    if (galleryForm.uploadMethod === 'file' && !galleryForm.imageFile) {
      await showAlert({ title: 'Thiếu ảnh', message: 'Vui lòng chọn một file ảnh từ máy tính.', type: 'warning' });
      return;
    }
    if (galleryForm.uploadMethod === 'url' && !galleryForm.imageUrl.trim()) {
      await showAlert({ title: 'Thiếu ảnh', message: 'Vui lòng dán liên kết (URL) hình ảnh.', type: 'warning' });
      return;
    }

    try {
      setGalleryUploading(true);
      const formData = new FormData();
      formData.append('caption', galleryForm.caption.trim());

      if (galleryForm.uploadMethod === 'file') {
        formData.append('image', galleryForm.imageFile);
      } else {
        formData.append('image_url', galleryForm.imageUrl.trim());
      }

      const res = await axiosClient.post(`/pitches/${galleryModal.pitch.id}/images`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: 'Đã thêm ảnh mô tả thành công!', type: 'success' });
        setGalleryForm({
          caption: '',
          imageFile: null,
          imagePreview: null,
          imageUrl: '',
          uploadMethod: 'file'
        });
        // Tải lại danh sách ảnh sân
        const refresh = await axiosClient.get(`/pitches/${galleryModal.pitch.id}`);
        if (refresh.data.success) {
          setGalleryModal(prev => ({ ...prev, images: refresh.data.data.images || [] }));
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi tải ảnh lên.',
        type: 'danger'
      });
    } finally {
      setGalleryUploading(false);
    }
  };

  const handleDeletePitchImage = async (imageId) => {
    const ok = await confirm({
      title: 'Xóa ảnh mô tả',
      message: 'Bạn có chắc chắn muốn xóa ảnh góc sân này không?',
      type: 'danger',
      confirmText: 'Xóa ảnh'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/pitches/${galleryModal.pitch.id}/images/${imageId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: 'Đã xóa ảnh thành công!', type: 'success' });
        setGalleryModal(prev => ({
          ...prev,
          images: prev.images.filter(img => img.id !== imageId)
        }));
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi xóa ảnh.',
        type: 'danger'
      });
    }
  };

  // CÁC THAO TÁC ĐƠN NHANH CHO ADMIN
  const handleQuickStatus = async (bookingId, status) => {
    let title = 'Xác nhận đổi trạng thái';
    let message = `Bạn có chắc muốn đổi trạng thái đơn #${bookingId} thành ${status}?`;
    let type = 'primary';
    let confirmText = 'Xác nhận';

    if (status === 'cancelled') {
      title = 'Hủy đơn đặt sân';
      message = `Bạn có chắc chắn muốn HỦY đơn đặt sân #${bookingId}? Hành động này sẽ giải phóng khung giờ trên sân.`;
      type = 'danger';
      confirmText = 'Hủy đơn ngay';
    } else if (status === 'confirmed') {
      title = 'Duyệt đơn đặt sân';
      message = `Xác nhận DUYỆT đơn đặt sân #${bookingId} cho khách hàng?`;
      type = 'success';
      confirmText = 'Duyệt đơn';
    } else if (status === 'completed') {
      title = 'Hoàn tất ca đá';
      message = `Xác nhận ca đá #${bookingId} đã HOÀN THÀNH tốt đẹp?`;
      type = 'success';
      confirmText = 'Hoàn tất ca';
    }

    const ok = await confirm({ title, message, type, confirmText });
    if (!ok) return;

    try {
      const res = await axiosClient.patch(`/bookings/${bookingId}/status`, { status });
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
        if (detailModal.isOpen && detailModal.bookingId === bookingId) {
          setDetailModal(prev => ({
            ...prev,
            bookingData: { ...prev.bookingData, status }
          }));
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi cập nhật trạng thái đơn.',
        type: 'danger'
      });
    }
  };

  const handleQuickCheckin = async (bookingId) => {
    const ok = await confirm({
      title: 'Check-in đón khách',
      message: `Xác nhận đón khách CHECK-IN vào sân cho đơn #${bookingId}?`,
      type: 'info',
      confirmText: 'Check-in ngay',
    });
    if (!ok) return;

    try {
      const res = await axiosClient.patch(`/bookings/${bookingId}/checkin`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
        if (detailModal.isOpen && detailModal.bookingId === bookingId) {
          setDetailModal(prev => ({
            ...prev,
            bookingData: { ...prev.bookingData, status: 'checked_in' }
          }));
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi check-in.',
        type: 'danger'
      });
    }
  };

  const handleQuickPayment = async (bookingId, payment_status) => {
    try {
      const res = await axiosClient.patch(`/bookings/${bookingId}/payment`, { payment_status });
      if (res.data.success) {
        await showAlert({
          title: 'Cập nhật thanh toán',
          message: `Đã cập nhật thanh toán đơn #${bookingId}: ${payment_status === 'paid' ? 'Đã thanh toán 100%' : payment_status === 'deposited' ? 'Đã cọc' : 'Chưa thanh toán'}`,
          type: 'success'
        });
        fetchDashboardData();
        if (detailModal.isOpen && detailModal.bookingId === bookingId) {
          setDetailModal(prev => ({
            ...prev,
            bookingData: { ...prev.bookingData, payment_status }
          }));
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi thanh toán',
        message: err.response?.data?.message || 'Lỗi cập nhật thanh toán.',
        type: 'danger'
      });
    }
  };

  const handleOpenDetailModal = async (bookingId) => {
    try {
      const resDetail = await axiosClient.get(`/bookings/${bookingId}`);
      if (resDetail.data.success) {
        const b = resDetail.data.data;
        setDetailModal({
          isOpen: true,
          bookingId,
          bookingData: b,
          servicesOrder: b.services || [],
          totalServiceAmount: b.total_service_amount || 0
        });
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi tải đơn',
        message: err.response?.data?.message || 'Lỗi khi tải chi tiết đơn.',
        type: 'danger'
      });
    }
  };

  // Xử lý chọn file ảnh từ máy (tự nén Canvas <= 1200px JPEG 0.82 chống lỗi MySQL ECONNRESET — ST-33)
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);

    if (!file.type.startsWith('image/') || file.size <= 350 * 1024) {
      setImageFile(file);
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 1200;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const compressedName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
              const compressedFile = new File([blob], compressedName, { type: 'image/jpeg' });
              setImageFile(compressedFile);
            } else {
              setImageFile(file);
            }
          },
          'image/jpeg',
          0.82
        );
      } catch (_) {
        setImageFile(file);
      }
    };
    img.onerror = () => setImageFile(file);
    img.src = previewUrl;
  };

  // Bắt đầu sửa sân bóng
  const handleEditPitch = (pitch) => {
    const linkedIds = Array.isArray(pitch.linked_pitch_ids) ? pitch.linked_pitch_ids.map(Number) : [];
    setEditingPitch(pitch);
    setPitchForm({
      name: pitch.name,
      type: pitch.type,
      price_default: pitch.price_default,
      spec_size: pitch.spec_size || '',
      spec_grass: pitch.spec_grass || '',
      spec_lighting: pitch.spec_lighting || '',
      spec_netting: pitch.spec_netting || '',
      is_composite: linkedIds.length > 0,
      linked_pitch_ids: linkedIds
    });
    setImageFile(null);
    setImagePreview(pitch.avatar_url || null);

    // Scroll nhẹ đến form
    window.scrollTo({
      top: document.body.scrollHeight,
      behavior: 'smooth'
    });
  };

  // Hủy sửa sân bóng, quay lại form thêm
  const handleCancelEditPitch = () => {
    setEditingPitch(null);
    setPitchForm({
      name: '',
      type: 'Sân 5',
      price_default: 250000,
      spec_size: '',
      spec_grass: '',
      spec_lighting: '',
      spec_netting: '',
      is_composite: false,
      linked_pitch_ids: []
    });
    setImageFile(null);
    setImagePreview(null);
  };

  const handleToggleLinkedPitch = (childId) => {
    const numId = Number(childId);
    setPitchForm(prev => {
      const exists = prev.linked_pitch_ids.includes(numId);
      const next = exists
        ? prev.linked_pitch_ids.filter(id => id !== numId)
        : [...prev.linked_pitch_ids, numId];
      return { ...prev, linked_pitch_ids: next };
    });
  };

  // Thêm hoặc cập nhật sân bóng dạng FormData (multipart/form-data)
  const handleSubmitPitch = async (e) => {
    e.preventDefault();
    if (pitchForm.is_composite && pitchForm.linked_pitch_ids.length < 2) {
      await showAlert({
        title: 'Chưa đủ sân thành phần',
        message: 'Mô hình Sân Gộp yêu cầu tích chọn tối thiểu 2 sân đơn thành phần.',
        type: 'warning'
      });
      return;
    }
    try {
      const formData = new FormData();
      formData.append('name', pitchForm.name);
      formData.append('type', pitchForm.type);
      formData.append('price_default', pitchForm.price_default);
      formData.append('spec_size', pitchForm.spec_size || '');
      formData.append('spec_grass', pitchForm.spec_grass || '');
      formData.append('spec_lighting', pitchForm.spec_lighting || '');
      formData.append('spec_netting', pitchForm.spec_netting || '');
      formData.append('linked_pitch_ids', JSON.stringify(pitchForm.is_composite ? pitchForm.linked_pitch_ids : []));
      if (imageFile) {
        formData.append('avatar', imageFile);
      }

      if (editingPitch) {
        // CẬP NHẬT SÂN ĐÃ CÓ
        const res = await axiosClient.put(`/pitches/${editingPitch.id}`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });

        if (res.data.success) {
          await showAlert({
            title: 'Thành công',
            message: res.data.message || 'Cập nhật thông tin sân bóng thành công!',
            type: 'success'
          });
          handleCancelEditPitch();
          fetchDashboardData();
        }
      } else {
        // TẠO SÂN MỚI
        const res = await axiosClient.post('/pitches', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });

        if (res.data.success) {
          await showAlert({
            title: 'Thành công',
            message: 'Thêm sân bóng mới thành công!',
            type: 'success'
          });
          handleCancelEditPitch();
          fetchDashboardData();
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi lưu thông tin sân.',
        type: 'danger'
      });
    }
  };

  // Xóa sân bóng
  const handleDeletePitch = async (pitchId, pitchName) => {
    const ok = await confirm({
      title: 'Xóa sân bóng',
      message: `Bạn có chắc chắn muốn xóa sân "${pitchName}" không? Hành động này không thể hoàn tác.`,
      type: 'danger',
      confirmText: 'Xóa sân',
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/pitches/${pitchId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi xóa sân.',
        type: 'danger',
      });
    }
  };

  // Bật/tắt bảo trì
  const handleTogglePitchStatus = async (pitchId, currentStatus) => {
    const nextStatus = currentStatus === 'active' ? 'maintenance' : 'active';
    const isMaintenance = nextStatus === 'maintenance';

    const ok = await confirm({
      title: isMaintenance ? 'Chuyển sang bảo trì' : 'Mở lại hoạt động sân',
      message: isMaintenance
        ? 'Chuyển sân này sang BẢO TRÌ? (Khung giờ sẽ bị khóa không cho khách đặt)'
        : 'Đưa sân này trở lại trạng thái HOẠT ĐỘNG bình thường?',
      type: isMaintenance ? 'warning' : 'success',
      confirmText: isMaintenance ? 'Bật bảo trì' : 'Kích hoạt lại',
    });

    if (!ok) return;

    try {
      const res = await axiosClient.patch(`/pitches/${pitchId}/status`, { status: nextStatus });
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi cập nhật trạng thái sân.',
        type: 'danger',
      });
    }
  };

  // Chỉnh sửa hệ số khung giờ
  const handleEditRule = (rule) => {
    setEditingRule(rule);
    setRuleForm({
      shift_name: rule.shift_name || '',
      start_time: String(rule.start_time || '05:00').slice(0, 5),
      end_time: String(rule.end_time || '11:00').slice(0, 5),
      price_multiplier: rule.price_multiplier,
      weekend_multiplier: rule.weekend_multiplier !== undefined && rule.weekend_multiplier !== null
        ? rule.weekend_multiplier
        : rule.price_multiplier,
      note: rule.note || ''
    });
  };

  // Lưu hệ số khung giờ (Tên ca, Khung giờ, Ngày thường & Cuối tuần T7/CN)
  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!editingRule) return;

    if (ruleForm.start_time >= ruleForm.end_time) {
      await showAlert({
        title: 'Khung giờ không hợp lệ',
        message: 'Giờ bắt đầu phải nhỏ hơn giờ kết thúc.',
        type: 'warning'
      });
      return;
    }

    try {
      const res = await axiosClient.put(`/pitches/time-rules/${editingRule.id}`, {
        shift_name: ruleForm.shift_name,
        start_time: ruleForm.start_time,
        end_time: ruleForm.end_time,
        price_multiplier: Number(ruleForm.price_multiplier),
        weekend_multiplier: Number(ruleForm.weekend_multiplier),
        note: ruleForm.note
      });

      if (res.data.success) {
        await showAlert({
          title: 'Thành công',
          message: res.data.message || 'Cập nhật hệ số khung giờ thành công!',
          type: 'success'
        });
        setEditingRule(null);
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi cập nhật hệ số khung giờ.',
        type: 'danger'
      });
    }
  };

  // Tạo nhân viên mới
  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      const shiftStr = staffForm.role === 'admin'
        ? (staffForm.selectedShifts.length > 0 ? staffForm.selectedShifts.join(', ') : 'Toàn quyền quản trị')
        : (staffForm.selectedShifts.length > 0 ? staffForm.selectedShifts.join(', ') : 'Vắng mặt / Nghỉ');

      const res = await axiosClient.post('/auth/create-staff', {
        username: staffForm.username,
        password: staffForm.password,
        full_name: staffForm.full_name,
        role: staffForm.role,
        shift_assigned: shiftStr
      });

      if (res.data.success) {
        await showAlert({
          title: 'Thành công',
          message: staffForm.role === 'admin'
            ? 'Cấp tài khoản Quản trị viên (Admin) thành công!'
            : 'Tạo tài khoản nhân viên thành công!',
          type: 'success'
        });
        setStaffForm({
          username: '',
          password: '',
          full_name: '',
          role: 'staff',
          selectedShifts: ['Ca Sáng (05:00 - 11:00)']
        });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi tạo nhân viên.',
        type: 'danger'
      });
    }
  };

  // Xóa nhân viên
  const handleDeleteStaff = async (staffId, staffName) => {
    const ok = await confirm({
      title: 'Xóa tài khoản nhân viên',
      message: `Bạn có chắc chắn muốn xóa nhân viên "${staffName}" không? Nhân viên này sẽ không thể đăng nhập vào hệ thống nữa.`,
      type: 'danger',
      confirmText: 'Xóa nhân viên',
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/auth/staff/${staffId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi xóa nhân viên.',
        type: 'danger',
      });
    }
  };

  // Bật/tắt ca trực ban cho nhân viên (Hỗ trợ trực nhiều ca)
  const handleToggleStaffShift = async (staffId, currentShiftStr, targetShiftName) => {
    try {
      let currentShifts = [];
      if (currentShiftStr && currentShiftStr !== 'Vắng mặt / Nghỉ') {
        currentShifts = currentShiftStr.split(',').map(s => s.trim()).filter(Boolean);
      }

      let updatedShifts;
      if (currentShifts.includes(targetShiftName)) {
        // Nếu đã có thì bỏ chọn
        updatedShifts = currentShifts.filter(s => s !== targetShiftName);
      } else {
        // Chưa có thì thêm ca vào
        updatedShifts = [...currentShifts, targetShiftName];
      }

      const finalShiftStr = updatedShifts.length > 0 ? updatedShifts.join(', ') : 'Vắng mặt / Nghỉ';

      const res = await axiosClient.patch(`/auth/staff/${staffId}/shift`, {
        shift_assigned: finalShiftStr
      });

      if (res.data.success) {
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi cập nhật ca trực.',
        type: 'danger',
      });
    }
  };

  // Thêm dịch vụ mới (Lựa chọn [A] - Tự do đặt tên, giá, đơn vị tính)
  const handleCreateService = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/services', serviceForm);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message || 'Thêm dịch vụ thành công!', type: 'success' });
        setServiceForm({ name: '', category: 'fnb', price: 15000, unit: 'chai' });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi thêm tiện ích.',
        type: 'danger',
      });
    }
  };

  // Mở popup chỉnh sửa dịch vụ (Lựa chọn [C])
  const handleOpenEditService = (s) => {
    setEditingService(s);
    setEditServiceForm({
      name: s.name,
      category: s.category || 'fnb',
      price: s.price,
      unit: s.unit,
      is_active: s.is_active
    });
  };

  // Lưu chỉnh sửa dịch vụ
  const handleUpdateServiceSubmit = async (e) => {
    e.preventDefault();
    if (!editingService) return;

    try {
      const res = await axiosClient.put(`/services/${editingService.id}`, editServiceForm);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message || 'Cập nhật dịch vụ thành công!', type: 'success' });
        // Cập nhật ngay trong state hiện tại
        setServices(prev => prev.map(s => {
          if (s.id === editingService.id) {
            return {
              ...s,
              name: editServiceForm.name,
              category: editServiceForm.category,
              price: editServiceForm.price,
              unit: editServiceForm.unit,
              is_active: Number(editServiceForm.is_active)
            };
          }
          return s;
        }));
        setEditingService(null);
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi cập nhật dịch vụ.',
        type: 'danger'
      });
    }
  };

  // Bật/Tắt trạng thái hoạt động (Đang bán / Tạm ngưng) (Lựa chọn [C])
  const handleToggleServiceStatus = async (serviceId) => {
    // Cập nhật giao diện ngay lập tức (Optimistic Update)
    setServices(prev => prev.map(s => {
      if (s.id === serviceId) {
        const nextActive = Number(s.is_active) === 1 ? 0 : 1;
        return { ...s, is_active: nextActive };
      }
      return s;
    }));

    try {
      const res = await axiosClient.patch(`/services/${serviceId}/toggle-status`);
      if (res.data.success && res.data.data) {
        // Đồng bộ lại với giá trị server trả về
        setServices(prev => prev.map(s => {
          if (s.id === serviceId) {
            return { ...s, is_active: Number(res.data.data.is_active) };
          }
          return s;
        }));
      }
    } catch (err) {
      // Hoàn tác lại nếu có lỗi xảy ra
      fetchDashboardData();
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Không thể đổi trạng thái dịch vụ.',
        type: 'danger'
      });
    }
  };

  // Xóa dịch vụ
  const handleDeleteService = async (serviceId, serviceName) => {
    const ok = await confirm({
      title: 'Xóa món dịch vụ',
      message: `Bạn có chắc muốn xóa món "${serviceName}" khỏi quầy không?`,
      type: 'danger',
      confirmText: 'Xóa món',
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/services/${serviceId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: res.data.message, type: 'success' });
        fetchDashboardData();
      }
    } catch (err) {
      await showAlert({
        title: 'Có lỗi xảy ra',
        message: err.response?.data?.message || 'Lỗi khi xóa tiện ích.',
        type: 'danger',
      });
    }
  };

  // ==========================================
  // QUẢN LÝ GHÉP TRẬN (MATCHMAKING) DÀNH CHO ADMIN
  // ==========================================
  const [matchPosts, setMatchPosts] = useState([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchFilterType, setMatchFilterType] = useState('all');
  const [matchFilterStatus, setMatchFilterStatus] = useState('all');
  const [matchSearchTerm, setMatchSearchTerm] = useState('');

  const fetchMatchPosts = async () => {
    try {
      setMatchLoading(true);
      const res = await axiosClient.get('/matchmaking', { params: { status: 'all' } });
      if (res.data && res.data.data) {
        setMatchPosts(res.data.data);
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách ghép trận:', err);
    } finally {
      setMatchLoading(false);
    }
  };

  const handleAdminCloseMatchPost = async (postId) => {
    const ok = await confirm({
      title: 'Đóng kèo ghép trận',
      message: `Xác nhận đóng bài đăng ghép trận #${postId}? Bài đăng sẽ chuyển sang trạng thái "Đã tìm thấy đối" để tránh làm phiền.`,
      type: 'warning',
      confirmText: 'Đóng kèo'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.patch(`/matchmaking/${postId}/close`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: 'Đã đóng bài đăng ghép trận thành công!', type: 'success' });
        fetchMatchPosts();
      }
    } catch (err) {
      await showAlert({ title: 'Lỗi', message: err.response?.data?.message || err.message, type: 'danger' });
    }
  };

  const handleAdminDeleteMatchPost = async (postId) => {
    const ok = await confirm({
      title: 'Xóa bài đăng ghép trận',
      message: `Bạn có chắc chắn muốn XÓA VĨNH VIỄN bài đăng #${postId}? Hành động này không thể hoàn tác.`,
      type: 'danger',
      confirmText: 'Xóa vĩnh viễn'
    });
    if (!ok) return;

    try {
      const res = await axiosClient.delete(`/matchmaking/${postId}`);
      if (res.data.success) {
        await showAlert({ title: 'Thành công', message: 'Đã xóa bài đăng ghép trận thành công!', type: 'success' });
        fetchMatchPosts();
      }
    } catch (err) {
      await showAlert({ title: 'Lỗi', message: err.response?.data?.message || err.message, type: 'danger' });
    }
  };

  // ==========================================
  // CẤU HÌNH THANH TOÁN & MÃ QR (PAYMENT SETTINGS)
  // ==========================================
  const [paymentForm, setPaymentForm] = useState({
    account_name: 'UNILAND SPORT PARK',
    account_number: '0987654321',
    bank_code: 'MB',
    qr_image_url: '',
    instructions: 'Mở ứng dụng Ngân hàng hoặc Ví điện tử quét mã QR của chủ sân và ghi số điện thoại đặt sân vào nội dung chuyển khoản.',
    content_template: '{phone}'
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [loadingPayment, setLoadingPayment] = useState(false);

  const fetchPaymentSettings = async () => {
    try {
      setLoadingPayment(true);
      const res = await axiosClient.get('/payment-settings');
      if (res.data && res.data.data) {
        setPaymentForm({
          account_name: res.data.data.account_name || '',
          account_number: res.data.data.account_number || '',
          bank_code: res.data.data.bank_code || 'MB',
          qr_image_url: res.data.data.qr_image_url || '',
          instructions: res.data.data.instructions || '',
          content_template: res.data.data.content_template || '{phone}'
        });
      }
    } catch (err) {
      console.warn('Lỗi tải cấu hình thanh toán:', err);
    } finally {
      setLoadingPayment(false);
    }
  };

  const handleSavePaymentSettings = async (e) => {
    e.preventDefault();
    if (!paymentForm.account_name || !paymentForm.account_name.trim()) {
      showAlert({ title: 'Thiếu thông tin', message: 'Vui lòng nhập Tên chủ tài khoản!', type: 'warning' });
      return;
    }
    if (!paymentForm.account_number || !paymentForm.account_number.trim()) {
      showAlert({ title: 'Thiếu thông tin', message: 'Vui lòng nhập Số tài khoản nhận tiền!', type: 'warning' });
      return;
    }
    try {
      setSavingPayment(true);
      const res = await axiosClient.put('/payment-settings', paymentForm);
      if (res.data && res.data.success) {
        showAlert({ title: 'Thành công', message: '🎉 Đã lưu cấu hình thanh toán và mã QR thành công!', type: 'success' });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      showAlert({ title: 'Lỗi', message: msg, type: 'danger' });
    } finally {
      setSavingPayment(false);
    }
  };

  const handleQrFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Tự động nén và chuẩn hóa kích thước ảnh mã QR về tối đa 800px (đảm bảo siêu nét & siêu nhẹ < 100KB)
        const maxDimension = 800;
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Xuất chuẩn JPEG chất lượng cao 88% (dung lượng nhẹ, nét căng)
        const optimizedBase64 = canvas.toDataURL('image/jpeg', 0.88);
        setPaymentForm(prev => ({ ...prev, qr_image_url: optimizedBase64 }));
        showAlert({ title: 'Đã tải ảnh lên', message: '🎉 Đã nạp và tối ưu ảnh mã QR thành công!', type: 'success' });
      };
      img.onerror = () => {
        setPaymentForm(prev => ({ ...prev, qr_image_url: event.target.result }));
        showAlert({ title: 'Đã tải ảnh lên', message: 'Đã nạp file ảnh mã QR thành công!', type: 'success' });
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="app-container">
      <Navbar />

      <main className="main-content">
        {/* TABS */}
        <div className="tab-row">
          <button className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
            📊 Tổng Quan
          </button>
          <button className={`tab-btn ${activeTab === 'revenue' ? 'active' : ''}`} onClick={() => setActiveTab('revenue')}>
            💰 Doanh Thu
          </button>
          <button className={`tab-btn ${activeTab === 'events' ? 'active' : ''}`} onClick={() => setActiveTab('events')}>
            📢 Sự Kiện
          </button>
          <button className={`tab-btn ${activeTab === 'pitches' ? 'active' : ''}`} onClick={() => { setActiveTab('pitches'); fetchVenueInfo(); }}>
            ⚽ Quản Lý Sân ({pitches.length})
          </button>
          <button className={`tab-btn ${activeTab === 'timerules' ? 'active' : ''}`} onClick={() => { setActiveTab('timerules'); fetchVenueInfo(); }}>
            ⏰ Hệ Số Khung Giờ ({timeRules.length})
          </button>
          <button className={`tab-btn ${activeTab === 'staff' ? 'active' : ''}`} onClick={() => setActiveTab('staff')}>
            👤 Quản Lý Nhân Viên ({staffList.length})
          </button>
          <button className={`tab-btn ${activeTab === 'customers' ? 'active' : ''}`} onClick={() => { setActiveTab('customers'); fetchCustomers(); fetchMembershipTiers(); }}>
            👥 Khách Hàng ({customersList.length})
          </button>
          <button className={`tab-btn ${activeTab === 'services' ? 'active' : ''}`} onClick={() => setActiveTab('services')}>
            🥤 Quầy Nước & Tiện Ích ({services.length})
          </button>
          <button className={`tab-btn ${activeTab === 'reviews' ? 'active' : ''}`} onClick={() => { setActiveTab('reviews'); fetchReviews(); }}>
            ⭐ Đánh Giá & Góp Ý ({reviewsList.length})
          </button>
          <button className={`tab-btn ${activeTab === 'matchmaking' ? 'active' : ''}`} onClick={() => { setActiveTab('matchmaking'); fetchMatchPosts(); }}>
            🤝 Quản Lý Ghép Trận ({matchPosts.length})
          </button>
          <button className={`tab-btn ${activeTab === 'payment' ? 'active' : ''}`} onClick={() => { setActiveTab('payment'); fetchPaymentSettings(); }}>
            💳 Cấu Hình Thanh Toán & QR
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div>
            {/* KHU VỰC THẺ TÓM TẮT DOANH SỐ CÓ BỘ LỌC THỜI GIAN (QUICK REVENUE CARDS) */}
            <div className="panel-card" style={{ marginBottom: '24px', padding: '20px 24px', background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '16px'
              }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '18px' }}>📊 Tóm Tắt Doanh Số & Hiệu Suất</span>
                    <span style={{
                      fontSize: '11px',
                      background: '#ecfdf5',
                      color: '#059669',
                      padding: '3px 10px',
                      borderRadius: '2px',
                      fontWeight: '700',
                      fontFamily: 'var(--font-mono, monospace)',
                      border: '1px solid #a7f3d0'
                    }}>
                      {getRevFilterLabel()}
                    </span>
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    Bộ lọc tính toán doanh thu động theo từng ngày, tháng, năm hoặc toàn thời gian
                  </p>
                </div>

                {/* CÁC NÚT CHỌN CHẾ ĐỘ LỌC */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {[
                    { id: 'today', label: '📅 Hôm nay' },
                    { id: 'day', label: '🗓️ Theo Ngày' },
                    { id: 'month', label: '📆 Theo Tháng' },
                    { id: 'year', label: '📈 Theo Năm' },
                    { id: 'all', label: '🌐 Tất Cả' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRevenueFilterMode(tab.id)}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        borderRadius: '4px',
                        border: revenueFilterMode === tab.id ? '1px solid #047857' : '1px solid #cbd5e1',
                        background: revenueFilterMode === tab.id ? '#059669' : '#ffffff',
                        color: revenueFilterMode === tab.id ? '#ffffff' : '#334155',
                        fontWeight: revenueFilterMode === tab.id ? '700' : '500',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* BỘ CHỌN CHI TIẾT KHI CHỌN THEO NGÀY / THÁNG / NĂM */}
              {(revenueFilterMode === 'day' || revenueFilterMode === 'month' || revenueFilterMode === 'year') && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: '#f8fafc',
                  padding: '10px 14px',
                  borderRadius: '4px',
                  border: '1px dashed #cbd5e1',
                  marginBottom: '16px',
                  flexWrap: 'wrap'
                }}>
                  {revenueFilterMode === 'day' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155' }}>Chọn ngày cần xem:</span>
                      <input
                        type="date"
                        value={revCustomDate}
                        onChange={(e) => setRevCustomDate(e.target.value)}
                        style={{
                          padding: '6px 10px',
                          fontSize: '13px',
                          borderRadius: '6px',
                          border: '1.5px solid #059669',
                          outline: 'none',
                          color: '#064e3b',
                          fontWeight: 'bold',
                          background: '#ffffff'
                        }}
                      />
                    </div>
                  )}

                  {revenueFilterMode === 'month' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155' }}>Chọn tháng & năm:</span>
                      <select
                        value={revSelectedMonth}
                        onChange={(e) => setRevSelectedMonth(Number(e.target.value))}
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          borderRadius: '6px',
                          border: '1.5px solid #059669',
                          background: '#ffffff',
                          fontWeight: 'bold',
                          color: '#064e3b'
                        }}
                      >
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                          <option key={m} value={m}>Tháng {m}</option>
                        ))}
                      </select>

                      <select
                        value={revSelectedYear}
                        onChange={(e) => setRevSelectedYear(Number(e.target.value))}
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          borderRadius: '6px',
                          border: '1.5px solid #059669',
                          background: '#ffffff',
                          fontWeight: 'bold',
                          color: '#064e3b'
                        }}
                      >
                        {[2023, 2024, 2025, 2026, 2027, 2028].map(y => (
                          <option key={y} value={y}>Năm {y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {revenueFilterMode === 'year' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155' }}>Chọn năm:</span>
                      <select
                        value={revSelectedYear}
                        onChange={(e) => setRevSelectedYear(Number(e.target.value))}
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          borderRadius: '6px',
                          border: '1.5px solid #059669',
                          background: '#ffffff',
                          fontWeight: 'bold',
                          color: '#064e3b'
                        }}
                      >
                        {[2023, 2024, 2025, 2026, 2027, 2028].map(y => (
                          <option key={y} value={y}>Năm {y}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    (Tìm thấy <strong>{filteredRevenueStats.count}</strong> đơn đặt trong kỳ được chọn)
                  </span>
                </div>
              )}

              {/* LƯỚI 4 THẺ THỐNG KÊ DOANH SỐ ĐỘNG */}
              <div className="stats-grid" style={{ marginBottom: '16px' }}>
                <div className="stat-box" style={{ borderLeft: '4px solid #059669' }}>
                  <div className="stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>💰</div>
                  <div>
                    <div className="stat-label">Doanh Thu ({revenueFilterMode === 'today' ? 'Hôm Nay' : revenueFilterMode === 'all' ? 'Toàn Bộ' : 'Kỳ Chọn'})</div>
                    <div className="stat-num" style={{ color: '#059669' }}>{filteredRevenueStats.revenue.toLocaleString('vi-VN')} đ</div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('revenue')}
                      style={{
                        marginTop: '4px',
                        padding: 0,
                        border: 'none',
                        background: 'none',
                        color: '#047857',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      Xem chi tiết doanh thu &rarr;
                    </button>
                  </div>
                </div>

                <div className="stat-box" style={{ borderLeft: '4px solid #2563eb' }}>
                  <div className="stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>📅</div>
                  <div>
                    <div className="stat-label">Tổng Lượt Đặt</div>
                    <div className="stat-num" style={{ color: '#2563eb' }}>{filteredRevenueStats.count} lượt</div>
                  </div>
                </div>

                <div className="stat-box" style={{ borderLeft: '4px solid #0d9488' }}>
                  <div className="stat-icon" style={{ background: '#f0fdfa', color: '#0d9488' }}>🏁</div>
                  <div>
                    <div className="stat-label">Trận Đã Hoàn Tất</div>
                    <div className="stat-num" style={{ color: '#0d9488' }}>{filteredRevenueStats.completed} trận</div>
                  </div>
                </div>

                <div className="stat-box" style={{ borderLeft: '4px solid #7c3aed' }}>
                  <div className="stat-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>📈</div>
                  <div>
                    <div className="stat-label">Doanh Thu TB / Lượt</div>
                    <div className="stat-num" style={{ color: '#7c3aed' }}>{filteredRevenueStats.avg.toLocaleString('vi-VN')} đ</div>
                  </div>
                </div>
              </div>

              {/* THANH TỔNG QUAN TÍCH LŨY TOÀN HỆ THỐNG */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 16px',
                background: '#f8fafc',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#64748b',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div>
                  🌐 <strong>Tổng doanh thu tích lũy toàn hệ thống:</strong> <span style={{ color: '#059669', fontWeight: 'bold' }}>{stats.totalRevenue.toLocaleString('vi-VN')} đ</span> ({stats.totalBookings} lượt đặt)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span>
                    ⏳ <strong>Đơn chờ duyệt:</strong> <span style={{ color: stats.pendingCount > 0 ? '#d97706' : '#64748b', fontWeight: 'bold' }}>{stats.pendingCount} đơn</span>
                  </span>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: isConnected ? '#059669' : '#dc2626',
                    fontWeight: 'bold',
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono, monospace)',
                    background: isConnected ? '#ecfdf5' : '#fef2f2',
                    padding: '2px 8px',
                    borderRadius: '2px',
                    border: `1px solid ${isConnected ? '#a7f3d0' : '#fecaca'}`
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isConnected ? '#10b981' : '#ef4444' }}></span>
                    {isConnected ? 'LIVE SYNC' : 'OFFLINE'}
                  </span>
                </div>
              </div>

              {/* BIỂU ĐỒ TRỰC QUAN TỶ LỆ LẤP ĐẦY SÂN (OCCUPANCY RATE) & KHUNG GIỜ VÀNG */}
              <div style={{
                marginTop: '16px',
                padding: '16px',
                background: '#ffffff',
                borderRadius: '4px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '15px', color: '#064e3b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      📊 Tỷ Lệ Lấp Đầy Sân Theo Ca & Khung Giờ Vàng
                    </h4>
                    <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                      Phân tích công suất khai thác {pitches.length} sân bóng theo từng khung giờ trong {getRevFilterLabel()}
                    </p>
                  </div>
                  <span style={{ fontSize: '11px', color: '#059669', fontWeight: '700', fontFamily: 'var(--font-mono, monospace)', background: '#ecfdf5', padding: '3px 8px', borderRadius: '2px', border: '1px solid #a7f3d0' }}>
                    TỰ ĐỘNG CẬP NHẬT REALTIME
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                  {occupancyStats.map(sh => (
                    <div
                      key={sh.id}
                      style={{
                        padding: '14px',
                        borderRadius: '4px',
                        background: sh.badgeBg,
                        border: sh.isGold ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
                        position: 'relative',
                        boxShadow: sh.isGold ? '0 2px 8px rgba(245, 158, 11, 0.15)' : 'none'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 'bold', color: sh.badgeText }}>
                            {sh.name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            {sh.start} &rarr; {sh.end}
                          </div>
                        </div>
                        {sh.isGold && (
                          <span style={{
                            fontSize: '10px',
                            fontWeight: 'bold',
                            background: '#f59e0b',
                            color: '#ffffff',
                            padding: '2px 6px',
                            borderRadius: '4px'
                          }}>
                            ★ GIỜ VÀNG
                          </span>
                        )}
                      </div>

                      {/* Thanh Progress Bar */}
                      <div style={{
                        height: '10px',
                        width: '100%',
                        backgroundColor: '#e2e8f0',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        margin: '10px 0 6px 0'
                      }}>
                        <div style={{
                          height: '100%',
                          width: `${sh.rate}%`,
                          backgroundColor: sh.rate >= 80 ? '#ef4444' : sh.rate >= 50 ? '#f59e0b' : sh.color,
                          borderRadius: '6px',
                          transition: 'width 0.4s ease'
                        }} />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                        <span style={{ fontWeight: 'bold', color: sh.rate >= 80 ? '#dc2626' : sh.rate >= 50 ? '#b45309' : '#065f46' }}>
                          Lấp đầy: {sh.rate}% ({sh.bookedHours}h)
                        </span>
                        <span style={{ color: '#475569', fontSize: '11px' }}>
                          {sh.count} lượt đặt
                        </span>
                      </div>

                      <div style={{
                        marginTop: '8px',
                        paddingTop: '6px',
                        borderTop: '1px dashed #cbd5e1',
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px'
                      }}>
                        <span style={{ color: '#64748b' }}>Doanh thu ca:</span>
                        <span style={{ fontWeight: 'bold', color: '#059669' }}>
                          {sh.revenue.toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* THANH CHỌN THỨ TRONG TUẦN (THỨ 2 - CHỦ NHẬT) CHO ADMIN */}
            <WeekStrip
              selectedDate={selectedDate}
              onSelectDate={(newDate) => {
                setSelectedDate(newDate);
                setFilterByDate(true);
              }}
              allowPast={true}
              title="Tra Cứu Đơn Đặt Theo Tuần"
              subtitle="Bấm chọn nhanh từ Thứ 2 đến Chủ Nhật để lọc danh sách đơn đặt trên toàn hệ thống"
            />

            <div className="panel-card">
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>
                    {filterByDate ? `⚡ Thao Tác Đơn Nhanh — Ngày ${selectedDate}` : '⚡ Thao Tác Đơn Nhanh — Toàn Hệ Thống'}
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    {filterByDate
                      ? `Quản lý, duyệt đơn, check-in, hủy hoặc đổi thanh toán cho ngày ${selectedDate}`
                      : 'Quản lý toàn bộ danh sách đơn đặt trên hệ thống với thao tác 1-click'}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>Chọn ngày:</span>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setFilterByDate(true);
                      }}
                      style={{
                        padding: '6px 10px',
                        fontSize: '12px',
                        borderRadius: '6px',
                        border: '1.5px solid #059669',
                        outline: 'none',
                        color: '#064e3b',
                        fontWeight: 'bold',
                        background: '#f0fdf4'
                      }}
                    />
                  </div>

                  {filterByDate && (
                    <button
                      type="button"
                      onClick={() => setFilterByDate(false)}
                      className="btn-secondary"
                      style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '6px' }}
                    >
                      🌐 Xem Toàn Bộ Đơn
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/staff')}
                    className="btn-action-primary"
                    style={{ fontSize: '12px', padding: '6px 14px', borderRadius: '6px' }}
                  >
                    ⚽ Mở Sơ Đồ Lịch Sân (Ma Trận 30p)
                  </button>
                </div>
              </div>

              {/* BỘ LỌC TRẠNG THÁI & TÌM KIẾM NHANH */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="🔍 Tìm nhanh: tên khách, SĐT, sân bóng hoặc #Mã đơn..."
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  style={{ flex: 1, minWidth: '240px', padding: '8px 12px', fontSize: '13px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: 'Tất Cả' },
                    { id: 'pending', label: '⏳ Chờ Duyệt' },
                    { id: 'confirmed', label: '🟢 Đã Duyệt' },
                    { id: 'checked_in', label: '🏃 Đang Đá' },
                    { id: 'completed', label: '🏁 Hoàn Tất' },
                    { id: 'cancelled', label: '❌ Đã Hủy' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBookingFilterStatus(tab.id)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        borderRadius: '4px',
                        border: bookingFilterStatus === tab.id ? '1px solid #047857' : '1px solid #e2e8f0',
                        background: bookingFilterStatus === tab.id ? '#059669' : '#ffffff',
                        color: bookingFilterStatus === tab.id ? '#ffffff' : '#475569',
                        fontWeight: bookingFilterStatus === tab.id ? '700' : '500',
                        cursor: 'pointer'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-responsive">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th style={{ width: '60px' }}>Mã</th>
                      <th>Khách Hàng</th>
                      <th>Sân Bóng</th>
                      <th>Thời Gian Đá</th>
                      <th>Tiền Sân</th>
                      <th>Trạng Thái Ca</th>
                      <th style={{ minWidth: '120px' }}>Thanh Toán</th>
                      <th style={{ minWidth: '210px', textAlign: 'center' }}>Thao Tác Nhanh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const baseList = filterByDate
                        ? allBookings.filter(b => {
                            if (!b.booking_date) return false;
                            const bDate = String(b.booking_date).slice(0, 10);
                            return bDate === selectedDate;
                          })
                        : allBookings;

                      const displayList = baseList.filter(b => {
                        if (bookingFilterStatus !== 'all' && b.status !== bookingFilterStatus) return false;
                        if (bookingSearch.trim()) {
                          const q = bookingSearch.trim().toLowerCase();
                          const matchId = String(b.id).includes(q);
                          const matchName = b.customer_name && b.customer_name.toLowerCase().includes(q);
                          const matchPhone = b.customer_phone && b.customer_phone.includes(q);
                          const matchPitch = b.pitch_name && b.pitch_name.toLowerCase().includes(q);
                          const matchDate = b.booking_date && String(b.booking_date).includes(q);
                          return matchId || matchName || matchPhone || matchPitch || matchDate;
                        }
                        return true;
                      });

                      if (displayList.length === 0) {
                        return (
                          <tr>
                            <td colSpan="8" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                              Không tìm thấy đơn đặt sân nào phù hợp với bộ lọc.
                            </td>
                          </tr>
                        );
                      }

                      return displayList.map(b => (
                        <tr key={b.id}>
                          <td><b>#{b.id}</b></td>
                          <td>
                            <div style={{ fontWeight: 'bold' }}>{b.customer_name}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>📞 {b.customer_phone}</div>
                          </td>
                          <td>
                            <b>{b.pitch_name}</b>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>{b.pitch_type}</div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 'bold' }}>{b.start_time?.slice(0, 5)} - {b.end_time?.slice(0, 5)}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>📅 {b.booking_date}</div>
                          </td>
                          <td>
                            <b style={{ color: '#059669', fontSize: '13px' }}>
                              {Number(b.total_price).toLocaleString('vi-VN')} đ
                            </b>
                          </td>
                          <td>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '800',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              display: 'inline-block',
                              whiteSpace: 'nowrap',
                              background:
                                b.status === 'confirmed' ? '#ecfdf5' :
                                b.status === 'checked_in' ? '#f5f3ff' :
                                b.status === 'completed' ? '#f0fdf4' :
                                b.status === 'cancelled' ? '#fef2f2' : '#fffbeb',
                              color:
                                b.status === 'confirmed' ? '#059669' :
                                b.status === 'checked_in' ? '#7c3aed' :
                                b.status === 'completed' ? '#15803d' :
                                b.status === 'cancelled' ? '#dc2626' : '#d97706',
                              border:
                                b.status === 'confirmed' ? '1px solid #a7f3d0' :
                                b.status === 'checked_in' ? '1px solid #ddd6fe' :
                                b.status === 'completed' ? '1px solid #86efac' :
                                b.status === 'cancelled' ? '1px solid #fecaca' : '1px solid #fde68a'
                            }}>
                              {b.status === 'pending' && '⏳ Chờ duyệt'}
                              {b.status === 'confirmed' && '🟢 Đã duyệt'}
                              {b.status === 'checked_in' && '🏃 Đang đá'}
                              {b.status === 'completed' && '🏁 Hoàn tất'}
                              {b.status === 'cancelled' && '❌ Đã hủy'}
                            </span>
                          </td>
                          <td>
                            <select
                              value={b.payment_status || 'unpaid'}
                              onChange={(e) => handleQuickPayment(b.id, e.target.value)}
                              style={{
                                padding: '4px 6px',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                borderRadius: '6px',
                                border: b.payment_status === 'paid' ? '1px solid #10b981' : b.payment_status === 'deposited' ? '1px solid #f59e0b' : '1px solid #ef4444',
                                background: b.payment_status === 'paid' ? '#ecfdf5' : b.payment_status === 'deposited' ? '#fffbeb' : '#fef2f2',
                                color: b.payment_status === 'paid' ? '#064e3b' : b.payment_status === 'deposited' ? '#b45309' : '#b91c1c',
                                cursor: 'pointer',
                                outline: 'none'
                              }}
                            >
                              <option value="unpaid">Chưa thu</option>
                              <option value="deposited">Đã cọc</option>
                              <option value="paid">Đã trả 100%</option>
                            </select>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', flexWrap: 'wrap' }}>
                              {b.status === 'pending' && (
                                <button
                                  type="button"
                                  className="btn-success"
                                  style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                                  onClick={() => handleQuickStatus(b.id, 'confirmed')}
                                  title="Duyệt đơn này ngay"
                                >
                                  ✓ Duyệt
                                </button>
                              )}
                              {b.status === 'confirmed' && (
                                <button
                                  type="button"
                                  className="btn-info"
                                  style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                                  onClick={() => handleQuickCheckin(b.id)}
                                  title="Đón khách check-in vào sân"
                                >
                                  🏃 Vào sân
                                </button>
                              )}
                              {(b.status === 'pending' || b.status === 'confirmed') && (
                                <button
                                  type="button"
                                  style={{
                                    padding: '4px 8px',
                                    fontSize: '11px',
                                    whiteSpace: 'nowrap',
                                    backgroundColor: '#2563eb',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer'
                                  }}
                                  onClick={() => setRescheduleModal({ isOpen: true, booking: b })}
                                  title="Chuyển đổi khung giờ/sân & gửi thông báo ưu đãi cho khách"
                                >
                                  🔄 Đổi Giờ
                                </button>
                              )}
                              {b.status === 'checked_in' && (
                                <>
                                  <button
                                    type="button"
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '11px',
                                      whiteSpace: 'nowrap',
                                      backgroundColor: '#f59e0b',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: '4px',
                                      fontWeight: 'bold',
                                      cursor: 'pointer'
                                    }}
                                    onClick={() => setExtendModal({ isOpen: true, booking: b })}
                                    title="Gia hạn thêm giờ cho trận đấu đang đá"
                                  >
                                    ⏱️ Gia hạn
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-action-primary"
                                    style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                                    onClick={() => handleQuickStatus(b.id, 'completed')}
                                    title="Kết thúc ca đá, hoàn tất đơn"
                                  >
                                    🏁 Hoàn tất
                                  </button>
                                </>
                              )}
                              {b.status !== 'cancelled' && b.status !== 'completed' && (
                                <button
                                  type="button"
                                  className="btn-danger"
                                  style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                                  onClick={() => handleQuickStatus(b.id, 'cancelled')}
                                  title="Hủy đơn đặt sân này"
                                >
                                  ✕ Hủy
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                                onClick={() => handleOpenDetailModal(b.id)}
                                title="Xem chi tiết đơn và dịch vụ đi kèm"
                              >
                                🔍 Chi tiết
                              </button>
                            </div>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1B: CHI TIẾT DOANH THU (ST-37) */}
        {activeTab === 'revenue' && (
          <AdminRevenueDetailPanel allBookings={allBookings} pitches={pitches} />
        )}

        {/* TAB 1C: THÔNG BÁO SỰ KIỆN LÊN WEB & APP (ST-38) */}
        {activeTab === 'events' && (
          <AdminEventsPanel />
        )}

        {/* TAB 2: PITCHES (CÓ CHỨC NĂNG UPLOAD ẢNH TỪ MÁY TÍNH + ĐỊA CHỈ SÂN & THÔNG SỐ KỸ THUẬT ST-25) */}
        {activeTab === 'pitches' && (
          <div>
            {/* PANEL CẤU HÌNH ĐỊA CHỈ CỤM SÂN & LINK GOOGLE MAPS */}
            <div className="panel-card" style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>📍 Địa Chỉ Cụm Sân & Link Google Maps</h3>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                    Hiển thị công khai trên Trang chủ & Chi tiết sân của cả Web và Mobile App để khách dễ dàng tìm đường đến sân.
                  </p>
                </div>
                {venueForm.google_maps_url && (
                  <a
                    href={venueForm.google_maps_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      fontSize: '12px',
                      fontWeight: '700',
                      color: '#059669',
                      textDecoration: 'none',
                      padding: '6px 12px',
                      border: '1px solid #a7f3d0',
                      borderRadius: '4px',
                      background: '#ecfdf5'
                    }}
                  >
                    🗺️ Mở kiểm tra Google Maps →
                  </a>
                )}
              </div>
              <form onSubmit={handleSaveVenueInfo} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px', alignItems: 'end' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Địa chỉ hiển thị (Text):</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: 98 Cách Mạng Tháng 8, Cẩm Lệ, Đà Nẵng"
                    value={venueForm.address}
                    onChange={(e) => setVenueForm({ ...venueForm, address: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Link Google Maps:</label>
                  <input
                    type="url"
                    placeholder="https://maps.app.goo.gl/... hoặc https://www.google.com/maps?q=..."
                    value={venueForm.google_maps_url}
                    onChange={(e) => setVenueForm({ ...venueForm, google_maps_url: e.target.value })}
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={venueSaving}
                    className="btn-action-primary"
                    style={{ width: '100%', padding: '10px 16px' }}
                  >
                    {venueSaving ? 'Đang lưu...' : '💾 Lưu Địa Chỉ & Link Maps'}
                  </button>
                </div>
              </form>
            </div>

            <div className="panel-card">
              <h3 className="panel-title" style={{ marginBottom: '14px' }}>⚽ Danh Sách Sân Bóng</h3>
              <div className="pitches-cards-grid">
                {pitches.map(p => {
                  const isMaintenance = p.status === 'maintenance';
                  return (
                    <div key={p.id} className="pitch-item-card" style={{ opacity: isMaintenance ? 0.75 : 1, border: isMaintenance ? '2px dashed #f59e0b' : '1px solid #e2e8f0' }}>
                      <img src={p.avatar_url} alt={p.name} className="pitch-item-img" />
                      <div className="pitch-item-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="pitch-badge-tag">{p.type}</span>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: 'bold',
                            fontFamily: 'var(--font-mono, monospace)',
                            padding: '2px 8px',
                            borderRadius: '2px',
                            backgroundColor: isMaintenance ? '#fffbeb' : '#ecfdf5',
                            color: isMaintenance ? '#b45309' : '#059669',
                            border: `1px solid ${isMaintenance ? '#fde68a' : '#a7f3d0'}`
                          }}>
                            {isMaintenance ? '🛠️ ĐANG BẢO TRÌ' : '● HOẠT ĐỘNG'}
                          </span>
                        </div>

                        <h4 style={{ margin: '8px 0 6px 0', fontSize: '16px' }}>{p.name}</h4>
                        {p.is_composite && Array.isArray(p.linked_pitch_names) && p.linked_pitch_names.length > 0 && (
                          <div style={{
                            marginBottom: '6px',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            color: '#1d4ed8',
                            fontSize: '11px',
                            fontWeight: '700'
                          }}>
                            🔗 Sân gộp từ: {p.linked_pitch_names.join(' + ')}
                          </div>
                        )}
                        <div style={{ color: '#059669', fontWeight: 'bold' }}>{Number(p.price_default).toLocaleString('vi-VN')} đ / giờ</div>

                        <div style={{ display: 'flex', gap: '6px', marginTop: '14px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenGalleryModal(p)}
                            style={{
                              width: '100%',
                              padding: '7px 10px',
                              fontSize: '12px',
                              backgroundColor: '#059669',
                              color: 'white',
                              borderRadius: '6px',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: '600',
                              marginBottom: '2px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px'
                            }}
                            title="Quản lý thư viện ảnh mô tả của sân này"
                          >
                            🖼️ Quản Lý Ảnh Góc Sân (Gallery)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditPitch(p)}
                            style={{
                              flex: 1,
                              padding: '7px 10px',
                              fontSize: '12px',
                              backgroundColor: '#3b82f6',
                              color: 'white',
                              borderRadius: '6px',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: '600'
                            }}
                            title="Chỉnh sửa thông tin sân này"
                          >
                            ✏️ Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePitchStatus(p.id, p.status)}
                            style={{
                              padding: '7px 10px',
                              fontSize: '12px',
                              backgroundColor: isMaintenance ? '#10b981' : '#f59e0b',
                              color: 'white',
                              borderRadius: '6px',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: '600'
                            }}
                          >
                            {isMaintenance ? '✅ Mở' : '🛠️ Bảo Trì'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePitch(p.id, p.name)}
                            style={{
                              padding: '7px 10px',
                              fontSize: '12px',
                              backgroundColor: '#ef4444',
                              color: 'white',
                              borderRadius: '6px',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: '600'
                            }}
                          >
                            🗑️ Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FORM THÊM / CẬP NHẬT SÂN BÓNG */}
            <div className="panel-card" style={{ maxWidth: '540px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="panel-title">
                  {editingPitch ? `✏️ Chỉnh Sửa Sân: ${editingPitch.name}` : '➕ Thêm Sân Mới (Chọn Ảnh Từ Máy)'}
                </h3>
                {editingPitch && (
                  <button
                    type="button"
                    onClick={handleCancelEditPitch}
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      backgroundColor: '#6b7280',
                      color: 'white',
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    ✕ Hủy sửa
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitPitch} style={{ marginTop: '14px' }}>
                <div className="form-group">
                  <label>Tên sân:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Sân 5 - Số 4"
                    value={pitchForm.name}
                    onChange={(e) => setPitchForm({ ...pitchForm, name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Loại sân:</label>
                  <select value={pitchForm.type} onChange={(e) => setPitchForm({ ...pitchForm, type: e.target.value })}>
                    <option value="Sân 5">Sân 5 người</option>
                    <option value="Sân 7">Sân 7 người</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Giá cơ bản (VNĐ / giờ):</label>
                  <input
                    type="number"
                    required
                    value={pitchForm.price_default}
                    onChange={(e) => setPitchForm({ ...pitchForm, price_default: e.target.value })}
                  />
                </div>

                {/* CẤU HÌNH MÔ HÌNH SÂN GỘP / LIÊN KẾT 2 CHIỀU (ST-32) */}
                {(() => {
                  const isCurrentChildOfOther = editingPitch && Array.isArray(editingPitch.parent_pitch_ids) && editingPitch.parent_pitch_ids.length > 0;
                  const eligibleSinglePitches = pitches.filter(
                    p => !p.is_composite && (!editingPitch || Number(p.id) !== Number(editingPitch.id))
                  );
                  return (
                    <div style={{
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '6px',
                      padding: '12px',
                      marginBottom: '14px'
                    }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: isCurrentChildOfOther ? 'not-allowed' : 'pointer', fontWeight: '800', fontSize: '13px', color: '#1e3a8a', margin: 0 }}>
                        <input
                          type="checkbox"
                          disabled={isCurrentChildOfOther}
                          checked={pitchForm.is_composite}
                          onChange={(e) => setPitchForm(prev => ({
                            ...prev,
                            is_composite: e.target.checked,
                            linked_pitch_ids: e.target.checked ? prev.linked_pitch_ids : []
                          }))}
                          style={{ width: '16px', height: '16px' }}
                        />
                        <span>🔗 Đây là mô hình Sân Gộp (VD: Gộp 3 sân 5 thành 1 sân 7)</span>
                      </label>
                      {isCurrentChildOfOther && (
                        <div style={{ fontSize: '11px', color: '#b45309', marginTop: '6px' }}>
                          Sân này đang là sân thành phần của một sân gộp khác nên không thể chuyển thành sân gộp.
                        </div>
                      )}
                      {pitchForm.is_composite && !isCurrentChildOfOther && (
                        <div style={{ marginTop: '10px' }}>
                          <div style={{ fontSize: '11px', color: '#1e40af', marginBottom: '8px' }}>
                            Tích chọn tối thiểu <b>2 sân đơn</b> liên kết (khi đặt sân gộp sẽ tự khóa tất cả sân con, và ngược lại):
                          </div>
                          {eligibleSinglePitches.length < 2 ? (
                            <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: '600' }}>
                              Cần có ít nhất 2 sân đơn trên hệ thống để tạo Sân Gộp.
                            </div>
                          ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '6px' }}>
                              {eligibleSinglePitches.map(sp => {
                                const checked = pitchForm.linked_pitch_ids.includes(Number(sp.id));
                                return (
                                  <label
                                    key={sp.id}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '6px 8px',
                                      borderRadius: '4px',
                                      background: checked ? '#dbeafe' : '#ffffff',
                                      border: `1px solid ${checked ? '#3b82f6' : '#cbd5e1'}`,
                                      fontSize: '12px',
                                      fontWeight: checked ? '700' : '500',
                                      color: '#0f172a',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => handleToggleLinkedPitch(sp.id)}
                                    />
                                    <span>{sp.name} ({sp.type})</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 4 Ô CẤU HÌNH THÔNG SỐ KỸ THUẬT RIÊNG CỦA SÂN (ST-25) */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '12px',
                  marginBottom: '14px'
                }}>
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a', marginBottom: '10px', textTransform: 'uppercase' }}>
                    ⚙️ Thông Số Kỹ Thuật Sân (Hiển thị trên Chi Tiết Sân Web & App)
                  </div>
                  <div className="form-group" style={{ marginBottom: '8px' }}>
                    <label style={{ fontSize: '12px' }}>Kích thước thi đấu:</label>
                    <input
                      type="text"
                      placeholder={pitchForm.type?.includes('7') ? 'VD: 50m x 30m' : 'VD: 40m x 20m'}
                      value={pitchForm.spec_size}
                      onChange={(e) => setPitchForm({ ...pitchForm, spec_size: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '8px' }}>
                    <label style={{ fontSize: '12px' }}>Chất lượng mặt cỏ:</label>
                    <input
                      type="text"
                      placeholder="VD: 100% Cỏ FIFA Pro sợi đệm 50mm"
                      value={pitchForm.spec_grass}
                      onChange={(e) => setPitchForm({ ...pitchForm, spec_grass: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '8px' }}>
                    <label style={{ fontSize: '12px' }}>Hệ thống chiếu sáng:</label>
                    <input
                      type="text"
                      placeholder="VD: Dàn LED 500 Lux chống chói ban đêm"
                      value={pitchForm.spec_lighting}
                      onChange={(e) => setPitchForm({ ...pitchForm, spec_lighting: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: '12px' }}>Lưới chắn bóng:</label>
                    <input
                      type="text"
                      placeholder="VD: Lưới PE 4mm bao quanh toàn sân cao 8m"
                      value={pitchForm.spec_netting}
                      onChange={(e) => setPitchForm({ ...pitchForm, spec_netting: e.target.value })}
                    />
                  </div>
                </div>

                {/* INPUT CHỌN FILE ẢNH TỪ MÁY */}
                <div className="form-group">
                  <label>
                    {editingPitch ? 'Thay đổi ảnh đại diện (Để trống nếu giữ nguyên):' : 'Chọn ảnh đại diện từ máy tính:'}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    style={{ padding: '6px' }}
                  />
                </div>

                {/* XEM TRƯỚC ẢNH VỪA CHỌN */}
                {imagePreview && (
                  <div style={{ marginBottom: '16px', textAlign: 'center' }}>
                    <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>Ảnh xem trước:</p>
                    <img
                      src={imagePreview}
                      alt="Xem trước"
                      style={{
                        width: '100%',
                        maxHeight: '180px',
                        objectFit: 'cover',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1'
                      }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="submit" className="btn-action-primary" style={{ flex: 1 }}>
                    {editingPitch ? '💾 Cập Nhật Sân Bóng' : '➕ Lưu & Thêm Sân'}
                  </button>
                  {editingPitch && (
                    <button
                      type="button"
                      onClick={handleCancelEditPitch}
                      className="btn-secondary"
                    >
                      Hủy Bỏ
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 3: TIME RULES & OPERATING HOURS (ST-39) */}
        {activeTab === 'timerules' && (
          <div>
            {/* KHỐI CẤU HÌNH GIỜ HOẠT ĐỘNG ĐỘNG (MỞ CỬA -> ĐÓNG CỬA, KHÔNG NGHỈ TRƯA) */}
            <div className="panel-card" style={{ marginBottom: '20px', borderLeft: '4px solid #059669' }}>
              <h3 className="panel-title" style={{ marginBottom: '6px' }}>🕒 Cấu Hình Giờ Hoạt Động Của Sân (Xuyên Suốt, Không Nghỉ Trưa)</h3>
              <p className="panel-subtitle" style={{ marginBottom: '14px' }}>
                Chọn giờ mở cửa và giờ đóng cửa. Toàn bộ lịch khung giờ 30 phút trên Web Đặt Sân, Bàn Lễ Tân và Mobile App sẽ tự động đồng bộ theo khoảng giờ này.
              </p>
              <form onSubmit={handleSaveOperatingHours} style={{ display: 'flex', gap: '14px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px', color: '#334155' }}>
                    Giờ mở cửa (Bắt đầu)
                  </label>
                  <select
                    value={operatingHoursForm.open_time}
                    onChange={(e) => setOperatingHoursForm(prev => ({ ...prev, open_time: e.target.value }))}
                    style={{ padding: '8px 12px', borderRadius: '6px', border: '1.5px solid #059669', fontSize: '14px', fontWeight: 700, minWidth: '130px', background: '#fff' }}
                  >
                    {halfHourOptions.filter(t => t !== '24:00').map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div style={{ paddingBottom: '8px', fontWeight: 800, color: '#64748b' }}>&rarr;</div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px', color: '#334155' }}>
                    Giờ đóng cửa (Kết thúc)
                  </label>
                  <select
                    value={operatingHoursForm.close_time}
                    onChange={(e) => setOperatingHoursForm(prev => ({ ...prev, close_time: e.target.value }))}
                    style={{ padding: '8px 12px', borderRadius: '6px', border: '1.5px solid #059669', fontSize: '14px', fontWeight: 700, minWidth: '130px', background: '#fff' }}
                  >
                    {halfHourOptions.filter(t => t !== '00:00').map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <button type="submit" className="btn-action-primary" disabled={operatingHoursSaving} style={{ padding: '9px 18px' }}>
                  {operatingHoursSaving ? 'Đang lưu...' : '💾 Lưu Giờ Hoạt Động'}
                </button>
              </form>
            </div>

            <div className="panel-card">
              <h3 className="panel-title" style={{ marginBottom: '6px' }}>⏰ Cấu Hình Hệ Số Giá Theo Khung Giờ</h3>
              <p className="panel-subtitle" style={{ marginBottom: '16px' }}>
                Hệ số giá sẽ nhân trực tiếp với đơn giá sân khi khách hàng hoặc nhân viên đặt sân. Hệ số tự động phân biệt giữa <b>Ngày thường (T2 - T6)</b> và <b>Cuối tuần (Thứ 7 & Chủ Nhật)</b>.
              </p>

              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Mã Ca</th>
                    <th>Tên Ca Trực / Khung Giờ</th>
                    <th>Khoảng Thời Gian</th>
                    <th style={{ textAlign: 'center' }}>Hệ Số Ngày Thường (T2 - T6)</th>
                    <th style={{ textAlign: 'center' }}>Hệ Số Cuối Tuần (T7 & CN)</th>
                    <th>Ghi Chú Mô Tả</th>
                    <th style={{ textAlign: 'center', width: '120px' }}>Thao Tác</th>
                  </tr>
                </thead>
                <tbody>
                  {timeRules.map(r => (
                    <tr key={r.id}>
                      <td><b>#{r.id}</b></td>
                      <td><b>{r.shift_name}</b></td>
                      <td><code>{r.start_time.slice(0, 5)} - {r.end_time.slice(0, 5)}</code></td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#ecfdf5',
                          color: '#059669',
                          fontWeight: '800',
                          fontSize: '13px',
                          border: '1px solid #a7f3d0'
                        }}>
                          x{r.price_multiplier}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#fef3c7',
                          color: '#b45309',
                          fontWeight: '800',
                          fontSize: '13px',
                          border: '1px solid #fde68a'
                        }}>
                          x{r.weekend_multiplier !== undefined && r.weekend_multiplier !== null ? r.weekend_multiplier : r.price_multiplier}
                        </span>
                      </td>
                      <td>{r.note || '—'}</td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn-info"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => handleEditRule(r)}
                        >
                          ✏️ Chỉnh Sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingRule && (
              <div className="panel-card" style={{ maxWidth: '520px', border: '2px solid #10b981' }}>
                <h3 className="panel-title">✏️ Chỉnh Sửa Hệ Số: {editingRule.shift_name}</h3>
                <form onSubmit={handleSaveRule} style={{ marginTop: '14px' }}>
                  <div className="form-group">
                    <label>Tên ca thi đấu:</label>
                    <input
                      type="text"
                      required
                      value={ruleForm.shift_name}
                      onChange={(e) => setRuleForm({ ...ruleForm, shift_name: e.target.value })}
                      placeholder="Ví dụ: Ca Sáng, Ca Tối (Giờ Vàng)..."
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="form-group">
                      <label>Giờ bắt đầu:</label>
                      <select
                        value={ruleForm.start_time}
                        onChange={(e) => setRuleForm({ ...ruleForm, start_time: e.target.value })}
                        required
                      >
                        {ruleTimeOptions.map((t) => (
                          <option key={`start-${t}`} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Giờ kết thúc:</label>
                      <select
                        value={ruleForm.end_time}
                        onChange={(e) => setRuleForm({ ...ruleForm, end_time: e.target.value })}
                        required
                      >
                        {ruleTimeOptions.map((t) => (
                          <option key={`end-${t}`} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="form-group">
                      <label>Hệ số Ngày thường (T2 - T6):</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.1"
                        required
                        value={ruleForm.price_multiplier}
                        onChange={(e) => setRuleForm({ ...ruleForm, price_multiplier: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label>Hệ số Cuối tuần (T7 & CN):</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.1"
                        required
                        value={ruleForm.weekend_multiplier}
                        onChange={(e) => setRuleForm({ ...ruleForm, weekend_multiplier: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Ghi chú mô tả ca:</label>
                    <input
                      type="text"
                      placeholder="Ví dụ: Giờ cao điểm cuối tuần..."
                      value={ruleForm.note}
                      onChange={(e) => setRuleForm({ ...ruleForm, note: e.target.value })}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
                    <button type="submit" className="btn-action-primary">
                      💾 Lưu Cấu Hình Hệ Số
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setEditingRule(null)}>
                      Hủy Bỏ
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: STAFF */}
        {activeTab === 'staff' && (
          <div>
            <div className="panel-card">
              <h3 className="panel-title" style={{ marginBottom: '6px' }}>👥 Danh Sách Nhân Viên Trực Ban</h3>
              <p className="panel-subtitle" style={{ marginBottom: '16px' }}>
                Admin có thể <b>gán 1 hoặc nhiều ca trực cùng lúc</b> cho mỗi nhân viên bằng cách bấm vào các huy hiệu ca bên dưới.
              </p>

              <table className="custom-table">
                <thead>
                  <tr>
                    <th style={{ width: '60px' }}>Mã NV</th>
                    <th style={{ width: '180px' }}>Họ Và Tên</th>
                    <th style={{ width: '130px' }}>Tài Khoản</th>
                    <th>Ca Trực Phân Công (Bấm để gán / bỏ ca trực)</th>
                    <th style={{ textAlign: 'center', width: '100px' }}>Thao Tác</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map(st => {
                    const assignedStr = st.shift_assigned || '';
                    const isAbsent = !assignedStr || assignedStr === 'Vắng mặt / Nghỉ';

                    return (
                      <tr key={st.id}>
                        <td><b>#{st.id}</b></td>
                        <td>
                          <b>{st.full_name}</b>
                          <div style={{ marginTop: '3px' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '2px 6px',
                              borderRadius: '3px',
                              fontSize: '10px',
                              fontWeight: '800',
                              fontFamily: 'var(--font-mono, monospace)',
                              backgroundColor: st.role === 'admin' ? '#FEF3C7' : '#ECFDF5',
                              color: st.role === 'admin' ? '#92400E' : '#047857',
                              border: st.role === 'admin' ? '1px solid #FDE68A' : '1px solid #A7F3D0'
                            }}>
                              {st.role === 'admin' ? '👑 ADMIN' : '👤 NHÂN VIÊN'}
                            </span>
                          </div>
                        </td>
                        <td><code>{st.username}</code></td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                            {shiftDefinitions.map(def => {
                              const isChecked = assignedStr.includes(def.label) || assignedStr.includes(def.fullName);
                              return (
                                <button
                                  key={def.id}
                                  type="button"
                                  onClick={() => handleToggleStaffShift(st.id, assignedStr, def.fullName)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '5px 10px',
                                    borderRadius: '4px',
                                    fontSize: '12px',
                                    fontWeight: isChecked ? '700' : '500',
                                    cursor: 'pointer',
                                    border: isChecked ? '1px solid #059669' : '1px solid #cbd5e1',
                                    backgroundColor: isChecked ? '#ecfdf5' : '#f8fafc',
                                    color: isChecked ? '#047857' : '#64748b',
                                    transition: 'all 0.15s ease'
                                  }}
                                  title={`Bấm để ${isChecked ? 'hủy' : 'thêm'} ca ${def.label} (${def.time})`}
                                >
                                  <span>{isChecked ? '✓' : '+'}</span>
                                  <span>{def.label}</span>
                                  <span style={{ fontSize: '10px', opacity: 0.85 }}>({def.time})</span>
                                </button>
                              );
                            })}

                            {isAbsent && (
                              <span style={{
                                fontSize: '11px',
                                color: '#ef4444',
                                fontStyle: 'italic',
                                paddingLeft: '4px'
                              }}>
                                (Chưa xếp ca / Vắng mặt)
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {st.username === 'admin' ? (
                            <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>Gốc</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(st.id, st.full_name)}
                              style={{
                                backgroundColor: '#ef4444',
                                color: 'white',
                                padding: '6px 12px',
                                fontSize: '12px',
                                borderRadius: '6px',
                                border: 'none',
                                cursor: 'pointer'
                              }}
                            >
                              🗑️ Xóa
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {staffList.length === 0 && (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>
                        Chưa có tài khoản nhân viên nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="panel-card" style={{ maxWidth: '560px' }}>
              <h3 className="panel-title">➕ Cấp Tài Khoản Nhân Viên / Quản Trị Mới</h3>
              <form onSubmit={handleCreateStaff} style={{ marginTop: '16px' }}>
                <div className="form-group">
                  <label>Phân quyền tài khoản:</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setStaffForm({ ...staffForm, role: 'staff' })}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '4px',
                        border: staffForm.role === 'staff' ? '1.5px solid #059669' : '1px solid #cbd5e1',
                        backgroundColor: staffForm.role === 'staff' ? '#ecfdf5' : '#ffffff',
                        color: staffForm.role === 'staff' ? '#047857' : '#475569',
                        fontWeight: '700',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      👤 Nhân viên Lễ tân (Staff)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffForm({ ...staffForm, role: 'admin' })}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '4px',
                        border: staffForm.role === 'admin' ? '1.5px solid #d97706' : '1px solid #cbd5e1',
                        backgroundColor: staffForm.role === 'admin' ? '#fffbeb' : '#ffffff',
                        color: staffForm.role === 'admin' ? '#92400e' : '#475569',
                        fontWeight: '700',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      👑 Quản trị viên (Admin)
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Họ và tên:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Nguyễn Văn Quản Lý"
                    value={staffForm.full_name}
                    onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Tên đăng nhập (Username):</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: staff2"
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Mật khẩu:</label>
                  <input
                    type="password"
                    required
                    placeholder="Nhập mật khẩu..."
                    value={staffForm.password}
                    onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Chọn các ca trực phân công (có thể chọn nhiều ca):</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', marginTop: '6px' }}>
                    {shiftDefinitions.map(def => {
                      const isChecked = staffForm.selectedShifts.includes(def.fullName);
                      return (
                        <label
                          key={def.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            border: isChecked ? '1.5px solid #10b981' : '1px solid #e2e8f0',
                            backgroundColor: isChecked ? '#ecfdf5' : '#ffffff',
                            cursor: 'pointer',
                            fontSize: '12px',
                            color: isChecked ? '#064e3b' : '#334155',
                            fontWeight: isChecked ? '600' : 'normal'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setStaffForm(prev => ({
                                  ...prev,
                                  selectedShifts: [...prev.selectedShifts, def.fullName]
                                }));
                              } else {
                                setStaffForm(prev => ({
                                  ...prev,
                                  selectedShifts: prev.selectedShifts.filter(s => s !== def.fullName)
                                }));
                              }
                            }}
                          />
                          <div>
                            <div><b>{def.label}</b></div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>{def.time}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button type="submit" className="btn-action-primary" style={{ marginTop: '10px' }}>
                  {staffForm.role === 'admin' ? '👑 Cấp Tài Khoản Quản Trị (Admin)' : '👤 Cấp Tài Khoản Nhân Viên'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 5: SERVICES (PHASE 15: QUẢN LÝ TIỆN ÍCH ĐA DANH MỤC) */}
        {activeTab === 'services' && (
          <div>
            {/* THANH LỌC DANH MỤC TIỆN ÍCH */}
            <div className="panel-card" style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>🥤 Quản Lý Quầy Nước & Tiện Ích Dịch Vụ</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    Tự do tạo mới, chỉnh sửa giá và bật/tắt kinh doanh theo 4 nhóm danh mục thực tế
                  </p>
                </div>

                {/* BỘ LỌC TAB DANH MỤC */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: `Tất cả (${services.length})` },
                    { id: 'rental', label: '🎽 Dụng Cụ Thuê' },
                    { id: 'fnb', label: '🥤 Ăn Uống' },
                    { id: 'medical', label: '🩹 Y Tế' },
                    { id: 'event', label: '🏆 Sự Kiện / Trọng Tài' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setServiceFilterCategory(tab.id)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '4px',
                        border: serviceFilterCategory === tab.id ? '1px solid #047857' : '1px solid #cbd5e1',
                        background: serviceFilterCategory === tab.id ? '#059669' : '#ffffff',
                        color: serviceFilterCategory === tab.id ? '#ffffff' : '#475569',
                        fontWeight: serviceFilterCategory === tab.id ? '700' : '500',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '20px', alignItems: 'start' }}>
              {/* BẢNG DANH SÁCH DỊCH VỤ */}
              <div className="panel-card">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Tên Dịch Vụ / Món</th>
                      <th>Phân Loại</th>
                      <th>Đơn Vị Tính</th>
                      <th>Đơn Giá</th>
                      <th style={{ textAlign: 'center' }}>Trạng Thái</th>
                      <th style={{ textAlign: 'center', width: '120px' }}>Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services
                      .filter(s => {
                        const cat = String(s.category || '').trim().toLowerCase();
                        if (serviceFilterCategory === 'all') return true;
                        if (serviceFilterCategory === 'fnb') return ['fnb', 'drink', 'beverage', 'food', 'snack'].includes(cat);
                        if (serviceFilterCategory === 'rental') return ['rental', 'equipment', 'gear', 'accessory'].includes(cat);
                        if (serviceFilterCategory === 'medical') return ['medical', 'health'].includes(cat);
                        if (serviceFilterCategory === 'event') return ['event', 'referee', 'media', 'tournament'].includes(cat);
                        return cat === serviceFilterCategory;
                      })
                      .map(s => {
                        const cat = String(s.category || '').trim().toLowerCase();
                        let catBadge = { bg: '#f1f5f9', color: '#475569', label: '📦 Dịch Vụ Khác' };
                        if (['rental', 'equipment', 'gear', 'accessory'].includes(cat)) {
                          catBadge = { bg: '#e0e7ff', color: '#3730a3', label: '🎽 Dụng Cụ Cho Thuê' };
                        } else if (['fnb', 'drink', 'beverage', 'food', 'snack'].includes(cat)) {
                          catBadge = { bg: '#ecfdf5', color: '#065f46', label: '🥤 Ăn Uống & Giải Khát' };
                        } else if (['medical', 'health'].includes(cat)) {
                          catBadge = { bg: '#fef2f2', color: '#991b1b', label: '🩹 Y Tế & Chăm Sóc' };
                        } else if (['event', 'referee', 'media', 'tournament'].includes(cat)) {
                          catBadge = { bg: '#fef3c7', color: '#92400e', label: '🏆 Trọng Tài & Sự Kiện' };
                        }
                        return (
                        <tr key={s.id} style={{ opacity: s.is_active === 0 ? 0.6 : 1 }}>
                          <td>
                            <b>{s.name}</b>
                            {s.is_active === 0 && <span style={{ marginLeft: '6px', fontSize: '11px', color: '#94a3b8' }}>(Tạm ngưng)</span>}
                          </td>
                          <td>
                            <span style={{ background: catBadge.bg, color: catBadge.color, padding: '3px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                              {catBadge.label}
                            </span>
                          </td>
                          <td><code>{s.unit}</code></td>
                          <td><b style={{ color: '#059669' }}>{Number(s.price).toLocaleString('vi-VN')} đ</b></td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => handleToggleServiceStatus(s.id)}
                              title={s.is_active === 1 ? 'Bấm để tạm ngưng món này khi hết hàng' : 'Bấm để mở bán lại'}
                              style={{
                                background: s.is_active === 1 ? '#ecfdf5' : '#f1f5f9',
                                color: s.is_active === 1 ? '#047857' : '#64748b',
                                border: s.is_active === 1 ? '1px solid #10b981' : '1px solid #cbd5e1',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                cursor: 'pointer'
                              }}
                            >
                              {s.is_active === 1 ? '🟢 Đang Bán' : '⏸️ Tạm Ngưng'}
                            </button>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenEditService(s)}
                                style={{
                                  backgroundColor: '#3b82f6',
                                  color: 'white',
                                  border: 'none',
                                  padding: '4px 8px',
                                  fontSize: '11px',
                                  borderRadius: '6px',
                                  cursor: 'pointer'
                                }}
                                title="Chỉnh sửa thông tin món"
                              >
                                ✏️ Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteService(s.id, s.name)}
                                style={{
                                  backgroundColor: '#ef4444',
                                  color: 'white',
                                  border: 'none',
                                  padding: '4px 8px',
                                  fontSize: '11px',
                                  borderRadius: '6px',
                                  cursor: 'pointer'
                                }}
                                title="Xóa món"
                              >
                                🗑️ Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* FORM THÊM MÓN VÀO QUẦY (LỰA CHỌN [A]) */}
              <div className="panel-card">
                <h3 className="panel-title">➕ Thêm Món Vào Quầy</h3>
                <p style={{ fontSize: '12px', color: '#64748b', margin: '4px 0 14px 0' }}>
                  Admin tự do đặt tên, giá và đơn vị tính tùy mặt hàng
                </p>

                <form onSubmit={handleCreateService}>
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Tên món / dịch vụ:</label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Áo bib, Nước suối, Thuê trọng tài..."
                      value={serviceForm.name}
                      onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Phân loại danh mục:</label>
                    <select
                      value={serviceForm.category}
                      onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}
                    >
                      <option value="rental">🎽 Dụng Cụ Cho Thuê (Áo bib, bóng...)</option>
                      <option value="fnb">🥤 Ăn Uống & Giải Khát (Nước, mì, snack...)</option>
                      <option value="medical">🩹 Y Tế & Phục Hồi (Băng keo, xịt lạnh...)</option>
                      <option value="event">🏆 Nhân Sự & Giải Đấu (Trọng tài, Livestream...)</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Đơn giá (VNĐ):</label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={1000}
                      placeholder="Ví dụ: 15000, 30000, 250000..."
                      value={serviceForm.price}
                      onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: '16px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Đơn vị tính:</label>
                    <input
                      type="text"
                      required
                      placeholder="chai, lon, bộ/trận, quả/trận, cuộn, trận, giờ, giải..."
                      value={serviceForm.unit}
                      onChange={(e) => setServiceForm({ ...serviceForm, unit: e.target.value })}
                    />
                  </div>

                  <button type="submit" className="btn-action-primary" style={{ width: '100%', padding: '10px' }}>
                    💾 Lưu Dịch Vụ Mới
                  </button>
                </form>
              </div>
            </div>

            {/* MODAL CHỈNH SỬA DỊCH VỤ (LỰA CHỌN [C]) */}
            {editingService && (
              <div className="modal-overlay" style={{ zIndex: 9999 }}>
                <div className="modal-box" style={{ maxWidth: '440px' }}>
                  <div className="modal-header">
                    <h3 style={{ margin: 0, color: '#064e3b' }}>✏️ Chỉnh Sửa Dịch Vụ</h3>
                    <button className="btn-close" onClick={() => setEditingService(null)}>&times;</button>
                  </div>

                  <form onSubmit={handleUpdateServiceSubmit}>
                    <div className="form-group" style={{ marginBottom: '12px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Tên món / dịch vụ:</label>
                      <input
                        type="text"
                        required
                        value={editServiceForm.name}
                        onChange={(e) => setEditServiceForm({ ...editServiceForm, name: e.target.value })}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: '12px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Phân loại:</label>
                      <select
                        value={editServiceForm.category}
                        onChange={(e) => setEditServiceForm({ ...editServiceForm, category: e.target.value })}
                      >
                        <option value="rental">🎽 Dụng Cụ Cho Thuê (Áo bib, bóng...)</option>
                        <option value="fnb">🥤 Ăn Uống & Giải Khát (Nước, mì, snack...)</option>
                        <option value="medical">🩹 Y Tế & Phục Hồi (Băng keo, xịt lạnh...)</option>
                        <option value="event">🏆 Nhân Sự & Giải Đấu (Trọng tài, Livestream...)</option>
                      </select>
                    </div>

                    <div className="form-group" style={{ marginBottom: '12px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Đơn giá (VNĐ):</label>
                      <input
                        type="number"
                        required
                        min={0}
                        step={1000}
                        value={editServiceForm.price}
                        onChange={(e) => setEditServiceForm({ ...editServiceForm, price: e.target.value })}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: '14px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Đơn vị tính:</label>
                      <input
                        type="text"
                        required
                        value={editServiceForm.unit}
                        onChange={(e) => setEditServiceForm({ ...editServiceForm, unit: e.target.value })}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: '18px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Trạng thái hoạt động:</label>
                      <select
                        value={String(editServiceForm.is_active ?? 1)}
                        onChange={(e) => setEditServiceForm({ ...editServiceForm, is_active: Number(e.target.value) })}
                      >
                        <option value="1">🟢 Đang Bán (Hiển thị tại quầy & web)</option>
                        <option value="0">⏸️ Tạm Ngưng (Ẩn khỏi quầy khi hết hàng)</option>
                      </select>
                    </div>

                    <div className="modal-actions">
                      <button type="button" className="btn-secondary" onClick={() => setEditingService(null)}>
                        Hủy
                      </button>
                      <button type="submit" className="btn-action-primary">
                        💾 Lưu Cập Nhật
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: REVIEWS (QUẢN LÝ ĐÁNH GIÁ & GÓP Ý TỪ KHÁCH HÀNG) */}
        {activeTab === 'reviews' && (
          <div>
            {/* THỐNG KÊ ĐÁNH GIÁ */}
            <div className="stats-grid">
              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#fefce8', color: '#b45309' }}>⭐</div>
                <div>
                  <div className="stat-label">Điểm Sao Trung Bình</div>
                  <div className="stat-num">
                    {reviewsList.length > 0
                      ? (reviewsList.reduce((acc, r) => acc + Number(r.rating), 0) / reviewsList.length).toFixed(1)
                      : '5.0'} / 5.0
                  </div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>💬</div>
                <div>
                  <div className="stat-label">Tổng Lượt Đánh Giá</div>
                  <div className="stat-num">{reviewsList.length}</div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>🌟</div>
                <div>
                  <div className="stat-label">Đánh Giá Tuyệt Đối (5★)</div>
                  <div className="stat-num">
                    {reviewsList.filter(r => Number(r.rating) === 5).length}
                  </div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>⚠️</div>
                <div>
                  <div className="stat-label">Cần Cải Thiện (≤3★)</div>
                  <div className="stat-num">
                    {reviewsList.filter(r => Number(r.rating) <= 3).length}
                  </div>
                </div>
              </div>
            </div>

            {/* BẢNG QUẢN LÝ ĐÁNH GIÁ */}
            <div className="panel-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>⭐ Danh Sách Đánh Giá & Góp Ý</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    Theo dõi phản hồi chất lượng mặt sân, hệ thống đèn và dịch vụ từ khách hàng
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#475569' }}>Lọc theo sân:</span>
                  <select
                    value={reviewFilterPitch}
                    onChange={(e) => setReviewFilterPitch(e.target.value)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      fontWeight: '600',
                      color: '#064e3b',
                      background: '#f0fdf4'
                    }}
                  >
                    <option value="all">🌐 Tất cả các sân ({reviewsList.length})</option>
                    {pitches.map(p => {
                      const count = reviewsList.filter(r => Number(r.pitch_id) === Number(p.id)).length;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({count} đánh giá)
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    onClick={fetchReviews}
                    className="btn-secondary"
                    style={{ padding: '7px 12px', fontSize: '13px', borderRadius: '8px' }}
                    title="Tải lại danh sách đánh giá mới nhất"
                  >
                    🔄 Làm mới
                  </button>
                </div>
              </div>

              {reviewsLoading ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#059669' }}>
                  Đang tải danh sách đánh giá...
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th style={{ width: '50px' }}>Mã</th>
                        <th style={{ minWidth: '110px' }}>Sân Bóng</th>
                        <th style={{ minWidth: '150px' }}>Khách Hàng</th>
                        <th style={{ minWidth: '120px' }}>Điểm Sao</th>
                        <th>Nội Dung Nhận Xét & Góp Ý</th>
                        <th style={{ minWidth: '130px' }}>Thời Gian</th>
                        <th style={{ width: '90px', textAlign: 'center' }}>Thao Tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const filtered = reviewFilterPitch === 'all'
                          ? reviewsList
                          : reviewsList.filter(r => String(r.pitch_id) === String(reviewFilterPitch));

                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#94a3b8' }}>
                                Chưa có nhận xét hay góp ý nào phù hợp với bộ lọc.
                              </td>
                            </tr>
                          );
                        }

                        return filtered.map(rev => (
                          <tr key={rev.id}>
                            <td style={{ fontWeight: 'bold', color: '#64748b' }}>#{rev.id}</td>
                            <td>
                              <span style={{
                                fontWeight: 'bold',
                                color: '#064e3b',
                                background: '#ecfdf5',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '12px'
                              }}>
                                ⚽ {rev.pitch_name}
                              </span>
                            </td>
                            <td>
                              <div style={{ fontWeight: 'bold', color: '#1e293b' }}>{rev.customer_name}</div>
                              {rev.customer_phone && (
                                <div style={{ fontSize: '11px', color: '#64748b' }}>📞 {rev.customer_phone}</div>
                              )}
                            </td>
                            <td>
                              <span style={{ color: '#f59e0b', fontSize: '15px', letterSpacing: '1px' }}>
                                {'★'.repeat(rev.rating)}
                                {'☆'.repeat(5 - rev.rating)}
                              </span>
                              <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#b45309', marginLeft: '4px' }}>
                                ({rev.rating}★)
                              </span>
                            </td>
                            <td>
                              <div style={{ fontSize: '13px', color: '#334155', lineHeight: '1.5' }}>
                                {rev.comment ? rev.comment : <i style={{ color: '#94a3b8' }}>(Không có nhận xét chi tiết)</i>}
                              </div>
                            </td>
                            <td style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                              {rev.created_at_formatted || 'Gần đây'}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteReview(rev.id, rev.customer_name)}
                                style={{
                                  backgroundColor: '#ef4444',
                                  color: 'white',
                                  padding: '5px 10px',
                                  fontSize: '11px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  cursor: 'pointer',
                                  fontWeight: '600'
                                }}
                                title="Xóa đánh giá vi phạm hoặc spam"
                              >
                                🗑️ Xóa
                              </button>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: QUẢN LÝ GHÉP TRẬN (MATCHMAKING CMS) */}
        {activeTab === 'matchmaking' && (
          <div>
            {/* THỐNG KÊ KÈO GHÉP TRẬN */}
            <div className="stats-grid">
              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#eff6ff', color: '#1d4ed8' }}>🤝</div>
                <div>
                  <div className="stat-label">Tổng Bài Đăng Ghép Trận</div>
                  <div className="stat-num">{matchPosts.length}</div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>🟢</div>
                <div>
                  <div className="stat-label">Đang Mở Tìm Đối</div>
                  <div className="stat-num">{matchPosts.filter(p => p.status === 'open').length}</div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}>🔒</div>
                <div>
                  <div className="stat-label">Đã Ghép / Đã Đóng</div>
                  <div className="stat-num">{matchPosts.filter(p => p.status === 'matched').length}</div>
                </div>
              </div>

              <div className="stat-box">
                <div className="stat-icon" style={{ background: '#fee2e2', color: '#dc2626' }}>⏳</div>
                <div>
                  <div className="stat-label">Đã Hết Hạn / Quá Giờ</div>
                  <div className="stat-num">{matchPosts.filter(p => p.status === 'expired').length}</div>
                </div>
              </div>
            </div>

            {/* BẢNG ĐIỀU HÀNH & BỘ LỌC CMS */}
            <div className="panel-card" style={{ marginTop: '20px', padding: '20px 24px', background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                <h3 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span>🤝 Bảng Điều Hành Ghép Trận & Kiểm Duyệt Kèo</span>
                </h3>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="🔍 Tìm theo tên sân, người đăng, SĐT..."
                    value={matchSearchTerm}
                    onChange={(e) => setMatchSearchTerm(e.target.value)}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '240px' }}
                  />

                  <select
                    value={matchFilterType}
                    onChange={(e) => setMatchFilterType(e.target.value)}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  >
                    <option value="all">Tất cả hình thức</option>
                    <option value="team_vs_team">⚽ Đội vs Đội</option>
                    <option value="need_players">🏃 Tuyển quân</option>
                  </select>

                  <select
                    value={matchFilterStatus}
                    onChange={(e) => setMatchFilterStatus(e.target.value)}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="open">🟢 Đang tìm đối</option>
                    <option value="matched">🔒 Đã tìm thấy</option>
                    <option value="expired">⏳ Hết hạn</option>
                  </select>

                  <button
                    type="button"
                    onClick={fetchMatchPosts}
                    className="btn-secondary"
                    style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold' }}
                  >
                    🔄 Làm mới
                  </button>
                </div>
              </div>

              {(() => {
                const filtered = matchPosts.filter((p) => {
                  if (matchFilterType !== 'all' && p.post_type !== matchFilterType) return false;
                  if (matchFilterStatus !== 'all' && p.status !== matchFilterStatus) return false;
                  if (matchSearchTerm.trim()) {
                    const term = matchSearchTerm.toLowerCase();
                    const matchName = (p.contact_name || '').toLowerCase().includes(term);
                    const matchPhone = (p.contact_phone || '').toLowerCase().includes(term);
                    const matchPitch = (p.pitch_name || '').toLowerCase().includes(term);
                    const matchTitle = (p.title || '').toLowerCase().includes(term);
                    if (!matchName && !matchPhone && !matchPitch && !matchTitle) return false;
                  }
                  return true;
                });

                if (matchLoading) {
                  return <div style={{ textAlign: 'center', padding: '30px', color: '#059669' }}>Đang tải danh sách bài đăng ghép trận...</div>;
                }

                if (filtered.length === 0) {
                  return (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b', background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                      Không có bài đăng ghép trận nào phù hợp với bộ lọc.
                    </div>
                  );
                }

                return (
                  <div className="table-responsive" style={{ width: '100%', overflowX: 'auto' }}>
                    <table
                      className="custom-table"
                      style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', minWidth: '960px' }}
                    >
                      <colgroup>
                        <col style={{ width: '22%' }} />
                        <col style={{ width: '21%' }} />
                        <col style={{ width: '16%' }} />
                        <col style={{ width: '18%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '12%' }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th style={{ textAlign: 'left', padding: '12px 10px' }}>Mã / Kèo</th>
                          <th style={{ textAlign: 'left', padding: '12px 10px' }}>Địa Điểm & Bản Đồ</th>
                          <th style={{ textAlign: 'left', padding: '12px 10px' }}>Kèo Cưa Tiền & Trình Độ</th>
                          <th style={{ textAlign: 'left', padding: '12px 10px' }}>Thông Tin Liên Hệ</th>
                          <th style={{ textAlign: 'center', padding: '12px 10px' }}>Trạng Thái</th>
                          <th style={{ textAlign: 'center', padding: '12px 10px' }}>Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((p) => {
                          const ggMaps = p.google_maps_url || (p.latitude && p.longitude ? `https://www.google.com/maps?q=${p.latitude},${p.longitude}` : null);
                          const shareMap = {
                            '50_50': 'Chia đôi (50/50)',
                            'loser_pays_all': 'Thua trả 100%',
                            'loser_pays_more': 'Thua chịu hơn (60/40)',
                            'host_free': 'Chủ sân bao 100%',
                            'per_person': 'Chia đầu người',
                            'free': 'Miễn phí'
                          };
                          const skillMap = {
                            'fun': 'Vui vẻ / Dưỡng sinh',
                            'medium': 'Trung bình',
                            'good': 'Khá',
                            'pro': 'Bán chuyên / Phủi'
                          };
                          return (
                            <tr key={p.id}>
                              <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '12px 10px', wordBreak: 'break-word' }}>
                                <div style={{ fontWeight: '700', color: '#0f172a', lineHeight: '1.35' }}>#{p.id} - {p.title || 'Tìm kèo giao hữu'}</div>
                                <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                                  <span style={{
                                    background: p.post_type === 'team_vs_team' ? '#dbeafe' : '#fef3c7',
                                    color: p.post_type === 'team_vs_team' ? '#1e40af' : '#92400e',
                                    fontSize: '11px',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    fontWeight: '700',
                                    whiteSpace: 'nowrap'
                                  }}>
                                    {p.post_type === 'team_vs_team' ? '⚽ Đội vs Đội' : '🏃 Tuyển quân'}
                                  </span>
                                  <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                                    🏟️ {p.pitch_type || 'Sân 5'}
                                  </span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '12px 10px', wordBreak: 'break-word' }}>
                                <div style={{ fontWeight: '600', color: '#334155', lineHeight: '1.35' }}>{p.pitch_address || p.pitch_name}</div>
                                {ggMaps && (
                                  <a href={ggMaps} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: '4px', fontSize: '11px', color: '#2563eb', fontWeight: '700' }}>
                                    🗺️ Mở Google Maps
                                  </a>
                                )}
                              </td>
                              <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '12px 10px', wordBreak: 'break-word' }}>
                                <div style={{ color: '#047857', fontWeight: '700', fontSize: '12px' }}>💰 {shareMap[p.price_share_type] || p.price_share_type || 'Chia đôi (50/50)'}</div>
                                <div style={{ color: '#1d4ed8', fontSize: '12px', marginTop: '2px' }}>🏅 {skillMap[p.skill_level] || p.skill_level || 'Vui vẻ'}</div>
                                {p.positions_needed && (
                                  <div style={{ color: '#b45309', fontSize: '11px', marginTop: '2px' }}>🎯 Cần: {p.positions_needed}</div>
                                )}
                              </td>
                              <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '12px 10px', wordBreak: 'break-word' }}>
                                <div style={{ fontWeight: '700', color: '#0f172a' }}>👤 {p.contact_name}</div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px', alignItems: 'center' }}>
                                  <a href={`tel:${p.contact_phone}`} style={{ color: '#059669', fontWeight: '700', textDecoration: 'none', fontSize: '12px', whiteSpace: 'nowrap' }}>
                                    📞 {p.contact_phone}
                                  </a>
                                  {(p.zalo_link || p.contact_phone) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const zPhone = (p.zalo_link || p.contact_phone).trim();
                                        navigator.clipboard.writeText(zPhone);
                                        showAlert({ title: 'Đã Sao Chép', message: `Đã sao chép số Zalo: ${zPhone}`, type: 'success' });
                                      }}
                                      style={{
                                        background: '#eff6ff',
                                        color: '#0068ff',
                                        border: '1px solid #bfdbfe',
                                        borderRadius: '4px',
                                        padding: '2px 6px',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title="Bấm để sao chép số Zalo"
                                    >
                                      📋 Zalo: {p.zalo_link || p.contact_phone}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '12px 8px' }}>
                                {p.status === 'matched' ? (
                                  <span style={{ display: 'inline-block', background: '#f1f5f9', color: '#475569', fontSize: '11px', padding: '4px 8px', borderRadius: '4px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                                    🔒 Đã Chốt
                                  </span>
                                ) : p.status === 'expired' ? (
                                  <span style={{ display: 'inline-block', background: '#fee2e2', color: '#991b1b', fontSize: '11px', padding: '4px 8px', borderRadius: '4px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                                    ⏳ Hết Hạn
                                  </span>
                                ) : (
                                  <span style={{ display: 'inline-block', background: '#dcfce7', color: '#166534', fontSize: '11px', padding: '4px 8px', borderRadius: '4px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                                    🟢 Đang Mở
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '12px 8px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center', justifyContent: 'center' }}>
                                  {p.status === 'open' && (
                                    <button
                                      type="button"
                                      onClick={() => handleAdminCloseMatchPost(p.id)}
                                      style={{
                                        width: '100%',
                                        maxWidth: '96px',
                                        background: '#fef3c7',
                                        color: '#92400e',
                                        border: '1px solid #fde68a',
                                        padding: '4px 8px',
                                        borderRadius: '4px',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title="Khóa bài đăng khi đã tìm thấy đối"
                                    >
                                      🔒 Khóa Kèo
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleAdminDeleteMatchPost(p.id)}
                                    style={{
                                      width: '100%',
                                      maxWidth: '96px',
                                      background: '#fee2e2',
                                      color: '#dc2626',
                                      border: '1px solid #fecaca',
                                      padding: '4px 8px',
                                      borderRadius: '4px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer',
                                      whiteSpace: 'nowrap'
                                    }}
                                    title="Xóa vĩnh viễn bài đăng vi phạm"
                                  >
                                    🗑️ Xóa
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 8: CẤU HÌNH THANH TOÁN & MÃ QR */}
        {activeTab === 'payment' && (
          <div className="panel-card" style={{ padding: '24px', background: '#ffffff', borderRadius: '4px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: '#0f172a', fontSize: '18px' }}>
                  <span>💳 Cấu Hình Thanh Toán & Mã QR Động</span>
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Thiết lập tài khoản nhận tiền, mã QR và hướng dẫn chuyển khoản. Giao diện khách hàng được bảo mật, <b>không hiển thị tên ngân hàng cụ thể</b>.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchPaymentSettings}
                className="btn-secondary"
                style={{ padding: '8px 16px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' }}
              >
                🔄 Tải Lại Cấu Hình
              </button>
            </div>

            {loadingPayment ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#059669', fontWeight: 'bold' }}>
                ⏳ Đang tải thông tin cấu hình...
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.2fr) minmax(300px, 0.8fr)', gap: '28px', alignItems: 'start' }}>
                {/* CỘT TRÁI: FORM CẤU HÌNH */}
                <form onSubmit={handleSavePaymentSettings} style={{ background: '#f8fafc', padding: '20px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: '15px', color: '#1e293b', fontWeight: 'bold' }}>
                    ⚙️ Thông Tin Tài Khoản Thụ Hưởng
                  </h4>

                  {/* HUY HIỆU TRẠNG THÁI ẢNH QR CHỦ SÂN */}
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '4px',
                    marginBottom: '16px',
                    background: paymentForm.qr_image_url ? '#f0fdf4' : '#fffbeb',
                    border: paymentForm.qr_image_url ? '1.5px solid #bbf7d0' : '1.5px solid #fde68a',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}>
                    <span style={{ fontSize: '22px' }}>{paymentForm.qr_image_url ? '🖼️' : '⚠️'}</span>
                    <div style={{ fontSize: '12px', lineHeight: '1.5' }}>
                      <strong style={{ color: paymentForm.qr_image_url ? '#166534' : '#92400e', display: 'block', fontSize: '13px' }}>
                        {paymentForm.qr_image_url
                          ? 'Đang Sử Dụng: Ảnh Mã QR Của Chủ Sân'
                          : 'Chưa Tải Ảnh Mã QR Của Chủ Sân'}
                      </strong>
                      <span style={{ color: '#475569' }}>
                        {paymentForm.qr_image_url
                          ? 'Khách hàng quét ảnh QR này để chuyển tiền và ghi số điện thoại đặt sân vào nội dung chuyển khoản.'
                          : 'Vui lòng tải lên ảnh mã QR tài khoản của chủ sân để hiển thị cho khách hàng trên Web và Mobile App.'}
                      </span>
                    </div>
                  </div>

                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      Chủ Tài Khoản (Tên Người Thụ Hưởng) <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      value={paymentForm.account_name}
                      onChange={(e) => setPaymentForm({ ...paymentForm, account_name: e.target.value })}
                      placeholder="VD: UNILAND SPORT PARK hoặc NGUYEN VAN A"
                      required
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', textTransform: 'uppercase' }}
                    />
                    <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      Tên người nhận tiền hiển thị trên hóa đơn và vé điện tử của khách hàng.
                    </small>
                  </div>

                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      Số Tài Khoản Nhận Tiền <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      value={paymentForm.account_number}
                      onChange={(e) => setPaymentForm({ ...paymentForm, account_number: e.target.value })}
                      placeholder="VD: 0987654321 hoặc 1903..."
                      required
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: 'bold', letterSpacing: '0.5px' }}
                    />
                  </div>

                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      📝 Mẫu Nội Dung Chuyển Khoản Gợi Ý Cho Khách
                    </label>
                    <input
                      type="text"
                      value={paymentForm.content_template}
                      onChange={(e) => setPaymentForm({ ...paymentForm, content_template: e.target.value })}
                      placeholder="Mặc định: {phone}"
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '600' }}
                    />
                    <small style={{ color: '#047857', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      💡 Hệ thống hiển thị sẵn nội dung này kèm nút Sao chép để khách dán khi chuyển tiền. Dùng <b>{'{phone}'}</b> cho số điện thoại khách (mặc định) hoặc <b>{'{id}'}</b> cho mã đơn.
                    </small>
                  </div>

                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      Ngân Hàng Thụ Hưởng (Lưu Nội Bộ)
                    </label>
                    <select
                      value={paymentForm.bank_code}
                      onChange={(e) => setPaymentForm({ ...paymentForm, bank_code: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    >
                      <option value="MB">MBBank (Quân Đội)</option>
                      <option value="ICB">VietinBank (Công Thương)</option>
                      <option value="VCB">Vietcombank (Ngoại Thương)</option>
                      <option value="TCB">Techcombank (Kỹ Thương)</option>
                      <option value="VPB">VPBank (Thịnh Vượng)</option>
                      <option value="ACB">ACB (Á Châu)</option>
                      <option value="TPB">TPBank (Tiên Phong)</option>
                      <option value="BIDV">BIDV (Đầu Tư & Phát Triển)</option>
                      <option value="STB">Sacombank (Sài Gòn Thương Tín)</option>
                      <option value="VIB">VIB (Quốc Tế)</option>
                    </select>
                    <small style={{ color: '#059669', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      🔒 Thông tin lưu nội bộ quản trị; khách hàng quét trực tiếp ảnh mã QR do chủ sân tải lên.
                    </small>
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      Hình Ảnh Mã QR Của Chủ Sân <span style={{ color: '#ef4444' }}>*</span>
                    </label>

                    {/* KHUNG TẢI ẢNH TỪ MÁY HOẶC NHẬP LINK */}
                    <div style={{ background: '#ffffff', padding: '14px', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px' }}>
                        <label style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: '#059669',
                          color: '#ffffff',
                          padding: '8px 14px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 'bold',
                          boxShadow: '0 1px 3px rgba(5, 150, 105, 0.2)'
                        }}>
                          <span>📁 Chọn File Ảnh QR Từ Máy Tính</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleQrFileUpload}
                            style={{ display: 'none' }}
                          />
                        </label>

                        {paymentForm.qr_image_url && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentForm(prev => ({ ...prev, qr_image_url: '' }));
                              showAlert({ title: 'Đã xóa ảnh QR', message: 'Vui lòng tải lên ảnh mã QR mới của chủ sân.', type: 'info' });
                            }}
                            style={{
                              background: '#fee2e2',
                              color: '#dc2626',
                              border: '1px solid #fecaca',
                              padding: '7px 12px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              fontWeight: 'bold',
                              cursor: 'pointer'
                            }}
                            title="Xóa ảnh mã QR hiện tại"
                          >
                            ❌ Xóa Ảnh QR
                          </button>
                        )}
                      </div>

                      <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px' }}>
                        Hoặc dán liên kết (URL) hình ảnh mã QR online nếu bạn có link ảnh:
                      </div>

                      <input
                        type="text"
                        value={paymentForm.qr_image_url?.startsWith('data:') ? 'Ảnh đã tải lên từ máy tính (Đang sử dụng)' : (paymentForm.qr_image_url || '')}
                        disabled={paymentForm.qr_image_url?.startsWith('data:')}
                        onChange={(e) => setPaymentForm({ ...paymentForm, qr_image_url: e.target.value })}
                        placeholder="https://... hoặc bấm nút Chọn ảnh từ máy tính ở trên"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px', background: paymentForm.qr_image_url?.startsWith('data:') ? '#f1f5f9' : '#ffffff' }}
                      />
                    </div>

                    <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '6px' }}>
                      💡 <b>Lưu ý:</b> Hệ thống hiển thị đúng ảnh mã QR chủ sân tải lên để khách quét và tự nhập số điện thoại vào nội dung chuyển tiền.
                    </small>
                  </div>

                  <div style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
                      Lời Dặn / Hướng Dẫn Thanh Toán Cho Khách
                    </label>
                    <textarea
                      rows="3"
                      value={paymentForm.instructions}
                      onChange={(e) => setPaymentForm({ ...paymentForm, instructions: e.target.value })}
                      placeholder="VD: Mở ứng dụng Ngân hàng hoặc Ví điện tử quét mã QR của chủ sân và ghi số điện thoại đặt sân vào nội dung chuyển khoản."
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '11px',
                      borderRadius: '4px',
                      fontSize: '13px',
                      fontWeight: '700',
                      background: '#059669',
                      border: '1px solid #047857',
                      color: 'white',
                      cursor: savingPayment ? 'not-allowed' : 'pointer',
                      boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)'
                    }}
                  >
                    {savingPayment ? '⏳ Đang Lưu...' : '💾 Lưu Cấu Hình Thanh Toán'}
                  </button>
                </form>

                {/* CỘT PHẢI: LIVE PREVIEW KHÁCH HÀNG */}
                <div style={{ background: '#ffffff', padding: '20px', borderRadius: '4px', border: '1px solid #e2e8f0', borderTop: '3px solid #059669', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#0A3D24' }}>
                      👁️ Xem Trước Giao Diện Khách Hàng
                    </span>
                    <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: '11px', padding: '2px 8px', borderRadius: '2px', fontWeight: 'bold' }}>
                      🔒 Không Lộ Tên Ngân Hàng
                    </span>
                  </div>

                  <div style={{ textAlign: 'center', marginBottom: '14px' }}>
                    <div style={{ display: 'inline-block', padding: '10px', background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                      {paymentForm.qr_image_url && paymentForm.qr_image_url.trim() ? (
                        <img
                          src={paymentForm.qr_image_url.trim()}
                          alt="QR Preview"
                          style={{ maxWidth: '200px', width: '100%', height: 'auto', display: 'block', borderRadius: '2px' }}
                        />
                      ) : (
                        <div style={{ width: '200px', padding: '24px 12px', color: '#64748b', fontSize: '12px', lineHeight: '1.5' }}>
                          <div style={{ fontSize: '26px', marginBottom: '6px' }}>🖼️</div>
                          Chưa có ảnh QR chủ sân. Hãy chọn ảnh ở cột bên trái để xem trước.
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ background: '#f0fdf4', padding: '10px 12px', borderRadius: '4px', fontSize: '11px', color: '#166534', marginBottom: '14px', border: '1px solid #bbf7d0' }}>
                    💡 <b>Hướng dẫn:</b> {paymentForm.instructions || 'Mở ứng dụng Ngân hàng hoặc Ví điện tử quét mã QR của chủ sân và ghi số điện thoại đặt sân vào nội dung chuyển khoản.'}
                  </div>

                  <div style={{ background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0', padding: '12px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                      <strong style={{ color: '#0f172a' }}>{paymentForm.account_name || 'UNILAND SPORT PARK'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: '#64748b' }}>Số tài khoản:</span>
                      <strong style={{ color: '#047857' }}>{paymentForm.account_number || '0987654321'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: '#64748b' }}>Số tiền (Ví dụ):</span>
                      <strong style={{ color: '#dc2626' }}>350.000 đ</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Nội dung chuyển (SĐT):</span>
                      <strong style={{ color: '#2563eb' }}>
                        {(paymentForm.content_template || '{phone}')
                          .replace(/\{phone\}/gi, '0987654321')
                          .replace(/\{id\}/gi, '105')}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 9: QUẢN LÝ TÀI KHOẢN KHÁCH HÀNG (KHÓA, XÓA, LOẠI HỘI VIÊN) */}
        {activeTab === 'customers' && (
          <div>
            {/* 4 THẺ KPI KHÁCH HÀNG */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
              <div className="panel-card" style={{ padding: '16px', borderTop: '3px solid #059669' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tổng Khách Hàng</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#0f172a', marginTop: '4px' }}>{customersList.length}</div>
              </div>
              <div className="panel-card" style={{ padding: '16px', borderTop: '3px solid #10b981' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang Hoạt Động</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#059669', marginTop: '4px' }}>
                  {customersList.filter(c => Number(c.is_active) === 1).length}
                </div>
              </div>
              <div className="panel-card" style={{ padding: '16px', borderTop: '3px solid #dc2626' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang Bị Khóa</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#dc2626', marginTop: '4px' }}>
                  {customersList.filter(c => Number(c.is_active) !== 1).length}
                </div>
              </div>
              <div className="panel-card" style={{ padding: '16px', borderTop: '3px solid #d97706' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Hội Viên Vàng / VIP</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#b45309', marginTop: '4px' }}>
                  {customersList.filter(c => c.membership_tier === 'gold' || c.membership_tier === 'vip').length}
                </div>
              </div>
            </div>

            {/* PANEL CẤU HÌNH QUY TẮC HỘI VIÊN 4 BẬC (ST-22) */}
            <div className="panel-card" style={{ padding: '20px 24px', background: '#ffffff', borderRadius: '4px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>⚙️ Cấu Hình Quy Tắc Hội Viên 4 Bậc (Chi Tiêu, Thời Hạn & Giữ Hạng)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                    Tính theo Tổng chi tiêu (Tiền sân + Dịch vụ). Khi tới ngày hết hạn: đủ chỉ tiêu giữ hạng → tự gia hạn chu kỳ mới; chưa đủ → tự hạ 1 bậc liền kề.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleRecalculateMemberships}
                    disabled={tiersRecalculating}
                    className="btn-secondary"
                    style={{ padding: '8px 14px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}
                  >
                    {tiersRecalculating ? 'Đang đồng bộ...' : '🔄 Đồng Bộ Hạng Khách Hàng'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveMembershipTiers}
                    disabled={tiersSaving}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '700',
                      background: '#059669',
                      color: '#ffffff',
                      border: 'none',
                      cursor: tiersSaving ? 'not-allowed' : 'pointer',
                      opacity: tiersSaving ? 0.6 : 1
                    }}
                  >
                    {tiersSaving ? 'Đang lưu...' : '💾 Lưu Cấu Hình Quy Tắc'}
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                {membershipTiers.map((tier) => {
                  const isStandard = tier.tier_key === 'standard';
                  const accentMap = {
                    standard: { border: '#10b981', badgeBg: '#ecfdf5', badgeColor: '#047857', icon: '🟢' },
                    silver: { border: '#64748b', badgeBg: '#f1f5f9', badgeColor: '#334155', icon: '🥈' },
                    gold: { border: '#eab308', badgeBg: '#fefce8', badgeColor: '#a16207', icon: '🥇' },
                    vip: { border: '#d97706', badgeBg: '#fffbeb', badgeColor: '#b45309', icon: '👑' }
                  };
                  const styleCfg = accentMap[tier.tier_key] || accentMap.standard;

                  return (
                    <div
                      key={tier.tier_key}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderTop: `3px solid ${styleCfg.border}`,
                        borderRadius: '4px',
                        padding: '14px',
                        background: '#f8fafc'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '800',
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: '3px',
                          background: styleCfg.badgeBg,
                          color: styleCfg.badgeColor
                        }}>
                          {styleCfg.icon} {tier.tier_key}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#059669' }}>
                          Giảm {Number(tier.discount_percent || 0)}%
                        </span>
                      </div>

                      <div style={{ marginBottom: '8px' }}>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                          Tên hiển thị
                        </label>
                        <input
                          type="text"
                          value={tier.display_name}
                          onChange={(e) => handleTierFieldChange(tier.tier_key, 'display_name', e.target.value)}
                          style={{ width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#fff', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            Lên hạng (VNĐ)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100000"
                            disabled={isStandard}
                            value={isStandard ? 0 : (tier.min_spend ?? 0)}
                            onChange={(e) => handleTierFieldChange(tier.tier_key, 'min_spend', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              borderRadius: '4px',
                              border: '1px solid #cbd5e1',
                              fontSize: '12px',
                              fontWeight: '700',
                              background: isStandard ? '#e2e8f0' : '#fff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            Giữ hạng (VNĐ)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100000"
                            disabled={isStandard}
                            value={isStandard ? 0 : (tier.retain_spend ?? 0)}
                            onChange={(e) => handleTierFieldChange(tier.tier_key, 'retain_spend', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              borderRadius: '4px',
                              border: '1px solid #cbd5e1',
                              fontSize: '12px',
                              fontWeight: '700',
                              color: '#b45309',
                              background: isStandard ? '#e2e8f0' : '#fff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            Thời hạn (Ngày)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={isStandard}
                            value={isStandard ? 0 : (tier.duration_days ?? 90)}
                            onChange={(e) => handleTierFieldChange(tier.tier_key, 'duration_days', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              borderRadius: '4px',
                              border: '1px solid #cbd5e1',
                              fontSize: '12px',
                              fontWeight: '700',
                              background: isStandard ? '#e2e8f0' : '#fff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            % Giảm giá sân
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={tier.discount_percent}
                            onChange={(e) => handleTierFieldChange(tier.tier_key, 'discount_percent', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              borderRadius: '4px',
                              border: '1px solid #cbd5e1',
                              fontSize: '12px',
                              fontWeight: '700',
                              color: '#059669',
                              background: '#fff',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel-card" style={{ padding: '20px 24px', background: '#ffffff', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                <h3 className="panel-title" style={{ margin: 0 }}>👥 Quản Lý Tài Khoản Khách Hàng & Hội Viên</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="🔍 Tìm tên hoặc SĐT khách..."
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    style={{ padding: '6px 12px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px', width: '220px' }}
                  />
                  <select
                    value={customerFilterStatus}
                    onChange={(e) => setCustomerFilterStatus(e.target.value)}
                    style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="active">🟢 Đang hoạt động</option>
                    <option value="locked">🔒 Đang bị khóa</option>
                  </select>
                  <select
                    value={customerFilterTier}
                    onChange={(e) => setCustomerFilterTier(e.target.value)}
                    style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  >
                    <option value="all">Tất cả hội viên</option>
                    <option value="standard">Thường</option>
                    <option value="silver">🥈 Hội viên Bạc</option>
                    <option value="gold">🥇 Hội viên Vàng</option>
                    <option value="vip">👑 Hội viên VIP</option>
                  </select>
                  <button
                    type="button"
                    onClick={fetchCustomers}
                    className="btn-secondary"
                    style={{ padding: '6px 12px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}
                  >
                    🔄 Làm mới
                  </button>
                </div>
              </div>

              {(() => {
                const filteredCustomers = customersList.filter(c => {
                  const isAct = Number(c.is_active) === 1;
                  if (customerFilterStatus === 'active' && !isAct) return false;
                  if (customerFilterStatus === 'locked' && isAct) return false;
                  if (customerFilterTier !== 'all' && (c.membership_tier || 'standard') !== customerFilterTier) return false;
                  if (customerSearch.trim()) {
                    const q = customerSearch.toLowerCase();
                    if (!(c.full_name || '').toLowerCase().includes(q) && !(c.phone || '').toLowerCase().includes(q)) return false;
                  }
                  return true;
                });

                if (customersLoading) {
                  return <div style={{ textAlign: 'center', padding: '30px', color: '#059669' }}>Đang tải danh sách khách hàng...</div>;
                }

                if (filteredCustomers.length === 0) {
                  return (
                    <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748b', background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                      Không tìm thấy tài khoản khách hàng nào phù hợp.
                    </div>
                  );
                }

                return (
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <table className="custom-table" style={{ width: '100%', minWidth: '860px' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '60px' }}>ID</th>
                          <th>Khách Hàng & SĐT</th>
                          <th style={{ textAlign: 'center', width: '110px' }}>Lượt Đặt</th>
                          <th style={{ textAlign: 'right', width: '140px' }}>Tổng Chi Tiêu</th>
                          <th style={{ width: '170px' }}>Loại Hội Viên</th>
                          <th style={{ textAlign: 'center', width: '130px' }}>Trạng Thái</th>
                          <th style={{ textAlign: 'center', width: '175px' }}>Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustomers.map(c => {
                          const isAct = Number(c.is_active) === 1;
                          const tier = c.membership_tier || 'standard';
                          return (
                            <tr key={c.id} style={{ opacity: isAct ? 1 : 0.72 }}>
                              <td><b>#{c.id}</b></td>
                              <td>
                                <div style={{ fontWeight: '700', color: '#0f172a' }}>{c.full_name}</div>
                                <div style={{ fontSize: '12px', color: '#059669', fontFamily: 'var(--font-mono, monospace)' }}>📞 {c.phone}</div>
                              </td>
                              <td style={{ textAlign: 'center', fontWeight: '700' }}>{Number(c.booking_count || 0)} đơn</td>
                              <td style={{ textAlign: 'right', fontWeight: '700', color: '#047857', fontFamily: 'var(--font-mono, monospace)' }}>
                                {Number(c.total_spent || 0).toLocaleString('vi-VN')} đ
                              </td>
                              <td>
                                <select
                                  value={tier}
                                  onChange={(e) => handleUpdateCustomerMembership(c.id, e.target.value)}
                                  style={{
                                    width: '100%',
                                    padding: '5px 8px',
                                    borderRadius: '4px',
                                    fontSize: '12px',
                                    fontWeight: '700',
                                    border: tier === 'vip' ? '1px solid #d97706' : (tier === 'gold' ? '1px solid #eab308' : '1px solid #cbd5e1'),
                                    backgroundColor: tier === 'vip' ? '#fffbeb' : (tier === 'gold' ? '#fefce8' : '#ffffff'),
                                    color: tier === 'vip' ? '#92400e' : (tier === 'gold' ? '#854d0e' : '#0f172a'),
                                    cursor: 'pointer'
                                  }}
                                >
                                  <option value="standard">Thành viên Thường</option>
                                  <option value="silver">🥈 Hội viên Bạc</option>
                                  <option value="gold">🥇 Hội viên Vàng</option>
                                  <option value="vip">👑 Hội viên VIP</option>
                                </select>
                                {tier !== 'standard' && c.tier_expires_at && (
                                  <div style={{ marginTop: '4px', fontSize: '10px', color: '#475569', lineHeight: 1.35 }}>
                                    <div>
                                      ⏳ Hạn: <b>{new Date(c.tier_expires_at).toLocaleDateString('vi-VN')}</b> ({c.days_remaining ?? 0}d)
                                    </div>
                                    {Number(c.retain_spend || 0) > 0 && (
                                      <div style={{ color: Number(c.cycle_spent || 0) >= Number(c.retain_spend || 0) ? '#059669' : '#b45309', fontWeight: '700' }}>
                                        Giữ hạng: {(Number(c.cycle_spent || 0) / 1000000).toFixed(1)}M / {(Number(c.retain_spend || 0) / 1000000).toFixed(1)}M
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '3px 8px',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  backgroundColor: isAct ? '#ecfdf5' : '#fef2f2',
                                  color: isAct ? '#047857' : '#dc2626',
                                  border: isAct ? '1px solid #a7f3d0' : '1px solid #fecaca'
                                }}>
                                  {isAct ? '🟢 Hoạt động' : '🔒 Đã khóa'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    onClick={() => setResetCustomerPwdModal({ isOpen: true, customer: c })}
                                    style={{
                                      backgroundColor: '#eff6ff',
                                      color: '#1d4ed8',
                                      border: '1px solid #bfdbfe',
                                      padding: '5px 9px',
                                      borderRadius: '4px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer'
                                    }}
                                    title="Đặt lại mật khẩu cho khách hàng này"
                                  >
                                    🔑 Reset MK
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCustomerStatus(c)}
                                    style={{
                                      backgroundColor: isAct ? '#fef3c7' : '#ecfdf5',
                                      color: isAct ? '#92400e' : '#047857',
                                      border: isAct ? '1px solid #fde68a' : '1px solid #a7f3d0',
                                      padding: '5px 9px',
                                      borderRadius: '4px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    {isAct ? '🔒 Khóa' : '🔓 Mở'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomer(c)}
                                    style={{
                                      backgroundColor: '#fee2e2',
                                      color: '#dc2626',
                                      border: '1px solid #fecaca',
                                      padding: '5px 9px',
                                      borderRadius: '4px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    🗑️ Xóa
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      {galleryModal.isOpen && galleryModal.pitch && (
        <div className="modal-overlay" onClick={handleCloseGalleryModal}>
          <div
            className="modal-box"
            style={{ maxWidth: '820px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', color: '#064e3b' }}>
                  🖼️ Thư Viện Ảnh Mô Tả: {galleryModal.pitch.name} ({galleryModal.pitch.type})
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Tải lên hình ảnh các góc sân, khán đài, mặt cỏ nhân tạo để người dùng chiêm ngưỡng
                </p>
              </div>
              <button className="btn-close" onClick={handleCloseGalleryModal}>&times;</button>
            </div>

            {/* DANH SÁCH CÁC ẢNH GÓC SÂN HIỆN CÓ */}
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontSize: '14px', color: '#1e293b' }}>
                  Danh sách ảnh góc sân hiện có ({galleryModal.images.length}):
                </h4>
              </div>

              {galleryModal.loading ? (
                <div style={{ textAlign: 'center', padding: '24px', color: '#059669' }}>
                  Đang tải danh sách ảnh...
                </div>
              ) : galleryModal.images.length === 0 ? (
                <div style={{
                  padding: '24px',
                  background: '#f8fafc',
                  borderRadius: '4px',
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '13px',
                  border: '1px dashed #cbd5e1'
                }}>
                  Chưa có ảnh mô tả nào cho sân này. Hãy chọn file bên dưới để tải lên!
                </div>
              ) : (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: '12px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                  padding: '4px'
                }}>
                  {galleryModal.images.map((img) => (
                    <div
                      key={img.id}
                      style={{
                        position: 'relative',
                        borderRadius: '4px',
                        overflow: 'hidden',
                        border: '1px solid #e2e8f0',
                        background: '#ffffff',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                      }}
                    >
                      <div style={{ height: '130px', background: '#0f172a', overflow: 'hidden' }}>
                        <img
                          src={img.image_url}
                          alt={img.caption || 'Góc sân'}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                      <div style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '130px' }} title={img.caption || 'Góc sân'}>
                          {img.caption || 'Ảnh góc sân'}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePitchImage(img.id)}
                          style={{
                            background: '#fee2e2',
                            color: '#dc2626',
                            border: 'none',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            cursor: 'pointer',
                            fontWeight: 'bold'
                          }}
                          title="Xóa ảnh này khỏi thư viện"
                        >
                          ✕ Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '20px 0' }} />

            {/* FORM TẢI ẢNH MỚI */}
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#064e3b' }}>
                ➕ Tải Thêm Ảnh Góc Sân Mới:
              </h4>

              <form onSubmit={handleAddPitchImage}>
                {/* LỰA CHỌN PHƯƠNG THỨC TẢI */}
                <div style={{ display: 'flex', gap: '16px', marginBottom: '12px' }}>
                  <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="uploadMethod"
                      checked={galleryForm.uploadMethod === 'file'}
                      onChange={() => setGalleryForm({ ...galleryForm, uploadMethod: 'file' })}
                    />
                    📁 Chọn file từ máy tính (Khuyên dùng)
                  </label>
                  <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="uploadMethod"
                      checked={galleryForm.uploadMethod === 'url'}
                      onChange={() => setGalleryForm({ ...galleryForm, uploadMethod: 'url' })}
                    />
                    🔗 Nhập liên kết (URL ảnh trực tuyến)
                  </label>
                </div>

                {galleryForm.uploadMethod === 'file' ? (
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleGalleryFileChange}
                      style={{ padding: '6px' }}
                    />
                  </div>
                ) : (
                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <input
                      type="url"
                      placeholder="https://example.com/anh-goc-san.jpg"
                      value={galleryForm.imageUrl}
                      onChange={(e) => setGalleryForm({ ...galleryForm, imageUrl: e.target.value })}
                      style={{ padding: '8px 12px', width: '100%', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                )}

                {/* XEM TRƯỚC ẢNH NẾU CÓ */}
                {(galleryForm.imagePreview || (galleryForm.uploadMethod === 'url' && galleryForm.imageUrl)) && (
                  <div style={{ marginBottom: '12px', textAlign: 'center' }}>
                    <img
                      src={galleryForm.imagePreview || galleryForm.imageUrl}
                      alt="Xem trước"
                      style={{ maxHeight: '110px', borderRadius: '8px', border: '1px solid #cbd5e1', objectFit: 'cover' }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  </div>
                )}

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '4px' }}>
                    Ghi chú góc chụp (Caption):
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Góc nhìn từ khung thành A, Khán đài có mái che, Mặt cỏ ban đêm..."
                    value={galleryForm.caption}
                    onChange={(e) => setGalleryForm({ ...galleryForm, caption: e.target.value })}
                    style={{ padding: '8px 12px', width: '100%', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleCloseGalleryModal}
                    className="btn-secondary"
                    style={{ padding: '8px 16px', fontSize: '13px' }}
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={galleryUploading}
                    className="btn-action-primary"
                    style={{ padding: '8px 20px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    {galleryUploading ? 'Đang tải lên...' : '🚀 Tải Lên Thư Viện'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT ĐƠN CHO ADMIN */}
      {detailModal.isOpen && detailModal.bookingData && (
        <div className="modal-overlay" onClick={() => setDetailModal({ ...detailModal, isOpen: false })}>
          <div className="modal-box modal-box--wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>📋 Chi Tiết Đơn Đặt Sân #{detailModal.bookingId}</h3>
              <button className="btn-close" onClick={() => setDetailModal({ ...detailModal, isOpen: false })}>&times;</button>
            </div>

            <div className="modal-two-col">
              {/* CỘT TRÁI: THÔNG TIN ĐƠN & MÃ QR */}
              <div>
                <div className="modal-section-card" style={{ fontSize: '13px', lineHeight: '1.85' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                    📋 Thông Tin Đơn Đặt Sân
                  </div>
                  <div>Khách hàng: <b>{detailModal.bookingData.customer_name}</b> ({detailModal.bookingData.customer_phone})</div>
                  <div>Sân: <b>{detailModal.bookingData.pitch_name}</b> ({detailModal.bookingData.pitch_type})</div>
                  <div>Ngày đá: <b>{detailModal.bookingData.booking_date}</b></div>
                  <div>Khung giờ: <b style={{ color: '#059669' }}>{detailModal.bookingData.start_time?.slice(0, 5)} &rarr; {detailModal.bookingData.end_time?.slice(0, 5)}</b></div>
                  <div>Tiền sân: <b style={{ color: '#059669' }}>{Number(detailModal.bookingData.total_price).toLocaleString('vi-VN')} đ</b></div>
                  <div>Trạng thái: <b style={{ textTransform: 'uppercase' }}>{detailModal.bookingData.status}</b></div>
                  <div>Thanh toán: <b style={{ textTransform: 'uppercase' }}>{detailModal.bookingData.payment_status}</b></div>
                  {detailModal.bookingData.note && (
                    <div style={{ whiteSpace: 'pre-line', color: '#475569', marginTop: '4px' }}>Ghi chú: <i>{detailModal.bookingData.note}</i></div>
                  )}
                </div>

                {detailModal.bookingData.status === 'confirmed' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '12px', background: '#ffffff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <QRCodeSVG value={`BOOKING_${detailModal.bookingData.id}`} size={76} />
                    <div>
                      <div style={{ fontSize: '12px', color: '#0f172a', fontWeight: 800 }}>MÃ QR CHECK-IN #{detailModal.bookingData.id}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>BOOKING_{detailModal.bookingData.id} • Quét tại quầy Lễ tân để nhận sân.</div>
                    </div>
                  </div>
                )}
              </div>

              {/* CỘT PHẢI: TIỆN ÍCH ĐI KÈM & THAO TÁC NHANH */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="modal-section-card">
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                    🥤 Tiện Ích &amp; Nước Uống Đi Kèm
                  </div>
                  {detailModal.servicesOrder.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#64748b', padding: '6px 0' }}>Không có tiện ích đi kèm.</div>
                  ) : (
                    <div style={{ fontSize: '12.5px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <tbody>
                          {detailModal.servicesOrder.map(item => (
                            <tr key={item.id} style={{ borderBottom: '1px dashed #e2e8f0' }}>
                              <td style={{ padding: '4px 0' }}>{item.service_name}</td>
                              <td style={{ textAlign: 'center' }}>x{item.quantity}</td>
                              <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{Number(item.total_item_price).toLocaleString('vi-VN')} đ</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div style={{ textAlign: 'right', marginTop: '6px', fontWeight: 'bold', color: '#059669' }}>
                        Tiền tiện ích: {Number(detailModal.totalServiceAmount).toLocaleString('vi-VN')} đ
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '10px', padding: '9px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '12.5px', color: '#065f46' }}>TỔNG CỘNG HÓA ĐƠN:</span>
                    <span style={{ fontSize: '16px', fontWeight: '900', color: '#047857' }}>
                      {(Number(detailModal.bookingData.total_price) + Number(detailModal.totalServiceAmount)).toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                </div>

                <div className="modal-section-card">
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                    ⚡ Thao Tác Nhanh Cho Admin
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {detailModal.bookingData.status === 'pending' && (
                      <button className="btn-success" onClick={() => handleQuickStatus(detailModal.bookingId, 'confirmed')}>
                        ✓ Duyệt Đơn
                      </button>
                    )}
                    {detailModal.bookingData.status === 'confirmed' && (
                      <button className="btn-info" onClick={() => handleQuickCheckin(detailModal.bookingId)}>
                        🏃 Check-in Vào Sân
                      </button>
                    )}
                    {(detailModal.bookingData.status === 'pending' || detailModal.bookingData.status === 'confirmed') && (
                      <button
                        style={{
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '8px 14px',
                          fontWeight: 'bold',
                          cursor: 'pointer'
                        }}
                        onClick={() => setRescheduleModal({ isOpen: true, booking: detailModal.bookingData })}
                      >
                        🔄 Đổi Giờ / Sân
                      </button>
                    )}
                    {detailModal.bookingData.status === 'checked_in' && (
                      <>
                        <button
                          style={{
                            backgroundColor: '#f59e0b',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontWeight: 'bold',
                            cursor: 'pointer'
                          }}
                          onClick={() => setExtendModal({ isOpen: true, booking: detailModal.bookingData })}
                        >
                          ⏱️ Gia Hạn Trận Đấu
                        </button>
                        <button className="btn-action-primary" onClick={() => handleQuickStatus(detailModal.bookingId, 'completed')}>
                          🏁 Hoàn Tất Ca Đá
                        </button>
                      </>
                    )}
                    {detailModal.bookingData.status !== 'cancelled' && detailModal.bookingData.status !== 'completed' && (
                      <button className="btn-danger" onClick={() => handleQuickStatus(detailModal.bookingId, 'cancelled')}>
                        ✕ Hủy Đơn
                      </button>
                    )}
                  </div>

                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', margin: '12px 0 8px 0' }}>
                    💳 Cập Nhật Thanh Toán
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button className="btn-secondary" onClick={() => handleQuickPayment(detailModal.bookingId, 'unpaid')}>
                      Chưa thu
                    </button>
                    <button className="btn-secondary" onClick={() => handleQuickPayment(detailModal.bookingId, 'deposited')}>
                      Đã cọc
                    </button>
                    <button className="btn-action-primary" onClick={() => handleQuickPayment(detailModal.bookingId, 'paid')}>
                      ✓ Đã trả 100%
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
              <button className="btn-secondary" onClick={() => setDetailModal({ ...detailModal, isOpen: false })}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GIA HẠN TRẬN ĐẤU THAO TÁC NHANH TRÊN ADMIN (PHASE 14) */}
      <ExtendBookingModal
        isOpen={extendModal.isOpen}
        booking={extendModal.booking}
        onClose={() => setExtendModal({ isOpen: false, booking: null })}
        onSuccess={() => {
          fetchDashboardData();
          if (detailModal.isOpen && detailModal.bookingId === extendModal.booking?.id) {
            handleOpenDetailModal(extendModal.booking.id);
          }
        }}
      />

      {/* MODAL CHUYỂN ĐỔI GIỜ / SÂN KÈM ƯU ĐÃI & THÔNG BÁO KHÁCH HÀNG (ST-34) */}
      <RescheduleBookingModal
        isOpen={rescheduleModal.isOpen}
        booking={rescheduleModal.booking}
        onClose={() => setRescheduleModal({ isOpen: false, booking: null })}
        onSuccess={() => {
          fetchDashboardData();
          if (detailModal.isOpen && detailModal.bookingId === rescheduleModal.booking?.id) {
            handleOpenDetailModal(rescheduleModal.booking.id);
          }
        }}
      />
      {/* MODAL ADMIN CẤP LẠI MẬT KHẨU CHO KHÁCH HÀNG */}
      <StaffResetPasswordModal
        isOpen={resetCustomerPwdModal.isOpen}
        initialCustomer={resetCustomerPwdModal.customer}
        onClose={() => setResetCustomerPwdModal({ isOpen: false, customer: null })}
      />
      </main>
    </div>
  );
}

export default AdminDashboard;