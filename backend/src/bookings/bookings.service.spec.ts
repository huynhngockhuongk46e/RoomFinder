import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Room, RoomStatus, RoomType } from '../rooms/entities/room.entity.js';
import { BookingsService } from './bookings.service.js';
import { BookingStatus } from './entities/booking.entity.js';

describe('BookingsService capacity preference', () => {
  let service: BookingsService;
  let availableRooms: Room[];
  let selectedRoom: Room;
  let savedBooking: unknown;

  const tomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  };

  beforeEach(() => {
    availableRooms = [];
    selectedRoom = {
      id: 'room-20',
      name: 'A101',
      capacity: 20,
      type: RoomType.THEORY,
      status: RoomStatus.ACTIVE,
    } as Room;
    savedBooking = undefined;

    const roomQueryBuilder = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn(async () => availableRooms),
    };
    const conflictQueryBuilder = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
      getMany: vi.fn().mockResolvedValue([]),
    };
    const roomRepo = {
      createQueryBuilder: vi.fn(() => roomQueryBuilder),
      findOne: vi.fn(async () => selectedRoom),
    };
    const bookingRepo = {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((booking) => booking),
      save: vi.fn(async (booking) => {
        savedBooking = booking;
        return booking;
      }),
      createQueryBuilder: vi.fn(() => conflictQueryBuilder),
    };
    const scheduleRepo = {
      createQueryBuilder: vi.fn(() => conflictQueryBuilder),
    };

    service = new BookingsService(
      bookingRepo as never,
      roomRepo as never,
      scheduleRepo as never,
    );
  });

  describe('BookingsService approval', () => {
    it('requires admin approval before check-in and confirms approved bookings', async () => {
      const booking = {
        id: 'booking-1',
        status: BookingStatus.PENDING_APPROVAL,
      };
      const bookingRepo = {
        findOne: vi.fn().mockResolvedValue(booking),
        save: vi.fn(async (value) => value),
      };
      const service = new BookingsService(
        bookingRepo as never,
        {} as never,
        {} as never,
      );

      await expect(service.checkIn('user-1', 'booking-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(bookingRepo.save).not.toHaveBeenCalled();

      const approvedBooking = await service.approveBooking('booking-1');

      expect(approvedBooking.status).toBe(BookingStatus.CONFIRMED);
      expect(bookingRepo.save).toHaveBeenCalledWith(approvedBooking);
    });

    it('lets an admin cancel a pending booking without matching its owner', async () => {
      const booking = {
        id: 'booking-1',
        userId: 'student-1',
        status: BookingStatus.PENDING_APPROVAL,
      };
      const bookingRepo = {
        findOne: vi.fn().mockResolvedValue(booking),
        save: vi.fn(async (value) => value),
      };
      const service = new BookingsService(
        bookingRepo as never,
        {} as never,
        {} as never,
      );

      const cancelledBooking = await service.adminCancelBooking('booking-1');

      expect(bookingRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'booking-1' },
      });
      expect(cancelledBooking.status).toBe(BookingStatus.REJECTED);
    });

    it('lets an admin cancel an already approved booking', async () => {
      const booking = {
        id: 'booking-2',
        userId: 'student-1',
        status: BookingStatus.CONFIRMED,
      };
      const bookingRepo = {
        findOne: vi.fn().mockResolvedValue(booking),
        save: vi.fn(async (value) => value),
      };
      const service = new BookingsService(
        bookingRepo as never,
        {} as never,
        {} as never,
      );

      const cancelledBooking = await service.adminCancelBooking('booking-2');

      expect(cancelledBooking.status).toBe(BookingStatus.REJECTED);
      expect(bookingRepo.save).toHaveBeenCalledWith(cancelledBooking);
    });
  });

  const createRequest = () => ({
    roomId: selectedRoom.id,
    date: tomorrow(),
    startTime: '09:00',
    endTime: '10:00',
    capacity: 15,
    roomType: RoomType.THEORY,
  });

  it('rejects a larger room while a smaller suitable room is available', async () => {
    availableRooms = [
      ({
        id: 'room-15',
        name: 'A100',
        building: 'A',
        capacity: 15,
        type: RoomType.THEORY,
        status: RoomStatus.ACTIVE,
      } as Room),
      selectedRoom,
    ];

    await expect(
      service.createBooking('user-1', createRequest()),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(savedBooking).toBeUndefined();
  });

  it('allows the next available capacity when smaller rooms are unavailable', async () => {
    availableRooms = [selectedRoom];

    const booking = await service.createBooking('user-1', createRequest());

    expect(booking).toMatchObject({
      roomId: selectedRoom.id,
      status: BookingStatus.PENDING_APPROVAL,
    });
    expect(savedBooking).toBe(booking);
  });
});

