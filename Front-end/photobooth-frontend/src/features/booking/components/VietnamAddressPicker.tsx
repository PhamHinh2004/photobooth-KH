import React, { useEffect, useState, useMemo, useRef } from 'react'
import { Spin } from 'antd'
import { Building2, MapPin, Navigation, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatCurrency, isEnglishLang } from '@/shared/i18n/backend-i18n'
import {
  type ApiProvince,
  type ApiDistrict,
  type ApiWard,
  calculateLocationTravelFee,
  FALLBACK_PROVINCES,
  FALLBACK_DISTRICTS_HCM,
} from '@/features/booking/data/provinces'

import type { TravelFeeZoneConfig } from '@/features/booking/api/booking.api'

export interface VietnamAddressData {
  province: string
  district: string
  ward: string
  detailAddress: string
  fullAddress: string
  fee: number
  feeLabel: string
  zoneCode?: string | null
  zoneName?: string | null
}

interface VietnamAddressPickerProps {
  value: {
    province: string
    district: string
    ward: string
    detailAddress: string
  }
  onChange: (data: VietnamAddressData) => void
  travelZones?: TravelFeeZoneConfig[]
  errors?: {
    province?: string
    district?: string
    detailAddress?: string
  }
  onFieldBlur?: (field: 'province' | 'district' | 'detailAddress') => void
}

const QUICK_PROVINCES = [
  { code: 79, labelKey: 'bookingFull.addressPicker.quickHcm', name: 'Thành phố Hồ Chí Minh' },
  { code: 1, labelKey: 'bookingFull.addressPicker.quickHanoi', name: 'Thành phố Hà Nội' },
  { code: 74, labelKey: 'bookingFull.addressPicker.quickBinhDuong', name: 'Tỉnh Bình Dương' },
  { code: 75, labelKey: 'bookingFull.addressPicker.quickDongNai', name: 'Tỉnh Đồng Nai' },
  { code: 48, labelKey: 'bookingFull.addressPicker.quickDaNang', name: 'Thành phố Đà Nẵng' },
]

