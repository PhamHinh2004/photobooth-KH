import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Dropdown } from 'antd';
import {
  PictureOutlined,
  TagsOutlined,
  PlusOutlined,
  FormatPainterOutlined,
  AppstoreOutlined,
  DownOutlined,
  CloudUploadOutlined,
} from '@ant-design/icons';
import { FramesListTab } from './FramesListTab';
import { TypeStylesTab } from './TypeStylesTab';

export const FramesManagementPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'frames' | 'type-styles'>(
    tabParam === 'type-styles' ? 'type-styles' : 'frames',
  );

  useEffect(() => {
    if (tabParam === 'type-styles' || tabParam === 'frames') {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: 'frames' | 'type-styles') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const createMenuItems = [
    {
      key: 'import-external',
      label: (
        <div className="py-1">
          <div className="font-bold text-gray-800 text-xs flex items-center gap-2">
            <CloudUploadOutlined className="text-[#e94560]" /> Import Frame bên ngoài (Tự phát hiện lỗ)
          </div>
          <div className="text-[11px] text-gray-400">Tải ảnh PNG/WebP từ Photoshop/Canva, tự đục lỗ & lấy tọa độ</div>
        </div>
      ),
      onClick: () => navigate('/admin/frame-import'),
    },
    {
      key: 'wizard',
      label: (
        <div className="py-1">
          <div className="font-bold text-gray-800 text-xs flex items-center gap-2">
            <AppstoreOutlined className="text-[#e94560]" /> Tạo bằng Wizard (5 bước)
          </div>
          <div className="text-[11px] text-gray-400">Upload file PNG viền và cấu hình nhanh</div>
        </div>
      ),
      onClick: () => navigate('/admin/create-frame'),
    },
    {
      key: 'canvas',
      label: (
        <div className="py-1">
          <div className="font-bold text-gray-800 text-xs flex items-center gap-2">
            <FormatPainterOutlined className="text-[#e94560]" /> Thiết kế Canvas kéo thả
          </div>
          <div className="text-[11px] text-gray-400">Trình biên tập đồ họa & sắp xếp slot trực tiếp</div>
        </div>
      ),
      onClick: () => navigate('/admin/frame-editor'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9fe] p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        {/* Main Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div>
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">Quản Lý Frame</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">HỆ THỐNG</span>
              <span className="text-gray-300">•</span>
              <span className="text-xs font-bold text-[#e94560] uppercase tracking-wider">
                KHO KHUNG ẢNH & PHONG CÁCH
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Dropdown menu={{ items: createMenuItems }} trigger={['click']} placement="bottomRight">
              <button className="flex items-center gap-2 px-5 py-2.5 bg-[#e94560] hover:bg-[#d63851] text-white rounded-xl text-sm font-bold shadow-md shadow-[#e94560]/30 transition-all hover:-translate-y-0.5 cursor-pointer">
                <PlusOutlined /> Tạo Frame Mới <DownOutlined className="text-xs ml-1" />
              </button>
            </Dropdown>
          </div>
        </div>

        {/* Tab Navigation Pill Bar */}
        <div className="flex items-center gap-2 bg-gray-200/60 p-1.5 rounded-2xl w-fit mb-6 border border-gray-200">
          <button
            onClick={() => handleTabChange('frames')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'frames'
                ? 'bg-white text-[#e94560] shadow-sm'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
            }`}
          >
            <PictureOutlined className="text-sm" /> Kho Frame (Danh sách Frame)
          </button>

          <button
            onClick={() => handleTabChange('type-styles')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'type-styles'
                ? 'bg-white text-[#e94560] shadow-sm'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
            }`}
          >
            <TagsOutlined className="text-sm" /> Phân Loại Type Style
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'frames' ? <FramesListTab /> : <TypeStylesTab />}
      </div>
    </div>
  );
};

export default FramesManagementPage;

