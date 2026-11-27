import { Injectable } from '@nestjs/common';
export const ASSET_INSPECTOR = Symbol('APEX_ASSET_INSPECTOR');
export interface AssetInspector {
  inspect(
    bytes: Buffer,
    mime: string,
  ): Promise<{ status: 'CLEAN' | 'UNSCANNED' }>;
}
// A validation pass is not malware scanning. Phase 5B can inject a verified scanner.
@Injectable()
export class UnconfiguredAssetInspector implements AssetInspector {
  inspect(_bytes: Buffer, _mime: string): Promise<{ status: 'UNSCANNED' }> {
    return Promise.resolve({ status: 'UNSCANNED' });
  }
}
