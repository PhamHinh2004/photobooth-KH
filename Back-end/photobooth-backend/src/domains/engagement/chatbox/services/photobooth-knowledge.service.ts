import { Injectable } from '@nestjs/common';
import { Frame, FrameAspectRatio, SessionTypeSupported } from '../../../photobooth/frames/entities/frame.entity';
import { ChatPoseStyle } from '../dto/chat-message.dto';
import { CaptionMood } from '../dto/suggest-caption.dto';
import { RequestLang } from '../../../../core/utils/request-lang.util';

export interface FrameAnalysisResult {
  frameId: string;
  name: string;
  aspectRatio: string;
  dimensions: { width: number; height: number };
  slotsCount: number;
  sessionType: SessionTypeSupported;
  suitability: {
    single: { score: number; reason: string };
    group2to3: { score: number; reason: string };
    group4plus: { score: number; reason: string };
  };
  recommendationNote: string;
}

@Injectable()
export class PhotoboothKnowledgeService {
  /**
   * Phân tích chuyên sâu 1 Frame theo kích thước, số lượng slots và bố cục
   */
  analyzeFrame(frame: Frame, lang: RequestLang = 'vi'): FrameAnalysisResult {
    const isEn = lang === 'en';
    const slotsCount = frame.layout_config?.slots?.length || 4;
    const ratio = frame.aspect_ratio || FrameAspectRatio.GRID_2X2;

    const result: FrameAnalysisResult = {
      frameId: frame.id,
      name: frame.name,
      aspectRatio: ratio,
      dimensions: { width: frame.width, height: frame.height },
      slotsCount,
      sessionType: frame.session_type_supported,
      suitability: {
        single: {
          score: 7,
          reason: isEn ? 'Easy to adjust for solo shoots' : 'Chụp đơn dễ dàng điều chỉnh',
        },
        group2to3: {
          score: 8,
          reason: isEn ? 'Well suited for small groups of 2–3' : 'Phù hợp nhóm nhỏ',
        },
        group4plus: {
          score: 6,
          reason: isEn ? 'Needs careful positioning so faces are not blocked' : 'Cần chú ý góc đứng',
        },
      },
      recommendationNote: '',
    };

    if (ratio === FrameAspectRatio.STRIP_1X4) {
      result.suitability.single = {
        score: 10,
        reason: isEn
          ? 'Classic Korean-style 1x4 vertical strip frame—ideal for solo or bestie duo close-ups highlighting facial expressions.'
          : 'Khung dải 1x4 (Strip) kinh điển kiểu Hàn Quốc cực kỳ hợp chụp đơn hoặc đôi bạn thân, chụp nửa người/cận cảnh tôn trọn khuôn mặt.',
      };
      result.suitability.group4plus = {
        score: 4,
        reason: isEn
          ? 'Narrow vertical 1x4 slots feel cramped for 4+ people and people in the back risk getting obscured.'
          : 'Khung 1x4 dọc có slot hẹp, nhóm 4 người sẽ phải đứng chen chúc dễ bị che mặt người đứng sau.',
      };
      result.recommendationNote = isEn
        ? 'Best for: 1 person or a duo of 2.'
        : 'Phù hợp nhất: Chụp 1 người hoặc cặp đôi 2 người.';
    } else if (ratio === FrameAspectRatio.GRID_2X2) {
      result.suitability.single = {
        score: 9,
        reason: isEn
          ? '4 balanced square slots—great for solo shoots mixing 4 angles (left, right, front, bright smile).'
          : '4 ô vuông cân đối, chụp đơn thay đổi 4 góc mặt (nghiêng trái, nghiêng phải, chính diện, cười tươi) rất ấn tượng.',
      };
      result.suitability.group4plus = {
        score: 7,
        reason: isEn
          ? 'Works for groups of 4 with a 2-seated front / 2-standing back formation.'
          : 'Có thể chụp nhóm 4 người nếu chia đội hình 2 ngồi trước 2 đứng sau.',
      };
      result.recommendationNote = isEn
        ? 'All-rounder fan-favorite layout, ideal for 1 to 4 people.'
        : 'Khung quốc dân đa năng, phù hợp từ 1 đến 4 người.';
    } else if (ratio === FrameAspectRatio.GRID_4X2 || ratio === FrameAspectRatio.GRID_2X4 || ratio === FrameAspectRatio.GRID_2X4_HORIZONTAL || ratio === FrameAspectRatio.GRID_2X4_VERTICAL) {
      result.suitability.single = {
        score: 6,
        reason: isEn
          ? '8 solo shots require planning plenty of distinct poses so frames do not feel repetitive.'
          : '8 ô ảnh chụp đơn đòi hỏi bạn phải nghĩ nhiều pose liên tục để không bị lặp.',
      };
      result.suitability.group4plus = {
        score: 10,
        reason: isEn
          ? 'Top pick for groups of 3–6! The 8-slot layout splits naturally into 2 rounds (4 shots each) so everyone gets to shine.'
          : 'Tuyệt phẩm cho nhóm từ 3 - 6 người! Bố cục 8 ô cho phép chia thành 2 hiệp chụp (mỗi hiệp 4 shot) giúp cả nhóm thỏa sức đổi concept và ai cũng có cơ hội nổi bật.',
      };
      result.recommendationNote = isEn
        ? '#1 choice for 4-person friend squads or team-building memories!'
        : 'Số 1 cho hội bạn thân 4 người hoặc teambuilding kỷ niệm!';
    } else if (ratio === FrameAspectRatio.GRID_3X2 || ratio === FrameAspectRatio.GRID_2X3) {
      result.suitability.group4plus = {
        score: 9,
        reason: isEn
          ? '6 spacious slots make it easy to arrange 2 front and 2–3 back without clipping heads.'
          : '6 ô ảnh có tỷ lệ khung hình thoáng đãng, dễ dàn hàng ngang 2 người trước 2 người sau mà không lo mất góc.',
      };
      result.recommendationNote = isEn
        ? 'Well-balanced and reliable for groups of 3–5 friends.'
        : 'Rất cân đối và ổn định cho nhóm 3-5 bạn.';
    } else if (ratio === FrameAspectRatio.LAYOUT_5_3_2 || ratio === FrameAspectRatio.LAYOUT_5_2_3) {
      result.suitability.single = {
        score: 8,
        reason: isEn
          ? 'Distinctive 5-slot staggered grid gives strong variety without feeling too long.'
          : 'Bố cục 5 ô so le độc đáo, đủ đa dạng biểu cảm mà không quá nhiều lượt chụp.',
      };
      result.suitability.group2to3 = {
        score: 9,
        reason: isEn
          ? 'Great balance for mixing full-group shots and duo pairings.'
          : 'Rất cân đối khi chia ảnh tập thể và ảnh ghép cặp.',
      };
      result.suitability.group4plus = {
        score: 10,
        reason: isEn
          ? 'Tailor-made for 5-person groups with staggered 3-2 or 2-3 rows.'
          : 'Thiết kế tối ưu cho nhóm 5 người với 2 hàng so le (3-2 hoặc 2-3), mỗi người một ô hoặc chụp đồng bộ.',
      };
      result.recommendationNote = isEn
        ? 'Best match for a group of 5 or a 5-moment keepsake.'
        : 'Lựa chọn chuẩn nhất cho nhóm 5 người hoặc bộ 5 khoảnh khắc.';
    } else if (ratio === FrameAspectRatio.LAYOUT_7_4_3 || ratio === FrameAspectRatio.LAYOUT_7_3_4) {
      result.suitability.single = {
        score: 7,
        reason: isEn
          ? 'Rich 7-slot layout—great if you want lots of angles in one sheet.'
          : '7 ô ảnh phong phú, phù hợp nếu bạn thích nhiều góc chụp trong một tấm.',
      };
      result.suitability.group2to3 = {
        score: 8,
        reason: isEn
          ? 'Plenty of rounds to capture lots of candid moments together.'
          : 'Thoải mái chụp nhiều lượt để lưu trọn kỷ niệm.',
      };
      result.suitability.group4plus = {
        score: 10,
        reason: isEn
          ? 'Designed specifically for 7-person crews (4-3 or 3-4 rows) with zero wasted slots.'
          : 'Thiết kế chuyên biệt cho nhóm đông 7 người (4-3 hoặc 3-4) giúp bố cục hài hòa, không bị thừa hoặc thiếu ô.',
      };
      result.recommendationNote = isEn
        ? 'Optimal pick for 7-person groups or large squads.'
        : 'Lựa chọn tối ưu cho nhóm 7 người hoặc nhóm đông.';
    }

    return result;
  }

