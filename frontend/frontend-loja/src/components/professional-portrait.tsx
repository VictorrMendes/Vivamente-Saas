"use client";

import { useState } from "react";
import { getInitials } from "@/lib/format";
import { Armchair } from "./armchair";

// [assento, sombra]: varia pelo nome para uma lista sem fotos não ficar toda igual.
const CHAIRS = [["#8a8a4f", "#73723d"], ["#a96244", "#8d4e36"], ["#5c6e43", "#4a5a34"], ["#c3a77b", "#aa8e64"]];

export function ProfessionalPortrait({ name, photoUrl }: { name: string; photoUrl: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [color, shade] = CHAIRS[name.length % CHAIRS.length];
  return (
    <div className="professional-portrait">
      {photoUrl && failedUrl !== photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URLs externas de profissionais nao tem um dominio fixo.
        <img src={photoUrl} alt={name} width={480} height={600} onError={() => setFailedUrl(photoUrl)} />
      ) : (
        <div className="portrait-placeholder" role="img" aria-label={`Perfil de ${name}`}><span aria-hidden>{getInitials(name)}</span><Armchair color={color} shade={shade} /></div>
      )}
    </div>
  );
}
