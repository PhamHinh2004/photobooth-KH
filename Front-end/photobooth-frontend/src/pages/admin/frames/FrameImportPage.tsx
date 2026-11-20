import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Stage,
  Layer,
  Image as KonvaImage,
  Rect,
  Text as KonvaText,
  Transformer,
  Group as KonvaGroup,
} from 'react-konva';
import type Konva from 'konva';
import {
  Button,
  Input,
  Select,
  Switch,
  InputNumber,
  Radio,
  Slider,
  Tooltip,
  Dropdown,
  message,
  Spin,
} from 'antd';
import {
  UploadOutlined,
  EyeOutlined,
  SaveOutlined,
  ArrowLeftOutlined,
  ReloadOutlined,
  PlusOutlined,
  DeleteOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
  ExpandOutlined,
  AppstoreOutlined,
  FileImageOutlined,
  WarningOutlined,
  ScissorOutlined,
  HighlightOutlined,
  DragOutlined,
} from '@ant-design/icons';

import { framesAdminApi, type LayoutConfig, type SlotConfig } from '@/api/frames.admin.api';
import { typeStylesAdminApi } from '@/api/type-styles.admin.api';
import {
  autoPrepare,
  loadFramePixels,
  loadFramePixelsFromUrl,
  exportPunchedBlob,
  punchSlotBoxes,
  applyBrushToMask,
  CANDIDATES,
} from '@/utils/frame-slots/auto-prepare';
import { presetSlots, COMMON_PRESETS } from '@/utils/frame-slots/presets';
import { FramePreviewModal } from './FramePreviewModal';

// Mẫu ảnh demo chân dung photobooth để xem thử
const SAMPLE_PHOTOS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=500&auto=format&fit=crop&q=80',
];

