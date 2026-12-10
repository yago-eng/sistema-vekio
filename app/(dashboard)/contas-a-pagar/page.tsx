import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listCustosFixos } from "@/lib/store";
import { ContasPagarLista, type FiltroContas } from "@/components/contas-pagar-lista";
import { CustosFixosPanel } from "@/components/custos-fixos-panel";
import { CustoFixoFormDialog } from "@/components/custo-fixo-form-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const FILTROS: FiltroContas[] = ["vencidas", "semana", "mes", "pendentes", "pagas"];

export default async function ContasAPagarPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/obras");

  const { filtro } = await searchParams;
  const contas = await listCustosFixos();
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Contas a pagar</h1>
          <p className="text-sm text-muted-foreground">
            Contas fixas (todo mês) e avulsas. Você e o Antonio recebem aviso no celular 3 dias antes,
            no dia do vencimento e enquanto houver conta vencida.
          </p>
        </div>
        <CustoFixoFormDialog />
      </div>

      <Tabs defaultValue="pagar">
        <TabsList>
          <TabsTrigger value="pagar">A pagar</TabsTrigger>
          <TabsTrigger value="ano">Por sede e ano</TabsTrigger>
        </TabsList>
        <TabsContent value="pagar" className="pt-2">
          <ContasPagarLista
            contas={contas}
            hoje={hoje}
            filtroInicial={FILTROS.includes(filtro as FiltroContas) ? (filtro as FiltroContas) : undefined}
          />
        </TabsContent>
        <TabsContent value="ano" className="pt-2">
          <CustosFixosPanel custos={contas} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
