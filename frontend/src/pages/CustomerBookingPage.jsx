import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import WeekStrip from '../components/WeekStrip';
import PitchDetailModal from '../components/PitchDetailModal';
import axiosClient from '../api/axiosClient';
import { useConfirm } from '../context/ConfirmContext';
import { useSocket } from '../context/SocketContext';

function CustomerBookingPage() {
  const navigate = useNavigate();
  const { confirm, showAlert } = useConfirm();
  const customerInfo = JSON.parse(localStorage.getItem('customer_info') || '{}');
  const formatLocalDate = (d = new Date()) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };
  const todayStr = formatLocalDate(new Date());

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [matrixData, setMatrixData] = useState([]);
  const [rules, setRules] = useState([]);
  const [operatingHours, setOperatingHours] = useState({ open_time: '05:00', close_time: '23:00' });
  const [loading, setLoading] = useState(false);
  const [selectedDetailPitchId, setSelectedDetailPitchId] = useState(null);

  const getDayOfWeekName = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    const daysMap = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return daysMap[d.getDay()];
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '';
    const [yyyy, mm, dd] = dateStr.split('-');
    return `${dd}/${mm}/${yyyy}`;
  };

  // Modal chọn đặt sân linh hoạt
  const [bookingModal, setBookingModal] = useState({
    isOpen: false,
    pitchId: null,
    pitchName: '',
    pitchPrice: 0,
    startTime: '18:00',
    duration: 60
  });

  // Quản lý Tiện Ích & Dịch Vụ đính kèm đơn đặt sân
  const [availableServices, setAvailableServices] = useState([]);
  const [selectedServices, setSelectedServices] = useState({});
  const [serviceCategory, setServiceCategory] = useState('all');
  const [isServicesOpen, setIsServicesOpen] = useState(true);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const res = await axiosClient.get('/services');
        if (res.data.success) {
          setAvailableServices(res.data.data.filter(s => s.is_active === 1));
        }
      } catch (err) {
        console.error('Lỗi khi tải danh sách tiện ích dịch vụ:', err);
      }
    };
    fetchServices();
  }, []);

  const handleUpdateServiceQty = (serviceId, delta) => {
    setSelectedServices(prev => {
      const current = prev[serviceId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[serviceId];
        return copy;
      }
      return { ...prev, [serviceId]: next };
    });
  };

  const totalServiceCost = useMemo(() => {
    let sum = 0;
    for (const s of availableServices) {
      const qty = selectedServices[s.id] || 0;
      if (qty > 0) {
        sum += Number(s.price) * qty;
      }
    }
    return sum;
  }, [availableServices, selectedServices]);

  const totalSelectedServiceItems = useMemo(() => {
    return Object.values(selectedServices).reduce((sum, q) => sum + q, 0);
  }, [selectedServices]);

  const filteredServices = useMemo(() => {
    return availableServices.filter(s => {
      if (serviceCategory === 'all') return true;
      if (serviceCategory === 'fnb') return ['fnb', 'drink', 'snack'].includes(s.category);
      return s.category === serviceCategory;
    });
  }, [availableServices, serviceCategory]);

  const [form, setForm] = useState({
    customer_name: customerInfo.full_name || '',
    customer_phone: customerInfo.phone || '',
    note: ''
  });

  // Ưu đãi hội viên theo quy tắc động từ Backend (ST-22)
  const [membershipBenefit, setMembershipBenefit] = useState({
    tier: (customerInfo.membership_tier || 'standard').toLowerCase(),
    displayName: customerInfo.tier_display_name || 'Thành viên Thường',
    discountPercent: Number(customerInfo.discount_percent || 0)
  });

  const { isConnected, subscribeDate, leaveDate, holdSlot, releaseSlot, on, off } = useSocket();

  const fetchMyMembershipBenefit = async () => {
    const token = localStorage.getItem('customer_token') || localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await axiosClient.get('/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const u = res.data?.data;
      if (u && u.role === 'customer') {
        setMembershipBenefit({
          tier: (u.membership_tier || 'standard').toLowerCase(),
          displayName: u.tier_display_name || 'Thành viên Thường',
          discountPercent: Number(u.discount_percent || 0)
        });
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchMyMembershipBenefit();
    const handleMembershipChange = () => fetchMyMembershipBenefit();
    on('membership:tiers_updated', handleMembershipChange);
    on('customer:membership_updated', handleMembershipChange);
    return () => {
      off('membership:tiers_updated', handleMembershipChange);
      off('customer:membership_updated', handleMembershipChange);
    };
  }, [on, off]);

  useEffect(() => {
    fetchAvailability();
    subscribeDate(selectedDate);

    const handleBookingCreated = (data) => {
      console.log('📡 [REAL-TIME] Đơn đặt mới:', data);
      fetchAvailability();
    };

    const handleBookingCancelled = (data) => {
      console.log('📡 [REAL-TIME] Đơn đã bị hủy:', data);
      fetchAvailability();
    };

    const handlePitchStatusChanged = (data) => {
      console.log('📡 [REAL-TIME] Thay đổi trạng thái sân:', data);
      fetchAvailability();
    };

    const handleSlotLocked = (data) => {
      if (data?.date && data.date !== selectedDate) return;
      console.log('📡 [REAL-TIME] Slot đang có người giữ chỗ:', data);
      setMatrixData(prev => prev.map(pitch => {
        if (pitch.pitch_id !== Number(data.pitch_id)) return pitch;
        return {
          ...pitch,
          slots: pitch.slots.map(s => {
            if (s.start_time < data.end_time && s.end_time > data.start_time) {
              return { ...s, is_locked: true, is_available: false, hold_until: data.hold_until };
            }
            return s;
          })
        };
      }));
    };

    const handleSlotUnlocked = (data) => {
      if (data?.date && data.date !== selectedDate) return;
      console.log('📡 [REAL-TIME] Slot đã được nhả giữ chỗ:', data);
      setMatrixData(prev => prev.map(pitch => {
        if (pitch.pitch_id !== Number(data.pitch_id)) return pitch;
        return {
          ...pitch,
          slots: pitch.slots.map(s => {
            if (s.start_time < data.end_time && s.end_time > data.start_time) {
              return {
                ...s,
                is_locked: false,
                hold_until: null,
                is_available: !s.is_booked && !s.is_past && !s.is_maintenance
              };
            }
            return s;
          })
        };
      }));
    };

    const handleHoldFailed = (data) => {
      setBookingModal(prev => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      fetchAvailability();
      showAlert({
        title: 'Khung giờ đang có người giữ chỗ',
        message: data?.message || 'Khung giờ này đang có khách hàng khác giữ chỗ, vui lòng chọn khung giờ khác!',
        type: 'warning'
      });
    };

    on('booking_created', handleBookingCreated);
    on('booking_cancelled', handleBookingCancelled);
    on('pitch_status_changed', handlePitchStatusChanged);
    on('slot_locked', handleSlotLocked);
    on('slot_unlocked', handleSlotUnlocked);
    on('hold_failed', handleHoldFailed);

    return () => {
      leaveDate(selectedDate);
      off('booking_created', handleBookingCreated);
      off('booking_cancelled', handleBookingCancelled);
      off('pitch_status_changed', handlePitchStatusChanged);
      off('slot_locked', handleSlotLocked);
      off('slot_unlocked', handleSlotUnlocked);
      off('hold_failed', handleHoldFailed);
    };
  }, [selectedDate, isConnected]);

  const fetchAvailability = async () => {
    try {
      setLoading(true);
      const res = await axiosClient.get(`/bookings/check-availability?date=${selectedDate}`);
      if (res.data.success) {
        setMatrixData(res.data.data);
        setRules(res.data.rules || []);
        if (res.data.operating_hours) setOperatingHours(res.data.operating_hours);
      }
    } catch (err) {
      await showAlert({
        title: 'Lỗi tải lịch sân',
        message: err.response?.data?.message || err.message,
        type: 'danger'
      });
    } finally {
      setLoading(false);
    }
  };

  const calculateEndTime = (startStr, durationMin) => {
    const [h, m] = startStr.split(':').map(Number);
    const totalMinutes = h * 60 + m + Number(durationMin);
    const endH = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const endM = String(totalMinutes % 60).padStart(2, '0');
    return `${endH}:${endM}`;
  };

  const getEstimatedPrice = () => {
    if (!bookingModal.pitchPrice) return { total: 0, shiftName: '' };

    const [h, m] = bookingModal.startTime.split(':').map(Number);
    const startMin = h * 60 + m;
    const endMin = startMin + Number(bookingModal.duration);
    const pricePer30Min = Number(bookingModal.pitchPrice) / 2;

    let isWeekend = false;
    if (selectedDate) {
      const [y, mon, d] = selectedDate.split('-').map(Number);
      const dt = new Date(y, mon - 1, d);
      const day = dt.getDay();
      isWeekend = (day === 0 || day === 6);
    }

    let total = 0;
    const shiftsUsed = new Set();
    const multipliersUsed = [];

    let cur = startMin;
    while (cur < endMin) {
      const curH = String(Math.floor(cur / 60)).padStart(2, '0');
      const curM = String(cur % 60).padStart(2, '0');
      const timeStr = `${curH}:${curM}:00`;

      const matchedRule = rules.find(r => timeStr >= r.start_time && timeStr < r.end_time);
      let multiplier = 1.0;
      if (matchedRule) {
        multiplier = isWeekend && matchedRule.weekend_multiplier !== undefined && matchedRule.weekend_multiplier !== null
          ? Number(matchedRule.weekend_multiplier)
          : Number(matchedRule.price_multiplier);
        shiftsUsed.add(matchedRule.shift_name);
      }
      multipliersUsed.push(multiplier);
      total += pricePer30Min * multiplier;
      cur += 30;
    }

    const shiftName = Array.from(shiftsUsed).join(' + ') || 'Tiêu chuẩn';
    const distinctMultipliers = Array.from(new Set(multipliersUsed)).map(m => `x${m}`).join(', ');

    return {
      total: Math.round(total),
      shiftName,
      isWeekend,
      multiplierText: distinctMultipliers || 'x1'
    };
  };

  const isTimeInPast = (dateStr, timeStr) => {
    if (!dateStr || !timeStr) return false;
    const [h, m] = timeStr.slice(0, 5).split(':').map(Number);
    const [y, mon, d] = dateStr.split('-').map(Number);
    const target = new Date(y, mon - 1, d, h, m, 0);
    return target < new Date();
  };

  const startOptions = useMemo(() => {
    const [oH, oM] = String(operatingHours.open_time || '05:00').split(':').map(Number);
    const [cH, cM] = String(operatingHours.close_time || '23:00').split(':').map(Number);
    const startMin = oH * 60 + (oM || 0);
    const lastStartMin = (cH * 60 + (cM || 0)) - 60;
    const list = [];
    for (let m = startMin; m <= lastStartMin; m += 30) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      list.push(`${hh}:${mm}`);
    }
    return list;
  }, [operatingHours]);

  const formatTimeWithSeconds = (t) => {
    if (!t) return '';
    const parts = String(t).trim().split(':');
    const h = parts[0].padStart(2, '0');
    const m = parts[1].padStart(2, '0');
    return `${h}:${m}:00`;
  };

  const hasLockedConflict = (pitchId, start5, durationMin, currentOwnStart = null, currentOwnDur = 0) => {
    const pitchObj = matrixData.find(p => Number(p.pitch_id) === Number(pitchId));
    if (!pitchObj || !Array.isArray(pitchObj.slots)) return false;
    const targetStart = formatTimeWithSeconds(start5);
    const targetEnd = formatTimeWithSeconds(calculateEndTime(start5, durationMin));
    const ownStart = currentOwnStart ? formatTimeWithSeconds(currentOwnStart) : null;
    const ownEnd = currentOwnStart ? formatTimeWithSeconds(calculateEndTime(currentOwnStart, currentOwnDur)) : null;

    return pitchObj.slots.some(s => {
      if (!(s.start_time < targetEnd && s.end_time > targetStart)) return false;
      if (s.is_booked) return true;
      if (!s.is_locked) return false;
      const isOwnSlot = ownStart && ownEnd && s.start_time >= ownStart && s.end_time <= ownEnd;
      return !isOwnSlot;
    });
  };

  const handleOpenBookingModal = async (pitch, startSlotTime = '18:00') => {
    if (pitch.pitch_status === 'maintenance') {
      await showAlert({
        title: 'Sân đang bảo trì',
        message: 'Sân này đang trong quá trình bảo dưỡng mặt cỏ, quý khách vui lòng chọn sân khác!',
        type: 'warning'
      });
      return;
    }

    const token = localStorage.getItem('customer_token');
    if (!token) {
      await showAlert({
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập tài khoản Khách hàng để thực hiện đặt sân trực tuyến!',
        type: 'warning'
      });
      navigate('/');
      return;
    }

    let initialTime = startSlotTime.slice(0, 5);
    if (isTimeInPast(selectedDate, initialTime)) {
      const nextAvailable = startOptions.find(t => !isTimeInPast(selectedDate, t));
      if (!nextAvailable) {
        await showAlert({
          title: 'Khung giờ đã qua',
          message: 'Tất cả khung giờ của ngày hôm nay đều đã kết thúc trong quá khứ. Quý khách vui lòng chọn ngày tiếp theo!',
          type: 'info'
        });
        return;
      }
      initialTime = nextAvailable;
    }

    const cleanStart = formatTimeWithSeconds(initialTime);
    const start5 = cleanStart.substring(0, 5);
    if (hasLockedConflict(pitch.pitch_id, start5, 60)) {
      await showAlert({
        title: 'Khung giờ đang có người giữ chỗ',
        message: `Khung giờ ${start5} - ${calculateEndTime(start5, 60)} đang có khách khác giữ chỗ hoặc đã kín. Vui lòng chọn khung giờ khác!`,
        type: 'warning'
      });
      return;
    }
    const initialEndTime = calculateEndTime(start5, 60);

    setSelectedServices({});
    setIsServicesOpen(true);
    setBookingModal({
      isOpen: true,
      pitchId: pitch.pitch_id,
      pitchName: pitch.pitch_name,
      pitchPrice: pitch.price_default,
      startTime: start5,
      duration: 60
    });

    holdSlot({
      pitch_id: pitch.pitch_id,
      date: selectedDate,
      start_time: cleanStart,
      end_time: formatTimeWithSeconds(initialEndTime)
    });
  };

  const handleDurationChange = (newDur) => {
    const dur = Number(newDur);
    if (bookingModal.isOpen && bookingModal.pitchId && hasLockedConflict(bookingModal.pitchId, bookingModal.startTime, dur, bookingModal.startTime, bookingModal.duration)) {
      showAlert({
        title: 'Khung giờ đang có người giữ chỗ',
        message: `Không thể chọn thời lượng ${dur} phút vì khung giờ kế tiếp đang có người khác giữ chỗ hoặc đã được đặt!`,
        type: 'warning'
      });
      return;
    }
    setBookingModal(prev => {
      const oldDur = prev.duration;
      const updated = { ...prev, duration: dur };
      if (prev.isOpen && prev.pitchId) {
        const cleanStart = formatTimeWithSeconds(prev.startTime);
        const newEndTime = calculateEndTime(prev.startTime, dur);

        if (dur < oldDur) {
          const oldEndTime = calculateEndTime(prev.startTime, oldDur);
          const cleanOldEnd = formatTimeWithSeconds(oldEndTime);
          const cleanNewEnd = formatTimeWithSeconds(newEndTime);
          setMatrixData(matrixPrev => matrixPrev.map(pitch => {
            if (pitch.pitch_id !== Number(prev.pitchId)) return pitch;
            return {
              ...pitch,
              slots: pitch.slots.map(s => {
                if (s.start_time >= cleanNewEnd && s.end_time <= cleanOldEnd) {
                  return { ...s, is_locked: false, hold_until: null };
                }
                return s;
              })
            };
          }));
        }

        holdSlot({
          pitch_id: prev.pitchId,
          date: selectedDate,
          start_time: cleanStart,
          end_time: formatTimeWithSeconds(newEndTime)
        });
      }
      return updated;
    });
  };

  const handleStartTimeChange = (newStart) => {
    if (bookingModal.isOpen && bookingModal.pitchId && hasLockedConflict(bookingModal.pitchId, newStart, bookingModal.duration, bookingModal.startTime, bookingModal.duration)) {
      showAlert({
        title: 'Khung giờ đang có người giữ chỗ',
        message: `Khung giờ ${newStart} - ${calculateEndTime(newStart, bookingModal.duration)} đang có người khác giữ chỗ hoặc đã kín!`,
        type: 'warning'
      });
      return;
    }
    setBookingModal(prev => {
      const updated = { ...prev, startTime: newStart };
      if (prev.isOpen && prev.pitchId) {
        const cleanStart = formatTimeWithSeconds(newStart);
        const newEndTime = calculateEndTime(newStart, prev.duration);
        holdSlot({
          pitch_id: prev.pitchId,
          date: selectedDate,
          start_time: cleanStart,
          end_time: formatTimeWithSeconds(newEndTime)
        });
      }
      return updated;
    });
  };

  const handleCloseBookingModal = () => {
    if (bookingModal.isOpen && bookingModal.pitchId) {
      releaseSlot({
        pitch_id: bookingModal.pitchId,
        date: selectedDate,
        start_time: formatTimeWithSeconds(bookingModal.startTime),
        release_all: true
      });
    }
    setSelectedServices({});
    setBookingModal({ ...bookingModal, isOpen: false });
  };

  const validateBooking = () => {
    if (!bookingModal.isOpen) return { isValid: true };

    const endTime = calculateEndTime(bookingModal.startTime, bookingModal.duration);
    const [startH, startM] = bookingModal.startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    const startMin = startH * 60 + startM;
    const endMin = endH * 60 + endM;

    const [bYear, bMonth, bDay] = selectedDate.split('-').map(Number);
    const bookingDateTime = new Date(bYear, bMonth - 1, bDay, startH, startM, 0);
    const now = new Date();
    if (bookingDateTime < now) {
      return {
        isValid: false,
        code: 'BR-BOOKING-01',
        message: 'Không cho phép đặt sân trong quá khứ. Vui lòng chọn ngày và giờ trong tương lai.'
      };
    }

    if (startMin >= endMin) {
      return {
        isValid: false,
        code: 'BR-BOOKING-02',
        message: 'Giờ bắt đầu phải nhỏ hơn giờ kết thúc.'
      };
    }

    if (Number(bookingModal.duration) < 60 || (endMin - startMin) < 60) {
      return {
        isValid: false,
        code: 'BR-BOOKING-05',
        message: 'Thời lượng đặt sân tối thiểu là 60 phút (1 tiếng).'
      };
    }

    const [oH, oM] = String(operatingHours.open_time || '05:00').split(':').map(Number);
    const [cH, cM] = String(operatingHours.close_time || '23:00').split(':').map(Number);
    const openTime = oH * 60 + (oM || 0);
    const closeTime = cH * 60 + (cM || 0);

    if (startMin < openTime || endMin > closeTime) {
      return {
        isValid: false,
        code: 'BR-BOOKING-03',
        message: `Khung giờ đặt phải nằm trong giờ hoạt động của sân (${operatingHours.open_time} - ${operatingHours.close_time}).`
      };
    }

    const targetPitch = matrixData.find(p => p.pitch_id === bookingModal.pitchId);
    if (targetPitch && targetPitch.slots) {
      for (const slot of targetPitch.slots) {
        const [sSH, sSM] = slot.start_time.split(':').map(Number);
        const [sEH, sEM] = slot.end_time.split(':').map(Number);
        const slotStartMin = sSH * 60 + sSM;
        const slotEndMin = sEH * 60 + sEM;

        if (startMin < slotEndMin && endMin > slotStartMin && slot.is_booked) {
          return {
            isValid: false,
            code: 'BR-BOOKING-04',
            message: `Trùng thời gian với đơn đã có trên sân (${slot.start_time.slice(0, 5)} - ${slot.end_time.slice(0, 5)}). Vui lòng chọn khung giờ khác.`
          };
        }
      }
    }

    return { isValid: true };
  };

  const bookingValidation = validateBooking();

  const handleSubmitBooking = async (e) => {
    e.preventDefault();

    const check = validateBooking();
    if (!check.isValid) {
      await showAlert({
        title: 'Quy định đặt sân',
        message: check.message,
        type: 'warning'
      });
      return;
    }

    try {
      const endTime = calculateEndTime(bookingModal.startTime, bookingModal.duration);

      const servicesPayload = Object.entries(selectedServices)
        .filter(([_, qty]) => qty > 0)
        .map(([id, qty]) => ({ service_id: Number(id), quantity: qty }));

      const payload = {
        pitch_id: bookingModal.pitchId,
        booking_date: selectedDate,
        start_time: `${bookingModal.startTime}:00`,
        end_time: `${endTime}:00`,
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        note: form.note,
        services: servicesPayload
      };

      const res = await axiosClient.post('/bookings/online', payload);
      if (res.data.success) {
        setSelectedServices({});
        setBookingModal({ ...bookingModal, isOpen: false });
        fetchAvailability();
        const confirmedTotal = res.data.data?.total_price || (estimated.total + totalServiceCost);
        const bookingId = res.data.data?.booking_id;
        const pitchName = bookingModal.pitchName || 'Sân bóng';

        const createMatch = await confirm({
          title: 'Đặt sân thành công! Bạn có muốn tìm đối thủ?',
          message: `Ca đá của bạn: ${bookingModal.startTime} - ${endTime} tại ${pitchName}.\nTổng thanh toán: ${confirmedTotal.toLocaleString('vi-VN')} đ.\n\nBạn chưa có đội đá cùng? Bấm "Tạo Kèo Tìm Đối" để đưa ca này lên Bảng Tin Ghép Trận ngay!`,
          type: 'success',
          confirmText: 'Tạo Kèo Tìm Đối',
          cancelText: 'Xem Lịch Sử Đơn',
        });

        if (createMatch) {
          navigate(`/matchmaking?booking_id=${bookingId || ''}&pitch_id=${bookingModal.pitchId || ''}&pitch_name=${encodeURIComponent(pitchName)}&date=${selectedDate}&start_time=${bookingModal.startTime}&end_time=${endTime}`);
        } else {
          navigate('/my-bookings');
        }
      }
    } catch (err) {
      await showAlert({
        title: 'Đặt sân không thành công',
        message: err.response?.data?.message || 'Có lỗi xảy ra khi đặt sân.',
        type: 'danger',
      });
    }
  };

  const estimated = getEstimatedPrice();
  const membershipDiscountAmount = membershipBenefit.discountPercent > 0
    ? Math.round((estimated.total || 0) * (membershipBenefit.discountPercent / 100))
    : 0;
  const discountedPitchTotal = Math.max(0, (estimated.total || 0) - membershipDiscountAmount);
  const grandTotal = discountedPitchTotal + totalServiceCost;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF', color: '#0F172A', fontFamily: 'var(--font-sans, sans-serif)' }}>
      <Navbar />

      <main style={{ maxWidth: '1360px', width: '100%', margin: '0 auto', padding: '28px 20px', flex: 1 }}>
        {/* BẢNG QUY ĐỊNH KHUNG GIỜ VÀ HỆ SỐ GIÁ (SWISS RULES GRID) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}>
          {rules.map((r, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderTop: '3px solid #059669',
                borderRadius: '4px',
                padding: '14px',
                fontSize: '13px',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontWeight: '800', color: '#0A3D24' }}>{r.shift_name}</span>
                <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '12px', fontWeight: '700', color: '#059669' }}>
                  {r.start_time.slice(0, 5)} - {r.end_time.slice(0, 5)}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
                <span>Ngày thường: <b style={{ color: '#059669', fontFamily: 'var(--font-mono, monospace)' }}>x{r.price_multiplier}</b></span>
                <span>Cuối tuần: <b style={{ color: '#D97706', fontFamily: 'var(--font-mono, monospace)' }}>x{r.weekend_multiplier !== undefined && r.weekend_multiplier !== null ? r.weekend_multiplier : r.price_multiplier}</b></span>
              </div>
              <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>{r.note}</div>
            </div>
          ))}
        </div>

        {/* THANH CHỌN THỨ TRONG TUẦN PRECISION TABS */}
        <WeekStrip
          selectedDate={selectedDate}
          onSelectDate={(newDate) => setSelectedDate(newDate)}
          allowPast={false}
          title="Lịch Thi Đấu Theo Tuần"
          subtitle="Bước nhảy 30 phút • Đặt tối thiểu 60 phút • Đồng bộ Realtime"
        />

        {/* BẢNG MA TRẬN GIỜ THỤY SĨ (SWISS TIME MATRIX) */}
        <div style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '4px',
          overflow: 'hidden'
        }}>
          {/* HEADER MA TRẬN */}
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #E2E8F0',
            backgroundColor: '#F8F9FA',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: '800', letterSpacing: '-0.3px', margin: 0, color: '#0F172A' }}>
                Ma Trận Khung Giờ: {getDayOfWeekName(selectedDate)}, {formatDisplayDate(selectedDate)}
              </h2>
              <span style={{ fontSize: '12px', color: '#64748B' }}>
                Bấm trực tiếp vào các ô màu xanh để chọn giờ bóng lăn.
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: isConnected ? '#ECFDF5' : '#FEF2F2',
                color: isConnected ? '#059669' : '#DC2626',
                border: `1px solid ${isConnected ? 'rgba(5, 150, 105, 0.2)' : '#FEE2E2'}`,
                padding: '4px 10px',
                borderRadius: '2px',
                fontSize: '11px',
                fontFamily: 'var(--font-mono, monospace)',
                fontWeight: '700'
              }}>
                <span style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: isConnected ? '#059669' : '#DC2626'
                }}></span>
                {isConnected ? 'LIVE 24/7' : 'OFFLINE'}
              </span>

              <button
                type="button"
                onClick={() => navigate('/my-bookings')}
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#0F172A',
                  border: '1px solid #CBD5E1',
                  padding: '6px 12px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  fontWeight: '600'
                }}
              >
                Đơn Của Tôi
              </button>

              <button
                type="button"
                onClick={fetchAvailability}
                style={{
                  backgroundColor: '#059669',
                  color: '#FFFFFF',
                  border: 'none',
                  padding: '6px 14px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  fontWeight: '600'
                }}
              >
                Làm Mới
              </button>
            </div>
          </div>

          {/* CHÚ THÍCH TRẠNG THÁI (LEGEND THỤY SĨ) */}
          <div style={{
            display: 'flex',
            gap: '16px',
            padding: '10px 20px',
            borderBottom: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
            fontSize: '11px',
            color: '#64748B',
            flexWrap: 'wrap',
            fontFamily: 'var(--font-mono, monospace)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', backgroundColor: '#ECFDF5', border: '1px solid #059669', borderRadius: '2px' }}></div>
              <span>Còn trống (Khả dụng)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', backgroundColor: '#0F172A', borderRadius: '2px' }}></div>
              <span>Bạn đang chọn</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', backgroundColor: '#FFFBEB', border: '1px solid #D97706', borderRadius: '2px' }}></div>
              <span>Khóa giữ chỗ (5p)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', borderRadius: '2px' }}></div>
              <span>Đã qua / Kín lịch</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', backgroundColor: '#FEF3C7', border: '1px dashed #F59E0B', borderRadius: '2px' }}></div>
              <span>Đang bảo trì</span>
            </div>
          </div>

          {/* BẢNG LƯỚI MA TRẬN 1PX */}
          <div style={{ overflowX: 'auto' }}>
            {loading ? (
              <p style={{ textAlign: 'center', padding: '40px', color: '#64748B', fontFamily: 'var(--font-mono, monospace)' }}>
                Đang nạp dữ liệu ma trận khung giờ...
              </p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F8F9FA', borderBottom: '1px solid #E2E8F0' }}>
                    <th style={{
                      padding: '12px 14px',
                      textAlign: 'left',
                      fontFamily: 'var(--font-mono, monospace)',
                      fontSize: '12px',
                      color: '#64748B',
                      width: '130px',
                      borderRight: '1px solid #E2E8F0'
                    }}>
                      KHUNG GIỜ
                    </th>
                    {matrixData.map(p => {
                      const isMaintenance = p.pitch_status === 'maintenance';
                      return (
                        <th
                          key={p.pitch_id}
                          style={{
                            padding: '12px 14px',
                            textAlign: 'center',
                            borderRight: '1px solid #E2E8F0',
                            backgroundColor: isMaintenance ? '#FFFBEB' : '#F8F9FA'
                          }}
                        >
                          <div style={{ fontWeight: '800', color: '#0F172A', fontSize: '14px' }}>
                            {p.pitch_name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748B', margin: '2px 0 6px' }}>
                            {p.pitch_type}
                          </div>
                          <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedDetailPitchId(p.pitch_id)}
                              style={{
                                background: 'transparent',
                                border: '1px solid #CBD5E1',
                                borderRadius: '2px',
                                padding: '2px 6px',
                                fontSize: '10px',
                                color: '#0F172A',
                                cursor: 'pointer'
                              }}
                            >
                              Thông Số Sân
                            </button>
                            {isMaintenance ? (
                              <span style={{ fontSize: '10px', fontWeight: '700', color: '#B45309', backgroundColor: '#FEF3C7', padding: '2px 6px', borderRadius: '2px' }}>
                                BẢO TRÌ
                              </span>
                            ) : (
                              <span style={{ fontSize: '10px', fontWeight: '700', color: '#059669', backgroundColor: '#ECFDF5', padding: '2px 6px', borderRadius: '2px' }}>
                                SẴN SÀNG
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {(matrixData[0]?.slots || []).map((slotItem, slotIdx) => {
                    const prevSlot = slotIdx > 0 ? (matrixData[0]?.slots?.[slotIdx - 1] || null) : null;
                    const isNewShift = prevSlot && prevSlot.shift !== slotItem.shift;

                    return (
                      <React.Fragment key={slotIdx}>
                        {isNewShift && (
                          <tr style={{ backgroundColor: '#F1F5F9', borderTop: '2px solid #E2E8F0', borderBottom: '1px solid #E2E8F0' }}>
                            <td
                              colSpan={matrixData.length + 1}
                              style={{
                                padding: '6px 14px',
                                fontSize: '11px',
                                fontFamily: 'var(--font-mono, monospace)',
                                fontWeight: '700',
                                color: '#0F172A',
                                letterSpacing: '0.5px'
                              }}
                            >
                              ● {slotItem.shift.toUpperCase()}
                            </td>
                          </tr>
                        )}

                        <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                          <td style={{
                            padding: '8px 14px',
                            fontFamily: 'var(--font-mono, monospace)',
                            fontWeight: '700',
                            color: '#0F172A',
                            borderRight: '1px solid #E2E8F0',
                            backgroundColor: '#FAFAFA'
                          }}>
                            {slotItem.label}
                          </td>

                          {matrixData.map(pitch => {
                            const s = pitch.slots[slotIdx];
                            if (!s) return <td key={pitch.pitch_id} style={{ borderRight: '1px solid #E2E8F0' }}>-</td>;

                            const isMaintenance = pitch.pitch_status === 'maintenance';

                            if (isMaintenance) {
                              return (
                                <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0', backgroundColor: '#FFFDF5' }}>
                                  <div className="slot-card slot-state-maintenance" style={{
                                    padding: '8px',
                                    borderRadius: '2px',
                                    backgroundColor: '#FEF3C7',
                                    color: '#B45309',
                                    textAlign: 'center',
                                    fontSize: '11px',
                                    fontFamily: 'var(--font-mono, monospace)'
                                  }}>
                                    BẢO TRÌ
                                  </div>
                                </td>
                              );
                            }

                            if (!s.is_booked) {
                              const isMyModalSlot = bookingModal.isOpen &&
                                bookingModal.pitchId === pitch.pitch_id &&
                                s.start_time.substring(0, 5) >= bookingModal.startTime &&
                                s.end_time.substring(0, 5) <= calculateEndTime(bookingModal.startTime, bookingModal.duration);

                              if (isMyModalSlot) {
                                return (
                                  <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0', backgroundColor: '#ECFDF5' }}>
                                    <div className="slot-card slot-state-selected" style={{
                                      padding: '8px 4px',
                                      borderRadius: '2px',
                                      backgroundColor: '#059669',
                                      color: '#FFFFFF',
                                      textAlign: 'center',
                                      fontSize: '11px',
                                      fontFamily: 'var(--font-mono, monospace)',
                                      fontWeight: '700',
                                      boxShadow: '0 2px 4px rgba(5, 150, 105, 0.25)'
                                    }}>
                                      ✓ ĐANG CHỌN ({bookingModal.duration}p)
                                    </div>
                                  </td>
                                );
                              }

                              if (s.is_locked) {
                                return (
                                  <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0', backgroundColor: '#FFFBEB' }}>
                                    <div className="slot-card slot-state-locked" style={{
                                      padding: '8px 4px',
                                      borderRadius: '2px',
                                      backgroundColor: '#FEF08A',
                                      color: '#854D0E',
                                      border: '1px solid #EAB308',
                                      textAlign: 'center',
                                      fontSize: '11px',
                                      fontFamily: 'var(--font-mono, monospace)',
                                      fontWeight: '700'
                                    }}>
                                      ⏳ GIỮ CHỖ (5P)
                                    </div>
                                  </td>
                                );
                              }

                              const isPast = s.is_past !== undefined ? s.is_past : isTimeInPast(selectedDate, s.start_time);
                              if (isPast) {
                                return (
                                  <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0', backgroundColor: '#F8F9FA' }}>
                                    <div className="slot-card slot-state-past" style={{
                                      padding: '8px 4px',
                                      borderRadius: '2px',
                                      backgroundColor: '#F1F5F9',
                                      color: '#94A3B8',
                                      textAlign: 'center',
                                      fontSize: '11px',
                                      fontFamily: 'var(--font-mono, monospace)'
                                    }}>
                                      ĐÃ QUA
                                    </div>
                                  </td>
                                );
                              }

                              return (
                                <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0' }}>
                                  <div
                                    className="slot-card slot-state-free"
                                    onClick={() => handleOpenBookingModal(pitch, s.start_time)}
                                    style={{
                                      padding: '8px 4px',
                                      borderRadius: '2px',
                                      backgroundColor: '#ECFDF5',
                                      border: '1px solid #10B981',
                                      color: '#047857',
                                      textAlign: 'center',
                                      cursor: 'pointer',
                                      fontSize: '11px',
                                      fontFamily: 'var(--font-mono, monospace)',
                                      fontWeight: '700',
                                      transition: 'background-color 0.15s ease'
                                    }}
                                  >
                                    + TRỐNG
                                  </div>
                                </td>
                              );
                            }

                            return (
                              <td key={pitch.pitch_id} style={{ padding: '4px', borderRight: '1px solid #E2E8F0', backgroundColor: '#FAFAFA' }}>
                                <div className="slot-card slot-state-booked" style={{
                                  padding: '8px 4px',
                                  borderRadius: '2px',
                                  backgroundColor: '#F1F5F9',
                                  color: '#64748B',
                                  textAlign: 'center',
                                  fontSize: '11px',
                                  fontFamily: 'var(--font-mono, monospace)'
                                }}>
                                  ĐÃ KÍN
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      {/* MODAL ĐẶT SÂN LINH HOẠT THỤY SĨ */}
      {bookingModal.isOpen && (
        <div className="modal-overlay booking-modal" onClick={handleCloseBookingModal}>
          <div className="modal-box modal-box--wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0A3D24' }}>
                  ⚽ Xác Nhận Đặt Sân: {bookingModal.pitchName}
                </h3>
                <span style={{ fontSize: '12px', color: '#64748B' }}>
                  Ngày: {formatDisplayDate(selectedDate)}
                </span>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={handleCloseBookingModal}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitBooking}>
              <div className="modal-two-col">
                {/* CỘT TRÁI: THÔNG TIN GIỜ & KHÁCH ĐẶT */}
                <div className="modal-section-card">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                    Giờ bắt đầu:
                  </label>
                  <select
                    value={bookingModal.startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    {startOptions.map((t, idx) => {
                      const isPastOpt = isTimeInPast(selectedDate, t);
                      return (
                        <option
                          key={idx}
                          value={t}
                          disabled={isPastOpt}
                        >
                          {t} {isPastOpt ? '— [Đã qua]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                    Thời lượng thuê:
                  </label>
                  <select
                    value={bookingModal.duration}
                    onChange={(e) => handleDurationChange(Number(e.target.value))}
                    style={{ width: '100%' }}
                  >
                    <option value={60}>60 phút (1 tiếng)</option>
                    <option value={90}>90 phút (1.5 tiếng)</option>
                    <option value={120}>120 phút (2 tiếng)</option>
                    <option value={150}>150 phút (2.5 tiếng)</option>
                    <option value={180}>180 phút (3 tiếng)</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                  Họ tên người đặt:
                </label>
                <input
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                  Số điện thoại:
                </label>
                <input
                  type="text"
                  required
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                  Ghi chú trận đấu (Tùy chọn):
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Cần chuẩn bị bóng trước 5 phút..."
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
                </div>

                {/* CỘT PHẢI: DỊCH VỤ ĐÍNH KÈM & TỔNG THANH TOÁN */}
                <div>
              {/* DỊCH VỤ ĐÍNH KÈM THỤY SĨ */}
              <div style={{
                marginBottom: '14px',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                overflow: 'hidden',
                backgroundColor: '#FFFFFF'
              }}>
                <div
                  onClick={() => setIsServicesOpen(!isServicesOpen)}
                  style={{
                    padding: '10px 14px',
                    backgroundColor: '#F8F9FA',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                    Dịch Vụ & Tiện Ích Kèm Theo ({totalSelectedServiceItems} món)
                  </span>
                  <span style={{ fontSize: '12px', color: '#64748B' }}>
                    {isServicesOpen ? '▲ Thu gọn' : '▼ Mở rộng'}
                  </span>
                </div>

                {isServicesOpen && (
                  <div style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '10px', flexWrap: 'wrap' }}>
                      {[
                        { id: 'all', label: 'Tất cả' },
                        { id: 'rental', label: 'Dụng cụ' },
                        { id: 'fnb', label: 'Nước uống' },
                        { id: 'medical', label: 'Y tế' }
                      ].map(cat => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setServiceCategory(cat.id)}
                          style={{
                            padding: '3px 10px',
                            borderRadius: '4px',
                            border: '1px solid',
                            borderColor: serviceCategory === cat.id ? '#0F172A' : '#E2E8F0',
                            backgroundColor: serviceCategory === cat.id ? '#0F172A' : '#FFFFFF',
                            color: serviceCategory === cat.id ? '#FFFFFF' : '#475569',
                            fontSize: '11px',
                            fontWeight: '600'
                          }}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'grid', gridTemplateColumns: '1fr', gap: '6px' }}>
                      {filteredServices.map(item => {
                        const qty = selectedServices[item.id] || 0;
                        return (
                          <div
                            key={item.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px 10px',
                              border: '1px solid #E2E8F0',
                              borderRadius: '4px',
                              fontSize: '12px'
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: '600', color: '#0F172A' }}>{item.name}</div>
                              <div style={{ color: '#059669', fontFamily: 'var(--font-mono, monospace)' }}>
                                {Number(item.price).toLocaleString('vi-VN')} đ / {item.unit}
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {qty > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateServiceQty(item.id, -1)}
                                    style={{
                                      width: '24px', height: '24px',
                                      border: '1px solid #CBD5E1',
                                      backgroundColor: '#FFFFFF',
                                      color: '#0F172A',
                                      borderRadius: '2px',
                                      padding: 0
                                    }}
                                  >
                                    -
                                  </button>
                                  <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: '700', minWidth: '18px', textAlign: 'center' }}>
                                    {qty}
                                  </span>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUpdateServiceQty(item.id, 1)}
                                style={{
                                  padding: '4px 10px',
                                  border: '1px solid #0F172A',
                                  backgroundColor: qty > 0 ? '#0F172A' : '#FFFFFF',
                                  color: qty > 0 ? '#FFFFFF' : '#0F172A',
                                  borderRadius: '2px',
                                  fontWeight: '600'
                                }}
                              >
                                {qty > 0 ? '+' : '+ Thêm'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* TỔNG TIỀN TẠM TÍNH THỤY SĨ */}
              <div style={{
                backgroundColor: '#F8F9FA',
                border: '1px solid #E2E8F0',
                borderRadius: '4px',
                padding: '14px',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <span>Tiền thuê sân ({bookingModal.duration}p):</span>
                  <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: '700' }}>
                    {estimated.total.toLocaleString('vi-VN')} đ
                  </span>
                </div>
                {membershipDiscountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px', color: '#B45309', fontWeight: '600' }}>
                    <span>Ưu đãi {membershipBenefit.displayName} (-{membershipBenefit.discountPercent}%):</span>
                    <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: '700' }}>
                      -{membershipDiscountAmount.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                )}
                {totalServiceCost > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px', color: '#059669' }}>
                    <span>Tiền dịch vụ kèm theo:</span>
                    <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: '700' }}>
                      +{totalServiceCost.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  borderTop: '1px solid #E2E8F0',
                  paddingTop: '8px',
                  marginTop: '6px'
                }}>
                  <span style={{ fontSize: '14px', fontWeight: '800' }}>TỔNG THANH TOÁN:</span>
                  <span style={{ fontSize: '20px', fontWeight: '800', fontFamily: 'var(--font-mono, monospace)', color: '#059669' }}>
                    {grandTotal.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              </div>
                </div>
              </div>

              {/* CẢNH BÁO QUY ĐỊNH */}
              {!bookingValidation.isValid && (
                <div style={{
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FEE2E2',
                  color: '#DC2626',
                  padding: '10px 14px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  marginBottom: '16px'
                }}>
                  {bookingValidation.message}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseBookingModal}
                  style={{
                    flex: 1,
                    backgroundColor: '#FFFFFF',
                    color: '#0F172A',
                    border: '1px solid #CBD5E1',
                    padding: '11px',
                    borderRadius: '4px',
                    fontWeight: '600'
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!bookingValidation.isValid}
                  style={{
                    flex: 2,
                    backgroundColor: '#059669',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '11px',
                    borderRadius: '4px',
                    fontWeight: '700',
                    opacity: bookingValidation.isValid ? 1 : 0.5,
                    cursor: bookingValidation.isValid ? 'pointer' : 'not-allowed',
                    boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)'
                  }}
                >
                  Xác Nhận Đặt Sân ({grandTotal.toLocaleString('vi-VN')} đ)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP CHI TIẾT SÂN */}
      <PitchDetailModal
        pitchId={selectedDetailPitchId}
        isOpen={Boolean(selectedDetailPitchId)}
        onClose={() => setSelectedDetailPitchId(null)}
        onBookPitch={() => setSelectedDetailPitchId(null)}
      />
    </div>
  );
}

export default CustomerBookingPage;
