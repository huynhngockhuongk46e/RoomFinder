import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { Room } from './entities/room.entity.js';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity.js';

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Room) private readonly repo: Repository<Room>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
  ) {}

  async create(dto: CreateRoomDto) {
    const existing = await this.repo.findOne({ where: { name: dto.name } });
    if (existing) {
      throw new BadRequestException('Tên phòng đã tồn tại');
    }
    return this.repo.save(this.repo.create(dto));
  }

  async findAll() {
    const rooms = await this.repo.find({ order: { name: 'ASC' } });
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    const currentTime = [
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
    ]
      .map((value) => String(value).padStart(2, '0'))
      .join(':');
    const currentBookings = await this.bookingRepo
      .createQueryBuilder('booking')
      .where('booking.date = :date', { date: today })
      .andWhere('booking.status IN (:...statuses)', {
        statuses: [
          BookingStatus.PENDING_APPROVAL,
          BookingStatus.CONFIRMED,
          BookingStatus.ACTIVE,
        ],
      })
      .andWhere('booking.startTime <= :currentTime', { currentTime })
      .andWhere('booking.endTime > :currentTime', { currentTime })
      .getMany();
    const busyRoomIds = new Set(
      currentBookings.map((booking) => booking.roomId),
    );

    return rooms.map((room) =>
      Object.assign({}, room, {
        currentStatus: busyRoomIds.has(room.id) ? 'Đã đặt' : 'Còn trống',
      }),
    );
  }

  async findOne(id: string) {
    const room = await this.repo.findOne({ where: { id } });
    if (!room) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    return room;
  }

  async update(id: string, dto: UpdateRoomDto) {
    const room = await this.findOne(id);
    if (dto.name !== undefined && dto.name !== room.name) {
      const existing = await this.repo.findOne({ where: { name: dto.name } });
      if (existing) {
        throw new BadRequestException('Tên phòng đã tồn tại');
      }
    }
    Object.assign(room, dto);
    return this.repo.save(room);
  }

  async remove(id: string) {
    const room = await this.findOne(id);
    await this.repo.remove(room);
    return { message: 'Xóa phòng thành công' };
  }
}
