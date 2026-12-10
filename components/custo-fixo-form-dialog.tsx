"use client";

import { useActionState, useEffect, useState } from "react";
import { createCustoFixoAction, criarUploadBoletoAction, updateCustoFixoAction } from "@/lib/actions";
import { enviarArquivoDireto } from "@/lib/upload-client";
import { comprimirImagemSeNecessario } from "@/lib/image-compress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Pencil, X } from "lucide-react";
import { REGIOES, type CustoFixo } from "@/lib/types";

export function CustoFixoFormDialog({
  defaultRegiao,
  custoFixo,
}: {
  defaultRegiao?: string;
  custoFixo?: CustoFixo;
}) {
  const isEdit = !!custoFixo;
  const [open, setOpen] = useState(false);
  const [recorrente, setRecorrente] = useState(custoFixo?.recorrente ?? false);
  // boleto: o atual (edição), um novo já enviado, ou removido
  const [boletoNovo, setBoletoNovo] = useState<{ path: string; nome: string } | null>(null);
  const [removerBoleto, setRemoverBoleto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [boletoErro, setBoletoErro] = useState<string | null>(null);
  const action = isEdit
    ? updateCustoFixoAction.bind(null, custoFixo.id)
    : createCustoFixoAction;
  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string } | undefined, formData: FormData) => {
      if (boletoNovo) {
        formData.set("boletoPath", boletoNovo.path);
        formData.set("boletoNome", boletoNovo.nome);
      } else if (removerBoleto) {
        formData.set("removerBoleto", "1");
      }
      return action(prev, formData);
    },
    undefined
  );

  useEffect(() => {
    if (state && !state.error) {
      setOpen(false);
      if (!isEdit) setRecorrente(false);
    }
  }, [state, isEdit]);

  function aoAbrir(abrir: boolean) {
    if (abrir) {
      setBoletoNovo(null);
      setRemoverBoleto(false);
      setBoletoErro(null);
    }
    setOpen(abrir);
  }

  async function enviarBoleto(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    let file = input.files?.[0];
    setBoletoErro(null);
    if (!file) return;
    if (file.size === 0) {
      setBoletoErro("O arquivo chegou vazio (0 bytes) — selecione novamente.");
      return;
    }
    setEnviando(true);
    try {
      file = await comprimirImagemSeNecessario(file);
      const assinado = await criarUploadBoletoAction(file.name);
      if (!assinado.ok) throw new Error(assinado.error);
      await enviarArquivoDireto(assinado.path, assinado.token, file);
      setBoletoNovo({ path: assinado.path, nome: file.name });
    } catch (err) {
      setBoletoErro(err instanceof Error ? err.message : "Não consegui enviar o arquivo.");
    } finally {
      input.value = "";
      setEnviando(false);
    }
  }

  const boletoAtual = !removerBoleto && custoFixo?.boletoNome ? custoFixo.boletoNome : null;

  return (
    <Dialog open={open} onOpenChange={aoAbrir}>
      {isEdit ? (
        <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          <Pencil className="size-3.5" />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button className="gap-2" />}>
          <Plus className="size-4" />
          Nova conta
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar conta" : "Nova conta a pagar"}</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="nome">Descrição</Label>
            <Input
              id="nome"
              name="nome"
              required
              placeholder="Ex: Aluguel do escritório, boleto Fornecedor X"
              defaultValue={custoFixo?.nome}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="regiao">Sede</Label>
              <Select
                name="regiao"
                required
                defaultValue={custoFixo?.regiao ?? defaultRegiao}
                items={Object.fromEntries(REGIOES.map((r) => [r, r]))}
              >
                <SelectTrigger id="regiao" className="w-full">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {REGIOES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="valor">Valor (R$)</Label>
              <Input
                id="valor"
                name="valor"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={custoFixo?.valor}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="dataVencimento">Data de vencimento</Label>
            <Input
              id="dataVencimento"
              name="dataVencimento"
              type="date"
              required
              defaultValue={custoFixo?.dataVencimento}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="codigoBarras">Código de barras ou PIX copia e cola (opcional)</Label>
            <Input
              id="codigoBarras"
              name="codigoBarras"
              inputMode="numeric"
              placeholder="Cole aqui a linha digitável do boleto"
              defaultValue={custoFixo?.codigoBarras}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="boletoArquivo">Boleto (opcional)</Label>
            {boletoNovo || boletoAtual ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span className="truncate">{boletoNovo?.nome ?? boletoAtual}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Tirar o boleto"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    if (boletoNovo) setBoletoNovo(null);
                    else setRemoverBoleto(true);
                  }}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <input
                id="boletoArquivo"
                type="file"
                accept="image/*,application/pdf"
                onChange={enviarBoleto}
                disabled={enviando}
                className="rounded-lg border border-input bg-transparent text-sm file:mr-3 file:h-8 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:text-sm file:font-medium file:text-secondary-foreground"
              />
            )}
            {enviando && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Enviando boleto...
              </p>
            )}
            {boletoErro && <p className="text-xs text-destructive">{boletoErro}</p>}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="observacao">Observação (opcional)</Label>
            <Input
              id="observacao"
              name="observacao"
              placeholder="Detalhes adicionais"
              defaultValue={custoFixo?.observacao}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="recorrente"
              name="recorrente"
              checked={recorrente}
              onCheckedChange={(v) => setRecorrente(v === true)}
            />
            <Label htmlFor="recorrente" className="font-normal">
              Conta fixa: se repete todo mês
            </Label>
          </div>
          {recorrente && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="diaRecorrencia">Dia do vencimento (todo mês)</Label>
              <Input
                id="diaRecorrencia"
                name="diaRecorrencia"
                type="number"
                min="1"
                max="31"
                placeholder="Ex: 5"
                required
                defaultValue={custoFixo?.diaRecorrencia ?? undefined}
              />
            </div>
          )}
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          <Button type="submit" disabled={pending || enviando} className="mt-2">
            {pending ? "Salvando..." : isEdit ? "Salvar alterações" : "Criar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
