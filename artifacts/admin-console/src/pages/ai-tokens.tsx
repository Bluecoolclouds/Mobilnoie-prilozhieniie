import React, { useState, useMemo } from 'react';
import {
  useGetAdminAiTokens,
  getGetAdminAiTokensQueryKey,
  useListAdminAiModels,
  getListAdminAiModelsQueryKey,
} from '@workspace/api-client-react';
import { 
  BarChart4, 
  RefreshCw, 
  AlertCircle, 
  Activity, 
  Zap,
  Users,
  MessageSquare,
  Cpu,
  Layers
} from 'lucide-react';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Layout } from '@/components/layout';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

type TimeRange = 'today' | '7d' | '30d' | 'all';

function getTimeRangeDates(range: TimeRange) {
  const now = new Date();
  switch (range) {
    case 'today':
      return { from: startOfDay(now).toISOString(), to: endOfDay(now).toISOString() };
    case '7d':
      return { from: startOfDay(subDays(now, 7)).toISOString(), to: endOfDay(now).toISOString() };
    case '30d':
      return { from: startOfDay(subDays(now, 30)).toISOString(), to: endOfDay(now).toISOString() };
    case 'all':
      return { from: undefined, to: undefined };
  }
}

function getAnalyticsErrorMessage(error: unknown): string {
  if (
    typeof error === 'object'
    && error !== null
    && 'status' in error
    && error.status === 400
  ) {
    return 'Проверьте выбранный период и значения фильтров, затем попробуйте снова.';
  }

  return 'Не удалось загрузить аналитику. Попробуйте обновить страницу позже.';
}

function MetricCard({ title, value, subtitle, icon: Icon, testId }: { title: string, value: string | React.ReactNode, subtitle?: string, icon: any, testId: string }) {
  return (
    <div className="bg-card border rounded-xl p-5 shadow-sm flex flex-col justify-between" data-testid={testId}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium text-muted-foreground">{title}</h3>
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div>
        <div className="text-2xl font-bold text-foreground truncate">{value}</div>
        {subtitle && <div className="text-sm text-muted-foreground mt-1">{subtitle}</div>}
      </div>
    </div>
  );
}

