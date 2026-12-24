import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository, SelectQueryBuilder } from 'typeorm';
import {
  Booking,
  BookingStatus,
} from '../bookings/entities/booking.entity.js';
import {
  Incident,
  IncidentStatus,
} from '../incidents/entities/incident.entity.js';
import { Room, RoomStatus } from '../rooms/entities/room.entity.js';

interface DateRange {
  startDate: string;
  endDate: string;
}

@Injectable()
export class StatisticsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Incident)
    private readonly incidentRepo: Repository<Incident>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
  ) {}

  async getOverview(timeFilter = 'all') {
    const dateRange = this.getDateRange(timeFilter);
    const today = this.toLocalDateString(new Date());
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}:00`;
    const bookingWhere = dateRange
      ? { date: Between(dateRange.startDate, dateRange.endDate) }
      : undefined;
    const totalBookings = await this.bookingRepo.count(
      bookingWhere ? { where: bookingWhere } : {},
    );

    const noShowQuery = this.bookingRepo
      .createQueryBuilder('booking')
      .select('COUNT(DISTINCT booking.user_id)', 'count')
      .where('booking.status = :status', { status: BookingStatus.NO_SHOW });
    this.applyDateRange(noShowQuery, dateRange, true);
    const noShowUsersResult = await noShowQuery.getRawOne();
    const noShowUsers = Number(noShowUsersResult?.count ?? 0);

    const totalIncidents = await this.incidentRepo.count();

    const pendingIncidents = await this.incidentRepo.count({
      where: { status: IncidentStatus.NEW },
    });

    const topRoomsQuery = this.bookingRepo
      .createQueryBuilder('booking')
      .select('room.name', 'roomName')
      .addSelect('COUNT(booking.id)', 'bookingCount')
      .innerJoin('booking.room', 'room')
      .groupBy('room.id')
      .addGroupBy('room.name')
      .orderBy('bookingCount', 'DESC')
      .limit(5);
    this.applyDateRange(topRoomsQuery, dateRange);
    const topRooms = await topRoomsQuery.getRawMany();

    const topUsersQuery = this.bookingRepo
      .createQueryBuilder('booking')
      .select('user.full_name', 'fullName')
      .addSelect('user.email', 'email')
      .addSelect('COUNT(booking.id)', 'bookingCount')
      .innerJoin('booking.user', 'user')
      .groupBy('user.id')
      .addGroupBy('user.full_name')
      .addGroupBy('user.email')
      .orderBy('bookingCount', 'DESC')
      .limit(5);
    this.applyDateRange(topUsersQuery, dateRange);
    const topUsers = await topUsersQuery.getRawMany();

    const [
      todayBookings,
      todayNoShows,
      todayActiveBookings,
      activeRooms,
      todayBookingsForUsage,
      currentBookings,
      recentBookings,
      newIncidents,
      recentIncidents,
    ] = await Promise.all([
      this.bookingRepo.count({ where: { date: today } }),
      this.bookingRepo.count({
        where: { date: today, status: BookingStatus.NO_SHOW },
      }),
      this.bookingRepo.count({
        where: { date: today, status: BookingStatus.ACTIVE },
      }),
      this.roomRepo.count({ where: { status: RoomStatus.ACTIVE } }),
      this.bookingRepo.find({
        select: { startTime: true, endTime: true, status: true },
        where: { date: today },
      }),
      this.bookingRepo
        .createQueryBuilder('booking')
        .select('DISTINCT booking.room_id', 'roomId')
        .where('booking.date = :today', { today })
        .andWhere('booking.status IN (:...statuses)', {
          statuses: [
            BookingStatus.PENDING_APPROVAL,
            BookingStatus.CONFIRMED,
            BookingStatus.ACTIVE,
          ],
        })
        .andWhere('booking.start_time <= :currentTime', { currentTime })
        .andWhere('booking.end_time > :currentTime', { currentTime })
        .getRawMany<{ roomId: string }>(),
      this.bookingRepo.find({
        where: { date: today },
        relations: { room: true, user: true },
        order: { createdAt: 'DESC' },
        take: 5,
      }),
      this.incidentRepo.count({ where: { status: IncidentStatus.NEW } }),
      this.incidentRepo.find({
        relations: { room: true, user: true },
        order: { createdAt: 'DESC' },
        take: 4,
      }),
    ]);

    const hourlyUsage = Array.from({ length: 16 }, (_, index) => {
      const hour = index + 7;
      const hourStart = `${String(hour).padStart(2, '0')}:00`;
      const hourEnd = `${String(hour + 1).padStart(2, '0')}:00`;
      const count = todayBookingsForUsage.filter(
        (booking) =>
          booking.status !== BookingStatus.CANCELLED &&
          booking.status !== BookingStatus.NO_SHOW &&
          booking.status !== BookingStatus.REJECTED &&
          booking.startTime.slice(0, 5) < hourEnd &&
          booking.endTime.slice(0, 5) > hourStart,
      ).length;
      return { hour: `${hour}h`, count };
    });

    return {
      totalBookings,
      noShowUsers,
      totalIncidents,
      pendingIncidents,
      topRooms: topRooms.map((room) => ({
        roomName: room.roomName,
        bookingCount: Number(room.bookingCount),
      })),
      topUsers: topUsers.map((user) => ({
        fullName: user.fullName,
        email: user.email,
        bookingCount: Number(user.bookingCount),
      })),
      todayBookings,
      todayNoShows,
      todayActiveBookings,
      totalActiveRooms: activeRooms,
      availableRooms: Math.max(0, activeRooms - currentBookings.length),
      hourlyUsage,
      recentBookings,
      newIncidents,
      recentIncidents,
    };
  }

  private getDateRange(timeFilter: string): DateRange | undefined {
    const now = new Date();

    if (timeFilter === 'all') {
      return undefined;
    }

    if (timeFilter === 'today') {
      const today = this.toLocalDateString(now);
      return { startDate: today, endDate: today };
    }

    if (timeFilter === 'thisMonth') {
      const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return {
        startDate: this.toLocalDateString(startDate),
        endDate: this.toLocalDateString(endDate),
      };
    }

    throw new BadRequestException('Bộ lọc thời gian không hợp lệ');
  }

  private applyDateRange(
    query: SelectQueryBuilder<Booking>,
    dateRange: DateRange | undefined,
    append = false,
  ) {
    if (dateRange) {
      if (append) {
        query.andWhere(
          'booking.date BETWEEN :startDate AND :endDate',
          dateRange,
        );
      } else {
        query.where('booking.date BETWEEN :startDate AND :endDate', dateRange);
      }
    }
  }

  private toLocalDateString(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
