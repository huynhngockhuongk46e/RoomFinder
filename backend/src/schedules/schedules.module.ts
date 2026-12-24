import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Room } from '../rooms/entities/room.entity.js';
import { Schedule } from './entities/schedule.entity.js';
import { SchedulesController } from './schedules.controller.js';
import { SchedulesService } from './schedules.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Schedule, Room])],
  controllers: [SchedulesController],
  providers: [SchedulesService],
})
export class SchedulesModule {}
