import { GoogleGenAI } from '@google/genai';

export interface ModerationRequest {
  text?: string;
  imageDataUrl?: string;
}

export interface ModerationResult {
  allowed: boolean;
  reason?: 'profanity' | 'link' | 'video' | 'nsfw' | 'gore' | 'unsafe_image' | 'moderation_unavailable';
  message?: string;
}

const MAX_TEXT_LEN = 500;
const MAX_IMAGE_DATA_URL_LEN = 260_000;

// Normalize leetspeak and repeated obfuscation so bypassed swears are caught immediately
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

// Match real URLs, protocols, www., and common web domains without flagging chess moves like "1.e4" or "e4.e5"
const LINK_REGEX =
  /(https?:\/\/|ftp:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|in|gg|co|tv|me|xyz|app|dev|edu|gov|info|ru|uk|ly|be|ai|shop|site|online|live|video|link|click|club|pro|biz|us|ca|de|fr|jp|cn|br|to|cc|fm|tk|ml|ga|cf|gq|top|vip|porn|xxx|sex|adult)(?:\/[^\s]*)?\b)/i;

const VIDEO_EXT_REGEX = /\.(?:mp4|mov|webm|avi|mkv|m4v|flv|wmv|ogv|3gp|gifv)\b/i;

const VIDEO_PLATFORM_REGEX =
  /\b(youtube\.com|youtu\.be|tiktok\.com|vimeo\.com|dailymotion\.com|twitch\.tv|streamable\.com|reddit\.com\/r\/.*video|instagram\.com\/reel|facebook\.com\/.*video)\b/i;

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export function checkTextDeterministic(text: string): ModerationResult {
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

function parseImageDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  if (!dataUrl || dataUrl.length > MAX_IMAGE_DATA_URL_LEN) return null;
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const mimeType = match[1];
  const base64 = match[2];
  if (!ALLOWED_IMAGE_MIME.has(mimeType) || base64.length < 32) return null;
  return { mimeType, base64 };
}

const MODERATION_SCHEMA = {
  type: 'object',
  properties: {
    allowed: { type: 'boolean' },
    category: {
      type: 'string',
      enum: ['safe', 'profanity', 'nsfw', 'gore', 'link', 'video'],
    },
    reason: { type: 'string' },
  },
  required: ['allowed', 'category'],
} as const;

let sharedModerationAi: GoogleGenAI | null = null;
function getModerationAi(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!sharedModerationAi) {
    sharedModerationAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedModerationAi;
}

