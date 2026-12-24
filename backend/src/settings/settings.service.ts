import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemSetting } from './entities/system-setting.entity.js';

export const DEFAULT_SYSTEM_SETTINGS = {
  allowStudentSelfBook: true,
  maxAdvanceDays: '7',
  minCancelMinutes: '60',
  maxBookingsPerWeek: '3',
  requireLecturerApproval: true,
  autoCancelNoShow: true,
  allowSundayBooking: true,
  slots: [
    { id: 1, name: 'Ca 1', periods: '(Tiết 1 - 2)', start: '07:00', end: '08:45' },
    { id: 2, name: 'Ca 2', periods: '(Tiết 3 - 4)', start: '09:00', end: '10:45' },
    { id: 3, name: 'Ca 3', periods: '(Tiết 5 - 6)', start: '11:00', end: '12:45' },
    { id: 4, name: 'Ca 4', periods: '(Tiết 7 - 8)', start: '13:00', end: '14:45' },
    { id: 5, name: 'Ca 5', periods: '(Tiết 9 - 10)', start: '15:00', end: '16:45' },
    { id: 6, name: 'Ca 6', periods: '(Ban đêm)', start: '17:00', end: '18:45' },
    { id: 7, name: 'Ca 7', periods: '(Ban đêm)', start: '19:00', end: '20:45' },
    { id: 8, name: 'Ca 8', periods: '(Ban đêm)', start: '21:00', end: '22:00' },
  ],
  notifyEmailApproved: true,
  notifyZaloChatbot: true,
  notifyNewIncident: true,
  emergencyEmail: 'quanlyphonghoc@qnu.edu.vn',
  autoDailyBackup: true,
  lastBackupAt: '12/12/2026 08:30',
  requireCaptchaLogin: true,
  maxFailedLogins: '5',
  sessionTimeoutMinutes: '60',
};

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(SystemSetting)
    private readonly settingRepo: Repository<SystemSetting>,
  ) {}

  async getSettings() {
    let record = await this.settingRepo.findOne({ where: { id: 'default' } });
    if (!record) {
      record = this.settingRepo.create({
        id: 'default',
        config: DEFAULT_SYSTEM_SETTINGS,
      });
      await this.settingRepo.save(record);
    }
    return { ...DEFAULT_SYSTEM_SETTINGS, ...(record.config || {}) };
  }

  async updateSettings(config: Record<string, unknown>) {
    const existing = await this.getSettings();
    const merged = { ...existing, ...config };
    await this.settingRepo.save({
      id: 'default',
      config: merged,
    });
    return merged;
  }
}
