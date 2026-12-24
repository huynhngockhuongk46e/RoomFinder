import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum.js';

export class RegisterDto {
  @IsNotEmpty({ message: 'Họ tên không được để trống' })
  fullName: string;

  @IsNotEmpty({ message: 'Mã sinh viên/giảng viên không được để trống' })
  userCode: string;

  @IsEmail({}, { message: 'Email không hợp lệ' })
  @Matches(/^[^@\s]+@(st\.)?qnu\.edu\.vn$/i, {
    message:
      'Chỉ chấp nhận email trường: Sinh viên (@st.qnu.edu.vn) hoặc Giảng viên (@qnu.edu.vn)',
  })
  email: string;

  @MinLength(6, { message: 'Mật khẩu phải từ 6 ký tự' })
  password: string;

  @IsOptional()
  phone?: string;

  @IsIn([Role.STUDENT, Role.LECTURER], {
    message: 'Chỉ được đăng ký tài khoản Sinh viên hoặc Giảng viên',
  })
  role: Role;

  @IsString()
  @IsNotEmpty({ message: 'Thiếu phiên xác thực Captcha' })
  captchaToken: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã xác thực Captcha' })
  captchaCode: string;
}
