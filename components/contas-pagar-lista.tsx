"use client";

import { useMemo, useState } from "react";
import { REGIOES, type CustoFixo } from "@/lib/types";
import { CustoFixoRowActions } from "@/components/custo-fixo-row-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Check, Copy, FileText } from "lucide-react";

export type FiltroContas = "vencidas" | "semana" | "mes" | "pendentes" | "pagas";

function formatCurrency(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function formatDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("pt-BR");
}
function somarDias(iso: string, dias: number) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}
function diasEntre(de: string, ate: string) {
  return Math.round(
    (new Date(ate + "T12:00:00").getTime() - new Date(de + "T12:00:00").getTime()) / 86_400_000
  );
}

function situacao(c: CustoFixo, hoje: string): { texto: string; tom: "vermelho" | "ambar" | "neutro" } {
  if (c.status === "pago") {
    return { texto: c.pagoEm ? `Paga em ${formatDate(c.pagoEm)}` : "Paga", tom: "neutro" };
  }
  const d = diasEntre(hoje, c.dataVencimento);
  if (d < 0) return { texto: `Venceu há ${-d} ${d === -1 ? "dia" : "dias"}`, tom: "vermelho" };
  if (d === 0) return { texto: "Vence hoje", tom: "vermelho" };
  if (d === 1) return { texto: "Vence amanhã", tom: "ambar" };
  if (d <= 7) return { texto: `Vence em ${d} dias`, tom: "ambar" };
  return { texto: `Vence em ${formatDate(c.dataVencimento)}`, tom: "neutro" };
}

const ROTULOS: Record<FiltroContas, string> = {
  vencidas: "Vencidas",
  semana: "Próximos 7 dias",
  mes: "Este mês",
  pendentes: "Todas a pagar",
  pagas: "Pagas",
};

export function ContasPagarLista({
  contas,
  hoje,
  filtroInicial,
}: {
  contas: CustoFixo[];
  hoje: string; // ISO, fuso de São Paulo
  filtroInicial?: FiltroContas;
}) {
  const [sede, setSede] = useState<string>("todas");
  const daSede = useMemo(
    () => (sede === "todas" ? contas : contas.filter((c) => c.regiao === sede)),
    [contas, sede]
  );

  const grupos = useMemo(() => {
    const em7 = somarDias(hoje, 7);
    const mes = hoje.slice(0, 7);
    const pendentes = daSede
      .filter((c) => c.status === "pendente")
      .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
    return {
      vencidas: pendentes.filter((c) => c.dataVencimento < hoje),
      semana: pendentes.filter((c) => c.dataVencimento >= hoje && c.dataVencimento <= em7),
      mes: pendentes.filter((c) => c.dataVencimento.slice(0, 7) === mes),
      pendentes,
      pagas: daSede
        .filter((c) => c.status === "pago")
        .sort((a, b) =>
          (b.pagoEm ?? b.dataVencimento).localeCompare(a.pagoEm ?? a.dataVencimento)
        ),
      pagoNoMes: daSede.filter(
        (c) => c.status === "pago" && (c.pagoEm ?? c.dataVencimento).slice(0, 7) === mes
      ),
    };
  }, [daSede, hoje]);

  const [filtro, setFiltro] = useState<FiltroContas>(
    filtroInicial ?? (grupos.vencidas.length > 0 ? "vencidas" : "semana")
  );

  const soma = (l: CustoFixo[]) => l.reduce((s, c) => s + c.valor, 0);
  const lista = grupos[filtro].slice(0, filtro === "pagas" ? 100 : undefined);

  const resumo = [
    { id: "vencidas" as const, rotulo: "Vencidas", lista: grupos.vencidas, alerta: grupos.vencidas.length > 0 },
    { id: "semana" as const, rotulo: "Próximos 7 dias", lista: grupos.semana, alerta: false },
    { id: "mes" as const, rotulo: "A pagar este mês", lista: grupos.mes, alerta: false },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {["todas", ...REGIOES].map((r) => (
          <Button
            key={r}
            size="sm"
            variant={sede === r ? "secondary" : "ghost"}
            onClick={() => setSede(r)}
            aria-pressed={sede === r}
          >
            {r === "todas" ? "Todas as sedes" : r}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {resumo.map((r) => (
          <button key={r.id} type="button" onClick={() => setFiltro(r.id)} className="text-left">
            <Card
              className={cn(
                "h-full transition-colors hover:border-primary/40",
                filtro === r.id && "border-primary/60",
                r.alerta && "border-destructive/40 bg-destructive/5"
              )}
            >
              <CardContent className="pt-5">
                <p className={cn("text-xs text-muted-foreground", r.alerta && "text-destructive")}>
                  {r.rotulo} · {r.lista.length}
                </p>
                <p className={cn("text-lg font-semibold", r.alerta && "text-destructive")}>
                  {formatCurrency(soma(r.lista))}
                </p>
              </CardContent>
            </Card>
          </button>
        ))}
        <button type="button" onClick={() => setFiltro("pagas")} className="text-left">
          <Card
            className={cn(
              "h-full transition-colors hover:border-primary/40",
              filtro === "pagas" && "border-primary/60"
            )}
          >
            <CardContent className="pt-5">
              <p className="text-xs text-muted-foreground">Pago este mês · {grupos.pagoNoMes.length}</p>
              <p className="text-lg font-semibold">{formatCurrency(soma(grupos.pagoNoMes))}</p>
            </CardContent>
          </Card>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(ROTULOS) as FiltroContas[]).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filtro === f ? "default" : "outline"}
            onClick={() => setFiltro(f)}
            aria-pressed={filtro === f}
            className={cn(
              f === "vencidas" && grupos.vencidas.length > 0 && filtro !== f && "text-destructive"
            )}
          >
            {ROTULOS[f]}
            {f !== "pagas" && <span className="opacity-70">{grupos[f].length}</span>}
          </Button>
        ))}
      </div>

      {lista.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {filtro === "vencidas"
              ? "Nenhuma conta vencida. 👍"
              : filtro === "pagas"
                ? "Nenhuma conta marcada como paga ainda."
                : "Nenhuma conta a pagar neste período."}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {filtro !== "pagas" && (
            <p className="text-xs text-muted-foreground">
              {lista.length} {lista.length === 1 ? "conta" : "contas"} · total {formatCurrency(soma(lista))}
            </p>
          )}
          {lista.map((c) => (
            <ContaItem key={c.id} conta={c} hoje={hoje} />
          ))}
        </div>
      )}
    </div>
  );
}

