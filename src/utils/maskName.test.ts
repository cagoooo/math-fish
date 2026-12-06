import { describe, expect, it } from 'vitest';
import { maskName } from './maskName';

describe('maskName 公開人名去識別化', () => {
  it('能正確遮罩 3 字中文姓名（頭+O+尾）', () => {
    expect(maskName('王小明')).toBe('王O明');
    expect(maskName('陳美華')).toBe('陳O華');
  });

  it('能正確遮罩 2 字中文姓名（頭+O）', () => {
    expect(maskName('王明')).toBe('王O');
    expect(maskName('林安')).toBe('林O');
  });

  it('能正確遮罩 4 字以上中文姓名且中間最多 2 個 O', () => {
    expect(maskName('歐陽小明')).toBe('歐OO明');
    expect(maskName('石門活魚小隊長')).toBe('石OO長');
  });

  it('能移除 5 碼學號中的座號並保留班級與遮罩姓名', () => {
    expect(maskName('30503林小明')).toBe('305班 林O明');
    expect(maskName('40112 王明')).toBe('401班 王O');
  });

  it('能正確遮罩英文姓名（首字母+最多 3 個 *）', () => {
    expect(maskName('Chris')).toBe('C***');
    expect(maskName('Al')).toBe('A*');
  });

  it('具備冪等性：重複遮罩結果不變', () => {
    const samples = ['30503林小明', '王小明', '王明', '歐陽小明', 'Chris', '石門活魚王'];
    for (const sample of samples) {
      const once = maskName(sample);
      expect(maskName(once)).toBe(once);
    }
  });

  it('空白或極短輸入時回傳安全預設暱稱', () => {
    expect(maskName('')).toBe('活魚小選手');
    expect(maskName('   ')).toBe('活魚小選手');
    expect(maskName('林')).toBe('林O');
  });
});
