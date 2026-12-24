import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { Repository } from 'typeorm';
import { Role } from '../common/enums/role.enum.js';
import { MailService } from '../common/mail/mail.service.js';
import { User } from '../users/entities/user.entity.js';
import { GoogleAuthDto } from './dto/google-auth.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CAPTCHA_TTL_MS = 60 * 1000;

export function assertEmailMatchesRole(email: string, role: Role): void {
  const normalized = email.trim().toLowerCase();
  if (role === Role.STUDENT) {
    if (!normalized.endsWith('@st.qnu.edu.vn')) {
      throw new BadRequestException(
        'Sinh viên phải sử dụng email có đuôi @st.qnu.edu.vn',
      );
    }
    return;
  }
  if (role === Role.LECTURER) {
    if (
      !normalized.endsWith('@qnu.edu.vn') ||
      normalized.endsWith('@st.qnu.edu.vn')
    ) {
      throw new BadRequestException(
        'Giảng viên phải sử dụng email có đuôi @qnu.edu.vn',
      );
    }
    return;
  }
  if (
    !normalized.endsWith('@qnu.edu.vn') &&
    !normalized.endsWith('@st.qnu.edu.vn')
  ) {
    throw new BadRequestException(
      'Tài khoản quản trị phải sử dụng email trường (@qnu.edu.vn)',
    );
  }
}

interface GoogleProfile {
  email: string;
  name: string;
  emailVerified: boolean;
}

@Injectable()
export class AuthService {
  private readonly consumedCaptchaNonces = new Map<string, number>();

  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly jwt: JwtService,
    private readonly mailService: MailService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private getCaptchaSecret(): string {
    return (
      this.configService?.get<string>('CAPTCHA_SECRET') ||
      this.configService?.get<string>('JWT_SECRET') ||
      process.env.JWT_SECRET ||
      'qnu-roomfinder-captcha-secret'
    );
  }

  private getGoogleClientId(): string {
    return (
      this.configService?.get<string>('GOOGLE_CLIENT_ID') ||
      process.env.GOOGLE_CLIENT_ID ||
      ''
    ).trim();
  }

  private signCaptchaPayload(payloadB64: string): string {
    return createHmac('sha256', this.getCaptchaSecret())
      .update(payloadB64)
      .digest('base64url');
  }

  private hashCaptchaCode(code: string): string {
    return createHash('sha256')
      .update(code.trim().toUpperCase())
      .digest('hex');
  }

  generateCaptcha() {
    let code = '';
    for (let i = 0; i < 5; i += 1) {
      code += CAPTCHA_CHARS.charAt(randomInt(0, CAPTCHA_CHARS.length));
    }

    const payload = {
      hash: this.hashCaptchaCode(code),
      exp: Date.now() + CAPTCHA_TTL_MS,
      nonce: randomBytes(6).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const signature = this.signCaptchaPayload(payloadB64);
    const captchaToken = `${payloadB64}.${signature}`;

    const palette = ['#0f2d6b', '#17439c', '#1e3a8a', '#163b7a', '#1d4ed8'];
    const glyphs = code
      .split('')
      .map((char, idx) => {
        const x = 16 + idx * 24 + randomInt(-2, 3);
        const y = 30 + randomInt(-3, 4);
        const rotate = randomInt(-14, 15);
        const fill = palette[idx % palette.length];
        return `<text x="${x}" y="${y}" fill="${fill}" font-family="'Segoe UI', Arial, sans-serif" font-size="22" font-weight="800" transform="rotate(${rotate} ${x} ${y})">${char}</text>`;
      })
      .join('');

    const curve1Y1 = randomInt(8, 36);
    const curve1Y2 = randomInt(8, 36);
    const curve2Y1 = randomInt(8, 36);
    const curve2Y2 = randomInt(8, 36);

    const dots = Array.from({ length: 42 }, () => {
      const cx = randomInt(4, 140);
      const cy = randomInt(4, 40);
      const r = (randomInt(6, 13) / 10).toFixed(1);
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(37, 99, 235, 0.28)" />`;
    }).join('');

    const captchaSvg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="44" viewBox="0 0 144 44">`,
      `<defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f4f8ff"/><stop offset="100%" stop-color="#e4eefb"/></linearGradient></defs>`,
      `<rect width="144" height="44" rx="8" fill="url(#cg)" />`,
      `<path d="M4 ${curve1Y1} Q 72 ${randomInt(4, 40)} 140 ${curve1Y2}" fill="none" stroke="rgba(37,99,235,0.22)" stroke-width="1.2"/>`,
      `<path d="M4 ${curve2Y1} Q 72 ${randomInt(4, 40)} 140 ${curve2Y2}" fill="none" stroke="rgba(15,45,107,0.16)" stroke-width="1"/>`,
      dots,
      glyphs,
      `</svg>`,
    ].join('');

    return {
      captchaToken,
      captchaSvg,
      expiresInSeconds: Math.floor(CAPTCHA_TTL_MS / 1000),
    };
  }

