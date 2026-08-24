import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { VideoView, useVideoPlayer, type VideoSource } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, useClerk, useUser } from '@clerk/expo';
import { router } from 'expo-router';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import colors from '@/constants/colors';
import {
  getGetCurrentUserQueryKey,
  getGetPersonalFeedQueryKey,
  getListCreditLedgerQueryKey,
  getListGenerationsQueryKey,
  getListProjectsQueryKey,
  type CreditLedgerEntry,
  type GenerationJob,
  type Project,
  type User,
  useCreateGeneration,
  useCreateProject,
  useGetCurrentUser,
  useGetPersonalFeed,
  useListCreditLedger,
  useListGenerations,
  useListProjects,
} from '@workspace/api-client-react';

type AppScreen = 'feed' | 'history' | 'studio' | 'profile' | 'campaign' | 'preset' | 'creator';
type CreationMode = 'Фото' | 'Видео' | 'Музыка';
type Theme = typeof colors.light;

const presetImages: ImageSourcePropType[] = [
  require('../../../mockup-sandbox/public/images/preset-upload.webp'),
  require('../../../mockup-sandbox/public/images/porcelain-social-stilllife.png'),
];
const meduhaMark: ImageSourcePropType = require('../../assets/images/meduha-mark.png');
const presetVideos: VideoSource[] = [
  require('../../assets/videos/viral-presets-1.mp4'),
  require('../../assets/videos/viral-presets-2.mp4'),
];
const presetPosters: ImageSourcePropType[] = [
  require('../../assets/images/viral-presets-1-poster.jpg'),
  require('../../assets/images/viral-presets-2-poster.jpg'),
];

function createIdempotencyKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

const presets = [
  { name: 'Viral Presets', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], prompt: 'Мягкий студийный свет, крупный план, чистый фон, короткое движение камеры.' },
  { name: 'EARTH ZOOM', tag: 'New', video: presetVideos[1], poster: presetPosters[1], prompt: 'Начните с далёкого плана и плавно приблизьте камеру к герою в центре кадра.' },
  { name: 'Ink Riot', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], prompt: 'Контрастные чернила, живая фактура бумаги, смелый графичный переход.' },
  { name: 'Fallen Angel', tag: 'New', video: presetVideos[1], poster: presetPosters[1], prompt: 'Воздушная ткань, мягкое контровое освещение, замедленное движение.' },
  { name: 'Bullet time', tag: 'Популярное', video: presetVideos[0], poster: presetPosters[0], prompt: 'Заморозьте момент, затем обведите героя камерой по плавной дуге.' },
  { name: 'FAIRYTALE CASTLE', tag: 'New', video: presetVideos[1], poster: presetPosters[1], prompt: 'Сказочная архитектура, тёплая дымка, кинематографичный пролёт камеры.' },
];

const artwork = [
  { name: 'Первый свет', detail: 'Видео · готово' },
  { name: 'Рука находит форму', detail: 'Фото · готово' },
  { name: 'В орбите ладоней', detail: 'Видео · в очереди' },
  { name: 'Послесвечение', detail: 'Музыка · создаётся' },
];

function Art({ theme, index, style }: { theme: Theme; index: number; style?: object }) {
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
    videoPlayer.play();
  });
  return (
    <View style={[styles.videoContainer, style]}>
      <Image source={poster} resizeMode="cover" style={StyleSheet.absoluteFill} />
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, { opacity: firstFrameReady ? 1 : 0 }]}
        nativeControls={false}
        contentFit="cover"
        surfaceType="textureView"
        onFirstFrameRender={() => setFirstFrameReady(true)}
      />
    </View>
  );
}

function MosaicTemplateCard({
  theme,
  preset,
  index,
  height,
  cardStyle,
  onPress,
}: {
  theme: Theme;
  preset: (typeof presets)[number];
  index: number;
  height: number;
  cardStyle?: StyleProp<ViewStyle>;
  onPress: (index: number) => void;
}) {
  return (
    <Pressable testID={`preset-${index}`} onPress={() => onPress(index)} style={[styles.mosaicTemplate, { height, backgroundColor: theme.card }, cardStyle]}>
      <TemplateVideo source={preset.video} poster={preset.poster} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(2, 4, 4, 0.84)']} style={StyleSheet.absoluteFill} />
      <Text style={[styles.badge, { color: theme.accentForeground, backgroundColor: theme.primaryForeground }]}>{preset.tag}</Text>
      <View style={[styles.mosaicPlay, { backgroundColor: theme.primaryForeground }]}><Feather name="film" size={12} color={theme.secondaryForeground} /></View>
      <View style={styles.mosaicCaption}>
        <Text numberOfLines={1} style={[styles.mosaicName, { color: theme.primaryForeground }]}>{preset.name}</Text>
        <Text style={[styles.mosaicMeta, { color: 'rgba(255, 250, 243, 0.78)' }]}>Видео · 9:16</Text>
      </View>
    </Pressable>
  );
}

