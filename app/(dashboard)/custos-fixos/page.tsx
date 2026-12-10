import { redirect } from "next/navigation";

// Custos fixos agora fazem parte de Contas a pagar.
export default function CustosFixosRedirect() {
  redirect("/contas-a-pagar");
}
