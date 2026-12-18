import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function getUserDisplayName(fullName: string | null | undefined, email: string): string {
  const trimmed = fullName?.trim();
  if (trimmed) return trimmed;
  const local = email.split('@')[0] ?? email;
  return local || email;
}

export function getUserInitials(fullName: string | null | undefined, email: string): string {
  const trimmed = fullName?.trim();
  if (trimmed) {
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return `${words[0]![0] ?? ''}${words[words.length - 1]![0] ?? ''}`.toUpperCase();
    }
    return trimmed.slice(0, 2).toUpperCase();
  }
  const cleanLocal = (email.split('@')[0] ?? email).replace(/[^a-zA-Z0-9]/g, '');
  return (cleanLocal.slice(0, 2) || 'AT').toUpperCase();
}