  verifyCaptcha(captchaToken: string, captchaCode: string) {
    if (!captchaToken || !captchaCode) {
      throw new BadRequestException('Vui lòng nhập mã xác thực Captcha');
    }

    const parts = captchaToken.split('.');
    if (parts.length !== 2) {
      throw new BadRequestException('Mã Captcha không hợp lệ');
    }

    const [payloadB64, providedSig] = parts;
    const expectedSig = this.signCaptchaPayload(payloadB64);

    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new BadRequestException('Mã Captcha không hợp lệ');
    }

    let parsed: { hash?: string; exp?: number; nonce?: string };
    try {
      parsed = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8'),
      );
    } catch {
      throw new BadRequestException('Mã Captcha không hợp lệ');
    }

    const now = Date.now();
    for (const [nonce, exp] of this.consumedCaptchaNonces.entries()) {
      if (exp <= now) {
        this.consumedCaptchaNonces.delete(nonce);
      }
    }

    if (!parsed.exp || parsed.exp < now) {
      throw new BadRequestException('Mã Captcha đã hết hạn, vui lòng làm mới');
    }

    if (!parsed.nonce || this.consumedCaptchaNonces.has(parsed.nonce)) {
      throw new BadRequestException(
        'Mã Captcha đã được sử dụng, vui lòng tải mã mới',
      );
    }

    const actualHash = this.hashCaptchaCode(captchaCode);
    if (!parsed.hash || actualHash !== parsed.hash) {
      throw new BadRequestException('Mã xác thực Captcha không đúng');
    }

    this.consumedCaptchaNonces.set(parsed.nonce, parsed.exp);
  }

  getGoogleConfig() {
    const clientId = this.getGoogleClientId();
    return {
      enabled: Boolean(clientId),
      clientId,
    };
  }

  async register(dto: RegisterDto) {
    this.verifyCaptcha(dto.captchaToken, dto.captchaCode);

    if (dto.role !== Role.STUDENT && dto.role !== Role.LECTURER) {
      throw new ForbiddenException(
        'Chỉ được đăng ký tài khoản Sinh viên hoặc Giảng viên',
      );
    }

    const email = dto.email.trim().toLowerCase();
    assertEmailMatchesRole(email, dto.role);

    const existing = await this.userRepo.findOne({
      where: [{ email }, { userCode: dto.userCode.trim() }],
    });
    if (existing) {
      throw new BadRequestException('Email hoặc Mã người dùng đã tồn tại');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const user = this.userRepo.create({
      fullName: dto.fullName.trim(),
      userCode: dto.userCode.trim(),
      email,
      password: hashedPassword,
      phone: dto.phone,
      role: dto.role,
    });
    const saved = await this.userRepo.save(user);
    const { password: _password, ...safeUser } = saved;

    return {
      message: 'Đăng ký thành công, bạn có thể đăng nhập ngay',
      user: safeUser,
    };
  }

  async login(dto: LoginDto) {
    this.verifyCaptcha(dto.captchaToken, dto.captchaCode);

    const login = dto.emailOrCode.trim();
    const normalizedEmail = login.toLowerCase();
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.password')
      .where('LOWER(u.email) = :normalizedEmail OR u.userCode = :userCode', {
        normalizedEmail,
        userCode: login,
      })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không đúng');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }
    if (login.includes('@')) {
      assertEmailMatchesRole(normalizedEmail, user.role);
    }

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không đúng');
    }

    const token = this.jwt.sign({ sub: user.id, role: user.role });
    const { password: _password, ...safeUser } = user;
    return { accessToken: token, user: safeUser };
  }

  private async verifyGoogleProfile(dto: GoogleAuthDto): Promise<GoogleProfile> {
    const expectedClientId = this.getGoogleClientId();

    if (dto.idToken) {
      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.idToken)}`,
      );
      if (!response.ok) {
        throw new UnauthorizedException('Xác thực Google Token thất bại');
      }
      const data = (await response.json()) as {
        aud?: string;
        email?: string;
        email_verified?: string | boolean;
        name?: string;
      };
      if (expectedClientId && data.aud !== expectedClientId) {
        throw new UnauthorizedException('Google Client ID không khớp');
      }
      const verified =
        data.email_verified === true || data.email_verified === 'true';
      if (!data.email || !verified) {
        throw new UnauthorizedException('Email Google chưa được xác minh');
      }
      return {
        email: data.email.trim().toLowerCase(),
        name: data.name?.trim() || data.email.split('@')[0],
        emailVerified: true,
      };
    }

    if (dto.accessToken) {
      if (expectedClientId) {
        const tokenInfoRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(dto.accessToken)}`,
        );
        if (!tokenInfoRes.ok) {
          throw new UnauthorizedException('Google Access Token không hợp lệ');
        }
        const tokenInfo = (await tokenInfoRes.json()) as { aud?: string };
        if (tokenInfo.aud && tokenInfo.aud !== expectedClientId) {
          throw new UnauthorizedException('Google Client ID không khớp');
        }
      }

      const userInfoRes = await fetch(
        'https://www.googleapis.com/oauth2/v3/userinfo',
        {
          headers: { Authorization: `Bearer ${dto.accessToken}` },
        },
      );
      if (!userInfoRes.ok) {
        throw new UnauthorizedException(
          'Không thể lấy thông tin tài khoản Google',
        );
      }
      const userInfo = (await userInfoRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      if (!userInfo.email || !userInfo.email_verified) {
        throw new UnauthorizedException('Email Google chưa được xác minh');
      }
      return {
        email: userInfo.email.trim().toLowerCase(),
        name: userInfo.name?.trim() || userInfo.email.split('@')[0],
        emailVerified: true,
      };
    }

    throw new BadRequestException('Thiếu thông tin xác thực Google');
  }

  async googleAuth(dto: GoogleAuthDto) {
    const profile = await this.verifyGoogleProfile(dto);
    const isStudentEmail = profile.email.endsWith('@st.qnu.edu.vn');
    const isLecturerEmail =
      profile.email.endsWith('@qnu.edu.vn') && !isStudentEmail;
    if (!isStudentEmail && !isLecturerEmail) {
      throw new BadRequestException(
        'Chỉ cho phép sử dụng email trường: Sinh viên (@st.qnu.edu.vn) hoặc Giảng viên (@qnu.edu.vn)',
      );
    }

    let user = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email: profile.email })
      .getOne();

    let isNewUser = false;

    if (!user) {
      const targetRole =
        dto.role === Role.LECTURER
          ? Role.LECTURER
          : dto.role === Role.STUDENT
            ? Role.STUDENT
            : isStudentEmail
              ? Role.STUDENT
              : Role.LECTURER;
      assertEmailMatchesRole(profile.email, targetRole);

      isNewUser = true;
      const generatedCode = `GG${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
      const randomPassword = await bcrypt.hash(
        randomBytes(24).toString('hex'),
        10,
      );

      user = this.userRepo.create({
        fullName: profile.name,
        userCode: generatedCode,
        email: profile.email,
        password: randomPassword,
        role: targetRole,
        isActive: true,
        isEmailVerified: profile.emailVerified,
      });
      user = await this.userRepo.save(user);
    } else {
      assertEmailMatchesRole(profile.email, user.role);
    }

    if (!user.isActive) {
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }

    const token = this.jwt.sign({ sub: user.id, role: user.role });
    const { password: _password, ...safeUser } = user;
    return { accessToken: token, user: safeUser, isNewUser };
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });
    if (!user) {
      return { message: 'Nếu email tồn tại, bạn sẽ nhận được hướng dẫn.' };
    }

    const token = randomBytes(3).toString('hex').toUpperCase();
    user.resetPasswordToken = token;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await this.userRepo.save(user);

    await this.mailService.sendPasswordResetEmail(user.email, token);
    return {
      message: 'Mã khôi phục đã được gửi vào Email của bạn!',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect(['u.resetPasswordToken', 'u.resetPasswordExpires'])
      .where('u.resetPasswordToken = :token', { token })
      .getOne();

    if (
      !user ||
      !user.resetPasswordExpires ||
      user.resetPasswordExpires < new Date()
    ) {
      throw new BadRequestException('Mã khôi phục không hợp lệ hoặc đã hết hạn');
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await this.userRepo.save(user);
    return { message: 'Đặt lại mật khẩu thành công' };
  }

  async changePassword(userId: string, oldPass: string, newPass: string) {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.password')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const isMatch = await bcrypt.compare(oldPass, user.password);
    if (!isMatch) {
      throw new BadRequestException('Mật khẩu cũ không đúng');
    }

    user.password = await bcrypt.hash(newPass, 10);
    await this.userRepo.save(user);
    return { message: 'Đổi mật khẩu thành công' };
  }
}
