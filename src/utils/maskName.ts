const ALREADY_MASKED_CLASS_RE = /^\d{3}班\s+.+[O*]/;
const ALREADY_MASKED_SINGLE_RE = /^[^O*]+(?:O{1,2}[^O*]?|\*{1,3})$/;

function maskCoreName(raw: string): string {
  const s = raw.trim();
  if (!s) return '活魚小選手';

  // Normalize repeated O's if already masked (idempotent)
  if (/^[^\s]*O{3,}[^\s]*$/.test(s)) {
    return s.replace(/O{3,}/g, 'OO');
  }
  if (ALREADY_MASKED_SINGLE_RE.test(s)) {
    return s;
  }

  // English / ASCII names: first char + up to 3 asterisks
  if (/^[A-Za-z][A-Za-z0-9._\-\s]*$/.test(s)) {
    const clean = s.replace(/\s+/g, '');
    const stars = Math.min(3, Math.max(1, clean.length - 1));
    return `${clean[0]}${'*'.repeat(stars)}`;
  }

  const chars = Array.from(s);
  if (chars.length === 1) {
    return `${chars[0]}O`;
  }
  if (chars.length === 2) {
    return `${chars[0]}O`;
  }
  if (chars.length === 3) {
    return `${chars[0]}O${chars[2]}`;
  }
  // 4+ characters: first + OO + last (cap O at 2 so full name length is hidden)
  return `${chars[0]}OO${chars[chars.length - 1]}`;
}

/**
 * 公開網站姓名去識別化（具冪等性）：
 * - 30503林小明 -> 305班 林O明（拿掉座號，保留班級）
 * - 王小明 -> 王O明
 * - 王明 -> 王O
 * - 歐陽小明 -> 歐OO明（最多 2 個 O）
 * - Chris -> C***（最多 3 個 *）
 */
export function maskName(input: string): string {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return '活魚小選手';

  if (ALREADY_MASKED_CLASS_RE.test(trimmed)) {
    return trimmed.replace(/O{3,}/g, 'OO');
  }

  // Match 5-digit student ID prefix (3-digit class + 2-digit seat number) + name
  const studentIdMatch = trimmed.match(/^(\d{3})\d{2}\s*(.+)$/);
  if (studentIdMatch) {
    const classCode = studentIdMatch[1];
    const personName = studentIdMatch[2].trim();
    return `${classCode}班 ${maskCoreName(personName)}`;
  }

  // Match explicit class format like "305班 王小明"
  const classPrefixMatch = trimmed.match(/^(\d{3}班)\s*(.+)$/);
  if (classPrefixMatch) {
    return `${classPrefixMatch[1]} ${maskCoreName(classPrefixMatch[2])}`;
  }

  return maskCoreName(trimmed);
}
