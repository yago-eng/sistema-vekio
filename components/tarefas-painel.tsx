"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  mudarPrazoTarefaAction,
  mudarPrioridadeTarefaAction,
  mudarResponsaveisTarefaAction,
  mudarStatusTarefaAction,
} from "@/lib/tarefa-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TarefaForm, type ObraOpcao } from "@/components/tarefa-form";
import { TarefaIaBarra } from "@/components/tarefa-ia-barra";
import { TarefasCalendario } from "@/components/tarefas-calendario";
import { TarefaDetalheDialog } from "@/components/tarefa-detalhe-dialog";
import { ESTILO_STATUS, IconeStatus, PrazoRapido, PrioridadeRapida, ResponsaveisRapido } from "@/components/tarefa-visual";
import {
  Briefcase,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  ChevronDown,
  ChevronRight,
  Columns3,
  List,
  ListChecks,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  Repeat,
  Star,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MembroEquipe, Tarefa, TarefaPrioridade, TarefaStatus } from "@/lib/types";

const MINHAS = "minhas";
const TODAS = "todas";
const SEM_RESPONSAVEL = "sem";
const LIMITE_CONCLUIDAS = 30;

const PESO_PRIORIDADE: Record<string, number> = { urgente: 0, alta: 1, normal: 2, baixa: 3 };

type Visao = "lista" | "quadro" | "calendario";
const VISOES: { id: Visao; label: string; icon: typeof List }[] = [
  { id: "lista", label: "Lista", icon: List },
  { id: "quadro", label: "Quadro", icon: Columns3 },
  { id: "calendario", label: "Calendário", icon: CalendarDays },
];

const SECOES: { id: TarefaStatus; titulo: string; vazio: string }[] = [
  { id: "concluida", titulo: "Concluídas", vazio: "Nenhuma tarefa concluída." },
  { id: "fazendo", titulo: "Em andamento", vazio: "Nada em andamento." },
  { id: "a_fazer", titulo: "Pendentes", vazio: "Nenhuma tarefa pendente." },
];

