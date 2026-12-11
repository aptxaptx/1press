/**
 * Storage adapter (D-05): Cloudflare R2 (S3 API) when R2 keys exist, else a local folder that
 * the web app serves under config.mediaBase.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config, isLive } from '../config';

export interface Storage {
  readonly driver: 'local' | 'r2';
  /** Writes the object and returns its public URL. */
  put(key: string, body: Buffer, contentType: string): Promise<string>;
  get(key: string): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  urlFor(key: string): string;
}

/** Keys are relative, slash-separated, with no "..", leading slash or backslash. */
export function assertKey(key: string): void {
  if (!key || key.startsWith('/') || key.includes('\\') || key.split('/').some((p) => p === '..' || p === '.' || p === '')) {
    throw new Error(`invalid storage key: ${key}`);
  }
}

export function createLocalStorage(dir: string = config.storageDir, base: string = config.mediaBase): Storage {
  const root = path.resolve(dir);
  const file = (key: string) => {
    assertKey(key);
    return path.join(root, ...key.split('/'));
  };
  const urlFor = (key: string) => `${base.replace(/\/$/, '')}/${key}`;
  return {
    driver: 'local',
    urlFor,
    async put(key, body) {
      const f = file(key);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, body);
      return urlFor(key);
    },
    async get(key) {
      try {
        return await readFile(file(key));
      } catch {
        return null;
      }
    },
    async exists(key) {
      try {
        return (await stat(file(key))).isFile();
      } catch {
        return false;
      }
    },
  };
}

export function createR2Storage(): Storage {
  const { accountId, accessKeyId, secretAccessKey, bucket, publicBase } = config.r2;
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  const urlFor = (key: string) => `${(publicBase || config.mediaBase).replace(/\/$/, '')}/${key}`;
  return {
    driver: 'r2',
    urlFor,
    async put(key, body, contentType) {
      assertKey(key);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      return urlFor(key);
    },
    async get(key) {
      assertKey(key);
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!res.Body) return null;
        return Buffer.from(await res.Body.transformToByteArray());
      } catch {
        return null;
      }
    },
    async exists(key) {
      assertKey(key);
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch {
        return false;
      }
    },
  };
}

let shared: Storage | null = null;
/** The process-wide storage driver: R2 when keys exist, else local. */
export function storage(): Storage {
  shared ??= isLive('r2') ? createR2Storage() : createLocalStorage();
  return shared;
}
