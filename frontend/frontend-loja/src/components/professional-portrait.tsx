"use client";

import { useState } from "react";
import { avatarDrawing, type Avatar } from "@vivamente/design/avatar";
import { getInitials } from "@/lib/format";
import { Armchair } from "./armchair";

// [assento, sombra]: varia pelo nome para uma lista sem fotos não ficar toda igual.
const CHAIRS = [["#8a8a4f", "#73723d"], ["#a96244", "#8d4e36"], ["#5c6e43", "#4a5a34"], ["#c3a77b", "#aa8e64"]];

export function ProfessionalPortrait({ name, photoUrl, avatar }: { name: string; photoUrl: string; avatar: Avatar | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [color, shade] = CHAIRS[name.length % CHAIRS.length];
  const drawing = avatarDrawing(avatar);
  return (
    <div className="professional-portrait">
      {photoUrl && failedUrl !== photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URLs externas de profissionais nao tem um dominio fixo.
        <img src={photoUrl} alt={name} width={480} height={600} onError={() => setFailedUrl(photoUrl)} />
      ) : drawing ? (
        <svg viewBox="0 0 384 480" preserveAspectRatio="xMidYMax meet" role="img" aria-label={`Ilustração de ${name} na poltrona, com um caderno`} dangerouslySetInnerHTML={{ __html: drawing.markup }} />
      ) : (
        <div className="portrait-placeholder" role="img" aria-label={`Perfil de ${name}`}><span aria-hidden>{getInitials(name)}</span><Armchair color={color} shade={shade} book /></div>
      )}
    </div>
  );
}
