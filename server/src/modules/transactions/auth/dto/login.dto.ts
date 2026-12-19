import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength, ValidateBy } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    description: 'Username used to sign in',
    example: 'admin',
  })
  @IsString()
  @MaxLength(255)
  username!: string;

  @ApiProperty({
    description: 'User password',
    minLength: 1,
    maxLength: 72,
    example: 'your-password',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  // C11: bcrypt reads at most 72 BYTES, the same limit as user creation.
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
}
