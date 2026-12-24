import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { AdminSidebar } from './AdminStats';
import FilterBar from './FilterBar';
import '../styles/adminUsers.css';

const PAGE_SIZE = 5;

const AVATAR_COLORS = [
  'linear-gradient(135deg, #2563eb, #1d4ed8)',
  'linear-gradient(135deg, #0ea5e9, #0284c7)',
  'linear-gradient(135deg, #8b5cf6, #6d28d9)',
  'linear-gradient(135deg, #10b981, #059669)',
  'linear-gradient(135deg, #f59e0b, #d97706)',
  'linear-gradient(135deg, #ec4899, #db2777)',
];

const ROLE_META = {
  STUDENT: { label: 'Sinh viên', className: 'is-student' },
  LECTURER: { label: 'Giảng viên', className: 'is-lecturer' },
  ADMIN: { label: 'Quản trị viên', className: 'is-admin' },
};

function getInitials(fullName) {
  if (!fullName) return 'U';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarColor(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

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

function formatDateOnly(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function RoleIcon({ role }) {
  if (role === 'ADMIN') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();
  const detailRef = useRef(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [roleInput, setRoleInput] = useState('all');
  const [statusInput, setStatusInput] = useState('all');
  const [dateInput, setDateInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    role: 'all',
    status: 'all',
    date: '',
  });

  // Pagination & Detail
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  // Edit Modal
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    userCode: '',
    email: '',
    role: 'STUDENT',
    password: '',
  });
  const [editError, setEditError] = useState('');

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    userCode: '',
    email: '',
    password: '',
    phone: '',
    role: 'STUDENT',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchUsers = async () => {
    try {
      const response = await api.get('/users', { params: { search: '' } });
      setUsers(response.data || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi tải danh sách tài khoản',
      );
      if ([401, 403].includes(requestError.response?.status)) navigate('/');
    }
  };

  useEffect(() => {
    let isMounted = true;
    void api
      .get('/users', { params: { search: '' } })
      .then((response) => {
        if (!isMounted) return;
        const list = response.data || [];
        setUsers(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch((requestError) => {
        if (!isMounted) return;
        setError(
          requestError.response?.data?.message ||
            'Lỗi tải danh sách tài khoản',
        );
        if ([401, 403].includes(requestError.response?.status)) {
          navigate('/');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  const kpi = useMemo(() => {
    const total = users.length;
    const students = users.filter((u) => u.role === 'STUDENT').length;
    const lecturers = users.filter((u) => u.role === 'LECTURER').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return {
      total,
      students,
      lecturers,
      admins,
      studentPct: pct(students),
      lecturerPct: pct(lecturers),
      adminPct: pct(admins),
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const keyword = appliedFilters.search.trim().toLowerCase();
    return users.filter((item) => {
      if (keyword) {
        const haystack = [item.fullName, item.email, item.userCode]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      if (appliedFilters.role !== 'all' && item.role !== appliedFilters.role) {
        return false;
      }
      if (appliedFilters.status === 'active' && !item.isActive) return false;
      if (appliedFilters.status === 'locked' && item.isActive) return false;
      if (appliedFilters.date) {
        if (formatDateOnly(item.createdAt) !== appliedFilters.date) {
          return false;
        }
      }
      return true;
    });
  }, [users, appliedFilters]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, safePage]);

  const selectedUser = useMemo(() => {
    return (
      users.find((item) => item.id === selectedId) ||
      filteredUsers[0] ||
      null
    );
  }, [users, filteredUsers, selectedId]);

  const updateFilter = (patch) => {
    if ('search' in patch) setSearchInput(patch.search);
    if ('role' in patch) setRoleInput(patch.role);
    if ('status' in patch) setStatusInput(patch.status);
    if ('date' in patch) setDateInput(patch.date);
    setAppliedFilters((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  };

  const handleToggleLock = async (item) => {
    setError('');
    setSuccess('');
    try {
      await api.patch(`/users/${item.id}/toggle-lock`);
      await fetchUsers();
      setSuccess(
        item.isActive
          ? `Đã khóa tài khoản "${item.fullName}"`
          : `Đã mở khóa tài khoản "${item.fullName}"`,
      );
    } catch {
      setError('Lỗi thao tác khóa/mở khóa tài khoản');
    }
  };

  const handleOpenEdit = (item, focusPassword = false) => {
    setEditingUser(item.id);
    setEditForm({
      fullName: item.fullName || '',
      userCode: item.userCode || '',
      email: item.email || '',
      role: item.role || 'STUDENT',
      password: '',
    });
    setEditError(
      focusPassword ? 'Nhập mật khẩu mới bên dưới để đặt lại mật khẩu.' : '',
    );
  };

  const handleUpdateUser = async (event) => {
    event.preventDefault();
    setEditError('');
    setSuccess('');
    try {
      const payload = {
        fullName: editForm.fullName.trim(),
        userCode: editForm.userCode.trim(),
        email: editForm.email.trim().toLowerCase(),
        role: editForm.role,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }
      const response = await api.patch(`/users/${editingUser}`, payload);
      if (editingUser === user?.id) {
        setUser(response.data);
        localStorage.setItem('user', JSON.stringify(response.data));
      }
      setEditingUser(null);
      await fetchUsers();
      setSuccess('Cập nhật thông tin tài khoản thành công!');
    } catch (requestError) {
      const msg = requestError.response?.data?.message;
      setEditError(
        Array.isArray(msg) ? msg.join(', ') : msg || 'Lỗi cập nhật người dùng',
      );
    }
  };

  const handleOpenCreate = () => {
    setCreateError('');
    setCreateForm({
      fullName: '',
      userCode: '',
      email: '',
      password: '',
      phone: '',
      role: 'STUDENT',
    });
    setIsCreateOpen(true);
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await api.post('/users', {
        fullName: createForm.fullName.trim(),
        userCode: createForm.userCode.trim(),
        email: createForm.email.trim().toLowerCase(),
        password: createForm.password,
        phone: createForm.phone?.trim() || undefined,
        role: createForm.role,
      });

      setIsCreateOpen(false);
      await fetchUsers();
      setSuccess('Thêm tài khoản mới thành công!');
    } catch (requestError) {
      const msg = requestError.response?.data?.message;
      setCreateError(
        Array.isArray(msg) ? msg.join(', ') : msg || 'Lỗi tạo tài khoản mới',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleViewDetail = (item) => {
    setSelectedId(item.id);
    setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  const startItem =
    filteredUsers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(safePage * PAGE_SIZE, filteredUsers.length);

  return (
    <div className="admin-dashboard-layout">
      <AdminSidebar activePath="/admin/users" user={user} />

      <main className="main-content-new">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Hệ thống</span>
            <span>/</span>
            <strong>Quản lý tài khoản</strong>
          </div>
          <div className="topbar-actions">
            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="dashboard-content users-page">
          {/* Header Row */}
          <div className="users-header-row">
            <div className="users-title-group">
              <span className="users-title-icon" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </span>
              <h1 className="users-page-title">Quản lý tài khoản</h1>
            </div>

            <button
              type="button"
              className="users-create-btn"
              onClick={handleOpenCreate}
            >
              <span>+</span>
              <span>Thêm tài khoản</span>
            </button>
          </div>

          {error && <div className="booking-alert booking-alert-error">{error}</div>}
          {success && (
            <div className="booking-alert booking-alert-success">{success}</div>
          )}

          {/* 4 KPI Summary Strip */}
          <section className="overview-kpi-strip" aria-label="Thống kê tài khoản">
            {(() => {
              const total = kpi.total;
              const calcPct = (count) => (total > 0 ? (count / total) * 100 : 0);
              const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
              const items = [
                {
                  title: 'Tổng tài khoản',
                  value: total,
                  detail: 'Tất cả vai trò',
                  showProgress: false,
                },
                {
                  title: 'Sinh viên',
                  value: kpi.students,
                  pct: calcPct(kpi.students),
                  tone: 'is-blue',
                  detail: `Chiếm ${fmtPct(calcPct(kpi.students))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Giảng viên',
                  value: kpi.lecturers,
                  pct: calcPct(kpi.lecturers),
                  tone: 'is-purple',
                  detail: `Chiếm ${fmtPct(calcPct(kpi.lecturers))}% tổng số`,
                  showProgress: true,
                },
                {
                  title: 'Quản trị viên',
                  value: kpi.admins,
                  pct: calcPct(kpi.admins),
                  tone: 'is-gray',
                  detail: `Chiếm ${fmtPct(calcPct(kpi.admins))}% tổng số`,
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

          {/* Search & Filter Bar */}
          <FilterBar
            searchValue={searchInput}
            onSearchChange={(val) => updateFilter({ search: val })}
            searchPlaceholder="Tìm theo tên, email, mã sinh viên..."
            totalCount={filteredUsers.length}
            unitLabel="tài khoản"
            filters={[
              {
                key: 'role',
                label: 'Vai trò',
                value: roleInput,
                defaultValue: 'all',
                options: [
                  { value: 'all', label: 'Tất cả' },
                  { value: 'STUDENT', label: 'Sinh viên' },
                  { value: 'LECTURER', label: 'Giảng viên' },
                  { value: 'ADMIN', label: 'Quản trị viên' },
                ],
                onChange: (val) => updateFilter({ role: val }),
              },
              {
                key: 'status',
                label: 'Trạng thái',
                value: statusInput,
                defaultValue: 'all',
                options: [
                  { value: 'all', label: 'Tất cả' },
                  { value: 'active', label: 'Hoạt động' },
                  { value: 'locked', label: 'Tạm khóa' },
                ],
                onChange: (val) => updateFilter({ status: val }),
              },
              {
                key: 'date',
                type: 'date',
                label: 'Ngày tạo',
                value: dateInput,
                onChange: (val) => updateFilter({ date: val }),
              },
            ]}
            onClearAll={() =>
              updateFilter({
                search: '',
                role: 'all',
                status: 'all',
                date: '',
              })
            }
          />

          {/* Users Table Card */}
          <section className="users-table-card">
            <div className="users-card-header">
              <h2 className="users-card-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="7" y1="9" x2="17" y2="9" />
                  <line x1="7" y1="13" x2="17" y2="13" />
                  <line x1="7" y1="17" x2="13" y2="17" />
                </svg>
                <span>Danh sách tài khoản</span>
              </h2>
            </div>

            <div className="table-scroll">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>STT</th>
                    <th>Tên người dùng</th>
                    <th>Email</th>
                    <th>Mã sinh viên / GV</th>
                    <th>Vai trò</th>
                    <th>Trạng thái</th>
                    <th>Ngày đăng ký</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.map((item, idx) => {
                    const isCurrentUser = item.email === user?.email;
                    const isSelected = selectedUser?.id === item.id;
                    const roleMeta = ROLE_META[item.role] || ROLE_META.STUDENT;
                    const rowIndex = (safePage - 1) * PAGE_SIZE + idx + 1;

                    return (
                      <tr
                        key={item.id}
                        className={isSelected ? 'is-selected' : ''}
                        onClick={() => handleViewDetail(item)}
                      >
                        <td>{rowIndex}</td>
                        <td>
                          <div className="users-name-cell">
                            <span
                              className="users-avatar-sm"
                              style={{ background: getAvatarColor(item.fullName) }}
                            >
                              {getInitials(item.fullName)}
                            </span>
                            <span>{item.fullName}</span>
                          </div>
                        </td>
                        <td>{item.email}</td>
                        <td>{item.userCode}</td>
                        <td>
                          <span className={`users-role-pill ${roleMeta.className}`}>
                            <RoleIcon role={item.role} />
                            <span>{roleMeta.label}</span>
                          </span>
                        </td>
                        <td>
                          <span
                            className={`users-status-pill ${
                              item.isActive ? 'is-active' : 'is-locked'
                            }`}
                          >
                            <span className="users-status-dot" />
                            <span>{item.isActive ? 'Hoạt động' : 'Tạm khóa'}</span>
                          </span>
                          {item.bookingLockedUntil &&
                            new Date(item.bookingLockedUntil) > new Date() && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: '#b45309',
                                  marginTop: 4,
                                  fontWeight: 600,
                                }}
                              >
                                Khóa đặt phòng đến{' '}
                                {new Date(
                                  item.bookingLockedUntil,
                                ).toLocaleDateString('vi-VN')}
                              </div>
                            )}
                        </td>
                        <td>{formatDateTime(item.createdAt)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="users-actions-group">
                            <button
                              type="button"
                              className="users-action-btn is-view"
                              title="Xem chi tiết"
                              onClick={() => handleViewDetail(item)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              className="users-action-btn is-edit"
                              title="Chỉnh sửa"
                              onClick={() => handleOpenEdit(item)}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              className={`users-action-btn ${
                                item.isActive ? 'is-lock' : 'is-unlock'
                              }`}
                              disabled={isCurrentUser}
                              title={
                                item.isActive
                                  ? 'Khóa tài khoản'
                                  : 'Mở khóa tài khoản'
                              }
                              onClick={() => handleToggleLock(item)}
                            >
                              {item.isActive ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                </svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                  <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                                </svg>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {paginatedUsers.length === 0 && (
                    <tr>
                      <td colSpan="8" className="empty-table-cell">
                        Không tìm thấy tài khoản nào phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="users-table-footer">
              <div className="users-pagination-info">
                Hiển thị {startItem}–{endItem} trong {filteredUsers.length} tài khoản
              </div>

              <div className="users-pagination">
                <button
                  type="button"
                  className="users-page-btn"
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
                    className={`users-page-btn ${
                      page === safePage ? 'is-active' : ''
                    }`}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                ))}
                <button
                  type="button"
                  className="users-page-btn"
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

          {/* Detail Panel */}
          {selectedUser && (
            <section className="users-detail-card" ref={detailRef}>
              <div className="users-card-header">
                <h2 className="users-card-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Thông tin chi tiết tài khoản</span>
                </h2>

                <div className="users-detail-actions">
                  <button
                    type="button"
                    className="users-outline-btn"
                    disabled={selectedUser.email === user?.email}
                    onClick={() => handleToggleLock(selectedUser)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <span>
                      {selectedUser.isActive
                        ? 'Khóa tài khoản'
                        : 'Mở khóa tài khoản'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="users-outline-btn"
                    onClick={() => handleOpenEdit(selectedUser, true)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="23 4 23 10 17 10" />
                      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                    </svg>
                    <span>Đặt lại mật khẩu</span>
                  </button>

                  <button
                    type="button"
                    className="users-primary-sm-btn"
                    onClick={() => handleOpenEdit(selectedUser)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                    <span>Chỉnh sửa</span>
                  </button>
                </div>
              </div>

              <div className="users-detail-grid">
                <div className="users-avatar-lg-wrap">
                  <div
                    className="users-avatar-lg"
                    style={{ background: getAvatarColor(selectedUser.fullName) }}
                  >
                    {getInitials(selectedUser.fullName)}
                  </div>
                </div>

                <div className="users-meta-list">
                  <div className="users-meta-row">
                    <span className="users-meta-label">Họ và tên:</span>
                    <span className="users-meta-value">
                      {selectedUser.fullName}
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Email:</span>
                    <span className="users-meta-value">{selectedUser.email}</span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Mã sinh viên:</span>
                    <span className="users-meta-value">
                      {selectedUser.userCode}
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Vai trò:</span>
                    <span className="users-meta-value">
                      <span
                        className={`users-role-pill ${
                          (ROLE_META[selectedUser.role] || ROLE_META.STUDENT)
                            .className
                        }`}
                      >
                        <RoleIcon role={selectedUser.role} />
                        <span>
                          {
                            (ROLE_META[selectedUser.role] || ROLE_META.STUDENT)
                              .label
                          }
                        </span>
                      </span>
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Trạng thái:</span>
                    <span className="users-meta-value">
                      <span
                        className={`users-status-pill ${
                          selectedUser.isActive ? 'is-active' : 'is-locked'
                        }`}
                      >
                        <span className="users-status-dot" />
                        <span>
                          {selectedUser.isActive ? 'Hoạt động' : 'Tạm khóa'}
                        </span>
                      </span>
                    </span>
                  </div>
                </div>

                <div className="users-meta-list users-meta-divider">
                  <div className="users-meta-row">
                    <span className="users-meta-label">Ngày đăng ký:</span>
                    <span className="users-meta-value">
                      {formatDateTime(selectedUser.createdAt)}
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Cập nhật cuối:</span>
                    <span className="users-meta-value">
                      {formatDateTime(selectedUser.updatedAt)}
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Khóa tài khoản:</span>
                    <span className="users-meta-value">
                      {selectedUser.isActive ? 'Không' : 'Có'}
                    </span>
                  </div>
                  <div className="users-meta-row">
                    <span className="users-meta-label">Số điện thoại:</span>
                    <span className="users-meta-value">
                      {selectedUser.phone || '—'}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}
        </section>
      </main>

      {/* Edit User Modal */}
      {editingUser && (
        <div
          className="users-modal-backdrop"
          onClick={() => setEditingUser(null)}
        >
          <div className="users-modal" onClick={(e) => e.stopPropagation()}>
            <div className="users-modal-header">
              <h3>Chỉnh sửa thông tin tài khoản</h3>
              <button
                type="button"
                className="users-outline-btn"
                onClick={() => setEditingUser(null)}
              >
                ✕
              </button>
            </div>

            {editError && <p className="edit-error">{editError}</p>}

            <form className="users-modal-form" onSubmit={handleUpdateUser}>
              <div className="users-modal-field">
                <label>Họ và tên</label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) =>
                    setEditForm({ ...editForm, fullName: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Mã số</label>
                <input
                  type="text"
                  required
                  value={editForm.userCode}
                  onChange={(e) =>
                    setEditForm({ ...editForm, userCode: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Email</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Mật khẩu mới (để trống nếu không đổi)</label>
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Nhập mật khẩu mới"
                  value={editForm.password}
                  onChange={(e) =>
                    setEditForm({ ...editForm, password: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Vai trò</label>
                <select
                  value={editForm.role}
                  disabled={
                    users.find((item) => item.id === editingUser)?.email ===
                    user?.email
                  }
                  onChange={(e) =>
                    setEditForm({ ...editForm, role: e.target.value })
                  }
                >
                  <option value="STUDENT">Sinh viên</option>
                  <option value="LECTURER">Giảng viên</option>
                  <option value="ADMIN">Quản trị viên</option>
                </select>
              </div>

              <div className="users-modal-actions">
                <button
                  type="button"
                  className="users-outline-btn"
                  onClick={() => setEditingUser(null)}
                >
                  Hủy
                </button>
                <button type="submit" className="users-primary-sm-btn">
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {isCreateOpen && (
        <div
          className="users-modal-backdrop"
          onClick={() => setIsCreateOpen(false)}
        >
          <div className="users-modal" onClick={(e) => e.stopPropagation()}>
            <div className="users-modal-header">
              <h3>Thêm tài khoản mới</h3>
              <button
                type="button"
                className="users-outline-btn"
                onClick={() => setIsCreateOpen(false)}
              >
                ✕
              </button>
            </div>

            {createError && <p className="edit-error">{createError}</p>}

            <form className="users-modal-form" onSubmit={handleCreateUser}>
              <div className="users-modal-field">
                <label>Họ và tên</label>
                <input
                  type="text"
                  required
                  placeholder="Nguyễn Văn A"
                  value={createForm.fullName}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, fullName: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Mã sinh viên / GV</label>
                <input
                  type="text"
                  required
                  placeholder="SV2026001"
                  value={createForm.userCode}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, userCode: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Email</label>
                <input
                  type="email"
                  required
                  placeholder="email@st.qnu.edu.vn"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Mật khẩu</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Tối thiểu 6 ký tự"
                  value={createForm.password}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, password: e.target.value })
                  }
                />
              </div>

              <div className="users-modal-field">
                <label>Vai trò</label>
                <select
                  value={createForm.role}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, role: e.target.value })
                  }
                >
                  <option value="STUDENT">Sinh viên (@st.qnu.edu.vn)</option>
                  <option value="LECTURER">Giảng viên (@qnu.edu.vn)</option>
                  <option value="ADMIN">Quản trị viên (@qnu.edu.vn)</option>
                </select>
              </div>

              <div className="users-modal-actions">
                <button
                  type="button"
                  className="users-outline-btn"
                  onClick={() => setIsCreateOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="users-primary-sm-btn"
                  disabled={creating}
                >
                  {creating ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
