import type { Metadata } from "next";
import Link from "next/link";
import { SentLetter } from "@/components/letter";

type Props = {
  params: Promise<{ slug: string }>;
};

export const metadata: Metadata = {
  title: "Solicitação enviada",
  robots: { index: false },
};

export default async function AgendarSucessoPage({ params }: Props) {
  const { slug } = await params;

  return (
    <SentLetter>
      <h1>Solicitação enviada</h1>
      <p>
        Recebemos sua solicitação de atendimento. Isso ainda não é uma consulta confirmada — o
        profissional vai entrar em contato para combinar os próximos passos.
      </p>
      <Link href={`/${slug}`} className="landing-button">Voltar para o perfil</Link>
    </SentLetter>
  );
}
