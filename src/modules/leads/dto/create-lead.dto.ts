import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  Matches,
  MinLength,
} from 'class-validator';

export class CreateLeadDto {
  @ApiProperty({
    example: 'John Tan',
    description: 'Lead full name',
    maxLength: 255,
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    example: 'john@example.com',
    description: 'Lead email address',
    maxLength: 320,
  })
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(320)
  email: string;

  @ApiProperty({
    example: '+6285123123123',
    description:
      'Lead phone number (e.g., +1 (556) 534-5827, +6285123123123, 085123123123)',
    minLength: 8,
    maxLength: 20,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  @Matches(/^[\+]?[0-9\s\-\(\)]+$/, {
    message:
      'phone must be a valid phone number (e.g., +1 (556) 534-5827, +6285123123123, 085123123123)',
  })
  phone: string;

  @ApiProperty({
    example: 'website',
    description: 'Lead source (website, referral, etc.)',
    maxLength: 100,
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  source: string;

  @ApiProperty({
    example: 'salesperson_1',
    description: 'Assigned salesperson ID',
    maxLength: 100,
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  assigned_to: string;
}
