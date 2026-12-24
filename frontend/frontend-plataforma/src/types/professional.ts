import type { Avatar } from '@vivamente/design/avatar';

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
  registration?: string;
  /** Número do desenho pronto, para quando não há foto. */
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
    avatar: response.avatar ?? null,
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