export function TarefasPainel({
  tarefas,
  membros,
  obras,
  usuarioId,
  isAdmin,
  obraFixaId,
  pessoal = false,
  gestao = false,
  favoritas = [],
  atalhoGestao,
  abrirId,
  abrirNova = false,
}: {
  tarefas: Tarefa[];
  membros: MembroEquipe[];
  obras: ObraOpcao[];
  usuarioId: string;
  isAdmin: boolean;
  obraFixaId?: string;
  pessoal?: boolean;
  gestao?: boolean;
  favoritas?: ObraOpcao[];
  atalhoGestao?: { abertas: number }; // atalho para a lista Gestão (só administradores)
  abrirId?: string;
  abrirNova?: boolean; // abre direto o formulário de nova tarefa (atalho da tela inicial: ?nova=1)
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [responsavel, setResponsavel] = useState<string>(obraFixaId || pessoal || gestao ? TODAS : MINHAS);
  const [obra, setObra] = useState<string>(TODAS);
  const [busca, setBusca] = useState("");
  const [soVencidas, setSoVencidas] = useState(false);
  const [criando, setCriandoEstado] = useState(abrirNova);
  const [abertaId, setAbertaId] = useState<string | null>(abrirId ?? null);
  // Clicar num aviso de tarefa estando já na tela de Tarefas só muda o endereço (?tarefa=):
  // acompanha essa mudança para abrir a tarefa, e limpa o endereço ao fechar.
  const pathname = usePathname();
  const tarefaDoEndereco = useSearchParams().get("tarefa");
  useEffect(() => {
    if (tarefaDoEndereco && tarefaDoEndereco === abrirId) setAbertaId(tarefaDoEndereco);
  }, [tarefaDoEndereco, abrirId]);
  const novaDoEndereco = useSearchParams().get("nova");
  function setCriando(aberto: boolean) {
    setCriandoEstado(aberto);
    if (!aberto && novaDoEndereco) window.history.replaceState(null, "", pathname);
  }
  function fecharDetalhe() {
    setAbertaId(null);
    if (tarefaDoEndereco) window.history.replaceState(null, "", pathname);
  }
  const [verTodasConcluidas, setVerTodasConcluidas] = useState(false);
  // Mudança de fase aparece na hora; o servidor confirma em seguida.
  const [otimista, setOtimista] = useState<Record<string, TarefaStatus>>({});
  // Data e prioridade mudadas direto na linha também aparecem na hora.
  const [ajustes, setAjustes] = useState<
    Record<string, { prazo?: string | null; prioridade?: TarefaPrioridade; responsaveis?: MembroEquipe[] }>
  >({});
  const versoes = useRef<Record<string, number>>({});
  const [erroAjuste, setErroAjuste] = useState<string | null>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [sobreSecao, setSobreSecao] = useState<string | null>(null);

  const [visao, setVisao] = useState<Visao>("lista");
  useEffect(() => {
    try {
      const salva = window.localStorage.getItem("tarefas-visao");
      if (salva === "lista" || salva === "quadro" || salva === "calendario") setVisao(salva);
    } catch {}
  }, []);
  function escolherVisao(v: Visao) {
    setVisao(v);
    try {
      window.localStorage.setItem("tarefas-visao", v);
    } catch {}
  }

  // Seções recolhidas ficam salvas neste aparelho; "Concluídas" começa recolhida.
  const chaveRecolhidas = `tarefas-recolhidas-${pessoal ? "pessoal" : gestao ? "gestao" : obraFixaId ? "obra" : "equipe"}`;
  const [recolhidas, setRecolhidas] = useState<Record<string, boolean>>({ concluida: true });
  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(chaveRecolhidas);
      if (salvo) setRecolhidas(JSON.parse(salvo));
    } catch {}
  }, [chaveRecolhidas]);

  function alternarSecao(id: string) {
    setRecolhidas((atual) => {
      const novo = { ...atual, [id]: !atual[id] };
      try {
        window.localStorage.setItem(chaveRecolhidas, JSON.stringify(novo));
      } catch {}
      return novo;
    });
  }

  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const mostrarFiltroResponsavel = !pessoal;
  const mostrarFiltroObra = !pessoal && !gestao && !obraFixaId;

  const { filtradas, qtdVencidas } = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const atuais = tarefas.map((original) => {
      const t = ajustes[original.id] ? { ...original, ...ajustes[original.id] } : original;
      return otimista[t.id] && otimista[t.id] !== t.status
        ? {
            ...t,
            status: otimista[t.id],
            concluidaEm: otimista[t.id] === "concluida" ? new Date().toISOString() : null,
          }
        : t;
    });
    // Vencida: ainda não concluída e com prazo anterior a hoje.
    const vencida = (t: Tarefa) => t.status !== "concluida" && !!t.prazo && t.prazo < hoje;
    const dosOutrosFiltros = atuais.filter((t) => {
      const ehResponsavel = (id: string) => t.responsaveis.some((r) => r.id === id);
      if (responsavel === MINHAS && !ehResponsavel(usuarioId)) return false;
      if (responsavel === SEM_RESPONSAVEL && t.responsaveis.length > 0) return false;
      if (responsavel !== MINHAS && responsavel !== TODAS && responsavel !== SEM_RESPONSAVEL && !ehResponsavel(responsavel)) {
        return false;
      }
      if (obra === "geral" && t.obraId) return false;
      if (obra !== TODAS && obra !== "geral" && t.obraId !== obra) return false;
      if (termo && !`${t.titulo} ${t.descricao}`.toLowerCase().includes(termo)) return false;
      return true;
    });
    return {
      filtradas: soVencidas ? dosOutrosFiltros.filter(vencida) : dosOutrosFiltros,
      qtdVencidas: dosOutrosFiltros.filter(vencida).length,
    };
  }, [tarefas, otimista, ajustes, responsavel, obra, busca, usuarioId, soVencidas, hoje]);

  const secoes = useMemo(
    () =>
      SECOES.map((s) => ({
        ...s,
        itens: filtradas
          .filter((t) => t.status === s.id)
          .sort((a, b) => {
            if (s.id === "concluida") return (b.concluidaEm ?? "").localeCompare(a.concluidaEm ?? "");
            return (
              (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") ||
              PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade] ||
              a.titulo.localeCompare(b.titulo)
            );
          }),
      })),
    [filtradas]
  );

  function mover(t: Tarefa, status: TarefaStatus) {
    if (otimista[t.id] ? otimista[t.id] === status : t.status === status) return;
    setOtimista((o) => ({ ...o, [t.id]: status }));
    startTransition(async () => {
      await mudarStatusTarefaAction(t.id, status);
      router.refresh();
      setOtimista((o) => {
        const resto = { ...o };
        delete resto[t.id];
        return resto;
      });
    });
  }

  function ajustar(
    t: Tarefa,
    mudanca: { prazo: string | null } | { prioridade: TarefaPrioridade } | { responsaveis: MembroEquipe[] }
  ) {
    setErroAjuste(null);
    const versao = (versoes.current[t.id] = (versoes.current[t.id] ?? 0) + 1);
    setAjustes((a) => ({ ...a, [t.id]: { ...a[t.id], ...mudanca } }));
    startTransition(async () => {
      const res =
        "prazo" in mudanca
          ? await mudarPrazoTarefaAction(t.id, mudanca.prazo)
          : "prioridade" in mudanca
            ? await mudarPrioridadeTarefaAction(t.id, mudanca.prioridade)
            : await mudarResponsaveisTarefaAction(
                t.id,
                mudanca.responsaveis.map((r) => r.id)
              );
      if (res.error) setErroAjuste(res.error);
      router.refresh();
      // Só limpa se não houve outra mudança nesta tarefa enquanto esta salvava.
      if (versoes.current[t.id] === versao) {
        setAjustes((a) => {
          const resto = { ...a };
          delete resto[t.id];
          return resto;
        });
      }
    });
  }

  // Clicar numa obra favorita mostra só as tarefas dela, de todas as pessoas.
  function escolherObraFavorita(id: string) {
    if (obra === id) {
      setObra(TODAS);
      setResponsavel(MINHAS);
    } else {
      setObra(id);
      setResponsavel(TODAS);
    }
  }

  function soltar(secaoId: TarefaStatus) {
    const t = tarefas.find((x) => x.id === arrastandoId);
    setArrastandoId(null);
    setSobreSecao(null);
    if (t) mover(t, secaoId);
  }

  const itensResponsavel: Record<string, string> = {
    [MINHAS]: "Minhas tarefas",
    [TODAS]: "Todas as pessoas",
    [SEM_RESPONSAVEL]: "Sem responsável",
    ...Object.fromEntries(membros.map((m) => [m.id, m.nome])),
  };
  const itensObra: Record<string, string> = {
    [TODAS]: "Todas as obras",
    geral: "Geral (sem obra)",
    ...Object.fromEntries(obras.map((o) => [o.id, o.nome])),
  };

  // Colunas da lista (telas largas): status | título | responsáveis | prazo | prioridade | ações.
  const GRADE = pessoal
    ? "md:grid-cols-[1.5rem_minmax(0,1fr)_8.5rem_7rem_7.5rem]"
    : "md:grid-cols-[1.5rem_minmax(0,1fr)_6.5rem_8.5rem_7rem_7.5rem]";

  function linha(t: Tarefa, compacto = false) {
    const est = ESTILO_STATUS[t.status];
    const concluida = t.status === "concluida";
    const proximo: TarefaStatus = t.status === "a_fazer" ? "fazendo" : t.status === "fazendo" ? "concluida" : "a_fazer";
    const dicaStatus = t.status === "a_fazer" ? "Iniciar" : t.status === "fazendo" ? "Concluir" : "Reabrir (voltar para Pendentes)";

    const iconeStatus = (
      <button
        type="button"
        onClick={() => mover(t, proximo)}
        aria-label={dicaStatus}
        title={dicaStatus}
        className={cn("shrink-0 rounded-full p-0.5 hover:bg-muted", est.icone)}
      >
        <IconeStatus status={t.status} className="size-5" />
      </button>
    );

    const titulo = (
      <button type="button" className="min-w-0 text-left" onClick={() => setAbertaId(t.id)}>
        <span className={concluida ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{t.titulo}</span>
      </button>
    );

    const indicadores = (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {!obraFixaId && t.obraNome && <span>{t.obraNome}</span>}
        {t.checklistTotal > 0 && (
          <span className="flex items-center gap-1">
            <ListChecks className="size-3" />
            {t.checklistFeitos}/{t.checklistTotal}
          </span>
        )}
        {t.comentarios > 0 && (
          <span className="flex items-center gap-1">
            <MessageSquare className="size-3" />
            {t.comentarios}
          </span>
        )}
        {t.anexos > 0 && (
          <span className="flex items-center gap-1">
            <Paperclip className="size-3" />
            {t.anexos}
          </span>
        )}
        {t.duracaoDias != null && (
          <span className="flex items-center gap-1" title="Tempo de duração">
            <Clock className="size-3" />
            {t.duracaoDias} {t.duracaoDias === 1 ? "dia" : "dias"}
          </span>
        )}
        {t.recorrencia !== "nenhuma" && <Repeat className="size-3" aria-label="Repete" />}
      </span>
    );

    const prazo = (
      <PrazoRapido prazo={t.prazo} hoje={hoje} concluida={concluida} onEscolher={(p) => ajustar(t, { prazo: p })} />
    );
    const responsaveisCampo = pessoal ? null : (
      <ResponsaveisRapido
        responsaveis={t.responsaveis}
        membros={membros}
        onMudar={(rs) => ajustar(t, { responsaveis: rs })}
      />
    );
    const prioridade = <PrioridadeRapida prioridade={t.prioridade} onEscolher={(p) => ajustar(t, { prioridade: p })} />;

    const acoes = (
      <>
        {t.status === "a_fazer" && (
          <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => mover(t, "fazendo")}>
            <Play className="size-3.5" />
            Iniciar
          </Button>
        )}
        {t.status === "fazendo" && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Voltar para pendentes"
              title="Voltar para Pendentes"
              onClick={() => mover(t, "a_fazer")}
            >
              <Undo2 className="size-3.5" />
            </Button>
            <Button type="button" size="sm" className="shrink-0 gap-1.5" onClick={() => mover(t, "concluida")}>
              <Check className="size-3.5" />
              Concluir
            </Button>
          </>
        )}
        {concluida && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Reabrir tarefa"
            title="Reabrir (voltar para Pendentes)"
            onClick={() => mover(t, "a_fazer")}
          >
            <Undo2 className="size-3.5" />
          </Button>
        )}
      </>
    );

    return (
      <div
        key={t.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", t.id);
          setArrastandoId(t.id);
        }}
        onDragEnd={() => {
          setArrastandoId(null);
          setSobreSecao(null);
        }}
        className={cn(
          "rounded-lg border border-l-[3px] bg-background px-3 py-2 hover:bg-muted/40",
          est.borda,
          arrastandoId === t.id && "opacity-40"
        )}
      >
        {/* Cartão: celular e quadro */}
        <div className={cn(!compacto && "md:hidden")}>
          <div className="flex items-start gap-2">
            {iconeStatus}
            <div className="min-w-0 flex-1">{titulo}</div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-8">
            {responsaveisCampo}
            {prazo}
            {prioridade}
          </div>
          <div className="mt-1 pl-8">{indicadores}</div>
          <div className="mt-2 flex justify-end gap-1">{acoes}</div>
        </div>

        {/* Linha em colunas: telas largas */}
        {!compacto && (
          <div className={cn("hidden items-center gap-2 md:grid", GRADE)}>
            {iconeStatus}
            <div className="flex min-w-0 flex-col gap-0.5">
              {titulo}
              {indicadores}
            </div>
            {responsaveisCampo}
            <div>{prazo}</div>
            <div>{prioridade}</div>
            <div className="flex justify-end gap-1">{acoes}</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <TarefaIaBarra
        pessoal={pessoal}
        gestao={gestao}
        obraFixaId={obraFixaId}
        obraAtualId={mostrarFiltroObra && obra !== TODAS && obra !== "geral" ? obra : undefined}
        membros={membros}
        obras={obras}
        usuarioId={usuarioId}
        onAbrir={setAbertaId}
      />

      {mostrarFiltroObra && (favoritas.length > 0 || atalhoGestao) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
            <Star className="size-4 fill-amber-400 text-amber-500" />
            Favoritos
          </span>
          {atalhoGestao && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-2 rounded-full"
              nativeButton={false}
              render={<Link href="/tarefas?aba=gestao" />}
            >
              <Briefcase className="size-3.5" />
              Gestão
              {atalhoGestao.abertas > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                  {atalhoGestao.abertas}
                </span>
              )}
            </Button>
          )}
          {favoritas.map((f) => {
            const abertas = tarefas.filter((t) => t.obraId === f.id && t.status !== "concluida").length;
            const ativa = obra === f.id;
            return (
              <Button
                key={f.id}
                type="button"
                size="sm"
                variant={ativa ? "default" : "outline"}
                className="gap-2 rounded-full"
                aria-pressed={ativa}
                onClick={() => escolherObraFavorita(f.id)}
              >
                {f.nome}
                {abertas > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs",
                      ativa ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {abertas}
                  </span>
                )}
              </Button>
            );
          })}
          {obra !== TODAS && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setObra(TODAS);
                setResponsavel(MINHAS);
              }}
            >
              Limpar filtro
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {mostrarFiltroResponsavel && (
          <Select value={responsavel} onValueChange={(v) => setResponsavel(String(v))} items={itensResponsavel}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MINHAS}>Minhas tarefas</SelectItem>
              <SelectItem value={TODAS}>Todas as pessoas</SelectItem>
              <SelectItem value={SEM_RESPONSAVEL}>Sem responsável</SelectItem>
              {membros.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {mostrarFiltroObra && (
          <Select value={obra} onValueChange={(v) => setObra(String(v))} items={itensObra}>
            <SelectTrigger className="w-full sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas as obras</SelectItem>
              <SelectItem value="geral">Geral (sem obra)</SelectItem>
              {obras.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar tarefa..."
          className="w-full sm:w-48"
        />

        <Button
          type="button"
          variant="outline"
          className={cn(
            "gap-1.5",
            soVencidas && "border-red-300 bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400"
          )}
          aria-pressed={soVencidas}
          onClick={() => setSoVencidas((v) => !v)}
        >
          <Clock className="size-4" />
          Vencidas
          <span className={cn("rounded-full px-1.5 text-xs", qtdVencidas > 0 ? "bg-red-100 text-red-700" : "bg-muted text-muted-foreground")}>
            {qtdVencidas}
          </span>
        </Button>

        <div className="flex rounded-md border p-0.5 sm:ml-auto" role="group" aria-label="Forma de visualizar">
          {VISOES.map((v) => (
            <Button
              key={v.id}
              type="button"
              size="sm"
              variant={visao === v.id ? "secondary" : "ghost"}
              className="gap-1.5"
              aria-pressed={visao === v.id}
              onClick={() => escolherVisao(v.id)}
            >
              <v.icon className="size-4" />
              <span className="hidden sm:inline">{v.label}</span>
            </Button>
          ))}
        </div>

        <Button type="button" className="gap-2" onClick={() => setCriando(true)}>
          <Plus className="size-4" />
          Nova tarefa
        </Button>
      </div>

      {tarefas.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          <CheckSquare className="size-8" />
          <p>Nenhuma tarefa ainda. Crie a primeira em Nova tarefa{pessoal ? "" : " ou peça para a IA"}.</p>
        </div>
      )}

      {erroAjuste && <p className="text-sm text-destructive">{erroAjuste}</p>}

      {tarefas.length > 0 && visao === "lista" && (
        <div
          className={cn(
            "hidden gap-2 pr-[calc(0.75rem+1px)] pl-[calc(0.75rem+3px)] text-xs font-medium text-muted-foreground md:grid",
            GRADE
          )}
        >
          <span />
          <span>Tarefa</span>
          {!pessoal && <span>Responsáveis</span>}
          <span className="pl-1.5">Prazo</span>
          <span className="pl-1.5">Prioridade</span>
          <span />
        </div>
      )}

      {tarefas.length > 0 &&
        visao === "lista" &&
        secoes.map((s) => {
          const recolhida = !!recolhidas[s.id];
          const atrasadas = s.id === "concluida" ? 0 : s.itens.filter((t) => t.prazo && t.prazo < hoje).length;
          const visiveis =
            s.id === "concluida" && !verTodasConcluidas ? s.itens.slice(0, LIMITE_CONCLUIDAS) : s.itens;
          return (
            <section
              key={s.id}
              className={cn(
                "flex flex-col gap-2 rounded-lg transition-colors",
                arrastandoId && sobreSecao === s.id && "bg-primary/5 ring-2 ring-primary/40 ring-offset-4 ring-offset-background"
              )}
              onDragOver={(e) => {
                if (!arrastandoId) return;
                e.preventDefault();
                if (sobreSecao !== s.id) setSobreSecao(s.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                soltar(s.id);
              }}
            >
              <button
                type="button"
                onClick={() => alternarSecao(s.id)}
                aria-expanded={!recolhida}
                className="flex items-center gap-2 text-left text-sm font-semibold hover:text-foreground"
              >
                {recolhida ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold tracking-wide uppercase",
                    ESTILO_STATUS[s.id].pill
                  )}
                >
                  <IconeStatus status={s.id} className="size-3.5" />
                  {s.titulo}
                </span>
                <span className="font-normal text-muted-foreground">{s.itens.length}</span>
                {atrasadas > 0 && (
                  <Badge variant="secondary" className="bg-red-100 text-red-700">
                    {atrasadas} atrasada{atrasadas > 1 ? "s" : ""}
                  </Badge>
                )}
              </button>

              {!recolhida && s.itens.length === 0 && (
                <p className="pl-6 text-xs text-muted-foreground">{s.vazio}</p>
              )}

              {!recolhida &&
                visiveis.map((t) => linha(t))}

              {!recolhida && s.id === "concluida" && s.itens.length > LIMITE_CONCLUIDAS && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => setVerTodasConcluidas((v) => !v)}
                >
                  {verTodasConcluidas ? "Mostrar menos" : `Mostrar todas (${s.itens.length})`}
                </Button>
              )}
            </section>
          );
        })}

      {tarefas.length > 0 && visao === "quadro" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[...secoes].reverse().map((s) => {
            const itens = s.id === "concluida" && !verTodasConcluidas ? s.itens.slice(0, LIMITE_CONCLUIDAS) : s.itens;
            return (
              <section
                key={s.id}
                className={cn(
                  "flex min-h-40 flex-col gap-2 rounded-lg bg-muted/30 p-3 transition-colors",
                  arrastandoId && sobreSecao === s.id && "bg-primary/5 ring-2 ring-primary/40"
                )}
                onDragOver={(e) => {
                  if (!arrastandoId) return;
                  e.preventDefault();
                  if (sobreSecao !== s.id) setSobreSecao(s.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  soltar(s.id);
                }}
              >
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold tracking-wide uppercase",
                      ESTILO_STATUS[s.id].pill
                    )}
                  >
                    <IconeStatus status={s.id} className="size-3.5" />
                    {s.titulo}
                  </span>
                  <span className="font-normal text-muted-foreground">{s.itens.length}</span>
                </h3>
                {s.itens.length === 0 && <p className="text-xs text-muted-foreground">{s.vazio}</p>}
                {itens.map((t) => linha(t, true))}
                {s.id === "concluida" && s.itens.length > LIMITE_CONCLUIDAS && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    onClick={() => setVerTodasConcluidas((v) => !v)}
                  >
                    {verTodasConcluidas ? "Mostrar menos" : `Mostrar todas (${s.itens.length})`}
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {tarefas.length > 0 && visao === "calendario" && (
        <TarefasCalendario tarefas={filtradas} hoje={hoje} onAbrir={setAbertaId} />
      )}

      <Dialog open={criando} onOpenChange={setCriando}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{pessoal ? "Nova tarefa pessoal" : gestao ? "Nova tarefa de gestão" : "Nova tarefa"}</DialogTitle>
          </DialogHeader>
          <TarefaForm
            membros={membros}
            obras={obras}
            obraFixaId={obraFixaId}
            obraInicialId={mostrarFiltroObra && obra !== TODAS && obra !== "geral" ? obra : undefined}
            usuarioId={usuarioId}
            pessoal={pessoal}
            gestao={gestao}
            onCancelar={() => setCriando(false)}
            onSalvo={() => {
              setCriando(false);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>

      <TarefaDetalheDialog
        id={abertaId}
        onFechar={fecharDetalhe}
        membros={membros}
        obras={obras}
        obraFixaId={obraFixaId}
        usuarioId={usuarioId}
        isAdmin={isAdmin}
      />
    </div>
  );
}
