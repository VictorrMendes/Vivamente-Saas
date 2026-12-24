import type { Avatar } from '@vivamente/design/avatar';
import { deepSnakeCase } from '@/services/api/caseConvert';

/** Modelo usado pelas telas, após normalizar os serializers de leitura/escrita. */
export interface Professional {
  id: number;
  user: number;
  slug: string;
  fullName: string;
  bio: string;
  isPublic: boolean;
  specialtyIds: number[];
  photoUrl?: string;
  /** Desenho para quando não há foto. Mantém as chaves do Back (`hair_color`). */
  avatar?: Avatar | null;
  createdAt?: string;
}

/** GET inclui objetos em specialties; POST/PATCH devolvem specialty_ids. */
export type ProfessionalResponse = Omit<Professional, 'specialtyIds'> & (
  | { specialties: { id: number; name: string }[]; specialtyIds?: never }
  | { specialtyIds: number[]; specialties?: never }
);

export function normalizeProfessional(response: ProfessionalResponse): Professional {
  return {
    ...response,
    // O client converte as chaves para camelCase; o módulo do desenho usa as do Back.
    avatar: response.avatar ? deepSnakeCase(response.avatar) : null,
    specialtyIds: response.specialties?.map((specialty) => specialty.id) ?? response.specialtyIds ?? [],
  };
}

export interface NewProfessional {
  user: number;
  slug: string;
  fullName: string;
  bio: string;
  isPublic: boolean;
  specialtyIds: number[];
}

export type ProfessionalPatch = Partial<Pick<Professional, 'fullName' | 'bio' | 'isPublic' | 'specialtyIds'>>;

export type PublicProfilePatch = Pick<Professional, 'bio' | 'photoUrl' | 'avatar' | 'isPublic' | 'specialtyIds'>;
