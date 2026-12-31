type SearchTitle = { title?: string; name?: string; original_title?: string; original_name?: string; popularity?: number };
export function normalizeTitle(value: string): string;
export function titleMatchScore(query: string, title: string): number;
export function rankTitleMatches<T extends SearchTitle>(query: string, items: T[]): T[];
export function getSearchCandidates(query: string, suggestions?: string[]): { primary: string[]; secondary: string[] };
