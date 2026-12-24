import type { Avatar } from "@vivamente/design/avatar";

/**
 * Contrato confirmado por leitura direta do código do Back (serializers/views/tests
 * em backend/back), não pela documentação. Divergências relevantes:
 * - GET público: snake_case (full_name, photo_url, duration_minutes, starts_at...).
 * - POST público: só professionalSlug/preferredSlot em camelCase; o resto é minúsculo simples.
 * - Não existe endpoint público de listagem de profissionais.
 * - Não há campos de endereço/localização em nenhum serializer público.
 */

export interface Envelope<T> {
  data: T;
  meta: { request_id: string; timestamp: string };
}

export interface PaginatedEnvelope<T> {
  data: T[];
  pagination: { page: number; per_page: number; total: number; total_pages: number };
}

export interface Specialty {
  id: number;
  name: string;
}

export type ServiceModality = "ONLINE" | "IN_PERSON" | "BOTH";

export interface PublicService {
  id: number;
  name: string;
  description: string;
  duration_minutes: number;
  /** DecimalField do Django serializado como string (ex: "150.00") pela config padrão do DRF. */
  price: string | null;
  modality: ServiceModality;
}

export interface PublicProfessional {
  slug: string;
  full_name: string;
  bio: string;
  photo_url: string;
  /** Desenho escolhido pelo terapeuta, para quando não há foto. */
  avatar: Avatar | null;
  registration: string;
  specialties: Specialty[];
  services: PublicService[];
}

/** Card do catálogo /terapeutas — mesmos campos do perfil público, sem `services`. */
export interface PublicProfessionalCatalogItem {
  slug: string;
  full_name: string;
  bio: string;
  photo_url: string;
  avatar: Avatar | null;
  registration: string;
  specialties: Specialty[];
}

export interface AvailabilitySlot {
  id: number;
  professional: number;
  starts_at: string;
  ends_at: string;
  is_blocked: boolean;
}

export interface AppointmentRequestInput {
  professionalSlug: string;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  service?: number | null;
  preferredSlot?: string | null;
}

export interface AppointmentRequestResult {
  id: number;
  status: string;
}

export type InstitutionalRequestKind = "PATIENT" | "THERAPIST_INTEREST";

export interface InstitutionalRequestInput {
  kind: InstitutionalRequestKind;
  name: string;
  email: string;
  phone?: string;
  message?: string;
}

export interface InstitutionalRequestResult {
  id: number;
  status: string;
}

/** Formato real de erro do Back: "RFC 9457-like", sem `errors` estruturado por campo. */
export interface ApiErrorBody {
  type: string;
  title: string;
  status: number;
  detail: string;
  request_id: string;
}
