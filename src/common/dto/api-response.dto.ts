import { ApiProperty } from '@nestjs/swagger';

export class ApiResponseDto<T> {
  @ApiProperty({
    example: true,
    description: 'Indicates if the request was successful',
  })
  success: boolean;

  @ApiProperty({
    example: 'Operation completed successfully',
    description: 'Human-readable message',
  })
  message: string;

  data: T;

  constructor(data: T, message: string = 'Operation completed successfully') {
    this.success = true;
    this.message = message;
    this.data = data;
  }
}