function TemplateMosaic({
  theme,
  indices,
  heights,
  onPreset,
}: {
  theme: Theme;
  indices: [number[], number[]];
  heights: [number[], number[]];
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
              height={heights[columnIndex][cardIndex]}
              onPress={onPreset}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function TemplateCarousel({ theme, onPreset }: { theme: Theme; onPreset: (index: number) => void }) {
  return (
    <ScrollView
      testID="video-template-carousel"
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={228}
      decelerationRate="fast"
      contentContainerStyle={styles.templateCarousel}
    >
      {presets.map((preset, index) => (
        <MosaicTemplateCard
          key={preset.name}
          theme={theme}
          preset={preset}
          index={index}
          height={286}
          cardStyle={styles.carouselCard}
          onPress={onPreset}
        />
      ))}
    </ScrollView>
  );
}

function FeedVideoMasonry({ theme, onPreset }: { theme: Theme; onPreset: (index: number) => void }) {
  return (
    <View testID="feed-video-masonry">
      <TemplateMosaic
        theme={theme}
        indices={[[0, 2], [1, 3]]}
        heights={[[174, 252], [252, 174]]}
        onPreset={onPreset}
      />
      <MosaicTemplateCard
        theme={theme}
        preset={presets[4]}
        index={4}
        height={118}
        cardStyle={styles.wideTemplateCard}
        onPress={onPreset}
      />
    </View>
  );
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

export default function MeduhaApp() {
  return <AuthenticatedMeduhaApp />;
}

function AuthenticatedMeduhaApp() {
  const insets = useSafeAreaInsets();
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { user: clerkUser } = useUser();
  const queryClient = useQueryClient();
  const currentUserQuery = useGetCurrentUser({
    query: { queryKey: getGetCurrentUserQueryKey(), enabled: isLoaded && isSignedIn === true },
  });
  const projectsQuery = useListProjects({
    query: { queryKey: getListProjectsQueryKey(), enabled: isLoaded && isSignedIn === true },
  });
  const generationsQuery = useListGenerations({
    query: { queryKey: getListGenerationsQueryKey(), enabled: isLoaded && isSignedIn === true },
  });
  const feedQuery = useGetPersonalFeed({
    query: { queryKey: getGetPersonalFeedQueryKey(), enabled: isLoaded && isSignedIn === true },
  });
  const ledgerQuery = useListCreditLedger({
    query: { queryKey: getListCreditLedgerQueryKey(), enabled: isLoaded && isSignedIn === true },
  });
  const [screen, setScreen] = useState<AppScreen>('studio');
  const [isDark, setIsDark] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<CreationMode>('Фото');
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [prompt, setPrompt] = useState('Белые кроссовки на мокром сланце, утренний свет, тихое движение');
  const [notice, setNotice] = useState('');
  const [profileTab, setProfileTab] = useState<'Все' | 'Проекты' | 'Генерации'>('Все');
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [projectComposerOpen, setProjectComposerOpen] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const createGenerationMutation = useCreateGeneration({
    request: { headers: { 'Idempotency-Key': idempotencyKey } },
  });
  const createProjectMutation = useCreateProject();
  const credits = currentUserQuery.data?.creditsBalance ?? 0;
  const theme = isDark ? colors.dark : colors.light;
  const webTopInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const webBottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const selected = presets[selectedPreset];

  const toast = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 1800);
  };

  const requireAuth = () => {
    if (!isLoaded) {
      toast('Проверяем сессию…');
      return false;
    }
    if (isSignedIn === true) return true;
    router.push('/(auth)/sign-in');
    return false;
  };

  const openQuickCreate = () => {
    if (!requireAuth()) return;
    setSheetOpen(true);
  };

  const openProjectComposer = () => {
    if (!requireAuth()) return;
    setProjectComposerOpen(true);
  };

  const openCreator = (nextMode: CreationMode) => {
    if (!requireAuth()) return;
    setMode(nextMode);
    setSheetOpen(false);
    setScreen('creator');
  };

  const toggleTheme = () => {
    setIsDark((value) => !value);
  };

  const createProject = async () => {
    const title = projectTitle.trim();
    if (!title || createProjectMutation.isPending) return;
    try {
      const project = await createProjectMutation.mutateAsync({ data: { title } });
      await queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
      setSelectedProjectId(project.id);
      setProjectTitle('');
      setProjectComposerOpen(false);
      toast('Проект создан');
    } catch {
      toast('Не удалось создать проект');
    }
  };

  const generate = async () => {
    if (!requireAuth()) return;
    const cost = mode === 'Фото' ? 2 : 3;
    if (credits < cost) {
      toast('Недостаточно кредитов');
      return;
    }
    if (!prompt.trim() || createGenerationMutation.isPending) return;
    try {
      const kind = mode === 'Фото' ? 'image' : mode === 'Видео' ? 'video' : 'music';
      await createGenerationMutation.mutateAsync({
        data: { kind, prompt: prompt.trim(), ...(selectedProjectId ? { projectId: selectedProjectId } : {}) },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetPersonalFeedQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListCreditLedgerQueryKey() }),
      ]);
      setIdempotencyKey(createIdempotencyKey());
      setScreen('history');
      toast(`${mode} добавлено в историю`);
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: number }).status
        : undefined;
      toast(status === 402 ? 'Недостаточно кредитов' : 'Не удалось запустить генерацию');
    }
  };

  const content = useMemo(() => {
    if (screen === 'creator') {
      return (
        <CreatorScreen
          theme={theme}
          mode={mode}
          credits={credits}
          projects={projectsQuery.data?.data ?? []}
          selectedProjectId={selectedProjectId}
          prompt={prompt}
          onPromptChange={setPrompt}
          onBack={() => setScreen('studio')}
          onGenerate={generate}
          onModeChange={setMode}
          onProjectChange={setSelectedProjectId}
          onCreateProject={openProjectComposer}
        />
      );
    }
    if (screen === 'preset') {
      return (
        <PresetScreen
          theme={theme}
          preset={selected}
          image={presetImages[selectedPreset % presetImages.length]}
          onBack={() => setScreen('studio')}
          onCreate={() => openCreator('Видео')}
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
        />
      );
    }
    if (screen === 'profile') {
      return (
        <ProfileScreen
          theme={theme}
          credits={credits}
          user={currentUserQuery.data}
          projects={projectsQuery.data?.data ?? []}
          generations={generationsQuery.data?.data ?? []}
          ledger={ledgerQuery.data?.data ?? []}
          profileTab={profileTab}
          isDark={isDark}
          avatarUrl={clerkUser?.imageUrl}
          onToggleTheme={toggleTheme}
          onProfileTabChange={setProfileTab}
          onToast={toast}
          onCreateProject={openProjectComposer}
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
          failed={feedQuery.isError}
          onRetry={() => feedQuery.refetch()}
          onPreset={(index) => { setSelectedPreset(index); setScreen('preset'); }}
        />
      );
    }
    return (
      <StudioScreen
        theme={theme}
        credits={credits}
          onOpenSheet={openQuickCreate}
        onCreator={openCreator}
        onPreset={(index) => { setSelectedPreset(index); setScreen('preset'); }}
        onCampaign={() => setScreen('campaign')}
        onHistory={() => setScreen('history')}
        onToast={toast}
      />
    );
  }, [
    credits,
    currentUserQuery.data,
    clerkUser?.imageUrl,
    feedQuery.data,
    feedQuery.isError,
    feedQuery.isLoading,
    generationsQuery.data,
    ledgerQuery.data,
    generationsQuery.isLoading,
    isDark,
    mode,
    profileTab,
    projectsQuery.data,
    prompt,
    screen,
    selected,
    selectedPreset,
    theme,
  ]);

  const showsNav = screen === 'feed' || screen === 'history' || screen === 'studio' || screen === 'profile';

  return (
    <View style={[styles.app, { backgroundColor: theme.background, paddingTop: webTopInset }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.content}>{content}</View>
      {showsNav ? (
        <BottomNav
          theme={theme}
          active={screen}
          bottom={webBottomInset}
          onNavigate={(next) => {
            if (next === 'profile' && !requireAuth()) return;
            setScreen(next);
          }}
          onCreate={openQuickCreate}
        />
      ) : null}
      {notice ? <View style={[styles.toast, { bottom: webBottomInset + 92, backgroundColor: theme.secondaryForeground }]}><Text style={[styles.toastText, { color: theme.primaryForeground }]}>{notice}</Text></View> : null}
      <QuickCreateSheet theme={theme} visible={sheetOpen} onClose={() => setSheetOpen(false)} onChoose={openCreator} />
      <ProjectComposerModal
        theme={theme}
        visible={projectComposerOpen}
        title={projectTitle}
        loading={createProjectMutation.isPending}
        onChangeTitle={setProjectTitle}
        onClose={() => setProjectComposerOpen(false)}
        onSubmit={createProject}
      />
    </View>
  );
}

