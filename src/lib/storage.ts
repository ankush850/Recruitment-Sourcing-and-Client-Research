// RSCR — File storage abstraction
// Community Edition ships a LocalStorage driver (files under /uploads).
// A driver with the same interface (e.g. S3Storage) can be added for a hosted deployment
// without touching any caller code — just register it in `getStorage()`.

import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

export interface StorageDriver {
  /** Persist bytes and return the storage key. */
  save(scope: string, filename: string, data: Buffer): Promise<string>;
  /** Read bytes for a storage key. Returns null when not found. */
  read(key: string): Promise<Buffer | null>;
  /** Delete a stored object. Safe to call for missing keys. */
  delete(key: string): Promise<void>;
  /** Normalize an original filename into a safe on-disk name. */
  sanitize(filename: string): string;
}

class LocalStorage implements StorageDriver {
  private resolvedBase: string;

  constructor(private baseDir: string) {
    this.resolvedBase = path.resolve(baseDir);
  }

  sanitize(filename: string): string {
    return filename
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(-80) || "file";
  }

  private resolveSafe(key: string): string | null {
    if (!key || key.includes("\0")) return null;
    const abs = path.resolve(this.resolvedBase, key);
    if (!abs.startsWith(this.resolvedBase + path.sep)) return null;
    return abs;
  }

  async save(scope: string, filename: string, data: Buffer): Promise<string> {
    const safeScope = this.sanitize(scope);
    const key = `${safeScope}/${randomUUID()}-${this.sanitize(filename)}`;
    const abs = this.resolveSafe(key);
    if (!abs) throw new Error("Invalid storage path");
    await fs.mkdir(path.dirname(abs), { recursive: true, mode: 0o700 });
    await fs.writeFile(abs, data, { flag: "wx", mode: 0o600 });
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      const abs = this.resolveSafe(key);
      if (!abs) return null;
      return await fs.readFile(abs);
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      const abs = this.resolveSafe(key);
      if (!abs) return;
      await fs.unlink(abs);
    } catch {
      // ignore missing files
    }
  }
}

let driver: StorageDriver | null = null;

/** Swap this for an S3-compatible driver in the commercial/cloud edition. */
export function getStorage(): StorageDriver {
  if (!driver) {
    driver = new LocalStorage(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
  }
  return driver;
}
