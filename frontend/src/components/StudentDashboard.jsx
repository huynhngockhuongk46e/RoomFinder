import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api';
import RoomRecommendationPopup from './RoomRecommendationPopup';
import '../styles/adminOverview.css';
import '../styles/studentBooking.css';

const RECOMMENDATION_DISMISSED_KEY = 'qnu_room_recommendation_dismissed';

const TIME_SLOTS = [
  { id: '1', label: 'Ca 1 (Tiết 1 - 2: 07:00 — 08:45)', startTime: '07:00', endTime: '08:45' },
  { id: '2', label: 'Ca 2 (Tiết 3 - 4: 09:00 — 10:45)', startTime: '09:00', endTime: '10:45' },
  { id: '3', label: 'Ca 3 (Tiết 5 - 6: 11:00 — 12:45)', startTime: '11:00', endTime: '12:45' },
  { id: '4', label: 'Ca 4 (Tiết 7 - 8: 13:00 — 14:45)', startTime: '13:00', endTime: '14:45' },
  { id: '5', label: 'Ca 5 (Tiết 9 - 10: 15:00 — 16:45)', startTime: '15:00', endTime: '16:45' },
  { id: '6', label: 'Ca 6 (Ban đêm: 17:00 — 18:45)', startTime: '17:00', endTime: '18:45' },
  { id: '7', label: 'Ca 7 (Ban đêm: 19:00 — 20:45)', startTime: '19:00', endTime: '20:45' },
  { id: '8', label: 'Ca 8 (Ban đêm: 21:00 — 22:00)', startTime: '21:00', endTime: '22:00' },
];

const PURPOSE_OPTIONS = [
  'Học nhóm / Thảo luận đồ án',
  'Tự học cá nhân',
  'Sinh hoạt câu lạc bộ',
  'Ôn tập thi cuối kỳ',
];

const EQUIPMENT_OPTIONS = ['Máy chiếu', 'Điều hòa', 'Mạng LAN/PC', 'Wifi'];
const ROOMS_PAGE_SIZE = 5;
const INCIDENT_CATEGORIES = [
  'Máy chiếu',
  'Điều hòa',
  'Quạt trần',
  'Hệ thống điện / Đèn',
  'Mạng / Wifi',
  'Bàn ghế / Cơ sở vật chất',
  'Khác',
];
const INCIDENT_SEVERITIES = ['Nhẹ', 'Trung bình', 'Nghiêm trọng'];

function getRoomSubtitle(room) {
  const name = room?.name || '';
  const floorMatch = name.match(/^[A-Za-zÀ-ỹ]*([1-9])\d{2}/);
  const floorText = floorMatch ? `Tầng ${floorMatch[1]}` : '';
  const building = room?.building?.trim();
  if (building && floorText && !building.toLowerCase().includes('tầng')) {
    return `${building} - ${floorText}`;
  }
  if (building) return building;
  if (floorText) return floorText;
  return 'Khu giảng đường';
}

