import { Component, useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import api from './api';
import AdminDashboard, { AdminSidebar } from './components/AdminStats';
import AdminIncidents from './components/AdminIncidents';
import AdminUsers from './components/AdminUsers';
import AdminAnalytics from './components/AdminAnalytics';
import AdminSettings from './components/AdminSettings';
import FilterBar from './components/FilterBar';
import StudentDashboard from './components/StudentDashboard';
import ChatboxWidget from './components/ChatboxWidget';
import {
  ForgotPassword,
  Login,
  Register,
  ResetPassword,
} from './components/AuthPages';
import './App.css';
import './styles/adminSchedules.css';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 32, textAlign: 'center', fontFamily: 'sans-serif' }}>
          <h2>Đã xảy ra lỗi hiển thị</h2>
          <p>Vui lòng tải lại trang để tiếp tục sử dụng hệ thống.</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => window.location.reload()}
          >
            Tải lại trang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({ allowedRoles, children }) {
  const location = useLocation();
  const token = localStorage.getItem('token');
  const currentUser = JSON.parse(localStorage.getItem('user') || 'null');

  if (!token) {
    const target = `${location.pathname}${location.search || ''}`;
    if (target && target !== '/') {
      sessionStorage.setItem('qnu_post_login_redirect', target);
    }
    return <Navigate to="/" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(currentUser?.role)) {
    return (
      <Navigate
        to={currentUser?.role === 'ADMIN' ? '/admin/stats' : '/student'}
        replace
      />
    );
  }

  return children;
}

function AdminBlankPage({ children }) {
  return <>{children}</>;
}



