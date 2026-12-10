import Link from "next/link";
import type { CustoFixo } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ArrowRight, Wallet } from "lucide-react";

function formatCurrency(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function formatDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

// Quadro do Início (admins): contas vencidas e as que vencem nos próximos 7 dias.
export function ContasPagarInicio({ contas, hoje }: { contas: CustoFixo[]; hoje: string }) {
  const vencidas = contas.filter((c) => c.dataVencimento < hoje);
  const total = contas.reduce((s, c) => s + c.valor, 0);
  const mostrar = contas.slice(0, 6);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Wallet className="size-4" />
          Contas a pagar da semana
        </h2>
        <Link
          href={vencidas.length > 0 ? "/contas-a-pagar?filtro=vencidas" : "/contas-a-pagar?filtro=semana"}
          className="text-xs text-muted-foreground underline hover:text-foreground"
        >
          Ver todas
        </Link>
      </div>
      <Card className={cn(vencidas.length > 0 && "border-destructive/40")}>
        <CardContent className="flex flex-col gap-1 py-3">
          {vencidas.length > 0 && (
            <p className="pb-1 text-sm font-medium text-destructive">
              {vencidas.length} {vencidas.length === 1 ? "conta vencida" : "contas vencidas"} —{" "}
              {formatCurrency(vencidas.reduce((s, c) => s + c.valor, 0))}
            </p>
          )}
          {mostrar.map((c) => {
            const vencida = c.dataVencimento < hoje;
            const ehHoje = c.dataVencimento === hoje;
            return (
              <Link
                key={c.id}
                href="/contas-a-pagar"
                className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm">{c.nome}</span>
                  <span
                    className={cn(
                      "text-xs",
                      vencida || ehHoje ? "text-destructive" : "text-muted-foreground"
                    )}
                  >
                    {vencida ? `Venceu ${formatDate(c.dataVencimento)}` : ehHoje ? "Vence hoje" : `Vence ${formatDate(c.dataVencimento)}`}
                    {" · "}
                    {c.regiao}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-medium">{formatCurrency(c.valor)}</span>
              </Link>
            );
          })}
          <div className="mt-1 flex items-center justify-between border-t px-2 pt-2 text-xs text-muted-foreground">
            <span>
              {contas.length} {contas.length === 1 ? "conta" : "contas"} · {formatCurrency(total)}
            </span>
            {contas.length > mostrar.length && (
              <Link href="/contas-a-pagar" className="flex items-center gap-1 hover:text-foreground">
                e mais {contas.length - mostrar.length} <ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
