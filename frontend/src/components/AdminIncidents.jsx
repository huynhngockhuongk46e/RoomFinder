import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { AdminSidebar } from './AdminStats';
import FilterBar from './FilterBar';
import '../styles/adminIncidents.css';

const PAGE_SIZE = 5;
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
).replace(/\/api\/?$/, '');

function resolveIncidentImageUrl(imageUrl) {
  if (!imageUrl) return '';
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  return `${API_BASE_URL}${imageUrl}`;
}

const STATUS_OPTIONS = ['Mới', 'Đã tiếp nhận', 'Đang xử lý', 'Đã xử lý', 'Đã đóng'];

const STATUS_META = {
  Mới: { className: 'is-new', label: 'Mới' },
  'Đã tiếp nhận': { className: 'is-received', label: 'Đã tiếp nhận' },
  'Đang xử lý': { className: 'is-processing', label: 'Đang xử lý' },
  'Đã xử lý': { className: 'is-resolved', label: 'Đã khắc phục' },
  'Đã khắc phục': { className: 'is-resolved', label: 'Đã khắc phục' },
  'Đã đóng': { className: 'is-closed', label: 'Đã đóng' },
};

function formatDateTime(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatIncidentCode(incident, chronologicalNumber) {
  const year = incident?.createdAt
    ? new Date(incident.createdAt).getFullYear()
    : new Date().getFullYear();
  return `SC-${year}-${String(chronologicalNumber).padStart(3, '0')}`;
}

function getStatusBadgeClass(status) {
  return STATUS_META[status]?.className || 'is-processing';
}

function getStatusLabel(status) {
  return STATUS_META[status]?.label || status || 'Mới';
}

function StatusIcon({ status }) {
  if (status === 'Đã xử lý' || status === 'Đã khắc phục' || status === 'Đã đóng') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (status === 'Đang xử lý') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15 14" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="12" r="5" />
    </svg>
  );
}

function buildTimeline(incident) {
  if (!incident) return [];
  const created = formatDateTime(incident.createdAt);
  const steps = [
    {
      time: created,
      text: 'Tiếp nhận báo cáo từ người dùng',
      active: true,
    },
  ];

  if (incident.status === 'Đã tiếp nhận') {
    steps.push({
      time: created,
      text: 'Quản trị viên đã tiếp nhận sự cố',
      active: true,
    });
  } else if (incident.status === 'Đang xử lý') {
    steps.push({
      time: created,
      text: 'Đang xử lý bởi bộ phận kỹ thuật',
      active: true,
    });
  } else if (incident.status === 'Đã xử lý' || incident.status === 'Đã khắc phục') {
    steps.push({
      time: created,
      text: 'Đang xử lý bởi bộ phận kỹ thuật',
      active: false,
    });
    steps.push({
      time: 'Hoàn tất',
      text: 'Sự cố đã được khắc phục và xác nhận',
      active: true,
    });
  } else if (incident.status === 'Đã đóng') {
    steps.push({
      time: 'Đã đóng',
      text: 'Báo cáo sự cố đã được đóng',
      active: true,
    });
  }

  return steps;
}

