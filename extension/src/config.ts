/**
 * Único ponto de configuração de build da extensão.
 * O bundle de produção nunca deve conter localhost.
 */
export const API_BASE_URL = "https://vandeir-bot-buddy.lovable.app";

export const APP_URL = API_BASE_URL;

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export const ALLOWED_MIME = ["image/jpeg", "image/jpg", "image/png", "image/webp"] as const;
