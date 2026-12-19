export interface MusicTrack {
  id: string;
  title: string;
  author: string;
  duration?: string;
  durationSeconds?: number;
  thumbnail: string;
  streamUrl: string;
  fallbackStreamUrls?: string[];
  youtubeVideoId?: string;
  sourceModuleId?: string;
  category?: 'lofi' | 'classical' | 'focus' | 'synthwave' | 'radio' | 'youtube' | 'local' | 'search';
  badge?: string;
  moduleName?: string;
}

export interface EightSpineModuleInfo {
  id: string;
  name: string;
  pkg?: string;
  version?: string;
  author?: string;
  description?: string;
  tags: string[];
  logo?: string;
  sourceTitle?: string;
  streamEngine: 'youtube' | 'jiosaavn' | 'audius' | 'radio' | 'direct' | 'local';
}

export interface MusicCategory {
  id: string;
  name: string;
  icon: string;
  tagline: string;
}

export const DEFAULT_8SPINE_SOURCE_URL = 'https://8spine-modules.pages.dev/index.json';

export const MUSIC_CATEGORIES: MusicCategory[] = [
  { id: 'all', name: 'All Music', icon: '🎧', tagline: 'Live Lo-Fi & Curated Chess Focus Streams' },
  { id: 'lofi', name: 'Lo-Fi Beats', icon: '☕', tagline: '24/7 Live Lo-Fi & study beats' },
  { id: 'youtube', name: 'YouTube Music', icon: '▶️', tagline: 'YouTube Music direct search & playback' },
  { id: 'classical', name: 'Grandmaster Classical', icon: '🎹', tagline: 'Chopin, piano & deep focus repertoire' },
  { id: 'focus', name: 'Deep Focus', icon: '🌌', tagline: 'Ambient soundscapes for calculation' },
  { id: 'synthwave', name: 'Synthwave', icon: '⚡', tagline: 'Upbeat energy for blitz sessions' },
  { id: 'radio', name: 'Live Radio', icon: '📻', tagline: '24/7 uninterrupted focus radio' },
];

export const BUILTIN_8SPINE_MODULES: EightSpineModuleInfo[] = [
  {
    id: 'youtube-music-direct',
    name: 'YOUTUBE MUSIC DIRECT',
    pkg: 'com.8spine.module.youtube.music.direct',
    version: 'v5.3',
    author: 'nvmindl',
    description: 'YOUTUBE MUSIC SEARCH WITH FRESH DIRECT AUDIO PLAYBACK AND DOWNLOAD SUPPORT.',
    tags: ['YT MUSIC', 'AUDIO', 'DOWNLOAD'],
    streamEngine: 'youtube',
  },
  {
    id: 'jiosaavn-direct',
    name: 'JIOSAAVN',
    pkg: 'com.8spine.module.jiosaavn.direct',
    version: 'v1.1.0',
    author: 'morgk',
    description: 'Direct track search & 320kbps AAC/M4A audio streaming.',
    tags: ['JIOSAAVN', '320KBPS', 'HI-RES'],
    streamEngine: 'jiosaavn',
  },
  {
    id: 'audius-hires',
    name: 'AUDIUS HI-RES',
    pkg: 'com.8spine.module.audius.hires',
    version: 'v1.4.0',
    author: '8SPINE Web Core',
    description: 'Direct 320kbps MP3/AAC native HTML5 audio streaming & search without video wrappers.',
    tags: ['320KBPS', 'SAFARI SAFE', 'NATIVE AUDIO'],
    streamEngine: 'audius',
  },
  {
    id: 'chess-focus-radio',
    name: 'FOCUS RADIO AAC',
    pkg: 'com.8spine.module.radio.focus',
    version: 'v1.2.0',
    author: '8SPINE Web Core',
    description: 'Ad-free 24/7 listener-supported AAC & MP3 streams optimized for mobile lock-screen play.',
    tags: ['LIVE AAC', 'NO ADS', 'BACKGROUND'],
    streamEngine: 'radio',
  },
  {
    id: 'local-audio-files',
    name: 'LOCAL FILES',
    pkg: 'com.8spine.module.local.storage',
    version: 'v1.0.0',
    author: 'Device Storage',
    description: 'Import MP3, M4A, AAC, WAV, OGG, or FLAC tracks directly from your device.',
    tags: ['OFFLINE', 'LOSSLESS', 'DEVICE'],
    streamEngine: 'local',
  },
];