function AiTokensContent() {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [modelId, setModelId] = useState<string>('');
  const [scenario, setScenario] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  
  const dates = useMemo(() => getTimeRangeDates(timeRange), [timeRange]);
  
  const { data, isLoading, error, isFetching } = useGetAdminAiTokens({
    from: dates.from,
    to: dates.to,
    all: timeRange === 'all' ? true : undefined,
    modelId: modelId || undefined,
    scenario: scenario || undefined,
    status: status || undefined,
  }, {
    query: {
      queryKey: getGetAdminAiTokensQueryKey({ 
        from: dates.from, 
        to: dates.to,
        all: timeRange === 'all' ? true : undefined,
        modelId: modelId || undefined,
        scenario: scenario || undefined,
        status: status || undefined,
      }),
    }
  });

  const { data: modelsResponse } = useListAdminAiModels({
    query: { queryKey: getListAdminAiModelsQueryKey() }
  });
  
  const getModelName = (id: string) => {
    if (!modelsResponse?.data) return id;
    const model = modelsResponse.data.find(m => m.id === id || m.providerModelId === id);
    return model ? model.displayName : id;
  };

  const summary = data?.summary;
  const requests = summary?.requests || 0;
  
  const formatTokens = (val: number) => {
    if (val >= 1000000) return (val / 1000000).toFixed(2) + 'M';
    if (val >= 1000) return (val / 1000).toFixed(1) + 'k';
    return val.toString();
  };

  const chartData = data?.byDay?.map(day => ({
    ...day,
    name: format(new Date(day.key), 'd MMM', { locale: ru })
  })) || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            Аналитика токенов
            {isFetching && <RefreshCw className="w-5 h-5 text-muted-foreground animate-spin" />}
          </h1>
          <p className="text-muted-foreground">
            Статистика использования AI-моделей, потребления токенов и активности пользователей.
          </p>
        </div>
        
        <div className="flex bg-muted/50 p-1 rounded-lg border w-fit">
          {(['today', '7d', '30d', 'all'] as TimeRange[]).map((range) => (
            <button
              key={range}
              data-testid={`button-range-${range}`}
              onClick={() => setTimeRange(range)}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${
                timeRange === range 
                  ? 'bg-background shadow-sm text-foreground' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/80'
              }`}
            >
              {range === 'today' ? 'Сегодня' : range === '7d' ? '7 Дней' : range === '30d' ? '30 Дней' : 'Все время'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-card p-4 rounded-xl border shadow-sm">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">Модель</label>
          <select 
            className="w-full bg-background border border-input rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            data-testid="filter-model"
          >
            <option value="">Все модели</option>
            {modelsResponse?.data?.map(m => (
              <option key={m.id} value={m.providerModelId}>{m.displayName}</option>
            ))}
          </select>
        </div>
        
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">Сценарий</label>
          <input 
            type="text"
            className="w-full bg-background border border-input rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Например: chat, generation..."
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            data-testid="filter-scenario"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground">Статус</label>
          <select 
            className="w-full bg-background border border-input rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            data-testid="filter-status"
          >
            <option value="">Все статусы</option>
            <option value="completed">Успешно</option>
            <option value="failed">Ошибка</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" data-testid="status-error">
          <div className="flex items-center gap-2 font-semibold mb-2">
            <AlertCircle className="w-5 h-5" />
            Не удалось загрузить аналитику
          </div>
          <p className="text-sm" data-testid="status-error-message">{getAnalyticsErrorMessage(error)}</p>
        </div>
      ) : isLoading && !data ? (
        <div className="flex items-center justify-center h-64 text-muted-foreground" data-testid="status-loading">
          <RefreshCw className="w-6 h-6 animate-spin" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard 
              testId="metric-total-tokens"
              title="Всего токенов"
              value={formatTokens(summary?.totalTokens || 0)}
              subtitle="За выбранный период"
              icon={Zap}
            />
            <MetricCard 
              testId="metric-prompt-tokens"
              title="Токены промптов"
              value={formatTokens(summary?.promptTokens || 0)}
              subtitle={`${((summary?.promptTokens || 0) / Math.max(summary?.totalTokens || 1, 1) * 100).toFixed(0)}% от общего числа`}
              icon={MessageSquare}
            />
            <MetricCard 
              testId="metric-completion-tokens"
              title="Токены генерации"
              value={formatTokens(summary?.completionTokens || 0)}
              subtitle={`${((summary?.completionTokens || 0) / Math.max(summary?.totalTokens || 1, 1) * 100).toFixed(0)}% от общего числа`}
              icon={Layers}
            />
            <MetricCard 
              testId="metric-requests"
              title="Запросы"
              value={requests.toLocaleString()}
              subtitle={`${summary?.failedRequests || 0} ошибок`}
              icon={Activity}
            />
          </div>

          {/* Daily Chart */}
          <div className="bg-card border rounded-xl p-6 shadow-sm">
            <h3 className="font-bold text-lg mb-6 flex items-center gap-2">
              <BarChart4 className="w-5 h-5 text-primary" />
              График потребления
            </h3>
            {data?.chartFrom && (
              <p className="text-sm text-muted-foreground -mt-4 mb-5">
                Дневная детализация с {format(new Date(data.chartFrom), 'd MMMM yyyy', { locale: ru })}.
              </p>
            )}
            <div className="h-[300px] w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted))" />
                    <XAxis 
                      dataKey="name" 
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      dy={10}
                    />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={formatTokens}
                    />
                    <Tooltip 
                      cursor={{ fill: 'hsl(var(--muted)/0.4)' }}
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--card-foreground))', borderRadius: '0.5rem' }}
                    />
                    <Bar dataKey="promptTokens" stackId="a" fill="hsl(var(--primary) / 0.5)" name="Промпты" />
                    <Bar dataKey="completionTokens" stackId="a" fill="hsl(var(--primary))" name="Генерация" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                  Нет данных для графика за этот период
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Model Table */}
            <div className="bg-card border rounded-xl overflow-hidden shadow-sm flex flex-col">
              <div className="px-6 py-4 border-b flex justify-between items-center bg-muted/20">
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-primary" />
                  По моделям
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground font-medium border-b">
                    <tr>
                      <th className="px-6 py-3 whitespace-nowrap">Модель</th>
                      <th className="px-6 py-3 text-right whitespace-nowrap">Запросы</th>
                      <th className="px-6 py-3 text-right whitespace-nowrap">Токены</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data?.byModel.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-6 py-8 text-center text-muted-foreground">
                          Нет данных
                        </td>
                      </tr>
                    ) : data?.byModel.sort((a, b) => b.totalTokens - a.totalTokens).map((item) => (
                      <tr key={item.key} className="hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-3 font-medium text-foreground">{getModelName(item.key)}</td>
                        <td className="px-6 py-3 text-right text-muted-foreground">{item.requests.toLocaleString()}</td>
                        <td className="px-6 py-3 text-right font-mono text-primary font-medium">{formatTokens(item.totalTokens)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Users Table */}
            <div className="bg-card border rounded-xl overflow-hidden shadow-sm flex flex-col">
              <div className="px-6 py-4 border-b flex justify-between items-center bg-muted/20">
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary" />
                  Топ пользователей
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground font-medium border-b">
                    <tr>
                      <th className="px-6 py-3 whitespace-nowrap">Пользователь</th>
                      <th className="px-6 py-3 text-right whitespace-nowrap">Запросы</th>
                      <th className="px-6 py-3 text-right whitespace-nowrap">Токены</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data?.byUser.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-6 py-8 text-center text-muted-foreground">
                          Нет данных
                        </td>
                      </tr>
                    ) : data?.byUser.sort((a, b) => b.totalTokens - a.totalTokens).slice(0, 10).map((user) => (
                      <tr key={user.userId} className="hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-3">
                          <div className="font-medium text-foreground">{user.userName || 'Неизвестный'}</div>
                          <div className="text-xs text-muted-foreground font-mono">{user.userId.substring(0, 8)}...</div>
                        </td>
                        <td className="px-6 py-3 text-right text-muted-foreground">{user.requests.toLocaleString()}</td>
                        <td className="px-6 py-3 text-right font-mono text-primary font-medium">{formatTokens(user.totalTokens)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AiTokens() {
  return (
    <Layout>
      <AiTokensContent />
    </Layout>
  );
}
