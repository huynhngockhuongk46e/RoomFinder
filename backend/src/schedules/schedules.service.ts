import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { readSheet } from 'read-excel-file/node';
import { Repository } from 'typeorm';
import { Room } from '../rooms/entities/room.entity.js';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';
import { Schedule } from './entities/schedule.entity.js';

type SpreadsheetRow = Record<string, unknown>;

function parseCsv(buffer: Buffer): unknown[][] {
  const input = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < input.length; index++) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) {
    throw new BadRequestException('File CSV có dấu ngoặc kép chưa đóng');
  }
  if (field || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows;
}

@Injectable()
export class SchedulesService {
  constructor(
    @InjectRepository(Schedule)
    private readonly repo: Repository<Schedule>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
  ) {}

  async create(dto: CreateScheduleDto) {
    this.validateTimeRange(dto.startTime, dto.endTime);
    if (
      await this.checkConflict(
        dto.roomId,
        dto.dayOfWeek,
        dto.startTime,
        dto.endTime,
      )
    ) {
      throw new BadRequestException(
        'Trùng lịch! Phòng này đã có lớp học vào khung giờ này.',
      );
    }
    const normalized = {
      ...dto,
      startDate: dto.startDate?.trim() || null,
      endDate: dto.endDate?.trim() || null,
    };
    return this.repo.save(this.repo.create(normalized));
  }

  findAll() {
    return this.repo.find({
      relations: { room: true },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async update(id: string, dto: UpdateScheduleDto) {
    const schedule = await this.repo.findOne({ where: { id } });
    if (!schedule) {
      throw new NotFoundException('Không tìm thấy lịch học');
    }

    const roomId = dto.roomId ?? schedule.roomId;
    const dayOfWeek = dto.dayOfWeek ?? schedule.dayOfWeek;
    const startTime = dto.startTime ?? schedule.startTime;
    const endTime = dto.endTime ?? schedule.endTime;
    this.validateTimeRange(startTime, endTime);

    if (await this.checkConflict(roomId, dayOfWeek, startTime, endTime, id)) {
      throw new BadRequestException(
        'Trùng lịch! Phòng này đã có lớp học vào khung giờ này.',
      );
    }

    const normalizedUpdate = {
      ...dto,
      ...(dto.startDate !== undefined
        ? { startDate: dto.startDate?.trim() || null }
        : {}),
      ...(dto.endDate !== undefined
        ? { endDate: dto.endDate?.trim() || null }
        : {}),
    };
    Object.assign(schedule, normalizedUpdate);
    return this.repo.save(schedule);
  }

  async remove(id: string) {
    const schedule = await this.repo.findOne({ where: { id } });
    if (!schedule) {
      throw new NotFoundException('Không tìm thấy lịch học');
    }
    await this.repo.remove(schedule);
    return { message: 'Xóa lịch học thành công' };
  }

  async importSchedulesFromExcel(file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file Excel hoặc CSV');
    }

    const extension = file.originalname.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx'].includes(extension || '')) {
      throw new BadRequestException('Chỉ hỗ trợ file .xlsx hoặc .csv');
    }

    let rows: SpreadsheetRow[];
    try {
      const matrix =
        extension === 'csv'
          ? parseCsv(file.buffer)
          : await readSheet(file.buffer);
      const [headers, ...dataRows] = matrix;
      if (!headers) {
        throw new BadRequestException('File không có trang tính dữ liệu');
      }
      rows = dataRows
        .filter((dataRow) =>
          dataRow.some((value) => this.cellText(value).trim()),
        )
        .map((dataRow) =>
          Object.fromEntries(
            headers.map((header, index) => [
              this.cellText(header),
              dataRow[index] ?? '',
            ]),
          ),
        );
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'Không thể đọc file. Vui lòng kiểm tra định dạng.',
      );
    }

    if (rows.length === 0) {
      throw new BadRequestException('File không có dữ liệu thời khóa biểu');
    }
    if (rows.length > 2000) {
      throw new BadRequestException('File vượt quá giới hạn 2.000 dòng');
    }

    const rooms = await this.roomRepo.find();
    const roomsByName = new Map(
      rooms.map((room) => [room.name.trim().toLocaleLowerCase('vi'), room]),
    );
    const errors: Array<{ row: number; message: string }> = [];
    let successCount = 0;

    for (const [index, row] of rows.entries()) {
      const values = new Map(
        Object.entries(row).map(([header, value]) => [
          this.normalizeHeader(header),
          value,
        ]),
      );
      const getValue = (...headers: string[]) => {
        for (const header of headers) {
          const value = values.get(this.normalizeHeader(header));
          if (value !== undefined && value !== '') return value;
        }
        return '';
      };

      const roomName = this.cellText(
        getValue('Tên Phòng', 'Phòng', 'roomName', 'room'),
      ).trim();
      const subject = this.cellText(getValue('Môn Học', 'subject')).trim();
      const lecturerName = this.cellText(
        getValue('Giảng Viên', 'lecturerName'),
      ).trim();
      const dayOfWeek = this.parseDayOfWeek(getValue('Thứ', 'dayOfWeek'));
      const startTime = this.parseTime(getValue('Giờ Bắt Đầu', 'startTime'));
      const endTime = this.parseTime(getValue('Giờ Kết Thúc', 'endTime'));
      const rowNumber = index + 2;

      if (!roomName || !subject || !dayOfWeek || !startTime || !endTime) {
        errors.push({
          row: rowNumber,
          message:
            'Thiếu hoặc sai dữ liệu bắt buộc (phòng, môn, thứ, giờ bắt đầu, giờ kết thúc).',
        });
        continue;
      }

      if (startTime >= endTime) {
        errors.push({
          row: rowNumber,
          message: 'Giờ kết thúc phải sau giờ bắt đầu.',
        });
        continue;
      }

      const room = roomsByName.get(roomName.toLocaleLowerCase('vi'));
      if (!room) {
        errors.push({
          row: rowNumber,
          message: `Không tìm thấy phòng "${roomName}".`,
        });
        continue;
      }

      if (await this.checkConflict(room.id, dayOfWeek, startTime, endTime)) {
        errors.push({
          row: rowNumber,
          message: `Phòng ${roomName} đã có lịch trùng vào ${this.dayName(dayOfWeek)} (${startTime}-${endTime}).`,
        });
        continue;
      }

      const schedule = this.repo.create({
        subject,
        lecturerName: lecturerName || undefined,
        dayOfWeek,
        startTime,
        endTime,
        roomId: room.id,
      });
      await this.repo.save(schedule);
      successCount++;
    }

    return {
      message: `Import hoàn tất: ${successCount} thành công, ${errors.length} dòng lỗi.`,
      successCount,
      errorCount: errors.length,
      errors,
    };
  }

