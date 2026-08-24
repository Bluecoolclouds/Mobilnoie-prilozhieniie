import { useState } from "react"
import { useListAdminAssets, getListAdminAssetsQueryKey } from "@workspace/api-client-react"
import { Layout } from "@/components/layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate, formatBytes } from "@/lib/utils"
import { ChevronLeft, ChevronRight } from "lucide-react"

export default function Assets() {
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<string>("")
  const [kindFilter, setKindFilter] = useState<any>("")
  
  const pageSize = 20

  const { data, isLoading } = useListAdminAssets({
    page,
    pageSize,
    status: statusFilter || undefined,
    kind: kindFilter || undefined
  }, {
    query: {
      queryKey: getListAdminAssetsQueryKey({ 
        page, pageSize, status: statusFilter || undefined, kind: kindFilter || undefined 
      }),
    }
  })

  return (
    <Layout>
      <div className="space-y-6 flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh-4rem)]">
        <div className="flex items-center justify-between shrink-0">
          <h1 className="text-3xl font-bold tracking-tight">Assets Inventory</h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select 
            className="flex h-10 w-[140px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Statuses</option>
              <option value="uploading">Uploading</option>
            <option value="ready">Ready</option>
          </select>

          <select 
            className="flex h-10 w-[140px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            value={kindFilter}
            onChange={(e) => {
              setKindFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Kinds</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
          </select>
        </div>

        <div className="rounded-md border bg-card flex-1 overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-[100px]">ID</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Original Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  </TableRow>
                ))
              ) : data?.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    No assets found.
                  </TableCell>
                </TableRow>
              ) : (
                data?.data.map((asset) => (
                  <TableRow key={asset.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground truncate max-w-[100px]" title={asset.id}>
                      {asset.id}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{asset.ownerName}</div>
                      <div className="font-mono text-xs text-muted-foreground truncate w-24">{asset.ownerId}</div>
                    </TableCell>
                    <TableCell className="text-sm font-medium truncate max-w-[200px]" title={asset.originalName}>
                      {asset.originalName}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {asset.kind}
                      </Badge>
                      <div className="text-xs text-muted-foreground mt-1 truncate max-w-[100px]">
                        {asset.contentType}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm font-mono text-muted-foreground">
                      {formatBytes(parseInt(asset.sizeBytes, 10))}
                    </TableCell>
                    <TableCell>
                      <Badge variant={asset.status === 'ready' ? 'success' : 'warning'}>
                        {asset.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {formatDate(asset.createdAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {data?.pagination && (
          <div className="flex items-center justify-between shrink-0 py-2">
            <div className="text-sm text-muted-foreground">
              Showing <span className="font-medium">{((page - 1) * pageSize) + 1}</span> to <span className="font-medium">{Math.min(page * pageSize, data.pagination.total)}</span> of <span className="font-medium">{data.pagination.total}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1 || isLoading}
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Prev
              </Button>
              <div className="text-sm font-medium px-2">
                {page} / {data.pagination.totalPages || 1}
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setPage(p => p + 1)}
                disabled={page >= data.pagination.totalPages || isLoading}
              >
                Next
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
