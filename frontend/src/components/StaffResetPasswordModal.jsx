import React, { useState, useEffect } from 'react';
import axiosClient from '../api/axiosClient';

function StaffResetPasswordModal({ isOpen, onClose, initialCustomer = null }) {
  const [phone, setPhone] = useState('');
  const [newPassword, setNewPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPhone(initialCustomer?.phone || '');
      setNewPassword('123456');
      setError('');
      setSuccessInfo(null);
      setCopied(false);
    }
  }, [isOpen, initialCustomer]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);

    const cleanPhone = phone.trim();
    const cleanPass = newPassword.trim() || '123456';

    if (!cleanPhone && !initialCustomer?.id) {
      setError('Vui lòng nhập số điện thoại của khách hàng.');
      return;
    }

    if (cleanPass.length < 6) {
      setError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }

    try {
      setLoading(true);
      const res = await axiosClient.post('/auth/staff-reset-customer-password', {
        customer_id: initialCustomer?.id || undefined,
        phone: cleanPhone || undefined,
        default_password: cleanPass
      });

      if (res.data?.success) {
        setSuccessInfo({
          message: res.data.message,
          password: res.data.data?.default_password || cleanPass,
          phone: res.data.data?.phone || cleanPhone
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đặt lại mật khẩu cho khách hàng.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPassword = () => {
    if (!successInfo?.password) return;
    try {
      navigator.clipboard.writeText(successInfo.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 1200 }} onClick={onClose}>
      <div
        className="modal-box modal-box--compact"
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: '#FFFFFF', borderTop: '4px solid #059669' }}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0, color: '#0A3D24', fontSize: '18px', fontWeight: 800 }}>
              🔑 Cấp Lại Mật Khẩu Khách Hàng
            </h3>
            {initialCustomer?.full_name && (
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                Khách hàng: <strong>{initialCustomer.full_name}</strong> ({initialCustomer.phone})
              </div>
            )}
          </div>
          <button type="button" className="btn-close" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="error-alert">⚠️ {error}</div>}

        {successInfo ? (
          <div>
            <div style={{
              backgroundColor: '#ECFDF5',
              border: '1px solid #A7F3D0',
              borderRadius: '6px',
              padding: '14px 16px',
              color: '#065F46',
              fontSize: '13.5px',
              lineHeight: 1.5,
              marginBottom: '16px'
            }}>
              ✅ {successInfo.message}
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '6px',
              padding: '12px 14px',
              marginBottom: '18px',
              gap: '10px',
              flexWrap: 'wrap'
            }}>
              <div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>Mật khẩu mới cấp cho SĐT {successInfo.phone}:</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#0A3D24', fontFamily: 'var(--font-mono, monospace)' }}>
                  {successInfo.password}
                </div>
              </div>
              <button type="button" className="btn-secondary" onClick={handleCopyPassword}>
                {copied ? '✓ Đã sao chép' : '📋 Sao chép MK'}
              </button>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-action-primary" onClick={onClose}>
                Hoàn tất
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Số điện thoại khách hàng <span style={{ color: '#DC2626' }}>*</span></label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Nhập SĐT khách hàng (VD: 0987654321)"
                disabled={Boolean(initialCustomer?.id)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu mới cấp lại (mặc định: 123456)</label>
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                required
                style={{ width: '100%', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700 }}
              />
              <small style={{ color: '#64748B', fontSize: '12px', display: 'block', marginTop: '4px' }}>
                Khách hàng có thể dùng mật khẩu này để đăng nhập lại ngay và tự đổi mật khẩu mới trong tài khoản.
              </small>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
                Hủy
              </button>
              <button type="submit" className="btn-action-primary" disabled={loading}>
                {loading ? '⏳ Đang xử lý...' : '🔑 Xác Nhận Cấp Lại Mật Khẩu'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default StaffResetPasswordModal;
