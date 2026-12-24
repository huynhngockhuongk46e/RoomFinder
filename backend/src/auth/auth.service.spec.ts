import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../common/enums/role.enum.js';
import { MailService } from '../common/mail/mail.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let mockQueryBuilder: {
    where: ReturnType<typeof vi.fn>;
    addSelect: ReturnType<typeof vi.fn>;
    getOne: ReturnType<typeof vi.fn>;
  };
  let mockUserRepo: {
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let mockJwt: { sign: ReturnType<typeof vi.fn> };
  let mockMail: MailService;
  let mockConfig: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockQueryBuilder = {
      where: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };
    mockUserRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((entity) => ({ id: 'user-1', ...entity })),
      save: vi.fn(async (entity) => entity),
      createQueryBuilder: vi.fn(() => mockQueryBuilder),
    };
    mockJwt = {
      sign: vi.fn(() => 'signed-jwt-token'),
    };
    mockMail = {
      sendPasswordResetEmail: vi.fn(),
    } as unknown as MailService;
    mockConfig = {
      get: vi.fn((key: string) => {
        if (key === 'JWT_SECRET') return 'test-secret';
        if (key === 'GOOGLE_CLIENT_ID')
          return 'test-google-client.apps.googleusercontent.com';
        return undefined;
      }),
    };

    service = new AuthService(
      mockUserRepo as never,
      mockJwt as unknown as JwtService,
      mockMail,
      mockConfig as never,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('generates and verifies captcha case-insensitively', () => {
    const captcha = service.generateCaptcha();
    expect(captcha.captchaToken).toContain('.');
    expect(captcha.captchaSvg).toContain('<svg');

    const matches = [...captcha.captchaSvg.matchAll(/>([A-Z0-9])<\/text>/g)].map(
      (m) => m[1],
    );
    expect(matches).toHaveLength(5);

    const code = matches.join('').toLowerCase();
    expect(() =>
      service.verifyCaptcha(captcha.captchaToken, code),
    ).not.toThrow();
    // Single-use: replaying the same captcha token must fail
    expect(() =>
      service.verifyCaptcha(captcha.captchaToken, code),
    ).toThrow(BadRequestException);
  });

  it('rejects wrong or tampered captcha', () => {
    const captcha = service.generateCaptcha();
    expect(() =>
      service.verifyCaptcha(captcha.captchaToken, 'ZZZZZ'),
    ).toThrow(BadRequestException);
    expect(() =>
      service.verifyCaptcha(`${captcha.captchaToken}tamper`, 'ABCDE'),
    ).toThrow(BadRequestException);
  });

  it('registers a new user on Google auth when email does not exist', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          aud: 'test-google-client.apps.googleusercontent.com',
          email: 'new.lecturer@qnu.edu.vn',
          email_verified: 'true',
          name: 'Nguyễn Văn Giảng',
        }),
      }),
    );

    const result = await service.googleAuth({
      idToken: 'valid-google-id-token',
      role: Role.LECTURER,
    });

    expect(result.isNewUser).toBe(true);
    expect(result.accessToken).toBe('signed-jwt-token');
    expect(result.user.email).toBe('new.lecturer@qnu.edu.vn');
    expect(result.user.role).toBe(Role.LECTURER);
    expect(mockUserRepo.save).toHaveBeenCalledTimes(1);
  });

  it('logs in an existing user on Google auth and blocks locked accounts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          aud: 'test-google-client.apps.googleusercontent.com',
          email: 'locked@st.qnu.edu.vn',
          email_verified: true,
          name: 'Locked User',
        }),
      }),
    );

    mockQueryBuilder.getOne.mockResolvedValue({
      id: 'u-locked',
      email: 'locked@st.qnu.edu.vn',
      role: Role.STUDENT,
      isActive: false,
      password: 'hash',
    });

    await expect(
      service.googleAuth({ idToken: 'valid-id-token' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects Google auth when client id mismatches', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          aud: 'wrong-client-id',
          email: 'user@st.qnu.edu.vn',
          email_verified: 'true',
        }),
      }),
    );

    await expect(
      service.googleAuth({ idToken: 'wrong-aud-token' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects registration when email does not end with @st.qnu.edu.vn', async () => {
    const captcha = service.generateCaptcha();
    const code = [...captcha.captchaSvg.matchAll(/>([A-Z0-9])<\/text>/g)]
      .map((m) => m[1])
      .join('');

    await expect(
      service.register({
        fullName: 'Sinh Vien Test',
        userCode: 'SV9999',
        email: 'test@gmail.com',
        password: 'Password123',
        role: Role.STUDENT,
        captchaToken: captcha.captchaToken,
        captchaCode: code,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects Google auth when email does not end with @st.qnu.edu.vn', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          aud: 'test-google-client.apps.googleusercontent.com',
          email: 'personal@gmail.com',
          email_verified: 'true',
          name: 'Personal User',
        }),
      }),
    );

    await expect(
      service.googleAuth({ idToken: 'valid-google-id-token' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects self-registration as ADMIN and enforces role-based email domain', async () => {
    const c1 = service.generateCaptcha();
    const code1 = [...c1.captchaSvg.matchAll(/>([A-Z0-9])<\/text>/g)]
      .map((m) => m[1])
      .join('');
    await expect(
      service.register({
        fullName: 'Hacker',
        userCode: 'ADM999',
        email: 'hacker@st.qnu.edu.vn',
        password: 'Password123',
        role: Role.ADMIN,
        captchaToken: c1.captchaToken,
        captchaCode: code1,
      }),
    ).rejects.toThrow(ForbiddenException);

    const c2 = service.generateCaptcha();
    const code2 = [...c2.captchaSvg.matchAll(/>([A-Z0-9])<\/text>/g)]
      .map((m) => m[1])
      .join('');
    await expect(
      service.register({
        fullName: 'Lecturer Wrong Email',
        userCode: 'GV999',
        email: 'gv999@st.qnu.edu.vn',
        password: 'Password123',
        role: Role.LECTURER,
        captchaToken: c2.captchaToken,
        captchaCode: code2,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
