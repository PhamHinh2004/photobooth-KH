import React from 'react';
import { PictureOutlined, WarningOutlined } from '@ant-design/icons';
import SpecsPanel from './SpecsPanel';

interface Props {
  groupGuests: number;
  setGroupGuests: (num: number) => void;
  selectedGroupLayout: string;
  onSelectLayout: (layout: string) => void;
}

const DEFAULT_LAYOUT_BY_GUESTS: Record<number, string> = {
  2: '2x2',
  3: '3x2',
  4: '2x2',
  5: '5_3_2',
  6: '2x3',
  7: '7_4_3',
  8: '4x2',
};

const SPECIAL_GROUP_LAYOUTS = [
  {
    id: '5_3_2',
    guests: 5,
    title: 'Khung 5 Hình (Tỷ lệ 3 Trên - 2 Dưới)',
    description:
      'Bố cục 5 ô chuẩn với 3 ô hàng trên và 2 ô căn giữa hàng dưới. Phù hợp cho nhóm 5 người muốn bố trí hài hòa.',
    rowCounts: [3, 2],
    maxCols: 3,
    topColor: 'bg-cyan-400',
    bottomColor: 'bg-pink-500',
  },
  {
    id: '5_2_3',
    guests: 5,
    title: 'Khung 5 Hình (Tỷ lệ 2 Trên - 3 Dưới)',
    description:
      'Bố cục 5 ô đảo ngược với 2 ô căn giữa hàng trên và 3 ô hàng dưới. Dễ trang trí tiêu đề hoặc logo phía trên.',
    rowCounts: [2, 3],
    maxCols: 3,
    topColor: 'bg-pink-500',
    bottomColor: 'bg-cyan-400',
  },
  {
    id: '7_4_3',
    guests: 7,
    title: 'Khung 7 Hình (Tỷ lệ 4 Trên - 3 Dưới)',
    description:
      'Bố cục 7 ô chuyên cho nhóm đông với 4 ô hàng trên và 3 ô căn giữa hàng dưới, khung ngang rộng rõ mặt từng thành viên.',
    rowCounts: [4, 3],
    maxCols: 4,
    topColor: 'bg-cyan-400',
    bottomColor: 'bg-pink-500',
  },
  {
    id: '7_3_4',
    guests: 7,
    title: 'Khung 7 Hình (Tỷ lệ 3 Trên - 4 Dưới)',
    description:
      'Bố cục 7 ô với 3 ô căn giữa hàng trên và 4 ô hàng dưới, linh hoạt theo thiết kế viền và sticker của frame.',
    rowCounts: [3, 4],
    maxCols: 4,
    topColor: 'bg-pink-500',
    bottomColor: 'bg-cyan-400',
  },
];

const STANDARD_LIBRARY_LAYOUTS: Array<{
  id: string;
  rowCounts: number[];
  maxCols: number;
  label: string;
}> = [
  { id: '1x4', rowCounts: [1, 1, 1, 1], maxCols: 1, label: 'Dải 1x4 (4 Hình)' },
  { id: '2x2', rowCounts: [2, 2], maxCols: 2, label: 'Khung 4 Hình (2x2)' },
  { id: '2x3', rowCounts: [2, 2, 2], maxCols: 2, label: 'Khung 6 Hình (2x3)' },
  { id: '3x2', rowCounts: [3, 3], maxCols: 3, label: 'Khung 6 Hình (3x2)' },
  { id: '2x4', rowCounts: [2, 2, 2, 2], maxCols: 2, label: 'Khung 8 Hình (2x4)' },
  { id: '4x2', rowCounts: [4, 4], maxCols: 4, label: 'Khung 8 Hình (4x2)' },
  { id: '5_3_2', rowCounts: [3, 2], maxCols: 3, label: 'Khung 5 Hình (3-2)' },
  { id: '5_2_3', rowCounts: [2, 3], maxCols: 3, label: 'Khung 5 Hình (2-3)' },
  { id: '7_4_3', rowCounts: [4, 3], maxCols: 4, label: 'Khung 7 Hình (4-3)' },
  { id: '7_3_4', rowCounts: [3, 4], maxCols: 4, label: 'Khung 7 Hình (3-4)' },
];

