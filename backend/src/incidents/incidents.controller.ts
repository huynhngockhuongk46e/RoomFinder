import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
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
  private readonly logger = new Logger(IncidentsController.name);

  constructor(
    private readonly incidentsService: IncidentsService,
    private readonly configService: ConfigService,
  ) {}

  private async saveIncidentImage(file: Express.Multer.File): Promise<string> {
    const cloudName = this.configService
      .get<string>('CLOUDINARY_CLOUD_NAME', '')
      .trim();
    const apiKey = this.configService
      .get<string>('CLOUDINARY_API_KEY', '')
      .trim();
    const apiSecret = this.configService
      .get<string>('CLOUDINARY_API_SECRET', '')
      .trim();

    if (cloudName && apiKey && apiSecret) {
      const folder = 'qnu-roomfinder/incidents';
      const timestamp = Math.floor(Date.now() / 1000);
      const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
      const signature = createHash('sha1')
        .update(signaturePayload)
        .digest('hex');

      const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      const formData = new FormData();
      formData.append('file', dataUri);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('folder', folder);
      formData.append('signature', signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        { method: 'POST', body: formData },
      );

      if (!response.ok) {
        const errText = await response.text();
        this.logger.error(`Lỗi tải ảnh lên Cloudinary: ${errText}`);
        throw new BadRequestException(
          'Không thể tải ảnh minh họa lên máy chủ lưu trữ. Vui lòng thử lại.',
        );
      }

      const data = (await response.json()) as { secure_url?: string };
      if (data.secure_url) {
        return data.secure_url;
      }
    }

    const uploadsDir = join(process.cwd(), 'uploads');
    mkdirSync(uploadsDir, { recursive: true });
    const ext = extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.png';
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    writeFileSync(join(uploadsDir, filename), file.buffer);
    return `/uploads/${filename}`;
  }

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
      storage: memoryStorage(),
    }),
  )
  async create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateIncidentDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const imageUrl = file ? await this.saveIncidentImage(file) : null;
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
