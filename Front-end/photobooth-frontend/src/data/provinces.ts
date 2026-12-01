import i18n from '@/i18n';
import { isEnglishLang } from '@/i18n/backend-i18n';

// Định nghĩa kiểu dữ liệu đơn vị hành chính từ Open API Việt Nam (provinces.open-api.vn)
export interface ApiProvince {
  code: number;
  name: string;
  division_type?: string;
  codename?: string;
  phone_code?: number;
  districts?: ApiDistrict[];
}

export interface ApiDistrict {
  code: number;
  name: string;
  division_type?: string;
  codename?: string;
  province_code?: number;
  wards?: ApiWard[];
}

export interface ApiWard {
  code: number;
  name: string;
  division_type?: string;
  codename?: string;
  district_code?: number;
}

export interface TravelFeeResult {
  fee: number;
  feeLabel: string;
}

/**
 * Tính toán cước phí vận chuyển và điều động nhân sự kỹ thuật
 * Dựa trên Tỉnh/Thành phố và Quận/Huyện cụ thể
 */
export function calculateLocationTravelFee(provinceName: string, districtName?: string): TravelFeeResult {
  const isEn = isEnglishLang(i18n.language);
  const normProv = (provinceName || '').trim().toLowerCase();
  const normDist = (districtName || '').trim().toLowerCase();

  if (!normProv) {
    return {
      fee: 0,
      feeLabel: isEn
        ? 'Please select a Province / City to calculate travel fee'
        : 'Vui lòng chọn Tỉnh / Thành phố để tính phí di chuyển',
    };
  }

  // 1. Trụ sở TP. Hồ Chí Minh
  if (normProv.includes('hồ chí minh') || normProv.includes('hcm')) {
    // Các huyện ngoại thành xa
    const outerHcmDistricts = ['củ chi', 'cần giờ', 'hóc môn', 'bình chánh', 'nhà bè'];
    if (outerHcmDistricts.some((d) => normDist.includes(d))) {
      return {
        fee: 200000,
        feeLabel: isEn ? '+200,000 VND (Outer HCMC)' : '+200.000đ (Ngoại thành TP.HCM)',
      };
    }
    return {
      fee: 0,
      feeLabel: isEn ? 'Free shipping & setup within inner HCMC' : 'Miễn phí ship & lắp đặt nội thành',
    };
  }

  // 2. Các tỉnh lân cận miền Nam (Bình Dương, Đồng Nai, Long An, Bà Rịa - Vũng Tàu, Tây Ninh, Tiền Giang)
  const nearbyProvinces = [
    'bình dương', 'đồng nai', 'long an', 'bà rịa', 'vũng tàu', 'tây ninh', 'tiền giang'
  ];
  if (nearbyProvinces.some((k) => normProv.includes(k))) {
    return {
      fee: 500000,
      feeLabel: isEn ? '+500,000 VND (Nearby provinces)' : '+500.000đ (Tỉnh lân cận)',
    };
  }

  // 3. Hà Nội và các tỉnh Miền Bắc / Bắc Trung Bộ
  const northProvinces = [
    'hà nội', 'hải phòng', 'quảng ninh', 'bắc ninh', 'hà nam', 'hải dương', 'hưng yên',
    'nam định', 'ninh bình', 'thái bình', 'vĩnh phúc', 'thanh hóa', 'nghệ an', 'hà tĩnh',
    'hà giang', 'cao bằng', 'bắc kạn', 'tuyên quang', 'lào cai', 'yên bái', 'thái nguyên',
    'lạng sơn', 'bắc giang', 'phú thọ', 'điện biên', 'lai châu', 'sơn la', 'hòa bình'
  ];
  if (northProvinces.some((k) => normProv.includes(k))) {
    return {
      fee: 1500000,
      feeLabel: isEn ? '+1,500,000 VND (Northern Vietnam & Hanoi)' : '+1.500.000đ (Khu vực Miền Bắc & Hà Nội)',
    };
  }

  // 4. Các tỉnh Miền Trung, Tây Nguyên & Miền Tây còn lại
  return {
    fee: 1000000,
    feeLabel: isEn ? '+1,000,000 VND (Central & Mekong Delta)' : '+1.000.000đ (Miền Trung & Miền Tây)',
  };
}

// Danh mục mẫu dự phòng nhanh (Fallback offline khi chưa tải xong API)
export const FALLBACK_PROVINCES: ApiProvince[] = [
  { code: 79, name: 'Thành phố Hồ Chí Minh' },
  { code: 74, name: 'Tỉnh Bình Dương' },
  { code: 75, name: 'Tỉnh Đồng Nai' },
  { code: 80, name: 'Tỉnh Long An' },
  { code: 77, name: 'Tỉnh Bà Rịa - Vũng Tàu' },
  { code: 1, name: 'Thành phố Hà Nội' },
  { code: 48, name: 'Thành phố Đà Nẵng' },
  { code: 92, name: 'Thành phố Cần Thơ' },
  { code: 56, name: 'Tỉnh Khánh Hòa' },
  { code: 68, name: 'Tỉnh Lâm Đồng' },
];

export const FALLBACK_DISTRICTS_HCM: ApiDistrict[] = [
  { code: 760, name: 'Quận 1' },
  { code: 769, name: 'Thành phố Thủ Đức' },
  { code: 770, name: 'Quận 3' },
  { code: 771, name: 'Quận 10' },
  { code: 772, name: 'Quận 11' },
  { code: 773, name: 'Quận 4' },
  { code: 774, name: 'Quận 5' },
  { code: 775, name: 'Quận 6' },
  { code: 776, name: 'Quận 8' },
  { code: 777, name: 'Quận Bình Thạnh' },
  { code: 778, name: 'Quận Tân Bình' },
  { code: 783, name: 'Huyện Củ Chi' },
  { code: 784, name: 'Huyện Hóc Môn' },
  { code: 785, name: 'Huyện Bình Chánh' },
  { code: 786, name: 'Huyện Nhà Bè' },
  { code: 787, name: 'Huyện Cần Giờ' },
];
