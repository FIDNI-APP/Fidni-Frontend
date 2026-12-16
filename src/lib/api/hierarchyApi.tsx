import {api} from './apiClient';
import { ClassLevelModel, SubjectModel, ChapterModel, Subfield, Theorem } from '@/types/index';

export const getClassLevels = async (contentType?: string): Promise<ClassLevelModel[]> => {
  const params: Record<string, string> = {};
  if (contentType) params.content_type = contentType;
  const response = await api.get('/class-levels/', { params });

  // Si la réponse est directement un tableau
  if (Array.isArray(response.data)) {
    return response.data;
  }

  // Si la réponse est un objet avec une propriété results (pour la compatibilité)
  return response.data.results || [];
};

export const getSubjects = async (classLevelId?: string[], contentType?: string): Promise<SubjectModel[]> => {
  const params: Record<string, string | string[]> = {};
  if (classLevelId) params.class_level = classLevelId;
  if (contentType) params.content_type = contentType;
  const response = await api.get('/subjects/', { params });

  // Gère les deux formats de réponse
  if (Array.isArray(response.data)) {
    return response.data;
  }
  return response.data.results || [];
};

export const getSubfields = async (subjectId: string, classLevelIds: string[], contentType?: string): Promise<Subfield[]> => {
  const params: Record<string, string | string[]> = classLevelIds ? { class_level: classLevelIds, subject: subjectId } : {};
  if (contentType) params.content_type = contentType;
  const response = await api.get('/subfields/', { params });

  // Gère les deux formats de réponse
  if (Array.isArray(response.data)) {
    return response.data;
  }
  return response.data.results || [];
};

/** `national` (examens) : compteurs du Bac national seul (true) ou des devoirs seuls (false). */
export const getChapters = async (subjectId: string, classLevelIds: string[], subfieldIds: string[], contentType?: string, national?: boolean): Promise<ChapterModel[]> => {
  const params: Record<string, string | string[]> = {};

  // Ensure proper format for parameters
  if (subjectId) {
    params.subject = subjectId;
  }

  if (classLevelIds && classLevelIds.length > 0) {
    params.class_level = classLevelIds;
  }

  if (subfieldIds && subfieldIds.length > 0) {
    params.subfields = subfieldIds;
  }

  if (contentType) params.content_type = contentType;
  if (contentType === 'exam' && national !== undefined) params.national = national ? '1' : '0';

  const response = await api.get('/chapters/', { params });

  // Handle both array and object with results property
  if (Array.isArray(response.data)) {
    return response.data;
  }
  return response.data.results || [];
};
export const getTheorems = async (subjectId: string, classLevelIds: string[], subfieldId: string[], chaptersId: string[], contentType?: string, national?: boolean): Promise<Theorem[]> => {
  const params: Record<string, string | string[]> = classLevelIds ? { class_level: classLevelIds, subject: subjectId, subfields: subfieldId, chapters: chaptersId } : {};
  if (contentType) params.content_type = contentType;
  if (contentType === 'exam' && national !== undefined) params.national = national ? '1' : '0';
  const response = await api.get('/theorems/', { params });

  // Gère les deux formats de réponse
  if (Array.isArray(response.data)) {
    return response.data;
  }
  return response.data.results || [];
};

/**
 * Lighter-weight wrappers — no class_level required (used by concours admin
 * where questions are not bound to a specific class level).
 */
export const getAllSubjects = async (): Promise<SubjectModel[]> => {
  const response = await api.get('/subjects/');
  return Array.isArray(response.data) ? response.data : (response.data.results || []);
};

export const getSubfieldsForSubject = async (subjectId: number | string): Promise<Subfield[]> => {
  const response = await api.get('/subfields/', { params: { subject: subjectId } });
  return Array.isArray(response.data) ? response.data : (response.data.results || []);
};

export const getChaptersForSubfield = async (
  subjectId: number | string,
  subfieldId: number | string,
): Promise<ChapterModel[]> => {
  // ChapterViewSet expects `subject[]` and `subfields[]`
  const params: Record<string, string | number> = { 'subject[]': subjectId, 'subfields[]': subfieldId };
  const response = await api.get('/chapters/', { params });
  return Array.isArray(response.data) ? response.data : (response.data.results || []);
};

export const getChaptersForSubject = async (
  subjectId: number | string,
): Promise<ChapterModel[]> => {
  const response = await api.get('/chapters/', { params: { 'subject[]': subjectId } });
  return Array.isArray(response.data) ? response.data : (response.data.results || []);
};

export const getDifficultyCounts = async (
  contentType: string,
  filters: {
    classLevels?: string[];
    subjects?: string[];
    subfields?: string[];
    chapters?: string[];
    theorems?: string[];
    enseignants?: string[];
    /** Examens : nationaux (true) ou devoirs (false), comme la liste affichée. */
    isNationalExam?: boolean;
    /** Dossier d'une année du Bac national (« aucune » : sujets sans année). */
    nationalYear?: string;
    /** Dossier « Devoir surveillé n° 2 du semestre 1 » (« devoir-2-semestre-1 »). */
    devoir?: string;
  }
): Promise<Record<string, number>> => {
  const params = new URLSearchParams();
  params.append('content_type', contentType);
  filters.classLevels?.forEach(id => params.append('class_levels[]', id));
  filters.subjects?.forEach(id => params.append('subjects[]', id));
  filters.subfields?.forEach(id => params.append('subfields[]', id));
  filters.chapters?.forEach(id => params.append('chapters[]', id));
  filters.theorems?.forEach(id => params.append('theorems[]', id));
  filters.enseignants?.forEach(id => params.append('enseignants[]', id));
  if (filters.isNationalExam !== undefined) params.append('is_national_exam', String(filters.isNationalExam));
  if (filters.nationalYear) params.append('national_year', filters.nationalYear);
  if (filters.devoir) params.append('devoir', filters.devoir);
  const response = await api.get(`/difficulty-counts/?${params}`);
  return response.data;
};

/** Filtre « Enseignant » (14/11/2026) : enseignants qui ont des contenus avec les filtres en cours, et leur nombre. */
export const getEnseignantCounts = async (
  contentType: string,
  filters: {
    classLevels?: string[]; subjects?: string[]; subfields?: string[]; chapters?: string[]; theorems?: string[];
    difficulties?: string[]; isNationalExam?: boolean; nationalYear?: string; devoir?: string;
  },
): Promise<{ id: number; nom: string; count: number }[]> => {
  const params = new URLSearchParams();
  params.append('content_type', contentType);
  filters.classLevels?.forEach(id => params.append('class_levels[]', id));
  filters.subjects?.forEach(id => params.append('subjects[]', id));
  filters.subfields?.forEach(id => params.append('subfields[]', id));
  filters.chapters?.forEach(id => params.append('chapters[]', id));
  filters.theorems?.forEach(id => params.append('theorems[]', id));
  filters.difficulties?.forEach(d => params.append('difficulties[]', d));
  if (filters.isNationalExam !== undefined) params.append('is_national_exam', String(filters.isNationalExam));
  if (filters.nationalYear) params.append('national_year', filters.nationalYear);
  if (filters.devoir) params.append('devoir', filters.devoir);
  const response = await api.get(`/enseignants/?${params}`);
  return response.data;
};