export async function moderateChatContent(req: ModerationRequest): Promise<ModerationResult> {
  const text = typeof req.text === 'string' ? req.text.trim().slice(0, MAX_TEXT_LEN) : '';
  const rawImage = typeof req.imageDataUrl === 'string' ? req.imageDataUrl.trim() : '';

  if (text) {
    const det = checkTextDeterministic(text);
    if (!det.allowed) return det;
  }

  if (rawImage) {
    if (rawImage.startsWith('data:video/') || VIDEO_EXT_REGEX.test(rawImage)) {
      return {
        allowed: false,
        reason: 'video',
        message: 'Natasha blocked this upload: videos are not allowed in chat. Only safe images are permitted.',
      };
    }
    const parsedImage = parseImageDataUrl(rawImage);
    if (!parsedImage) {
      return {
        allowed: false,
        reason: 'unsafe_image',
        message: 'Invalid or oversized image. Please upload a PNG, JPG, WebP, or GIF image under 180 KB.',
      };
    }

    const ai = getModerationAi();
    if (!ai) {
      // Fail closed for images if safety inspection is unavailable
      return {
        allowed: false,
        reason: 'moderation_unavailable',
        message: 'Image safety check is temporarily unavailable. Please try again in a moment.',
      };
    }

    try {
      const inputBlocks: Array<Record<string, unknown>> = [
        {
          type: 'image',
          mime_type: parsedImage.mimeType,
          data: parsedImage.base64,
        },
        {
          type: 'text',
          text: text
            ? `Inspect this chat image and accompanying caption: "${text}".`
            : 'Inspect this chat image for safety.',
        },
      ];

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: inputBlocks as never,
          system_instruction:
            'You are a strict community chat safety moderator for a family-friendly chess app. ' +
            'Return allowed=false if the image or caption contains ANY: ' +
            'NSFW/sexual/nude/suggestive content (category="nsfw"), ' +
            'gore/blood/graphic violence/self-harm/corpses/severe injury (category="gore"), ' +
            'vulgar/foul/profane/slur text (category="profanity"), ' +
            'video screenshot advertising video links/streams with URLs (category="video"), ' +
            'or embedded external URLs/links/QR scams (category="link"). ' +
            'Allow harmless chessboards, pieces, memes, pets, nature, food, and friendly non-explicit images (allowed=true, category="safe").',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: MODERATION_SCHEMA,
          },
          store: false,
        } as never),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('moderation_timeout')), 10000)
        ),
      ]);

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return {
          allowed: false,
          reason: 'moderation_unavailable',
          message: 'Could not verify image safety right now. Please try another image.',
        };
      }
      const result = JSON.parse(raw) as { allowed?: boolean; category?: string; reason?: string };
      if (result.allowed === true && result.category === 'safe') {
        return { allowed: true };
      }
      const cat = result.category || 'nsfw';
      const msgMap: Record<string, string> = {
        nsfw: 'Natasha removed this image: NSFW or sexually explicit images are not allowed in chat.',
        gore: 'Natasha removed this image: gore or graphic violence is not allowed in chat.',
        profanity: 'Natasha removed this post: vulgar or foul language is not allowed in chat.',
        video: 'Natasha removed this upload: videos are not allowed in chat.',
        link: 'Natasha removed this upload: links are not allowed in chat.',
      };
      return {
        allowed: false,
        reason: (cat === 'nsfw' || cat === 'gore' || cat === 'profanity' || cat === 'video' || cat === 'link'
          ? cat
          : 'unsafe_image') as ModerationResult['reason'],
        message: msgMap[cat] || 'Natasha removed this image for violating chat safety rules.',
      };
    } catch {
      return {
        allowed: false,
        reason: 'moderation_unavailable',
        message: 'Could not verify image safety right now. Please try again in a moment.',
      };
    }
  }

  // For text-only messages that passed deterministic check, run ultra-fast AI check for disguised vulgarity/NSFW/gore
  if (text.length >= 4) {
    const ai = getModerationAi();
    if (ai) {
      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `Check this chess community chat message: "${text}"`,
            system_instruction:
              'You are a strict family-friendly chat moderator for a chess website. ' +
              'Reject (allowed=false) vulgar/foul language, profanity, slurs, harassment, or disguised swearing in any language (category="profanity"), ' +
              'sexual/NSFW talk (category="nsfw"), gore/graphic violence (category="gore"), ' +
              'web links/domains (category="link"), or video sharing/links (category="video"). ' +
              'Allow friendly greetings, chess talk, openings, tactics, humor, and harmless casual chat (allowed=true, category="safe").',
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: MODERATION_SCHEMA,
            },
            store: false,
          } as never),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('moderation_timeout')), 4500)
          ),
        ]);

        const raw = interaction.output_text?.trim();
        if (raw) {
          const result = JSON.parse(raw) as { allowed?: boolean; category?: string };
          if (result.allowed === false) {
            const cat = result.category || 'profanity';
            const msgMap: Record<string, string> = {
              profanity: 'Natasha removed this message: vulgar or foul language is not allowed in chat.',
              nsfw: 'Natasha removed this message: NSFW content is not allowed in chat.',
              gore: 'Natasha removed this message: gore or graphic violence is not allowed in chat.',
              link: 'Natasha removed this message: links are not allowed in chat.',
              video: 'Natasha removed this message: videos are not allowed in chat.',
            };
            return {
              allowed: false,
              reason: (cat === 'nsfw' || cat === 'gore' || cat === 'profanity' || cat === 'video' || cat === 'link'
                ? cat
                : 'profanity') as ModerationResult['reason'],
              message: msgMap[cat] || 'Natasha removed this message for violating community guidelines.',
            };
          }
        }
      } catch {
        // Text already passed deterministic check; allow cleanly if fast AI check times out
      }
    }
  }

  return { allowed: true };
}
