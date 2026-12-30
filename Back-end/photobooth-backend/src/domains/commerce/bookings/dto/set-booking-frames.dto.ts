import { ArrayUnique, IsArray, IsDateString, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SetBookingFramesDto {
  @ApiProperty({
    description: 'Danh sách UUID của các frame gắn cho ca booking (theo thứ tự hiển thị)',
    type: [String],
  })
  @IsArray({ message: 'frame_ids phải là một mảng' })
  @ArrayUnique({ message: 'Danh sách frame_ids không được chứa phần tử trùng lặp' })
  @IsUUID('4', { each: true, message: 'Mỗi frame_id phải là UUID hợp lệ' })
  frame_ids: string[];

  @ApiPropertyOptional({ description: 'Hạn chốt frame (ISO datetime)' })
  @IsOptional()
  @IsDateString({}, { message: 'due_at phải là ISO datetime hợp lệ' })
  due_at?: string;
}

export class AddBookingFrameDto {
  @ApiProperty({ description: 'UUID của frame cần gắn thêm vào booking' })
  @IsUUID('4', { message: 'frame_id phải là UUID hợp lệ' })
  frame_id: string;

  @ApiPropertyOptional({ description: 'Hạn chốt frame (ISO datetime)' })
  @IsOptional()
  @IsDateString({}, { message: 'due_at phải là ISO datetime hợp lệ' })
  due_at?: string;
}
