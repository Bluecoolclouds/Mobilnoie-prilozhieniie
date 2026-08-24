import { useAuth, useClerk } from "@clerk/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertCircle, LockKeyhole, Settings2 } from "lucide-react"
import { Link } from "wouter"

type AccessState = "signed-out" | "loading" | "forbidden" | "unconfigured" | "error"

const ACCESS_COPY: Record<AccessState, { title: string; description: string; detail: string }> = {
  "signed-out": {
    title: "Доступ к панели",
    description: "Защищённая операционная консоль Meduha.",
    detail: "Войдите с аккаунтом, который добавлен в список администраторов.",
  },
  loading: {
    title: "Проверяем доступ",
    description: "Защищённая операционная консоль Meduha.",
    detail: "Загружаем сессию и проверяем права администратора.",
  },
  forbidden: {
    title: "Нет прав администратора",
    description: "Этот аккаунт не входит в allowlist панели.",
    detail: "Войдите с другим аккаунтом или попросите владельца проекта добавить ваш Clerk user ID.",
  },
  unconfigured: {
    title: "Панель ещё не настроена",
    description: "Доступ закрыт, пока не задан allowlist администраторов.",
    detail: "Владелец проекта должен добавить ADMIN_CLERK_USER_IDS в защищённую конфигурацию.",
  },
  error: {
    title: "Не удалось проверить доступ",
    description: "Сервер панели временно не ответил.",
    detail: "Обновите страницу. Если ошибка повторится, проверьте API-сервер.",
  },
}

export default function Access({ state = "signed-out" }: { state?: AccessState }) {
  const { isSignedIn } = useAuth()
  const { signOut } = useClerk()
  const copy = ACCESS_COPY[state]
  const isSetupIssue = state === "unconfigured"
  const Icon = isSetupIssue ? Settings2 : state === "error" ? AlertCircle : LockKeyhole

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-lg border-muted">
        <CardHeader className="text-center space-y-4 pb-8">
          <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center text-primary">
            <Icon className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <CardTitle className="text-2xl">{copy.title}</CardTitle>
            <CardDescription className="text-base">
              {copy.description}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="p-4 bg-secondary/50 rounded-lg text-sm text-secondary-foreground text-center">
            {copy.detail}
          </div>
          {state === "signed-out" ? (
            <Button className="w-full" size="lg" asChild>
              <Link href="/sign-in">Войти в панель</Link>
            </Button>
          ) : isSignedIn ? (
            <Button className="w-full" size="lg" variant="outline" onClick={() => signOut()}>
              Выйти и сменить аккаунт
            </Button>
          ) : (
            <Button className="w-full" size="lg" asChild>
              <Link href="/sign-in">Перейти ко входу</Link>
            </Button>
          )}
          <p className="text-xs text-center text-muted-foreground">
            Данные панели доступны только после серверной проверки роли.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