function StudioScreen({
  theme,
  credits,
  onOpenSheet,
  onCreator,
  onPreset,
  onCampaign,
  onHistory,
  onToast,
}: {
  theme: Theme;
  credits: number;
  onOpenSheet: () => void;
  onCreator: (mode: CreationMode) => void;
  onPreset: (index: number) => void;
  onCampaign: () => void;
  onHistory: () => void;
  onToast: (message: string) => void;
}) {
  const creationCards: { title: CreationMode; detail: string; icon: keyof typeof Feather.glyphMap }[] = [
    { title: 'Фото', detail: 'Идея или референс', icon: 'image' },
    { title: 'Видео', detail: 'Движение в кадре', icon: 'film' },
    { title: 'Музыка', detail: 'Трек и настроение', icon: 'music' },
  ];
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="Meduha" onBell={() => onToast('Новых уведомлений нет')} />
      <View style={styles.pagePadding}>
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text style={[styles.greeting, { color: theme.tint }]}>Доброе утро, Мара</Text>
            <Text style={[styles.heroTitle, { color: theme.foreground }]}>Создавайте{'\n'}без лишнего.</Text>
            <Text style={[styles.heroBody, { color: theme.mutedForeground }]}>Фото, видео, музыка и готовые стили — в одном месте.</Text>
          </View>
          <View style={[styles.creditCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.creditLabel, { color: theme.mutedForeground }]}>Бесплатный план</Text>
            <Text style={[styles.creditValue, { color: theme.foreground }]}>{credits}<Text style={[styles.creditUnit, { color: theme.mutedForeground }]}> кредитов</Text></Text>
          </View>
        </View>
        <SectionTitle theme={theme} title="В студии" action="Быстрая генерация  ›" onPress={onOpenSheet} />
        <View style={styles.creationGrid}>
          {creationCards.map((item) => (
            <Pressable key={item.title} testID={`create-${item.title}`} onPress={() => onCreator(item.title)} style={[styles.creationCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Feather name={item.icon} size={18} color={theme.tint} />
              <View><Text style={[styles.cardTitle, { color: theme.foreground }]}>{item.title}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{item.detail}</Text></View>
            </Pressable>
          ))}
        </View>
        <SectionTitle theme={theme} title="Видео-шаблоны" caption="Готовые стили и движения" action="Все" onPress={() => onToast('Все шаблоны уже в ленте')} />
        <TemplateCarousel theme={theme} onPreset={onPreset} />
        <Pressable testID="active-campaign" onPress={onCampaign} style={[styles.campaignCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.campaignTop}>
            <View><Text style={[styles.eyebrow, { color: theme.success }]}>Активная кампания</Text><Text style={[styles.campaignTitle, { color: theme.foreground }]}>Долгая дорога домой</Text><Text style={[styles.campaignDetail, { color: theme.mutedForeground }]}>4 кадра · 58% готово · 2 решения</Text></View>
            <View style={[styles.roundIcon, { backgroundColor: theme.secondary }]}><Feather name="arrow-up-right" size={17} color={theme.tint} /></View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.input }]}><View style={[styles.progressValue, { backgroundColor: theme.tint }]} /></View>
        </Pressable>
        <SectionTitle theme={theme} title="Последнее" action="Вся история" onPress={onHistory} />
        <Pressable onPress={onHistory} style={[styles.latestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Art theme={theme} index={3} style={styles.latestArt} />
          <View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>Послесвечение</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Видео · связано с кампанией</Text></View>
          <Feather name="chevron-right" size={18} color={theme.mutedForeground} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

function FeedScreen({
  theme,
  items,
  loading,
  failed,
  onRetry,
  onPreset,
}: {
  theme: Theme;
  items: GenerationJob[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onPreset: (index: number) => void;
}) {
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
        <SectionTitle theme={theme} title="Ваши работы" caption="Готовые результаты и текущие очереди." />
        {loading ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><ActivityIndicator color={theme.tint} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Загружаем ленту…</Text></View>
        ) : failed ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="wifi-off" size={22} color={theme.mutedForeground} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Не удалось обновить ленту.</Text><Pressable onPress={onRetry} style={[styles.secondaryButton, { backgroundColor: theme.secondary }]}><Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Повторить</Text></Pressable></View>
        ) : items.length === 0 ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="image" size={22} color={theme.mutedForeground} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Готовые работы появятся здесь после генерации.</Text></View>
        ) : (
          <View style={styles.historyList}>{items.slice(0, 6).map((item, index) => <GenerationCard key={item.id} theme={theme} item={item} index={index} />)}</View>
        )}
        <SectionTitle theme={theme} title="Что создаём?" caption="Идея, кадр или настроение." />
        <View style={styles.feedCreateGrid}>{['Фото', 'Видео', 'Музыка'].map((name, index) => <View key={name} style={[styles.feedCreateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name={index === 0 ? 'image' : index === 1 ? 'film' : 'music'} size={16} color={theme.tint} /><Text style={[styles.cardTitle, { color: theme.foreground }]}>{name}</Text></View>)}</View>
        <SectionTitle theme={theme} title="Видео-шаблоны" caption="Квадрат, 9:16 и широкие кадры в одной мозаике." />
        <FeedVideoMasonry theme={theme} onPreset={onPreset} />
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
  if (status === 'processing') return 'создаётся';
  if (status === 'completed') return 'готово';
  if (status === 'failed') return 'ошибка';
  return status;
}

function creditReasonLabel(reason: string) {
  if (reason === 'welcome_grant') return 'Стартовые кредиты';
  if (reason === 'generation_reserved') return 'Запуск генерации';
  if (reason === 'generation_refund') return 'Возврат за генерацию';
  return 'Операция с кредитами';
}

function GenerationArtwork({ item, theme, index, style }: { item: GenerationJob; theme: Theme; index: number; style: StyleProp<ImageStyle> }) {
  if (item.media?.contentType.startsWith('image/')) {
    return <Image source={{ uri: item.media.url }} style={[style, styles.mediaArtwork]} resizeMode="cover" />;
  }
  return (
    <View style={style as StyleProp<ViewStyle>}>
      <Art theme={theme} index={index} style={StyleSheet.absoluteFill} />
      {item.media ? <View style={styles.mediaTypeIcon}><Feather name={item.kind === 'music' ? 'music' : 'film'} size={14} color={theme.primaryForeground} /></View> : null}
    </View>
  );
}

function GenerationCard({ theme, item, index, onPress }: { theme: Theme; item: GenerationJob; index: number; onPress?: () => void }) {
  const card = (
    <>
      <GenerationArtwork item={item} theme={theme} index={index} style={styles.historyArt} />
      <View style={styles.flexOne}>
        <Text numberOfLines={1} style={[styles.cardTitle, { color: theme.foreground }]}>{item.prompt}</Text>
        <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{generationKindLabel(item.kind)} · {generationStatusLabel(item.status)} · {item.creditsCost} кр.</Text>
      </View>
      <View style={[styles.statusDot, { backgroundColor: item.status === 'failed' ? theme.primary : item.status === 'completed' ? theme.success : theme.tint }]} />
    </>
  );
  return onPress ? <Pressable onPress={onPress} style={[styles.historyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>{card}</Pressable> : <View style={[styles.historyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>{card}</View>;
}

function HistoryScreen({
  theme,
  generations,
  loading,
  onOpenStudio,
}: {
  theme: Theme;
  generations: GenerationJob[];
  loading: boolean;
  onOpenStudio: () => void;
}) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Header theme={theme} title="История" onBell={() => undefined} />
      <View style={styles.pagePadding}><Text style={[styles.screenTitle, { color: theme.foreground }]}>Ваши генерации</Text><Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>Результаты, черновики и работа в очереди.</Text>
        {loading ? (
          <View style={styles.stateCard}><ActivityIndicator color={theme.tint} /><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Загружаем историю…</Text></View>
        ) : generations.length === 0 ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="clock" size={22} color={theme.mutedForeground} /><Text style={[styles.stateTitle, { color: theme.foreground }]}>История пока пуста</Text><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Создайте первую работу в Studio — она появится здесь.</Text><Pressable onPress={onOpenStudio} style={[styles.secondaryButton, { backgroundColor: theme.secondary }]}><Text style={[styles.secondaryButtonText, { color: theme.secondaryForeground }]}>Открыть Studio</Text></Pressable></View>
        ) : (
          <View style={styles.historyList}>{generations.map((item, index) => <GenerationCard key={item.id} theme={theme} item={item} index={index} onPress={onOpenStudio} />)}</View>
        )}
      </View>
    </ScrollView>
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
        <View style={[styles.detailVisual, { backgroundColor: theme.card }]}><TemplateVideo source={preset.video} poster={preset.poster} style={StyleSheet.absoluteFill} /><LinearGradient colors={['transparent', theme.background]} style={StyleSheet.absoluteFill} /><Text style={[styles.detailBadge, { color: theme.secondaryForeground, backgroundColor: theme.primaryForeground }]}>Шаблон видео · 9:16</Text></View>
        <SectionTitle theme={theme} title="Что загружено" caption="1 изображение" />
        <View style={[styles.uploadCard, { backgroundColor: theme.card, borderColor: theme.border }]}><ImageBackground source={presetImages[0]} imageStyle={styles.uploadImage} style={styles.uploadThumb} /><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>lookbook-green.webp</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Исходник для движения и стилизации.</Text></View></View>
        <SectionTitle theme={theme} title="Промпт" />
        <View style={[styles.promptCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.promptText, { color: theme.secondaryForeground }]}>{preset.prompt}</Text></View>
        <Pressable testID="recreate-preset" onPress={onCreate} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Feather name="zap" size={16} color={theme.primaryForeground} /><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Воссоздать</Text></Pressable>
      </View>
    </ScrollView>
  );
}

function CreatorScreen({ theme, mode, credits, projects, selectedProjectId, prompt, onPromptChange, onBack, onGenerate, onModeChange, onProjectChange, onCreateProject }: { theme: Theme; mode: CreationMode; credits: number; projects: Project[]; selectedProjectId?: string; prompt: string; onPromptChange: (value: string) => void; onBack: () => void; onGenerate: () => void; onModeChange: (value: CreationMode) => void; onProjectChange: (id: string | undefined) => void; onCreateProject: () => void }) {
  const cost = mode === 'Фото' ? 2 : 3;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <Header theme={theme} title={`Создать ${mode.toLowerCase()}`} onBack={onBack} onBell={() => undefined} />
      <View style={styles.pagePadding}><Text style={[styles.screenTitle, { color: theme.foreground }]}>{mode === 'Фото' ? 'Настройте результат' : mode === 'Видео' ? 'Добавьте движение' : 'Задайте настроение'}</Text><Text style={[styles.screenSubtitle, { color: theme.mutedForeground }]}>Выберите параметры перед запуском генерации.</Text>
        <View style={styles.modeRow}>{(['Фото', 'Видео', 'Музыка'] as CreationMode[]).map((item) => <Pressable key={item} onPress={() => onModeChange(item)} style={[styles.modeButton, { backgroundColor: item === mode ? theme.accent : theme.card, borderColor: item === mode ? theme.tint : theme.border }]}><Text style={[styles.modeButtonText, { color: item === mode ? theme.accentForeground : theme.mutedForeground }]}>{item}</Text></Pressable>)}</View>
        <SectionTitle theme={theme} title="Проект" caption="Свяжите работу с кампанией или идеей." action="Новый" onPress={onCreateProject} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.projectPicker}>
          <Pressable onPress={() => onProjectChange(undefined)} style={[styles.projectChip, { backgroundColor: !selectedProjectId ? theme.secondaryForeground : theme.card, borderColor: theme.border }]}><Text style={[styles.projectChipText, { color: !selectedProjectId ? theme.primaryForeground : theme.mutedForeground }]}>Без проекта</Text></Pressable>
          {projects.map((project) => <Pressable key={project.id} onPress={() => onProjectChange(project.id)} style={[styles.projectChip, { backgroundColor: selectedProjectId === project.id ? theme.secondaryForeground : theme.card, borderColor: theme.border }]}><Text numberOfLines={1} style={[styles.projectChipText, { color: selectedProjectId === project.id ? theme.primaryForeground : theme.mutedForeground }]}>{project.title}</Text></Pressable>)}
        </ScrollView>
        <SectionTitle theme={theme} title={mode === 'Музыка' ? 'Жанр' : mode === 'Видео' ? 'Длительность' : 'Качество'} />
        <View style={styles.optionRow}>{(mode === 'Музыка' ? ['Cinematic pop', 'Electronic', 'Lo-fi'] : mode === 'Видео' ? ['5 сек', '10 сек'] : ['Стандарт', 'HD']).map((item, index) => <View key={item} style={[styles.option, { backgroundColor: index === 0 ? theme.secondaryForeground : theme.card, borderColor: theme.border }]}><Text style={[styles.optionText, { color: index === 0 ? theme.primaryForeground : theme.mutedForeground }]}>{item}</Text></View>)}</View>
        <SectionTitle theme={theme} title={mode === 'Музыка' ? 'Бриф для трека' : 'Промпт'} />
        <TextInput testID="generation-prompt" value={prompt} onChangeText={onPromptChange} multiline style={[styles.textInput, { backgroundColor: theme.elevated, borderColor: theme.input, color: theme.foreground }]} placeholderTextColor={theme.mutedForeground} />
        <View style={[styles.creditNotice, { backgroundColor: theme.card, borderColor: theme.border }]}><Feather name="credit-card" size={15} color={theme.success} /><Text style={[styles.creditNoticeText, { color: theme.mutedForeground }]}>Доступно {credits} кредитов</Text></View>
        <Pressable testID="generate-button" onPress={onGenerate} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Feather name={mode === 'Музыка' ? 'music' : 'zap'} size={16} color={theme.primaryForeground} /><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Создать · {cost} кредита</Text></Pressable>
      </View>
    </ScrollView>
  );
}

function ProfileScreen({
  theme,
  credits,
  user,
  projects,
  generations,
  ledger,
  profileTab,
  isDark,
  avatarUrl,
  onToggleTheme,
  onProfileTabChange,
  onToast,
  onCreateProject,
  onSignOut,
}: {
  theme: Theme;
  credits: number;
  user?: User;
  projects: Project[];
  generations: GenerationJob[];
  ledger: CreditLedgerEntry[];
  profileTab: 'Все' | 'Проекты' | 'Генерации';
  isDark: boolean;
  avatarUrl?: string;
  onToggleTheme: () => void;
  onProfileTabChange: (value: 'Все' | 'Проекты' | 'Генерации') => void;
  onToast: (message: string) => void;
  onCreateProject: () => void;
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
      <View style={styles.pagePadding}><View style={[styles.planCard, { backgroundColor: theme.card, borderColor: theme.border }]}><View><Text style={[styles.cardTitle, { color: theme.foreground }]}>Free Studio</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Осталось {credits} из 10 кредитов</Text></View><View style={[styles.planButton, { backgroundColor: theme.primary }]}><Text style={[styles.planButtonText, { color: theme.primaryForeground }]}>Тарифы</Text></View><View style={[styles.planTrack, { backgroundColor: theme.input }]}><View style={[styles.planValue, { backgroundColor: theme.tint, width: `${credits * 10}%` }]} /></View></View>
        <View style={styles.profileIdentity}><LinearGradient colors={[theme.primary, theme.success]} style={styles.avatar}>{avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.avatarImage} /> : <Image source={meduhaMark} style={[styles.avatarMark, { tintColor: theme.primaryForeground }]} resizeMode="contain" />}</LinearGradient><View style={styles.flexOne}><Text style={[styles.profileName, { color: theme.foreground }]}>{displayName}</Text><Text style={[styles.profileHandle, { color: theme.mutedForeground }]}>{handle} · креатор</Text><Text style={[styles.profileBio, { color: theme.secondaryForeground }]}>Кинематографичные истории и движение.</Text></View></View>
        <View style={styles.metrics}><Text style={[styles.metric, { color: theme.mutedForeground }]}><Text style={[styles.metricNumber, { color: theme.foreground }]}>{projects.length} </Text>проектов</Text><Text style={[styles.metric, { color: theme.mutedForeground }]}><Text style={[styles.metricNumber, { color: theme.foreground }]}>{generations.length} </Text>генераций</Text></View>
        <View style={[styles.statRow, { backgroundColor: theme.border }]}>{[['Free', 'План'], [String(credits), 'Кредиты']].map(([value, label]) => <View key={label} style={[styles.stat, { backgroundColor: theme.card }]}><Text style={[styles.statValue, { color: theme.foreground }]}>{value}</Text><Text style={[styles.statLabel, { color: theme.mutedForeground }]}>{label}</Text></View>)}</View>
        <Pressable onPress={onCreateProject} style={[styles.primaryButton, { backgroundColor: theme.primary }]}><Feather name="folder-plus" size={16} color={theme.primaryForeground} /><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Новый проект</Text></Pressable>
        {settingsOpen ? <View style={[styles.settingsPanel, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.settingsTitle, { color: theme.foreground }]}>Настройки</Text><View style={styles.settingRow}><View><Text style={[styles.cardTitle, { color: theme.foreground }]}>Оформление</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{isDark ? 'Тёмная тема' : 'Светлая тема'}</Text></View><Pressable onPress={onToggleTheme} style={[styles.settingAction, { backgroundColor: theme.secondary }]}><Text style={[styles.settingsText, { color: theme.secondaryForeground }]}>Изменить</Text></Pressable></View></View> : null}
        <View style={[styles.profileTabs, { backgroundColor: theme.card, borderColor: theme.border }]}>{(['Все', 'Проекты', 'Генерации'] as const).map((item) => <Pressable key={item} onPress={() => onProfileTabChange(item)} style={[styles.profileTab, { backgroundColor: profileTab === item ? theme.primaryForeground : 'transparent' }]}><Text style={[styles.profileTabText, { color: profileTab === item ? theme.secondaryForeground : theme.mutedForeground }]}>{item}</Text></Pressable>)}</View>
        {profileItems.length === 0 ? <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.stateTitle, { color: theme.foreground }]}>Здесь появятся ваши работы</Text><Text style={[styles.stateText, { color: theme.mutedForeground }]}>Создайте проект или первую генерацию в Studio.</Text></View> : <View style={styles.profileGrid}>{profileItems.map((item, index) => <View key={item.id} style={styles.profileArtwork}><Art theme={theme} index={index} style={styles.profileArt} /><LinearGradient colors={['transparent', theme.background]} style={styles.profileOverlay} /><Text numberOfLines={2} style={[styles.profileArtworkName, { color: theme.primaryForeground }]}>{item.name}</Text></View>)}</View>}
        <SectionTitle theme={theme} title="Кредиты" caption="Последние операции по балансу." />
        {ledger.length === 0 ? <Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Операций пока нет.</Text> : <View style={styles.ledgerList}>{ledger.slice(0, 4).map((entry) => <View key={entry.id} style={[styles.ledgerRow, { backgroundColor: theme.card, borderColor: theme.border }]}><View><Text style={[styles.cardTitle, { color: theme.foreground }]}>{creditReasonLabel(entry.reason)}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{new Date(entry.createdAt).toLocaleDateString('ru-RU')}</Text></View><Text style={[styles.ledgerAmount, { color: entry.amount > 0 ? theme.success : theme.tint }]}>{entry.amount > 0 ? '+' : ''}{entry.amount}</Text></View>)}</View>}
        <Pressable testID="sign-out" onPress={onSignOut} style={[styles.signOutButton, { borderColor: theme.border }]}><Feather name="log-out" size={15} color={theme.tint} /><Text style={[styles.signOutText, { color: theme.tint }]}>Выйти из аккаунта</Text></Pressable>
      </View>
    </KeyboardAwareScrollViewCompat>
  );
}