export const CURATED_MUSIC_PRESETS: MusicTrack[] = [
  {
    id: 'yt-lofi-girl-chesscom-synthwave',
    title: 'Lofi Girl x Chess.com - Synthwave beats to play chess to ♟️',
    author: 'Lofi Girl · Chess.com Collab',
    duration: 'Mix',
    thumbnail: 'https://i.ytimg.com/vi/VXY2P8vKgV4/hqdefault.jpg',
    streamUrl: '',
    youtubeVideoId: 'VXY2P8vKgV4',
    sourceModuleId: 'youtube-music-direct',
    category: 'youtube',
    badge: 'CHESS SYNTHWAVE',
    moduleName: 'YOUTUBE MUSIC DIRECT',
  },
  {
    id: 'live-lofi-chillhop',
    title: 'Live Lo-Fi Beats · 24/7 Chillhop Radio',
    author: 'Live Lo-Fi · Study & Chess Focus',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
    fallbackStreamUrls: [
      'https://play.streamafrica.net/lofiradio',
      'https://streams.ilovemusic.de/iloveradio17.mp3',
      'https://listen.reyfm.de/lofi_320kbps.mp3',
      '/api/music/live/lofi',
    ],
    youtubeVideoId: 'jfKfPfyJRdk',
    sourceModuleId: 'youtube-music-direct',
    category: 'lofi',
    badge: 'LIVE LO-FI',
    moduleName: 'LIVE LO-FI RADIO',
  },
  {
    id: 'yt-lofi-girl-live',
    title: 'Lofi Hip Hop Radio · Beats to Relax/Study to',
    author: 'Lofi Girl · YouTube Music',
    duration: 'LIVE',
    thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    streamUrl: '',
    youtubeVideoId: 'jfKfPfyJRdk',
    sourceModuleId: 'youtube-music-direct',
    category: 'youtube',
    badge: 'YOUTUBE MUSIC',
    moduleName: 'YOUTUBE MUSIC DIRECT',
  },
  {
    id: 'yt-synthwave-live',
    title: 'Synthwave Radio · Beats to Chill/Game to',
    author: 'Lofi Girl · YouTube Music',
    duration: 'LIVE',
    thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
    streamUrl: '',
    youtubeVideoId: '4xDzrJKXOOY',
    sourceModuleId: 'youtube-music-direct',
    category: 'youtube',
    badge: 'YOUTUBE MUSIC',
    moduleName: 'YOUTUBE MUSIC DIRECT',
  },
  {
    id: 'live-lofi-study',
    title: 'Lo-Fi Study Radio · 24/7 Live Stream',
    author: 'StreamAfrica Lo-Fi · Chess Beats',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://play.streamafrica.net/lofiradio',
    fallbackStreamUrls: [
      'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
      'https://listen.reyfm.de/lofi_320kbps.mp3',
      '/api/music/live/study',
    ],
    category: 'lofi',
    badge: 'LIVE 24/7',
    moduleName: 'LIVE LO-FI RADIO',
  },
  {
    id: 'live-ilove-chillhop',
    title: 'I Love Chillhop · 24/7 Live Beats',
    author: 'Chillhop Live Radio · 192kbps',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://streams.ilovemusic.de/iloveradio17.mp3',
    fallbackStreamUrls: [
      'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
      'https://play.streamafrica.net/lofiradio',
      '/api/music/live/chillhop',
    ],
    category: 'lofi',
    badge: 'LIVE MP3',
    moduleName: 'LIVE LO-FI RADIO',
  },
  {
    id: 'live-reyfm-lofi',
    title: 'ReyFM Lo-Fi · 320kbps Live Radio',
    author: 'ReyFM Lo-Fi Stream',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://listen.reyfm.de/lofi_320kbps.mp3',
    fallbackStreamUrls: [
      'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440',
      '/api/music/live/lofi',
    ],
    category: 'lofi',
    badge: '320KBPS LIVE',
    moduleName: 'LIVE LO-FI RADIO',
  },
  {
    id: '3R2oJ',
    title: 'LofiSet Chill Jazz & Study Beats',
    author: 'Lofi Army',
    duration: '2:02:52',
    durationSeconds: 7372,
    thumbnail: 'https://audius-creator-12.theblueprint.xyz/content/QmXqLd2py8pvjR3dNBz4WEFDiNzw5RTBcD9cHMbHQrqepM/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/3R2oJ/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/3R2oJ'],
    category: 'lofi',
    badge: 'CHILL JAZZ',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'Q71Vw',
    title: 'Lofi Hip Hop Mix · Study & Chess Beats',
    author: 'iconoschill',
    duration: '1:23:57',
    durationSeconds: 5037,
    thumbnail: 'https://v.monophonic.digital/content/QmViAwyengBrXhJVxgEkZPALJMZPWdziYGxbWtDwS15P5b/480x480.jpg',
    streamUrl: '/api/music/stream/Q71Vw',
    fallbackStreamUrls: ['/api/music/live/lofi'],
    category: 'lofi',
    badge: 'LO-FI MIX',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'pk41X',
    title: 'Fantaisie Impromptu, Op. 66',
    author: 'Frédéric Chopin · Pian Oclassi',
    duration: '5:16',
    durationSeconds: 316,
    thumbnail: 'https://val005.open-audio-validator.com/content/QmZ3T5ui8mJpwuhhntdvpWJ8qdHEfAd2Z61uAw4rxmj5zq/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/pk41X/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/pk41X'],
    category: 'classical',
    badge: 'GRANDMASTER',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'Y9gRy',
    title: 'Nocturne No. 1 · Quiet Endgame Focus',
    author: 'Zachary Roth',
    duration: '5:28',
    durationSeconds: 328,
    thumbnail: 'https://cn1.mainnet.audiusindex.org/content/QmP8kB3cA5YxxTVCTFf8GPBWd1CMWQcEddGKDkWwXLc6YK/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/Y9gRy/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/Y9gRy'],
    category: 'classical',
    badge: 'PIANO FOCUS',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: '0gmgk',
    title: 'Prelude in E Minor, Op. 28 No. 4',
    author: 'Chopin · Hernán Brignani',
    duration: '2:39',
    durationSeconds: 159,
    thumbnail: 'https://v.monophonic.digital/content/QmXCoSAPWhafTpbUwH8TYPA7fUsKygCQiKQRQuHfXExMcj/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/0gmgk/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/0gmgk'],
    category: 'classical',
    badge: 'CLASSICAL',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'ZbBvQ',
    title: 'Midnight Zone · Blitz Synthwave',
    author: "Lucille de L'amour",
    duration: '5:31',
    durationSeconds: 331,
    thumbnail: 'https://v.monophonic.digital/content/Qmap8S2o6hFYZX5hvAUi97SGKXJLphzmQBrd7QicYri9Wn/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/ZbBvQ/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/ZbBvQ'],
    category: 'synthwave',
    badge: 'SYNTHWAVE',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'vYy6qpm',
    title: 'Linda · Neon Night Pulse',
    author: 'Aura Night',
    duration: '3:21',
    durationSeconds: 201,
    thumbnail: 'https://audius-content-4.figment.io/content/01JVWJPCAAC39NCAV1XS58X91C/480x480.jpg',
    streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/vYy6qpm/stream?app_name=LOVECHESS',
    fallbackStreamUrls: ['/api/music/stream/vYy6qpm'],
    category: 'synthwave',
    badge: 'BLITZ ENERGY',
    moduleName: 'HI-RES AUDIO',
  },
  {
    id: 'radio-paradise-mellow',
    title: 'Radio Paradise · Mellow Mix Live',
    author: 'Listener Supported Hi-Fi AAC',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://stream.radioparadise.com/mellow-128',
    fallbackStreamUrls: ['/api/music/live/mellow', 'https://fluxfm.streamabc.net/flx-chillhop-mp3-320-1595440'],
    category: 'focus',
    badge: 'LIVE AAC',
    moduleName: 'FOCUS RADIO',
  },
  {
    id: 'radio-paradise-main',
    title: 'Radio Paradise · Eclectic Studio Stream',
    author: 'Listener Supported Hi-Fi AAC',
    duration: 'LIVE',
    thumbnail: '/pwa-512x512.png',
    streamUrl: 'https://stream.radioparadise.com/aac-128',
    fallbackStreamUrls: ['/api/music/live/eclectic', 'https://stream.radioparadise.com/mellow-128'],
    category: 'radio',
    badge: 'LIVE AAC',
    moduleName: 'FOCUS RADIO',
  },
];
