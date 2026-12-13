import { Directory, File } from 'expo-file-system';
import type { ChunkedFileWriter, FileSystemPort } from './FileSystemPort';

export class ExpoFileSystemAdapter implements FileSystemPort {
  async exists(path: string): Promise<boolean> {
    const f = new File(path);
    return f.exists;
  }

  async readText(path: string): Promise<string> {
    const f = new File(path);
    return f.text();
  }

  async writeTextAtomic(path: string, contents: string): Promise<void> {
    const tmpPath = `${path}.tmp`;
    const tmpFile = new File(tmpPath);
    if (tmpFile.exists) {
      tmpFile.delete();
    }
    tmpFile.create({ intermediates: true, overwrite: true });
    tmpFile.write(contents, { encoding: 'utf8' });

    const destFile = new File(path);
    if (destFile.exists) {
      destFile.delete();
    }
    tmpFile.move(destFile);
  }

  async copyFile(fromPath: string, toPath: string): Promise<void> {
    const src = new File(fromPath);
    const dst = new File(toPath);
    if (dst.exists) {
      dst.delete();
    }
    src.copy(dst);
  }

  async deleteFileIfExists(path: string): Promise<void> {
    const f = new File(path);
    if (f.exists) {
      f.delete();
    }
  }

  async deleteDirectoryIfExists(dirPath: string): Promise<void> {
    const dir = new Directory(dirPath);
    if (dir.exists) {
      dir.delete();
    }
  }

  async ensureDirectory(dirPath: string): Promise<void> {
    const dir = new Directory(dirPath);
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const f = new File(path);
    return f.bytes();
  }

  async writeBytesAtomic(path: string, bytes: Uint8Array): Promise<void> {
    const tmp = new File(`${path}.tmp`);
    if (tmp.exists) {
      tmp.delete();
    }
    tmp.create({ intermediates: true, overwrite: true });
    tmp.write(bytes);

    const dest = new File(path);
    if (dest.exists) {
      dest.delete();
    }
    tmp.move(dest);
  }

  async getFileSize(path: string): Promise<number | null> {
    const f = new File(path);
    if (!f.exists) {
      return null;
    }
    return typeof f.size === 'number' ? f.size : null;
  }

  async readFileInChunks(
    path: string,
    chunkBytes: number,
    onChunk: (chunk: Uint8Array) => Promise<void> | void
  ): Promise<void> {
    const f = new File(path);
    if (!f.exists) {
      throw new Error(`File does not exist: ${path}`);
    }
    const handle = f.open();
    try {
      const totalSize = typeof handle.size === 'number' ? handle.size : f.size;
      let offset = 0;
      while (offset < totalSize) {
        const remaining = totalSize - offset;
        const toRead = Math.min(chunkBytes, remaining);
        const slice = handle.readBytes(toRead);
        if (!slice || slice.length === 0) {
          break;
        }
        await onChunk(slice);
        offset += slice.length;
      }
    } finally {
      handle.close();
    }
  }

  async listFilesRecursive(dirPath: string): Promise<string[]> {
    const root = new Directory(dirPath);
    if (!root.exists) {
      return [];
    }
    const results: string[] = [];
    const walk = (dir: Directory, prefix: string) => {
      for (const entry of dir.list()) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry instanceof Directory) {
          walk(entry, rel);
        } else {
          results.push(rel);
        }
      }
    };
    walk(root, '');
    return results;
  }

  async copyDirectoryRecursive(fromDir: string, toDir: string): Promise<void> {
    const relFiles = await this.listFilesRecursive(fromDir);
    await this.ensureDirectory(toDir);
    const normFrom = fromDir.replace(/\/+$/, '');
    const normTo = toDir.replace(/\/+$/, '');
    for (const rel of relFiles) {
      const targetFilePath = `${normTo}/${rel}`;
      const lastSlash = targetFilePath.lastIndexOf('/');
      if (lastSlash > 0) {
        await this.ensureDirectory(targetFilePath.slice(0, lastSlash));
      }
      await this.copyFile(`${normFrom}/${rel}`, targetFilePath);
    }
  }

  async openChunkWriter(path: string): Promise<ChunkedFileWriter> {
    const tmpPath = `${path}.tmp`;
    const tmp = new File(tmpPath);
    if (tmp.exists) {
      tmp.delete();
    }
    tmp.create({ intermediates: true, overwrite: true });
    const handle = tmp.open();
    let finalized = false;

    return {
      async write(bytes: Uint8Array): Promise<void> {
        if (bytes.length > 0) {
          handle.writeBytes(bytes);
        }
      },
      async commit(): Promise<void> {
        if (finalized) return;
        finalized = true;
        handle.close();
        const dest = new File(path);
        if (dest.exists) {
          dest.delete();
        }
        tmp.move(dest);
      },
      async abort(): Promise<void> {
        if (finalized) return;
        finalized = true;
        try {
          handle.close();
        } catch {
          // ignore handle close failure on abort
        }
        if (tmp.exists) {
          tmp.delete();
        }
      },
    };
  }
}
