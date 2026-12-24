import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import '../styles/adminOverview.css';

const numberFormatter = new Intl.NumberFormat('vi-VN');

function IconLayoutGrid() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function IconDoor() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 4h3a2 2 0 0 1 2 2v14" />
      <path d="M2 20h3" />
      <path d="M13 20h9" />
      <path d="M10 12v.01" />
      <path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z" />
    </svg>
  );
}

function IconCheckSquare() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 11 12 14 22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

function IconAlertTriangle() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconBarChart() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
      <line x1="3" y1="20" x2="21" y2="20" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconLogOut() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

const navigationItems = [
  { label: 'Tổng quan', icon: <IconLayoutGrid />, path: '/admin/stats' },
  { label: 'Thời khóa biểu', icon: <IconCalendar />, path: '/admin/schedules' },
  { label: 'Quản lý phòng', icon: <IconDoor />, path: '/admin/rooms' },
  { label: 'Lượt đặt phòng', icon: <IconCheckSquare />, path: '/admin/bookings' },
  { label: 'Báo cáo sự cố', icon: <IconAlertTriangle />, path: '/admin/incidents' },
  { label: 'Tài khoản', icon: <IconUsers />, path: '/admin/users' },
  { label: 'Thống kê', icon: <IconBarChart />, path: '/admin/analytics' },
  { label: 'Cấu hình', icon: <IconSettings />, path: '/admin/settings' },
];

