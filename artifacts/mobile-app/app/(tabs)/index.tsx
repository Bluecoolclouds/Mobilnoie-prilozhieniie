import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { VideoView, useVideoPlayer, type VideoSource } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, useClerk, useUser } from '@clerk/expo';
import { router, useLocalSearchParams } from 'expo-router';
import {
  KeyboardAwareScrollViewCompat,
  KeyboardAvoidingViewCompat,
} from '@/components/KeyboardAwareScrollViewCompat';
import colors from '@/constants/colors';
import { typography } from '@/constants/typography';
import { apiRequestBaseUrl, runtimeConfig } from '@/constants/runtime-config';
import { creditState } from '@/components/credit-state';
import {
  getGetCurrentUserQueryKey,
  getGetCreditLedgerQueryKey,
  getGetPersonalFeedQueryKey,
  getListAssetsQueryKey,
  getListGenerationsQueryKey,
  getListImageModelsQueryKey,
  getListProjectsQueryKey,
  getListVideoTemplatesQueryKey,
  getAssetPlaybackUrl,
  createGeneration,
  type Asset,
  type AiChatGenerationProposal,
  type CreditEntry,
  type GenerationJob,
  type ImageModel,
  type Project,
  type User,
  type VideoTemplate,
  useCreateGeneration,
  useCreateAssetUpload,
  useDeleteAsset,
  useConfirmAssetUpload,
  useGetCreditLedger,
  useGetCurrentUser,
  useGetPersonalFeed,
  useListAssets,
  useRemoveAssetBackground,
  useListGenerations,
    getListVideoModelsQueryKey,
  useListVideoModels,
  useListVideoTemplates,
  type VideoModel,
  type VideoCreditOption,
useListImageModels,
  useListProjects,
  useSendAiChat,
} from '@workspace/api-client-react';

type AppScreen = 'feed' | 'chat' | 'history' | 'studio' | 'profile' | 'campaign' | 'preset' | 'creator';
type CreationMode = 'Фото' | 'Видео' | 'Музыка';
type Theme = typeof colors.light;
type GenerationSettings = {
  quality?: 'standard' | 'hd' | 'low' | 'medium' | 'high' | 'auto';
  modelId?: string;
  size?: string;
  background?: 'transparent' | 'opaque' | 'auto';
  outputFormat?: 'png' | 'jpeg' | 'webp';
  outputCompression?: number;
  moderation?: 'low' | 'auto';
  durationSeconds?: 5 | 10;
  genre?: 'cinematic-pop' | 'electronic' | 'lo-fi';
};
type CreatorOption = { label: string; settings: GenerationSettings };
type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: CreationMode;
  nextAction?: string;
  generation?: AiChatGenerationProposal | null;
  generationJobId?: string;
  generationJob?: GenerationJob;
  generationIdempotencyKey?: string;
  generationStartError?: string;
  sourceAssetId?: string;
};
type SourceReference = {
  asset: Asset;
  previewUri: string;
};
type AppReferenceAsset = { asset: Asset; previewUri: string; type: 'image' | 'video' | 'audio' };
type AppCapabilities = {
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  chatAvailable: boolean;
  generationMessage: string;
  appVersion: string;
};

type CreationIntent =
  | { target: 'quick' }
  | { target: 'chat' }
  | { target: 'creator'; mode: CreationMode; prompt?: string };
const presetImages: ImageSourcePropType[] = [
  require('../../../mockup-sandbox/public/images/preset-upload.webp'),
  require('../../../mockup-sandbox/public/images/porcelain-social-stilllife.png'),
];
const meduhaMark: ImageSourcePropType = require('../../assets/images/meduha-mark.png');
const chatMontageImages: ImageSourcePropType[] = [
  require('../../assets/images/ai-chat-hero/sdxl.png'),
  require('../../assets/images/ai-chat-hero/chroma.png'),
  require('../../assets/images/ai-chat-hero/neta-lumina.png'),
  require('../../assets/images/ai-chat-hero/perfect-pony-xl.png'),
];
const feedCreationImages: ImageSourcePropType[] = [
  require('../../assets/images/create-cards/photo.jpg'),
  require('../../assets/images/create-cards/video-energetic.jpg'),
  require('../../assets/images/create-cards/music.jpg'),
];
const rotatingPhotoCardImages: ImageSourcePropType[] = [
  require('../../assets/images/create-cards/photo.jpg'),
  require('../../assets/images/ai-chat-hero/chroma.png'),
  require('../../assets/images/ai-chat-hero/neta-lumina.png'),
];
const creationCardVideoSource: VideoSource = Platform.OS === 'web'
  ? require('../../assets/videos/create-cards/video-card.webm')
  : require('../../assets/videos/create-cards/video-card.mp4');
const creationCardVideoPoster: ImageSourcePropType = require('../../assets/images/create-cards/video-card-poster.jpg');
const presetMp4Videos: VideoSource[] = [
  require('../../assets/videos/viral-presets-1.mp4'),
  require('../../assets/videos/viral-presets-2.mp4'),
  require('../../assets/videos/office-chase.mp4'),
  require('../../assets/videos/neon-pulse.mp4'),
  require('../../assets/videos/ocean-ride.mp4'),
  require('../../assets/videos/wings-and-earth.mp4'),
];
const presetWebVideos: VideoSource[] = [
  require('../../assets/videos/viral-presets-1.webm'),
  require('../../assets/videos/viral-presets-2.webm'),
  require('../../assets/videos/office-chase.webm'),
  require('../../assets/videos/neon-pulse.webm'),
  require('../../assets/videos/ocean-ride.webm'),
  require('../../assets/videos/wings-and-earth.webm'),
];
const presetVideos = Platform.OS === 'web' ? presetWebVideos : presetMp4Videos;
const presetPosters: ImageSourcePropType[] = [
  require('../../assets/images/viral-presets-1-poster.jpg'),
  require('../../assets/images/viral-presets-2-poster.jpg'),
  require('../../assets/images/office-chase-poster.jpg'),
  require('../../assets/images/neon-pulse-poster.jpg'),
  require('../../assets/images/ocean-ride-poster.jpg'),
  require('../../assets/images/wings-and-earth-poster.jpg'),
];

function createIdempotencyKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function inferReferenceContentType(uri: string) {
  const extension = uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'mp4') return 'video/mp4';
  if (extension === 'mp3') return 'audio/mpeg';
  if (extension === 'wav') return 'audio/wav';
  return null;
}

function videoAspectLabel(aspectRatio: number) {
  if (Math.abs(aspectRatio - 16 / 9) < 0.05) return '16:9';
  if (Math.abs(aspectRatio - 4 / 3) < 0.05) return '4:3';
  if (Math.abs(aspectRatio - 9 / 16) < 0.05) return '9:16';
  if (Math.abs(aspectRatio - 1 / 2) < 0.05) return '1:2';
  return 'Видео';
}

async function getCapabilities(): Promise<AppCapabilities> {
  const response = await fetch(`${apiRequestBaseUrl()}/api/capabilities`);
  if (!response.ok) throw new Error(`Capabilities request failed with ${response.status}`);
  return response.json() as Promise<AppCapabilities>;
}

const presets = [
  { name: 'Viral Presets', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], aspectRatio: 4 / 3, prompt: 'Мягкий студийный свет, крупный план, чистый фон, короткое движение камеры.' },
  { name: 'EARTH ZOOM', tag: 'New', video: presetVideos[1], poster: presetPosters[1], aspectRatio: 9 / 16, prompt: 'Начните с далёкого плана и плавно приблизьте камеру к герою в центре кадра.' },
  { name: 'Ink Riot', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], aspectRatio: 4 / 3, prompt: 'Контрастные чернила, живая фактура бумаги, смелый графичный переход.' },
  { name: 'Fallen Angel', tag: 'New', video: presetVideos[1], poster: presetPosters[1], aspectRatio: 9 / 16, prompt: 'Воздушная ткань, мягкое контровое освещение, замедленное движение.' },
  { name: 'Bullet time', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], aspectRatio: 4 / 3, prompt: 'Заморозьте момент, затем обведите героя камерой по плавной дуге.' },
  { name: 'FAIRYTALE CASTLE', tag: 'New', video: presetVideos[1], poster: presetPosters[1], aspectRatio: 9 / 16, prompt: 'Сказочная архитектура, тёплая дымка, кинематографичный пролёт камеры.' },
  { name: 'OFFICE CHASE', tag: 'New', video: presetVideos[2], poster: presetPosters[2], aspectRatio: 16 / 9, prompt: 'Динамичная офисная сцена, естественный свет, следуйте за героем плавной камерой.' },
  { name: 'NEON PULSE', tag: 'Популярное', video: presetVideos[3], poster: presetPosters[3], aspectRatio: 16 / 9, prompt: 'Ночной фестиваль, неоновые лучи и живое движение камеры в ритме музыки.' },
  { name: 'OCEAN RIDE', tag: 'New', video: presetVideos[4], poster: presetPosters[4], aspectRatio: 4 / 3, prompt: 'Невероятный серфинг по волнам, яркий дневной свет и широкий объектив.' },
  { name: 'WINGS & EARTH', tag: 'Популярное', video: presetVideos[5], poster: presetPosters[5], aspectRatio: 1 / 2, prompt: 'Мифологическая трансформация у моря, мягкий ветер и плавное вертикальное движение.' },
];
const feedPresetIndices: [number[], number[]] = [[0, 6, 3, 8, 4], [1, 7, 2, 9, 5]];

const STARTING_CREDITS = 8;
function BalanceReadout({ theme, credits, error, onRetry }: {
  theme: Theme; credits: number | null; error: boolean; onRetry: () => void;
}) {
  if (credits !== null) return <Text testID="credit-balance" style={[styles.creditValue, { color: theme.foreground }]}>{credits}<Text style={[styles.creditUnit, { color: theme.mutedForeground }]}> кредитов</Text></Text>;
  if (error) return <View testID="credit-error"><Text style={{ color: theme.mutedForeground }}>Не удалось загрузить баланс</Text><Pressable testID="retry-credits" accessibilityRole="button" onPress={onRetry}><Text style={{ color: theme.tint }}>Повторить</Text></Pressable></View>;
  return <Text testID="credit-loading" style={{ color: theme.mutedForeground }}>Загружаем баланс…</Text>;
}
const MUSIC_UNAVAILABLE_MESSAGE = 'Генерация музыки пока временно недоступна.';
const BOTTOM_NAV_HEIGHT = 64;
const BOTTOM_NAV_BOTTOM_OFFSET = 12;
const CHAT_NAV_GAP = 12;
const CHAT_NAV_RESERVED_BOTTOM = BOTTOM_NAV_HEIGHT + BOTTOM_NAV_BOTTOM_OFFSET + CHAT_NAV_GAP;
const PRICING_CARD_WIDTH = 240;
const creatorOptionsByMode: Record<CreationMode, CreatorOption[]> = {
  Фото: [
    { label: 'Авто', settings: { quality: 'auto' } },
    { label: 'Низкое', settings: { quality: 'low' } },
    { label: 'Среднее', settings: { quality: 'medium' } },
    { label: 'Высокое', settings: { quality: 'high' } },
  ],
  Видео: [
    { label: '5 сек', settings: { durationSeconds: 5 } },
    { label: '10 сек', settings: { durationSeconds: 10 } },
  ],
  Музыка: [
    { label: 'Cinematic pop', settings: { genre: 'cinematic-pop' } },
    { label: 'Electronic', settings: { genre: 'electronic' } },
    { label: 'Lo-fi', settings: { genre: 'lo-fi' } },
  ],
};

const artwork = [
  { name: 'Первый свет', detail: 'Видео · готово' },
  { name: 'Рука находит форму', detail: 'Фото · готово' },
  { name: 'В орбите ладоней', detail: 'Видео · в очереди' },
  { name: 'Послесвечение', detail: 'Музыка · создаётся' },
];

function Art({ theme, index, style, children }: { theme: Theme; index: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const colorPairs: [string, string][] = [
    [theme.secondary, theme.success],
    [theme.accent, theme.primary],
    [theme.elevated, theme.secondaryForeground],
    [theme.muted, theme.accentForeground],
  ];
  const [start, end] = colorPairs[index % colorPairs.length];
  return (
    <LinearGradient colors={[start, end]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.artwork, style]}>
      <View style={[styles.artRing, { borderColor: theme.primaryForeground, opacity: 0.5 }]} />
      <View style={[styles.artShape, { backgroundColor: theme.background, opacity: 0.48 }]} />
      {children}
    </LinearGradient>
  );
}

function BrandMark({ theme, size = 24 }: { theme: Theme; size?: number }) {
  return <Image source={meduhaMark} style={{ width: size, height: size, tintColor: theme.success }} resizeMode="contain" />;
}

function TemplateVideo({ source, poster, style }: { source: VideoSource; poster: ImageSourcePropType; style?: StyleProp<ViewStyle> }) {
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const player = useVideoPlayer(source, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.muted = true;
  });
  useEffect(() => {
    player.loop = true;
    player.muted = true;
    player.play();
  }, [player]);
  return (
    <View style={[styles.videoContainer, style]}>
      <Image source={poster} resizeMode="contain" style={StyleSheet.absoluteFill} />
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: firstFrameReady ? 1 : 0 }]}
        nativeControls={false}
        contentFit="contain"
        surfaceType="textureView"
        playsInline
        onFirstFrameRender={() => setFirstFrameReady(true)}
      />
    </View>
  );
}

function RotatingPhotoCardMedia() {
  const [imageIndex, setImageIndex] = useState(0);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const interval = setInterval(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }).start(() => {
        setImageIndex((current) => (current + 1) % rotatingPhotoCardImages.length);
        Animated.timing(opacity, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }).start();
      });
    }, 2600);

    return () => clearInterval(interval);
  }, [opacity]);

  return (
    <Animated.Image
      source={rotatingPhotoCardImages[imageIndex]}
      resizeMode="cover"
      style={[styles.feedCreateArtwork, { opacity }]}
    />
  );
}

function CreationCardVideoMedia() {
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const player = useVideoPlayer(creationCardVideoSource, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.muted = true;
  });

  useEffect(() => {
    player.loop = true;
    player.muted = true;
    player.play();
  }, [player]);

  return (
    <>
      <Image source={creationCardVideoPoster} resizeMode="cover" style={styles.feedCreateArtwork} />
      <VideoView
        player={player}
        style={[styles.feedCreateArtwork, { opacity: firstFrameReady ? 1 : 0 }]}
        nativeControls={false}
        contentFit="cover"
        surfaceType="textureView"
        playsInline
        onFirstFrameRender={() => setFirstFrameReady(true)}
      />
    </>
  );
}

function CreationCardMedia({ index }: { index: number }) {
  if (index === 0) return <RotatingPhotoCardMedia />;
  if (index === 1) return <CreationCardVideoMedia />;
  return <Image source={feedCreationImages[index]} resizeMode="cover" style={styles.feedCreateArtwork} />;
}

function MosaicTemplateCard({
  theme,
  preset,
  index,
  height,
  width,
  aspectRatio,
  onPress,
}: {
  theme: Theme;
  preset: (typeof presets)[number];
  index: number;
  height?: number;
  width?: number;
  aspectRatio?: number;
  onPress: (index: number) => void;
}) {
  const sizeStyle: ViewStyle = aspectRatio ? { width: '100%', aspectRatio } : { height, width };
  return (
    <Pressable testID={`preset-${index}`} onPress={() => onPress(index)} style={[styles.mosaicTemplate, sizeStyle, { backgroundColor: theme.card }]}>
      <TemplateVideo source={preset.video} poster={preset.poster} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(2, 4, 4, 0.84)']} style={StyleSheet.absoluteFill} />
      <View style={styles.mosaicCaption}>
        <Text numberOfLines={1} style={[styles.mosaicName, { color: theme.primaryForeground }]}>{preset.name}</Text>
      </View>
    </Pressable>
  );
}

