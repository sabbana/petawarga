export interface StoredObject {
  objectKey: string;
  body: Buffer;
  contentType: string;
}

export interface ObjectStorageProvider {
  putObject(objectKey: string, body: Buffer, contentType: string): Promise<void>;
  getObject(objectKey: string): Promise<Buffer | null>;
  deleteObject(objectKey: string): Promise<void>;
}

export const OBJECT_STORAGE_PROVIDER = Symbol('OBJECT_STORAGE_PROVIDER');
