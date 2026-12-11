/**
 * Local embeddings with transformers.js (D-11): text with all-MiniLM-L6-v2 (384 dims, mean
 * pooling, L2-normalized, same model the Rust service uses for queries) and images with CLIP
 * ViT-B/32 (512 dims, normalized). Models load lazily and cache under <repo>/.cache/models.
 * If a model cannot load (offline), calls throw EmbeddingUnavailableError so the pipeline can
 * store null and log it.
 */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const TEXT_MODEL = 'Xenova/all-MiniLM-L6-v2';
export const IMAGE_MODEL = 'Xenova/clip-vit-base-patch32';
export const TEXT_DIMS = 384;
export const IMAGE_DIMS = 512;

export const MODELS_DIR =
  process.env.ONEPRESS_MODELS_DIR ||
  fileURLToPath(new URL('../../../../.cache/models', import.meta.url));

export class EmbeddingUnavailableError extends Error {
  override readonly name = 'EmbeddingUnavailableError';
  constructor(
    readonly model: string,
    cause: unknown,
  ) {
    super(
      `embedding model ${model} unavailable: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    );
  }
}

type TF = typeof import('@huggingface/transformers');
type TextExtractor = (
  texts: string[],
  opts: { pooling: 'mean'; normalize: boolean },
) => Promise<{ dims: number[]; data: ArrayLike<number> }>;
interface ImageModel {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  processor: (image: any) => Promise<Record<string, unknown>>;
  model: (
    inputs: Record<string, unknown>,
  ) => Promise<{ image_embeds: { dims: number[]; data: ArrayLike<number> } }>;
  RawImage: TF['RawImage'];
}

let tfPromise: Promise<TF> | null = null;
function loadTf(): Promise<TF> {
  tfPromise ??= import('@huggingface/transformers').then((tf) => {
    tf.env.cacheDir = MODELS_DIR;
    tf.env.allowLocalModels = true;
    tf.env.localModelPath = MODELS_DIR;
    return tf;
  });
  return tfPromise;
}

let textPromise: Promise<TextExtractor> | null = null;
let imagePromise: Promise<ImageModel> | null = null;

function loadText(): Promise<TextExtractor> {
  textPromise ??= (async () => {
    const tf = await loadTf();
    const pipe = await tf.pipeline('feature-extraction', TEXT_MODEL, { dtype: 'fp32' });
    return pipe as unknown as TextExtractor;
  })().catch((err: unknown) => {
    textPromise = null; // allow a retry later (e.g. network back)
    throw new EmbeddingUnavailableError(TEXT_MODEL, err);
  });
  return textPromise;
}

function loadImage(): Promise<ImageModel> {
  imagePromise ??= (async () => {
    const tf = await loadTf();
    const [processor, model] = await Promise.all([
      tf.AutoProcessor.from_pretrained(IMAGE_MODEL),
      tf.CLIPVisionModelWithProjection.from_pretrained(IMAGE_MODEL, { dtype: 'fp32' }),
    ]);
    return { processor, model, RawImage: tf.RawImage } as unknown as ImageModel;
  })().catch((err: unknown) => {
    imagePromise = null;
    throw new EmbeddingUnavailableError(IMAGE_MODEL, err);
  });
  return imagePromise;
}

function normalize(v: number[]): number[] {
  const n = Math.hypot(...v);
  return n > 0 ? v.map((x) => x / n) : v;
}

/** 384-dim unit vectors, one per input text. Empty strings embed as the empty-text vector. */
export async function embedText(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const extract = await loadText();
  const out: number[][] = [];
  // Small batches keep memory flat on long OCR texts.
  for (let i = 0; i < texts.length; i += 16) {
    const batch = texts.slice(i, i + 16).map((t) => t.slice(0, 4000));
    const res = await extract(batch, { pooling: 'mean', normalize: true });
    const dims = res.dims[res.dims.length - 1] ?? TEXT_DIMS;
    for (let b = 0; b < batch.length; b++)
      out.push(Array.from(res.data).slice(b * dims, (b + 1) * dims));
  }
  return out;
}

/** 512-dim unit vector for an image (any format sharp can read). */
export async function embedImage(buf: Buffer): Promise<number[]> {
  const m = await loadImage();
  const { data, info } = await sharp(buf)
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const image = new m.RawImage(
    new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    info.width,
    info.height,
    3,
  );
  const inputs = await m.processor(image);
  const { image_embeds } = await m.model(inputs);
  return normalize(Array.from(image_embeds.data).slice(0, IMAGE_DIMS));
}

/** pgvector literal: "[0.1,0.2,...]". */
export function toPgVector(v: readonly number[]): string {
  return `[${v.map((x) => (Number.isFinite(x) ? Number(x.toFixed(7)) : 0)).join(',')}]`;
}
