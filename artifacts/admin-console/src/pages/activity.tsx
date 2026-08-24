import { useListAdminActivity, getListAdminActivityQueryKey } from "@workspace/api-client-react"
import { Layout } from "@/components/layout"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate } from "@/lib/utils"

export default function Activity() {
  const { data, isLoading } = useListAdminActivity({ limit: 50 }, {
    query: {
      queryKey: getListAdminActivityQueryKey({ limit: 50 }),
    }
  })

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight">Recent Activity</h1>
        </div>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 space-y-6">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex gap-4">
                    <Skeleton className="h-6 w-16 shrink-0" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : data?.data.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">
                No activity logged yet.
              </div>
            ) : (
              <div className="divide-y">
                {data?.data.map((activity) => (
                  <div key={activity.id} className="p-6 hover:bg-muted/30 transition-colors flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                    <div className="w-[140px] shrink-0">
                      <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">
                        {formatDate(activity.createdAt)}
                      </span>
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className="uppercase text-[10px] tracking-wide font-semibold">
                          {activity.type}
                        </Badge>
                        <h3 className="font-semibold text-sm truncate">{activity.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {activity.detail}
                      </p>
                    </div>

                    {activity.status && (
                      <div className="shrink-0">
                        <Badge variant={
                          activity.status === 'success' || activity.status === 'completed' ? 'success' : 
                          activity.status === 'failed' || activity.status === 'error' ? 'destructive' : 
                          'secondary'
                        }>
                          {activity.status}
                        </Badge>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  )
}