  /**
   * Sinh kịch bản Pose thông minh dựa trên tỷ lệ frame, số người và style
   */
  generatePoseScript(
    ratio: string,
    memberCount: number,
    style: ChatPoseStyle = ChatPoseStyle.VUI_VE,
    lang: RequestLang = 'vi',
  ): {
    title: string;
    overview: string;
    rounds: { roundNumber: number; description: string; shots: { shotNumber: number; poseName: string; instructions: string; tip: string }[] }[];
    generalTips: string[];
  } {
    const isEn = lang === 'en';
    const isSingle = memberCount === 1;

    if (isSingle) {
      if (isEn) {
        return {
          title: `Solo Pose Script — ${this.getStyleLabel(style, lang)}`,
          overview:
            'Focus on expressive facial angles, confident eye contact with the camera lens, and relaxed natural hand movements.',
          rounds: [
            {
              roundNumber: 1,
              description: 'Warm-up with your strongest angles (First 4 shots)',
              shots: [
                {
                  shotNumber: 1,
                  poseName: 'Elegant 45° Side Profile',
                  instructions: 'Turn your face 45 degrees toward your best light side, look toward the lens, and give a soft smile.',
                  tip: 'Slightly lower your chin for a sharper jawline.',
                },
                {
                  shotNumber: 2,
                  poseName: 'Soft Cheek / Hair Touch',
                  instructions: 'Lightly touch your cheekbone or tuck hair behind your ear with a bright, natural smile.',
                  tip: 'Keep fingers relaxed instead of pressing against your cheek.',
                },
                {
                  shotNumber: 3,
                  poseName: 'Playful Wink & K-Idol V-Sign',
                  instructions: 'Give one-eye wink and hold a small V-sign close to your chin Korean-photobooth style.',
                  tip: 'Keep the energy light and playful.',
                },
                {
                  shotNumber: 4,
                  poseName: 'Cheek Heart Finale',
                  instructions: 'Cup one hand into a half-heart against your cheek and tilt your head gently.',
                  tip: 'Blink naturally right before the countdown hits 1.',
                },
              ],
            },
          ],
          generalTips: [
            'Stand about 1.2m–1.5m from the camera for flattering framing.',
            'Take a quick breath between the 5-second countdowns so your smile stays fresh.',
          ],
        };
      }

      return {
        title: `Kịch bản Chụp Đơn - Phong cách ${this.getStyleLabel(style, lang)}`,
        overview: 'Tập trung vào biểu cảm khuôn mặt, ánh mắt nhìn thẳng vào ống kính và các chuyển động tay tự nhiên.',
        rounds: [
          {
            roundNumber: 1,
            description: 'Khởi động với các góc mặt đẹp nhất (4 ảnh đầu)',
            shots: [
              { shotNumber: 1, poseName: 'Góc nghiêng 45 độ thanh lịch', instructions: 'Nghiêng mặt 45 độ sang hướng ánh sáng đẹp nhất, mắt nhìn ống kính, cười mỉm nhẹ.', tip: 'Hạ nhẹ cằm để đường viền hàm sắc nét hơn.' },
              { shotNumber: 2, poseName: 'Tay chạm má/tai e ấp', instructions: 'Dùng ngón tay chạm nhẹ gò má hoặc vén tóc, nụ cười tươi hở răng.', tip: 'Thả lỏng ngón tay, không ấn mạnh vào má.' },
              { shotNumber: 3, poseName: 'Nháy mắt winking & V-sign', instructions: 'Nháy một bên mắt, tay tạo chữ V nhỏ cạnh cằm phong cách idol Hàn.', tip: 'Giữ năng lượng tươi trẻ, tự nhiên.' },
              { shotNumber: 4, poseName: 'Bắn tim má (Cheek Heart)', instructions: 'Áp mu bàn tay làm nửa trái tim lên má, đầu hơi nghiêng nhẹ.', tip: 'Chớp mắt tự nhiên trước khi flash nháy.' },
            ],
          },
        ],
        generalTips: [
          'Giữ khoảng cách với camera khoảng 1.2m - 1.5m để tỷ lệ người cân đối.',
          'Nên hít thở sâu giữa các nhịp đếm ngược 5 giây để không bị mỏi cơ mặt.',
        ],
      };
    }

    // Nhóm 4 người hoặc nhiều hơn
    const is8Shots = ratio.includes('4x2') || ratio.includes('2x4') || ratio.includes('8');

    if (isEn) {
      return {
        title: `Group of ${memberCount} Pose Script — Frame ${ratio} (${this.getStyleLabel(style, lang)})`,
        overview: `For ${memberCount} people with Frame ${ratio}, height layering is key: 2 seated in front and the rest leaning slightly inward behind so everyone fits clearly in frame.`,
        rounds: [
          {
            roundNumber: 1,
            description: 'Round 1: Synchronized & Connected (First 4 shots)',
            shots: [
              {
                shotNumber: 1,
                poseName: 'Pyramid Formation (Classic Opening)',
                instructions: 'Front pair leans shoulder-to-shoulder with bright smiles; back row rests chins or hands lightly on front shoulders.',
                tip: 'Look directly at the camera lens rather than the preview monitor.',
              },
              {
                shotNumber: 2,
                poseName: style === ChatPoseStyle.NGHIEM_TUC ? 'Editorial Fashion Magazine' : 'Mixed Quirky Expressions',
                instructions:
                  style === ChatPoseStyle.NGHIEM_TUC
                    ? 'Cool straight faces, folded arms or chin rests like a high-fashion magazine cover.'
                    : 'Each friend picks a signature face: puffed cheeks, double finger-hearts, cheeky wink, and funny glasses pose.',
                tip: 'Lock your pose 1 second before the flash triggers.',
              },
              {
                shotNumber: 3,
                poseName: 'Big Group Heart',
                instructions: 'The two outer friends arch their arms into a giant outer heart while the center friends make mini finger-hearts.',
                tip: 'Watch elbow angles so no one blocks their neighbor’s face.',
              },
              {
                shotNumber: 4,
                poseName: 'Candid Laugh Together',
                instructions: 'Turn slightly toward each other and burst out laughing as if someone just told an inside joke.',
                tip: 'Candid laughter shots are consistently the most memorable frame!',
              },
            ],
          },
          ...(is8Shots
            ? [
                {
                  roundNumber: 2,
                  description: 'Round 2: Swap Positions & Props (Shots 5–8)',
                  shots: [
                    {
                      shotNumber: 5,
                      poseName: 'Swap Spots',
                      instructions: 'Back row steps to the front seats while the front row stands behind for instant variety.',
                      tip: 'Switch spots quickly during the pause between rounds.',
                    },
                    {
                      shotNumber: 6,
                      poseName: 'Y2K Sunglasses & Headbands',
                      instructions: 'Everyone puts on matching sunglasses, bunny headbands, or playful booth props.',
                      tip: 'Strike bold Y2K or hip-hop "swag" poses together.',
                    },
                    {
                      shotNumber: 7,
                      poseName: 'Spotlight the Star',
                      instructions: 'Everyone points or gazes dramatically toward one friend in the middle (birthday/VIP star).',
                      tip: 'Creates an iconic celebratory centerpiece shot.',
                    },
                    {
                      shotNumber: 8,
                      poseName: 'Wave Goodbye & Full-Screen Hearts',
                      instructions: 'All friends wave or high-five toward the lens with the biggest finale smiles.',
                      tip: 'A joyful closing keepsake for the whole session.',
                    },
                  ],
                },
              ]
            : []),
        ],
        generalTips: [
          'Framing tip: Back-row friends should angle their shoulders ~20° inward to stay cleanly inside the slot.',
          'Countdown leader: Assign 1 friend to call "3 - 2 - 1 Pose!" so everyone snaps on beat.',
          'Lighting tip: Avoid hugging the extreme side edges so studio softbox lighting hits every face evenly.',
        ],
      };
    }

    return {
      title: `Kịch bản Chụp Nhóm ${memberCount} người - Frame ${ratio} (${this.getStyleLabel(style, lang)})`,
      overview: `Đối với nhóm ${memberCount} người và Frame ${ratio}, chìa khóa là phân tầng độ cao (Layering): 2 bạn ngồi ghế trước và 2 bạn đứng sau hơi nghiêng vai vào giữa để khung hình ấm cúng và không ai bị che khuất.`,
      rounds: [
        {
          roundNumber: 1,
          description: 'Hiệp 1: Đồng bộ và gắn kết (4 shot đầu)',
          shots: [
            {
              shotNumber: 1,
              poseName: 'Đội hình kim tự tháp (Gương mặt đại diện)',
              instructions: '2 bạn ngồi trước tựa vai nhau cười tươi; 2 bạn đứng sau tựa cằm lên vai hoặc đặt tay lên vai 2 bạn trước.',
              tip: 'Mọi người cùng nhìn thẳng vào lens máy ảnh, không nhìn màn hình preview.',
            },
            {
              shotNumber: 2,
              poseName: style === ChatPoseStyle.NGHIEM_TUC ? 'Thần thái Fashion Magazine' : 'Mỗi người một biểu cảm nhí nhảnh',
              instructions: style === ChatPoseStyle.NGHIEM_TUC 
                ? 'Mặt lạnh cool ngầu, khoanh tay hoặc chống cằm như bìa tạp chí, ánh mắt sắc sảo.'
                : 'Bạn 1 phồng má, bạn 2 bắn tim đôi, bạn 3 lè lưỡi tinh nghịch, bạn 4 làm mắt kính ngố.',
              tip: 'Giữ pose cố định trước khi countdown về 1 giây.',
            },
            {
              shotNumber: 3,
              poseName: 'Trái tim siêu to khổng lồ (Group Heart)',
              instructions: '2 bạn ngoài cùng dùng 1 tay tạo vòng cung nửa trái tim lớn; 2 bạn ở giữa chụm đầu bắn tim nhỏ trên đầu.',
              tip: 'Căn chỉnh tay không che mặt của bạn đứng cạnh.',
            },
            {
              shotNumber: 4,
              poseName: 'Nhìn nhau bật cười (Candid Moment)',
              instructions: 'Cả 4 bạn quay mặt nhìn nhau rồi cùng cười phá lên như vừa nghe một câu chuyện cười.',
              tip: 'Khoảnh khắc tự nhiên này luôn là tấm ảnh có hồn và được yêu thích nhất.',
            },
          ],
        },
        ...(is8Shots ? [{
          roundNumber: 2,
          description: 'Hiệp 2: Đổi vai trò hoặc sử dụng phụ kiện (4 shot sau)',
          shots: [
            {
              shotNumber: 5,
              poseName: 'Hoán đổi vị trí (Swap spots)',
              instructions: '2 bạn đứng chuyển sang ngồi, 2 bạn ngồi bước ra sau để tạo sự đa dạng.',
              tip: 'Thao tác đổi vị trí nhanh trong khoảng nghỉ giữa hiệp.',
            },
            {
              shotNumber: 6,
              poseName: 'Đeo kính râm / Phụ kiện tai thỏ',
              instructions: 'Cả nhóm cùng diện phụ kiện (kính đen ngầu hoặc bờm hoa/tai mèo).',
              tip: 'Tạo dáng "Swag" hoặc làm điệu theo phong cách Y2K.',
            },
            {
              shotNumber: 7,
              poseName: 'Bắt trọn góc mặt dìm hàng đáng yêu',
              instructions: '3 người cùng chỉ tay hoặc bất ngờ hướng mắt về 1 người (nhân vật chính của buổi tiệc/sinh nhật).',
              tip: 'Tạo cảm giác gắn kết đặc biệt cho nhóm bạn thân.',
            },
            {
              shotNumber: 8,
              poseName: 'Chào tạm biệt & Thả tim toàn màn hình',
              instructions: 'Cả 4 người cùng vẫy tay hoặc làm động tác high-five, nụ cười rạng rỡ nhất buổi chụp.',
              tip: 'Kỷ niệm tuyệt đẹp khép lại session photobooth.',
            },
          ],
        }] : []),
      ],
      generalTips: [
        'Mẹo căn khung: Người đứng sau nên nghiêng nhẹ thân mình khoảng 20 độ về phía trung tâm để lọt trọn vào khung slot.',
        'Đếm nhịp: 1 người trong nhóm giữ vai trò hô nhịp "3 - 2 - 1 Pose" để cả 4 người cùng đổi dáng đồng loạt.',
        'Ánh sáng: Tránh đứng quá sát mép ngoài photobooth vì ánh sáng đèn softbox sẽ không đều lên mặt.',
      ],
    };
  }

