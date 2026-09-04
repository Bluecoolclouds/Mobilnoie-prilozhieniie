import { useState } from "react";
import { FileVideo, Image as ImageIcon, MoreVertical, Check, X, FileText } from "lucide-react";
import { AdminVideoTemplate, useUpdateAdminVideoTemplate, getListAdminVideoTemplatesQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { formatBytes } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

export function TemplateCard({ template }: { template: AdminVideoTemplate }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateTemplate = useUpdateAdminVideoTemplate();
  const [isHovered, setIsHovered] = useState(false);

  const toggleStatus = async () => {
    const newStatus = template.status === "draft" ? "published" : "draft";
    try {
      await updateTemplate.mutateAsync({
        templateId: template.id,
        data: { status: newStatus }
      });
      toast({ title: "Success", description: `Template marked as ${newStatus}` });
      queryClient.setQueryData(getListAdminVideoTemplatesQueryKey(), (oldData: any) => {
        if (!oldData?.data) return oldData;
        return {
          ...oldData,
          data: oldData.data.map((t: AdminVideoTemplate) => t.id === template.id ? { ...t, status: newStatus } : t)
        };
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to update template", variant: "destructive" });
    }
  };

  return (
    <div className="group relative flex flex-col bg-card border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all">
      <div 
        className="relative aspect-[16/9] bg-muted flex items-center justify-center overflow-hidden"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <video 
          src={template.video.url} 
          className="w-full h-full object-cover"
          muted
          loop
          playsInline
          autoPlay={isHovered}
          poster={template.sourceImages[0]?.url}
        />
        
        <div className="absolute top-3 left-3 flex gap-2">
          <Badge variant={template.status === "published" ? "default" : "secondary"} className="shadow-sm font-medium">
            {template.status === "published" ? "Published" : "Draft"}
          </Badge>
        </div>
        
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" className="h-8 w-8 rounded-full shadow-sm bg-background/90 backdrop-blur hover:bg-background">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={toggleStatus} className="cursor-pointer">
                {template.status === "draft" ? (
                  <><Check className="mr-2 h-4 w-4" /> Publish Template</>
                ) : (
                  <><X className="mr-2 h-4 w-4" /> Revert to Draft</>
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      
      <div className="p-4 flex flex-col flex-1 gap-4">
        <div>
          <h3 className="font-semibold text-foreground line-clamp-1">{template.title}</h3>
          <p className="text-sm text-muted-foreground line-clamp-2 mt-1 min-h-[40px]">
            {template.description || "No description provided."}
          </p>
        </div>
        
        <div className="bg-muted/50 rounded-md p-2.5 flex items-start gap-2.5 overflow-hidden">
          <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground font-mono line-clamp-2">
            {template.prompt}
          </p>
        </div>
        
        <div className="mt-auto flex items-center justify-between text-xs text-muted-foreground font-medium pt-1">
          <div className="flex items-center gap-1.5" title="Source images">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{template.sourceImages.length} images</span>
          </div>
          <div className="flex items-center gap-1.5" title="Video size">
            <FileVideo className="h-3.5 w-3.5" />
            <span>{formatBytes(parseInt(template.video.sizeBytes))}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