function getRoomEquipmentTags(room) {
  if (room?.description && room.description.trim()) {
    const parts = room.description
      .split(/[,;|•]/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.slice(0, 4);
  }
  if (room?.type === 'Thực hành') {
    return ['Máy chiếu', 'Điều hòa', 'Mạng LAN/PC', 'Wifi'];
  }
  return ['Máy chiếu', 'Điều hòa', 'Bảng từ', 'Wifi'];
}

function getUserInitials(fullName) {
  if (!fullName) return 'SV';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatHm(dateObj) {
  return `${String(dateObj.getHours()).padStart(2, '0')}:${String(
    dateObj.getMinutes(),
  ).padStart(2, '0')}`;
}

function getCheckInWindowState(booking, nowMs) {
  if (booking.status === 'Chờ duyệt') {
    return { canCheckIn: false, tooltip: 'Chờ quản trị viên duyệt' };
  }
  if (!booking.date || !booking.startTime) {
    return { canCheckIn: false, tooltip: 'Không xác định thời gian nhận phòng' };
  }
  const [year, month, day] = String(booking.date).slice(0, 10).split('-').map(Number);
  const [hour, minute] = String(booking.startTime).slice(0, 5).split(':').map(Number);
  if ([year, month, day, hour, minute].some(Number.isNaN)) {
    return { canCheckIn: false, tooltip: 'Thời gian không hợp lệ' };
  }
  const startMs = new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
  const openTime = formatHm(new Date(startMs - 15 * 60 * 1000));
  const closeTime = formatHm(new Date(startMs - 5 * 60 * 1000));
  const minutesUntilStart = (startMs - nowMs) / (1000 * 60);

  if (minutesUntilStart > 15) {
    return {
      canCheckIn: false,
      tooltip: `Chỉ được nhận phòng từ ${openTime} – ${closeTime} ngày ${booking.date}`,
    };
  }
  if (minutesUntilStart < 5) {
    return {
      canCheckIn: false,
      tooltip: `Đã quá hạn nhận phòng (trước ${closeTime})`,
    };
  }
  return {
    canCheckIn: true,
    tooltip: `Nhận phòng (${openTime} – ${closeTime})`,
  };
}

function getLocalIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export default function StudentDashboard() {
  const [user] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null'),
  );
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = new URLSearchParams(location.search).get('tab');
    const validTabs = ['overview', 'booking', 'history', 'incident', 'profile'];
    return validTabs.includes(tabParam) ? tabParam : 'booking';
  });
  const [allRooms, setAllRooms] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [bookingRestriction, setBookingRestriction] = useState({
    isBookingLocked: false,
    bookingLockedUntil: null,
    monthlyNoShowCount: 0,
    maxMonthlyNoShows: 3,
    message: null,
  });
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Search form state
  const minBookingDate = getLocalIsoDate(0);
  const maxBookingDate = getLocalIsoDate(7);
  const [date, setDate] = useState(() => getLocalIsoDate(0));
  const [slotId, setSlotId] = useState('2');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState('all');
  const [capacityFilter, setCapacityFilter] = useState(30);
  const [purpose, setPurpose] = useState(PURPOSE_OPTIONS[0]);
  const [selectedEquipment, setSelectedEquipment] = useState([
    'Máy chiếu',
    'Điều hòa',
    'Wifi',
  ]);
  const [activeBuildingTab, setActiveBuildingTab] = useState('all');
  const [roomPage, setRoomPage] = useState(1);
  const [quickDate, setQuickDate] = useState(() => getLocalIsoDate(0));
  const [quickSlotId, setQuickSlotId] = useState('2');

  // Stepper & Confirm modal
  const [confirmRoom, setConfirmRoom] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Room recommendation popup state
  const [recommendation, setRecommendation] = useState(null);
  const [showRecommendation, setShowRecommendation] = useState(false);
  const [highlightedRoomId, setHighlightedRoomId] = useState(null);
  const [customSlot, setCustomSlot] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Extend & Incident modals
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [newEndTime, setNewEndTime] = useState('');
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    description: '',
    roomId: '',
    image: null,
  });

  // History tab state
  const [historyFilter, setHistoryFilter] = useState('all');
  const [historySearch, setHistorySearch] = useState('');
  const [detailBooking, setDetailBooking] = useState(null);

  // Incident tab state
  const [incidentCategory, setIncidentCategory] = useState('Máy chiếu');
  const [incidentSeverity, setIncidentSeverity] = useState('Nhẹ');
  const [myReportedIncidents, setMyReportedIncidents] = useState([]);

  // Profile tab state
  const [profileExtra, setProfileExtra] = useState({
    className: '',
    faculty: '',
    major: '',
    phone: '',
    birthDate: '',
    notifyBefore15: true,
    notifyEmailResult: true,
    notifyIncidentUpdate: false,
  });
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const availableTimeSlots = useMemo(
    () => (customSlot ? [...TIME_SLOTS, customSlot] : TIME_SLOTS),
    [customSlot],
  );

  const activeSlot = useMemo(
    () =>
      availableTimeSlots.find((s) => s.id === slotId) || availableTimeSlots[0],
    [availableTimeSlots, slotId],
  );

  const runSearch = useCallback(
    async ({
      searchDate = date,
      slot = activeSlot,
      type = roomTypeFilter,
      capacity = capacityFilter,
    } = {}) => {
      const requestedCapacity = Number(capacity);
      if (!Number.isInteger(requestedCapacity) || requestedCapacity < 1) {
        setError('Vui lòng nhập sức chứa tối thiểu là số nguyên lớn hơn 0.');
        return;
      }

      setError('');
      setLoading(true);
      try {
        const typesToQuery =
          type === 'all' ? ['Lý thuyết', 'Thực hành'] : [type];
        const responses = await Promise.all(
          typesToQuery.map((roomType) =>
            api.get('/bookings/search', {
              params: {
                date: searchDate,
                startTime: slot.startTime,
                endTime: slot.endTime,
                capacity: requestedCapacity,
                type: roomType,
              },
            }),
          ),
        );
        const merged = responses.flatMap((res) => res.data || []);
        const unique = Array.from(
          new Map(merged.map((r) => [r.id, r])).values(),
        );
        setSearchResults(unique);
        setActiveBuildingTab('all');
        setRoomPage(1);
      } catch (requestError) {
        setError(
          requestError.response?.data?.message || 'Lỗi tìm kiếm phòng trống',
        );
      } finally {
        setLoading(false);
      }
    },
    [date, activeSlot, roomTypeFilter, capacityFilter],
  );

  const fetchMyBookings = useCallback(async () => {
    try {
      const response = await api.get('/bookings/my-history');
      setMyBookings(response.data || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi tải lịch sử đặt phòng',
      );
    }
  }, []);

  useEffect(() => {
    const refreshInterval = window.setInterval(() => {
      setNowMs(Date.now());
      if (document.visibilityState === 'visible') {
        void fetchMyBookings();
      }
    }, 15000);

    return () => window.clearInterval(refreshInterval);
  }, [fetchMyBookings]);

  useEffect(() => {
    const tabParam = new URLSearchParams(location.search).get('tab');
    const validTabs = ['overview', 'booking', 'history', 'incident', 'profile'];
    if (tabParam && validTabs.includes(tabParam)) {
      const id = window.setTimeout(() => setActiveTab(tabParam), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [location.search]);

  useEffect(() => {
    let isMounted = true;
    const defaultDate = getLocalIsoDate(0);
    const defaultSlot = TIME_SLOTS[1];
    const isDismissed =
      sessionStorage.getItem(RECOMMENDATION_DISMISSED_KEY) === '1';

    let failedNetworkCount = 0;
    const trackFail = (fallback) => (err) => {
      if (!err?.response || err.response.status >= 500) {
        failedNetworkCount += 1;
      }
      return fallback;
    };

    void Promise.all([
      api.get('/rooms').catch(trackFail({ data: [] })),
      api.get('/bookings/my-history').catch(trackFail({ data: [] })),
      api
        .get('/bookings/my-restriction')
        .catch(() => ({
          data: {
            isBookingLocked: false,
            bookingLockedUntil: null,
            monthlyNoShowCount: 0,
            maxMonthlyNoShows: 3,
            message: null,
          },
        })),
      api.get('/incidents/my').catch(trackFail({ data: [] })),
      api.get('/users/me').catch(trackFail({ data: null })),
      isDismissed
        ? Promise.resolve({ data: { recommendation: null } })
        : api
            .get('/bookings/recommendations')
            .catch(() => ({ data: { recommendation: null } })),
      api
        .get('/bookings/search', {
          params: {
            date: defaultDate,
            startTime: defaultSlot.startTime,
            endTime: defaultSlot.endTime,
            capacity: 30,
            type: 'Lý thuyết',
          },
        })
        .catch(trackFail({ data: [] })),
      api
        .get('/bookings/search', {
          params: {
            date: defaultDate,
            startTime: defaultSlot.startTime,
            endTime: defaultSlot.endTime,
            capacity: 30,
            type: 'Thực hành',
          },
        })
        .catch(trackFail({ data: [] })),
    ])
      .then(
        ([
          roomsRes,
          historyRes,
          restrictionRes,
          myIncidentsRes,
          meRes,
          recommendationRes,
          theoryRes,
          practiceRes,
        ]) => {
          if (!isMounted) return;
          if (failedNetworkCount >= 3) {
            setError(
              'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.',
            );
          }
          setAllRooms(roomsRes.data || []);
          setMyBookings(historyRes.data || []);
          if (restrictionRes?.data) {
            setBookingRestriction(restrictionRes.data);
          }
          setMyReportedIncidents(myIncidentsRes.data || []);
          if (recommendationRes?.data?.recommendation) {
            setRecommendation(recommendationRes.data.recommendation);
            setShowRecommendation(true);
          }
          if (meRes?.data) {
            setProfileExtra({
              className: meRes.data.className || '',
              faculty: meRes.data.faculty || '',
              major: meRes.data.major || '',
              phone: meRes.data.phone || '',
              birthDate: meRes.data.birthDate || '',
              notifyBefore15: meRes.data.notifyBefore15 ?? true,
              notifyEmailResult: meRes.data.notifyEmailResult ?? true,
              notifyIncidentUpdate: meRes.data.notifyIncidentUpdate ?? false,
            });
          }
          const merged = [
            ...(theoryRes.data || []),
            ...(practiceRes.data || []),
          ];
          const unique = Array.from(
            new Map(merged.map((r) => [r.id, r])).values(),
          );
          setSearchResults(unique);
        },
      )
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const buildingOptions = useMemo(() => {
    const set = new Set();
    allRooms.forEach((r) => {
      if (r.building) set.add(r.building.trim());
    });
    searchResults.forEach((r) => {
      if (r.building) set.add(r.building.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [allRooms, searchResults]);

  // Apply client-side building filter on top of MySQL search results
  const buildingFilteredRooms = useMemo(() => {
    const rooms =
      buildingFilter === 'all'
        ? searchResults
        : searchResults.filter(
            (r) => (r.building || '').trim() === buildingFilter,
          );
    return [...rooms].sort(
      (a, b) =>
        Number(a.capacity) - Number(b.capacity) ||
        a.name.localeCompare(b.name, 'vi'),
    );
  }, [searchResults, buildingFilter]);

  const smallestAvailableCapacity = useMemo(() => {
    const capacities = searchResults
      .map((room) => Number(room.capacity))
      .filter((capacity) => Number.isInteger(capacity) && capacity > 0);
    return capacities.length ? Math.min(...capacities) : null;
  }, [searchResults]);

  const buildingTabs = useMemo(() => {
    const counts = new Map();
    buildingFilteredRooms.forEach((r) => {
      const b = (r.building || 'Khác').trim();
      counts.set(b, (counts.get(b) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({
      name,
      count,
    }));
  }, [buildingFilteredRooms]);

  const displayedRooms = useMemo(() => {
    const baseList =
      activeBuildingTab === 'all'
        ? buildingFilteredRooms
        : buildingFilteredRooms.filter(
            (r) => (r.building || 'Khác').trim() === activeBuildingTab,
          );
    if (!highlightedRoomId) return baseList;
    return [...baseList].sort((a, b) => {
      if (a.id === highlightedRoomId) return -1;
      if (b.id === highlightedRoomId) return 1;
      return 0;
    });
  }, [buildingFilteredRooms, activeBuildingTab, highlightedRoomId]);

  const totalRoomPages = Math.max(
    1,
    Math.ceil(displayedRooms.length / ROOMS_PAGE_SIZE),
  );
  const safeRoomPage = Math.min(roomPage, totalRoomPages);
  const paginatedRooms = useMemo(() => {
    const start = (safeRoomPage - 1) * ROOMS_PAGE_SIZE;
    return displayedRooms.slice(start, start + ROOMS_PAGE_SIZE);
  }, [displayedRooms, safeRoomPage]);
  const startRoom =
    displayedRooms.length === 0 ? 0 : (safeRoomPage - 1) * ROOMS_PAGE_SIZE + 1;
  const endRoom = Math.min(
    safeRoomPage * ROOMS_PAGE_SIZE,
    displayedRooms.length,
  );

  const isPastNightCutoffForSelectedDate = useMemo(() => {
    const nowDate = new Date(nowMs);
    const todayIso = [
      nowDate.getFullYear(),
      String(nowDate.getMonth() + 1).padStart(2, '0'),
      String(nowDate.getDate()).padStart(2, '0'),
    ].join('-');
    return date === todayIso && nowDate.getHours() >= 22;
  }, [date, nowMs]);

  const currentStep = confirmRoom ? 3 : searchResults.length > 0 ? 2 : 1;

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setSuccess('');
    void runSearch({
      searchDate: date,
      slot: activeSlot,
      type: roomTypeFilter,
      capacity: capacityFilter,
    });
  };

  const handleConfirmBooking = async () => {
    if (!confirmRoom) return;
    const requestedCapacity = Number(capacityFilter);
    if (!Number.isInteger(requestedCapacity) || requestedCapacity < 1) {
      setError('Vui lòng nhập sức chứa tối thiểu là số nguyên lớn hơn 0.');
      return;
    }

    setError('');
    setSuccess('');
    setConfirming(true);
    try {
      await api.post('/bookings', {
        roomId: confirmRoom.id,
        date,
        startTime: activeSlot.startTime,
        endTime: activeSlot.endTime,
        capacity: requestedCapacity,
        roomType: roomTypeFilter === 'all' ? undefined : roomTypeFilter,
        purpose,
      });
      setSuccess(
        `Yêu cầu đăng ký phòng ${confirmRoom.name} đã được gửi và đang chờ quản trị viên duyệt.`,
      );
      setSearchResults((prev) => prev.filter((r) => r.id !== confirmRoom.id));
      setConfirmRoom(null);
      await fetchMyBookings();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Lỗi đặt phòng. Có thể phòng vừa được người khác đặt.',
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelBooking = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy lượt đặt phòng này?')) return;
    setError('');
    setSuccess('');
    try {
      await api.patch(`/bookings/${id}/cancel`);
      setSuccess('Đã hủy lượt đặt phòng thành công!');
      await fetchMyBookings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Lỗi hủy phòng');
    }
  };

  const handleCheckIn = async (id) => {
    setError('');
    setSuccess('');
    try {
      await api.patch(`/bookings/${id}/check-in`);
      setSuccess('Đã xác nhận nhận phòng thành công!');
      await fetchMyBookings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Lỗi xác nhận');
    }
  };

  const handleEndEarly = async (id) => {
    if (
      !window.confirm(
        'Bạn có chắc muốn kết thúc sớm? Phần thời gian còn lại sẽ bị hủy.',
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await api.patch(`/bookings/${id}/end-early`);
      setSuccess('Đã kết thúc sớm thành công!');
      await fetchMyBookings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Lỗi kết thúc sớm');
    }
  };

  const handleExtend = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.patch(`/bookings/${selectedBookingId}/extend`, { newEndTime });
      setSuccess('Gia hạn phòng thành công!');
      setIsExtendModalOpen(false);
      await fetchMyBookings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Lỗi gia hạn phòng');
    }
  };

  const handleSendIncident = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    const computedTitle =
      incidentForm.title.trim() || `${incidentCategory} (${incidentSeverity})`;
    const formData = new FormData();
    formData.append('title', computedTitle);
    formData.append('description', incidentForm.description);
    formData.append('roomId', incidentForm.roomId);
    formData.append('category', incidentCategory);
    formData.append('severity', incidentSeverity);
    if (incidentForm.image) {
      const allowedTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/gif',
      ];
      if (!allowedTypes.includes(incidentForm.image.type)) {
        setError('Chỉ chấp nhận tệp hình ảnh (JPG, PNG, WEBP, GIF).');
        return;
      }
      if (incidentForm.image.size > 5 * 1024 * 1024) {
        setError('Dung lượng ảnh minh họa không được vượt quá 5MB.');
        return;
      }
      formData.append('image', incidentForm.image);
    }
    try {
      await api.post('/incidents', formData);
      const myIncRes = await api.get('/incidents/my').catch(() => ({ data: [] }));
      setMyReportedIncidents(myIncRes.data || []);
      setSuccess('Gửi báo cáo sự cố thành công!');
      setIsIncidentModalOpen(false);
      setIncidentForm({
        title: '',
        description: '',
        roomId: allRooms[0]?.id || '',
        image: null,
      });
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi gửi báo cáo sự cố',
      );
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('Mật khẩu mới và nhập lại mật khẩu không khớp.');
      return;
    }
    try {
      await api.post('/auth/change-password', {
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
      });
      setSuccess('Đổi mật khẩu thành công!');
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi đổi mật khẩu',
      );
    }
  };

  const updateProfileField = (key, value) => {
    setProfileExtra((prev) => {
      const next = { ...prev, [key]: value };
      if (key.startsWith('notify')) {
        void api.patch('/users/me', { [key]: value }).catch(() => {});
      }
      return next;
    });
  };

  const handleSaveProfile = async () => {
    setError('');
    setSuccess('');
    try {
      await api.patch('/users/me', {
        className: profileExtra.className,
        faculty: profileExtra.faculty,
        major: profileExtra.major,
        phone: profileExtra.phone,
        birthDate: profileExtra.birthDate,
      });
      setIsEditProfileOpen(false);
      setSuccess('Đã lưu thông tin hồ sơ vào MySQL!');
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Lỗi lưu thông tin hồ sơ',
      );
    }
  };

  const toggleEquipment = (item) => {
    setSelectedEquipment((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleDismissRecommendation = () => {
    setShowRecommendation(false);
    sessionStorage.setItem(RECOMMENDATION_DISMISSED_KEY, '1');
  };

  const handleBookRecommendedRoom = (rec) => {
    if (!rec?.room) return;
    setShowRecommendation(false);
    sessionStorage.setItem(RECOMMENDATION_DISMISSED_KEY, '1');
    if (bookingRestriction.isBookingLocked) {
      setActiveTab('booking');
      setError(
        bookingRestriction.message ||
          'Tài khoản đang bị tạm khóa quyền đặt phòng trong vòng 1 tháng.',
      );
      return;
    }

    const matched = TIME_SLOTS.find(
      (slot) =>
        slot.startTime === rec.startTime && slot.endTime === rec.endTime,
    );
    const targetSlot = matched || {
      id: 'recommended',
      label: `${rec.slotName || 'Khung giờ gợi ý'} (${rec.startTime} — ${rec.endTime})`,
      startTime: rec.startTime,
      endTime: rec.endTime,
    };

    setCustomSlot(matched ? null : targetSlot);
    const targetType = rec.room.type || 'all';
    const targetCapacity = Number(rec.room.capacity) || 30;

    setActiveTab('booking');
    setDate(rec.date);
    setSlotId(targetSlot.id);
    setRoomTypeFilter(targetType);
    setCapacityFilter(targetCapacity);
    setBuildingFilter('all');
    setActiveBuildingTab('all');
    setHighlightedRoomId(rec.room.id);
    setConfirmRoom(rec.room);
    setError('');
    setSuccess('');

    void runSearch({
      searchDate: rec.date,
      slot: targetSlot,
      type: targetType,
      capacity: targetCapacity,
    });
  };

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.removeItem(RECOMMENDATION_DISMISSED_KEY);
    navigate('/');
  };

  const activeBookingsCount = myBookings.filter(
    (b) =>
      b.status === 'Chờ duyệt' ||
      b.status === 'Đã đặt' ||
      b.status === 'Đang sử dụng' ||
      b.status === 'Không được duyệt',
  ).length;

  const overviewStats = useMemo(() => {
    const approvalPendingList = myBookings.filter(
      (b) => b.status === 'Chờ duyệt',
    );
    const pendingList = myBookings.filter((b) => b.status === 'Đã đặt');
    const inUseList = myBookings.filter((b) => b.status === 'Đang sử dụng');
    const upcoming =
      approvalPendingList[0] || pendingList[0] || inUseList[0] || null;
    return {
      totalBookings: myBookings.length,
      pendingCount: approvalPendingList.length,
      pendingRoomText: approvalPendingList[0]?.room?.name
        ? `Đang chờ duyệt (Phòng ${approvalPendingList[0].room.name})`
        : 'Không có yêu cầu chờ duyệt',
      upcomingCount:
        approvalPendingList.length + pendingList.length + inUseList.length,
      upcomingText: upcoming
        ? `${
            upcoming.status === 'Chờ duyệt' ? 'Chờ duyệt • ' : ''
          }${upcoming.date} • Phòng ${upcoming.room?.name || upcoming.roomId}`
        : 'Chưa có lịch sắp diễn ra',
    };
  }, [myBookings]);

  const recentBookings = useMemo(() => myBookings.slice(0, 3), [myBookings]);

  const historyStats = useMemo(() => {
    const upcoming = myBookings.filter(
      (b) =>
        b.status === 'Chờ duyệt' ||
        b.status === 'Đang sử dụng' ||
        b.status === 'Đã đặt',
    ).length;
    const pending = myBookings.filter((b) => b.status === 'Đã đặt').length;
    const cancelled = myBookings.filter(
      (b) =>
        b.status === 'Đã hủy' ||
        b.status === 'Không được duyệt' ||
        b.status === 'Tự hủy - No-show',
    ).length;
    const noShow = myBookings.filter(
      (b) => b.status === 'Tự hủy - No-show',
    ).length;
    const onTime = myBookings.filter(
      (b) =>
        b.status === 'Đang sử dụng' ||
        b.status === 'Hoàn thành' ||
        b.status === 'Kết thúc sớm',
    ).length;
    return {
      total: myBookings.length,
      upcoming,
      pending,
      cancelled,
      noShow,
      onTime,
    };
  }, [myBookings]);

  const filteredHistoryBookings = useMemo(() => {
    const kw = historySearch.trim().toLowerCase();
    return myBookings.filter((b) => {
      if (historyFilter === 'upcoming') {
        if (
          b.status !== 'Chờ duyệt' &&
          b.status !== 'Đang sử dụng' &&
          b.status !== 'Đã đặt'
        ) {
          return false;
        }
      } else if (historyFilter === 'approvalPending') {
        if (b.status !== 'Chờ duyệt') return false;
      } else if (historyFilter === 'pending') {
        if (b.status !== 'Đã đặt') return false;
      } else if (historyFilter === 'finished') {
        if (b.status !== 'Hoàn thành' && b.status !== 'Kết thúc sớm') {
          return false;
        }
      } else if (historyFilter === 'cancelled') {
        if (
          b.status !== 'Đã hủy' &&
          b.status !== 'Không được duyệt' &&
          b.status !== 'Tự hủy - No-show'
        ) {
          return false;
        }
      }

      if (kw) {
        const text = [b.room?.name, b.date, b.status]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  }, [myBookings, historyFilter, historySearch]);

  const buildingAvailability = useMemo(() => {
    const totalByBuilding = new Map();
    const freeByBuilding = new Map();

    allRooms.forEach((r) => {
      const b = (r.building || 'Khác').trim();
      totalByBuilding.set(b, (totalByBuilding.get(b) || 0) + 1);
    });

    searchResults.forEach((r) => {
      const b = (r.building || 'Khác').trim();
      freeByBuilding.set(b, (freeByBuilding.get(b) || 0) + 1);
    });

    return Array.from(totalByBuilding.entries())
      .map(([name, total]) => {
        const free = freeByBuilding.get(name) ?? 0;
        const pct = total > 0 ? Math.round((free / total) * 100) : 0;
        return { name, free, total, pct };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [allRooms, searchResults]);

  const handleQuickSearch = (event) => {
    event.preventDefault();
    const chosenSlot =
      TIME_SLOTS.find((s) => s.id === quickSlotId) || TIME_SLOTS[0];
    setDate(quickDate);
    setSlotId(quickSlotId);
    setActiveTab('booking');
    void runSearch({
      searchDate: quickDate,
      slot: chosenSlot,
      type: roomTypeFilter,
      capacity: capacityFilter,
    });
  };

  const breadcrumbMap = {
    overview: 'Trang chủ / Tổng quan',
    booking: 'Đăng ký phòng học',
    history: 'Lịch đã đăng ký',
    incident: 'Báo cáo sự cố phòng',
    profile: 'Hồ sơ sinh viên',
  };

  return (
    <div className="student-layout">
      {/* Sidebar */}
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

        <nav className="sidebar-menu-new" aria-label="Điều hướng sinh viên">
          <button
            type="button"
            className={`sidebar-menu-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('overview');
              setError('');
              setSuccess('');
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            Trang chủ / Tổng quan
          </button>

          <button
            type="button"
            className={`sidebar-menu-item ${activeTab === 'booking' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('booking');
              setError('');
              setSuccess('');
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Đăng ký phòng học
          </button>

          <button
            type="button"
            className={`sidebar-menu-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('history');
              setError('');
              setSuccess('');
              void fetchMyBookings();
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <line x1="7" y1="10" x2="17" y2="10" />
              <line x1="7" y1="14" x2="13" y2="14" />
            </svg>
            Lịch đã đăng ký
          </button>

          <button
            type="button"
            className={`sidebar-menu-item ${activeTab === 'incident' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('incident');
              setError('');
              setSuccess('');
              setIncidentForm((prev) => ({
                ...prev,
                roomId: prev.roomId || allRooms[0]?.id || '',
              }));
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            Báo cáo sự cố phòng
          </button>

          <button
            type="button"
            className={`sidebar-menu-item ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('profile');
              setError('');
              setSuccess('');
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            Hồ sơ sinh viên
          </button>
        </nav>

        <div className="sidebar-profile">
          <div className="avatar">{getUserInitials(user?.fullName)}</div>
          <div className="sidebar-profile-copy">
            <strong>{user?.fullName || 'Sinh viên'}</strong>
            <span>{user?.email || user?.userCode || ''}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="student-main">
        <header className="topbar-new">
          <div className="topbar-breadcrumb">
            <span>Sinh viên</span>
            <span>/</span>
            <strong>{breadcrumbMap[activeTab]}</strong>
          </div>

          <div className="student-topbar-actions">
            <div className="student-notif-wrap">
              <button
                type="button"
                className="student-icon-btn"
                title="Thông báo"
                onClick={() => setIsNotifOpen((prev) => !prev)}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {activeBookingsCount > 0 && (
                  <span className="student-notif-badge">{activeBookingsCount}</span>
                )}
              </button>

              {isNotifOpen && (
                <div className="student-notif-dropdown">
                  <div className="student-notif-header">
                    <strong>Thông báo</strong>
                    <button
                      type="button"
                      className="student-link-btn"
                      onClick={() => setIsNotifOpen(false)}
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="student-notif-list">
                    {myBookings
                      .filter(
                        (b) =>
                          b.status === 'Không được duyệt' ||
                          b.status === 'Chờ duyệt' ||
                          b.status === 'Đã đặt' ||
                          b.status === 'Đang sử dụng',
                      )
                      .slice(0, 6)
                      .map((b) => {
                        const isRejected = b.status === 'Không được duyệt';
                        return (
                          <div
                            key={b.id}
                            className="student-notif-item"
                            style={
                              isRejected
                                ? {
                                    background: '#fef2f2',
                                    borderLeft: '3px solid #dc2626',
                                  }
                                : undefined
                            }
                          >
                            <strong
                              style={
                                isRejected ? { color: '#b91c1c' } : undefined
                              }
                            >
                              {isRejected
                                ? `Phòng ${b.room?.name || b.roomId} không được duyệt`
                                : b.status === 'Chờ duyệt'
                                  ? `Yêu cầu đặt phòng ${b.room?.name || b.roomId} đang chờ duyệt`
                                  : b.status === 'Đã đặt'
                                    ? `Yêu cầu đặt phòng ${b.room?.name || b.roomId} đã được duyệt`
                                    : `Bạn đã nhận phòng ${b.room?.name || b.roomId}`}
                            </strong>
                            <span>
                              {b.date} • {b.startTime?.slice(0, 5)} -{' '}
                              {b.endTime?.slice(0, 5)}
                            </span>
                            {isRejected && (
                              <span style={{ color: '#991b1b', fontWeight: 500 }}>
                                Lý do:{' '}
                                {b.rejectionReason || 'Không có lý do cụ thể'}
                              </span>
                            )}
                          </div>
                        );
                      })}

                    {activeBookingsCount === 0 && (
                      <div className="student-notif-empty">
                        Bạn chưa có thông báo mới nào.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="student-icon-btn"
              title="Quy định mượn phòng"
              onClick={() => setIsRulesOpen(true)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </button>

            <button type="button" className="logout-button" onClick={handleLogout}>
              ⇥ Đăng xuất
            </button>
          </div>
        </header>

        <section className="student-content">
          {error && <div className="booking-alert booking-alert-error">{error}</div>}
          {success && (
            <div className="booking-alert booking-alert-success">{success}</div>
          )}

          {/* TAB: BOOKING (IMAGE 1) */}
          {activeTab === 'booking' && (
            <>
              <div className="student-header-row">
                <div>
                  <h1 className="student-page-title">Đăng ký phòng học trống</h1>
                  <p className="student-page-subtitle">
                    Sinh viên đăng ký mượn phòng học trống phục vụ tự học, thảo
                    luận nhóm hoặc sinh hoạt câu lạc bộ.
                  </p>
                </div>

                <button
                  type="button"
                  className="student-rules-btn"
                  onClick={() => setIsRulesOpen(true)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Quy định mượn phòng</span>
                </button>
              </div>

              {/* 3-Step Stepper */}
              <div className="student-stepper">
                <div className={`student-step ${currentStep >= 1 ? 'is-active' : ''}`}>
                  <span className="student-step-num">1</span>
                  <span>Chọn thời gian &amp; Địa điểm</span>
                </div>
                <div className={`student-step-line ${currentStep >= 2 ? 'is-done' : ''}`} />
                <div className={`student-step ${currentStep >= 2 ? 'is-active' : ''}`}>
                  <span className="student-step-num">2</span>
                  <span>Chọn phòng trống</span>
                </div>
                <div className={`student-step-line ${currentStep >= 3 ? 'is-done' : ''}`} />
                <div className={`student-step ${currentStep >= 3 ? 'is-active' : ''}`}>
                  <span className="student-step-num">3</span>
                  <span>Nhập thông tin &amp; Gửi yêu cầu</span>
                </div>
              </div>

              <div className="student-booking-grid">
                {/* Left Search Form */}
                <section className="student-panel">
                  <h2 className="student-panel-title">Thông tin tìm kiếm phòng</h2>
                  <form className="student-search-form" onSubmit={handleSearchSubmit}>
                    <div className="student-form-field">
                      <label htmlFor="booking-date">Ngày đăng ký mượn</label>
                      <input
                        id="booking-date"
                        type="date"
                        className="student-form-input"
                        required
                        min={minBookingDate}
                        max={maxBookingDate}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </div>

                    <div className="student-form-field">
                      <label htmlFor="booking-slot">Ca học / Tiết học</label>
                      <select
                        id="booking-slot"
                        className="student-form-select"
                        value={slotId}
                        onChange={(e) => setSlotId(e.target.value)}
                      >
                        {availableTimeSlots.map((slot) => (
                          <option key={slot.id} value={slot.id}>
                            {slot.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="student-form-field">
                      <label htmlFor="booking-building">Tòa nhà / Khu vực</label>
                      <select
                        id="booking-building"
                        className="student-form-select"
                        value={buildingFilter}
                        onChange={(e) => setBuildingFilter(e.target.value)}
                      >
                        <option value="all">
                          {buildingOptions.length > 0
                            ? `Tất cả tòa nhà (${buildingOptions.length} tòa)`
                            : 'Tất cả tòa nhà'}
                        </option>
                        {buildingOptions.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="student-form-field">
                      <label>Loại phòng</label>
                      <div className="student-radio-group">
                        <label className="student-radio-label">
                          <input
                            type="radio"
                            name="roomType"
                            checked={roomTypeFilter === 'all'}
                            onChange={() => setRoomTypeFilter('all')}
                          />
                          <span>Tất cả</span>
                        </label>
                        <label className="student-radio-label">
                          <input
                            type="radio"
                            name="roomType"
                            checked={roomTypeFilter === 'Lý thuyết'}
                            onChange={() => setRoomTypeFilter('Lý thuyết')}
                          />
                          <span>Lý thuyết</span>
                        </label>
                        <label className="student-radio-label">
                          <input
                            type="radio"
                            name="roomType"
                            checked={roomTypeFilter === 'Thực hành'}
                            onChange={() => setRoomTypeFilter('Thực hành')}
                          />
                          <span>Thực hành / Lab</span>
                        </label>
                      </div>
                    </div>

                    <div className="student-form-field">
                      <label htmlFor="booking-capacity">Sức chứa tối thiểu</label>
                      <input
                        id="booking-capacity"
                        className="student-form-input"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={capacityFilter}
                        onChange={(e) => setCapacityFilter(e.target.value)}
                      />
                    </div>

                    <div className="student-form-field">
                      <label htmlFor="booking-purpose">Mục đích sử dụng</label>
                      <select
                        id="booking-purpose"
                        className="student-form-select"
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                      >
                        {PURPOSE_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="student-form-field">
                      <label>Thiết bị cần thiết</label>
                      <div className="student-check-grid">
                        {EQUIPMENT_OPTIONS.map((eq) => (
                          <label key={eq} className="student-check-label">
                            <input
                              type="checkbox"
                              checked={selectedEquipment.includes(eq)}
                              onChange={() => toggleEquipment(eq)}
                            />
                            <span>{eq}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="student-search-submit"
                      disabled={loading}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      <span>
                        {loading ? 'Đang tìm phòng...' : 'Tìm phòng trống phù hợp'}
                      </span>
                    </button>
                  </form>
                </section>

                {/* Right Results Panel */}
                <section className="student-panel">
                  <h2 className="student-panel-title">
                    Danh sách phòng trống phù hợp ({buildingFilteredRooms.length} phòng tìm thấy)
                  </h2>

                  <div className="student-building-tabs">
                    <button
                      type="button"
                      className={`student-building-tab ${
                        activeBuildingTab === 'all' ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        setActiveBuildingTab('all');
                        setRoomPage(1);
                      }}
                    >
                      Tất cả phòng trống ({buildingFilteredRooms.length})
                    </button>

                    {buildingTabs.map((tab) => (
                      <button
                        key={tab.name}
                        type="button"
                        className={`student-building-tab ${
                          activeBuildingTab === tab.name ? 'is-active' : ''
                        }`}
                        onClick={() => {
                          setActiveBuildingTab(tab.name);
                          setRoomPage(1);
                        }}
                      >
                        {tab.name} ({tab.count})
                      </button>
                    ))}
                  </div>

                  <div className="student-rooms-list">
                    {bookingRestriction.isBookingLocked && (
                      <div className="booking-alert booking-alert-error">
                        🔒{' '}
                        {bookingRestriction.message ||
                          'Tài khoản đang bị tạm khóa quyền đặt phòng trong vòng 1 tháng do không nhận phòng quá 3 lần trong tháng. Bạn vẫn có thể đăng nhập xem lịch nhưng không thể đăng ký phòng mới.'}
                      </div>
                    )}
                    {isPastNightCutoffForSelectedDate && (
                      <div className="booking-alert booking-alert-error">
                        Đã quá 22:00 đêm — không thể đăng ký ca học cho hôm nay.
                        Vui lòng chọn ngày khác.
                      </div>
                    )}
                    {paginatedRooms.map((room) => {
                      const canBookRoom =
                        !bookingRestriction.isBookingLocked &&
                        !isPastNightCutoffForSelectedDate &&
                        Number(room.capacity) === smallestAvailableCapacity;
                      const isRecommended = highlightedRoomId === room.id;
                      return (
                        <div
                          key={room.id}
                          className={`student-room-item ${
                            isRecommended ? 'is-recommended' : ''
                          }`}
                        >
                          <div className="student-room-info">
                            <div className="student-room-headline">
                              <span className="student-room-code">{room.name}</span>
                              {isRecommended && (
                                <span className="student-room-rec-tag">
                                  ★ Gợi ý cho bạn
                                </span>
                              )}
                              <span>•</span>
                              <span>{getRoomSubtitle(room)}</span>
                              <span>•</span>
                              <span>Sức chứa: {room.capacity} chỗ</span>
                              <span>•</span>
                              <span>Loại: {room.type}</span>
                            </div>

                            <div className="student-room-tags">
                              {getRoomEquipmentTags(room).map((tag) => (
                                <span key={tag} className="student-room-tag">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="student-room-actions">
                            <span
                              className={`student-ready-pill ${
                                canBookRoom ? '' : 'is-prioritized'
                              }`}
                            >
                              {canBookRoom
                                ? 'Sẵn sàng đặt'
                                : bookingRestriction.isBookingLocked
                                  ? 'Đang tạm khóa đặt phòng'
                                  : isPastNightCutoffForSelectedDate
                                    ? 'Đã quá 22:00 hôm nay'
                                    : 'Phòng nhỏ hơn còn trống'}
                            </span>

                            <button
                              type="button"
                              className="student-book-btn"
                              disabled={!canBookRoom}
                              onClick={() => setConfirmRoom(room)}
                            >
                              {canBookRoom
                                ? 'Đăng ký ngay'
                                : bookingRestriction.isBookingLocked
                                  ? 'Đang bị khóa đặt phòng'
                                  : isPastNightCutoffForSelectedDate
                                    ? 'Hết giờ đặt hôm nay'
                                    : 'Ưu tiên phòng nhỏ hơn'}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {!loading && displayedRooms.length === 0 && (
                      <div className="empty-table-cell">
                        Không có phòng trống phù hợp với tiêu chí đã chọn.
                      </div>
                    )}
                  </div>

                  {displayedRooms.length > 0 && (
                    <div className="student-pagination-footer">
                      <span className="student-pagination-info">
                        Hiển thị {startRoom}–{endRoom} trong {displayedRooms.length} phòng
                      </span>
                      <div className="student-pagination">
                        <button
                          type="button"
                          className="student-page-btn"
                          disabled={safeRoomPage <= 1}
                          onClick={() =>
                            setRoomPage((p) => Math.max(1, p - 1))
                          }
                          aria-label="Trang trước"
                        >
                          ‹
                        </button>
                        {Array.from(
                          { length: totalRoomPages },
                          (_, i) => i + 1,
                        ).map((page) => (
                          <button
                            key={page}
                            type="button"
                            className={`student-page-btn ${
                              page === safeRoomPage ? 'is-active' : ''
                            }`}
                            onClick={() => setRoomPage(page)}
                          >
                            {page}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="student-page-btn"
                          disabled={safeRoomPage >= totalRoomPages}
                          onClick={() =>
                            setRoomPage((p) => Math.min(totalRoomPages, p + 1))
                          }
                          aria-label="Trang sau"
                        >
                          ›
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="student-notice-banner">
                    <span>⚠️</span>
                    <span>
                      Quy định: Đăng ký trước tối đa 7 ngày; hệ thống tự động hủy
                      nếu không nhận phòng trước 5 phút so với giờ bắt đầu. Nếu
                      phòng đã duyệt mà không nhận phòng quá 3 lần/tháng, tài
                      khoản sẽ bị tạm khóa quyền đặt phòng trong vòng 1 tháng và
                      tự động mở lại vào tháng sau (vẫn đăng nhập xem lịch được
                      nhưng không thể đăng ký phòng mới).{' '}
                      <strong>
                        (No-show tháng này: {bookingRestriction.monthlyNoShowCount}
                        /{bookingRestriction.maxMonthlyNoShows} lần)
                      </strong>
                    </span>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div className="student-header-row">
                <div>
                  <h1 className="student-page-title">
                    Xin chào, {user?.fullName || 'Sinh viên'}! 👋
                  </h1>
                  <p className="student-page-subtitle">
                    Mã số sinh viên: {user?.userCode || '—'} • Chào mừng bạn trở
                    lại hệ thống đặt phòng học.
                  </p>
                </div>
                <button
                  type="button"
                  className="student-book-btn"
                  onClick={() => setActiveTab('booking')}
                >
                  + Đăng ký mượn phòng
                </button>
              </div>

              {/* 4 KPI Summary Strip */}
              <section className="overview-kpi-strip" aria-label="Tổng quan cá nhân">
                <article className="overview-kpi-cell">
                  <p className="overview-kpi-title">Lượt đăng ký học kỳ</p>
                  <div className="overview-kpi-value-row">
                    <strong className="overview-kpi-number">
                      {overviewStats.totalBookings}
                    </strong>
                  </div>
                  <span className="overview-kpi-sub">Đã mượn trong kỳ này</span>
                </article>

                <article className="overview-kpi-cell">
                  <p className="overview-kpi-title">Yêu cầu chờ duyệt</p>
                  <div className="overview-kpi-value-row">
                    <strong className="overview-kpi-number">
                      {overviewStats.pendingCount}
                    </strong>
                  </div>
                  <span className="overview-kpi-sub">
                    {overviewStats.pendingRoomText}
                  </span>
                </article>

                <article className="overview-kpi-cell">
                  <p className="overview-kpi-title">Lịch sắp diễn ra</p>
                  <div className="overview-kpi-value-row">
                    <strong className="overview-kpi-number">
                      {overviewStats.upcomingCount}
                    </strong>
                  </div>
                  <span className="overview-kpi-sub">
                    {overviewStats.upcomingText}
                  </span>
                </article>

                <article className="overview-kpi-cell">
                  <p className="overview-kpi-title">Sự cố đã báo cáo</p>
                  <div className="overview-kpi-value-row">
                    <strong className="overview-kpi-number">
                      {myReportedIncidents.length}
                    </strong>
                  </div>
                  <span className="overview-kpi-sub">
                    {(() => {
                      const unresolved = myReportedIncidents.filter(
                        (r) =>
                          r.status !== 'Đã xử lý' &&
                          r.status !== 'Đã khắc phục' &&
                          r.status !== 'Đã đóng',
                      ).length;
                      return unresolved > 0
                        ? `${unresolved} sự cố chưa xử lý`
                        : 'Không có sự cố chưa xử lý';
                    })()}
                  </span>
                </article>
              </section>

              {/* Main 2-Column Overview */}
              <div className="student-overview-main">
                {/* Left Column */}
                <div className="student-overview-col">
                  <section className="student-panel">
                    <h2 className="student-panel-title">
                      Lịch đăng ký mượn phòng gần đây
                    </h2>
                    <div className="student-panel-header-row">
                      <span className="student-panel-sub">
                        Lịch đăng ký của tôi
                      </span>
                      <button
                        type="button"
                        className="student-outline-sm-btn"
                        onClick={() => {
                          setActiveTab('history');
                          void fetchMyBookings();
                        }}
                      >
                        Xem tất cả lịch
                      </button>
                    </div>

                    <div className="student-recent-list">
                      {recentBookings.map((booking) => {
                        const isInUse = booking.status === 'Đang sử dụng';
                        const isApprovalPending =
                          booking.status === 'Chờ duyệt';
                        const isPending =
                          isApprovalPending || booking.status === 'Đã đặt';
                        const dayBoxClass = isInUse
                          ? 'is-blue'
                          : isPending
                            ? 'is-amber'
                            : 'is-gray';
                        const dayBoxLabel = isInUse
                          ? 'Đang dùng'
                          : isApprovalPending
                            ? 'Chờ duyệt'
                            : isPending
                              ? 'Chờ nhận'
                              : 'Đã xong';
                        const pillClass = isInUse
                          ? 'is-green'
                          : isPending
                            ? 'is-amber'
                            : 'is-gray';

                        return (
                          <div key={booking.id} className="student-recent-item">
                            <div className={`student-day-box ${dayBoxClass}`}>
                              {dayBoxLabel}
                            </div>

                            <div className="student-recent-body">
                              <div className="student-recent-title">
                                {booking.room?.name || booking.roomId} •{' '}
                                {getRoomSubtitle(booking.room)}
                              </div>
                              <div className="student-recent-meta">
                                <span>
                                  🕒 {booking.startTime?.slice(0, 5)} -{' '}
                                  {booking.endTime?.slice(0, 5)}
                                </span>
                                <span>•</span>
                                <span>{booking.date}</span>
                              </div>
                              {(isPending || isInUse) && (
                                <div className="student-recent-note">
                                  Ghi chú: Nhận phòng trước{' '}
                                  {booking.startTime?.slice(0, 5)} (Yêu cầu
                                  trước 5 phút)
                                </div>
                              )}
                            </div>

                            <span className={`student-recent-pill ${pillClass}`}>
                              {booking.status}
                            </span>
                          </div>
                        );
                      })}

                      {recentBookings.length === 0 && (
                        <div className="empty-table-cell">
                          Bạn chưa có lịch đăng ký mượn phòng nào gần đây.
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="student-panel">
                    <h2 className="student-panel-title">
                      Tìm phòng trống nhanh hôm nay
                    </h2>
                    <form
                      className="student-quick-search"
                      onSubmit={handleQuickSearch}
                    >
                      <input
                        type="date"
                        className="student-form-input"
                        value={quickDate}
                        onChange={(e) => setQuickDate(e.target.value)}
                      />
                      <select
                        className="student-form-select"
                        value={quickSlotId}
                        onChange={(e) => setQuickSlotId(e.target.value)}
                      >
                        {TIME_SLOTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <button type="submit" className="student-book-btn">
                        Tìm phòng trống
                      </button>
                    </form>
                  </section>
                </div>

                {/* Right Column */}
                <div className="student-overview-col">
                  <section className="student-panel">
                    <h2 className="student-panel-title">
                      Tình trạng phòng trống trong ngày
                    </h2>

                    <div className="student-building-bars">
                      {buildingAvailability.map((b) => (
                        <div key={b.name} className="student-building-bar-item">
                          <div className="student-building-bar-top">
                            <span className="student-building-bar-name">
                              {b.name}
                            </span>
                            <span className="student-building-bar-count">
                              <strong>{b.free} phòng trống</strong> ({b.pct}%)
                            </span>
                          </div>
                          <div className="student-building-track">
                            <div
                              className="student-building-fill"
                              style={{ width: `${b.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}

                      {buildingAvailability.length === 0 && (
                        <div className="empty-table-cell">
                          Chưa có dữ liệu phòng từ MySQL.
                        </div>
                      )}
                    </div>
                  </section>

                  <div className="student-rule-callout">
                    <div className="student-rule-callout-title">
                      <span>⚠️</span>
                      <span>Quy định quan trọng</span>
                    </div>
                    <p className="student-rule-callout-text">
                      Nhận phòng đúng ca đăng ký. Hệ thống tự động hủy lượt đặt
                      nếu không nhận phòng trước 5 phút so với giờ bắt đầu. Nếu
                      không nhận phòng quá 3 lần/tháng, tài khoản sẽ bị khóa quyền
                      đặt phòng trong vòng 1 tháng và tự động mở lại vào tháng sau
                      (vẫn đăng nhập được nhưng không thể đăng ký phòng mới).
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB: HISTORY */}
          {activeTab === 'history' && (
            <>
              <div className="student-header-row">
                <div>
                  <h1 className="student-page-title">Lịch đã đăng ký</h1>
                  <p className="student-page-subtitle">
                    Theo dõi, hủy hoặc xem lại các lượt mượn phòng của bạn.
                  </p>
                </div>
                <button
                  type="button"
                  className="student-book-btn"
                  onClick={() => setActiveTab('booking')}
                >
                  + Đăng ký mượn phòng
                </button>
              </div>

              <section className="overview-kpi-strip" aria-label="Lịch đặt của tôi">
                {(() => {
                  const total = historyStats.total || 0;
                  const cancelledPct = total > 0 ? (historyStats.cancelled / total) * 100 : 0;
                  const fmtPct = (pct) => pct.toFixed(1).replace('.', ',');
                  return (
                    <>
                      <article className="overview-kpi-cell">
                        <p className="overview-kpi-title">Tổng lượt học kỳ này</p>
                        <div className="overview-kpi-value-row">
                          <strong className="overview-kpi-number">
                            {historyStats.total}
                          </strong>
                        </div>
                        <span className="overview-kpi-sub">Tất cả trạng thái</span>
                      </article>

                      <article className="overview-kpi-cell">
                        <p className="overview-kpi-title">Sắp diễn ra</p>
                        <div className="overview-kpi-value-row">
                          <strong className="overview-kpi-number">
                            {historyStats.upcoming}
                          </strong>
                        </div>
                        <span className="overview-kpi-sub">
                          {historyStats.upcoming > 0
                            ? `${historyStats.upcoming} lịch sắp tới`
                            : 'Chưa có lịch'}
                        </span>
                      </article>

                      <article className="overview-kpi-cell">
                        <p className="overview-kpi-title">Chờ nhận phòng</p>
                        <div className="overview-kpi-value-row">
                          <strong className="overview-kpi-number">
                            {historyStats.pending}
                          </strong>
                        </div>
                        <span className="overview-kpi-sub">
                          {historyStats.pending > 0
                            ? `${historyStats.pending} phòng chờ nhận`
                            : 'Không có phòng chờ nhận'}
                        </span>
                      </article>

                      <article className="overview-kpi-cell">
                        <p className="overview-kpi-title">Đã hủy / tự hủy</p>
                        <div className="overview-kpi-value-row">
                          <strong className="overview-kpi-number">
                            {historyStats.cancelled}
                          </strong>
                        </div>
                        <div className="overview-kpi-progress">
                          <div
                            className="overview-kpi-progress-bar is-red"
                            style={{
                              width:
                                cancelledPct > 0
                                  ? `${Math.max(cancelledPct, 2)}%`
                                  : '0%',
                            }}
                          />
                        </div>
                        <span className="overview-kpi-sub">
                          Chiếm {fmtPct(cancelledPct)}% tổng số
                        </span>
                      </article>
                    </>
                  );
                })()}
              </section>

              <section className="student-panel">
                <div className="student-history-toolbar">
                  <div className="student-history-tabs">
                    {[
                      { id: 'all', label: 'Tất cả' },
                      { id: 'upcoming', label: 'Sắp diễn ra' },
                      { id: 'approvalPending', label: 'Chờ duyệt' },
                      { id: 'pending', label: 'Chờ nhận' },
                      { id: 'finished', label: 'Đã kết thúc' },
                      { id: 'cancelled', label: 'Đã hủy' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={`student-history-tab ${
                          historyFilter === tab.id ? 'is-active' : ''
                        }`}
                        onClick={() => setHistoryFilter(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    className="student-history-search"
                    placeholder="Tìm theo phòng hoặc ngày..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                  />
                </div>

                <div className="table-scroll">
                  <table className="bookings-table">
                    <thead>
                      <tr>
                        <th>Phòng</th>
                        <th>Ngày &amp; giờ</th>
                        <th>Mục đích</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHistoryBookings.map((booking) => (
                        <tr key={booking.id}>
                          <td>
                            <strong>
                              {booking.room?.name || booking.roomId}
                            </strong>
                            <br />
                            <small style={{ color: '#64748b' }}>
                              {getRoomSubtitle(booking.room)}
                            </small>
                          </td>
                          <td>
                            <strong>{booking.date}</strong>
                            <br />
                            <small style={{ color: '#64748b' }}>
                              {booking.startTime?.slice(0, 5)} -{' '}
                              {booking.endTime?.slice(0, 5)}
                            </small>
                          </td>
                          <td>
                            {booking.purpose ||
                              `Học nhóm / Tự học (${booking.room?.type || 'Phòng học'})`}
                          </td>
                          <td>
                            <span
                              className={`status-badge ${
                                booking.status === 'Chờ duyệt'
                                  ? 'status-warning'
                                  : booking.status === 'Đã đặt'
                                  ? 'status-active'
                                  : booking.status === 'Đang sử dụng'
                                    ? 'status-in-use'
                                    : booking.status === 'Kết thúc sớm'
                                      ? 'status-warning'
                                      : booking.status === 'Hoàn thành'
                                        ? 'status-completed'
                                        : 'status-locked'
                              }`}
                            >
                              {booking.status}
                            </span>
                            {booking.status === 'Tự hủy - No-show' && (
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                                Không nhận phòng trước giờ bắt đầu 5 phút
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="student-link-actions">
                              <button
                                type="button"
                                className="student-link-btn"
                                onClick={() => setDetailBooking(booking)}
                              >
                                Chi tiết
                              </button>
                              {(booking.status === 'Chờ duyệt' ||
                                booking.status === 'Đã đặt') && (() => {
                                const checkInState = getCheckInWindowState(
                                  booking,
                                  nowMs,
                                );
                                return (
                                  <>
                                    <button
                                      type="button"
                                      className="student-link-btn"
                                      disabled={!checkInState.canCheckIn}
                                      title={checkInState.tooltip}
                                      onClick={() => handleCheckIn(booking.id)}
                                    >
                                      Nhận phòng
                                    </button>
                                    <button
                                      type="button"
                                      className="student-link-btn is-danger"
                                      onClick={() =>
                                        handleCancelBooking(booking.id)
                                      }
                                    >
                                      Hủy lịch
                                    </button>
                                  </>
                                );
                              })()}
                              {booking.status === 'Đang sử dụng' && (
                                <>
                                  <button
                                    type="button"
                                    className="student-link-btn"
                                    onClick={() => {
                                      setSelectedBookingId(booking.id);
                                      setNewEndTime(
                                        booking.endTime.slice(0, 5),
                                      );
                                      setIsExtendModalOpen(true);
                                    }}
                                  >
                                    Gia hạn
                                  </button>
                                  <button
                                    type="button"
                                    className="student-link-btn is-danger"
                                    onClick={() => handleEndEarly(booking.id)}
                                  >
                                    Kết thúc sớm
                                  </button>
                                </>
                              )}
                              {(booking.status === 'Hoàn thành' ||
                                booking.status === 'Kết thúc sớm' ||
                                booking.status === 'Không được duyệt' ||
                                booking.status === 'Đã hủy') && (
                                <button
                                  type="button"
                                  className="student-link-btn"
                                  onClick={() => setActiveTab('booking')}
                                >
                                  Đặt lại
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredHistoryBookings.length === 0 && (
                        <tr>
                          <td colSpan="5" className="empty-table-cell">
                            Không có lượt đặt phòng nào phù hợp.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="student-notice-banner">
                  <span>
                    Quy định: hệ thống tự động hủy lượt đặt nếu bạn không nhận
                    phòng trước 5 phút so với giờ bắt đầu. Nếu phòng đã được
                    duyệt nhưng không nhận phòng (No-show) quá 3 lần/tháng, tài
                    khoản sẽ bị tạm khóa quyền đặt phòng trong vòng 1 tháng và
                    tự động mở lại vào tháng sau (vẫn đăng nhập được nhưng không
                    thể đăng ký phòng mới).
                  </span>
                </div>
              </section>
            </>
          )}

          {/* TAB: INCIDENT REPORT */}
          {activeTab === 'incident' && (
            <>
              <div className="student-header-row">
                <div>
                  <h1 className="student-page-title">Báo cáo sự cố phòng</h1>
                  <p className="student-page-subtitle">
                    Gửi thông tin khi phòng học có thiết bị hỏng hoặc vấn đề về
                    vệ sinh, an toàn.
                  </p>
                </div>
              </div>

              <div className="student-incident-grid">
                <section className="student-panel">
                  <h2 className="student-panel-title">Thông tin sự cố</h2>
                  <form
                    onSubmit={handleSendIncident}
                    className="student-search-form"
                  >
                    <div className="student-form-row-2">
                      <div className="student-form-field">
                        <label htmlFor="inc-room">Phòng gặp sự cố</label>
                        <select
                          id="inc-room"
                          className="student-form-select"
                          required
                          value={incidentForm.roomId}
                          onChange={(e) =>
                            setIncidentForm({
                              ...incidentForm,
                              roomId: e.target.value,
                            })
                          }
                        >
                          <option value="">-- Chọn phòng --</option>
                          {allRooms.map((room) => (
                            <option key={room.id} value={room.id}>
                              {room.name} - {getRoomSubtitle(room)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="student-form-field">
                        <label htmlFor="inc-category">Loại sự cố</label>
                        <select
                          id="inc-category"
                          className="student-form-select"
                          value={incidentCategory}
                          onChange={(e) => setIncidentCategory(e.target.value)}
                        >
                          {INCIDENT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="student-form-field">
                      <label>Mức độ ảnh hưởng</label>
                      <div className="student-severity-group">
                        {INCIDENT_SEVERITIES.map((sev) => (
                          <label
                            key={sev}
                            className={`student-severity-option ${
                              incidentSeverity === sev ? 'is-active' : ''
                            }`}
                          >
                            <input
                              type="radio"
                              name="incidentSeverity"
                              checked={incidentSeverity === sev}
                              onChange={() => setIncidentSeverity(sev)}
                            />
                            <span>{sev}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="student-form-field">
                      <label htmlFor="inc-desc">Mô tả chi tiết</label>
                      <textarea
                        id="inc-desc"
                        rows={4}
                        required
                        style={{
                          padding: 12,
                          borderRadius: 9,
                          border: '1px solid #cbd5e1',
                          font: 'inherit',
                        }}
                        placeholder="Ví dụ: Máy chiếu không lên hình, đèn báo nhấp nháy đỏ."
                        value={incidentForm.description}
                        onChange={(e) =>
                          setIncidentForm({
                            ...incidentForm,
                            description: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="student-form-field">
                      <label>Ảnh minh họa (không bắt buộc)</label>
                      <label className="student-dropzone">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            setIncidentForm({
                              ...incidentForm,
                              image: e.target.files?.[0] || null,
                            })
                          }
                        />
                        {incidentForm.image ? (
                          <strong>Đã chọn: {incidentForm.image.name}</strong>
                        ) : (
                          <>
                            <span>
                              Kéo thả ảnh vào đây hoặc <strong>chọn tệp</strong>
                            </span>
                            <small style={{ color: '#94a3b8' }}>
                              JPG, PNG, tối đa 5 MB
                            </small>
                          </>
                        )}
                      </label>
                    </div>

                    <div className="student-form-actions-end">
                      <button
                        type="button"
                        className="student-outline-sm-btn"
                        style={{ height: 38, padding: '0 16px' }}
                        onClick={() =>
                          setIncidentForm((prev) => ({
                            ...prev,
                            title: '',
                            description: '',
                            image: null,
                          }))
                        }
                      >
                        Xóa nội dung
                      </button>
                      <button type="submit" className="student-book-btn">
                        Gửi báo cáo
                      </button>
                    </div>
                  </form>
                </section>

                <section className="student-panel">
                  <h2 className="student-panel-title">Báo cáo của tôi</h2>
                  <div className="student-my-reports-list">
                    {myReportedIncidents.map((rep) => (
                      <div key={rep.id} className="student-report-item">
                        <div className="student-report-top">
                          <span className="student-report-title">
                            {rep.category ? `${rep.category} – ` : ''}
                            {rep.room?.name || rep.title}
                          </span>
                          <span
                            className={`student-recent-pill ${
                              rep.status === 'Đã xử lý' ||
                              rep.status === 'Đã khắc phục' ||
                              rep.status === 'Đã đóng'
                                ? 'is-green'
                                : 'is-amber'
                            }`}
                          >
                            {rep.status === 'Đã xử lý'
                              ? 'Đã khắc phục'
                              : rep.status}
                          </span>
                        </div>
                        <div className="student-report-meta">
                          Gửi{' '}
                          {rep.createdAt
                            ? new Date(rep.createdAt).toLocaleDateString('vi-VN')
                            : rep.date}{' '}
                          • Mức: {rep.severity || 'Nhẹ'} • {rep.description}
                        </div>
                        {rep.adminNote && (
                          <div
                            className="student-report-meta"
                            style={{ color: '#1d4ed8', marginTop: 4 }}
                          >
                            Phản hồi quản trị: {rep.adminNote}
                          </div>
                        )}
                      </div>
                    ))}

                    {myReportedIncidents.length === 0 && (
                      <div className="empty-table-cell">
                        Bạn chưa gửi báo cáo sự cố nào.
                      </div>
                    )}
                  </div>

                  <div className="student-info-callout">
                    Hiện bạn có{' '}
                    {
                      myReportedIncidents.filter(
                        (r) =>
                          r.status !== 'Đã xử lý' &&
                          r.status !== 'Đã khắc phục' &&
                          r.status !== 'Đã đóng',
                      ).length
                    }{' '}
                    sự cố chưa xử lý. Sự cố nghiêm trọng (điện, cháy
                    nổ) hãy gọi ngay bảo vệ: <strong>0256 xxx xxx</strong>.
                  </div>
                </section>
              </div>
            </>
          )}

          {/* TAB: PROFILE */}
          {activeTab === 'profile' && (
            <>
              <div className="student-header-row">
                <div>
                  <h1 className="student-page-title">Hồ sơ sinh viên</h1>
                  <p className="student-page-subtitle">
                    Thông tin cá nhân và cài đặt tài khoản đặt phòng.
                  </p>
                </div>
                <button
                  type="button"
                  className="student-book-btn"
                  onClick={() => setIsEditProfileOpen(true)}
                >
                  Chỉnh sửa hồ sơ
                </button>
              </div>

              <div className="student-profile-grid">
                <div className="student-profile-col">
                  <section className="student-panel">
                    <div className="student-profile-hero">
                      <div className="student-profile-avatar-lg">
                        {getUserInitials(user?.fullName)}
                      </div>
                      <div>
                        <h2 className="student-profile-name">
                          {user?.fullName || 'Sinh viên'}
                        </h2>
                        <span className="student-profile-badge">
                          {user?.role === 'LECTURER'
                            ? 'Giảng viên'
                            : 'Sinh viên đang học'}
                        </span>
                        <div className="student-profile-email">
                          {user?.email || '—'}
                        </div>
                      </div>
                    </div>

                    <div className="student-profile-meta-grid">
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">
                          Mã số sinh viên
                        </span>
                        <span className="student-profile-meta-val">
                          {user?.userCode || '—'}
                        </span>
                      </div>
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">Lớp</span>
                        <span className="student-profile-meta-val">
                          {profileExtra.className}
                        </span>
                      </div>
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">Khoa</span>
                        <span className="student-profile-meta-val">
                          {profileExtra.faculty}
                        </span>
                      </div>
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">
                          Ngành
                        </span>
                        <span className="student-profile-meta-val">
                          {profileExtra.major}
                        </span>
                      </div>
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">
                          Số điện thoại
                        </span>
                        <span className="student-profile-meta-val">
                          {profileExtra.phone || user?.phone || 'Chưa cập nhật'}
                        </span>
                      </div>
                      <div className="student-profile-meta-item">
                        <span className="student-profile-meta-label">
                          Ngày sinh
                        </span>
                        <span className="student-profile-meta-val">
                          {profileExtra.birthDate}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="student-panel">
                    <h2 className="student-panel-title">
                      Mức sử dụng học kỳ này
                    </h2>
                    <div className="student-usage-list">
                      <div className="student-usage-item">
                        <div>
                          Lượt đã mượn:{' '}
                          <strong>{historyStats.total} / 20</strong>
                        </div>
                        <div className="student-building-track">
                          <div
                            className="student-building-fill"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((historyStats.total / 20) * 100),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="student-usage-item">
                        <div>
                          Đặt đúng giờ, nhận phòng:{' '}
                          <strong>
                            {historyStats.onTime} / {historyStats.total || 0}
                          </strong>
                        </div>
                        <div className="student-building-track">
                          <div
                            className="student-building-fill"
                            style={{
                              width: `${
                                historyStats.total > 0
                                  ? Math.round(
                                      (historyStats.onTime /
                                        historyStats.total) *
                                        100,
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="student-notice-banner">
                      <span>
                        Bạn có {historyStats.noShow} lượt tự hủy do không nhận
                        phòng. Từ 3 lượt, tài khoản sẽ bị hạn chế đặt phòng 7
                        ngày.
                      </span>
                    </div>
                  </section>
                </div>

                <div className="student-profile-col">
                  <section className="student-panel">
                    <h2 className="student-panel-title">Thông báo</h2>
                    <div className="student-notify-list">
                      <label className="student-notify-row">
                        <span>Nhắc trước giờ nhận phòng 15 phút</span>
                        <input
                          type="checkbox"
                          checked={profileExtra.notifyBefore15}
                          onChange={(e) =>
                            updateProfileField(
                              'notifyBefore15',
                              e.target.checked,
                            )
                          }
                        />
                      </label>
                      <label className="student-notify-row">
                        <span>Kết quả duyệt yêu cầu qua email</span>
                        <input
                          type="checkbox"
                          checked={profileExtra.notifyEmailResult}
                          onChange={(e) =>
                            updateProfileField(
                              'notifyEmailResult',
                              e.target.checked,
                            )
                          }
                        />
                      </label>
                      <label className="student-notify-row">
                        <span>Cập nhật xử lý sự cố</span>
                        <input
                          type="checkbox"
                          checked={profileExtra.notifyIncidentUpdate}
                          onChange={(e) =>
                            updateProfileField(
                              'notifyIncidentUpdate',
                              e.target.checked,
                            )
                          }
                        />
                      </label>
                    </div>
                  </section>

                  <section className="student-panel">
                    <h2 className="student-panel-title">Bảo mật</h2>
                    <form
                      onSubmit={handleChangePassword}
                      className="student-search-form"
                    >
                      <div className="student-form-field">
                        <label htmlFor="old-pass">Mật khẩu hiện tại</label>
                        <input
                          id="old-pass"
                          type="password"
                          className="student-form-input"
                          required
                          value={passwordForm.oldPassword}
                          onChange={(e) =>
                            setPasswordForm({
                              ...passwordForm,
                              oldPassword: e.target.value,
                            })
                          }
                        />
                      </div>

                      <div className="student-form-row-2">
                        <div className="student-form-field">
                          <label htmlFor="new-pass">Mật khẩu mới</label>
                          <input
                            id="new-pass"
                            type="password"
                            minLength={6}
                            className="student-form-input"
                            required
                            value={passwordForm.newPassword}
                            onChange={(e) =>
                              setPasswordForm({
                                ...passwordForm,
                                newPassword: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="student-form-field">
                          <label htmlFor="confirm-pass">Nhập lại</label>
                          <input
                            id="confirm-pass"
                            type="password"
                            minLength={6}
                            className="student-form-input"
                            required
                            value={passwordForm.confirmPassword}
                            onChange={(e) =>
                              setPasswordForm({
                                ...passwordForm,
                                confirmPassword: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="student-form-actions-end">
                        <button type="submit" className="student-book-btn">
                          Đổi mật khẩu
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Personalized Room Recommendation Popup */}
      {showRecommendation && recommendation && (
        <RoomRecommendationPopup
          recommendation={recommendation}
          onBookNow={handleBookRecommendedRoom}
          onDismiss={handleDismissRecommendation}
        />
      )}

      {/* Step 3: Confirm Booking Modal */}
      {confirmRoom && (
        <div className="modal-overlay" onClick={() => setConfirmRoom(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Xác nhận đăng ký phòng {confirmRoom.name}</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setConfirmRoom(null)}
              >
                &times;
              </button>
            </div>
            <div style={{ display: 'grid', gap: 10, fontSize: 14, marginBottom: 18 }}>
              <div>
                <strong>Phòng học:</strong> {confirmRoom.name} (
                {getRoomSubtitle(confirmRoom)})
              </div>
              <div>
                <strong>Ngày sử dụng:</strong> {date}
              </div>
              <div>
                <strong>Ca học:</strong> {activeSlot.label}
              </div>
              <div className="student-form-field">
                <label htmlFor="confirm-purpose">
                  <strong>Mục đích sử dụng:</strong>
                </label>
                <select
                  id="confirm-purpose"
                  className="student-form-select"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                >
                  {PURPOSE_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ color: '#92400e', fontSize: 13 }}>
                ⚠️ Lưu ý: Vui lòng nhận phòng trước 5 phút so với giờ bắt đầu
                ca học.
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmRoom(null)}
              >
                Quay lại
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={confirming}
                onClick={handleConfirmBooking}
              >
                {confirming ? 'Đang gửi...' : 'Xác nhận gửi yêu cầu'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {isRulesOpen && (
        <div className="modal-overlay" onClick={() => setIsRulesOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Quy định mượn phòng học trống</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsRulesOpen(false)}
              >
                &times;
              </button>
            </div>
            <ul style={{ paddingLeft: 20, display: 'grid', gap: 8, fontSize: 13.5, lineHeight: 1.55 }}>
              <li>Sinh viên được đăng ký mượn phòng trước tối đa 7 ngày.</li>
              <li>
                Hệ thống tự động hủy lượt đặt nếu sinh viên không xác nhận nhận
                phòng trước 5 phút so với giờ bắt đầu ca học.
              </li>
              <li>
                <strong>Khóa quyền đặt phòng 1 tháng:</strong> Nếu lượt đặt đã
                được duyệt nhưng không nhận phòng (No-show) <strong>quá 3 lần trong 1 tháng</strong>,
                tài khoản sẽ bị tạm khóa quyền đặt phòng trong vòng 1 tháng và tự
                động mở lại vào tháng sau (vẫn đăng nhập xem lịch được nhưng không
                thể đăng ký phòng mới).
              </li>
              <li>Giữ gìn vệ sinh, tắt điện, điều hòa và thiết bị sau khi sử dụng.</li>
              <li>Báo cáo ngay khi phát hiện hư hỏng thiết bị trong phòng.</li>
            </ul>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setIsRulesOpen(false)}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extend Modal */}
      {isExtendModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Gia hạn thời gian sử dụng</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsExtendModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleExtend} className="edit-form">
              <label>
                Chọn giờ kết thúc mới
                <input
                  type="time"
                  required
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsExtendModalOpen(false)}
                >
                  Hủy
                </button>
                <button type="submit" className="btn-primary">
                  Xác nhận gia hạn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Booking Detail Modal */}
      {detailBooking && (
        <div
          className="modal-overlay"
          onClick={() => setDetailBooking(null)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                Chi tiết lượt đặt phòng{' '}
                {detailBooking.room?.name || detailBooking.roomId}
              </h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setDetailBooking(null)}
              >
                &times;
              </button>
            </div>
            <div style={{ display: 'grid', gap: 10, fontSize: 14, marginBottom: 18 }}>
              <div>
                <strong>Phòng:</strong>{' '}
                {detailBooking.room?.name || detailBooking.roomId} (
                {getRoomSubtitle(detailBooking.room)})
              </div>
              <div>
                <strong>Ngày sử dụng:</strong> {detailBooking.date}
              </div>
              <div>
                <strong>Khung giờ:</strong>{' '}
                {detailBooking.startTime?.slice(0, 5)} -{' '}
                {detailBooking.endTime?.slice(0, 5)}
              </div>
              <div>
                <strong>Mục đích:</strong>{' '}
                {detailBooking.purpose || 'Học nhóm / Tự học'}
              </div>
              <div>
                <strong>Trạng thái:</strong> {detailBooking.status}
              </div>
              {detailBooking.status === 'Không được duyệt' && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                  }}
                >
                  <strong>Lý do không được duyệt:</strong>{' '}
                  {detailBooking.rejectionReason || 'Không có lý do cụ thể'}
                </div>
              )}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setDetailBooking(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {isEditProfileOpen && (
        <div
          className="modal-overlay"
          onClick={() => setIsEditProfileOpen(false)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Chỉnh sửa hồ sơ sinh viên</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsEditProfileOpen(false)}
              >
                &times;
              </button>
            </div>
            <div className="edit-form">
              <label>
                Lớp
                <input
                  type="text"
                  value={profileExtra.className}
                  onChange={(e) =>
                    updateProfileField('className', e.target.value)
                  }
                />
              </label>
              <label>
                Khoa
                <input
                  type="text"
                  value={profileExtra.faculty}
                  onChange={(e) =>
                    updateProfileField('faculty', e.target.value)
                  }
                />
              </label>
              <label>
                Ngành
                <input
                  type="text"
                  value={profileExtra.major}
                  onChange={(e) => updateProfileField('major', e.target.value)}
                />
              </label>
              <label>
                Số điện thoại
                <input
                  type="text"
                  value={profileExtra.phone}
                  onChange={(e) => updateProfileField('phone', e.target.value)}
                />
              </label>
              <label>
                Ngày sinh
                <input
                  type="text"
                  value={profileExtra.birthDate}
                  onChange={(e) =>
                    updateProfileField('birthDate', e.target.value)
                  }
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleSaveProfile}
                >
                  Lưu thông tin
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Incident Modal from History */}
      {isIncidentModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Báo cáo sự cố phòng học</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsIncidentModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSendIncident} className="edit-form">
              <label>
                Tiêu đề sự cố
                <input
                  type="text"
                  required
                  value={incidentForm.title}
                  onChange={(e) =>
                    setIncidentForm({ ...incidentForm, title: e.target.value })
                  }
                />
              </label>
              <label>
                Mô tả chi tiết
                <textarea
                  required
                  rows="4"
                  value={incidentForm.description}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      description: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Đính kèm ảnh (tùy chọn)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      image: e.target.files?.[0] || null,
                    })
                  }
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsIncidentModalOpen(false)}
                >
                  Hủy
                </button>
                <button type="submit" className="btn-primary">
                  Gửi báo cáo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