export const VietnamAddressPicker: React.FC<VietnamAddressPickerProps> = ({
  value,
  onChange,
  travelZones,
  errors,
  onFieldBlur,
}) => {
  const { t, i18n } = useTranslation()
  const isEn = isEnglishLang(i18n.language)
  const [provinces, setProvinces] = useState<ApiProvince[]>([])
  const [districts, setDistricts] = useState<ApiDistrict[]>([])
  const [wards, setWards] = useState<ApiWard[]>([])

  const [loadingProvinces, setLoadingProvinces] = useState<boolean>(true)
  const [loadingDistricts, setLoadingDistricts] = useState<boolean>(false)
  const [loadingWards, setLoadingWards] = useState<boolean>(false)

  const [selectedProvinceCode, setSelectedProvinceCode] = useState<number | null>(null)
  const [selectedDistrictCode, setSelectedDistrictCode] = useState<number | null>(null)
  const [selectedWardCode, setSelectedWardCode] = useState<number | null>(null)

  const valueRef = useRef(value)
  useEffect(() => {
    valueRef.current = value
  }, [value])

  // 1. Fetch Provinces từ Open API
  useEffect(() => {
    let isMounted = true

    fetch('https://provinces.open-api.vn/api/p/')
      .then((res) => {
        if (!res.ok) throw new Error('Network error: ' + res.status)
        return res.json()
      })
      .then((data: ApiProvince[]) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setProvinces(data)
          if (valueRef.current.province) {
            const match = data.find((p) => p.name === valueRef.current.province)
            if (match) setSelectedProvinceCode(match.code)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Provinces, sử dụng danh mục fallback:', err)
        if (isMounted) {
          setProvinces(FALLBACK_PROVINCES)
          if (valueRef.current.province) {
            const match = FALLBACK_PROVINCES.find((p) => p.name === valueRef.current.province)
            if (match) setSelectedProvinceCode(match.code)
          }
        }
      })
      .finally(() => {
        if (isMounted) setLoadingProvinces(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  // 2. Fetch Districts khi selectedProvinceCode thay đổi
  useEffect(() => {
    if (!selectedProvinceCode) return

    let isMounted = true

    fetch(`https://provinces.open-api.vn/api/p/${selectedProvinceCode}?depth=2`)
      .then((res) => {
        if (!res.ok) throw new Error('Districts error: ' + res.status)
        return res.json()
      })
      .then((data: { districts: ApiDistrict[] }) => {
        if (isMounted && data && Array.isArray(data.districts)) {
          setDistricts(data.districts)
          if (valueRef.current.district) {
            const matchDist = data.districts.find((d) => d.name === valueRef.current.district)
            setSelectedDistrictCode(matchDist ? matchDist.code : null)
          } else {
            setSelectedDistrictCode(null)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Districts:', err)
        if (isMounted) {
          setDistricts(selectedProvinceCode === 79 ? FALLBACK_DISTRICTS_HCM : [])
          setSelectedDistrictCode(null)
        }
      })
      .finally(() => {
        if (isMounted) setLoadingDistricts(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedProvinceCode])

  // 3. Fetch Wards khi selectedDistrictCode thay đổi
  useEffect(() => {
    if (!selectedDistrictCode) return

    let isMounted = true

    fetch(`https://provinces.open-api.vn/api/d/${selectedDistrictCode}?depth=2`)
      .then((res) => {
        if (!res.ok) throw new Error('Wards error: ' + res.status)
        return res.json()
      })
      .then((data: { wards: ApiWard[] }) => {
        if (isMounted && data && Array.isArray(data.wards)) {
          setWards(data.wards)
          if (valueRef.current.ward) {
            const matchWard = data.wards.find((w) => w.name === valueRef.current.ward)
            setSelectedWardCode(matchWard ? matchWard.code : null)
          } else {
            setSelectedWardCode(null)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Wards:', err)
        if (isMounted) {
          setWards([])
          setSelectedWardCode(null)
        }
      })
      .finally(() => {
        if (isMounted) setLoadingWards(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedDistrictCode])

  const travelFee = useMemo(() => {
    return calculateLocationTravelFee(value.province, value.district, travelZones)
  }, [value.province, value.district, travelZones, i18n.language])

  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    if (!value.province) return
    const full = [value.detailAddress, value.ward, value.district, value.province]
      .filter(Boolean)
      .join(', ')
    onChangeRef.current({
      province: value.province,
      district: value.district,
      ward: value.ward,
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: travelFee.fee,
      feeLabel: travelFee.feeLabel,
      zoneCode: travelFee.zoneCode,
      zoneName: travelFee.zoneName,
    })
  }, [travelFee.fee, travelFee.feeLabel, travelFee.zoneCode, travelFee.zoneName])

  const selectProvinceByCode = (code: number | null) => {
    setSelectedProvinceCode(code)
    setSelectedDistrictCode(null)
    setSelectedWardCode(null)
    setDistricts([])
    setWards([])
    setLoadingDistricts(Boolean(code))
    setLoadingWards(false)

    if (!code) {
      const feeInfo = calculateLocationTravelFee('', '', travelZones)
      onChange({
        province: '',
        district: '',
        ward: '',
        detailAddress: value.detailAddress,
        fullAddress: value.detailAddress.trim(),
        fee: feeInfo.fee,
        feeLabel: feeInfo.feeLabel,
        zoneCode: feeInfo.zoneCode,
        zoneName: feeInfo.zoneName,
      })
      return
    }

    const provinceObj =
      provinces.find((p) => p.code === code) ||
      FALLBACK_PROVINCES.find((p) => p.code === code) ||
      QUICK_PROVINCES.find((p) => p.code === code)
    const newProvinceName = provinceObj ? provinceObj.name : ''

    const feeInfo = calculateLocationTravelFee(newProvinceName, '', travelZones)
    const full = [value.detailAddress, newProvinceName].filter(Boolean).join(', ')

    onChange({
      province: newProvinceName,
      district: '',
      ward: '',
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: feeInfo.fee,
      feeLabel: feeInfo.feeLabel,
      zoneCode: feeInfo.zoneCode,
      zoneName: feeInfo.zoneName,
    })
  }

  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const raw = e.target.value
    selectProvinceByCode(raw ? Number(raw) : null)
  }

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const raw = e.target.value
    const code = raw ? Number(raw) : null
    setSelectedDistrictCode(code)
    setSelectedWardCode(null)
    setWards([])
    setLoadingWards(Boolean(code))

    const districtObj = districts.find((d) => d.code === code)
    const newDistrictName = districtObj ? districtObj.name : ''
    const feeInfo = calculateLocationTravelFee(value.province, newDistrictName, travelZones)
    const full = [value.detailAddress, newDistrictName, value.province].filter(Boolean).join(', ')

    onChange({
      province: value.province,
      district: newDistrictName,
      ward: '',
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: feeInfo.fee,
      feeLabel: feeInfo.feeLabel,
      zoneCode: feeInfo.zoneCode,
      zoneName: feeInfo.zoneName,
    })
  }

  const handleWardChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const raw = e.target.value
    const code = raw ? Number(raw) : null
    setSelectedWardCode(code)

    const wardObj = wards.find((w) => w.code === code)
    const newWardName = wardObj ? wardObj.name : ''
    const full = [value.detailAddress, newWardName, value.district, value.province]
      .filter(Boolean)
      .join(', ')

    onChange({
      province: value.province,
      district: value.district,
      ward: newWardName,
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: travelFee.fee,
      feeLabel: travelFee.feeLabel,
      zoneCode: travelFee.zoneCode,
      zoneName: travelFee.zoneName,
    })
  }

  const handleDetailAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const detail = e.target.value
    const full = [detail, value.ward, value.district, value.province].filter(Boolean).join(', ')

    onChange({
      province: value.province,
      district: value.district,
      ward: value.ward,
      detailAddress: detail,
      fullAddress: full,
      fee: travelFee.fee,
      feeLabel: travelFee.feeLabel,
    })
  }

  const previewAddress = [value.detailAddress, value.ward, value.district, value.province]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="space-y-4 font-body">
      {/* Chọn nhanh tỉnh/thành phố phổ biến */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
          {t('bookingFull.addressPicker.quickSelect')}
        </span>
        {QUICK_PROVINCES.map((qp) => {
          const isActive =
            selectedProvinceCode === qp.code ||
            value.province.toLowerCase() === qp.name.toLowerCase()
          return (
            <button
              key={qp.code}
              type="button"
              onClick={() => selectProvinceByCode(qp.code)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                isActive
                  ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-purple-300 hover:bg-purple-50/60'
              }`}
            >
              {t(qp.labelKey)}
            </button>
          )
        })}
      </div>

      {/* 3 Cột: Tỉnh/Thành -> Quận/Huyện -> Phường/Xã */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* 1. Tỉnh / Thành phố */}
        <div>
          <label
            htmlFor="booking-province"
            className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between"
          >
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-purple-600" />
              {t('bookingFull.addressPicker.provinceLabel')} <span className="text-rose-500">*</span>
            </span>
            {loadingProvinces && <Spin size="small" />}
          </label>
          <select
            id="booking-province"
            value={selectedProvinceCode || ''}
            onChange={handleProvinceChange}
            onBlur={() => onFieldBlur?.('province')}
            disabled={loadingProvinces}
            aria-invalid={Boolean(errors?.province)}
            className={`w-full rounded-2xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 ${
              errors?.province
                ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
                : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
            }`}
          >
            <option value="">{t('bookingFull.addressPicker.provincePlaceholder')}</option>
            {provinces.map((prov) => (
              <option key={prov.code} value={prov.code}>
                {prov.name}
              </option>
            ))}
          </select>
          {errors?.province && (
            <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.province}</p>
          )}
        </div>

        {/* 2. Quận / Huyện / Thị xã */}
        <div>
          <label
            htmlFor="booking-district"
            className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-purple-600" />
              {t('bookingFull.addressPicker.districtLabel')} <span className="text-rose-500">*</span>
            </span>
            {loadingDistricts && <Spin size="small" />}
          </label>
          <select
            id="booking-district"
            value={selectedDistrictCode || ''}
            onChange={handleDistrictChange}
            onBlur={() => onFieldBlur?.('district')}
            disabled={!selectedProvinceCode || loadingDistricts || districts.length === 0}
            aria-invalid={Boolean(errors?.district)}
            className={`w-full rounded-2xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 disabled:opacity-60 disabled:cursor-not-allowed ${
              errors?.district
                ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
                : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
            }`}
          >
            <option value="">
              {selectedProvinceCode ? t('bookingFull.addressPicker.districtPlaceholder') : t('bookingFull.addressPicker.districtNeedProvince')}
            </option>
            {districts.map((dist) => (
              <option key={dist.code} value={dist.code}>
                {dist.name}
              </option>
            ))}
          </select>
          {errors?.district && (
            <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.district}</p>
          )}
        </div>

        {/* 3. Phường / Xã */}
        <div>
          <label
            htmlFor="booking-ward"
            className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-purple-600" />
              {t('bookingFull.addressPicker.wardLabel')}
            </span>
            {loadingWards && <Spin size="small" />}
          </label>
          <select
            id="booking-ward"
            value={selectedWardCode || ''}
            onChange={handleWardChange}
            disabled={!selectedDistrictCode || loadingWards || wards.length === 0}
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs md:text-sm font-medium text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white focus-visible:ring-2 focus-visible:ring-purple-500/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <option value="">
              {selectedDistrictCode ? t('bookingFull.addressPicker.wardPlaceholder') : t('bookingFull.addressPicker.wardNeedDistrict')}
            </option>
            {wards.map((w) => (
              <option key={w.code} value={w.code}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Địa chỉ chi tiết: Tên nhà hàng / Khách sạn / Số nhà */}
      <div>
        <label
          htmlFor="booking-detail-address"
          className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
        >
          <Building2 className="w-3.5 h-3.5 text-purple-600" />
          {t('bookingFull.addressPicker.detailLabel')} <span className="text-rose-500">*</span>
        </label>
        <input
          id="booking-detail-address"
          type="text"
          value={value.detailAddress}
          onChange={handleDetailAddressChange}
          onBlur={() => onFieldBlur?.('detailAddress')}
          aria-invalid={Boolean(errors?.detailAddress)}
          placeholder={t('bookingFull.addressPicker.detailPlaceholder')}
          className={`w-full rounded-2xl px-4 py-3 text-xs md:text-sm font-medium text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/30 ${
            errors?.detailAddress
              ? 'bg-rose-50/50 border border-rose-400 focus:border-rose-500'
              : 'bg-slate-50 border border-slate-200 focus:border-purple-600 focus:bg-white'
          }`}
        />
        {errors?.detailAddress && (
          <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.detailAddress}</p>
        )}
      </div>

      {/* Badge Thông Báo Phí Vận Chuyển Real-time */}
      <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-800 flex items-center gap-2 flex-wrap">
              <span>{t('bookingFull.addressPicker.travelFeeTitle')}</span>
              {value.province ? (
                <span
                  className={`px-2 py-0.5 rounded-md font-mono font-bold text-xs ${
                    travelFee.fee === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-purple-100 text-purple-900'
                  }`}
                >
                  {travelFee.fee === 0 ? t('bookingFull.addressPicker.freeBadge') : `+${formatCurrency(travelFee.fee, isEn)}`}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-200/70 text-slate-600">
                  {t('bookingFull.addressPicker.undetermined')}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              {!value.province
                ? t('bookingFull.addressPicker.feeLabels.selectProvince')
                : travelFee.feeLabel}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 max-w-xs text-left sm:text-right">
          <span className="font-bold text-slate-700">{t('bookingFull.addressPicker.eventAddressLabel')}</span>
          <span
            className="italic text-slate-600 block truncate"
            title={previewAddress || t('bookingFull.addressPicker.noAddressTitle')}
          >
            {previewAddress || t('bookingFull.addressPicker.noAddressPlaceholder')}
          </span>
        </div>
      </div>
    </div>
  )
}
export default VietnamAddressPicker
