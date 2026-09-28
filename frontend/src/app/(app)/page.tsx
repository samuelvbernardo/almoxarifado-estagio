"use client";

import { useMe } from "@/services/auth";

export default function HomePage() {
  const { data: me } = useMe();
  return <h1 className="text-xl font-semibold">Olá, {me?.name}</h1>;
}
