export const MAX_BRAM_CHECKPOINT_BYTES = 512 * 1024;

export function validateBramCheckpoint(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  try {
    const encoded = JSON.stringify(value);
    return typeof encoded === 'string' && Buffer.byteLength(encoded, 'utf8') <= MAX_BRAM_CHECKPOINT_BYTES;
  } catch {
    return false;
  }
}
