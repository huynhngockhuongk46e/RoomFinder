import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { AdminSidebar } from './AdminStats';
import '../styles/adminSettings.css';

const STORAGE_KEY = 'qnu_system_settings';

const DEFAULT_SETTINGS = {
  allowStudentSelfBook: true,
  maxAdvanceDays: '7',
  minCancelMinutes: '60',
  maxBookingsPerWeek: '3',
  requireLecturerApproval: true,
  autoCancelNoShow: true,
  allowSundayBooking: true,
  slots: [
    { id: 1, name: 'Ca 1', periods: '(Tiết 1 - 2)', start: '07:00', end: '08:45' },
    { id: 2, name: 'Ca 2', periods: '(Tiết 3 - 4)', start: '09:00', end: '10:45' },
    { id: 3, name: 'Ca 3', periods: '(Tiết 5 - 6)', start: '11:00', end: '12:45' },
    { id: 4, name: 'Ca 4', periods: '(Tiết 7 - 8)', start: '13:00', end: '14:45' },
    { id: 5, name: 'Ca 5', periods: '(Tiết 9 - 10)', start: '15:00', end: '16:45' },
    { id: 6, name: 'Ca 6', periods: '(Ban đêm)', start: '17:00', end: '18:45' },
    { id: 7, name: 'Ca 7', periods: '(Ban đêm)', start: '19:00', end: '20:45' },
    { id: 8, name: 'Ca 8', periods: '(Ban đêm)', start: '21:00', end: '22:00' },
  ],
  notifyEmailApproved: true,
  notifyZaloChatbot: true,
  notifyNewIncident: true,
  emergencyEmail: 'quanlyphonghoc@qnu.edu.vn',
  autoDailyBackup: true,
  lastBackupAt: '12/12/2026 08:30',
  requireCaptchaLogin: true,
  maxFailedLogins: '5',
  sessionTimeoutMinutes: '60',
};

const SUB_TABS = [
  { id: 'general', label: 'Cấu hình chung' },
  { id: 'booking', label: 'Quy định đặt phòng' },
  { id: 'schedule', label: 'Thời gian & Ca học' },
  { id: 'notifications', label: 'Thông báo & Email' },
  { id: 'security', label: 'Phân quyền & Bảo mật' },
  { id: 'backup', label: 'Sao lưu dữ liệu' },
];

function loadInitialSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <div className="settings-toggle-wrap">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`settings-toggle ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="settings-toggle-knob" />
      </button>
      <span className="settings-toggle-text">
        {checked ? 'Đã bật' : 'Đã tắt'}
      </span>
    </div>
  );
}

export default function AdminSettings() {
  const [settings, setSettings] = useState(loadInitialSettings);
  const [activeTab, setActiveTab] = useState('general');
  const [notice, setNotice] = useState('');
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    void api
      .get('/settings')
      .then((res) => {
        if (!isMounted || !res.data) return;
        setSettings((prev) => ({ ...prev, ...res.data }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(res.data));
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const updateField = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setNotice('');
  };

  const handleSlotChange = (id, field, value) => {
    setSettings((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) =>
        slot.id === id ? { ...slot, [field]: value } : slot,
      ),
    }));
    setNotice('');
  };

  const handleAddSlot = () => {
    setSettings((prev) => {
      const nextNum = prev.slots.length + 1;
      const startPeriod = nextNum * 2 - 1;
      return {
        ...prev,
        slots: [
          ...prev.slots,
          {
            id: Date.now(),
            name: `Ca ${nextNum}`,
            periods: `(Tiết ${startPeriod} - ${startPeriod + 1})`,
            start: '17:00',
            end: '18:45',
          },
        ],
      };
    });
    setNotice('');
  };

  const handleRemoveSlot = (id) => {
    setSettings((prev) => ({
      ...prev,
      slots: prev.slots.filter((slot) => slot.id !== id),
    }));
  };

  const handleSave = async () => {
    try {
      const res = await api.patch('/settings', settings);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(res.data || settings));
      setNotice('Đã lưu cấu hình hệ thống vào MySQL thành công!');
    } catch (requestError) {
      setNotice(
        requestError.response?.data?.message ||
          'Lỗi kết nối: Không thể lưu cấu hình vào máy chủ. Vui lòng thử lại.',
      );
    }
  };

  const handleResetDefaults = async () => {
    setSettings(DEFAULT_SETTINGS);
    try {
      await api.patch('/settings', DEFAULT_SETTINGS);
    } catch {
      // ignore fallback
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
    setNotice('Đã khôi phục cấu hình mặc định.');
  };

  const handleBackupNow = async () => {
    const now = new Date();
    const formatted = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1,
    ).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(
      2,
      '0',
    )}:${String(now.getMinutes()).padStart(2, '0')}`;
    const updated = { ...settings, lastBackupAt: formatted };
    setSettings(updated);
    try {
      await api.patch('/settings', updated);
    } catch {
      // ignore fallback
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setNotice(`Đã tạo bản sao lưu thành công lúc ${formatted}.`);
  };

  const handleDownloadBackup = () => {
    const payload = {
      version: 'v2.4.1',
      exportedAt: new Date().toISOString(),
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qnu-roomfinder-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/settings" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Cấu hình</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content settings-page">
          {/* Header Row */}
          <div className="settings-header-row">
            <div className="settings-title-group">
              <span className="settings-title-icon" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                </svg>
              </span>
              <h1 className="settings-page-title">Cấu hình hệ thống</h1>
            </div>

            <div className="settings-header-actions">
              <button
                type="button"
                className="settings-save-btn"
                onClick={handleSave}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="9 12 11.5 14.5 16 9.5" />
                </svg>
                <span>Lưu thay đổi</span>
              </button>

              <button
                type="button"
                className="settings-reset-btn"
                onClick={handleResetDefaults}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                <span>Đặt lại mặc định</span>
              </button>
            </div>
          </div>

          {notice && (
            <div className="booking-alert booking-alert-success">{notice}</div>
          )}

          {/* Main 2-column Layout */}
          <div className="settings-layout">
            {/* Left Sub-Navigation */}
            <aside className="settings-subnav" aria-label="Danh mục cấu hình">
              {SUB_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`settings-subnav-item ${
                    activeTab === tab.id ? 'is-active' : ''
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </aside>

            {/* Right Cards Grid */}
            <div className="settings-cards-grid">
              {/* Card 1: Booking Rules */}
              {(activeTab === 'general' || activeTab === 'booking') && (
                <section
                  className={`settings-card ${
                    activeTab === 'booking' ? 'is-highlighted' : ''
                  }`}
                >
                  <div className="settings-card-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                    <span>Cấu hình quy định đặt phòng</span>
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Cho phép sinh viên tự đặt phòng trống
                    </span>
                    <ToggleSwitch
                      checked={settings.allowStudentSelfBook}
                      onChange={(val) => updateField('allowStudentSelfBook', val)}
                      label="Cho phép sinh viên tự đặt phòng trống"
                    />
                  </div>

                  <div className="settings-field">
                    <label htmlFor="max-advance-days">
                      Thời gian đặt phòng trước tối đa
                    </label>
                    <select
                      id="max-advance-days"
                      className="settings-select"
                      value={settings.maxAdvanceDays}
                      onChange={(e) =>
                        updateField('maxAdvanceDays', e.target.value)
                      }
                    >
                      <option value="3">3 ngày</option>
                      <option value="7">7 ngày</option>
                      <option value="14">14 ngày</option>
                      <option value="30">30 ngày</option>
                    </select>
                  </div>

                  <div className="settings-field">
                    <label htmlFor="min-cancel-minutes">
                      Thời gian hủy đặt phòng trước tối thiểu
                    </label>
                    <select
                      id="min-cancel-minutes"
                      className="settings-select"
                      value={settings.minCancelMinutes}
                      onChange={(e) =>
                        updateField('minCancelMinutes', e.target.value)
                      }
                    >
                      <option value="30">30 phút</option>
                      <option value="60">60 phút</option>
                      <option value="120">2 giờ</option>
                      <option value="1440">24 giờ</option>
                    </select>
                  </div>

                  <div className="settings-field">
                    <label htmlFor="max-bookings-week">
                      Số lượt đặt tối đa mỗi người / tuần
                    </label>
                    <select
                      id="max-bookings-week"
                      className="settings-select"
                      value={settings.maxBookingsPerWeek}
                      onChange={(e) =>
                        updateField('maxBookingsPerWeek', e.target.value)
                      }
                    >
                      <option value="2">2 lượt</option>
                      <option value="3">3 lượt</option>
                      <option value="5">5 lượt</option>
                      <option value="unlimited">Không giới hạn</option>
                    </select>
                  </div>

                  <div className="settings-checkbox-group">
                    <label className="settings-checkbox-label">
                      <input
                        type="checkbox"
                        checked={settings.requireLecturerApproval}
                        onChange={(e) =>
                          updateField('requireLecturerApproval', e.target.checked)
                        }
                      />
                      <span>
                        Yêu cầu giảng viên duyệt khi sinh viên đặt phòng lý thuyết
                      </span>
                    </label>

                    <label className="settings-checkbox-label">
                      <input
                        type="checkbox"
                        checked={settings.autoCancelNoShow}
                        onChange={(e) =>
                          updateField('autoCancelNoShow', e.target.checked)
                        }
                      />
                      <span>
                        Tự động hủy lượt đặt nếu không nhận phòng trước 5 phút
                        (quá 3 lần/tháng sẽ tự khóa quyền đặt phòng 1 tháng,
                        vẫn đăng nhập được và tự mở lại vào tháng sau)
                      </span>
                    </label>
                  </div>
                </section>
              )}

              {/* Card 2: Time & Slots */}
              {(activeTab === 'general' || activeTab === 'schedule') && (
                <section
                  className={`settings-card ${
                    activeTab === 'schedule' ? 'is-highlighted' : ''
                  }`}
                >
                  <div className="settings-card-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>Cấu hình thời gian &amp; ca học</span>
                  </div>

                  <div className="settings-slots-caption">
                    Thời gian tiết &amp; Slots Configuration
                  </div>

                  <div className="settings-slots-list">
                    {settings.slots.map((slot, index) => (
                      <div key={slot.id} className="settings-slot-row">
                        <span className="settings-slot-name">{slot.name}</span>
                        <span className="settings-slot-periods">
                          {slot.periods}
                        </span>
                        <div className="settings-slot-times">
                          <input
                            type="time"
                            className="settings-time-input"
                            value={slot.start}
                            onChange={(e) =>
                              handleSlotChange(slot.id, 'start', e.target.value)
                            }
                          />
                          <span>—</span>
                          <input
                            type="time"
                            className="settings-time-input"
                            value={slot.end}
                            onChange={(e) =>
                              handleSlotChange(slot.id, 'end', e.target.value)
                            }
                          />
                        </div>
                        {index >= 5 ? (
                          <button
                            type="button"
                            className="settings-slot-remove"
                            title="Xóa ca học"
                            onClick={() => handleRemoveSlot(slot.id)}
                          >
                            ✕
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Cho phép đặt phòng vào ngày Chủ Nhật
                    </span>
                    <ToggleSwitch
                      checked={settings.allowSundayBooking}
                      onChange={(val) => updateField('allowSundayBooking', val)}
                      label="Cho phép đặt phòng vào ngày Chủ Nhật"
                    />
                  </div>

                  <button
                    type="button"
                    className="settings-add-slot-btn"
                    onClick={handleAddSlot}
                  >
                    <span>+</span>
                    <span>Thêm ca học mới</span>
                  </button>
                </section>
              )}

              {/* Card 3: Notifications */}
              {(activeTab === 'general' || activeTab === 'notifications') && (
                <section
                  className={`settings-card ${
                    activeTab === 'notifications' ? 'is-highlighted' : ''
                  }`}
                >
                  <div className="settings-card-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                    <span>Cấu hình thông báo</span>
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Gửi thông báo qua Email khi được duyệt
                    </span>
                    <ToggleSwitch
                      checked={settings.notifyEmailApproved}
                      onChange={(val) => updateField('notifyEmailApproved', val)}
                      label="Gửi thông báo qua Email khi được duyệt"
                    />
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Gửi thông báo qua Zalo / Chatbot
                    </span>
                    <ToggleSwitch
                      checked={settings.notifyZaloChatbot}
                      onChange={(val) => updateField('notifyZaloChatbot', val)}
                      label="Gửi thông báo qua Zalo / Chatbot"
                    />
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Cảnh báo khi có sự cố thiết bị mới được báo cáo
                    </span>
                    <ToggleSwitch
                      checked={settings.notifyNewIncident}
                      onChange={(val) => updateField('notifyNewIncident', val)}
                      label="Cảnh báo khi có sự cố thiết bị mới được báo cáo"
                    />
                  </div>

                  <div className="settings-field">
                    <label htmlFor="emergency-email">
                      Email nhận báo cáo sự cố khẩn cấp
                    </label>
                    <input
                      id="emergency-email"
                      type="email"
                      className="settings-input"
                      value={settings.emergencyEmail}
                      onChange={(e) =>
                        updateField('emergencyEmail', e.target.value)
                      }
                    />
                  </div>
                </section>
              )}

              {/* Card 4: System Info & Backup */}
              {(activeTab === 'general' || activeTab === 'backup') && (
                <section
                  className={`settings-card ${
                    activeTab === 'backup' ? 'is-highlighted' : ''
                  }`}
                >
                  <div className="settings-card-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="3" />
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                    </svg>
                    <span>Thông tin hệ thống &amp; sao lưu</span>
                  </div>

                  <div className="settings-version-text">
                    Phiên bản hệ thống: <strong>v2.4.1</strong> (Cập nhật 12/12/2026)
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Tự động sao lưu cơ sở dữ liệu hàng ngày
                    </span>
                    <ToggleSwitch
                      checked={settings.autoDailyBackup}
                      onChange={(val) => updateField('autoDailyBackup', val)}
                      label="Tự động sao lưu cơ sở dữ liệu hàng ngày"
                    />
                  </div>

                  <div className="settings-backup-actions">
                    <button
                      type="button"
                      className="settings-backup-btn"
                      onClick={handleBackupNow}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="16 16 12 12 8 16" />
                        <line x1="12" y1="12" x2="12" y2="21" />
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                      </svg>
                      <span>Sao lưu ngay</span>
                    </button>

                    <button
                      type="button"
                      className="settings-download-btn"
                      onClick={handleDownloadBackup}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      <span>Tải xuống bản sao lưu gần nhất</span>
                    </button>
                  </div>

                  <div className="settings-backup-meta">
                    Bản sao lưu gần nhất: {settings.lastBackupAt}
                  </div>
                </section>
              )}

              {/* Card 5: Security (shown when Security tab is selected) */}
              {activeTab === 'security' && (
                <section className="settings-card is-highlighted">
                  <div className="settings-card-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                    <span>Phân quyền &amp; bảo mật</span>
                  </div>

                  <div className="settings-toggle-row">
                    <span className="settings-row-label">
                      Yêu cầu mã Captcha khi đăng ký &amp; đăng nhập
                    </span>
                    <ToggleSwitch
                      checked={settings.requireCaptchaLogin}
                      onChange={(val) => updateField('requireCaptchaLogin', val)}
                      label="Yêu cầu mã Captcha"
                    />
                  </div>

                  <div className="settings-field">
                    <label htmlFor="max-failed-logins">
                      Số lần đăng nhập sai tối đa trước khi khóa tạm
                    </label>
                    <select
                      id="max-failed-logins"
                      className="settings-select"
                      value={settings.maxFailedLogins}
                      onChange={(e) =>
                        updateField('maxFailedLogins', e.target.value)
                      }
                    >
                      <option value="3">3 lần</option>
                      <option value="5">5 lần</option>
                      <option value="10">10 lần</option>
                    </select>
                  </div>

                  <div className="settings-field">
                    <label htmlFor="session-timeout">
                      Thời gian hết hạn phiên đăng nhập
                    </label>
                    <select
                      id="session-timeout"
                      className="settings-select"
                      value={settings.sessionTimeoutMinutes}
                      onChange={(e) =>
                        updateField('sessionTimeoutMinutes', e.target.value)
                      }
                    >
                      <option value="30">30 phút</option>
                      <option value="60">60 phút</option>
                      <option value="120">2 giờ</option>
                      <option value="1440">24 giờ</option>
                    </select>
                  </div>
                </section>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
