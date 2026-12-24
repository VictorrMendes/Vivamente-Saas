import type { Metadata } from "next";
import { isMockEnabled } from "@/lib/api/mocks";
import { CompanyContactForm } from "./form";

export const metadata: Metadata = { title: "Converse com a VivaMente", robots: { index: false, follow: false } };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ interesse?: string }> }) {
  const { interesse } = await searchParams;
  const audience = interesse === "terapeuta" ? "terapeuta" : "atendimento";
  return <CompanyContactForm key={audience} audience={audience} isMock={isMockEnabled()} />;
}
