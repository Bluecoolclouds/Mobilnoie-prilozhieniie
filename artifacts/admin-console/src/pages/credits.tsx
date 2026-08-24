import { useState } from "react"
import { useListAdminCredits, getListAdminCreditsQueryKey } from "@workspace/api-client-react"
import { Layout } from "@/components/layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate } from "@/lib/utils"
import { Search, ChevronLeft, ChevronRight } from "lucide-react"

export default function Credits() {
  const [page, setPage] = useState(1)
  const [reasonFilter, setReasonFilter] = useState("")
  const [debouncedReason, setDebouncedReason] = useState("")
  const pageSize = 20

  const { data, isLoading } = useListAdminCredits({
    page,
    pageSize,
    reason: debouncedReason || undefined,
  }, {
    query: {
      queryKey: getListAdminCreditsQueryKey({ page, pageSize, reason: debouncedReason || undefined }),
    }
  })

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    setDebouncedReason(reasonFilter)
  }

  return (
    <Layout>
      <div className="space-y-6 flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh-4rem)]">
        <div className="flex items-center justify-between shrink-0">
          <h1 className="text-3xl font-bold tracking-tight">Credit Ledger</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <form onSubmit={handleSearchSubmit} className="flex-1 max-w-sm relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Filter by reason..." 
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
              className="pl-9"
            />
          </form>
          <Button type="button" variant="secondary" onClick={() => { setPage(1); setDebouncedReason(reasonFilter); }}>
            Filter
          </Button>
        </div>

        <div className="rounded-md border bg-card flex-1 overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-[100px]">ID</TableHead>
                <TableHead>User</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Ref ID</TableHead>
                <TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-12 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  </TableRow>
                ))
              ) : data?.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    No ledger entries found.
                  </TableCell>
                </TableRow>
              ) : (
                data?.data.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground truncate max-w-[100px]" title={entry.id}>
                      {entry.id}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{entry.userName}</div>
                      <div className="font-mono text-xs text-muted-foreground truncate w-24">{entry.userId}</div>
                    </TableCell>
                    <TableCell className={`text-right font-mono font-medium ${entry.amount > 0 ? 'text-emerald-500' : entry.amount < 0 ? 'text-destructive' : ''}`}>
                      {entry.amount > 0 ? '+' : ''}{entry.amount}
                    </TableCell>
                    <TableCell className="text-sm">
                      {entry.reason}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {entry.referenceId || '-'}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {formatDate(entry.createdAt)}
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