const Step2GroupLayout: React.FC<Props> = ({ 
  groupGuests, 
  setGroupGuests, 
  selectedGroupLayout, 
  onSelectLayout 
}) => {
  const [viewMode, setViewMode] = React.useState<'guests' | 'special'>('guests');

  const featuredSpecialLayouts =
    viewMode === 'special'
      ? SPECIAL_GROUP_LAYOUTS
      : SPECIAL_GROUP_LAYOUTS.filter((item) => item.guests === groupGuests);

  return (
    <div className="flex flex-col lg:flex-row gap-8 animate-fade-in">
      <div className="flex-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <PictureOutlined className="text-[#d81e69]" />
            Cấu Hình Số Khách Trong Buồng
          </h2>
          <div className="flex gap-1 bg-gray-100 p-1.5 rounded-lg border border-gray-200 w-fit">
            <button
              type="button"
              onClick={() => setViewMode('guests')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
                viewMode === 'guests'
                  ? 'bg-[#d81e69] text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Khung Theo Lượng Khách
            </button>
            <button
              type="button"
              onClick={() => setViewMode('special')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
                viewMode === 'special'
                  ? 'bg-[#d81e69] text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Khung Định Biệt (5 &amp; 7 Ô)
            </button>
          </div>
        </div>
        
        <div className="bg-white border border-gray-200 rounded-xl p-5 mb-6 shadow-sm">
          <div className="text-sm text-gray-600 mb-3 font-medium uppercase tracking-wide">Quy mô số lượng khách:</div>
          <div className="flex flex-wrap gap-3">
            {[2, 3, 4, 5, 6, 7, 8].map(num => {
              const isSelected = groupGuests === num;
              return (
                <button 
                  key={num}
                  type="button"
                  onClick={() => {
                    setGroupGuests(num);
                    onSelectLayout(DEFAULT_LAYOUT_BY_GUESTS[num] || '2x2');
                  }}
                  className={`px-5 py-2 rounded-full text-sm font-semibold transition-all border ${
                    isSelected 
                      ? 'bg-[#d81e69] text-white border-[#d81e69] shadow-md' 
                      : 'bg-white border-gray-300 text-gray-600 hover:border-pink-300 hover:text-pink-600'
                  }`}
                >
                  {num} Người
                </button>
              )
            })}
          </div>
        </div>

        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex gap-3 text-yellow-800 mb-8 shadow-sm">
          <WarningOutlined className="text-yellow-500 text-lg mt-0.5" />
          <div>
            <div className="font-bold text-sm mb-1">Lưu ý mật về tỷ lệ khung Photobooth:</div>
            <div className="text-xs text-yellow-700 leading-relaxed">
              Nhóm từ 2-8 người có thể chọn đa dạng layout. Với nhóm 5 người hỗ trợ hai mẫu 5 ô (`5_3_2`, `5_2_3`) và nhóm 7 người hỗ trợ hai mẫu 7 ô (`7_4_3`, `7_3_4`).
            </div>
          </div>
        </div>

        {featuredSpecialLayouts.length > 0 && (
          <div className="border border-blue-100 rounded-xl overflow-hidden mb-8 shadow-sm">
            <div className="bg-blue-50/50 px-5 py-3 border-b border-blue-100 flex justify-between items-center">
              <h3 className="font-bold text-gray-800">
                {viewMode === 'special'
                  ? 'Các Mẫu Khung Độc Quyền (5 Ô & 7 Ô)'
                  : `Khung Hình Đề Xuất Cho Nhóm ${groupGuests} Người`}
              </h3>
              <span className="text-[10px] font-bold uppercase text-blue-600 bg-blue-100 px-2 py-1 rounded">
                Được đề xuất
              </span>
            </div>
            <div className="p-6 bg-white space-y-4">
              {featuredSpecialLayouts.map((card) => {
                const isCardSelected = selectedGroupLayout === card.id;
                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      setGroupGuests(card.guests);
                      onSelectLayout(card.id);
                    }}
                    className={`cursor-pointer border-2 rounded-xl p-5 flex flex-col md:flex-row items-center gap-6 transition-all ${
                      isCardSelected
                        ? 'border-[#d81e69] bg-pink-50/30'
                        : 'border-gray-200 hover:border-pink-200'
                    }`}
                  >
                    <div className="bg-black p-2 rounded-lg w-36 shadow-lg flex-shrink-0">
                      <div className="bg-[#d81e69] text-white text-[8px] font-bold px-2 py-0.5 mb-2 rounded w-fit uppercase">
                        Photobooth KH · {card.guests} Ô
                      </div>
                      <div className="space-y-1.5">
                        {card.rowCounts.map((count, rowIdx) => (
                          <div key={rowIdx} className="flex justify-center gap-1.5">
                            {Array.from({ length: count }).map((_, colIdx) => (
                              <div
                                key={colIdx}
                                className={`aspect-[3/4] ${rowIdx === 0 ? card.topColor : card.bottomColor} rounded-sm flex items-center justify-center`}
                                style={{
                                  width: `calc((100% - ${(card.maxCols - 1) * 6}px) / ${card.maxCols})`,
                                }}
                              >
                                <PictureOutlined className="text-white opacity-50 text-[10px]" />
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="inline-block px-2 py-1 bg-pink-100 text-[#d81e69] rounded text-[10px] font-bold mb-2 uppercase">
                        Layout {card.id}
                      </div>
                      <h4 className="text-lg font-bold text-gray-800 mb-2">{card.title}</h4>
                      <p className="text-sm text-gray-600 mb-4 leading-relaxed">{card.description}</p>
                      <div className="flex gap-4">
                        <div className="text-xs text-gray-500">
                          Kích thước: <span className="font-bold text-gray-800">4x6 inch ngang</span>
                        </div>
                        <div className="text-xs text-gray-500">
                          Số ô chụp: <span className="font-bold text-gray-800">{card.guests} ảnh</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <h3 className="font-bold text-gray-800 mb-4">Bộ Thư Viện Layout Tiêu Chuẩn (Hỗ trợ chuyển đổi nhanh)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {STANDARD_LIBRARY_LAYOUTS.map(layout => {
              const isSelected = selectedGroupLayout === layout.id;
              return (
                <div 
                  key={layout.id}
                  onClick={() => onSelectLayout(layout.id)}
                  className={`cursor-pointer border-2 rounded-xl p-4 flex flex-col items-center justify-between min-h-[140px] transition-all ${
                    isSelected 
                      ? 'border-[#00bcd4] bg-cyan-50 shadow-[0_0_15px_rgba(0,188,212,0.15)]' 
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className={`flex flex-col gap-1.5 flex-1 justify-center ${
                    layout.maxCols === 1 ? 'w-6' : layout.maxCols === 2 ? 'w-14' : layout.maxCols === 3 ? 'w-20' : 'w-24'
                  }`}>
                    {layout.rowCounts.map((count, rowIdx) => (
                      <div key={rowIdx} className="flex justify-center gap-1.5">
                        {Array.from({ length: count }).map((_, colIdx) => (
                          <div
                            key={colIdx}
                            className={`aspect-square ${isSelected ? 'bg-cyan-300' : 'bg-pink-100'} rounded-sm`}
                            style={{
                              width: `calc((100% - ${(layout.maxCols - 1) * 6}px) / ${layout.maxCols})`,
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="text-center mt-3">
                    <div className="text-sm font-bold text-gray-800">{layout.label}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      
      <SpecsPanel selectedType="group" groupGuests={groupGuests} selectedLayout={selectedGroupLayout} />
    </div>
  );
};

export default Step2GroupLayout;