  private async checkConflict(
    roomId: string,
    dayOfWeek: number,
    startTime: string,
    endTime: string,
    excludeId?: string,
  ) {
    const query = this.repo
      .createQueryBuilder('schedule')
      .where('schedule.room_id = :roomId', { roomId })
      .andWhere('schedule.day_of_week = :dayOfWeek', { dayOfWeek })
      .andWhere('schedule.start_time < :endTime', { endTime })
      .andWhere('schedule.end_time > :startTime', { startTime });

    if (excludeId) {
      query.andWhere('schedule.id != :excludeId', { excludeId });
    }

    return (await query.getCount()) > 0;
  }

  private validateTimeRange(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('Giờ kết thúc phải sau giờ bắt đầu');
    }
  }

  private normalizeHeader(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  private parseDayOfWeek(value: unknown): number | null {
    const text = this.cellText(value).trim();
    if (!text) return null;

    const normalized = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase();
    if (normalized.includes('chu nhat') || normalized === 'cn') return 8;

    const match = normalized.match(/(?:thu|t)\s*([2-8])/);
    const day = match ? Number(match[1]) : Number(text);
    return Number.isInteger(day) && day >= 2 && day <= 8 ? day : null;
  }

  private parseTime(value: unknown): string | null {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return `${String(value.getUTCHours()).padStart(2, '0')}:${String(
        value.getUTCMinutes(),
      ).padStart(2, '0')}`;
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      if (value < 0 || value >= 1) return null;
      const totalMinutes = Math.round(value * 24 * 60);
      if (totalMinutes >= 24 * 60) return null;
      return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(
        totalMinutes % 60,
      ).padStart(2, '0')}`;
    }

    const match = this.cellText(value)
      .trim()
      .match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return null;

    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  private dayName(dayOfWeek: number) {
    return dayOfWeek === 8 ? 'Chủ nhật' : `Thứ ${dayOfWeek}`;
  }

  private cellText(value: unknown): string {
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      return String(value);
    }
    return '';
  }
}
