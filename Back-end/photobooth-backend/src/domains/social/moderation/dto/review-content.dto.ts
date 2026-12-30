import { IsIn, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

export class ReviewContentDto {
  @IsIn(['approved', 'rejected'])
  decision: 'approved' | 'rejected';

  @ValidateIf((dto: ReviewContentDto) => dto.decision === 'rejected')
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  reason?: string;
}
