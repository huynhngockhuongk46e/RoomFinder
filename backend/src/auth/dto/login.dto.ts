import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsNotEmpty({ message: 'Email/Mã không được để trống' })
  emailOrCode: string;

  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'Thiếu phiên xác thực Captcha' })
  captchaToken: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã xác thực Captcha' })
  captchaCode: string;
}
