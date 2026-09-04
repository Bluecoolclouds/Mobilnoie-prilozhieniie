import { useState } from "react";
import { Plus, Film, AlertCircle, RefreshCw } from "lucide-react";
import { useListAdminVideoTemplates } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { CreateVideoTemplateDialog } from "@/components/video-templates/create-dialog";
import { TemplateCard } from "@/components/video-templates/template-card";

export default function VideoTemplatesPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { data, isLoading, error, refetch, isFetching } = useListAdminVideoTemplates();

  const templates = data?.data || [];
  const publishedCount = templates.filter((t: any) => t.status === "published").length;
  const draftCount = templates.length - publishedCount;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Video Templates</h1>
          <p className="text-muted-foreground mt-1">
            Manage reusable creative recipes for AI generation.
          </p>
        </div>
        
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button 
            variant="outline" 
            size="icon" 
            onClick={() => refetch()} 
            disabled={isFetching}
            className="shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
          <Button onClick={() => setIsCreateOpen(true)} className="flex-1 sm:flex-none">
            <Plus className="w-4 h-4 mr-2" />
            New Template
          </Button>
        </div>
      </div>

      {!isLoading && !error && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-card border rounded-xl p-4 shadow-sm">
            <div className="text-sm font-medium text-muted-foreground">Total Templates</div>
            <div className="text-2xl font-bold mt-1">{templates.length}</div>
          </div>
          <div className="bg-card border rounded-xl p-4 shadow-sm">
            <div className="text-sm font-medium text-muted-foreground">Published</div>
            <div className="text-2xl font-bold mt-1 text-primary">{publishedCount}</div>
          </div>
          <div className="bg-card border rounded-xl p-4 shadow-sm">
            <div className="text-sm font-medium text-muted-foreground">Drafts</div>
            <div className="text-2xl font-bold mt-1">{draftCount}</div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col bg-card border rounded-xl overflow-hidden shadow-sm h-[320px] animate-pulse">
              <div className="aspect-[16/9] bg-muted w-full" />
              <div className="p-4 flex flex-col flex-1 gap-3">
                <div className="h-5 bg-muted rounded w-3/4" />
                <div className="h-4 bg-muted rounded w-full mt-1" />
                <div className="h-4 bg-muted rounded w-5/6" />
                <div className="mt-auto pt-3 border-t flex justify-between">
                  <div className="h-3 bg-muted rounded w-16" />
                  <div className="h-3 bg-muted rounded w-16" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-destructive/10 border-destructive/20 border rounded-xl p-6 flex flex-col items-center justify-center text-center">
          <AlertCircle className="w-8 h-8 text-destructive mb-2" />
          <h3 className="font-semibold text-foreground">Failed to load templates</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {(error as Error).message || "An unexpected error occurred."}
          </p>
          <Button variant="outline" onClick={() => refetch()} className="mt-4">
            Try again
          </Button>
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-card border rounded-xl p-12 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <Film className="w-6 h-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">No templates yet</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            Create your first video template to start building reusable recipes.
          </p>
          <Button onClick={() => setIsCreateOpen(true)} className="mt-6">
            <Plus className="w-4 h-4 mr-2" />
            Create Template
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {templates.map((template: any) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div>
      )}

      {isCreateOpen && (
        <CreateVideoTemplateDialog 
          open={isCreateOpen} 
          onOpenChange={setIsCreateOpen} 
        />
      )}
    </div>
  );
}
