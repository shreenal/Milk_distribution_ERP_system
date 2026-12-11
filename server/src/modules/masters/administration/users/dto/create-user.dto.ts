import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateBy,
} from 'class-validator';

export class CreateUserDto {
  @IsInt()
  role_id!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(50)
  username!: string;

  @IsEmail()
  @MaxLength(100)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  // L-6: bcrypt silently ignores everything past 72 BYTES (multi-byte characters count more).
  @ValidateBy({
    name: 'passwordMaxBytes',
    validator: {
      validate: (v: unknown): boolean =>
        typeof v !== 'string' || Buffer.byteLength(v, 'utf8') <= 72,
      defaultMessage: (): string =>
        'password must be at most 72 bytes (bcrypt limit)',
    },
  })
  password!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  first_name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  last_name!: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
