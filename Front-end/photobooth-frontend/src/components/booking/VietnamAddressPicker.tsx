import React, { useEffect, useState, useMemo } from 'react'
import { Spin } from 'antd'
import {
  type ApiProvince,
  type ApiDistrict,
  type ApiWard,
  calculateLocationTravelFee,
  FALLBACK_PROVINCES,
  FALLBACK_DISTRICTS_HCM,
} from '@/data/provinces'

export interface VietnamAddressData {
  province: string
  district: string
  ward: string
  detailAddress: string
  fullAddress: string
  fee: number
  feeLabel: string
}

interface VietnamAddressPickerProps {
  value: {
    province: string
    district: string
    ward: string
    detailAddress: string
  }
  onChange: (data: VietnamAddressData) => void
}

export const VietnamAddressPicker: React.FC<VietnamAddressPickerProps> = ({
  value,
  onChange,
}) => {
  const [provinces, setProvinces] = useState<ApiProvince[]>([])
  const [districts, setDistricts] = useState<ApiDistrict[]>([])
  const [wards, setWards] = useState<ApiWard[]>([])

  const [loadingProvinces, setLoadingProvinces] = useState<boolean>(true)
  const [loadingDistricts, setLoadingDistricts] = useState<boolean>(false)
  const [loadingWards, setLoadingWards] = useState<boolean>(false)

  const [selectedProvinceCode, setSelectedProvinceCode] = useState<number | null>(79) // Default TP.HCM
  const [selectedDistrictCode, setSelectedDistrictCode] = useState<number | null>(760) // Default Quận 1
  const [selectedWardCode, setSelectedWardCode] = useState<number | null>(null)

  // 1. Fetch Provinces từ Open API
  useEffect(() => {
    let isMounted = true
    setLoadingProvinces(true)

    fetch('https://provinces.open-api.vn/api/p/')
      .then((res) => {
        if (!res.ok) throw new Error('Network error: ' + res.status)
        return res.json()
      })
      .then((data: ApiProvince[]) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setProvinces(data)
          // Tìm code của province hiện tại
          const match = data.find((p) => p.name === value.province)
          if (match) {
            setSelectedProvinceCode(match.code)
          } else {
            const hcm = data.find((p) => p.code === 79)
            if (hcm) setSelectedProvinceCode(hcm.code)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Provinces, sử dụng danh mục fallback:', err)
        if (isMounted) {
          setProvinces(FALLBACK_PROVINCES)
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
    if (!selectedProvinceCode) {
      setDistricts([])
      return
    }

    let isMounted = true
    setLoadingDistricts(true)

    fetch(`https://provinces.open-api.vn/api/p/${selectedProvinceCode}?depth=2`)
      .then((res) => {
        if (!res.ok) throw new Error('Districts error: ' + res.status)
        return res.json()
      })
      .then((data: { districts: ApiDistrict[] }) => {
        if (isMounted && data && Array.isArray(data.districts)) {
          setDistricts(data.districts)
          // Nếu district hiện tại thuộc danh sách thì giữ, không thì chọn district đầu tiên
          const matchDist = data.districts.find((d) => d.name === value.district)
          if (matchDist) {
            setSelectedDistrictCode(matchDist.code)
          } else if (data.districts.length > 0) {
            setSelectedDistrictCode(data.districts[0].code)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Districts:', err)
        if (isMounted && selectedProvinceCode === 79) {
          setDistricts(FALLBACK_DISTRICTS_HCM)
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
    if (!selectedDistrictCode) {
      setWards([])
      return
    }

    let isMounted = true
    setLoadingWards(true)

    fetch(`https://provinces.open-api.vn/api/d/${selectedDistrictCode}?depth=2`)
      .then((res) => {
        if (!res.ok) throw new Error('Wards error: ' + res.status)
        return res.json()
      })
      .then((data: { wards: ApiWard[] }) => {
        if (isMounted && data && Array.isArray(data.wards)) {
          setWards(data.wards)
          const matchWard = data.wards.find((w) => w.name === value.ward)
          if (matchWard) {
            setSelectedWardCode(matchWard.code)
          } else {
            setSelectedWardCode(null)
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi gọi API Wards:', err)
        if (isMounted) setWards([])
      })
      .finally(() => {
        if (isMounted) setLoadingWards(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedDistrictCode])

  // Tính toán phí vận chuyển tự động
  const travelFee = useMemo(() => {
    return calculateLocationTravelFee(value.province, value.district)
  }, [value.province, value.district])

  // Handler khi đổi Tỉnh / Thành
  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = Number(e.target.value)
    setSelectedProvinceCode(code)
    const provinceObj = provinces.find((p) => p.code === code)
    const newProvinceName = provinceObj ? provinceObj.name : ''

    const feeInfo = calculateLocationTravelFee(newProvinceName, '')
    const full = [value.detailAddress, '', '', newProvinceName].filter(Boolean).join(', ')

    onChange({
      province: newProvinceName,
      district: '',
      ward: '',
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: feeInfo.fee,
      feeLabel: feeInfo.feeLabel,
    })
  }

  // Handler khi đổi Quận / Huyện
  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = Number(e.target.value)
    setSelectedDistrictCode(code)
    const districtObj = districts.find((d) => d.code === code)
    const newDistrictName = districtObj ? districtObj.name : ''

    const feeInfo = calculateLocationTravelFee(value.province, newDistrictName)
    const full = [value.detailAddress, '', newDistrictName, value.province].filter(Boolean).join(', ')

    onChange({
      province: value.province,
      district: newDistrictName,
      ward: '',
      detailAddress: value.detailAddress,
      fullAddress: full,
      fee: feeInfo.fee,
      feeLabel: feeInfo.feeLabel,
    })
  }

  // Handler khi đổi Phường / Xã
  const handleWardChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = Number(e.target.value)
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
    })
  }

  // Handler khi đổi Địa chỉ cụ thể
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

  return (
    <div className="space-y-4 font-body">
      {/* 3 Cột: Tỉnh/Thành -> Quận/Huyện -> Phường/Xã */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* 1. Tỉnh / Thành phố */}
        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-purple-600">location_city</span>
              Tỉnh / Thành phố *
            </span>
            {loadingProvinces && <Spin size="small" />}
          </label>
          <select
            value={selectedProvinceCode || ''}
            onChange={handleProvinceChange}
            disabled={loadingProvinces}
            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2.5 text-xs md:text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
          >
            {provinces.map((prov) => (
              <option key={prov.code} value={prov.code}>
                {prov.name}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Quận / Huyện / Thị xã */}
        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-purple-600">domain</span>
              Quận / Huyện *
            </span>
            {loadingDistricts && <Spin size="small" />}
          </label>
          <select
            value={selectedDistrictCode || ''}
            onChange={handleDistrictChange}
            disabled={loadingDistricts || districts.length === 0}
            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2.5 text-xs md:text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors disabled:opacity-60"
          >
            <option value="">-- Chọn Quận / Huyện --</option>
            {districts.map((dist) => (
              <option key={dist.code} value={dist.code}>
                {dist.name}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Phường / Xã */}
        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-purple-600">holiday_village</span>
              Phường / Xã
            </span>
            {loadingWards && <Spin size="small" />}
          </label>
          <select
            value={selectedWardCode || ''}
            onChange={handleWardChange}
            disabled={loadingWards || wards.length === 0}
            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2.5 text-xs md:text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors disabled:opacity-60"
          >
            <option value="">-- Chọn Phường / Xã --</option>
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
        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center gap-1">
          <span className="material-symbols-outlined text-[15px] text-purple-600">apartment</span>
          Tên Nhà Hàng / Khách Sạn / Địa Chỉ Cụ Thể *
        </label>
        <input
          type="text"
          value={value.detailAddress}
          onChange={handleDetailAddressChange}
          placeholder="VD: Sảnh Grand Ballroom, GEM Center - Số 8 Nguyễn Bỉnh Khiêm"
          className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-xs md:text-sm font-medium text-gray-800 focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
        />
      </div>

      {/* Badge Thông Báo Phí Vận Chuyển Real-time */}
      <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-base">local_shipping</span>
          </div>
          <div>
            <div className="text-xs font-bold text-gray-800 flex items-center gap-2">
              <span>Phí vận chuyển & nhân sự kỹ thuật:</span>
              <span className={`px-2 py-0.5 rounded-md font-mono font-bold text-xs ${
                travelFee.fee === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-purple-200/80 text-purple-900'
              }`}>
                {travelFee.fee === 0 ? '0 đ (Miễn phí)' : `+${travelFee.fee.toLocaleString('vi-VN')} đ`}
              </span>
            </div>
            <div className="text-[11px] text-purple-700 mt-0.5">{travelFee.feeLabel}</div>
          </div>
        </div>

        <div className="text-[11px] text-gray-500 max-w-xs text-left sm:text-right">
          <span className="font-bold text-gray-700">Địa chỉ lưu trên hợp đồng: </span>
          <span className="italic text-gray-600 block truncate" title={[value.detailAddress, value.ward, value.district, value.province].filter(Boolean).join(', ')}>
            {[value.detailAddress, value.ward, value.district, value.province].filter(Boolean).join(', ')}
          </span>
        </div>
      </div>
    </div>
  )
}
export default VietnamAddressPicker