export default function AdminIncidents() {
  const [incidents, setIncidents] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const navigate = useNavigate();
  const detailRef = useRef(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [timeInput, setTimeInput] = useState('all');
  const [roomInput, setRoomInput] = useState('all');
  const [statusInput, setStatusInput] = useState('all');
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    time: 'all',
    room: 'all',
    status: 'all',
  });
  const [filterNow, setFilterNow] = useState(() => Date.now());

  // Pagination & Detail
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [detailClosed, setDetailClosed] = useState(false);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    roomId: '',
    title: '',
    description: '',
    image: null,
  });
  const [submitting, setSubmitting] = useState(false);

  // Edit Status Modal
  const [editingIncident, setEditingIncident] = useState(null);
  const [nextStatus, setNextStatus] = useState('Đang xử lý');
  const [adminNoteInput, setAdminNoteInput] = useState('');

  const fetchIncidents = async () => {
    try {
      const response = await api.get('/incidents');
      setIncidents(response.data || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi tải danh sách sự cố',
      );
    }
  };

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      api.get('/incidents'),
      api.get('/rooms').catch(() => ({ data: [] })),
    ])
      .then(([incidentsRes, roomsRes]) => {
        if (!isMounted) return;
        const list = incidentsRes.data || [];
        setIncidents(list);
        setRooms(roomsRes.data || []);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(
            requestError.response?.data?.message ||
              'Lỗi tải danh sách sự cố',
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Attach deterministic display code to each incident
  const indexedIncidents = useMemo(() => {
    const total = incidents.length;
    return incidents.map((item, idx) => ({
      ...item,
      code: formatIncidentCode(item, total - idx),
    }));
  }, [incidents]);

  // Unique room names for filter dropdown
  const roomFilterOptions = useMemo(() => {
    const names = new Set();
    indexedIncidents.forEach((item) => {
      if (item.room?.name) names.add(item.room.name);
    });
    rooms.forEach((room) => {
      if (room.name) names.add(room.name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [indexedIncidents, rooms]);

  // KPI metrics
  const kpi = useMemo(() => {
    const total = indexedIncidents.length;
    const processing = indexedIncidents.filter(
      (i) =>
        i.status === 'Đang xử lý' ||
        i.status === 'Mới' ||
        i.status === 'Đã tiếp nhận',
    ).length;
    const resolved = indexedIncidents.filter(
      (i) => i.status === 'Đã xử lý' || i.status === 'Đã khắc phục',
    ).length;
    const closed = indexedIncidents.filter(
      (i) => i.status === 'Đã đóng',
    ).length;

    const pct = (count) => (total > 0 ? Math.round((count / total) * 100) : 0);
    return {
      total,
      processing,
      resolved,
      closed,
      processingPct: pct(processing),
      resolvedPct: pct(resolved),
      closedPct: pct(closed),
    };
  }, [indexedIncidents]);

  // Filtered list
  const filteredIncidents = useMemo(() => {
    const keyword = appliedFilters.search.trim().toLowerCase();

    return indexedIncidents.filter((item) => {
      if (keyword) {
        const haystack = [
          item.code,
          item.room?.name,
          item.user?.fullName,
          item.title,
          item.description,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }

      if (appliedFilters.room !== 'all') {
        if ((item.room?.name || '') !== appliedFilters.room) return false;
      }

      if (appliedFilters.status !== 'all') {
        if (item.status !== appliedFilters.status) return false;
      }

      if (appliedFilters.time !== 'all' && item.createdAt) {
        const createdMs = new Date(item.createdAt).getTime();
        const diffDays = (filterNow - createdMs) / (1000 * 60 * 60 * 24);
        if (appliedFilters.time === 'today' && diffDays > 1) return false;
        if (appliedFilters.time === '7d' && diffDays > 7) return false;
        if (appliedFilters.time === '30d' && diffDays > 30) return false;
      }

      return true;
    });
  }, [indexedIncidents, appliedFilters, filterNow]);

  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedIncidents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredIncidents.slice(start, start + PAGE_SIZE);
  }, [filteredIncidents, safePage]);

  const selectedIncident = useMemo(() => {
    if (detailClosed) return null;
    return (
      indexedIncidents.find((item) => item.id === selectedId) ||
      filteredIncidents[0] ||
      null
    );
  }, [indexedIncidents, filteredIncidents, selectedId, detailClosed]);

  const updateFilter = (patch) => {
    setFilterNow(Date.now());
    if ('search' in patch) setSearchInput(patch.search);
    if ('time' in patch) setTimeInput(patch.time);
    if ('room' in patch) setRoomInput(patch.room);
    if ('status' in patch) setStatusInput(patch.status);
    setAppliedFilters((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  };

  const handleUpdateStatus = async (id, status, adminNote) => {
    setError('');
    setSuccess('');
    try {
      const payload = { status };
      if (adminNote !== undefined) {
        payload.adminNote = adminNote.trim();
      }
      await api.patch(`/incidents/${id}/status`, payload);
      await fetchIncidents();
      setSuccess(`Đã cập nhật trạng thái sang "${getStatusLabel(status)}"`);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi cập nhật trạng thái',
      );
    }
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('roomId', createForm.roomId);
      formData.append('title', createForm.title);
      formData.append('description', createForm.description);
      if (createForm.image) {
        formData.append('image', createForm.image);
      }
      await api.post('/incidents', formData);
      setIsCreateOpen(false);
      setCreateForm({ roomId: '', title: '', description: '', image: null });
      await fetchIncidents();
      setSuccess('Tạo báo cáo sự cố thành công!');
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi tạo báo cáo sự cố',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewDetail = (incident) => {
    setSelectedId(incident.id);
    setDetailClosed(false);
    setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const startItem =
    filteredIncidents.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(safePage * PAGE_SIZE, filteredIncidents.length);

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/incidents" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Báo cáo sự cố</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content incidents-page">
          {/* Page Header */}
          <div className="incidents-header-row">
            <div className="incidents-title-group">
              <span className="incidents-title-icon" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </span>
              <h1 className="incidents-page-title">Báo cáo sự cố</h1>
            </div>

            <button
              type="button"
              className="incidents-create-btn"
              onClick={() => {
                setCreateForm((prev) => ({
                  ...prev,
                  roomId: prev.roomId || rooms[0]?.id || '',
                }));
                setIsCreateOpen(true);
              }}
            >
              <span>+</span>
              <span>Tạo báo cáo mới</span>
            </button>
          </div>

          {error && <div className="booking-alert booking-alert-error">{error}</div>}
          {success && (
            <div className="booking-alert booking-alert-success">{success}</div>
          )}

          {/* 4 KPI Summary Strip */}
          <section className="overview-kpi-strip" aria-label="Thống kê báo cáo sự cố">
            {(() => {
              const total = kpi.total;
              const calcPct = (count) => (total > 0 ? (count / total) * 100 : 0);
              const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
              const items = [
                {
                  title: 'Tổng báo cáo',
                  value: total,
                  detail: 'Tất cả trạng thái',
                  showProgress: false,
                },
                {
                  title: 'Chờ / đang xử lý',
                  value: kpi.processing,
                  pct: calcPct(kpi.processing),
                  tone: 'is-amber',
                  highlight: kpi.processing > 0,
                  detail: `Chiếm ${fmtPct(calcPct(kpi.processing))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đã khắc phục',
                  value: kpi.resolved,
                  pct: calcPct(kpi.resolved),
                  tone: 'is-green',
                  detail: `Chiếm ${fmtPct(calcPct(kpi.resolved))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đã đóng',
                  value: kpi.closed,
                  pct: calcPct(kpi.closed),
                  tone: 'is-gray',
                  detail: `Chiếm ${fmtPct(calcPct(kpi.closed))}% tổng số`,
                  showProgress: true,
                },
              ];
              return items.map((item) => (
                <article
                  className={`overview-kpi-cell ${item.highlight ? 'is-highlight-amber' : ''}`}
                  key={item.title}
                >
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

          {/* Search & Filter Bar */}
          <FilterBar
            searchValue={searchInput}
            onSearchChange={(val) => updateFilter({ search: val })}
            searchPlaceholder="Tìm theo mã, phòng, người báo cáo..."
            totalCount={filteredIncidents.length}
            unitLabel="báo cáo"
            filters={[
              {
                key: 'time',
                label: 'Thời gian',
                value: timeInput,
                defaultValue: 'all',
                options: [
                  { value: 'all', label: 'Tất cả' },
                  { value: 'today', label: 'Hôm nay' },
                  { value: '7d', label: '7 ngày qua' },
                  { value: '30d', label: '30 ngày qua' },
                ],
                onChange: (val) => updateFilter({ time: val }),
              },
              {
                key: 'room',
                label: 'Phòng',
                value: roomInput,
                defaultValue: 'all',
                options: [
                  { value: 'all', label: 'Tất cả' },
                  ...roomFilterOptions.map((roomName) => ({
                    value: roomName,
                    label: roomName,
                  })),
                ],
                onChange: (val) => updateFilter({ room: val }),
              },
              {
                key: 'status',
                label: 'Trạng thái',
                value: statusInput,
                defaultValue: 'all',
                options: [
                  { value: 'all', label: 'Tất cả' },
                  ...STATUS_OPTIONS.map((st) => ({
                    value: st,
                    label: getStatusLabel(st),
                  })),
                ],
                onChange: (val) => updateFilter({ status: val }),
              },
            ]}
            onClearAll={() =>
              updateFilter({
                search: '',
                time: 'all',
                room: 'all',
                status: 'all',
              })
            }
          />

          {/* Incident Table Card */}
          <section className="incidents-table-card">
            <div className="incidents-card-header">
              <h2 className="incidents-card-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="7" y1="9" x2="17" y2="9" />
                  <line x1="7" y1="13" x2="17" y2="13" />
                  <line x1="7" y1="17" x2="13" y2="17" />
                </svg>
                <span>Danh sách báo cáo sự cố</span>
              </h2>
            </div>

            <div className="table-scroll">
              <table className="incidents-table">
                <thead>
                  <tr>
                    <th>Mã sự cố</th>
                    <th>Phòng</th>
                    <th>Người báo cáo</th>
                    <th>Thời gian báo</th>
                    <th>Nội dung sự cố</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedIncidents.map((incident) => {
                    const isSelected = selectedIncident?.id === incident.id;
                    const isResolved =
                      incident.status === 'Đã xử lý' ||
                      incident.status === 'Đã khắc phục';
                    return (
                      <tr
                        key={incident.id}
                        className={isSelected ? 'is-selected' : ''}
                        onClick={() => handleViewDetail(incident)}
                      >
                        <td className="incidents-code-cell">{incident.code}</td>
                        <td className="incidents-room-cell">
                          {incident.room?.name || incident.roomId}
                        </td>
                        <td>{incident.user?.fullName || '—'}</td>
                        <td className="incidents-time-cell">
                          {formatDateTime(incident.createdAt)}
                        </td>
                        <td className="incidents-content-cell">
                          {incident.title}
                        </td>
                        <td>
                          <span
                            className={`incidents-status-pill ${getStatusBadgeClass(
                              incident.status,
                            )}`}
                          >
                            <StatusIcon status={incident.status} />
                            <span>{getStatusLabel(incident.status)}</span>
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="incidents-actions-group">
                            <button
                              type="button"
                              className="incidents-action-btn is-view"
                              title="Xem chi tiết"
                              onClick={() => handleViewDetail(incident)}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              className="incidents-action-btn is-edit"
                              title="Cập nhật trạng thái"
                              onClick={() => {
                                setEditingIncident(incident);
                                setNextStatus(incident.status);
                                setAdminNoteInput(incident.adminNote || '');
                              }}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>

                            {!isResolved && (
                              <button
                                type="button"
                                className="incidents-action-btn is-resolve"
                                title="Đánh dấu đã khắc phục"
                                onClick={() =>
                                  handleUpdateStatus(incident.id, 'Đã xử lý')
                                }
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {paginatedIncidents.length === 0 && (
                    <tr>
                      <td colSpan="7" className="empty-table-cell">
                        Không có báo cáo sự cố nào phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="incidents-table-footer">
              <div className="incidents-pagination-info">
                Hiển thị {startItem}–{endItem} trong {filteredIncidents.length} báo cáo
              </div>

              <div className="incidents-pagination">
                <button
                  type="button"
                  className="incidents-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Trang trước"
                >
                  ‹
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    className={`incidents-page-btn ${
                      page === safePage ? 'is-active' : ''
                    }`}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                ))}
                <button
                  type="button"
                  className="incidents-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  aria-label="Trang sau"
                >
                  ›
                </button>
              </div>
            </div>
          </section>

          {/* Report Detail Panel */}
          {selectedIncident && (
            <section className="incidents-detail-card" ref={detailRef}>
              <div className="incidents-card-header">
                <h2 className="incidents-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Chi tiết báo cáo</span>
                </h2>
                <button
                  type="button"
                  className="incidents-close-btn"
                  onClick={() => setDetailClosed(true)}
                >
                  <span>✕</span>
                  <span>Đóng</span>
                </button>
              </div>

              <div className="incidents-detail-grid">
                <div className="incidents-detail-photo">
                  {selectedIncident.imageUrl ? (
                    <a
                      href={resolveIncidentImageUrl(selectedIncident.imageUrl)}
                      target="_blank"
                      rel="noreferrer"
                      title="Xem ảnh kích thước đầy đủ"
                    >
                      <img
                        src={resolveIncidentImageUrl(selectedIncident.imageUrl)}
                        alt={`Ảnh sự cố ${selectedIncident.title}`}
                      />
                    </a>
                  ) : (
                    <div className="incidents-detail-photo-empty">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
                      </svg>
                      <span>Không có hình ảnh</span>
                    </div>
                  )}
                </div>

                <div className="incidents-meta-list">
                  <div className="incidents-meta-row">
                    <span className="incidents-meta-label">Mã sự cố:</span>
                    <span className="incidents-meta-value">
                      {selectedIncident.code}
                    </span>
                  </div>
                  <div className="incidents-meta-row">
                    <span className="incidents-meta-label">Phòng:</span>
                    <span className="incidents-meta-value">
                      {selectedIncident.room?.name || selectedIncident.roomId}
                    </span>
                  </div>
                  <div className="incidents-meta-row">
                    <span className="incidents-meta-label">Người báo cáo:</span>
                    <span className="incidents-meta-value">
                      {selectedIncident.user?.fullName || '—'}
                    </span>
                  </div>
                  <div className="incidents-meta-row">
                    <span className="incidents-meta-label">Thời gian báo:</span>
                    <span className="incidents-meta-value">
                      {formatDateTime(selectedIncident.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="incidents-detail-content">
                  <div>
                    <div className="incidents-detail-block-title">
                      Nội dung sự cố:
                    </div>
                    <p className="incidents-detail-block-text">
                      <strong>{selectedIncident.title}</strong>
                      {selectedIncident.description
                        ? ` — ${selectedIncident.description}`
                        : ''}
                    </p>
                  </div>

                  <div>
                    <div className="incidents-detail-block-title">
                      Ghi chú phản hồi của Admin:
                    </div>
                    <p className="incidents-detail-block-text">
                      {selectedIncident.adminNote ? (
                        selectedIncident.adminNote
                      ) : (
                        <>
                          Trạng thái hiện tại:{' '}
                          <strong>
                            {getStatusLabel(selectedIncident.status)}
                          </strong>
                          .
                          {selectedIncident.status === 'Đang xử lý'
                            ? ' Cần bộ phận kỹ thuật kiểm tra và khắc phục.'
                            : ''}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="incidents-timeline-col">
                  <h3 className="incidents-timeline-heading">Lịch sử xử lý</h3>
                  <ul className="incidents-timeline">
                    {buildTimeline(selectedIncident).map((step, idx) => (
                      <li
                        key={idx}
                        className={`incidents-timeline-item ${
                          step.active ? 'is-active' : ''
                        }`}
                      >
                        <span className="incidents-timeline-dot" />
                        <div className="incidents-timeline-time">{step.time}</div>
                        <div className="incidents-timeline-text">{step.text}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}
        </section>
      </main>

      {/* Create Incident Modal */}
      {isCreateOpen && (
        <div
          className="incidents-modal-backdrop"
          onClick={() => setIsCreateOpen(false)}
        >
          <div className="incidents-modal" onClick={(e) => e.stopPropagation()}>
            <div className="incidents-modal-header">
              <h3>Tạo báo cáo sự cố mới</h3>
              <button
                type="button"
                className="incidents-close-btn"
                onClick={() => setIsCreateOpen(false)}
              >
                ✕
              </button>
            </div>

            <form className="incidents-modal-form" onSubmit={handleCreateSubmit}>
              <div className="incidents-modal-field">
                <label htmlFor="incident-room">Phòng học</label>
                <select
                  id="incident-room"
                  required
                  value={createForm.roomId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, roomId: e.target.value })
                  }
                >
                  <option value="">-- Chọn phòng --</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="incidents-modal-field">
                <label htmlFor="incident-title">Tiêu đề sự cố</label>
                <input
                  id="incident-title"
                  type="text"
                  required
                  placeholder="Ví dụ: Điều hòa không hoạt động"
                  value={createForm.title}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, title: e.target.value })
                  }
                />
              </div>

              <div className="incidents-modal-field">
                <label htmlFor="incident-desc">Mô tả chi tiết</label>
                <textarea
                  id="incident-desc"
                  rows={3}
                  required
                  placeholder="Mô tả tình trạng sự cố..."
                  value={createForm.description}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, description: e.target.value })
                  }
                />
              </div>

              <div className="incidents-modal-field">
                <label htmlFor="incident-image">Hình ảnh minh họa (tùy chọn)</label>
                <input
                  id="incident-image"
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      image: e.target.files?.[0] || null,
                    })
                  }
                />
              </div>

              <div className="incidents-modal-actions">
                <button
                  type="button"
                  className="incidents-btn-secondary"
                  onClick={() => setIsCreateOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="incidents-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Đang gửi...' : 'Gửi báo cáo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Status Modal */}
      {editingIncident && (
        <div
          className="incidents-modal-backdrop"
          onClick={() => setEditingIncident(null)}
        >
          <div className="incidents-modal" onClick={(e) => e.stopPropagation()}>
            <div className="incidents-modal-header">
              <h3>Cập nhật trạng thái ({editingIncident.code})</h3>
              <button
                type="button"
                className="incidents-close-btn"
                onClick={() => setEditingIncident(null)}
              >
                ✕
              </button>
            </div>

            <form
              className="incidents-modal-form"
              onSubmit={async (e) => {
                e.preventDefault();
                await handleUpdateStatus(
                  editingIncident.id,
                  nextStatus,
                  adminNoteInput,
                );
                setEditingIncident(null);
              }}
            >
              <div className="incidents-modal-field">
                <label htmlFor="incident-status-select">Trạng thái xử lý</label>
                <select
                  id="incident-status-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {getStatusLabel(st)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="incidents-modal-field">
                <label htmlFor="incident-admin-note">
                  Ghi chú phản hồi của Admin
                </label>
                <textarea
                  id="incident-admin-note"
                  rows={3}
                  placeholder="Nhập ghi chú xử lý (VD: Đã thay bóng đèn máy chiếu)"
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                />
              </div>

              <div className="incidents-modal-actions">
                <button
                  type="button"
                  className="incidents-btn-secondary"
                  onClick={() => setEditingIncident(null)}
                >
                  Hủy
                </button>
                <button type="submit" className="incidents-btn-primary">
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
