import { useGetAdminOverview, getGetAdminOverviewQueryKey } from "@workspace/api-client-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { 
  Users, Layers, FolderGit2, ImageIcon, Activity, Coins, Server, CheckCircle2, XCircle 
} from "lucide-react"
import { formatBytes, formatDate } from "@/lib/utils"
import { Layout } from "@/components/layout"

export default function Overview() {
  const { data: overview, isLoading, error } = useGetAdminOverview({
    query: {
      queryKey: getGetAdminOverviewQueryKey()
    }
  })

  if (error) {
    return (
      <Layout>
        <div className="p-6 bg-destructive/10 border border-destructive/20 text-destructive rounded-md">
          Failed to load overview data. Ensure you are authenticated and have admin privileges.
        </div>
      </Layout>
    )
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight">System Overview</h1>
          {overview && (
            <div className="text-sm text-muted-foreground">
              Last updated: {formatDate(overview.generatedAt)}
            </div>
          )}
        </div>

        {/* System Health */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-6 flex flex-row items-center gap-4">
              <div className="p-3 bg-primary/10 text-primary rounded-full">
                <Server className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-muted-foreground">API Status</p>
                {isLoading ? (
                  <Skeleton className="h-6 w-20 mt-1" />
                ) : (
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-2xl font-bold capitalize">
                      {overview?.health.status}
                    </span>
                    {overview?.health.status === 'ok' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <XCircle className="w-5 h-5 text-destructive" />
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 flex flex-row items-center gap-4">
              <div className="p-3 bg-primary/10 text-primary rounded-full">
                <Server className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-muted-foreground">Database</p>
                {isLoading ? (
                  <Skeleton className="h-6 w-20 mt-1" />
                ) : (
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-2xl font-bold capitalize">
                      {overview?.health.database}
                    </span>
                    {overview?.health.database === 'ok' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <XCircle className="w-5 h-5 text-destructive" />
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex flex-row items-center gap-4">
              <div className="p-3 bg-primary/10 text-primary rounded-full">
                <ImageIcon className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-muted-foreground">Storage Used</p>
                {isLoading ? (
                  <Skeleton className="h-6 w-24 mt-1" />
                ) : (
                  <p className="text-2xl font-bold mt-1">
                    {formatBytes(overview?.metrics.storageBytes || 0)}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex flex-row items-center gap-4">
              <div className="p-3 bg-primary/10 text-primary rounded-full">
                <Coins className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-muted-foreground">Total Credits Issued</p>
                {isLoading ? (
                  <Skeleton className="h-6 w-16 mt-1" />
                ) : (
                  <p className="text-2xl font-bold mt-1">
                    {overview?.metrics.credits.toLocaleString()}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <MetricCard 
            title="Total Users" 
            value={overview?.metrics.users} 
            icon={Users} 
            loading={isLoading} 
          />
          <MetricCard 
            title="Generations" 
            value={overview?.metrics.generations} 
            icon={Layers} 
            loading={isLoading} 
          />
          <MetricCard 
            title="Assets" 
            value={overview?.metrics.assets} 
            icon={ImageIcon} 
            loading={isLoading} 
          />
          <MetricCard 
            title="Projects" 
            value={overview?.metrics.projects} 
            icon={FolderGit2} 
            loading={isLoading} 
          />
        </div>

        {/* Two column layout for Statuses and Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium uppercase text-muted-foreground tracking-wider">
                  Generation Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overview?.generationStatuses.map(s => (
                      <div key={s.status} className="flex justify-between items-center text-sm">
                        <Badge variant={s.status === 'completed' ? 'success' : s.status === 'failed' ? 'destructive' : 'secondary'}>
                          {s.status}
                        </Badge>
                        <span className="font-medium">{s.count.toLocaleString()}</span>
                      </div>
                    ))}
                    {(!overview?.generationStatuses || overview.generationStatuses.length === 0) && (
                      <div className="text-sm text-muted-foreground">No generation data</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium uppercase text-muted-foreground tracking-wider">
                  Asset Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overview?.assetStatuses.map(s => (
                      <div key={s.status} className="flex justify-between items-center text-sm">
                        <Badge variant={s.status === 'ready' ? 'success' : s.status === 'pending' ? 'warning' : 'secondary'}>
                          {s.status}
                        </Badge>
                        <span className="font-medium">{s.count.toLocaleString()}</span>
                      </div>
                    ))}
                    {(!overview?.assetStatuses || overview.assetStatuses.length === 0) && (
                      <div className="text-sm text-muted-foreground">No asset data</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2">
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="text-sm font-medium uppercase text-muted-foreground tracking-wider flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3, 4, 5].map(i => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {overview?.recentActivity.map(activity => (
                      <div key={activity.id} className="flex items-start gap-4 pb-4 border-b last:border-0 last:pb-0">
                        <div className="mt-0.5">
                          <Badge variant="outline" className="text-[10px] uppercase">{activity.type}</Badge>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-baseline gap-2">
                            <p className="text-sm font-medium truncate">{activity.title}</p>
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(activity.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            {activity.detail}
                          </p>
                          {activity.status && (
                            <Badge variant="secondary" className="mt-2 text-[10px] uppercase">
                              {activity.status}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                    {(!overview?.recentActivity || overview.recentActivity.length === 0) && (
                      <div className="text-center py-8 text-muted-foreground">
                        No recent activity found.
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  )
}

function MetricCard({ title, value, icon: Icon, loading }: { title: string, value?: number, icon: any, loading: boolean }) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex justify-between items-start">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p className="text-3xl font-bold">{value?.toLocaleString() || 0}</p>
            )}
          </div>
          <div className="p-2 bg-muted rounded-md text-muted-foreground">
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
