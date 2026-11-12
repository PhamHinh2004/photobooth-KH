import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { roomsApi, type RoomAlbumResponse } from '../api/rooms.api';
import { Button, Typography, Card, Spin, Alert, Tag, Row, Col, Modal, message } from 'antd';
import {
  DownloadOutlined,
  ClockCircleOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  FileGifOutlined,
  LockOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';

const { Title, Text, Paragraph } = Typography;

export default function GroupAlbumPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [album, setAlbum] = useState<RoomAlbumResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<{ url: string; type: 'image' | 'video' } | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  useEffect(() => {
    async function fetchAlbum() {
      if (!code) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await roomsApi.getAlbum(code);
        setAlbum(data);
      } catch (err: any) {
        setErrorMsg(err.message || 'Không thể truy cập thư mục ảnh nhóm');
      } finally {
        setLoading(false);
      }
    }
    fetchAlbum();
  }, [code]);

  // Tải file trực tiếp về máy
  const downloadFile = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Tải tất cả file
  const handleDownloadAll = async () => {
    if (!album) return;
    setDownloadingAll(true);
    message.loading({ content: 'Đang chuẩn bị tải toàn bộ file...', key: 'dl' });

    let delay = 0;
    // Tải toàn bộ ảnh
    album.photos.forEach((photo, idx) => {
      setTimeout(() => {
        downloadFile(photo.url, `Photobooth_Photo_${code}_${idx + 1}.png`);
      }, delay);
      delay += 400;
    });

    // Tải video
    if (album.recording?.url) {
      setTimeout(() => {
        downloadFile(album.recording!.url, `Photobooth_Video_${code}.webm`);
      }, delay);
      delay += 400;
    }

    // Tải GIF
    if (album.gif?.url) {
      setTimeout(() => {
        downloadFile(album.gif!.url, `Photobooth_Gif_${code}.gif`);
      }, delay);
      delay += 400;
    }

    setTimeout(() => {
      setDownloadingAll(false);
      message.success({ content: 'Đã gửi lệnh tải tất cả file về máy!', key: 'dl' });
    }, delay + 200);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Spin size="large" />
        <Paragraph className="mt-4 text-slate-500 font-medium">Đang tải thư mục lưu trữ ảnh nhóm...</Paragraph>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Card className="max-w-md w-full text-center shadow-lg rounded-2xl border-rose-100">
          <div className="w-16 h-16 mx-auto mb-4 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 text-2xl">
            <LockOutlined />
          </div>
          <Title level={4} className="text-slate-800">Không thể truy cập thư mục</Title>
          <Paragraph className="text-slate-500 mb-6">{errorMsg}</Paragraph>
          <Button type="primary" onClick={() => navigate('/')} icon={<ArrowLeftOutlined />}>
            Về Trang Chủ
          </Button>
        </Card>
      </div>
    );
  }

  if (!album) return null;

  const expireDate = new Date(album.room.expiresAt);
  const diffDays = Math.max(0, Math.ceil((expireDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

  return (
    <div className="min-h-screen bg-slate-50/60 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Banner */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Tag color="purple" className="px-3 py-1 text-sm font-semibold rounded-full">
                Phòng #{album.room.roomCode}
              </Tag>
              <Tag color="cyan" className="px-3 py-1 text-sm rounded-full">
                {album.room.editPolicy === 'host_only' && '1 ảnh (Trưởng nhóm edit)'}
                {album.room.editPolicy === 'all_participants' && `${album.photos.length} ảnh (Tất cả tự edit)`}
                {album.room.editPolicy === 'collaborative' && '1 ảnh (Cùng edit canvas)'}
              </Tag>
            </div>
            <Title level={2} className="!mb-1 text-slate-800">
              📁 Thư Mục Lưu Trữ Kỷ Niệm Nhóm
            </Title>
            <Text type="secondary" className="text-sm">
              Chỉ dành cho các thành viên đã tham gia buổi chụp này.
            </Text>
          </div>

          <Button
            type="primary"
            size="large"
            icon={<DownloadOutlined />}
            loading={downloadingAll}
            onClick={handleDownloadAll}
            className="h-12 px-6 rounded-xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 border-none shadow-md shadow-indigo-100"
          >
            Tải Toàn Bộ Album (Ảnh + Video + GIF)
          </Button>
        </div>

        {/* Cảnh báo 7 ngày */}
        <Alert
          message={
            <div className="flex items-center gap-2 text-rose-700 font-bold">
              <ClockCircleOutlined className="text-lg" />
              <span>Thời gian lưu trữ: Còn {diffDays} ngày (Hết hạn vào {expireDate.toLocaleDateString('vi-VN')} {expireDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})</span>
            </div>
          }
          description="⚠️ Lưu ý: Vì lý do bảo mật và tối ưu dung lượng, thư mục này sẽ tự động xóa vĩnh viễn sau 7 ngày kể từ khi hoàn tất. Quý khách vui lòng tải toàn bộ ảnh, video và gif về máy của mình sớm!"
          type="warning"
          showIcon={false}
          className="rounded-2xl border-amber-200 bg-amber-50/80 p-4"
        />

        {/* Danh sách Ảnh Hoàn Tất */}
        <Card
          className="rounded-3xl shadow-sm border-slate-100"
          title={
            <div className="flex items-center gap-2 text-slate-800 font-bold">
              <PictureOutlined className="text-indigo-600 text-lg" />
              <span>Bộ Ảnh Kỷ Niệm Hoàn Chỉnh ({album.photos.length})</span>
            </div>
          }
        >
          <Row gutter={[20, 20]}>
            {album.photos.map((photo, index) => (
              <Col xs={24} sm={12} md={8} key={photo.id}>
                <div className="group relative bg-slate-100 rounded-2xl overflow-hidden border border-slate-200/80 shadow-sm transition hover:shadow-md">
                  <div
                    className="aspect-[3/4] cursor-pointer overflow-hidden bg-slate-200 flex items-center justify-center"
                    onClick={() => setPreviewMedia({ url: photo.url, type: 'image' })}
                  >
                    <img
                      src={photo.url}
                      alt={`Ảnh ${index + 1}`}
                      className="w-full h-full object-contain transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  </div>
                  <div className="p-3 bg-white flex items-center justify-between">
                    <div>
                      <Text strong className="text-xs text-slate-700 block truncate max-w-[120px]">
                        {photo.ownerName}
                      </Text>
                      <Text type="secondary" className="text-[11px]">
                        Ảnh #{index + 1}
                      </Text>
                    </div>
                    <Button
                      size="small"
                      type="text"
                      icon={<DownloadOutlined className="text-indigo-600 text-base" />}
                      onClick={() => downloadFile(photo.url, `Photobooth_${code}_photo_${index + 1}.png`)}
                    />
                  </div>
                </div>
              </Col>
            ))}
          </Row>
        </Card>

        {/* Video & GIF Hậu Trường */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Video Hậu Trường */}
          <Card
            className="rounded-3xl shadow-sm border-slate-100"
            title={
              <div className="flex items-center gap-2 text-slate-800 font-bold">
                <VideoCameraOutlined className="text-purple-600 text-lg" />
                <span>Video Hậu Trường (Behind The Scenes)</span>
              </div>
            }
          >
            {album.recording?.url ? (
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                  <video src={album.recording.url} controls className="w-full h-full object-contain" />
                </div>
                <Button
                  block
                  icon={<DownloadOutlined />}
                  onClick={() => downloadFile(album.recording!.url, `Photobooth_${code}_video.webm`)}
                  className="rounded-xl font-medium"
                >
                  Tải Video Hậu Trường (.webm)
                </Button>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400">Không có video hậu trường cho buổi chụp này</div>
            )}
          </Card>

          {/* GIF Hậu Trường */}
          <Card
            className="rounded-3xl shadow-sm border-slate-100"
            title={
              <div className="flex items-center gap-2 text-slate-800 font-bold">
                <FileGifOutlined className="text-pink-600 text-lg" />
                <span>Animation GIF Nhóm</span>
              </div>
            }
          >
            {album.gif?.url ? (
              <div className="space-y-4">
                <div
                  className="rounded-2xl overflow-hidden bg-slate-100 aspect-video flex items-center justify-center cursor-pointer"
                  onClick={() => setPreviewMedia({ url: album.gif!.url, type: 'image' })}
                >
                  <img src={album.gif.url} alt="GIF" className="w-full h-full object-contain" />
                </div>
                <Button
                  block
                  icon={<DownloadOutlined />}
                  onClick={() => downloadFile(album.gif!.url, `Photobooth_${code}_animation.gif`)}
                  className="rounded-xl font-medium"
                >
                  Tải Ảnh Động GIF (.gif)
                </Button>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400">Không có GIF cho buổi chụp này</div>
            )}
          </Card>
        </div>
      </div>

      {/* Modal Preview phóng to */}
      <Modal
        open={!!previewMedia}
        footer={null}
        onCancel={() => setPreviewMedia(null)}
        width={700}
        centered
        className="rounded-3xl overflow-hidden"
      >
        {previewMedia && (
          <div className="p-2 flex items-center justify-center">
            <img src={previewMedia.url} alt="Preview" className="max-h-[80vh] w-auto object-contain rounded-xl" />
          </div>
        )}
      </Modal>
    </div>
  );
}

