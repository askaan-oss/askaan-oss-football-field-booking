import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient from '../api/axiosClient';

const MOCK_PREVIEW_STATS = {
  summary: {
    totalMatches: 14,
    matchesThisMonth: 4,
    totalHoursPlayed: 18.5,
    favoritePitch: { id: 4, name: 'Sân 5 A', type: 'Sân 5', matchCount: 8 },
    lastMatchAt: '2026-11-25 19:00:00'
  },
  matches: [
    {
      id: 108,
      pitch_id: 4,
      pitch_name: 'Sân 5 A',
      pitch_type: 'Sân 5',
      booking_date: '2026-11-25',
      start_time: '19:00:00',
      end_time: '20:30:00',
      duration_hours: 1.5,
      status: 'completed',
      payment_status: 'paid',
      total_price: 270000
    },
    {
      id: 102,
      pitch_id: 6,
      pitch_name: 'Sân 7 A',
      pitch_type: 'Sân 7',
      booking_date: '2026-11-18',
      start_time: '17:30:00',
      end_time: '19:00:00',
      duration_hours: 1.5,
      status: 'completed',
      payment_status: 'paid',
      total_price: 420000
    }
  ]
};

const PERIOD_OPTIONS = [
  { key: 'all', label: 'Tất Cả' },
  { key: 'month', label: 'Tháng Này' },
  { key: 'year', label: 'Năm Nay' }
];