function TemplateMosaic({
  theme,
  indices,
  heights,
  fitMedia,
  onPreset,
}: {
  theme: Theme;
  indices: [number[], number[]];
  heights: [number[], number[]];
  fitMedia?: boolean;
  onPreset: (index: number) => void;
}) {
  return (
    <View style={styles.templateMosaic}>
      {indices.map((column, columnIndex) => (
        <View key={`column-${columnIndex}`} style={styles.templateColumn}>
          {column.map((presetIndex, cardIndex) => (
            <MosaicTemplateCard
              key={presets[presetIndex].name}
              theme={theme}
              preset={presets[presetIndex]}
              index={presetIndex}
              height={fitMedia ? undefined : heights[columnIndex][cardIndex]}
              aspectRatio={fitMedia ? presets[presetIndex].aspectRatio : undefined}
              onPress={onPreset}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function TemplateCarousel({
  theme,
  onPreset,
}: {
  theme: Theme;
  onPreset: (index: number) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.templateCarouselContent}
      decelerationRate="fast"
    >
      {presets.map((preset, index) => (
        <MosaicTemplateCard
          key={preset.name}
          theme={theme}
          preset={preset}
          index={index}
          height={220}
          width={160}
          onPress={onPreset}
        />
      ))}
    </ScrollView>
  );
}

function PublishedTemplateCard({ theme, template, onPress, width = 160 }: {
  theme: Theme;
  template: VideoTemplate;
  onPress: (template: VideoTemplate) => void;
  width?: number | string;
}) {
  return (
    <Pressable testID={`video-template-${template.id}`} onPress={() => onPress(template)} style={[styles.mosaicTemplate, { width: width as number, height: 220, backgroundColor: theme.card }]}>
      <Image source={{ uri: template.poster.url }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(2, 4, 4, 0.84)']} style={StyleSheet.absoluteFill} />
      <View style={styles.mosaicCaption}><Text numberOfLines={1} style={[styles.mosaicName, { color: theme.primaryForeground }]}>{template.title}</Text></View>
    </Pressable>
  );
}

function PublishedTemplateGallery({ theme, templates, loading, onTemplate, mosaic = false }: {
  theme: Theme;
  templates: VideoTemplate[];
  loading: boolean;
  onTemplate: (template: VideoTemplate) => void;
  mosaic?: boolean;
}) {
  if (loading) return <View style={styles.stateCard}><ActivityIndicator color={theme.tint} /></View>;
  if (templates.length === 0) return <View style={[styles.compactStateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Опубликованных шаблонов пока нет.</Text></View>;
  if (mosaic) {
    return <View style={styles.templateMosaic}>{[0, 1].map((column) => <View key={column} style={styles.templateColumn}>{templates.filter((_, index) => index % 2 === column).map((template) => <PublishedTemplateCard key={template.id} theme={theme} template={template} onPress={onTemplate} width="100%" />)}</View>)}</View>;
  }
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateCarouselContent}>{templates.map((template) => <PublishedTemplateCard key={template.id} theme={theme} template={template} onPress={onTemplate} />)}</ScrollView>;
}

function Header({
  theme,
  title,
  onBack,
  onBell,
}: {
  theme: Theme;
  title: string;
  onBack?: () => void;
  onBell?: () => void;
}) {
  return (
    <View style={[styles.header, { borderBottomColor: onBack ? theme.border : 'transparent' }]}>
      <Pressable onPress={onBack} disabled={!onBack} accessibilityRole="button" accessibilityLabel={onBack ? 'Назад' : 'Meduha'} style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {onBack ? <Feather name="arrow-left" size={17} color={theme.foreground} /> : <BrandMark theme={theme} />}
      </Pressable>
      <Text style={[styles.headerTitle, { color: theme.secondaryForeground }]}>{title}</Text>
      <Pressable onPress={onBell} accessibilityRole="button" accessibilityLabel="Уведомления" style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Feather name="bell" size={16} color={theme.foreground} />
      </Pressable>
    </View>
  );
}

function SectionTitle({
  theme,
  title,
  caption,
  action,
  onPress,
}: {
  theme: Theme;
  title: string;
  caption?: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View>
        <Text style={[styles.sectionTitle, { color: theme.secondaryForeground }]}>{title}</Text>
        {caption ? <Text style={[styles.sectionCaption, { color: theme.mutedForeground }]}>{caption}</Text> : null}
      </View>
      {action ? <Pressable onPress={onPress} accessibilityRole="button"><Text style={[styles.sectionAction, { color: theme.tint }]}>{action}</Text></Pressable> : null}
    </View>
  );
}


function CreatorImageSettings({
  theme,
  modeAvailable,
  imageSize,
  imageBackground,
  imageOutputFormat,
  imageOutputCompression,
  imageModeration,
  onImageSizeChange,
  onImageBackgroundChange,
  onImageOutputFormatChange,
  onImageOutputCompressionChange,
  onImageModerationChange,
}: {
  theme: Theme;
  modeAvailable: boolean;
  imageSize: string;
  imageBackground: 'auto' | 'opaque' | 'transparent';
  imageOutputFormat: 'png' | 'jpeg' | 'webp';
  imageOutputCompression: number;
  imageModeration: 'auto' | 'low';
  onImageSizeChange: (v: string) => void;
  onImageBackgroundChange: (v: 'auto' | 'opaque' | 'transparent') => void;
  onImageOutputFormatChange: (v: 'png' | 'jpeg' | 'webp') => void;
  onImageOutputCompressionChange: (v: number) => void;
  onImageModerationChange: (v: 'auto' | 'low') => void;
}) {
  const [customSize, setCustomSize] = useState(() => {
    return ['auto', '1024x1024', '1536x1024', '1024x1536'].includes(imageSize) ? '' : imageSize;
  });

  const [compressionText, setCompressionText] = useState(imageOutputCompression.toString());

  // sync compression state when prop changes
  useEffect(() => {
    setCompressionText(imageOutputCompression.toString());
  }, [imageOutputCompression]);

  const validateSize = (text: string) => {
    if (text === 'auto') return true;
    const match = text.match(/^(\d+)x(\d+)$/);
    if (!match) return false;
    const w = parseInt(match[1], 10);
    const h = parseInt(match[2], 10);
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 16 || h < 16) return false;
    if (w % 16 !== 0 || h % 16 !== 0) return false;
    if (w > 3840 || h > 2160) return false;
    const aspect = w / h;
    if (aspect < 1/3 || aspect > 3) return false;
    return true;
  };

  const handleCustomSizeBlur = () => {
    if (validateSize(customSize)) {
      onImageSizeChange(customSize);
    } else {
      setCustomSize(''); // reset invalid
    }
  };

  const handleBackgroundChange = (bg: 'auto' | 'opaque' | 'transparent') => {
    onImageBackgroundChange(bg);
    if (bg === 'transparent' && imageOutputFormat === 'jpeg') {
      onImageOutputFormatChange('png');
    }
  };

  const handleFormatChange = (fmt: 'png' | 'jpeg' | 'webp') => {
    onImageOutputFormatChange(fmt);
    if (fmt === 'jpeg' && imageBackground === 'transparent') {
      onImageBackgroundChange('opaque');
    }
  };

  const isCustomSizeActive = !['auto', '1024x1024', '1536x1024', '1024x1536'].includes(imageSize);

  return (
    <View style={styles.videoSettings}>
      <SectionTitle theme={theme} title="Разрешение" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.durationScroll}>
        {['auto', '1024x1024', '1536x1024', '1024x1536'].map((sz) => (
          <Pressable
            key={sz}
            disabled={!modeAvailable}
            onPress={() => { onImageSizeChange(sz); setCustomSize(''); }}
            style={[styles.durationChip, { backgroundColor: sz === imageSize && !isCustomSizeActive ? theme.secondaryForeground : theme.card, borderColor: sz === imageSize && !isCustomSizeActive ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
          >
            <Text style={[styles.optionText, { color: sz === imageSize && !isCustomSizeActive ? theme.primaryForeground : theme.mutedForeground }]}>{sz === 'auto' ? 'Авто' : sz}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <TextInput
          testID="custom-image-size"
          accessibilityLabel="Свое разрешение, например 1024x1024"
          placeholder="Свой размер (WxH, кратно 16)"
          placeholderTextColor={theme.mutedForeground}
          value={customSize}
          onChangeText={setCustomSize}
          onBlur={handleCustomSizeBlur}
          onSubmitEditing={handleCustomSizeBlur}
          editable={modeAvailable}
          style={[styles.projectInput, {
            backgroundColor: isCustomSizeActive ? theme.secondaryForeground : theme.card,
            borderColor: isCustomSizeActive ? theme.secondaryForeground : theme.border,
            color: isCustomSizeActive ? theme.primaryForeground : theme.foreground
          }]}
        />
        <Text style={[styles.cardDetail, { color: theme.mutedForeground, marginTop: 4 }]}>До 3840x2160, соотношение 1:3 к 3:1</Text>
      </View>

      <SectionTitle theme={theme} title="Фон" />
      <View style={styles.optionRow}>
        {(['auto', 'opaque', 'transparent'] as const).map((bg) => {
          const isSelected = bg === imageBackground;
          return (
            <Pressable
              key={bg}
              disabled={!modeAvailable}
              onPress={() => handleBackgroundChange(bg)}
              style={[styles.option, { backgroundColor: isSelected ? theme.secondaryForeground : theme.card, borderColor: isSelected ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
            >
              <Text style={[styles.optionText, { color: isSelected ? theme.primaryForeground : theme.mutedForeground }]}>
                {bg === 'auto' ? 'Авто' : bg === 'opaque' ? 'Сплошной' : 'Прозрачный'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle theme={theme} title="Формат вывода" />
      <View style={styles.optionRow}>
        {(['png', 'jpeg', 'webp'] as const).map((fmt) => {
          const isSelected = fmt === imageOutputFormat;
          const isDisabled = !modeAvailable || (fmt === 'jpeg' && imageBackground === 'transparent');
          return (
            <Pressable
              key={fmt}
              disabled={isDisabled}
              onPress={() => handleFormatChange(fmt)}
              style={[styles.option, { backgroundColor: isSelected ? theme.secondaryForeground : theme.card, borderColor: isSelected ? theme.secondaryForeground : theme.border, opacity: isDisabled ? 0.55 : 1 }]}
            >
              <Text style={[styles.optionText, { color: isSelected ? theme.primaryForeground : theme.mutedForeground }]}>{fmt.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>

      {(imageOutputFormat === 'jpeg' || imageOutputFormat === 'webp') && (
        <>
          <SectionTitle theme={theme} title="Сжатие" caption="От 0 до 100" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TextInput
              testID="image-compression"
              accessibilityLabel="Степень сжатия"
              keyboardType="number-pad"
              value={compressionText}
              onChangeText={setCompressionText}
              onBlur={() => {
                const num = Number(compressionText);
                if (/^\d+$/.test(compressionText) && Number.isInteger(num) && num >= 0 && num <= 100) {
                  onImageOutputCompressionChange(num);
                  setCompressionText(num.toString());
                } else {
                  setCompressionText(imageOutputCompression.toString());
                }
              }}
              onSubmitEditing={() => {
                const num = Number(compressionText);
                if (/^\d+$/.test(compressionText) && Number.isInteger(num) && num >= 0 && num <= 100) {
                  onImageOutputCompressionChange(num);
                  setCompressionText(num.toString());
                } else {
                  setCompressionText(imageOutputCompression.toString());
                }
              }}
              editable={modeAvailable}
              style={[styles.projectInput, { width: 80, backgroundColor: theme.card, borderColor: theme.border, color: theme.foreground }]}
            />
            <Text style={{ color: theme.mutedForeground }}>{imageOutputFormat.toUpperCase()} (0-100)</Text>
          </View>
        </>
      )}

      <SectionTitle theme={theme} title="Модерация" />
      <View style={styles.optionRow}>
        {(['auto', 'low'] as const).map((mod) => {
          const isSelected = mod === imageModeration;
          return (
            <Pressable
              key={mod}
              disabled={!modeAvailable}
              onPress={() => onImageModerationChange(mod)}
              style={[styles.option, { backgroundColor: isSelected ? theme.secondaryForeground : theme.card, borderColor: isSelected ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
            >
              <Text style={[styles.optionText, { color: isSelected ? theme.primaryForeground : theme.mutedForeground }]}>{mod === 'auto' ? 'Авто' : 'Низкая'}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function CreatorVideoSettings({
  theme,
  videoModels,
  selectedVideoModelId,
  videoDuration,
  videoResolution,
  videoFrames,
  videoReferences,
  modeAvailable,
  onModelChange,
  onDurationChange,
  onResolutionChange,
  onPickVideoAsset,
  onRemoveFrame,
  onRemoveReference,
  sourceReference,
  onRemoveSourceReference,
}: {
  theme: Theme;
  videoModels: VideoModel[];
  selectedVideoModelId: string;
  videoDuration: number;
  videoResolution: '480p' | '720p';
  videoFrames: AppReferenceAsset[];
  videoReferences: AppReferenceAsset[];
  modeAvailable: boolean;
  onModelChange: (id: string) => void;
  onDurationChange: (d: number) => void;
  onResolutionChange: (r: '480p' | '720p') => void;
  onPickVideoAsset: (t: 'frame' | 'reference') => void;
  onRemoveFrame: (idx: number) => void;
  onRemoveReference: (idx: number) => void;
  sourceReference: SourceReference | null;
  onRemoveSourceReference: () => void;
}) {
  const selectedModel = videoModels.find(m => m.id === selectedVideoModelId);
  const creditOption = selectedModel?.creditOptions.find(o => o.durationSeconds === videoDuration && o.resolution === videoResolution);
  const exactCost = creditOption ? creditOption.credits : 3;

  const validDurations = selectedModel ? Array.from({length: selectedModel.durationMax - selectedModel.durationMin + 1}, (_, i) => selectedModel.durationMin + i) : [4,5,6,7,8,9,10];
  const validResolutions = selectedModel ? selectedModel.resolutions : ['480p', '720p'];
  const maxReferences = selectedModel
    ? selectedModel.maxReferenceImages + selectedModel.maxReferenceVideos + selectedModel.maxReferenceAudios
    : 0;

  return (
    <View style={styles.videoSettings}>
      <SectionTitle theme={theme} title="Модель" caption={selectedModel?.available === false ? 'Временно недоступна' : undefined} />
      <View style={styles.modelList}>
        {videoModels.map((model) => {
          const selected = model.id === selectedVideoModelId;
          return (
            <Pressable
              key={model.id}
              disabled={!modeAvailable || !model.available}
              onPress={() => onModelChange(model.id)}
              style={[styles.modelCard, { backgroundColor: theme.card, borderColor: selected ? theme.secondaryForeground : theme.border, opacity: (modeAvailable && model.available) ? 1 : 0.55 }]}
            >
              <View style={styles.modelHeader}>
                <Text style={[styles.modelName, { color: theme.foreground }]}>{model.name}</Text>
                {selected ? <Feather name="check-circle" size={14} color={theme.secondaryForeground} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle theme={theme} title="Разрешение" />
      <View style={styles.optionRow}>
        {validResolutions.map((res) => (
          <Pressable
            key={res}
            disabled={!modeAvailable}
            onPress={() => onResolutionChange(res as '480p' | '720p')}
            style={[styles.option, { backgroundColor: res === videoResolution ? theme.secondaryForeground : theme.card, borderColor: res === videoResolution ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
          >
            <Text style={[styles.optionText, { color: res === videoResolution ? theme.primaryForeground : theme.mutedForeground }]}>{res}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle theme={theme} title="Длительность (сек)" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.durationScroll}>
        {validDurations.map((dur) => (
          <Pressable
            key={dur}
            disabled={!modeAvailable}
            onPress={() => onDurationChange(dur)}
            style={[styles.durationChip, { backgroundColor: dur === videoDuration ? theme.secondaryForeground : theme.card, borderColor: dur === videoDuration ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
          >
            <Text style={[styles.optionText, { color: dur === videoDuration ? theme.primaryForeground : theme.mutedForeground }]}>{dur}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle theme={theme} title="Исходники" caption="Начальный кадр или референсы движения" />
      <View style={[styles.referenceContainer, { borderColor: theme.border }]}>
        {sourceReference ? (
          <View style={[styles.advancedReference, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {sourceReference.asset.contentType.startsWith('image/') ? (
              <Image source={{ uri: sourceReference.previewUri }} style={styles.advancedReferenceImage} resizeMode="cover" />
            ) : sourceReference.asset.contentType.startsWith('video/') ? (
              <Feather name="video" size={24} color={theme.mutedForeground} style={{ margin: 12 }} />
            ) : (
              <Feather name="music" size={24} color={theme.mutedForeground} style={{ margin: 12 }} />
            )}
            <Pressable onPress={onRemoveSourceReference} style={[styles.removeRefButton, { backgroundColor: theme.background }]}><Feather name="x" size={12} color={theme.foreground} /></Pressable>
            <Text style={[styles.refLabel, { color: theme.foreground }]}>Из чата</Text>
          </View>
        ) : null}

        {videoFrames.map((f, i) => (
          <View key={f.asset.id} style={[styles.advancedReference, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Image source={{ uri: f.previewUri }} style={styles.advancedReferenceImage} resizeMode="cover" />
            <Pressable onPress={() => onRemoveFrame(i)} style={[styles.removeRefButton, { backgroundColor: theme.background }]}><Feather name="x" size={12} color={theme.foreground} /></Pressable>
            <Text style={[styles.refLabel, { color: theme.foreground }]}>Кадр</Text>
          </View>
        ))}
        {videoReferences.map((r, i) => (
          <View key={r.asset.id} style={[styles.advancedReference, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {r.type === 'image' ? <Image source={{ uri: r.previewUri }} style={styles.advancedReferenceImage} resizeMode="cover" /> :
             r.type === 'video' ? <Feather name="video" size={24} color={theme.mutedForeground} style={{ margin: 12 }} /> :
             <Feather name="music" size={24} color={theme.mutedForeground} style={{ margin: 12 }} />}
            <Pressable onPress={() => onRemoveReference(i)} style={[styles.removeRefButton, { backgroundColor: theme.background }]}><Feather name="x" size={12} color={theme.foreground} /></Pressable>
            <Text style={[styles.refLabel, { color: theme.foreground }]}>{r.type === 'image' ? 'Фото' : r.type === 'video' ? 'Видео' : 'Звук'}</Text>
          </View>
        ))}

        {!sourceReference && videoReferences.length === 0 && selectedModel && selectedModel.available && videoFrames.length < selectedModel.maxFrameImages ? (
          <Pressable disabled={!modeAvailable} onPress={() => onPickVideoAsset('frame')} style={[styles.addRefCard, { borderColor: theme.border, backgroundColor: theme.card, opacity: modeAvailable ? 1 : 0.55 }]}>
            <Feather name="image" size={16} color={theme.mutedForeground} />
            <Text style={[styles.addRefText, { color: theme.mutedForeground }]}>Добавить кадр</Text>
          </Pressable>
        ) : null}

        {!sourceReference && videoFrames.length === 0 && selectedModel && selectedModel.available && maxReferences > 0 && videoReferences.length < maxReferences ? (
          <Pressable disabled={!modeAvailable} onPress={() => onPickVideoAsset('reference')} style={[styles.addRefCard, { borderColor: theme.border, backgroundColor: theme.card, opacity: modeAvailable ? 1 : 0.55 }]}>
            <Feather name="paperclip" size={16} color={theme.mutedForeground} />
            <Text style={[styles.addRefText, { color: theme.mutedForeground }]}>Референс</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.costBox, { backgroundColor: theme.card }]}>
        <Feather name="zap" size={14} color={theme.tint} />
        <Text style={[styles.costText, { color: theme.foreground }]}>Стоимость: {exactCost} кредитов</Text>
      </View>
    </View>
  );
}

export default function MeduhaApp() {
  return <AuthenticatedMeduhaApp />;
}

function AuthenticatedMeduhaApp() {
  const insets = useSafeAreaInsets();
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { user: clerkUser } = useUser();
  const queryClient = useQueryClient();
  const accountActive = isSignedIn === true;
  const accountId = clerkUser?.id;
  const currentUserQuery = useGetCurrentUser({ query: { queryKey: [...getGetCurrentUserQueryKey(), accountId], enabled: accountActive && !!accountId, refetchOnMount: 'always' } });
  const projectsQuery = useListProjects({ query: { queryKey: getListProjectsQueryKey(), enabled: accountActive } });
  const generationsQuery = useListGenerations({ query: { queryKey: getListGenerationsQueryKey(), enabled: accountActive, refetchInterval: 10_000 } });
  const feedQuery = useGetPersonalFeed({ query: { queryKey: getGetPersonalFeedQueryKey(), enabled: accountActive, refetchInterval: 10_000 } });
  const assetsQuery = useListAssets({ query: { queryKey: getListAssetsQueryKey(), enabled: accountActive, refetchInterval: 10_000 } });
  const creditLedgerQuery = useGetCreditLedger({ query: { queryKey: [...getGetCreditLedgerQueryKey(), accountId], enabled: accountActive && !!accountId, refetchInterval: 10_000, refetchOnMount: 'always' } });
  const imageModelsQuery = useListImageModels({
    query: {
      queryKey: getListImageModelsQueryKey(),
      enabled: accountActive,
      staleTime: 5 * 60_000,
    },
  });
  const videoModelsQuery = useListVideoModels({
    query: {
      queryKey: getListVideoModelsQueryKey(),
      enabled: accountActive,
      staleTime: 5 * 60_000,
    },
  });
  const videoTemplatesQuery = useListVideoTemplates({
    query: {
      queryKey: getListVideoTemplatesQueryKey(),
      enabled: accountActive,
      staleTime: 60_000,
    },
  });
  const videoModels = videoModelsQuery.data?.data ?? [];

  const [screen, setScreen] = useState<AppScreen>('studio');
  const [isDark, setIsDark] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<CreationMode>('Фото');
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(0);
  const [musicInstrumental, setMusicInstrumental] = useState(true);
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [selectedVideoTemplate, setSelectedVideoTemplate] = useState<VideoTemplate | null>(null);
  const [prompt, setPrompt] = useState('Белые кроссовки на мокром сланце, утренний свет, тихое движение');
  const [projectTitle, setProjectTitle] = useState('Новая работа');
  const [notice, setNotice] = useState('');
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [authIntent, setAuthIntent] = useState<CreationIntent | null>(null);
  const [assetPendingDeletion, setAssetPendingDeletion] = useState<Asset | null>(null);
  const [cutoutPreview, setCutoutPreview] = useState<{ original: string; result: string; name: string } | null>(null);
  const [cutoutPendingId, setCutoutPendingId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'Все' | 'Проекты' | 'Генерации'>('Все');
  const [sourceReference, setSourceReference] = useState<SourceReference | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatMode, setChatMode] = useState<CreationMode | null>(null);
  const [chatStatus, setChatStatus] = useState<'idle' | 'provider-unavailable' | 'error'>('idle');
  const [referenceUploading, setReferenceUploading] = useState(false);
  const [chatLaunchPendingId, setChatLaunchPendingId] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [selectedImageModelId, setSelectedImageModelId] = useState('nano-banana-2');
  const [imageSize, setImageSize] = useState('1024x1024');
  const [imageBackground, setImageBackground] = useState<'auto' | 'opaque' | 'transparent'>('auto');
  const [imageOutputFormat, setImageOutputFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [imageOutputCompression, setImageOutputCompression] = useState(100);
  const [imageModeration, setImageModeration] = useState<'auto' | 'low'>('auto');
  const [selectedVideoModelId, setSelectedVideoModelId] = useState('');
  const [videoDuration, setVideoDuration] = useState(5);
  const [videoResolution, setVideoResolution] = useState<'480p' | '720p'>('720p');
  const [videoFrames, setVideoFrames] = useState<AppReferenceAsset[]>([]);
  const [videoReferences, setVideoReferences] = useState<AppReferenceAsset[]>([]);
  const [videoReferenceType, setVideoReferenceType] = useState<'frame' | 'reference'>('frame');
  const createGenerationMutation = useCreateGeneration({
    request: { headers: { 'Idempotency-Key': idempotencyKey } },
  });
  const deleteAssetMutation = useDeleteAsset();
  const removeBackgroundMutation = useRemoveAssetBackground();
  const createAssetUploadMutation = useCreateAssetUpload();
  const confirmAssetUploadMutation = useConfirmAssetUpload();
  const sendAiChatMutation = useSendAiChat();
  const capabilitiesQuery = useQuery({
    queryKey: ['meduha-capabilities'],
    queryFn: getCapabilities,
    staleTime: 60_000,
    retry: 1,
  });
  const imageAvailable = capabilitiesQuery.data?.imageAvailable === true;
  const videoAvailable = capabilitiesQuery.data?.videoAvailable === true;
  const musicAvailable = capabilitiesQuery.data?.musicAvailable === true;
  const chatAvailable = capabilitiesQuery.data?.chatAvailable !== false;
  const generationMessage = capabilitiesQuery.data?.generationMessage
    ?? 'Генерации фото и видео пока недоступны.';
  const capabilityForMode = (mediaMode: CreationMode) => (
    mediaMode === 'Фото' ? imageAvailable : mediaMode === 'Видео' ? videoAvailable : musicAvailable
  );
  const unavailableMessageForMode = (mediaMode: CreationMode) => (
    !capabilitiesQuery.data
      ? capabilitiesQuery.isError
        ? 'Не удалось проверить доступность генерации. Повторите попытку.'
        : 'Проверяем доступность генерации. Повторите попытку через несколько секунд.'
      : mediaMode === 'Музыка'
      ? MUSIC_UNAVAILABLE_MESSAGE
      : generationMessage
  );
  const accountDataError = accountActive && (currentUserQuery.isError || assetsQuery.isError);
  const serviceUnavailable = capabilitiesQuery.isError || accountDataError;
  const accountAuthError = [currentUserQuery.error, assetsQuery.error].some(
    (error) => error && typeof error === 'object' && 'status' in error && error.status === 401,
  );
  const serviceErrorMessage = capabilitiesQuery.isError
    ? 'Не удалось проверить доступность Meduha. Повторите запрос.'
    : accountAuthError
      ? 'Сеанс входа истёк. Войдите заново.'
      : 'Не удалось загрузить данные аккаунта. Повторите запрос.';
  const retryService = () => {
    void capabilitiesQuery.refetch();
    if (accountActive) {
      void currentUserQuery.refetch();
      void assetsQuery.refetch();
    }
  };
  const balanceState = creditState(accountActive ? accountId : undefined, creditLedgerQuery.data?.balance, currentUserQuery.data?.creditsBalance, creditLedgerQuery.isError && currentUserQuery.isError);
  const credits = balanceState.status === 'ready' ? balanceState.balance : null;
  const creditError = balanceState.status === 'error';
  const retryCredits = () => {
    void currentUserQuery.refetch();
    void creditLedgerQuery.refetch();
  };
  const theme = isDark ? colors.dark : colors.light;
  const webTopInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const webBottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const selected = presets[selectedPreset];
  const selectedCreatorOption = creatorOptionsByMode[mode][selectedOptionIndex] ?? creatorOptionsByMode[mode][0];
  const imageModels = imageModelsQuery.data?.data ?? [];
  const resumeParams = useLocalSearchParams<{
    resume?: string;
    mode?: string;
    prompt?: string;
  }>();
  const handledResume = useRef<string | null>(null);

  const toast = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 1800);
  };

  useEffect(() => {
    const defaultModelId = imageModelsQuery.data?.defaultModelId;
    if (!defaultModelId) return;
    if (!imageModels.some((model) => model.id === selectedImageModelId)) {
      setSelectedImageModelId(defaultModelId);
    }
  }, [imageModels, imageModelsQuery.data?.defaultModelId, selectedImageModelId]);

  useEffect(() => {
    const defaultModelId = videoModelsQuery.data?.defaultModelId;
    if (!defaultModelId) return;
    if (!videoModels.some((model) => model.id === selectedVideoModelId)) {
      setSelectedVideoModelId(defaultModelId);
    }
    const model = videoModels.find((m) => m.id === selectedVideoModelId)
      ?? videoModels.find((m) => m.id === defaultModelId);
    if (model) {
      if (videoDuration < model.durationMin || videoDuration > model.durationMax) {
        setVideoDuration(model.durationMin);
      }
      if (!model.resolutions.includes(videoResolution)) {
        setVideoResolution(model.resolutions[0] ?? '720p');
      }
    }
  }, [videoModels, videoModelsQuery.data?.defaultModelId, selectedVideoModelId, videoDuration, videoResolution]);

  const selectCreationMode = (nextMode: CreationMode) => {
    setMode(nextMode);
    setSelectedOptionIndex(0);
  };

  const openCreator = (nextMode: CreationMode, nextPrompt?: string, nextReference?: SourceReference | null) => {
    if (!capabilityForMode(nextMode)) {
      toast(unavailableMessageForMode(nextMode));
      return;
    }
    selectCreationMode(nextMode);
    if (nextPrompt) setPrompt(nextPrompt);
    setSourceReference(nextReference ?? null);
    if (!accountActive) {
      setAuthIntent({ target: 'creator', mode: nextMode, prompt: nextPrompt });
      setAuthGateOpen(true);
      return;
    }
    setSheetOpen(false);
    setScreen('creator');
  };

  const recreateVideoTemplate = async (template: VideoTemplate) => {
    if (template.sourceImages.length > 0) {
      toast('APINet игнорирует исходные изображения; воссоздание такого шаблона отключено');
      return;
    }
    setVideoFrames([]);
    setVideoReferences([]);
    setProjectTitle(template.title);
    openCreator('Видео', template.prompt);
  };

  const toggleTheme = () => {
    setIsDark((value) => !value);
  };

  const openQuickCreate = () => {
    if (!accountActive) {
      setAuthIntent({ target: 'quick' });
      setAuthGateOpen(true);
      return;
    }
    setSheetOpen(true);
  };

  useEffect(() => {
    if (screen === 'profile') {
      void assetsQuery.refetch();
    }
  }, [assetsQuery.refetch, screen]);

  useEffect(() => {
    if (!resumeParams.resume) {
      handledResume.current = null;
      return;
    }
    if (!accountActive) return;
    const resumeKey = `${resumeParams.resume}:${resumeParams.mode ?? ''}:${resumeParams.prompt ?? ''}`;
    if (handledResume.current === resumeKey) return;
    handledResume.current = resumeKey;
    setAuthGateOpen(false);
    setAuthIntent(null);
    if (resumeParams.resume === 'quick') {
      setSheetOpen(true);
    } else if (resumeParams.resume === 'chat') {
      setScreen('chat');
    } else {
      const nextMode = resumeParams.mode;
      if (nextMode === 'Фото' || nextMode === 'Видео' || nextMode === 'Музыка') {
        if (!capabilityForMode(nextMode)) {
          toast(unavailableMessageForMode(nextMode));
          setScreen('studio');
          router.setParams({ resume: undefined, mode: undefined, prompt: undefined });
          return;
        }
        selectCreationMode(nextMode);
      }
      if (typeof resumeParams.prompt === 'string' && resumeParams.prompt) {
        setPrompt(resumeParams.prompt);
      }
      setSheetOpen(false);
      setScreen('creator');
    }
    router.setParams({ resume: undefined, mode: undefined, prompt: undefined });
  }, [accountActive, resumeParams.mode, resumeParams.prompt, resumeParams.resume]);

  const continueWithAuth = (path: '/(auth)/sign-in' | '/(auth)/sign-up') => {
    const params = authIntent?.target === 'creator'
      ? { returnTo: 'creator', mode: authIntent.mode, prompt: authIntent.prompt }
      : authIntent?.target === 'chat'
        ? { returnTo: 'chat' }
        : { returnTo: 'quick' };
    setAuthGateOpen(false);
    router.push({ pathname: path, params });
  };

  const generate = async () => {
    if (!capabilityForMode(mode)) {
      toast(unavailableMessageForMode(mode));
      return;
    }
    if (mode === 'Музыка' && sourceReference) {
      toast('Suno пока не поддерживает референсы. Удалите файл перед запуском.');
      return;
    }
    if (!accountActive) {
      setAuthIntent({ target: 'creator', mode, prompt });
      setAuthGateOpen(true);
      return;
    }
    const activeImageModel = imageModels.find((model) => model.id === selectedImageModelId);
    let cost = mode === 'Фото'
      ? activeImageModel?.qualityOptions?.[selectedOptionIndex]?.credits ?? activeImageModel?.credits ?? 2
      : 3;
    if (mode === 'Видео') {
      const model = videoModels.find(m => m.id === selectedVideoModelId);
      const option = model?.creditOptions.find(o => o.durationSeconds === videoDuration && o.resolution === videoResolution);
      cost = option ? option.credits : 3;
    }
    if (credits === null) {
      toast('Баланс пока недоступен. Повторите запрос.');
      return;
    }
    if (credits < cost) {
      toast('Недостаточно кредитов для этого запуска');
      return;
    }
    const selectedImageModel = imageModels.find((model) => model.id === selectedImageModelId);
    if (mode === 'Фото' && !selectedImageModel) {
      toast(imageModelsQuery.isError ? 'Не удалось загрузить каталог моделей' : 'Загружаем каталог моделей');
      return;
    }
    if (mode === 'Фото' && selectedImageModel?.verificationStatus !== 'tested') {
      toast('Выбранная модель пока недоступна для запуска');
      return;
    }
    if (mode === 'Фото' && sourceReference && (
      !selectedImageModel?.supportsSourceImage
      || !['image/png', 'image/jpeg', 'image/webp'].includes(sourceReference.asset.contentType)
      || Number(sourceReference.asset.sizeBytes) > 20 * 1024 * 1024
    )) {
      toast('Для правки нужна модель с поддержкой референсов и файл JPG, PNG или WebP не больше 20 МБ');
      return;
    }
    if (mode === 'Видео') {
      const selectedVideoModel = videoModels.find(m => m.id === selectedVideoModelId);
      if (!selectedVideoModel || !selectedVideoModel.available) {
        toast('Выбранная модель пока недоступна для запуска');
        return;
      }
      const maxReferences = selectedVideoModel.maxReferenceImages
        + selectedVideoModel.maxReferenceVideos
        + selectedVideoModel.maxReferenceAudios;
      const hasSourceFrame = sourceReference?.asset.contentType.startsWith('image/') ?? false;
      const hasSourceReference = Boolean(sourceReference && !hasSourceFrame);
      if (
        (selectedVideoModel.maxFrameImages === 0 && (videoFrames.length > 0 || hasSourceFrame))
        || (maxReferences === 0 && (videoReferences.length > 0 || hasSourceReference))
      ) {
        toast('Выбранная модель не поддерживает референсы');
        return;
      }
    }
    if (referenceUploading) {
      toast('Загрузка файлов еще не завершена');
      return;
    }
    if (!prompt.trim() || createGenerationMutation.isPending) return;
    try {
      const title = projectTitle.trim() || `Новая ${mode.toLowerCase()}`;
      const sharedRequest = {
        project: { title, description: prompt.trim().slice(0, 1000) },
        prompt: prompt.trim(),
        ...(sourceReference ? { sourceAssetId: sourceReference.asset.id } : {}),
      };
      const generationRequest = mode === 'Фото'
        ? {
          ...sharedRequest,
          kind: 'image' as const,
          settings: {
              quality: selectedImageModelId === 'nano-banana-pro-4k'
                ? 'standard' as const
                : selectedImageModelId === 'nano-banana-2'
                  ? activeImageModel?.qualityOptions?.[selectedOptionIndex]?.quality ?? 'standard' as const
                : selectedCreatorOption.settings.quality ?? 'auto' as const,
            modelId: selectedImageModelId,
             ...(selectedImageModelId === 'gpt-image-2' ? {
               size: imageSize,
               background: imageBackground,
               outputFormat: imageOutputFormat,
               outputCompression: imageOutputFormat === 'png' ? undefined : imageOutputCompression,
               moderation: imageModeration,
             } : {}),
          },
        }
        : mode === 'Видео'
          ? {
              project: sharedRequest.project, // skip sourceAssetId for video in favor of exact fields
              prompt: sharedRequest.prompt,
              kind: 'video' as const,
              settings: {
                modelId: selectedVideoModelId || undefined,
                durationSeconds: videoDuration,
                resolution: videoResolution,
                 frameImageAssetIds: sourceReference?.asset.contentType.startsWith('image/')
                   ? [sourceReference.asset.id]
                   : videoFrames.length > 0 ? videoFrames.map(f => f.asset.id) : undefined,
                 referenceImageAssetIds: videoReferences.filter(r => r.asset.contentType.startsWith('image/')).map(r => r.asset.id),
                 referenceVideoAssetIds: [
                   ...(sourceReference?.asset.contentType.startsWith('video/') ? [sourceReference.asset.id] : []),
                   ...videoReferences.filter(r => r.asset.contentType.startsWith('video/')).map(r => r.asset.id),
                 ],
                 referenceAudioAssetIds: [
                   ...(sourceReference?.asset.contentType.startsWith('audio/') ? [sourceReference.asset.id] : []),
                   ...videoReferences.filter(r => r.asset.contentType.startsWith('audio/')).map(r => r.asset.id),
                 ],
              }
            }
           : {
               project: sharedRequest.project,
               prompt: sharedRequest.prompt,
               kind: 'music' as const,
               settings: {
                 genre: selectedCreatorOption.settings.genre ?? 'cinematic-pop' as const,
                 instrumental: musicInstrumental,
               },
             };
      await createGenerationMutation.mutateAsync({
        data: generationRequest,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetCreditLedgerQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetPersonalFeedQueryKey() }),
      ]);
      setIdempotencyKey(createIdempotencyKey());
      setProjectTitle('Новая работа');
      setSourceReference(null);
      setScreen('history');
      toast(`${mode} добавлено в историю`);
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: number }).status
        : undefined;
      if (status === 402) toast('Недостаточно кредитов для этого запуска');
      else toast('Не удалось запустить генерацию');
    }
  };

  const clearReference = () => {
    setSourceReference(null);
  };

  const pickReference = async () => {
    if (!accountActive) {
      setAuthIntent(screen === 'creator'
        ? { target: 'creator', mode, prompt: prompt || undefined }
        : { target: 'chat' });
      setAuthGateOpen(true);
      return;
    }
    if (referenceUploading) return;
    const photoOnly = screen === 'creator' && mode === 'Фото';
    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: photoOnly ? ['images'] : ['images', 'videos'],
      allowsMultipleSelection: false,
      quality: 0.9,
    });
    if (pickerResult.canceled) return;
    const selectedAsset = pickerResult.assets[0];
    const contentType = selectedAsset.mimeType ?? inferReferenceContentType(selectedAsset.uri);
    if (!contentType || !['image/jpeg', 'image/png', 'image/webp', 'video/mp4'].includes(contentType)) {
      toast('Поддерживаются JPG, PNG, WebP и MP4');
      return;
    }
    setReferenceUploading(true);
    try {
      const fileResponse = await fetch(selectedAsset.uri);
      const fileBody = await fileResponse.blob();
      const size = selectedAsset.fileSize ?? fileBody.size;
      if (photoOnly && size > 20 * 1024 * 1024) {
        toast('Фото должно быть не больше 20 МБ');
        return;
      }
      if (!size || size > 500 * 1024 * 1024) {
        toast('Файл должен быть не больше 500 МБ');
        return;
      }
      const upload = await createAssetUploadMutation.mutateAsync({
        data: {
          name: selectedAsset.fileName ?? `reference-${Date.now()}.${contentType === 'video/mp4' ? 'mp4' : contentType.split('/')[1]}`,
          size,
          contentType,
        },
      });
      const uploadResponse = await fetch(upload.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: fileBody,
      });
      if (!uploadResponse.ok) throw new Error('Reference upload failed');
      const readyAsset = await confirmAssetUploadMutation.mutateAsync({ assetId: upload.asset.id });
      setSourceReference({ asset: readyAsset, previewUri: selectedAsset.uri });
      await queryClient.invalidateQueries({ queryKey: getListAssetsQueryKey() });
    } catch {
      toast('Не удалось загрузить референс');
    } finally {
      setReferenceUploading(false);
    }
  };

  const pickVideoAdvancedAsset = async (assetType: 'frame' | 'reference') => {
    const selectedModel = videoModels.find((model) => model.id === selectedVideoModelId);
    if (!selectedModel || !selectedModel.available) {
      toast('Выбранная модель пока недоступна для запуска');
      return;
    }
    const maxReferences = selectedModel.maxReferenceImages
      + selectedModel.maxReferenceVideos
      + selectedModel.maxReferenceAudios;
    const remainingAssets = assetType === 'frame'
      ? selectedModel.maxFrameImages - videoFrames.length
      : maxReferences - videoReferences.length - (sourceReference ? 1 : 0);
    if (remainingAssets <= 0) {
      toast(assetType === 'frame' ? 'Модель не поддерживает дополнительные кадры' : 'Модель не поддерживает референсы');
      return;
    }
    if (!accountActive) {
      setAuthIntent({ target: 'creator', mode: 'Видео', prompt });
      setAuthGateOpen(true);
      return;
    }
    if (referenceUploading) return;

    let mimeTypes = ['image/*', 'video/*', 'audio/*'];
    if (assetType === 'frame') mimeTypes = ['image/*'];

    try {
      const pickerResult = await DocumentPicker.getDocumentAsync({
        type: mimeTypes,
        multiple: true,
        copyToCacheDirectory: true,
      });

      if (pickerResult.canceled) return;

      setReferenceUploading(true);
      const newAssets: AppReferenceAsset[] = [];

      for (const selectedAsset of pickerResult.assets.slice(0, remainingAssets)) {
        const inferredContentType = selectedAsset.mimeType ?? inferReferenceContentType(selectedAsset.name);
        const contentType = inferredContentType === 'audio/mp3' ? 'audio/mpeg' : inferredContentType;
        if (!contentType || !['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/mpeg'].includes(contentType)) {
          toast('Формат не поддерживается');
          continue;
        }

        const size = selectedAsset.size;
        if (!size || size > 500 * 1024 * 1024) {
          toast('Файл слишком большой');
          continue;
        }

        const upload = await createAssetUploadMutation.mutateAsync({
          data: {
            name: selectedAsset.name,
            size,
            contentType,
          },
        });

        const fileResponse = await fetch(selectedAsset.uri);
        const fileBody = await fileResponse.blob();

        const uploadResponse = await fetch(upload.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: fileBody,
        });

        if (!uploadResponse.ok) throw new Error('Upload failed');

        const readyAsset = await confirmAssetUploadMutation.mutateAsync({ assetId: upload.asset.id });
        const typePrefix = contentType.split('/')[0];
        newAssets.push({ asset: readyAsset, previewUri: selectedAsset.uri, type: typePrefix as 'image' | 'video' | 'audio' });
      }

      if (assetType === 'frame') {
        if (videoReferences.length > 0) setVideoReferences([]);
        setVideoFrames(prev => [...prev, ...newAssets].slice(0, selectedModel.maxFrameImages));
      } else {
        if (videoFrames.length > 0) setVideoFrames([]);
        setVideoReferences(prev => [...prev, ...newAssets].slice(0, Math.max(0, maxReferences - (sourceReference ? 1 : 0))));
      }

      await queryClient.invalidateQueries({ queryKey: getListAssetsQueryKey() });
    } catch {
       toast('Ошибка при загрузке');
    } finally {
      setReferenceUploading(false);
    }
  };

  const sendChatMessage = async (message = chatInput, nextMode?: CreationMode) => {
    const normalizedMessage = message.trim();
    const effectiveMode = nextMode ?? chatMode;
    const referenceForReply = sourceReference;
    if (!normalizedMessage || sendAiChatMutation.isPending) return;
    if (!accountActive) {
      setAuthIntent({ target: 'chat' });
      setAuthGateOpen(true);
      return;
    }
    const userMessage: ChatMessage = {
      id: createIdempotencyKey(),
      role: 'user',
      text: normalizedMessage,
    };
    setChatMessages((messages) => [...messages, userMessage]);
    setChatInput('');
    setChatStatus('idle');
    try {
      const response = await sendAiChatMutation.mutateAsync({
        data: {
          message: normalizedMessage,
          ...(effectiveMode ? { mode: effectiveMode } : {}),
          hasReference: Boolean(referenceForReply),
          ...(chatMessages.length ? {
            history: chatMessages.slice(-12).map((chatMessage) => ({
              role: chatMessage.role,
              message: chatMessage.text.slice(0, 1_200),
            })),
          } : {}),
        },
      });
      setChatMode(response.mode);
      setChatMessages((messages) => [...messages, {
        id: createIdempotencyKey(),
        role: 'assistant',
        text: response.reply,
        mode: response.mode,
        nextAction: response.nextAction,
        generation: response.generation,
        sourceAssetId: referenceForReply?.asset.id,
      }]);
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: number }).status
        : undefined;
      setChatStatus(status === 503 ? 'provider-unavailable' : 'error');
    }
  };

  const startChatGeneration = async (messageId: string) => {
    const message = chatMessages.find((item) => item.id === messageId);
    const proposal = message?.generation;
    if (!message || !proposal || message.generationJobId || chatLaunchPendingId) return;
    const proposalMode: CreationMode = proposal.kind === 'image' ? 'Фото' : proposal.kind === 'video' ? 'Видео' : 'Музыка';
    if (!capabilityForMode(proposalMode)) {
      toast(unavailableMessageForMode(proposalMode));
      return;
    }
    if (!accountActive) {
      setAuthIntent({ target: 'chat' });
      setAuthGateOpen(true);
      return;
    }
    const selectedImageModel = imageModels.find((model) => (
      model.id === selectedImageModelId && model.verificationStatus === 'tested'
    )) ?? imageModels.find((model) => (
      model.id === imageModelsQuery.data?.defaultModelId && model.verificationStatus === 'tested'
    ));
    if (proposal.kind === 'image' && !selectedImageModel) {
      toast(imageModelsQuery.isError ? 'Не удалось загрузить каталог моделей' : 'Загружаем проверенную модель');
      return;
    }
    if (proposal.kind === 'music' && message.sourceAssetId) {
      toast('Suno пока не поддерживает референсы. Создайте трек без прикреплённого файла.');
      return;
    }
    if (proposal.kind === 'image' && message.sourceAssetId) {
      const source = assetsQuery.data?.data.find((asset) => asset.id === message.sourceAssetId);
      if (!selectedImageModel?.supportsSourceImage || !source
        || !['image/png', 'image/jpeg', 'image/webp'].includes(source.contentType)
        || Number(source.sizeBytes) > 20 * 1024 * 1024) {
        toast('Для правки нужна модель с поддержкой референсов и файл JPG, PNG или WebP не больше 20 МБ');
        return;
      }
    }
    const cost = proposal.kind === 'image'
      ? selectedImageModel?.qualityOptions?.[selectedOptionIndex]?.credits ?? selectedImageModel?.credits ?? 2
      : 3;
    if (credits === null) {
      toast('Баланс пока недоступен. Повторите запрос.');
      return;
    }
    if (credits < cost) {
      toast('Недостаточно кредитов для этого запуска');
      return;
    }
    if (proposal.kind === 'video') {
      const selectedVideoModel = videoModels.find((model) => model.id === selectedVideoModelId);
      if (!selectedVideoModel || !selectedVideoModel.available) {
        toast('Выбранная модель пока недоступна для запуска');
        return;
      }
      if (
        (
          selectedVideoModel.maxReferenceImages
          + selectedVideoModel.maxReferenceVideos
          + selectedVideoModel.maxReferenceAudios === 0
        )
        && message.sourceAssetId
      ) {
        toast('Выбранная модель не поддерживает референсы');
        return;
      }
    }

    const baseRequest = {
      project: {
        title: `AI · ${generationKindLabel(proposal.kind)}`,
        description: proposal.prompt.slice(0, 1_000),
      },
      prompt: proposal.prompt,
      ...(message.sourceAssetId ? { sourceAssetId: message.sourceAssetId } : {}),
    };
    const request = proposal.kind === 'image'
      ? {
        ...baseRequest,
        kind: 'image' as const,
        settings: {
          quality: selectedImageModel!.id === 'nano-banana-pro-4k'
            ? 'standard' as const
            : selectedImageModel!.id === 'nano-banana-2'
              ? selectedImageModel!.qualityOptions?.[selectedOptionIndex]?.quality ?? 'standard' as const
            : proposal.settings.quality,
          modelId: selectedImageModel!.id,
        },
      }
      : proposal.kind === 'video'
        ? {
          ...baseRequest,
          kind: 'video' as const,
          settings: { durationSeconds: proposal.settings.durationSeconds },
        }
       : {
           project: baseRequest.project,
           prompt: baseRequest.prompt,
          kind: 'music' as const,
           settings: { genre: proposal.settings.genre, instrumental: true },
        };

    const generationIdempotencyKey = message.generationIdempotencyKey ?? createIdempotencyKey();
    setChatLaunchPendingId(messageId);
    setChatMessages((messages) => messages.map((item) => (
      item.id === messageId
        ? { ...item, generationIdempotencyKey, generationStartError: undefined }
        : item
    )));
    try {
      const job = await createGeneration(request, {
        headers: { 'Idempotency-Key': generationIdempotencyKey },
      });
      setChatMessages((messages) => messages.map((item) => (
        item.id === messageId
          ? { ...item, generationJobId: job.id, generationJob: job, generationStartError: undefined }
          : item
      )));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetCreditLedgerQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetPersonalFeedQueryKey() }),
      ]);
      setSourceReference(null);
      toast(`${generationKindLabel(proposal.kind)} добавлено в историю`);
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: number }).status
        : undefined;
      const generationStartError = status === 402
        ? 'Недостаточно кредитов для этого запуска.'
        : 'Не удалось запустить генерацию. Попробуйте ещё раз.';
      setChatMessages((messages) => messages.map((item) => (
        item.id === messageId ? { ...item, generationStartError } : item
      )));
      toast(status === 402 ? 'Недостаточно кредитов для этого запуска' : 'Не удалось запустить генерацию');
    } finally {
      setChatLaunchPendingId(null);
    }
  };

  const openSignedMedia = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      toast('Не удалось открыть результат');
    }
  };

  const confirmDeleteSourceAsset = async () => {
    if (!assetPendingDeletion || deleteAssetMutation.isPending) return;
    try {
      await deleteAssetMutation.mutateAsync({ assetId: assetPendingDeletion.id });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListAssetsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() }),
      ]);
      setAssetPendingDeletion(null);
      toast('Исходник удалён');
    } catch {
      toast('Не удалось удалить исходник');
    }
  };

  const removePhotoBackground = async (asset: Asset) => {
    if (cutoutPendingId || asset.status !== 'ready') return;
    setCutoutPendingId(asset.id);
    try {
      const original = await getAssetPlaybackUrl(asset.id);
      const result = await removeBackgroundMutation.mutateAsync({ assetId: asset.id });
      const cutout = await getAssetPlaybackUrl(result.id);
      await queryClient.invalidateQueries({ queryKey: getListAssetsQueryKey() });
      setCutoutPreview({ original: original.url, result: cutout.url, name: result.originalName });
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: number }).status : undefined;
      toast(status === 503 ? 'Сервис удаления фона не подключён' : status === 429
        ? 'Лимит обработок за час исчерпан' : 'Не удалось удалить фон. Исходное фото сохранено.');
    } finally {
      setCutoutPendingId(null);
    }
  };

  const viewCutout = async (asset: Asset) => {
    try {
      const result = await getAssetPlaybackUrl(asset.id);
      setCutoutPreview({ original: '', result: result.url, name: asset.originalName });
    } catch {
      toast('Не удалось открыть PNG');
    }
  };

  const content = useMemo(() => {
    if (screen === 'creator') {
      return (
        <CreatorScreen
          theme={theme}
          mode={mode}
          credits={credits}
          creditError={creditError}
          onRetryCredits={retryCredits}
          projectTitle={projectTitle}
          prompt={prompt}
          reference={sourceReference}
          generating={createGenerationMutation.isPending || referenceUploading}
          imageAvailable={imageAvailable}
          videoAvailable={videoAvailable}
          musicAvailable={musicAvailable}
          generationMessage={generationMessage}
          selectedOptionIndex={selectedOptionIndex}
          musicInstrumental={musicInstrumental}
          onMusicInstrumentalChange={setMusicInstrumental}
          imageModels={imageModels}
          selectedImageModelId={selectedImageModelId}
          imageModelsLoading={imageModelsQuery.isLoading}
          imageModelsError={imageModelsQuery.isError}
          onPickImageSource={pickReference}
          imageSize={imageSize}
          imageBackground={imageBackground}
          imageOutputFormat={imageOutputFormat}
          imageOutputCompression={imageOutputCompression}
          imageModeration={imageModeration}
          onImageSizeChange={setImageSize}
          onImageBackgroundChange={setImageBackground}
          onImageOutputFormatChange={setImageOutputFormat}
          onImageOutputCompressionChange={setImageOutputCompression}
          onImageModerationChange={setImageModeration}
          videoModels={videoModels}
          selectedVideoModelId={selectedVideoModelId}
          videoDuration={videoDuration}
          videoResolution={videoResolution}
          videoFrames={videoFrames}
          videoReferences={videoReferences}
          onOptionChange={setSelectedOptionIndex}
          onImageModelChange={(modelId) => { setSelectedImageModelId(modelId); setSelectedOptionIndex(0); }}
          onVideoModelChange={setSelectedVideoModelId}
          onVideoDurationChange={setVideoDuration}
          onVideoResolutionChange={setVideoResolution}
          onPickVideoAsset={pickVideoAdvancedAsset}
          onRemoveVideoFrame={(idx) => setVideoFrames(prev => prev.filter((_, i) => i !== idx))}
          onRemoveVideoReference={(idx) => setVideoReferences(prev => prev.filter((_, i) => i !== idx))}
          onProjectTitleChange={setProjectTitle}
          onPromptChange={setPrompt}
          onBack={() => setScreen('studio')}
          onGenerate={generate}
          onModeChange={selectCreationMode}
          onRemoveReference={clearReference}
        />
      );
    }
    if (screen === 'preset') {
      if (selectedVideoTemplate) {
        return <PublishedPresetScreen theme={theme} template={selectedVideoTemplate} importing={referenceUploading} onBack={() => setScreen('studio')} onCreate={() => { void recreateVideoTemplate(selectedVideoTemplate); }} />;
      }
      return (
        <PresetScreen
          theme={theme}
          preset={selected}
          image={presetImages[selectedPreset % presetImages.length]}
          onBack={() => setScreen('studio')}
          onCreate={() => openCreator('Видео', selected.prompt)}
        />
      );
    }
    if (screen === 'campaign') {
      return <CampaignScreen theme={theme} onBack={() => setScreen('studio')} onToast={toast} />;
    }
    if (screen === 'history') {
      return (
        <HistoryScreen
          theme={theme}
          generations={generationsQuery.data?.data ?? []}
          loading={generationsQuery.isLoading}
          onOpenStudio={() => setScreen('studio')}
          onOpenMedia={openSignedMedia}
        />
      );
    }
    if (screen === 'chat') {
      return (
        <ChatScreen
          theme={theme}
          isSignedIn={accountActive}
          bottomInset={webBottomInset}
          messages={chatMessages}
          input={chatInput}
          selectedMode={chatMode}
          chatAvailable={chatAvailable}
          imageAvailable={imageAvailable}
          videoAvailable={videoAvailable}
          musicAvailable={musicAvailable}
          generationMessage={generationMessage}
          reference={sourceReference}
          uploadingReference={referenceUploading}
          sending={sendAiChatMutation.isPending}
          launchingMessageId={chatLaunchPendingId}
          generations={generationsQuery.data?.data ?? []}
          status={chatStatus}
          onInputChange={setChatInput}
          onQuickAction={(nextMode) => {
            setChatMode(nextMode);
            void sendChatMessage(`Хочу создать ${nextMode.toLowerCase()}. Помоги составить идею и подготовить запуск.`, nextMode);
          }}
          onAttach={pickReference}
          onRemoveReference={clearReference}
          onSend={() => { void sendChatMessage(); }}
          onOpenCreator={(nextMode, nextPrompt) => openCreator(nextMode, nextPrompt, sourceReference)}
          onStartGeneration={(messageId) => { void startChatGeneration(messageId); }}
          onOpenMedia={openSignedMedia}
        />
      );
    }
    if (screen === 'profile') {
      return (
        <ProfileScreen
          theme={theme}
          credits={credits}
          creditError={creditError}
          onRetryCredits={retryCredits}
          user={currentUserQuery.data}
          projects={projectsQuery.data?.data ?? []}
          generations={generationsQuery.data?.data ?? []}
          assets={assetsQuery.data?.data ?? []}
          creditEntries={creditLedgerQuery.data?.data ?? []}
          creditHistoryStatus={creditLedgerQuery.data ? 'ready' : creditLedgerQuery.isError ? 'error' : 'loading'}
          profileTab={profileTab}
          isDark={isDark}
          avatarUrl={clerkUser?.imageUrl}
          onToggleTheme={toggleTheme}
          onProfileTabChange={setProfileTab}
          onToast={toast}
          onDeleteAsset={setAssetPendingDeletion}
          onRemoveBackground={removePhotoBackground}
          onViewCutout={viewCutout}
          cutoutPendingId={cutoutPendingId}
          onDeleteAccount={() => { void Linking.openURL(runtimeConfig.supportUrl); }}
          onSignOut={async () => {
            await signOut();
            queryClient.clear();
          }}
        />
      );
    }
    if (screen === 'feed') {
      return (
        <FeedScreen
          theme={theme}
          items={feedQuery.data?.data ?? []}
          loading={feedQuery.isLoading}
          onOpenMedia={openSignedMedia}
          onCreate={openCreator}
          imageAvailable={imageAvailable}
          videoAvailable={videoAvailable}
          musicAvailable={musicAvailable}
          generationMessage={generationMessage}
          onToast={toast}
          onPreset={(index) => { setSelectedPreset(index); setScreen('preset'); }}
          templates={videoTemplatesQuery.data?.data ?? []}
          templatesLoading={videoTemplatesQuery.isLoading}
          onVideoTemplate={(template) => { setSelectedVideoTemplate(template); setScreen('preset'); }}
        />
      );
    }
    return (
      <StudioScreen
        theme={theme}
        isSignedIn={accountActive}
        credits={credits}
        creditError={creditError}
        onRetryCredits={retryCredits}
          imageAvailable={imageAvailable}
          videoAvailable={videoAvailable}
          musicAvailable={musicAvailable}
          generationMessage={generationMessage}
        onOpenSheet={openQuickCreate}
        onCreator={openCreator}
        onPreset={(index) => { setSelectedPreset(index); setScreen('preset'); }}
        templates={videoTemplatesQuery.data?.data ?? []}
        templatesLoading={videoTemplatesQuery.isLoading}
        onVideoTemplate={(template) => { setSelectedVideoTemplate(template); setScreen('preset'); }}
        onCampaign={() => setScreen('campaign')}
        onHistory={() => setScreen('history')}
        onOpenRegistration={() => {
          setAuthIntent({ target: 'quick' });
          setAuthGateOpen(true);
        }}
        onToast={toast}
      />
    );
  }, [
    credits,
    creditError,
    accountId,
    currentUserQuery.data,
    clerkUser?.imageUrl,
    assetsQuery.data,
    creditLedgerQuery.data,
    creditLedgerQuery.isError,
    feedQuery.data,
    feedQuery.isLoading,
    generationsQuery.data,
    generationsQuery.isLoading,
    isDark,
    mode,
    profileTab,
    projectsQuery.data,
    projectTitle,
    prompt,
    sourceReference,
    chatMessages,
    chatInput,
    chatMode,
    chatStatus,
    chatLaunchPendingId,
    chatAvailable,
    accountActive,
    imageAvailable,
    videoAvailable,
    musicAvailable,
    generationMessage,
    imageModels,
    imageModelsQuery.isError,
    imageModelsQuery.isLoading,
    referenceUploading,
    screen,
    selected,
    selectedImageModelId,
    selectedPreset,
    selectedOptionIndex,
    musicInstrumental,
    theme,
  ]);

  const showsNav = screen === 'feed' || screen === 'chat' || screen === 'studio' || screen === 'profile';

  return (
    <View style={[styles.app, { backgroundColor: theme.background, paddingTop: webTopInset }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {serviceUnavailable ? (
        <View testID="service-unavailable" style={[styles.serviceBanner, { backgroundColor: theme.accent, borderColor: theme.border }]}>
          <Feather name="wifi-off" size={15} color={theme.tint} />
          <Text style={[styles.serviceBannerText, { color: theme.secondaryForeground }]}>{serviceErrorMessage}</Text>
          <Pressable testID="retry-service" onPress={retryService} accessibilityRole="button" accessibilityLabel="Повторить запрос">
            <Feather name="refresh-cw" size={17} color={theme.tint} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.content}>{content}</View>
      {showsNav ? (
        <BottomNav
          theme={theme}
          active={screen}
          bottom={webBottomInset}
           onNavigate={(next) => {
              if (next === 'profile' && !accountActive) {
                router.push('/(auth)/sign-in');
               return;
             }
             setScreen(next);
           }}
            onCreate={openQuickCreate}
        />
      ) : null}
      {notice ? <View style={[styles.toast, { bottom: webBottomInset + 92, backgroundColor: theme.secondaryForeground }]}><Text style={[styles.toastText, { color: theme.primaryForeground }]}>{notice}</Text></View> : null}
      <AuthFirstSheet
        theme={theme}
        visible={authGateOpen}
        onClose={() => setAuthGateOpen(false)}
        onSignUp={() => continueWithAuth('/(auth)/sign-up')}
        onSignIn={() => continueWithAuth('/(auth)/sign-in')}
      />
      <QuickCreateSheet
        theme={theme}
        visible={sheetOpen}
        imageAvailable={imageAvailable}
        videoAvailable={videoAvailable}
        musicAvailable={musicAvailable}
        generationMessage={generationMessage}
        onClose={() => setSheetOpen(false)}
        onChoose={openCreator}
      />
      <DeleteAssetSheet theme={theme} asset={assetPendingDeletion} deleting={deleteAssetMutation.isPending} onCancel={() => setAssetPendingDeletion(null)} onConfirm={confirmDeleteSourceAsset} />
      <Modal visible={cutoutPreview !== null} transparent animationType="fade" onRequestClose={() => setCutoutPreview(null)}>
        <View style={[styles.cutoutModalBackdrop, { backgroundColor: theme.background }]}>
          <View style={[styles.cutoutModalContent, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.foreground }]}>Прозрачный PNG готов</Text>
            <Text style={[styles.cardDetail, { color: theme.mutedForeground }]} numberOfLines={2}>{cutoutPreview?.name}</Text>
            {cutoutPreview?.original ? <View style={styles.cutoutCompare}><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Исходник</Text><Image source={{ uri: cutoutPreview.original }} resizeMode="contain" style={styles.cutoutImage} /></View> : null}
            <View style={[styles.cutoutCompare, { backgroundColor: theme.secondary }]}>
              <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Без фона · проверить контур</Text>
              {cutoutPreview ? <Image source={{ uri: cutoutPreview.result }} resizeMode="contain" style={styles.cutoutImage} /> : null}
            </View>
            <Pressable testID="open-cutout-png" accessibilityRole="button" onPress={() => cutoutPreview && void openSignedMedia(cutoutPreview.result)} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Открыть PNG</Text></Pressable>
            <Pressable testID="close-cutout-preview" accessibilityRole="button" onPress={() => setCutoutPreview(null)} style={styles.chatReferenceRemove}><Feather name="x" size={20} color={theme.foreground} /></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function StudioScreen({
  theme,
  isSignedIn,
  credits,
  creditError,
  onRetryCredits,
  imageAvailable,
  videoAvailable,
  musicAvailable,
  generationMessage,
  onOpenSheet,
  onCreator,
  onPreset,
  onCampaign,
  onHistory,
  onOpenRegistration,
  onToast,
  templates,
  templatesLoading,
  onVideoTemplate,
}: {
  theme: Theme;
  isSignedIn: boolean;
  credits: number | null;
  creditError: boolean;
  onRetryCredits: () => void;
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  generationMessage: string;
  onOpenSheet: () => void;
  onCreator: (mode: CreationMode) => void;
  onPreset: (index: number) => void;
  onCampaign: () => void;
  onHistory: () => void;
  onOpenRegistration: () => void;
  onToast: (message: string) => void;
  templates: VideoTemplate[];
  templatesLoading: boolean;
  onVideoTemplate: (template: VideoTemplate) => void;
}) {
  const anyMediaAvailable = imageAvailable || videoAvailable || musicAvailable;
  const capabilityForMode = (mediaMode: CreationMode) => mediaMode === 'Фото' ? imageAvailable : mediaMode === 'Видео' ? videoAvailable : musicAvailable;
  const detailForMode = (mediaMode: CreationMode, available: boolean) => (
    available ? (mediaMode === 'Фото' ? 'Идея или референс' : mediaMode === 'Видео' ? 'Движение в кадре' : 'Трек и настроение')
      : mediaMode === 'Музыка' ? MUSIC_UNAVAILABLE_MESSAGE : 'Скоро'
  );
  const creationCards: { title: CreationMode; detail: string; icon: keyof typeof Feather.glyphMap }[] = [
    { title: 'Фото', detail: detailForMode('Фото', imageAvailable), icon: 'image' },
    { title: 'Видео', detail: detailForMode('Видео', videoAvailable), icon: 'film' },
    { title: 'Музыка', detail: detailForMode('Музыка', musicAvailable), icon: 'music' },
  ];
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Meduha" onBell={() => onToast('Новых уведомлений нет')} />
      <View style={styles.pagePadding}>
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text testID="studio-account-state" style={[styles.greeting, { color: theme.tint }]}>{isSignedIn ? 'Ваше пространство' : 'Гостевой режим'}</Text>
            <Text style={[styles.heroTitle, { color: theme.foreground }]}>Создавайте{'\n'}без лишнего.</Text>
            <Text style={[styles.heroBody, { color: theme.mutedForeground }]}>Обсуждайте идеи, храните референсы и готовьте проекты в одном месте.</Text>
          </View>
          {isSignedIn ? (
            <View style={[styles.creditCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.creditLabel, { color: theme.mutedForeground }]}>Бесплатный план</Text>
              <BalanceReadout theme={theme} credits={credits} error={creditError} onRetry={onRetryCredits} />
            </View>
          ) : (
            <Pressable
              testID="guest-studio-hint"
              accessibilityRole="button"
              accessibilityLabel={`+${STARTING_CREDITS} кредитов за регистрацию`}
              onPress={onOpenRegistration}
              style={[styles.creditCard, styles.highlightCreditCard, { borderColor: theme.tint, overflow: 'hidden' }]}
            >
              <LinearGradient
                pointerEvents="none"
                colors={[theme.accent, theme.card]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.rewardToken}>
                <Text style={[styles.rewardNumber, { color: theme.foreground }]}>+{STARTING_CREDITS}</Text>
                <Text style={[styles.rewardUnit, { color: theme.accentForeground }]}>кредитов</Text>
              </View>
              <Text style={[styles.rewardCondition, { color: theme.mutedForeground }]}>за регистрацию</Text>
            </Pressable>
          )}
        </View>
        <SectionTitle theme={theme} title="В студии" caption={anyMediaAvailable ? 'Подготовьте запуск.' : generationMessage} action={anyMediaAvailable ? 'Быстрый запуск  ›' : undefined} onPress={onOpenSheet} />
        <View style={styles.creationGrid}>
          {creationCards.map((item, index) => (
            <Pressable
              key={item.title}
              testID={`create-${item.title}`}
              accessibilityState={{ disabled: !capabilityForMode(item.title) }}
              onPress={() => capabilityForMode(item.title) ? onCreator(item.title) : onToast(item.title === 'Музыка' ? MUSIC_UNAVAILABLE_MESSAGE : generationMessage)}
              style={[styles.creationCard, { borderColor: theme.border }]}
            >
              <CreationCardMedia index={index} />
              <LinearGradient
                colors={['transparent', 'rgba(8, 9, 9, 0.08)', 'rgba(8, 9, 9, 0.72)']}
                locations={[0, 0.62, 1]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.feedCreateContent}>
                <View style={styles.feedCreateIcon}>
                  <Feather name={item.icon} size={15} color={theme.primaryForeground} />
                </View>
                <View>
                  <Text style={[styles.cardTitle, styles.feedCreateTitle]}>{item.title}</Text>
                  <Text style={[styles.cardDetail, styles.feedCreateDetail]}>{item.detail}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
        <SectionTitle theme={theme} title="Вдохновение" caption="Стили и движение для будущих запусков" action="Все" onPress={() => onToast('Все референсы уже в ленте')} />
        <PublishedTemplateGallery theme={theme} templates={templates} loading={templatesLoading} onTemplate={onVideoTemplate} />
        <Pressable testID="active-campaign" onPress={onCampaign} style={[styles.campaignCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.campaignTop}>
            <View><Text style={[styles.eyebrow, { color: theme.success }]}>Активная кампания</Text><Text style={[styles.campaignTitle, { color: theme.foreground }]}>Долгая дорога домой</Text><Text style={[styles.campaignDetail, { color: theme.mutedForeground }]}>4 кадра · 58% готово · 2 решения</Text></View>
            <View style={[styles.roundIcon, { backgroundColor: theme.secondary }]}><Feather name="arrow-up-right" size={17} color={theme.tint} /></View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.input }]}><View style={[styles.progressValue, { backgroundColor: theme.tint }]} /></View>
        </Pressable>
        <SectionTitle theme={theme} title="Последнее" action="Вся история" onPress={onHistory} />
        <Pressable testID="studio-open-history" accessibilityRole="button" accessibilityLabel="Открыть историю генераций" onPress={onHistory} style={[styles.latestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Art theme={theme} index={3} style={styles.latestArt} />
          <View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>Послесвечение</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Видео · связано с кампанией</Text></View>
          <Feather name="chevron-right" size={18} color={theme.mutedForeground} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

function MediaArtwork({
  theme,
  media,
  index,
  style,
}: {
  theme: Theme;
  media?: { contentType: string; url: string } | null;
  index: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (media?.contentType.startsWith('image/')) {
    return <View style={[styles.mediaArtwork, style]}><Image source={{ uri: media.url }} resizeMode="cover" style={StyleSheet.absoluteFill} /></View>;
  }
  return (
    <Art theme={theme} index={index} style={style}>
    </Art>
  );
}

function AudioPlaybackControl({ theme, assetId }: { theme: Theme; assetId: string }) {
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const expiresAt = useRef(0);

  useEffect(() => () => player.pause(), [player]);

  const togglePlayback = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    setError('');
    if (loading) return;
    setLoading(true);
    try {
      if (!expiresAt.current || Date.now() >= expiresAt.current) {
        const playback = await getAssetPlaybackUrl(assetId);
        player.replace({ uri: playback.url });
        expiresAt.current = Date.now() + Math.max(1, playback.expiresInSec) * 1000;
      }
      if (status.didJustFinish) await player.seekTo(0);
      player.play();
    } catch {
      setError('Не удалось загрузить аудио. Попробуйте ещё раз.');
    } finally {
      setLoading(false);
    }
  };

  const duration = status.duration || 0;
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;
  const formatTime = (seconds: number) => {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
  };

  return (
    <View style={styles.audioControl}>
      <Pressable
        testID={`audio-play-${assetId}`}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Приостановить аудио' : 'Воспроизвести аудио'}
        disabled={loading}
        onPress={() => { void togglePlayback(); }}
        style={[styles.audioPlayButton, { backgroundColor: theme.tint, opacity: loading ? 0.65 : 1 }]}
      >
        {loading ? <ActivityIndicator size="small" color={theme.primaryForeground} /> : <Feather name={status.playing ? 'pause' : 'play'} size={15} color={theme.primaryForeground} />}
      </Pressable>
      <View style={styles.flexOne}>
        <View style={[styles.audioTrack, { backgroundColor: theme.input }]}>
          <View style={[styles.audioProgress, { backgroundColor: theme.tint, width: `${progress * 100}%` }]} />
        </View>
        <Text style={[styles.audioTime, { color: theme.mutedForeground }]}>
          {status.isBuffering ? 'Загрузка…' : `${formatTime(status.currentTime)} / ${formatTime(duration)}`}
        </Text>
        {error ? <Text style={[styles.audioError, { color: theme.tint }]}>{error}</Text> : null}
      </View>
    </View>
  );
}

function MusicVariants({ theme, job, onOpenMedia }: {
  theme: Theme;
  job: GenerationJob;
  onOpenMedia: (url: string) => void;
}) {
  const [saveError, setSaveError] = useState(false);
  const variants = job.mediaVariants?.length ? job.mediaVariants : job.media ? [job.media] : [];
  return (
    <View>
      {variants.map((media, index) => (
        <View key={media.assetId}>
          <View style={styles.musicVariantHeader}>
            <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Вариант {index + 1}</Text>
            <Pressable
              testID={`audio-save-${media.assetId}`}
              accessibilityRole="button"
              accessibilityLabel={`Сохранить вариант ${index + 1}`}
              onPress={() => {
                setSaveError(false);
                void getAssetPlaybackUrl(media.assetId)
                  .then(({ url }) => onOpenMedia(url))
                  .catch(() => setSaveError(true));
              }}
            >
              <Feather name="download" size={17} color={theme.tint} />
            </Pressable>
          </View>
          <AudioPlaybackControl theme={theme} assetId={media.assetId} />
        </View>
      ))}
      {saveError ? <Text style={[styles.audioError, { color: theme.tint }]}>Не удалось открыть файл. Попробуйте ещё раз.</Text> : null}
    </View>
  );
}

function comparisonMedia(job: GenerationJob, showOriginal: boolean) {
  if (job.kind !== 'image' || job.status !== 'completed'
    || !job.sourceAssetId || !job.resultAssetId
    || job.sourceMedia?.assetId !== job.sourceAssetId
    || job.media?.assetId !== job.resultAssetId
    || !job.sourceMedia.contentType.startsWith('image/')
    || !job.media.contentType.startsWith('image/')) return null;
  return showOriginal ? job.sourceMedia : job.media;
}

function ComparisonSwitch({ theme, jobId, showOriginal, onSelect }: {
  theme: Theme;
  jobId: string;
  showOriginal: boolean;
  onSelect: (original: boolean) => void;
}) {
  return (
    <View style={styles.comparisonSwitch}>
      {([true, false] as const).map((original) => (
        <Pressable
          key={String(original)}
          testID={`compare-${original ? 'before' : 'after'}-${jobId}`}
          accessibilityRole="button"
          accessibilityLabel={original ? 'Показать исходное фото' : 'Показать результат правки'}
          accessibilityState={{ selected: showOriginal === original }}
          onPress={() => onSelect(original)}
          style={[styles.comparisonOption, {
            backgroundColor: showOriginal === original ? theme.tint : theme.secondary,
          }]}
        >
          <Text style={[styles.comparisonOptionText, {
            color: showOriginal === original ? theme.primaryForeground : theme.secondaryForeground,
          }]}>{original ? 'До' : 'После'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function GenerationResultRow({
  theme,
  item,
  index,
  variant,
  onOpenMedia,
  onOpenStudio,
}: {
  theme: Theme;
  item: GenerationJob;
  index: number;
  variant: 'feed' | 'history';
  onOpenMedia: (url: string) => void;
  onOpenStudio?: () => void;
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [comparisonError, setComparisonError] = useState(false);
  const selectedMedia = comparisonMedia(item, showOriginal);
  const isInlineAudio = item.kind === 'music' && item.media?.contentType.startsWith('audio/');
  const canOpen = item.media && !isInlineAudio;
  const openSelectedMedia = () => {
    if (!selectedMedia) return;
    setComparisonError(false);
    void getAssetPlaybackUrl(selectedMedia.assetId)
      .then(({ url }) => onOpenMedia(url))
      .catch(() => setComparisonError(true));
  };
  const content = (
    <>
      <MediaArtwork
        theme={theme}
        media={selectedMedia ?? item.media}
        index={index}
        style={variant === 'feed' ? styles.feedWorkArt : styles.historyArt}
      />
      <View style={styles.flexOne}>
        <Text numberOfLines={variant === 'feed' ? 2 : 1} style={[styles.cardTitle, { color: theme.foreground }]}>{item.prompt}</Text>
        <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{generationKindLabel(item.kind)} · {generationStatusLabel(item.status)}{item.media && !isInlineAudio ? ' · открыть' : ''}</Text>
        {isInlineAudio ? <MusicVariants theme={theme} job={item} onOpenMedia={onOpenMedia} /> : null}
      </View>
      {canOpen ? <Feather name="external-link" size={15} color={theme.tint} /> : !item.media ? <View style={[styles.statusDot, { backgroundColor: item.status === 'failed' ? theme.primary : theme.success }]} /> : null}
    </>
  );
  const rowStyle = [
    variant === 'feed' ? styles.feedWorkCard : styles.historyCard,
    { backgroundColor: theme.card, borderColor: theme.border },
  ];
  if (selectedMedia) {
    return (
      <View testID={`${variant}-item-${item.id}`} style={[rowStyle, styles.comparisonCard]}>
        <Pressable accessibilityRole="button" accessibilityLabel={showOriginal ? 'Открыть исходное фото' : 'Открыть результат правки'} onPress={openSelectedMedia} style={styles.comparisonRowMain}>
          {content}
        </Pressable>
        <ComparisonSwitch theme={theme} jobId={item.id} showOriginal={showOriginal} onSelect={(original) => { setShowOriginal(original); setComparisonError(false); }} />
        {comparisonError ? <Text style={[styles.audioError, { color: theme.tint }]}>Не удалось открыть фото. Попробуйте ещё раз.</Text> : null}
      </View>
    );
  }
  if (!canOpen && !(variant === 'history' && !item.media)) {
    return <View testID={`${variant}-item-${item.id}`} style={rowStyle}>{content}</View>;
  }
  return (
    <Pressable
      testID={`${variant}-item-${item.id}`}
      onPress={() => {
        if (canOpen && item.media) onOpenMedia(item.media.url);
        else if (variant === 'history' && !item.media) onOpenStudio?.();
      }}
      style={rowStyle}
    >
      {content}
    </Pressable>
  );
}

function FeedScreen({
  theme,
  items,
  loading,
  imageAvailable,
  videoAvailable,
  musicAvailable,
  generationMessage,
  onToast,
  onOpenMedia,
  onCreate,
  onPreset,
  templates,
  templatesLoading,
  onVideoTemplate,
}: {
  theme: Theme;
  items: GenerationJob[];
  loading: boolean;
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  generationMessage: string;
  onToast: (message: string) => void;
  onOpenMedia: (url: string) => void;
  onCreate: (mode: CreationMode) => void;
  onPreset: (index: number) => void;
  templates: VideoTemplate[];
  templatesLoading: boolean;
  onVideoTemplate: (template: VideoTemplate) => void;
}) {
  const capabilityForMode = (mediaMode: CreationMode) => mediaMode === 'Фото' ? imageAvailable : mediaMode === 'Видео' ? videoAvailable : musicAvailable;
  const anyMediaAvailable = imageAvailable || videoAvailable || musicAvailable;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Лента" onBell={() => undefined} />
      <View style={styles.pagePadding}>
        <View style={[styles.featuredCard, { backgroundColor: theme.card }]}>
          <View style={styles.featuredVisual}>
            <TemplateVideo source={presetVideos[1]} poster={presetPosters[1]} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={['transparent', theme.background]} style={StyleSheet.absoluteFill} />
            <View style={styles.featuredCopy}><Text style={[styles.featuredEyebrow, { color: theme.primaryForeground }]}>PORCELAIN SELECTS</Text><Text style={[styles.featuredTitle, { color: theme.primaryForeground }]}>Визуальные истории{'\n'}этой недели</Text></View>
          </View>
        </View>
        <SectionTitle theme={theme} title="Что создаём?" caption={anyMediaAvailable ? 'Идея, кадр или настроение.' : 'Запуск генераций пока недоступен.'} />
        <View style={styles.feedCreateGrid}>
          {(['Фото', 'Видео', 'Музыка'] as CreationMode[]).map((name, index) => (
            <Pressable
              key={name}
              testID={`feed-create-${name}`}
              accessibilityState={{ disabled: !capabilityForMode(name) }}
              onPress={() => {
                if (capabilityForMode(name)) onCreate(name);
                else onToast(name === 'Музыка' ? MUSIC_UNAVAILABLE_MESSAGE : generationMessage);
              }}
              style={[styles.feedCreateCard, { borderColor: theme.border }]}
            >
              <CreationCardMedia index={index} />
              <LinearGradient
                colors={['transparent', 'rgba(8, 9, 9, 0.08)', 'rgba(8, 9, 9, 0.72)']}
                locations={[0, 0.62, 1]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.feedCreateContent}>
                <View style={styles.feedCreateIcon}>
                  <Feather
                    name={index === 0 ? 'image' : index === 1 ? 'film' : 'music'}
                    size={15}
                    color={theme.primaryForeground}
                  />
                </View>
                <View>
                  <Text style={[styles.cardTitle, styles.feedCreateTitle]}>{name}</Text>
                  <Text style={[styles.cardDetail, styles.feedCreateDetail]}>
                    {capabilityForMode(name) ? 'Создать' : name === 'Музыка' ? 'Недоступно' : 'Скоро'}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
        <SectionTitle theme={theme} title="Ваши работы" caption="Личная лента из сервера." />
        {loading ? (
          <View style={styles.stateCard}><ActivityIndicator color={theme.tint} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Обновляем ленту…</Text></View>
        ) : items.length === 0 ? (
          <View style={[styles.compactStateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="inbox" size={18} color={theme.mutedForeground} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Готовые результаты появятся здесь.</Text></View>
        ) : (
          <View style={styles.feedWorkList}>
            {items.slice(0, 6).map((item, index) => <GenerationResultRow key={item.id} theme={theme} item={item} index={index} variant="feed" onOpenMedia={onOpenMedia} />)}
          </View>
        )}
        <SectionTitle theme={theme} title="Видео-шаблоны" caption="Стили, движения и готовые сцены." />
        <PublishedTemplateGallery theme={theme} templates={templates} loading={templatesLoading} onTemplate={onVideoTemplate} mosaic />
      </View>
    </ScrollView>
  );
}

function generationKindLabel(kind: string) {
  if (kind === 'image') return 'Фото';
  if (kind === 'video') return 'Видео';
  if (kind === 'music') return 'Музыка';
  return 'Генерация';
}

function generationStatusLabel(status: string) {
  if (status === 'queued') return 'в очереди';
  if (status === 'running') return 'создаётся';
  if (status === 'completed') return 'готово';
  if (status === 'failed') return 'ошибка';
  return status;
}

function creditReasonLabel(reason: string) {
  if (reason === 'welcome_grant') return 'Стартовые кредиты';
  if (reason === 'generation_reserved') return 'Генерация';
  return reason.replace(/_/g, ' ');
}

function HistoryScreen({
  theme,
  generations,
  loading,
  onOpenStudio,
  onOpenMedia,
}: {
  theme: Theme;
  generations: GenerationJob[];
  loading: boolean;
  onOpenStudio: () => void;
  onOpenMedia: (url: string) => void;
}) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="История" onBack={onOpenStudio} onBell={() => undefined} />
      <View style={styles.pagePadding}><Text style={[styles.screenTitle, { color: theme.foreground }]}>Ваши генерации</Text><Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>Результаты, черновики и работа в очереди.</Text>
        {loading ? (
          <View style={styles.stateCard}><ActivityIndicator color={theme.tint} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Загружаем историю…</Text></View>
        ) : generations.length === 0 ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="clock" size={22} color={theme.mutedForeground} /><Text style={[styles.stateTitle, { color: theme.foreground }]}>История пока пуста</Text><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Создайте первую работу в Studio — она появится здесь.</Text><Pressable onPress={onOpenStudio} style={[styles.secondaryButton, { backgroundColor: theme.secondary }]}><Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Открыть Studio</Text></Pressable></View>
        ) : (
          <View style={styles.historyList}>{generations.map((item, index) => <GenerationResultRow key={item.id} theme={theme} item={item} index={index} variant="history" onOpenMedia={onOpenMedia} onOpenStudio={onOpenStudio} />)}</View>
        )}
      </View>
    </ScrollView>
  );
}

function ChatGenerationLoadingCard({ theme, status }: { theme: Theme; status: string }) {
  const flakes = useRef(Array.from({ length: 6 }, () => new Animated.Value(0))).current;

  useEffect(() => {
    const animations = flakes.map((flake, index) => Animated.loop(Animated.sequence([
      Animated.delay(index * 240),
      Animated.timing(flake, {
        toValue: 1,
        duration: 1_900 + index * 110,
        useNativeDriver: true,
      }),
      Animated.timing(flake, {
        toValue: 0,
        duration: 0,
        useNativeDriver: true,
      }),
    ])));
    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [flakes]);

  return (
    <View testID="chat-generation-loading" accessibilityLabel={`Генерация: ${generationStatusLabel(status)}`} style={[styles.chatGenerationCard, { backgroundColor: theme.secondaryForeground }]}>
      <View pointerEvents="none" style={styles.chatSnowField}>
        {flakes.map((flake, index) => (
          <Animated.View
            key={index}
            style={[
              styles.chatSnowflake,
              {
                left: `${10 + index * 15}%`,
                opacity: flake.interpolate({ inputRange: [0, 0.1, 0.84, 1], outputRange: [0, 0.86, 0.86, 0] }),
                transform: [
                  { translateY: flake.interpolate({ inputRange: [0, 1], outputRange: [-14, 138] }) },
                  { translateX: flake.interpolate({ inputRange: [0, 1], outputRange: [0, index % 2 ? 10 : -8] }) },
                  { rotate: flake.interpolate({ inputRange: [0, 1], outputRange: ['0deg', index % 2 ? '150deg' : '-150deg'] }) },
                ],
              },
            ]}
          >
            <Feather name="star" size={12 + (index % 2) * 3} color={colors.dark.primaryForeground} />
          </Animated.View>
        ))}
      </View>
      <View style={styles.chatGenerationLoaderCopy}>
        <View style={styles.chatLoaderDots}>
          {[0, 1, 2].map((dot) => <View key={dot} style={[styles.chatLoaderDot, { backgroundColor: colors.dark.primaryForeground }]} />)}
        </View>
        <Text style={[styles.chatGenerationTitle, { color: colors.dark.primaryForeground }]}>Собираем результат</Text>
        <Text style={[styles.chatGenerationDetail, { color: colors.dark.primaryForeground }]}>{status === 'running' ? 'Модель работает над сценой' : status === 'completed' ? 'Подготавливаем превью' : 'Генерация в очереди'}</Text>
      </View>
    </View>
  );
}

function ChatGenerationCard({
  theme,
  job,
  onOpenMedia,
}: {
  theme: Theme;
  job: GenerationJob | undefined;
  onOpenMedia: (url: string) => void;
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [comparisonError, setComparisonError] = useState(false);
  if (!job || job.status === 'queued' || job.status === 'running' || (job.status === 'completed' && !job.media)) {
    return <ChatGenerationLoadingCard theme={theme} status={job?.status ?? 'queued'} />;
  }
  if (job.status === 'completed' && job.media) {
    const isAudio = job.kind === 'music' && job.media.contentType.startsWith('audio/');
    if (isAudio) {
      return (
        <View
          testID={`chat-generation-result-${job.id}`}
          style={[styles.chatGenerationResult, { backgroundColor: theme.secondary, borderColor: theme.border }]}
        >
          <MediaArtwork theme={theme} media={job.media} index={0} style={styles.chatGenerationArtwork} />
          <View style={styles.flexOne}>
            <Text style={[styles.chatGenerationResultLabel, { color: theme.tint }]}>РЕЗУЛЬТАТ ГОТОВ</Text>
            <Text numberOfLines={2} style={[styles.chatGenerationResultPrompt, { color: theme.foreground }]}>{job.prompt}</Text>
            <Text style={[styles.chatGenerationResultDetail, { color: theme.mutedForeground }]}>{generationKindLabel(job.kind)}</Text>
            <MusicVariants theme={theme} job={job} onOpenMedia={onOpenMedia} />
          </View>
        </View>
      );
    }
    const selectedMedia = comparisonMedia(job, showOriginal);
    if (selectedMedia) {
      return (
        <View testID={`chat-generation-result-${job.id}`} style={[styles.chatGenerationResult, styles.comparisonCard, { backgroundColor: theme.secondary, borderColor: theme.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showOriginal ? 'Открыть исходное фото' : 'Открыть результат правки'}
            onPress={() => {
              setComparisonError(false);
              void getAssetPlaybackUrl(selectedMedia.assetId)
                .then(({ url }) => onOpenMedia(url))
                .catch(() => setComparisonError(true));
            }}
            style={styles.comparisonRowMain}
          >
            <MediaArtwork theme={theme} media={selectedMedia} index={0} style={styles.chatGenerationArtwork} />
            <View style={styles.flexOne}>
              <Text style={[styles.chatGenerationResultLabel, { color: theme.tint }]}>РЕЗУЛЬТАТ ГОТОВ</Text>
              <Text numberOfLines={2} style={[styles.chatGenerationResultPrompt, { color: theme.foreground }]}>{job.prompt}</Text>
              <Text style={[styles.chatGenerationResultDetail, { color: theme.mutedForeground }]}>{showOriginal ? 'Исходное фото · открыть' : 'Правка · открыть'}</Text>
            </View>
            <Feather name="external-link" size={15} color={theme.tint} />
          </Pressable>
          <ComparisonSwitch theme={theme} jobId={job.id} showOriginal={showOriginal} onSelect={(original) => { setShowOriginal(original); setComparisonError(false); }} />
          {comparisonError ? <Text style={[styles.audioError, { color: theme.tint }]}>Не удалось открыть фото. Попробуйте ещё раз.</Text> : null}
        </View>
      );
    }
    return (
      <Pressable
        testID={`chat-generation-result-${job.id}`}
        accessibilityRole="button"
        accessibilityLabel="Открыть результат генерации"
        onPress={() => onOpenMedia(job.media!.url)}
        style={[styles.chatGenerationResult, { backgroundColor: theme.secondary, borderColor: theme.border }]}
      >
        <MediaArtwork theme={theme} media={job.media} index={0} style={styles.chatGenerationArtwork} />
        <View style={styles.flexOne}>
          <Text style={[styles.chatGenerationResultLabel, { color: theme.tint }]}>РЕЗУЛЬТАТ ГОТОВ</Text>
          <Text numberOfLines={2} style={[styles.chatGenerationResultPrompt, { color: theme.foreground }]}>{job.prompt}</Text>
        <Text style={[styles.chatGenerationResultDetail, { color: theme.mutedForeground }]}>{generationKindLabel(job.kind)} · открыть</Text>
        </View>
        <Feather name="external-link" size={15} color={theme.tint} />
      </Pressable>
    );
  }
  return (
    <View testID={`chat-generation-failed-${job.id}`} accessibilityLabel="Генерация завершилась с ошибкой" style={[styles.chatGenerationFailed, { backgroundColor: theme.accent, borderColor: theme.border }]}>
      <Feather name="alert-circle" size={17} color={theme.tint} />
      <View style={styles.flexOne}>
        <Text style={[styles.chatGenerationFailedTitle, { color: theme.foreground }]}>Не удалось создать результат</Text>
        <Text style={[styles.chatGenerationFailedDetail, { color: theme.mutedForeground }]}>Попробуйте переформулировать идею и запустить новую генерацию.</Text>
      </View>
    </View>
  );
}

function ChatScreen({
  theme,
  isSignedIn,
  bottomInset,
  messages,
  input,
  selectedMode,
  chatAvailable,
  imageAvailable,
  videoAvailable,
  musicAvailable,
  generationMessage,
  reference,
  uploadingReference,
  sending,
  launchingMessageId,
  generations,
  status,
  onInputChange,
  onQuickAction,
  onAttach,
  onRemoveReference,
  onSend,
  onOpenCreator,
  onStartGeneration,
  onOpenMedia,
}: {
  theme: Theme;
  isSignedIn: boolean;
  bottomInset: number;
  messages: ChatMessage[];
  input: string;
  selectedMode: CreationMode | null;
  chatAvailable: boolean;
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  generationMessage: string;
  reference: SourceReference | null;
  uploadingReference: boolean;
  sending: boolean;
  launchingMessageId: string | null;
  generations: GenerationJob[];
  status: 'idle' | 'provider-unavailable' | 'error';
  onInputChange: (value: string) => void;
  onQuickAction: (mode: CreationMode) => void;
  onAttach: () => void;
  onRemoveReference: () => void;
  onSend: () => void;
  onOpenCreator: (mode: CreationMode, prompt: string) => void;
  onStartGeneration: (messageId: string) => void;
  onOpenMedia: (url: string) => void;
}) {
  const capabilityForMode = (mediaMode: CreationMode) => mediaMode === 'Фото' ? imageAvailable : mediaMode === 'Видео' ? videoAvailable : musicAvailable;
  const chatBottomSpace = bottomInset + CHAT_NAV_RESERVED_BOTTOM;
  const [inputFocused, setInputFocused] = useState(false);
  const quickActions: { mode: CreationMode; icon: keyof typeof Feather.glyphMap; title: string; detail: string }[] = [
    { mode: 'Фото', icon: 'image', title: 'Фото', detail: 'Кадр, стиль, свет' },
    { mode: 'Видео', icon: 'film', title: 'Видео', detail: 'Движение и сцена' },
    { mode: 'Музыка', icon: 'music', title: 'Музыка', detail: 'Трек и настроение' },
  ];
  return (
    <KeyboardAvoidingViewCompat
      style={styles.chatScreen}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={0}
    >
      <Header theme={theme} title="ИИ-чат" onBell={() => undefined} />
      <KeyboardAwareScrollViewCompat
        style={styles.chatScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.chatContent}
        bottomOffset={chatBottomSpace}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.pagePadding}>
          <Text style={[styles.chatContextLabel, { color: theme.mutedForeground }]}>НОВАЯ СЕССИЯ · 01</Text>
          <View style={styles.chatMontageWelcome}>
            <View style={styles.chatMontageArt}>
              {chatMontageImages.map((image, index) => (
                <Image
                  key={index}
                  source={image}
                  accessible={false}
                  resizeMode="cover"
                  style={[
                    styles.chatMontageTile,
                    index === 0 ? styles.chatMontageTileOne : undefined,
                    index === 1 ? styles.chatMontageTileTwo : undefined,
                    index === 2 ? styles.chatMontageTileThree : undefined,
                    index === 3 ? styles.chatMontageTileFour : undefined,
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.chatMontageTitle, { color: theme.foreground }]}>Начнём с замысла</Text>
            <View style={[styles.chatMontageRule, { backgroundColor: theme.tint }]} />
            <Text style={[styles.chatMontageCopy, { color: theme.mutedForeground }]}>Опишите сцену или прикрепите референс. Я помогу сформулировать идею и подготовить её к будущему запуску.</Text>
          </View>
          {messages.length === 0 ? (
            <>
              <SectionTitle theme={theme} title="Быстрый старт" caption="Выберите, что хотите сделать." />
              <View style={styles.chatQuickActions}>
                {quickActions.map((action) => (
                  <Pressable
                    key={action.mode}
                    testID={`chat-quick-${action.mode.toLowerCase()}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Помочь создать ${action.mode.toLowerCase()}`}
                    disabled={sending || !chatAvailable}
                    onPress={() => onQuickAction(action.mode)}
                    style={[styles.chatQuickAction, { backgroundColor: theme.card, borderColor: theme.border, opacity: chatAvailable ? 1 : 0.55 }]}
                  >
                    <Feather name={action.icon} size={17} color={theme.tint} />
                    <View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>{action.title}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{action.detail}</Text></View>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          <View style={styles.chatMessages} accessibilityLabel="Сообщения чата">
            {messages.map((message) => {
              const job = message.generationJobId
                ? generations.find((item) => item.id === message.generationJobId) ?? message.generationJob
                : undefined;
              const hasProposal = message.role === 'assistant' && Boolean(message.generation);
              const proposalMode: CreationMode | undefined = message.generation
                ? message.generation.kind === 'image' ? 'Фото' : message.generation.kind === 'video' ? 'Видео' : 'Музыка'
                : undefined;
              return (
                <View key={message.id} style={[styles.chatBubble, message.role === 'user' ? styles.chatBubbleUser : styles.chatBubbleAssistant, { backgroundColor: message.role === 'user' ? theme.primary : theme.card, borderColor: message.role === 'user' ? theme.primary : theme.border }]}>
                  <Text style={[styles.chatBubbleLabel, { color: message.role === 'user' ? theme.primaryForeground : theme.tint }]}>{message.role === 'user' ? 'ВЫ' : 'MEDUHA AI'}</Text>
                  <Text style={[styles.chatBubbleText, { color: message.role === 'user' ? theme.primaryForeground : theme.foreground }]}>{message.text}</Text>
                  {hasProposal && !message.generationJobId ? (
                    <>
                      <Pressable
                        testID={`chat-start-generation-${message.id}`}
                        accessibilityRole="button"
                        accessibilityLabel="Запустить предложенную генерацию"
                        disabled={!proposalMode || !capabilityForMode(proposalMode) || launchingMessageId !== null}
                        onPress={() => onStartGeneration(message.id)}
                        style={[styles.chatCreateAction, { backgroundColor: theme.secondary, opacity: !proposalMode || !capabilityForMode(proposalMode) || launchingMessageId !== null ? 0.55 : 1 }]}
                      >
                        {launchingMessageId === message.id
                          ? <ActivityIndicator size="small" color={theme.secondaryForeground} />
                          : <Text style={[styles.chatCreateActionText, { color: theme.secondaryForeground }]}>{proposalMode && !capabilityForMode(proposalMode)
                            ? proposalMode === 'Музыка' ? MUSIC_UNAVAILABLE_MESSAGE : 'Этот тип генерации пока недоступен'
                            : message.nextAction || `Запустить ${generationKindLabel(message.generation!.kind).toLowerCase()}`}</Text>}
                        <Feather name="zap" size={14} color={theme.tint} />
                      </Pressable>
                      {message.generationStartError ? <Text style={[styles.chatGenerationInlineError, { color: theme.tint }]}>{message.generationStartError}</Text> : null}
                    </>
                  ) : null}
                  {message.role === 'assistant' && message.generationJobId ? <ChatGenerationCard theme={theme} job={job} onOpenMedia={onOpenMedia} /> : null}
                  {message.role === 'assistant' && !hasProposal && message.mode && capabilityForMode(message.mode) ? (
                    <Pressable testID={`chat-open-creator-${message.id}`} accessibilityRole="button" onPress={() => onOpenCreator(message.mode!, message.text)} style={[styles.chatCreateAction, { backgroundColor: theme.secondary }]}>
                      <Text style={[styles.chatCreateActionText, { color: theme.secondaryForeground }]}>{message.nextAction ?? `Открыть создание ${message.mode.toLowerCase()}`}</Text>
                      <Feather name="arrow-right" size={14} color={theme.tint} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {sending ? <View testID="chat-loading" style={[styles.chatTyping, { backgroundColor: theme.card, borderColor: theme.border }]}><ActivityIndicator size="small" color={theme.tint} /><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Агент подбирает следующий шаг…</Text></View> : null}
          </View>
          {!chatAvailable || status === 'provider-unavailable' ? (
            <View testID="chat-provider-setup" style={[styles.chatStatus, { backgroundColor: theme.accent, borderColor: theme.border }]}>
              <Feather name="settings" size={17} color={theme.tint} />
              <View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>ИИ-провайдер ещё не подключён</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Подключите AI-провайдера к окружению, затем попробуйте снова. Сообщение и референс останутся в чате.</Text></View>
            </View>
          ) : status === 'error' ? (
            <View testID="chat-error" style={[styles.chatStatus, { backgroundColor: theme.accent, borderColor: theme.border }]}><Feather name="alert-circle" size={17} color={theme.tint} /><Text style={[styles.cardDetail, styles.flexOne, { color: theme.mutedForeground }]}>Не удалось получить ответ. Проверьте подключение и повторите попытку.</Text></View>
          ) : null}
          {!isSignedIn ? <Text testID="chat-auth-hint" style={[styles.chatAuthHint, { color: theme.mutedForeground }]}>Войдите, чтобы получить ответ агента и продолжить к созданию.</Text> : null}
        </View>
      </KeyboardAwareScrollViewCompat>
      <View style={[styles.chatComposer, { marginBottom: chatBottomSpace, backgroundColor: 'transparent', borderTopColor: 'transparent' }]}>
        {reference || uploadingReference ? (
          <View testID="chat-reference-preview" style={[styles.chatReference, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {reference?.asset.contentType.startsWith('image/') ? <Image source={{ uri: reference.previewUri }} style={styles.chatReferenceImage} /> : <View style={[styles.chatReferenceVideo, { backgroundColor: theme.accent }]}><Feather name="film" size={16} color={theme.tint} /></View>}
            <View style={styles.flexOne}><Text numberOfLines={1} style={[styles.cardTitle, { color: theme.foreground }]}>{uploadingReference ? 'Загружаем референс…' : reference?.asset.originalName}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{uploadingReference ? 'Подождите перед отправкой сообщения' : 'Референс будет передан в создание'}</Text></View>
            {!uploadingReference ? <Pressable testID="chat-remove-reference" accessibilityRole="button" accessibilityLabel="Удалить референс" onPress={onRemoveReference} style={styles.chatReferenceRemove}><Feather name="x" size={17} color={theme.tint} /></Pressable> : <ActivityIndicator size="small" color={theme.tint} />}
          </View>
        ) : null}
        {selectedMode ? <Text style={[styles.chatModeHint, { color: theme.mutedForeground }]}>Режим: {selectedMode}</Text> : null}
        <View style={[styles.chatInputShell, { backgroundColor: theme.card, borderColor: inputFocused ? theme.tint : theme.border }, inputFocused ? styles.chatInputShellFocused : undefined]}>
          <Pressable testID="chat-attach-reference" accessibilityRole="button" accessibilityLabel="Прикрепить фото или видео референс" disabled={uploadingReference || sending} onPress={onAttach} style={[styles.chatAttachButton, { backgroundColor: theme.secondary }]}><Feather name="paperclip" size={17} color={theme.tint} /></Pressable>
          <TextInput
            testID="chat-input"
            value={input}
            onChangeText={onInputChange}
            editable={chatAvailable && !sending && !uploadingReference}
            multiline
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            placeholder={chatAvailable ? 'Опишите вашу идею' : 'ИИ-провайдер ещё не подключён'}
            placeholderTextColor={theme.mutedForeground}
            style={[styles.chatInput, Platform.OS === 'web' ? styles.chatInputWeb : undefined, { color: theme.foreground }]}
          />
          <Pressable testID="chat-send" accessibilityRole="button" accessibilityLabel="Отправить сообщение" disabled={!chatAvailable || !input.trim() || sending || uploadingReference} onPress={onSend} style={[styles.chatSendButton, { backgroundColor: theme.primary, opacity: !chatAvailable || !input.trim() || sending || uploadingReference ? 0.45 : 1 }]}>{sending ? <ActivityIndicator size="small" color={theme.primaryForeground} /> : <Feather name="arrow-up" size={18} color={theme.primaryForeground} />}</Pressable>
        </View>
      </View>
    </KeyboardAvoidingViewCompat>
  );
}

function CampaignScreen({ theme, onBack, onToast }: { theme: Theme; onBack: () => void; onToast: (message: string) => void }) {
  const [tab, setTab] = useState('Кадры');
  const [activeShot, setActiveShot] = useState(0);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Кампания" onBack={onBack} onBell={() => onToast('2 уведомления о проверке')} />
      <View style={styles.pagePadding}><Text style={[styles.greeting, { color: theme.tint }]}>LUMEN · КАМПАНИЯ 01</Text><Text style={[styles.screenTitle, { color: theme.foreground }]}>Долгая дорога домой</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>{['Кадры', 'Референсы', 'Согласования'].map((item) => <Pressable key={item} onPress={() => setTab(item)} style={[styles.pill, { backgroundColor: tab === item ? theme.secondaryForeground : theme.card, borderColor: theme.border }]}><Text style={[styles.pillText, { color: tab === item ? theme.primaryForeground : theme.mutedForeground }]}>{item}{item === 'Согласования' ? ' 2' : ''}</Text></Pressable>)}</ScrollView>
        {tab === 'Кадры' ? <><Text style={[styles.eyebrow, { color: theme.mutedForeground }]}>Раскадровка · 4 кадра</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRow}>{artwork.map((item, index) => <Pressable key={item.name} onPress={() => setActiveShot(index)} style={styles.story}><Art theme={theme} index={index} style={[styles.storyArt, activeShot === index ? { borderColor: theme.tint, borderWidth: 2 } : undefined]} /><Text numberOfLines={1} style={[styles.storyName, { color: theme.foreground }]}>{item.name}</Text></Pressable>)}</ScrollView><View style={[styles.reviewCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.eyebrow, { color: theme.tint }]}>КАДР 0{activeShot + 1} · НА ПРОВЕРКЕ</Text><Text style={[styles.campaignTitle, { color: theme.foreground }]}>{artwork[activeShot].name}</Text><Text style={[styles.campaignDetail, { color: theme.mutedForeground }]}>Тихое появление. Пусть ткань поймает первый свет синего часа.</Text><Pressable onPress={() => onToast('Промпт скопирован')} style={[styles.secondaryButton, { backgroundColor: theme.secondary }]}><Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Копировать промпт</Text></Pressable></View></> : <View style={[styles.reviewCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.campaignTitle, { color: theme.foreground }]}>{tab === 'Референсы' ? 'Мягкие края, ясный замысел' : 'Два решения до экспорта'}</Text><Text style={[styles.campaignDetail, { color: theme.mutedForeground }]}>{tab === 'Референсы' ? 'Фарфоровый свет, сине-серые тени и один красный сигнал.' : 'Раскадровка ожидает двух проверяющих.'}</Text></View>}
      </View>
    </ScrollView>
  );
}

function PresetScreen({ theme, preset, image, onBack, onCreate }: { theme: Theme; preset: (typeof presets)[number]; image: ImageSourcePropType; onBack: () => void; onCreate: () => void }) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Шаблон" onBack={onBack} onBell={() => undefined} />
      <View style={styles.pagePadding}><Text style={[styles.greeting, { color: theme.tint }]}>{preset.tag}</Text><Text style={[styles.screenTitle, { color: theme.foreground }]}>{preset.name}</Text><Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>Примените движение к своему фото или создайте новый ролик по промпту.</Text>
        <View style={[styles.detailVisual, { backgroundColor: theme.card }]}><TemplateVideo source={preset.video} poster={preset.poster} style={StyleSheet.absoluteFill} /><LinearGradient colors={['transparent', theme.background]} style={StyleSheet.absoluteFill} /><Text style={[styles.detailBadge, { color: theme.secondaryForeground, backgroundColor: theme.primaryForeground }]}>Шаблон видео · {videoAspectLabel(preset.aspectRatio)}</Text></View>
        <SectionTitle theme={theme} title="Что загружено" caption="1 изображение" />
        <View style={[styles.uploadCard, { backgroundColor: theme.card, borderColor: theme.border }]}><ImageBackground source={presetImages[0]} imageStyle={styles.uploadImage} style={styles.uploadThumb} /><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>lookbook-green.webp</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Исходник для движения и стилизации.</Text></View></View>
        <SectionTitle theme={theme} title="Промпт" />
        <View style={[styles.promptCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.promptText, { color: theme.secondaryForeground }]}>{preset.prompt}</Text></View>
        <Pressable testID="recreate-preset" onPress={onCreate} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Feather name="zap" size={16} color={theme.primaryForeground} /><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Воссоздать</Text></Pressable>
      </View>
    </ScrollView>
  );
}

function PublishedPresetScreen({ theme, template, importing, onBack, onCreate }: { theme: Theme; template: VideoTemplate; importing: boolean; onBack: () => void; onCreate: () => void }) {
  const player = useVideoPlayer(template.video.url);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Шаблон" onBack={onBack} onBell={() => undefined} />
      <View style={styles.pagePadding}>
        <Text style={[styles.screenTitle, { color: theme.foreground }]}>{template.title}</Text>
        <Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>{template.description ?? 'Используйте готовую сцену и исходные изображения для нового ролика.'}</Text>
        <View style={[styles.detailVisual, { backgroundColor: theme.card }]}><VideoView player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="contain" surfaceType="textureView" playsInline /></View>
        <SectionTitle theme={theme} title="Исходные изображения" caption={`${template.sourceImages.length}`} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateCarouselContent}>
          {template.sourceImages.map((source) => <View key={source.url} style={[styles.uploadThumb, { overflow: 'hidden' }]}><Image source={{ uri: source.url }} resizeMode="cover" style={StyleSheet.absoluteFill} /></View>)}
        </ScrollView>
        <SectionTitle theme={theme} title="Промпт" />
        <View style={[styles.promptCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.promptText, { color: theme.secondaryForeground }]}>{template.prompt}</Text></View>
        <Pressable testID="recreate-video-template" disabled={importing} onPress={onCreate} style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: importing ? 0.6 : 1 }]}>{importing ? <ActivityIndicator color={theme.primaryForeground} /> : <Feather name="zap" size={16} color={theme.primaryForeground} />}<Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>{importing ? 'Готовим референсы…' : 'Воссоздать'}</Text></Pressable>
      </View>
    </ScrollView>
  );
}

function CreatorScreen({
  theme,
  mode,
  credits,
  creditError,
  onRetryCredits,
  projectTitle,
  prompt,
  reference,
  generating,
  imageAvailable,
  videoAvailable,
  musicAvailable,
  generationMessage,
  selectedOptionIndex,
  musicInstrumental,
  onMusicInstrumentalChange,
  imageModels,
  selectedImageModelId,
  imageModelsLoading,
  imageModelsError,
  imageSize,
  imageBackground,
  imageOutputFormat,
  imageOutputCompression,
  imageModeration,
  onImageSizeChange,
  onImageBackgroundChange,
  onImageOutputFormatChange,
  onImageOutputCompressionChange,
  onImageModerationChange,
  videoModels,
  selectedVideoModelId,
  videoDuration,
  videoResolution,
  videoFrames,
  videoReferences,
  onOptionChange,
  onImageModelChange,
  onVideoModelChange,
  onVideoDurationChange,
  onVideoResolutionChange,
  onPickVideoAsset,
  onRemoveVideoFrame,
  onRemoveVideoReference,
  onProjectTitleChange,
  onPromptChange,
  onBack,
  onGenerate,
  onModeChange,
  onRemoveReference,
  onPickImageSource,
}: {
  theme: Theme;
  mode: CreationMode;
  credits: number | null;
  creditError: boolean;
  onRetryCredits: () => void;
  projectTitle: string;
  prompt: string;
  reference: SourceReference | null;
  generating: boolean;
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  generationMessage: string;
  selectedOptionIndex: number;
  musicInstrumental: boolean;
  onMusicInstrumentalChange: (value: boolean) => void;
  imageModels: ImageModel[];
  selectedImageModelId: string;
  imageModelsLoading: boolean;
  imageModelsError: boolean;
  imageSize: string;
  imageBackground: 'auto' | 'opaque' | 'transparent';
  imageOutputFormat: 'png' | 'jpeg' | 'webp';
  imageOutputCompression: number;
  imageModeration: 'auto' | 'low';
  onImageSizeChange: (v: string) => void;
  onImageBackgroundChange: (v: 'auto' | 'opaque' | 'transparent') => void;
  onImageOutputFormatChange: (v: 'png' | 'jpeg' | 'webp') => void;
  onImageOutputCompressionChange: (v: number) => void;
  onImageModerationChange: (v: 'auto' | 'low') => void;
  videoModels: VideoModel[];
  selectedVideoModelId: string;
  videoDuration: number;
  videoResolution: '480p' | '720p';
  videoFrames: AppReferenceAsset[];
  videoReferences: AppReferenceAsset[];
  onOptionChange: (index: number) => void;
  onImageModelChange: (modelId: string) => void;
  onVideoModelChange: (modelId: string) => void;
  onVideoDurationChange: (duration: number) => void;
  onVideoResolutionChange: (res: '480p' | '720p') => void;
  onPickVideoAsset: (type: 'frame' | 'reference') => void;
  onRemoveVideoFrame: (idx: number) => void;
  onRemoveVideoReference: (idx: number) => void;
  onProjectTitleChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onBack: () => void;
  onGenerate: () => void;
  onModeChange: (value: CreationMode) => void;
  onRemoveReference: () => void;
  onPickImageSource: () => void;
}) {
  const capabilityForMode = (mediaMode: CreationMode) => mediaMode === 'Фото' ? imageAvailable : mediaMode === 'Видео' ? videoAvailable : musicAvailable;
  const modeAvailable = capabilityForMode(mode);
  const unavailableMessage = mode === 'Музыка' ? MUSIC_UNAVAILABLE_MESSAGE : generationMessage;
  const selectedVideoModel = videoModels.find((model) => model.id === selectedVideoModelId);
  const selectedImageModelAvailable = imageModels.find((model) => model.id === selectedImageModelId)?.verificationStatus === 'tested';
  const canGenerate = modeAvailable
    && (mode !== 'Видео' || selectedVideoModel?.available === true)
    && (mode !== 'Фото' || selectedImageModelAvailable);
  const selectedImageModel = imageModels.find((model) => model.id === selectedImageModelId);
  let cost = mode === 'Фото'
    ? selectedImageModel?.qualityOptions?.[selectedOptionIndex]?.credits ?? selectedImageModel?.credits ?? 2
    : 3;
  if (mode === 'Видео') {
    const model = videoModels.find((m: VideoModel) => m.id === selectedVideoModelId);
    const option = model?.creditOptions.find((o: VideoCreditOption) => o.durationSeconds === videoDuration && o.resolution === videoResolution);
    cost = option ? option.credits : 3;
  }
  const creatorOptions = creatorOptionsByMode[mode];
  const displayedOptions: CreatorOption[] = mode === 'Фото' && selectedImageModelId === 'nano-banana-2'
    ? (selectedImageModel?.qualityOptions ?? []).map(({ label, quality }) => ({ label, settings: { quality } }))
    : creatorOptions;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <Header theme={theme} title={`Создать ${mode.toLowerCase()}`} onBack={onBack} onBell={() => undefined} />
      <View style={styles.pagePadding}><Text style={[styles.screenTitle, { color: theme.foreground }]}>{mode === 'Фото' ? 'Настройте результат' : mode === 'Видео' ? 'Добавьте движение' : 'Задайте настроение'}</Text><Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>{canGenerate ? 'Выберите параметры перед запуском генерации.' : unavailableMessage}</Text>
        <View style={[styles.modeRow, { backgroundColor: theme.card, borderColor: theme.border }]}>{(['Фото', 'Видео', 'Музыка'] as CreationMode[]).map((item) => <Pressable key={item} disabled={!capabilityForMode(item)} onPress={() => onModeChange(item)} style={[styles.modeButton, { backgroundColor: item === mode ? theme.primary : 'transparent', opacity: capabilityForMode(item) ? 1 : 0.55 }]}><Text style={[styles.modeButtonText, { color: item === mode ? theme.primaryForeground : theme.mutedForeground }]}>{item}</Text></Pressable>)}</View>
        {mode === 'Музыка' || (mode === 'Фото' && selectedImageModelId !== 'nano-banana-pro-4k') ? (
          <>
            <SectionTitle theme={theme} title={mode === 'Музыка' ? 'Жанр' : 'Качество'} />
            <View style={styles.optionRow}>{displayedOptions.map((option, index) => <Pressable key={option.label} testID={`image-quality-${option.label}`} disabled={!modeAvailable} onPress={() => onOptionChange(index)} style={[styles.option, { backgroundColor: index === selectedOptionIndex ? theme.secondaryForeground : theme.card, borderColor: index === selectedOptionIndex ? theme.secondaryForeground : theme.border, opacity: modeAvailable ? 1 : 0.55 }]}><Text style={[styles.optionText, { color: index === selectedOptionIndex ? theme.primaryForeground : theme.mutedForeground }]}>{option.label}</Text></Pressable>)}</View>
            {mode === 'Музыка' ? (
              <Pressable
                testID="music-instrumental-toggle"
                accessibilityRole="button"
                accessibilityState={{ selected: musicInstrumental }}
                disabled={!modeAvailable}
                onPress={() => onMusicInstrumentalChange(!musicInstrumental)}
                style={[styles.instrumentalToggle, { backgroundColor: theme.card, borderColor: theme.border, opacity: modeAvailable ? 1 : 0.55 }]}
              >
                <View style={styles.flexOne}>
                  <Text style={[styles.cardTitle, { color: theme.foreground }]}>Вокал</Text>
                  <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{musicInstrumental ? 'Инструментальная музыка' : 'Музыка с вокалом'}</Text>
                </View>
                <View style={[styles.instrumentalSwitch, { backgroundColor: musicInstrumental ? theme.tint : theme.input }]}>
                  <Feather name={musicInstrumental ? 'music' : 'mic'} size={14} color={theme.primaryForeground} />
                </View>
              </Pressable>
            ) : null}
          </>
        ) : null}

        {mode === 'Фото' ? (
          <>
            <SectionTitle theme={theme} title="Модель" caption={imageModels.length ? `${imageModels.length} вариантов · ${imageModels.filter((model) => model.verificationStatus === 'tested').length} доступна для запуска` : undefined} />
            {imageModelsLoading ? (
              <View style={[styles.modelState, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <ActivityIndicator size="small" color={theme.tint} />
                <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Загружаем каталог моделей…</Text>
              </View>
            ) : imageModelsError ? (
              <View style={[styles.modelState, { backgroundColor: theme.accent, borderColor: theme.border }]}>
                <Feather name="wifi-off" size={15} color={theme.tint} />
                <Text style={[styles.cardDetail, { color: theme.secondaryForeground }]}>Не удалось загрузить модели. Повторите позже.</Text>
              </View>
            ) : (
              <View style={styles.modelList}>
                {imageModels.map((model) => {
                  const selectedModel = model.id === selectedImageModelId;
                  const modelAvailable = model.verificationStatus === 'tested';
                  return (
                    <Pressable
                      key={model.id}
                      testID={`image-model-${model.id}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: selectedModel, disabled: !imageAvailable || !modelAvailable }}
                      disabled={!imageAvailable || !modelAvailable}
                      onPress={() => onImageModelChange(model.id)}
                      style={[
                        styles.modelOption,
                        {
                          backgroundColor: selectedModel ? theme.secondaryForeground : theme.card,
                          borderColor: selectedModel ? theme.secondaryForeground : theme.border,
                          opacity: imageAvailable && modelAvailable ? 1 : 0.55,
                        },
                      ]}
                    >
                      <View style={styles.flexOne}>
                        <Text style={[styles.modelName, { color: selectedModel ? theme.primaryForeground : theme.foreground }]}>{model.name}</Text>
                        <Text style={[styles.modelDetail, { color: selectedModel ? theme.primaryForeground : theme.mutedForeground }]}>{model.role} · {model.verificationStatus === 'tested' ? `${model.qualityOptions ? 'от ' : ''}${model.credits ?? 2} кр. · Проверена` : model.verificationStatus === 'unavailable' ? 'Недоступна: не прошла проверку API' : 'Ожидает проверки: запуск пока недоступен'}</Text>
                      </View>
                      <Feather name={selectedModel ? 'check-circle' : 'circle'} size={18} color={selectedModel ? theme.primaryForeground : theme.mutedForeground} />
                    </Pressable>
                  );
                })}
              </View>
            )}
            {selectedImageModelId === 'gpt-image-2' && (
              <CreatorImageSettings
                theme={theme}
                modeAvailable={imageAvailable}
                imageSize={imageSize}
                imageBackground={imageBackground}
                imageOutputFormat={imageOutputFormat}
                imageOutputCompression={imageOutputCompression}
                imageModeration={imageModeration}
                onImageSizeChange={onImageSizeChange}
                onImageBackgroundChange={onImageBackgroundChange}
                onImageOutputFormatChange={onImageOutputFormatChange}
                onImageOutputCompressionChange={onImageOutputCompressionChange}
                onImageModerationChange={onImageModerationChange}
              />
            )}
            {selectedImageModelId === 'nano-banana-pro-4k' && (
              <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>
                Результат 4096×4096. Для правки прикрепите JPG, PNG или WebP до 20 МБ; размер, прозрачность и уровни качества не настраиваются.
              </Text>
            )}
            {selectedImageModelId === 'nano-banana-2' && (
              <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>
                1K · 3 кр. / 2K · 4 кр. / 4K · 6 кр. Для правки прикрепите JPG, PNG или WebP до 20 МБ.
              </Text>
            )}
          </>
        ) : null}
        {mode === 'Видео' ? (
          <CreatorVideoSettings
            theme={theme}
            videoModels={videoModels}
            selectedVideoModelId={selectedVideoModelId}
            videoDuration={videoDuration}
            videoResolution={videoResolution}
            videoFrames={videoFrames}
            videoReferences={videoReferences}
            modeAvailable={videoAvailable}
            onModelChange={onVideoModelChange}
            onDurationChange={onVideoDurationChange}
            onResolutionChange={onVideoResolutionChange}
            onPickVideoAsset={onPickVideoAsset}
            onRemoveFrame={onRemoveVideoFrame}
            onRemoveReference={onRemoveVideoReference}
            sourceReference={reference}
            onRemoveSourceReference={onRemoveReference}
          />
        ) : null}
        <SectionTitle theme={theme} title="Название проекта" />
        <TextInput testID="project-title" value={projectTitle} onChangeText={onProjectTitleChange} maxLength={120} style={[styles.projectInput, { backgroundColor: theme.elevated, borderColor: theme.input, color: theme.foreground }]} placeholder="Например, Образ для кампании" placeholderTextColor={theme.mutedForeground} />
        {mode === 'Фото' && !reference && imageModels.find((model) => model.id === selectedImageModelId)?.supportsSourceImage ? (
          <Pressable testID="creator-add-image" accessibilityRole="button" onPress={onPickImageSource} style={[styles.creatorReference, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Feather name="image" size={18} color={theme.tint} />
            <Text style={[styles.cardDetail, { color: theme.foreground }]}>Прикрепить фото для редактирования · JPG, PNG, WebP до 20 МБ</Text>
          </Pressable>
        ) : null}
        {reference && mode !== 'Видео' ? <View testID="creator-reference" style={[styles.creatorReference, { backgroundColor: theme.card, borderColor: theme.border }]}>{reference.asset.contentType.startsWith('image/') ? <Image source={{ uri: reference.previewUri }} style={styles.creatorReferenceImage} /> : <View style={[styles.creatorReferenceVideo, { backgroundColor: theme.accent }]}><Feather name="film" size={17} color={theme.tint} /></View>}<View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>{mode === 'Музыка' ? 'Удалите референс для Suno' : 'Референс прикреплён'}</Text><Text numberOfLines={1} style={[styles.cardDetail, { color: theme.mutedForeground }]}>{reference.asset.originalName}</Text></View><Pressable testID="creator-remove-reference" accessibilityRole="button" accessibilityLabel="Удалить референс" onPress={onRemoveReference} style={styles.chatReferenceRemove}><Feather name="x" size={17} color={theme.tint} /></Pressable></View> : null}
        <SectionTitle theme={theme} title={mode === 'Музыка' ? 'Бриф для трека' : 'Промпт'} />
        <TextInput testID="generation-prompt" value={prompt} onChangeText={onPromptChange} multiline style={[styles.textInput, { backgroundColor: theme.elevated, borderColor: theme.input, color: theme.foreground }]} placeholderTextColor={theme.mutedForeground} />
        <View style={[styles.creditNotice, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="credit-card" size={15} color={theme.success} /><BalanceReadout theme={theme} credits={credits} error={creditError} onRetry={onRetryCredits} /></View>
        <Pressable testID="generate-button" disabled={generating || !canGenerate || credits === null} onPress={onGenerate} style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: generating || !canGenerate || credits === null ? 0.5 : 1 }]}>{generating ? <ActivityIndicator color={theme.primaryForeground} /> : <Feather name="clock" size={16} color={theme.primaryForeground} />}<Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>{generating ? 'Создаём…' : canGenerate ? `Создать · ${cost} кредита` : mode === 'Музыка' ? 'Временно недоступна' : 'Генерации скоро'}</Text></Pressable>
      </View>
    </ScrollView>
  );
}

function ProfileScreen({
  theme,
  credits,
  creditError,
  onRetryCredits,
  user,
  projects,
  generations,
  assets,
  creditEntries,
  creditHistoryStatus,
  profileTab,
  isDark,
  avatarUrl,
  onToggleTheme,
  onProfileTabChange,
  onToast,
  onDeleteAsset,
  onRemoveBackground,
  onViewCutout,
  cutoutPendingId,
  onDeleteAccount,
  onSignOut,
}: {
  theme: Theme;
  credits: number | null;
  creditError: boolean;
  onRetryCredits: () => void;
  user?: User;
  projects: Project[];
  generations: GenerationJob[];
  assets: Asset[];
  creditEntries: CreditEntry[];
  creditHistoryStatus: 'loading' | 'error' | 'ready';
  profileTab: 'Все' | 'Проекты' | 'Генерации';
  isDark: boolean;
  avatarUrl?: string;
  onToggleTheme: () => void;
  onProfileTabChange: (value: 'Все' | 'Проекты' | 'Генерации') => void;
  onToast: (message: string) => void;
  onDeleteAsset: (asset: Asset) => void;
  onRemoveBackground: (asset: Asset) => void;
  onViewCutout: (asset: Asset) => void;
  cutoutPendingId: string | null;
  onDeleteAccount: () => void;
  onSignOut: () => Promise<void>;
}) {
  const displayName = user?.displayName || 'Ваш профиль';
  const handle = user ? `@${displayName.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '').slice(0, 24)}` : '';
  const [settingsOpen, setSettingsOpen] = useState(false);
  const profileItems = profileTab === 'Проекты'
    ? projects.map((project) => ({ id: project.id, name: project.title }))
    : profileTab === 'Генерации'
      ? generations.map((generation) => ({ id: generation.id, name: generation.prompt }))
      : [
          ...projects.map((project) => ({ id: project.id, name: project.title })),
          ...generations.map((generation) => ({ id: generation.id, name: generation.prompt })),
        ];
  return (
    <KeyboardAwareScrollViewCompat showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} bottomOffset={70}>
      <View style={styles.profileHeader}><Text style={[styles.headerTitle, { color: theme.foreground }]}>Профиль</Text><View style={styles.profileActions}><Pressable onPress={onToggleTheme} accessibilityLabel="Сменить тему" style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name={isDark ? 'sun' : 'moon'} size={16} color={theme.foreground} /></Pressable><Pressable onPress={() => setSettingsOpen((value) => !value)} style={[styles.settingsButton, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.settingsText, { color: theme.foreground }]}>Настройки</Text></Pressable></View></View>
      <View style={styles.pagePadding}><View style={[styles.planCard, { backgroundColor: theme.card, borderColor: theme.border }]}><View><Text style={[styles.cardTitle, { color: theme.foreground }]}>Free Studio</Text><BalanceReadout theme={theme} credits={credits} error={creditError} onRetry={onRetryCredits} /></View><View style={[styles.planTrack, { backgroundColor: theme.input }]}>{credits !== null ? <View style={[styles.planValue, { backgroundColor: theme.tint, width: `${Math.max(0, Math.min(credits, STARTING_CREDITS)) / STARTING_CREDITS * 100}%` }]} /> : null}</View></View>
        <View style={styles.profileIdentity}><LinearGradient colors={[theme.primary, theme.success]} style={styles.avatar}>{avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.avatarImage} /> : <Image source={meduhaMark} style={[styles.avatarMark, { tintColor: theme.primaryForeground }]} resizeMode="contain" />}</LinearGradient><View style={styles.flexOne}><Text style={[styles.profileName, { color: theme.foreground }]}>{displayName}</Text><Text style={[styles.profileHandle, { color: theme.mutedForeground }]}>{handle} · креатор</Text><Text style={[styles.profileBio, { color: theme.secondaryForeground }]}>Кинематографичные истории и движение.</Text></View></View>
        <View style={styles.metrics}><Text style={[styles.metric, { color: theme.mutedForeground }]}><Text style={[styles.metricNumber, { color: theme.foreground }]}>{projects.length} </Text>проектов</Text><Text style={[styles.metric, { color: theme.mutedForeground }]}><Text style={[styles.metricNumber, { color: theme.foreground }]}>{generations.length} </Text>генераций</Text></View>
        <View style={[styles.statRow, { backgroundColor: theme.border }]}>{[['Free', 'План'], [credits === null ? '—' : String(credits), 'Кредиты']].map(([value, label]) => <View key={label} style={[styles.stat, { backgroundColor: theme.card }]}><Text style={[styles.statValue, { color: theme.foreground }]}>{value}</Text><Text style={[styles.statLabel, { color: theme.mutedForeground }]}>{label}</Text></View>)}</View>
        <Pressable onPress={() => onToast('Редактирование профиля появится в следующем обновлении')} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Редактировать профиль</Text></Pressable>
        {settingsOpen ? <View style={[styles.settingsPanel, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.settingsTitle, { color: theme.foreground }]}>Настройки</Text><View style={styles.settingRow}><View><Text style={[styles.cardTitle, { color: theme.foreground }]}>Оформление</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{isDark ? 'Тёмная тема' : 'Светлая тема'}</Text></View><Pressable onPress={onToggleTheme} style={[styles.settingAction, { backgroundColor: theme.secondary }]}><Text style={[styles.settingsText, { color: theme.secondaryForeground }]}>Изменить</Text></Pressable></View></View> : null}
        <SectionTitle theme={theme} title="Журнал кредитов" caption="Операции из вашего баланса." />
        {creditHistoryStatus !== 'ready' ? <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{creditHistoryStatus === 'loading' ? 'Загружаем историю кредитов…' : 'Не удалось загрузить историю кредитов.'}</Text> : creditEntries.length === 0 ? <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Операций пока нет.</Text> : <View style={[styles.ledgerCard, { backgroundColor: theme.card, borderColor: theme.border }]}>{creditEntries.slice(0, 5).map((entry) => <View key={entry.id} style={[styles.ledgerRow, { borderBottomColor: theme.border }]}><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>{creditReasonLabel(entry.reason)}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{new Date(entry.createdAt).toLocaleDateString('ru-RU')}</Text></View><Text style={[styles.ledgerAmount, { color: entry.amount >= 0 ? theme.success : theme.tint }]}>{entry.amount >= 0 ? '+' : ''}{entry.amount}</Text></View>)}</View>}
        <SectionTitle theme={theme} title="Исходные материалы" caption="Удаление очищает файл из хранилища." />
        {assets.length === 0 ? <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Загруженных исходников пока нет.</Text> : <View style={styles.assetList}>{assets.map((asset) => <View key={asset.id} style={[styles.assetCard, { backgroundColor: theme.card, borderColor: theme.border }]}><View style={[styles.assetIcon, { backgroundColor: theme.accent }]}><Feather name={asset.kind === 'video' ? 'film' : asset.kind === 'audio' ? 'music' : 'image'} size={15} color={theme.tint} /></View><View style={styles.flexOne}><Text numberOfLines={1} style={[styles.cardTitle, { color: theme.foreground }]}>{asset.originalName}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{cutoutPendingId === asset.id ? 'Удаляем фон…' : asset.kind === 'background-cutout' ? 'PNG · прозрачный фон' : asset.status === 'ready' ? 'Сохранён в профиле' : 'Загружается'}</Text>{asset.status === 'ready' && asset.kind === 'image' && Number(asset.sizeBytes) <= 10 * 1024 * 1024 ? <Pressable testID={`remove-background-${asset.id}`} accessibilityRole="button" disabled={cutoutPendingId !== null} onPress={() => onRemoveBackground(asset)}><Text style={[styles.cardDetail, { color: theme.tint }]}>Удалить фон · Bria RMBG</Text></Pressable> : asset.kind === 'background-cutout' ? <Pressable testID={`view-cutout-${asset.id}`} accessibilityRole="button" onPress={() => onViewCutout(asset)}><Text style={[styles.cardDetail, { color: theme.tint }]}>Посмотреть PNG</Text></Pressable> : null}</View>{cutoutPendingId === asset.id ? <ActivityIndicator color={theme.tint} /> : null}<Pressable testID={`delete-asset-${asset.id}`} onPress={() => onDeleteAsset(asset)} accessibilityLabel={`Удалить ${asset.originalName}`} style={[styles.deleteAssetButton, { borderColor: theme.border }]}><Feather name="trash-2" size={15} color={theme.tint} /></Pressable></View>)}</View>}
        <SectionTitle theme={theme} title="Поддержка и данные" caption="Документы и управление личными данными." />
        <View style={styles.legalLinks}>
          <Pressable testID="privacy-link" onPress={() => { void Linking.openURL(runtimeConfig.privacyUrl); }} style={[styles.legalLink, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="shield" size={16} color={theme.tint} /><Text style={[styles.cardTitle, { color: theme.foreground }]}>Политика конфиденциальности</Text><Feather name="external-link" size={14} color={theme.mutedForeground} /></Pressable>
          <Pressable testID="terms-link" onPress={() => { void Linking.openURL(runtimeConfig.termsUrl); }} style={[styles.legalLink, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="file-text" size={16} color={theme.tint} /><Text style={[styles.cardTitle, { color: theme.foreground }]}>Условия использования</Text><Feather name="external-link" size={14} color={theme.mutedForeground} /></Pressable>
          <Pressable testID="support-link" onPress={() => { void Linking.openURL(runtimeConfig.supportUrl); }} style={[styles.legalLink, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="help-circle" size={16} color={theme.tint} /><Text style={[styles.cardTitle, { color: theme.foreground }]}>Связаться с поддержкой</Text><Feather name="external-link" size={14} color={theme.mutedForeground} /></Pressable>
          <Pressable testID="delete-account" onPress={onDeleteAccount} style={[styles.legalLink, { backgroundColor: theme.accent, borderColor: theme.border }]}><Feather name="trash-2" size={16} color={theme.tint} /><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>Запросить удаление аккаунта</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Поддержка подтвердит запрос и удалит данные.</Text></View></Pressable>
        </View>
        <View style={[styles.profileTabs, { backgroundColor: theme.card, borderColor: theme.border }]}>{(['Все', 'Проекты', 'Генерации'] as const).map((item) => <Pressable key={item} onPress={() => onProfileTabChange(item)} style={[styles.profileTab, { backgroundColor: profileTab === item ? theme.primaryForeground : 'transparent' }]}><Text style={[styles.profileTabText, { color: profileTab === item ? theme.secondaryForeground : theme.mutedForeground }]}>{item}</Text></Pressable>)}</View>
        {profileItems.length === 0 ? <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.stateTitle, { color: theme.foreground }]}>Здесь появятся ваши работы</Text><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Создайте проект или первую генерацию в Studio.</Text></View> : <View style={styles.profileGrid}>{profileItems.map((item, index) => <View key={item.id} style={styles.profileArtwork}><Art theme={theme} index={index} style={styles.profileArt} /><LinearGradient colors={['transparent', theme.background]} style={styles.profileOverlay} /><Text numberOfLines={2} style={[styles.profileArtworkName, { color: theme.primaryForeground }]}>{item.name}</Text></View>)}</View>}
        <Pressable testID="sign-out" onPress={onSignOut} style={[styles.signOutButton, { borderColor: theme.border }]}><Feather name="log-out" size={15} color={theme.tint} /><Text style={[styles.signOutText, { color: theme.tint }]}>Выйти из аккаунта</Text></Pressable>
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

function BottomNav({ theme, active, bottom, onNavigate, onCreate }: { theme: Theme; active: AppScreen; bottom: number; onNavigate: (screen: AppScreen) => void; onCreate: () => void }) {
  const items: { id: AppScreen; label: string; icon: keyof typeof Feather.glyphMap }[] = [
    { id: 'feed', label: 'Лента', icon: 'rss' },
    { id: 'chat', label: 'ИИ-чат', icon: 'message-circle' },
    { id: 'studio', label: 'Студия', icon: 'star' },
    { id: 'profile', label: 'Профиль', icon: 'user' },
  ];
  return (
    <View style={[styles.bottomNav, { bottom: bottom + BOTTOM_NAV_BOTTOM_OFFSET, backgroundColor: theme.card, borderColor: theme.border }]}>
      {items.slice(0, 2).map((item) => <NavItem key={item.id} item={item} theme={theme} active={active === item.id} onPress={() => onNavigate(item.id)} />)}
      <Pressable testID="open-quick-create" onPress={onCreate} style={[styles.plusButton, { backgroundColor: theme.primary }]}><Feather name="plus" size={22} color={theme.primaryForeground} /></Pressable>
      {items.slice(2).map((item) => <NavItem key={item.id} item={item} theme={theme} active={active === item.id} onPress={() => onNavigate(item.id)} />)}
    </View>
  );
}

function NavItem({ item, theme, active, onPress }: { item: { id: AppScreen; label: string; icon: keyof typeof Feather.glyphMap }; theme: Theme; active: boolean; onPress: () => void }) {
  const color = active ? theme.tint : theme.mutedForeground;
  return <Pressable testID={`nav-${item.id}`} onPress={onPress} style={styles.navItem}><Feather name={item.icon} size={17} color={color} /><Text style={[styles.navLabel, { color }]}>{item.label}</Text></Pressable>;
}

function QuickCreateSheet({ theme, visible, imageAvailable, videoAvailable, musicAvailable, generationMessage, onClose, onChoose }: {
  theme: Theme;
  visible: boolean;
  imageAvailable: boolean;
  videoAvailable: boolean;
  musicAvailable: boolean;
  generationMessage: string;
  onClose: () => void;
  onChoose: (mode: CreationMode) => void;
}) {
  const capabilityForMode = (mode: CreationMode) => mode === 'Фото' ? imageAvailable : mode === 'Видео' ? videoAvailable : musicAvailable;
  const options: { name: CreationMode; detail: string; icon: keyof typeof Feather.glyphMap }[] = [
    { name: 'Фото', detail: imageAvailable ? 'Модель, качество и несколько вариантов' : generationMessage, icon: 'image' },
    { name: 'Видео', detail: videoAvailable ? 'Текст или изображение в движение' : generationMessage, icon: 'film' },
    { name: 'Музыка', detail: musicAvailable ? 'Выберите жанр и настроение трека' : MUSIC_UNAVAILABLE_MESSAGE, icon: 'music' },
  ];
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}><Pressable style={[styles.sheetBackdrop, { backgroundColor: theme.overlay }]} onPress={onClose}><Pressable onPress={(event) => event.stopPropagation()} style={[styles.sheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}><View style={[styles.sheetHandle, { backgroundColor: theme.input }]} /><View style={styles.sheetHeading}><View><Text style={[styles.greeting, { color: theme.tint }]}>Быстрая генерация</Text><Text style={[styles.sheetTitle, { color: theme.foreground }]}>Что создаём?</Text></View><Pressable onPress={onClose} accessibilityLabel="Закрыть"><Feather name="x" size={20} color={theme.foreground} /></Pressable></View>{options.map((item) => {
    const available = capabilityForMode(item.name);
    return <Pressable key={item.name} disabled={!available} accessibilityState={{ disabled: !available }} onPress={() => onChoose(item.name)} style={[styles.sheetOption, { backgroundColor: theme.card, borderColor: theme.border, opacity: available ? 1 : 0.6 }]}><View style={[styles.sheetIcon, { backgroundColor: theme.accent }]}><Feather name={item.icon} size={17} color={theme.tint} /></View><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>{item.name}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{item.detail}</Text></View>{available ? <Feather name="chevron-right" size={17} color={theme.tint} /> : null}</Pressable>;
  })}</Pressable></Pressable></Modal>;
}

function AuthFirstSheet({
  theme,
  visible,
  onClose,
  onSignUp,
  onSignIn,
}: {
  theme: Theme;
  visible: boolean;
  onClose: () => void;
  onSignUp: () => void;
  onSignIn: () => void;
}) {
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.sheetBackdrop, { backgroundColor: theme.overlay }]} onPress={onClose}>
        <Pressable testID="auth-first-sheet" accessibilityViewIsModal onPress={(event) => event.stopPropagation()} style={[styles.authFirstSheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}>
          <View style={[styles.sheetHandle, { backgroundColor: theme.input }]} />
          <Pressable testID="close-auth-first" accessibilityLabel="Закрыть предложение регистрации" onPress={onClose} style={styles.authFirstClose}>
            <Feather name="x" size={19} color={theme.foreground} />
          </Pressable>
          <Text style={[styles.authFirstTitle, { color: theme.foreground }]}>Сначала создадим бесплатный аккаунт</Text>
          <Text style={[styles.authFirstText, { color: theme.mutedForeground }]}>Он сохранит вашу идею, референсы и {STARTING_CREDITS} стартовых кредитов для будущих запусков.</Text>
          <View style={[styles.authFirstBenefits, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.authFirstBenefitRow}>
              <View style={[styles.authFirstBenefitIcon, { backgroundColor: theme.accent }]}>
                <Feather name="check" size={13} color={theme.tint} />
              </View>
              <Text style={[styles.authFirstBenefitText, { color: theme.foreground }]}>+{STARTING_CREDITS} кредитов сразу после регистрации</Text>
            </View>
            <View style={styles.authFirstBenefitRow}>
              <View style={[styles.authFirstBenefitIcon, { backgroundColor: theme.accent }]}>
                <Feather name="bookmark" size={13} color={theme.tint} />
              </View>
              <Text style={[styles.authFirstBenefitText, { color: theme.foreground }]}>Идеи и референсы останутся с вами</Text>
            </View>
          </View>
          <Pressable testID="auth-first-sign-up" accessibilityRole="button" onPress={onSignUp} style={[styles.authFirstPrimary, { backgroundColor: theme.primary }]}>
            <Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Зарегистрироваться</Text>
            <Feather name="arrow-right" size={16} color={theme.primaryForeground} />
          </Pressable>
          <Pressable testID="auth-first-sign-in" accessibilityRole="button" onPress={onSignIn} style={[styles.authFirstSecondary, { backgroundColor: theme.secondary, borderColor: theme.border }]}>
            <Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Войти</Text>
          </Pressable>
          <Text style={[styles.authFirstFinePrint, { color: theme.mutedForeground }]}>Без оплаты и выбора тарифа на этом шаге.</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
function DeleteAssetSheet({
  theme,
  asset,
  deleting,
  onCancel,
  onConfirm,
}: {
  theme: Theme;
  asset: Asset | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal transparent visible={Boolean(asset)} animationType="fade" onRequestClose={onCancel}>
      <Pressable style={[styles.sheetBackdrop, { backgroundColor: theme.overlay }]} onPress={deleting ? undefined : onCancel}>
        <Pressable onPress={(event) => event.stopPropagation()} style={[styles.confirmSheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}>
          <View style={[styles.sheetHandle, { backgroundColor: theme.input }]} />
          <View style={[styles.confirmIcon, { backgroundColor: theme.accent }]}><Feather name="trash-2" size={19} color={theme.tint} /></View>
          <Text style={[styles.confirmTitle, { color: theme.foreground }]}>Удалить исходник?</Text>
          <Text style={[styles.confirmText, { color: theme.mutedForeground }]}>«{asset?.originalName}» будет удалён из хранилища без возможности восстановления.</Text>
          <View style={styles.confirmActions}>
            <Pressable testID="cancel-delete-asset" disabled={deleting} onPress={onCancel} style={[styles.confirmCancel, { backgroundColor: theme.secondary }]}><Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Отмена</Text></Pressable>
            <Pressable testID="confirm-delete-asset" disabled={deleting} onPress={onConfirm} style={[styles.confirmDelete, { backgroundColor: theme.primary, opacity: deleting ? 0.68 : 1 }]}>{deleting ? <ActivityIndicator color={theme.primaryForeground} /> : <Text style={[styles.secondaryButtonText, { color: theme.primaryForeground }]}>Удалить</Text>}</Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const mainStyles = StyleSheet.create({
  videoSettings: { gap: 16, marginTop: -8 },
  modelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  durationScroll: { gap: 8 },
  durationChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  referenceContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  advancedReference: { width: 72, height: 72, borderRadius: 8, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  advancedReferenceImage: { width: '100%', height: '100%' },
  removeRefButton: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  refLabel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)', color: 'white', fontSize: 10, textAlign: 'center', paddingVertical: 2 },
  addRefCard: { width: 72, height: 72, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  addRefText: { fontSize: 10, textAlign: 'center' },
  costBox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  costText: { fontSize: 14, fontWeight: '500' },
  modelCard: { minHeight: 58, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, borderWidth: 1 },

  app: { flex: 1 },
  content: { flex: 1 },
  serviceBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  serviceBannerText: { flex: 1, fontSize: typography.micro, lineHeight: 15, fontFamily: 'Inter_500Medium' },
  videoContainer: { overflow: 'hidden' },
  scrollContent: { paddingBottom: 180 },
  pagePadding: { paddingHorizontal: 20 },
  header: { height: 64, paddingHorizontal: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1 },
  headerTitle: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 8, gap: 12 },
  heroCopy: { flex: 1, minWidth: 0, maxWidth: 230 },
  greeting: { fontSize: typography.caption, fontFamily: 'Inter_500Medium' },
  heroTitle: { marginTop: 9, fontSize: typography.display, lineHeight: 33, letterSpacing: -1.2, fontFamily: 'Inter_700Bold' },
  heroBody: { marginTop: 9, fontSize: typography.body, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditCard: { marginTop: 2, minWidth: 100, paddingHorizontal: 10, paddingVertical: 10, borderWidth: 1, borderRadius: 17, alignItems: 'flex-end' },
  creditLabel: { fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  creditValue: { marginTop: 4, fontSize: typography.metric, fontFamily: 'Inter_700Bold' },
  creditUnit: { fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  highlightCreditCard: { minWidth: 104, paddingHorizontal: 9, paddingTop: 8, paddingBottom: 9, alignItems: 'flex-start' },
  rewardToken: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  rewardNumber: { fontSize: 25, lineHeight: 27, letterSpacing: -1.5, fontFamily: 'Inter_700Bold' },
  rewardUnit: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  rewardCondition: { marginTop: 5, fontSize: 9, lineHeight: 12, fontFamily: 'Inter_500Medium' },
  sectionHeader: { marginTop: 25, marginBottom: 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionTitle: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  sectionCaption: { marginTop: 4, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  sectionAction: { fontSize: typography.caption, fontFamily: 'Inter_600SemiBold' },
  creationGrid: { flexDirection: 'row', gap: 8 },
  creationCard: { flex: 1, minHeight: 126, overflow: 'hidden', borderWidth: 1, borderRadius: 17 },
  cardTitle: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  cardDetail: { marginTop: 4, fontSize: typography.micro, lineHeight: 13, fontFamily: 'Inter_400Regular' },
  badge: { position: 'absolute', top: 9, left: 9, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  templateMosaic: { flexDirection: 'row', gap: 8 },
  templateColumn: { flex: 1, gap: 8 },
  templateCarouselContent: { gap: 8, paddingRight: 20 },
  mosaicTemplate: { position: 'relative', overflow: 'hidden', borderRadius: 16 },
  mosaicCaption: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  mosaicName: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  mosaicMeta: { marginTop: 3, fontSize: typography.micro, fontFamily: 'Inter_500Medium' },
  campaignCard: { marginTop: 24, padding: 15, borderRadius: 20, borderWidth: 1 },
  campaignTop: { flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  campaignTitle: { marginTop: 4, fontSize: typography.titleSmall, lineHeight: 21, fontFamily: 'Inter_600SemiBold' },
  campaignDetail: { marginTop: 5, fontSize: typography.micro, lineHeight: 15, fontFamily: 'Inter_400Regular' },
  roundIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  progressTrack: { marginTop: 15, height: 6, overflow: 'hidden', borderRadius: 6 },
  progressValue: { width: '58%', height: '100%', borderRadius: 6 },
  latestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderWidth: 1, borderRadius: 16 },
  latestArt: { width: 56, height: 56, borderRadius: 12 },
  flexOne: { flex: 1 },
  artwork: { overflow: 'hidden', justifyContent: 'flex-end' },
  mediaArtwork: { overflow: 'hidden', backgroundColor: colors.dark.card },
  artRing: { position: 'absolute', right: -13, top: 14, width: 62, height: 62, borderRadius: 31, borderWidth: 9 },
  artShape: { position: 'absolute', left: 35, bottom: -15, width: 38, height: 76, borderTopLeftRadius: 28, borderTopRightRadius: 28, transform: [{ rotate: '-14deg' }] },
  featuredCard: { overflow: 'hidden', borderRadius: 19 },
  featuredVisual: { position: 'relative', height: 210, overflow: 'hidden', justifyContent: 'flex-end' },
  featuredCopy: { padding: 16 },
  featuredEyebrow: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold', letterSpacing: 1 },
  featuredTitle: { marginTop: 6, fontSize: typography.titleMedium, lineHeight: 25, fontFamily: 'Inter_700Bold', letterSpacing: -0.7 },
  feedCreateGrid: { flexDirection: 'row', gap: 7 },
  feedCreateCard: { flex: 1, minHeight: 126, overflow: 'hidden', borderWidth: 1, borderRadius: 14 },
  feedCreateArtwork: { position: 'absolute', width: '100%', height: '100%' },
  feedCreateContent: { flex: 1, justifyContent: 'space-between', padding: 10 },
  feedCreateIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(8, 9, 9, 0.52)' },
  feedCreateTitle: { color: '#FFFFFF' },
  feedCreateDetail: { color: 'rgba(255, 255, 255, 0.72)' },
  feedWorkList: { marginTop: 2, gap: 9 },
  feedWorkCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 15, borderWidth: 1 },
  feedWorkArt: { width: 58, height: 58, borderRadius: 11 },
  screenTitle: { marginTop: 10, fontSize: typography.titleLarge, lineHeight: 33, letterSpacing: -1, fontFamily: 'Inter_700Bold' },
  screenSubtitle: { marginTop: 8, fontSize: typography.body, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  historyList: { marginTop: 24, gap: 10 },
  historyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderRadius: 17, borderWidth: 1 },
  historyArt: { width: 62, height: 62, borderRadius: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  stateCard: { alignItems: 'center', marginTop: 24, padding: 22, borderRadius: 17, borderWidth: 1 },
  compactStateCard: { alignItems: 'center', gap: 6, marginTop: 2, padding: 17, borderRadius: 15, borderWidth: 1 },
  stateTitle: { marginTop: 10, fontSize: typography.body, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  stateText: { marginTop: 7, fontSize: typography.caption, lineHeight: 17, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  tabRow: { marginTop: 22, gap: 8, paddingBottom: 17 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  storyRow: { marginTop: 11, gap: 11 },
  story: { width: 103 },
  storyArt: { height: 130, borderRadius: 17 },
  storyName: { marginTop: 7, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  reviewCard: { marginTop: 23, padding: 16, borderRadius: 20, borderWidth: 1 },
  secondaryButton: { alignSelf: 'flex-start', marginTop: 14, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  secondaryButtonText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  detailVisual: { position: 'relative', height: 448, marginTop: 22, overflow: 'hidden', borderRadius: 23 },
  detailBadge: { position: 'absolute', top: 12, left: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  uploadCard: { flexDirection: 'row', gap: 12, padding: 11, alignItems: 'center', borderRadius: 16, borderWidth: 1 },
  uploadThumb: { width: 74, height: 74, overflow: 'hidden', borderRadius: 12 },
  uploadImage: { borderRadius: 12 },
  promptCard: { padding: 14, borderRadius: 16, borderWidth: 1 },
  promptText: { fontSize: typography.body, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  modeRow: { flexDirection: 'row', gap: 4, marginTop: 23, padding: 4, borderRadius: 20, borderWidth: 1 },
  modeButton: { flex: 1, minHeight: 37, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16 },
  modeButtonText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  option: { flexGrow: 0, flexShrink: 0, alignItems: 'center', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  optionText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  instrumentalToggle: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 14, borderWidth: 1 },
  instrumentalSwitch: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  audioControl: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 8 },
  musicVariantHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  audioPlayButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  audioTrack: { height: 4, overflow: 'hidden', borderRadius: 3 },
  audioProgress: { height: '100%', borderRadius: 3 },
  audioTime: { marginTop: 3, fontSize: 10, fontFamily: 'Inter_400Regular' },
  audioError: { marginTop: 3, fontSize: 10, lineHeight: 13, fontFamily: 'Inter_500Medium' },
  modelList: { gap: 8 },
  modelOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, borderWidth: 1 },
  modelState: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 15, borderWidth: 1 },
  modelName: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  modelDetail: { marginTop: 3, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  projectInput: { minHeight: 46, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, fontSize: typography.body, fontFamily: 'Inter_400Regular' },
  textInput: { minHeight: 112, padding: 13, borderRadius: 16, borderWidth: 1, textAlignVertical: 'top', fontSize: typography.body, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 11, borderRadius: 13, borderWidth: 1 },
  creditNoticeText: { fontSize: typography.micro, fontFamily: 'Inter_500Medium' },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, marginTop: 21, borderRadius: 16 },
  primaryButtonText: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  profileHeader: { height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileActions: { flexDirection: 'row', gap: 8 },
  settingsButton: { paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 },
  settingsText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  planCard: { padding: 14, borderRadius: 16, borderWidth: 1 },
  planButton: { position: 'absolute', right: 14, top: 14, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 9 },
  planButtonText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  planTrack: { height: 6, marginTop: 13, overflow: 'hidden', borderRadius: 6 },
  planValue: { height: '100%', borderRadius: 6 },
  profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26 },
  avatar: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 34 },
  avatarMark: { width: 42, height: 42 },
  avatarImage: { width: 68, height: 68, borderRadius: 34 },
  profileName: { fontSize: typography.titleMedium, fontFamily: 'Inter_700Bold' },
  profileNameInput: { minHeight: 38, paddingHorizontal: 9, borderWidth: 1, borderRadius: 10, fontSize: typography.titleSmall, fontFamily: 'Inter_600SemiBold' },
  profileHandle: { marginTop: 4, fontSize: typography.caption, fontFamily: 'Inter_400Regular' },
  profileBio: { marginTop: 8, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  metrics: { flexDirection: 'row', gap: 18, marginTop: 18 },
  metric: { fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  metricNumber: { fontSize: typography.bodyLarge, fontFamily: 'Inter_700Bold' },
  statRow: { flexDirection: 'row', gap: 1, marginTop: 19, overflow: 'hidden', borderRadius: 14 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  statValue: { fontSize: typography.bodyLarge, fontFamily: 'Inter_700Bold' },
  statLabel: { marginTop: 4, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  profileTabs: { flexDirection: 'row', gap: 3, marginTop: 23, padding: 4, borderRadius: 14, borderWidth: 1 },
  profileTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },
  profileTabText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  profileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 14 },
  profileArtwork: { position: 'relative', width: '48.9%', height: 160, overflow: 'hidden', borderRadius: 13 },
  profileArt: { width: '100%', height: '100%' },
  profileOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 },
  profileArtworkName: { position: 'absolute', left: 10, right: 10, bottom: 10, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  editRow: { flexDirection: 'row', gap: 9, marginTop: 21 },
  editCancel: { flex: 0.7, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 16 },
  editCancelText: { fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  editSave: { flex: 1.3, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  settingsPanel: { marginTop: 20, padding: 15, borderWidth: 1, borderRadius: 18, gap: 14 },
  settingsTitle: { fontSize: typography.bodyLarge, fontFamily: 'Inter_700Bold' },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingAction: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  ledgerCard: { overflow: 'hidden', borderWidth: 1, borderRadius: 15 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  ledgerAmount: { fontSize: typography.body, fontFamily: 'Inter_700Bold' },
  assetList: { gap: 8 },
  assetCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderWidth: 1, borderRadius: 15 },
  assetIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  deleteAssetButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10 },
  cutoutModalBackdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  cutoutModalContent: { borderWidth: 1, borderRadius: 18, padding: 20, gap: 12 },
  cutoutCompare: { borderRadius: 12, padding: 8 },
  cutoutImage: { width: '100%', height: 170 },
  legalLinks: { gap: 8, marginTop: 3 },
  legalLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 14 },
  signOutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, paddingVertical: 13, borderRadius: 14, borderWidth: 1 },
  signOutText: { fontSize: typography.caption, fontFamily: 'Inter_600SemiBold' },
  bottomNav: { position: 'absolute', left: 16, right: 16, height: BOTTOM_NAV_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, borderRadius: 32, borderWidth: 1 },
  navItem: { width: 58, alignItems: 'center', gap: 4 },
  navLabel: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  plusButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  toast: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20 },
  toastText: { fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  pricingSheet: { maxHeight: '88%', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  confirmSheet: { marginHorizontal: 20, padding: 20, borderRadius: 24, borderWidth: 1 },
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  sheetHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 17, marginBottom: 14 },
  sheetTitle: { marginTop: 4, fontSize: typography.titleMedium, letterSpacing: -0.8, fontFamily: 'Inter_700Bold' },
  pricingHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 17 },
  pricingClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  pricingIntro: { marginTop: 7, maxWidth: 276, fontSize: typography.caption, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  pricingList: { gap: 9, paddingTop: 17 },
  pricingPlan: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderWidth: 1, borderRadius: 16 },
  pricingPlanName: { fontSize: typography.bodyLarge, fontFamily: 'Inter_700Bold' },
  pricingPlanDetail: { marginTop: 3, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  pricingCredits: { marginTop: 8, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  pricingPriceBlock: { alignItems: 'flex-end' },
  pricingDiscount: { marginBottom: 3, fontSize: typography.micro, fontFamily: 'Inter_700Bold' },
  pricingPrice: { fontSize: typography.metric, fontFamily: 'Inter_700Bold' },
  pricingPeriod: { marginTop: 2, fontSize: typography.micro, fontFamily: 'Inter_400Regular' },
  pricingFootnote: { marginTop: 10, marginBottom: 4, fontSize: typography.micro, lineHeight: 14, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  pricingWebsiteButton: { minHeight: 49, marginTop: 5, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pricingCarousel: { gap: 10, paddingTop: 17, paddingBottom: 4, paddingRight: 20 },
  pricingCard: { width: PRICING_CARD_WIDTH, padding: 16, borderWidth: 1, borderRadius: 20 },
  pricingCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pricingTag: { overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  pricingPriceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 11 },
  pricingFeatures: { gap: 7, marginTop: 13 },
  pricingFeatureRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pricingFeatureText: { flex: 1, fontSize: typography.micro, lineHeight: 15, fontFamily: 'Inter_500Medium' },
  pricingActiveDot: { position: 'absolute', right: 14, top: 18, width: 8, height: 8, borderRadius: 4 },
  pricingDots: { flexDirection: 'row', alignSelf: 'center', gap: 6, marginTop: 12, marginBottom: 10 },
  pricingDot: { width: 6, height: 6, borderRadius: 3 },
  pressed: { opacity: 0.82 },
  sheetOption: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 13, borderRadius: 16, borderWidth: 1 },
  sheetIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  confirmIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginTop: 20, borderRadius: 14 },
  confirmTitle: { marginTop: 15, fontSize: typography.metric, fontFamily: 'Inter_700Bold' },
  confirmText: { marginTop: 8, fontSize: typography.caption, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  confirmActions: { flexDirection: 'row', gap: 9, marginTop: 21 },
  confirmCancel: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  confirmDelete: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
});
const taskStyles = StyleSheet.create({
  app: { flex: 1 },
  content: { flex: 1 },
  videoContainer: { overflow: 'hidden' },
  scrollContent: { paddingBottom: 180 },
  pagePadding: { paddingHorizontal: 20 },
  header: { height: 64, paddingHorizontal: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1 },
  headerTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 8, gap: 12 },
  heroCopy: { flex: 1, minWidth: 0, maxWidth: 230 },
  greeting: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  heroTitle: { marginTop: 9, fontSize: 31, lineHeight: 33, letterSpacing: -1.2, fontFamily: 'Inter_700Bold' },
  heroBody: { marginTop: 9, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditCard: { marginTop: 2, minWidth: 100, paddingHorizontal: 10, paddingVertical: 10, borderWidth: 1, borderRadius: 17, alignItems: 'flex-end' },
  creditLabel: { fontSize: 8, fontFamily: 'Inter_400Regular' },
  creditValue: { marginTop: 4, fontSize: 18, fontFamily: 'Inter_700Bold' },
  highlightCreditCard: { minWidth: 104, paddingHorizontal: 9, paddingTop: 8, paddingBottom: 9, alignItems: 'flex-start' },
  rewardToken: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  rewardNumber: { fontSize: 25, lineHeight: 27, letterSpacing: -1.5, fontFamily: 'Inter_700Bold' },
  rewardUnit: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  rewardCondition: { marginTop: 5, fontSize: 9, lineHeight: 12, fontFamily: 'Inter_500Medium' },
  guestCreditValue: { maxWidth: 80, marginTop: 0, fontSize: 11, lineHeight: 14, textAlign: 'right', fontFamily: 'Inter_700Bold' },
  creditUnit: { fontSize: 8, fontFamily: 'Inter_400Regular' },
  sectionHeader: { marginTop: 25, marginBottom: 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  sectionCaption: { marginTop: 4, fontSize: 10, fontFamily: 'Inter_400Regular' },
  sectionAction: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  creationGrid: { flexDirection: 'row', gap: 8 },
  creationCard: { flex: 1, minHeight: 126, overflow: 'hidden', borderWidth: 1, borderRadius: 17 },
  cardTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  cardDetail: { marginTop: 4, fontSize: 9, lineHeight: 13, fontFamily: 'Inter_400Regular' },
  badge: { position: 'absolute', top: 9, left: 9, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, fontSize: 8, fontFamily: 'Inter_600SemiBold' },
  templateMosaic: { flexDirection: 'row', gap: 8 },
  templateColumn: { flex: 1, gap: 8 },
  templateCarouselContent: { gap: 8, paddingRight: 20 },
  mosaicTemplate: { position: 'relative', overflow: 'hidden', borderRadius: 16 },
  mosaicCaption: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  mosaicName: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  mosaicMeta: { marginTop: 3, fontSize: 8, fontFamily: 'Inter_500Medium' },
  campaignCard: { marginTop: 24, padding: 15, borderRadius: 20, borderWidth: 1 },
  campaignTop: { flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  campaignTitle: { marginTop: 4, fontSize: 17, lineHeight: 21, fontFamily: 'Inter_600SemiBold' },
  campaignDetail: { marginTop: 5, fontSize: 10, lineHeight: 15, fontFamily: 'Inter_400Regular' },
  roundIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  progressTrack: { marginTop: 15, height: 6, overflow: 'hidden', borderRadius: 6 },
  progressValue: { width: '58%', height: '100%', borderRadius: 6 },
  latestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderWidth: 1, borderRadius: 16 },
  latestArt: { width: 56, height: 56, borderRadius: 12 },
  flexOne: { flex: 1 },
  artwork: { overflow: 'hidden', justifyContent: 'flex-end' },
  mediaArtwork: { overflow: 'hidden', backgroundColor: colors.dark.card },
  artRing: { position: 'absolute', right: -13, top: 14, width: 62, height: 62, borderRadius: 31, borderWidth: 9 },
  artShape: { position: 'absolute', left: 35, bottom: -15, width: 38, height: 76, borderTopLeftRadius: 28, borderTopRightRadius: 28, transform: [{ rotate: '-14deg' }] },
  featuredCard: { overflow: 'hidden', borderRadius: 19 },
  featuredVisual: { position: 'relative', height: 210, overflow: 'hidden', justifyContent: 'flex-end' },
  featuredCopy: { padding: 16 },
  featuredEyebrow: { fontSize: 9, fontFamily: 'Inter_600SemiBold', letterSpacing: 1 },
  featuredTitle: { marginTop: 6, fontSize: 22, lineHeight: 25, fontFamily: 'Inter_700Bold', letterSpacing: -0.7 },
  feedCreateGrid: { flexDirection: 'row', gap: 7 },
  feedCreateCard: { flex: 1, minHeight: 126, overflow: 'hidden', borderWidth: 1, borderRadius: 14 },
  feedCreateArtwork: { position: 'absolute', width: '100%', height: '100%' },
  feedCreateContent: { flex: 1, justifyContent: 'space-between', padding: 10 },
  feedCreateIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(8, 9, 9, 0.52)' },
  feedCreateTitle: { color: '#FFFFFF' },
  feedCreateDetail: { color: 'rgba(255, 255, 255, 0.72)' },
  feedWorkList: { marginTop: 2, gap: 9 },
  feedWorkCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 15, borderWidth: 1 },
  feedWorkArt: { width: 58, height: 58, borderRadius: 11 },
  screenTitle: { marginTop: 10, fontSize: 27, lineHeight: 31, letterSpacing: -1, fontFamily: 'Inter_700Bold' },
  screenSubtitle: { marginTop: 8, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  historyList: { marginTop: 24, gap: 10 },
  historyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderRadius: 17, borderWidth: 1 },
  historyArt: { width: 62, height: 62, borderRadius: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  stateCard: { alignItems: 'center', marginTop: 24, padding: 22, borderRadius: 17, borderWidth: 1 },
  compactStateCard: { alignItems: 'center', gap: 6, marginTop: 2, padding: 17, borderRadius: 15, borderWidth: 1 },
  stateTitle: { marginTop: 10, fontSize: 13, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  stateText: { marginTop: 7, fontSize: 11, lineHeight: 17, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  tabRow: { marginTop: 22, gap: 8, paddingBottom: 17 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  storyRow: { marginTop: 11, gap: 11 },
  story: { width: 103 },
  storyArt: { height: 130, borderRadius: 17 },
  storyName: { marginTop: 7, fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  reviewCard: { marginTop: 23, padding: 16, borderRadius: 20, borderWidth: 1 },
  secondaryButton: { alignSelf: 'flex-start', marginTop: 14, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  secondaryButtonText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  detailVisual: { position: 'relative', height: 448, marginTop: 22, overflow: 'hidden', borderRadius: 23 },
  detailBadge: { position: 'absolute', top: 12, left: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, fontSize: 9, fontFamily: 'Inter_600SemiBold' },
  uploadCard: { flexDirection: 'row', gap: 12, padding: 11, alignItems: 'center', borderRadius: 16, borderWidth: 1 },
  uploadThumb: { width: 74, height: 74, overflow: 'hidden', borderRadius: 12 },
  uploadImage: { borderRadius: 12 },
  promptCard: { padding: 14, borderRadius: 16, borderWidth: 1 },
  promptText: { fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  modeRow: { flexDirection: 'row', gap: 4, marginTop: 23, padding: 4, borderRadius: 20, borderWidth: 1 },
  modeButton: { flex: 1, minHeight: 37, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16 },
  modeButtonText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  option: { flexGrow: 0, flexShrink: 0, alignItems: 'center', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  optionText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  modelList: { gap: 8 },
  modelOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, borderWidth: 1 },
  modelState: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 15, borderWidth: 1 },
  modelName: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  modelDetail: { marginTop: 3, fontSize: 10, fontFamily: 'Inter_400Regular' },
  projectInput: { minHeight: 46, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, fontSize: 12, fontFamily: 'Inter_400Regular' },
  textInput: { minHeight: 112, padding: 13, borderRadius: 16, borderWidth: 1, textAlignVertical: 'top', fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 11, borderRadius: 13, borderWidth: 1 },
  creditNoticeText: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, marginTop: 21, borderRadius: 16 },
  primaryButtonText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  profileHeader: { height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileActions: { flexDirection: 'row', gap: 8 },
  settingsButton: { paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 },
  settingsText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  planCard: { padding: 14, borderRadius: 16, borderWidth: 1 },
  planButton: { position: 'absolute', right: 14, top: 14, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 9 },
  planButtonText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  planTrack: { height: 6, marginTop: 13, overflow: 'hidden', borderRadius: 6 },
  planValue: { height: '100%', borderRadius: 6 },
  profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26 },
  avatar: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 34 },
  avatarMark: { width: 42, height: 42 },
  avatarImage: { width: 68, height: 68, borderRadius: 34 },
  profileName: { fontSize: 21, fontFamily: 'Inter_700Bold' },
  profileNameInput: { minHeight: 38, paddingHorizontal: 9, borderWidth: 1, borderRadius: 10, fontSize: 17, fontFamily: 'Inter_600SemiBold' },
  profileHandle: { marginTop: 4, fontSize: 11, fontFamily: 'Inter_400Regular' },
  profileBio: { marginTop: 8, fontSize: 10, fontFamily: 'Inter_400Regular' },
  metrics: { flexDirection: 'row', gap: 18, marginTop: 18 },
  metric: { fontSize: 10, fontFamily: 'Inter_400Regular' },
  metricNumber: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  statRow: { flexDirection: 'row', gap: 1, marginTop: 19, overflow: 'hidden', borderRadius: 14 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  statValue: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  statLabel: { marginTop: 4, fontSize: 9, fontFamily: 'Inter_400Regular' },
  profileTabs: { flexDirection: 'row', gap: 3, marginTop: 23, padding: 4, borderRadius: 14, borderWidth: 1 },
  profileTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },
  profileTabText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  profileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 14 },
  profileArtwork: { position: 'relative', width: '48.9%', height: 160, overflow: 'hidden', borderRadius: 13 },
  profileArt: { width: '100%', height: '100%' },
  profileOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 },
  profileArtworkName: { position: 'absolute', left: 10, right: 10, bottom: 10, fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  editRow: { flexDirection: 'row', gap: 9, marginTop: 21 },
  editCancel: { flex: 0.7, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 16 },
  editCancelText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  editSave: { flex: 1.3, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  settingsPanel: { marginTop: 20, padding: 15, borderWidth: 1, borderRadius: 18, gap: 14 },
  settingsTitle: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingAction: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  ledgerCard: { overflow: 'hidden', borderWidth: 1, borderRadius: 15 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  ledgerAmount: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  assetList: { gap: 8 },
  assetCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderWidth: 1, borderRadius: 15 },
  assetIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  deleteAssetButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10 },
  signOutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, paddingVertical: 13, borderRadius: 14, borderWidth: 1 },
  signOutText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  bottomNav: { position: 'absolute', left: 16, right: 16, height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, borderRadius: 32, borderWidth: 1 },
  navItem: { width: 58, alignItems: 'center', gap: 4 },
  navLabel: { fontSize: 8, fontFamily: 'Inter_600SemiBold' },
  plusButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  toast: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20 },
  toastText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  authFirstSheet: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  authFirstClose: { position: 'absolute', right: 16, top: 14, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  authFirstTitle: { maxWidth: 310, marginTop: 16, fontSize: 24, lineHeight: 29, letterSpacing: -0.7, fontFamily: 'Inter_700Bold' },
  authFirstText: { marginTop: 9, maxWidth: 315, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  authFirstBenefits: { marginTop: 17, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 16, borderWidth: 1 },
  authFirstBenefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  authFirstBenefitIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  authFirstBenefitText: { flex: 1, fontSize: 11, lineHeight: 16, fontFamily: 'Inter_500Medium' },
  authFirstPrimary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 51, marginTop: 18, borderRadius: 16 },
  authFirstSecondary: { alignItems: 'center', justifyContent: 'center', minHeight: 49, marginTop: 9, borderWidth: 1, borderRadius: 16 },
  authFirstFinePrint: { alignSelf: 'center', marginTop: 13, fontSize: 9, fontFamily: 'Inter_400Regular' },
  pricingSheet: { maxHeight: '88%', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  confirmSheet: { marginHorizontal: 20, padding: 20, borderRadius: 24, borderWidth: 1 },
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  sheetHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 17, marginBottom: 14 },
  sheetTitle: { marginTop: 4, fontSize: 24, letterSpacing: -0.8, fontFamily: 'Inter_700Bold' },
  pricingHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 17 },
  pricingClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  pricingIntro: { marginTop: 7, maxWidth: 276, fontSize: 11, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  pricingList: { gap: 9, paddingTop: 17 },
  pricingPlan: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderWidth: 1, borderRadius: 16 },
  pricingPlanName: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  pricingPlanDetail: { marginTop: 3, fontSize: 9, fontFamily: 'Inter_400Regular' },
  pricingCredits: { marginTop: 8, fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  pricingPriceBlock: { alignItems: 'flex-end' },
  pricingDiscount: { marginBottom: 3, fontSize: 9, fontFamily: 'Inter_700Bold' },
  pricingPrice: { fontSize: 19, fontFamily: 'Inter_700Bold' },
  pricingPeriod: { marginTop: 2, fontSize: 9, fontFamily: 'Inter_400Regular' },
  pricingFootnote: { marginTop: 4, fontSize: 9, lineHeight: 14, fontFamily: 'Inter_400Regular' },
  pricingWebsiteButton: { minHeight: 49, marginTop: 5, marginBottom: 4, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pressed: { opacity: 0.82 },
  sheetOption: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 13, borderRadius: 16, borderWidth: 1 },
  sheetIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  confirmIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginTop: 20, borderRadius: 14 },
  confirmTitle: { marginTop: 15, fontSize: 19, fontFamily: 'Inter_700Bold' },
  confirmText: { marginTop: 8, fontSize: 11, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  confirmActions: { flexDirection: 'row', gap: 9, marginTop: 21 },
  confirmCancel: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  confirmDelete: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
});
const chatStyles = StyleSheet.create({
  chatScreen: { flex: 1 },
  chatScroll: { flex: 1 },
  chatContent: { paddingBottom: 16 },
  chatWelcome: { marginTop: 14, padding: 17, borderRadius: 20, borderWidth: 1 },
  chatWelcomeIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  chatWelcomeText: { marginTop: 8, fontSize: typography.caption, lineHeight: 18, fontFamily: 'Inter_400Regular' },
  chatContextLabel: { marginTop: 14, fontSize: 9, lineHeight: 12, letterSpacing: 1.1, fontFamily: 'Inter_500Medium' },
  chatMontageWelcome: { alignItems: 'center', paddingTop: 3 },
  chatMontageArt: { position: 'relative', width: '100%', height: 162, marginTop: 2, marginBottom: 9 },
  chatMontageTile: { position: 'absolute', top: 22, width: 78, height: 106, overflow: 'hidden', borderWidth: 3, borderColor: colors.dark.card, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 14, elevation: 7 },
  chatMontageTileOne: { left: 9, top: 38, transform: [{ rotate: '-10deg' }] },
  chatMontageTileTwo: { left: 95, top: 6, transform: [{ rotate: '-2deg' }], zIndex: 2 },
  chatMontageTileThree: { right: 95, top: 5, transform: [{ rotate: '5deg' }], zIndex: 3 },
  chatMontageTileFour: { right: 9, top: 39, transform: [{ rotate: '11deg' }] },
  chatMontageTitle: { marginTop: 0, fontSize: 26, lineHeight: 29, letterSpacing: -0.9, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  chatMontageRule: { width: 31, height: 2, marginTop: 16, borderRadius: 99 },
  chatMontageCopy: { maxWidth: 318, marginTop: 12, fontSize: typography.body, lineHeight: 19, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  chatQuickActions: { gap: 8 },
  chatQuickAction: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 14, borderWidth: 1, borderRadius: 16 },
  chatMessages: { gap: 9, marginTop: 18 },
  chatBubble: { maxWidth: '92%', padding: 13, borderWidth: 1, borderRadius: 17 },
  chatBubbleUser: { alignSelf: 'flex-end', borderBottomRightRadius: 5 },
  chatBubbleAssistant: { alignSelf: 'flex-start', borderBottomLeftRadius: 5 },
  chatBubbleLabel: { fontSize: typography.micro, letterSpacing: 0.7, fontFamily: 'Inter_700Bold' },
  chatBubbleText: { marginTop: 5, fontSize: typography.caption, lineHeight: 18, fontFamily: 'Inter_400Regular' },
  chatTyping: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 11, borderWidth: 1, borderRadius: 16 },
  chatCreateAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12, minHeight: 38, paddingHorizontal: 11, borderRadius: 11 },
  chatCreateActionText: { flex: 1, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  chatGenerationInlineError: { marginTop: 8, fontSize: typography.micro, lineHeight: 15, fontFamily: 'Inter_500Medium' },
  chatGenerationCard: { width: '100%', aspectRatio: 1, marginTop: 12, overflow: 'hidden', borderRadius: 13 },
  chatSnowField: { ...StyleSheet.absoluteFillObject },
  chatSnowflake: { position: 'absolute', top: 0 },
  chatGenerationLoaderCopy: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  chatLoaderDots: { flexDirection: 'row', gap: 7, marginBottom: 14 },
  chatLoaderDot: { width: 6, height: 6, borderRadius: 6 },
  chatGenerationTitle: { fontSize: typography.body, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  chatGenerationDetail: { marginTop: 5, fontSize: typography.micro, fontFamily: 'Inter_400Regular', opacity: 0.72, textAlign: 'center' },
  chatGenerationResult: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 9, borderWidth: 1, borderRadius: 13 },
  comparisonCard: { flexDirection: 'column', alignItems: 'stretch' },
  comparisonRowMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  comparisonSwitch: { flexDirection: 'row', gap: 6, marginTop: 10 },
  comparisonOption: { minWidth: 72, alignItems: 'center', paddingVertical: 7, paddingHorizontal: 14, borderRadius: 20 },
  comparisonOptionText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  chatGenerationArtwork: { width: 62, height: 62, borderRadius: 9 },
  chatGenerationResultLabel: { fontSize: 9, letterSpacing: 0.7, fontFamily: 'Inter_700Bold' },
  chatGenerationResultPrompt: { marginTop: 3, fontSize: typography.micro, lineHeight: 15, fontFamily: 'Inter_600SemiBold' },
  chatGenerationResultDetail: { marginTop: 4, fontSize: 10, fontFamily: 'Inter_400Regular' },
  chatGenerationFailed: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 12, padding: 11, borderWidth: 1, borderRadius: 13 },
  chatGenerationFailedTitle: { fontSize: typography.micro, fontFamily: 'Inter_700Bold' },
  chatGenerationFailedDetail: { marginTop: 3, fontSize: 10, lineHeight: 14, fontFamily: 'Inter_400Regular' },
  chatStatus: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 14, padding: 13, borderWidth: 1, borderRadius: 15 },
  chatAuthHint: { marginTop: 13, fontSize: typography.micro, lineHeight: 16, fontFamily: 'Inter_500Medium' },
  chatComposer: { paddingHorizontal: 16, paddingTop: 9, paddingBottom: 12 },
  chatReference: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8, padding: 8, borderWidth: 1, borderRadius: 13 },
  chatReferenceImage: { width: 42, height: 42, borderRadius: 9 },
  chatReferenceVideo: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  chatReferenceRemove: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  chatModeHint: { marginBottom: 5, fontSize: typography.micro, fontFamily: 'Inter_500Medium' },
  chatInputShell: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 54, maxHeight: BOTTOM_NAV_HEIGHT, padding: 6, borderWidth: 1, borderRadius: 999, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.08, shadowRadius: 14, elevation: 2 },
  chatInputShellFocused: { shadowOpacity: 0.16, shadowRadius: 18, elevation: 4 },
  chatAttachButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  chatInput: { flex: 1, minHeight: 40, maxHeight: 40, paddingHorizontal: 7, paddingVertical: 0, textAlignVertical: 'center', fontSize: typography.caption, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  chatInputWeb: { paddingTop: 10 },
  chatSendButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  creatorReference: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 15, padding: 10, borderWidth: 1, borderRadius: 15 },
  creatorReferenceImage: { width: 46, height: 46, borderRadius: 10 },
  creatorReferenceVideo: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
});
const styles = { ...taskStyles, ...mainStyles, ...chatStyles };