function BottomNav({ theme, active, bottom, onNavigate, onCreate }: { theme: Theme; active: AppScreen; bottom: number; onNavigate: (screen: AppScreen) => void; onCreate: () => void }) {
  const items: { id: AppScreen; label: string; icon: keyof typeof Feather.glyphMap }[] = [
    { id: 'feed', label: 'Лента', icon: 'rss' },
    { id: 'history', label: 'История', icon: 'clock' },
    { id: 'studio', label: 'Студия', icon: 'star' },
    { id: 'profile', label: 'Профиль', icon: 'user' },
  ];
  return (
    <View style={[styles.bottomNav, { bottom: bottom + 12, backgroundColor: theme.card, borderColor: theme.border }]}>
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

function QuickCreateSheet({ theme, visible, onClose, onChoose }: { theme: Theme; visible: boolean; onClose: () => void; onChoose: (mode: CreationMode) => void }) {
  const options: { name: CreationMode; detail: string; icon: keyof typeof Feather.glyphMap }[] = [
    { name: 'Фото', detail: 'Модель, качество и несколько вариантов', icon: 'image' },
    { name: 'Видео', detail: 'Текст или изображение в движение', icon: 'film' },
    { name: 'Музыка', detail: 'Жанр, длительность и настроение', icon: 'music' },
  ];
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}><Pressable style={[styles.sheetBackdrop, { backgroundColor: theme.overlay }]} onPress={onClose}><Pressable onPress={(event) => event.stopPropagation()} style={[styles.sheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}><View style={[styles.sheetHandle, { backgroundColor: theme.input }]} /><View style={styles.sheetHeading}><View><Text style={[styles.greeting, { color: theme.tint }]}>Быстрая генерация</Text><Text style={[styles.sheetTitle, { color: theme.foreground }]}>Что создаём?</Text></View><Pressable onPress={onClose} accessibilityLabel="Закрыть"><Feather name="x" size={20} color={theme.foreground} /></Pressable></View>{options.map((item) => <Pressable key={item.name} onPress={() => onChoose(item.name)} style={[styles.sheetOption, { backgroundColor: theme.card, borderColor: theme.border }]}><View style={[styles.sheetIcon, { backgroundColor: theme.accent }]}><Feather name={item.icon} size={17} color={theme.tint} /></View><View style={styles.flexOne}><Text style={[styles.cardTitle, { color: theme.foreground }]}>{item.name}</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>{item.detail}</Text></View><Feather name="chevron-right" size={17} color={theme.tint} /></Pressable>)}</Pressable></Pressable></Modal>;
}

function ProjectComposerModal({
  theme,
  visible,
  title,
  loading,
  onChangeTitle,
  onClose,
  onSubmit,
}: {
  theme: Theme;
  visible: boolean;
  title: string;
  loading: boolean;
  onChangeTitle: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
        <Pressable onPress={(event) => event.stopPropagation()} style={[styles.projectModal, { backgroundColor: theme.elevated, borderColor: theme.border }]}>
          <View style={styles.projectModalHeader}><View><Text style={[styles.sheetTitle, { color: theme.foreground }]}>Новый проект</Text><Text style={[styles.cardDetail, { color: theme.mutedForeground }]}>Соберите генерации и материалы в одном месте.</Text></View><Pressable onPress={onClose}><Feather name="x" size={20} color={theme.foreground} /></Pressable></View>
          <TextInput testID="project-title" value={title} onChangeText={onChangeTitle} autoFocus placeholder="Например, Кампания осень" placeholderTextColor={theme.mutedForeground} style={[styles.projectInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.foreground }]} />
          <Pressable testID="create-project" disabled={loading || !title.trim()} onPress={onSubmit} style={[styles.primaryButton, { backgroundColor: theme.primary }, (loading || !title.trim()) && styles.submitDisabled]}>
            {loading ? <ActivityIndicator color={theme.primaryForeground} /> : <><Feather name="folder-plus" size={16} color={theme.primaryForeground} /><Text style={[styles.primaryButtonText, { color: theme.primaryForeground }]}>Создать проект</Text></>}
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  content: { flex: 1 },
  videoContainer: { overflow: 'hidden' },
  scrollContent: { paddingBottom: 130 },
  pagePadding: { paddingHorizontal: 20 },
  header: { height: 64, paddingHorizontal: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1 },
  headerTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 8, gap: 12 },
  heroCopy: { flex: 1, maxWidth: 230 },
  greeting: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  heroTitle: { marginTop: 9, fontSize: 31, lineHeight: 33, letterSpacing: -1.2, fontFamily: 'Inter_700Bold' },
  heroBody: { marginTop: 9, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditCard: { marginTop: 2, minWidth: 100, paddingHorizontal: 10, paddingVertical: 10, borderWidth: 1, borderRadius: 17, alignItems: 'flex-end' },
  creditLabel: { fontSize: 8, fontFamily: 'Inter_400Regular' },
  creditValue: { marginTop: 4, fontSize: 18, fontFamily: 'Inter_700Bold' },
  creditUnit: { fontSize: 8, fontFamily: 'Inter_400Regular' },
  sectionHeader: { marginTop: 25, marginBottom: 10, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  sectionCaption: { marginTop: 4, fontSize: 10, fontFamily: 'Inter_400Regular' },
  sectionAction: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  creationGrid: { flexDirection: 'row', gap: 8 },
  creationCard: { flex: 1, minHeight: 108, padding: 12, borderWidth: 1, borderRadius: 17, justifyContent: 'space-between' },
  cardTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  cardDetail: { marginTop: 4, fontSize: 9, lineHeight: 13, fontFamily: 'Inter_400Regular' },
  badge: { position: 'absolute', top: 9, left: 9, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, fontSize: 8, fontFamily: 'Inter_600SemiBold' },
  templateMosaic: { flexDirection: 'row', gap: 8 },
  templateColumn: { flex: 1, gap: 8 },
  mosaicTemplate: { position: 'relative', overflow: 'hidden', borderRadius: 16 },
  templateCarousel: { gap: 8, paddingRight: 20 },
  carouselCard: { width: 220 },
  wideTemplateCard: { width: '100%', marginTop: 8 },
  mosaicPlay: { position: 'absolute', right: 9, top: 9, width: 27, height: 27, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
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
  artRing: { position: 'absolute', right: -13, top: 14, width: 62, height: 62, borderRadius: 31, borderWidth: 9 },
  artShape: { position: 'absolute', left: 35, bottom: -15, width: 38, height: 76, borderTopLeftRadius: 28, borderTopRightRadius: 28, transform: [{ rotate: '-14deg' }] },
  featuredCard: { overflow: 'hidden', borderRadius: 19 },
  featuredVisual: { position: 'relative', height: 210, overflow: 'hidden', justifyContent: 'flex-end' },
  featuredCopy: { padding: 16 },
  featuredEyebrow: { fontSize: 9, fontFamily: 'Inter_600SemiBold', letterSpacing: 1 },
  featuredTitle: { marginTop: 6, fontSize: 22, lineHeight: 25, fontFamily: 'Inter_700Bold', letterSpacing: -0.7 },
  feedCreateGrid: { flexDirection: 'row', gap: 7 },
  feedCreateCard: { flex: 1, gap: 18, padding: 12, borderWidth: 1, borderRadius: 14 },
  screenTitle: { marginTop: 10, fontSize: 27, lineHeight: 31, letterSpacing: -1, fontFamily: 'Inter_700Bold' },
  screenSubtitle: { marginTop: 8, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  historyList: { marginTop: 24, gap: 10 },
  historyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderRadius: 17, borderWidth: 1 },
  historyArt: { width: 62, height: 62, borderRadius: 12 },
  mediaArtwork: { overflow: 'hidden' },
  mediaTypeIcon: { position: 'absolute', right: 6, bottom: 6, width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: 'rgba(9, 10, 10, 0.7)' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  stateCard: { alignItems: 'center', marginTop: 24, padding: 22, borderRadius: 17, borderWidth: 1 },
  stateTitle: { marginTop: 10, fontSize: 13, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  stateText: { marginTop: 7, fontSize: 11, lineHeight: 17, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  tabRow: { marginTop: 22, gap: 8, paddingBottom: 17 },
  pill: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16, borderWidth: 1 },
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
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 23 },
  modeButton: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 13, borderWidth: 1 },
  modeButtonText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  projectPicker: { gap: 8, paddingRight: 20 },
  projectChip: { maxWidth: 175, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 13, borderWidth: 1 },
  projectChipText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  optionRow: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1 },
  optionText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  textInput: { minHeight: 112, padding: 13, borderRadius: 16, borderWidth: 1, textAlignVertical: 'top', fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  creditNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 11, borderRadius: 13, borderWidth: 1 },
  creditNoticeText: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, marginTop: 21, borderRadius: 16 },
  primaryButtonText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  submitDisabled: { opacity: 0.5 },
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
  ledgerList: { marginTop: 2, gap: 8 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 14, borderWidth: 1 },
  ledgerAmount: { fontSize: 15, fontFamily: 'Inter_700Bold' },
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
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  sheetHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 17, marginBottom: 14 },
  sheetTitle: { marginTop: 4, fontSize: 24, letterSpacing: -0.8, fontFamily: 'Inter_700Bold' },
  sheetOption: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 13, borderRadius: 16, borderWidth: 1 },
  sheetIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  modalBackdrop: { flex: 1, padding: 20, justifyContent: 'center' },
  projectModal: { padding: 20, borderWidth: 1, borderRadius: 22 },
  projectModalHeader: { flexDirection: 'row', gap: 15, alignItems: 'flex-start', justifyContent: 'space-between' },
  projectInput: { minHeight: 52, marginTop: 22, paddingHorizontal: 13, borderWidth: 1, borderRadius: 14, fontSize: 13, fontFamily: 'Inter_400Regular' },
});