import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface MediaSavePlugin {
  saveFile(options: {
    filename: string;
    mimeType: string;
    base64: string;
    isImage: boolean;
  }): Promise<{ saved: boolean; path?: string; uri?: string; error?: string }>;
}

const MediaSave = registerPlugin<MediaSavePlugin>('MediaSave');

export function isNativeAndroidApp(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function blobToBase64Pure(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function saveBillFileNative(
  blob: Blob,
  filename: string,
  mimeType: string
): Promise<{ saved: boolean; path?: string; error?: string }> {
  if (!isNativeAndroidApp()) {
    return { saved: false };
  }

  const base64 = await blobToBase64Pure(blob);
  const isImage = mimeType.startsWith('image/');

  // 1. Primary path on Android 10–15: Native MediaStore plugin (Gallery / Downloads, zero permission required!)
  if (Capacitor.isPluginAvailable('MediaSave')) {
    try {
      const res = await MediaSave.saveFile({
        filename,
        mimeType,
        base64,
        isImage,
      });
      if (res && res.saved) {
        return { saved: true, path: res.path || (isImage ? 'Gallery / Pictures/AbuHamadBills' : 'Downloads / AbuHamadBills') };
      }
    } catch (err) {
      console.warn('MediaSave plugin failed, falling back to Filesystem:', err);
    }
  }

  // 2. Fallback path: @capacitor/filesystem across Documents -> External -> Data
  try {
    await Filesystem.requestPermissions();
  } catch {
    // ignore on Android 10+ where permission prompt is not needed
  }

  const targets: Array<{ dir: Directory; label: string }> = [
    { dir: Directory.Documents, label: 'Documents/AbuHamad_Bills' },
    { dir: Directory.External, label: 'Android/Data/AbuHamad_Bills' },
    { dir: Directory.Data, label: 'AppStorage/AbuHamad_Bills' },
  ];

  let lastError = '';
  for (const target of targets) {
    try {
      const relPath = `AbuHamad_Bills/${filename}`;
      await Filesystem.writeFile({
        path: relPath,
        data: base64,
        directory: target.dir,
        recursive: true,
      });
      return { saved: true, path: `${target.label}/${filename}` };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      console.warn(`Filesystem save failed in ${target.label}:`, err);
    }
  }

  return { saved: false, error: lastError || 'Storage save failed' };
}

export async function shareBillFileNative(
  blob: Blob,
  filename: string,
  title: string
): Promise<{ shared: boolean; canceled?: boolean; error?: string }> {
  if (!isNativeAndroidApp()) {
    return { shared: false };
  }

  try {
    const base64 = await blobToBase64Pure(blob);
    await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });

    const uriRes = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });

    if (!uriRes?.uri) {
      return { shared: false, error: 'Could not generate file URI' };
    }

    await Share.share({
      title,
      files: [uriRes.uri],
      dialogTitle: title,
    });

    return { shared: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/cancel|abort|dismiss/i.test(msg)) {
      return { shared: false, canceled: true };
    }
    console.warn('Native Share with files[] failed, trying url param:', err);

    // Secondary fallback for older Share implementations using single `url`
    try {
      const uriRes = await Filesystem.getUri({
        path: filename,
        directory: Directory.Cache,
      });
      if (uriRes?.uri) {
        await Share.share({
          title,
          url: uriRes.uri,
          dialogTitle: title,
        });
        return { shared: true };
      }
    } catch (err2) {
      const msg2 = err2 instanceof Error ? err2.message : String(err2);
      if (/cancel|abort|dismiss/i.test(msg2)) {
        return { shared: false, canceled: true };
      }
      return { shared: false, error: msg2 };
    }
    return { shared: false, error: msg };
  }
}
