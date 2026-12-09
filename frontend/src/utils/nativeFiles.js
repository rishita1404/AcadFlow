import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';

export function isNativePlatform() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file data'));
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * View or download a Blob on both web and Capacitor Android/iOS.
 * On native, writes the file to Cache and opens the native Share/Viewer sheet.
 * On web, preserves standard window.open (inline) or <a download> behaviour.
 */
export async function openOrDownloadBlob(blob, filename = 'document', { inline = false } = {}) {
  if (isNativePlatform()) {
    const safeName = String(filename || 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
    const base64Data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: safeName,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: safeName,
      url: written.uri,
      dialogTitle: safeName,
    });
    return;
  }

  const blobUrl = URL.createObjectURL(blob);
  if (inline) {
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }

  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5_000);
}

/**
 * Open an external HTTPS URL inside the native in-app browser on Capacitor,
 * or a new tab on web.
 */
export async function openExternalUrl(url) {
  if (!url) return;
  if (isNativePlatform()) {
    await Browser.open({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
