import { useRef, useState } from "react";
import { Camera, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/UserAvatar";
import { useProfile, useRemoveAvatar, useUploadAvatar } from "@/lib/queries";

/** Envio/troca/remoção da foto de perfil do usuário autenticado. */
export function AvatarCard() {
  const { data: profile } = useProfile();
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const clearSelection = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
      <CardHeader className="border-b border-slate-100 pb-4">
        <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Camera className="h-5 w-5 text-slate-500" />
          Foto de Perfil
        </CardTitle>
        <CardDescription className="text-slate-500 text-xs">
          A foto aparece no menu lateral. Formatos JPG ou PNG, até 5MB.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        <div className="flex items-center gap-4">
          {preview ? (
            <img
              src={preview}
              alt="Prévia da foto"
              className="h-16 w-16 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
            />
          ) : (
            <UserAvatar className="h-16 w-16 text-lg" />
          )}
          <div className="flex flex-1 flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                if (!selected) return;
                if (selected.size > 5 * 1024 * 1024) {
                  toast.error("Imagem maior que 5MB.");
                  return;
                }
                if (preview) URL.revokeObjectURL(preview);
                setFile(selected);
                setPreview(URL.createObjectURL(selected));
              }}
            />
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="mr-2 h-4 w-4" />
              Escolher imagem
            </Button>
            {file && (
              <>
                <Button
                  type="button"
                  className="kt-primary h-10 font-semibold"
                  disabled={upload.isPending}
                  onClick={async () => {
                    try {
                      await upload.mutateAsync(file);
                      clearSelection();
                      toast.success("Foto de perfil atualizada!");
                    } catch (error) {
                      toast.error((error as Error).message);
                    }
                  }}
                >
                  {upload.isPending ? "Enviando…" : "Salvar foto"}
                </Button>
                <Button type="button" variant="ghost" className="h-10" onClick={clearSelection}>
                  Cancelar
                </Button>
              </>
            )}
            {!file && profile?.avatar_url && (
              <Button
                type="button"
                variant="ghost"
                className="h-10 text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={remove.isPending}
                onClick={async () => {
                  try {
                    await remove.mutateAsync(profile.avatar_url);
                    toast.success("Foto removida.");
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Remover
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
