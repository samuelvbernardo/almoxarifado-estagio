"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Boxes,
  ClipboardList,
  FileText,
  FolderOpen,
  Home,
  LogOut,
  Package,
  PackageCheck,
  Settings,
  SlidersHorizontal,
  Truck,
  Warehouse,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { logout, useMe, type Profile } from "@/services/auth";

const MENU: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; profiles: Profile[] }[] = [
  { href: "/", label: "Início", icon: Home, profiles: ["ADMIN", "STOREKEEPER"] },
  { href: "/setores", label: "Setores", icon: Warehouse, profiles: ["ADMIN", "STOREKEEPER"] },
  { href: "/categorias", label: "Categorias", icon: FolderOpen, profiles: ["ADMIN", "STOREKEEPER"] },
  { href: "/materiais", label: "Materiais", icon: Package, profiles: ["ADMIN", "STOREKEEPER"] },
  { href: "/fornecedores", label: "Fornecedores", icon: Truck, profiles: ["ADMIN", "STOREKEEPER"] },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  if (!me) return null;

  const onLogout = async () => {
    await logout();
    queryClient.clear();
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#edf0f3]">
      <aside className="flex w-[220px] flex-col border-r border-[#dfe4ea] bg-[#f6f7f8] text-[#2d3748]">
        <div className="flex items-center gap-3 border-b border-[#e7ebf0] px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2f6fe8] text-white shadow-sm">
            <Boxes className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[15px] font-semibold leading-none">Almoxarifado</div>
            <div className="text-[10px] text-[#6b7280]">Sistema</div>
          </div>
        </div>

        <div className="flex-1 px-3 py-4">
          {[
            { label: "Cadastros", items: MENU.slice(1, 5) },
            { label: "Estoque", items: [{ href: "/estoque", label: "Consulta de Saldo", icon: PackageCheck, profiles: ["ADMIN", "STOREKEEPER"] }, { href: "/entradas", label: "Entrada de Material", icon: ArrowUpRight, profiles: ["ADMIN", "STOREKEEPER"] }, { href: "/saidas", label: "Saída para Setor", icon: FileText, profiles: ["ADMIN", "STOREKEEPER"] }, { href: "/ajustes", label: "Ajuste de Estoque", icon: SlidersHorizontal, profiles: ["ADMIN", "STOREKEEPER"] }] },
            { label: "Relatórios", items: [{ href: "/relatorios", label: "Consumo por Setor", icon: FileText, profiles: ["ADMIN", "STOREKEEPER"] }, { href: "/posicao-estoque", label: "Posição de Estoque", icon: ClipboardList, profiles: ["ADMIN", "STOREKEEPER"] }] },
            { label: "Conta", items: [{ href: "/trocar-senha", label: "Trocar senha", icon: Settings, profiles: ["ADMIN", "STOREKEEPER"] }] },
          ].map((group) => (
            <div key={group.label} className="mb-5">
              <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7b8794]">
                {group.label}
              </div>
              <nav aria-label={group.label} className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition ${
                        active
                          ? "bg-[#0F172A] text-[#FFFFFF]"
                          : "text-[#475569] hover:bg-[#edf1f5] hover:text-[#475569]"
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? "text-[#FFFFFF]" : "text-[#475569]"}`} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-end gap-3 border-b border-[#e4e7eb] bg-[#f5f6f8] px-6 py-3 text-sm text-[#334155]">
          <span className="font-medium">{me.name}</span>
          <span className="text-[#6b7280]">·</span>
          <span>{me.profile_display}</span>
          <Button variant="ghost" size="sm" onClick={onLogout} className="gap-2 text-[#475569]">
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </Button>
        </header>

        <main className="flex-1 p-6">
          <div className="mx-auto max-w-[1200px] rounded-xl border border-[#e8edf3] bg-white shadow-[0_2px_8px_rgba(15,23,42,0.05)]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
