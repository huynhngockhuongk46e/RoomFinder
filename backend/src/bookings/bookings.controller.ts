import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { GetRecommendationsDto } from './dto/get-recommendations.dto.js';
import { SearchRoomsDto } from './dto/search-rooms.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get('search')
  searchRooms(@Query() query: SearchRoomsDto) {
    return this.bookingsService.searchEmptyRooms(query);
  }

  @Post()
  createBooking(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateBookingDto,
  ) {
    return this.bookingsService.createBooking(userId, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Get('all')
  getAllBookings() {
    return this.bookingsService.getAllBookings();
  }

  @Get('my-history')
  getMyBookings(@CurrentUser('id') userId: string) {
    return this.bookingsService.getMyBookings(userId);
  }

  @Get('my-restriction')
  getMyBookingRestriction(@CurrentUser('id') userId: string) {
    return this.bookingsService.getBookingRestrictionStatus(userId);
  }

  @Get('recommendations')
  getRecommendations(
    @CurrentUser('id') userId: string,
    @Query() query: GetRecommendationsDto,
  ) {
    return this.bookingsService.getRoomRecommendations(userId, query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Patch(':id/approve')
  approveBooking(@Param('id') id: string) {
    return this.bookingsService.approveBooking(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Patch(':id/admin-cancel')
  adminCancelBooking(
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.bookingsService.adminCancelBooking(id, reason);
  }

  @Patch(':id/cancel')
  cancelBooking(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    return this.bookingsService.cancelBooking(userId, id);
  }

  @Patch(':id/check-in')
  checkIn(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.bookingsService.checkIn(userId, id);
  }

  @Patch(':id/end-early')
  endEarly(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.bookingsService.endEarly(userId, id);
  }

  @Patch(':id/extend')
  extendBooking(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body('newEndTime') newEndTime: string,
  ) {
    return this.bookingsService.extendBooking(userId, id, newEndTime);
  }
}
