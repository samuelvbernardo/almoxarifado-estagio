"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { logout, useMe, type Profile } from "@/features/auth/api";

// Menu por perfil. Esconder o link é só conforto: quem garante a permissão é a API (RNF07).
const MENU: { href: string; label: string; profiles: Profile[] }[] = [
  { href: "/categorias", label: "Categorias", profiles: ["ADMIN", "STOREKEEPER"] },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();

  if (!me) return null; // sem sessão, o api() leva para /login

  const onLogout = async () => {
    await logout();
    queryClient.clear();
    router.push("/login");
  };

  return (
    <div className="flex flex-1">
      <nav aria-label="Menu principal" className="flex w-56 flex-col gap-1 border-r p-4 text-sm">
        <Link href="/" className="mb-4 font-semibold">
          Almoxarifado
        </Link>
        {MENU.filter((item) => item.profiles.includes(me.profile)).map((item) => (
          <Link key={item.href} href={item.href} className="rounded-md px-2 py-1 hover:bg-muted">
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="flex-1">
        <header className="flex items-center justify-end gap-3 border-b px-6 py-3 text-sm">
          <span>
            {me.name} · {me.profile_display}
          </span>
          <Button variant="outline" size="sm" onClick={onLogout}>
            Sair
          </Button>
        </header>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
