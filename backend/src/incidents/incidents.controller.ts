import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateIncidentDto } from './dto/create-incident.dto.js';
import { IncidentStatus } from './entities/incident.entity.js';
import { IncidentsService } from './incidents.service.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

@UseGuards(JwtAuthGuard)
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        const ext = extname(file.originalname || '').toLowerCase();
        if (
          !ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase()) ||
          !ALLOWED_IMAGE_EXTS.has(ext)
        ) {
          callback(
            new BadRequestException(
              'Chỉ chấp nhận tệp hình ảnh (JPG, PNG, WEBP, GIF) tối đa 5MB',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
      storage: diskStorage({
        destination: './uploads',
        filename: (_request, file, callback) => {
          const ext = extname(file.originalname || '').toLowerCase();
          const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.png';
          const randomName = `${Date.now()}-${Math.round(
            Math.random() * 1e9,
          )}`;
          callback(null, `${randomName}${safeExt}`);
        },
      }),
    }),
  )
  create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateIncidentDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? `/uploads/${file.filename}` : null;
    return this.incidentsService.create(userId, dto, imageUrl);
  }

  @Get('my')
  findMine(@CurrentUser('id') userId: string) {
    return this.incidentsService.findByUser(userId);
  }

  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get()
  findAll() {
    return this.incidentsService.findAll();
  }

  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body('status') status: IncidentStatus,
    @Body('adminNote') adminNote?: string,
  ) {
    return this.incidentsService.updateStatus(id, status, adminNote);
  }
}