function ContaItem({ conta: c, hoje }: { conta: CustoFixo; hoje: string }) {
  const [copiado, setCopiado] = useState(false);
  const s = situacao(c, hoje);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(c.codigoBarras);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt("Copie o código:", c.codigoBarras);
    }
  }

  return (
    <Card className={cn(s.tom === "vermelho" && "border-destructive/40")}>
      <CardContent className="flex flex-col gap-2 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{c.nome}</p>
            <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              {c.regiao}
              <span>·</span>
              {c.recorrente ? "Fixa (todo mês)" : "Avulsa"}
            </p>
            {c.observacao && <p className="mt-0.5 text-xs text-muted-foreground">{c.observacao}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className={cn("font-semibold", c.status === "pago" && "text-muted-foreground")}>
              {formatCurrency(c.valor)}
            </p>
            <p
              className={cn(
                "text-xs",
                s.tom === "vermelho" && "font-medium text-destructive",
                s.tom === "ambar" && "text-amber-700 dark:text-amber-500",
                s.tom === "neutro" && "text-muted-foreground"
              )}
            >
              {s.texto}
            </p>
            {c.status === "pendente" && s.tom !== "neutro" && (
              <p className="text-[11px] text-muted-foreground">{formatDate(c.dataVencimento)}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {c.codigoBarras && (
              <Button size="sm" variant="outline" onClick={copiar} className="gap-1">
                {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copiado ? "Copiado" : "Copiar código"}
              </Button>
            )}
            {c.boletoPath && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1"
                nativeButton={false}
                render={<a href={`/api/contas-a-pagar/${c.id}/boleto`} target="_blank" rel="noreferrer" />}
              >
                <FileText className="size-3.5" />
                Ver boleto
              </Button>
            )}
            {c.status === "pago" && <Badge variant="outline">Paga</Badge>}
          </div>
          <CustoFixoRowActions custoFixo={c} />
        </div>
      </CardContent>
    </Card>
  );
}