describe('BookingsService frequency-based room recommendations', () => {
  const tomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  };

  const makeRoom = (
    id: string,
    name: string,
    status: RoomStatus = RoomStatus.ACTIVE,
  ): Room =>
    ({
      id,
      name,
      building: 'Tòa A',
      capacity: 40,
      type: RoomType.THEORY,
      status,
      description: 'Máy chiếu, Điều hòa, Wifi',
    }) as Room;

  const makeBookings = (
    room: Room,
    count: number,
    status: BookingStatus = BookingStatus.COMPLETED,
    startTime = '07:00:00',
    endTime = '08:45:00',
  ) =>
    Array.from({ length: count }, (_, idx) => ({
      id: `${room.id}-${status}-${idx}`,
      roomId: room.id,
      room,
      date: '2026-12-10',
      startTime,
      endTime,
      status,
      userId: 'user-a',
    }));

  const createRecommendationService = ({
    historyBookings = [],
    busyBookingRoomIds = new Set<string>(),
    busyScheduleRoomIds = new Set<string>(),
  }: {
    historyBookings?: Array<Record<string, unknown>>;
    busyBookingRoomIds?: Set<string>;
    busyScheduleRoomIds?: Set<string>;
  }) => {
    const makeConflictQb = (busySet: Set<string>) => {
      let currentRoomId = '';
      let currentRoomIds: string[] = [];
      const qb = {
        where: vi.fn(
          (_sql: string, params?: { roomId?: string; roomIds?: string[] }) => {
            if (params?.roomId) currentRoomId = params.roomId;
            if (params?.roomIds) currentRoomIds = params.roomIds;
            return qb;
          },
        ),
        andWhere: vi.fn(() => qb),
        getOne: vi.fn(async () =>
          busySet.has(currentRoomId) ? { id: `conflict-${currentRoomId}` } : null,
        ),
        getMany: vi.fn(async () =>
          currentRoomIds
            .filter((id) => busySet.has(id))
            .map((roomId) => ({
              id: `conflict-${roomId}`,
              roomId,
              startTime: '00:00',
              endTime: '23:59',
            })),
        ),
      };
      return qb;
    };

    const bookingRepo = {
      find: vi.fn(async (options?: { where?: { status?: { _value?: BookingStatus[] } } }) => {
        const allowed = options?.where?.status?._value;
        if (!allowed) return historyBookings;
        return historyBookings.filter((b) =>
          allowed.includes(b.status as BookingStatus),
        );
      }),
      count: vi.fn().mockResolvedValue(0),
      createQueryBuilder: vi.fn(() => makeConflictQb(busyBookingRoomIds)),
    };

    const scheduleRepo = {
      createQueryBuilder: vi.fn(() => makeConflictQb(busyScheduleRoomIds)),
    };

    return new BookingsService(
      bookingRepo as never,
      {} as never,
      scheduleRepo as never,
    );
  };

  it('recommends the most frequently booked room when available (A2: 15, B1: 3, C1: 2)', async () => {
    const roomA2 = makeRoom('room-a2', 'A2');
    const roomB1 = makeRoom('room-b1', 'B1');
    const roomC1 = makeRoom('room-c1', 'C1');

    const service = createRecommendationService({
      historyBookings: [
        ...makeBookings(roomA2, 15, BookingStatus.COMPLETED),
        ...makeBookings(roomB1, 3, BookingStatus.CONFIRMED),
        ...makeBookings(roomC1, 2, BookingStatus.EARLY_END),
      ],
    });

    const result = await service.getRoomRecommendations('user-a', {
      date: tomorrow(),
      startTime: '07:00',
      endTime: '08:45',
    });

    expect(result.recommendation).not.toBeNull();
    expect(result.recommendation?.room.name).toBe('A2');
    expect(result.recommendation?.usageCount).toBe(15);
    expect(result.recommendation?.startTime).toBe('07:00');
    expect(result.recommendation?.endTime).toBe('08:45');
    expect(result.recommendations.map((r) => r.room.name)).toEqual([
      'A2',
      'B1',
      'C1',
    ]);
  });

  it('falls back to the second most used room when the top room is already booked', async () => {
    const roomA2 = makeRoom('room-a2', 'A2');
    const roomB1 = makeRoom('room-b1', 'B1');

    const service = createRecommendationService({
      historyBookings: [
        ...makeBookings(roomA2, 15, BookingStatus.COMPLETED),
        ...makeBookings(roomB1, 3, BookingStatus.COMPLETED),
      ],
      busyBookingRoomIds: new Set(['room-a2']),
    });

    const result = await service.getRoomRecommendations('user-a', {
      date: tomorrow(),
      startTime: '07:00',
      endTime: '08:45',
    });

    expect(result.recommendation?.room.name).toBe('B1');
    expect(result.recommendation?.usageCount).toBe(3);
    expect(result.recommendations.map((r) => r.room.name)).toEqual(['B1']);
  });

  it('falls back when the top room has a lecturer teaching schedule conflict', async () => {
    const roomA2 = makeRoom('room-a2', 'A2');
    const roomB1 = makeRoom('room-b1', 'B1');

    const service = createRecommendationService({
      historyBookings: [
        ...makeBookings(roomA2, 10, BookingStatus.COMPLETED),
        ...makeBookings(roomB1, 4, BookingStatus.COMPLETED),
      ],
      busyScheduleRoomIds: new Set(['room-a2']),
    });

    const result = await service.getRoomRecommendations('user-a', {
      date: tomorrow(),
      startTime: '09:00',
      endTime: '10:45',
    });

    expect(result.recommendation?.room.name).toBe('B1');
    expect(result.recommendation?.usageCount).toBe(4);
  });

  it('excludes cancelled, rejected, and no-show bookings from frequency history', async () => {
    const roomA2 = makeRoom('room-a2', 'A2');
    const roomB1 = makeRoom('room-b1', 'B1');

    const service = createRecommendationService({
      historyBookings: [
        ...makeBookings(roomA2, 8, BookingStatus.CANCELLED),
        ...makeBookings(roomA2, 5, BookingStatus.REJECTED),
        ...makeBookings(roomA2, 4, BookingStatus.NO_SHOW),
        ...makeBookings(roomA2, 3, BookingStatus.PENDING_APPROVAL),
        ...makeBookings(roomB1, 2, BookingStatus.COMPLETED),
      ],
    });

    const result = await service.getRoomRecommendations('user-a', {
      date: tomorrow(),
      startTime: '07:00',
      endTime: '08:45',
    });

    expect(result.recommendation?.room.name).toBe('B1');
    expect(result.recommendation?.usageCount).toBe(2);
    expect(result.recommendations).toHaveLength(1);
  });

  it('returns null recommendation for a new user with no booking history', async () => {
    const service = createRecommendationService({
      historyBookings: [],
    });

    const result = await service.getRoomRecommendations('new-user');

    expect(result).toEqual({ recommendation: null, recommendations: [] });
  });

  it('returns null when all frequently used rooms are unavailable or under maintenance', async () => {
    const roomA2 = makeRoom('room-a2', 'A2', RoomStatus.MAINTENANCE);
    const roomB1 = makeRoom('room-b1', 'B1', RoomStatus.ACTIVE);

    const service = createRecommendationService({
      historyBookings: [
        ...makeBookings(roomA2, 12, BookingStatus.COMPLETED),
        ...makeBookings(roomB1, 3, BookingStatus.COMPLETED),
      ],
      busyBookingRoomIds: new Set(['room-b1']),
    });

    const result = await service.getRoomRecommendations('user-a', {
      date: tomorrow(),
      startTime: '07:00',
      endTime: '08:45',
    });

    expect(result).toEqual({ recommendation: null, recommendations: [] });
  });
});

