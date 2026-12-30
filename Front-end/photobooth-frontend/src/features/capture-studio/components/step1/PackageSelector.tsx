import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { PackageOption } from '@/shared/types/capture.types'
import frameOptions from '@/shared/data/frame_options.json'

export const PACKAGE_OPTIONS: PackageOption[] = frameOptions as PackageOption[]
const customLayoutRows: Record<string, number[]> = {
  '3x3': [3, 3, 3],
  '5_3_2': [3, 2],
  '5_2_3': [2, 3],
  '7_4_3': [4, 3],
  '7_3_4': [3, 4],
}

interface PackageSelectorProps {
  onSelectPackage: (option: PackageOption) => void
  options?: PackageOption[]
  initialSelectedId?: string
  heading?: string
  description?: string
  eyebrow?: string
  backLabel?: string
  continueLabel?: string
  onBack?: () => void
}

export default function PackageSelector({
  onSelectPackage,
  options = PACKAGE_OPTIONS,
  initialSelectedId,
  heading,
  description,
  eyebrow = '',
  backLabel,
  continueLabel,
  onBack,
}: PackageSelectorProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<string>(initialSelectedId || options[0].id)
  const [activeCategory, setActiveCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  const resolvedBackLabel = backLabel ?? t('studioFull.step1.defaultBackLabel')
  const resolvedContinueLabel = continueLabel ?? t('studioFull.step1.defaultContinueLabel')

  const getPackageTitle = (option: PackageOption) =>
    t(`studioFull.step1.packages.${option.id}.title`, { defaultValue: option.title })

  const getPackageSubtitle = (option: PackageOption) =>
    t(`studioFull.step1.packages.${option.id}.subtitle`, { defaultValue: option.subtitle })

  const categories = [
    { key: 'all', label: t('studioFull.step1.categories.all') },
    { key: 'strip', label: t('studioFull.step1.categories.strip') },
    { key: 'grid', label: t('studioFull.step1.categories.grid') },
    { key: 'large', label: t('studioFull.step1.categories.large') },
  ]

  const filteredPackages = options.filter((p) => {
    const matchesCategory = activeCategory === 'all' || p.category === activeCategory
    const query = searchQuery.trim().toLowerCase()
    const localizedTitle = getPackageTitle(p).toLowerCase()
    const localizedSubtitle = getPackageSubtitle(p).toLowerCase()
    const matchesSearch =
      !query ||
      p.title.toLowerCase().includes(query) ||
      p.subtitle.toLowerCase().includes(query) ||
      localizedTitle.includes(query) ||
      localizedSubtitle.includes(query) ||
      p.dimensions.toLowerCase().includes(query) ||
      p.id.toLowerCase().includes(query)
    return matchesCategory && matchesSearch
  })

  const selectedoption = options.find((p) => p.id === selectedId) || options[0]

  const getOrientationLabel = (option: PackageOption) => {
    if (option.orientation === 'vertical' || option.id === '1x4' || option.id === '2x3' || option.id === '2x4') {
      return t('studioFull.step1.orientation.vertical')
    }
    if (
      option.orientation === 'horizontal' ||
      option.id === '3x2' ||
      option.id === '4x2' ||
      option.id === '5_3_2' ||
      option.id === '5_2_3' ||
      option.id === '7_4_3' ||
      option.id === '7_3_4'
    ) {
      return t('studioFull.step1.orientation.horizontal')
    }
    return t('studioFull.step1.orientation.balanced')
  }

  return (
    <div className="w-full max-w-6xl mx-auto animate-fadeIn pb-56 md:pb-24">
      {/* ── Title Header matching Figma Hình 1 ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          {eyebrow && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-fuchsia-50 border border-fuchsia-200/60 text-[#c026d3] text-xs font-bold uppercase tracking-wider mb-2">
              <span className="text-[#FF00FF]">✦</span> {eyebrow}
            </div>
          )}
          <h1
            className="solo-capture-step-title mb-2 text-2xl font-bold leading-tight tracking-normal md:text-3xl"
            style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
          >
            <span className="bg-gradient-to-r from-[#d946ef] via-[#9333ea] to-[#2563eb] bg-clip-text text-transparent">
              {heading || t('studioFull.step1.defaultHeading')}
            </span>
          </h1>
          <p className="text-gray-500 text-xs md:text-sm max-w-xl leading-relaxed">
            {description || t('studioFull.step1.defaultDescription')}
          </p>
        </div>

        {/* Search input matching Hình 1 */}
        <div className="relative w-full md:w-80 flex-shrink-0">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('capture.searchSizePlaceholder')}
            className="w-full bg-white/90 backdrop-blur-sm border border-[#E5E4E2] focus:border-[#89CFF0] rounded-full px-5 py-2.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#89CFF0]/30 shadow-sm transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 mb-8">
        {categories.map((cat) => {
          const isActive = activeCategory === cat.key
          return (
            <button
              key={cat.key}
              onClick={() => setActiveCategory(cat.key)}
              className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all duration-300 ${isActive
                ? 'bg-gradient-to-r from-[#d946ef] to-[#9333ea] text-white shadow-md shadow-fuchsia-500/20 scale-105'
                : 'bg-white/80 text-gray-600 hover:bg-white hover:text-gray-900 border border-[#E5E4E2]'
                }`}
            >
              {cat.label}
            </button>
          )
        })}
      </div>

      {/* Main Grid: Cards + Live Mockup Preview Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-10">
        {/* Left 7 cols: Package Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredPackages.map((option) => {
            const isSelected = option.id === selectedoption.id
            const isPopular = (option as any).isPopular || option.id === '2x2' || option.id === '1x4'
            const orientationText = getOrientationLabel(option)

            return (
              <div
                key={option.id}
                onClick={() => setSelectedId(option.id)}
                className={`relative cursor-pointer rounded-3xl p-5 transition-all duration-300 border flex flex-col justify-between ${isSelected
                  ? 'bg-[#e0f4fc] border-[#89CFF0] shadow-[0_4px_24px_rgba(137,207,240,0.4)] scale-[1.02] ring-2 ring-[#89CFF0]/40'
                  : 'bg-white border-[#E5E4E2] hover:border-[#89CFF0]/60 hover:shadow-md'
                  }`}
              >
                {/* Popular Badge & Checkmark */}
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`text-[11px] font-normal uppercase tracking-normal ${isSelected ? 'text-[#7e22ce]' : 'text-gray-700'
                      }`}
                  >
                    {orientationText}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {isPopular && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-normal bg-gradient-to-r from-[#FF00FF] to-[#c026d3] text-white uppercase tracking-normal shadow-sm">
                        {t('studioFull.step1.popularBadge')}
                      </span>
                    )}
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-[#9333ea] text-white flex items-center justify-center text-[10px] font-black shadow-sm">
                        ✓
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-base md:text-lg font-black text-gray-900 mb-0.5 tracking-tight">
                    {getPackageTitle(option)}
                  </h3>
                  <p className="text-gray-500 text-xs leading-relaxed mb-4">
                    {getPackageSubtitle(option)}
                  </p>
                </div>

                {/* Card Layout Miniature Preview */}
                <div className="bg-[#f0f0f2] rounded-xl p-3 mb-4 flex items-center justify-center min-h-[90px]">
                  {customLayoutRows[option.id] ? (
                    <div className="flex h-14 w-24 flex-col justify-center gap-1">
                      {customLayoutRows[option.id].map((slotsInRow, rowIndex) => (
                        <div
                          key={rowIndex}
                          className="grid flex-1 gap-1"
                          style={{ gridTemplateColumns: `repeat(${slotsInRow}, minmax(0, 1fr))`, width: `${(slotsInRow / Math.max(...customLayoutRows[option.id])) * 100}%`, marginInline: 'auto' }}
                        >
                          {Array.from({ length: slotsInRow }).map((_, slotIndex) => (
                            <div key={slotIndex} className="aspect-square rounded-xs bg-gray-400/70" />
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : option.id === '1x4' ? (
                    <div className="flex flex-col gap-1 w-10">
                      <div className="w-full h-3.5 bg-gray-400/70 rounded-xs" />
                      <div className="w-full h-3.5 bg-gray-400/70 rounded-xs" />
                      <div className="w-full h-3.5 bg-gray-400/70 rounded-xs" />
                      <div className="w-full h-3.5 bg-gray-400/70 rounded-xs" />
                    </div>
                  ) : option.id === '2x2' ? (
                    <div className="grid grid-cols-2 gap-1.5 w-16">
                      <div className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      <div className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      <div className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      <div className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                    </div>
                  ) : option.id === '3x2' ? (
                    <div className="grid grid-cols-3 gap-1 w-20">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      ))}
                    </div>
                  ) : option.id === '2x3' ? (
                    <div className="grid grid-cols-2 gap-1 w-14">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      ))}
                    </div>
                  ) : option.id === '4x2' ? (
                    <div className="grid grid-cols-4 gap-1 w-24">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      ))}
                    </div>
                  ) : option.id === '2x4' ? (
                    <div className="grid grid-cols-2 gap-1 w-12">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1 w-12">
                      {Array.from({ length: option.slotsCount }).map((_, i) => (
                        <div key={i} className="w-full aspect-square bg-gray-400/70 rounded-xs" />
                      ))}
                    </div>
                  )}
                </div>

                {/* Bottom Tags */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] font-semibold text-gray-500">
                  <span className="flex items-center gap-1">
                    <span>🖼️</span> {option.dimensions}
                  </span>
                  <span className="bg-white/80 px-2 py-0.5 rounded-lg border border-[#E5E4E2] text-gray-700 font-bold">
                    {t('studioFull.step1.shotsBadge', { count: option.shotsCount })}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Right 5 cols: Live Interactive Print Paper Mockup */}
        <div className="lg:col-span-5 bg-white/90 backdrop-blur-sm border border-[#E5E4E2] rounded-3xl p-6 shadow-sm flex flex-col items-center sticky top-24">
          <div className="text-center mb-4">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
              {t('studioFull.step1.printPreviewLabel')}
            </span>
            <h4 className="text-base font-extrabold text-gray-900 mt-0.5">
              {getPackageTitle(selectedoption)}
            </h4>
          </div>

          {/* Paper Print Graphic Mockup */}
          <div className="relative bg-white text-slate-900 rounded-2xl p-4 shadow-xl border-4 border-[#E5E4E2] transition-all duration-500 flex flex-col items-center w-full max-w-[220px]">
            {/* Header branding */}
            <div className="w-full text-center pb-2 mb-2 border-b border-gray-200">
              <span className="text-[10px] font-black tracking-tighter text-gray-700 uppercase">
                KH PHOTOBOOTH • {selectedoption.dimensions}
              </span>
            </div>

            {/* Layout Slot Previews */}
            {(() => {
              const renderSlot = (i: number, aspect: string = 'aspect-square') => (
                <div
                  key={i}
                  className={`w-full ${aspect} rounded-sm bg-gray-200/90 border border-dashed border-gray-300 flex items-center justify-center text-[10px] text-gray-400 font-bold`}
                >
                  {i + 1}
                </div>
              )

              switch (selectedoption.id) {
                case '2x2':
                  return (
                    <div className="grid grid-cols-2 gap-1.5 w-full">
                      {Array.from({ length: 4 }).map((_, i) => renderSlot(i))}
                    </div>
                  )
                case '1x4':
                  return (
                    <div className="flex flex-col gap-1.5 w-full">
                      {Array.from({ length: 4 }).map((_, i) => renderSlot(i, 'aspect-[4/3]'))}
                    </div>
                  )
                case '3x2':
                  return (
                    <div className="grid grid-cols-3 gap-1.5 w-full">
                      {Array.from({ length: 6 }).map((_, i) => renderSlot(i))}
                    </div>
                  )
                case '2x3':
                  return (
                    <div className="grid grid-cols-2 gap-1.5 w-full">
                      {Array.from({ length: 6 }).map((_, i) => renderSlot(i))}
                    </div>
                  )
                case '4x2':
                  return (
                    <div className="grid grid-cols-4 gap-1.5 w-full">
                      {Array.from({ length: 8 }).map((_, i) => renderSlot(i))}
                    </div>
                  )
                case '2x4':
                  return (
                    <div className="grid grid-cols-2 gap-1.5 w-full">
                      {Array.from({ length: 8 }).map((_, i) => renderSlot(i))}
                    </div>
                  )
                default:
                  if (customLayoutRows[selectedoption.id]) {
                    let slotIndex = 0
                    return (
                      <div className="flex w-full flex-col gap-1.5">
                        {customLayoutRows[selectedoption.id].map((slotsInRow, rowIndex) => (
                          <div
                            key={rowIndex}
                            className="grid gap-1.5"
                            style={{ gridTemplateColumns: `repeat(${slotsInRow}, minmax(0, 1fr))`, width: `${(slotsInRow / Math.max(...customLayoutRows[selectedoption.id])) * 100}%`, marginInline: 'auto' }}
                          >
                            {Array.from({ length: slotsInRow }, () => renderSlot(slotIndex++, 'aspect-square'))}
                          </div>
                        ))}
                      </div>
                    )
                  }
                  return null
              }
            })()}

            {/* Footer */}
            <div className="mt-3 text-center text-[8px] font-semibold text-gray-400 uppercase tracking-widest">
              MEMORIES FOR EVER
            </div>
          </div>

          <div className="mt-4 text-center">
            <span className="text-[#c026d3] font-bold text-xs bg-fuchsia-50 px-3.5 py-1.5 rounded-full border border-fuchsia-200">
              {t('studioFull.step1.shotsSequence', { count: selectedoption.shotsCount })}
            </span>
          </div>
        </div>
      </div>

      {/* ── FLOATING BOTTOM SUMMARY BAR (Hình 2 trong Figma) ── */}
      <div className="fixed inset-x-0 bottom-24 z-40 mx-auto w-full max-w-5xl px-3 md:bottom-6 md:px-4">
        <div className="grid grid-cols-2 items-center gap-2 rounded-2xl border border-[#E5E4E2] bg-white/95 p-3 shadow-[0_12px_35px_rgba(0,0,0,0.12)] backdrop-blur-md md:flex md:justify-between md:gap-3 md:rounded-full md:px-5 md:py-3 lg:gap-6">
          <div className="order-1 col-span-2 flex min-w-0 items-center gap-2 md:order-2 md:col-span-1 md:gap-3">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-fuchsia-200 bg-fuchsia-100 font-bold text-[#c026d3] md:h-10 md:w-10">
              <svg className="h-5 w-5 text-[#c026d3]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="3" y1="9" x2="21" y2="9" />
                <line x1="3" y1="15" x2="21" y2="15" />
              </svg>
            </div>
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {t('capture.yourChoice')}
              </div>
              <div className="truncate text-xs font-bold text-gray-900 md:text-sm">
                <span>{getPackageTitle(selectedoption)}</span>
                <span className="mx-1 text-gray-300">•</span>
                <span className="font-bold text-[#d946ef]">{t('studioFull.step1.photosCount', { count: selectedoption.shotsCount || selectedoption.slotsCount })}</span>
                <span className="ml-1 hidden font-normal text-gray-500 sm:inline">({getPackageSubtitle(selectedoption)})</span>
              </div>
            </div>
          </div>

          <button
            onClick={onBack || (() => navigate('/'))}
            className="order-2 flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full bg-[#f4f4f5] px-3 py-2 text-[11px] font-semibold text-gray-700 transition-all hover:bg-[#e4e4e7] md:order-1 md:min-h-0 md:flex-shrink-0 md:px-5 md:text-sm"
          >
            <span aria-hidden="true">←</span>
            <span className="truncate">{resolvedBackLabel}</span>
          </button>

          <button
            onClick={() => onSelectPackage(selectedoption)}
            className="order-3 flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-full bg-gradient-to-r from-[#d946ef] via-[#a855f7] to-[#4f86a8] px-3 py-2 text-xs font-bold text-white shadow-[0_4px_20px_rgba(217,70,239,0.35)] transition-all hover:opacity-95 hover:shadow-[0_6px_25px_rgba(217,70,239,0.5)] active:scale-[0.98] md:min-h-0 md:flex-shrink-0 md:px-6 md:text-sm lg:px-8"
          >
            <span className="truncate md:hidden">{t('common.continue')}</span>
            <span className="hidden truncate md:inline">{resolvedContinueLabel}</span>
            <span aria-hidden="true" className="flex-shrink-0 text-base">→</span>
          </button>
        </div>
      </div>
    </div>
  )
}
