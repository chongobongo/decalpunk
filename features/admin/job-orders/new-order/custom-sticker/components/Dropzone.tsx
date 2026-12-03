"use client"

// features\admin\job-orders\new-order\custom-sticker\components\Dropzone.tsx
// Fills the width it is given, so it fits any panel.

import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import type { ImageMetadata } from "@/lib/getImageMetadata";
import { X } from "lucide-react";

export function Dropzone({
    value,
    onChange,
    meta,
}: {
    value: File | null;
    onChange: (file: File | null) => void;
    meta?: ImageMetadata | null;
}) {
    const [preview, setPreview] = useState<string | null>(null)

    useEffect(() => {
        if (!value) {
            setPreview(null);
            return;
        }
        const url = URL.createObjectURL(value);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [value]);

    const { getRootProps, getInputProps, isDragActive, isDragReject, isDragAccept } = useDropzone({
        accept: { "image/*": [] },
        maxFiles: 1,
        onDrop: (acceptedFiles) => {
            const file = acceptedFiles[0];
            if (file) onChange(file);
        },
    });

    function handleRemove(e: React.MouseEvent) {
        e.stopPropagation();
        onChange(null);
    }

    return (
        <div className="flex w-full min-w-0 flex-col items-center">
            {preview ? (
                <div className="relative flex w-full min-w-0 flex-col items-center">
                    <img
                        src={preview}
                        alt={value?.name ?? "Preview"}
                        className="max-h-56 w-full rounded-xl border-2 border-gray-300 bg-white object-contain"
                    />
                    <button
                        type="button"
                        onClick={handleRemove}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 bg-white/90 text-gray-600 transition-colors hover:bg-white hover:text-red-600"
                        aria-label="Remove image"
                    >
                        <X className="h-4 w-4" />
                    </button>
                    <p className="mt-2 max-w-full truncate text-sm font-medium text-gray-800" title={value?.name}>
                        {value?.name}
                    </p>
                    {meta && (
                        <p className="text-xs text-gray-500">
                            {meta.width && meta.height ? `${meta.width}×${meta.height}px · ` : ""}
                            {(meta.size / 1024).toFixed(0)} KB
                        </p>
                    )}
                </div>
            ) : (
                <div
                    {...getRootProps()}
                    className={`flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all duration-200 sm:p-10
                        ${isDragActive ? 'scale-[1.01]' : 'scale-100'}
                        ${isDragReject ? 'border-red-500 bg-red-50 text-red-600' : ''}
                        ${isDragAccept ? 'border-green-500 bg-green-50 text-green-600' : ''}
                        ${!isDragActive ? 'border-gray-300 bg-gray-50 text-gray-500 hover:border-gray-400' : ''}
                    `}
                >
                    <input {...getInputProps()} />
                    <p className="text-sm font-medium">
                        {isDragReject && "Unsupported file type!"}
                        {isDragAccept && "Drop your images here!"}
                        {!isDragActive && "Drag & drop images here, or click to browse"}
                    </p>
                </div>
            )}
        </div>
    );
}
