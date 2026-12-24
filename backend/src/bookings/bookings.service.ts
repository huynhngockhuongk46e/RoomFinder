import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, Like, Repository } from 'typeorm';
import { Room, RoomStatus, RoomType } from '../rooms/entities/room.entity.js';
import { Schedule } from '../schedules/entities/schedule.entity.js';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SettingsService,
} from '../settings/settings.service.js';
import { User } from '../users/entities/user.entity.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { GetRecommendationsDto } from './dto/get-recommendations.dto.js';
import { SearchRoomsDto } from './dto/search-rooms.dto.js';
import { Booking, BookingStatus } from './entities/booking.entity.js';

export const MAX_MONTHLY_NO_SHOWS = 3;

export interface BookingRestrictionStatus {
  isBookingLocked: boolean;
  bookingLockedUntil: string | null;
  monthlyNoShowCount: number;
  maxMonthlyNoShows: number;
  message: string | null;
}

export interface RecommendationSlot {
  id: string | null;
  name: string | null;
  startTime: string;
  endTime: string;
}

export interface RoomRecommendationItem {
  room: {
    id: string;
    name: string;
    building: string | null;
    capacity: number;
    type: RoomType;
    status: RoomStatus;
    description: string | null;
  };
  usageCount: number;
  date: string;
  slotId: string | null;
  slotName: string | null;
  startTime: string;
  endTime: string;
  reason: string;
  message: string;
}

export interface RoomRecommendationsResponse {
  recommendation: RoomRecommendationItem | null;
  recommendations: RoomRecommendationItem[];
}