export function AdminSidebar({ activePath, user }) {
  const navigate = useNavigate();

  return (
    <aside className="sidebar-new">
      <div className="sidebar-brand">
        <div className="logo-icon">
          <img src="/logo.png" alt="Logo" />
        </div>
        <div className="sidebar-brand-copy">
          Hệ thống đặt phòng<br />
          học trống trong trường<br />
          đại học
        </div>
      </div>

      <nav className="sidebar-menu-new" aria-label="Điều hướng quản trị">
        {navigationItems.map((item) => {
          const isActive = item.path === activePath;
          return (
            <button
              key={item.label}
              type="button"
              className={`sidebar-menu-item ${isActive ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
              aria-current={isActive ? 'page' : undefined}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-profile">
        <div className="avatar">
          {user?.fullName
            ? user.fullName.trim().split(/\s+/).slice(-1)[0][0].toUpperCase()
            : 'QT'}
        </div>
        <div className="sidebar-profile-copy">
          <strong>{user?.fullName || 'Quản trị viên'}</strong>
          <span>{user?.email || 'admin@qnu.edu.vn'}</span>
        </div>
      </div>
    </aside>
  );
}

const bookingStatusClasses = {
  'Đang sử dụng': 'blue',
  'Chờ duyệt': 'yellow',
  'Đã đặt': 'green',
  'Hoàn thành': 'gray',
  'Kết thúc sớm': 'gray',
  'Tự hủy - No-show': 'yellow',
  'Đã hủy': 'red',
  'Không được duyệt': 'red',
};

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
}

function fetchDashboard() {
  return api.get('/statistics').then((response) => response.data);
}

function formatTime(value) {
  return value ? String(value).slice(0, 5) : '--:--';
}

function formatIncidentTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRoleName(role) {
  if (role === 'LECTURER') return 'Giảng viên';
  if (role === 'STUDENT') return 'Sinh viên';
  if (role === 'ADMIN') return 'Quản trị viên';
  return '—';
}

export default function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [user] = useState(getStoredUser);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setDashboard(await fetchDashboard());
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Không thể tải dữ liệu tổng quan từ máy chủ.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    fetchDashboard()
      .then((data) => {
        if (isMounted) setDashboard(data);
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(
            requestError.response?.data?.message ||
              'Không thể tải dữ liệu tổng quan từ máy chủ.',
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredBookings = useMemo(() => {
    const bookings = dashboard?.recentBookings || [];
    const query = search.trim().toLocaleLowerCase('vi');
    if (!query) return bookings;
    return bookings.filter((booking) =>
      [
        booking.room?.name,
        booking.user?.fullName,
        booking.user?.role,
        booking.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('vi').includes(query)),
    );
  }, [dashboard, search]);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const availableRooms = dashboard?.availableRooms ?? 0;
  const totalActiveRooms = dashboard?.totalActiveRooms ?? 0;
  const availablePercent =
    totalActiveRooms > 0
      ? Math.min(100, Math.max(0, Math.round((availableRooms / totalActiveRooms) * 100)))
      : 0;
  const newIncidentsCount = dashboard?.newIncidents ?? 0;

  const stats = [
    {
      title: 'Phòng đang trống',
      value: dashboard ? numberFormatter.format(availableRooms) : '—',
      unit: dashboard ? `/ ${numberFormatter.format(totalActiveRooms)} phòng` : '',
      progress: dashboard ? availablePercent : 0,
      showProgress: true,
      detail: dashboard
        ? `${availablePercent}% phòng sẵn sàng tại thời điểm hiện tại`
        : 'Tại thời điểm hiện tại',
    },
    {
      title: 'Lượt đặt hôm nay',
      value: numberFormatter.format(dashboard?.todayBookings ?? 0),
      unit: 'lượt',
      detail: `${numberFormatter.format(dashboard?.todayActiveBookings ?? 0)} lượt đang sử dụng`,
    },
    {
      title: 'Lượt không đến',
      value: numberFormatter.format(dashboard?.todayNoShows ?? 0),
      unit: 'lượt',
      detail: 'Tự hủy trước giờ học 5 phút',
    },
    {
      title: 'Sự cố mới',
      value: numberFormatter.format(newIncidentsCount),
      unit: 'sự cố',
      detail:
        newIncidentsCount > 0
          ? `${numberFormatter.format(newIncidentsCount)} sự cố chờ tiếp nhận`
          : 'Không có sự cố chờ tiếp nhận',
    },
  ];

  const hourlyUsage = dashboard?.hourlyUsage || [];
  const peakUsage = Math.max(1, ...hourlyUsage.map((hour) => hour.count));

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/stats" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <label className="search-bar">
            <span aria-hidden="true"><IconSearch /></span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm phòng, người dùng, lượt đặt..."
              aria-label="Tìm lượt đặt phòng"
            />
          </label>
          <div className="topbar-actions">
            <button
              type="button"
              className="logout-button"
              onClick={handleLogout}
            >
              <IconLogOut /> Đăng xuất
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="dashboard-title-row">
            <h1 className="page-title">Tổng quan hệ thống</h1>
          </div>

          {error && (
            <div className="dashboard-error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => void loadDashboard()}>
                Thử lại
              </button>
            </div>
          )}

          <section className="overview-kpi-strip" aria-label="Thống kê hôm nay">
            {stats.map((stat) => (
              <article className="overview-kpi-cell" key={stat.title}>
                <p className="overview-kpi-title">{stat.title}</p>
                <div className="overview-kpi-value-row">
                  <strong className="overview-kpi-number">
                    {isLoading && !dashboard ? '—' : stat.value}
                  </strong>
                  {(!isLoading || dashboard) && stat.unit && (
                    <span className="overview-kpi-unit">{stat.unit}</span>
                  )}
                </div>
                {stat.showProgress && (
                  <div
                    className="overview-kpi-progress"
                    role="progressbar"
                    aria-valuenow={stat.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="overview-kpi-progress-bar"
                      style={{ width: `${stat.progress}%` }}
                    />
                  </div>
                )}
                <span className="overview-kpi-sub">{stat.detail}</span>
              </article>
            ))}
          </section>

          <section className="middle-grid">
            <article className="widget-card">
              <div className="widget-header">
                <h2>Tỷ lệ sử dụng phòng theo khung giờ</h2>
                <span>Hôm nay · lượt đặt</span>
              </div>
              <div className="chart-container" aria-label="Lượt đặt theo khung giờ">
                {hourlyUsage.map((hour) => (
                  <div className="chart-column" key={hour.hour}>
                    <div className="chart-bar-wrap">
                      <div
                        className="chart-bar"
                        style={{
                          height: hour.count
                            ? `${Math.max(8, (hour.count / peakUsage) * 112)}px`
                            : '5px',
                        }}
                        title={`${hour.count} lượt đặt`}
                      />
                    </div>
                    <span>{hour.hour}</span>
                  </div>
                ))}
                {!isLoading && hourlyUsage.length === 0 && (
                  <p className="chart-empty">Chưa có dữ liệu đặt phòng hôm nay.</p>
                )}
              </div>
            </article>

            <article className="widget-card">
              <div className="widget-header">
                <h2>Sự cố mới</h2>
                <button type="button" onClick={() => navigate('/admin/incidents')}>
                  Xem tất cả
                </button>
              </div>
              <ul className="incident-list">
                {(dashboard?.recentIncidents || []).map((incident) => (
                  <li className="incident-item" key={incident.id}>
                    <strong className="incident-room">
                      {incident.room?.name || '—'}
                    </strong>
                    <div className="incident-info">
                      <span>{incident.title}</span>
                      <small>{formatIncidentTime(incident.createdAt)}</small>
                    </div>
                    <span
                      className={`badge-new ${
                        incident.status === 'Đã xử lý' ||
                        incident.status === 'Đã khắc phục'
                          ? 'green'
                          : incident.status === 'Mới'
                            ? 'yellow'
                            : 'blue'
                      }`}
                    >
                      {incident.status === 'Đã xử lý'
                        ? 'Đã khắc phục'
                        : incident.status}
                    </span>
                  </li>
                ))}
                {!isLoading && dashboard?.recentIncidents?.length === 0 && (
                  <li className="incident-empty">Chưa có báo cáo sự cố.</li>
                )}
              </ul>
            </article>
          </section>

          <section className="widget-card bookings-widget">
            <div className="widget-header">
              <h2>Lượt đặt phòng gần đây</h2>
              <button type="button" onClick={() => navigate('/admin/bookings')}>
                Xem tất cả →
              </button>
            </div>
            <div className="table-scroll">
              <table className="table-new">
                <thead>
                  <tr>
                    <th>Phòng</th>
                    <th>Người đặt</th>
                    <th>Vai trò</th>
                    <th>Thời gian</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="booking-room">
                        {booking.room?.name || '—'}
                      </td>
                      <td>{booking.user?.fullName || '—'}</td>
                      <td>{getRoleName(booking.user?.role)}</td>
                      <td>
                        {formatTime(booking.startTime)} – {formatTime(booking.endTime)}
                      </td>
                      <td>
                        <span
                          className={`badge-new ${bookingStatusClasses[booking.status] || 'gray'}`}
                        >
                          {booking.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!isLoading && filteredBookings.length === 0 && (
                    <tr>
                      <td colSpan="5" className="table-empty">
                        {search
                          ? 'Không tìm thấy lượt đặt phù hợp.'
                          : 'Chưa có lượt đặt phòng hôm nay.'}
                      </td>
                    </tr>
                  )}
                  {isLoading && !dashboard && (
                    <tr>
                      <td colSpan="5" className="table-empty">
                        Đang tải dữ liệu từ hệ thống...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
