import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { ChatMode, HandoffCategory } from '../entities/chat-session.entity';

export enum ChatPoseStyle {
  VUI_VE = 'vui_ve',
  NGHIEM_TUC = 'nghiem_tuc',
  NANG_DONG = 'nang_dong',
  TINH_CAM = 'tinh_cam',
  GEN_Z = 'gen_z',
  COOL_NGAC = 'cool_ngau',
}

export class ChatHistoryItemDto {
  @ApiProperty({ enum: ['user', 'assistant', 'system', 'admin'] })
  @IsEnum(['user', 'assistant', 'system', 'admin'])
  role: 'user' | 'assistant' | 'system' | 'admin';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  content: string;
}

export class CreateChatSessionDto {
  @ApiPropertyOptional({ description: 'Tiêu đề cuộc trò chuyện', example: 'Gợi ý chụp 4 người' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: 'ID đơn booking liên quan nếu có' })
  @IsOptional()
  @IsString()
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Ngôn ngữ hiển thị (vi | en)' })
  @IsOptional()
  @IsString()
  language?: string;
}

export class SendChatMessageDto {
  @ApiProperty({ description: 'Câu hỏi hoặc yêu cầu của người dùng', example: 'Gợi ý cho mình pose chụp 4 người với frame 4x2 vui vẻ' })
  @IsString()
  @IsNotEmpty()
  message: string;

  @ApiPropertyOptional({ description: 'ID của phiên trò chuyện (nếu có)' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'ID của Frame đang chọn (nếu có)' })
  @IsOptional()
  @IsString()
  frameId?: string;

  @ApiPropertyOptional({ description: 'ID của Booking liên quan nếu có' })
  @IsOptional()
  @IsString()
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Số lượng người chụp', default: 1, minimum: 1, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  memberCount?: number;

  @ApiPropertyOptional({ enum: ChatPoseStyle, description: 'Phong cách mong muốn' })
  @IsOptional()
  @IsEnum(ChatPoseStyle)
  style?: ChatPoseStyle;

  @ApiPropertyOptional({ description: 'Chủ đề / Sự kiện (sinh nhật, tốt nghiệp, couple...)', example: 'kỷ niệm tốt nghiệp' })
  @IsOptional()
  @IsString()
  theme?: string;

  @ApiPropertyOptional({ description: 'Ngôn ngữ phản hồi mong muốn (vi | en)' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ type: [ChatHistoryItemDto], description: 'Lịch sử hội thoại trước đó để model nắm ngữ cảnh' })
  @IsOptional()
  @IsArray()
  history?: ChatHistoryItemDto[];
}

export class RequestHandoffDto {
  @ApiPropertyOptional({ enum: HandoffCategory, description: 'Chuyên mục cần hỗ trợ' })
  @IsOptional()
  @IsEnum(HandoffCategory)
  category?: HandoffCategory;

  @ApiPropertyOptional({ description: 'Lý do hoặc ghi chú của khách' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'ID đơn đặt lịch liên quan nếu có' })
  @IsOptional()
  @IsString()
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Ngôn ngữ phản hồi mong muốn (vi | en)' })
  @IsOptional()
  @IsString()
  language?: string;
}

export class AdminSendMessageDto {
  @ApiProperty({ description: 'Nội dung tin nhắn của Admin' })
  @IsString()
  @IsNotEmpty()
  message: string;
}

export class AdminChatFilterDto {
  @ApiPropertyOptional({ enum: ChatMode })
  @IsOptional()
  @IsEnum(ChatMode)
  mode?: ChatMode;

  @ApiPropertyOptional({ description: 'Lọc theo người nhận: "me" | "all" | "unassigned"' })
  @IsOptional()
  @IsString()
  assigned?: string;

  @ApiPropertyOptional({ description: 'Lọc theo chuyên mục' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên khách, email hoặc tin nhắn' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 30;
}
