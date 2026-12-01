import { describe, expect, it } from 'vitest';
import { deviceName, keyBytes, subscriptionRow } from './push';

describe('push helpers', () => {
  it('decodes URL-safe base64 keys', () => {
    expect([...keyBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239]);
    expect(keyBytes('BCqrAKsUEIPePlannU75QwLJwNtfTqqdOS4n4CVUVoHIGeW0XgGiui0RoD2CGV1PlLLkTJ4d07uqFIaQZref990').length).toBe(65);
  });
  it('builds the saved row and refuses an incomplete subscription', () => {
    const row = subscriptionRow({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }, 'Africa/Lagos', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)');
    expect(row).toEqual({ endpoint: 'https://push.example/1', p256dh: 'p', auth: 'a', tz: 'Africa/Lagos', device: 'iPhone' });
    expect(() => subscriptionRow({ endpoint: 'https://x' }, 'UTC', '')).toThrow();
  });
  it('names devices plainly', () => {
    expect(deviceName('Linux; Android 14; SM-S901B')).toBe('Android');
    expect(deviceName('Macintosh; Intel Mac OS X')).toBe('Mac');
    expect(deviceName('X11; Linux')).toBe('Browser');
  });
});
