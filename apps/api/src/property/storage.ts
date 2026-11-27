import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { inspectGlb } from './model.js';

export interface AssetStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
export const ASSET_STORAGE = Symbol('APEX_ASSET_STORAGE');
@Injectable()
export class LocalAssetStorage implements AssetStorage {
  private readonly root = resolve(
    import.meta.dirname,
    '../../../../.local/media',
  );
  private path(key: string) {
    if (!/^[a-f0-9-]{36}\.(webp|pdf|glb)$/.test(key))
      throw new Error('Invalid storage key');
    return resolve(this.root, key);
  }
  async put(key: string, bytes: Buffer) {
    await mkdir(this.root, { recursive: true });
    await writeFile(this.path(key), bytes, { flag: 'wx' });
  }
  read(key: string) {
    return readFile(this.path(key));
  }
  async remove(key: string) {
    await unlink(this.path(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
export async function prepareUpload(data: string, mime: string, kind?: string) {
  if (
    !data ||
    data.length > 8400000 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      data,
    )
  )
    throw new BadRequestException('Invalid base64 file');
  let bytes = Buffer.from(data, 'base64');
  if (!bytes.length || bytes.length > 6 * 1024 * 1024)
    throw new BadRequestException('Files must be at most 6 MiB');
  if (mime === 'model/gltf-binary') {
    if (kind !== 'model')
      throw new BadRequestException('GLB requires model purpose');
    return {
      bytes,
      mime,
      key: randomUUID() + '.glb',
      metadata: inspectGlb(bytes),
    };
  }
  if (kind === 'model') throw new BadRequestException('Models require GLB');
  if (kind === 'panorama' && !mime.startsWith('image/'))
    throw new BadRequestException('Panoramas require equirectangular images');
  if (mime === 'application/pdf') {
    if (
      !bytes.subarray(0, 8).toString('ascii').startsWith('%PDF-1.') ||
      !bytes.subarray(-1024).includes(Buffer.from('%%EOF'))
    )
      throw new BadRequestException('Invalid PDF');
    return { bytes, mime, key: randomUUID() + '.pdf' };
  }
  try {
    const image = sharp(bytes, {
      limitInputPixels: 20_000_000,
      failOn: 'warning',
    });
    const metadata = await image.metadata();
    if (
      kind === 'panorama' &&
      (!metadata.width ||
        !metadata.height ||
        metadata.width !== metadata.height * 2 ||
        metadata.width < 512 ||
        metadata.width > 4096)
    )
      throw new Error();
    if (
      !['jpeg', 'png', 'webp'].includes(metadata.format ?? '') ||
      `image/${metadata.format}` !== mime ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error();
    bytes = await image
      .rotate()
      .resize({
        width: kind === 'panorama' ? 4096 : 2400,
        height: kind === 'panorama' ? 2048 : 2400,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
    return {
      bytes,
      mime: 'image/webp',
      key: randomUUID() + '.webp',
      metadata:
        kind === 'panorama'
          ? {
              projection: 'equirectangular',
              width: metadata.width,
              height: metadata.height,
            }
          : {},
    };
  } catch {
    throw new BadRequestException(
      'Invalid image; use a single JPEG, PNG or WebP up to 20 megapixels',
    );
  }
}