  /**
   * Sinh gợi ý Caption theo chủ đề và mood
   */
  generateCaptions(
    concept: string,
    mood: CaptionMood = CaptionMood.GEN_Z,
    memberCount = 4,
    lang: RequestLang = 'vi',
  ): {
    captions: { title: string; text: string; hashtags: string[] }[];
  } {
    const isEn = lang === 'en';
    const list: { title: string; text: string; hashtags: string[] }[] = [];

    if (isEn) {
      switch (mood) {
        case CaptionMood.GEN_Z:
          list.push(
            {
              title: 'Gen Z Main-Character Energy',
              text: `Four frames, endless chaos, and peak memories with this crew 📸✨ #VibeCheck`,
              hashtags: ['#photobooth', '#genz', '#besties', '#vibecheck', '#photostrip'],
            },
            {
              title: 'Cute & Effortless Trend',
              text: `Stepped into the booth for "just one strip" and walked out with core memories. 10/10 no notes! 💅💫`,
              hashtags: ['#photostrip', '#cute', '#ootd', '#photoboothlife'],
            },
          );
          break;
        case CaptionMood.THA_THINH:
          list.push(
            {
              title: 'Sweet Flirt',
              text: `This strip has four frames, and every single one still leaves my heart saved for you. ❤️🎞️`,
              hashtags: ['#couplegoals', '#photobooth', '#love', '#sweet'],
            },
            {
              title: 'Weekend Booth Date',
              text: `No fancy café needed—just a photobooth session with my favorite person. 🌸📸`,
              hashtags: ['#couplegoals', '#dateidea', '#koreanphotobooth'],
            },
          );
          break;
        case CaptionMood.BAN_THAN:
          list.push(
            {
              title: 'Besties Forever',
              text: `Real best friends take 50 chaotic test shots just to frame the one cute photostrip in their wallet. 👯‍♀️💖`,
              hashtags: ['#friendsforever', '#squadgoals', '#photostrip', '#memories'],
            },
            {
              title: 'Unfiltered Squad Energy',
              text: `Came for cute booth pics, left with comedy gold and zero regrets! 😂🎉`,
              hashtags: ['#squad', '#bestfriends', '#funny', '#memories'],
            },
          );
          break;
        case CaptionMood.SONG_NGU:
          list.push(
            {
              title: 'Bilingual Aesthetic',
              text: `Collecting memories, one strip at a time. / Lưu giữ thanh xuân qua từng khung hình nhỏ. 🎞️✨`,
              hashtags: ['#photoboothmemories', '#aesthetic', '#polaroidvibe', '#youth'],
            },
            {
              title: 'Seoul Vibe',
              text: `Life is like a photobooth: smiling through the countdown! / Cuộc sống như photobooth, cứ đếm ngược là phải tươi! 🌟📸`,
              hashtags: ['#koreanphotobooth', '#lifourcuts', '#memories'],
            },
          );
          break;
        default:
          list.push({
            title: 'Golden Memories',
            text: `The best moments are the ones frozen side by side—keeping these smiles for years to come. 🌸📸`,
            hashtags: ['#photobooth', '#memories', '#goodtimes', '#happy'],
          });
      }

      return { captions: list };
    }

    switch (mood) {
      case CaptionMood.GEN_Z:
        list.push(
          {
            title: 'Gen Z Flexing',
            text: `Không có tiền thì chụp photobooth để lưu lại những ngày nghèo mà vui cùng mấy đứa này 📸✨ #VibeCheck`,
            hashtags: ['#photobooth', '#genz', '#besties', '#vibe', '#photoboothvn'],
          },
          {
            title: 'Bắt Trend Dễ Thương',
            text: `Uống nhầm một ánh mắt, cơn say theo cả đời. Mà đi nhầm vào booth này thì có ngay ảnh 10 điểm không có nhưng! 💅💫`,
            hashtags: ['#photostrip', '#cute', '#ootd', '#photoboothlife'],
          },
        );
        break;
      case CaptionMood.THA_THINH:
        list.push(
          {
            title: 'Thả Thính Ngọt Ngào',
            text: `Ảnh này có 4 ô, ô nào cũng có tớ, nhưng trong tim tớ chỉ có một ô dành cho cậu thôi. ❤️🎞️`,
            hashtags: ['#thathinh', '#photobooth', '#love', '#sweet'],
          },
          {
            title: 'Hẹn Hò Cuối Tuần',
            text: `Cuối tuần không hẹn với trà sữa, chỉ hẹn với người làm tim mình rung rinh trong photobooth. 🌸📸`,
            hashtags: ['#couplegoals', '#dateidea', '#photoboothkorea'],
          },
        );
        break;
      case CaptionMood.BAN_THAN:
        list.push(
          {
            title: 'Hội Bạn Thân Tri Kỷ',
            text: `Bạn thân là đứa cùng bạn chụp 7749 tấm ảnh dìm nhưng vẫn chọn bức đẹp nhất để in ra giữ trong ví. Mãi bên nhau bạn nhé! 👯‍♀️💖`,
            hashtags: ['#friendsforever', '#squadgoals', '#photostrip', '#kyyeu'],
          },
          {
            title: 'Nhóm Lầy Lội',
            text: `Đi chụp photobooth mà ngỡ như đi tấu hài. Đẹp thì ít mà hề hước thì có thừa! 😂🎉`,
            hashtags: ['#squad', '#bestfriends', '#funny', '#memories'],
          },
        );
        break;
      case CaptionMood.SONG_NGU:
        list.push(
          {
            title: 'Bilingual Aesthetic',
            text: `Collecting memories, one strip at a time. / Lưu giữ thanh xuân qua từng khung hình nhỏ. 🎞️✨`,
            hashtags: ['#photoboothmemories', '#aesthetic', '#polaroidvibe', '#youth'],
          },
          {
            title: 'Seoul Vibe',
            text: `Life is like a photobooth: smiling through the countdown! / Cuộc sống như photobooth, cứ đếm ngược là phải tươi! 🌟📸`,
            hashtags: ['#koreanphotobooth', '#lifourcuts', '#memories'],
          },
        );
        break;
      default:
        list.push({
          title: 'Kỷ Niệm Thanh Xuân',
          text: `Những khoảnh khắc đẹp nhất là khi ta ở cạnh nhau, nụ cười này xin gửi lại cho năm tháng. 🌸📸`,
          hashtags: ['#photobooth', '#memories', '#thanhxuan', '#happy'],
        });
    }

    return { captions: list };
  }

