import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ClerkProvider,
  SignIn,
  SignUp,
  useAuth,
  useClerk,
} from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  getGetAdminOverviewQueryKey,
  setAuthTokenGetter,
  useBootstrapAdmin,
  useGetAdminOverview,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  Redirect,
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

import Overview from '@/pages/overview';
import Users from '@/pages/users';
import Generations from '@/pages/generations';
import Assets from '@/pages/assets';
import Projects from '@/pages/projects';
import Credits from '@/pages/credits';
import Activity from '@/pages/activity';
import Access from '@/pages/access';
import AiModels from '@/pages/ai-models';
import AiCosts from '@/pages/ai-costs';
import AiTokens from '@/pages/ai-tokens';
import VideoTemplates from '@/pages/video-templates';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: 'hsl(2 54% 51%)',
    colorForeground: 'hsl(200 19% 18%)',
    colorMutedForeground: 'hsl(200 10% 45%)',
    colorDanger: 'hsl(0 84% 60%)',
    colorBackground: 'hsl(45 20% 98%)',
    colorInput: 'hsl(45 25% 96%)',
    colorInputForeground: 'hsl(200 19% 18%)',
    colorNeutral: 'hsl(45 15% 85%)',
    fontFamily: 'Inter, sans-serif',
    borderRadius: '0.5rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[hsl(45_20%_98%)] rounded-xl w-[440px] max-w-full overflow-hidden border border-[hsl(45_15%_85%)] shadow-xl',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[hsl(200_19%_18%)]',
    headerSubtitle: 'text-[hsl(200_10%_45%)]',
    socialButtonsBlockButtonText: 'text-[hsl(200_19%_18%)]',
    formFieldLabel: 'text-[hsl(200_19%_18%)]',
    footerActionLink: 'text-[hsl(2_54%_51%)]',
    footerActionText: 'text-[hsl(200_10%_45%)]',
    dividerText: 'text-[hsl(200_10%_45%)]',
    identityPreviewEditButton: 'text-[hsl(2_54%_51%)]',
    formFieldSuccessText: 'text-emerald-700',
    alertText: 'text-[hsl(200_19%_18%)]',
    logoBox: 'mb-3',
    logoImage: 'w-10 h-10',
    socialButtonsBlockButton: 'border-[hsl(45_15%_85%)]',
    formButtonPrimary: 'bg-[hsl(2_54%_51%)] hover:bg-[hsl(2_54%_44%)]',
    formFieldInput: 'bg-[hsl(45_25%_96%)] text-[hsl(200_19%_18%)] border-[hsl(45_15%_85%)]',
    footerAction: 'border-t border-[hsl(45_15%_85%)]',
    dividerLine: 'bg-[hsl(45_15%_85%)]',
    alert: 'bg-[hsl(45_25%_96%)]',
    otpCodeFieldInput: 'bg-[hsl(45_25%_96%)]',
    formFieldRow: 'gap-2',
    main: 'gap-4',
  },
};

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Overview} />
        <Route path="/users" component={Users} />
        <Route path="/generations" component={Generations} />
        <Route path="/assets" component={Assets} />
        <Route path="/projects" component={Projects} />
        <Route path="/credits" component={Credits} />
        <Route path="/activity" component={Activity} />
        <Route path="/video-templates" component={VideoTemplates} />
        <Route path="/access" component={AccessRoute} />
        <Route path="/ai-models" component={AiModels} />
        <Route path="/ai-costs" component={AiCosts} />
        <Route path="/ai-tokens" component={AiTokens} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function AccessRoute() {
  return <Access />;
}

function SignInPage() {
  return (
    <div className="min-h-[100dvh] bg-background px-4 py-10 flex items-center justify-center">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="min-h-[100dvh] bg-background px-4 py-10 flex items-center justify-center">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function AdminAccessBoundary() {
  const { getToken } = useAuth();
  const [isAuthBridgeReady, setIsAuthBridgeReady] = useState(false);

  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    setIsAuthBridgeReady(true);

    return () => {
      setAuthTokenGetter(null);
    };
  }, [getToken]);

  const { data, isLoading, error } = useGetAdminOverview({
    query: {
      enabled: isAuthBridgeReady,
      queryKey: getGetAdminOverviewQueryKey(),
    },
  });
  const bootstrapMutation = useBootstrapAdmin();
  const status = getErrorStatus(error);

  async function bootstrapAdmin(code: string): Promise<void> {
    await bootstrapMutation.mutateAsync({ data: { code } });
    await queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
  }

  if (!isAuthBridgeReady || isLoading) {
    return <Access state="loading" />;
  }

  if (status === 403) {
    return <Access state="forbidden" />;
  }

  if (status === 428) {
    return (
      <Access
        state="unconfigured"
        onBootstrap={bootstrapAdmin}
        isBootstrapping={bootstrapMutation.isPending}
        bootstrapError={getBootstrapErrorMessage(bootstrapMutation.error)}
      />
    );
  }

  if (status === 503) {
    return <Access state="not-configured" />;
  }

  if (error || !data) {
    return <Access state="error" />;
  }

  return <Router />;
}

function AuthenticatedConsole() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <Access state="loading" />;
  }

  if (!isSignedIn) {
    return <Access state="signed-out" />;
  }

  return <AdminAccessBoundary />;
}

function getErrorStatus(error: unknown): number | null {
  if (
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof error.status === 'number'
  ) {
    return error.status;
  }
  return null;
}

function getBootstrapErrorMessage(error: unknown): string | null {
  if (!error) return null;
  const status = getErrorStatus(error);
  if (status === 403) {
    return "Код неверный или администратор уже был назначен."
  }
  if (status === 409) {
    return "Администратор уже настроен через allowlist."
  }
  if (status === 503) {
    return "Код первоначальной настройки пока не задан в защищённой конфигурации."
  }
  return "Не удалось назначить администратора. Попробуйте ещё раз."
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => addListener(({ user }) => {
    const nextUserId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== nextUserId) {
      queryClient.clear();
    }
    previousUserId.current = nextUserId;
  }), [addListener]);

  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Вход в Meduha', subtitle: 'Войдите с авторизованным аккаунтом администратора' } },
        signUp: { start: { title: 'Регистрация в Meduha', subtitle: 'Новый аккаунт всё равно должен быть одобрен администратором' } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route component={AuthenticatedConsole} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
