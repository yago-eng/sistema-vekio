import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ARQUIVOS_BUCKET, getCustoFixo } from "@/lib/store";

const TIPOS: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  heic: "image/heic",
};

// Boleto anexado a uma conta a pagar — só para admins.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Sem acesso" }, { status: 403 });

  const { id } = await params;
  const conta = await getCustoFixo(id);
  if (!conta?.boletoPath) return NextResponse.json({ error: "Boleto não encontrado" }, { status: 404 });

  const supabase = await createClient();
  const { data: blob, error } = await supabase.storage.from(ARQUIVOS_BUCKET).download(conta.boletoPath);
  if (error || !blob) return NextResponse.json({ error: "Boleto não encontrado" }, { status: 404 });

  const nome = conta.boletoNome || "boleto";
  const ext = nome.split(".").pop()?.toLowerCase() ?? "";
  const tipo = TIPOS[ext] ?? "application/octet-stream";
  return new NextResponse(new Uint8Array(await blob.arrayBuffer()), {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `${tipo === "application/octet-stream" ? "attachment" : "inline"}; filename="${encodeURIComponent(nome)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