function CustomerMatchStatsSection({ customerId = 'me', previewMode = false }) {
  const navigate = useNavigate();
  const [period, setPeriod] = useState('all');
  const [stats, setStats] = useState(previewMode ? MOCK_PREVIEW_STATS : null);
  const [loading, setLoading] = useState(!previewMode);
  const [error, setError] = useState('');
  const [showHistoryList, setShowHistoryList] = useState(true);

  const fetchMatchStats = useCallback(async () => {
    if (previewMode) {
      setStats(MOCK_PREVIEW_STATS);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await axiosClient.get(`/customers/${customerId}/match-stats`, {
        params: { period }
      });
      if (res.data?.success) {
        setStats(res.data.data);
      } else {
        setError(res.data?.message || 'Không thể tải thống kê trận đấu.');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Lỗi kết nối khi tải thống kê số trận đã đá.'
      );
    } finally {
      setLoading(false);
    }
  }, [customerId, period, previewMode]);

  useEffect(() => {
    fetchMatchStats();
  }, [fetchMatchStats]);

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '--/--/----';
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const formatTime = (timeStr) => {
    if (!timeStr) return '--:--';
    return String(timeStr).substring(0, 5);
  };

  const summary = stats?.summary || {
    totalMatches: 0,
    matchesThisMonth: 0,
    totalHoursPlayed: 0,
    favoritePitch: null,
    lastMatchAt: null
  };
  const matches = stats?.matches || [];

  return (
    <section
      style={{
        marginBottom: '28px',
        border: '1px solid #E2E8F0',
        borderRadius: '4px',
        backgroundColor: '#FFFFFF',
        overflow: 'hidden'
      }}
    >
      {/* HEADER KHU VỰC THỐNG KÊ (UI 3.0 SWISS ARCHITECTURAL) */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid #E2E8F0',
          backgroundColor: '#F8F9FA',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ECFDF5',
              color: '#047857',
              border: '1px solid #A7F3D0',
              padding: '2px 8px',
              borderRadius: '2px',
              fontSize: '10px',
              fontWeight: '700',
              fontFamily: 'var(--font-mono, monospace)',
              marginBottom: '6px',
              letterSpacing: '0.5px'
            }}
          >
            ● PLAYER ACTIVITY STATS {previewMode ? '• UI PREVIEW' : ''}
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: '900',
              color: '#0A3D24',
              letterSpacing: '-0.3px'
            }}
          >
            Thống Kê Số Trận Đã Đá
          </h2>
        </div>

        {/* BỘ LỌC KHOẢNG THỜI GIAN */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '2px',
                  border: active ? '1px solid #059669' : '1px solid #CBD5E1',
                  backgroundColor: active ? '#059669' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#475569',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-mono, monospace)'
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* LOADING SKELETON */}
      {loading && (
        <div style={{ padding: '20px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '12px',
              marginBottom: '16px'
            }}
          >
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                style={{
                  height: '82px',
                  backgroundColor: '#F1F5F9',
                  border: '1px solid #E2E8F0',
                  borderRadius: '4px'
                }}
              />
            ))}
          </div>
          <div
            style={{
              height: '96px',
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '4px'
            }}
          />
        </div>
      )}

      {/* ERROR STATE */}
      {!loading && error && (
        <div
          style={{
            padding: '24px 20px',
            backgroundColor: '#FEF2F2',
            borderBottom: '1px solid #FECACA',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ color: '#DC2626', fontSize: '13px', fontWeight: '600' }}>
            ⚠️ {error}
          </div>
          <button
            type="button"
            onClick={fetchMatchStats}
            style={{
              backgroundColor: '#FFFFFF',
              color: '#DC2626',
              border: '1px solid #FECACA',
              padding: '6px 14px',
              borderRadius: '2px',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            Thử Lại
          </button>
        </div>
      )}

      {/* DATA LOADED */}
      {!loading && !error && (
        <>
          {/* 4 KPI CARDS (1PX SWISS GRID MATRIX) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1px',
              backgroundColor: '#E2E8F0',
              borderBottom: '1px solid #E2E8F0'
            }}
          >
            {/* KPI 1: TỔNG SỐ TRẬN ĐÃ ĐÁ */}
            <div style={{ backgroundColor: '#FFFFFF', padding: '16px 20px' }}>
              <div
                style={{
                  fontSize: '11px',
                  color: '#047857',
                  fontWeight: '700',
                  fontFamily: 'var(--font-mono, monospace)'
                }}
              >
                TỔNG TRẬN ĐÃ ĐÁ
              </div>
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: '900',
                  fontFamily: 'var(--font-mono, monospace)',
                  color: '#059669',
                  marginTop: '4px',
                  lineHeight: '1.1'
                }}
              >
                {summary.totalMatches}
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748B', marginLeft: '6px' }}>
                  trận
                </span>
              </div>
            </div>

            {/* KPI 2: SỐ TRẬN THÁNG NÀY */}
            <div style={{ backgroundColor: '#FFFFFF', padding: '16px 20px' }}>
              <div
                style={{
                  fontSize: '11px',
                  color: '#1D4ED8',
                  fontWeight: '700',
                  fontFamily: 'var(--font-mono, monospace)'
                }}
              >
                TRẬN TRONG THÁNG NÀY
              </div>
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: '900',
                  fontFamily: 'var(--font-mono, monospace)',
                  color: '#2563EB',
                  marginTop: '4px',
                  lineHeight: '1.1'
                }}
              >
                {summary.matchesThisMonth}
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748B', marginLeft: '6px' }}>
                  trận
                </span>
              </div>
            </div>

            {/* KPI 3: TỔNG GIỜ RA SÂN */}
            <div style={{ backgroundColor: '#FFFFFF', padding: '16px 20px' }}>
              <div
                style={{
                  fontSize: '11px',
                  color: '#64748B',
                  fontWeight: '700',
                  fontFamily: 'var(--font-mono, monospace)'
                }}
              >
                TỔNG GIỜ RA SÂN
              </div>
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: '900',
                  fontFamily: 'var(--font-mono, monospace)',
                  color: '#0F172A',
                  marginTop: '4px',
                  lineHeight: '1.1'
                }}
              >
                {summary.totalHoursPlayed}
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748B', marginLeft: '6px' }}>
                  giờ
                </span>
              </div>
            </div>

            {/* KPI 4: SÂN HAY ĐÁ NHẤT */}
            <div style={{ backgroundColor: '#FFFFFF', padding: '16px 20px' }}>
              <div
                style={{
                  fontSize: '11px',
                  color: '#B45309',
                  fontWeight: '700',
                  fontFamily: 'var(--font-mono, monospace)'
                }}
              >
                SÂN HAY ĐÁ NHẤT
              </div>
              <div
                style={{
                  fontSize: '16px',
                  fontWeight: '800',
                  color: '#0F172A',
                  marginTop: '6px',
                  lineHeight: '1.25'
                }}
              >
                {summary.favoritePitch ? summary.favoritePitch.name : 'Chưa có dữ liệu'}
              </div>
              <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px', fontFamily: 'var(--font-mono, monospace)' }}>
                {summary.favoritePitch
                  ? `${summary.favoritePitch.type} • ${summary.favoritePitch.matchCount} lần ra sân`
                  : 'Đặt sân & check-in để ghi nhận'}
              </div>
            </div>
          </div>

          {/* EMPTY STATE (0 TRẬN) */}
          {matches.length === 0 ? (
            <div style={{ padding: '28px 20px', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
              <div style={{ fontSize: '30px', marginBottom: '8px' }}>⚽</div>
              <div style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A', marginBottom: '4px' }}>
                Bạn chưa có trận đấu nào hoàn tất trong khoảng thời gian này
              </div>
              <p style={{ fontSize: '13px', color: '#64748B', margin: '0 0 16px 0' }}>
                Các đơn đặt sân đã check-in hoặc hoàn tất sẽ tự động được thống kê tại đây.
              </p>
              <button
                type="button"
                onClick={() => navigate('/booking')}
                style={{
                  backgroundColor: '#059669',
                  color: '#FFFFFF',
                  border: '1px solid #047857',
                  padding: '9px 18px',
                  borderRadius: '4px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                ⚽ Đặt Sân Ngay &rarr;
              </button>
            </div>
          ) : (
            <div>
              {/* THANH TIÊU ĐỀ DANH SÁCH TRẬN ĐÃ ĐÁ */}
              <div
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#FFFFFF',
                  borderBottom: showHistoryList ? '1px solid #E2E8F0' : 'none',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: '800',
                    color: '#475569',
                    fontFamily: 'var(--font-mono, monospace)'
                  }}
                >
                  LỊCH SỬ CÁC TRẬN ĐÃ HOÀN TẤT ({matches.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowHistoryList((prev) => !prev)}
                  style={{
                    background: 'transparent',
                    border: '1px solid #CBD5E1',
                    borderRadius: '2px',
                    padding: '4px 10px',
                    fontSize: '11px',
                    fontWeight: '700',
                    color: '#475569',
                    cursor: 'pointer'
                  }}
                >
                  {showHistoryList ? 'Thu gọn ▲' : 'Xem chi tiết ▼'}
                </button>
              </div>

              {showHistoryList && (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {matches.map((m, idx) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '12px 20px',
                        borderBottom: idx < matches.length - 1 ? '1px solid #F1F5F9' : 'none',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '700',
                            fontFamily: 'var(--font-mono, monospace)',
                            color: '#64748B',
                            backgroundColor: '#F1F5F9',
                            padding: '3px 7px',
                            borderRadius: '2px'
                          }}
                        >
                          #{m.id}
                        </span>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>
                            {m.pitch_name}{' '}
                            <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748B' }}>
                              ({m.pitch_type})
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              color: '#475569',
                              fontFamily: 'var(--font-mono, monospace)',
                              marginTop: '2px'
                            }}
                          >
                            📅 {formatDisplayDate(m.booking_date)} • ⏰ {formatTime(m.start_time)} -{' '}
                            {formatTime(m.end_time)} ({m.duration_hours}h)
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span
                          style={{
                            backgroundColor: m.status === 'checked_in' ? '#ECFEFF' : '#ECFDF5',
                            color: m.status === 'checked_in' ? '#0891B2' : '#059669',
                            border:
                              m.status === 'checked_in'
                                ? '1px solid #A5F3FC'
                                : '1px solid #A7F3D0',
                            padding: '2px 8px',
                            borderRadius: '2px',
                            fontSize: '11px',
                            fontWeight: '700',
                            fontFamily: 'var(--font-mono, monospace)'
                          }}
                        >
                          {m.status === 'checked_in' ? '● ĐANG ĐÁ' : '✓ HOÀN TẤT'}
                        </span>
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: '800',
                            fontFamily: 'var(--font-mono, monospace)',
                            color: '#0F172A'
                          }}
                        >
                          {Number(m.total_price || 0).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default CustomerMatchStatsSection;

