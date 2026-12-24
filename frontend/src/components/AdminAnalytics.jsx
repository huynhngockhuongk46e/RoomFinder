import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { AdminSidebar } from './AdminStats';
import '../styles/adminAnalytics.css';

const numberFormatter = new Intl.NumberFormat('vi-VN');

function formatShortDate(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function formatRoomSubtitle(room, fallbackName) {
  const name = room?.name || fallbackName || '';
  const floorMatch = name.match(/^[A-Za-zÀ-ỹ]*([1-9])\d{2}/);
  const floorText = floorMatch ? `Tầng ${floorMatch[1]}` : '';
  const building = room?.building?.trim();
  if (building && floorText && !building.toLowerCase().includes('tầng')) {
    return `${building} - ${floorText}`;
  }
  if (building) return building;
  if (floorText) return floorText;
  return room?.type || 'Phòng học';
}

function formatFullDate(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function classifyBookingStatus(status) {
  if (
    status === 'Đang sử dụng' ||
    status === 'Hoàn thành' ||
    status === 'Kết thúc sớm'
  ) {
    return 'approved';
  }
  if (status === 'Chờ duyệt') {
    return 'pending';
  }
  if (status === 'Đã đặt') return 'approved';
  if (
    status === 'Đã hủy' ||
    status === 'Không được duyệt' ||
    status === 'Tự hủy - No-show'
  ) {
    return 'rejected';
  }
  return 'approved';
}

export default function AdminAnalytics() {
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [rangeDays, setRangeDays] = useState('30');
  const [referenceNow, setReferenceNow] = useState(() => Date.now());
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      api.get('/bookings/all'),
      api.get('/users', { params: { search: '' } }).catch(() => ({ data: [] })),
    ])
      .then(([bookingsRes, usersRes]) => {
        if (!isMounted) return;
        setBookings(bookingsRes.data || []);
        setUsers(usersRes.data || []);
      })
      .catch((requestError) => {
        if (!isMounted) return;
        setError(
          requestError.response?.data?.message ||
            'Không thể tải dữ liệu thống kê',
        );
        if ([401, 403].includes(requestError.response?.status)) {
          navigate('/');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  const rangeBoundsText = useMemo(() => {
    if (rangeDays === 'all') return 'Tất cả thời gian';
    if (rangeDays === '1') {
      return `Hôm nay (${formatFullDate(new Date(referenceNow))})`;
    }
    const days = Number(rangeDays);
    const endDate = new Date(referenceNow);
    const startDate = new Date(referenceNow - (days - 1) * 24 * 60 * 60 * 1000);
    return `${days} ngày gần nhất (${formatFullDate(startDate)} - ${formatFullDate(endDate)})`;
  }, [rangeDays, referenceNow]);

  const filteredBookings = useMemo(() => {
    if (rangeDays === 'all') return bookings;
    if (rangeDays === '1') {
      const nowD = new Date(referenceNow);
      const todayIso = [
        nowD.getFullYear(),
        String(nowD.getMonth() + 1).padStart(2, '0'),
        String(nowD.getDate()).padStart(2, '0'),
      ].join('-');
      return bookings.filter((b) => String(b.date || '').slice(0, 10) === todayIso);
    }
    const days = Number(rangeDays);
    const cutoff = referenceNow - days * 24 * 60 * 60 * 1000;
    return bookings.filter((b) => {
      const dateStr = b.date || b.createdAt;
      if (!dateStr) return true;
      const ms = new Date(dateStr).getTime();
      return !Number.isNaN(ms) && ms >= cutoff;
    });
  }, [bookings, rangeDays, referenceNow]);

  const summary = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let rejected = 0;

    filteredBookings.forEach((b) => {
      const cat = classifyBookingStatus(b.status);
      if (cat === 'approved') approved += 1;
      else if (cat === 'pending') pending += 1;
      else rejected += 1;
    });

    const total = filteredBookings.length;
    const pct = (val) => (total > 0 ? ((val / total) * 100).toFixed(1) : '0.0');

    return {
      total,
      approved,
      pending,
      rejected,
      approvedPct: pct(approved),
      pendingPct: pct(pending),
      rejectedPct: pct(rejected),
    };
  }, [filteredBookings]);

  // Build line chart series grouped by date
  const lineSeries = useMemo(() => {
    const map = new Map();
    filteredBookings.forEach((b) => {
      const rawDate = b.date || b.createdAt;
      if (!rawDate) return;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0',
      )}-${String(d.getDate()).padStart(2, '0')}`;

      if (!map.has(key)) {
        map.set(key, {
          key,
          label: formatShortDate(d),
          total: 0,
          approved: 0,
          rejected: 0,
        });
      }
      const entry = map.get(key);
      entry.total += 1;
      const cat = classifyBookingStatus(b.status);
      if (cat === 'approved' || cat === 'pending') entry.approved += 1;
      else entry.rejected += 1;
    });

    const sorted = Array.from(map.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
    if (sorted.length === 0) {
      return [
        { key: '0', label: formatShortDate(referenceNow), total: 0, approved: 0, rejected: 0 },
      ];
    }
    return sorted.slice(-14);
  }, [filteredBookings, referenceNow]);

  // Top 5 rooms
  const topRooms = useMemo(() => {
    const counts = new Map();
    filteredBookings.forEach((b) => {
      const name = b.room?.name || 'Phòng khác';
      const existing = counts.get(name);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(name, {
          name,
          subtitle: formatRoomSubtitle(b.room, name),
          count: 1,
        });
      }
    });
    const list = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const total = filteredBookings.length || 1;
    return list.map((item) => {
      const share = (item.count / total) * 100;
      return {
        ...item,
        shareText: `${share.toFixed(1)}%`,
        widthPct: Math.max(4, Math.round(share)),
      };
    });
  }, [filteredBookings]);

  // Role breakdown from users
  const roleStats = useMemo(() => {
    const students = users.filter((u) => u.role === 'STUDENT').length;
    const lecturers = users.filter((u) => u.role === 'LECTURER').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    const max = Math.max(students, lecturers, admins, 1);
    return {
      students,
      lecturers,
      admins,
      studentHeight: Math.max(10, Math.round((students / max) * 120)),
      lecturerHeight: Math.max(10, Math.round((lecturers / max) * 120)),
      adminHeight: Math.max(10, Math.round((admins / max) * 120)),
    };
  }, [users]);

  const handleExportCsv = () => {
    const headers = ['Phòng', 'Người đặt', 'Ngày', 'Giờ bắt đầu', 'Giờ kết thúc', 'Trạng thái'];
    const rows = filteredBookings.map((b) => [
      b.room?.name || '',
      b.user?.fullName || '',
      b.date || '',
      b.startTime || '',
      b.endTime || '',
      b.status || '',
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');

    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `thong-ke-dat-phong-${formatFullDate(referenceNow).replace(/\//g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  // Line Chart SVG geometry
  const chartW = 620;
  const chartH = 220;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxY = Math.max(
    4,
    ...lineSeries.map((pt) => Math.max(pt.total, pt.approved, pt.rejected)),
  );
  const yStep = Math.ceil(maxY / 4);
  const niceMaxY = yStep * 4;

  const getPointX = (idx) => {
    if (lineSeries.length <= 1) return padL + plotW / 2;
    return padL + (idx / (lineSeries.length - 1)) * plotW;
  };
  const getPointY = (val) => padT + plotH - (val / niceMaxY) * plotH;

  const makePolyline = (key) =>
    lineSeries
      .map((pt, idx) => `${getPointX(idx)},${getPointY(pt[key])}`)
      .join(' ');

  // Donut SVG geometry
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const totalCount = summary.total || 1;
  const approvedLen = (summary.approved / totalCount) * circumference;
  const pendingLen = (summary.pending / totalCount) * circumference;
  const rejectedLen = (summary.rejected / totalCount) * circumference;

  const activePoint =
    hoveredIdx !== null ? lineSeries[hoveredIdx] : lineSeries[lineSeries.length - 1];

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/analytics" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Thống kê</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content analytics-page">
          {/* Header Row */}
          <div className="analytics-header-row">
            <div className="analytics-title-group">
              <span className="analytics-title-icon" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                  <line x1="3" y1="20" x2="21" y2="20" />
                </svg>
              </span>
              <h1 className="analytics-page-title">Thống kê tổng quan</h1>
            </div>

            <div className="analytics-header-actions">
              <div className="analytics-range-wrap">
                <span className="analytics-range-icon" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </span>
                <select
                  className="analytics-range-select"
                  value={rangeDays}
                  onChange={(e) => {
                    setRangeDays(e.target.value);
                    setReferenceNow(Date.now());
                  }}
                >
                  <option value="1">Hôm nay</option>
                  <option value="7">7 ngày gần nhất</option>
                  <option value="30">{rangeDays === '30' ? rangeBoundsText : '30 ngày gần nhất'}</option>
                  <option value="90">90 ngày gần nhất</option>
                  <option value="all">Tất cả thời gian</option>
                </select>
              </div>

              <button
                type="button"
                className="analytics-export-btn"
                onClick={handleExportCsv}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Xuất báo cáo</span>
              </button>
            </div>
          </div>

          {error && <div className="booking-alert booking-alert-error">{error}</div>}

          {/* 4 KPI Summary Strip */}
          <section className="overview-kpi-strip" aria-label="Kết quả duyệt đặt phòng">
            {(() => {
              const total = summary.total || 0;
              const calcPct = (count) => (total > 0 ? (count / total) * 100 : 0);
              const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
              const items = [
                {
                  title: 'Tổng lượt đặt',
                  value: numberFormatter.format(total),
                  detail: 'Tất cả trạng thái',
                  showProgress: false,
                },
                {
                  title: 'Đã duyệt',
                  value: numberFormatter.format(summary.approved),
                  pct: calcPct(summary.approved),
                  tone: 'is-green',
                  detail: `Chiếm ${fmtPct(calcPct(summary.approved))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đang chờ',
                  value: numberFormatter.format(summary.pending),
                  pct: calcPct(summary.pending),
                  tone: 'is-amber',
                  detail: `Chiếm ${fmtPct(calcPct(summary.pending))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đã từ chối',
                  value: numberFormatter.format(summary.rejected),
                  pct: calcPct(summary.rejected),
                  tone: 'is-red',
                  detail: `Chiếm ${fmtPct(calcPct(summary.rejected))}% tổng số`,
                  showProgress: true,
                },
              ];
              return items.map((item) => (
                <article className="overview-kpi-cell" key={item.title}>
                  <p className="overview-kpi-title">{item.title}</p>
                  <div className="overview-kpi-value-row">
                    <strong className="overview-kpi-number">{item.value}</strong>
                  </div>
                  {item.showProgress && (
                    <div className="overview-kpi-progress">
                      <div
                        className={`overview-kpi-progress-bar ${item.tone}`}
                        style={{
                          width: item.pct > 0 ? `${Math.max(item.pct, 2)}%` : '0%',
                        }}
                      />
                    </div>
                  )}
                  <span className="overview-kpi-sub">{item.detail}</span>
                </article>
              ));
            })()}
          </section>

          {/* Middle Row: Line Chart + Donut Chart */}
          <div className="analytics-mid-grid">
            <section className="analytics-card">
              <div className="analytics-card-header">
                <h2 className="analytics-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                  <span>Biểu đồ lượt đặt phòng</span>
                </h2>

                <div className="analytics-line-legend">
                  <span className="analytics-legend-item">
                    <span className="analytics-dot is-blue" />
                    Tổng lượt đặt
                  </span>
                  <span className="analytics-legend-item">
                    <span className="analytics-dot is-green" />
                    Đã duyệt
                  </span>
                  <span className="analytics-legend-item">
                    <span className="analytics-dot is-red" />
                    Đã từ chối
                  </span>
                </div>
              </div>

              <div className="analytics-line-chart-wrap">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="analytics-line-svg"
                  role="img"
                  aria-label="Biểu đồ lượt đặt phòng theo ngày"
                >
                  {[0, 1, 2, 3, 4].map((tick) => {
                    const yVal = tick * yStep;
                    const yPos = getPointY(yVal);
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={yPos}
                          x2={chartW - padR}
                          y2={yPos}
                          stroke="#f1f5f9"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 8}
                          y={yPos + 4}
                          textAnchor="end"
                          fill="#64748b"
                          fontSize="11"
                        >
                          {yVal}
                        </text>
                      </g>
                    );
                  })}

                  <polyline
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.4"
                    points={makePolyline('total')}
                  />
                  <polyline
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="2.2"
                    points={makePolyline('approved')}
                  />
                  <polyline
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2"
                    points={makePolyline('rejected')}
                  />

                  {lineSeries.map((pt, idx) => {
                    const cx = getPointX(idx);
                    return (
                      <g
                        key={pt.key}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        style={{ cursor: 'pointer' }}
                      >
                        <text
                          x={cx}
                          y={chartH - 8}
                          textAnchor="middle"
                          fill="#64748b"
                          fontSize="10.5"
                        >
                          {pt.label}
                        </text>
                        <circle
                          cx={cx}
                          cy={getPointY(pt.total)}
                          r="3.8"
                          fill="#fff"
                          stroke="#2563eb"
                          strokeWidth="2"
                        />
                        <circle
                          cx={cx}
                          cy={getPointY(pt.approved)}
                          r="3.5"
                          fill="#fff"
                          stroke="#16a34a"
                          strokeWidth="2"
                        />
                        <circle
                          cx={cx}
                          cy={getPointY(pt.rejected)}
                          r="3.2"
                          fill="#fff"
                          stroke="#ef4444"
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })}
                </svg>

                {activePoint && (
                  <div className="analytics-chart-tooltip">
                    <strong>Ngày {activePoint.label}:</strong>
                    <span>Tổng: {activePoint.total}</span>
                    <span>Đã duyệt/đặt: {activePoint.approved}</span>
                    <span>Đã từ chối/hủy: {activePoint.rejected}</span>
                  </div>
                )}
              </div>
            </section>

            <section className="analytics-card">
              <div className="analytics-card-header">
                <h2 className="analytics-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
                    <path d="M22 12A10 10 0 0 0 12 2v10z" />
                  </svg>
                  <span>Tỷ lệ trạng thái đặt phòng</span>
                </h2>
              </div>

              <div className="analytics-donut-wrap">
                <div className="analytics-donut-box">
                  <svg viewBox="0 0 160 160" width="176" height="176">
                    <circle
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth="20"
                    />
                    {summary.total > 0 && (
                      <>
                        <circle
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="none"
                          stroke="#3b82f6"
                          strokeWidth="20"
                          strokeDasharray={`${approvedLen} ${circumference}`}
                          transform="rotate(-90 80 80)"
                        />
                        <circle
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="20"
                          strokeDasharray={`${pendingLen} ${circumference}`}
                          strokeDashoffset={-approvedLen}
                          transform="rotate(-90 80 80)"
                        />
                        <circle
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="20"
                          strokeDasharray={`${rejectedLen} ${circumference}`}
                          strokeDashoffset={-(approvedLen + pendingLen)}
                          transform="rotate(-90 80 80)"
                        />
                      </>
                    )}
                  </svg>
                  <div className="analytics-donut-center">
                    <span className="analytics-donut-pct">
                      {summary.approvedPct}%
                    </span>
                    <span className="analytics-donut-sub">Đã duyệt</span>
                  </div>
                </div>

                <div className="analytics-donut-legend">
                  <div className="analytics-donut-legend-row">
                    <span className="analytics-donut-legend-label">
                      <span className="analytics-dot is-blue" />
                      Đã duyệt
                    </span>
                    <span className="analytics-donut-legend-val">
                      {summary.approvedPct}%
                    </span>
                  </div>
                  <div className="analytics-donut-legend-row">
                    <span className="analytics-donut-legend-label">
                      <span className="analytics-dot is-amber" />
                      Đang chờ
                    </span>
                    <span className="analytics-donut-legend-val">
                      {summary.pendingPct}%
                    </span>
                  </div>
                  <div className="analytics-donut-legend-row">
                    <span className="analytics-donut-legend-label">
                      <span className="analytics-dot is-red" />
                      Đã từ chối
                    </span>
                    <span className="analytics-donut-legend-val">
                      {summary.rejectedPct}%
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Bottom Row: Top Rooms + Role Stats */}
          <div className="analytics-bottom-grid">
            <section className="analytics-card">
              <div className="analytics-card-header">
                <h2 className="analytics-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                    <path d="M4 22h16" />
                    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                  </svg>
                  <span>Top phòng được đặt nhiều nhất</span>
                </h2>
              </div>

              <div className="analytics-top-rooms">
                {topRooms.map((room, idx) => {
                  const rank = idx + 1;
                  const rankClass =
                    rank <= 3 ? `is-rank-${rank}` : 'is-rank-other';
                  return (
                    <div key={room.name} className="analytics-room-row">
                      <span className={`analytics-room-rank ${rankClass}`}>
                        {rank}
                      </span>
                      <div className="analytics-room-info">
                        <span className="analytics-room-name">{room.name}</span>
                        <span className="analytics-room-sub">
                          {room.subtitle}
                        </span>
                      </div>
                      <div className="analytics-room-track">
                        <div
                          className="analytics-room-fill"
                          style={{ width: `${room.widthPct}%` }}
                        />
                      </div>
                      <div className="analytics-room-stats">
                        <span className="analytics-room-count">
                          {room.count} lượt
                        </span>
                        <span className="analytics-room-pct">
                          ({room.shareText})
                        </span>
                      </div>
                    </div>
                  );
                })}

                {topRooms.length === 0 && (
                  <div className="empty-table-cell">
                    Chưa có dữ liệu đặt phòng trong khoảng thời gian này.
                  </div>
                )}
              </div>
            </section>

            <section className="analytics-card">
              <div className="analytics-card-header">
                <h2 className="analytics-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span>Thống kê theo vai trò</span>
                </h2>
              </div>

              <div className="analytics-role-chart">
                <div className="analytics-role-col">
                  <span className="analytics-role-val">{roleStats.students}</span>
                  <div
                    className="analytics-role-bar is-student"
                    style={{ height: `${roleStats.studentHeight}px` }}
                  />
                </div>
                <div className="analytics-role-col">
                  <span className="analytics-role-val">{roleStats.lecturers}</span>
                  <div
                    className="analytics-role-bar is-lecturer"
                    style={{ height: `${roleStats.lecturerHeight}px` }}
                  />
                </div>
                <div className="analytics-role-col">
                  <span className="analytics-role-val">{roleStats.admins}</span>
                  <div
                    className="analytics-role-bar is-admin"
                    style={{ height: `${roleStats.adminHeight}px` }}
                  />
                </div>
              </div>

              <div className="analytics-role-labels">
                <span className="analytics-role-label">Sinh viên</span>
                <span className="analytics-role-label">Giảng viên</span>
                <span className="analytics-role-label">Quản trị viên</span>
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}
