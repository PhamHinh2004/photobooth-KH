import { screenContent } from './content-screening';

describe('screenContent', () => {
  it('flags Vietnamese profanity even when tone marks are omitted', () => {
    expect(screenContent('noi dung dit ngu')).toContain(
      'Có từ ngữ tục tĩu hoặc xúc phạm; cần admin xem xét',
    );
  });

  it('flags repeated links as possible spam', () => {
    expect(screenContent('https://one.test https://two.test www.three.test')).toContain(
      'Nội dung có dấu hiệu spam; cần admin xem xét',
    );
  });

  it('does not flag ordinary content', () => {
    expect(screenContent('Tấm hình chụp hôm nay rất đẹp')).toEqual([]);
  });
});
