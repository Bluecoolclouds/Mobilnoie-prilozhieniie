import { useState, type FormEvent } from "react"
import { useAuth, useClerk } from "@clerk/react"
import {
  bootstrapAdminBodyCodeMax,
  bootstrapAdminBodyCodeMin,
} from "@workspace/api-zod"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, LockKeyhole, Settings2 } from "lucide-react"
import { Link } from "wouter"

type AccessState = "signed-out" | "loading" | "forbidden" | "unconfigured" | "not-configured" | "error"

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
    title: "Настройте доступ администратора",
    description: "Введите одноразовый код владельца, чтобы назначить этот аккаунт администратором.",
    detail: "Код работает только до первого успешного назначения и не сохраняется в браузере.",
  },
  "not-configured": {
    title: "Панель ещё не настроена",
    description: "Код первоначальной настройки администратора не задан.",
    detail: "Добавьте ADMIN_BOOTSTRAP_TOKEN в защищённую конфигурацию и обновите страницу.",
  },
  error: {
    title: "Не удалось проверить доступ",
    description: "Сервер панели временно не ответил.",
    detail: "Обновите страницу. Если ошибка повторится, проверьте API-сервер.",
  },
}

type AccessProps = {
  state?: AccessState
  onBootstrap?: (code: string) => Promise<void>
  isBootstrapping?: boolean
  bootstrapError?: string | null
}

const BOOTSTRAP_CODE_MIN_LENGTH = bootstrapAdminBodyCodeMin
const BOOTSTRAP_CODE_MAX_LENGTH = bootstrapAdminBodyCodeMax

export default function Access({
  state = "signed-out",
  onBootstrap,
  isBootstrapping = false,
  bootstrapError = null,
}: AccessProps) {
  const { isSignedIn } = useAuth()
  const { signOut } = useClerk()
  const [bootstrapCode, setBootstrapCode] = useState("")
  const copy = ACCESS_COPY[state]
  const isSetupIssue = state === "unconfigured"
  const Icon = isSetupIssue ? Settings2 : state === "error" ? AlertCircle : LockKeyhole

  async function handleBootstrap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!onBootstrap || !bootstrapCode) return
    await onBootstrap(bootstrapCode)
  }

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
          {state === "unconfigured" && isSignedIn && onBootstrap ? (
            <form className="space-y-4" onSubmit={(event) => void handleBootstrap(event)}>
              <div className="space-y-2 text-left">
                <Label htmlFor="admin-bootstrap-code">Одноразовый код владельца</Label>
                <Input
                  id="admin-bootstrap-code"
                  value={bootstrapCode}
                  onChange={(event) => setBootstrapCode(event.target.value)}
                  type="password"
                  minLength={BOOTSTRAP_CODE_MIN_LENGTH}
                  maxLength={BOOTSTRAP_CODE_MAX_LENGTH}
                  autoComplete="off"
                  required
                  disabled={isBootstrapping}
                />
                <p className="text-xs text-muted-foreground">
                  От {BOOTSTRAP_CODE_MIN_LENGTH} до {BOOTSTRAP_CODE_MAX_LENGTH} символов.
                </p>
              </div>
              {bootstrapError ? (
                <p className="text-sm text-destructive text-center">{bootstrapError}</p>
              ) : null}
              <Button className="w-full" size="lg" type="submit" disabled={isBootstrapping}>
                {isBootstrapping ? "Назначаем администратора…" : "Назначить этот аккаунт администратором"}
              </Button>
            </form>
          ) : state === "signed-out" ? (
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
