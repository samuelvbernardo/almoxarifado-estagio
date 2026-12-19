"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const slides = [
  { src: "/carrossel/Trevo-Cacimbas.jpg", alt: "Trevo de Cacimbas" },
  { src: "/carrossel/Igreja-Cacimbas.jpg", alt: "Igreja de Cacimbas" },
  { src: "/carrossel/Santo-Cacimbas.jpg", alt: "Santo de Cacimbas" },
];

const INTERVALO_MS = 5000; // troca a cada 5 segundos

export function LoginCarousel() {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setCurrent((i) => (i + 1) % slides.length);
    }, INTERVALO_MS);

    return () => clearInterval(id); // limpa o timer ao reiniciar o efeito ou sair da tela
  }, [current]);

  return (
    <div className="mx-auto w-full max-w-xl rounded-[2rem] border border-white/10 bg-white/10 p-5">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
        {slides.map((slide, i) => (
          <Image
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            fill
            sizes="50vw"
            priority={i === 0}
            className={`object-cover transition-opacity duration-1000 ${
              i === current ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}

        {/* bolinhas indicadoras */}
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
          {slides.map((slide, i) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => setCurrent(i)}
              aria-label={`Ir para a imagem ${i + 1}`}
              aria-current={i === current}
              className={`h-2 rounded-full transition-all ${
                i === current ? "w-6 bg-white" : "w-2 bg-white/50"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}