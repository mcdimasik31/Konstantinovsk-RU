export const normalizeEmail = (value:string) => value.trim().toLowerCase();
export const validEmail = (value:string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value)) && normalizeEmail(value).length <= 254;
export const validPassword = (value:string) => value.length >= 10 && value.length <= 128;
export const normalizeUsername = (value:string) => value.trim().toLowerCase();
export const validUsername = (value:string) => /^[a-z0-9_]{3,24}$/.test(normalizeUsername(value));
export const validCode = (value:string) => /^\d{6,10}$/.test(value.trim());
export const validProfile = (name:string, username:string, bio:string) => name.trim().length >= 2 && name.trim().length <= 70 && validUsername(username) && bio.length <= 500;
