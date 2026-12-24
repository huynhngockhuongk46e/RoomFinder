import { IsIn, IsOptional, IsString } from 'class-validator';
import { Role } from '../../common/enums/role.enum.js';

export class GoogleAuthDto {
  @IsOptional()
  @IsString()
  idToken?: string;

  @IsOptional()
  @IsString()
  accessToken?: string;

  @IsOptional()
  @IsIn([Role.STUDENT, Role.LECTURER], {
    message: 'Vai trò chỉ có thể là Sinh viên hoặc Giảng viên',
  })
  role?: Role.STUDENT | Role.LECTURER;
}
