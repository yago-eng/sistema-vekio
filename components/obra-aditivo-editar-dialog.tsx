"use client";

import { useActionState, useEffect, useState } from "react";
import { criarUploadAssinadoAction, updateObraAditivoAction } from "@/lib/actions";
import { enviarArquivoDireto } from "@/lib/upload-client";
import { comprimirImagemSeNecessario } from "@/lib/image-compress";
import type { ObraAditivo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Pencil } from "lucide-react";

type Anexo = { path: string; nome: string; tamanho: number; mime: string };

export function ObraAditivoEditarDialog({
  aditivo,
  obraId,
  anexoAtual,
}: {
  aditivo: ObraAditivo;
  obraId: string;
  anexoAtual?: string;
}) {
  const [open, setOpen] = useState(false);
  const [descricao, setDescricao] = useState(aditivo.descricao);
  const [valor, setValor] = useState(String(aditivo.valor));
  const [data, setData] = useState(aditivo.data);
  const [anexo, setAnexo] = useState<Anexo | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [anexoErro, setAnexoErro] = useState<string | null>(null);

  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string } | undefined, formData: FormData) => {
      if (anexo) {
        formData.set("anexoPath", anexo.path);
        formData.set("anexoNome", anexo.nome);
        formData.set("anexoTamanho", String(anexo.tamanho));
        formData.set("anexoMime", anexo.mime);
      }
      return updateObraAditivoAction(aditivo.id, obraId, prev, formData);
    },
    undefined
  );

  useEffect(() => {
    if (state && !state.error) setOpen(false);
  }, [state]);

  // cada vez que abre, parte do que está salvo
  function aoAbrir(abrir: boolean) {
    if (abrir) {
      setDescricao(aditivo.descricao);
      setValor(String(aditivo.valor));
      setData(aditivo.data);
      setAnexo(null);
      setAnexoErro(null);
    }
    setOpen(abrir);
  }

  async function handleAnexo(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    let file = input.files?.[0];
    setAnexo(null);
    setAnexoErro(null);
    if (!file) return;
    if (file.size === 0) {
      setAnexoErro("O arquivo chegou vazio (0 bytes) — selecione novamente.");
      return;
    }
    setEnviando(true);
    try {
      file = await comprimirImagemSeNecessario(file);
      const assinado = await criarUploadAssinadoAction(obraId, file.name);
      if (!assinado.ok) throw new Error(assinado.error);
      await enviarArquivoDireto(assinado.path, assinado.token, file);
      setAnexo({
        path: assinado.path,
        nome: file.name,
        tamanho: file.size,
        mime: file.type || "application/octet-stream",
      });
    } catch (err) {
      setAnexoErro(err instanceof Error ? err.message : "Não consegui enviar o arquivo.");
      input.value = "";
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={aoAbrir}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Editar aditivo" />}>
        <Pencil className="size-3.5" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar aditivo</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`descricao-${aditivo.id}`}>Descrição</Label>
            <Input
              id={`descricao-${aditivo.id}`}
              name="descricao"
              required
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`valor-${aditivo.id}`}>Valor (R$)</Label>
              <Input
                id={`valor-${aditivo.id}`}
                name="valor"
                type="number"
                min="0"
                step="0.01"
                required
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`data-${aditivo.id}`}>Data</Label>
              <Input
                id={`data-${aditivo.id}`}
                name="data"
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`anexo-${aditivo.id}`}>
              {anexoAtual ? "Trocar o orçamento (opcional)" : "Anexar orçamento (opcional)"}
            </Label>
            {anexoAtual && (
              <p className="truncate text-xs text-muted-foreground">Atual: {anexoAtual}</p>
            )}
            <input
              id={`anexo-${aditivo.id}`}
              type="file"
              accept="image/*,application/pdf,.xlsx,.xls"
              onChange={handleAnexo}
              disabled={enviando}
              className="rounded-lg border border-input bg-transparent text-sm file:mr-3 file:h-8 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:text-sm file:font-medium file:text-secondary-foreground"
            />
            {/* o formulário limpa o seletor depois de salvar com erro; o nome continua aqui */}
            {anexo && <p className="truncate text-xs text-muted-foreground">Novo: {anexo.nome}</p>}
            {enviando && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Enviando arquivo...
              </p>
            )}
            {anexoErro && <p className="text-xs text-destructive">{anexoErro}</p>}
          </div>
          {Number(valor) !== aditivo.valor && (
            <p className="text-xs text-amber-600">
              As parcelas de pagamento já cadastradas não mudam sozinhas. Se este aditivo tem
              parcelas, ajuste-as em &quot;Fluxo de pagamentos do contrato&quot;.
            </p>
          )}
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          <Button type="submit" disabled={pending || enviando} className="mt-2">
            {pending ? "Salvando..." : "Salvar alterações"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
