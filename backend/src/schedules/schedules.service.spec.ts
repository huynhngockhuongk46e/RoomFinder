import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Schedule } from './entities/schedule.entity.js';
import { SchedulesService } from './schedules.service.js';

describe('SchedulesService import', () => {
  let service: SchedulesService;
  let savedSchedules: Partial<Schedule>[];
  let scheduleRepo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let roomRepo: { find: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    savedSchedules = [];
    scheduleRepo = {
      create: vi.fn((schedule) => schedule),
      save: vi.fn(async (schedule) => {
        savedSchedules.push(schedule);
        return schedule;
      }),
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getCount: vi.fn(async () => savedSchedules.length),
      })),
    };
    roomRepo = {
      find: vi.fn().mockResolvedValue([{ id: 'room-1', name: 'A101' }]),
    };
    service = new SchedulesService(scheduleRepo as never, roomRepo as never);
  });

  it('imports valid CSV rows and reports room-time conflicts', async () => {
    const file = {
      originalname: 'thoi-khoa-bieu.csv',
      buffer: Buffer.from(
        '\uFEFFTên Phòng,Môn Học,Giảng Viên,Thứ,Giờ Bắt Đầu,Giờ Kết Thúc\r\n' +
          'A101,"Toán, đại cương",Nguyễn An,Thứ 2,07:00,09:00\r\n' +
          'A101,Vật lý,Trần Bình,Thứ 2,08:00,10:00',
      ),
    } as Express.Multer.File;

    const result = await service.importSchedulesFromExcel(file);

    expect(result.successCount).toBe(1);
    expect(result.errorCount).toBe(1);
    expect(result.errors[0].row).toBe(3);
    expect(result.errors[0].message).toContain('đã có lịch trùng');
    expect(scheduleRepo.save).toHaveBeenCalledTimes(1);
    expect(savedSchedules[0]).toMatchObject({
      subject: 'Toán, đại cương',
      lecturerName: 'Nguyễn An',
      dayOfWeek: 2,
      startTime: '07:00',
      endTime: '09:00',
      roomId: 'room-1',
    });
  });

  it('rejects missing files before parsing', async () => {
    await expect(service.importSchedulesFromExcel()).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