const SUCCESSFUL_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.ACTIVE,
  BookingStatus.COMPLETED,
  BookingStatus.EARLY_END,
];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
    @InjectRepository(Schedule)
    private readonly scheduleRepo: Repository<Schedule>,
    @Optional()
    private readonly settingsService?: SettingsService,
    @Optional()
    @InjectRepository(User)
    private readonly userRepo?: Repository<User>,
  ) {}

  async getBookingRestrictionStatus(
    userId: string,
    now: Date = new Date(),
  ): Promise<BookingRestrictionStatus> {
    const monthPrefix = `${now.getFullYear()}-${String(
      now.getMonth() + 1,
    ).padStart(2, '0')}`;

    const monthlyNoShowCount = await this.bookingRepo.count({
      where: {
        userId,
        status: BookingStatus.NO_SHOW,
        date: Like(`${monthPrefix}-%`),
      },
    });

    if (!this.userRepo) {
      return {
        isBookingLocked: false,
        bookingLockedUntil: null,
        monthlyNoShowCount,
        maxMonthlyNoShows: MAX_MONTHLY_NO_SHOWS,
        message: null,
      };
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      return {
        isBookingLocked: false,
        bookingLockedUntil: null,
        monthlyNoShowCount,
        maxMonthlyNoShows: MAX_MONTHLY_NO_SHOWS,
        message: null,
      };
    }

    let lockedUntil = user.bookingLockedUntil
      ? new Date(user.bookingLockedUntil)
      : null;

    if (lockedUntil && lockedUntil <= now) {
      user.bookingLockedUntil = null;
      await this.userRepo.save(user);
      lockedUntil = null;
    }

    if (!lockedUntil && monthlyNoShowCount > MAX_MONTHLY_NO_SHOWS) {
      const unlockAt = this.addOneMonth(now);
      user.bookingLockedUntil = unlockAt;
      await this.userRepo.save(user);
      lockedUntil = unlockAt;
    }

    if (lockedUntil && lockedUntil > now) {
      const unlockText = this.formatDateVi(lockedUntil);
      return {
        isBookingLocked: true,
        bookingLockedUntil: lockedUntil.toISOString(),
        monthlyNoShowCount,
        maxMonthlyNoShows: MAX_MONTHLY_NO_SHOWS,
        message: `Tài khoản của bạn đang bị tạm khóa quyền đặt phòng đến ngày ${unlockText} (trong vòng 1 tháng) do không nhận phòng (No-show) quá ${MAX_MONTHLY_NO_SHOWS} lần trong 1 tháng. Bạn vẫn có thể đăng nhập xem lịch nhưng không thể đăng ký phòng mới cho đến tháng sau khi hệ thống tự động mở lại.`,
      };
    }

    return {
      isBookingLocked: false,
      bookingLockedUntil: null,
      monthlyNoShowCount,
      maxMonthlyNoShows: MAX_MONTHLY_NO_SHOWS,
      message: null,
    };
  }

  async searchEmptyRooms(dto: SearchRoomsDto) {
    this.validateTimeRange(dto.startTime, dto.endTime);
    const dayOfWeek = this.getDayOfWeek(dto.date);
    const rooms = await this.roomRepo
      .createQueryBuilder('room')
      .where('room.status = :status', { status: RoomStatus.ACTIVE })
      .andWhere('room.type = :type', { type: dto.type })
      .andWhere('room.capacity >= :capacity', { capacity: dto.capacity })
      .orderBy('room.capacity', 'ASC')
      .addOrderBy('room.name', 'ASC')
      .getMany();

    if (rooms.length === 0) {
      return [];
    }

    const roomIds = rooms.map((room) => room.id);
    const [scheduleConflicts, bookingConflicts] = await Promise.all([
      this.scheduleRepo
        .createQueryBuilder('schedule')
        .where('schedule.room_id IN (:...roomIds)', { roomIds })
        .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
        .andWhere('schedule.start_time < :endTime', { endTime: dto.endTime })
        .andWhere('schedule.end_time > :startTime', {
          startTime: dto.startTime,
        })
        .andWhere(
          '(schedule.start_date IS NULL OR schedule.start_date <= :targetDate)',
          { targetDate: dto.date },
        )
        .andWhere(
          '(schedule.end_date IS NULL OR schedule.end_date >= :targetDate)',
          { targetDate: dto.date },
        )
        .getMany(),
      this.bookingRepo
        .createQueryBuilder('booking')
        .where('booking.room_id IN (:...roomIds)', { roomIds })
        .andWhere('booking.date = :date', { date: dto.date })
        .andWhere('booking.status IN (:...statuses)', {
          statuses: [
            BookingStatus.PENDING_APPROVAL,
            BookingStatus.CONFIRMED,
            BookingStatus.ACTIVE,
          ],
        })
        .andWhere('booking.start_time < :endTime', { endTime: dto.endTime })
        .andWhere('booking.end_time > :startTime', {
          startTime: dto.startTime,
        })
        .getMany(),
    ]);

    const busyRoomIds = new Set<string>([
      ...scheduleConflicts.map((s) => s.roomId),
      ...bookingConflicts.map((b) => b.roomId),
    ]);

    return rooms.filter((room) => !busyRoomIds.has(room.id));
  }

  async createBooking(userId: string, dto: CreateBookingDto) {
    if (this.userRepo) {
      const restriction = await this.getBookingRestrictionStatus(userId);
      if (restriction.isBookingLocked) {
        throw new ForbiddenException(
          restriction.message ||
            'Tài khoản đang bị tạm khóa quyền đặt phòng do không nhận phòng quá 3 lần trong 1 tháng.',
        );
      }
    }

    this.validateTimeRange(dto.startTime, dto.endTime);
    if (dto.startTime >= '22:00' || dto.endTime > '22:00') {
      throw new BadRequestException(
        'Hệ thống chỉ cho phép đăng ký ca học đến 22:00. Sau 22:00 không thể đăng ký ca học.',
      );
    }

    const diffDays = this.getDateDifferenceFromToday(dto.date);
    if (diffDays < 0) {
      throw new BadRequestException('Không thể đặt phòng trong quá khứ');
    }
    if (diffDays === 0 && new Date().getHours() >= 22) {
      throw new BadRequestException(
        'Đã quá 22:00, không thể đăng ký ca học cho hôm nay. Vui lòng chọn ngày khác.',
      );
    }
    if (diffDays > 7) {
      throw new BadRequestException('Chỉ được đặt phòng trước tối đa 7 ngày');
    }

    const durationHours =
      this.getTimeInMinutes(dto.endTime) / 60 -
      this.getTimeInMinutes(dto.startTime) / 60;
    if (durationHours > 4) {
      throw new BadRequestException(
        'Một lượt đặt không được vượt quá 4 tiếng',
      );
    }

    const room = await this.roomRepo.findOne({ where: { id: dto.roomId } });
    if (!room || room.status !== RoomStatus.ACTIVE) {
      throw new BadRequestException('Phòng không tồn tại hoặc không hoạt động');
    }
    if (room.capacity < dto.capacity) {
      throw new BadRequestException(
        'Sức chứa của phòng không đáp ứng yêu cầu',
      );
    }
    if (dto.roomType && room.type !== dto.roomType) {
      throw new BadRequestException('Loại phòng không khớp với tiêu chí tìm kiếm');
    }

    const roomTypes = dto.roomType ? [dto.roomType] : Object.values(RoomType);
    const availableRooms = (
      await Promise.all(
        roomTypes.map((type) =>
          this.searchEmptyRooms({
            date: dto.date,
            startTime: dto.startTime,
            endTime: dto.endTime,
            capacity: dto.capacity,
            type,
          }),
        ),
      )
    ).flat();
    if (availableRooms.some((availableRoom) => availableRoom.capacity < room.capacity)) {
      throw new BadRequestException(
        'Còn phòng có sức chứa nhỏ hơn đang trống. Vui lòng chọn phòng nhỏ hơn.',
      );
    }

    const executeCreate = async (
      roomRepo: Repository<Room>,
      bookingRepo: Repository<Booking>,
      scheduleRepo: Repository<Schedule>,
      lockRoom: boolean,
    ) => {
      if (lockRoom) {
        await roomRepo
          .createQueryBuilder('room')
          .setLock('pessimistic_write')
          .where('room.id = :roomId', { roomId: dto.roomId })
          .getOne();
      }

      const userBookingsToday = await bookingRepo.count({
        where: {
          userId,
          date: dto.date,
          status: In([
            BookingStatus.PENDING_APPROVAL,
            BookingStatus.CONFIRMED,
            BookingStatus.ACTIVE,
          ]),
        },
      });
      if (userBookingsToday >= 3) {
        throw new BadRequestException(
          'Bạn đã đạt giới hạn 3 lượt đặt trong ngày hôm nay',
        );
      }

      const dayOfWeek = this.getDayOfWeek(dto.date);
      const scheduleConflict = await scheduleRepo
        .createQueryBuilder('schedule')
        .where('schedule.room_id = :roomId', { roomId: dto.roomId })
        .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
        .andWhere('schedule.start_time < :endTime', { endTime: dto.endTime })
        .andWhere('schedule.end_time > :startTime', {
          startTime: dto.startTime,
        })
        .andWhere(
          '(schedule.start_date IS NULL OR schedule.start_date <= :targetDate)',
          { targetDate: dto.date },
        )
        .andWhere(
          '(schedule.end_date IS NULL OR schedule.end_date >= :targetDate)',
          { targetDate: dto.date },
        )
        .getOne();
      if (scheduleConflict) {
        throw new BadRequestException(
          'Phòng đã có lịch học trong khoảng thời gian bạn yêu cầu',
        );
      }

      const bookingConflict = await bookingRepo
        .createQueryBuilder('booking')
        .where('booking.room_id = :roomId', { roomId: dto.roomId })
        .andWhere('booking.date = :date', { date: dto.date })
        .andWhere('booking.status IN (:...statuses)', {
          statuses: [
            BookingStatus.PENDING_APPROVAL,
            BookingStatus.CONFIRMED,
            BookingStatus.ACTIVE,
          ],
        })
        .andWhere('booking.start_time < :endTime', { endTime: dto.endTime })
        .andWhere('booking.end_time > :startTime', {
          startTime: dto.startTime,
        })
        .getOne();
      if (bookingConflict) {
        throw new BadRequestException(
          'Phòng đã được đăng ký trong khoảng thời gian bạn yêu cầu',
        );
      }

      const booking = bookingRepo.create({
        roomId: dto.roomId,
        date: dto.date,
        startTime: dto.startTime,
        endTime: dto.endTime,
        purpose: dto.purpose ?? null,
        userId,
        status: BookingStatus.PENDING_APPROVAL,
      });
      return bookingRepo.save(booking);
    };

    if (typeof this.bookingRepo.manager?.transaction === 'function') {
      return this.bookingRepo.manager.transaction((manager) =>
        executeCreate(
          manager.getRepository(Room),
          manager.getRepository(Booking),
          manager.getRepository(Schedule),
          true,
        ),
      );
    }

    return executeCreate(
      this.roomRepo,
      this.bookingRepo,
      this.scheduleRepo,
      false,
    );
  }

  getAllBookings() {
    return this.bookingRepo.find({
      relations: { room: true, user: true },
      order: { date: 'DESC', startTime: 'DESC' },
    });
  }

  getMyBookings(userId: string) {
    return this.bookingRepo.find({
      where: { userId },
      relations: { room: true },
      order: { date: 'DESC', startTime: 'DESC' },
    });
  }

  async getRoomRecommendations(
    userId: string,
    query: GetRecommendationsDto = {},
  ): Promise<RoomRecommendationsResponse> {
    if ((query.startTime && !query.endTime) || (!query.startTime && query.endTime)) {
      throw new BadRequestException(
        'Vui lòng cung cấp đầy đủ cả giờ bắt đầu (startTime) và giờ kết thúc (endTime)',
      );
    }

    if (query.startTime && query.endTime) {
      this.validateTimeRange(query.startTime, query.endTime);
    }

    if (query.date) {
      const diffDays = this.getDateDifferenceFromToday(query.date);
      if (diffDays < 0 || diffDays > 7) {
        throw new BadRequestException(
          'Ngày gợi ý phải trong khoảng từ hôm nay đến tối đa 7 ngày tới',
        );
      }
    }

    const successfulBookings = await this.bookingRepo.find({
      where: {
        userId,
        status: In(SUCCESSFUL_BOOKING_STATUSES),
      },
      relations: { room: true },
      order: { date: 'DESC', startTime: 'DESC' },
    });

    if (!successfulBookings.length) {
      return { recommendation: null, recommendations: [] };
    }

    const roomStatsMap = new Map<
      string,
      {
        room: Room;
        usageCount: number;
        lastUsedKey: string;
        slotCounts: Map<string, number>;
      }
    >();

    for (const booking of successfulBookings) {
      const room = booking.room;
      if (!room || room.status !== RoomStatus.ACTIVE) {
        continue;
      }

      const startHm = String(booking.startTime || '').slice(0, 5);
      const endHm = String(booking.endTime || '').slice(0, 5);
      const slotKey = `${startHm}-${endHm}`;
      const usedKey = `${String(booking.date || '')}T${startHm}`;

      const existing = roomStatsMap.get(room.id);
      if (existing) {
        existing.usageCount += 1;
        if (usedKey > existing.lastUsedKey) {
          existing.lastUsedKey = usedKey;
        }
        existing.slotCounts.set(
          slotKey,
          (existing.slotCounts.get(slotKey) || 0) + 1,
        );
      } else {
        roomStatsMap.set(room.id, {
          room,
          usageCount: 1,
          lastUsedKey: usedKey,
          slotCounts: new Map([[slotKey, 1]]),
        });
      }
    }

    const rankedRooms = Array.from(roomStatsMap.values()).sort((a, b) => {
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      if (b.lastUsedKey !== a.lastUsedKey) {
        return b.lastUsedKey.localeCompare(a.lastUsedKey);
      }
      return a.room.name.localeCompare(b.room.name, 'vi');
    });

    if (!rankedRooms.length) {
      return { recommendation: null, recommendations: [] };
    }

    const configuredSlots = await this.getConfiguredSlots();
    const limit = query.limit ?? 3;
    const now = new Date();
    const todayStr = this.toLocalDateString(now);

    const candidateDays: Array<{ date: string; slots: RecommendationSlot[] }> =
      [];

    if (query.startTime && query.endTime) {
      const targetDate = query.date ?? todayStr;
      const matched = configuredSlots.find(
        (slot) =>
          slot.startTime === query.startTime && slot.endTime === query.endTime,
      );
      candidateDays.push({
        date: targetDate,
        slots: [
          {
            id: matched?.id ?? null,
            name: matched?.name ?? null,
            startTime: query.startTime,
            endTime: query.endTime,
          },
        ],
      });
    } else if (query.date) {
      const slotsForDate =
        query.date === todayStr
          ? configuredSlots.filter(
              (slot) => this.toLocalDateTime(todayStr, slot.startTime) > now,
            )
          : configuredSlots;
      if (slotsForDate.length > 0) {
        candidateDays.push({ date: query.date, slots: slotsForDate });
      }
    } else {
      const remainingTodaySlots = configuredSlots.filter(
        (slot) => this.toLocalDateTime(todayStr, slot.startTime) > now,
      );
      if (remainingTodaySlots.length > 0) {
        candidateDays.push({ date: todayStr, slots: remainingTodaySlots });
      }

      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      candidateDays.push({
        date: this.toLocalDateString(tomorrow),
        slots: configuredSlots,
      });
    }

    const recommendations: RoomRecommendationItem[] = [];

    for (const day of candidateDays) {
      if (!query.date && !query.startTime) {
        const userBookingsOnDay = await this.bookingRepo.count({
          where: {
            userId,
            date: day.date,
            status: In([
              BookingStatus.PENDING_APPROVAL,
              BookingStatus.CONFIRMED,
              BookingStatus.ACTIVE,
            ]),
          },
        });
        if (userBookingsOnDay >= 3) {
          continue;
        }
      }

      const rankedRoomIds = rankedRooms.map((item) => item.room.id);
      const dayOfWeek = this.getDayOfWeek(day.date);
      const [daySchedules, dayBookings] = await Promise.all([
        this.scheduleRepo
          .createQueryBuilder('schedule')
          .where('schedule.room_id IN (:...roomIds)', {
            roomIds: rankedRoomIds,
          })
          .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
          .andWhere(
            '(schedule.start_date IS NULL OR schedule.start_date <= :targetDate)',
            { targetDate: day.date },
          )
          .andWhere(
            '(schedule.end_date IS NULL OR schedule.end_date >= :targetDate)',
            { targetDate: day.date },
          )
          .getMany(),
        this.bookingRepo
          .createQueryBuilder('booking')
          .where('booking.room_id IN (:...roomIds)', {
            roomIds: rankedRoomIds,
          })
          .andWhere('booking.date = :date', { date: day.date })
          .andWhere('booking.status IN (:...statuses)', {
            statuses: [
              BookingStatus.PENDING_APPROVAL,
              BookingStatus.CONFIRMED,
              BookingStatus.ACTIVE,
            ],
          })
          .getMany(),
      ]);

      const schedulesByRoom = new Map<string, Schedule[]>();
      for (const s of daySchedules) {
        const list = schedulesByRoom.get(s.roomId) ?? [];
        list.push(s);
        schedulesByRoom.set(s.roomId, list);
      }
      const bookingsByRoom = new Map<string, Booking[]>();
      for (const b of dayBookings) {
        const list = bookingsByRoom.get(b.roomId) ?? [];
        list.push(b);
        bookingsByRoom.set(b.roomId, list);
      }

      for (const candidate of rankedRooms) {
        if (recommendations.length >= limit) break;

        const orderedSlots = [...day.slots].sort((a, b) => {
          const countA =
            candidate.slotCounts.get(`${a.startTime}-${a.endTime}`) || 0;
          const countB =
            candidate.slotCounts.get(`${b.startTime}-${b.endTime}`) || 0;
          if (countB !== countA) return countB - countA;
          return a.startTime.localeCompare(b.startTime);
        });

        const roomSchedules = schedulesByRoom.get(candidate.room.id) ?? [];
        const roomBookings = bookingsByRoom.get(candidate.room.id) ?? [];

        for (const slot of orderedSlots) {
          const hasScheduleConflict = roomSchedules.some(
            (s) =>
              String(s.startTime).slice(0, 5) < slot.endTime &&
              String(s.endTime).slice(0, 5) > slot.startTime,
          );
          if (hasScheduleConflict) continue;

          const hasBookingConflict = roomBookings.some(
            (b) =>
              String(b.startTime).slice(0, 5) < slot.endTime &&
              String(b.endTime).slice(0, 5) > slot.startTime,
          );
          if (hasBookingConflict) continue;

          recommendations.push({
            room: {
              id: candidate.room.id,
              name: candidate.room.name,
              building: candidate.room.building ?? null,
              capacity: candidate.room.capacity,
              type: candidate.room.type,
              status: candidate.room.status,
              description: candidate.room.description ?? null,
            },
            usageCount: candidate.usageCount,
            date: day.date,
            slotId: slot.id,
            slotName: slot.name,
            startTime: slot.startTime,
            endTime: slot.endTime,
            reason: `Bạn thường xuyên sử dụng phòng ${candidate.room.name} (${candidate.usageCount} lần).`,
            message: `Phòng ${candidate.room.name} hiện còn trống vào khung giờ ${slot.startTime} – ${slot.endTime}.`,
          });
          break;
        }
      }

      if (recommendations.length > 0) {
        break;
      }
    }

    return {
      recommendation: recommendations[0] ?? null,
      recommendations,
    };
  }

  private async getConfiguredSlots(): Promise<RecommendationSlot[]> {
    const fallbackSlots: RecommendationSlot[] =
      DEFAULT_SYSTEM_SETTINGS.slots.map((slot) => ({
        id: String(slot.id),
        name: slot.name,
        startTime: slot.start,
        endTime: slot.end,
      }));

    if (!this.settingsService) {
      return fallbackSlots;
    }

    try {
      const settings = await this.settingsService.getSettings();
      const rawSlots = Array.isArray(settings?.slots) ? settings.slots : [];
      const parsed: RecommendationSlot[] = [];
      for (const item of rawSlots) {
        if (
          item &&
          typeof item === 'object' &&
          'start' in item &&
          'end' in item &&
          typeof item.start === 'string' &&
          typeof item.end === 'string' &&
          this.isValidTime(item.start) &&
          this.isValidTime(item.end) &&
          item.start < item.end
        ) {
          parsed.push({
            id: 'id' in item && item.id != null ? String(item.id) : null,
            name:
              'name' in item && typeof item.name === 'string'
                ? item.name
                : null,
            startTime: item.start,
            endTime: item.end,
          });
        }
      }
      return parsed.length > 0 ? parsed : fallbackSlots;
    } catch {
      return fallbackSlots;
    }
  }

  private async isRoomAvailableForSlot(
    roomId: string,
    date: string,
    startTime: string,
    endTime: string,
  ): Promise<boolean> {
    const dayOfWeek = this.getDayOfWeek(date);
    const scheduleConflict = await this.scheduleRepo
      .createQueryBuilder('schedule')
      .where('schedule.room_id = :roomId', { roomId })
      .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
      .andWhere('schedule.start_time < :endTime', { endTime })
      .andWhere('schedule.end_time > :startTime', { startTime })
      .andWhere(
        '(schedule.start_date IS NULL OR schedule.start_date <= :targetDate)',
        { targetDate: date },
      )
      .andWhere(
        '(schedule.end_date IS NULL OR schedule.end_date >= :targetDate)',
        { targetDate: date },
      )
      .getOne();

    if (scheduleConflict) {
      return false;
    }

    const bookingConflict = await this.bookingRepo
      .createQueryBuilder('booking')
      .where('booking.room_id = :roomId', { roomId })
      .andWhere('booking.date = :date', { date })
      .andWhere('booking.status IN (:...statuses)', {
        statuses: [
          BookingStatus.PENDING_APPROVAL,
          BookingStatus.CONFIRMED,
          BookingStatus.ACTIVE,
        ],
      })
      .andWhere('booking.start_time < :endTime', { endTime })
      .andWhere('booking.end_time > :startTime', { startTime })
      .getOne();

    return !bookingConflict;
  }

  async approveBooking(bookingId: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    if (booking.status !== BookingStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Lượt đặt này không còn chờ duyệt');
    }

    booking.status = BookingStatus.CONFIRMED;
    return this.bookingRepo.save(booking);
  }

  async cancelBooking(userId: string, bookingId: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId, userId },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('Lượt đặt này đã bị hủy rồi');
    }

    const startDateTime = this.toLocalDateTime(booking.date, booking.startTime);
    const diffMinutes =
      (startDateTime.getTime() - Date.now()) / (1000 * 60);
    if (diffMinutes < 30) {
      throw new BadRequestException(
        'Chỉ được hủy phòng trước giờ sử dụng ít nhất 30 phút.',
      );
    }

    booking.status = BookingStatus.CANCELLED;
    return this.bookingRepo.save(booking);
  }

  async adminCancelBooking(bookingId: string, reason?: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    const status = String(booking.status).trim();
    if (
      status === BookingStatus.CANCELLED ||
      status === BookingStatus.REJECTED
    ) {
      return booking;
    }

    const cancellableStatuses = new Set<string>([
      BookingStatus.PENDING_APPROVAL,
      BookingStatus.CONFIRMED,
      BookingStatus.ACTIVE,
    ]);
    if (!cancellableStatuses.has(status)) {
      throw new BadRequestException(
        `Lượt đặt ở trạng thái "${status}" không thể hủy duyệt`,
      );
    }

    booking.status = BookingStatus.REJECTED;
    booking.rejectionReason = reason?.trim() || null;
    return this.bookingRepo.save(booking);
  }

  async checkIn(userId: string, bookingId: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId, userId },
      relations: { room: true },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Bạn chỉ có thể nhận phòng sau khi quản trị viên đã duyệt',
      );
    }

    const now = new Date();
    const startDateTime = this.toLocalDateTime(booking.date, booking.startTime);
    const minutesUntilStart =
      (startDateTime.getTime() - now.getTime()) / (1000 * 60);

    if (minutesUntilStart > 15) {
      throw new BadRequestException(
        'Chưa đến giờ nhận phòng. Bạn chỉ có thể nhận phòng trong khoảng từ 15 phút đến 5 phút trước giờ bắt đầu.',
      );
    }
    if (minutesUntilStart < 5) {
      throw new BadRequestException(
        'Đã quá hạn nhận phòng. Hệ thống yêu cầu nhận phòng trước giờ bắt đầu ít nhất 5 phút.',
      );
    }

    booking.status = BookingStatus.ACTIVE;
    return this.bookingRepo.save(booking);
  }

  async endEarly(userId: string, bookingId: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId, userId },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    if (booking.status !== BookingStatus.ACTIVE) {
      throw new BadRequestException(
        'Chỉ có thể kết thúc sớm khi đang sử dụng phòng',
      );
    }

    const now = new Date();
    const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}`;
    const startHm = String(booking.startTime).slice(0, 5);
    const oldEndHm = String(booking.endTime).slice(0, 5);
    if (nowHm >= startHm && nowHm < oldEndHm) {
      booking.endTime = nowHm;
    }

    booking.status = BookingStatus.EARLY_END;
    await this.bookingRepo.save(booking);
    return {
      message: 'Đã kết thúc sớm. Thời gian còn lại đã được giải phóng.',
      booking,
    };
  }

  async extendBooking(
    userId: string,
    bookingId: string,
    newEndTime: string,
  ) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId, userId },
      relations: { room: true },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy lượt đặt');
    }
    if (booking.status !== BookingStatus.ACTIVE) {
      throw new BadRequestException(
        'Chỉ có thể gia hạn khi đang sử dụng phòng',
      );
    }
    if (!this.isValidTime(newEndTime)) {
      throw new BadRequestException('Giờ kết thúc mới không hợp lệ');
    }
    if (newEndTime > '22:00') {
      throw new BadRequestException(
        'Không thể gia hạn quá 22:00 đêm.',
      );
    }

    const start = this.toLocalDateTime(booking.date, booking.startTime);
    const oldEnd = this.toLocalDateTime(booking.date, booking.endTime);
    const newEnd = this.toLocalDateTime(booking.date, newEndTime);
    if (newEnd <= oldEnd) {
      throw new BadRequestException(
        'Giờ kết thúc mới phải muộn hơn giờ kết thúc cũ',
      );
    }

    const totalTime = oldEnd.getTime() - start.getTime();
    const elapsedTime = Date.now() - start.getTime();
    if (elapsedTime < totalTime * (2 / 3)) {
      throw new BadRequestException(
        'Bạn chỉ được gia hạn khi đã sử dụng quá 2/3 thời gian đăng ký.',
      );
    }

    const newTotalHours =
      (newEnd.getTime() - start.getTime()) / (1000 * 60 * 60);
    if (newTotalHours > 4) {
      throw new BadRequestException(
        'Tổng thời gian sử dụng (kể cả gia hạn) không được vượt quá 4 tiếng.',
      );
    }

    const dayOfWeek = this.getDayOfWeek(booking.date);
    const scheduleConflict = await this.scheduleRepo
      .createQueryBuilder('schedule')
      .where('schedule.room_id = :roomId', { roomId: booking.roomId })
      .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
      .andWhere('schedule.start_time < :newEndTime', { newEndTime })
      .andWhere('schedule.end_time > :oldEndTime', {
        oldEndTime: booking.endTime,
      })
      .andWhere(
        '(schedule.start_date IS NULL OR schedule.start_date <= :targetDate)',
        { targetDate: booking.date },
      )
      .andWhere(
        '(schedule.end_date IS NULL OR schedule.end_date >= :targetDate)',
        { targetDate: booking.date },
      )
      .getOne();

    if (scheduleConflict) {
      throw new BadRequestException(
        'Phòng đã có lịch giảng dạy trong khoảng thời gian gia hạn. Vui lòng chọn phòng khác.',
      );
    }

    const conflict = await this.bookingRepo
      .createQueryBuilder('booking')
      .where('booking.room_id = :roomId', { roomId: booking.roomId })
      .andWhere('booking.date = :date', { date: booking.date })
      .andWhere('booking.status IN (:...statuses)', {
        statuses: [
          BookingStatus.PENDING_APPROVAL,
          BookingStatus.CONFIRMED,
          BookingStatus.ACTIVE,
        ],
      })
      .andWhere('booking.start_time < :newEndTime', {
        newEndTime,
      })
      .andWhere('booking.end_time > :oldEndTime', {
        oldEndTime: booking.endTime,
      })
      .getOne();

    if (conflict) {
      throw new BadRequestException(
        'Phòng đã có người đặt trong khoảng thời gian gia hạn. Vui lòng chọn phòng khác.',
      );
    }

    booking.endTime = newEndTime;
    await this.bookingRepo.save(booking);
    return { message: 'Gia hạn phòng thành công!', booking };
  }

  async handleAutoCompleteBookings() {
    const now = new Date();
    const todayStr = this.toLocalDateString(now);
    const activeBookings = await this.bookingRepo.find({
      where: { date: todayStr, status: BookingStatus.ACTIVE },
      relations: { room: true, user: true },
    });

    for (const booking of activeBookings) {
      const endDateTime = this.toLocalDateTime(
        booking.date,
        booking.endTime,
      );
      const diffMinutes =
        (now.getTime() - endDateTime.getTime()) / (1000 * 60);

      if (diffMinutes >= 1) {
        booking.status = BookingStatus.COMPLETED;
        await this.bookingRepo.save(booking);
        this.logger.log(
          `Đã tự động hoàn thành booking ${booking.id} của phòng ${booking.room.name} cho user ${booking.user.email} do hết giờ`,
        );
      }
    }
  }

  async handleNoShowBookings() {
    const now = new Date();
    const todayStr = this.toLocalDateString(now);
    const pendingBookings = await this.bookingRepo
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.room', 'room')
      .leftJoinAndSelect('booking.user', 'user')
      .where('booking.date <= :date', { date: todayStr })
      .andWhere('booking.status = :status', {
        status: BookingStatus.CONFIRMED,
      })
      .getMany();

    this.logger.debug(
      `Quét ${pendingBookings.length} booking chờ check-in tính đến ngày ${todayStr}`,
    );

    for (const booking of pendingBookings) {
      const startDateTime = this.toLocalDateTime(
        booking.date,
        booking.startTime,
      );
      const minutesUntilStart =
        (startDateTime.getTime() - now.getTime()) / (1000 * 60);
      if (minutesUntilStart <= 5) {
        booking.status = BookingStatus.NO_SHOW;
        await this.bookingRepo.save(booking);
        this.logger.log(
          `Đã tự động hủy booking ${booking.id} do không nhận phòng trước giờ bắt đầu 5 phút`,
        );

        if (this.userRepo && booking.userId) {
          const monthPrefix = String(booking.date).slice(0, 7);
          const monthlyNoShows = await this.bookingRepo.count({
            where: {
              userId: booking.userId,
              status: BookingStatus.NO_SHOW,
              date: Like(`${monthPrefix}-%`),
            },
          });

          if (monthlyNoShows > MAX_MONTHLY_NO_SHOWS) {
            const targetUser = await this.userRepo.findOne({
              where: { id: booking.userId },
            });
            if (targetUser) {
              const unlockAt = this.addOneMonth(now);
              if (
                !targetUser.bookingLockedUntil ||
                new Date(targetUser.bookingLockedUntil) < unlockAt
              ) {
                targetUser.bookingLockedUntil = unlockAt;
                await this.userRepo.save(targetUser);
                this.logger.warn(
                  `Đã tạm khóa quyền đặt phòng của user ${targetUser.email} đến ${this.formatDateVi(unlockAt)} do không nhận phòng ${monthlyNoShows} lần trong tháng ${monthPrefix}`,
                );
              }
            }
          }
        }
      }
    }

    if (this.userRepo && typeof this.userRepo.find === 'function') {
      const expiredLockedUsers = await this.userRepo.find({
        where: {
          bookingLockedUntil: LessThanOrEqual(now),
        },
      });
      for (const expiredUser of expiredLockedUsers) {
        expiredUser.bookingLockedUntil = null;
        await this.userRepo.save(expiredUser);
        this.logger.log(
          `Đã tự động mở lại quyền đặt phòng cho user ${expiredUser.email} sau 1 tháng tạm khóa`,
        );
      }
    }
  }

  private addOneMonth(date: Date): Date {
    const targetMonth = date.getMonth() + 1;
    const result = new Date(
      date.getFullYear(),
      targetMonth,
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
      date.getMilliseconds(),
    );
    if (result.getMonth() !== targetMonth % 12) {
      return new Date(
        date.getFullYear(),
        targetMonth + 1,
        0,
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
        date.getMilliseconds(),
      );
    }
    return result;
  }

  private formatDateVi(date: Date): string {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  // Chuyển đổi ngày YYYY-MM-DD sang thứ theo giờ địa phương.
  private getDayOfWeek(dateString: string): number {
    const [year, month, day] = dateString.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const dayOfWeek = date.getDay();
    return dayOfWeek === 0 ? 8 : dayOfWeek + 1;
  }

  private getDateDifferenceFromToday(dateString: string) {
    const today = new Date();
    const todayUtc = Date.UTC(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const bookingDate = new Date(`${dateString}T00:00:00`);
    const bookingUtc = Date.UTC(
      bookingDate.getFullYear(),
      bookingDate.getMonth(),
      bookingDate.getDate(),
    );
    return Math.round((bookingUtc - todayUtc) / 86400000);
  }

  private toLocalDateString(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private validateTimeRange(startTime: string, endTime: string) {
    if (
      !this.isValidTime(startTime) ||
      !this.isValidTime(endTime) ||
      startTime >= endTime
    ) {
      throw new BadRequestException('Khung giờ không hợp lệ');
    }
  }

  private isValidTime(time: string) {
    if (!/^\d{2}:\d{2}$/.test(time)) return false;
    const [hours, minutes] = time.split(':').map(Number);
    return hours < 24 && minutes < 60;
  }

  private getTimeInMinutes(time: string) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private toLocalDateTime(date: string, time: string) {
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = time.split(':').map(Number);
    return new Date(year, month - 1, day, hours, minutes);
  }
}
