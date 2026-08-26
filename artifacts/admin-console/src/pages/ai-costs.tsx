import React, { useState, useMemo } from 'react';
import {
  useGetAdminAiCosts,
  getGetAdminAiCostsQueryKey,
  useListAdminAiModels,
  getListAdminAiModelsQueryKey,
} from '@workspace/api-client-react';
import { 
  BarChart4, 
  RefreshCw, 
  AlertCircle, 
  DollarSign, 
  Activity, 
  Zap,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { Layout } from '@/components/layout';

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
      return { from: new Date(0).toISOString(), to: undefined };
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

function CostGroupList({ items, title, testIdPrefix }: { items: any[], title: string, testIdPrefix: string }) {
  const maxCost = Math.max(...items.map(i => i.providerCostUsd > 0 ? i.providerCostUsd : i.estimatedCostUsd), 0.001);

  return (
    <div className="bg-card border rounded-xl p-6 shadow-sm flex flex-col min-h-[300px]">
      <h3 className="font-bold text-lg mb-6">{title}</h3>
      <div className="space-y-6 flex-1">
        {items.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-8">No usage data for this period</div>
        ) : items.map((item, idx) => {
          const cost = item.providerCostUsd > 0 ? item.providerCostUsd : item.estimatedCostUsd;
          const percentage = Math.min((cost / maxCost) * 100, 100);
          
          return (
            <div key={item.key || idx} data-testid={`${testIdPrefix}-${item.key}`} className="group">
              <div className="flex justify-between text-sm mb-2">
                <span className="font-medium truncate pr-4 text-foreground">{item.key || 'Unknown'}</span>
                <span className="font-mono text-muted-foreground font-medium whitespace-nowrap">
                  ${cost.toFixed(4)}
                </span>
              </div>
              <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-primary h-full rounded-full transition-all duration-500 ease-out" 
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground mt-2">
                <span>{item.requests.toLocaleString()} requests</span>
                <span>{(item.totalTokens / 1000).toFixed(1)}k tokens</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AiCostsContent() {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  
  const dates = useMemo(() => getTimeRangeDates(timeRange), [timeRange]);
  
  const { data, isLoading, error, isFetching } = useGetAdminAiCosts({
    from: dates.from,
    to: dates.to,
  }, {
    query: {
      queryKey: getGetAdminAiCostsQueryKey({ from: dates.from, to: dates.to }),
    }
  });

  const { data: modelsResponse } = useListAdminAiModels({
    query: { queryKey: getListAdminAiModelsQueryKey() }
  });
  
  const getModelName = (modelId: string) => {
    if (!modelsResponse?.data) return modelId;
    const model = modelsResponse.data.find(m => m.id === modelId || m.providerModelId === modelId);
    return model ? model.displayName : modelId;
  };

  if (error) {
    return (
      <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" data-testid="status-error">
        <div className="flex items-center gap-2 font-semibold mb-2">
          <AlertCircle className="w-5 h-5" />
          Не удалось загрузить аналитику затрат
        </div>
        <p className="text-sm" data-testid="status-error-message">{getAnalyticsErrorMessage(error)}</p>
      </div>
    );
  }

  const summary = data?.summary;
  const requests = summary?.requests || 0;
  const successRate = requests > 0 ? ((summary!.successfulRequests / requests) * 100).toFixed(1) : "0.0";
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            AI Costs
            {isFetching && <RefreshCw className="w-5 h-5 text-muted-foreground animate-spin" />}
          </h1>
          <p className="text-muted-foreground">
            Monitor API usage, track token consumption, and audit provider expenses.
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
              {range === 'today' ? 'Today' : range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {isLoading && !data ? (
        <div className="flex items-center justify-center h-64 text-muted-foreground" data-testid="status-loading">
          <RefreshCw className="w-6 h-6 animate-spin" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
            <MetricCard 
              testId="metric-provider-cost"
              title="Provider-reported"
              value={`$${(summary?.providerCostUsd || 0).toFixed(4)}`}
              subtitle={summary?.providerCostUsd ? "Cost returned by APInet" : "Not returned by provider"}
              icon={DollarSign}
            />
            <MetricCard 
              testId="metric-estimated-cost"
              title="Local estimate"
              value={`$${(summary?.estimatedCostUsd || 0).toFixed(4)}`}
              subtitle={summary?.estimatedCostUsd ? "Based on configured token prices" : "Prices are not configured"}
              icon={DollarSign}
            />
            <MetricCard 
              testId="metric-requests"
              title="Total Requests"
              value={requests.toLocaleString()}
              subtitle={`${successRate}% success rate`}
              icon={Activity}
            />
            <MetricCard 
              testId="metric-tokens"
              title="Total Tokens"
              value={((summary?.totalTokens || 0) / 1000).toFixed(1) + 'k'}
              subtitle={`${((summary?.promptTokens || 0) / 1000).toFixed(1)}k prompt / ${((summary?.completionTokens || 0) / 1000).toFixed(1)}k completion`}
              icon={Zap}
            />
            <MetricCard 
              testId="metric-failures"
              title="Failed Requests"
              value={(summary?.failedRequests || 0).toLocaleString()}
              subtitle={summary?.failedRequests ? "Requires attention" : "Everything looks good"}
              icon={AlertCircle}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <CostGroupList 
              title="Spend by Model" 
              items={data?.byModel.map(m => ({...m, key: getModelName(m.key)})).sort((a, b) => (b.providerCostUsd || b.estimatedCostUsd) - (a.providerCostUsd || a.estimatedCostUsd)) || []} 
              testIdPrefix="group-model" 
            />
            <CostGroupList 
              title="Spend by Scenario" 
              items={[...(data?.byScenario || [])].sort((a, b) => (b.providerCostUsd || b.estimatedCostUsd) - (a.providerCostUsd || a.estimatedCostUsd))} 
              testIdPrefix="group-scenario" 
            />
          </div>

          <div className="bg-card border rounded-xl overflow-hidden shadow-sm flex flex-col">
            <div className="px-6 py-4 border-b flex justify-between items-center bg-muted/20">
              <h3 className="font-bold text-lg">Recent AI Requests</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground font-medium border-b">
                  <tr>
                    <th className="px-6 py-3 whitespace-nowrap">Time</th>
                    <th className="px-6 py-3 whitespace-nowrap">User</th>
                    <th className="px-6 py-3 whitespace-nowrap">Scenario / Model</th>
                    <th className="px-6 py-3 text-right whitespace-nowrap">Tokens</th>
                    <th className="px-6 py-3 text-right whitespace-nowrap">Latency</th>
                    <th className="px-6 py-3 text-right whitespace-nowrap">Cost</th>
                    <th className="px-6 py-3 w-28 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data?.data.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                        No requests found in this period.
                      </td>
                    </tr>
                  ) : data?.data.slice(0, 50).map((event) => { // Limit to 50 for density
                    const eventCost = event.providerCostUsd ?? event.estimatedCostUsd ?? 0;
                    return (
                      <tr key={event.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-event-${event.id}`}>
                        <td className="px-6 py-3 whitespace-nowrap text-muted-foreground align-top">
                          {format(new Date(event.createdAt), 'MMM d, HH:mm:ss')}
                        </td>
                        <td className="px-6 py-3 align-top">
                          <div className="font-medium text-foreground">{event.userName}</div>
                          <div className="text-xs text-muted-foreground font-mono">{event.userId.substring(0, 8)}...</div>
                        </td>
                        <td className="px-6 py-3 align-top">
                          <div className="font-medium capitalize text-foreground">{event.scenario}</div>
                          <div className="text-xs text-muted-foreground">{getModelName(event.modelId)}</div>
                        </td>
                        <td className="px-6 py-3 text-right align-top font-mono text-muted-foreground">
                          {event.totalTokens?.toLocaleString() || '—'}
                        </td>
                        <td className="px-6 py-3 text-right align-top font-mono text-muted-foreground">
                          {event.latencyMs ? `${(event.latencyMs / 1000).toFixed(2)}s` : '—'}
                        </td>
                        <td className="px-6 py-3 text-right align-top font-mono text-muted-foreground">
                          {eventCost > 0 ? `$${eventCost.toFixed(4)}` : '—'}
                        </td>
                        <td className="px-6 py-3 align-top">
                          {event.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded text-xs font-medium border border-emerald-500/20">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Success
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-destructive bg-destructive/10 px-2.5 py-1 rounded text-xs font-medium border border-destructive/20" title={event.errorCode || 'Failed'}>
                              <XCircle className="w-3.5 h-3.5" />
                              Error
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data?.data && data.data.length > 50 && (
              <div className="px-6 py-3 border-t bg-muted/20 text-center text-sm text-muted-foreground">
                Showing the 50 most recent requests in this period.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AiCosts() {
  return (
    <Layout>
      <AiCostsContent />
    </Layout>
  );
}
