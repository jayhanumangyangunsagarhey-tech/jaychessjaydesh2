export interface ClientModerationCheck {
  allowed: boolean;
  reason?: 'profanity' | 'link' | 'video' | 'nsfw' | 'gore' | 'unsafe_image';
  message?: string;
}

function normalizeForProfanity(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PROFANITY_PATTERNS: RegExp[] = [
  /\b(f+u+c+k+\w*|m+o+t+h+e+r+f+u+c+k+\w*|s+h+i+t+\w*|b+i+t+c+h+\w*|a+s+s+h+o+l+e+\w*|b+a+s+t+a+r+d+\w*|d+i+c+k+\w*|p+u+s+s+y+\w*|c+u+n+t+\w*|w+h+o+r+e+\w*|s+l+u+t+\w*|n+i+g+g+\w*|f+a+g+g+o+t+\w*|r+e+t+a+r+d+\w*|p+r+i+c+k+\w*|w+a+n+k+\w*|b+o+l+l+o+c+k+s*|p+o+r+n+\w*|n+s+f+w+|h+e+n+t+a+i+|x+x+x+|b+l+o+w+j+o+b+\w*|c+o+c+k+\w*|p+e+n+i+s+|v+a+g+i+n+a+|b+o+o+b+s+|n+u+d+e+s*|s+e+x+t+\w*|r+a+p+e+\w*|g+o+r+e+\w*|b+e+h+e+a+d+\w*|s+u+i+c+i+d+e+\w*|k+y+s+|m+a+d+a+r+c+h+o+d+|b+h+e+n+c+h+o+d+|c+h+u+t+i+y+a+|g+a+a*n+d+|r+a+n+d+i+|h+a+r+a+m+i+|l+a+u+d+a+|l+o+d+a+)\b/i,
  /\b(f[\s*_.-]*[u*][\s*_.-]*[c*][\s*_.-]*k|s[\s*_.-]*h[\s*_.-]*[i*1!][\s*_.-]*t|b[\s*_.-]*[i*1!][\s*_.-]*t[\s*_.-]*c[\s*_.-]*h|c[\s*_.-]*[u*][\s*_.-]*n[\s*_.-]*t|a[\s*_.-]*[s*$5][\s*_.-]*[s*$5][\s*_.-]*h[\s*_.-]*[o*0][\s*_.-]*l[\s*_.-]*e|w[\s*_.-]*t[\s*_.-]*f)\b/i,
];

const LINK_REGEX =
  /(https?:\/\/|ftp:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|in|gg|co|tv|me|xyz|app|dev|edu|gov|info|ru|uk|ly|be|ai|shop|site|online|live|video|link|click|club|pro|biz|us|ca|de|fr|jp|cn|br|to|cc|fm|tk|ml|ga|cf|gq|top|vip|porn|xxx|sex|adult)(?:\/[^\s]*)?\b)/i;

const VIDEO_EXT_REGEX = /\.(?:mp4|mov|webm|avi|mkv|m4v|flv|wmv|ogv|3gp|gifv)\b/i;

const VIDEO_PLATFORM_REGEX =
  /\b(youtube\.com|youtu\.be|tiktok\.com|vimeo\.com|dailymotion\.com|twitch\.tv|streamable\.com|reddit\.com\/r\/.*video|instagram\.com\/reel|facebook\.com\/.*video)\b/i;

export function checkChatMessageLocally(text: string): ClientModerationCheck {
  const clean = text.trim();
  if (!clean) return { allowed: true };

  if (VIDEO_PLATFORM_REGEX.test(clean) || VIDEO_EXT_REGEX.test(clean)) {
    return {
      allowed: false,
      reason: 'video',
      message: 'Natasha removed this message: videos and video links are not allowed in chat.',
    };
  }

  if (LINK_REGEX.test(clean)) {
    return {
      allowed: false,
      reason: 'link',
      message: 'Natasha removed this message: links and URLs are not allowed in chat.',
    };
  }

  const normalized = normalizeForProfanity(clean);
  for (const rx of PROFANITY_PATTERNS) {
    if (rx.test(clean) || rx.test(normalized)) {
      return {
        allowed: false,
        reason: 'profanity',
        message: 'Natasha removed this message: vulgar or foul language is not allowed in chat.',
      };
    }
  }

  return { allowed: true };
}

export async function compressImageForChat(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    if (file.type.startsWith('video/')) {
      throw new Error('Videos are not allowed in chat. Please choose a safe image instead.');
    }
    throw new Error('Only PNG, JPG, WebP, or GIF images are allowed in chat.');
  }

  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or GIF image.');
  }

  // Fast path: small images (< 140 KB) keep exact format (including small GIFs)
  if (file.size <= 140_000) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        if (!res.startsWith('data:image/')) {
          reject(new Error('Could not read image file.'));
          return;
        }
        resolve(res);
      };
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
  }

  // Compress larger images cleanly on canvas to fit comfortably inside Firestore message docs
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = bitmapUrl;
    });

    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image compression unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.8, 0.68, 0.54]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= 240_000) {
        return dataUrl;
      }
    }

    // One more smaller resize if still too big
    const smallerCanvas = document.createElement('canvas');
    smallerCanvas.width = Math.max(1, Math.round(width * 0.65));
    smallerCanvas.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smallerCanvas.getContext('2d');
    if (!sCtx) throw new Error('Canvas image compression unavailable.');
    sCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
    const finalDataUrl = smallerCanvas.toDataURL('image/jpeg', 0.6);
    if (finalDataUrl.length > 250_000) {
      throw new Error('This image is too large. Please pick a smaller image.');
    }
    return finalDataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function moderateMessageWithServer(payload: {
  text?: string;
  imageDataUrl?: string;
}): Promise<ClientModerationCheck> {
  const res = await fetch('/api/chat/moderate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as ClientModerationCheck;
  if (!res.ok) {
    if (payload.imageDataUrl) {
      // Fail closed for images when server check fails
      return {
        allowed: false,
        reason: 'unsafe_image',
        message: data.message || 'Image safety check is unavailable right now. Please try again.',
      };
    }
    return checkChatMessageLocally(payload.text || '');
  }
  return {
    allowed: Boolean(data.allowed),
    reason: data.reason,
    message: data.message,
  };
}
