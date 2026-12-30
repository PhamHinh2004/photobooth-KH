import { Injectable } from '@nestjs/common';
import { HandoffCategory } from '../entities/chat-session.entity';
import { RequestLang } from '../../../../core/utils/request-lang.util';

export function normalizeVietnamese(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export interface HandoffDetectionResult {
  category: HandoffCategory | 'explicit';
  reason: string;
  isExplicit: boolean;
}

@Injectable()
export class HandoffDetectorService {
  private readonly rules: Array<{
    category: HandoffCategory | 'explicit';
    isExplicit: boolean;
    patterns: RegExp[];
    defaultReason: string;
    defaultReasonEn: string;
  }> = [
    {
      category: 'explicit',
      isExplicit: true,
      patterns: [
        /\b(gap|noi chuyen voi|lien he)\s+(admin|nhan vien|nguoi that|tu van vien|ho tro vien)\b/i,
        /\b(cho (minh|em|toi)\s+(gap|noi chuyen)\s+(admin|nhan vien|nguoi that))\b/i,
        /\b(can (gap|ho tro boi)\s+(admin|nhan vien|nguoi that))\b/i,
        /\b(chat voi admin)\b/i,
        /\b(talk|speak|chat|connect)\s+(to|with)\s+(an?\s+)?(admin|human|agent|staff|support|representative)\b/i,
      ],
      defaultReason: 'Khách hàng yêu cầu gặp trực tiếp nhân viên / admin',
      defaultReasonEn: 'Customer requested direct support from staff / admin',
    },
    {
      category: HandoffCategory.REFUND,
      isExplicit: false,
      patterns: [
        /\b(hoan tien|tra lai tien|refund|lay lai tien|doi lai tien|hoan coc|tra coc|money back|chargeback)\b/i,
      ],
      defaultReason: 'Yêu cầu hoàn tiền hoặc xử lý tiền cọc',
      defaultReasonEn: 'Refund or deposit handling request',
    },
    {
      category: HandoffCategory.PAYMENT,
      isExplicit: false,
      patterns: [
        /\b(bi tru tien|tru 2 lan|chuyen khoan loi|loi thanh toan|thanh toan loi|chua nhan duoc tien|quet ma khong duoc|momo loi|payos loi)\b/i,
        /\b(thanh toan roi ma|da chuyen tien nhung|chuyen tien chua nhan)\b/i,
        /\b(payment failed|payment error|charged twice|double charge|bank transfer issue|qr not working|paid but)\b/i,
      ],
      defaultReason: 'Sự cố liên quan đến giao dịch thanh toán',
      defaultReasonEn: 'Payment transaction issue',
    },
    {
      category: HandoffCategory.BOOKING,
      isExplicit: false,
      patterns: [
        /\b(huy lich|doi lich|doi gio|doi ngay|huy booking|doi ca chup|huy ca chup|doi phong chup|huy don|chinh sua lich)\b/i,
        /\b(booking cua toi|don dat cua toi|lich dat cua toi)\b/i,
        /\b(cancel booking|reschedule|change booking|modify booking|my booking|change time slot)\b/i,
      ],
      defaultReason: 'Yêu cầu thay đổi, hủy hoặc tra cứu đơn đặt lịch',
      defaultReasonEn: 'Booking modification, cancellation, or lookup request',
    },
    {
      category: HandoffCategory.COMPLAINT,
      isExplicit: false,
      patterns: [
        /\b(khieu nai|phan nan|to cao|thai do|phuc vu kem|chat luong kem|dich vu te|that vong)\b/i,
        /\b(complaint|complain|terrible service|poor quality|disappointed|bad experience)\b/i,
      ],
      defaultReason: 'Phản ánh chất lượng dịch vụ hoặc khiếu nại',
      defaultReasonEn: 'Service quality feedback or complaint',
    },
  ];

  /**
   * Phát hiện xem nội dung tin nhắn có cần chuyển giao cho Admin xử lý hay không
   */
  detect(content: string, lang: RequestLang = 'vi'): HandoffDetectionResult | null {
    if (!content || typeof content !== 'string') return null;
    const normalized = normalizeVietnamese(content);

    for (const rule of this.rules) {
      for (const pattern of rule.patterns) {
        if (pattern.test(normalized)) {
          return {
            category: rule.category,
            reason: lang === 'en' ? rule.defaultReasonEn : rule.defaultReason,
            isExplicit: rule.isExplicit,
          };
        }
      }
    }

    return null;
  }
}