describe('BookingsService check-in window and pre-start no-show auto-cancel', () => {
  const formatDate = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');

  const formatHm = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  it('allows check-in between 15 and 5 minutes before startTime', async () => {
    const start = new Date(Date.now() + 10 * 60 * 1000);
    const booking = {
      id: 'booking-window-ok',
      userId: 'student-1',
      date: formatDate(start),
      startTime: formatHm(start),
      status: BookingStatus.CONFIRMED,
    };
    const bookingRepo = {
      findOne: vi.fn().mockResolvedValue(booking),
      save: vi.fn(async (val) => val),
    };
    const service = new BookingsService(bookingRepo as never, {} as never, {} as never);

    const updated = await service.checkIn('student-1', 'booking-window-ok');
    expect(updated.status).toBe(BookingStatus.ACTIVE);
    expect(bookingRepo.save).toHaveBeenCalledWith(booking);
  });

  it('rejects check-in more than 15 minutes before startTime', async () => {
    const start = new Date(Date.now() + 30 * 60 * 1000);
    const booking = {
      id: 'booking-too-early',
      userId: 'student-1',
      date: formatDate(start),
      startTime: formatHm(start),
      status: BookingStatus.CONFIRMED,
    };
    const bookingRepo = {
      findOne: vi.fn().mockResolvedValue(booking),
      save: vi.fn(),
    };
    const service = new BookingsService(bookingRepo as never, {} as never, {} as never);

    await expect(service.checkIn('student-1', 'booking-too-early')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(bookingRepo.save).not.toHaveBeenCalled();
  });

  it('rejects check-in less than 5 minutes before startTime', async () => {
    const start = new Date(Date.now() + 3 * 60 * 1000);
    const booking = {
      id: 'booking-too-late',
      userId: 'student-1',
      date: formatDate(start),
      startTime: formatHm(start),
      status: BookingStatus.CONFIRMED,
    };
    const bookingRepo = {
      findOne: vi.fn().mockResolvedValue(booking),
      save: vi.fn(),
    };
    const service = new BookingsService(bookingRepo as never, {} as never, {} as never);

    await expect(service.checkIn('student-1', 'booking-too-late')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(bookingRepo.save).not.toHaveBeenCalled();
  });

  it('auto-cancels unconfirmed check-in at <= 5 minutes before startTime and keeps >= 10 minutes untouched', async () => {
    const atFourMin = new Date(Date.now() + 4 * 60 * 1000);
    const atTenMin = new Date(Date.now() + 10 * 60 * 1000);

    const overdueBooking = {
      id: 'booking-noshow',
      date: formatDate(atFourMin),
      startTime: formatHm(atFourMin),
      status: BookingStatus.CONFIRMED,
    };
    const activeWindowBooking = {
      id: 'booking-still-open',
      date: formatDate(atTenMin),
      startTime: formatHm(atTenMin),
      status: BookingStatus.CONFIRMED,
    };

    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([overdueBooking, activeWindowBooking]),
    };
    const bookingRepo = {
      createQueryBuilder: vi.fn(() => qb),
      save: vi.fn(async (val) => val),
    };
    const service = new BookingsService(bookingRepo as never, {} as never, {} as never);

    await service.handleNoShowBookings();

    expect(overdueBooking.status).toBe(BookingStatus.NO_SHOW);
    expect(activeWindowBooking.status).toBe(BookingStatus.CONFIRMED);
    expect(bookingRepo.save).toHaveBeenCalledTimes(1);
    expect(bookingRepo.save).toHaveBeenCalledWith(overdueBooking);
  });

  it('locks booking permission for 1 month (keeping login active) when monthly no-shows exceed 3, blocks createBooking, and auto-unlocks after 1 month', async () => {
    const atFourMin = new Date(Date.now() + 4 * 60 * 1000);
    const overdueBooking = {
      id: 'booking-noshow-4th',
      userId: 'student-repeat',
      date: formatDate(atFourMin),
      startTime: formatHm(atFourMin),
      status: BookingStatus.CONFIRMED,
    };

    const userRecord: {
      id: string;
      email: string;
      isActive: boolean;
      bookingLockedUntil: Date | null;
    } = {
      id: 'student-repeat',
      email: 'sv02@st.qnu.edu.vn',
      isActive: true,
      bookingLockedUntil: null,
    };

    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([overdueBooking]),
    };
    const bookingRepo = {
      createQueryBuilder: vi.fn(() => qb),
      save: vi.fn(async (val) => val),
      count: vi.fn().mockResolvedValue(4),
    };
    const userRepo = {
      findOne: vi.fn(async () => userRecord),
      find: vi.fn().mockResolvedValue([]),
      save: vi.fn(async (u) => u),
    };

    const service = new BookingsService(
      bookingRepo as never,
      {} as never,
      {} as never,
      undefined,
      userRepo as never,
    );

    await service.handleNoShowBookings();

    expect(overdueBooking.status).toBe(BookingStatus.NO_SHOW);
    expect(userRecord.isActive).toBe(true);
    expect(userRecord.bookingLockedUntil).toBeInstanceOf(Date);
    expect(userRecord.bookingLockedUntil!.getTime()).toBeGreaterThan(
      Date.now() + 25 * 24 * 60 * 60 * 1000,
    );

    // Blocked from creating new booking while locked
    await expect(
      service.createBooking('student-repeat', {
        roomId: 'room-1',
        date: formatDate(new Date(Date.now() + 86400000)),
        startTime: '07:00',
        endTime: '08:45',
        capacity: 20,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Auto-unlocks when 1 month has passed
    const afterOneMonth = new Date(
      userRecord.bookingLockedUntil!.getTime() + 60 * 1000,
    );
    bookingRepo.count.mockResolvedValue(0);
    const unlockedStatus = await service.getBookingRestrictionStatus(
      'student-repeat',
      afterOneMonth,
    );
    expect(unlockedStatus.isBookingLocked).toBe(false);
    expect(userRecord.bookingLockedUntil).toBeNull();
  });
});
