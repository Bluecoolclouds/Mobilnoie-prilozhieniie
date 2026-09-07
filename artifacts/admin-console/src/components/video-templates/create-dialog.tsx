import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  useCreateAdminVideoTemplate,
  useCreateAdminVideoTemplateUpload,
  getListAdminVideoTemplatesQueryKey
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { FileUploader } from "./file-uploader";

const formSchema = z.object({
  title: z.string().min(1, "Title is required").max(120, "Title is too long"),
  description: z.string().max(500, "Description is too long").optional(),
  prompt: z.string().min(1, "Prompt is required").max(4000, "Prompt is too long"),
  status: z.enum(["draft", "published"])
});

export function CreateVideoTemplateDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreview, setPosterPreview] = useState<string | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createTemplate = useCreateAdminVideoTemplate();
  const getUploadUrl = useCreateAdminVideoTemplateUpload();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      prompt: "",
      status: "draft"
    }
  });

  useEffect(() => {
    if (!videoFile) {
      setVideoPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    if (!posterFile) {
      setPosterPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(posterFile);
    setPosterPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [posterFile]);

  useEffect(() => {
    const urls = imageFiles.map(f => URL.createObjectURL(f));
    setImagePreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [imageFiles]);

  const handleClose = () => {
    if (isSubmitting) return;
    form.reset();
    setVideoFile(null);
    setPosterFile(null);
    setImageFiles([]);
    onOpenChange(false);
  };

  const uploadAsset = async (file: File, type: "video" | "image") => {
    let contentType = file.type;
    if (type === "video") contentType = "video/mp4";
    else if (contentType === "image/jpeg") contentType = "image/jpeg";
    else if (contentType === "image/png") contentType = "image/png";
    else if (contentType === "image/webp") contentType = "image/webp";
    else contentType = "image/jpeg"; // fallback

    const { uploadUrl, objectPath } = await getUploadUrl.mutateAsync({
      data: {
        originalName: file.name,
        contentType: contentType as any
      }
    });

    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file
    });

    if (!response.ok) {
      throw new Error(`Failed to upload ${file.name}`);
    }

    return {
      objectPath,
      originalName: file.name,
      contentType: contentType as any,
      sizeBytes: file.size.toString()
    };
  };

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    if (!videoFile) {
      toast({ title: "Error", description: "Video file is required", variant: "destructive" });
      return;
    }
    if (!posterFile) {
      toast({ title: "Error", description: "Poster image is required", variant: "destructive" });
      return;
    }
    if (imageFiles.length === 0 || imageFiles.length > 8) {
      toast({ title: "Error", description: "Between 1 and 8 image files are required", variant: "destructive" });
      return;
    }

    try {
      setIsSubmitting(true);
      setUploadStatus("Uploading video...");
      const videoAsset = await uploadAsset(videoFile, "video");
      setUploadStatus("Uploading poster...");
      const posterAsset = await uploadAsset(posterFile, "image");

      const sourceImages = [];
      for (let i = 0; i < imageFiles.length; i++) {
        setUploadStatus(`Uploading image ${i + 1} of ${imageFiles.length}...`);
        const imgAsset = await uploadAsset(imageFiles[i], "image");
        sourceImages.push(imgAsset);
      }

      setUploadStatus("Saving template...");
      await createTemplate.mutateAsync({
        data: {
          title: values.title,
          description: values.description || undefined,
          prompt: values.prompt,
          status: values.status as any,
          video: videoAsset,
          poster: posterAsset,
          sourceImages: sourceImages
        }
      });

      toast({ title: "Success", description: "Video template created successfully" });
      await queryClient.invalidateQueries({ queryKey: getListAdminVideoTemplatesQueryKey() });
      form.reset();
      setVideoFile(null);
      setPosterFile(null);
      setImageFiles([]);
      onOpenChange(false);
    } catch (error: any) {
      console.error(error);
      toast({ title: "Error", description: error.message || "Failed to create template", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
      setUploadStatus("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => { if (!val) handleClose(); }}>
      <DialogContent className="sm:max-w-[700px] max-h-[95vh] flex flex-col p-0 overflow-hidden gap-0">
        <DialogHeader className="p-6 pb-4 border-b shrink-0 bg-background z-10">
          <DialogTitle>Create Video Template</DialogTitle>
          <DialogDescription>
            Upload a final MP4 video, a gallery poster, and 1-8 source images to create a reusable template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <Form {...form}>
            <form id="create-template-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input placeholder="E.g. Cinematic Reveal" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="published">Published</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description (Optional)</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Short description of this template" className="resize-none" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="prompt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Generation Prompt</FormLabel>
                      <FormControl>
                        <Textarea placeholder="The prompt used to generate this video..." className="min-h-[120px] font-mono text-sm" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="space-y-6 pt-4 border-t">
                <FileUploader
                  label="Final Video (MP4)"
                  type="video"
                  accept="video/mp4"
                  files={videoFile ? [videoFile] : []}
                  previews={videoPreview ? [videoPreview] : []}
                  onAddFiles={(files) => setVideoFile(files[0])}
                  onRemoveFile={() => setVideoFile(null)}
                />

                <FileUploader
                  label="Gallery Poster"
                  type="image"
                  accept="image/jpeg, image/png, image/webp"
                  files={posterFile ? [posterFile] : []}
                  previews={posterPreview ? [posterPreview] : []}
                  onAddFiles={(files) => setPosterFile(files[0])}
                  onRemoveFile={() => setPosterFile(null)}
                />

                <FileUploader
                  label="Source Images (1-8)"
                  type="image"
                  multiple
                  maxFiles={8}
                  accept="image/jpeg, image/png, image/webp"
                  files={imageFiles}
                  previews={imagePreviews}
                  onAddFiles={(files) => setImageFiles(prev => [...prev, ...files].slice(0, 8))}
                  onRemoveFile={(index) => setImageFiles(prev => prev.filter((_, i) => i !== index))}
                />
              </div>
            </form>
          </Form>
        </div>

        <DialogFooter className="p-6 pt-4 border-t shrink-0 bg-background z-10">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-template-form" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {uploadStatus || "Saving..."}
              </>
            ) : "Create Template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