export const FrameImportPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editFrameId = searchParams.get('id');

  // File & Raw image state
  const [file, setFile] = useState<File | null>(null);
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);
  const [imagePixels, setImagePixels] = useState<Awaited<ReturnType<typeof loadFramePixels>> | null>(null);
  const [punchedBlob, setPunchedBlob] = useState<Blob | null>(null);
  const [punchedImageObj, setPunchedImageObj] = useState<HTMLImageElement | null>(null);

  // Form Metadata
  const [name, setName] = useState('');
  const [typeStyleId, setTypeStyleId] = useState<string | null>(null);
  const [sessionType, setSessionType] = useState<'single' | 'group' | 'both'>('both');
  const [aspectRatio, setAspectRatio] = useState<string>('1x4');
  const [sortOrder, setSortOrder] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(false);

  // Slots & Canvas state
  const [slots, setSlots] = useState<SlotConfig[]>([]);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(1024);
  const [canvasHeight, setCanvasHeight] = useState(1536);
  const [zoom, setZoom] = useState(1);
  const [viewPunched, setViewPunched] = useState(false);
  const [showSamplePhotos, setShowSamplePhotos] = useState(false);

  // Detection Settings
  const [detectionMode, setDetectionMode] = useState<'auto' | 'alpha' | 'color'>('auto');
  const [markerColor, setMarkerColor] = useState<{ r: number; g: number; b: number }>({ r: 255, g: 255, b: 255 });
  const [tolerance, setTolerance] = useState(50);
  const [openRadius, setOpenRadius] = useState(3);
  const [edgeClean, setEdgeClean] = useState(3);
  const [mask, setMask] = useState<Uint8Array | null>(null);
  const [toolMode, setToolMode] = useState<'select' | 'erase' | 'restore'>('select');
  const [brushRadius, setBrushRadius] = useState(12);
  const isBrushingRef = useRef(false);
  const currentWorkingMaskRef = useRef<Uint8Array | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);

  // Konva Refs
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sample photo elements
  const [sampleImages, setSampleImages] = useState<HTMLImageElement[]>([]);
  useEffect(() => {
    const loaded: HTMLImageElement[] = [];
    let count = 0;
    SAMPLE_PHOTOS.forEach((src) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = src;
      img.onload = () => {
        count++;
        loaded.push(img);
        if (count === SAMPLE_PHOTOS.length) {
          setSampleImages(loaded);
        }
      };
    });
  }, []);

  // Fetch TypeStyles for select dropdown
  const { data: typeStylesData } = useQuery({
    queryKey: ['adminTypeStyleStats'],
    queryFn: typeStylesAdminApi.getStats,
  });

  // Chế độ chỉnh sửa frame có sẵn: load từ backend
  const { data: existingFrame } = useQuery({
    queryKey: ['frameDetail', editFrameId],
    queryFn: () => (editFrameId ? framesAdminApi.getFrame(editFrameId) : null),
    enabled: !!editFrameId,
  });

  useEffect(() => {
    if (existingFrame) {
      setName(existingFrame.name);
      setTypeStyleId(existingFrame.type_style_id || null);
      setSessionType(existingFrame.session_type_supported || 'both');
      setAspectRatio(existingFrame.aspect_ratio || '1x4');
      setSortOrder(existingFrame.sort_order ?? 0);
      setIsActive(existingFrame.is_active);

      if (existingFrame.layout_config) {
        setCanvasWidth(existingFrame.layout_config.canvas_width || existingFrame.width || 1024);
        setCanvasHeight(existingFrame.layout_config.canvas_height || existingFrame.height || 1536);
        setSlots(existingFrame.layout_config.slots || []);
      }

      if (existingFrame.image_url) {
        setIsProcessing(true);
        loadFramePixelsFromUrl(existingFrame.image_url)
          .then((px) => {
            setImagePixels(px);
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              setImageObj(img);
              setIsProcessing(false);
            };
            img.src = px.canvas.toDataURL();
          })
          .catch((err) => {
            setIsProcessing(false);
            message.warning('Không thể nạp trực tiếp pixel ảnh frame: ' + err.message);
          });
      }
    }
  }, [existingFrame]);

  // Fit zoom to container
  const fitZoom = (w: number, h: number) => {
    if (!containerRef.current) return;
    const padding = 60;
    const availW = containerRef.current.clientWidth - padding;
    const availH = containerRef.current.clientHeight - padding;
    const scale = Math.min(availW / w, availH / h, 1);
    setZoom(Math.max(0.15, Number(scale.toFixed(2))));
  };

  // Xử lý khi user chọn file ảnh
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.type.includes('png') && !selectedFile.type.includes('webp') && !selectedFile.type.includes('jpeg')) {
      message.error('Vui lòng chọn ảnh định dạng PNG, WebP hoặc JPG');
      return;
    }

    setFile(selectedFile);
    setName(selectedFile.name.replace(/\.[^/.]+$/, ''));
    setIsProcessing(true);
    setPunchedBlob(null);
    setPunchedImageObj(null);
    setViewPunched(false);

    try {
      const px = await loadFramePixels(selectedFile);
      setImagePixels(px);
      setCanvasWidth(px.width);
      setCanvasHeight(px.height);

      const img = new Image();
      img.onload = () => {
        setImageObj(img);
        fitZoom(px.width, px.height);
      };
      img.src = URL.createObjectURL(selectedFile);

      // Tự động phân tích và phát hiện ô slot
      runDetection(px, 'auto');
    } catch (err: any) {
      console.error(err);
      message.error('Lỗi khi đọc file ảnh: ' + (err.message || ''));
    } finally {
      setIsProcessing(false);
    }
  };

  // Hàm chạy phát hiện lỗ
  const runDetection = async (
    px = imagePixels,
    mode = detectionMode,
    customColor = markerColor,
    customTol = tolerance,
    customR = openRadius,
    customEdgeClean = edgeClean,
  ) => {
    if (!px) return;
    setIsProcessing(true);

    try {
      const res = autoPrepare(px.imageData.data, px.width, px.height, {
        forcedMode: mode === 'auto' ? undefined : mode,
        color: customColor,
        tolerance: customTol,
        openRadius: customR,
        edgeClean: customEdgeClean,
      });

      setSlots(res.slots);
      setWarnings(res.warnings);
      setMask(res.mask);

      if (res.mode === 'color' && res.needsPunch) {
        // Xuất ảnh PNG đã đục thủng
        const blob = await exportPunchedBlob(px.canvas, px.ctx, px.imageData, res.mask);
        setPunchedBlob(blob);
        const pImg = new Image();
        pImg.onload = () => {
          setPunchedImageObj(pImg);
          setViewPunched(true);
        };
        pImg.src = URL.createObjectURL(blob);
      } else {
        setPunchedBlob(null);
        setPunchedImageObj(null);
      }

      // Tự động gợi ý aspect_ratio theo tỷ lệ
      const ratio = px.width / px.height;
      if (ratio < 0.35) setAspectRatio('1x4');
      else if (ratio < 0.6) setAspectRatio('2x3');
      else if (ratio < 0.8) setAspectRatio('3x2');
      else if (ratio < 1.1) setAspectRatio('2x2');

      if (res.slots.length > 0) {
        message.success(`Đã tự động nhận diện và làm sạch viền ${res.slots.length} ô slot ảnh!`);
      } else {
        message.warning('Không tìm thấy ô trong suốt hay màu lỗ. Bạn có thể chọn Preset hoặc thêm ô thủ công.');
      }
    } catch (err: any) {
      console.error(err);
      message.error('Lỗi khi phát hiện lỗ: ' + (err.message || ''));
    } finally {
      setIsProcessing(false);
    }
  };

  const updateMaskAndPunchedImage = async (newMask: Uint8Array) => {
    if (!imagePixels) return;
    setMask(newMask);
    const blob = await exportPunchedBlob(imagePixels.canvas, imagePixels.ctx, imagePixels.imageData, newMask);
    setPunchedBlob(blob);
    const pImg = new Image();
    pImg.onload = () => {
      setPunchedImageObj(pImg);
      setViewPunched(true);
    };
    pImg.src = URL.createObjectURL(blob);
  };

  const handlePunchSlotBoxes = () => {
    if (!imagePixels || !mask) {
      message.info('Chưa có ảnh hoặc dữ liệu mặt nạ lỗ để đục phẳng.');
      return;
    }
    const newMask = punchSlotBoxes(mask, imagePixels.imageData.data, canvasWidth, canvasHeight, slots);
    updateMaskAndPunchedImage(newMask);
    message.success('Đã đục sạch toàn bộ các vệt sáng theo khung ô slot!');
  };

  const applyBrush = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (toolMode === 'select' || !mask || !imagePixels) return;
    const stage = e.target.getStage();
    if (!stage) return;
    const pos = stage.getPointerPosition();
    if (!pos) return;

    const cx = Math.round(pos.x / zoom);
    const cy = Math.round(pos.y / zoom);

    if (cx < 0 || cx >= canvasWidth || cy < 0 || cy >= canvasHeight) return;

    const baseMask = currentWorkingMaskRef.current || mask;
    const updated = applyBrushToMask(
      baseMask,
      canvasWidth,
      canvasHeight,
      cx,
      cy,
      brushRadius,
      toolMode === 'erase' ? 1 : 0,
    );
    currentWorkingMaskRef.current = updated;
  };

  const commitBrush = () => {
    if (currentWorkingMaskRef.current) {
      updateMaskAndPunchedImage(currentWorkingMaskRef.current);
      currentWorkingMaskRef.current = null;
    }
  };

  // Konva Transformer gắn vào slot đang chọn
  useEffect(() => {
    if (!transformerRef.current || !stageRef.current) return;
    if (selectedSlotIndex === null) {
      transformerRef.current.nodes([]);
      return;
    }
    const selectedNode = stageRef.current.findOne(`.slot-${selectedSlotIndex}`);
    if (selectedNode) {
      transformerRef.current.nodes([selectedNode]);
      transformerRef.current.getLayer()?.batchDraw();
    } else {
      transformerRef.current.nodes([]);
    }
  }, [selectedSlotIndex, slots]);

  // Áp dụng Preset
  const handleApplyPreset = (presetId: string) => {
    const found = COMMON_PRESETS.find((p) => p.id === presetId);
    if (!found) return;

    const newSlots = presetSlots({
      rows: found.rows,
      cols: found.cols,
      canvasWidth,
      canvasHeight,
    });

    setSlots(newSlots);
    setAspectRatio(found.id);
    setSelectedSlotIndex(null);
    message.success(`Đã áp dụng bố cục ${found.label} (${newSlots.length} ô)`);
  };

  // Thêm slot thủ công
  const handleAddSlot = () => {
    const defaultW = Math.round(canvasWidth * 0.4);
    const defaultH = Math.round(canvasHeight * 0.25);
    const newSlot: SlotConfig = {
      x: Math.round((canvasWidth - defaultW) / 2),
      y: Math.round((canvasHeight - defaultH) / 2),
      width: defaultW,
      height: defaultH,
    };
    const next = [...slots, newSlot];
    setSlots(next);
    setSelectedSlotIndex(next.length - 1);
  };

  // Xóa slot
  const handleDeleteSlot = (index: number) => {
    const next = slots.filter((_, i) => i !== index);
    setSlots(next);
    if (selectedSlotIndex === index) setSelectedSlotIndex(null);
    else if (selectedSlotIndex !== null && selectedSlotIndex > index) {
      setSelectedSlotIndex(selectedSlotIndex - 1);
    }
  };

  // Cập nhật tọa độ khi Drag & Resize
  const handleSlotDragEnd = (index: number, e: Konva.KonvaEventObject<DragEvent>) => {
    const node = e.target;
    const currentSlot = slots[index];
    if (!currentSlot) return;

    const newX = Math.round(node.x());
    const newY = Math.round(node.y());

    const next = [...slots];
    next[index] = {
      ...currentSlot,
      x: Math.max(0, Math.min(canvasWidth - currentSlot.width, newX)),
      y: Math.max(0, Math.min(canvasHeight - currentSlot.height, newY)),
    };
    setSlots(next);
  };

  const handleSlotTransformEnd = (index: number, e: Konva.KonvaEventObject<Event>) => {
    const node = e.target;
    const currentSlot = slots[index];
    if (!currentSlot) return;

    const scaleX = Math.abs(node.scaleX());
    const scaleY = Math.abs(node.scaleY());
    node.scaleX(1);
    node.scaleY(1);

    const newW = Math.round(Math.max(20, currentSlot.width * scaleX));
    const newH = Math.round(Math.max(20, currentSlot.height * scaleY));

    const newX = Math.round(node.x());
    const newY = Math.round(node.y());

    const next = [...slots];
    next[index] = {
      x: Math.max(0, Math.min(canvasWidth - newW, newX)),
      y: Math.max(0, Math.min(canvasHeight - newH, newY)),
      width: newW,
      height: newH,
    };
    setSlots(next);
  };

  const handleUpdateSlotDirect = (index: number, field: keyof SlotConfig, value: number) => {
    const currentSlot = slots[index];
    if (!currentSlot) return;

    const next = [...slots];
    next[index] = {
      ...currentSlot,
      [field]: Math.round(Math.max(field === 'width' || field === 'height' ? 20 : 0, value)),
    };
    setSlots(next);
  };

  // Lưu Frame lên Server
  const handleSave = async () => {
    if (!name.trim()) {
      message.error('Vui lòng nhập tên frame');
      return;
    }
    if (slots.length === 0) {
      message.error('Frame cần ít nhất 1 ô slot ảnh');
      return;
    }

    const layoutConfig: LayoutConfig = {
      canvas_width: canvasWidth,
      canvas_height: canvasHeight,
      slots: slots.map((s) => ({
        x: Math.round(s.x),
        y: Math.round(s.y),
        width: Math.round(s.width),
        height: Math.round(s.height),
      })),
    };

    setIsSaving(true);
    try {
      if (editFrameId) {
        // Cập nhật layout frame đã có
        await framesAdminApi.updateFrameLayout(editFrameId, layoutConfig);
        await framesAdminApi.updateFrame(editFrameId, {
          name,
          aspect_ratio: aspectRatio,
          session_type_supported: sessionType,
          sort_order: sortOrder,
          is_active: isActive,
          type_style_id: typeStyleId,
        });
        message.success('Cập nhật cấu hình layout frame thành công!');
        navigate('/admin/frames');
      } else {
        // Tạo mới frame
        if (!file && !punchedBlob) {
          message.error('Vui lòng chọn file ảnh frame');
          setIsSaving(false);
          return;
        }

        const formData = new FormData();
        const fileToSend = punchedBlob
          ? new File([punchedBlob], `${name || 'frame'}.png`, { type: 'image/png' })
          : file!;

        formData.append('file', fileToSend);
        formData.append('name', name.trim());
        formData.append('aspect_ratio', aspectRatio);
        formData.append('session_type_supported', sessionType);
        formData.append('sort_order', String(sortOrder));
        formData.append('is_active', 'false');
        formData.append('layout_config', JSON.stringify(layoutConfig));

        if (typeStyleId) {
          formData.append('type_style_id', typeStyleId);
        }

        await framesAdminApi.createFrame(formData);
        message.success('Đã lưu frame mới ở trạng thái tạm ẩn (Inactive). Bật kích hoạt trong danh sách để hiển thị và thông báo cho người dùng!');
        navigate('/admin/frames');
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.message || err.message || 'Lỗi khi lưu frame';
      message.error(`Không thể lưu: ${errMsg}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fb] flex flex-col font-sans">
      {/* 1. Header Toolbar */}
      <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/admin/frames')}
            className="rounded-xl border-gray-200"
          >
            Quay lại
          </Button>
          <div className="h-5 w-[1px] bg-gray-200 mx-1" />
          <div>
            <h1 className="text-base font-black text-gray-900 tracking-tight flex items-center gap-2">
              <FileImageOutlined className="text-[#e94560]" />
              {editFrameId ? 'Chỉnh Sửa Vị Trí Lỗ (Layout Config)' : 'Import Frame Thiết Kế Bên Ngoài'}
            </h1>
            <p className="text-[11px] text-gray-400 font-medium">
              Tự động nhận diện lỗ trong suốt hoặc màu lỗ từ Photoshop, Figma, Canva...
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {slots.length > 0 && (
            <Button
              icon={<EyeOutlined />}
              onClick={() => setPreviewOpen(true)}
              className="rounded-xl font-bold text-xs"
            >
              Xem Thử Khung Ảnh
            </Button>
          )}

          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={isSaving}
            onClick={handleSave}
            disabled={!imageObj || slots.length === 0}
            className="bg-[#e94560] hover:bg-[#d63851] rounded-xl font-bold text-xs shadow-md shadow-[#e94560]/20"
          >
            {editFrameId ? 'Cập Nhật Layout' : 'Lưu Frame Vào Hệ Thống'}
          </Button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Canvas View & Toolstrip */}
        <div className="flex-1 flex flex-col bg-slate-900 relative">
          {/* Top Control Bar */}
          <div className="bg-slate-950/80 backdrop-blur px-5 py-2.5 border-b border-slate-800 flex items-center justify-between z-20 text-xs text-slate-300">
            {/* Detection Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">PHÁT HIỆN:</span>

              <Select
                size="small"
                value={detectionMode}
                onChange={(val) => {
                  setDetectionMode(val);
                  runDetection(imagePixels, val);
                }}
                options={[
                  { label: 'Tự Động (Auto)', value: 'auto' },
                  { label: 'Lỗ trong suốt (Alpha)', value: 'alpha' },
                  { label: 'Lỗ tô màu (Color)', value: 'color' },
                ]}
                className="w-36 text-xs"
              />

              {detectionMode === 'color' && (
                <>
                  <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700">
                    <span className="text-[10px] text-slate-400">Màu:</span>
                    {CANDIDATES.map((c) => (
                      <button
                        key={c.label}
                        onClick={() => {
                          const nextColor = { r: c.r, g: c.g, b: c.b };
                          setMarkerColor(nextColor);
                          runDetection(imagePixels, 'color', nextColor);
                        }}
                        className={`w-4 h-4 rounded-full border ${
                          markerColor.r === c.r && markerColor.g === c.g && markerColor.b === c.b
                            ? 'ring-2 ring-blue-400 scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: `rgb(${c.r}, ${c.g}, ${c.b})` }}
                        title={c.label}
                      />
                    ))}
                  </div>

                  <Tooltip title={`Độ nhạy dung sai màu: ${tolerance}`}>
                    <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-700 w-28">
                      <span className="text-[10px] text-slate-400">Nhạy:</span>
                      <Slider
                        min={10}
                        max={80}
                        value={tolerance}
                        onChange={(v) => {
                          setTolerance(v);
                          runDetection(imagePixels, 'color', markerColor, v, openRadius);
                        }}
                        className="flex-1 m-0"
                      />
                    </div>
                  </Tooltip>

                  <Tooltip title={`Làm mịn mép (bán kính mở): ${openRadius}px`}>
                    <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-700 w-28">
                      <span className="text-[10px] text-slate-400">Mịn:</span>
                      <Slider
                        min={0}
                        max={10}
                        value={openRadius}
                        onChange={(v) => {
                          setOpenRadius(v);
                          runDetection(imagePixels, 'color', markerColor, tolerance, v, edgeClean);
                        }}
                        className="flex-1 m-0"
                      />
                    </div>
                  </Tooltip>

                  <Tooltip title={`Dọn sạch viền sáng khử răng cưa / mép vệt trắng: ${edgeClean}px`}>
                    <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-0.5 rounded-lg border border-emerald-700/60 w-32 bg-emerald-950/20">
                      <span className="text-[10px] font-bold text-emerald-400">Dọn viền:</span>
                      <Slider
                        min={0}
                        max={8}
                        value={edgeClean}
                        onChange={(v) => {
                          setEdgeClean(v);
                          runDetection(imagePixels, 'color', markerColor, tolerance, openRadius, v);
                        }}
                        className="flex-1 m-0"
                      />
                    </div>
                  </Tooltip>
                </>
              )}

              {punchedImageObj && (
                <Tooltip title="Đục phẳng sạch toàn bộ các vệt trắng trong khung các ô slot">
                  <Button
                    size="small"
                    icon={<ScissorOutlined className="text-amber-400" />}
                    onClick={handlePunchSlotBoxes}
                    className="bg-amber-950/40 border-amber-700/60 text-amber-200 text-xs rounded-lg hover:bg-amber-900/50"
                  >
                    Đục phẳng ô
                  </Button>
                </Tooltip>
              )}

              {/* Công cụ Cọ đục thủ công */}
              {punchedImageObj && (
                <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-700">
                  <button
                    onClick={() => setToolMode('select')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 ${
                      toolMode === 'select' ? 'bg-[#e94560] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                    title="Chế độ chọn và kéo chỉnh ô slot"
                  >
                    <DragOutlined /> Chọn
                  </button>
                  <button
                    onClick={() => setToolMode('erase')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 ${
                      toolMode === 'erase' ? 'bg-red-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                    title="Cọ đục thêm: Quét chuột vào các vệt trắng sót lại để đục sạch"
                  >
                    <ScissorOutlined /> Cọ đục
                  </button>
                  <button
                    onClick={() => setToolMode('restore')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 ${
                      toolMode === 'restore' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                    title="Cọ khôi phục: Quét chuột để lấy lại chi tiết nếu lỡ đục lẹm"
                  >
                    <HighlightOutlined /> Cọ bù
                  </button>

                  {toolMode !== 'select' && (
                    <div className="flex items-center gap-1 px-2 border-l border-slate-700 ml-1">
                      <span className="text-[10px] text-slate-400">Size:</span>
                      <Slider
                        min={4}
                        max={40}
                        value={brushRadius}
                        onChange={setBrushRadius}
                        className="w-16 m-0"
                      />
                    </div>
                  )}
                </div>
              )}

              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={isProcessing}
                onClick={() => runDetection()}
                className="bg-slate-800 border-slate-700 text-slate-200 text-xs rounded-lg"
              >
                Phát hiện lại
              </Button>

              <Dropdown
                menu={{
                  items: COMMON_PRESETS.map((p) => ({
                    key: p.id,
                    label: p.label,
                    onClick: () => handleApplyPreset(p.id),
                  })),
                }}
              >
                <Button size="small" icon={<AppstoreOutlined />} className="bg-slate-800 border-slate-700 text-slate-200 text-xs rounded-lg">
                  Áp Preset
                </Button>
              </Dropdown>

              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={handleAddSlot}
                className="bg-slate-800 border-slate-700 text-slate-200 text-xs rounded-lg"
              >
                + Thêm ô
              </Button>
            </div>

            {/* View Mode Controls */}
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white">
                <Switch
                  size="small"
                  checked={showSamplePhotos}
                  onChange={setShowSamplePhotos}
                />
                <span>Mẫu ảnh</span>
              </label>

              {punchedImageObj && (
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white">
                  <Switch
                    size="small"
                    checked={viewPunched}
                    onChange={setViewPunched}
                  />
                  <span>Đã đục lỗ</span>
                </label>
              )}

              {/* Zoom Buttons */}
              <div className="flex items-center gap-1 bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-700">
                <button
                  onClick={() => setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))}
                  className="p-1 hover:text-white"
                >
                  <ZoomOutOutlined />
                </button>
                <span className="font-mono text-[11px] w-10 text-center font-bold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))}
                  className="p-1 hover:text-white"
                >
                  <ZoomInOutlined />
                </button>
                <button
                  onClick={() => fitZoom(canvasWidth, canvasHeight)}
                  className="p-1 hover:text-white border-l border-slate-700 ml-1 pl-1"
                  title="Fit màn hình"
                >
                  <ExpandOutlined />
                </button>
              </div>
            </div>
          </div>

          {/* Warnings Bar */}
          {warnings.length > 0 && (
            <div className="bg-amber-950/80 border-b border-amber-900/60 px-5 py-2 text-xs text-amber-200 flex items-center gap-2">
              <WarningOutlined className="text-amber-400" />
              <span>{warnings[0]}</span>
            </div>
          )}

          {/* Canvas Working Area */}
          <div
            ref={containerRef}
            className="flex-1 overflow-auto flex items-center justify-center p-8 relative select-none"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(255, 255, 255, 0.05) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            {isProcessing && (
              <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm z-30 flex flex-col items-center justify-center text-white gap-3">
                <Spin size="large" />
                <span className="text-xs font-bold text-slate-300">Đang phân tích và xử lý ảnh frame...</span>
              </div>
            )}

            {!imageObj ? (
              /* Dropzone khi chưa có ảnh */
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-full max-w-lg p-12 border-2 border-dashed border-slate-700 hover:border-[#e94560] rounded-3xl bg-slate-950/50 hover:bg-slate-950/80 text-center cursor-pointer transition-all duration-300 group"
              >
                <div className="w-20 h-20 rounded-2xl bg-slate-800 text-[#e94560] group-hover:bg-[#e94560] group-hover:text-white flex items-center justify-center mx-auto mb-4 text-3xl transition-all">
                  <UploadOutlined />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Chọn file Frame thiết kế của bạn</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mb-4 leading-relaxed">
                  Hỗ trợ định dạng <b>PNG</b> (có lỗ trong suốt), <b>WebP</b> hoặc ảnh có lỗ tô màu đồng nhất (trắng/xanh).
                </p>
                <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#e94560] text-white text-xs font-bold shadow-lg shadow-[#e94560]/30">
                  <UploadOutlined /> Tải lên từ máy tính
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>
            ) : (
              /* Konva Stage */
              <div
                className="relative shadow-2xl rounded-lg overflow-hidden border border-slate-700"
                style={{
                  width: canvasWidth * zoom,
                  height: canvasHeight * zoom,
                  backgroundImage:
                    'repeating-conic-gradient(#1e293b 0% 25%, #0f172a 0% 50%) 50% / 20px 20px',
                }}
              >
                <Stage
                  ref={stageRef}
                  width={canvasWidth * zoom}
                  height={canvasHeight * zoom}
                  scaleX={zoom}
                  scaleY={zoom}
                  onMouseDown={(e) => {
                    if (toolMode !== 'select') {
                      isBrushingRef.current = true;
                      applyBrush(e);
                    } else if (e.target === e.target.getStage()) {
                      setSelectedSlotIndex(null);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (isBrushingRef.current && toolMode !== 'select') {
                      applyBrush(e);
                    }
                  }}
                  onMouseUp={() => {
                    if (isBrushingRef.current) {
                      isBrushingRef.current = false;
                      commitBrush();
                    }
                  }}
                >
                  <Layer>
                    {/* Layer 1: Ảnh mẫu nếu bật xem trước */}
                    {showSamplePhotos &&
                      sampleImages.length > 0 &&
                      slots.map((slot, i) => {
                        const img = sampleImages[i % sampleImages.length];
                        return (
                          <KonvaImage
                            key={`sample-${i}`}
                            image={img}
                            x={slot.x}
                            y={slot.y}
                            width={slot.width}
                            height={slot.height}
                            listening={false}
                          />
                        );
                      })}

                    {/* Layer 2: Ảnh Frame */}
                    <KonvaImage
                      image={viewPunched && punchedImageObj ? punchedImageObj : imageObj}
                      x={0}
                      y={0}
                      width={canvasWidth}
                      height={canvasHeight}
                      listening={false}
                    />

                    {/* Layer 3: Các ô Slots tương tác */}
                    {slots.map((slot, i) => {
                      const isSelected = selectedSlotIndex === i && toolMode === 'select';
                      return (
                        <KonvaGroup
                          key={`slot-group-${i}`}
                          name={`slot-${i}`}
                          x={slot.x}
                          y={slot.y}
                          width={slot.width}
                          height={slot.height}
                          draggable={toolMode === 'select'}
                          listening={toolMode === 'select'}
                          onDragEnd={(e) => handleSlotDragEnd(i, e)}
                          onTransformEnd={(e) => handleSlotTransformEnd(i, e)}
                          onClick={() => setSelectedSlotIndex(i)}
                          onTap={() => setSelectedSlotIndex(i)}
                        >
                          <Rect
                            width={slot.width}
                            height={slot.height}
                            fill={
                              isSelected
                                ? 'rgba(233, 69, 96, 0.25)'
                                : 'rgba(59, 130, 246, 0.15)'
                            }
                            stroke={isSelected ? '#e94560' : '#3b82f6'}
                            strokeWidth={isSelected ? 3 : 2}
                            dash={isSelected ? undefined : [8, 4]}
                          />
                          {/* Số thứ tự slot: listening={false} để không bắt sự kiện kéo nhầm */}
                          <KonvaGroup
                            x={Math.max(0, slot.width / 2 - 16)}
                            y={Math.max(0, slot.height / 2 - 16)}
                            listening={false}
                          >
                            <Rect
                              width={32}
                              height={32}
                              fill={isSelected ? '#e94560' : '#1e293b'}
                              cornerRadius={8}
                              shadowBlur={4}
                              shadowOpacity={0.4}
                            />
                            <KonvaText
                              text={`#${i + 1}`}
                              width={32}
                              height={32}
                              align="center"
                              verticalAlign="middle"
                              fill="#ffffff"
                              fontFamily="sans-serif"
                              fontSize={14}
                              fontStyle="bold"
                            />
                          </KonvaGroup>
                        </KonvaGroup>
                      );
                    })}

                    {/* Transformer */}
                    <Transformer
                      ref={transformerRef}
                      rotateEnabled={false}
                      keepRatio={false}
                      ignoreStroke={true}
                      enabledAnchors={[
                        'top-left',
                        'top-right',
                        'bottom-left',
                        'bottom-right',
                        'top-center',
                        'bottom-center',
                        'middle-left',
                        'middle-right',
                      ]}
                      boundBoxFunc={(oldBox, newBox) => {
                        if (Math.abs(newBox.width) < 20 || Math.abs(newBox.height) < 20) {
                          return oldBox;
                        }
                        return newBox;
                      }}
                      borderStroke="#e94560"
                      anchorStroke="#e94560"
                      anchorFill="#ffffff"
                      anchorSize={8}
                    />
                  </Layer>
                </Stage>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Metadata & Slot Inspector */}
        <div className="w-80 md:w-96 bg-white border-l border-gray-200 flex flex-col justify-between overflow-y-auto">
          <div className="p-5 space-y-6">
            {/* Section 1: Thông tin cơ bản */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  THÔNG TIN FRAME
                </span>
                {imageObj && (
                  <span className="text-[10px] font-mono text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    {canvasWidth} × {canvasHeight} px
                  </span>
                )}
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Tên Frame *</label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Sweet Moments 4 Slots"
                    className="rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Chủ đề Phong cách</label>
                  <Select
                    value={typeStyleId}
                    onChange={setTypeStyleId}
                    placeholder="Chọn chủ đề phong cách"
                    allowClear
                    className="w-full text-xs"
                    options={typeStylesData?.items?.map((ts: any) => ({
                      label: ts.name,
                      value: ts.id,
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Loại Phiên Chụp</label>
                  <Radio.Group
                    value={sessionType}
                    onChange={(e) => setSessionType(e.target.value)}
                    className="w-full grid grid-cols-3 text-center text-xs"
                    buttonStyle="solid"
                  >
                    <Radio.Button value="single" className="text-xs">Solo</Radio.Button>
                    <Radio.Button value="group" className="text-xs">Group</Radio.Button>
                    <Radio.Button value="both" className="text-xs">Cả hai</Radio.Button>
                  </Radio.Group>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Bố cục / Tỷ lệ</label>
                    <Select
                      value={aspectRatio}
                      onChange={setAspectRatio}
                      className="w-full text-xs"
                      options={[
                        { label: 'Dải 1×4', value: '1x4' },
                        { label: 'Lưới 2×2', value: '2x2' },
                        { label: 'Lưới 2×3', value: '2x3' },
                        { label: 'Lưới 3×2', value: '3x2' },
                        { label: 'Lưới 4×2', value: '4x2' },
                        { label: 'Lưới 2×4', value: '2x4' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Thứ tự ưu tiên</label>
                    <InputNumber
                      value={sortOrder}
                      onChange={(v) => setSortOrder(v ?? 0)}
                      className="w-full rounded-xl text-xs"
                      min={0}
                    />
                  </div>
                </div>

                {editFrameId ? (
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <span className="text-xs font-bold text-gray-700">Kích hoạt hiển thị</span>
                    <Switch checked={isActive} onChange={setIsActive} />
                  </div>
                ) : (
                  <div className="pt-2 border-t border-gray-100 text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-2 font-medium">
                    Frame tạo mới sẽ ở trạng thái <b>Tạm ẩn (Inactive)</b>. Vào trang Quản lý Frame để bật kích hoạt & gửi thông báo cho người dùng.
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Danh sách ô Slots */}
            <div className="pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  DANH SÁCH Ô SLOT ({slots.length})
                </span>
                {slots.length > 0 && (
                  <button
                    onClick={() => setSlots([])}
                    className="text-[11px] text-red-500 hover:underline"
                  >
                    Xóa hết
                  </button>
                )}
              </div>

              {slots.length === 0 ? (
                <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-400 text-xs">
                  Chưa có ô slot nào. Nhấn "+ Thêm ô" hoặc "Áp Preset" để tạo.
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {slots.map((s, idx) => {
                    const isSelected = selectedSlotIndex === idx;
                    return (
                      <div
                        key={idx}
                        onClick={() => setSelectedSlotIndex(idx)}
                        className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-pink-50/70 border-[#e94560] text-gray-900 shadow-sm'
                            : 'bg-white border-gray-100 hover:border-gray-300 text-gray-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-[11px] ${
                                isSelected ? 'bg-[#e94560] text-white' : 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <div className="font-mono text-[11px]">
                              <span>x:{Math.round(s.x)} y:{Math.round(s.y)}</span>
                              <span className="text-gray-400 ml-1.5">
                                ({Math.round(s.width)}×{Math.round(s.height)}px)
                              </span>
                            </div>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSlot(idx);
                            }}
                            className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                            title="Xóa ô này"
                          >
                            <DeleteOutlined />
                          </button>
                        </div>

                        {/* Bộ điều khiển tinh chỉnh số đo khi ô đang được chọn */}
                        {isSelected && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-3 pt-2.5 border-t border-pink-200/60 grid grid-cols-2 gap-2"
                          >
                            <div>
                              <span className="text-[10px] font-bold text-gray-500">Tọa độ X (px):</span>
                              <InputNumber
                                size="small"
                                value={Math.round(s.x)}
                                min={0}
                                max={canvasWidth - 20}
                                onChange={(val) => handleUpdateSlotDirect(idx, 'x', val ?? 0)}
                                className="w-full text-xs rounded-lg mt-0.5"
                              />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-gray-500">Tọa độ Y (px):</span>
                              <InputNumber
                                size="small"
                                value={Math.round(s.y)}
                                min={0}
                                max={canvasHeight - 20}
                                onChange={(val) => handleUpdateSlotDirect(idx, 'y', val ?? 0)}
                                className="w-full text-xs rounded-lg mt-0.5"
                              />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-gray-500">Rộng (W px):</span>
                              <InputNumber
                                size="small"
                                value={Math.round(s.width)}
                                min={20}
                                max={canvasWidth}
                                onChange={(val) => handleUpdateSlotDirect(idx, 'width', val ?? 20)}
                                className="w-full text-xs rounded-lg mt-0.5"
                              />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-gray-500">Cao (H px):</span>
                              <InputNumber
                                size="small"
                                value={Math.round(s.height)}
                                min={20}
                                max={canvasHeight}
                                onChange={(val) => handleUpdateSlotDirect(idx, 'height', val ?? 20)}
                                className="w-full text-xs rounded-lg mt-0.5"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-4 bg-gray-50 border-t border-gray-200 space-y-2">
            <Button
              block
              size="large"
              type="primary"
              icon={<SaveOutlined />}
              loading={isSaving}
              onClick={handleSave}
              disabled={!imageObj || slots.length === 0}
              className="bg-[#e94560] hover:bg-[#d63851] rounded-xl font-bold shadow-md shadow-[#e94560]/20"
            >
              {editFrameId ? 'Cập Nhật Layout' : 'Lưu Frame'}
            </Button>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <FramePreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          onEdit={() => setPreviewOpen(false)}
          frame={{
            id: editFrameId || 'preview',
            name: name || 'Xem thử Frame',
            image_url: punchedBlob ? URL.createObjectURL(punchedBlob) : imageObj?.src || '',
            width: canvasWidth,
            height: canvasHeight,
            aspect_ratio: aspectRatio,
            session_type_supported: sessionType,
            layout_config: {
              canvas_width: canvasWidth,
              canvas_height: canvasHeight,
              slots,
            },
            is_active: isActive,
            sort_order: sortOrder,
            rating: 5,
            rating_count: 1,
            usage_count: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }}
        />
      )}
    </div>
  );
};

export default FrameImportPage;
