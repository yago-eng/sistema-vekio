"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// No celular, o visualizador de PDF do navegador embutido na página mostra só a primeira folha
// (iPhone) ou nada (Android). Em telas de toque o próprio sistema desenha todas as páginas;
// no computador continua o visualizador do navegador, que já funciona bem.
export function PdfEmbutido({ src, nome, className }: { src: string; nome: string; className?: string }) {
  const [toque, setToque] = useState<boolean | null>(null);
  useEffect(() => {
    setToque(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  if (toque === null) return <div className={cn("bg-muted/30", className)} />;
  if (!toque) return <iframe src={src} title={nome} className={cn("border-0 bg-muted/30", className)} />;
  return <PdfPaginas key={src} src={src} className={className} />;
}

const ZOOMS = [1, 1.5, 2, 3];

function PdfPaginas({ src, className }: { src: string; className?: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [erro, setErro] = useState(false);
  const [largura, setLargura] = useState(0);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    let cancelado = false;
    let tarefa: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        // Versão "legacy": funciona também em celulares com sistema mais antigo.
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        const carregando = pdfjs.getDocument({
          url: src,
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          wasmUrl: "/pdfjs/wasm/",
        });
        tarefa = carregando;
        const pdf = await carregando.promise;
        if (!cancelado) setDoc(pdf);
      } catch (e) {
        console.error("[pdf] não abriu", e);
        if (!cancelado) setErro(true);
      }
    })();
    return () => {
      cancelado = true;
      tarefa?.destroy().catch(() => {});
    };
  }, [src]);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [erro]);

  if (erro) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-3 bg-muted/30 p-6 text-center text-sm text-muted-foreground", className)}>
        <p>Não consegui mostrar o PDF aqui.</p>
        <Button nativeButton={false} render={<a href={src} target="_blank" rel="noopener noreferrer" />}>
          Abrir o documento
        </Button>
      </div>
    );
  }

  const escala = ZOOMS[zoom];
  return (
    <div className={cn("flex flex-col overflow-hidden bg-muted/30", className)}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-1">
        <span className="text-xs text-muted-foreground">
          {doc ? `${doc.numPages} ${doc.numPages === 1 ? "página" : "páginas"}` : "Carregando..."}
        </span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Diminuir zoom" disabled={zoom === 0} onClick={() => setZoom((z) => z - 1)}>
            <Minus className="size-4" />
          </Button>
          <span className="w-12 text-center text-xs">{Math.round(escala * 100)}%</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Aumentar zoom" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((z) => z + 1)}>
            <Plus className="size-4" />
          </Button>
        </div>
      </div>
      <div ref={caixa} className="min-h-0 flex-1 overflow-auto">
        <div className="flex w-max min-w-full flex-col items-center gap-2 py-2">
          {doc &&
            largura > 0 &&
            Array.from({ length: doc.numPages }, (_, i) => (
              <Pagina key={i} doc={doc} numero={i + 1} largura={Math.floor((largura - 8) * escala)} />
            ))}
        </div>
      </div>
    </div>
  );
}

// Desenha a página só quando ela está perto de aparecer, e libera a memória quando sai de vista
// (o iPhone tem limite de memória para desenhos).
function Pagina({ doc, numero, largura }: { doc: PDFDocumentProxy; numero: number; largura: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [perto, setPerto] = useState(false);
  const [proporcao, setProporcao] = useState(1.414);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setPerto(e.isIntersecting), { rootMargin: "600px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const tela = canvas.current;
    if (!tela) return;
    if (!perto) {
      tela.width = 0;
      tela.height = 0;
      return;
    }
    let cancelado = false;
    let desenho: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const pagina = await doc.getPage(numero);
      if (cancelado) return;
      const base = pagina.getViewport({ scale: 1 });
      setProporcao(base.height / base.width);
      const altura = (largura * base.height) / base.width;
      const nitidez = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12_000_000 / (largura * altura)));
      const viewport = pagina.getViewport({ scale: (largura / base.width) * nitidez });
      tela.width = Math.floor(viewport.width);
      tela.height = Math.floor(viewport.height);
      desenho = pagina.render({ canvas: tela, viewport });
      await desenho.promise;
    })().catch((e) => {
      if (e?.name !== "RenderingCancelledException") console.error("[pdf] página", numero, e);
    });
    return () => {
      cancelado = true;
      desenho?.cancel();
    };
  }, [doc, numero, largura, perto]);

  return (
    <div ref={caixa} className="bg-white shadow-sm" style={{ width: largura, height: Math.round(largura * proporcao) }}>
      <canvas ref={canvas} className="h-full w-full" aria-label={`Página ${numero}`} />
    </div>
  );
}
