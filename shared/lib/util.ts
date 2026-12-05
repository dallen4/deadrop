import { GRAB_PATH } from '../config/paths';
import { getCrypto } from './crypto';
import { customAlphabet } from 'nanoid';
import { alphanumeric } from 'nanoid-dictionary';

export const bufferFromString = (input: string) =>
  Uint8Array.from(input, (char) => char.charCodeAt(0));

export const generateId = (size = 12) =>
  customAlphabet(alphanumeric, size)();

export const generateIV = () => {
  // Generate 12 random bytes
  const randomBytes = new Uint8Array(12);
  getCrypto()!.getRandomValues(randomBytes);

  // Convert to binary string
  return String.fromCharCode(...randomBytes);
};

export const getIVBuffer = (iv: string) =>
  Uint8Array.from(iv, (char) => char.charCodeAt(0));

// 256-bit secret that only travels in the link's #fragment, so the
// servers relaying the handshake can't derive the session key
export const generateLinkSecret = () => {
  const bytes = new Uint8Array(32);
  getCrypto()!.getRandomValues(bytes);

  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

export const formatDropCode = (id: string, linkSecret: string) =>
  `${id}#${linkSecret}`;

export const generateGrabUrl = (
  url: string,
  id: string,
  linkSecret: string,
) => {
  const params = new URLSearchParams({ drop: id });
  const baseUrl = new URL(GRAB_PATH, url);

  return `${baseUrl.toString()}?${params.toString()}#${linkSecret}`;
};

export type GrabInput = { id: string; linkSecret: string | null };

// accepts a full grab link or an `<id>#<secret>` drop code
export const parseGrabInput = (input: string): GrabInput => {
  const trimmed = input.trim();

  try {
    const url = new URL(trimmed);
    const id = url.searchParams.get('drop');

    if (id) return { id, linkSecret: url.hash.slice(1) || null };
  } catch {
    // not a URL, fall through to the drop code form
  }

  const [id, linkSecret] = trimmed.split('#', 2);

  return { id, linkSecret: linkSecret || null };
};

export const formatDropKey = (id: string) => `drop:${id}`;
