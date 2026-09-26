"use client";

import { useMe } from "@/features/auth/api";

export default function HomePage() {
  const { data: me } = useMe();
  return <h1 className="text-xl font-semibold">Olá, {me?.name}</h1>;
}
