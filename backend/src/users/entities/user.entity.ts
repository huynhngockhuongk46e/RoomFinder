import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Role } from '../../common/enums/role.enum.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ name: 'user_code', unique: true })
  userCode: string;

  @Column({ unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ name: 'class_name', type: 'varchar', length: 100, nullable: true })
  className: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  faculty: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  major: string | null;

  @Column({ name: 'birth_date', type: 'varchar', length: 30, nullable: true })
  birthDate: string | null;

  @Column({ name: 'notify_before_15', default: true })
  notifyBefore15: boolean;

  @Column({ name: 'notify_email_result', default: true })
  notifyEmailResult: boolean;

  @Column({ name: 'notify_incident_update', default: false })
  notifyIncidentUpdate: boolean;

  @Column({ type: 'enum', enum: Role, default: Role.STUDENT })
  role: Role;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'is_email_verified', default: true })
  isEmailVerified: boolean;

  @Column({ name: 'failed_login_attempts', default: 0 })
  failedLoginAttempts: number;

  @Column({ name: 'locked_until', type: 'datetime', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'booking_locked_until', type: 'datetime', nullable: true })
  bookingLockedUntil: Date | null;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'reset_password_token',
    nullable: true,
    select: false,
  })
  resetPasswordToken: string | null;

  @Column({
    name: 'reset_password_expires',
    type: 'datetime',
    nullable: true,
    select: false,
  })
  resetPasswordExpires: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
