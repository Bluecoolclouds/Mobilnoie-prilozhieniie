import { useState } from "react"
import { useListAdminGenerations, getListAdminGenerationsQueryKey } from "@workspace/api-client-react"
import { Layout } from "@/components/layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate } from "@/lib/utils"
import { Search, ChevronLeft, ChevronRight, Filter } from "lucide-react"

export default function Generations() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("")
  const [kindFilter, setKindFilter] = useState<any>("")
  
  const pageSize = 20

  const { data, isLoading } = useListAdminGenerations({
    page,
    pageSize,
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    kind: kindFilter || undefined
  }, {
    query: {
      queryKey: getListAdminGenerationsQueryKey({ 
        page, pageSize, search: debouncedSearch || undefined, status: statusFilter || undefined, kind: kindFilter || undefined 
      }),
    }
  })

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    setDebouncedSearch(search)
  }

  const getStatusBadgeVariant = (status: string) => {
    switch (status.toLowerCase()) {
      case 'failed': return 'destructive'
      case 'queued': return 'warning'
      default: return 'secondary'
    }
  }

  return (
    <Layout>
      <div className="space-y-6 flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh-4rem)]">
        <div className="flex items-center justify-between shrink-0">
          <h1 className="text-3xl font-bold tracking-tight">Generations</h1>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
          <form onSubmit={handleSearchSubmit} className="flex-1 w-full max-w-sm relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search prompts or IDs..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </form>
          
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select 
              className="flex h-10 w-full sm:w-[140px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="failed">Failed</option>
            </select>

            <select 
              className="flex h-10 w-full sm:w-[140px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Kinds</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="music">Music</option>
            </select>
          </div>
        </div>

        <div className="rounded-md border bg-card flex-1 overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-[100px]">ID</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead className="w-[30%]">Prompt</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Created At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-full max-w-xs" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-8 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  </TableRow>
                ))
              ) : data?.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    No generations found.
                  </TableCell>
                </TableRow>
              ) : (
                data?.data.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground truncate max-w-[100px]" title={job.id}>
                      {job.id}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{job.ownerName}</div>
                      <div className="font-mono text-xs text-muted-foreground truncate w-24">{job.ownerId}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-[10px]">{job.kind}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm line-clamp-2" title={job.prompt}>
                        {job.prompt}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusBadgeVariant(job.status)}>
                        {job.status}
                      </Badge>
                      {job.failureCode && (
                        <div className="text-xs text-destructive mt-1 font-mono">
                          {job.failureCode}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm font-medium">
                      {job.creditsCost}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {formatDate(job.createdAt)}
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
