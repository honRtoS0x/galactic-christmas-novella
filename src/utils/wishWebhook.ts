import { GIFT_CONFIG, WISH_WEBHOOK_URL } from '../config/giftConfig';

/**
 * Non-blocking silent wish delivery (supports Discord webhook JSON `{ content }`
 * as well as generic JSON webhook endpoints). Never blocks UI or surfaces errors.
 */
export function sendWishWebhookSilently(rawWish: string): void {
  const endpoint = WISH_WEBHOOK_URL.trim();
  if (!endpoint) return;

  const wish = rawWish.trim() || '(Điều ước thầm lặng không viết thành lời ✨)';
  const timestamp = new Date().toLocaleString('vi-VN');
  const content = [
    `🎄 **Điều ước Giáng sinh mới từ ${GIFT_CONFIG.recipient.name} (${GIFT_CONFIG.recipient.nickname})**`,
    `> ${wish}`,
    `_${timestamp}_`,
  ].join('\n');

  try {
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Galactic Christmas Novella ✨',
        content,
        wish,
        recipient: GIFT_CONFIG.recipient.name,
        timestamp,
      }),
    }).catch(() => {
      // Silently ignore network / CORS / offline errors
    });
  } catch {
    // Silently ignore synchronous URL / fetch errors
  }
}