function AdminRooms() {
  const [rooms, setRooms] = useState([]);
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    building: '',
    capacity: 40,
    type: 'Lý thuyết',
    status: 'Hoạt động',
    description: '',
  });
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchRooms = async () => {
    try {
      const response = await api.get('/rooms');
      setRooms(response.data);
    } catch (requestError) {
      alert(
        `Lỗi tải danh sách phòng: ${
          requestError.response?.data?.message || requestError.message
        }`,
      );
      if ([401, 403].includes(requestError.response?.status)) navigate('/');
    }
  };

  useEffect(() => {
    const loadRooms = async () => {
      try {
        const response = await api.get('/rooms');
        setRooms(response.data);
      } catch (requestError) {
        alert(
          `Lỗi tải danh sách phòng: ${
            requestError.response?.data?.message || requestError.message
          }`,
        );
        if ([401, 403].includes(requestError.response?.status)) navigate('/');
      }
    };
    loadRooms();
  }, [navigate]);

  const handleOpenModal = (room = null) => {
    setError('');
    if (room) {
      setEditingId(room.id);
      setForm({
        name: room.name,
        building: room.building || '',
        capacity: room.capacity,
        type: room.type,
        status: room.status,
        description: room.description || '',
      });
    } else {
      setEditingId(null);
      setForm({
        name: '',
        building: '',
        capacity: 40,
        type: 'Lý thuyết',
        status: 'Hoạt động',
        description: '',
      });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const payload = { ...form, capacity: Number(form.capacity) };
      if (editingId) {
        await api.patch(`/rooms/${editingId}`, payload);
      } else {
        await api.post('/rooms', payload);
      }
      setIsModalOpen(false);
      await fetchRooms();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi lưu thông tin phòng',
      );
    }
  };

  const handleToggleLockRoom = async (room) => {
    const isLocked = room.status === 'Đã khóa';
    const nextStatus = isLocked ? 'Hoạt động' : 'Đã khóa';
    const confirmMsg = isLocked
      ? `Bạn có chắc muốn mở khóa phòng ${room.name}?`
      : `Bạn có chắc muốn khóa phòng ${room.name}?`;
    if (!window.confirm(confirmMsg)) return;
    try {
      await api.patch(`/rooms/${room.id}`, { status: nextStatus });
      await fetchRooms();
    } catch (requestError) {
      alert(
        `Lỗi cập nhật trạng thái phòng: ${
          requestError.response?.data?.message || requestError.message
        }`,
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc muốn xóa phòng này?')) return;
    try {
      await api.delete(`/rooms/${id}`);
      await fetchRooms();
    } catch (requestError) {
      alert(
        `Lỗi xóa phòng: ${
          requestError.response?.data?.message || requestError.message
        }`,
      );
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roomSearch, setRoomSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const buildingOptions = Array.from(
    new Set(rooms.map((room) => room.building).filter(Boolean)),
  );
  const typeOptions = Array.from(
    new Set(rooms.map((room) => room.type).filter(Boolean)),
  );

  const activeRoomsCount = rooms.filter((r) => r.status === 'Hoạt động').length;
  const maintenanceRoomsCount = rooms.filter((r) => r.status === 'Bảo trì').length;
  const lockedRoomsCount = rooms.filter(
    (r) => r.status === 'Đang khóa' || r.status === 'Đã khóa' || r.status === 'Khóa',
  ).length;

  const visibleRooms = rooms.filter((room) => {
    const query = roomSearch.trim().toLocaleLowerCase('vi');
    const matchesQuery =
      !query ||
      [room.name, room.building, room.type, room.description, String(room.capacity)]
        .filter(Boolean)
        .some((val) => String(val).toLocaleLowerCase('vi').includes(query));
    const matchesBuilding =
      buildingFilter === 'ALL' || room.building === buildingFilter;
    const matchesType = typeFilter === 'ALL' || room.type === typeFilter;
    const matchesStatus = statusFilter === 'ALL' || room.status === statusFilter;
    return matchesQuery && matchesBuilding && matchesType && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(visibleRooms.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRooms = visibleRooms.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/rooms" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Quản lý phòng</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content">
          <div className="dashboard-title-row">
            <div>
              <h1 className="page-title">Quản lý phòng học</h1>
              <p className="page-subtitle">
                Thêm, sửa, xóa, quản lý trạng thái, sức chứa và thiết bị phòng học
              </p>
            </div>
            <div className="schedule-actions">
              <label className="schedule-import-button">
                Import Excel/CSV
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const formData = new FormData();
                    formData.append('file', file);
                    try {
                      await api.post('/rooms/import', formData);
                      await fetchRooms();
                    } catch (requestError) {
                      alert(
                        requestError.response?.data?.message ||
                          'Không thể import danh sách phòng',
                      );
                    }
                  }}
                />
              </label>
              <button className="btn-primary" onClick={() => handleOpenModal()}>
                + Thêm phòng mới
              </button>
            </div>
          </div>

          <section className="overview-kpi-strip" aria-label="Thống kê phòng học">
            {(() => {
              const total = rooms.length;
              const calcPct = (count) => (total > 0 ? (count / total) * 100 : 0);
              const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
              const items = [
                {
                  title: 'Tổng phòng học',
                  value: total,
                  detail: 'Tổng số phòng trong hệ thống',
                  showProgress: false,
                },
                {
                  title: 'Đang hoạt động',
                  value: activeRoomsCount,
                  pct: calcPct(activeRoomsCount),
                  tone: 'is-green',
                  detail: `Chiếm ${fmtPct(calcPct(activeRoomsCount))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đang bảo trì',
                  value: maintenanceRoomsCount,
                  pct: calcPct(maintenanceRoomsCount),
                  tone: 'is-amber',
                  highlight: maintenanceRoomsCount > 0,
                  detail: `Chiếm ${fmtPct(calcPct(maintenanceRoomsCount))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đang khóa',
                  value: lockedRoomsCount,
                  pct: calcPct(lockedRoomsCount),
                  tone: 'is-red',
                  detail: `Chiếm ${fmtPct(calcPct(lockedRoomsCount))}% tổng số`,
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

          <FilterBar
            searchValue={roomSearch}
            onSearchChange={(val) => {
              setRoomSearch(val);
              setCurrentPage(1);
            }}
            searchPlaceholder="Tìm mã phòng, thiết bị, sức chứa..."
            totalCount={visibleRooms.length}
            unitLabel="phòng"
            filters={[
              {
                key: 'building',
                label: 'Tòa nhà',
                value: buildingFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  ...buildingOptions.map((b) => ({ value: b, label: b })),
                ],
                onChange: (val) => {
                  setBuildingFilter(val);
                  setCurrentPage(1);
                },
              },
              {
                key: 'type',
                label: 'Loại phòng',
                value: typeFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  ...typeOptions.map((t) => ({ value: t, label: t })),
                ],
                onChange: (val) => {
                  setTypeFilter(val);
                  setCurrentPage(1);
                },
              },
              {
                key: 'status',
                label: 'Trạng thái',
                value: statusFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'Hoạt động', label: 'Còn trống' },
                  { value: 'Bảo trì', label: 'Bảo trì' },
                  { value: 'Đã khóa', label: 'Đã khóa' },
                ],
                onChange: (val) => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                },
              },
            ]}
            onClearAll={() => {
              setBuildingFilter('ALL');
              setTypeFilter('ALL');
              setStatusFilter('ALL');
              setRoomSearch('');
              setCurrentPage(1);
            }}
          />

          <section className="widget-card">
            <div className="table-scroll">
              <table className="bookings-table rooms-table">
                <thead>
                  <tr>
                    <th>Mã phòng</th>
                    <th>Tòa / Tầng</th>
                    <th>Loại phòng</th>
                    <th>Sức chứa</th>
                    <th>Thiết bị hiện có</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRooms.map((room) => (
                    <tr key={room.id}>
                      <td>
                        <strong>{room.name}</strong>
                      </td>
                      <td>{room.building || '—'}</td>
                      <td>{room.type}</td>
                      <td>{room.capacity} chỗ</td>
                      <td>{room.description || 'Chưa cập nhật thiết bị'}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            room.status === 'Hoạt động'
                              ? 'green'
                              : room.status === 'Bảo trì'
                                ? 'yellow'
                                : 'red'
                          }`}
                        >
                          {room.status === 'Hoạt động' ? 'Còn trống' : room.status}
                        </span>
                      </td>
                      <td className="action-cell">
                        <div className="rooms-action-group">
                          <button
                            type="button"
                            className="btn-edit"
                            onClick={() => handleOpenModal(room)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className={`lock-button ${
                              room.status === 'Đã khóa' ? 'unlock' : 'lock'
                            }`}
                            onClick={() => handleToggleLockRoom(room)}
                          >
                            {room.status === 'Đã khóa' ? 'Mở' : 'Khóa'}
                          </button>
                          <button
                            type="button"
                            className="btn-delete"
                            onClick={() => handleDelete(room.id)}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {visibleRooms.length === 0 && (
                    <tr>
                      <td colSpan="7" className="empty-table-cell">
                        Không có phòng học phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {visibleRooms.length > 0 && (
              <div className="pagination-bar">
                <span className="pagination-info">
                  Hiển thị {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, visibleRooms.length)} trong tổng số{' '}
                  {visibleRooms.length} phòng
                </span>
                <div className="pagination-controls">
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (page) => (
                      <button
                        key={page}
                        type="button"
                        className={`pagination-btn ${page === safePage ? 'active' : ''}`}
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </section>
        </section>

        {isModalOpen && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <h3>{editingId ? 'Sửa thông tin phòng' : 'Thêm phòng học mới'}</h3>
                <button
                  type="button"
                  className="close-btn"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Đóng"
                >
                  &times;
                </button>
              </div>

              {error && <p className="edit-error">{error}</p>}

              <form onSubmit={handleSave} className="edit-form">
                <label>
                  Tên phòng (VD: A101)
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    required
                  />
                </label>
                <label>
                  Tòa nhà
                  <input
                    type="text"
                    value={form.building}
                    onChange={(event) =>
                      setForm({ ...form, building: event.target.value })
                    }
                  />
                </label>
                <label>
                  Sức chứa
                  <input
                    type="number"
                    min="1"
                    value={form.capacity}
                    onChange={(event) =>
                      setForm({ ...form, capacity: event.target.value })
                    }
                    required
                  />
                </label>
                <label>
                  Loại phòng
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm({ ...form, type: event.target.value })
                    }
                  >
                    <option value="Lý thuyết">Lý thuyết</option>
                    <option value="Thực hành">Thực hành</option>
                  </select>
                </label>
                <label>
                  Trạng thái
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm({ ...form, status: event.target.value })
                    }
                  >
                    <option value="Hoạt động">Còn trống</option>
                    <option value="Bảo trì">Bảo trì</option>
                    <option value="Đã khóa">Đã khóa</option>
                  </select>
                </label>
                <label>
                  Thiết bị (mô tả)
                  <input
                    type="text"
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                  />
                </label>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-primary">
                    Lưu thông tin
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function AdminSchedules() {
  const [schedules, setSchedules] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    subject: '',
    lecturerName: '',
    dayOfWeek: 2,
    startTime: '07:00',
    endTime: '09:00',
    roomId: '',
  });
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [search, setSearch] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const navigate = useNavigate();

  const fetchData = useCallback(async () => {
    try {
      const [scheduleResponse, roomResponse] = await Promise.all([
        api.get('/schedules'),
        api.get('/rooms'),
      ]);
      setSchedules(scheduleResponse.data);
      setRooms(roomResponse.data);
      setPageError('');
    } catch (requestError) {
      setPageError(
        requestError.response?.data?.message || 'Lỗi tải thời khóa biểu',
      );
      if ([401, 403].includes(requestError.response?.status)) navigate('/');
    }
  }, [navigate]);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [scheduleResponse, roomResponse] = await Promise.all([
          api.get('/schedules'),
          api.get('/rooms'),
        ]);
        if (active) {
          setSchedules(scheduleResponse.data);
          setRooms(roomResponse.data);
          setPageError('');
        }
      } catch (requestError) {
        if (active) {
          setPageError(
            requestError.response?.data?.message || 'Lỗi tải thời khóa biểu',
          );
          if ([401, 403].includes(requestError.response?.status)) navigate('/');
        }
      }
    };
    void loadData();

  return () => {
      active = false;
    };
  }, [navigate]);

  const handleOpenModal = (schedule = null) => {
    setError('');
    if (schedule) {
      setEditingId(schedule.id);
      setForm({
        subject: schedule.subject,
        lecturerName: schedule.lecturerName || '',
        dayOfWeek: schedule.dayOfWeek,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        roomId: schedule.roomId,
        startDate: schedule.startDate ? String(schedule.startDate).slice(0, 10) : '',
        endDate: schedule.endDate ? String(schedule.endDate).slice(0, 10) : '',
      });
    } else {
      setEditingId(null);
      setForm({
        subject: '',
        lecturerName: '',
        dayOfWeek: 2,
        startTime: '07:00',
        endTime: '09:00',
        roomId: rooms[0]?.id || '',
        startDate: '',
        endDate: '',
      });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');
    try {
      if (editingId) {
        await api.patch(`/schedules/${editingId}`, form);
      } else {
        await api.post('/schedules', form);
      }
      setIsModalOpen(false);
      await fetchData();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi lưu thời khóa biểu',
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc muốn xóa lịch học này?')) return;
    try {
      await api.delete(`/schedules/${id}`);
      await fetchData();
    } catch (requestError) {
      alert(
        `Lỗi xóa lịch học: ${
          requestError.response?.data?.message || requestError.message
        }`,
      );
    }
  };

  const handleImportExcel = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError('');
    setImportResult(null);
    setIsImporting(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/schedules/import', formData);
      setImportResult(response.data);
      await fetchData();
    } catch (requestError) {
      setImportError(
        requestError.response?.data?.message || 'Không thể import file',
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const getDayName = (day) =>
    ({
      2: 'Thứ 2',
      3: 'Thứ 3',
      4: 'Thứ 4',
      5: 'Thứ 5',
      6: 'Thứ 6',
      7: 'Thứ 7',
      8: 'Chủ nhật',
    })[day] || `Thứ ${day}`;

  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState('ALL');
  const [weekOffset, setWeekOffset] = useState(0);

  const getWeekDays = (offset = 0) => {
    const today = new Date();
    const day = today.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(today);
    monday.setDate(today.getDate() + diffToMonday + offset * 7);

    const dayNames = [
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
      'Chủ Nhật',
    ];

    return dayNames.map((name, index) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + index);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return {
        dayOfWeek: index + 2,
        name,
        dateLabel: `${dd}/${mm}`,
        isoDate: `${yyyy}-${mm}-${dd}`,
        year: yyyy,
      };
    });
  };

  const weekOptions = [0, 1, 2, 3, 4].map((offset) => {
    const days = getWeekDays(offset);
    const prefix = offset === 0 ? 'Tuần hiện tại' : `${offset} tuần tới`;
    return {
      offset,
      label: `${prefix} (${days[0].dateLabel} - ${days[6].dateLabel}/${days[6].year})`,
    };
  });

  const weekDays = getWeekDays(weekOffset);

  const buildingOptions = Array.from(
    new Set(
      rooms
        .map((room) => room.building || room.area || room.name?.match(/^[A-Za-z]+/)?.[0])
        .filter(Boolean),
    ),
  );

  const roomTypeOptions = Array.from(
    new Set(rooms.map((room) => room.type).filter(Boolean)),
  );

  const visibleSchedules = schedules.filter((schedule) => {
    const query = search.trim().toLocaleLowerCase('vi');
    const matchesQuery =
      !query ||
      [
        schedule.subject,
        schedule.lecturerName,
        schedule.room?.name,
        getDayName(schedule.dayOfWeek),
      ]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase('vi').includes(query));

    const roomBuilding =
      schedule.room?.building ||
      schedule.room?.area ||
      schedule.room?.name?.match(/^[A-Za-z]+/)?.[0];
    const matchesBuilding =
      buildingFilter === 'ALL' || roomBuilding === buildingFilter;

    const matchesType =
      roomTypeFilter === 'ALL' || schedule.room?.type === roomTypeFilter;

    return matchesQuery && matchesBuilding && matchesType;
  });

  const timeSlots = [
    { label: 'Tiết 1-2', time: '07:00 - 08:45', startMin: 7 * 60, endMin: 8 * 60 + 45 },
    { label: 'Tiết 3-4', time: '09:00 - 10:45', startMin: 9 * 60, endMin: 10 * 60 + 45 },
    { label: 'Tiết 5-6', time: '11:00 - 12:45', startMin: 11 * 60, endMin: 12 * 60 + 45 },
    { label: 'Tiết 7-8', time: '13:00 - 14:45', startMin: 13 * 60, endMin: 14 * 60 + 45 },
    { label: 'Tiết 9-10', time: '15:00 - 16:45', startMin: 15 * 60, endMin: 16 * 60 + 45 },
  ];

  const parseMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const [h, m] = String(timeStr).split(':').map(Number);

  return (h || 0) * 60 + (m || 0);
  };

  const getSlotSchedules = (day, slot) =>
    visibleSchedules.filter((schedule) => {
      if (schedule.dayOfWeek !== day.dayOfWeek) return false;
      if (schedule.startDate && day.isoDate < String(schedule.startDate).slice(0, 10)) {
        return false;
      }
      if (schedule.endDate && day.isoDate > String(schedule.endDate).slice(0, 10)) {
        return false;
      }
      const start = parseMinutes(schedule.startTime);
      const end = parseMinutes(schedule.endTime);
      return start < slot.endMin && end > slot.startMin;
    });

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/schedules" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Thời khóa biểu</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content schedule-dashboard">
          <div className="dashboard-title-row">
            <h1 className="page-title">
              Quản lý và cập nhật thời khóa biểu giảng đường của giảng viên
            </h1>
            <div className="schedule-actions">
              <label
                className={`schedule-import-button ${isImporting ? 'is-disabled' : ''}`}
              >
                {isImporting ? 'Đang import...' : 'Import Excel / CSV'}
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleImportExcel}
                  disabled={isImporting}
                />
              </label>
              <button
                className="btn-primary"
                onClick={() => handleOpenModal()}
                disabled={rooms.length === 0}
              >
                {rooms.length === 0 ? 'Chưa có phòng học' : '+ Thêm lịch dạy'}
              </button>
            </div>
          </div>

          <FilterBar
            searchValue={search}
            onSearchChange={(val) => setSearch(val)}
            searchPlaceholder="Tìm kiếm phòng, giảng viên..."
            totalCount={visibleSchedules.length}
            unitLabel="lịch dạy"
            filters={[
              {
                key: 'week',
                label: 'Tuần',
                value: weekOffset,
                defaultValue: 0,
                hideChip: true,
                options: weekOptions.map((option) => ({
                  value: option.offset,
                  label: option.label,
                })),
                onChange: (val) => setWeekOffset(Number(val)),
              },
              {
                key: 'building',
                label: 'Tòa nhà',
                value: buildingFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  ...buildingOptions.map((b) => ({ value: b, label: b })),
                ],
                onChange: (val) => setBuildingFilter(val),
              },
              {
                key: 'roomType',
                label: 'Loại phòng',
                value: roomTypeFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  ...roomTypeOptions.map((t) => ({ value: t, label: t })),
                ],
                onChange: (val) => setRoomTypeFilter(val),
              },
            ]}
            onClearAll={() => {
              setBuildingFilter('ALL');
              setRoomTypeFilter('ALL');
              setSearch('');
            }}
          />

          {pageError && (
            <div className="schedule-notice schedule-notice-error" role="alert">
              {pageError}
              <button type="button" onClick={() => void fetchData()}>
                Thử lại
              </button>
            </div>
          )}
          {importError && (
            <div className="schedule-notice schedule-notice-error" role="alert">
              {importError}
            </div>
          )}
          {importResult && (
            <div className="schedule-import-result" role="status">
              <strong>{importResult.message}</strong>
              {importResult.errors?.length > 0 && (
                <ul>
                  {importResult.errors.map((item) => (
                    <li key={`${item.row}-${item.message}`}>
                      Dòng {item.row}: {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <section className="widget-card schedule-table-card">
            <div className="widget-header">
              <h3>Thời khóa biểu tuần</h3>
              <span>{visibleSchedules.length} lịch</span>
            </div>

            <div className="timetable-wrapper">
              <table className="timetable-grid">
                <thead>
                  <tr>
                    <th className="timetable-slot-col">Tiết / Giờ</th>
                    {weekDays.map((day) => (
                      <th key={day.dayOfWeek}>
                        <div>{day.name}</div>
                        <small>({day.dateLabel})</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {timeSlots.map((slot) => (
                    <tr key={slot.label}>
                      <td className="timetable-slot-cell">
                        <strong>{slot.label}</strong>
                        <span>{slot.time}</span>
                      </td>
                      {weekDays.map((day) => {
                        const cellSchedules = getSlotSchedules(day, slot);

  return (
                          <td key={`${slot.label}-${day.dayOfWeek}`} className="timetable-cell">
                            {cellSchedules.length === 0 ? (
                              <div className="timetable-empty-slot">Trống</div>
                            ) : (
                              <div className="timetable-slot-list">
                                {cellSchedules.map((schedule) => (
                                  <div
                                    key={schedule.id}
                                    className="timetable-slot-card"
                                    onClick={() => handleOpenModal(schedule)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        handleOpenModal(schedule);
                                      }
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="timetable-card-delete"
                                      title="Xóa lịch"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(schedule.id);
                                      }}
                                    >
                                      ×
                                    </button>
                                    <strong>
                                      {schedule.room?.name || '—'} - {schedule.subject}
                                    </strong>
                                    <span>
                                      GV. {schedule.lecturerName || 'Chưa phân công'}
                                    </span>
                                    <span className="timetable-status-pill">
                                      Lịch cố định
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </main>

        {isModalOpen && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <h3>{editingId ? 'Sửa lịch dạy' : 'Thêm lịch dạy mới'}</h3>
                <button
                  type="button"
                  className="close-btn"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Đóng"
                >
                  &times;
                </button>
              </div>
              {error && <p className="edit-error">{error}</p>}
              <form onSubmit={handleSave} className="edit-form">
                <label>
                  Tên môn học
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(event) =>
                      setForm({ ...form, subject: event.target.value })
                    }
                    required
                  />
                </label>
                <label>
                  Giảng viên
                  <input
                    type="text"
                    value={form.lecturerName}
                    onChange={(event) =>
                      setForm({ ...form, lecturerName: event.target.value })
                    }
                  />
                </label>
                <label>
                  Phòng học
                  <select
                    value={form.roomId}
                    onChange={(event) =>
                      setForm({ ...form, roomId: event.target.value })
                    }
                    required
                  >
                    <option value="" disabled>
                      -- Chọn phòng --
                    </option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name} ({room.building || 'Không rõ tòa'})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Thứ trong tuần
                  <select
                    value={form.dayOfWeek}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        dayOfWeek: Number(event.target.value),
                      })
                    }
                  >
                    <option value={2}>Thứ 2</option>
                    <option value={3}>Thứ 3</option>
                    <option value={4}>Thứ 4</option>
                    <option value={5}>Thứ 5</option>
                    <option value={6}>Thứ 6</option>
                    <option value={7}>Thứ 7</option>
                    <option value={8}>Chủ nhật</option>
                  </select>
                </label>
                <div className="time-fields">
                  <label>
                    Ngày bắt đầu dạy
                    <input
                      type="date"
                      value={form.startDate || ''}
                      onChange={(event) =>
                        setForm({ ...form, startDate: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Ngày kết thúc môn dạy
                    <input
                      type="date"
                      value={form.endDate || ''}
                      min={form.startDate || undefined}
                      onChange={(event) =>
                        setForm({ ...form, endDate: event.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="time-fields">
                  <label>
                    Giờ bắt đầu
                    <input
                      type="time"
                      value={form.startTime}
                      onChange={(event) =>
                        setForm({ ...form, startTime: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Giờ kết thúc
                    <input
                      type="time"
                      value={form.endTime}
                      onChange={(event) =>
                        setForm({ ...form, endTime: event.target.value })
                      }
                      required
                    />
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-primary">
                    Lưu thông tin
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </div>
  );
}

function AdminBookings() {
  const [bookings, setBookings] = useState([]);
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [rejectingBooking, setRejectingBooking] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [bookingsError, setBookingsError] = useState('');
  const pageSize = 8;
  const navigate = useNavigate();

  const fetchBookings = useCallback(async () => {
    try {
      setBookingsError('');
      const response = await api.get('/bookings/all');
      setBookings(response.data || []);
    } catch (requestError) {
      if ([401, 403].includes(requestError.response?.status)) {
        navigate('/');
        return;
      }
      setBookingsError(
        requestError.response?.data?.message ||
          'Không thể tải danh sách lượt đặt phòng. Vui lòng thử lại.',
      );
    }
  }, [navigate]);

  useEffect(() => {
    let active = true;
    void api
      .get('/bookings/all')
      .then((response) => {
        if (active) {
          setBookings(response.data || []);
          setBookingsError('');
        }
      })
      .catch((requestError) => {
        if (!active) return;
        if ([401, 403].includes(requestError.response?.status)) {
          navigate('/');
          return;
        }
        setBookingsError(
          requestError.response?.data?.message ||
            'Không thể tải danh sách lượt đặt phòng. Vui lòng thử lại.',
        );
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const handleCancelBooking = (booking) => {
    setRejectingBooking(booking);
    setRejectReason('');
  };

  const handleConfirmReject = async (event) => {
    event.preventDefault();
    if (!rejectingBooking) return;
    setRejectSubmitting(true);
    try {
      await api.patch(`/bookings/${rejectingBooking.id}/admin-cancel`, {
        reason: rejectReason.trim(),
      });
      setRejectingBooking(null);
      setRejectReason('');
      await fetchBookings();
    } catch (requestError) {
      alert(
        requestError.response?.data?.message || 'Không thể hủy duyệt lượt đặt',
      );
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleApproveBooking = async (id) => {
    try {
      await api.patch(`/bookings/${id}/approve`);
      await fetchBookings();
    } catch (requestError) {
      alert(requestError.response?.data?.message || 'Không thể duyệt phòng');
    }
  };

  const buildingOptions = Array.from(
    new Set(bookings.map((b) => b.room?.building).filter(Boolean)),
  );

  const visibleBookings = bookings.filter((b) => {
    const query = search.trim().toLocaleLowerCase('vi');
    const code =
      b.user?.userCode ||
      b.user?.studentCode ||
      b.user?.code ||
      b.user?.username ||
      '';
    const matchesQuery =
      !query ||
      [code, b.user?.fullName, b.room?.name, b.purpose]
        .filter(Boolean)
        .some((val) => String(val).toLocaleLowerCase('vi').includes(query));
    const matchesDate =
      !dateFilter || String(b.date).slice(0, 10) === dateFilter;
    const matchesBuilding =
      buildingFilter === 'ALL' || b.room?.building === buildingFilter;
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    return matchesQuery && matchesDate && matchesBuilding && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(visibleBookings.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBookings = visibleBookings.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const pendingCount = bookings.filter((b) => b.status === 'Chờ duyệt').length;
  const completedCount = bookings.filter(
    (b) => b.status === 'Hoàn thành' || b.status === 'Kết thúc sớm',
  ).length;
  const activeCount = bookings.filter((b) => b.status === 'Đang sử dụng').length;

  const handleExportExcel = () => {
    const headers = [
      'Mã SV/GV',
      'Phòng',
      'Người đặt',
      'Ngày đặt',
      'Thời gian',
      'Mục đích',
      'Trạng thái',
    ];
    const rows = visibleBookings.map((b) => [
      b.user?.userCode ||
        b.user?.studentCode ||
        b.user?.code ||
        b.user?.username ||
        '—',
      b.room?.name || '—',
      b.user?.fullName || '—',
      String(b.date || '').slice(0, 10),
      `${String(b.startTime || '').slice(0, 5)} - ${String(b.endTime || '').slice(0, 5)}`,
      b.purpose || '—',
      b.status || '—',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'luot-dat-phong.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusClass = (status) => {
    if (status === 'Đang sử dụng') return 'blue';
    if (status === 'Chờ duyệt') return 'yellow';
    if (status === 'Đã đặt') return 'green';
    if (status === 'Hoàn thành' || status === 'Kết thúc sớm') return 'green';
    if (status === 'Đã hủy' || status === 'Tự hủy - No-show' || status === 'Không được duyệt') return 'red';
    return 'gray';
  };

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/bookings" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Lượt đặt phòng</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content">
          <div className="dashboard-title-row">
            <h1 className="page-title">Quản lý lượt đặt phòng</h1>
            <div className="schedule-actions">
              <button
                type="button"
                className="schedule-filter-reset"
                onClick={handleExportExcel}
              >
                Xuất Excel
              </button>
            </div>
          </div>

          {bookingsError && (
            <div className="overview-alert" role="alert">
              <span>{bookingsError}</span>
              <button type="button" onClick={() => void fetchBookings()}>
                Thử lại
              </button>
            </div>
          )}

          <section className="overview-kpi-strip" aria-label="Thống kê lượt đặt phòng">
            {(() => {
              const total = bookings.length;
              const calcPct = (count) => (total > 0 ? (count / total) * 100 : 0);
              const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
              const items = [
                {
                  title: 'Tổng lượt đặt',
                  value: total,
                  detail: 'Tất cả trạng thái',
                  showProgress: false,
                },
                {
                  title: 'Chờ duyệt',
                  value: pendingCount,
                  pct: calcPct(pendingCount),
                  tone: 'is-amber',
                  detail: `Chiếm ${fmtPct(calcPct(pendingCount))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đã hoàn thành',
                  value: completedCount,
                  pct: calcPct(completedCount),
                  tone: 'is-green',
                  detail: `Chiếm ${fmtPct(calcPct(completedCount))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Đang sử dụng',
                  value: activeCount,
                  pct: calcPct(activeCount),
                  tone: 'is-blue',
                  detail: `Chiếm ${fmtPct(calcPct(activeCount))}% tổng số`,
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

          <FilterBar
            searchValue={search}
            onSearchChange={(val) => {
              setSearch(val);
              setCurrentPage(1);
            }}
            searchPlaceholder="Tìm mã SV/GV, người đặt, phòng..."
            totalCount={visibleBookings.length}
            unitLabel="lượt đặt"
            filters={[
              {
                key: 'date',
                type: 'date',
                label: 'Ngày đặt',
                value: dateFilter,
                onChange: (val) => {
                  setDateFilter(val);
                  setCurrentPage(1);
                },
              },
              {
                key: 'building',
                label: 'Tòa nhà',
                value: buildingFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  ...buildingOptions.map((b) => ({ value: b, label: b })),
                ],
                onChange: (val) => {
                  setBuildingFilter(val);
                  setCurrentPage(1);
                },
              },
              {
                key: 'status',
                label: 'Trạng thái',
                value: statusFilter,
                defaultValue: 'ALL',
                options: [
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'Đang sử dụng', label: 'Đang sử dụng' },
                  { value: 'Chờ duyệt', label: 'Chờ duyệt' },
                  { value: 'Đã đặt', label: 'Đã đặt' },
                  { value: 'Hoàn thành', label: 'Hoàn thành' },
                  { value: 'Kết thúc sớm', label: 'Kết thúc sớm' },
                  { value: 'Tự hủy - No-show', label: 'Tự hủy - No-show' },
                  { value: 'Không được duyệt', label: 'Không được duyệt' },
                  { value: 'Đã hủy', label: 'Đã hủy' },
                ],
                onChange: (val) => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                },
              },
            ]}
            onClearAll={() => {
              setSearch('');
              setDateFilter('');
              setBuildingFilter('ALL');
              setStatusFilter('ALL');
              setCurrentPage(1);
            }}
          />

          <section className="widget-card">
            <div className="widget-header">
              <h3>Danh sách lượt đặt phòng</h3>
              <span>{visibleBookings.length} lượt đặt</span>
            </div>
            <div className="table-scroll">
              <table className="bookings-table">
                <thead>
                  <tr>
                    <th>MÃ SINH VIÊN / GIẢNG VIÊN</th>
                    <th>PHÒNG</th>
                    <th>NGƯỜI ĐẶT</th>
                    <th>NGÀY ĐẶT</th>
                    <th>THỜI GIAN</th>
                    <th>MỤC ĐÍCH</th>
                    <th>TRẠNG THÁI</th>
                    <th>DUYỆT</th>
                    <th>THAO TÁC</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedBookings.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <strong>
                          {b.user?.userCode ||
                            b.user?.studentCode ||
                            b.user?.code ||
                            b.user?.username ||
                            '—'}
                        </strong>
                      </td>
                      <td>{b.room?.name || '—'}</td>
                      <td>{b.user?.fullName || '—'}</td>
                      <td>{String(b.date || '').slice(0, 10)}</td>
                      <td>
                        {String(b.startTime || '').slice(0, 5)} –{' '}
                        {String(b.endTime || '').slice(0, 5)}
                      </td>
                      <td>{b.purpose || '—'}</td>
                      <td>
                        <span className={`status-pill ${getStatusClass(b.status)}`}>
                          {b.status}
                        </span>
                      </td>
                      <td>
                        {b.status === 'Chờ duyệt' ? (
                          <button
                            type="button"
                            className="btn-primary booking-approve-btn"
                            onClick={() => handleApproveBooking(b.id)}
                          >
                            Duyệt phòng
                          </button>
                        ) : b.status === 'Đã đặt' ||
                          b.status === 'Đang sử dụng' ||
                          b.status === 'Hoàn thành' ||
                          b.status === 'Kết thúc sớm' ? (
                          <span className="status-pill green">Đã duyệt</span>
                        ) : b.status === 'Không được duyệt' ? (
                          <span className="status-pill red">Không được duyệt</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="action-cell">
                        {(b.status === 'Chờ duyệt' ||
                          b.status === 'Đã đặt' ||
                          b.status === 'Đang sử dụng') && (
                          <button
                            type="button"
                            className="btn-delete"
                            onClick={() => handleCancelBooking(b)}
                          >
                            Hủy duyệt
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {visibleBookings.length === 0 && (
                    <tr>
                      <td colSpan="9" className="empty-table-cell">
                        Chưa có lượt đặt phòng phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {visibleBookings.length > 0 && (
              <div className="pagination-bar">
                <span className="pagination-info">
                  Hiển thị {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, visibleBookings.length)} trong{' '}
                  {visibleBookings.length} lượt đặt
                </span>
                <div className="pagination-controls">
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (page) => (
                      <button
                        key={page}
                        type="button"
                        className={`pagination-btn ${page === safePage ? 'active' : ''}`}
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </section>
        </section>
      </main>

      {rejectingBooking && (
        <div
          className="modal-overlay"
          onClick={() => setRejectingBooking(null)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Hủy duyệt yêu cầu đặt phòng</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setRejectingBooking(null)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleConfirmReject} className="edit-form">
              <div style={{ fontSize: 13.5, color: '#334155', marginBottom: 4 }}>
                <strong>Phòng:</strong> {rejectingBooking.room?.name || '—'} •{' '}
                <strong>Người đặt:</strong>{' '}
                {rejectingBooking.user?.fullName || '—'} (
                {String(rejectingBooking.date || '').slice(0, 10)})
              </div>
              <label>
                Lý do hủy duyệt
                <textarea
                  rows={3}
                  required
                  placeholder="Nhập lý do không duyệt phòng (ví dụ: Phòng đang bảo trì, trùng lịch khoa...)"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setRejectingBooking(null)}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="btn-danger"
                  disabled={rejectSubmitting}
                >
                  {rejectSubmitting ? 'Đang xử lý...' : 'Xác nhận hủy duyệt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Navigate to="/admin/stats" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminBlankPage>
                <AdminUsers />
              </AdminBlankPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rooms"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminBlankPage>
                <AdminRooms />
              </AdminBlankPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/schedules"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminSchedules />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/bookings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminBookings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/incidents"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminBlankPage>
                <AdminIncidents />
              </AdminBlankPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminAnalytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminSettings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/stats"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student"
          element={
            <ProtectedRoute allowedRoles={['STUDENT', 'LECTURER', 'ADMIN']}>
              <StudentDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      <RouteTitleSync />
      <ChatboxWidget />
    </BrowserRouter>
    </ErrorBoundary>
  );
}

function RouteTitleSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname.startsWith('/admin')) {
      document.title = 'QNU RoomFinder — Quản trị hệ thống';
    } else if (pathname.startsWith('/student')) {
      document.title = 'QNU RoomFinder — Đặt phòng học';
    } else {
      document.title = 'QNU RoomFinder — Hệ thống tìm kiếm & đặt phòng học';
    }
  }, [pathname]);

  return null;
}

export default App;
