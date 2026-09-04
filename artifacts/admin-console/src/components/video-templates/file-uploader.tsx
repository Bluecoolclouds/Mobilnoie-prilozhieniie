import React, { useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface FileUploaderProps {
  accept: string;
  multiple?: boolean;
  maxFiles?: number;
  files: File[];
  previews: string[];
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  label: string;
  type: "video" | "image";
}

export function FileUploader({
  accept,
  multiple = false,
  maxFiles = 1,
  files,
  previews,
  onAddFiles,
  onRemoveFile,
  label,
  type
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFiles = (selected: File[]) => {
    const validFiles = selected.filter(f => {
      // Very loose check, rely on server validation
      if (type === "video") return f.type.startsWith('video/mp4');
      if (type === "image") return f.type.startsWith('image/jpeg') || f.type.startsWith('image/png') || f.type.startsWith('image/webp');
      return false;
    });
    
    if (validFiles.length > 0) {
      if (!multiple) {
        onAddFiles([validFiles[0]]);
      } else {
        const spaceLeft = maxFiles - files.length;
        onAddFiles(validFiles.slice(0, spaceLeft));
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label} {multiple && `(${files.length}/${maxFiles})`}</span>
      </div>
      
      {(!multiple && files.length === 0) || (multiple && files.length < maxFiles) ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors",
            isDragging ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
          )}
        >
          <UploadCloud className="w-8 h-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground text-center font-medium">
            Drop {type === "image" ? "images" : "video"} here or click to browse
          </p>
          <p className="text-xs text-muted-foreground/70">
            {accept}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple={multiple}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                handleFiles(Array.from(e.target.files));
              }
              if (inputRef.current) inputRef.current.value = '';
            }}
          />
        </div>
      ) : null}

      {files.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {files.map((file, i) => (
            <div key={`${file.name}-${i}`} className="relative group aspect-square rounded-md overflow-hidden bg-muted border">
              {type === "image" ? (
                <img src={previews[i]} alt={file.name} className="w-full h-full object-cover" />
              ) : (
                <video src={previews[i]} className="w-full h-full object-cover" muted playsInline />
              )}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFile(i);
                  }}
                  className="bg-destructive text-destructive-foreground p-2 rounded-full hover:bg-destructive/90 transition-transform transform scale-90 group-hover:scale-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
                <p className="text-[10px] text-white/90 truncate font-mono">{file.name}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
