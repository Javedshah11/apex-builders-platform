import sharp from 'sharp';
import { prepareUpload } from './storage.js';
describe('property upload boundary', () => {
  it('decodes and re-encodes supported images with bounded dimensions', async () => {
    const png = await sharp({
      create: { width: 2500, height: 2, channels: 3, background: 'navy' },
    })
      .png()
      .toBuffer();
    const result = await prepareUpload(png.toString('base64'), 'image/png');
    const metadata = await sharp(result.bytes).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBeLessThanOrEqual(2400);
    expect(result.key).toMatch(/^[a-f0-9-]+\.webp$/);
  });
  it('rejects malformed encoding, forged MIME, SVG and oversized input', async () => {
    await expect(prepareUpload('%%%', 'image/png')).rejects.toThrow();
    await expect(
      prepareUpload(Buffer.from('<svg/>').toString('base64'), 'image/png'),
    ).rejects.toThrow();
    const png = await sharp({
      create: { width: 1, height: 1, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    await expect(
      prepareUpload(png.toString('base64'), 'image/jpeg'),
    ).rejects.toThrow();
    await expect(
      prepareUpload('A'.repeat(8400004), 'application/pdf'),
    ).rejects.toThrow();
  });
  it('requires a PDF signature and closing marker', async () => {
    await expect(
      prepareUpload(
        Buffer.from('%PDF-1.4 incomplete').toString('base64'),
        'application/pdf',
      ),
    ).rejects.toThrow();
    const result = await prepareUpload(
      Buffer.from('%PDF-1.4\n%%EOF').toString('base64'),
      'application/pdf',
    );
    expect(result.mime).toBe('application/pdf');
  });
});