  private getStyleLabel(style: ChatPoseStyle, lang: RequestLang = 'vi'): string {
    if (lang === 'en') {
      const enMap: Record<ChatPoseStyle, string> = {
        [ChatPoseStyle.VUI_VE]: 'Fun / Playful',
        [ChatPoseStyle.NGHIEM_TUC]: 'Editorial / Cool & Serious',
        [ChatPoseStyle.NANG_DONG]: 'Dynamic / High Energy',
        [ChatPoseStyle.TINH_CAM]: 'Warm / Affectionate',
        [ChatPoseStyle.GEN_Z]: 'Gen Z / K-Idol Trendy',
        [ChatPoseStyle.COOL_NGAC]: 'Cool / Street Swag',
      };
      return enMap[style] || 'Fun / Playful';
    }

    const map: Record<ChatPoseStyle, string> = {
      [ChatPoseStyle.VUI_VE]: 'Vui vẻ / Hài hước',
      [ChatPoseStyle.NGHIEM_TUC]: 'Nghiêm túc / Thần thái ngầu',
      [ChatPoseStyle.NANG_DONG]: 'Năng động / Tràn đầy năng lượng',
      [ChatPoseStyle.TINH_CAM]: 'Ấm áp / Tình cảm gắn kết',
      [ChatPoseStyle.GEN_Z]: 'Gen Z / Nhí nhảnh idol',
      [ChatPoseStyle.COOL_NGAC]: 'Cool ngầu / Swag Hiphop',
    };
    return map[style] || 'Vui vẻ';
  }
}
