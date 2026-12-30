import i18n from '@/shared/i18n';
import { formatCurrency, isEnglishLang } from '@/shared/i18n/backend-i18n';
import type { TravelFeeZoneConfig } from '@/features/booking/api/booking.api';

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
  zoneCode?: string | null;
  zoneName?: string | null;
}

/**
 * Tính phí vận chuyển & kỹ thuật viên động từ danh sách Travel Zones do Admin cấu hình.
 * Nếu chưa tải được cấu hình động (offline), tự động fallback về bộ quy tắc mặc định.
 */
export function calculateLocationTravelFee(
  provinceName: string,
  districtName?: string,
  travelZones?: TravelFeeZoneConfig[],
): TravelFeeResult {
  const isEn = isEnglishLang(i18n.language);
  const normProv = (provinceName || '').trim().toLowerCase();
  const normDist = (districtName || '').trim().toLowerCase();

  if (!normProv) {
    return {
      fee: 0,
      zoneCode: null,
      zoneName: null,
      feeLabel: isEn
        ? 'Please select a Province / City to calculate travel fee'
        : 'Vui lòng chọn Tỉnh / Thành phố để tính phí di chuyển',
    };
  }

  if (Array.isArray(travelZones) && travelZones.length > 0) {
    const orderedZones = [...travelZones]
      .filter((z) => z.is_active)
      .sort((a, b) => a.priority - b.priority || a.sort_order - b.sort_order);

    for (const zone of orderedZones) {
      let matched = false;
      if (zone.match_type === 'city_and_district') {
        const cityMatched =
          zone.provinces.length === 0 ||
          zone.provinces.some((p) => normProv.includes(p));
        const districtMatched =
          zone.districts.length > 0 &&
          zone.districts.some((d) => normDist.includes(d));
        matched = cityMatched && districtMatched;
      } else if (zone.match_type === 'city_only') {
        matched = zone.provinces.some(
          (p) => normProv.includes(p) || normDist.includes(p),
        );
      } else if (zone.match_type === 'fallback') {
        matched = Boolean(normProv);
      }

      if (matched) {
        const fee = zone.is_free ? 0 : Math.max(0, Number(zone.fee || 0));
        const displayName = isEn ? zone.name_en || zone.name : zone.name;
        const feeLabel =
          fee === 0
            ? isEn
              ? `Free delivery & setup (${displayName})`
              : `Miễn phí ship & lắp đặt (${displayName})`
            : `+${formatCurrency(fee, isEn)} (${displayName})`;
        return {
          fee,
          feeLabel,
          zoneCode: zone.code || zone.id,
          zoneName: displayName,
        };
      }
    }

    return {
      fee: 0,
      zoneCode: null,
      zoneName: null,
      feeLabel: isEn ? 'Free delivery & setup' : 'Miễn phí ship & lắp đặt',
    };
  }

  // Fallback offline khi chưa tải xong bảng giá từ API
  if (normProv.includes('hồ chí minh') || normProv.includes('hcm')) {
    const outerHcmDistricts = ['củ chi', 'cần giờ', 'hóc môn', 'bình chánh', 'nhà bè'];
    if (outerHcmDistricts.some((d) => normDist.includes(d))) {
      return {
        fee: 200000,
        zoneCode: 'TRAVEL_HCM_OUTER',
        zoneName: isEn ? 'Outer Ho Chi Minh City' : 'Ngoại thành TP.HCM',
        feeLabel: isEn ? '+200,000 VND (Outer HCMC)' : '+200.000đ (Ngoại thành TP.HCM)',
      };
    }
    return {
      fee: 0,
      zoneCode: 'TRAVEL_HCM_INNER',
      zoneName: isEn ? 'Inner Ho Chi Minh City' : 'Nội thành TP.HCM',
      feeLabel: isEn ? 'Free shipping & setup within inner HCMC' : 'Miễn phí ship & lắp đặt nội thành',
    };
  }

  const nearbyProvinces = [
    'bình dương', 'đồng nai', 'long an', 'bà rịa', 'vũng tàu', 'tây ninh', 'tiền giang',
  ];
  if (nearbyProvinces.some((k) => normProv.includes(k))) {
    return {
      fee: 500000,
      zoneCode: 'TRAVEL_NEARBY_SOUTH',
      zoneName: isEn ? 'Nearby Southern Province' : 'Tỉnh lân cận miền Nam',
      feeLabel: isEn ? '+500,000 VND (Nearby provinces)' : '+500.000đ (Tỉnh lân cận)',
    };
  }

  const northProvinces = [
    'hà nội', 'hải phòng', 'quảng ninh', 'bắc ninh', 'hà nam', 'hải dương', 'hưng yên',
    'nam định', 'ninh bình', 'thái bình', 'vĩnh phúc', 'thanh hóa', 'nghệ an', 'hà tĩnh',
    'hà giang', 'cao bằng', 'bắc kạn', 'tuyên quang', 'lào cai', 'yên bái', 'thái nguyên',
    'lạng sơn', 'bắc giang', 'phú thọ', 'điện biên', 'lai châu', 'sơn la', 'hòa bình',
  ];
  if (northProvinces.some((k) => normProv.includes(k))) {
    return {
      fee: 1500000,
      zoneCode: 'TRAVEL_NORTH',
      zoneName: isEn ? 'Northern Region & Hanoi' : 'Khu vực Miền Bắc & Hà Nội',
      feeLabel: isEn ? '+1,500,000 VND (Northern Vietnam & Hanoi)' : '+1.500.000đ (Khu vực Miền Bắc & Hà Nội)',
    };
  }

  return {
    fee: 1000000,
    zoneCode: 'TRAVEL_OTHER_PROVINCES',
    zoneName: isEn ? 'Central, Highlands & Mekong Delta' : 'Miền Trung, Tây Nguyên & Miền Tây',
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
