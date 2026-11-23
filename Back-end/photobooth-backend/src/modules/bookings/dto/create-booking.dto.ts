import {
  IsArray,
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

export class CreateBookingDto {
  @IsNotEmpty({ message: 'Thời gian bắt đầu không được để trống' })
  @IsDateString({}, { message: 'Thời gian bắt đầu phải là ISO datetime hợp lệ' })
  start_at: string;

  @IsNotEmpty({ message: 'Thời gian kết thúc không được để trống' })
  @IsDateString({}, { message: 'Thời gian kết thúc phải là ISO datetime hợp lệ' })
  end_at: string;

  @IsNotEmpty({ message: 'Loại sự kiện không được để trống (vd: Đám cưới, Sinh nhật, Tiệc công ty)' })
  @IsString()
  event_type: string;

  @IsOptional()
  @IsString()
  add_on?: string;

  @IsNotEmpty({ message: 'Địa chỉ tổ chức sự kiện không được để trống' })
  @IsString()
  address: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsNotEmpty({ message: 'Họ tên người liên hệ không được để trống' })
  @IsString()
  contact_name: string;

  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  @Matches(/^[0-9+]{9,15}$/, { message: 'Số điện thoại không hợp lệ' })
  phone: string;

  @IsNotEmpty({ message: 'Email không được để trống' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  email: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  frame_ids?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  addon_ids?: string[];

  @IsOptional()
  @IsDateString()
  due_at?: string;
}
