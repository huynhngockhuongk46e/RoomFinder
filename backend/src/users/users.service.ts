import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { assertEmailMatchesRole } from '../auth/auth.service.js';
import { CreateUserByAdminDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from '../common/enums/role.enum.js';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly repo: Repository<User>) {}

  findAll(search?: string) {
    const query = this.repo.createQueryBuilder('u');
    if (search) {
      query.where(
        'u.fullName LIKE :search OR u.email LIKE :search OR u.userCode LIKE :search',
        { search: `%${search}%` },
      );
    }
    return query.orderBy('u.createdAt', 'DESC').getMany();
  }

  async findOne(id: string) {
    const user = await this.repo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    return user;
  }

  async createByAdmin(dto: CreateUserByAdminDto) {
    const email = dto.email.trim().toLowerCase();
    const userCode = dto.userCode.trim();
    assertEmailMatchesRole(email, dto.role);

    const existing = await this.repo.findOne({
      where: [{ email }, { userCode }],
    });
    if (existing) {
      throw new BadRequestException('Email hoặc Mã người dùng đã tồn tại');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const created = this.repo.create({
      fullName: dto.fullName.trim(),
      userCode,
      email,
      password: hashedPassword,
      phone: dto.phone,
      role: dto.role,
      isActive: true,
    });
    const saved = await this.repo.save(created);
    const { password: _password, ...safeUser } = saved;
    return safeUser;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.findOne(id);
    const nextRole = dto.role ?? user.role;
    const nextEmail =
      dto.email !== undefined ? dto.email.trim().toLowerCase() : user.email;

    if (dto.email !== undefined || dto.role !== undefined) {
      assertEmailMatchesRole(nextEmail, nextRole);
    }

    if (dto.email !== undefined && nextEmail !== user.email) {
      const emailExists = await this.repo.findOne({
        where: { email: nextEmail },
      });
      if (emailExists) {
        throw new BadRequestException('Email đã được sử dụng bởi người khác');
      }
      user.email = nextEmail;
    }

    if (dto.userCode !== undefined && dto.userCode !== user.userCode) {
      const codeExists = await this.repo.findOne({
        where: { userCode: dto.userCode },
      });
      if (codeExists) {
        throw new BadRequestException('Mã sinh viên/giảng viên đã tồn tại');
      }
      user.userCode = dto.userCode;
    }

    if (dto.fullName !== undefined) user.fullName = dto.fullName;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.className !== undefined) user.className = dto.className;
    if (dto.faculty !== undefined) user.faculty = dto.faculty;
    if (dto.major !== undefined) user.major = dto.major;
    if (dto.birthDate !== undefined) user.birthDate = dto.birthDate;
    if (dto.notifyBefore15 !== undefined) {
      user.notifyBefore15 = dto.notifyBefore15;
    }
    if (dto.notifyEmailResult !== undefined) {
      user.notifyEmailResult = dto.notifyEmailResult;
    }
    if (dto.notifyIncidentUpdate !== undefined) {
      user.notifyIncidentUpdate = dto.notifyIncidentUpdate;
    }
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.password !== undefined && dto.password.length > 0) {
      user.password = await bcrypt.hash(dto.password, 10);
    }
    if (dto.isActive !== undefined) {
      user.isActive = dto.isActive;
      if (dto.isActive) {
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;
      }
    }

    const saved = await this.repo.save(user);
    const { password: _password, ...safeUser } = saved;
    return safeUser;
  }

  async toggleLock(id: string) {
    const user = await this.findOne(id);
    user.isActive = !user.isActive;
    if (user.isActive) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }
    const saved = await this.repo.save(user);
    const { password: _password, ...safeUser } = saved;
    return safeUser;
  }

  async updateRole(id: string, role: Role) {
    const user = await this.findOne(id);
    user.role = role;
    const saved = await this.repo.save(user);
    const { password: _password, ...safeUser } = saved;
    return safeUser;
  }
}
